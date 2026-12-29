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
        update:(ref,patch)=>writes.push(()=>docs.set(ref.id,Object.assign(docs.get(ref.id),JSON.parse(JSON.stringify(patch))))),
        delete:ref=>writes.push(()=>docs.delete(ref.id))};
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
  for(const k of["task","receivable","bulk","other"]){
    const r=A.plan(I({action:"unsupported",unsupported_kind:k}),ctx([],["x"]));
    assert.equal(r.kind,"answer");assert.ok(r.text.length>20);
  }
  assert.match(A.plan(I({action:"unsupported",unsupported_kind:"bulk"}),ctx([],["sob delete koro"])).text,/won't change everything at once\. .*"sob data delete koro"/);
  assert.equal(A.validateIntent(blank({action:"unsupported",unsupported_kind:"budget"})).ok,false,"budgets are an action now");
  assert.equal(A.validateIntent(blank({action:"unsupported",unsupported_kind:"transfer"})).ok,false,"transfers are an action now");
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

test("plan: a bill that became a live room: the agent neither changes its copy nor answers from it",()=>{
  const live=P({live:true,members:[{name:"Nayeem"},{name:"Joy"}]}),other=P({id:"p2",name:"Wedding shoot",items:[]}),room=/is a live room now\. Open it in Projects/;
  const cost=o=>I(Object.assign({action:"add_project_cost",category:"Food",amount:300},o)),mine={date:null,category:"Food",amount:300};
  assert.match(A.plan(cost({project:"sunday"}),ctx([live,other],["sunday 300 food"])).text,room);
  assert.match(A.plan(cost({project:"sunday"}),ctx([live,other],["sunday 300 food"],{projectId:"p1"})).text,room);
  let r=A.plan(cost({}),ctx([live,other],["project e 300 food"]));assert.deepEqual(r.choices.map(c=>c.value),["p2"],"never offered as a choice");
  assert.match(A.plan(cost({}),ctx([live],["project e 300 food"])).text,room);
  assert.match(A.plan(I({action:"query",query_kind:"project_status",project:"sunday"}),ctx([live,other],["sunday er hisab"])).text,room);
  for(const target_type of["project","project_cost"]){r=A.plan(I({action:"delete_entry",target_type,project:"sunday"}),ctx([live],["sunday delete"]));assert.notEqual(r.kind,"preview",target_type)}
  assert.doesNotMatch(A.runQuery({query_kind:"person",person:"Joy"},{entries:[live],today:TODAY}).text,/Sunday/);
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

/* ---------- accounts, transfers, EMI, mess, edits and deletes ---------- */
const ACC=(id,name,kind,opening,o)=>Object.assign({type:"account",kind,name,opening,createdAt:1},o||{});
const wallet=()=>({bk:ACC("bk","bKash","mfs",5000),cash:ACC("cash","Cash","cash",1000),city:ACC("city","City Bank","bank",20000),card:ACC("card","City Visa","card",-3000)});
const run=async(db,intent,texts,extra)=>{
  const r=A.plan(intent,ctx(entriesOf(db),texts,extra));
  if(r.kind!=="preview")return{r};
  const op=A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:7});
  return{r,op,res:await A.commitOp(op,db)};
};
const bal=(db,id)=>require("../lib/accounts.js").summarize(entriesOf(db),TODAY).rows.find(x=>x.id===id).balP;

test("accounts: an expense from a named account is linked and moves its balance",async()=>{
  const db=fakeDb(wallet());
  const{r,op}=await run(db,I({action:"add_expense",amount:250,expense_kind:"micro",date:"today",description:"Lunch",account:"bkash"}),["aj bkash theke lunch 250"]);
  assert.equal(r.draft.accountId,"bk");
  assert.deepEqual(A.describeDraft(r.draft).find(x=>x[0]==="Paid from"),["Paid from","bKash · ৳5,000 → ৳4,750"]);
  assert.equal(db.docs.get(op.opId).accountId,"bk");
  assert.equal(bal(db,"bk"),475000);
  // "bank" means the only bank; money can't come into a credit card; a name that isn't there is a note, not a guess
  let p=A.plan(I({action:"add_earning",amount:900,date:"today",account:"bank"}),ctx(entriesOf(db),["aj bank e 900"]));
  assert.equal(p.draft.accountId,"city");
  p=A.plan(I({action:"add_earning",amount:900,date:"today",account:"City"}),ctx(entriesOf(db),["aj City te 900"]));
  assert.equal(p.draft.accountId,"city","the card is left out for money coming in");
  p=A.plan(I({action:"add_expense",amount:900,expense_kind:"micro",date:"today",account:"City"}),ctx(entriesOf(db),["aj City theke 900"]));
  assert.equal(p.kind,"ask");assert.equal(p.field,"account");assert.equal(p.choices.length,2);
  p=A.plan(I({action:"add_expense",amount:900,expense_kind:"micro",date:"today",account:"City"}),ctx(entriesOf(db),["aj City theke 900"],{accountId:"card"}));
  assert.equal(p.draft.accountId,"card");
  p=A.plan(I({action:"add_expense",amount:900,expense_kind:"micro",date:"today",account:"Rocket"}),ctx(entriesOf(db),["aj Rocket theke 900"]));
  assert.equal(p.draft.accountId,undefined);assert.match(p.draft.warnings[0],/no account called "Rocket"/);
});
test("transfer: cash out asks the charge, saves the transfer and its fee together, once",async()=>{
  const db=fakeDb(wallet());
  const i=I({action:"add_transfer",amount:2000,date:"today",account:"bKash",to_account:"cash"});
  const q=A.plan(i,ctx(entriesOf(db),["bKash theke 2000 cash out aj"]));
  assert.equal(q.field,"fee");assert.deepEqual(q.choices.map(c=>c.value),["3700","3000","0"]);
  const{r,op,res}=await run(db,i,["bKash theke 2000 cash out aj"],{feeP:3700});
  assert.equal(res.status,"saved");
  assert.deepEqual(A.describeDraft(r.draft).find(x=>x[0]==="From"),["From","bKash · ৳5,000 → ৳2,963"]);
  const t=db.docs.get(op.opId),f=db.docs.get(op.opId+"_fee");
  assert.deepEqual([t.type,t.from,t.to,t.amount,t.source],["transfer","bk","cash",2000,"ai_agent"]);
  assert.deepEqual([f.type,f.amount,f.accountId,f.transferId,f.operationId],["micro",37,"bk",op.opId,undefined],"the fee doc has no audit stamp (its id isn't the operation id)");
  assert.equal(bal(db,"bk"),296300);assert.equal(bal(db,"cash"),300000);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");assert.equal(db.docs.size,6);
  // a stated fee needs no question; a fee the user never wrote does
  assert.equal(A.plan(I({action:"add_transfer",amount:2000,date:"today",account:"bKash",to_account:"cash",fee:37}),ctx(entriesOf(db),["aj bKash 2000 cash out, 37 charge"])).draft.fee,3700);
  assert.equal(A.plan(I({action:"add_transfer",amount:2000,date:"today",account:"bKash",to_account:"cash",fee:40}),ctx(entriesOf(db),["aj bKash 2000 cash out"])).field,"fee");
});
test("transfer: card bill can pay the full due; one account is not enough",async()=>{
  const db=fakeDb(wallet());
  const i=I({action:"add_transfer",date:"today",account:"City Bank",to_account:"card"});
  const q=A.plan(i,ctx(entriesOf(db),["aj city bank theke card bill dilam"]));
  assert.equal(q.field,"amount");assert.deepEqual(q.choices,[{label:"Full due ৳3,000",value:"due"}]);
  const{r}=await run(db,i,["aj city bank theke card bill dilam"],{payDue:true});
  assert.equal(r.draft.amount,300000);assert.equal(r.draft.fee,0);
  assert.equal(bal(db,"card"),0);assert.equal(bal(db,"city"),1700000);
  const one=A.plan(I({action:"add_transfer",amount:100,date:"today"}),ctx([ACC("x","Cash","cash",0)].map((e,k)=>Object.assign({id:"x"},e)),["aj 100"]));
  assert.equal(one.kind,"answer");assert.match(one.text,/only one/);
  const from=A.plan(I({action:"add_transfer",amount:100,date:"today",to_account:"cash"}),ctx(entriesOf(db),["aj 100 cash e"]));
  assert.equal(from.field,"account");assert.equal(from.choices.length,4);
});
test("accounts: add one (kind guessed, balance can be 0, card owed is negative) and set a balance",async()=>{
  const db=fakeDb(wallet());
  let{r,op}=await run(db,I({action:"add_account",account:"Nagad",amount:3000}),["Nagad account khulo, 3000 ache"]);
  assert.equal(r.draft.kind,"mfs");
  assert.deepEqual(db.docs.get(op.opId),{type:"account",kind:"mfs",name:"Nagad",opening:3000,createdAt:7,source:"ai_agent",operationId:op.opId,createdBy:"u1"});
  ({op}=await run(db,I({action:"add_account",account:"EBL card",amount:12000}),["EBL card add koro 12000 due"]));
  assert.equal(db.docs.get(op.opId).opening,-12000);
  ({op}=await run(db,I({action:"add_account",account:"Rocket",amount:0}),["Rocket account, 0 taka"]));
  assert.equal(db.docs.get(op.opId).opening,0);
  assert.equal(A.plan(I({action:"add_account",account:"Rocket"}),ctx(entriesOf(db),["Rocket"])).kind,"answer","already there");
  assert.equal(A.plan(I({action:"add_account",account:"Piggy",amount:50}),ctx(entriesOf(db),["Piggy 50"])).field,"account_kind");
  assert.equal(A.plan(I({action:"add_account",account:"Upay"}),ctx(entriesOf(db),["Upay khulo"])).field,"balance");
  // balance now: the opening changes so the balance comes out right, past entries stay
  await run(db,I({action:"add_expense",amount:250,expense_kind:"micro",date:"today",account:"bKash"}),["aj bKash 250"]);
  ({r,op}=await run(db,I({action:"set_balance",account:"bKash",amount:4500}),["bKash e ekhon 4500 ache"]));
  assert.equal(r.draft.beforeP,475000);assert.equal(db.docs.get("bk").opening,4750);assert.equal(bal(db,"bk"),450000);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  // changed on another device in between: nothing is written
  const p2=A.plan(I({action:"set_balance",account:"bKash",amount:100}),ctx(entriesOf(db),["bKash 100"]));
  const op2=A.draftToOp(p2.draft,{uid:"u1",opId:A.newOperationId(),now:8});
  db.docs.get("bk").opening=9999;
  await assert.rejects(A.commitOp(op2,db),e=>e.code==="conflict");
  assert.equal(db.docs.get("bk").opening,9999);
});
test("EMI: asks months, links a card, counts in the card and the EMI answer",async()=>{
  const db=fakeDb(wallet());
  const i=I({action:"add_emi",description:"Phone",amount:2500,date:"2026-11-13",account:"visa"});
  assert.equal(A.plan(i,ctx(entriesOf(db),["phone EMI 2500, 13 nov theke, visa"])).field,"months");
  const{r,op}=await run(db,i,["phone EMI 2500, 13 nov theke, visa"],{months:12});
  assert.equal(r.draft.cardId,"card");
  const e=db.docs.get(op.opId);
  assert.deepEqual([e.type,e.name,e.amount,e.months,e.cardId],["emi","Phone",2500,12,"card"]);
  assert.equal(bal(db,"card"),-800000,"two installments billed to the card by today");
  const q=A.plan(I({action:"query",query_kind:"emis"}),ctx(entriesOf(db),["emi koto baki"]));
  assert.match(q.text,/Phone: ৳2,500\/month, 2 of 12 paid · ৳25,000 left · next 2027-01-13 · on City Visa/);
  assert.equal(A.plan(I({action:"add_emi",description:"Phone",amount:2500,date:"today",months:12}),ctx([],["phone EMI 2500 aj"])).field,"months","12 was never said");
});
const MESS=()=>({m1:{type:"project",split:"meals",name:"Basa December",date:"2026-12-01",createdAt:1,
  members:[{name:"Rafi",meals:4,days:{"2026-12-12":4}},{name:"Sabbir",meals:3,days:{"2026-12-12":3}},{name:"Nayeem",meals:0}],
  items:[{cat:"Bazar",label:"Bazar",amount:2100,paidBy:"Rafi"},{cat:"Rent",label:"Rent",amount:9000,paidBy:"Rafi",even:true}],payments:[]}});
test("mess: new month, meals by day, bills shared equally, deposits to the manager",async()=>{
  const db=fakeDb(MESS());
  // a new mess
  let{r,op}=await run(db,I({action:"add_project",project:"Basa Notun",people:"Tanvir, Rafi 2",split:"meals"}),["notun mess Basa Notun, Tanvir, Rafi 2"]);
  assert.deepEqual(db.docs.get(op.opId).members,[{name:"Tanvir",meals:0},{name:"Rafi",meals:2}]);
  assert.equal(db.docs.get(op.opId).split,"meals");db.docs.delete(op.opId);
  assert.equal(A.plan(I({action:"add_project",project:"X",people:"Tanvir 30, Rafi",split:"meals"}),ctx([],["notun mess X, Tanvir, Rafi"])).field,"people","30 was never said");
  // meals: the day's count is set, the month total follows
  ({r,op}=await run(db,I({action:"add_meals",people:"Rafi 2, Sabbir 3",date:"today"}),["aj Rafi 2, Sabbir 3"]));
  assert.deepEqual(r.draft.changes,[{name:"Rafi",before:0,after:2,totalAfter:6},{name:"Sabbir",before:0,after:3,totalAfter:6}]);
  let m=db.docs.get("m1").members;
  assert.deepEqual([m[0].meals,m[0].days[TODAY],m[1].meals],[6,2,6]);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  ({r}=await run(db,I({action:"add_meals",people:"Rafi 1",date:"today"}),["aj Rafi 1"]));
  assert.equal(db.docs.get("m1").members[0].meals,5);
  assert.match(A.plan(I({action:"add_meals",people:"Karim 1",date:"today"}),ctx(entriesOf(db),["aj Karim 1"])).text,/Karim isn't in Basa December/);
  // a fixed bill is shared equally, bazar by meals; "mess" means the latest mess
  ({r,op}=await run(db,I({action:"add_project_cost",project:"mess",category:"Bua",amount:1500,paid_by:"Sabbir"}),["mess e bua 1500 Sabbir dise"]));
  assert.equal(r.draft.even,true);assert.equal(db.docs.get("m1").items.at(-1).even,true);
  ({r}=await run(db,I({action:"add_project_cost",project:"mess",amount:850,paid_by:"Rafi",description:"bazar"}),["mess e bazar 850 Rafi"]));
  assert.equal(r.draft.category,"Bazar");assert.equal(r.draft.even,false);assert.equal(db.docs.get("m1").items.at(-1).even,undefined);
  // a deposit goes to whoever has paid most (the manager) unless the user names someone
  ({r,op}=await run(db,I({action:"add_payment",person:"Nayeem",amount:2000,date:"today"}),["Nayeem manager ke aj 2000 dise"]));
  assert.equal(r.draft.to,"Rafi");assert.match(r.draft.warnings[0],/manager/);
  const pay=db.docs.get("m1").payments[0];
  assert.deepEqual([pay.from,pay.to,pay.amount,pay.operationId],["Nayeem","Rafi",2000,op.opId]);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");assert.equal(db.docs.get("m1").payments.length,1);
  // the mess summary answers from the ledger
  const s=A.plan(I({action:"query",query_kind:"project_status"}),ctx(entriesOf(db),["mess er hisab"]));
  assert.match(s.text,/Basa December · mess summary/);assert.match(s.text,/Fixed bills: ৳10,500, ৳3,500 each/);
});
test("mess: next month carries what's owed and copies the bills, once",async()=>{
  const db=fakeDb(MESS());
  const{r,op}=await run(db,I({action:"mess_next_month"}),["next month shuru koro"]);
  assert.equal(r.draft.nextName,"Basa January");assert.equal(r.draft.date,"2027-01-01");
  const next=db.docs.get(op.opId),old=db.docs.get("m1");
  assert.deepEqual([next.type,next.split,next.operationId,next.items.length,next.members.every(x=>x.meals===0)],["project","meals",op.opId,1,true]);
  assert.ok(next.payments.length>0&&next.payments.every(x=>x.carry==="Basa December"));
  assert.ok(old.payments.length>0&&old.payments.every(x=>x.carriedTo==="Basa January"));
  assert.equal((await A.commitOp(op,db)).status,"duplicate");assert.equal(db.docs.get("m1").payments.length,old.payments.length);
  assert.equal(A.plan(I({action:"mess_next_month",project:"Basa December"}),ctx(entriesOf(db),["next month"])).kind,"answer","already started");
});
test("edit: finds the entry by date, amount and words, changes only what was said",async()=>{
  const db=fakeDb(Object.assign(wallet(),{
    e1:{type:"micro",date:"2026-12-12",amount:250,expr:"250",desc:"Lunch",createdAt:1},
    e2:{type:"micro",date:"2026-12-12",amount:60,expr:"60",desc:"Rickshaw",createdAt:2},
    e3:{type:"micro",date:"2026-12-13",amount:250,expr:"250",desc:"Lunch",createdAt:3}}));
  const i=I({action:"edit_entry",target_type:"expense",target_text:"lunch",target_date:"yesterday",target_amount:250,amount:200});
  const{r,op,res}=await run(db,i,["gotokal er lunch 250 na, 200 hobe"]);
  assert.equal(res.status,"saved");assert.equal(r.draft.targetId,"e1");
  assert.deepEqual(A.describeDraft(r.draft).find(x=>x[0]==="Amount"),["Amount","৳250 → ৳200"]);
  assert.deepEqual([db.docs.get("e1").amount,db.docs.get("e1").expr,db.docs.get("e3").amount],[200,"200",250]);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  // several match: pick one; the pick sticks while the user says what changes
  const many=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"lunch"}),ctx(entriesOf(db),["lunch ta change koro"]));
  assert.equal(many.field,"target");assert.deepEqual(many.choices.map(c=>c.value),["e3","e1"]);
  const what=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"lunch"}),ctx(entriesOf(db),["lunch ta change koro"],{targetKey:"e3"}));
  assert.equal(what.field,"change");assert.deepEqual(what.extras,{targetKey:"e3"});
  const acct=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"lunch",account:"bKash"}),ctx(entriesOf(db),["lunch","bKash theke chilo"],{targetKey:"e3"}));
  assert.deepEqual(acct.draft.set,{accountId:"bk"});
  // changed on another device after the preview: refused, nothing written
  const p=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"rickshaw",amount:80}),ctx(entriesOf(db),["rickshaw 80 hobe"]));
  const op2=A.draftToOp(p.draft,{uid:"u1",opId:A.newOperationId(),now:9});
  db.docs.get("e2").desc="Bus";
  await assert.rejects(A.commitOp(op2,db),e=>e.code==="conflict");assert.equal(db.docs.get("e2").amount,60);
  assert.match(A.plan(I({action:"edit_entry",target_type:"loan",target_text:"nobody",amount:5}),ctx(entriesOf(db),["5"])).text,/couldn't find a loan/);
  assert.equal(A.plan(I({action:"edit_entry",target_text:"lunch",amount:5}),ctx(entriesOf(db),["5"])).field,"target_type");
});
test("edit: a transfer's fee is added, changed or removed with it",async()=>{
  const db=fakeDb(wallet());
  const{op:t}=await run(db,I({action:"add_transfer",amount:1000,date:"today",account:"City Bank",to_account:"bKash"}),["aj city bank theke bKash e 1000"]);
  assert.equal(db.docs.has(t.opId+"_fee"),false);
  const edit=fee=>run(db,I({action:"edit_entry",target_type:"transfer",target_text:"bkash",fee}),["bKash er transfer e "+fee+" taka charge"]);
  await edit(15);assert.equal(db.docs.get(t.opId+"_fee").amount,15);assert.equal(db.docs.get(t.opId+"_fee").transferId,t.opId);
  await edit(20);assert.equal(db.docs.get(t.opId+"_fee").amount,20);
  await edit(0);assert.equal(db.docs.has(t.opId+"_fee"),false);
  assert.equal(bal(db,"city"),1900000);
});
test("delete: one entry with what belongs to it; a second confirm is a duplicate",async()=>{
  const db=fakeDb(Object.assign(wallet(),{p1:P()}));
  const{op:t}=await run(db,I({action:"add_transfer",amount:2000,date:"today",account:"bKash",to_account:"cash",fee:37}),["aj bKash 2000 cash out 37 charge"]);
  let{r,op,res}=await run(db,I({action:"delete_entry",target_type:"transfer",target_text:"bkash"}),["bKash er cash out ta delete koro"]);
  assert.equal(res.status,"saved");assert.match(r.draft.warnings.join(" "),/fee of ৳37 is deleted with it/);
  assert.equal(r.draft.entry.amount,2000);assert.equal(r.draft.also[0].id,t.opId+"_fee","snapshots kept for Undo");
  assert.equal(db.docs.has(t.opId),false);assert.equal(db.docs.has(t.opId+"_fee"),false);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  // a project cost is removed from its project
  ({r,op,res}=await run(db,I({action:"delete_entry",target_type:"project_cost",target_text:"lunch",project:"sunday"}),["sunday er lunch cost ta delete"]));
  assert.equal(res.status,"saved");assert.equal(db.docs.get("p1").items.length,0);
  assert.equal((await A.commitOp(op,db)).status,"duplicate");
  // an account in use warns that its entries stay
  await run(db,I({action:"add_expense",amount:50,expense_kind:"micro",date:"today",account:"cash"}),["aj cash 50"]);
  const a=A.plan(I({action:"delete_entry",target_type:"account",target_text:"cash"}),ctx(entriesOf(db),["cash account delete"]));
  assert.match(a.draft.warnings[0],/1 entry uses this account/);
  assert.deepEqual(A.describeDraft(a.draft)[0],["Type","Delete account"]);
});
test("queries: balances, one account, entries in a period",async()=>{
  const db=fakeDb(wallet());
  await run(db,I({action:"add_expense",amount:250,expense_kind:"micro",date:"today",description:"Lunch",account:"bKash"}),["aj bKash lunch 250"]);
  await run(db,I({action:"add_loan_given",amount:500,date:"today",person:"Rahim"}),["aj rahim 500"]);
  let q=A.plan(I({action:"query",query_kind:"balances"}),ctx(entriesOf(db),["koto ache"]));
  assert.match(q.text,/bKash: ৳4,750/);assert.match(q.text,/City Visa: due ৳3,000/);assert.match(q.text,/Net worth: ৳22,750/);
  assert.match(q.text,/With loans \(owed to you ৳500, you owe ৳0\): ৳23,250/);
  q=A.plan(I({action:"query",query_kind:"balances",account:"bKash"}),ctx(entriesOf(db),["bKash e koto"]));
  assert.match(q.text,/^• bKash: ৳4,750\nLast moves:\n  13 Dec · Lunch · −৳250$/);
  q=A.plan(I({action:"query",query_kind:"list",period:"today"}),ctx(entriesOf(db),["aj ki ki"]));
  assert.match(q.text,/13 Dec · Lunch · ৳250/);assert.match(q.text,/Loan to Rahim · ৳500 \(Loan given\)/);assert.match(q.text,/Spent ৳250 · Lent ৳500/);
  q=A.plan(I({action:"query",query_kind:"list",period:"today",target_type:"expense"}),ctx(entriesOf(db),["aj ki khoroch"]));
  assert.doesNotMatch(q.text,/Rahim/);
  assert.match(A.plan(I({action:"query",query_kind:"balances"}),ctx([],["koto"])).text,/haven't added any accounts/);
});
test("validation: new drafts are checked again before the write",()=>{
  const ents=Object.entries(wallet()).map(([id,e])=>Object.assign({id},e));
  const t={type:"transfer",amount:100,date:TODAY,from:"bk",to:"bk",fee:0,warnings:[]};
  assert.ok(A.validateDraft(t,{entries:ents}).length,"same account");
  assert.deepEqual(A.validateDraft(Object.assign({},t,{to:"cash"}),{entries:ents}),[]);
  assert.ok(A.validateDraft(Object.assign({},t,{to:"gone"}),{entries:ents}).length);
  assert.ok(A.validateDraft(Object.assign({},t,{to:"cash",fee:-1}),{entries:ents}).length);
  assert.ok(A.validateDraft({type:"emi",amount:100,date:TODAY,name:"X",months:0,warnings:[]},{entries:ents}).length);
  assert.ok(A.validateDraft({type:"account",amount:-1,name:"X",kind:"cash",warnings:[]},{entries:ents}).length);
  assert.deepEqual(A.validateDraft({type:"account",amount:0,name:"X",kind:"cash",warnings:[]},{entries:ents}),[]);
  assert.ok(A.validateDraft({type:"edit",targetId:"gone",set:{amount:5},warnings:[]},{entries:ents}).length);
  assert.ok(A.validateDraft({type:"edit",targetId:"bk",set:{},warnings:[]},{entries:ents}).length);
  assert.ok(A.validateDraft({type:"delete",targetId:"gone",warnings:[]},{entries:ents}).length);
});
