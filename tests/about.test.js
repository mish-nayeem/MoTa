// About the app (lib/about.js): everything the app has is on it, what it says about the two totals is what the money engine
// does, and its text is short plain English with the names the buttons really have.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
global.window={};
require("../lib/info.js");
const HOW=global.window.MoTaInfo.HOW,A=require("../lib/about.js"),core=require("../agent/core.js"),AC=require("../lib/accounts.js"),claims=require("../lib/claims.js");
const {G,N,E,W}=A,app=read("index.html");
test("every feature that has an i is on the page, in a part of its own",()=>{
  const has=new Set(Object.values(N).map(n=>n.how));for(const k of Object.keys(HOW))assert.ok(has.has(k),k+" is missing");
  const FEATS=[.../const FEATS=\[([\s\S]*?)\]\];/.exec(app)[1].matchAll(/^\s*\["(\w+)","/gm)].map(m=>m[1]);
  for(const k in N){const n=N[k];assert.ok(G[n.g],k);assert.ok(n.how?HOW[n.how]:n.lead&&n.steps,k);assert.ok(!n.feat||n.feat==="acct"||FEATS.includes(n.feat),k+" "+n.feat);assert.ok(n.g==="total"||n.T.length===2,k);
    if(FEATS.includes(k))assert.equal(n.feat,k)}
  for(const p in G)assert.ok(fs.existsSync(path.join(__dirname,"..","metal","card-"+G[p][2]+".webp")));
  for(const k in N)assert.ok(fs.existsSync(path.join(__dirname,"..","metal","card-"+A.metalOf(k)+".webp")),k);
});
test("the ways lead somewhere, down the map, once each",()=>{
  const parts=Object.keys(G),at=k=>parts.indexOf(A.part(k)||N[k].g),seen=new Set();
  for(const e of E){for(const k of [e[0],e[1]])assert.ok(A.part(k)?G[A.part(k)]:N[k],k);assert.ok(["","+","-","*"].includes(e[2]));if([e[0],e[1]].every(k=>A.part(k)||N[k].map!==0))assert.ok(at(e[0])<=at(e[1]),e[0]+" > "+e[1]);
    const id=e[0]+">"+e[1];assert.ok(!seen.has(id),id);seen.add(id);
    if(e[4].g)assert.ok(E.some(x=>x[0]===e[4].g||x[1]===e[4].g),"told on the map as "+e[4].g)}
  for(const k in N){const t=A.told(k);assert.equal(new Set(t.map(x=>x.k+x.out)).size,t.length,k+" says something twice");if(!t.length)assert.ok(["work","goal"].includes(k)||N[k].g==="look",k+" isn't connected to anything")}
});
test("the text is plain, short and in English, and names buttons that exist",()=>{
  const all=[...Object.values(N).flatMap(n=>[n.n,n.s||"",n.lead||"",...(n.steps||[]).flat(),...(n.T||[]).map(t=>t[1])]),...Object.values(G).flatMap(g=>g.slice(0,2)),...E.map(e=>e[3]),...W.flatMap(w=>[w[0],w[1][1],w[2][1],w[3]]),...A.VIEWS.flatMap(v=>v.slice(1)),...Object.keys(N).flatMap(k=>A.told(k).map(x=>x.t))];
  for(const x of all){assert.ok(x.length<=150,"too long: "+x);assert.ok(!/[\u0980-\u09ff]|\p{Extended_Pictographic}|\u2014/u.test(x),x);assert.ok(!/<(?!\/?b>)/.test(x),x)}
  const code=["lib/room-ui.js","lib/room-types-ui.js","lib/tuition-ui.js","lib/shop-ui.js","lib/claims-ui.js","lib/tasks-ui.js"].map(read).join("\n")+app;
  for(const x of all)for(const m of x.matchAll(/<b>(.*?)<\/b>/g))if(!["expense","earning"].includes(m[1]))assert.ok(code.includes(m[1]),"no button called "+m[1]);
  for(const w of W){assert.ok(N[w[1][0]]&&N[w[2][0]],w[0]);assert.match(w[0],/\?$/)}
});
// the signs beside "Left this month" and "Net worth", against the engine that counts them on Home and on Accounts
test("what it says a feature does to the two totals is what happens to them",()=>{
  const day="2026-12-10",base=[{id:"b",type:"account",kind:"bank",opening:50000},{id:"c",type:"account",kind:"cash",opening:1000},{id:"s",type:"account",kind:"savings",opening:0},{id:"k",type:"account",kind:"card",opening:-3000,limit:50000}];
  const tot=l=>({left:core.monthTotals(l,"2026-12").leftP,net:AC.summarize(l,day).netP+l.reduce((t,e)=>t+(e.type==="loanOut"?1:e.type==="loanIn"?-1:0)*core.outstandingPoisha(e),0)});
  const was=tot(base),did=(...x)=>{const t=tot(base.concat(x.map((e,i)=>Object.assign({id:"n"+i,date:day},e))));return[Math.sign(t.left-was.left),Math.sign(t.net-was.net)]},says=k=>N[k].T.map(t=>({"+":1,"-":-1,"0":0})[t[0]]);
  const same=(k,...x)=>assert.deepEqual(did(...x),says(k),k);
  same("expense",{type:"micro",amount:100,accountId:"b"});same("expense",{type:"macro",amount:100,accountId:"k"});same("earning",{type:"earning",amount:100,accountId:"b"});
  same("transfer",{type:"transfer",from:"b",to:"s",amount:500});same("paybill",{type:"transfer",from:"b",to:"k",amount:500});
  same("cashout",{type:"transfer",from:"b",to:"c",amount:500},{type:"micro",amount:9.25,accountId:"b"});
  same("loan",{type:"loanOut",amount:700,accountId:"b"});same("loan",{type:"loanIn",amount:700,accountId:"b"});same("loan",{type:"loanOut",amount:700,accountId:"b",repayments:[{date:day,amount:200,accountId:"b"}]});
  same("claims",Object.assign(claims.toClaim({type:"micro",amount:300,expr:"300",accountId:"b",desc:"Taxi"},"Office"),{date:day}));
  same("emi",{type:"emi",name:"Phone",amount:2500,months:12});same("tuition",{type:"earning",amount:3000,accountId:"c",studentId:"x",forMonth:"2026-12"});
  for(const k of ["project","mess"])same(k,{type:"project",name:"Trip",members:[{name:"Rafi"},{name:"Joy"}],items:[{label:"Hotel",amount:900,paidBy:"Rafi"}],split:k==="mess"?"meals":""});
  same("shop",{type:"sale",name:"Shirt",amount:900,cost:500,ship:60,state:"done",repayments:[{date:day,amount:900}]});same("due",{type:"recurring",name:"Rent",amount:8000,day:28,entryType:"macro"});
  same("goal",{type:"goal",name:"Laptop",amount:60000,deposits:[{date:day,amount:2000}]});same("budget",{type:"budget",name:"Food",amount:5000});
  for(const [k,kind] of [["cash","cash"],["mfs","mfs"],["bank","bank"],["savings","savings"]])same(k,{type:"account",kind,opening:400});same("card",{type:"account",kind:"card",opening:-400});
  // the ones W promises: savings moves neither, a phone paid from the bank takes from both
  assert.deepEqual(did({type:"transfer",from:"b",to:"s",amount:500}),[0,0]);assert.deepEqual(did({type:"macro",amount:20000,accountId:"b"}),[-1,-1]);
});
