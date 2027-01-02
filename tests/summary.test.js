// the nightly summary: what it says (lib/summary.js), when a phone is due, and the job that sends it (notify/daily-summary.js)
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("../lib/summary.js");
const{run}=require("../notify/daily-summary.js");

const T="2026-12-22";
const base=[
  {id:"inc",type:"earning",date:"2026-12-01",amount:30000},
  {id:"bk",type:"account",kind:"mfs",name:"bKash",amount:500},
  {id:"lunch",type:"micro",date:T,amount:850,desc:"Lunch",expr:"850"},
  {id:"bus",type:"micro",date:T,amount:400.5,desc:"Bus",expr:"400.5"},
  {id:"old",type:"macro",date:"2026-12-03",amount:8000,desc:"Rent"},
  {id:"food",type:"budget",name:"Food",amount:1000},
  {id:"tr",type:"budget",name:"Transport",amount:5000}];

test("a day with spending: today, what's left this month and a day's share, budgets near the limit",()=>{
  const m=S.daySummary(base,T);
  assert.equal(m.title,"Today: ৳1,250.5 spent");
  assert.equal(m.tag,"mota-daily-"+T);
  const lines=m.body.split("\n");
  assert.equal(lines[0],"Left this month: ৳20,749.5 · about ৳2,305 a day for the 9 days left","৳30,000 − ৳9,250.5, then 9 days after today");
  assert.equal(lines[1],"Food budget: 85% used","Transport (8%) isn't mentioned");
  assert.equal(lines.length,2,"something was added today, so no nudge");
});
test("earned and spent, over a budget, over the month, and what's due tomorrow or late",()=>{
  const es=[...base,{id:"pay",type:"earning",date:T,amount:2000},{id:"tea",type:"micro",date:T,amount:30000,desc:"Restaurant party"},
    {id:"l1",type:"loanOut",date:"2026-12-01",amount:2000,party:"Rahim",returnDate:"2026-12-23",repayments:[{date:"2026-12-05",amount:500}]},
    {id:"l2",type:"loanIn",date:"2026-11-01",amount:1000,party:"Karim",returnDate:"2026-12-10",repayments:[]},
    {id:"wifi",type:"recurring",name:"Wi-Fi",amount:1000,entryType:"macro",day:23,date:"2026-01-23",done:[]}];
  const m=S.daySummary(es,T),lines=m.body.split("\n");
  assert.equal(m.title,"Today: ৳31,250.5 spent, ৳2,000 earned");
  assert.equal(lines[0],"Over this month by ৳7,250.5");
  assert.equal(lines[1],"Food budget: over by ৳29,850","lunch and the restaurant are Food; the bus is Transport");
  assert.equal(lines[2],"Tomorrow: Wi-Fi ৳1,000 · Rahim returns your loan ৳1,500");
  assert.equal(lines[3],"Overdue: You return Karim's loan ৳1,000");
});
test("nothing added today: a nudge; nothing at all this month: no Left line",()=>{
  const m=S.daySummary(base.filter(e=>e.date!==T),T);
  assert.equal(m.title,"Nothing added today");
  assert.match(m.body,/^Left this month: ৳22,000[^\n]*\nSpent anything\? Tap to add it before you forget\.$/);
  assert.deepEqual(S.daySummary([],T),{title:"Nothing added today",body:"Spent anything? Tap to add it before you forget.",tag:"mota-daily-"+T,url:"./"});
  assert.match(S.daySummary(base,"2026-12-31").body,/the month ends today/);
});
test("the phone's own settings: accounts kept apart, loans in Left, amounts hidden",()=>{
  const es=[...base,{id:"bkx",type:"micro",date:T,amount:300,desc:"Snacks",accountId:"bk"},{id:"ln",type:"loanIn",date:"2026-12-02",amount:5000,party:"Abba",repayments:[]}];
  assert.equal(S.daySummary(es,T,{apart:["bk"]}).title,"Today: ৳1,250.5 spent","bKash kept apart doesn't count");
  assert.equal(S.daySummary(es,T).title,"Today: ৳1,550.5 spent");
  assert.match(S.daySummary(es,T,{apart:["bk"],loansInLeft:true}).body,/^Left this month: ৳25,749\.5/,"a loan taken adds to Left");
  const hid=S.daySummary(es,T,{hideAmounts:true});
  assert.equal(hid.title,"Your MoTa summary for today");
  assert.equal(hid.body,"3 entries today · 1 budget near its limit.\nTap to see it in MoTa.");
  assert.doesNotMatch(hid.title+hid.body,/৳/);
});
test("when a phone is due: from its hour on its own clock, once a day, never after midnight",()=>{
  const dev={on:true,token:"t",hour:22,tz:"Asia/Dhaka"};
  const at=iso=>new Date(iso);
  assert.deepEqual(S.localNow("Asia/Dhaka",at("2026-12-22T16:02:00Z")),{date:"2026-12-22",hour:22});
  assert.equal(S.dueDate(dev,at("2026-12-22T15:02:00Z")),null,"9 PM in Dhaka: not yet");
  assert.equal(S.dueDate(dev,at("2026-12-22T16:02:00Z")),"2026-12-22","10 PM");
  assert.equal(S.dueDate(dev,at("2026-12-22T17:59:00Z")),"2026-12-22","a late run still sends it");
  assert.equal(S.dueDate(Object.assign({},dev,{lastSent:"2026-12-22"}),at("2026-12-22T17:02:00Z")),null,"only once");
  assert.equal(S.dueDate(dev,at("2026-12-22T18:02:00Z")),null,"after midnight it waits for the next night");
  assert.equal(S.dueDate(Object.assign({},dev,{hour:21}),at("2026-12-22T15:02:00Z")),"2026-12-22");
  assert.equal(S.dueDate(Object.assign({},dev,{tz:"Europe/London"}),at("2026-12-22T16:02:00Z")),null,"4 PM in London");
  assert.equal(S.dueDate(Object.assign({},dev,{tz:"Not/AZone"}),at("2026-12-22T16:02:00Z")),"2026-12-22","an unknown zone is read as Dhaka");
  assert.equal(S.dueDate(Object.assign({},dev,{on:false}),at("2026-12-22T16:02:00Z")),null);
  assert.equal(S.dueDate(Object.assign({},dev,{hour:undefined}),at("2026-12-22T16:02:00Z")),"2026-12-22","10 PM unless it chose another");
});

