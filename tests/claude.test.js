// The Claude server (claude-service): who may use it, what it sends to Claude, and what each problem is called.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const http=require("http");
const P=require("../agent/prompt.js");

const SITE="https://mish-nayeem.github.io";
let handle,env,claude;
const answer=(text,extra)=>({status:200,body:Object.assign({id:"m",type:"message",role:"assistant",model:"x",stop_reason:"end_turn",usage:{input_tokens:1,output_tokens:1},
  content:[{type:"thinking",thinking:"",signature:"s"},{type:"text",text}]},extra)});
const problem=(status,type,message,details)=>({status,body:{type:"error",error:{type,message,details}}});
const server=http.createServer((req,res)=>{let b="";req.on("data",c=>b+=c);req.on("end",()=>{
  if(req.method==="GET"){claude.asked.push(req.url);res.writeHead(claude.model.status,{"content-type":"application/json","x-should-retry":"false"});return res.end(JSON.stringify(claude.model.body))}
  claude.calls.push({url:req.url,headers:req.headers,body:JSON.parse(b)});
  const r=claude.replies.length>1?claude.replies.shift():claude.replies[0];
  res.writeHead(r.status,{"content-type":"application/json","x-should-retry":"false"});res.end(JSON.stringify(r.body))})});
test.before(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const{createHandler}=await import("../claude-service/handler.js");
  // the sign-in check itself is tested in service.test.js; here a token is "email" or "email?" (not verified)
  handle=createHandler({verify:async t=>{if(t==="forged")throw new Error("bad signature");return{uid:"u-"+t,email:t.replace("?",""),emailVerified:!t.endsWith("?")}}});
});
test.after(()=>server.close());
test.beforeEach(()=>{
  claude={calls:[],asked:[],model:{status:200,body:{type:"model",id:"x",display_name:"x"}},replies:[answer('{"action":"add_expense","amount":250,"date":"today","description":"Lunch"}')]};
  env={ALLOWED_ORIGINS:SITE,FIREBASE_PROJECT_ID:"p",ANTHROPIC_API_KEY:"key-1",ALLOWED_EMAILS:"Me@Example.com, two@example.com",ANTHROPIC_BASE_URL:"http://127.0.0.1:"+server.address().port};
});
const ask=async(path,{as="me@example.com",origin=SITE,body,method}={})=>{
  const headers={};if(origin)headers.Origin=origin;if(as)headers.Authorization="Bearer "+as;
  const r=await handle(new Request("https://mota-claude.x.workers.dev"+path,{method:method||(body?"POST":"GET"),headers,body:body&&(typeof body==="string"?body:JSON.stringify(body))}),env);
  return{status:r.status,cors:r.headers.get("Access-Control-Allow-Origin"),json:r.status===204?null:await r.json()};
};
const msg=(content="aj lunch 250",extra)=>Object.assign({today:"2026-12-29",messages:[{role:"user",content}],pending:null},extra);
const quiet=async f=>{const e=console.error,out=[];console.error=(...a)=>out.push(a.join(" "));try{return[await f(),out.join("\n")]}finally{console.error=e}};

