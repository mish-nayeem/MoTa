#!/usr/bin/env node
// MoTa local agent service: the only thing that talks to Ollama.
// Browser -> this service (loopback, allowed origins, Firebase sign-in + pairing token) -> Ollama on loopback.
"use strict";
const http=require("http");
const crypto=require("crypto");
const fs=require("fs");
const path=require("path");
const{validateIntent,INTENT_JSON_SCHEMA,validISO}=require("../agent/core.js");
const{buildMessages}=require("./prompt.js");
const{createVerifier}=require("./firebase-auth.js");

function loadEnvFile(file){
  if(!fs.existsSync(file))return;
  for(const line of fs.readFileSync(file,"utf8").split(/\r?\n/)){
    const m=/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if(m&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,"$2");
  }
}

function config(env){
  return{
    host:env.HOST||"127.0.0.1",
    port:+(env.PORT||8787),
    ollamaUrl:(env.OLLAMA_URL||"http://127.0.0.1:11434").replace(/\/$/,""),
    model:env.OLLAMA_MODEL||"qwen2.5:3b",
    projectId:env.FIREBASE_PROJECT_ID||"money-ledger-fdda7",
    origins:(env.ALLOWED_ORIGINS||"https://mish-nayeem.github.io,http://localhost:8000,http://127.0.0.1:8000").split(",").map(s=>s.trim()).filter(Boolean),
    extraHosts:(env.ALLOWED_HOSTS||"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean),
    emulator:!!env.FIREBASE_AUTH_EMULATOR_HOST,
    timeoutMs:+(env.OLLAMA_TIMEOUT_MS||90000),
    sessionDays:+(env.SESSION_DAYS||30),
    ratePerMin:+(env.RATE_LIMIT_PER_MIN||30),
    pairPerMin:10
  };
}

const CODE_ALPHABET="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode=()=>Array.from(crypto.randomBytes(8),b=>CODE_ALPHABET[b%CODE_ALPHABET.length]).join("");

function createServer(cfg,deps={}){
  const verify=deps.verify||createVerifier({projectId:cfg.projectId,emulator:cfg.emulator});
  const log=deps.log||(m=>console.log(m));
  const fetchImpl=deps.fetch||fetch;
  const sessions=new Map(); // sha256(token) -> {uid,expires,hits:[]}
  let pairing={code:newCode(),fails:0};
  const showCode=()=>log("\n  Pairing code: "+pairing.code+"\n  Enter it in MoTa → Agent → Connect. It works once.\n");
  const rotate=()=>{pairing={code:newCode(),fails:0};showCode()};
  const pairHits=[];
  let health={at:0,value:null};

  const loopback=new Set(["127.0.0.1","localhost","[::1]"]);
  function hostOk(req){
    const h=String(req.headers.host||"").toLowerCase(),name=h.replace(/:\d+$/,"");
    return loopback.has(name)||cfg.extraHosts.includes(h)||cfg.extraHosts.includes(name);
  }
  function cors(req,res){
    const o=req.headers.origin;
    if(o&&cfg.origins.includes(o)){
      res.setHeader("Access-Control-Allow-Origin",o);res.setHeader("Vary","Origin");
      res.setHeader("Access-Control-Allow-Headers","Authorization, Content-Type, X-MoTa-Session");
      res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");
      res.setHeader("Access-Control-Max-Age","600");
      if(req.headers["access-control-request-private-network"]==="true")res.setHeader("Access-Control-Allow-Private-Network","true");
      return true;
    }
    return false;
  }
  const send=(res,code,obj)=>{res.writeHead(code,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(obj))};
  const fail=(res,code,error,message)=>send(res,code,{error,message});
  function readJson(req,limit=32768){
    return new Promise((resolve,reject)=>{
      let size=0;const chunks=[];
      let over=false;
      req.on("data",c=>{if(over)return;size+=c.length;if(size>limit){over=true;reject(Object.assign(new Error("Message too large."),{status:413,code:"too_large"}))}else chunks.push(c)});
      req.on("end",()=>{if(over)return;try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")||"{}"))}catch(e){reject(Object.assign(new Error("Bad JSON."),{status:400,code:"bad_request"}))}});
      req.on("error",reject);
    });
  }
  const rate=(arr,limit)=>{const now=Date.now();while(arr.length&&arr[0]<now-60000)arr.shift();if(arr.length>=limit)return false;arr.push(now);return true};
  const hash=t=>crypto.createHash("sha256").update(t).digest("hex");

  async function user(req){
    const m=/^Bearer (.+)$/.exec(req.headers.authorization||"");
    if(!m)throw Object.assign(new Error("Sign in to MoTa first."),{status:401,code:"not_signed_in"});
    try{return await verify(m[1])}catch(e){throw Object.assign(new Error("Your sign-in couldn't be checked. Sign in again."),{status:401,code:"bad_sign_in"})}
  }

  async function ollamaTags(){
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),4000);
    try{const r=await fetchImpl(cfg.ollamaUrl+"/api/tags",{signal:ctl.signal});if(!r.ok)throw new Error("HTTP "+r.status);return(await r.json()).models||[]}
    finally{clearTimeout(t)}
  }
  const hasModel=(models,name)=>models.some(m=>m.name===name||m.model===name||m.name===name+":latest");
  async function checkHealth(force){
    if(!force&&health.value&&Date.now()-health.at<10000)return health.value;
    let v;
    try{const models=await ollamaTags();v={status:hasModel(models,cfg.model)?"ready":"model_missing",model:cfg.model}}
    catch(e){v={status:"ollama_offline",model:cfg.model}}
    health={at:Date.now(),value:v};return v;
  }

  async function callModel(body){
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),cfg.timeoutMs);
    let r;
    try{
      r=await fetchImpl(cfg.ollamaUrl+"/api/chat",{method:"POST",signal:ctl.signal,headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:cfg.model,messages:buildMessages(body),format:INTENT_JSON_SCHEMA,stream:false,keep_alive:"15m",options:{temperature:0,num_ctx:8192}})});
    }catch(e){
      health.at=0;
      if(e.name==="AbortError")throw Object.assign(new Error("The model took too long to answer. Try again, or use a smaller model."),{status:504,code:"timeout"});
      throw Object.assign(new Error("Ollama isn't running. Start it and try again."),{status:503,code:"ollama_offline"});
    }finally{clearTimeout(t)}
    if(r.status===404){health.at=0;throw Object.assign(new Error("Model "+cfg.model+" isn't installed. Run: ollama pull "+cfg.model),{status:503,code:"model_missing"})}
    if(!r.ok)throw Object.assign(new Error("Ollama returned an error ("+r.status+")."),{status:502,code:"ollama_error"});
    const data=await r.json().catch(()=>null);
    let parsed=null;
    try{parsed=JSON.parse(data&&data.message&&data.message.content)}catch(e){}
    return validateIntent(parsed);
  }

  function checkParseBody(b){
    if(!b||typeof b!=="object")return"bad body";
    if(!validISO(b.today))return"today must be YYYY-MM-DD";
    if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>8)return"messages must have 1 to 8 items";
    for(const m of b.messages){
      if(!m||!["user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>1000)return"bad message";
      if(Object.keys(m).some(k=>k!=="role"&&k!=="content"))return"bad message";
    }
    if(b.messages[b.messages.length-1].role!=="user")return"last message must be from the user";
    if(b.pending!=null){const v=validateIntent(b.pending);if(!v.ok)return"bad pending draft";b.pending=v.intent}
    if(Object.keys(b).some(k=>!["today","messages","pending"].includes(k)))return"unexpected field";
    return null;
  }

  const server=http.createServer(async(req,res)=>{
    try{
      if(!hostOk(req))return fail(res,421,"bad_host","Unknown host.");
      const allowed=cors(req,res);
      if(req.headers.origin&&!allowed)return fail(res,403,"origin_not_allowed","This site isn't allowed to use the agent. Add it to ALLOWED_ORIGINS.");
      if(req.method==="OPTIONS"){res.writeHead(allowed?204:403);return res.end()}
      const url=new URL(req.url,"http://x");

      if(req.method==="GET"&&url.pathname==="/health"){
        const h=await checkHealth(url.searchParams.has("refresh"));
        return send(res,200,{service:"mota-agent",status:h.status,model:h.model});
      }
      if(req.method==="POST"&&url.pathname==="/pair"){
        if(!allowed)return fail(res,403,"origin_not_allowed","Open MoTa in the browser to pair.");
        if(!rate(pairHits,cfg.pairPerMin||10))return fail(res,429,"rate_limited","Too many tries. Wait a minute.");
        const u=await user(req),b=await readJson(req,1024);
        const code=String(b.code||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
        const a=Buffer.from(code),e=Buffer.from(pairing.code);
        if(a.length!==e.length||!crypto.timingSafeEqual(a,e)){
          if(++pairing.fails>=5){log("Too many wrong pairing codes; making a new one.");rotate()}
          return fail(res,403,"bad_code","That pairing code isn't right. Check the code in the agent window.");
        }
        const token=crypto.randomBytes(32).toString("base64url");
        sessions.set(hash(token),{uid:u.uid,expires:Date.now()+cfg.sessionDays*864e5,hits:[]});
        log("Paired with "+(u.email||u.uid)+".");rotate();
        return send(res,200,{token,expiresAt:Date.now()+cfg.sessionDays*864e5,model:cfg.model});
      }
      if(req.method==="POST"&&url.pathname==="/parse"){
        if(!allowed)return fail(res,403,"origin_not_allowed","Open MoTa in the browser to use the agent.");
        const u=await user(req);
        const tok=String(req.headers["x-mota-session"]||""),s=tok&&sessions.get(hash(tok));
        if(!s||s.expires<Date.now()||s.uid!==u.uid)return fail(res,401,"not_paired","Connect this browser to the agent again with a new pairing code.");
        if(!rate(s.hits,cfg.ratePerMin))return fail(res,429,"rate_limited","Too many messages. Wait a minute.");
        const b=await readJson(req);
        const bad=checkParseBody(b);
        if(bad)return fail(res,400,"bad_request",bad);
        let v=await callModel(b);
        if(!v.ok)v=await callModel(b); // one retry for malformed output
        if(!v.ok)return fail(res,502,"invalid_model_output","The model's answer didn't make sense. Try saying it another way.");
        return send(res,200,{intent:v.intent});
      }
      fail(res,404,"not_found","Not found.");
    }catch(e){
      if(!res.headersSent)fail(res,e.status||500,e.code||"error",e.status?e.message:"Something went wrong in the agent service.");
      if(!e.status)log("Error: "+(e.stack||e));
    }
  });
  return{server,checkHealth,showCode,get pairingCode(){return pairing.code},sessions};
}

if(require.main===module){
  loadEnvFile(path.join(__dirname,".env"));
  const cfg=config(process.env);
  if(!["127.0.0.1","localhost","::1"].includes(cfg.host))console.warn("Warning: HOST="+cfg.host+" makes the agent reachable from other devices. Only do this behind a private, encrypted network.");
  const app=createServer(cfg);
  app.server.listen(cfg.port,cfg.host,async()=>{
    console.log("MoTa agent service on http://"+cfg.host+":"+cfg.port);
    console.log("Allowed sites: "+cfg.origins.join(", "));
    const h=await app.checkHealth(true);
    if(h.status==="ollama_offline")console.log("Ollama isn't reachable at "+cfg.ollamaUrl+". Start Ollama, then reload MoTa.");
    else if(h.status==="model_missing")console.log("Model "+cfg.model+" isn't installed. Run: ollama pull "+cfg.model);
    else console.log("Model "+cfg.model+" is ready.");
    app.showCode();
  });
}
module.exports={createServer,config,loadEnvFile};
