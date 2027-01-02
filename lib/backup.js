/* MoTa backup: the whole ledger as one JSON file (with what the agent was asked to remember, when there's any), the checks a file passes before it is written back, and the
   small pieces of the Google Drive upload that can be tested without a browser. Browser global MoTaBackup; Node module. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaBackup=factory()})(this,function(){
"use strict";
// the fields an entry may have (the same list the Firestore rules allow)
const KEYS=["type","createdAt","date","amount","desc","party","expr","returnDate","settled","name","members","items","projectId",
  "repayments","source","operationId","createdBy","accountId","kind","opening","limit","billDay","dueDay","maturity","from","to",
  "transferId","cardId","months","split","payments","day","entryType","done","auto","cat","deposits",
  "days","classes","was","skip","till","rounds","slots","once","place","ways","pin","studentId","forMonth","claim","photo","cost","ship","via","state","doneOn","paidOut","shop","paidBy",
  "time","every","did","steps","star"];
const TYPES=["earning","micro","macro","loanIn","loanOut","project","account","transfer","emi","budget","recurring","goal","student","sale","shopcost","shopteam","task"];
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const MAX_ENTRIES=20000;

// only the known fields; an agent-written entry is re-stamped with the account it is restored into
function clean(e,uid){
  const d={};for(const k of KEYS)if(e[k]!==undefined)d[k]=e[k];
  if(d.source==="ai_agent"&&uid)d.createdBy=uid;
  return d;
}
// facts: what the agent remembers (agent/memory.js). Without any, the file is the same as before there was a memory
function makeBackup(entries,now,facts){
  const list=(entries||[]).filter(e=>e&&typeof e.id==="string"&&ID.test(e.id)).map(e=>Object.assign({id:e.id},clean(e)));
  return Object.assign({app:"MoTa",version:1,exportedAt:new Date(now==null?Date.now():now).toISOString(),count:list.length,entries:list},
    facts&&facts.length?{memory:facts.map(f=>{const o=Object.assign({},f);delete o.id;return o})}:{});
}
// "MoTa backup 2026-12-14.json"
function fileName(kind,isoDay,ext){return "MoTa "+kind+" "+isoDay+"."+ext}

function validEntry(e){
  if(!e||typeof e!=="object"||Array.isArray(e))return false;
  if(typeof e.id!=="string"||!ID.test(e.id)||!TYPES.includes(e.type))return false;
  if(!["project","account","shopteam","task"].includes(e.type)&&!(typeof e.amount==="number"&&e.amount>0&&e.amount<1e11))return false;
  if(e.date!=null&&!(e.date===""||/^\d{4}-\d{2}-\d{2}$/.test(e.date)))return false;
  return true;
}
/* text of a backup file -> {ok:true, entries, skipped, exportedAt} or {ok:false, error}.
   A file from MoTa's "Download backup" is {app:"MoTa", entries:[...]}; a bare list of entries is accepted too. */
function parseBackup(text,{uid}={}){
  let data;
  try{data=JSON.parse(String(text).replace(/^﻿/,""))}catch(e){return{ok:false,error:"This isn't a MoTa backup file (it isn't valid JSON)."}}
  const list=Array.isArray(data)?data:data&&data.app==="MoTa"&&Array.isArray(data.entries)?data.entries:null;
  if(!list)return{ok:false,error:"This isn't a MoTa backup file."};
  if(data.version>1)return{ok:false,error:"This backup was made by a newer MoTa. Reload the page to update, then try again."};
  if(list.length>MAX_ENTRIES)return{ok:false,error:"This file has more than "+MAX_ENTRIES+" entries, which is more than MoTa can restore at once."};
  const byId=new Map();let skipped=0;
  for(const e of list){if(validEntry(e))byId.set(e.id,Object.assign({id:e.id},clean(e,uid)));else skipped++}
  if(!byId.size)return{ok:false,error:list.length?"None of the entries in this file look right, so nothing can be restored.":"This backup has no entries."};
  // the memory is checked by agent/memory.js when it's restored
  return{ok:true,entries:[...byId.values()],memory:Array.isArray(data.memory)?data.memory.slice(0,200):[],skipped,exportedAt:typeof data.exportedAt==="string"?data.exportedAt:""};
}
// key order doesn't matter when comparing entries
function stable(v){
  if(Array.isArray(v))return "["+v.map(stable).join(",")+"]";
  if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";
  return JSON.stringify(v);
}
/* what a restore will do: entries are added or updated by id, nothing is deleted.
   An id that already holds a different kind of entry is left alone (the rules refuse a type change). */
function planRestore(current,incoming){
  const now=new Map((current||[]).map(e=>[e.id,e]));
  const plan={add:[],update:[],same:0,clash:0};
  for(const e of incoming){
    const old=now.get(e.id);
    if(!old)plan.add.push(e);
    else if(old.type!==e.type)plan.clash++;
    else if(stable(clean(old))===stable(clean(e)))plan.same++;
    else plan.update.push(e);
  }
  return plan;
}

/* Google Drive: one multipart upload (metadata + file). */
function driveMultipart(meta,content,boundary){
  return "--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(meta)+"\r\n--"+boundary+
    "\r\nContent-Type: application/json\r\n\r\n"+content+"\r\n--"+boundary+"--";
}
// an error reply from Google's APIs -> what went wrong, in a word
function driveProblem(status,body){
  const err=body&&body.error||{},s=JSON.stringify(err);
  if(status===401)return"auth";
  if(/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(s))return"disabled";
  if(/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient authentication scopes/i.test(s))return"scope";
  if(/storageQuotaExceeded/.test(s))return"full";
  if(status===429||/rateLimitExceeded|userRateLimitExceeded/.test(s))return"busy";
  return"other";
}
return{KEYS,TYPES,MAX_ENTRIES,clean,makeBackup,fileName,validEntry,parseBackup,planRestore,stable,driveMultipart,driveProblem};
});
