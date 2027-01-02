// Firestore rules + transactional writes against the real Firestore emulator (run with: npm run test:firebase).
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("fs");
const path=require("path");
const{initializeTestEnvironment,assertFails,assertSucceeds}=require("@firebase/rules-unit-testing");
const A=require("../agent/core.js");
const FB=require("firebase/compat/app").default;require("firebase/compat/firestore");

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
  await assertSucceeds(c.doc("k1").update({cat:"Barir kaj & বিড়াল"}),"a kind of their own");await assertFails(c.doc("k1").update({cat:"x".repeat(41)}),"at most 40 letters");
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

test("office claims: a claim is money lent with its mark; the photo is a small JPEG that only its owner opens",async()=>{
  const db=dbFor("worker"),c=col(db,"worker"),ph=db.collection("users/worker/photos"),k={type:"loanOut",claim:true,party:"Office",date:"2026-12-05",amount:350,expr:"200+150",desc:"Taxi",cat:"Transport",returnDate:"",settled:false,photo:"p1",createdAt:1};
  const jpg=n=>FB.firestore.Blob.fromUint8Array(new Uint8Array(n)),P={at:1,w:900,h:1200,jpg:jpg(150000)};
  await assertSucceeds(c.doc("c1").set(k));await assertSucceeds(c.doc("c1").update({repayments:[{date:"2026-12-10",amount:350}],settled:true}));
  await assertFails(c.doc("c2").set(Object.assign({},k,{type:"micro"})),"an expense can't be a claim as well");
  await assertFails(c.doc("c2").set(Object.assign({},k,{claim:"yes"})));
  await assertFails(c.doc("c2").set({type:"loanOut",party:"Rahim",date:"2026-12-05",amount:350,photo:"p1"}),"a photo is only for a claim");
  await assertFails(c.doc("c2").set({type:"loanOut",party:"Rahim",date:"2026-12-05",amount:350,cat:"Food"}),"nor is a kind of spending for a loan");
  await assertSucceeds(ph.doc("p1").set(P));await assertSucceeds(ph.doc("p1").get());
  await assertFails(ph.doc("p2").set(Object.assign({},P,{jpg:jpg(300000)})),"too big");await assertFails(ph.doc("p2").set(Object.assign({},P,{place:"Dhaka"})));
  await assertFails(ph.doc("p1").set(Object.assign({},P,{w:1})),"a photo isn't changed, a new one takes its place");
  const o=dbFor("bob").collection("users/worker/photos");await assertFails(o.doc("p1").get());await assertFails(o.doc("p3").set(P));await assertFails(o.doc("p1").delete());
  await assertSucceeds(ph.doc("p1").delete());
});

test("online business: sales and business costs have a shape of their own; money to and from the owner is marked",async()=>{
  const c=col(dbFor("seller"),"seller"),s={type:"sale",date:"2026-12-16",name:"Cotton saree",party:"Rima",amount:1580,cost:900,ship:70,via:"Pathao",state:"sent",repayments:[],createdAt:1},k={type:"shopcost",cat:"Ads",amount:300,date:"2026-12-16",desc:"Boost",createdAt:1},bad=(d,why)=>assertFails(c.doc("bad").set(d),why);
  await assertSucceeds(c.doc("s1").set(s));await assertSucceeds(c.doc("s1").set(Object.assign({},s,{state:"done",doneOn:"2026-12-18",paidOut:"2026-12-20",repayments:[{date:"2026-12-16",amount:100}]})));await assertSucceeds(c.doc("s2").set(Object.assign({},s,{via:"",state:"done",cost:0,ship:0,party:""})));
  for(const x of[{name:""},{amount:0},{cost:-5},{ship:"70"},{state:"lost"},{via:"",state:"sent"},{doneOn:"soon"},{date:""},{cat:"Ads"},{accountId:"bk"},{repayments:"all"}])await bad(Object.assign({},s,x),JSON.stringify(x));
  await assertSucceeds(c.doc("k1").set(k));for(const x of[{cat:"Food"},{amount:-1},{name:"x"},{state:"done"},{accountId:"bk"}])await bad(Object.assign({},k,x),JSON.stringify(x));
  await assertFails(c.doc("s1").set(k),"a sale doesn't turn into a cost");
  await assertSucceeds(c.doc("t1").set({type:"earning",shop:"took",amount:2000,date:"2026-12-16",desc:"From my business",createdAt:1}));await assertSucceeds(c.doc("t2").set({type:"macro",shop:"put",amount:2000,date:"2026-12-16",desc:"Into my business",createdAt:1}));
  await bad({type:"macro",shop:"took",amount:2000,date:"2026-12-16"});await bad({type:"loanOut",shop:"put",amount:2000,date:"2026-12-16"});await bad({type:"micro",state:"done",cost:5,amount:2000,date:"2026-12-16"});
  await assertFails(dbFor("bob").doc("users/seller/entries/s1").get());
});

test("business partners: their names and percentages, and who paid a cost",async()=>{
  const c=col(dbFor("seller"),"seller"),t={type:"shopteam",date:"2026-12-16",createdAt:1,members:[{name:"Nayeem",pct:60},{name:"Rafi",pct:null}],payments:[]},k={type:"shopcost",cat:"Ads",amount:300,date:"2026-12-16",desc:"",createdAt:1},bad=(d,why)=>assertFails(c.doc("bad").set(d),why);
  await assertSucceeds(c.doc("t").set(t));await assertSucceeds(c.doc("t").set(Object.assign({},t,{payments:[{from:"Nayeem",to:"Rafi",amount:500,date:"2026-12-17",createdAt:2}]})));
  for(const x of[{members:[]},{members:[{name:"Nayeem",pct:100}]},{members:"two"},{payments:"none"},{amount:5},{date:""},{paidBy:"Rafi"}])await bad(Object.assign({},t,x),JSON.stringify(x));
  await assertSucceeds(c.doc("k").set(k));await assertSucceeds(c.doc("k").set(Object.assign({},k,{paidBy:"Nayeem 200, Rafi"})));
  await bad(Object.assign({},k,{paidBy:""}));await bad(Object.assign({},k,{paidBy:5}));await bad(Object.assign({},k,{paidBy:"x".repeat(301)}));await bad(Object.assign({},k,{cat:"Start",paidBy:"Rafi"}),"what it had before MoTa isn't a cost");
  await bad({type:"sale",date:"2026-12-16",name:"Saree",amount:10,cost:1,ship:0,via:"",state:"done",createdAt:1,paidBy:"Rafi"});await bad({type:"macro",amount:5,date:"2026-12-16",paidBy:"Rafi"});
  await assertFails(dbFor("bob").doc("users/seller/entries/t").get());
});

test("admin: only an address with a document of its own changes MoTa for everyone; nobody can give themselves one",async()=>{
  const as=(uid,email,ok=true)=>env.authenticatedContext(uid,{email,email_verified:ok}).firestore();
  await env.withSecurityRulesDisabled(async c=>{await c.firestore().doc("admins/owner@example.com").set({note:"owner"})});
  const own=as("own","owner@example.com"),rima=as("rima","rima@example.com"),fake=as("fake","owner@example.com",false),S={feat:{shop:"me",agent:"add"},show:{tasks:true},open:{glow:true},theme:"plum",glow:"off",light:"on",model:"gemini-3.5-flash-lite"},doc=d=>d.doc("app/settings");
  // is my own address there? Anyone else's, or a list, no
  assert.equal((await own.doc("admins/owner@example.com").get()).exists,true);assert.equal((await rima.doc("admins/rima@example.com").get()).exists,false);
  await assertFails(rima.doc("admins/owner@example.com").get());await assertFails(fake.doc("admins/owner@example.com").get());await assertFails(own.collection("admins").get());
  for(const d of[own,rima])for(const id of["rima@example.com","owner@example.com"])await assertFails(d.doc("admins/"+id).set({note:"me"}));await assertFails(own.doc("admins/owner@example.com").delete());
  // the settings
  await assertSucceeds(doc(own).set({feat:{},show:{},open:{}}));await assertSucceeds(doc(own).set(S));await assertSucceeds(doc(own).set({...S,theme:"pearl"}));await assertFails(doc(own).set({...S,theme:"glass"}));await assertSucceeds(doc(own).set(S));
  for(const d of[rima,fake,dbFor("plain")]){await assertSucceeds(doc(d).get());await assertFails(doc(d).set(S));await assertFails(doc(d).update({theme:"olive"}))}
  await assertFails(doc(env.unauthenticatedContext().firestore()).get());await assertFails(doc(own).delete());await assertFails(own.doc("app/other").set(S));
  for(const x of[{feat:{shop:"gone"}},{feat:"all"},{show:{lock:"no"}},{open:{theme:1}},{theme:"pink"},{glow:"yes"},{light:"auto"},{model:5},{model:"x".repeat(62)},{note:"hello"}])await assertFails(doc(own).set(Object.assign({},S,x)),JSON.stringify(x));
});

