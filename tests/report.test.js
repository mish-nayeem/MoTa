// Unit tests for a month in one look, "can I afford it?", the last time something happened, and adding an entry again.
// Everything is worked out on the device from the user's own entries.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const P=require("../agent/prompt.js");

const T="2026-12-15";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const E=[
  {id:"cs",type:"account",kind:"cash",name:"Cash",opening:3000},
  {id:"bk",type:"account",kind:"mfs",name:"bKash",opening:20000},
  {id:"e1",type:"earning",amount:40000,date:"2026-12-01",desc:"Salary",party:"Acme",accountId:"bk"},
  {id:"e0",type:"earning",amount:40000,date:"2026-11-01",desc:"Salary",party:"Acme",accountId:"bk"},
  {id:"M1",type:"macro",amount:12000,date:"2026-12-03",desc:"House rent",accountId:"bk"},
  {id:"M0",type:"macro",amount:12000,date:"2026-11-03",desc:"House rent",accountId:"bk"},
  {id:"f9",type:"micro",amount:3000,date:"2026-09-10",desc:"Lunch"},{id:"f10",type:"micro",amount:3000,date:"2026-10-10",desc:"Lunch"},
  {id:"f11",type:"micro",amount:300,date:"2026-11-12",desc:"Lunch",createdAt:2},{id:"f11b",type:"micro",amount:2700,date:"2026-11-20",desc:"Dinner"},
  {id:"b10",type:"micro",amount:1100,date:"2026-11-25",desc:"Bazar",createdAt:3},
  {id:"b2",type:"micro",amount:900,date:"2026-12-02",desc:"Bazar",accountId:"cs",createdAt:4},
  {id:"b3",type:"micro",amount:1200,date:"2026-12-10",desc:"Bazar",accountId:"cs",createdAt:5},
  {id:"fp",type:"micro",amount:8000,date:"2026-12-12",desc:"Foodpanda party",createdAt:6},
  {id:"lu",type:"micro",amount:250,date:"2026-12-14",desc:"Lunch",accountId:"bk",createdAt:9},
  {id:"l1",type:"loanOut",amount:3000,date:"2026-11-02",party:"Rahim",repayments:[{amount:1000,date:"2026-12-05"}]},
  {id:"l2",type:"loanIn",amount:5000,date:"2026-12-08",party:"Karim",returnDate:"2026-12-28"},
  {id:"sb",type:"budget",name:"Shopping",amount:3000},
  {id:"r1",type:"recurring",name:"Wi-Fi",amount:1200,day:20,entryType:"macro",date:"2026-01-01"}
];
const ctx=(t,x)=>Object.assign({entries:E,today:T,texts:[t]},x||{});
const q=(o,t,x)=>A.plan(I(Object.assign({action:"query"},o)),ctx(t,x));
const rp=(o,t,x)=>A.plan(I(Object.assign({action:"repeat_entry"},o)),ctx(t,x));

test("schema and prompt: the new questions and the new action",()=>{
  for(const k of["month_report","can_afford","last_time"])assert.ok(A.QUERY_KINDS.includes(k));
  assert.ok(A.ACTIONS.includes("repeat_entry"));
  const sp=P.systemPrompt(T);for(const w of["month_report","can_afford","last_time","repeat_entry"])assert.match(sp,new RegExp(w));
  for(const[u,j]of P.EXAMPLES){const v=A.validateIntent(A.blankIntent(JSON.parse(j)));assert.ok(v.ok,u+": "+JSON.stringify(v.errors))}
});

