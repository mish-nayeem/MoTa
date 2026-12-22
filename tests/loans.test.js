// Unit tests for "Count loans in Left" (a switch on the Loan page): the money that moved through loans in a month,
// and the agent's answers about Left following the switch. Worked out on the device.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");

const TODAY="2026-12-14";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const ctx=(entries,extra)=>Object.assign({entries,today:TODAY,texts:[]},extra||{});
const ON={loansInTotal:true};
const E=[
  {id:"e1",type:"earning",amount:40000,date:"2026-12-01",desc:"Salary"},
  {id:"m1",type:"micro",amount:1000,date:"2026-12-02",desc:"Bazar"},
  // taken in December, part paid back in December
  {id:"li",type:"loanIn",amount:5000,date:"2026-12-03",party:"Nibir",repayments:[{amount:1000,date:"2026-12-10"}]},
  // given in December, part paid back to you in December
  {id:"lo",type:"loanOut",amount:2000,date:"2026-12-04",party:"Rahim",repayments:[{amount:500,date:"2026-12-12"}]},
  // given in November, paid back to you in December: November loses it, December gets it back
  {id:"lo2",type:"loanOut",amount:3000,date:"2026-11-05",party:"Karim",repayments:[{amount:1500,date:"2026-12-06"}]},
  // ticked "Returned in full" with no repayment written down: there's no date for the money coming back
  {id:"lo3",type:"loanOut",amount:700,date:"2026-12-08",party:"Sumi",settled:true},
  {id:"pr",type:"project",name:"Trip",date:"2026-12-01",items:[{amount:900}]}
];

test("loanFlow: loans and their paybacks by their own dates",()=>{
  const d=A.loanFlow(E,"2026-12");
  assert.deepEqual([d.takenP,d.givenP,d.backInP,d.backOutP],[500000,270000,200000,100000]);
  assert.deepEqual([d.inP,d.outP,d.netP],[700000,370000,330000]);
  assert.equal(A.loanFlow(E,"2026-11").netP,-300000);
  assert.equal(A.loanFlow(E,"2026-10").netP,0);
  // a date range works the same way
  assert.equal(A.loanFlow(E,x=>x>="2026-12-01"&&x<="2026-12-05").netP,500000-200000);
  // nothing there, or broken rows, count as nothing
  assert.equal(A.loanFlow([],"2026-12").netP,0);
  assert.equal(A.loanFlow([null,{type:"loanIn"},{type:"loanOut",amount:100,repayments:[null,{amount:5}]}],"2026-12").netP,0);
});

test("monthTotals: loans move Left only when asked; Earned and Spent stay the same",()=>{
  const off=A.monthTotals(E,"2026-12"),on=A.monthTotals(E,"2026-12",true);
  assert.equal(off.leftP,3900000);assert.equal(off.loanP,0);
  assert.equal(on.leftP,4230000);assert.equal(on.loanP,330000);
  assert.equal(on.earnP,off.earnP);assert.equal(on.spentP,off.spentP);
});

test("agent: money left, the month report and the forecast follow the switch",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"money_left",period:"this_month"}),ctx(E));
  assert.match(r.text,/^Money left this month: ৳39,000/);assert.doesNotMatch(r.text,/Loans/);assert.match(r.basis,/Loans and project costs aren't included/);
  r=A.runQuery(I({action:"query",query_kind:"money_left",period:"this_month"}),ctx(E,ON));
  assert.match(r.text,/^Money left this month: ৳42,300/);assert.match(r.text,/· Loans \+৳3,300/);assert.match(r.basis,/Count loans in Left is on/);

  r=A.runQuery(I({action:"query",query_kind:"month_report"}),ctx(E,ON));
  assert.match(r.text,/Earned ৳40,000 · Spent ৳1,000 \(micro ৳1,000, macro ৳0\) · Loans \+৳3,300 · Left ৳42,300/);
  // what you kept of your earnings doesn't count borrowed money
  assert.match(r.text,/You kept 9[78]% of what you earned\./);
  assert.match(r.text,/Loans: lent ৳2,700, borrowed ৳5,000, got back ৳2,000, paid back ৳1,000 \(counted in Left, not in Spent or Earned\)\./);
  r=A.runQuery(I({action:"query",query_kind:"month_report"}),ctx(E));
  assert.match(r.text,/\) · Left ৳39,000/);assert.match(r.text,/\(not counted in Spent or Earned\)\./);

  r=A.runQuery(I({action:"query",query_kind:"forecast"}),ctx(E,ON));
  assert.match(r.text,/So far: earned ৳40,000, spent ৳1,000 \(micro ৳1,000, macro ৳0\), loans \+৳3,300, left ৳42,300\./);
  assert.match(r.text,/loans \+৳3,300, so about ৳[\d,]+ left\./);
  r=A.runQuery(I({action:"query",query_kind:"forecast"}),ctx(E));
  assert.match(r.text,/macro ৳0\), left ৳39,000\./);
});

test("agent: what counts says how loans count, either way",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"how_counted",target_type:"loan"}),ctx(E));
  assert.match(r.text,/money paid back on it, doesn't change Earned, Spent or Left/);
  assert.match(r.text,/To count them in Left, turn on “Count loans in Left” on the Loan page\./);
  assert.match(r.text,/December 2026 so far: earned ৳40,000, spent ৳1,000, left ৳39,000\./);
  r=A.runQuery(I({action:"query",query_kind:"how_counted",target_type:"loan"}),ctx(E,ON));
  assert.match(r.text,/Loans count in Left \(your setting on the Loan page\): a loan you take, and money paid back to you, adds to Left/);
  assert.match(r.text,/December 2026 so far: earned ৳40,000, spent ৳1,000, loans \+৳3,300, left ৳42,300\./);
  // everything: the loan rule is the switch's one
  r=A.runQuery(I({action:"query",query_kind:"how_counted"}),ctx(E,ON));
  assert.match(r.text,/Loans count in Left/);assert.doesNotMatch(r.text,/doesn't change Earned, Spent or Left/);
});