test("tuition: a student and a fee received are saved; anything else with their fields is refused",async()=>{
  const c=col(dbFor("tutor"),"tutor"),s={type:"student",name:"Rafi",amount:5000,date:"2026-10-01",days:[6,1,3],classes:["2026-12-05"],createdAt:1};
  await assertSucceeds(c.doc("s1").set(s));
  await assertSucceeds(c.doc("s1").set(Object.assign({},s,{amount:6000,was:[{until:"2026-11",amount:5000}],skip:["2026-03"],till:"2026-12-31"})));
  await assertSucceeds(c.doc("s1").set(Object.assign({},s,{days:[],rounds:[{from:"",per:16},{from:"2026-12-01",per:12}]})),"the fee after 16 classes");
  const week={slots:[{d:6,t:"17:00",m:90},{d:1,t:"17:00",m:90}],once:[{on:"2026-12-08",off:true},{on:"2026-12-09",t:"19:00",m:60}],place:"Mirpur 10",ways:[{to:"home",min:25},{to:"s2",min:15,km:2.5}]};
  await assertSucceeds(c.doc("s1").set(Object.assign({},s,{rounds:[{from:"",per:16}]},week)),"and a schedule, with the way there");
  await assertSucceeds(c.doc("s1").set(Object.assign({},s,week,{pin:{lat:23.8069,lng:90.3687}})),"and the home as a point on the map");
  for(const x of[{slots:"17:00"},{slots:Array(31).fill({d:1,t:"17:00",m:60})},{once:{}},{once:Array(201).fill({on:"2026-12-08",off:true})},{place:"x".repeat(81)},{place:5},{ways:25},{ways:Array(61).fill({to:"home",min:5})},{pin:"23.8, 90.3"},{pin:{lat:23.8}},{pin:{lat:91,lng:90}},{pin:{lat:23,lng:181}},{pin:{lat:"23",lng:"90"}},{pin:{lat:23.8,lng:90.3,name:"Anika"}}])await assertFails(c.doc("s2").set(Object.assign({},s,x)),JSON.stringify(x).slice(0,60));
  await assertFails(c.doc("e1").set({type:"macro",amount:50,date:"2026-12-02",place:"Mirpur"}));
  await assertFails(c.doc("e1").set({type:"macro",amount:50,date:"2026-12-02",pin:{lat:23.8,lng:90.3}}));
  await assertFails(c.doc("s2").set(Object.assign({},s,{rounds:16})));
  await assertFails(c.doc("s2").set(Object.assign({},s,{rounds:Array(101).fill({from:"",per:16})})));
  await assertFails(c.doc("e1").set({type:"macro",amount:50,date:"2026-12-02",rounds:[]}));
  await assertSucceeds(c.doc("f1").set({type:"earning",amount:5000,date:"2026-12-02",desc:"Tuition fee",party:"Rafi",studentId:"s1",forMonth:"2026-12",createdAt:1}));
  await assertFails(c.doc("s2").set(Object.assign({},s,{name:""})),"a student needs a name");
  await assertFails(c.doc("s2").set(Object.assign({},s,{amount:0})),"and a fee");
  await assertFails(c.doc("s2").set(Object.assign({},s,{date:""})),"and a first day");
  await assertFails(c.doc("s2").set(Object.assign({},s,{classes:"many"})));
  await assertFails(c.doc("f2").set({type:"earning",amount:5000,date:"2026-12-02",studentId:"s1"}),"which month is it for");
  await assertFails(c.doc("f2").set({type:"earning",amount:5000,date:"2026-12-02",studentId:"s1",forMonth:"December"}));
  await assertFails(c.doc("e1").set({type:"macro",amount:50,date:"2026-12-02",studentId:"s1",forMonth:"2026-12"}));
  await assertFails(c.doc("e1").set({type:"macro",amount:50,date:"2026-12-02",classes:[]}));
  await assertFails(dbFor("bob").doc("users/tutor/entries/s1").get(),"nobody else sees it");
});

/* ---------- live rooms ---------- */
const R=require("../lib/room.js");
const stamp=()=>FB.firestore.FieldValue.serverTimestamp(),FV=FB.firestore.FieldValue;
const soon=d=>new Date(Date.now()+d*864e5),T0=1798500000000;
let logN=0;
// a change and its line in the log, saved together (o: what to leave out or get wrong)
function change(db,r,who,ref,data,kind,o){
  o=o||{};const b=db.batch(),id=o.logId||"L"+(++logN),on=o.on||(ref.parent.id==="rooms"?r:ref.id);
  const d=Object.assign({},data,{log:id});o.update?b.update(ref,d):b.set(ref,d);
  if(!o.noLog){const l={who,kind,on,when:stamp()};if(o.before)l.before=o.before;if(o.after)l.after=o.after;b.set(db.doc("rooms/"+r+"/log/"+id),Object.assign(l,o.line))}
  (o.also||[]).forEach(f=>f(b));return b.commit();
}
const cost=(who,x)=>Object.assign({cat:"Food",what:"Coal",amount:500,paidBy:{[who]:500},date:"2026-12-29",createdBy:who,createdAt:T0},x);
const addCost=(db,r,who,id,x,o)=>{const d=cost(who,x);return change(db,r,who,db.doc("rooms/"+r+"/entries/"+id),d,"cost_add",Object.assign({after:{what:d.what,amount:d.amount}},o))};
const pay=(who,x)=>Object.assign({from:"nayeem",to:"rafi",amount:300,status:"sent",date:"2026-12-29",createdBy:who,createdAt:T0},x);
const addPay=(db,r,who,id,x,o)=>{const d=pay(who,x);return change(db,r,who,db.doc("rooms/"+r+"/payments/"+id),d,d.status==="sent"?"pay_sent":"pay_done",Object.assign({after:{amount:d.amount}},o))};
// Nayeem's room, made from a bill the way the app does it: the room, its invite, its costs and one line in the log
function openRoom(db,r,code,x){
  const m=R.fromProject({id:"p1",name:"BBQ",date:"2026-12-29",members:["Rafi","Nayeem","Sabbir","Joy"].map(name=>({name,pct:null})),
    items:[["Chicken",1200,"Rafi"],["Spices",400,"Nayeem"],["Coal",500,"Sabbir"],["Stand",700,"Joy"]].map(([label,amount,paidBy])=>({cat:"Food",label,amount,paidBy})),
    payments:[{from:"Joy",to:"Sabbir",amount:10,date:"2026-12-29",createdAt:1}]},Object.assign({me:"nayeem",meName:"Nayeem",myName:"Nayeem",now:T0,id:r,today:"2026-12-29",newId:(n=>()=>"n"+(++n))(0)},x));
  const room=Object.assign({},m.room,{code,codeUntil:T0,log:"start"});delete room.id;const b=db.batch();
  b.set(db.doc("rooms/"+r),room);b.set(db.doc("invites/"+code),{roomId:r,roomName:"BBQ",createdBy:"nayeem",expiresAt:soon(7)});
  b.set(db.doc("rooms/"+r+"/log/start"),{who:"nayeem",kind:"start",on:r,after:{costs:m.costs.length},when:stamp()});
  m.costs.forEach((c,i)=>b.set(db.doc("rooms/"+r+"/entries/s"+i),Object.assign({},c,{log:"start"})));
  m.pays.forEach((c,i)=>b.set(db.doc("rooms/"+r+"/payments/s"+i),Object.assign({},c,{log:"start"})));
  return{go:()=>b.commit(),room,m};
}
const ask=(db,r,uid,x)=>db.doc("rooms/"+r+"/requests/"+uid).set(Object.assign({name:uid,code:"K7P4QX",createdAt:T0},x));
const letIn=(db,r,uid,o)=>change(db,r,"nayeem",db.doc("rooms/"+r),Object.assign({["people."+uid]:{name:uid,at:T0+50},uids:FV.arrayUnion(uid)},(o||{}).set),"join",{update:true,after:{name:uid},also:[b=>b.delete(db.doc("rooms/"+r+"/requests/"+uid))]});
// a room with Rafi in it too
async function roomWithRafi(){
  const N=dbFor("nayeem"),Ra=dbFor("rafi");await assertSucceeds(openRoom(N,"r1","K7P4QX").go());
  await assertSucceeds(ask(Ra,"r1","rafi"));await assertSucceeds(letIn(N,"r1","rafi"));return{N,Ra};
}

