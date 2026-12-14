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
