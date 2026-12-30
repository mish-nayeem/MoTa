// Unit tests for the agent remembering what you did before, planning savings, loans paid back into a wallet,
// monthly repeats that add themselves, and the weekly and budget alerts. All of it runs on the device.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const AC=require("../lib/accounts.js");

const TODAY="2026-12-14"; // a Monday; the week started on Saturday the 12th
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const ctx=(entries,texts,extra)=>Object.assign({entries,today:TODAY,texts},extra||{});
const rowsOf=d=>Object.fromEntries(A.describeDraft(d).filter(([k])=>k));
const ACCTS=[{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:9000},{id:"cs",type:"account",kind:"cash",name:"Cash",opening:900},
  {id:"city",type:"account",kind:"bank",name:"City Bank",opening:2000},{id:"visa",type:"account",kind:"card",name:"City Visa",opening:0}];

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
const dbOf=list=>fakeDb(Object.fromEntries(list.map(e=>{const d=Object.assign({},e);delete d.id;return[e.id,d]})));
const commit=(draft,db,opId)=>A.commitOp(A.draftToOp(draft,{uid:"u1",opId:opId||A.newOperationId(),now:1}),db);

test("several actions in one Bangla message: salary into the bank, bank to bKash, bazar from cash",()=>{
  const text=["আজকে ১৫,০০০ টাকা বেতন পেলাম ব্যাংকে, ওখান থেকে ৫,০০০ টাকা বিকাশে পাঠিয়েছি আর ১,২০০ টাকার বাজার করেছি ক্যাশ থেকে।"];
  const r=A.plan(I({action:"add_many",date:"today",items:[{action:"add_earning",amount:15000,description:"Salary",account:"bank"},
    {action:"add_transfer",amount:5000,account:"bank",to_account:"bKash"},{action:"add_expense",amount:1200,description:"Bazar",expense_kind:"micro",account:"cash"}]}),ctx(ACCTS,text));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const rows=rowsOf(r.draft);
  assert.equal(rows["City Bank"],"৳2,000 → ৳12,000");assert.equal(rows.bKash,"৳9,000 → ৳14,000");assert.equal(rows.Cash,"৳900 → −৳300");
  assert.equal(rows.Total,"Spent ৳1,200 · Earned ৳15,000 · Moved ৳5,000");
  const op=A.draftToOp(r.draft,{uid:"u1",opId:"ag_"+"c".repeat(24),now:1});
  assert.deepEqual(op.steps.map(s=>s.data.type),["earning","transfer","micro"]);
});