test("rooms: made from a bill in one save, with its invite and costs; an invite opens by its exact code and is never listed",async()=>{
  const N=dbFor("nayeem"),X=dbFor("tania"),anon=env.unauthenticatedContext().firestore(),r=openRoom(N,"r1","K7P4QX");
  await assertSucceeds(r.go());
  assert.equal((await N.collection("rooms/r1/entries").get()).size,4);
  await assertSucceeds(X.doc("invites/K7P4QX").get());await assertSucceeds(X.doc("invites/AAAAAA").get());
  await assertFails(X.collection("invites").get());await assertFails(X.collection("invites").where("roomId","==","r1").get());
  await assertFails(N.collection("invites").get());await assertFails(anon.doc("invites/K7P4QX").get());
  // nobody can make an invite to someone else's room, take a code that is in use, or change one
  const inv=(db,code,x)=>db.doc("invites/"+code).set(Object.assign({roomId:"r1",roomName:"BBQ",createdBy:"tania",expiresAt:soon(7)},x));
  await assertFails(inv(X,"BBBBBB"));await assertFails(inv(X,"BBBBBB",{createdBy:"nayeem"}));await assertFails(inv(X,"K7P4QX"));
  await assertFails(N.doc("invites/K7P4QX").update({expiresAt:soon(20)}));await assertFails(X.doc("invites/K7P4QX").delete());
  await assertFails(inv(N,"CCCCCC",{createdBy:"nayeem"}),"a room has one code at a time");
  // a room is made by its owner alone in it, with a code that can be read out, for up to a month, and with its line in the log
  await assertFails(openRoom(X,"r2","DDDDDD").go(),"in someone else's name");
  const bad=(x,inviteX,noLog)=>{const o=openRoom(N,"r3","EEEEEE"),b=N.batch();b.set(N.doc("rooms/r3"),Object.assign({},o.room,x));
    b.set(N.doc("invites/"+(inviteX&&inviteX.code||"EEEEEE")),Object.assign({roomId:"r3",roomName:"BBQ",createdBy:"nayeem",expiresAt:soon(7)},inviteX&&inviteX.set));
    if(!noLog)b.set(N.doc("rooms/r3/log/start"),{who:"nayeem",kind:"start",on:"r3",when:stamp()});return b.commit()};
  await assertFails(bad({uids:["nayeem","tania"]}));await assertFails(bad({name:""}));await assertFails(bad({status:"closed"}));await assertFails(bad({secret:1}));
  await assertFails(bad({code:"EEEEE0"},{code:"EEEEE0"}));await assertFails(bad({},{set:{expiresAt:soon(60)}}));await assertFails(bad({},{set:{expiresAt:soon(-1)}}));await assertFails(bad({},null,true));
  await assertSucceeds(bad({}));
});

test("rooms: a big bill (400 costs) goes live in one save",async()=>{
  const N=dbFor("nayeem"),r=openRoom(N,"r1","K7P4QX"),b=N.batch();
  b.set(N.doc("rooms/r1"),r.room);b.set(N.doc("rooms/r1/log/start"),{who:"nayeem",kind:"start",on:"r1",when:stamp()});
  b.set(N.doc("invites/K7P4QX"),{roomId:"r1",roomName:"BBQ",createdBy:"nayeem",expiresAt:soon(7)});
  for(let i=0;i<400;i++)b.set(N.doc("rooms/r1/entries/c"+i),Object.assign({},r.m.costs[i%4],{log:"start"}));
  await assertSucceeds(b.commit());
});

test("rooms: only members read a room; a third account sees nothing and can't write",async()=>{
  const{N,Ra}=await roomWithRafi(),X=dbFor("tania"),anon=env.unauthenticatedContext().firestore();
  for(const db of[X,anon]){
    await assertFails(db.doc("rooms/r1").get());await assertFails(db.collection("rooms").get());
    for(const c of["entries","payments","log","requests"]){await assertFails(db.collection("rooms/r1/"+c).get());await assertFails(db.doc("rooms/r1/"+c+"/s0").get())}
  }
  await assertFails(addCost(X,"r1","tania","x1"));await assertFails(addPay(X,"r1","tania","x1",{from:"tania"}));
  await assertFails(X.collection("rooms").where("uids","array-contains","rafi").get());
  for(const[db,u]of[[N,"nayeem"],[Ra,"rafi"]]){
    assert.equal((await assertSucceeds(db.collection("rooms").where("uids","array-contains",u).get())).size,1);
    for(const c of["entries","payments","log"])await assertSucceeds(db.collection("rooms/r1/"+c).get());
  }
  assert.equal((await assertSucceeds(X.collection("rooms").where("uids","array-contains","tania").limit(1).get())).size,0);
  // and a room never opens anyone's own entries
  await assertFails(Ra.collection("users/nayeem/entries").get());
});

test("rooms: asking to join needs a code that works and is only for yourself; only the owner lets someone in",async()=>{
  const N=dbFor("nayeem"),S=dbFor("sabbir"),X=dbFor("tania");await openRoom(N,"r1","K7P4QX").go();
  await assertFails(ask(S,"r1","sabbir",{code:"ZZZZZZ"}));await assertFails(ask(S,"r1","tania"));await assertFails(ask(S,"r9","sabbir"));
  await assertFails(ask(S,"r1","sabbir",{photo:"https://evil.example/x.png"}));await assertFails(ask(S,"r1","sabbir",{role:"owner"}));
  await assertSucceeds(ask(S,"r1","sabbir",{photo:"https://lh3.googleusercontent.com/a/x"}));
  await assertSucceeds(S.doc("rooms/r1/requests/sabbir").get());await assertFails(X.doc("rooms/r1/requests/sabbir").get());await assertFails(S.collection("rooms/r1/requests").get());
  await assertSucceeds(N.collection("rooms/r1/requests").get());
  // a code alone lets nobody in
  await assertFails(S.doc("rooms/r1").get());
  await assertFails(change(S,"r1","sabbir",S.doc("rooms/r1"),{"people.sabbir":{name:"S",at:1},uids:FV.arrayUnion("sabbir")},"join",{update:true}));
  // the owner can only let in someone who asked, one at a time
  await assertFails(letIn(N,"r1","tania"));await ask(X,"r1","tania");
  await assertFails(letIn(N,"r1","sabbir",{set:{uids:FV.arrayUnion("sabbir","tania"),"people.tania":{name:"T",at:1}}}));
  await assertSucceeds(letIn(N,"r1","sabbir"));await assertSucceeds(S.doc("rooms/r1").get());
  await assertFails(ask(S,"r1","sabbir"),"already in");
  // someone in the room who isn't the owner can't let in, decline or change anything about it
  const Sab=o=>change(S,"r1","sabbir",S.doc("rooms/r1"),o.set,o.kind||"edit",{update:true});
  await assertFails(Sab({set:{"people.tania":{name:"T",at:1},uids:FV.arrayUnion("tania")},kind:"join"}));
  await assertFails(S.doc("rooms/r1/requests/tania").delete());await assertFails(Sab({set:{name:"Mine"}}));await assertFails(Sab({set:{ownerUid:"sabbir"}}));
  await assertFails(Sab({set:{status:"closed"},kind:"close"}));await assertFails(Sab({set:{"people.nayeem.pct":100}}));
  await assertSucceeds(N.doc("rooms/r1/requests/tania").delete());   // Decline
  await assertSucceeds(ask(X,"r1","tania"));await assertSucceeds(X.doc("rooms/r1/requests/tania").delete());
});

test("rooms: a new code ends the old one, and an old code stops by itself",async()=>{
  const{N}=await roomWithRafi(),S=dbFor("sabbir");
  await assertFails(change(N,"r1","nayeem",N.doc("rooms/r1"),{code:"MMMMMM"},"code",{update:true,also:[b=>b.set(N.doc("invites/NNNNNN"),{roomId:"r1",roomName:"BBQ",createdBy:"nayeem",expiresAt:soon(7)})]}),"another code than the room says");
  await assertSucceeds(change(N,"r1","nayeem",N.doc("rooms/r1"),{code:"MMMMMM",codeUntil:T0},"code",{update:true,also:[
    b=>b.delete(N.doc("invites/K7P4QX")),b=>b.set(N.doc("invites/MMMMMM"),{roomId:"r1",roomName:"BBQ",createdBy:"nayeem",expiresAt:soon(7)})]}));
  await assertFails(ask(S,"r1","sabbir"));await assertSucceeds(ask(S,"r1","sabbir",{code:"MMMMMM"}));await S.doc("rooms/r1/requests/sabbir").delete();
  await env.withSecurityRulesDisabled(c=>c.firestore().doc("invites/MMMMMM").update({expiresAt:new Date(Date.now()-1000)}));
  await assertFails(ask(S,"r1","sabbir",{code:"MMMMMM"}));
});

