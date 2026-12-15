// Unit tests for the agent's bigger moves: several entries in one message, budgets, monthly repeats,
// changing or deleting many entries at once, and the questions it answers from the ledger.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");

const TODAY="2026-12-13"; // a Sunday
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const ctx=(entries,texts,extra)=>Object.assign({entries,today:TODAY,texts},extra||{});
const ACCTS=[{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:5000},{id:"cs",type:"account",kind:"cash",name:"Cash",opening:1000}];

/* fake Firestore with compat-style transactions: all writes in a transaction apply together or not at all */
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
const entriesOf=db=>[...db.docs].map(([id,d])=>Object.assign({id},d));
async function commit(draft,db,opId){
  const op=A.draftToOp(draft,{uid:"u1",opId:opId||A.newOperationId(),now:1});
  return{op,res:await A.commitOp(op,db)};
}

test("schema: a list of entries is checked line by line; a line needs only its action",()=>{
  const ok=A.validateIntent(A.blankIntent({action:"add_many",items:[{action:"add_expense",amount:120,description:"Bhat"}]}));
  assert.ok(ok.ok,JSON.stringify(ok.errors));
  assert.equal(ok.intent.items[0].account,null,"missing line fields become null");
  const bad=A.validateIntent(A.blankIntent({action:"add_many",items:[{action:"delete_entry"},{action:"add_expense",amount:"120",note:"x"}]}));
  assert.equal(bad.ok,false);
  assert.ok(bad.errors.some(e=>/items\[0\]\.action/.test(e)));
  assert.ok(bad.errors.some(e=>/items\[1\]\.amount must be a number/.test(e)));
  assert.ok(bad.errors.some(e=>/unexpected field items\[1\]\.note/.test(e)));
  assert.equal(A.validateIntent(A.blankIntent({action:"add_many",items:Array.from({length:21},()=>({action:"add_expense"}))})).ok,false,"at most 20 lines");
  assert.equal(A.validateIntent(A.blankIntent({action:"add_many",items:[]})).intent.items,null,"an empty list is no list");
  const sch=A.INTENT_JSON_SCHEMA.properties.items;
  assert.deepEqual(sch.type,["array","null"]);assert.deepEqual(sch.items.required,["action"]);assert.equal(sch.items.additionalProperties,false);
});

