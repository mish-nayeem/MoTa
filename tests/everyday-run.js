#!/usr/bin/env node
// Runs the messages of agent/everyday.js the way agSend does in index.html, with the AI's part given: what each one ends with.
// Used by opens.test.js. By itself it writes EVERYDAY.md:  node tests/everyday-run.js
"use strict";
const A=require("../agent/core.js"),O=require("../agent/opens.js"),E=require("../agent/eval.js"),K=require("../agent/guide.js"),M=require("../agent/mode.js"),W=require("../agent/tuition.js"),D=require("../agent/everyday.js"),{B,FEATS}=require("./guidebook.js");
const ROOMS=[{id:"r1",name:"BBQ Night",type:"party"},{id:"r2",name:"Wedding shoot",type:"work"},{id:"r3",name:"Flat 5B",type:"mess"}],label=k=>(FEATS.find(f=>f[0]===k)||["",k])[1];
const where=o=>{const on=o.on||(()=>true);return{entries:o.entries||E.ALL,today:E.TODAY,on,has:o.has||(()=>true),rooms:on("live")||on("work")||on("livemess")?o.rooms||ROOMS:[],couriers:()=>["Pathao"],
  topic:t=>{const k=K.find(t,B)[0],x=k&&K.open(k,B,on);return k?{act:x?x.act:"",n:!x?"":x.act.startsWith("feat:")?label(B.topics[k].feat):x.n,feat:B.topics[k].feat||""}:null}}};
