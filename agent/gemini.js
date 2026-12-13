/* MoTa agent: turn a message into an intent with Gemini through Firebase AI Logic (runs in the browser, works on phones).
   The SDK is passed in, so this file has no network code of its own and can be tested with a fake. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./core.js"),require("./prompt.js"));else root.MoTaGemini=factory(root.MoTaAgent,root.MoTaPrompt)})(this,function(core,prompt){
"use strict";
const DEFAULT_MODEL="gemini-3.5-flash-lite";

class GeminiError extends Error{constructor(code,msg){super(msg);this.code=code}}
// SDK errors -> one clear message per cause
function explain(e,model){
  if(e instanceof GeminiError)return e;
  const code=e&&e.code,status=e&&e.customErrorData&&e.customErrorData.status;
  const text=String(e&&e.message||"");
  if(code==="api-not-enabled"||/not been used|is disabled|SERVICE_DISABLED/i.test(text))
    return new GeminiError("ai_not_enabled","Gemini isn't turned on for this Firebase project yet. In the Firebase console open AI Logic, press Get started and choose the Gemini Developer API.");
  if(status===429||/quota|RESOURCE_EXHAUSTED|rate limit/i.test(text))
    return new GeminiError("quota","Gemini's free limit is used up for now. Wait a minute, or try again tomorrow if the daily limit is reached.");
  if(status===404||/not found|is not supported/i.test(text))
    return new GeminiError("model_missing","The model \""+model+"\" isn't available. Change it in Agent → Settings.");
  if(status===403||/PERMISSION_DENIED|API key|referer|App Check/i.test(text))
    return new GeminiError("not_allowed","This site isn't allowed to use Gemini. Check that the Firebase AI Logic API is allowed for the project's browser API key.");
  if(code==="fetch-error"||/Failed to fetch|NetworkError|network/i.test(text))
    return new GeminiError("offline","Couldn't reach Gemini. Check your internet connection.");
  return new GeminiError("ai_error","Gemini returned an error. Try again.");
}

// getModel(params) -> GenerativeModel from firebase/ai; returns a validated intent or throws GeminiError
async function parseIntent(getModel,{today,messages,pending},modelName){
  const model=modelName||DEFAULT_MODEL;
  const req=prompt.buildGemini({today,messages,pending});
  let schema=true;
  for(let attempt=0;attempt<3;attempt++){
    let raw;
    try{
      const m=getModel({model,systemInstruction:req.systemInstruction,
        generationConfig:Object.assign({responseMimeType:"application/json",temperature:0},schema?{responseJsonSchema:prompt.GEMINI_SCHEMA}:{})});
      raw=(await m.generateContent({contents:req.contents})).response.text();
    }catch(e){
      const status=e&&e.customErrorData&&e.customErrorData.status;
      // a model that rejects the schema still gets the JSON-only instruction; the app validates the result either way
      if(schema&&status===400){schema=false;continue}
      throw explain(e,model);
    }
    let parsed=null;
    try{parsed=JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g,""))}catch(e){}
    const v=core.validateIntent(parsed);
    if(v.ok)return v.intent;
    if(attempt>=1)break; // one retry for malformed output
  }
  throw new GeminiError("invalid_model_output","The model's answer didn't make sense. Try saying it another way.");
}
return{DEFAULT_MODEL,parseIntent,explain,GeminiError};
});
