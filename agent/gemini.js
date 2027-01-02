/* MoTa agent: turn a message into an intent with Gemini through Firebase AI Logic (runs in the browser, works on phones).
   The SDK is passed in, so this file has no network code of its own and can be tested with a fake. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./core.js"),require("./prompt.js"));else root.MoTaGemini=factory(root.MoTaAgent,root.MoTaPrompt)})(this,function(core,prompt){
"use strict";
const DEFAULT_MODEL="gemini-3.5-flash-lite";

class GeminiError extends Error{constructor(code,msg){super(msg);this.code=code}}
// SDK errors -> one clear message per cause; Google's own reason is kept as detail so problems can be diagnosed
function explain(e,model){
  if(e instanceof GeminiError)return e;
  const code=e&&e.code,data=(e&&e.customErrorData)||{},status=data.status;
  const reasons=(data.errorDetails||[]).map(d=>d&&d.reason).filter(Boolean);
  const text=String(e&&e.message||"");
  // the SDK wraps Google's message as "AI: Error fetching from <url>: [401 ] <message> (AI/fetch-error)"; keep only <message>
  const msg=text.replace(/^AI: /,"").replace(/\s*\(AI\/[\w-]+\)$/,"").replace(/^Error fetching from \S+: (\[\d+[^\]]*\] )?/,"").replace(/\s*\[\{.*$/,"");
  const detail=(status?status+" ":"")+(reasons.length?reasons.join(", ")+": ":"")+msg.slice(0,240);
  const err=(c,m)=>Object.assign(new GeminiError(c,m),{detail});
  if(reasons.includes("API_KEY_SERVICE_BLOCKED"))
    return err("not_allowed","The project's browser API key isn't allowed to call Gemini. In Google Cloud console → APIs & Services → Credentials, open the Firebase browser key and add \"Firebase AI Logic API\" to its API restrictions.");
  if(reasons.includes("API_KEY_HTTP_REFERRER_BLOCKED"))
    return err("not_allowed","The project's browser API key doesn't allow this website. In Google Cloud console → APIs & Services → Credentials, add this site to the key's website restrictions.");
  if(reasons.includes("API_KEY_INVALID"))
    return err("not_allowed","The Firebase API key in the app isn't valid.");
  if(code==="api-not-enabled"||reasons.includes("SERVICE_DISABLED")||/not been used|is disabled/i.test(text))
    return err("ai_not_enabled","Gemini isn't turned on for this Firebase project yet. In the Firebase console open AI Logic, press Get started and choose the Gemini Developer API. If you just did, wait a few minutes.");
  // Google's servers are full for a moment (429 GEMINI_DEVELOPER_OVERLOADED, 503 UNAVAILABLE): not the user's limit
  if(status===503||reasons.some(r=>/OVERLOADED/i.test(r))||/overloaded|high demand/i.test(text)||/\bUNAVAILABLE\b/.test(text))
    return err("overloaded","Gemini is busy right now: Google's servers are overloaded (your free limit isn't used up). I tried a few times. Wait a minute and tap Retry.");
  if(status===429||/quota|RESOURCE_EXHAUSTED|rate limit/i.test(text))
    return err("quota","Gemini's free limit is used up for now. Wait a minute, or try again tomorrow if the daily limit is reached.");
  if(status===404||/is not found|not supported for generateContent/i.test(text))
    return err("model_missing","The model \""+model+"\" isn't available. Change it in Agent → Settings.");
  if(/App ?Check/i.test(text))
    return err("app_check","Google's security check (App Check) didn't accept this request. Reload the page and try again. If it keeps failing, App Check isn't set up correctly for this site.");
  if(status===403||/PERMISSION_DENIED/i.test(text))
    return err("not_allowed","Google refused the request for this site. See the details below.");
  if(code==="fetch-error"&&!status||/Failed to fetch|NetworkError/i.test(text))
    return err("offline","Couldn't reach Gemini. Check your internet connection.");
  return err("ai_error","Gemini returned an error. Try again.");
}

// a request that never finishes (e.g. a stuck security check) must not leave the chat waiting forever
function withTimeout(promise,ms){
  let t;
  return Promise.race([promise,new Promise((_,fail)=>{t=setTimeout(()=>fail(new GeminiError("timeout","Gemini didn't answer in time. Check your internet connection and tap Retry.")),ms)})]).finally(()=>clearTimeout(t));
}
// waits before asking again while Google's servers are overloaded (they usually clear within seconds)
const BUSY_WAITS=[1500,4000,8000];
// one request, asked again by itself while Google's servers are busy. getModel(params) -> GenerativeModel from firebase/ai
async function send(getModel,params,req,timeoutMs=60000,waits=BUSY_WAITS){
  for(let busy=0;;){
    try{return(await withTimeout(getModel(params).generateContent(req),timeoutMs)).response}
    catch(e){
      const x=explain(e,params.model);x.status=e&&e.customErrorData&&e.customErrorData.status;
      if(x.code==="overloaded"&&busy<waits.length){await new Promise(r=>setTimeout(r,waits[busy++]));continue}
      throw x;
    }
  }
}
/* returns a validated intent or throws GeminiError. lookUp (Agent mode is on): the model may also say {action:"look_up"}, for a
   message one action can't do. onCall is told of each answered call */
async function parseIntent(getModel,{today,messages,pending,lookUp,facts,onCall},modelName,timeoutMs,waits){
  const model=modelName||DEFAULT_MODEL;
  const req=prompt.buildGemini({today,messages,pending,lookUp,facts});
  let schema=true,bad=0;
  for(;;){
    let raw;
    try{
      const r=await send(getModel,{model,systemInstruction:req.systemInstruction,
        generationConfig:Object.assign({responseMimeType:"application/json",temperature:0},schema?{responseJsonSchema:lookUp?prompt.LOOKUP_SCHEMA:prompt.GEMINI_SCHEMA}:{})},{contents:req.contents},timeoutMs,waits);
      if(onCall)onCall();raw=r.text();
    }catch(e){
      // a model that rejects the schema still gets the JSON-only instruction; the app validates the result either way
      if(schema&&e.status===400){schema=false;continue}
      throw explain(e,model);
    }
    let parsed=null;
    try{parsed=JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g,""))}catch(e){}
    if(lookUp&&parsed&&parsed.action==="look_up")return{action:"look_up"};
    const v=core.validateIntent(parsed);
    if(v.ok)return v.intent;
    if(++bad>=2)break; // one retry for malformed output
  }
  throw new GeminiError("invalid_model_output","The model's answer didn't make sense. Try saying it another way.");
}
return{DEFAULT_MODEL,BUSY_WAITS,parseIntent,send,explain,GeminiError};
});