test("memory: the kind and account used before for the same place fill what wasn't said, and it says so",()=>{
  const past=[...ACCTS,
    {id:"p1",type:"macro",date:"2026-11-02",amount:2500,desc:"Bashundhara",accountId:"bk",createdAt:1},
    {id:"p2",type:"macro",date:"2026-12-01",amount:1800,desc:"Bashundhara City",accountId:"bk",createdAt:2}];
  const r=A.plan(I({action:"add_expense",amount:3000,date:"today",description:"Bashundhara"}),ctx(past,["বসুন্ধরায় ৩,০০০ টাকা খরচ হলো আজ"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.equal(r.draft.type,"macro");assert.equal(r.draft.accountId,"bk");
  assert.equal(rowsOf(r.draft).Remembered,"macro expense, from bKash, like your last “Bashundhara City”");
  assert.equal(A.spendCat(r.draft),"Shopping","Bashundhara reads as shopping");
  // what the user says wins
  const said=A.plan(I({action:"add_expense",amount:3000,date:"today",description:"Bashundhara",expense_kind:"micro",account:"cash"}),ctx(past,["aj Bashundhara 3000 micro cash theke"]));
  assert.equal(said.draft.type,"micro");assert.equal(said.draft.accountId,"cs");assert.equal(said.draft.learned,undefined);
  // nothing before: it asks
  assert.equal(A.plan(I({action:"add_expense",amount:300,date:"today",description:"Jadoo"}),ctx(past,["aj Jadoo 300"])).field,"expense_kind");
});

test("memory: the account is only taken when nearly every earlier one used it; split habits are left alone",()=>{
  const mixed=[...ACCTS,{id:"a",type:"micro",date:"2026-12-01",amount:80,desc:"Tea",accountId:"bk",createdAt:1},
    {id:"b",type:"micro",date:"2026-12-02",amount:80,desc:"Tea",createdAt:2},{id:"c",type:"micro",date:"2026-12-03",amount:80,desc:"Tea",accountId:"cs",createdAt:3}];
  const r=A.plan(I({action:"add_expense",amount:80,date:"today",description:"Tea"}),ctx(mixed,["aj tea 80"]));
  assert.equal(r.draft.type,"micro");assert.equal(r.draft.accountId,undefined);
  assert.equal(rowsOf(r.draft).Remembered,"micro expense, like your last “Tea”");
  // earnings: salary goes where it went before
  const pay=[...ACCTS,{id:"s1",type:"earning",date:"2026-11-01",amount:45000,desc:"Salary",accountId:"city",createdAt:1},{id:"s2",type:"earning",date:"2026-10-01",amount:45000,desc:"Salary",accountId:"city",createdAt:0}];
  const e=A.plan(I({action:"add_earning",amount:45000,date:"today",description:"Salary"}),ctx(pay,["aj salary 45000 pelam"]));
  assert.equal(e.draft.accountId,"city");assert.match(rowsOf(e.draft).Remembered,/^into City Bank, like your last “Salary”$/);
});

test("kind of spending: named once, remembered after; it is saved with the expense and counts for budgets",async()=>{
  const said=A.plan(I({action:"add_expense",amount:3000,date:"today",description:"Bashundhara",expense_kind:"macro",category:"fun"}),ctx(ACCTS,["aj Bashundhara 3000 fun"]));
  assert.equal(said.draft.cat,"Fun");assert.equal(rowsOf(said.draft)["Kind of spending"],"Fun");
  const db=dbOf(ACCTS);await commit(said.draft,db,"ag_"+"1".repeat(24));
  const saved=db.docs.get("ag_"+"1".repeat(24));assert.equal(saved.cat,"Fun");assert.equal(A.spendCat(Object.assign({id:"x"},saved)),"Fun","the user's kind wins over the words");
  const ents=[...ACCTS,Object.assign({id:"x"},saved)];
  const next=A.plan(I({action:"add_expense",amount:2000,date:"today",description:"Bashundhara"}),ctx(ents,["aj Bashundhara 2000"]));
  assert.equal(next.draft.cat,"Fun");assert.equal(next.draft.type,"macro");
  assert.equal(rowsOf(next.draft).Remembered,"macro expense, Fun, like your last “Bashundhara”");
  const fun={id:"bf",type:"budget",name:"Fun",amount:10000};
  assert.equal(A.budgetStatus(fun,ents,TODAY).spentP,300000);
  // words it doesn't know as a kind are ignored, not saved
  assert.equal(A.plan(I({action:"add_expense",amount:200,date:"today",description:"Gift",expense_kind:"micro",category:"misc stuff"}),ctx(ACCTS,["aj gift 200"])).draft.cat,undefined);
  assert.deepEqual(A.validateDraft({type:"earning",amount:100,date:TODAY,cat:"Fun",warnings:[]},ctx(ACCTS,[])),["Unknown kind of spending."]);
  assert.equal(A.knownCat("khabar"),"Food");assert.equal(A.knownCat("Jamuna Future Park"),"Shopping");assert.equal(A.knownCat("xyz"),null);
});

test("kinds of their own: any word they give an expense or a budget, and it counts everywhere",()=>{
  const ents=[...ACCTS,{id:"p1",type:"micro",date:TODAY,amount:850,desc:"Whiskas",cat:"Pets",createdAt:1},{id:"p2",type:"micro",date:TODAY,amount:200,desc:"Vet",cat:"Pets",createdAt:2},
    {id:"g1",type:"micro",date:TODAY,amount:500,desc:"Shari for Ma",cat:"Family",createdAt:3},{id:"g2",type:"micro",date:TODAY,amount:90,desc:"pets toy",createdAt:4},
    {id:"f1",type:"micro",date:TODAY,amount:70,desc:"Lunch",cat:"Food",createdAt:5},{id:"b1",type:"budget",name:"Car servicing",amount:3000},{id:"b2",type:"budget",name:"All spending",amount:9000},{id:"s1",type:"shopcost",cat:"Ads",amount:5,date:TODAY}];
  assert.equal(A.spendCat(ents.find(e=>e.id==="p1")),"Pets");assert.deepEqual(A.myKinds(ents),["Pets","Car servicing","Family"],"the most used first; not the ready ones, All spending or a business cost");
  // what someone types: a ready kind, one they have by its own spelling, a new one, or nothing usable
  assert.deepEqual(["food","  pets ","hobby","other","micro","all spending","","বিড়াল"].map(x=>A.kindName(x,ents)),["Food","Pets","Hobby","Other","","","","বিড়াল"]);
  assert.equal(A.kindName("x".repeat(80),[]).length,30);
  assert.deepEqual(["Toy for PETS!","carrot","বিড়াল er khabar",""].map(t=>A.kindIn(t,["Car","Pets","বিড়াল"])),["Pets","","বিড়াল",""],"whole words only");
  // a budget of their own counts what they marked, and the word in a description as it always did
  assert.equal(A.budgetStatus({name:"pets",amount:2000},ents,TODAY).spentP,85000+20000+9000);assert.equal(A.budgetStatus({name:"Food",amount:100},ents,TODAY).spentP,7000);
});

test("kinds of their own: the agent uses one they have, and makes a new one only when they say it's a kind",()=>{
  const ents=[...ACCTS,{id:"p1",type:"micro",date:"2026-12-10",amount:850,desc:"Whiskas",cat:"Pets",createdAt:1},{id:"t1",type:"micro",date:"2026-12-11",amount:50,desc:"Fishing rod",createdAt:3}];
  const add=(category,text)=>A.plan(I({action:"add_expense",amount:300,date:"today",description:"Vet",expense_kind:"micro",category}),ctx(ents,[text])).draft;
  assert.equal(add("pets","aj vet 300 pets").cat,"Pets");assert.equal(add("Hobby","aj vet 300 hobby").cat,undefined,"a word that isn't a kind yet is left alone");
  const d=add("hobby","aj vet 300, kind hobby");assert.equal(d.cat,"Hobby");assert.deepEqual(A.validateDraft(d,ctx(ents,[])),[]);
  assert.equal(add("Garden","aj vet 300, kind hobby").cat,undefined,"never a word they didn't write");
  const e=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"fishing",category:"Hobby"}),ctx(ents,["fishing rod ta hobby te dao"]));
  assert.equal(e.draft.set.cat,"Hobby");assert.deepEqual(A.validateDraft(e.draft,ctx(ents,[])),[]);
});

