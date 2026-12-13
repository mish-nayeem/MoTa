// Unit tests for agent/gemini.js with a fake Firebase AI Logic model.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const G=require("../agent/gemini.js");
const{FIELDS}=require("../agent/core.js");

const blank=o=>Object.assign(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,null])),o);
const req={today:"2026-12-13",messages:[{role:"user",content:"aj lunch 250"},{role:"assistant",content:"How much?"},{role:"user",content:"250"}],pending:blank({action:"add_expense"})};
// replies: list of strings (model text) or Error objects, used in order
function fake(replies){
  const calls=[];
  const getModel=params=>({generateContent:async r=>{
    calls.push({params,req:r});
    const x=replies.shift();
    if(x instanceof Error)throw x;
    return{response:{text:()=>x}};
  }});
  return{getModel,calls};
}
const sdkError=(code,status,message)=>Object.assign(new Error(message||"x"),{code,customErrorData:status?{status}:undefined});

test("sends the shared prompt, roles, JSON schema and temperature 0",async()=>{
  const f=fake([JSON.stringify(blank({action:"add_expense",amount:250}))]);
  const intent=await G.parseIntent(f.getModel,req,"gemini-test");
  assert.equal(intent.action,"add_expense");assert.equal(intent.amount,250);
  const{params,req:r}=f.calls[0];
  assert.equal(params.model,"gemini-test");
  assert.equal(params.generationConfig.responseMimeType,"application/json");
  assert.equal(params.generationConfig.temperature,0);
  assert.equal(params.generationConfig.responseJsonSchema.additionalProperties,false);
  assert.match(params.systemInstruction,/MoTa/);assert.match(params.systemInstruction,/pending draft/);
  const roles=r.contents.map(c=>c.role);
  assert.ok(roles.every(x=>x==="user"||x==="model"));
  assert.deepEqual(r.contents.slice(-3).map(c=>c.role),["user","model","user"]);
  assert.equal(r.contents.at(-1).parts[0].text,"250");
});
test("uses the default model when none is set",async()=>{
  const f=fake([JSON.stringify(blank({action:"help"}))]);
  await G.parseIntent(f.getModel,req);
  assert.equal(f.calls[0].params.model,G.DEFAULT_MODEL);
});
test("accepts JSON wrapped in a code fence",async()=>{
  const f=fake(["```json\n"+JSON.stringify(blank({action:"help"}))+"\n```"]);
  assert.equal((await G.parseIntent(f.getModel,req)).action,"help");
});
test("malformed or unexpected output: one retry, then a clear error",async()=>{
  let f=fake(["nope",JSON.stringify(blank({action:"help"}))]);
  assert.equal((await G.parseIntent(f.getModel,req)).action,"help");assert.equal(f.calls.length,2);
  f=fake(["nope",JSON.stringify(Object.assign(blank({action:"add_expense"}),{firestore_path:"users/b"})),"x"]);
  await assert.rejects(G.parseIntent(f.getModel,req),e=>e.code==="invalid_model_output");
  assert.equal(f.calls.length,2);
});
test("a model that rejects the schema is retried without it",async()=>{
  const f=fake([sdkError("fetch-error",400,"Invalid JSON payload"),JSON.stringify(blank({action:"help"}))]);
  assert.equal((await G.parseIntent(f.getModel,req)).action,"help");
  assert.ok(f.calls[0].params.generationConfig.responseJsonSchema);
  assert.equal(f.calls[1].params.generationConfig.responseJsonSchema,undefined);
});
test("SDK errors become clear, coded messages",async()=>{
  const cases=[
    [sdkError("api-not-enabled",403,"API not enabled"),"ai_not_enabled"],
    [sdkError("fetch-error",403,"Firebase AI Logic API has not been used in project 1 before or it is disabled"),"ai_not_enabled"],
    [sdkError("fetch-error",429,"Resource exhausted"),"quota"],
    [sdkError("fetch-error",404,"models/x is not found"),"model_missing"],
    [sdkError("fetch-error",403,"Requests from referer are blocked"),"not_allowed"],
    [sdkError("fetch-error",undefined,"Failed to fetch"),"offline"],
    [sdkError("error",500,"boom"),"ai_error"]
  ];
  for(const[err,code]of cases){
    const f=fake([err]);
    await assert.rejects(G.parseIntent(f.getModel,req,"m"),e=>e.code===code&&e.message.length>10,code);
  }
});
test("Google's reason picks the fix and is kept as detail",async()=>{
  const blocked=Object.assign(new Error("Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/p/models/m:generateContent: [403 ] Requests to this API firebasevertexai.googleapis.com method google.firebase.vertexai.v1beta.GenerativeService.GenerateContent are blocked. [{\"reason\":\"API_KEY_SERVICE_BLOCKED\"}]"),
    {code:"fetch-error",customErrorData:{status:403,errorDetails:[{"@type":"type.googleapis.com/google.rpc.ErrorInfo",reason:"API_KEY_SERVICE_BLOCKED"}]}});
  let f=fake([blocked]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m"),e=>{
    assert.equal(e.code,"not_allowed");assert.match(e.message,/Firebase AI Logic API/);
    assert.match(e.detail,/^403 API_KEY_SERVICE_BLOCKED: Requests to this API firebasevertexai/);
    assert.doesNotMatch(e.detail,/Error fetching from|\[\{/);
    return true;
  });
  const referer=Object.assign(new Error("x"),{code:"fetch-error",customErrorData:{status:403,errorDetails:[{reason:"API_KEY_HTTP_REFERRER_BLOCKED"}]}});
  f=fake([referer]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m"),e=>e.code==="not_allowed"&&/website restrictions/.test(e.message));
  const disabled=Object.assign(new Error("x"),{code:"fetch-error",customErrorData:{status:403,errorDetails:[{reason:"SERVICE_DISABLED"}]}});
  f=fake([disabled]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m"),e=>e.code==="ai_not_enabled");
});
test("App Check rejection has its own message and a clean detail line",async()=>{
  // the exact shape the live site got from the real SDK
  const appCheck=Object.assign(new Error("AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/money-ledger-fdda7/models/gemini-3.5-flash-lite:generateContent: [401 ] Firebase App Check token is invalid. (AI/fetch-error)"),
    {code:"fetch-error",customErrorData:{status:401}});
  const f=fake([appCheck]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m"),e=>{
    assert.equal(e.code,"app_check");assert.match(e.message,/App Check/);
    assert.equal(e.detail,"401 Firebase App Check token is invalid.");
    return true;
  });
});
test("a request that never answers times out with a clear error",async()=>{
  const getModel=()=>({generateContent:()=>new Promise(()=>{})});
  const t0=Date.now();
  await assert.rejects(G.parseIntent(getModel,req,"m",50),e=>e.code==="timeout"&&/didn't answer in time/.test(e.message));
  assert.ok(Date.now()-t0<2000);
});
