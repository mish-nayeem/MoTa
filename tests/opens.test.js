// The agent never ends at "I can't do that" for something MoTa can do (agent/opens.js), a business sale is never an earning by itself,
// and three everyday messages for every feature in three languages all end well (agent/everyday.js). Run with: npm test
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const A=require("../agent/core.js"),O=require("../agent/opens.js"),E=require("../agent/eval.js"),{run,good,ENDS,ROOMS,label,D,FEATS,table}=require("./everyday-run.js");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8"),app=read("index.html"),LOST={action:"unsupported",unsupported_kind:"other"},T=E.TODAY;
const at=(o={})=>Object.assign({entries:E.ALL,today:T,on:()=>true,has:()=>true,rooms:ROOMS,couriers:()=>["Pathao"]},o),find=(t,i,o)=>O.find(t,A.blankIntent(i||LOST),at(o)),off=(...k)=>({on:f=>!k.includes(f)});
const plan=(t,i,x)=>A.plan(A.blankIntent(i),Object.assign({entries:E.ALL,today:T,now:"12:00",texts:[t],shopOn:true},x));

test("three messages for every feature, in Banglish, Bangla and English, and each ends the way the list says",()=>{
  assert.deepEqual(Object.keys(D.SAY).sort(),FEATS.map(f=>f[0]).sort());
  for(const[f,l]of Object.entries(D.SAY)){assert.equal(l.length,3,f);for(const[say]of l){assert.equal(say.length,3,f);assert.match(say[1],/[\u0980-\u09ff]/);assert.doesNotMatch(say[0]+say[2],/[\u0980-\u09ff]/)}}
  const bad=[];for(const m of D.each())for(const mode of[false,true]){if(m.feat==="agentmode"&&!mode)continue;
    const r=run(m.text,m.intent,{mode});if(!good(r,m.end)&&!(mode&&r.end==="looks"&&!/room:/.test(m.end)))bad.push(m.feat+" “"+m.text+"”"+(mode?" in Agent mode":"")+" → "+r.end+" "+(r.what||"")+": "+r.text)}
  assert.deepEqual(bad,[]);
});
test("the same messages when the AI doesn't understand them at all: still an answer, a form or a page, never \"I can't\"",()=>{
  const bad=[];for(const m of D.each())for(const mode of[false,true]){if(m.feat==="agentmode"&&!mode)continue;const r=run(m.text,LOST,{mode});if(!ENDS.includes(r.end))bad.push(m.feat+" “"+m.text+"” → "+r.end+": "+r.text)}
  assert.deepEqual(bad,[]);
});
test("with the feature off it's offered, or it goes the ordinary way; kept back by the admin, it says so and offers nothing",()=>{
  const bad=[];for(const m of D.each()){if(["cash","agent","agentmode"].includes(m.feat)||/room:/.test(String(m.end)))continue;
    for(const has of[true,false]){const on=k=>k!==m.feat,r=run(m.text,m.intent,{on,has:k=>has||k!==m.feat});
      if(!["offer",...ENDS].includes(r.end)||r.end==="offer"&&(has?!/is turned off\. Turn it on/.test(r.text):!/isn't available in MoTa yet\./.test(r.text)||/[Tt]urn it on/.test(r.text)))bad.push(m.feat+" “"+m.text+"” → "+r.end+": "+r.text)}}
  assert.deepEqual(bad,[]);
});
test("EVERYDAY.md is what these messages end with",()=>assert.equal(read("EVERYDAY.md"),table(),"run: node tests/everyday-run.js"));

test("a sale with Online business on is never an earning by itself: the form opens filled in, or it asks",()=>{
  for(const[t,i,pre]of[["Mitu ke ekta saree bechlam 1500 taka, kena 900, delivery 70",{amount:1500,description:"Saree sale"},{name:"Saree",amount:1500,cost:900,ship:70,party:"Mitu"}],["মিতুকে শাড়ি বিক্রি করলাম ১৫০০ টাকায়, কেনা ছিল ৯০০",{amount:1500},{amount:1500,cost:900,party:"মিতু"}],["sold a kurti for 700 yesterday",{amount:700,description:"Kurti"},{name:"Kurti",amount:700,date:A.addDays(T,-1)}]]){
    const r=O.route(t,A.blankIntent(Object.assign({action:"add_earning"},i)),at());assert.equal(r.do,"open",t);assert.equal(r.r.go,"shop:new");for(const k in pre)assert.equal(r.r.pre[k],pre[k].normalize?pre[k].normalize("NFC"):pre[k],t+" "+k);assert.equal(r.r.own,"earning")}
  // every way to say it that the form doesn't take is asked, also inside a list
  for(const t of["aj purono phone bikri korlam 8000","আজ পুরানো ফোন বিক্রি করলাম ৮০০০","sold my old phone for 8000 today"]){
    const i={action:"add_earning",amount:8000,description:"Old phone",date:"today"};assert.equal(O.route(t,A.blankIntent(i),at()).do,"plan",t);
    const r=plan(t,i);assert.deepEqual([r.kind,r.field,r.choices.map(c=>c.value)],["ask","sale",["business","own"]],t);assert.equal(plan(t,i,{saleOwn:true}).kind,"preview");assert.equal(plan(t,i,{shopOn:false}).kind,"preview","as it always was without Online business")}
  const list=plan("aj lunch 120, kurti bikri 700",{action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Lunch",expense_kind:"micro"},{action:"add_earning",amount:700,description:"Kurti"}]});assert.deepEqual([list.kind,list.field],["ask","sale"]);
  // what isn't a sale of theirs
  for(const[t,i]of[["aj salary 45000 pelam",{amount:45000,description:"Salary",date:"today"}],["bechara Rahim aj 500 dilo",{amount:500,person:"Rahim",date:"today"}]])assert.notEqual(plan(t,Object.assign({action:"add_earning"},i)).field,"sale",t);
  for(const t of["sale e jama kinlam 900","bought a shirt on sale for 900"])assert.equal(O.route(t,A.blankIntent({action:"add_expense",amount:900,description:"Shirt"}),at()).do,"plan",t);
});
test("the line the user calls a business sale gets its own form with its own words and the message's day",()=>{
  const r=O.sale("kurti bikri 700",{amount:700,description:"Kurti"},at(),"gotokal lunch 120, kurti bikri 700");assert.deepEqual([r.go,r.pre.name,r.pre.amount,r.pre.date],["shop:new","Kurti",700,A.addDays(T,-1)]);assert.match(O.apartLine(r),/isn't in this list/);
});
test("names, amounts and days are read from the message only, never made up",()=>{
  const s=find("notun student Rafi, beton 4000, mash e 12 ta class");assert.deepEqual([s.go,s.pre.name,s.pre.amount,s.pre.per],["tuition:new","Rafi",4000,12]);
  assert.equal(find("notun student add korbo").pre.name,"");
  const c=find("কার্ডের লিমিট ৬০০০০ করো",{action:"set_balance",account:"Visa card",amount:60000});assert.deepEqual([c.go,c.pre.limit],["acct:edit",60000],"never the balance");
  assert.equal(find("Flat 5B te aj amar 2 ta meal").go,"room:open","5 is in the name");const q=find("BBQ Night-এ ৮০০ টাকার কয়লা কিনলাম");assert.deepEqual([q.go,q.pre.amount],["room:cost",800]);
  const e=O.route("1500 takay bikri korlam",A.blankIntent(LOST),at(off("shop"))).r;assert.deepEqual([e.go,e.id,e.pre.amount],["entry:new","earning",1500]);
});
test("whatever the list of abilities says isn't done yet, or is done by hand, has its own place opened",()=>{
  const L=require("../agent/abilities.js"),bad=[];
  for(const{r,v,x}of L.each()){if(!("step" in x))continue;const at=r.n+" / "+v;if(!x.open){bad.push(at+": no message");continue}
    const o=run(x.open,LOST);if(!["form","page"].includes(o.end)||o.what!==x.go)bad.push(at+" “"+x.open+"” → "+o.end+" "+(o.what||"")+": "+o.text)}
  assert.deepEqual(bad,[]);
});
test("how to do something by hand is for the guide, and remembering is Agent mode's",()=>{
  for(const t of["tuition off korbo kivabe","tuition e student kivabe add korbo?","how do I add a sale?","টিউশনি কীভাবে বন্ধ করব"])for(const i of[{action:"app_help"},LOST])for(const x of[{},off("tuition","shop")])assert.equal(O.route(t,A.blankIntent(i),at(x)).do==="open",false,t+" "+i.action);
  for(const t of["tuition off korbo kivabe","how do I add a sale?"])assert.equal(run(t,{action:"app_help"}).end,"guide",t);
  for(const t of["mone rekho mama = tea, 20, Cash","মনে রেখো মামা = চা, ২০"]){const r=O.route(t,A.blankIntent(LOST),at(off("agentmode")));assert.deepEqual([r.do,r.r.go.act],["near","agmode:"]);assert.match(r.r.text,/Google.*off until you turn it on/);
    const g=O.route(t,A.blankIntent(LOST),at({on:k=>k!=="agentmode",has:k=>k!=="agentmode"}));assert.equal(g.r.text,"Agent mode isn't available in MoTa yet.");assert.equal(g.r.go,null)}
});
test("a fee or a home of someone MoTa doesn't know yet, and a question it couldn't read, still lead somewhere",()=>{
  for(const t of["Rafi r beton 4500 koro","Rafi-র বেতন ৪৫০০ করো","change Rafi's fee to 4500"]){const r=O.route(t,A.blankIntent(LOST),at(Object.assign({entries:[]},off("tuition")))).r;assert.deepEqual([r.feat,r.off],["tuition","on"],t)}
  assert.notEqual((find("amar beton 45000 koro",null,off("tuition"))||{}).feat,"tuition");
  for(const t of["nowshin er basa kothay?","নওশীনের বাসা কোথায়?"])assert.equal(O.route(t,A.blankIntent(LOST),at()).r.go,"tuition:plan",t);
  assert.match(run("office er taka kothay?",LOST).end+run("office er taka kothay?",LOST).what,/^(?:guideclaims|pageclaims:page)$/);assert.match(O.route("amar taka kothay gelo",A.blankIntent(LOST),at()).r.text,/Ask “.*khoroch holo/);
});
test("what the agent does itself stays with it: no form opens over it",()=>{
  for(const[t,i]of[["lunch 120",{action:"add_expense",amount:120}],["Rahim ke 500 dilam",{action:"add_loan_given",amount:500,person:"Rahim"}],["Rafi beton 3000 dilo",{action:"add_earning",amount:3000,person:"Rafi"}],["aj Rafi ke poraisi",{action:"class_taken",person:"Rafi"}],["kal office e meeting 10 tay",{action:"add_task",description:"Meeting"}],["Picnic e 500 dilam",{action:"add_project_cost",project:"Picnic",amount:500}]])assert.equal(O.route(t,A.blankIntent(i),at()).do,"plan",t);
});
test("what MoTa really can't do: it says so and names the nearest thing",()=>{
  for(const[t,re,act]of[["bKash e 50 taka recharge kore dao",/can't move real money.*I'll write it down/,"tr:"],["বিকাশ থেকে রহিমকে টাকা পাঠাও",/can't move real money/,"tr:"],["ei chobi ta dekho",/can't read a photo.*SMS/,"sms:"],["Rahim ke call koro",/can't call or message anyone.*I can write a message/,"tab:loan"],["which stock should I buy",/don't give advice/,"goal:"]]){
    const r=O.route(t,A.blankIntent(LOST),at());assert.equal(r.do,"near",t);assert.match(r.r.text,re);assert.equal(r.r.go.act,act)}
  const w=O.route("ajker weather kemon",A.blankIntent(LOST),at());assert.ok(w.r.all&&/nearest I can do/.test(w.r.text));
});
test("everything that's opened has its way to open in the app, and the add-ons are pages the agent knows",()=>{
  const go=/const AG_GO=\{([^]*?)\n  more:/.exec(app)[1],keys=[...go.matchAll(/"([a-z]+:[a-z]+)":/g)].map(m=>m[1]),used=[...new Set([...read("agent/opens.js").matchAll(/go:"([a-z]+:[a-z]+)"/g)].map(m=>m[1]))];
  assert.ok(used.length>12);assert.deepEqual(used.filter(k=>!keys.includes(k)),[]);
  for(const p of["tuition","schedule","shop","claims","live","work"]){assert.ok(A.PAGES.includes(p));const r=plan(p+" kholo",{action:"open_page",page:p});assert.ok(r.nav,p);assert.match(require("../agent/prompt.js").systemPrompt(T),new RegExp("\\b"+p+"\\b"))}
  assert.equal(label("shop"),"Online business");
});
