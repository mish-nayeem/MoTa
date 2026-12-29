// MoTa's Claude server, a small Cloudflare Worker. It exists so the Claude API key is never in the app, whose code is public.
// Browser -> this Worker (your site only, Google sign-in, your email on the list) -> Claude.
// It gets the message you typed, never your ledger, and it stores and logs no message.
import Anthropic from "@anthropic-ai/sdk";
import core from "../agent/core.js";
import prompt from "../agent/prompt.js";
import auth from "../agent-service/firebase-auth.js";
import check from "../agent-service/check.js";

const MODELS=prompt.CLAUDE_MODELS.map(m=>m[0]);
const MAX_BODY=32768;
class Fail extends Error{constructor(status,code,message,detail){super(message);this.status=status;this.code=code;this.detail=detail}}
const list=s=>String(s||"").split(/[\s,;]+/).filter(Boolean);

// Claude API errors -> one clear message per cause; Claude's own words go along as detail
function explain(e){
  if(e instanceof Fail)return e;
  const detail=e instanceof Anthropic.APIError?[e.status,e.type].filter(Boolean).join(" ")+": "+String(e.apiMessage||e.message).slice(0,240):null;
  const f=(status,code,msg)=>new Fail(status,code,msg,detail);
  if(e instanceof Anthropic.APIConnectionTimeoutError)return f(504,"timeout","Claude didn't answer in time. Try again.");
  if(e instanceof Anthropic.APIConnectionError)return f(502,"overloaded","The server couldn't reach Claude. Try again in a minute.");
  if(e instanceof Anthropic.AuthenticationError||e instanceof Anthropic.PermissionDeniedError)
    return f(502,"claude_key","Claude didn't accept the API key on your server. Make a new key in the Claude Console and save it as ANTHROPIC_API_KEY.");
  if(e instanceof Anthropic.NotFoundError)return f(502,"model_missing","That Claude model isn't available. Pick another one in Settings.");
  if(e instanceof Anthropic.APIError){
    if(e.status===402||e.type==="billing_error"||e.errorCode==="enforced_spend_limit_reached")
      return f(502,"claude_credit","Your Claude API credit or spend limit is used up. Add credit in the Claude Console.");
    // the request itself is always the same shape, so a 400 is nearly always the account: no credit, or your own spend limit
    if(e.status===400)return f(502,"claude_credit","Claude turned the request down. Most often the API credit or your spend limit is used up: check Billing in the Claude Console.");
    if(e.status===429||e.status>=500)return f(503,"overloaded","Claude is busy right now. Wait a minute and try again.");
  }
  return f(502,"ai_error","Claude returned an error. Try again.");
}

async function readIntent(client,body,model,effort){
  const req=prompt.buildClaude(body);
  // if a safety filter stops the larger models by mistake, the API answers with another model instead (Haiku has no such option)
  const fallback=model.startsWith("claude-haiku")?{}:{betas:["server-side-fallback-2026-07-01"],fallbacks:"default"};
  for(let i=0;i<2;i++){ // one retry for an answer that doesn't fit
    const r=await client.beta.messages.create({model,max_tokens:8000,output_config:{effort},...req,...fallback});
    if(r.stop_reason==="refusal")throw new Fail(422,"refused","Claude wouldn't read that message. Try saying it another way.");
    if(r.stop_reason!=="end_turn")continue;
    const text=r.content.filter(b=>b.type==="text").map(b=>b.text).join("");
    let parsed=null;try{parsed=JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g,""))}catch(e){}
    const v=core.validateIntent(parsed);
    if(v.ok)return v.intent;
  }
  throw new Fail(502,"invalid_model_output","The model's answer didn't make sense. Try saying it another way.");
}

