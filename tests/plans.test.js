// Unit tests for the agent's savings goals, the budgets it makes for you, the plan for a salary and the nightly
// summary's settings. All of it is worked out on the device from the ledger; the model only names the action.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const P=require("../agent/prompt.js");

const TODAY="2026-12-22";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const plan=(entries,o,text,extra)=>A.plan(I(o),Object.assign({entries,today:TODAY,texts:[text]},extra||{}));
const rowsOf=d=>A.describeDraft(d).filter(([k])=>k);
const row=(d,k)=>(rowsOf(d).find(r=>r[0]===k)||[])[1];

function fakeDb(initial){
  const docs=new Map(Object.entries(initial||{}).map(([k,v])=>[k,JSON.parse(JSON.stringify(v))]));
  return{docs,doc:id=>({id}),
    async runTransaction(fn){
      const writes=[];
      const tx={get:async ref=>({exists:docs.has(ref.id),data:()=>JSON.parse(JSON.stringify(docs.get(ref.id)))}),
        set:(ref,d)=>writes.push(()=>docs.set(ref.id,JSON.parse(JSON.stringify(d)))),
        update:(ref,patch)=>writes.push(()=>docs.set(ref.id,Object.assign(docs.get(ref.id),JSON.parse(JSON.stringify(patch))))),
        delete:ref=>writes.push(()=>docs.delete(ref.id))};
      const r=await fn(tx);writes.forEach(w=>w());return r;
    }};
}
const asDocs=list=>Object.fromEntries(list.map(e=>{const c=Object.assign({},e);delete c.id;return[e.id,c]}));

// three months of the same life: salary 40,000; rent 12,000; food 6,200; rickshaw 2,100; electricity 1,800; shopping 3,500
function ledger(){
  const E=[];let n=0;const add=o=>E.push(Object.assign({id:"e"+(n++),createdAt:n},o));
  for(const m of["2026-09","2026-10","2026-11"]){
    add({type:"earning",date:m+"-01",amount:40000,desc:"Salary"});
    add({type:"macro",date:m+"-02",amount:12000,desc:"House rent"});
    add({type:"micro",date:m+"-05",amount:6200,expr:"6200",desc:"Lunch and dinner"});
    add({type:"micro",date:m+"-09",amount:2100,expr:"2100",desc:"Rickshaw"});
    add({type:"macro",date:m+"-10",amount:1800,desc:"Electricity bill"});
    add({type:"micro",date:m+"-12",amount:3500,expr:"3500",desc:"Shopping Bashundhara"});
  }
  return E;
}
const LAPTOP={id:"g1",type:"goal",name:"Laptop",amount:80000,date:"2027-06-30",deposits:[{date:"2026-11-01",amount:10000}],createdAt:1};