// a stand-in for the Firestore admin API, just what the job uses; reads.n counts documents read (at least 1 a query)
function fakeDb(users,reads){
  reads=reads||{n:0};
  const docOf=e=>({id:e.id,data:()=>{const c=Object.assign({},e);delete c.id;return c}});
  const query=(list,filters,order,lim)=>({
    where:(f,op,v)=>query(list,filters.concat([[f,op,v]]),order,lim),
    orderBy:(f,dir)=>query(list,filters,[f,dir||"asc"],lim),
    limit:n=>query(list,filters,order,n),
    get:async()=>{
      let docs=list().filter(e=>filters.every(([f,op,v])=>{const x=e[f];return x!==undefined&&(op===">"?x>v:op===">="?x>=v:op==="=="?x===v:op==="in"?v.includes(x):false)}));
      if(order)docs.sort((a,b)=>(a[order[0]]<b[order[0]]?-1:a[order[0]]>b[order[0]]?1:0)*(order[1]==="desc"?-1:1));
      if(lim!=null)docs=docs.slice(0,lim);
      reads.n+=Math.max(1,docs.length);return{docs:docs.map(docOf)}}});
  return{reads,
    collectionGroup:name=>({get:async()=>{const docs=[];
      for(const[uid,u]of Object.entries(users))for(const[id,dev]of Object.entries(u.devices||{}))
        docs.push({data:()=>dev,ref:{id,parent:{parent:{id:uid}},update:async x=>{Object.assign(dev,x)},delete:async()=>{delete u.devices[id]}}});
      return{size:docs.length,docs}}}),
    collection:c=>({doc:uid=>({collection:n=>n==="notify"?{doc:id=>({
        get:async()=>{reads.n++;const v=(users[uid].notify||{})[id];return{exists:!!v,data:()=>JSON.parse(JSON.stringify(v))}},
        set:async d=>{users[uid].notify=Object.assign(users[uid].notify||{},{[id]:JSON.parse(JSON.stringify(d))})}})}
      :query(()=>users[uid].entries||[],[],null,null)})})};
}
test("the job: sends each due phone its account's summary once, removes phones that are gone, logs no amounts",async()=>{
  const users={
    ana:{entries:base,notify:{state:{seen:9e15,warned:"2026-12"}},devices:{p1:{on:true,token:"tok-a1",hour:22,tz:"Asia/Dhaka",amounts:true},p2:{on:true,token:"tok-a2",hour:22,tz:"Asia/Dhaka",amounts:false},
      p3:{on:true,token:"tok-a3",hour:23,tz:"Asia/Dhaka"},p4:{on:false,token:"tok-a4",hour:22,tz:"Asia/Dhaka"}}},
    ben:{entries:[],notify:{state:{seen:9e15,warned:"2026-12"}},devices:{q1:{on:true,token:"tok-gone",hour:22,tz:"Asia/Dhaka"},q2:{on:true,token:"tok-busy",hour:20,tz:"Asia/Dhaka"}}}};
  const sent=[],logs=[];
  const send=async(token,m)=>{if(token==="tok-gone"){const e=new Error("gone");e.code="messaging/registration-token-not-registered";throw e}
    if(token==="tok-busy"){const e=new Error("unavailable");e.code="messaging/server-unavailable";throw e}sent.push([token,m])};
  const now=new Date("2026-12-22T16:02:00Z");
  const r=await run({db:fakeDb(users),send,now,log:x=>logs.push(x)});
  assert.deepEqual(r,{phones:6,sent:2,alerts:0,dropped:1,failed:1});
  assert.deepEqual(sent.map(x=>x[0]),["tok-a1","tok-a2"],"10 PM phones that are on; not the 11 PM one or the one turned off");
  assert.equal(sent[0][1].title,"Today: ৳1,250.5 spent");
  assert.equal(sent[1][1].title,"Your MoTa summary for today","that phone hides amounts");
  assert.equal(users.ana.devices.p1.lastSent,"2026-12-22");assert.equal(users.ana.devices.p3.lastSent,undefined);
  assert.equal(users.ben.devices.q1,undefined,"a token that's no longer registered is removed");
  assert.equal(users.ben.devices.q2.lastSent,undefined,"a failed send is tried again next hour");
  assert.doesNotMatch(logs.join("\n"),/৳|\d,\d{3}/,"no amounts in the log");
  // the next run that night: nothing new for ana
  sent.length=0;await run({db:fakeDb(users),send,now:new Date("2026-12-22T17:02:00Z"),log:()=>{}});
  assert.deepEqual(sent.map(x=>x[0]),["tok-a3"],"only the 11 PM phone");
});

