// Unit tests for agent/core.js: schema validation, guards against invented values, drafts, writes and queries.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");

const TODAY="2026-12-13"; // a Sunday
const blank=o=>Object.assign(Object.fromEntries(Object.keys(A.FIELDS).map(k=>[k,null])),o);
const I=o=>{const v=A.validateIntent(blank(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const ctx=(entries,texts,extra)=>Object.assign({entries,today:TODAY,texts},extra||{});
const P=o=>Object.assign({id:"p1",type:"project",name:"Sunday 1st Shoot",date:"2026-12-01",members:[],items:[{cat:"Food",label:"Lunch",amount:1270,paidBy:"Nayeem"}]},o);

/* fake Firestore with compat-style transactions: all writes in a transaction apply together or not at all */
function fakeDb(initial){
  const docs=new Map(Object.entries(initial||{}).map(([k,v])=>[k,JSON.parse(JSON.stringify(v))]));
  let failNextCommit=false;
  const db={docs,
    failNext(){failNextCommit=true},
    doc:id=>({id}),
    async runTransaction(fn){
      const writes=[];
      const tx={get:async ref=>({exists:docs.has(ref.id),data:()=>JSON.parse(JSON.stringify(docs.get(ref.id)))}),
        set:(ref,d)=>writes.push(()=>docs.set(ref.id,JSON.parse(JSON.stringify(d)))),
        update:(ref,patch)=>writes.push(()=>docs.set(ref.id,Object.assign(docs.get(ref.id),JSON.parse(JSON.stringify(patch)))))};
      const r=await fn(tx);
      if(failNextCommit){failNextCommit=false;const e=new Error("offline");e.code="unavailable";throw e}
      writes.forEach(w=>w());return r;
    }};
  return db;
}
const entriesOf=db=>[...db.docs].map(([id,d])=>Object.assign({id},d));
async function save(intent,texts,db,extra){
  const r=A.plan(intent,ctx(entriesOf(db),texts,extra));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const op=A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:1});
  return{r,op,res:await A.commitOp(op,db)};
}

test("schema: accepts a full valid intent and normalises empty strings",()=>{
  const v=A.validateIntent(blank({action:"add_expense",amount:250,description:"  ",date:"today"}));
  assert.ok(v.ok);assert.equal(v.intent.description,null);
});
test("schema: rejects unexpected fields, wrong types and unknown actions",()=>{
  assert.equal(A.validateIntent(blank({action:"add_expense",path:"users/x"})).ok,false);
  assert.equal(A.validateIntent(blank({action:"drop_table"})).ok,false);
  assert.equal(A.validateIntent(blank({action:"add_expense",amount:"250"})).ok,false);
  assert.equal(A.validateIntent(blank({action:"add_expense",amount:NaN})).ok,false);
  assert.equal(A.validateIntent(blank({action:"add_expense",expense_kind:"huge"})).ok,false);
  assert.equal(A.validateIntent(blank({action:"add_expense",description:"x".repeat(201)})).ok,false);
  assert.equal(A.validateIntent(null).ok,false);
  assert.equal(A.validateIntent([1]).ok,false);
  assert.equal(A.validateIntent(blank({action:null})).ok,false);
});
test("schema: JSON schema for Ollama lists every field as required, no extras",()=>{
  const s=A.INTENT_JSON_SCHEMA;
  assert.equal(s.additionalProperties,false);
  assert.deepEqual(s.required.sort(),Object.keys(A.FIELDS).sort());
});

test("money: poisha conversion, sums and expressions",()=>{
  assert.equal(A.toPoisha(12.5),1250);
  assert.ok(Number.isNaN(A.toPoisha(1.005)));
  assert.equal(A.parseExprPoisha("20+300+40"),36000);
  assert.equal(A.parseExprPoisha("১০০+৫০"),15000);
  assert.equal(A.parseExprPoisha("0.1+0.2"),30);
  assert.ok(Number.isNaN(A.parseExprPoisha("20+abc")));
  assert.equal(A.sumPoisha([{amount:0.1},{amount:0.2}]),30);
  assert.equal(A.fmtTk(150050),"৳1,500.5");
});
test("guard: amounts must appear in what the user wrote",()=>{
  assert.ok(A.amountMentioned(25000,["aj lunch 250 taka"]));
  assert.ok(A.amountMentioned(4500000,["salary 45k"]));
  assert.ok(A.amountMentioned(4000000,["বেতন ৪০ হাজার"]));
  assert.ok(A.amountMentioned(15000000,["1.5 lakh"]));
  assert.ok(A.amountMentioned(120000,["rent 1,200"]));
  assert.ok(!A.amountMentioned(50000,["spent money on food"]));
  assert.ok(!A.amountMentioned(50000,["paid 400"]));
});
test("guard: dates need a matching word or day number",()=>{
  assert.equal(A.resolveDate("today",["aj 250"],TODAY),TODAY);
  assert.equal(A.resolveDate("today",["আজ ২৫০"],TODAY),TODAY);
  assert.equal(A.resolveDate("yesterday",["gotokal 250"],TODAY),"2026-12-12");
  assert.equal(A.resolveDate("yesterday",["গতকাল"],TODAY),"2026-12-12");
  assert.equal(A.resolveDate("yesterday",["kal 250"],TODAY),null,"plain 'kal' is ambiguous");
  assert.equal(A.resolveDate("today",["lunch 250"],TODAY),null,"date not said");
  assert.equal(A.resolveDate("2026-12-05",["5 tarikh e 300"],TODAY),"2026-12-05");
  assert.equal(A.resolveDate("2026-12-05",["300 dilam"],TODAY),null);
  assert.equal(A.resolveDate("2026-02-30",["30 feb"],TODAY),null);
});

test("plan: asks one question at a time when data is missing",()=>{
  let r=A.plan(I({action:"add_expense",description:"Food"}),ctx([],["spent money on food"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"amount");
  r=A.plan(I({action:"add_expense",amount:500,date:"today"}),ctx([],["aj 500 khoroch"]));
  assert.equal(r.field,"expense_kind");assert.equal(r.choices.length,2);
  r=A.plan(I({action:"add_expense",amount:500,expense_kind:"micro"}),ctx([],["500 khoroch"]));
  assert.equal(r.field,"date");assert.equal(r.choices[0].value,TODAY);
  r=A.plan(I({action:"add_loan_given",amount:500,date:"today"}),ctx([],["aj 500 dhar dilam"]));
  assert.equal(r.field,"person");
});
test("plan: an amount the model made up is not used",()=>{
  const r=A.plan(I({action:"add_expense",amount:500,date:"today",expense_kind:"micro"}),ctx([],["aj kichu khoroch holo"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"amount");
});
test("plan: chosen date chip is accepted",()=>{
  const r=A.plan(I({action:"add_earning",amount:900,date:"2026-12-12"}),ctx([],["900 pelam"],{confirmedDates:["2026-12-12"]}));
  assert.equal(r.kind,"preview");assert.equal(r.draft.date,"2026-12-12");
});
test("plan: follow-up merges into the pending draft",()=>{
  const first=I({action:"add_expense",description:"Rickshaw",expense_kind:"micro",date:"today"});
  const next=I({action:"add_expense",amount:60});
  const merged=A.mergeIntent(first,next);
  const r=A.plan(merged,ctx([],["aj rickshaw","60"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.amount,6000);assert.equal(r.draft.desc,"Rickshaw");
});
test("plan: micro expression total, account note, future date warning",()=>{
  let r=A.plan(I({action:"add_expense",amount_expr:"20+300+40",expense_kind:"micro",date:"today",account:"bKash"}),ctx([],["aj 20+300+40 bKash theke"]));
  assert.equal(r.draft.amount,36000);assert.equal(r.draft.expr,"20+300+40");
  assert.match(r.draft.warnings[0],/bKash/);
  r=A.plan(I({action:"add_earning",amount:100,date:"2026-12-20"}),ctx([],["20 tarikh 100 pabo"]));
  assert.match(r.draft.warnings.join(" "),/future/);
});
test("plan: unsupported requests explain instead of acting",()=>{
  for(const k of["transfer","task","recurring","budget","receivable","delete_or_edit","other"]){
    const r=A.plan(I({action:"unsupported",unsupported_kind:k}),ctx([],["x"]));
    assert.equal(r.kind,"answer");assert.ok(r.text.length>20);
  }
  const r=A.plan(I({action:"unsupported",unsupported_kind:"account_balance"}),ctx([],["bkash balance?"]));
  assert.match(r.text,/can't read account balances yet/);
});
test("plan: project lookup — exact, partial, ambiguous, missing",()=>{
  const ents=[P(),P({id:"p2",name:"Wedding shoot",items:[]}),P({id:"p3",name:"Wedding trip",items:[]})];
  let r=A.plan(I({action:"add_project_cost",project:"sunday",category:"food",amount:300}),ctx(ents,["sunday 300 food"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.projectId,"p1");assert.equal(r.draft.category,"Food");assert.equal(r.draft.newCategory,false);
  r=A.plan(I({action:"add_project_cost",project:"wedding",category:"Food",amount:300}),ctx(ents,["wedding 300"]));
  assert.equal(r.field,"project");assert.equal(r.choices.length,2);
  r=A.plan(I({action:"add_project_cost",project:"Nope",category:"Food",amount:300}),ctx(ents,["300"]));
  assert.equal(r.field,"project");
  r=A.plan(I({action:"add_project_cost",project:"wedding",category:"Drone",amount:300}),ctx(ents,["300"],{projectId:"p2"}));
  assert.equal(r.draft.projectId,"p2");assert.equal(r.draft.newCategory,true);
  r=A.plan(I({action:"add_project_cost",project:"x",amount:300}),ctx([],["300"]));
  assert.equal(r.kind,"answer");
});

test("write: earning is saved once, retry with the same operation id is a duplicate",async()=>{
  const db=fakeDb();
  const r=A.plan(I({action:"add_earning",amount:45000,date:"today",person:"Acme",description:"Salary"}),ctx([],["salary 45k today from Acme"]));
  const op=A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:5});
  assert.equal((await A.commitOp(op,db)).status,"saved");
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  assert.equal(db.docs.size,1);
  const d=db.docs.get(op.opId);
  assert.deepEqual(d,{type:"earning",createdAt:5,date:TODAY,amount:45000,desc:"Salary",source:"ai_agent",operationId:op.opId,createdBy:"u1",party:"Acme"});
});
test("write: a failed commit writes nothing and the same op can be retried",async()=>{
  const db=fakeDb();
  const r=A.plan(I({action:"add_expense",amount:1800,date:"yesterday",expense_kind:"macro",description:"Electricity"}),ctx([],["gotokal bill 1800"]));
  const op=A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:1});
  db.failNext();
  await assert.rejects(A.commitOp(op,db),e=>e.code==="unavailable");
  assert.equal(db.docs.size,0);
  assert.equal((await A.commitOp(op,db)).status,"saved");
  assert.equal(db.docs.get(op.opId).type,"macro");
});
test("write: operation ids are unique and match the format the rules expect",()=>{
  const ids=new Set(Array.from({length:500},()=>A.newOperationId()));
  assert.equal(ids.size,500);
  for(const id of ids)assert.match(id,/^ag_[0-9a-f]{24}$/);
});
test("write: project cost appends one item; double click does not add twice",async()=>{
  const db=fakeDb({p1:P()});
  const{op,res}=await save(I({action:"add_project_cost",project:"Sunday 1st Shoot",category:"Transportation",amount:870,paid_by:"Nayeem",description:"Uber"}),["uber 870"],db);
  assert.equal(res.status,"saved");
  const[a,b]=await Promise.all([A.commitOp(op,db),A.commitOp(op,db)]);
  assert.deepEqual([a.status,b.status],["duplicate","duplicate"]);
  const items=db.docs.get("p1").items;
  assert.equal(items.length,2);assert.equal(items[1].amount,870);assert.equal(items[1].operationId,op.opId);
  assert.equal(A.sumPoisha(items),214000);
});
test("write: loan given, partial repayment, then full repayment settles it",async()=>{
  const db=fakeDb();
  const{op:loanOp}=await save(I({action:"add_loan_given",amount:2000,date:"today",person:"Rahim"}),["Rahim ke aj 2000 dhar dilam"],db);
  const loan=db.docs.get(loanOp.opId);
  assert.equal(loan.type,"loanOut");assert.equal(loan.settled,false);
  // partial
  let{r,res}=await save(I({action:"loan_repayment",amount:500,person:"rahim",loan_direction:"given",date:"today"}),["aj rahim 500 ferot dilo"],db);
  assert.equal(res.status,"saved");assert.equal(r.draft.outstandingBefore,200000);
  let l=Object.assign({id:loanOp.opId},db.docs.get(loanOp.opId));
  assert.equal(A.outstandingPoisha(l),150000);assert.equal(l.settled,false);
  // more than what's open is refused, nothing guessed about interest
  const over=A.plan(I({action:"loan_repayment",amount:5000,person:"Rahim",loan_direction:"given",date:"today"}),ctx(entriesOf(db),["aj 5000 ferot"]));
  assert.equal(over.kind,"answer");assert.match(over.text,/interest/);
  // full
  ({res}=await save(I({action:"loan_repayment",repay_full:true,person:"Rahim",loan_direction:"given",date:"today"}),["aj Rahim puro ferot dilo"],db));
  l=Object.assign({id:loanOp.opId},db.docs.get(loanOp.opId));
  assert.equal(l.settled,true);assert.equal(A.outstandingPoisha(l),0);assert.equal(l.repayments.length,2);
  // nothing open any more
  const again=A.plan(I({action:"loan_repayment",amount:100,person:"Rahim",loan_direction:"given",date:"today"}),ctx(entriesOf(db),["aj 100"]));
  assert.equal(again.kind,"answer");
});
test("write: repayment over the open amount is refused inside the transaction too",async()=>{
  const db=fakeDb({l1:{type:"loanIn",date:"2026-12-01",amount:1000,party:"Mama",returnDate:"",settled:false,repayments:[{amount:900,date:"2026-12-02"}]}});
  const op={kind:"repay",opId:A.newOperationId(),docId:"l1",repayment:{date:TODAY,amount:200}};
  await assert.rejects(A.commitOp(op,db),e=>e.code==="over_repay");
  assert.equal(db.docs.get("l1").repayments.length,1);
});
test("write: two people matching asks which loan",()=>{
  const ents=[{id:"a",type:"loanOut",party:"Rahim",amount:100,date:"2026-12-01"},{id:"b",type:"loanOut",party:"Rahim",amount:300,date:"2026-12-02"}];
  const r=A.plan(I({action:"loan_repayment",amount:100,person:"Rahim",loan_direction:"given",date:"today"}),ctx(ents,["aj rahim 100"]));
  assert.equal(r.field,"loan");assert.equal(r.choices.length,2);
  const r2=A.plan(I({action:"loan_repayment",amount:100,person:"Rahim",loan_direction:"given",date:"today"}),ctx(ents,["aj rahim 100"],{loanId:"b"}));
  assert.equal(r2.draft.loanId,"b");
});
test("write: project income is one earning linked to the project (no double count)",async()=>{
  const db=fakeDb({p1:P()});
  const{op}=await save(I({action:"add_project_income",project:"sunday",amount:5000,date:"today",person:"Client"}),["sunday shoot er 5000 pelam aj"],db);
  const e=db.docs.get(op.opId);
  assert.equal(e.type,"earning");assert.equal(e.projectId,"p1");
  const ents=entriesOf(db);
  const month=A.runQuery({query_kind:"summary",period:"this_month"},ctx(ents,[]));
  assert.match(month.text,/Earned ৳5,000/);
  const profit=A.plan(I({action:"query",query_kind:"project_profit",project:"Sunday"}),ctx(ents,["sunday lav"]));
  assert.match(profit.text,/income ৳5,000, costs ৳1,270, net ৳3,730/);
});
test("validation: revalidates edited drafts",()=>{
  const base={type:"micro",amount:36000,expr:"20+300+40",date:TODAY,desc:"",warnings:[]};
  assert.deepEqual(A.validateDraft(base,{entries:[]}),[]);
  assert.ok(A.validateDraft(Object.assign({},base,{amount:0}),{entries:[]}).length);
  assert.ok(A.validateDraft(Object.assign({},base,{amount:-5}),{entries:[]}).length);
  assert.ok(A.validateDraft(Object.assign({},base,{amount:1.5}),{entries:[]}).length);
  assert.ok(A.validateDraft(Object.assign({},base,{expr:"20+30"}),{entries:[]}).length);
  assert.ok(A.validateDraft(Object.assign({},base,{date:"2026-13-01"}),{entries:[]}).length);
  assert.ok(A.validateDraft({type:"loanOut",amount:100,date:TODAY,party:" ",warnings:[]},{entries:[]}).length);
  assert.ok(A.validateDraft({type:"earning",amount:100,date:TODAY,projectId:"gone",warnings:[]},{entries:[]}).length);
  assert.ok(A.validateDraft({type:"transfer",amount:100},{entries:[]}).length);
});

test("balance consistency: queries match the Home screen after a mix of writes",async()=>{
  const db=fakeDb({p1:P()});
  await save(I({action:"add_earning",amount:45000,date:"today"}),["aj 45000 salary"],db);
  await save(I({action:"add_earning",amount:1500.5,date:"today"}),["aj 1500.5"],db);
  await save(I({action:"add_expense",amount_expr:"20+300+40",expense_kind:"micro",date:"today"}),["aj 20+300+40"],db);
  await save(I({action:"add_expense",amount:12000,expense_kind:"macro",date:"yesterday"}),["gotokal rent 12000"],db);
  await save(I({action:"add_expense",amount:0.1,expense_kind:"micro",date:"today"}),["aj 0.1"],db);
  await save(I({action:"add_expense",amount:0.2,expense_kind:"micro",date:"today"}),["aj 0.2"],db);
  await save(I({action:"add_loan_taken",amount:10000,date:"today",person:"Mama"}),["aj mama 10000"],db);
  await save(I({action:"add_project_cost",project:"Sunday 1st Shoot",category:"Food",amount:300}),["300"],db);
  const ents=entriesOf(db);
  // what the Home screen shows (index.html vHome, in taka)
  const sum=a=>a.reduce((s,e)=>s+(+e.amount||0),0),of=t=>ents.filter(e=>e.type===t&&e.date.startsWith("2026-12"));
  const homeLeft=sum(of("earning"))-sum(of("micro"))-sum(of("macro"));
  const q=A.runQuery({query_kind:"money_left",period:"this_month"},ctx(ents,[]));
  assert.match(q.text,/Money left this month: ৳34,140.2/);
  assert.equal(Math.round(homeLeft*100),3414020);
  // loans and project costs are not counted as income or spending
  assert.match(q.basis,/Loans and project costs aren't included/);
  const loans=A.runQuery({query_kind:"loans"},ctx(ents,[]));
  assert.match(loans.text,/You owe: ৳10,000/);
  assert.equal(A.sumPoisha(db.docs.get("p1").items),157000);
});
test("queries: periods (week starts Saturday) and custom ranges",()=>{
  assert.deepEqual(A.periodRange("this_week",TODAY).slice(0,2),["2026-12-12","2026-12-13"]);
  assert.deepEqual(A.periodRange("last_week",TODAY).slice(0,2),["2026-12-05","2026-12-11"]);
  assert.deepEqual(A.periodRange("last_month","2026-01-15").slice(0,2),["2025-12-01","2025-12-31"]);
  assert.deepEqual(A.periodRange("this_month","2028-02-10").slice(0,2),["2028-02-01","2028-02-29"]);
  assert.equal(A.periodRange("custom",TODAY,"2026-12-10","2026-12-01"),null);
  const ents=[{type:"earning",amount:100,date:"2026-12-13"},{type:"micro",amount:30,date:"2026-12-12"},{type:"micro",amount:999,date:"2026-12-11"}];
  const r=A.runQuery({query_kind:"summary",period:"this_week"},ctx(ents,[]));
  assert.match(r.text,/Earned ৳100 · Spent ৳30/);assert.match(r.basis,/2026-12-12 to 2026-12-13/);
  const lr=A.runQuery({query_kind:"loans"},ctx([{type:"loanOut",party:"A",amount:500,date:"2026-11-01",returnDate:"2026-12-01",repayments:[{amount:200}]}],[]));
  assert.match(lr.text,/A: ৳300 left of ৳500 · due 2026-12-01 \(12 days overdue\)/);
});
