"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const AC=require("../lib/accounts.js");

const T="2026-12-14";
const acct=(id,kind,o)=>Object.assign({id,type:"account",kind,name:id,opening:0},o);
const ents=()=>[
  acct("cash","cash",{opening:500}),
  acct("bk","mfs",{opening:3000}),
  acct("city","bank",{opening:50000}),
  acct("card","card",{opening:-2000,limit:100000,billDay:5,dueDay:25}),
  acct("fdr","savings",{opening:200000}),
  {id:"e1",type:"earning",amount:45000,date:"2026-12-01",accountId:"city"},
  {id:"x1",type:"micro",amount:120,date:"2026-12-02",accountId:"cash"},
  {id:"x2",type:"macro",amount:5000,date:"2026-12-03",accountId:"card"},
  {id:"l1",type:"loanOut",amount:1000,date:"2026-12-04",accountId:"bk"},
  {id:"l2",type:"loanIn",amount:700,date:"2026-12-04",accountId:"cash"},
  {id:"t1",type:"transfer",amount:2000,date:"2026-12-05",from:"bk",to:"cash"},
  {id:"t1_fee",type:"micro",amount:37,date:"2026-12-05",accountId:"bk",transferId:"t1"},
  {id:"t2",type:"transfer",amount:10000,date:"2026-12-06",from:"city",to:"card"},
  {id:"m1",type:"emi",name:"Phone",amount:5000,months:6,date:"2026-11-10",cardId:"card"},
  {id:"m2",type:"emi",name:"Fridge",amount:3000,months:3,date:"2027-01-01"},
  {id:"z",type:"micro",amount:99,date:"2026-12-01"}   // no account: touches nothing
];

test("addMonths and nextDay clamp to the month's last day",()=>{
  assert.equal(AC.addMonths("2026-01-31",1),"2026-02-28");
  assert.equal(AC.addMonths("2026-11-30",3),"2027-02-28");
  assert.equal(AC.addMonths("2026-12-15",-12),"2025-12-15");
  assert.equal(AC.nextDay(25,T),"2026-12-25");
  assert.equal(AC.nextDay(14,T),"2026-12-14");
  assert.equal(AC.nextDay(5,T),"2027-01-05");
  assert.equal(AC.nextDay(31,"2027-02-10"),"2027-02-28");
  assert.equal(AC.nextDay(0,T),"");
});

test("EMI: installments up to today are billed, the rest are left",()=>{
  const s=AC.emiStatus({amount:5000,months:6,date:"2026-11-10"},T);
  assert.deepEqual([s.paid,s.left,s.billedP,s.leftP,s.totalP],[2,4,1000000,2000000,3000000]);
  assert.equal(s.next,"2027-01-10");assert.equal(s.end,"2027-04-10");assert.equal(s.done,false);
  const later=AC.emiStatus({amount:3000,months:3,date:"2027-01-01"},T);
  assert.deepEqual([later.paid,later.left,later.next],[0,3,"2027-01-01"]);
  assert.equal(AC.emiStatus({amount:100,months:2,date:"2026-01-01"},T).done,true);
});

test("balances: in, out, transfers with fee, card due, available and net worth",()=>{
  const s=AC.summarize(ents(),T),b=Object.fromEntries(s.rows.map(r=>[r.id,r]));
  assert.equal(b.cash.balP,(500-120+700+2000)*100);
  assert.equal(b.bk.balP,(3000-1000-2000-37)*100);
  assert.equal(b.city.balP,(50000+45000-10000)*100);
  // card: opening due 2,000 + 5,000 spent + 2 EMI installments of 5,000 − 10,000 paid
  assert.equal(b.card.balP,(-2000-5000-10000+10000)*100);
  assert.equal(b.card.dueP,700000);
  assert.equal(b.card.emiLeftP,2000000);
  assert.equal(b.card.availP,(100000-7000-20000)*100);
  assert.equal(b.card.nextDue,"2026-12-25");assert.equal(b.card.daysToDue,11);assert.equal(b.card.nextBill,"2027-01-05");
  assert.equal(b.fdr.balP,20000000);
  assert.equal(s.spendP,b.cash.balP+b.bk.balP+b.city.balP);
  assert.equal(s.savingsP,20000000);assert.equal(s.cardP,-700000);
  assert.equal(s.emiLeftP,(20000+9000)*100);
  assert.equal(s.netP,s.spendP+s.savingsP-700000-2900000);
});

test("a transfer moves money but leaves the total unchanged (only the fee goes)",()=>{
  const base=[acct("a","mfs",{opening:5000}),acct("b","cash",{opening:0})];
  const before=AC.summarize(base,T);
  const after=AC.summarize(base.concat([{id:"t",type:"transfer",amount:2000,from:"a",to:"b",date:T},
    {id:"t_fee",type:"micro",amount:AC.feeFor(2000,1.85),accountId:"a",transferId:"t",date:T}]),T);
  assert.equal(AC.feeFor(2000,1.85),37);assert.equal(AC.feeFor(1001,1.5),15.02);assert.equal(AC.feeFor(500,0),0);
  assert.equal(after.spendP,before.spendP-3700);
  assert.deepEqual(after.rows.map(r=>r.balP),[(5000-2000-37)*100,200000]);
});

test("openingFor sets the balance you type; movements list newest first",()=>{
  const e=ents();
  const op=AC.openingFor("bk",123456,e,T);
  const e2=e.map(x=>x.id==="bk"?Object.assign({},x,{opening:op}):x);
  assert.equal(AC.summarize(e2,T).rows.find(r=>r.id==="bk").balP,123456);
  // a card: due now 4,000 → balance −4,000
  const oc=AC.openingFor("card",-400000,e,T);
  assert.equal(AC.summarize(e.map(x=>x.id==="card"?Object.assign({},x,{opening:oc}):x),T).rows.find(r=>r.id==="card").dueP,400000);
  const mv=AC.movements("card",e,T);
  assert.deepEqual(mv.map(m=>[m.date,m.p]),[["2026-12-10",-500000],["2026-12-06",1000000],["2026-12-03",-500000],["2026-11-10",-500000]]);
  assert.deepEqual(AC.movements("bk",e,T).map(m=>m.entry.id),["t1","t1_fee","l1"]);
});
