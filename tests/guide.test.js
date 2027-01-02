// Questions about the app itself (agent/guide.js): which messages are one, that every feature can be found and told about with a
// way that is really on the screens, and that only the question and this guide go to Gemini.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
global.window={};
require("../lib/info.js");
const HOW=global.window.MoTaInfo.HOW,ABOUT=require("../lib/about.js"),A=require("../agent/core.js"),P=require("../agent/prompt.js"),K=require("../agent/guide.js"),L=require("../lib/lang.js"),BN=require("../lib/bn.js"),HELP=require("../lib/bn-help.js");
const app=read("index.html"),say=(()=>{const x=L.make(BN);x.add(HELP);return x.t})();
// the lists of the real app, with nothing that draws how a row stands now
const KW=new Function("return "+/const FEAT_KW=(\{[^]*?\});/.exec(app)[1])(),INFO=new Function("return "+/const INFO=(\{[^}]*\})/.exec(app)[1])(),FEATS=new Function("return "+/const FEATS=(\[[^]*?\]\]);/.exec(app)[1])();
// (every other name in them, like how a row stands now, is a stand-in)
const list=(n,SETTINGS)=>new Function("env","with(env)return ("+new RegExp("const "+n+"=(\\(\\)=>\\[[^]*?\\]\\]\\]\\]);").exec(app)[1]+")()")(new Proxy({FEAT_KW:KW,SETTINGS,LANG:null},{has:(o,k)=>typeof k==="string",get:(o,k)=>k in o?o[k]:k===Symbol.unscopables?undefined:()=>""}));
const SET=list("SETTINGS"),MORE=list("MORE",()=>SET),TOP=new Function("return "+/const MORE_TOP=(\[[^]*?\]\]);/.exec(app)[1])();
const sets=SET.flatMap(([,l])=>l),rows=[...sets.map(t=>[t[1],t[2],t[3],true]),...MORE.flatMap(([,l])=>l).filter(t=>!sets.some(x=>x[2]===t[2])&&!["tab:admin"].includes(t[2])).map(t=>[t[1],t[2],t[3],false]),...TOP.slice(0,3).map(t=>[t[1],t[2],"",false])];
const make=(gone,more)=>K.book(Object.assign({HOW,N:ABOUT.N,W:ABOUT.W,names:Object.assign(Object.fromEntries(FEATS.map(f=>[f[0],f[1]])),INFO),rows,feats:FEATS,gone:gone||(()=>false),abilities:A.ABILITIES},more)),B=make(),on=()=>true;