test("kind of spending: one entry or many can be changed later",()=>{
  const ents=[...ACCTS,{id:"m1",type:"macro",date:"2026-12-10",amount:2500,desc:"Bashundhara",createdAt:1},
    {id:"m2",type:"macro",date:"2026-12-11",amount:900,desc:"Bashundhara food court",createdAt:2},{id:"t1",type:"micro",date:"2026-12-11",amount:50,desc:"Tea",createdAt:3}];
  const one=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"food court",category:"Food"}),ctx(ents,["Bashundhara food court er ta Food e dhoro"]));
  assert.equal(one.kind,"preview",JSON.stringify(one));assert.deepEqual(one.draft.set,{cat:"Food"});
  const many=A.plan(I({action:"bulk_edit",target_type:"expense",target_text:"Bashundhara",period:"all",category:"Fun"}),ctx(ents,["Bashundhara er sob khoroch Fun e dhoro"]));
  assert.equal(many.kind,"preview",JSON.stringify(many));
  assert.deepEqual(many.draft.ops.map(o=>[o.id,o.set.cat]),[["m2","Fun"],["m1","Fun"]]);
  assert.equal(rowsOf(many.draft)["Kind of spending"],"→ Fun (2)");
  const op=A.draftToOp(many.draft,{uid:"u1",opId:"ag_"+"2".repeat(24),now:1});
  assert.deepEqual(op.steps.map(s=>[s.do,s.id,s.set.cat]),[["update","m2","Fun"],["update","m1","Fun"]]);
});