// budgets and the month's end between summaries: Dhaka is 6 hours ahead of these UTC times
const at=(d,h)=>new Date(Date.parse(d+"T00:05:00Z")+(h-6)*3600e3);
function life(){
  let n=0;const E=[];const add=o=>{E.push(Object.assign({id:"x"+(++n),createdAt:1000+n},o));return E.at(-1)};
  add({type:"budget",name:"Food",amount:5000});add({type:"budget",name:"Transport",amount:3000});
  add({type:"earning",date:"2026-11-01",amount:50000,desc:"Salary"});add({type:"micro",date:"2026-11-20",amount:9000,expr:"9000",desc:"Lunch"});
  add({type:"earning",date:"2026-12-01",amount:30000,desc:"Salary"});add({type:"macro",date:"2026-12-02",amount:12000,desc:"Rent"});
  for(let d=3;d<=9;d++)add({type:"micro",date:"2026-12-0"+d,amount:600,expr:"600",desc:"Lunch"});
  return{E,add};
}
test("alerts: a budget at 80%, then over, once each, to every phone (without amounts where hidden); quiet hours and quiet hours cost nothing",async()=>{
  const{E,add}=life(),reads={n:0};
  const users={ana:{entries:E,devices:{p1:{on:true,token:"t1",hour:22,tz:"Asia/Dhaka"},p2:{on:true,token:"t2",hour:22,tz:"Asia/Dhaka",amounts:false},p3:{on:false,token:"t3",hour:22,tz:"Asia/Dhaka"}}}};
  const sent=[],send=async(t,m)=>{sent.push([t,m])},db=fakeDb(users,reads);
  let r=await run({db,send,now:at("2026-12-10",12),log:()=>{}});
  assert.equal(r.alerts,1);assert.equal(r.sent,0,"no summary at noon");
  assert.deepEqual(sent.map(([t,m])=>[t,m.title,m.body]),[["t1","Food budget: 84% used","৳4,200 of ৳5,000 · ৳800 left for 22 days, about ৳36 a day."],["t2","Food budget: 84% used","Tap to see it in MoTa."]]);
  assert.equal(sent[0][1].tag,"mota-budget-2026-12-Food");
  assert.ok(!E.some(e=>e.date==="2026-11-20")||reads.n<E.length+4,"only this month's entries and the budgets are read");
  assert.deepEqual(users.ana.notify.state.sent,{"2026-12":["Food@80"]});
  // the next hour, nothing new: two reads and no alert
  sent.length=0;reads.n=0;await run({db,send,now:at("2026-12-10",13),log:()=>{}});
  assert.equal(sent.length,0);assert.equal(reads.n,2);
  // a new lunch takes Food over: said once, 80% isn't said again
  add({type:"micro",date:"2026-12-10",amount:1000,expr:"1000",desc:"Lunch"});
  await run({db,send,now:at("2026-12-10",14),log:()=>{}});
  assert.deepEqual(sent.map(([t,m])=>t+" "+m.title+" · "+m.body),["t1 Food budget is used up · Over by ৳200: ৳5,200 of ৳5,000 this month.","t2 Food budget is used up · Tap to see it in MoTa."]);
  sent.length=0;add({type:"micro",date:"2026-12-10",amount:100,expr:"100",desc:"Tea"});
  await run({db,send,now:at("2026-12-10",15),log:()=>{}});assert.equal(sent.length,0,"over is said once a month");
  // at night: nothing read and nothing sent until 8 AM
  reads.n=0;add({type:"micro",date:"2026-12-10",amount:2500,expr:"2500",desc:"Uber"});
  await run({db,send,now:at("2026-12-11",2),log:()=>{}});assert.equal(reads.n,0);assert.equal(sent.length,0);
  await run({db,send,now:at("2026-12-11",8),log:()=>{}});assert.deepEqual(sent.map(x=>x[1].title),["Transport budget: 83% used","Transport budget: 83% used"]);
});
test("alerts: once mid-month, the day money runs out at this pace; not again that month, and only from the 12th",async()=>{
  const{E}=life(),users={ana:{entries:E,devices:{p1:{on:true,token:"t1",hour:22,tz:"Asia/Dhaka"}}}};
  for(let d=10;d<=15;d++)E.push({id:"m"+d,type:"micro",date:"2026-12-"+d,amount:1500,expr:"1500",desc:"Shopping",createdAt:2000+d});
  users.ana.notify={state:{seen:9e15,sent:{"2026-12":["Food@80","Food@100"]}}};   // the budgets are told already
  const sent=[],send=async(t,m)=>{sent.push(m)},db=fakeDb(users);
  await run({db,send,now:at("2026-12-11",12),log:()=>{}});assert.equal(sent.length,0,"before the 12th: no check");
  await run({db,send,now:at("2026-12-15",12),log:()=>{}});
  assert.equal(sent.length,1);assert.equal(sent[0].title,"Money may run out around 21 Dec");
  assert.match(sent[0].body,/^At this pace \(about ৳880 a day\), what's left this month runs out around 21 December\. Keep daily spending under ৳300 to make it to the end of December\.$/);
  assert.equal(users.ana.notify.state.warned,"2026-12");
  await run({db,send,now:at("2026-12-15",13),log:()=>{}});await run({db,send,now:at("2026-12-18",12),log:()=>{}});
  assert.equal(sent.length,1,"once a month");
  // a month that's fine is looked at once a day, and nothing is sent
  const ok={ben:{entries:life().E,notify:{state:{seen:9e15,sent:{"2026-12":["Food@80"]}}},devices:{q1:{on:true,token:"q",hour:22,tz:"Asia/Dhaka"}}}},reads={n:0},db2=fakeDb(ok,reads);
  await run({db:db2,send,now:at("2026-12-15",12),log:()=>{}});assert.equal(sent.length,1);assert.equal(ok.ben.notify.state.warnDay,"2026-12-15");
  reads.n=0;await run({db:db2,send,now:at("2026-12-15",13),log:()=>{}});assert.equal(reads.n,2,"checked already today");
});
test("tasks: what wasn't done and what's for tomorrow, by name; only how many when amounts are hidden",()=>{
  const k=(id,name,date,x)=>Object.assign({id,type:"task",name,date,state:"todo"},x),es=[...base,k("a","Pay the wifi bill","2026-12-20"),k("b","Bazar",T,{time:"17:30",cost:500}),k("c","Call Rahim",T,{state:"doing"}),k("d","Doctor","2026-12-23"),k("e","Passport","2026-12-28"),k("f","Bike",""),k("g","Invoice",T,{state:"done",doneOn:T})];
  const lines=S.daySummary(es,T).body.split("\n");assert.deepEqual(lines.slice(-2),["Tasks not done: Pay the wifi bill · Bazar and 1 more","Tasks for tomorrow: Doctor"]);
  const h=S.daySummary(es,T,{hideAmounts:true}).body;assert.match(h,/3 tasks not done · 1 task for tomorrow\./);assert.ok(!/wifi|Bazar|Doctor|৳/.test(h));
  assert.ok(!/task/i.test(S.daySummary(base,T).body));
});