const off=(o,k)=>!o.on||o.on(k)?"":label(k)+(o.has&&!o.has(k)?" isn't available in MoTa yet.":" is turned off. Turn it on, and I'll go on with this.");
const ctx=(o,texts,extras)=>Object.assign({entries:o.entries||E.ALL,today:E.TODAY,now:"12:00",texts,shopOn:!o.on||o.on("shop"),tuitionOff:off(o,"tuition"),tasksOff:off(o,"tasks")},extras);
// {end:"answer"|"preview"|"form"|"page"|"offer"|"guide"|"looks"|"cant"|"ask", what, text, asked: what it asked first}
function run(text,intent,o={}){
  const guide=()=>{const k=K.find(text,B)[0];return k?{end:"guide",what:k,text:K.card(k,B,s=>s)}:{end:"cant",text:"I couldn't find that in MoTa's guide."}};
  const open=r=>r.off?{end:"offer",what:r.off+" "+r.feat,text:O.offLine(r,label(r.feat)),r}:{end:r.pre&&r.filled?"form":/:(new|cost|got|edit|took|put|pay)$/.test(r.go)?"form":"page",what:r.go==="more"?r.id:r.go,text:O.line(r),r};
  if(A.isAppQuestion(text))return guide();
  const c=where(o);
  if(o.mode&&M.surely(text)){const r=O.find(text,{action:"look_up"},c);return r&&!r.ask&&(r.pre||r.off)?open(r):{end:"looks",text:""}}
  let i=W.wayIntent(A.blankIntent(intent),text);const w=O.route(A.normNumbers(text),i,c);
  if(w.intent)i=w.intent;
  if(w.do==="open")return o.mode&&w.r.ask&&!w.r.off&&!w.r.pre&&!w.r.go.startsWith("room:")?{end:"looks",text:""}:open(w.r);
  if(w.do==="guide")return guide();
  if(w.do==="near")return{end:w.r.go&&w.r.go.act==="agmode:"?"offer":"cant",text:w.r.text};
  if(i.action==="look_up")return{end:"looks",text:""};
  const asked=[],x={};
  for(let n=0;n<4;n++){
    const r=A.plan(i,ctx(o,[text],x));
    if(r.kind==="answer")return r.room?{end:"page",what:"room:open",text:r.text}:r.off?{end:"offer",what:"on "+r.off,text:r.text}:{end:r.nav?"page":"answer",what:r.nav?r.nav.tab:"",text:r.text,asked};
    if(r.kind==="preview")return{end:"preview",what:r.draft.type,text:A.describeDraft(r.draft).map(y=>y.join(": ")).join(" · "),draft:r.draft,asked};
    if(r.intent)i=r.intent;if(r.loanId)x.loanId=r.loanId;if(r.extras)Object.assign(x,r.extras);
    // the day, a fee and a balance are answered, as anyone would; anything else it asks is where the message ends
    asked.push(r.question);const f=r.field;
    if(f==="date"){i=Object.assign({},i,{date:E.TODAY},i.items?{items:i.items.map(y=>y.date?y:Object.assign({},y,{date:E.TODAY}))}:{});x.confirmedDates=[E.TODAY]}
    else if(f==="fee")x.feeP=0;else if(f==="balance")x.balanceP=50000;
    else return{end:"ask",what:f,text:r.question,choices:r.choices,asked};
  }
  return{end:"ask",text:asked.join(" / "),asked};
}
// does it end the way the list says?
const good=(r,end)=>end instanceof RegExp?["answer","page"].includes(r.end)&&end.test(r.text):end==="looks it up"?r.end==="looks":(([how,what])=>how==="opens"?["form","page"].includes(r.end)&&(what==="language"?/^lang:/.test(r.what):r.what===what):how==="guide"?r.end==="guide"&&r.what===what:r.end===how&&r.what===what)(end.split(" "));
const ENDS=["answer","preview","form","page","guide","looks"];
module.exports={run,good,ENDS,ROOMS,label,D,FEATS};
// the table of EVERYDAY.md: every message and what it ended with
const HOW={answer:"Answer",preview:"Preview",form:"Form",page:"Page",guide:"Answer from the guide",looks:"Looked up in Agent mode",offer:"Offers to turn it on",cant:"CAN\u2019T",ask:"QUESTION"};
function table(){
  const N={};for(const m of D.each()){const r=run(m.text,m.intent,{mode:m.feat==="agentmode"});N[r.end]=(N[r.end]||0)+1}
  const L=["# Three everyday messages for every feature","","Written by `node tests/everyday-run.js` from the list in `agent/everyday.js`; don't change it here. `tests/opens.test.js` runs every message in all three languages, with what the AI should make of it and again with the AI not understanding it. What Gemini really makes of them is measured with `node agent/eval.js list`.","",
    "Of "+D.each().length+" messages: "+Object.entries(N).map(([k,n])=>n+" "+HOW[k].toLowerCase()).join(", ")+".",""];
  for(const[f,l]of Object.entries(D.SAY)){L.push("## "+label(f),"","| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |","|---|---|---|---|---|---|");
    l.forEach(([say],n)=>{const all=D.each().filter(m=>m.feat===f&&m.n===n),o={mode:f==="agentmode"},r=all.map(m=>run(m.text,m.intent,o)),u=all.map(m=>run(m.text,{action:"unsupported",unsupported_kind:"other"},o)),one=(x,g)=>[...new Set(x.map(g))].join(" / "),cell=s=>String(s).replace(/\|/g,"\\|").replace(/\s*\n\s*/g," · ");
      const t=r[0].text;L.push("| "+say.map(cell).join(" | ")+" | "+one(r,x=>HOW[x.end])+(r[0].asked&&r[0].asked.length?", after asking "+r[0].asked.map(q=>"\u201c"+q.replace(/\s*\([^)]*\)\s*$/,"")+"\u201d").join(", "):"")+" | "+cell(t.length>130?t.slice(0,127)+"…":t||"Reads your entries, then answers")+" | "+one(u,x=>HOW[x.end]+(x.end==="form"||x.end==="page"?": "+x.text.replace(/^I opened ([^.]+?)(?: with .*)?\..*$/s,"$1"):""))+" |")});
    L.push("")}
  return L.join("\n");
}
module.exports.table=table;
if(require.main===module&&process.argv[2]!=="try"){require("node:fs").writeFileSync(require("node:path").join(__dirname,"..","EVERYDAY.md"),table());console.log("EVERYDAY.md written.")}
if(require.main===module&&process.argv[2]==="try"){
  const UN=A.blankIntent({action:"unsupported",unsupported_kind:"other"});
  for(const m of D.each()){const mode=m.feat==="agentmode",r=run(m.text,m.intent,{mode}),u=run(m.text,UN,{mode});
    const a=good(r,m.end),b=ENDS.includes(u.end);if(a&&b&&!process.argv[3])continue;
    console.log((a?"ok  ":"BAD ")+m.feat+" “"+m.text+"” want "+m.end+" → "+r.end+" "+(r.what||"")+" | "+r.text.replace(/\n/g," / ").slice(0,110)+"\n      AI lost: "+(b?"ok ":"BAD ")+u.end+" "+(u.what||"")+" | "+u.text.replace(/\n/g," / ").slice(0,90))}
}