// Cloudflare's free plan allows 10 ms of processor time a message, and the first message after a quiet hour also pays for
// getting the code ready. Doing the big pieces once while the server starts, which has its own 1 second, keeps it under that.
for(let i=0;i<3;i++){
  JSON.stringify(prompt.buildClaude({today:"2026-01-01",messages:[{role:"user",content:"cha 20"}],pending:i?{action:"add_expense"}:null}));
  for(const[,a]of prompt.EXAMPLES)core.validateIntent(JSON.parse(a));
  check.checkParseBody({today:"2026-01-01",messages:[{role:"user",content:"cha 20"}],pending:null});
}
let made=null; // the Claude client, kept between messages
function clientFor(env){
  if(!made||made.key!==env.ANTHROPIC_API_KEY||made.url!==env.ANTHROPIC_BASE_URL)
    made={key:env.ANTHROPIC_API_KEY,url:env.ANTHROPIC_BASE_URL,client:new Anthropic({apiKey:env.ANTHROPIC_API_KEY,baseURL:env.ANTHROPIC_BASE_URL||undefined,timeout:30000,maxRetries:1})};
  return made.client;
}

// verify can be replaced in tests
export function createHandler({verify}={}){
  return async function handle(req,env){
    const origin=req.headers.get("Origin"),allowed=!!origin&&list(env.ALLOWED_ORIGINS).includes(origin);
    const headers={"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Origin"};
    if(allowed)Object.assign(headers,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Max-Age":"600"});
    const send=(status,obj)=>new Response(JSON.stringify(obj),{status,headers});
    try{
      if(!allowed)throw new Fail(403,"origin_not_allowed","Open MoTa in the browser to use this server.");
      if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
      const route=req.method+" "+new URL(req.url).pathname;
      if(route!=="GET /health"&&route!=="POST /parse")throw new Fail(404,"not_found","Not found.");

      const token=/^Bearer (.+)$/.exec(req.headers.get("Authorization")||"");
      if(!token)throw new Fail(401,"not_signed_in","Sign in to MoTa first.");
      verify=verify||auth.createVerifier({projectId:env.FIREBASE_PROJECT_ID});
      let u;try{u=await verify(token[1])}catch(e){throw new Fail(401,"bad_sign_in","Your sign-in couldn't be checked. Sign in again.")}
      // anyone can sign in to MoTa with Google, but only the people on this list may spend your Claude credit
      const people=list(env.ALLOWED_EMAILS).map(x=>x.toLowerCase());
      if(!people.length)throw new Fail(503,"claude_setup","The Claude server isn't finished: save your email as ALLOWED_EMAILS in its settings.");
      if(!u.email||!u.emailVerified||!people.includes(u.email.toLowerCase()))
        throw new Fail(403,"not_invited","This Claude server doesn't know the Google account you're signed in with. Its owner can add your email to ALLOWED_EMAILS.");
      if(!env.ANTHROPIC_API_KEY)throw new Fail(503,"claude_setup","The Claude server isn't finished: save your Claude API key as ANTHROPIC_API_KEY in its settings.");
      const health=route==="GET /health";
      if(env.RATE&&!(await env.RATE.limit({key:(health?"check ":"")+u.uid})).success)throw new Fail(429,"rate_limited","Too many messages. Wait a minute.");
      if(health){
        // asks Claude about the chosen model, which is free: a wrong key shows up in Settings, not at the first message.
        // The app does this when the Agent page opens, so it also gets a server that was asleep ready for the message.
        const model=new URL(req.url).searchParams.get("model")||MODELS[0];
        if(!MODELS.includes(model))throw new Fail(400,"model_missing","That Claude model isn't available. Pick another one in Settings.");
        await clientFor(env).models.retrieve(model,{},{timeout:10000});
        return send(200,{service:"mota-claude",status:"ready"});
      }
      const raw=await req.text();
      if(raw.length>MAX_BODY)throw new Fail(413,"too_large","Message too large.");
      let body;try{body=JSON.parse(raw)}catch(e){throw new Fail(400,"bad_request","Bad JSON.")}
      const bad=check.checkParseBody(body,["model"]);
      if(bad)throw new Fail(400,"bad_request",bad);
      const model=body.model==null?MODELS[0]:body.model;
      if(!MODELS.includes(model))throw new Fail(400,"model_missing","That Claude model isn't available. Pick another one in Settings.");
      return send(200,{intent:await readIntent(clientFor(env),body,model,env.EFFORT||"medium")});
    }catch(e){
      const x=explain(e);
      if(x.status>=500)console.error("mota-claude:",x.code,e&&e.status||"",e&&e.type||e&&e.name||"");
      return send(x.status,{error:x.code,message:x.message,detail:x.detail||undefined});
    }
  };
}
export{readIntent};