test("rooms: costs are written as yourself and with their line in the log; two at the same moment both stay",async()=>{
  const{N,Ra}=await roomWithRafi(),joy="n_n3";
  await Promise.all([assertSucceeds(addCost(Ra,"r1","rafi","a")),assertSucceeds(addCost(N,"r1","nayeem","b"))]);
  assert.equal((await N.collection("rooms/r1/entries").get()).size,6);
  await assertSucceeds(addCost(Ra,"r1","rafi","c",{paidBy:{[joy]:500},forWho:[joy,"rafi"]}),"for a name without MoTa");
  await assertSucceeds(addCost(Ra,"r1","rafi","d",{paidBy:{nayeem:200,rafi:300}}));
  await assertFails(addCost(Ra,"r1","rafi","e",{createdBy:"nayeem"}));await assertFails(addCost(Ra,"r1","nayeem","e"));
  await assertFails(addCost(Ra,"r1","rafi","e",null,{noLog:true}));await assertFails(addCost(Ra,"r1","rafi","e",null,{after:{what:"Coal",amount:5}}),"the log must tell the real amount");
  await assertFails(addCost(Ra,"r1","rafi","e",null,{line:{who:"nayeem"}}));await assertFails(addCost(Ra,"r1","rafi","e",null,{line:{when:new Date(0)}}));
  await assertFails(addCost(Ra,"r1","rafi","e",null,{logId:"start"}),"an old line can't be used again");
  for(const x of[{amount:0},{amount:"5"},{paidBy:{zed:500}},{paidBy:{rafi:400}},{forWho:["zed"]},{forWho:[]},{what:""},{what:"x".repeat(201)},{date:"soon"},{gone:true},{role:"x"}])
    await assertFails(addCost(Ra,"r1","rafi","e",x,{after:{amount:x.amount||500}}),JSON.stringify(x));
  // changed by its writer or the owner, and only with what it was and what it is now
  const edit=(db,who,id,set,o)=>change(db,"r1",who,db.doc("rooms/r1/entries/"+id),Object.assign({updatedBy:who,updatedAt:T0},set),"cost_edit",Object.assign({update:true,before:{amount:500},after:{amount:set.amount||500}},o));
  await assertFails(edit(Ra,"rafi","b",{amount:600,paidBy:{nayeem:600}}),"someone else's");
  await assertSucceeds(edit(Ra,"rafi","a",{amount:550,paidBy:{rafi:550}}));await assertSucceeds(edit(N,"nayeem","a",{amount:600,paidBy:{rafi:600}},{before:{amount:550}}));
  await assertFails(edit(N,"nayeem","a",{amount:700,paidBy:{rafi:700}},{before:{amount:500}}));await assertFails(edit(N,"nayeem","a",{createdBy:"nayeem"},{before:{amount:600},after:{amount:600}}));
  // Delete only marks it, and it can be put back
  await assertFails(Ra.doc("rooms/r1/entries/a").delete());
  await assertFails(change(Ra,"r1","rafi",Ra.doc("rooms/r1/entries/a"),{gone:true,updatedBy:"rafi"},"cost_edit",{update:true,before:{amount:600},after:{amount:600}}),"a delete that says it's an edit");
  await assertSucceeds(change(Ra,"r1","rafi",Ra.doc("rooms/r1/entries/a"),{gone:true,updatedBy:"rafi"},"cost_del",{update:true,before:{amount:600},after:{amount:600}}));
  await assertSucceeds(change(Ra,"r1","rafi",Ra.doc("rooms/r1/entries/a"),{gone:false,updatedBy:"rafi"},"cost_back",{update:true,before:{amount:600},after:{amount:600}}));
});

test("rooms: I paid, Got it: nobody confirms for someone else; a name without MoTa is settled by the other side alone",async()=>{
  const{N,Ra}=await roomWithRafi(),sab="n_n2",joy="n_n3",path=(db,id)=>db.doc("rooms/r1/payments/"+id);
  await assertFails(addPay(N,"r1","nayeem","a",{status:"done"}),"the payer can't settle it alone");
  await assertFails(addPay(Ra,"r1","rafi","a"),"nor can someone else say Nayeem paid");
  await assertFails(addPay(Ra,"r1","rafi","a",{status:"done"}),"the receiver waits for I paid");
  await assertSucceeds(addPay(N,"r1","nayeem","a"));
  const got=(db,who,id,o)=>change(db,"r1",who,path(db,id),{status:"done",doneAt:T0,updatedBy:who},"pay_done",Object.assign({update:true,after:{amount:300}},o));
  await assertFails(got(N,"nayeem","a"));await assertFails(got(Ra,"rafi","a",{after:{amount:3}}));
  await assertFails(change(Ra,"r1","rafi",path(Ra,"a"),{status:"done",doneAt:T0,updatedBy:"rafi",amount:900},"pay_done",{update:true,after:{amount:300}}),"with another amount");
  await assertSucceeds(got(Ra,"rafi","a"));
  const no=(db,who,id,amt)=>change(db,"r1",who,path(db,id),{gone:true,updatedBy:who},"pay_no",{update:true,before:{amount:amt||300}});
  await assertFails(no(N,"nayeem","a"),"after Got it, only the receiver");await assertSucceeds(no(Ra,"rafi","a"));await assertFails(got(Ra,"rafi","a"),"a payment taken back stays back");
  await assertSucceeds(addPay(N,"r1","nayeem","b"));await assertSucceeds(no(N,"nayeem","b"));
  // names only
  await assertSucceeds(addPay(Ra,"r1","rafi","c",{from:sab,to:"rafi",status:"done"}));await assertSucceeds(addPay(N,"r1","nayeem","d",{from:"nayeem",to:joy,status:"done"}));
  await assertSucceeds(addPay(Ra,"r1","rafi","e",{from:sab,to:joy,status:"done"}));await assertFails(addPay(Ra,"r1","rafi","f",{from:"nayeem",to:joy,status:"done"}));
  await assertFails(addPay(Ra,"r1","rafi","f",{from:"rafi",to:"rafi",status:"done"}));await assertFails(addPay(Ra,"r1","rafi","f",{from:"rafi",to:"zed",status:"done"}));
  await assertFails(Ra.doc("rooms/r1/payments/c").delete());
  // Joy joins and her name is linked to her: paying the old name instead of her doesn't get around her Got it
  const J=dbFor("joy");await ask(J,"r1","joy");
  await assertSucceeds(letIn(N,"r1","joy",{set:{["people."+joy+".same"]:"joy"}}));
  await assertFails(addPay(N,"r1","nayeem","g",{from:"nayeem",to:joy,status:"done"}));await assertSucceeds(addPay(N,"r1","nayeem","g",{from:"nayeem",to:"joy"}));
});

test("rooms: the log can't be changed, deleted, or written without a change",async()=>{
  const{N,Ra}=await roomWithRafi();
  for(const db of[N,Ra]){await assertFails(db.doc("rooms/r1/log/start").delete());await assertFails(db.doc("rooms/r1/log/start").update({kind:"edit"}))}
  await assertFails(Ra.doc("rooms/r1/log/zz").set({who:"rafi",kind:"cost_add",on:"s0",after:{amount:1},when:stamp()}));
  await assertFails(N.doc("rooms/r1/log/zz").set({who:"nayeem",kind:"remove",on:"r1",before:{name:"rafi"},when:stamp()}));
  await assertFails(N.doc("rooms/r1").update({name:"New name"}),"a change without its line");
});

test("rooms: leaving is only for yourself, the owner removes and closes; closed is read-only",async()=>{
  const{N,Ra}=await roomWithRafi(),S=dbFor("sabbir");await ask(S,"r1","sabbir");await letIn(N,"r1","sabbir");
  const leave=(db,who,whom,x)=>change(db,"r1",who,db.doc("rooms/r1"),Object.assign({uids:FV.arrayRemove(whom),["people."+whom+".leftAt"]:T0},x),"left",{update:true});
  await assertFails(leave(Ra,"rafi","sabbir"));await assertFails(leave(Ra,"rafi","rafi",{name:"x"}));await assertFails(leave(Ra,"rafi","rafi",{"people.rafi.name":"x"}));await assertFails(leave(N,"nayeem","nayeem"));
  await assertSucceeds(leave(Ra,"rafi","rafi"));await assertFails(Ra.doc("rooms/r1").get());await assertFails(addCost(Ra,"r1","rafi","z"));
  // Rafi's costs stay, and Nayeem can now settle with Rafi alone
  assert.equal((await N.collection("rooms/r1/entries").get()).size,4);await assertSucceeds(addPay(N,"r1","nayeem","p1",{status:"done"}));
  await assertSucceeds(change(N,"r1","nayeem",N.doc("rooms/r1"),{uids:FV.arrayRemove("sabbir"),"people.sabbir.leftAt":T0},"remove",{update:true}));await assertFails(S.doc("rooms/r1").get());
  // back in after asking again
  await assertSucceeds(ask(Ra,"r1","rafi"));await assertSucceeds(letIn(N,"r1","rafi"));
  await addPay(N,"r1","nayeem","p2");
  await assertSucceeds(change(N,"r1","nayeem",N.doc("rooms/r1"),{status:"closed",closedAt:T0},"close",{update:true,also:[b=>b.delete(N.doc("invites/K7P4QX"))]}));
  await assertSucceeds(Ra.collection("rooms/r1/entries").get());
  await assertFails(addCost(Ra,"r1","rafi","z"));await assertFails(addCost(N,"r1","nayeem","z"));await assertFails(addPay(N,"r1","nayeem","z"));
  await assertFails(change(Ra,"r1","rafi",Ra.doc("rooms/r1/payments/p2"),{status:"done",doneAt:T0,updatedBy:"rafi"},"pay_done",{update:true,after:{amount:300}}));
  await assertFails(change(N,"r1","nayeem",N.doc("rooms/r1"),{name:"x"},"edit",{update:true}));await assertFails(change(N,"r1","nayeem",N.doc("rooms/r1"),{status:"open"},"edit",{update:true}));
  await assertFails(N.doc("rooms/r1").delete());await assertFails(ask(S,"r1","sabbir"));
  await assertSucceeds(leave(Ra,"rafi","rafi"),"a closed room can still be taken off your list");await assertSucceeds(leave(N,"nayeem","nayeem"),"by its owner too");
  await assertFails(N.doc("rooms/r1").get());
});