test("several at once: one preview, account moves added up, every line saved in one write",async()=>{
  const text=["aj bhat 120 bKash theke, rickshaw 40 cash e, Rahim ke 1000 dhar dilam bKash theke"];
  const r=A.plan(I({action:"add_many",date:"today",items:[
    {action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro",account:"bKash"},
    {action:"add_expense",amount:40,description:"Rickshaw",expense_kind:"micro",account:"cash"},
    {action:"add_loan_given",amount:1000,person:"Rahim",account:"bKash"}]}),ctx(ACCTS,text));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const d=r.draft,rows=Object.fromEntries(A.describeDraft(d).filter(([k])=>k));
  assert.equal(d.type,"batch");assert.equal(d.items.length,3);
  assert.equal(rows.Type,"3 entries");assert.equal(rows.Date,TODAY);
  assert.equal(rows.bKash,"৳5,000 → ৳3,880");assert.equal(rows.Cash,"৳1,000 → ৳960");
  assert.equal(rows.Total,"Spent ৳160 · Lent ৳1,000");
  const db=dbOf(ACCTS),opId="ag_"+"a".repeat(24);
  const{op,res}=await commit(d,db,opId);
  assert.equal(res.status,"saved");
  assert.equal(op.steps.length,3);assert.equal(op.steps[0].id,opId,"the first line keeps the operation id");
  for(const s of op.steps){assert.match(s.id,/^ag_[0-9a-f]{24}$/);assert.equal(s.data.operationId,s.id,"each line's id is its own operation id")}
  const saved=entriesOf(db).filter(e=>e.source==="ai_agent");
  assert.deepEqual(saved.map(e=>e.type).sort(),["loanOut","micro","micro"]);
  assert.equal(A.doneText(d),"Saved ✓ 3 entries: Spent ৳160 · Lent ৳1,000.");
  assert.equal((await A.commitOp(A.draftToOp(d,{uid:"u1",opId,now:2}),db)).status,"duplicate","a retry saves nothing twice");
});

test("several at once: a line's amount must be in the message; questions are asked per line",()=>{
  let r=A.plan(I({action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro"},
    {action:"add_expense",amount:999,description:"Cha",expense_kind:"micro"}]}),ctx([],["aj bhat 120, cha"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"amount");
  assert.equal(r.question,"Cha — How much was it? (কত টাকা?)","an amount the user didn't write is never shown");
  assert.equal(r.extras.askItem,1);

  const intent=I({action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Bhat"},{action:"add_expense",amount:40,description:"Rickshaw",expense_kind:"micro"}]});
  r=A.plan(intent,ctx([],["aj bhat 120, rickshaw 40"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"expense_kind");assert.equal(r.extras.askItem,0);
  assert.match(r.question,/^Bhat ৳120 — Is this a micro/);
  // the chip answers that line only
  const next=JSON.parse(JSON.stringify(intent));next.items[0].expense_kind="macro";
  r=A.plan(next,ctx([],["aj bhat 120, rickshaw 40"],{itemExtras:r.extras.itemExtras}));
  assert.equal(r.kind,"preview");assert.deepEqual(r.draft.items.map(x=>x.type),["macro","micro"]);

  // one line is just a normal preview
  r=A.plan(I({action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro"}]}),ctx([],["aj bhat 120"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"micro");

  // a line that can't be done is left out with a note, the rest still go
  r=A.plan(I({action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro"},
    {action:"add_expense",amount:50,description:"Cha",expense_kind:"micro"},{action:"add_transfer",amount:500,account:"bKash",to_account:"cash"}]}),ctx([],["aj bhat 120, cha 50, bKash theke 500 cash out"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.items.length,2);
  assert.match(r.draft.warnings.join(" "),/Left out — Transfer ৳500: A transfer moves money between two of your accounts/);
});

test("several at once: two repayments on one loan can't pay back more than is open",async()=>{
  const loan={id:"l1",type:"loanOut",party:"Rahim",amount:1000,date:"2026-12-01",settled:false,repayments:[]};
  const db=dbOf([loan]);
  const r=A.plan(I({action:"add_many",date:"today",items:[{action:"loan_repayment",amount:600,person:"Rahim",loan_direction:"given"},
    {action:"loan_repayment",amount:500,person:"Rahim",loan_direction:"given"}]}),ctx(entriesOf(db),["aj Rahim 600 ferot dilo, pore aro 500"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  await assert.rejects(A.commitOp(A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:1}),db),/Only ৳400 is still open/);
  assert.equal(db.docs.get("l1").repayments.length,0,"nothing was saved");
});

test("budget: set, shown on an expense's preview, raised, and asked about",async()=>{
  const db=dbOf([{id:"e1",type:"micro",date:"2026-12-05",amount:2800,desc:"Lunch",expr:"2800"}]);
  assert.equal(A.budgetName("khoroch"),"All spending");assert.equal(A.budgetName("food"),"Food");assert.equal(A.budgetName("Foodpanda"),"Foodpanda");
  let r=A.plan(I({action:"set_budget",amount:3000}),ctx(entriesOf(db),["mash e 3000 budget"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"category");assert.ok(r.choices.some(c=>c.value==="Food"));
  r=A.plan(I({action:"set_budget",category:"food",amount:3000}),ctx(entriesOf(db),["food e mash e 3000 budget"]));
  assert.equal(r.kind,"preview");
  let rows=Object.fromEntries(A.describeDraft(r.draft));
  assert.equal(rows["Budget for"],"Food");assert.equal(rows["Spent so far"],"৳2,800 in December 2026 (93%)");
  assert.match(rows.Counts,/sounds like food/);
  await commit(r.draft,db);
  const b=entriesOf(db).find(e=>e.type==="budget");
  assert.deepEqual([b.name,b.amount,b.source],["Food",3000,"ai_agent"]);

  r=A.plan(I({action:"add_expense",amount:250,description:"Dinner",expense_kind:"micro",date:"today"}),ctx(entriesOf(db),["aj dinner 250"]));
  rows=Object.fromEntries(A.describeDraft(r.draft));
  assert.equal(rows.Budget,"Food: ৳3,050 of ৳3,000 this month (102%)");
  assert.match(r.draft.warnings.join(" "),/goes over your Food budget by ৳50/);
  r=A.plan(I({action:"add_expense",amount:250,description:"Rickshaw",expense_kind:"micro",date:"today"}),ctx(entriesOf(db),["aj rickshaw 250"]));
  assert.equal(r.draft.budgets.length,0,"rickshaw isn't food");

  r=A.plan(I({action:"set_budget",category:"Food",amount:5000}),ctx(entriesOf(db),["food budget 5000 koro"]));
  assert.equal(Object.fromEntries(A.describeDraft(r.draft))["Each month"],"৳3,000 → ৳5,000");
  const{op}=await commit(r.draft,db);
  assert.equal(op.steps[0].do,"update");assert.equal(entriesOf(db).filter(e=>e.type==="budget").length,1);assert.equal(db.docs.get(b.id).amount,5000);

  const q=A.runQuery(I({action:"query",query_kind:"budget"}),{entries:entriesOf(db),today:TODAY});
  assert.match(q.text,/Food: ৳2,800 of ৳5,000 \(56%\) · ৳2,200 left, about ৳115 a day for the 19 days left/);
  r=A.plan(I({action:"delete_entry",target_type:"budget",target_text:"food"}),ctx(entriesOf(db),["food budget ta muche dao"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.label,"Food budget · ৳5,000 a month");
});

test("monthly repeat: set up, due on Home, added once with a tap, or counted when added by hand",async()=>{
  const db=dbOf(ACCTS);
  let r=A.plan(I({action:"add_recurring",description:"House rent",amount:8000,recurring_type:"expense",expense_kind:"macro",day:1,account:"bKash"}),ctx(entriesOf(db),["basa bhara 8000 bKash theke"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"day","a day the user didn't say is asked");
  r=A.plan(I({action:"add_recurring",description:"House rent",amount:8000,recurring_type:"expense",expense_kind:"macro",day:1,account:"bKash"}),ctx(entriesOf(db),["proti mash er 1 tarikh e basa bhara 8000 bKash theke"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const rows=Object.fromEntries(A.describeDraft(r.draft));
  assert.equal(rows.Repeats,"Every month on the 1st");assert.equal(rows.First,"2027-01-01","the 1st has passed this month, so it starts next month");
  assert.equal(rows["Paid from"],"bKash");assert.equal(rows["Saves as"],"Macro expense");
  await commit(r.draft,db);
  const rec=entriesOf(db).find(e=>e.type==="recurring");
  assert.deepEqual([rec.name,rec.amount,rec.entryType,rec.day,rec.date,rec.accountId],["House rent",8000,"macro",1,"2027-01-01","bk"]);
  assert.equal(A.recurringDue(entriesOf(db),TODAY).length,0,"not due before it starts");

  const jan="2027-01-02";
  let due=A.recurringDue(entriesOf(db),jan);
  assert.equal(due.length,1);assert.equal(due[0].date,"2027-01-01");
  const x=A.recurringDraft(rec,due[0].month,{entries:entriesOf(db),today:jan});
  assert.equal(x.kind,"preview");assert.equal(x.opId,due[0].id);
  assert.equal(Object.fromEntries(A.describeDraft(x.draft))["Paid from"],"bKash · ৳5,000 → −৳3,000");
  assert.equal((await commit(x.draft,db,x.opId)).res.status,"saved");
  assert.equal(db.docs.get(x.opId).type,"macro");assert.deepEqual(db.docs.get(rec.id).done,["2027-01"]);
  assert.equal((await commit(x.draft,db,x.opId)).res.status,"duplicate","a second tap adds nothing");
  assert.equal(A.recurringDue(entriesOf(db),jan).length,0);

  // skipped: the month is marked without adding anything
  const feb=A.recurringDue(entriesOf(db),"2027-02-03")[0];
  await A.commitOp(A.skipOp(rec,feb.month),db);
  assert.deepEqual(db.docs.get(rec.id).done,["2027-01","2027-02"]);
  assert.equal(A.recurringDue(entriesOf(db),"2027-02-03").length,0);

  // added by hand: it counts as that month's rent
  r=A.plan(I({action:"add_expense",amount:8000,description:"Basa bhara",expense_kind:"macro",date:"today"}),ctx(entriesOf(db),["aj basa bhara 8000"],{today:"2027-03-02"}));
  assert.equal(Object.fromEntries(A.describeDraft(r.draft)).Repeats,"Counts as House rent for March 2027");
  await commit(r.draft,db);
  assert.deepEqual(db.docs.get(rec.id).done,["2027-01","2027-02","2027-03"]);

  const up=A.runQuery(I({action:"query",query_kind:"upcoming"}),{entries:entriesOf(db),today:"2027-03-20"});
  assert.match(up.text,/1 Apr · House rent ৳8,000/);
  r=A.plan(I({action:"edit_entry",target_type:"recurring",target_text:"rent",amount:9000,day:5}),ctx(entriesOf(db),["basa bhara 9000 hobe, 5 tarikh e"]));
  assert.equal(r.kind,"preview");assert.deepEqual(r.draft.set,{amount:9000,day:5});
});

test("many at once: yesterday's micro expenses become macro; fees and other days stay",async()=>{
  const y="2026-12-12";
  const list=[...ACCTS,
    {id:"m1",type:"micro",date:y,amount:120,desc:"Lunch",expr:"120",accountId:"bk",createdAt:5},
    {id:"m2",type:"micro",date:y,amount:40,desc:"Rickshaw",expr:"40"},
    {id:"m3",type:"macro",date:y,amount:900,desc:"Wi-Fi"},
    {id:"m4",type:"micro",date:TODAY,amount:60,desc:"Cha",expr:"60"},
    {id:"t1",type:"transfer",date:y,amount:2000,from:"bk",to:"cs"},
    {id:"t1_fee",type:"micro",date:y,amount:37,desc:"Transaction fee",expr:"37",accountId:"bk",transferId:"t1"}];
  const db=dbOf(list);
  let r=A.plan(I({action:"bulk_edit",target_type:"expense",expense_kind:"macro"}),ctx(entriesOf(db),["sob micro ke macro koro"]));
  assert.equal(r.kind,"answer");assert.match(r.text,/won't change everything/,"a change needs a filter");
  r=A.plan(I({action:"bulk_edit",target_type:"expense",target_date:"yesterday",expense_kind:"macro"}),ctx(entriesOf(db),["gotokal er sob micro ke macro koro"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const d=r.draft,rows=A.describeDraft(d);
  assert.equal(d.count,2);assert.deepEqual(rows[0],["Type","Change 2 expenses"]);assert.deepEqual(rows[1],["Which",y]);
  assert.ok(rows.some(([k,v])=>k==="Kind"&&v==="Micro → Macro (2)"));
  assert.match(d.warnings.join(" "),/1 transfer fee is left as it is/);
  const opId=A.newOperationId(),{res}=await commit(d,db,opId);
  assert.equal(res.status,"saved");
  const now=entriesOf(db);
  assert.ok(!db.docs.has("m1")&&!db.docs.has("m2"),"the old entries are gone");
  const lunch=now.find(e=>e.desc==="Lunch");
  assert.equal(lunch.type,"macro");assert.equal(lunch.amount,120);assert.equal(lunch.date,y);assert.equal(lunch.accountId,"bk");assert.equal(lunch.createdAt,5);
  assert.equal(lunch.expr,undefined);assert.equal(lunch.operationId,lunch.id);assert.equal(lunch.source,"ai_agent");
  assert.equal(db.docs.get("m4").type,"micro");assert.equal(db.docs.get("t1_fee").type,"micro");
  assert.equal((await A.commitOp(A.draftToOp(d,{uid:"u1",opId,now:1}),db)).status,"duplicate");
  assert.equal(A.doneText(d),"Changed ✓ 2 expenses.");
});

test("many at once: move to an account, copy into a project, delete a period with undo data",async()=>{
  const p={id:"p1",type:"project",name:"Cox trip",date:"2026-12-01",members:[{name:"Nayeem"},{name:"Noman"}],items:[{cat:"Transportation",label:"Uber",amount:300,paidBy:"Noman"}]};
  const list=[...ACCTS,p,
    {id:"u1",type:"micro",date:"2026-12-02",amount:300,desc:"Uber",expr:"300"},
    {id:"u2",type:"micro",date:"2026-12-03",amount:450,desc:"Uber to hotel",expr:"450"},
    {id:"u3",type:"micro",date:"2026-11-20",amount:200,desc:"Uber",expr:"200"},
    {id:"l1",type:"micro",date:"2026-12-03",amount:150,desc:"Lunch",expr:"150"}];
  const db=dbOf(list),text=["ei mash er sob Uber Cox trip e dao"];
  let r=A.plan(I({action:"bulk_edit",target_type:"expense",target_text:"uber",period:"this_month",project:"Cox trip"}),ctx(entriesOf(db),text));
  assert.equal(r.kind,"ask");assert.equal(r.field,"category");
  r=A.plan(I({action:"bulk_edit",target_type:"expense",target_text:"uber",period:"this_month",project:"Cox trip",category:"transportation"}),ctx(entriesOf(db),text));
  assert.equal(r.kind,"ask");assert.equal(r.field,"paid_by");assert.deepEqual(r.choices.map(c=>c.value),["Nayeem","Noman"]);
  r=A.plan(I({action:"bulk_edit",target_type:"expense",target_text:"uber",period:"this_month",project:"Cox trip",category:"transportation",paid_by:"nayeem"}),ctx(entriesOf(db),text));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.equal(r.draft.count,1,"the Uber 300 already in the project is skipped");
  assert.match(r.draft.warnings.join(" "),/1 is already in Cox trip/);
  assert.ok(A.describeDraft(r.draft).some(([k,v])=>k==="Project"&&v==="Copied into Cox trip as Transportation, paid by Nayeem (1)"));
  await commit(r.draft,db);
  const items=db.docs.get("p1").items;
  assert.equal(items.length,2);assert.deepEqual([items[1].cat,items[1].label,items[1].amount,items[1].paidBy],["Transportation","Uber to hotel",450,"Nayeem"]);
  assert.ok(db.docs.has("u2"),"the expense itself stays");

  r=A.plan(I({action:"bulk_edit",target_type:"expense",period:"this_month",account:"bKash"}),ctx(entriesOf(db),["ei mash er sob khoroch bKash theke"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.count,3);
  await commit(r.draft,db);
  assert.deepEqual(["u1","u2","l1"].map(id=>db.docs.get(id).accountId),["bk","bk","bk"]);assert.equal(db.docs.get("u3").accountId,undefined);

  r=A.plan(I({action:"bulk_delete",target_type:"expense",target_text:"uber"}),ctx(entriesOf(db),["sob uber delete koro"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.count,3);assert.equal(r.draft.entries.length,3,"kept for undo");
  assert.deepEqual(A.describeDraft(r.draft)[0],["Type","Delete 3 expenses"]);
  await commit(r.draft,db);
  assert.ok(!db.docs.has("u1")&&!db.docs.has("u2")&&!db.docs.has("u3")&&db.docs.has("l1"));

  // a delete can be big: 450 in one go is saved in parts of 200; more than 5000 is too many
  const many=Array.from({length:450},(_,i)=>({id:"x"+i,type:"micro",date:TODAY,amount:10,desc:"Tea",expr:"10"})),mdb=dbOf(many);
  r=A.plan(I({action:"bulk_delete",target_type:"expense",period:"today"}),ctx(entriesOf(mdb),["ajker sob delete"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.count,450);
  const big=A.draftToOp(r.draft,{uid:"u",opId:"op1",now:1});assert.equal(big.chunk,200);
  await commit(r.draft,mdb);assert.equal(mdb.docs.size,0);
  r=A.plan(I({action:"bulk_delete",target_type:"expense",period:"all"}),ctx(Array.from({length:5001},(_,i)=>({id:"y"+i,type:"micro",date:TODAY,amount:10,desc:"Tea",expr:"10"})),["sob khoroch delete"]));
  assert.equal(r.kind,"answer");assert.match(r.text,/up to 5000 at once/);
});

test("one entry: a micro expense can become macro (saved again under a new id)",async()=>{
  const db=dbOf([{id:"m1",type:"micro",date:"2026-12-12",amount:250,desc:"Lunch",expr:"250"}]);
  const r=A.plan(I({action:"edit_entry",target_type:"expense",target_text:"lunch",expense_kind:"macro"}),ctx(entriesOf(db),["lunch ta macro hobe"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.ok(A.describeDraft(r.draft).some(([k,v])=>k==="Kind"&&v==="Micro expense → Macro expense"));
  const{op}=await commit(r.draft,db);
  assert.ok(!db.docs.has("m1"));const n=db.docs.get(op.docId);
  assert.deepEqual([n.type,n.amount,n.desc,n.date],["macro",250,"Lunch","2026-12-12"]);
});

test("questions: where the money went, compared with last month, and a word search",()=>{
  const e=[
    {id:"a",type:"micro",date:"2026-12-02",amount:300,desc:"Lunch"},{id:"b",type:"micro",date:"2026-12-03",amount:120,desc:"Rickshaw"},
    {id:"c",type:"macro",date:"2026-12-01",amount:12000,desc:"House rent"},{id:"d",type:"micro",date:"2026-12-04",amount:250,desc:"Foodpanda"},
    {id:"f",type:"micro",date:"2026-12-05",amount:150,desc:"Lunch"},{id:"g",type:"micro",date:"2026-12-06",amount:200,desc:"Lunch"},
    {id:"h",type:"micro",date:"2026-11-05",amount:900,desc:"Foodpanda"},{id:"i",type:"macro",date:"2026-11-01",amount:12000,desc:"House rent"},
    {id:"j",type:"earning",date:"2026-12-01",amount:40000,desc:"Salary"},{id:"k",type:"earning",date:"2026-11-01",amount:40000,desc:"Salary"},
    {id:"l",type:"micro",date:"2026-09-30",amount:500,desc:"Foodpanda"}];
  const q=o=>A.runQuery(I(Object.assign({action:"query"},o)),{entries:e,today:TODAY});
  let t=q({query_kind:"top_spending"}).text;
  assert.match(t,/^Spent ৳13,020 this month \(micro ৳1,020, macro ৳12,000\)/);
  assert.match(t,/• Rent: ৳12,000 \(92%\)\n• Food: ৳900 \(7%\)\n• Transport: ৳120 \(1%\)/);
  assert.match(t,/Most often: Lunch, 3 times, ৳650 in all\./);
  t=q({query_kind:"compare",period:"this_month"}).text;
  assert.match(t,/^This month so far \(1 Dec–13 Dec\) vs the same days last month \(1 Nov–13 Nov\):/);
  assert.match(t,/Spent ৳13,020 vs ৳12,900 \(▲ 1%\)/);
  assert.match(t,/Biggest changes:\n• Transport: ৳120 vs ৳0 \(▲ ৳120\)/);
  assert.doesNotMatch(t,/• Food/,"Foodpanda counts as food, so food is the same both months");
  assert.match(t,/All of November 2026: spent ৳12,900, earned ৳40,000\./);
  t=q({query_kind:"list",target_type:"expense",target_text:"foodpanda",period:"last_3_months"}).text;
  assert.match(t,/Spent ৳1,150$/,"since 1 October: the September one isn't counted");
  assert.match(q({query_kind:"list",target_text:"foodpanda"}).text,/Spent ৳1,650$/,"no period means all of them");
  assert.equal(A.spendCat({desc:"Basa bhara"}),"Rent");assert.equal(A.spendCat({desc:"Mobile recharge"}),"Bills");assert.equal(A.spendCat({desc:"Gift"}),"Other");
});

test("possessive day words count as saying the day (ajker, gotokaler, porshur)",()=>{
  const t="2026-12-14";
  assert.equal(A.resolveDate("today",["ajker sob khoroch delete koro"],t),t);
  assert.equal(A.resolveDate("today",["aajker bill"],t),t);
  assert.equal(A.resolveDate("yesterday",["gotokaler sob micro"],t),"2026-12-13");
  assert.equal(A.resolveDate("day_before_yesterday",["porshur khoroch"],t),"2026-12-12");
  assert.equal(A.resolveDate("today",["ajkal dam beshi"],t),null,"ajkal (these days) is not today");
});

test("a budget for all spending can be named in two words (total khoroch, মোট খরচ)",()=>{
  for(const n of["All spending","all","total khoroch","sob khoroch","মোট খরচ","total expenses"])assert.equal(A.budgetName(n),"All spending",n);
  assert.equal(A.budgetName("Foodpanda"),"Foodpanda");assert.equal(A.budgetName("food"),"Food");
});

test("delete everything, or all of one kind: only when the user says all or picks it; shown first, kept for undo, saved in parts",async()=>{
  const p={id:"p1",type:"project",name:"Cox trip",date:"2026-12-01",members:[{name:"Nayeem"},{name:"Noman"}],
    items:[{cat:"Food",label:"Lunch",amount:800,paidBy:"Noman"},{cat:"Transportation",label:"Uber",amount:300,paidBy:"Noman"},{cat:"Food",label:"Dinner",amount:900,paidBy:"Nayeem"}]};
  const list=[...ACCTS,p,{id:"u1",type:"micro",date:"2026-12-12",amount:300,desc:"Uber",expr:"300",accountId:"bk"},{id:"u2",type:"macro",date:"2026-11-02",amount:8000,desc:"Rent"},
    {id:"e1",type:"earning",date:"2026-12-01",amount:45000,desc:"Salary"},{id:"l1",type:"loanOut",date:"2026-12-03",amount:2000,party:"Rahim",repayments:[{amount:500,date:"2026-12-10"}]},
    {id:"l2",type:"loanIn",date:"2026-10-03",amount:1000,party:"Karim"},{id:"b1",type:"budget",name:"Food",amount:3000},
    {id:"r1",type:"recurring",name:"Wi-Fi",amount:1000,entryType:"macro",day:5,date:"2026-12-05",done:[]},{id:"m1",type:"emi",name:"Phone",amount:2000,months:6,date:"2026-11-01"}];
  let db=dbOf(list);
  // a project's costs: some of them, by a word; the others stay in the project
  let r=A.plan(I({action:"bulk_delete",target_type:"project_cost",project:"cox",target_text:"food",period:"all"}),ctx(entriesOf(db),["Cox trip er sob food cost delete koro"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  assert.deepEqual(A.describeDraft(r.draft),[["Type","Delete 2 project costs"],["Which","“food”"],["Entries","Cox trip · Lunch · ৳800"],["","Cox trip · Dinner · ৳900"],["Total","৳1,700"]]);
  assert.deepEqual(r.draft.ops.map(o=>o.idx),[2,0],"the last one first");
  await commit(r.draft,db);
  assert.deepEqual(db.docs.get("p1").items.map(i=>i.label),["Uber"]);
  // all of one kind, said with "sob": loans with their repayments; the rest stays
  r=A.plan(I({action:"bulk_delete",target_type:"loan",period:"all"}),ctx(entriesOf(db),["sob loan delete koro"]));
  assert.equal(r.kind,"preview");assert.equal(r.draft.all,true);
  assert.deepEqual(A.describeDraft(r.draft)[0],["Type","Delete all 2 loans"]);assert.match(r.draft.warnings.join(" "),/1 repayment goes with them\. Undo shows for a few seconds after/);
  await commit(r.draft,db);assert.ok(!db.docs.has("l1")&&!db.docs.has("l2")&&db.docs.has("u1"));
  // accounts: what used them stays; budgets, repeats and EMIs have no money total
  r=A.plan(I({action:"bulk_delete",target_type:"account",period:"all"}),ctx(entriesOf(db),["amar sob account muche dao"]));
  assert.match(r.draft.warnings.join(" "),/1 entry used them; they stay, without an account\./);assert.ok(!A.describeDraft(r.draft).some(([k])=>k==="Total"));
  r=A.plan(I({action:"bulk_delete",target_type:"recurring",period:"all"}),ctx(entriesOf(db),["sob repeat bondho kore delete koro"]));
  assert.deepEqual(A.describeDraft(r.draft)[0],["Type","Delete all 1 monthly repeat"]);
  // without "all", it asks which: all of them, this month or today
  r=A.plan(I({action:"bulk_delete",target_type:"expense"}),ctx(entriesOf(db),["khoroch gula delete koro"]));
  assert.equal(r.kind,"ask");assert.equal(r.field,"scope");assert.deepEqual(r.choices.map(c=>c.label),["All 2 expenses","This month","Today"]);
  r=A.plan(I({action:"bulk_delete",target_type:"expense"}),ctx(entriesOf(db),["khoroch gula delete koro"],{scope:"this_month"}));
  assert.equal(r.kind,"preview");assert.equal(r.draft.count,1);assert.equal(r.draft.all,false);
  // everything: the model's "all", said in Bangla
  const n=db.docs.size;
  r=A.plan(I({action:"bulk_delete",target_type:"all",period:"all"}),ctx(entriesOf(db),["যত ডাটা আছে সবগুলো ডিলিট করে দাও"]));
  assert.equal(r.kind,"preview",JSON.stringify(r));
  const rows=A.describeDraft(r.draft);
  assert.deepEqual(rows.slice(0,3),[["Type","Delete everything: "+n+" entries"],["Which","Everything"],["What","Earnings 1 · ৳45,000"]]);
  for(const w of["Expenses 2 · ৳8,300","Projects and mess months 1","Accounts 2","EMIs 1","Budgets 1","Monthly repeats 1"])assert.ok(rows.some(([,v])=>v===w),w);
  assert.match(r.draft.warnings.join(" "),/Everything saved in MoTa goes: entries, accounts, projects, EMIs, budgets and repeats\. Your settings on this phone stay\./);
  assert.equal(r.draft.entries.length,n,"kept for undo");assert.equal(A.doneText(r.draft),"Deleted ✓ everything: "+n+" entries.");
  // asked as one delete, or without "all": the same, after a question
  assert.equal(A.plan(I({action:"delete_entry",target_type:"all"}),ctx(entriesOf(db),["sob data delete koro"])).kind,"preview");
  r=A.plan(I({action:"bulk_delete",target_type:"all"}),ctx(entriesOf(db),["data delete koro"]));
  assert.equal(r.kind,"ask");assert.equal(r.choices[0].label,"Everything ("+n+" entries)");assert.equal(r.choices[0].value,"all");
  r=A.plan(I({action:"bulk_delete",target_type:"all"}),ctx(entriesOf(db),["data delete koro"],{scope:"all"}));
  assert.equal(r.kind,"preview");
  await commit(r.draft,db);assert.equal(db.docs.size,0,"all gone");
  // a kind isn't named: Everything is one of the choices; nothing saved: nothing to ask
  r=A.plan(I({action:"bulk_delete"}),ctx(list,["delete koro"]));assert.equal(r.choices.at(-1).label,"Everything");
  assert.match(A.plan(I({action:"bulk_delete",target_type:"all"}),ctx([],["data delete koro"])).text,/nothing saved yet/);
  // one entry can't be "all": it asks which kind
  assert.equal(A.plan(I({action:"edit_entry",target_type:"all",amount:5}),ctx(list,["sob 5 taka koro"])).field,"target_type");
});