test("loans: someone owes you, a repayment with no amount closes the loan and the money goes back to its wallet",async()=>{
  const ents=[...ACCTS,{id:"l1",type:"loanOut",date:"2026-12-01",amount:500,party:"Rahul",accountId:"bk",returnDate:"",settled:false}];
  const owed=A.plan(I({action:"add_loan_given",amount:2000,person:"Karim",date:"today"}),ctx(ents,["করিমের কাছ থেকে ২,০০০ টাকা পাই আজ"]));
  assert.equal(owed.draft.type,"loanOut");assert.equal(owed.draft.accountId,undefined,"no wallet changes for money owed");
  const r=A.plan(I({action:"loan_repayment",person:"Rahul",loan_direction:"given",date:"today"}),ctx(ents,["রাহুল টাকা ফেরত দিয়েছে আজ"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.equal(r.draft.amount,50000);assert.equal(r.draft.accountId,"bk");
  assert.match(r.draft.warnings.join(" "),/didn't say how much, so this is the full ৳500/);
  const rows=rowsOf(r.draft);assert.equal(rows.Status,"Marked as returned");assert.equal(rows["Received in"],"bKash · ৳8,500 → ৳9,000");
  const db=dbOf(ents);await commit(r.draft,db,"ag_"+"3".repeat(24));
  const loan=db.docs.get("l1");assert.equal(loan.settled,true);assert.equal(loan.repayments[0].accountId,"bk");
  const after=[...db.docs].map(([id,d])=>Object.assign({id},d));
  assert.equal(AC.summarize(after,TODAY).rows.find(x=>x.id==="bk").balP,900000,"bKash is back where it was");
  assert.ok(AC.movements("bk",after,TODAY).some(m=>m.repay&&m.p===50000));
  // a named account wins; an amount in the message is never replaced by the full loan
  assert.equal(A.plan(I({action:"loan_repayment",person:"Rahul",loan_direction:"given",date:"today",account:"cash"}),ctx(ents,["Rahul aj cash e ferot dise"])).draft.accountId,"cs");
  const part=A.plan(I({action:"loan_repayment",person:"Rahul",loan_direction:"given",date:"today"}),ctx(ents,["Rahul 200 ferot dise aj"]));
  assert.equal(part.kind,"ask");assert.equal(part.question,"How much was paid back? Or say \"full\".");
  // paying back a loan you took comes out of the wallet
  const took=[...ACCTS,{id:"l2",type:"loanIn",date:"2026-12-01",amount:1000,party:"Mama",accountId:"cs",returnDate:"",settled:false}];
  const back=A.plan(I({action:"loan_repayment",person:"Mama",loan_direction:"taken",amount:400,date:"today"}),ctx(took,["Mama ke 400 ferot dilam aj"]));
  assert.equal(rowsOf(back.draft)["Paid from"],"Cash · ৳1,900 → ৳1,500");
});

test("savings plan: from the last 3 months, cutting flexible kinds first; the AI never sees the entries",()=>{
  const ents=[...ACCTS.slice(0,1)];let n=0;const add=(type,date,amount,desc)=>ents.push({id:"x"+(n++),type,date,amount,desc});
  for(const m of["2026-09","2026-10","2026-11"]){add("earning",m+"-01",30000,"Salary");add("macro",m+"-02",10000,"House rent");add("micro",m+"-05",6000,"Lunch and khabar");
    add("macro",m+"-10",4000,"Daraz shopping");add("micro",m+"-12",3000,"Uber");add("micro",m+"-15",2500,"Movie and party");add("macro",m+"-20",1500,"Electricity bill")}
  const q=(o,t)=>A.plan(I(Object.assign({action:"query",query_kind:"savings_plan"},o)),ctx(ents,[t]));
  const bike=q({amount:50000,months:6,description:"Bike"},"আমি আগামী ৬ মাসে ৫০,০০০ টাকার একটা বাইক কিনতে চাই, কীভাবে সেভ করব?");
  assert.equal(bike.kind,"answer");
  const L=bike.text.split("\n");
  assert.equal(L[0],"Goal: ৳50,000 for the bike in 6 months, so about ৳8,334 a month.");
  assert.equal(L[1],"Your last 3 months (September–November 2026) on average: earned ৳30,000, spent ৳27,000, so ৳3,000 left over a month.");
  assert.ok(L.includes("• Fun: ৳2,500 → ৳1,250 a month (৳1,250 less, about ৳42 a day)"));
  assert.ok(L.includes("• Shopping: ৳4,000 → ৳2,000 a month (৳2,000 less, about ৳67 a day)"));
  assert.ok(!bike.text.includes("Rent:")&&!bike.text.includes("Bills:"),"rent and bills aren't cut");
  assert.match(bike.text,/That frees ৳5,340 a month, enough to save ৳8,334 and have the bike by June 2027/);
  assert.match(bike.basis,/the AI only read your question/);
  assert.match(q({amount:15000,months:6,description:"Phone"},"6 mash e 15000 er phone").text,/You can do it: put ৳2,500 aside each month/);
  assert.match(q({amount:150000,months:6,description:"Bike"},"6 mash e 150000 er bike").text,/so plan for 18 months instead \(by June 2028\)/);
  assert.match(q({amount:50000},"50000 jomate chai").text,/in how many months/);
  assert.match(q({amount:99999,months:6},"6 mash e kichu taka").text,/How much do you want to save/,"an amount the user didn't say is never used");
  assert.match(A.plan(I({action:"query",query_kind:"savings_plan",amount:5000,months:2}),ctx(ACCTS,["2 mash e 5000"])).text,/at least one full month/);
});

test("monthly repeats that add themselves: saved with auto, one entry per month, switched off by an edit",async()=>{
  const r=A.plan(I({action:"add_recurring",description:"Netflix",amount:1100,day:14,recurring_type:"expense",expense_kind:"micro",account:"visa",auto_add:true}),
    ctx(ACCTS,["proti mash er 14 tarikh e Netflix 1100 auto kete nao card theke"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));assert.equal(r.draft.auto,true);
  assert.match(rowsOf(r.draft).How,/^Adds itself on its day/);
  assert.match(A.doneText(r.draft),/and adds itself\.$/);
  const db=dbOf(ACCTS),opId="ag_"+"4".repeat(24);await commit(r.draft,db,opId);
  assert.equal(db.docs.get(opId).auto,true);
  const rec=Object.assign({id:opId},db.docs.get(opId)),ents=[...ACCTS,rec];
  const due=A.recurringDue(ents,TODAY);assert.equal(due.length,1);
  const x=A.recurringDraft(rec,due[0].month,ctx(ents,[]));
  const op=A.draftToOp(x.draft,{uid:"u1",opId:x.opId,now:1});
  assert.equal((await A.commitOp(op,db)).status,"saved");
  assert.equal((await A.commitOp(op,db)).status,"duplicate","another device can't add it again");
  assert.deepEqual(db.docs.get(opId).done,["2026-12"]);
  const off=A.plan(I({action:"edit_entry",target_type:"recurring",target_text:"Netflix",auto_add:false}),ctx(ents,["Netflix auto bondho koro"]));
  assert.equal(off.kind,"preview",JSON.stringify(off));assert.deepEqual(off.draft.set,{auto:false});
  assert.equal(rowsOf(off.draft)["Adds itself"],"Yes, on its day → No, I tap Add");
  // without auto, nothing changes
  assert.equal(A.plan(I({action:"add_recurring",description:"Rent",amount:8000,day:1,recurring_type:"expense",expense_kind:"macro"}),ctx(ACCTS,["proti mash er 1 tarikh e rent 8000"])).draft.auto,false);
});

test("alerts: a budget warns once an expense takes it past 80%; Home compares this week with last week",()=>{
  const ents=[...ACCTS,{id:"bf",type:"budget",name:"Food",amount:1000},{id:"f1",type:"micro",date:"2026-12-02",amount:700,desc:"Lunch"}];
  const r=A.plan(I({action:"add_expense",amount:150,date:"today",description:"Lunch",expense_kind:"micro"}),ctx(ents,["aj lunch 150"]));
  assert.deepEqual(r.draft.warnings,["This uses 85% of your Food budget, with ৳150 left this month."]);
  const again=A.plan(I({action:"add_expense",amount:50,date:"today",description:"Tea",expense_kind:"micro"}),ctx(ents.concat([{id:"f2",type:"micro",date:"2026-12-03",amount:150,desc:"Lunch"}]),["aj tea 50"]));
  assert.deepEqual(again.draft.warnings,[],"already past 80%: no repeat warning until it goes over");
  const wk=[{id:"a",type:"micro",date:"2026-12-05",amount:400,desc:"Lunch"},{id:"b",type:"micro",date:"2026-12-07",amount:300,desc:"Rickshaw"},
    {id:"c",type:"micro",date:"2026-12-12",amount:900,desc:"Biriyani"},{id:"d",type:"micro",date:"2026-12-14",amount:800,desc:"Lunch"},{id:"e",type:"micro",date:"2026-12-13",amount:250,desc:"Rickshaw"}];
  const w=A.weekInsight(wk,TODAY);
  assert.equal(w.from,"2026-12-12");assert.equal(w.days,3);assert.equal(w.nowP,195000);assert.equal(w.beforeP,70000,"only the same days last week (Sat 5 – Mon 7)");
  assert.deepEqual(w.up,[{cat:"Food",nowP:170000,beforeP:40000,pct:325}]);
});

test("alerts: ৳1,000 or more on a kind that was nothing last week shows as new",()=>{
  const w=A.weekInsight([{id:"a",type:"macro",date:"2026-12-13",amount:2500,desc:"Bashundhara",cat:"Shopping"},{id:"b",type:"micro",date:"2026-12-14",amount:900,desc:"Uber"}],TODAY);
  assert.deepEqual(w.up,[{cat:"Shopping",nowP:250000,beforeP:0,pct:null}],"৳900 of Transport is below the bar");
});

test("savings plan: years count as months (1 bochore = 12)",()=>{
  const ents=[{id:"e",type:"earning",date:"2026-11-01",amount:30000,desc:"Salary"},{id:"m",type:"macro",date:"2026-11-02",amount:20000,desc:"House rent"}];
  const r=A.plan(I({action:"query",query_kind:"savings_plan",amount:120000,months:12}),ctx(ents,["1 bochore 120000 jomate chai, kivabe?"]));
  assert.match(r.text,/^Goal: ৳1,20,000 in 12 months, so about ৳10,000 a month\./);
  assert.match(r.text,/You can do it: put ৳10,000 aside each month/);
  assert.match(A.plan(I({action:"query",query_kind:"savings_plan",amount:120000,months:12}),ctx(ents,["২ বছরে ১২০০০০"])).text,/in how many months/,"2 years isn't 12 months");
});