test("only MoTa's own site, only a signed-in person, only an email on the list",async()=>{
  for(const[o,status,error]of[[{origin:null},403,"origin_not_allowed"],[{origin:"https://evil.example"},403,"origin_not_allowed"],[{as:null},401,"not_signed_in"],
    [{as:"forged"},401,"bad_sign_in"],[{as:"stranger@example.com"},403,"not_invited"],[{as:"me@example.com?"},403,"not_invited"]])
    for(const p of[["/health",{}],["/parse",{body:msg()}]]){
      const r=await ask(p[0],Object.assign({},p[1],o));assert.deepEqual([r.status,r.json.error],[status,error],JSON.stringify(o)+p[0])}
  assert.equal(claude.calls.length+claude.asked.length,0,"none of them reaches Claude");
  assert.equal((await ask("/health",{origin:"https://evil.example"})).cors,null);
  assert.deepEqual(await ask("/health"),{status:200,cors:SITE,json:{service:"mota-claude",status:"ready"}});
  assert.equal((await ask("/health",{as:"TWO@example.com"})).status,200,"letter case in an email doesn't matter");
  assert.deepEqual(await ask("/parse",{method:"OPTIONS",as:null}),{status:204,cors:SITE,json:null});
});
test("an unfinished setup says what's missing, and lets nobody in",async()=>{
  delete env.ALLOWED_EMAILS;let[r]=await quiet(()=>ask("/health"));assert.equal(r.json.error,"claude_setup");assert.match(r.json.message,/ALLOWED_EMAILS/);
  env.ALLOWED_EMAILS="me@example.com";delete env.ANTHROPIC_API_KEY;[r]=await quiet(()=>ask("/health"));assert.equal(r.json.error,"claude_setup");assert.match(r.json.message,/ANTHROPIC_API_KEY/);
});
test("health asks Claude about the chosen model, so a wrong key or model shows before the first message",async()=>{
  await ask("/health?model="+P.CLAUDE_MODELS[2][0]);await ask("/health");
  assert.deepEqual(claude.asked.map(u=>u.split("?")[0]),[P.CLAUDE_MODELS[2][0],P.CLAUDE_MODELS[0][0]].map(m=>"/v1/models/"+m));
  assert.equal((await ask("/health?model=../files")).json.error,"model_missing");assert.equal(claude.asked.length,2);
  for(const[r,code]of[[problem(401,"authentication_error","invalid key"),"claude_key"],[problem(404,"not_found_error","no such model"),"model_missing"],[problem(529,"overloaded_error","busy"),"overloaded"]]){
    claude.model=r;const[x]=await quiet(()=>ask("/health"));assert.equal(x.json.error,code)}
  assert.equal(claude.calls.length,0,"no message is sent, so it costs nothing");
});
test("a message becomes an intent; Claude gets the shared rules, examples and only that message",async()=>{
  const r=await ask("/parse",{body:msg()});
  assert.equal(r.status,200);assert.equal(r.json.intent.action,"add_expense");assert.equal(r.json.intent.amount,250);assert.equal(r.json.intent.account,null);
  const{url,headers,body}=claude.calls[0];
  assert.match(url,/^\/v1\/messages/);assert.equal(headers.authorization||headers["x-api-key"],headers.authorization?"Bearer key-1":"key-1");
  assert.equal(body.model,P.CLAUDE_MODELS[0][0]);assert.deepEqual(body.output_config,{effort:"medium"});
  assert.match(body.system,/today is 2026-12-29/);assert.match(body.system,/"add_expense"/,"the allowed values are listed");
  assert.equal(body.messages.length,P.EXAMPLES.length*2+1);assert.deepEqual(body.messages.at(-1),{role:"user",content:"aj lunch 250"});
  assert.deepEqual(body.messages.at(-2).content[0].cache_control,{type:"ephemeral"},"everything before the message can be reused for the next one");
  assert.ok(!("fallbacks"in body));
  assert.doesNotMatch(JSON.stringify(body),/me@example\.com|u-me/,"Claude isn't told who is asking");
});
test("the chosen model is used; a draft goes after the message so the reusable part stays the same",async()=>{
  const big=P.CLAUDE_MODELS[1][0];
  await ask("/parse",{body:msg("250",{model:big,pending:{action:"add_expense"}})});await ask("/parse",{body:msg("300",{model:big})});
  const[a,b]=claude.calls.map(c=>c.body);
  assert.equal(a.model,big);assert.equal(a.fallbacks,"default");assert.equal(a.messages.at(-1).role,"system");assert.match(a.messages.at(-1).content,/pending draft/);
  const n=P.EXAMPLES.length*2;assert.equal(JSON.stringify([a.system,a.messages.slice(0,n)]),JSON.stringify([b.system,b.messages.slice(0,n)]));
  assert.equal((await ask("/parse",{body:msg("x",{model:"some-other-model"})})).json.error,"model_missing");assert.equal(claude.calls.length,2);
});
test("bad requests stop here: too long, wrong shape, unknown fields, too many",async()=>{
  for(const[body,status]of[["{",400],[msg("x".repeat(1001)),400],[msg("x",{ledger:[1]}),400],[msg("x",{pending:{path:"users/b"}}),400],["x".repeat(40000),413]])assert.equal((await ask("/parse",{body})).status,status);
  const keys=[];env.RATE={limit:async({key})=>{keys.push(key);return{success:false}}};
  assert.deepEqual([(await ask("/parse",{body:msg()})).json.error,keys[0]],["rate_limited","u-me@example.com"]);
  assert.equal((await ask("/nope")).status,404);assert.equal(claude.calls.length,0);
});
test("an answer that doesn't fit is asked for once more, then given up",async()=>{
  claude.replies=[answer("Sure! Here you go"),answer('```json\n{"action":"help"}\n```')];
  assert.equal((await ask("/parse",{body:msg()})).json.intent.action,"help");
  for(const bad of[answer('{"action":"add_expense","firestore_path":"users/b"}'),answer('{"action":"add_ex',{stop_reason:"max_tokens"}),answer("",{content:[]})]){
    claude.calls=[];claude.replies=[bad];const[r]=await quiet(()=>ask("/parse",{body:msg()}));assert.equal(r.json.error,"invalid_model_output");assert.equal(claude.calls.length,2)}
  claude.calls=[];claude.replies=[answer("",{stop_reason:"refusal",content:[]})];assert.equal((await ask("/parse",{body:msg()})).json.error,"refused");assert.equal(claude.calls.length,1);
});
test("each problem on Claude's side has its own name; the log holds no message and no key",async()=>{
  for(const[r,code]of[[problem(401,"authentication_error","invalid key"),"claude_key"],[problem(403,"permission_error","no"),"claude_key"],[problem(404,"not_found_error","model"),"model_missing"],
    [problem(402,"billing_error","pay"),"claude_credit"],[problem(400,"invalid_request_error","Your credit balance is too low"),"claude_credit"],
    [problem(429,"rate_limit_error","cap",{error_code:"enforced_spend_limit_reached"}),"claude_credit"],[problem(429,"rate_limit_error","slow down"),"overloaded"],[problem(529,"overloaded_error","busy"),"overloaded"],[problem(500,"api_error","oops"),"overloaded"]]){
    claude.replies=[r];const[x,log]=await quiet(()=>ask("/parse",{body:msg("secret words")}));
    assert.equal(x.json.error,code,r.body.error.type);assert.match(x.json.detail,new RegExp(r.body.error.message));assert.doesNotMatch(log+JSON.stringify(x.json),/secret words|key-1/);
  }
  env.ANTHROPIC_BASE_URL="http://127.0.0.1:1";const[x]=await quiet(()=>ask("/parse",{body:msg()}));assert.equal(x.json.error,"overloaded");
});