test("a savings goal from a message: its amount, a date in months or a month's name, and how much a month it takes",async()=>{
  let r=plan([],{action:"add_goal",description:"Eid",amount:15000,months:6},"6 mash e 15000 Eid er jonno");
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"goal");
  assert.equal(r.draft.date,"2027-05-31","this month counts as the first of the 6");
  assert.equal(row(r.draft,"A month"),"৳2,500 for 6 months, this one counted");
  assert.equal(A.doneText(r.draft),"Saved ✓ Savings goal Eid: ৳15,000 by May 2027, ৳2,500 a month.");
  const db=fakeDb();await A.commitOp(A.draftToOp(r.draft,{uid:"u",opId:"ag_1",now:9}),db);
  assert.deepEqual(db.docs.get("ag_1"),{type:"goal",name:"Eid",amount:15000,date:"2027-05-31",deposits:[],createdAt:9,source:"ai_agent",operationId:"ag_1",createdBy:"u"});
  // a month the user said, in English or Bangla, or the year
  assert.equal(plan([],{action:"add_goal",description:"Bike",amount:150000,date:"2027-03-31"},"Bike er jonno 150000 March er moddhe").draft.date,"2027-03-31");
  assert.equal(plan([],{action:"add_goal",description:"Bike",amount:150000,date:"2027-03-31"},"বাইকের জন্য 150000 মার্চের মধ্যে").draft.date,"2027-03-31");
  assert.equal(plan([],{action:"add_goal",description:"Bike",amount:150000,date:"2027-12-31"},"Bike 150000 December 2027 er moddhe").draft.date,"2027-12-31");
  // a date the user didn't say is left out, with a note
  r=plan([],{action:"add_goal",description:"Bike",amount:150000,date:"2027-03-31"},"Bike er jonno 150000 taratari");
  assert.equal(r.draft.date,"");assert.match(r.draft.warnings.join(" "),/couldn't read the date/);assert.equal(row(r.draft,"By"),"No date");
  // no "this date is in the future" for a goal
  assert.ok(!plan([],{action:"add_goal",description:"Bike",amount:150000,months:3},"3 mash e Bike 150000").draft.warnings.length);
  // what's missing is asked; the name has chips
  r=plan([],{action:"add_goal"},"ekta goal banao");assert.equal(r.kind,"ask");assert.equal(r.field,"description");assert.ok(r.choices.some(c=>c.value==="Emergency fund"));
  r=plan([],{action:"add_goal",description:"Laptop"},"laptop er goal");assert.equal(r.field,"amount");assert.match(r.question,/Laptop/);
  // an amount the user didn't write isn't taken
  assert.equal(plan([],{action:"add_goal",description:"Laptop",amount:90000},"laptop er goal").field,"amount");
  // one goal per name
  r=plan([LAPTOP],{action:"add_goal",description:"laptop",amount:5000},"laptop 5000 goal");
  assert.equal(r.kind,"answer");assert.match(r.text,/already have a goal for Laptop/);
});

