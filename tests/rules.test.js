// Firestore rules + transactional writes against the real Firestore emulator (run with: npm run test:firebase).
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("fs");
const path=require("path");
const{initializeTestEnvironment,assertFails,assertSucceeds}=require("@firebase/rules-unit-testing");
const A=require("../agent/core.js");

const PID="money-ledger-fdda7";
let env;
test.before(async()=>{
  env=await initializeTestEnvironment({projectId:PID,firestore:{rules:fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8"),host:"127.0.0.1",port:8080}});
});
test.after(async()=>{await env.cleanup()});
test.beforeEach(async()=>{await env.clearFirestore()});

const dbFor=uid=>env.authenticatedContext(uid).firestore();
const col=(db,uid)=>db.collection("users/"+uid+"/entries");
const adapter=(db,uid)=>({runTransaction:f=>db.runTransaction(f),doc:id=>col(db,uid).doc(id)});

test("user isolation: A cannot read or write B's entries; signed-out users get nothing",async()=>{
  await env.withSecurityRulesDisabled(async c=>{await c.firestore().doc("users/bob/entries/e1").set({type:"earning",date:"2026-12-01",amount:100,desc:""})});
  const alice=dbFor("alice");
  await assertFails(alice.doc("users/bob/entries/e1").get());
  await assertFails(col(alice,"bob").get());
  await assertFails(alice.doc("users/bob/entries/e2").set({type:"earning",date:"2026-12-01",amount:5,desc:""}));
  await assertFails(alice.doc("users/bob/entries/e1").update({amount:1}));
  await assertFails(alice.doc("users/bob/entries/e1").delete());
  const anon=env.unauthenticatedContext().firestore();
  await assertFails(anon.doc("users/bob/entries/e1").get());
  await assertSucceeds(dbFor("bob").doc("users/bob/entries/e1").get());
});
test("existing app writes still pass (forms, edits, projects, migration shape)",async()=>{
  const db=dbFor("alice"),c=col(db,"alice");
  await assertSucceeds(c.doc("a").set({type:"earning",createdAt:1,date:"2026-12-01",amount:1500.5,desc:"Salary",party:"Acme"}));
  await assertSucceeds(c.doc("b").set({type:"micro",createdAt:1,date:"2026-12-01",amount:360,desc:"Food",expr:"20+300+40"}));
  await assertSucceeds(c.doc("c").set({type:"macro",createdAt:1,date:"2026-12-01",amount:12000,desc:"Rent"}));
  await assertSucceeds(c.doc("d").set({type:"loanOut",createdAt:1,date:"2026-12-01",amount:2000,desc:"",party:"Rahim",returnDate:"",settled:false}));
  await assertSucceeds(c.doc("e").set({type:"project",createdAt:1,name:"Shoot",date:"",members:[{name:"A",pct:null}],items:[{cat:"Food",label:"Lunch",amount:100,paidBy:"A"}]}));
  await assertSucceeds(c.doc("d").update({settled:true}));
  await assertSucceeds(c.doc("a").set({type:"earning",createdAt:1,date:"2026-12-02",amount:1600,desc:"Salary",party:"Acme"}));
  await assertSucceeds(c.doc("a").delete());
});
test("server-side validation rejects bad entries",async()=>{
  const c=col(dbFor("alice"),"alice");
  const ok={type:"macro",createdAt:1,date:"2026-12-01",amount:100,desc:""};
  const bad=[
    Object.assign({},ok,{amount:0}),Object.assign({},ok,{amount:-5}),Object.assign({},ok,{amount:"100"}),Object.assign({},ok,{amount:1e12}),
    Object.assign({},ok,{type:"transfer"}),Object.assign({},ok,{date:"01/12/2026"}),Object.assign({},ok,{balance:5}),
    Object.assign({},ok,{desc:"x".repeat(501)}),Object.assign({},ok,{projectId:"p1"}),Object.assign({},ok,{repayments:[]}),
    Object.assign({},ok,{source:"ai_agent",operationId:"ag_"+"0".repeat(24),createdBy:"mallory"}),
    Object.assign({},ok,{source:"something",operationId:"x",createdBy:"alice"})
  ];
  for(const[i,d]of bad.entries())await assertFails(c.doc("x"+i).set(d));
  await assertSucceeds(c.doc("ok").set(ok));
  await assertFails(c.doc("ok").update({type:"earning"}),"type can't change");
});
test("accounts, transfers with a fee, EMIs and entries linked to an account pass; malformed ones don't",async()=>{
  const c=col(dbFor("alice"),"alice");
  const good={
    cash:{type:"account",kind:"cash",name:"Cash",opening:500,createdAt:1},
    bk:{type:"account",kind:"mfs",name:"bKash",opening:0,createdAt:1},
    card:{type:"account",kind:"card",name:"City Visa",opening:-2500.5,limit:100000,billDay:5,dueDay:25,createdAt:1},
    fdr:{type:"account",kind:"savings",name:"FDR",opening:200000,maturity:"2027-06-30",createdAt:1},
    t1:{type:"transfer",date:"2026-12-05",amount:2000,from:"bk",to:"cash",desc:"Agent",createdAt:1},
    t1_fee:{type:"micro",date:"2026-12-05",amount:37,expr:"37",desc:"Transaction fee · bKash → Cash",accountId:"bk",transferId:"t1",createdAt:1},
    m1:{type:"emi",name:"Phone",amount:5000,months:12,date:"2026-11-10",cardId:"card",createdAt:1},
    m2:{type:"emi",name:"Fridge",amount:3000,months:3,date:"2027-01-01",createdAt:1},
    e1:{type:"earning",date:"2026-12-01",amount:45000,desc:"Salary",accountId:"cash",createdAt:1},
    l1:{type:"loanOut",date:"2026-12-01",amount:1000,desc:"",party:"Rahim",returnDate:"",settled:false,accountId:"bk",createdAt:1}
  };
  for(const[id,d]of Object.entries(good))await assertSucceeds(c.doc(id).set(d));
  await assertSucceeds(c.doc("cash").update({opening:750,name:"Wallet"}));
  const bad=[
    Object.assign({},good.cash,{kind:"crypto"}),Object.assign({},good.cash,{name:""}),Object.assign({},good.cash,{opening:"5"}),
    Object.assign({},good.cash,{amount:5}),Object.assign({},good.cash,{limit:1000}),Object.assign({},good.cash,{billDay:5}),
    Object.assign({},good.card,{dueDay:32}),Object.assign({},good.card,{limit:-1}),Object.assign({},good.card,{maturity:"2027-01-01"}),
    Object.assign({},good.t1,{to:"bk"}),(({to,...r})=>r)(good.t1),Object.assign({},good.t1,{amount:0}),
    Object.assign({},good.e1,{from:"bk"}),Object.assign({},good.e1,{transferId:"t1"}),Object.assign({},good.e1,{accountId:""}),
    Object.assign({},good.m1,{months:0}),Object.assign({},good.m1,{months:2.5}),(({months,...r})=>r)(good.m1),
    Object.assign({},good.e1,{cardId:"card"}),Object.assign({},good.e1,{months:3}),Object.assign({},good.e1,{kind:"cash"}),
    {type:"project",name:"P",members:[],items:[],accountId:"cash"}
  ];
  for(const[i,d]of bad.entries())await assertFails(c.doc("bad"+i).set(d),"bad #"+i);
  await assertFails(c.doc("t1").update({type:"micro"}),"type can't change");
});
test("a mess project (split by meals) with settle-up payments passes; split and payments elsewhere don't",async()=>{
  const c=col(dbFor("alice"),"alice");
  const mess={type:"project",name:"Basa December",date:"2026-12-01",split:"meals",createdAt:1,
    members:[{name:"Rafi",meals:30},{name:"Sabbir",meals:26.5}],
    items:[{cat:"Bazar",label:"Bazar",amount:5000,paidBy:"Rafi"},{cat:"Rent",label:"Rent",amount:9000,paidBy:"Rafi",even:true}],
    payments:[{from:"Sabbir",to:"Rafi",amount:3000,date:"2026-12-10",createdAt:2}]};
  await assertSucceeds(c.doc("mess").set(mess));
  await assertSucceeds(c.doc("mess").update({payments:[],members:[{name:"Rafi",meals:31},{name:"Sabbir",meals:26.5}]}));
  await assertSucceeds(c.doc("trip").set({type:"project",name:"Trip",members:[],items:[],payments:[{from:"A",to:"B",amount:5}]}));
  const bad=[Object.assign({},mess,{split:"pct"}),Object.assign({},mess,{payments:"x"}),Object.assign({},mess,{payments:Array(1001).fill({from:"A",to:"B",amount:1})}),
    {type:"micro",date:"2026-12-01",amount:5,split:"meals"},{type:"earning",date:"2026-12-01",amount:5,payments:[]}];
  for(const[i,d]of bad.entries())await assertFails(c.doc("bad"+i).set(d),"bad #"+i);
});
test("agent writes: create, append project item and repayment pass the rules; duplicates are skipped",async()=>{
  const db=dbFor("alice"),ad=adapter(db,"alice");
  await col(db,"alice").doc("p1").set({type:"project",createdAt:1,name:"Sunday shoot",date:"2026-12-01",members:[],items:[]});
  const ents=async()=>(await col(db,"alice").get()).docs.map(d=>Object.assign({id:d.id},d.data()));
  const I=o=>A.validateIntent(Object.assign(Object.fromEntries(Object.keys(A.FIELDS).map(k=>[k,null])),o)).intent;
  const run=async(intent,texts)=>{
    const r=A.plan(intent,{entries:await ents(),today:"2026-12-13",texts});
    assert.equal(r.kind,"preview",JSON.stringify(r));
    const op=A.draftToOp(r.draft,{uid:"alice",opId:A.newOperationId(),now:Date.now()});
    assert.equal((await A.commitOp(op,ad)).status,"saved");
    assert.equal((await A.commitOp(op,ad)).status,"duplicate");
    return op;
  };
  const e=await run(I({action:"add_earning",amount:5000,date:"today",project:"sunday",person:"Client"}),["aj 5000"]);
  await run(I({action:"add_project_income",amount:3000,date:"today",project:"sunday"}),["aj 3000"]);
  await run(I({action:"add_expense",amount_expr:"20+300+40",date:"today",expense_kind:"micro"}),["aj 20+300+40"]);
  const loan=await run(I({action:"add_loan_given",amount:2000,date:"today",person:"Rahim"}),["aj Rahim 2000"]);
  await run(I({action:"loan_repayment",amount:500,date:"today",person:"Rahim",loan_direction:"given"}),["aj 500"]);
  await run(I({action:"add_project_cost",project:"Sunday shoot",category:"Food",amount:870,paid_by:"Nayeem"}),["870"]);
  const all=await ents();
  assert.equal(all.length,5);
  assert.equal(all.find(x=>x.id===e.opId).source,"ai_agent");
  const l=all.find(x=>x.id===loan.opId);
  assert.equal(A.outstandingPoisha(l),150000);assert.equal(l.repayments.length,1);
  assert.equal(all.find(x=>x.id==="p1").items.length,1);
  // the ledger matches the queries
  const q=A.runQuery({query_kind:"money_left",period:"this_month"},{entries:all,today:"2026-12-13"});
  assert.match(q.text,/Money left this month: ৳7,640/);
});
test("concurrent repayments can't push a loan below zero",async()=>{
  const db=dbFor("alice"),ad=adapter(db,"alice");
  await col(db,"alice").doc("l1").set({type:"loanIn",createdAt:1,date:"2026-12-01",amount:1000,desc:"",party:"Mama",returnDate:"",settled:false});
  const op=()=>({kind:"repay",opId:A.newOperationId(),docId:"l1",repayment:{date:"2026-12-13",amount:700,source:"ai_agent",operationId:"x",createdBy:"alice",createdAt:1}});
  const res=await Promise.allSettled([A.commitOp(op(),ad),A.commitOp(op(),ad)]);
  assert.equal(res.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(res.filter(r=>r.status==="rejected"&&r.reason.code==="over_repay").length,1);
  const l=(await col(db,"alice").doc("l1").get()).data();
  assert.equal(l.repayments.length,1);assert.equal(A.outstandingPoisha(l),30000);
});
test("budgets and monthly repeats pass the rules; malformed ones don't",async()=>{
  const c=col(dbFor("alice"),"alice");
  await assertSucceeds(c.doc("b1").set({type:"budget",name:"Food",amount:5000,createdAt:1}));
  await assertSucceeds(c.doc("r1").set({type:"recurring",name:"House rent",amount:8000,entryType:"macro",day:1,date:"2027-01-01",done:[],accountId:"bk",createdAt:1}));
  await assertSucceeds(c.doc("r1").update({done:["2027-01"]}));
  await assertFails(c.doc("b2").set({type:"budget",name:"",amount:5000}));
  await assertFails(c.doc("b3").set({type:"budget",name:"Food",amount:0}));
  await assertFails(c.doc("r2").set({type:"recurring",name:"Rent",amount:8000,entryType:"loanOut",day:1,date:"2027-01-01"}));
  await assertFails(c.doc("r3").set({type:"recurring",name:"Rent",amount:8000,entryType:"macro",day:32,date:"2027-01-01"}));
  await assertFails(c.doc("r4").set({type:"recurring",name:"Rent",amount:8000,entryType:"macro",day:1}),"needs its first date");
  await assertFails(c.doc("x1").set({type:"macro",date:"2027-01-01",amount:10,desc:"",day:1}),"day is only for repeats");
  await assertFails(c.doc("x2").set({type:"micro",date:"2027-01-01",amount:10,desc:"",done:[]}),"done is only for repeats");
  await assertFails(c.doc("r1").update({type:"budget"}),"a repeat can't turn into something else");
});
test("agent writes for several entries, many at once and a repeat's month pass the rules",async()=>{
  const db=dbFor("alice"),c=col(db,"alice"),ad=adapter(db,"alice");
  await c.doc("bk").set({type:"account",kind:"mfs",name:"bKash",opening:5000,createdAt:1});
  await c.doc("m1").set({type:"micro",date:"2026-12-12",amount:120,desc:"Lunch",expr:"120",accountId:"bk",createdAt:1});
  await c.doc("m2").set({type:"micro",date:"2026-12-12",amount:40,desc:"Rickshaw",expr:"40",createdAt:1});
  const ents=async()=>(await c.get()).docs.map(d=>Object.assign({id:d.id},d.data()));
  const ctx=async t=>({entries:await ents(),today:"2026-12-13",texts:t});
  const I=o=>A.validateIntent(A.blankIntent(o)).intent;
  const save=async(r,opId)=>{assert.equal(r.kind,"preview",JSON.stringify(r));const op=A.draftToOp(r.draft,{uid:"alice",opId:opId||A.newOperationId(),now:1});
    assert.equal((await A.commitOp(op,ad)).status,"saved");return op};
  // several at once
  const batch=await save(A.plan(I({action:"add_many",date:"today",items:[{action:"add_expense",amount:60,description:"Cha",expense_kind:"micro",account:"bKash"},
    {action:"add_loan_given",amount:1000,person:"Rahim"}]}),await ctx(["aj cha 60 bKash theke, Rahim ke 1000 dhar"])));
  assert.equal(batch.steps.length,2);
  // yesterday's micro → macro (new ids, old ones deleted)
  await save(A.plan(I({action:"bulk_edit",target_type:"expense",target_date:"yesterday",expense_kind:"macro"}),await ctx(["gotokal er sob micro ke macro koro"])));
  let all=await ents();
  assert.deepEqual(all.filter(e=>e.date==="2026-12-12").map(e=>e.type),["macro","macro"]);
  assert.ok(!all.some(e=>e.id==="m1"||e.id==="m2"));
  // a budget and a repeat, then that repeat's month added from Home
  await save(A.plan(I({action:"set_budget",category:"Food",amount:3000}),await ctx(["food e 3000 budget"])));
  await save(A.plan(I({action:"add_recurring",description:"Wi-Fi",amount:1000,recurring_type:"expense",expense_kind:"macro",day:13,account:"bKash"}),await ctx(["proti mash er 13 tarikh e wifi 1000 bKash theke"])));
  all=await ents();
  const rec=all.find(e=>e.type==="recurring"),due=A.recurringDue(all,"2026-12-13");
  assert.equal(due.length,1,"due today");
  const x=A.recurringDraft(rec,due[0].month,{entries:all,today:"2026-12-13"});
  await save(x,x.opId);
  all=await ents();
  assert.equal(all.find(e=>e.id===x.opId).type,"macro");assert.deepEqual(all.find(e=>e.id===rec.id).done,["2026-12"]);
  // then delete what's left of yesterday
  await save(A.plan(I({action:"bulk_delete",target_type:"expense",target_date:"yesterday"}),await ctx(["gotokal er sob khoroch delete koro"])));
  assert.ok(!(await ents()).some(e=>e.date==="2026-12-12"));
});
test("a kind of spending, a repeat that adds itself and a repayment into a wallet pass the rules",async()=>{
  const db=dbFor("alice"),c=col(db,"alice"),ad=adapter(db,"alice");
  await assertSucceeds(c.doc("k1").set({type:"macro",date:"2027-01-01",amount:3000,desc:"Bashundhara",cat:"Shopping",createdAt:1}));
  await assertSucceeds(c.doc("k1").update({cat:"Fun"}));
  await assertFails(c.doc("k2").set({type:"earning",date:"2027-01-01",amount:10,desc:"",cat:"Fun"}),"only expenses have a kind of spending");
  await assertFails(c.doc("k3").set({type:"micro",date:"2027-01-01",amount:10,desc:"",cat:""}),"not empty");
  await assertFails(c.doc("k4").set({type:"micro",date:"2027-01-01",amount:10,desc:"",cat:5}));
  await assertSucceeds(c.doc("a1").set({type:"recurring",name:"Netflix",amount:1100,entryType:"micro",day:5,date:"2027-01-05",done:[],auto:true,createdAt:1}));
  await assertSucceeds(c.doc("a1").update({auto:false}));
  await assertFails(c.doc("a2").set({type:"recurring",name:"Netflix",amount:1100,entryType:"micro",day:5,date:"2027-01-05",auto:"yes"}));
  await assertFails(c.doc("a3").set({type:"micro",date:"2027-01-01",amount:10,desc:"",auto:true}),"auto is only for repeats");
  // the agent's repayment back into bKash
  await c.doc("bk").set({type:"account",kind:"mfs",name:"bKash",opening:5000,createdAt:1});
  await c.doc("l1").set({type:"loanOut",date:"2026-12-01",amount:500,party:"Rahul",accountId:"bk",returnDate:"",settled:false,createdAt:1});
  const ents=(await c.get()).docs.map(d=>Object.assign({id:d.id},d.data()));
  const r=A.plan(A.validateIntent(A.blankIntent({action:"loan_repayment",person:"Rahul",loan_direction:"given",date:"today"})).intent,{entries:ents,today:"2026-12-14",texts:["Rahul taka ferot dise aj"]});
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.equal((await A.commitOp(A.draftToOp(r.draft,{uid:"alice",opId:A.newOperationId(),now:1}),ad)).status,"saved");
  const l=(await c.doc("l1").get()).data();
  assert.equal(l.settled,true);assert.equal(l.repayments[0].accountId,"bk");
});
test("a savings goal with its deposits passes the rules; malformed ones don't",async()=>{
  const c=col(dbFor("alice"),"alice");
  await assertSucceeds(c.doc("g1").set({type:"goal",name:"New laptop",amount:80000,date:"2027-06-30",deposits:[],createdAt:1}));
  await assertSucceeds(c.doc("g1").update({deposits:[{date:"2026-12-01",amount:36000}]}));
  await assertSucceeds(c.doc("g2").set({type:"goal",name:"Eid",amount:15000,date:"",createdAt:1}));
  await assertFails(c.doc("g3").set({type:"goal",name:"",amount:1000}),"a goal needs a name");
  await assertFails(c.doc("g4").set({type:"goal",name:"Trip",amount:0}),"and an amount to reach");
  await assertFails(c.doc("g5").set({type:"goal",name:"Trip",amount:1000,date:"next year"}));
  await assertFails(c.doc("x3").set({type:"micro",date:"2027-01-01",amount:10,desc:"",deposits:[]}),"deposits are only for goals");
  await assertFails(c.doc("g1").update({type:"budget"}),"a goal can't turn into something else");
});
test("a phone's nightly summary setting: only its owner can save, read or remove it, and it must look right",async()=>{
  const db=dbFor("alice"),dev=db.collection("users/alice/devices");
  const ok={token:"fcm-token-1",on:true,hour:22,tz:"Asia/Dhaka",amounts:true,apart:["bk"],loansInLeft:false,createdAt:1,updatedAt:1};
  await assertSucceeds(dev.doc("p1").set(ok));
  await assertSucceeds(dev.doc("p1").set({hour:21,updatedAt:2},{merge:true}));
  await assertSucceeds(dev.doc("p1").get());
  await assertFails(dbFor("bob").collection("users/alice/devices").doc("p1").get(),"someone else's phone");
  await assertFails(dbFor("bob").collection("users/alice/devices").doc("p2").set(ok));
  await assertFails(dev.doc("p3").set(Object.assign({},ok,{hour:24})));
  await assertFails(dev.doc("p3").set(Object.assign({},ok,{token:""})));
  await assertFails(dev.doc("p3").set(Object.assign({},ok,{tz:""})));
  await assertFails(dev.doc("p3").set(Object.assign({},ok,{lastSent:"tonight"})));
  await assertFails(dev.doc("p3").set(Object.assign({},ok,{secret:"x"})),"nothing else");
  await assertSucceeds(dev.doc("p1").delete());
});