test("month report: so far this month, with what's higher than usual; last month; an empty or future month",()=>{
  let r=q({query_kind:"month_report",period:"this_month"},"ei mash er report dao");
  const L=r.text.split("\n");
  assert.equal(L[0],"December 2026, so far (15 of 31 days):");
  assert.equal(L[1],"Earned ৳40,000 · Spent ৳22,350 (micro ৳10,350, macro ৳12,000) · Left ৳17,650");
  assert.equal(L[2],"You kept 44% of what you earned.");
  assert.match(r.text,/Spending vs November \(first 15 days\): ▲ \d+% \(৳12,300\)\./);
  assert.match(r.text,/Biggest: 3 Dec · House rent · ৳12,000\./);
  // daily food: about ৳3,000 a month before, so about ৳1,500 by the 15th; ৳8,250 now
  assert.match(r.text,/Higher than usual: Food ৳8,250 \(usually about ৳1,500 by now\)/);
  assert.doesNotMatch(r.text,/Rent ৳12,000 \(usually/);   // rent comes once, so it isn't compared part way through
  assert.match(r.text,/Days with no spending: 10 of 15\./);
  assert.match(r.text,/Budgets: Shopping ৳0 of ৳3,000\./);
  assert.match(r.text,/Loans: borrowed ৳5,000, got back ৳1,000 \(not counted in Spent or Earned\)\./);
  r=q({query_kind:"month_report",period:"last_month"},"last month kemon gelo?");
  assert.match(r.text,/^November 2026:\nEarned ৳40,000 · Spent ৳16,100 \(micro ৳4,100, macro ৳12,000\) · Left ৳23,900/);
  assert.match(r.text,/You kept 60% of what you earned\./);assert.match(r.text,/Loans: lent ৳3,000/);
  assert.doesNotMatch(r.text,/so far|heading/);
  assert.match(q({query_kind:"month_report",period:"custom",period_from:"2026-06-01",period_to:"2026-06-30"},"june er report").text,/^There's nothing in June 2026 yet/);
  assert.match(q({query_kind:"month_report",period:"custom",period_from:"2027-02-01",period_to:"2027-02-28"},"feb 2027 er report").text,/hasn't started yet/);
});

test("can I afford it: yes; over a budget; short for what's due; not enough; the price must be written",()=>{
  let r=q({query_kind:"can_afford",amount:5000,description:"jacket",category:"Shopping"},"5000 takar jacket kinle ki hobe?");
  const L=r.text.split("\n");
  assert.equal(L[0],"Jacket for ৳5,000 now:");
  assert.match(r.text,/• Your accounts: ৳\S+ now \(cards not counted\); after paying, /);
  assert.match(r.text,/• Due in the next 30 days: ৳6,200 \(Wi-Fi ৳1,200 on 20 Dec, You return Karim's loan ৳5,000 on 28 Dec\)\./);
  assert.match(r.text,/• Shopping budget: ৳3,000 left this month; this goes over it by ৳2,000\./);
  assert.match(L.at(-1),/^Yes, you can afford it\. .* It goes over your Shopping budget by ৳2,000\.$/);
  assert.match(r.basis,/Nothing was saved\./);
  // what you have is enough, but not with what's due
  const lean=E.filter(e=>e.id!=="e1"&&e.id!=="e0");
  r=A.plan(I({action:"query",query_kind:"can_afford",amount:3000}),{entries:lean,today:T,texts:["3000 khoroch korte pari?"]});
  assert.match(r.text.split("\n").at(-1),/^(You can pay for it now, but then you'd be ৳[\d,]+ short for what's due in the next 30 days\.|Not right now: )/);
  r=q({query_kind:"can_afford",amount:900000,description:"car"},"900000 er gari kinte pari?");
  assert.match(r.text.split("\n").at(-1),/^Not right now: your accounts have ৳[\d,]+, less than ৳9,00,000\.$/);
  assert.match(q({query_kind:"can_afford",amount:7000},"jacket kinle ki hobe?").text,/^How much is it\?/);
  // no accounts, no entries: nothing to go on
  r=A.plan(I({action:"query",query_kind:"can_afford",amount:500}),{entries:[],today:T,texts:["500 khoroch korte pari?"]});
  assert.match(r.text,/I can't tell yet/);
});

test("last time: the newest, the ones before, how often and the next; a person, one way; nothing found",()=>{
  let r=q({query_kind:"last_time",target_text:"bazar",target_type:"expense"},"last kobe bazar korsilam?");
  assert.equal(r.text,"Last time: 10 Dec · Bazar · ৳1,200 (5 days ago).\nBefore that: 2 Dec ৳900, 25 Nov ৳1,100.\nIn the last 90 days: 3 times, ৳3,200 in all.\nThat's about every 8 days, so the next one is likely around 18 Dec.");
  // "Rahim ke ... dilam": money that went to Rahim, not what he paid back
  r=q({query_kind:"last_time",person:"Rahim",loan_direction:"given"},"Rahim ke last kobe taka dilam?");
  assert.match(r.text,/^Last time: 2 Nov · Loan to Rahim · ৳3,000 \(43 days ago\)\.$/);
  r=q({query_kind:"last_time",person:"Rahim",loan_direction:"taken"},"Rahim last kobe taka dilo?");
  assert.match(r.text,/^Last time: 5 Dec · Rahim paid you back · ৳1,000 \(10 days ago\)\./);
  assert.match(q({query_kind:"last_time",target_text:"salary",target_type:"earning"},"shesh kobe salary aslo?").text,/^Last time: 1 Dec · Salary · ৳40,000 \(14 days ago\)\./);
  assert.match(q({query_kind:"last_time",target_text:"gym"},"last kobe gym fee dilam?").text,/^I can't find any “gym”/);
  assert.match(q({query_kind:"last_time"},"last kobe?").text,/^The last time of what\?/);
});

test("the same again: yesterday's lunch today, from the same account; the newest of the same; which one; a new amount",()=>{
  let r=rp({target_type:"expense",target_text:"lunch",target_date:"yesterday",date:"today"},"gotokal er lunch ta aj abar add koro");
  assert.equal(r.kind,"preview");
  const d=r.draft;assert.deepEqual([d.type,d.amount,d.date,d.desc,d.accountId],["micro",25000,T,"Lunch","bk"]);
  assert.equal(d.warnings[0],"A copy of 14 Dec · Lunch · ৳250.");
  // saved like any expense the agent adds
  const op=A.draftToOp(d,{uid:"u",opId:A.newOperationId(),now:1});assert.match(JSON.stringify(op),/"source":"ai_agent"/);
  // "same ta abar": the last one saved
  r=rp({},"same ta abar dao");assert.equal(r.draft.desc,"Lunch");assert.equal(r.draft.date,T);
  // bazar three times: the newest, with the new amount
  r=rp({target_text:"bazar",amount:1500,date:"today"},"last bazar er moto aj o bazar 1500");
  assert.deepEqual([r.draft.amount,r.draft.accountId],[150000,"cs"]);
  assert.equal(r.draft.warnings[0],"A copy of 10 Dec · Bazar · ৳1,200, with the new amount.");
  // an amount nobody wrote is not used: the old amount stays
  r=rp({target_text:"bazar",amount:9999,date:"today"},"aj abar bazar ta add koro");assert.equal(r.draft.amount,120000);
  // different things match: asks, then the one picked is copied
  r=rp({target_text:"l"},"oita abar add koro");
  assert.equal(r.kind,"ask");assert.equal(r.field,"target");assert.match(r.question,/^Which one should I add again\?/);
  r=rp({target_text:"l"},"oita abar add koro",{targetKey:"fp"});assert.equal(r.draft.desc,"Foodpanda party");
  // copying it onto its own day says so
  r=rp({target_text:"lunch",target_date:"yesterday",date:"yesterday"},"gotokal er lunch gotokal e abar");
  assert.match(r.draft.warnings.join(" "),/That one is on the same day, so you'd have it twice on 14 Dec\./);
  assert.match(rp({target_text:"gym"},"gym ta abar").text,/^I can't find “gym” to add again/);
  assert.match(A.plan(I({action:"repeat_entry"}),{entries:[],today:T,texts:["abar dao"]}).text,/^There's nothing to add again yet/);
});