test("money put aside for a goal: the goal named or the only one open, saved once into it, and a goal reached says so",async()=>{
  const g2={id:"g2",type:"goal",name:"Eid",amount:5000,date:"",deposits:[{date:"2026-12-01",amount:4000}],createdAt:2};
  let r=plan([LAPTOP],{action:"goal_deposit",amount:2000},"goal e 2000 rakhlam");
  assert.equal(r.draft.type,"deposit");assert.equal(r.draft.goalId,"g1");assert.equal(r.draft.date,TODAY);
  assert.equal(row(r.draft,"Saved"),"৳10,000 → ৳12,000 of ৳80,000 (15%)");
  assert.equal(A.doneText(r.draft),"Saved ✓ ৳2,000 put aside for Laptop: ৳12,000 of ৳80,000 (15%).");
  const db=fakeDb(asDocs([LAPTOP])),op=A.draftToOp(r.draft,{uid:"u",opId:"ag_d",now:7});
  assert.equal((await A.commitOp(op,db)).status,"saved");
  assert.equal((await A.commitOp(op,db)).status,"duplicate","the same operation twice is saved once");
  assert.deepEqual(db.docs.get("g1").deposits,[{date:"2026-11-01",amount:10000},{date:TODAY,amount:2000,source:"ai_agent",operationId:"ag_d",createdBy:"u",createdAt:7}]);
  // two goals open and none named: which one?
  r=plan([LAPTOP,g2],{action:"goal_deposit",amount:1000},"goal e 1000 rakhlam");
  assert.equal(r.kind,"ask");assert.equal(r.field,"goal");assert.deepEqual(r.choices.map(c=>c.value),["g1","g2"]);
  r=plan([LAPTOP,g2],{action:"goal_deposit",amount:1000},"goal e 1000 rakhlam",{goalId:"g2"});
  assert.equal(r.draft.reaches,true);assert.match(A.doneText(r.draft),/You reached it!$/);
  // a name that fits no goal
  r=plan([LAPTOP],{action:"goal_deposit",target_text:"Phone",amount:2000},"Phone goal e 2000 rakhlam");
  assert.equal(r.kind,"ask");assert.match(r.question,/couldn't find a goal called “Phone”/);
  assert.match(plan([],{action:"goal_deposit",amount:2000},"goal e 2000 rakhlam").text,/no savings goals yet/);
  // a goal that's gone by the time of saving
  r=plan([LAPTOP],{action:"goal_deposit",amount:2000},"laptop e 2000 rakhlam");
  assert.deepEqual(A.validateDraft(r.draft,{entries:[]}),["That goal no longer exists."]);
});

test("goals: how close each is; one goal can be changed or deleted; undo doesn't delete a goal for its last amount",()=>{
  const g2={id:"g2",type:"goal",name:"Eid",amount:5000,date:"",deposits:[{date:"2026-12-01",amount:5000}],createdAt:2};
  let r=plan([LAPTOP,g2],{action:"query",query_kind:"goals"},"goal koto dur?");
  assert.equal(r.text,["• Laptop: ৳10,000 of ৳80,000 (12%) · ৳70,000 to go · ৳10,000 a month to reach it by June 2027","• Eid: ৳5,000 of ৳5,000 (100%) · reached ✓",
    "Saved in all: ৳15,000 · ৳10,000 a month keeps the dated ones on time","Last put aside: ৳5,000 for Eid on 1 Dec."].join("\n"));
  assert.match(plan([LAPTOP,g2],{action:"query",query_kind:"goals",target_text:"laptop"},"laptop goal koto dur?").text,/^• Laptop/);
  // two on the same day: the one saved later is the last
  const both=Object.assign({},LAPTOP,{deposits:[{date:TODAY,amount:500,createdAt:2},{date:TODAY,amount:700,createdAt:9},{date:TODAY,amount:300,createdAt:5}]});
  assert.match(plan([both],{action:"query",query_kind:"goals"},"goal koto dur?").text,/Last put aside: ৳700 for Laptop/);
  r=plan([LAPTOP],{action:"edit_entry",target_type:"goal",target_text:"Laptop",amount:90000,months:3},"Laptop goal 90000 koro, 3 mash e");
  assert.deepEqual(r.draft.set,{amount:90000,date:"2027-02-28"});
  r=plan([LAPTOP],{action:"delete_entry",target_type:"goal",target_text:"Laptop"},"Laptop goal delete koro");
  assert.equal(r.draft.type,"delete");assert.match(r.draft.warnings.join(" "),/৳10,000/);
  // the last thing the agent did was put money aside: undo says how to take that back, and leaves the goal
  const lunch={id:"x",type:"micro",date:TODAY,amount:120,expr:"120",desc:"Lunch",source:"ai_agent",createdAt:100};
  const g=Object.assign({},LAPTOP,{source:"ai_agent",createdAt:50,deposits:[{date:TODAY,amount:2000,source:"ai_agent",operationId:"o",createdAt:200}]});
  r=plan([lunch,g],{action:"undo_last"},"last ta undo koro");
  assert.equal(r.kind,"answer");assert.match(r.text,/৳2,000 put aside for Laptop/);
  g.deposits[0].createdAt=10;r=plan([lunch,g],{action:"undo_last"},"last ta undo koro");
  assert.equal(r.draft.targetId,"x","an entry saved after it is what undo takes back");
});

test("budgets made for you: the last 3 whole months by kind, rent and bills kept, the rest 10% lower; a total limit is shared out",async()=>{
  const E=ledger().concat([{id:"b1",type:"budget",name:"Food",amount:5000,createdAt:3},{id:"b2",type:"budget",name:"Foodpanda",amount:1000,createdAt:4}]);
  let r=plan(E,{action:"plan_budgets"},"amar jonno budget banao");
  assert.equal(r.draft.type,"budgets");assert.equal(r.draft.basis,"September to November 2026 (3 months)");
  assert.deepEqual(r.draft.items.map(x=>[x.name,x.amount/100,x.avgP/100]),[["Rent",12000,12000],["Food",5500,6200],["Shopping",3000,3500],["Transport",1900,2100],["Bills",1800,1800]]);
  assert.equal(row(r.draft,"Food"),"৳5,000 → ৳5,500 a month · usually ৳6,200");
  assert.equal(row(r.draft,"Total"),"৳24,200 a month · you spend about ৳25,600");
  assert.match(r.draft.warnings.join(" "),/10% lower .* Rent and Bills stay/);
  assert.match(r.draft.warnings.join(" "),/Foodpanda budget stays/);
  assert.match(r.draft.warnings.join(" "),/“Food e mash e 6000 budget”/);
  const db=fakeDb(asDocs(E));await A.commitOp(A.draftToOp(r.draft,{uid:"u",opId:"ag_b",now:5}),db);
  const bud=[...db.docs.values()].filter(x=>x.type==="budget").map(x=>[x.name,x.amount]).sort();
  assert.deepEqual(bud,[["Bills",1800],["Food",5500],["Foodpanda",1000],["Rent",12000],["Shopping",3000],["Transport",1900]]);
  assert.equal(A.doneText(r.draft),"Saved ✓ 5 budgets: Rent ৳12,000, Food ৳5,500, Shopping ৳3,000, Transport ৳1,900, Bills ৳1,800. I'll warn you before you go over.");
  // a total limit: rent and bills stay, the rest shrinks to fit
  r=plan(E,{action:"plan_budgets",amount:20000},"mash e 20000 er moddhe budget banao");
  assert.deepEqual(r.draft.items.map(x=>x.amount/100),[12000,3200,1800,1100,1800]);
  assert.match(plan(E,{action:"plan_budgets",amount:10000},"mash e 10000 er moddhe budget banao").text,/alone usually cost ৳13,800/);
  // spending more than earning: 20% lower
  const tight=ledger().map(e=>e.type==="earning"?Object.assign({},e,{amount:24000}):e);
  r=plan(tight,{action:"plan_budgets"},"budget banao");assert.equal(r.draft.cut,20);assert.match(r.draft.warnings[0],/more than you earn/);
  // too little to go on
  assert.match(plan([],{action:"plan_budgets"},"budget banao").text,/no spending/);
  const early=[{id:"a",type:"micro",date:"2026-12-03",amount:500,expr:"500",desc:"Lunch"}];
  assert.match(A.plan(I({action:"plan_budgets"}),{entries:early,today:"2026-12-05",texts:["budget banao"]}).text,/after the 10th/);
  r=plan([{id:"a",type:"micro",date:"2026-12-03",amount:3000,expr:"3000",desc:"Lunch"}],{action:"plan_budgets"},"budget banao");
  assert.match(r.draft.basis,/December 2026 so far \(22 days\)/);assert.deepEqual(r.draft.items.map(x=>[x.name,x.amount/100]),[["Food",4000]]);
  // accounts kept apart stay out
  const apart=ledger().concat([{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:0},{id:"z",type:"micro",date:"2026-11-20",amount:30000,expr:"30000",desc:"Shopping",accountId:"bk"}]);
  r=A.plan(I({action:"plan_budgets"}),{entries:apart,today:TODAY,texts:["budget banao"],apart:["bk"]});
  assert.equal(r.draft.items.find(x=>x.name==="Shopping").avgP,350000);
});

test("a plan for the salary: bills due before the next one, the goals' share, what's left a day; Confirm puts the share aside",async()=>{
  const E=ledger().concat([LAPTOP,
    {id:"r1",type:"recurring",name:"Salary",amount:40000,entryType:"earning",day:1,date:"2026-09-01",done:["2026-12"]},
    {id:"r2",type:"recurring",name:"Wi-Fi",amount:1000,entryType:"micro",day:25,date:"2026-09-25",done:["2026-09","2026-10","2026-11"]},
    {id:"l1",type:"loanIn",date:"2026-12-01",amount:3000,party:"Karim",returnDate:"2026-12-28"},
    {id:"l2",type:"loanOut",date:"2026-12-01",amount:2000,party:"Rahim",returnDate:"2026-12-27"},
    {id:"bud",type:"budget",name:"Food",amount:5000}]);
  let r=plan(E,{action:"plan_salary",amount:40000},"salary 40000 pelam, kivabe vag korbo?");
  const d=r.draft;assert.equal(d.type,"salaryPlan");assert.equal(d.next,"2027-01-01");assert.equal(d.days,10);
  assert.deepEqual(d.bills.map(x=>[x.label,x.amountP/100]),[["Wi-Fi",1000],["You return Karim's loan",3000]],"money coming in isn't a bill");
  assert.deepEqual(d.goals.map(x=>[x.name,x.amount/100]),[["Laptop",10000]]);
  assert.equal(d.restP,2600000);assert.equal(d.perDayP,260000);
  assert.equal(row(d,"To spend"),"৳26,000 · about ৳2,600 a day");
  assert.equal(A.doneText(d),"Done ✓ Put aside ৳10,000: Laptop ৳10,000. Keep ৳26,000 for the next 10 days, about ৳2,600 a day.");
  const db=fakeDb(asDocs(E));await A.commitOp(A.draftToOp(d,{uid:"u",opId:"ag_s",now:3}),db);
  assert.equal(db.docs.get("g1").deposits.length,2);assert.equal(db.docs.get("g1").deposits[1].amount,10000);
  // a goal without a date gets 10%; the goals get at most half of what's left after bills
  const eid={id:"g3",type:"goal",name:"Eid",amount:50000,date:"",deposits:[]};
  r=plan(ledger().concat([eid]),{action:"plan_salary",amount:30000},"30000 pelam, ki vabe vag korbo");
  assert.deepEqual(r.draft.goals.map(x=>[x.name,x.amount/100,x.why]),[["Eid",3000,"10% of it"]]);assert.equal(r.draft.days,30);
  r=plan(ledger().concat([Object.assign({},LAPTOP,{date:"2027-01-31"})]),{action:"plan_salary",amount:20000},"20000 pelam vag koro");
  assert.equal(r.draft.goalsP,1000000);assert.match(r.draft.warnings.join(" "),/doesn't fit after the bills/);
  // no goals: an answer that suggests 10%, nothing to save
  r=plan(ledger(),{action:"plan_salary",amount:40000},"salary 40000 pelam kivabe vag korbo");
  assert.equal(r.kind,"answer");assert.match(r.text,/• Save: ৳4,000 \(10%\)/);assert.match(r.text,/• To spend: ৳36,000, about ৳1,200 a day/);
  // no amount: the salary added in the last 7 days, else a question
  const recent=ledger().concat([{id:"s",type:"earning",date:"2026-12-20",amount:42000,desc:"Salary"},eid]);
  r=plan(recent,{action:"plan_salary"},"salary pelam, kivabe vag korbo");assert.equal(r.draft.amount,4200000);assert.match(r.draft.warnings[0],/Salary of ৳42,000 on 20 Dec/);
  assert.equal(plan(ledger(),{action:"plan_salary"},"kivabe vag korbo").field,"amount");
  // the amount of a salary just saved comes from the app
  assert.equal(plan(ledger().concat([eid]),{action:"plan_salary"},"",{salaryP:5000000}).draft.amount,5000000);
  // which saves are worth a plan
  assert.equal(A.salaryOffer({type:"earning",amount:4500000,desc:"Salary"}),4500000);
  assert.equal(A.salaryOffer({type:"earning",amount:300000,desc:"বেতন"}),300000);
  assert.equal(A.salaryOffer({type:"earning",amount:50000,desc:"Gift"}),null);
  assert.equal(A.salaryOffer({type:"earning",amount:5000000,desc:"Client",projectId:"p"}),null);
  assert.equal(A.salaryOffer({type:"batch",items:[{type:"micro",amount:100},{type:"earning",amount:1500000,desc:"Salary"}]}),1500000);
});

test("the nightly summary from a message: an evening hour, on or off, amounts shown or not; a morning time is refused",()=>{
  const S=(o,t)=>plan([],Object.assign({action:"set_summary"},o),t);
  assert.deepEqual(S({hour:21},"rat 9 tay summary dio").apply,{notify:{on:true,hour:21,amounts:null}});
  assert.deepEqual(S({hour:9},"rat 9 tay summary dio").apply.notify.hour,21,"9 at night");
  assert.match(S({hour:8},"sokal 8 tay summary dio").text,/from noon to 11 PM/);
  assert.equal(S({hour:4},"bikal 4 tay summary dio").apply.notify.hour,16);assert.equal(S({hour:14},"dupur 2 tay summary dio").apply.notify.hour,14);assert.match(S({hour:2},"rat 2 tay summary dio").text,/from noon to 11 PM/);
  assert.match(S({hour:19},"rat e summary dio").text,/couldn't read the time/,"a time the user didn't say");
  assert.deepEqual(S({enabled:false},"summary bondho koro").apply,{notify:{on:false,hour:null,amounts:null}});
  assert.deepEqual(S({show_amounts:false},"summary te amount dekhabe na").apply,{notify:{on:null,hour:null,amounts:false}});
});

test("the model is taught each new action, and every example is a valid answer",()=>{
  const taught=P.EXAMPLES.map(([,j])=>JSON.parse(j));
  for(const a of["add_goal","goal_deposit","plan_budgets","plan_salary","set_summary"])assert.ok(taught.some(j=>j.action===a),a);
  assert.ok(taught.some(j=>j.query_kind==="goals"));
  for(const j of taught)assert.ok(A.validateIntent(A.blankIntent(j)).ok,JSON.stringify(j));
  assert.match(P.systemPrompt(TODAY),/plan_salary/);
  for(const k of["hour","enabled","show_amounts"])assert.ok(k in P.GEMINI_SCHEMA.properties,k);
});

test("loans: what's left each way, and one number for all of it",()=>{
  const L=[{id:"a",type:"loanOut",date:"2026-11-01",amount:10000,party:"Jisan"},{id:"b",type:"loanOut",date:"2026-11-02",amount:3600,party:"Noman",repayments:[{date:"2026-12-01",amount:600}]},
    {id:"c",type:"loanIn",date:"2026-11-03",amount:100000,party:"Jamal vai"},{id:"d",type:"loanIn",date:"2026-11-04",amount:30800,party:"Nibir"}];
  let r=plan(L,{action:"query",query_kind:"loans"},"amar total koto taka loan baki");
  assert.equal(r.text,["Owed to you: ৳13,000","• Jisan: ৳10,000","• Noman: ৳3,000 left of ৳3,600","You owe: ৳1,30,800","• Jamal vai: ৳1,00,000","• Nibir: ৳30,800",
    "In all: you owe ৳1,17,800 more than you're owed."].join("\n"));
  assert.match(plan(L.slice(0,2).concat([{id:"e",type:"loanIn",date:"2026-11-05",amount:2000,party:"Rahim"}]),{action:"query",query_kind:"loans"},"loan koto").text,/In all: you're owed ৳11,000 more than you owe\.$/);
  assert.doesNotMatch(plan(L.slice(0,2),{action:"query",query_kind:"loans"},"loan koto").text,/In all/,"one way only: its total is the answer");
  assert.match(plan([],{action:"query",query_kind:"loans"},"loan koto").text,/No open loans\.$/);
});