test("rooms: back to the owner's own bill: the project and the closing are saved together",async()=>{
  const{N,Ra}=await roomWithRafi(),room=(await N.doc("rooms/r1").get()).data(),docs=async c=>(await N.collection("rooms/r1/"+c).get()).docs.map(d=>Object.assign({id:d.id},d.data()));
  const own=R.toManual(Object.assign({id:"r1"},room),await docs("entries"),await docs("payments")),both=(db,who)=>change(db,"r1",who,db.doc("rooms/r1"),{status:"closed",closedAt:T0,back:true},"close",
    {update:true,after:{back:true},also:[b=>b.set(db.doc("users/"+who+"/entries/p1"),own),b=>b.delete(db.doc("invites/K7P4QX"))]});
  await assertFails(both(Ra,"rafi"));await assertSucceeds(both(N,"nayeem"));
  const p=(await N.doc("users/nayeem/entries/p1").get()).data();assert.equal(p.items.length,4);assert.equal(p.payments.length,1);assert.equal(p.type,"project");
});

/* ---------- rooms where costs are approved: a mess and a job ---------- */
const TZ=360,dayOf=(ms)=>new Date(ms+TZ*6e4).toISOString().slice(0,10),TODAY=dayOf(Date.now()),YDAY=dayOf(Date.now()-864e5*2);
// a room of a type (x: what's different), with Nayeem as its owner and these people let in
async function typed(r,x,who){
  const N=dbFor("nayeem"),dbs={N},b=N.batch(),room=Object.assign({name:"Basa",ownerUid:"nayeem",uids:["nayeem"],people:{nayeem:{name:"Nayeem",at:T0},n_bua:{name:"Bua",at:T0+1}},status:"open",code:"K7P4QX",codeUntil:T0,date:"2026-12-01",createdAt:T0,log:"start"},x);
  b.set(N.doc("rooms/"+r),room);b.set(N.doc("invites/K7P4QX"),{roomId:r,roomName:"Basa",createdBy:"nayeem",expiresAt:soon(7)});b.set(N.doc("rooms/"+r+"/log/start"),{who:"nayeem",kind:"start",on:r,when:stamp()});await assertSucceeds(b.commit());
  for(const u of who||[]){dbs[u]=dbFor(u);await assertSucceeds(ask(dbs[u],r,u));await assertSucceeds(letIn(N,r,u))}
  return dbs;
}
const MESS={type:"mess",approve:"member",cut:1320,tz:TZ},WORK={type:"work",approve:"boss",people:{nayeem:{name:"Nayeem",at:T0},team:{name:"Team",at:T0+1,out:true}}};
const E=(db,r,id)=>db.doc("rooms/"+r+"/entries/"+id),val=async(db,r,id)=>(await E(db,r,id).get()).data(),DEL=FV.delete();
// what someone does to a cost, with the line in the log the app writes for it
async function decide(db,r,who,id,set,kind,o){const c=await val(db,r,id);return change(db,r,who,E(db,r,id),Object.assign({okBy:who},set),kind,Object.assign({update:true,after:{what:c.what,amount:c.amount,seen:c.log}},o))}
const askEdit=(db,r,who,id,next,o)=>change(db,r,who,E(db,r,id),{next,nextBy:who,nextAt:T0},"cost_ask",Object.assign({update:true,before:{amount:850},after:{amount:next.amount||850}},o));
const bazar=(who,x)=>Object.assign({cat:"Bazar",what:"Fish",amount:850,paidBy:{[who]:850}},x);
const add=(db,r,who,id,x,o)=>addCost(db,r,who,id,bazar(who,x),o);

