// MoTa's settings for everyone (lib/appset.js): what the admin can set, what it means for a person, and that the rules, the app
// and this list speak of the same things.
"use strict";
const{test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const S=require("../lib/appset.js"),read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),app=read("index.html"),rules=read("firestore.rules");
const none=S.clean(null);

test("nothing written: everything is as MoTa came",()=>{
  for(const x of[null,undefined,[],"x",{},{feat:null,show:[],open:"all",theme:5}]){const c=S.clean(x);assert.deepEqual(c,{feat:{},show:{},open:{}});assert.equal(S.isEmpty(c),true)}
  for(const k of S.FEATS){assert.equal(S.offered(none,k,false),true);assert.equal(S.starts(none,k),k==="agent")}
  assert.deepEqual(Object.keys(S.SHOW).filter(k=>!S.shown(none,k,false)),["tasks"]);assert.equal(S.shown(none,"tasks",true),true);
  // a phone keeps the look it had until the admin writes one
  assert.equal(S.look(none,"glow","off","auto"),"off");assert.equal(S.look(none,"glow",null,"auto"),"auto");assert.equal(S.look(none,"theme","plum","olive"),"plum");
});
test("only what may be there is kept, and what's the same as it came isn't written",()=>{
  const c=S.clean({feat:{shop:"me",mfs:"on",cash:"add",agent:"on",boat:"me",emi:"maybe",agentmode:"on"},show:{lock:false,about:true,tasks:true,x:false},open:{theme:false,glow:false,light:true},theme:"plum",glow:"green",light:"off",model:"gemini-3.5-flash-lite",note:"hi"});
  assert.deepEqual(c,{feat:{shop:"me",mfs:"on"},show:{lock:false,tasks:true},open:{theme:false,light:true},theme:"plum",light:"off",model:"gemini-3.5-flash-lite"});assert.equal(S.isEmpty(c),false);
  for(const m of["","a b","<b>x</b>","x".repeat(80),"../x"])assert.equal(S.clean({model:m}).model,undefined,m);
});
test("only me: hidden from people, with what can't work without it, and never from the admin",()=>{
  const needs={live:[],livemess:["live","mess"],work:["live"]},c=S.clean({feat:{live:"me"}});
  assert.deepEqual(["live","livemess","work","mess","shop"].map(k=>S.offered(c,k,false,needs)),[false,false,false,true,true]);assert.ok(S.FEATS.every(k=>S.offered(c,k,true,needs)));
  assert.equal(S.shown(S.clean({show:{lock:false}}),"lock",false),false);assert.equal(S.shown(S.clean({show:{lock:false}}),"lock",true),true);
});
test("the look: the admin's for everyone, or what a new person starts with where people can choose",()=>{
  const shut=S.clean({theme:"plum",open:{theme:false}}),open=S.clean({theme:"plum"});
  assert.equal(S.look(shut,"theme","orange","olive"),"plum");assert.equal(S.look(open,"theme","orange","olive"),"orange");assert.equal(S.look(open,"theme",null,"olive"),"plum");assert.equal(S.look(open,"theme","glass","olive"),"plum");
  assert.equal(S.look(S.clean({glow:"off"}),"glow","on","auto"),"off");assert.equal(S.look(S.clean({glow:"off",open:{glow:true}}),"glow","on","auto"),"on");
});
test("the app, the rules and this list have the same things",()=>{
  const FEATS=[.../const FEATS=\[([\s\S]*?)\]\];/.exec(app)[1].matchAll(/^\s*\["(\w+)","/gm)].map(m=>m[1]);assert.deepEqual(S.FEATS.slice().sort(),FEATS.sort());
  const v=/function validApp\(d\) \{([\s\S]*?)\n    \}/.exec(rules)[1];for(const x of S.STATES)assert.ok(v.includes("'"+x+"'"),x);for(const k in S.LOOKS)assert.ok(v.includes("in ["+S.LOOKS[k].map(x=>"'"+x+"'").join(", ")+"]"),k);
  assert.ok(Object.keys(S.OPEN).every(k=>k in S.LOOKS));
  // the owner's address is nowhere in the code or the rules: who is an admin is only in the database
  for(const f of["index.html","firestore.rules","lib/appset.js","lib/admin-ui.js","README.md","AGENT.md"])assert.ok(!/[\w.+-]+@(gmail|googlemail)\.com/i.test(read(f)),f);
});