test("a plain question about the app is known without asking the model, and money never is one",()=>{
  for(const t of ["Agent mode off korbo kiavbe","Settings kothay","Settings option ta kothay","Nightmode off kore kivabe","night glow bondho koro","setings khuje pai na","app lock off korbo kmne","backup kivabe nibo","theme change kore kivabe","Where is settings?","How do I turn off Agent mode?","সেটিংস কোথায়?","নাইট মোড বন্ধ করব কীভাবে","ভাষা বদলাব কীভাবে","notification ashe na keno"])assert.ok(A.isAppQuestion(t),t);
  for(const t of ["aj lunch 250","theme park e 500 khoroch","ei mashe koto khoroch?","kothay beshi khoroch holo?","bKash e koto ache","Rahim ke 500 dhar dilam","settings khulo","rat 9 tay summary dio","kivabe khoroch komabo?","amar wifi bill kobe disi","ota delete koro","hello","bKash e taka kom keno","language course er 3000 dilam","backup hard disk kinlam 4500","feature phone kinlam","আজ দুপুরে ২৫০ টাকা খরচ"])assert.ok(!A.isAppQuestion(t),t);
});
test("the feature a question is about is found on the phone",()=>{
  const first=(q,k)=>assert.equal(K.find(q,B)[0],k,q+" -> "+K.find(q,B).slice(0,4));
  for(const[q,k]of [["Agent mode off korbo kiavbe","agentmode"],["Settings kothay","settings"],["Settings option ta kothay","settings"],["Nightmode off kore kivabe","glow"],["app lock off korbo kivabe","lock"],["backup nibo kivabe","backup"],["theme change korbo kivabe","theme"],["language bangla korbo kivabe","lang"],["budget kothay set korbo","budget"],
    ["savings goal kivabe banabo","goal"],["tuition er page kothay","tuition"],["task kivabe add korbo","tasks"],["to do list kothay","tasks"],["নাইট মোড বন্ধ করব কীভাবে","glow"],["সেটিংস কোথায়","settings"],["sign out korbo kivabe","signin"],["cash out er fee kivabe likhbo","cashout"],["wrapped kothay pabo","wrapped"],["EMI kivabe add korbo","emi"],["memory delete korbo kivabe","memory"],["office claim kivabe kore","claims"],["more kothay","more"]])first(q,k);
  assert.deepEqual(K.find("mama kemon acho",B),[]);assert.deepEqual(K.find("",B),[]);
  for(const k in B.topics)assert.ok(K.find(B.topics[k].n,B).includes(k),k+" isn't found by its own name");
});
test("everything the app has is in the guide, with the way to it, and none of it breaks",()=>{
  for(const k of Object.keys(ABOUT.N))assert.ok(B.topics[k],k);
  const t=K.text(B);assert.ok(t.length>20000&&t.length<60000,t.length);assert.doesNotMatch(t,/undefined|\[object|<b>|NaN/);
  for(const[k,p]of [["theme","More → Settings → Theme"],["glow","More → Settings → Night glow"],["lock","More → Settings → App lock"],["agentmode","More → Settings → Agent mode"],["memory","More → Settings → Agent settings → What I remember"],["budget","More → Budgets"],["backup","More → Settings → Backup and export"],["lang","More → Settings → Language"],["settings","More → Settings"],["tuition","More → Tuition"],["transfer","More → Transfer"]])
    assert.equal(B.topics[k].path.join(" → "),p,k);
  // what the general part says a page or a button is called is what it's called
  for(const l of K.GENERAL)assert.deepEqual(K.strange(l.replace(/^.*?(More →)/,"$1"),B.names),[],l);
  // the same words whoever asks: nothing of how this person's app is set goes along
  assert.doesNotMatch(t,/\bNone yet\b|\d+ running|৳\d{1,3},\d{3},/);
  // what the admin took out of the app isn't told about
  const less=make(k=>k==="shop"||k==="lock");assert.ok(!less.topics.shop&&!less.topics.lock);assert.doesNotMatch(K.text(less),/^## (shop|lock) /m);
});
test("a look the owner chose for everyone isn't told as a switch in Settings, and the owner is told where it is",()=>{
  const S=make(k=>k==="glow"||k==="light",{fixed:["glow","light"]}),O=make(()=>false,{fixed:["glow","light"],admin:true});
  assert.match(K.card("glow",S,x=>x),/same for everyone/);assert.ok(!S.topics.glow.path);assert.equal(K.open("glow",S,on),null);assert.doesNotMatch(K.text(S),/Settings → Night glow|Tap the row|Admin/);
  assert.equal(O.topics.glow.path.join(" → "),"More → Admin → How it looks → Night glow");assert.deepEqual(K.open("glow",O,on),{act:"tab:admin",n:"Admin"});assert.match(K.text(O),/you choose it on the Admin page/);
  assert.deepEqual(K.strange("More → Admin → How it looks → Night glow → Off",O.names),[]);assert.deepEqual(K.strange("More → Admin",S.names),["Admin"]);
  for(const b of [S,O])assert.doesNotMatch(K.card("glow",b,say).replace(/MoTa/g,""),/[a-z]{3}/i);
});
test("the button under an answer opens something the app knows how to open",()=>{
  const go=/function moreGo\(act\)\{[^]*?\n\}/.exec(app)[0],pages=new Function("return "+/const PAGE_ORDER=(\[[^\]]*\])/.exec(app)[1])();
  for(const k in B.topics){const o=K.open(k,B,on);if(!o)continue;const[a,v]=o.act.split(":");
    assert.ok(a==="tab"?pages.includes(v):go.includes('"'+a+'"'),k+" "+o.act);if(a==="agmode")assert.ok(["Turn on Agent mode","Turn off Agent mode"].every(x=>app.includes('"'+x+'"')&&say(x)!==x));else assert.ok(o.n&&say("Open "+o.n)!=="Open "+o.n,"no Bangla: Open "+o.n);}
  assert.equal(K.open("glow",B,on).act,"tab:settings");assert.equal(K.open("agentmode",B,on).act,"agmode:");assert.equal(K.open("memory",B,()=>false).act,"agmode:");   // its button is the switch, and says so
  assert.deepEqual(K.open("tuition",B,()=>false),{act:"feat:tuition",n:"Choose features"});assert.equal(K.open("nope",B,on),null);
  assert.ok(!Object.values(K.ACT).some(a=>/^(theme|glow|light|add):/.test(a)));
});
test("without the AI, the answer is the feature's own words and the way to it, in the app's language",()=>{
  assert.equal(K.card("lock",B,x=>x),"A PIN or your fingerprint before MoTa opens on this phone.\nMore → Settings → App lock");
  const b=K.card("settings",B,say);assert.match(b,/আরও → সেটিংস$/);for(const k in B.topics)assert.match(K.card(k,B,say).split("\n")[0],/[\u0980-\u09ff]/,k);
});
test("a way that isn't on the screens is noticed",()=>{
  const bad=t=>K.strange(t,B.names);
  assert.deepEqual(bad("Tap your picture at the top right, then More → Settings → Choose features → Agent mode, and Save."),[]);
  assert.deepEqual(bad("Turn it off: More → Settings → Night glow."),[]);assert.deepEqual(bad("It has three steps.\nNothing to see."),[]);
  assert.deepEqual(bad("Go to More → Settings → Dark mode"),["Dark mode"]);assert.deepEqual(bad("Menu bar → Preferences → Theme"),["Menu bar","Preferences"]);
  const bn=B.names.concat(B.names.map(say));assert.deepEqual(K.strange("উপরে ডানে আপনার ছবিতে চাপুন: "+["More","Settings","Night glow"].map(say).join(" → ")+" থেকে বন্ধ করুন।",bn),[]);
});
// a stand-in for the model: says the next reply, and keeps what it was sent
const fake=(...says)=>{const f={sent:[],params:[],getModel:p=>{f.params.push(p);return{generateContent:async r=>{f.sent.push(JSON.parse(JSON.stringify(r)));const x=says.shift();if(x instanceof Error)throw x;return{response:{text:()=>typeof x==="string"?x:JSON.stringify(x)}}}}}};return f};
const ask=(f,q,o)=>K.ask(Object.assign({getModel:f.getModel,book:B,question:q,lang:"en",say:x=>x,waits:[]},o));
test("with Gemini: the question and the guide go, nothing else, and the answer comes back with its page",async()=>{
  const f=fake({answer:"**Agent mode** turns off in More → Settings → Choose features.\n\nTurn off Agent mode there, then Save.",open:"features"}),r=await ask(f,"Agent mode off korbo kiavbe");
  assert.equal(r.text,"Agent mode turns off in More → Settings → Choose features.\nTurn off Agent mode there, then Save.");assert.equal(r.open,"features");assert.equal(r.calls,1);
  assert.deepEqual(f.sent[0].contents,[{role:"user",parts:[{text:"Agent mode off korbo kiavbe"}]}]);
  const p=f.params[0];assert.equal(p.generationConfig.temperature,0);assert.ok(p.generationConfig.responseJsonSchema.properties.open.anyOf[0].enum.includes("lock"));assert.ok(p.systemInstruction.includes(K.text(B)));assert.match(p.systemInstruction,/can't see the user's entries/);
  // the one before goes along with its answer, so "khuje pai na" makes sense
  const g=fake({answer:"Your picture at the top right.",open:"more"});await ask(g,"khuje pai na to",{talk:[{user:"settings kothay"},{model:"More → Settings"}]});
  assert.equal(g.sent[0].contents.length,3);assert.match(g.sent[0].contents[1].parts[0].text,/More → Settings/);
});
test("with Gemini in Bangla: it's told the names the screens have",async()=>{
  const f=fake({answer:["More","Settings","App lock"].map(say).join(" → "),open:"lock"}),r=await ask(f,"app lock kothay",{lang:"bn",say});
  assert.equal(r.open,"lock");const s=f.params[0].systemInstruction;assert.ok(s.includes("App lock = "+say("App lock")));assert.ok(s.includes("Choose features = "+say("Choose features")));assert.match(s,/Always in Bangla/);
});
test("with Gemini: a way that doesn't exist is asked again once, and never shown",async()=>{
  const f=fake({answer:"Menu → Preferences → Dark mode",open:"theme"},{answer:"Olive, Plum and Orange are dark. Night glow is in More → Settings → Night glow.",open:"glow"}),r=await ask(f,"dark mode off");
  assert.match(r.text,/Orange are dark/);assert.equal(r.calls,2);assert.match(JSON.stringify(f.sent[1]),/aren't names in the guide: Menu, Preferences, Dark mode/);
  const g=await ask(fake({answer:"Menu → Preferences",open:"nope"},{answer:"Menu → Preferences",open:null}),"x");assert.deepEqual(g,{text:"",open:null,calls:2});
  assert.equal((await ask(fake({answer:"It's on Home.",open:"made_up"}),"x")).open,null);assert.equal((await ask(fake("no json","{}"),"x")).text,"");
  const h=fake(Object.assign(new Error("400 schema"),{customErrorData:{status:400}}),{answer:"Fine.",open:null});assert.equal((await ask(h,"x")).text,"Fine.");assert.equal(h.params[1].generationConfig.responseJsonSchema,undefined);
  await assert.rejects(ask(fake(Object.assign(new Error("429 quota"),{customErrorData:{status:429}})),"x"));
});
test("the model can say a message is about the app, and then it isn't a page to open or something to save",()=>{
  assert.ok(A.ACTIONS.includes("app_help"));assert.ok(A.PAGES.includes("settings"));const s=P.SYSTEM||"";if(s)assert.match(s,/app_help/);
  const src=read("agent/prompt.js");assert.match(src,/- app_help: /);assert.match(src,/never the nearest one instead/);
  const pl=A.plan({action:"app_help"},{entries:[],texts:["settings kothay"],today:"2026-12-31"});assert.equal(pl.kind,"answer");
  const o=A.plan({action:"open_page",page:"settings"},{entries:[],texts:["settings khulo"],today:"2026-12-31"});assert.equal(o.nav.tab,"settings");assert.match(o.text,/Opening Settings/);
});
/* Agent mode's tool for it, for a message that also asks about money */
const M=require("../agent/mode.js");
const loop=(steps,o)=>{const seen=[];return M.run(Object.assign({entries:[{id:"x",type:"micro",desc:"Lunch",amount:220,date:"2026-12-28"}],today:"2026-12-29",isLive:()=>false,text:"ei mashe koto khoroch, ar budget kothay set korbo?",guide:(q,l)=>K.look(q,B,l||"en",say),
  ask:async r=>{seen.push(r);const s=steps[Math.min(seen.length-1,steps.length-1)];return typeof s==="string"?{text:s,calls:[],turn:{parts:[{text:s}]}}:{text:"",calls:s.map(([name,args])=>({name,args})),turn:{parts:[]}}}},o)).then(r=>Object.assign(r,{seen}))};
test("Agent mode: app_guide tells how a thing works, its example amounts can be said and never saved, and there are at most 13 tools",async()=>{
  const r=await loop([[["get_summary",{}],["app_guide",{question:"where to set a budget"}]],"You spent ৳220 this month. Set a budget in More → Budgets."]),got=r.seen.at(-1).turns.flatMap(t=>t.results||[]).map(x=>String(x.result)).join("\n");
  assert.ok(r.steps.includes("Reading how MoTa works"));assert.match(got,/## budget · Budgets/);assert.match(got,/Where: More → Budgets/);assert.ok(got.length<12000,got.length);assert.doesNotMatch(r.text,/Not a figure/);
  assert.match(r.seen[0].system,/call app_guide/);assert.doesNotMatch((await loop(["ok"],{guide:null})).seen[0].system,/app_guide/);
  const names=a=>M.toolsFor(...a).map(t=>t.name);assert.equal(names([{tuition:1,shop:1},{},()=>""]).length,13);assert.ok(!names([{},null]).includes("app_guide"));
  // "60" is only in the guide's example: the user never said it
  const p=await loop([[["app_guide",{question:"agent"}]],[["propose_action",{action:"add_expense",amount:60,description:"Rickshaw",date:"today",expense_kind:"micro"}]],"ok"],{text:"agent ki kore"});assert.match(p.seen.at(-1).turns.flatMap(t=>t.results||[]).map(x=>JSON.stringify(x.result)).at(-1),/"question"/);assert.ok(!p.items[0].extras.seen);   // so MoTa asks how much
  // in Bangla with the names on the screens, and when nothing fits, what there is
  const b=K.look("budget",B,"bn",say);assert.match(b,/Budgets = বাজেট/);assert.match(K.look("zxqv",B,"en",say),/Features: /);
});