test("approval: alone it's off and costs count at once; with a second person a new cost waits, and nobody approves their own",async()=>{
  const{N}=await typed("m1",MESS);
  await assertSucceeds(add(N,"m1","nayeem","a"),"alone: counts at once");await assertFails(add(N,"m1","nayeem","z",{state:"wait"}));
  const ra=dbFor("rafi"),sa=dbFor("sabbir");for(const[u,d]of[["rafi",ra],["sabbir",sa]]){await assertSucceeds(ask(d,"m1",u));await assertSucceeds(letIn(N,"m1",u))}
  await assertFails(add(ra,"m1","rafi","b"),"it has to say it waits");await assertFails(add(ra,"m1","rafi","b",{state:"ok"}));await assertFails(add(ra,"m1","rafi","b",{state:"wait",okBy:"sabbir"}));
  await assertSucceeds(add(ra,"m1","rafi","b",{state:"wait",even:true}));await assertSucceeds(add(N,"m1","nayeem","c",{state:"wait"}));
  await assertFails(decide(ra,"m1","rafi","b",{state:"ok"},"cost_ok"),"their own");await assertFails(decide(N,"m1","nayeem","c",{state:"ok"},"cost_ok"),"the owner's own");
  await assertFails(decide(sa,"m1","sabbir","b",{state:"ok",amount:900,paidBy:{rafi:900}},"cost_ok"),"approving it with another amount");
  await assertFails(decide(sa,"m1","sabbir","b",{state:"ok",okBy:"nayeem"},"cost_ok"),"in someone else's name");
  await assertFails(change(ra,"m1","rafi",E(ra,"m1","b"),{state:"ok",updatedBy:"rafi",updatedAt:T0},"cost_edit",{update:true,before:{amount:850},after:{amount:850}}),"an edit can't approve");
  // the one who approves has to have seen it as it is now: Rafi changes the amount just before
  const seen=(await val(sa,"m1","b")).log;
  await assertSucceeds(change(ra,"m1","rafi",E(ra,"m1","b"),{amount:950,paidBy:{rafi:950},state:"wait",updatedBy:"rafi",updatedAt:T0},"cost_edit",{update:true,before:{amount:850},after:{amount:950}}));
  await assertFails(decide(sa,"m1","sabbir","b",{state:"ok"},"cost_ok",{after:{amount:950,seen}}),"they saw 850");
  await assertSucceeds(decide(sa,"m1","sabbir","b",{state:"ok"},"cost_ok"));await assertFails(decide(N,"m1","nayeem","b",{state:"ok"},"cost_ok"),"only once");
  await assertSucceeds(decide(ra,"m1","rafi","c",{state:"ok"},"cost_ok"),"any other member approves the owner's");
  assert.equal((await val(N,"m1","b")).amount,950);assert.equal((await val(N,"m1","b")).state,"ok");
});
test("approval: an edit or a delete of a cost that counts keeps the old one until someone else approves; it can be refused or taken back",async()=>{
  const{N,rafi:ra,sabbir:sa}=await typed("m1",MESS,["rafi","sabbir"]);await add(ra,"m1","rafi","b",{state:"wait"});await decide(sa,"m1","sabbir","b",{state:"ok"},"cost_ok");
  const next={cat:"Bazar",what:"Fish",amount:950,paidBy:{rafi:950}};
  await assertFails(change(ra,"m1","rafi",E(ra,"m1","b"),{amount:950,paidBy:{rafi:950},updatedBy:"rafi",updatedAt:T0},"cost_edit",{update:true,before:{amount:850},after:{amount:950}}),"straight away");
  await assertFails(change(ra,"m1","rafi",E(ra,"m1","b"),{gone:true,updatedBy:"rafi",updatedAt:T0},"cost_del",{update:true,before:{amount:850},after:{amount:850}}),"deleted straight away");
  await assertFails(askEdit(sa,"m1","sabbir","b",next),"someone else's cost");await assertFails(askEdit(ra,"m1","rafi","b",Object.assign({},next,{paidBy:{zed:950}})));await assertFails(askEdit(ra,"m1","rafi","b",Object.assign({},next,{state:"ok"})));
  await assertFails(askEdit(ra,"m1","rafi","b",next,{after:{amount:900}}),"the log tells the amount asked for");
  await assertSucceeds(askEdit(ra,"m1","rafi","b",next));let c=await val(N,"m1","b");assert.equal(c.amount,850,"the old amount still counts");assert.equal(c.next.amount,950);
  const take=(x)=>Object.assign({},next,{next:DEL,nextBy:DEL,nextAt:DEL,updatedBy:"rafi",updatedAt:T0},x);
  await assertFails(decide(ra,"m1","rafi","b",take(),"cost_ok"),"their own edit");await assertFails(decide(sa,"m1","sabbir","b",take({amount:990,paidBy:{rafi:990}}),"cost_ok"),"not what was asked for");
  await assertFails(decide(sa,"m1","sabbir","b",take({what:"Beef"}),"cost_ok"));await assertFails(askEdit(N,"m1","nayeem","b",Object.assign({},next,{amount:1,paidBy:{rafi:1}})),"over somebody's open question");
  await assertSucceeds(decide(sa,"m1","sabbir","b",take(),"cost_ok"));c=await val(N,"m1","b");assert.equal(c.amount,950);assert.equal(c.next,undefined);assert.equal(c.updatedBy,"rafi");
  // refused with a reason; then asked again and taken back
  const drop={next:DEL,nextBy:DEL,nextAt:DEL},say=(who,text,x)=>FV.arrayUnion(Object.assign({who,text,at:T0},x));
  await assertSucceeds(askEdit(ra,"m1","rafi","b",{gone:true},{before:{amount:950}}));await assertFails(decide(sa,"m1","sabbir","b",Object.assign({talk:say("rafi","ok",{no:true})},drop),"cost_no"),"words in someone else's mouth");
  await assertSucceeds(decide(sa,"m1","sabbir","b",Object.assign({talk:say("sabbir","We did buy it",{no:true})},drop),"cost_no"));c=await val(N,"m1","b");assert.equal(c.gone,undefined);assert.equal(c.talk[0].text,"We did buy it");
  await assertSucceeds(askEdit(ra,"m1","rafi","b",{gone:true},{before:{amount:950}}));await assertFails(change(sa,"m1","sabbir",E(sa,"m1","b"),drop,"cost_undo",{update:true}));await assertSucceeds(change(ra,"m1","rafi",E(ra,"m1","b"),drop,"cost_undo",{update:true}));
  // and deleted for real once someone else says so
  await assertSucceeds(askEdit(ra,"m1","rafi","b",{gone:true},{before:{amount:950}}));await assertFails(decide(ra,"m1","rafi","b",Object.assign({gone:true},drop),"cost_ok"));
  await assertSucceeds(decide(N,"m1","nayeem","b",Object.assign({gone:true},drop),"cost_ok"));assert.equal((await val(N,"m1","b")).gone,true);
  await assertFails(change(ra,"m1","rafi",E(ra,"m1","b"),{gone:false,updatedBy:"rafi",updatedAt:T0},"cost_back",{update:true,before:{amount:950},after:{amount:950}}),"it doesn't come back by itself");
});
test("approval: refused, asked about, answered, sent again; the lines under a cost are only ever added to",async()=>{
  const{N,rafi:ra,sabbir:sa}=await typed("m1",MESS,["rafi","sabbir"]);await add(ra,"m1","rafi","b",{state:"wait"});
  const say=(db,who,talk,o)=>change(db,"m1",who,E(db,"m1","b"),{talk},"cost_talk",Object.assign({update:true},o)),l=(who,text)=>({who,text,at:T0});
  await assertSucceeds(say(sa,"sabbir",[l("sabbir","Which shop?")]));await assertSucceeds(say(ra,"rafi",[l("sabbir","Which shop?"),l("rafi","Karwan Bazar")]));
  await assertFails(say(ra,"rafi",[l("rafi","Karwan Bazar")]),"dropping a line");await assertFails(say(ra,"rafi",[l("sabbir","Fine"),l("rafi","Karwan Bazar"),l("rafi","x")]),"changing one");await assertFails(say(ra,"rafi",[l("sabbir","Which shop?"),l("rafi","Karwan Bazar"),l("rafi","")]));
  await assertSucceeds(decide(N,"m1","nayeem","b",{state:"no",talk:FV.arrayUnion({who:"nayeem",text:"No receipt",at:T0,no:true})},"cost_no"));assert.equal((await val(N,"m1","b")).state,"no");
  await assertFails(decide(sa,"m1","sabbir","b",{state:"ok"},"cost_ok"),"refused is refused, until it's sent again");
  await assertFails(change(N,"m1","nayeem",E(N,"m1","b"),{state:"wait",amount:1,paidBy:{rafi:1},updatedBy:"nayeem",updatedAt:T0},"cost_edit",{update:true,before:{amount:850},after:{amount:1}}),"only whoever wrote it");
  await assertSucceeds(change(ra,"m1","rafi",E(ra,"m1","b"),{state:"wait",amount:800,paidBy:{rafi:800},okBy:DEL,updatedBy:"rafi",updatedAt:T0},"cost_edit",{update:true,before:{amount:850},after:{amount:800}}));
  await assertSucceeds(decide(sa,"m1","sabbir","b",{state:"ok"},"cost_ok"));
  // one that never counted is simply deleted by its writer
  await add(ra,"m1","rafi","c",{state:"wait"});await assertSucceeds(change(ra,"m1","rafi",E(ra,"m1","c"),{gone:true,state:"wait",updatedBy:"rafi",updatedAt:T0},"cost_del",{update:true,before:{amount:850},after:{amount:850}}));
});
test("a job: the boss approves, the boss's own needs a worker; hidden costs stay hidden in every way; a photo can be required",async()=>{
  const{N,rafi:ra,sabbir:sa}=await typed("w1",Object.assign({hide:true,needPhoto:true},WORK),["rafi","sabbir"]);
  const jpg=n=>FB.firestore.Blob.fromUint8Array(new Uint8Array(n).fill(7)),photo=(db,who,id,cost,x)=>db.doc("rooms/w1/photos/"+id).set(Object.assign({by:who,at:T0,jpg:jpg(150000),w:900,h:1200,cost},x));
  await assertFails(add(ra,"w1","rafi","b",{state:"wait"}),"no photo");await assertFails(add(ra,"w1","rafi","b",{state:"wait",photo:"none"}),"a photo that isn't there");
  await assertFails(photo(ra,"rafi","p1","b",{jpg:jpg(300000)}));await assertFails(photo(ra,"rafi","p1","b",{by:"sabbir"}));await assertFails(photo(ra,"rafi","p1","b",{jpg:"abc"}));
  await assertSucceeds(photo(ra,"rafi","p1","b"));await assertSucceeds(add(ra,"w1","rafi","b",{state:"wait",photo:"p1"}));await assertSucceeds(photo(N,"nayeem","p2","c"));await assertSucceeds(add(N,"w1","nayeem","c",{state:"wait",photo:"p2"}));
  // Sabbir sees nothing of Rafi's: not the cost, not the photo, not the line in the log, and not by asking for the whole list
  await assertFails(E(sa,"w1","b").get());await assertFails(sa.doc("rooms/w1/photos/p1").get());await assertFails(sa.collection("rooms/w1/entries").get());await assertFails(sa.collection("rooms/w1/log").get());await assertFails(sa.collection("rooms/w1/photos").get());
  await assertFails(sa.collection("rooms/w1/entries").where("createdBy","==","rafi").get());
  assert.equal((await assertSucceeds(sa.collection("rooms/w1/entries").where("createdBy","==","sabbir").get())).size,0);assert.equal((await assertSucceeds(sa.collection("rooms/w1/entries").where("createdBy","==","nayeem").get())).size,1);
  await assertSucceeds(sa.collection("rooms/w1/log").where("who","==","sabbir").get());assert.equal((await assertSucceeds(N.collection("rooms/w1/entries").get())).size,2);await assertSucceeds(N.doc("rooms/w1/photos/p1").get());
  const c=(await E(ra,"w1","b").get()).data();await assertFails(change(sa,"w1","sabbir",E(sa,"w1","b"),{state:"ok",okBy:"sabbir"},"cost_ok",{update:true,after:{amount:850,seen:c.log}}),"another worker can't approve");
  await assertFails(decide(ra,"w1","rafi","b",{state:"ok"},"cost_ok"));await assertFails(decide(N,"w1","nayeem","c",{state:"ok"},"cost_ok"),"not even the boss approves their own");
  await assertFails(ra.doc("rooms/w1/photos/p1").delete(),"a photo in use stays");await assertFails(ra.doc("rooms/w1/photos/p1").update({jpg:jpg(200)}));
  await assertSucceeds(decide(N,"w1","nayeem","b",{state:"ok"},"cost_ok"));await assertSucceeds(decide(sa,"w1","sabbir","c",{state:"ok"},"cost_ok"));
  await assertSucceeds(photo(ra,"rafi","p3","b"));await assertSucceeds(ra.doc("rooms/w1/photos/p3").delete());
  // an advance to the whole team is written by the boss alone; to one worker it's settled once they say Got it
  await assertSucceeds(addPay(N,"w1","nayeem","t",{from:"nayeem",to:"team",amount:5000,status:"done"}));await assertFails(addPay(N,"w1","nayeem","r",{from:"nayeem",to:"rafi",amount:5000,status:"done"}));await assertSucceeds(addPay(N,"w1","nayeem","r",{from:"nayeem",to:"rafi",amount:5000}));
  // the settings are the owner's
  await assertFails(change(ra,"w1","rafi",ra.doc("rooms/w1"),{hide:false},"edit",{update:true}));await assertFails(change(N,"w1","nayeem",N.doc("rooms/w1"),{approve:"zed"},"edit",{update:true}));await assertFails(change(N,"w1","nayeem",N.doc("rooms/w1"),{type:"party"},"edit",{update:true}));
  await assertSucceeds(change(N,"w1","nayeem",N.doc("rooms/w1"),{hide:false,needPhoto:false},"edit",{update:true}));await assertSucceeds(E(sa,"w1","b").get());
});
test("a mess: your own meals until the room's time, and for a name only; later than that someone else has to approve",async()=>{
  const{N,rafi:ra,sabbir:sa}=await typed("m1",MESS,["rafi","sabbir"]),M=(db,pid)=>db.doc("rooms/m1/meals/"+pid),at=()=>({at:T0});
  const nowMin=Math.floor((Date.now()+TZ*6e4)%864e5/6e4),cut=async m=>assertSucceeds(change(N,"m1","nayeem",N.doc("rooms/m1"),{cut:m},"edit",{update:true}));
  const meal=(db,who,pid,day,n,x)=>M(db,pid).set(Object.assign({days:{[day]:n},day,by:who},at(),x),{merge:true});
  await cut(1440);await assertSucceeds(meal(ra,"rafi","rafi",TODAY,2));await assertSucceeds(meal(ra,"rafi","rafi",TODAY,3));await assertSucceeds(meal(ra,"rafi","n_bua",TODAY,1),"for someone who is a name only");
  await assertFails(meal(ra,"rafi","sabbir",TODAY,1));await assertFails(meal(N,"nayeem","sabbir",TODAY,1),"not even the owner");await assertFails(meal(ra,"sabbir","rafi",TODAY,1));await assertFails(meal(ra,"rafi","zed",TODAY,1));
  await assertFails(meal(ra,"rafi","rafi",TODAY,-1));await assertFails(meal(ra,"rafi","rafi",TODAY,99));await assertFails(meal(ra,"rafi","rafi",TODAY,1,{other:30}),"no total by hand");await assertFails(meal(ra,"rafi","rafi",dayOf(Date.now()+864e5*4),1),"not days ahead");
  await assertFails(M(ra,"rafi").set({days:{[TODAY]:1,[YDAY]:4},day:TODAY,by:"rafi",at:T0},{merge:true}),"another day slipped in");await assertFails(meal(ra,"rafi","rafi",YDAY,1),"two days ago is over");
  // past the time
  if(nowMin>1)await cut(nowMin-1);else await cut(0);
  if(nowMin>1){await assertFails(meal(ra,"rafi","rafi",TODAY,1));await assertFails(meal(ra,"rafi","n_bua",TODAY,2))}
  const late=(db,who,pid,day,n,x)=>db.doc("rooms/m1/late/"+pid+"_"+day).set(Object.assign({pid,day,n,was:0,by:who},at(),x));
  await assertFails(late(ra,"rafi","sabbir",YDAY,2),"for someone else");await assertFails(late(ra,"nayeem","rafi",YDAY,2));await assertSucceeds(late(ra,"rafi","rafi",YDAY,2));
  const ok=(db,who,n,o)=>change(db,"m1",who,M(db,"rafi"),{["days."+YDAY]:n,day:YDAY,by:who,at:T0},"meal_ok",Object.assign({update:true,after:{n},also:[b=>b.delete(db.doc("rooms/m1/late/rafi_"+YDAY))]},o));
  await assertFails(ok(ra,"rafi",2),"their own");await assertFails(ok(sa,"sabbir",3),"not what was asked for");await assertFails(ok(sa,"sabbir",2,{also:[]}),"the question has to go with it");await assertFails(ok(sa,"sabbir",2,{noLog:true}));
  await assertSucceeds(ok(sa,"sabbir",2));assert.deepEqual((await M(N,"rafi").get()).data().days,{[TODAY]:3,[YDAY]:2});await assertFails(ok(sa,"sabbir",2),"once");
  await assertSucceeds(late(ra,"rafi","rafi",YDAY,0));await assertSucceeds(sa.doc("rooms/m1/late/rafi_"+YDAY).delete(),"refused");
  const X=dbFor("tania");await assertFails(M(X,"rafi").get());await assertFails(X.collection("rooms/m1/late").get());
});
test("a mess: one alone counts freely as before; the next month opens with everyone in it, once, and only by its owner",async()=>{
  const{N}=await typed("m1",MESS);await assertSucceeds(N.doc("rooms/m1/meals/n_bua").set({days:{"2026-11-03":2,"2026-11-04":3},other:30,day:"2026-11-04",by:"nayeem",at:T0}));
  const ra=dbFor("rafi");await assertSucceeds(ask(ra,"m1","rafi"));await assertSucceeds(letIn(N,"m1","rafi"));const was=(await N.doc("rooms/m1").get()).data();
  const next=(db,who,x,o)=>{o=o||{};const b=db.batch(),L="nx"+(++logN),room=Object.assign({},was,{ownerUid:who,date:"2027-01-01",name:"Basa January",prev:"m1",code:"LLLLLL",log:"s2"},x);b.set(db.doc("rooms/m2"),room);b.set(db.doc("rooms/m2/log/s2"),{who,kind:"start",on:"m2",when:stamp()});
    b.set(db.doc("invites/LLLLLL"),{roomId:"m2",roomName:"Basa January",createdBy:who,expiresAt:soon(7)});b.delete(db.doc("invites/K7P4QX"));
    if(!o.open){b.update(db.doc("rooms/m1"),{status:"closed",closedAt:T0,next:"m2",nextName:"Basa January",log:L});b.set(db.doc("rooms/m1/log/"+L),{who,kind:"close",on:"m1",when:stamp()})}
    b.set(db.doc("rooms/m2/entries/r0"),Object.assign(cost(who,{cat:"Rent",what:"Rent",amount:8000,paidBy:{[who]:8000},even:true,state:"wait",log:"s2"}),o.cost));
    b.set(db.doc("rooms/m2/payments/c0"),{from:"nayeem",to:"rafi",amount:120,status:"done",date:"2027-01-01",createdBy:who,createdAt:T0,doneAt:T0,carry:"Basa",log:"s2"});return b.commit()};
  await assertFails(next(ra,"rafi"),"by a member");await assertFails(next(N,"nayeem",null,{open:true}),"while this one goes on");await assertFails(next(N,"nayeem",{uids:["nayeem","rafi","tania"],people:Object.assign({},was.people,{tania:{name:"T",at:1}})}),"with someone who never asked");
  await assertFails(next(N,"nayeem",{uids:["nayeem","rafi"],prev:"zz"}));await assertFails(next(N,"nayeem",null,{cost:{state:"ok"}}),"copied bills wait like any other");
  await assertSucceeds(next(N,"nayeem"));await assertSucceeds(ra.doc("rooms/m2").get());await assertSucceeds(ra.doc("rooms/m1").get());
  await assertFails(addPay(N,"m2","nayeem","c1",{from:"nayeem",to:"rafi",amount:9,status:"done",carry:"Basa"}),"no more dues from last month afterwards");
});
test("the agent's memory: only the owner, only whole facts, and never more than 50",async()=>{
  const db=dbFor("alice"),at=n=>db.doc("users/alice/memory/"+n),F={kind:"nick",nick:"mama",what:"tea",amount:20,account:"acc_1",at:1};
  await assertSucceeds(at(1).set(F));await assertSucceeds(at(50).set({kind:"plan",text:"December e bike kinbo",at:2}));await assertSucceeds(at(9).set({kind:"habit",text:"protidin bus e jai",at:3}));await assertSucceeds(at(10).set({kind:"nick",nick:"office",what:"salary",earn:true,at:4}));
  await assertSucceeds(at(1).set(Object.assign({},F,{amount:25})));await assertSucceeds(db.collection("users/alice/memory").get());await assertSucceeds(at(9).delete());
  // the number of a place is 1 to 50, so a 51st has nowhere to go
  for(const n of ["0","51","100","01","1a","x","500"])await assertFails(at(n).set(F));
  for(const[i,x]of [{amount:0},{amount:-1},{amount:"20"},{nick:""},{nick:"x".repeat(41)},{what:"x".repeat(81)},{text:"more"},{kind:"secret"},{at:"1"},{account:""},{earn:false},{x:1}].entries())await assertFails(at(20+i).set(Object.assign({},F,x)));
  for(const d of [{kind:"plan",text:"ab",at:1},{kind:"habit",text:"x".repeat(201),at:1},{kind:"plan",at:1},{kind:"plan",text:"good one",nick:"a",at:1},{kind:"plan",text:"good one"},{kind:"nick",nick:"a",at:1}])await assertFails(at(40).set(d));
  const bob=dbFor("bob"),anon=env.unauthenticatedContext().firestore();
  for(const d of [bob,anon]){await assertFails(d.doc("users/alice/memory/1").get());await assertFails(d.collection("users/alice/memory").get());await assertFails(d.doc("users/alice/memory/2").set(F));await assertFails(d.doc("users/alice/memory/1").delete())}
});
test("which rules are these: whoever is signed in may look at the newest rules' own place, nobody may write there",async()=>{
  const src=require("fs").readFileSync(require("path").join(__dirname,"..","lib","admin-check.js"),"utf8"),at=/NEWEST="([^"]+)"/.exec(src)[1],db=dbFor("alice");
  await assertSucceeds(db.doc(at).get());await assertFails(db.doc(at+"-next").get());await assertFails(db.doc(at).set({x:1}));await assertFails(env.unauthenticatedContext().firestore().doc(at).get());
});
test("tasks: your own, in their own shape; the agent signs its own; the rest of the entries are as before",async()=>{
  const db=dbFor("alice"),c=col(db,"alice"),T=(id,x)=>c.doc(id).set(Object.assign({type:"task",createdAt:1,name:"Bazar",date:"2027-01-05",state:"todo"},x));
  await assertSucceeds(T("a"));await assertSucceeds(T("b",{date:""}));
  await assertSucceeds(T("c",{time:"17:30",state:"doing",party:"Rafi",cost:500.5,projectId:"p1",steps:[{t:"Chal"},{t:"Dal",ok:true}],desc:"Karwan bazar",star:true}));
  await assertSucceeds(T("d",{every:"month",day:31,did:["2026-12-31"]}));await assertSucceeds(T("e",{state:"done",doneOn:"2027-01-05"}));await assertSucceeds(T("f",{every:"day"}));
  const op="ag_"+"a".repeat(24);await assertFails(T(op,{source:"ai_agent",operationId:op,createdBy:"bob"}));await assertSucceeds(T(op,{source:"ai_agent",operationId:op,createdBy:"alice"}));
  for(const[i,x]of [{name:""},{name:"x".repeat(121)},{date:"kal"},{date:null},{state:"maybe"},{time:"25:00"},{time:"9:00"},{time:"17:00",date:""},{every:"year"},{every:"day",date:""},{every:"week",state:"done"},{day:5},{every:"week",day:5},{every:"month",day:32},
    {did:["2026-12-31"]},{cost:0},{cost:-5},{cost:"500"},{amount:500},{doneOn:"2027-01-05"},{steps:Array(31).fill({t:"a"})},{steps:"a"},{star:false},{party:5},{desc:"x".repeat(501)},{projectId:""},{createdAt:"1"},{secret:1}].entries())await assertFails(T("x"+i,x),JSON.stringify(x));
  await assertSucceeds(c.doc("a").update({state:"done",doneOn:"2027-01-05"}));await assertFails(c.doc("a").update({state:"todo"}),"a day it was done stays only on a done one");await assertSucceeds(c.doc("a").update({state:"todo",doneOn:FV.delete()}));
  await assertSucceeds(c.doc("d").update({date:"2027-02-28",did:["2026-12-31","2027-01-31"]}));await assertSucceeds(c.doc("b").delete());
  await assertFails(dbFor("bob").doc("users/alice/entries/a").get());await assertFails(dbFor("bob").doc("users/alice/entries/a").update({state:"doing"}));
  // no other kind of entry becomes looser
  await assertFails(c.doc("z").set({type:"micro",createdAt:1,date:"2027-01-05",name:"x",state:"todo"}));
});
test("a room's tasks: any member adds one and sees them all; whoever it's for moves it, its writer and the owner change it",async()=>{
  const{N,Ra}=await roomWithRafi(),S=dbFor("sabbir"),X=dbFor("tania"),anon=env.unauthenticatedContext().firestore();
  await assertSucceeds(ask(S,"r1","sabbir"));await assertSucceeds(letIn(N,"r1","sabbir"));
  const at=(db,id)=>db.doc("rooms/r1/tasks/"+id),K=(who,x)=>Object.assign({what:"Tent book",who:"",date:"2027-01-05",state:"todo",createdBy:who,createdAt:T0},x);
  const up=(db,id,who,x)=>at(db,id).update(Object.assign({updatedBy:who,updatedAt:T0+1},x));
  await assertSucceeds(at(Ra,"a").set(K("rafi",{who:"sabbir",time:"10:00",note:"Coleman"})));await assertSucceeds(at(N,"b").set(K("nayeem")));await assertSucceeds(at(Ra,"n").set(K("rafi",{who:"nayeem",date:""})));
  for(const db of[N,Ra,S])assert.equal((await db.collection("rooms/r1/tasks").get()).size,3);
  for(const db of[X,anon]){await assertFails(db.collection("rooms/r1/tasks").get());await assertFails(at(db,"z").set(K("tania")));await assertFails(at(db,"a").update({state:"doing",updatedBy:"tania",updatedAt:1}))}
  const people=(await N.doc("rooms/r1").get()).data().people,name=Object.keys(people).find(k=>!["nayeem","rafi","sabbir"].includes(k));await assertSucceeds(at(N,"c").set(K("nayeem",{who:name})));   // for someone without MoTa
  for(const[i,x]of [{what:""},{what:"x".repeat(121)},{who:"ghost"},{who:5},{date:"kal"},{time:"9"},{time:"10:00",date:""},{state:"done",doneBy:"rafi",doneOn:"2027-01-05"},{createdBy:"nayeem"},{createdAt:"1"},{gone:true},{updatedBy:"rafi",updatedAt:1},{amount:500},{note:"x".repeat(501)},{doneBy:"rafi"}].entries())await assertFails(at(Ra,"x"+i).set(K("rafi",x)),JSON.stringify(x));
  // whoever does it: starts it, ticks it in their own name, and can't rewrite it or pass it on
  await assertSucceeds(up(S,"a","sabbir",{state:"doing"}));await assertFails(up(S,"a","sabbir",{what:"Other"}));await assertFails(up(S,"a","sabbir",{who:"rafi"}));await assertFails(up(S,"a","rafi",{state:"todo"}),"signed as someone else");
  await assertFails(up(S,"a","sabbir",{state:"done",doneOn:"2027-01-05",doneBy:"rafi"}));await assertFails(up(S,"a","sabbir",{state:"done"}),"done says who");await assertFails(up(S,"a","sabbir",{gone:true}));
  await assertSucceeds(up(S,"a","sabbir",{state:"done",doneOn:"2027-01-05",doneBy:"sabbir"}));await assertSucceeds(up(S,"a","sabbir",{state:"todo",doneOn:FV.delete(),doneBy:FV.delete()}));
  // someone else's: not theirs to touch, unless they wrote it or own the room
  await assertFails(up(S,"n","sabbir",{state:"doing"}));await assertSucceeds(up(Ra,"n","rafi",{what:"Tent and mats",date:"2027-01-06"}));await assertSucceeds(up(N,"a","nayeem",{who:"rafi",note:"Two of them"}));await assertFails(up(Ra,"a","rafi",{createdBy:"nayeem"}));await assertFails(up(Ra,"a","rafi",{createdAt:5}));
  // nobody's yet: anyone takes it, for themselves only. One for a name without MoTa: anyone ticks it
  await assertFails(up(S,"b","sabbir",{who:"rafi"}));await assertSucceeds(up(S,"b","sabbir",{who:"sabbir",state:"doing"}));await assertFails(up(Ra,"b","rafi",{state:"todo"}));await assertSucceeds(up(S,"c","sabbir",{state:"done",doneOn:"2027-01-05",doneBy:"sabbir"}));
  // the owner changes a done one and it still says who did it
  await assertSucceeds(up(N,"c","nayeem",{note:"Thanks"}));await assertFails(up(N,"c","nayeem",{doneBy:"rafi"}));
  // gone is only marked, and stays gone; nobody deletes the document
  await assertFails(at(N,"n").delete());await assertSucceeds(up(Ra,"n","rafi",{gone:true}));await assertFails(up(Ra,"n","rafi",{gone:false}));
  await assertSucceeds(change(N,"r1","nayeem",N.doc("rooms/r1"),{status:"closed",closedAt:T0+90},"close",{update:true}));
  await assertFails(up(N,"a","nayeem",{state:"doing"}));await assertFails(at(N,"late").set(K("nayeem")));await assertSucceeds(N.collection("rooms/r1/tasks").get());
});
