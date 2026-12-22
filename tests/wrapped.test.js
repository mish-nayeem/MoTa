// Unit tests for MoTa Wrapped: the numbers for a month's or a year's story, worked out on the device.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const W=require("../lib/wrapped.js");

const pad=n=>String(n).padStart(2,"0");
// a year: salary on the 1st, rent on the 2nd, tea every day to the 27th, biriyani every 3rd day, a laptop in March
function year(){
  const E=[];let n=0;const add=o=>E.push(Object.assign({id:"e"+(n++),createdAt:n},o));
  for(let m=1;m<=12;m++){const mm="2026-"+pad(m);
    add({type:"earning",date:mm+"-01",amount:40000,desc:"Salary"});
    add({type:"macro",date:mm+"-02",amount:12000,desc:"House rent"});
    for(let d=1;d<=27;d++){if(mm+"-"+pad(d)>"2026-12-22")break;add({type:"micro",date:mm+"-"+pad(d),amount:20,expr:"20",desc:d%2?"Cha":"চা"});
      if(d%3===0)add({type:"micro",date:mm+"-"+pad(d),amount:300,expr:"300",desc:"Biriyani"})}}
  add({type:"macro",date:"2026-03-14",amount:62000,desc:"New laptop"});
  add({type:"goal",name:"Eid",amount:20000,deposits:[{date:"2026-05-01",amount:5000},{date:"2025-12-20",amount:999}]});
  return E;
}

test("a year: in and out, the kind you chose, the little thing, the biggest spend, the best month",()=>{
  const w=W.wrapped(year(),"2026","2026-12-22");
  assert.equal(w.label,"2026");assert.equal(w.year,true);assert.equal(w.to,"2026-12-22");
  assert.equal(w.earnedP,48000000);
  // rent 12 × 12,000, the laptop, tea, biriyani: 22 tea days and 7 biriyani days in December, 27 and 9 in the rest
  const tea=27*11+22,biri=9*11+7;
  assert.equal(w.spentP,(12*12000+62000+tea*20+biri*300)*100);
  assert.equal(w.keptP,w.earnedP-w.spentP);assert.equal(w.keptPct,Math.round(w.keptP*100/w.earnedP));
  // rent is the most, but the kind you chose is Food
  assert.equal(w.cats[0].name,"Rent");assert.equal(w.topCat.name,"Food");
  assert.deepEqual({key:w.fun.key,n:w.fun.n,emoji:w.fun.emoji},{key:"tea",n:tea,emoji:"🍵"},"cha and চা are both tea");
  assert.deepEqual(w.biggest,{desc:"New laptop",p:6200000,date:"2026-03-14"});
  assert.equal(w.top.name,"Biriyani","what added up most leaves rent out");
  assert.equal(w.bestMonth.name,"January","whole months tie (the same days of tea), so the first; December isn't over, so it can't win");
  assert.equal(W.wrapped(year().filter(e=>!(e.date>="2026-12-02"&&e.type!=="earning")),"2026","2026-12-22").bestMonth.name,"January",
    "even when December, half spent, has kept the most");
  assert.equal(w.costMonth.name,"March");
  assert.equal(w.goalsP,500000,"only deposits in the year");
  assert.equal(w.months.length,12);
  assert.ok(w.enough);
  // a no-spend day is one after the first entry with nothing spent: the 28th to the month's end, every month
  assert.equal(w.noSpend,[1,2,3,4,5,6,7,8,9,10,11].reduce((t,m)=>t+new Date(Date.UTC(2026,m,0)).getUTCDate()-27,0));
});

test("a month: against the same days of the month before; a new user's first days aren't no-spend days",()=>{
  const E=year(),w=W.wrapped(E,"2026-12","2026-12-22");
  assert.equal(w.label,"December 2026");assert.equal(w.short,"December");assert.equal(w.days,22);
  assert.equal(w.prev.label,"November");
  // November 1-22: rent, 22 teas, 7 biriyani; December the same
  assert.equal(w.prev.spentP,(12000+22*20+7*300)*100);assert.equal(w.prev.pct,0);
  assert.equal(w.noSpend,0);assert.equal(w.bestMonth,undefined);
  const late=[{id:"a",type:"micro",date:"2026-12-15",amount:100,expr:"100",desc:"Tea"},{id:"b",type:"micro",date:"2026-12-18",amount:100,expr:"100",desc:"Tea"}];
  const v=W.wrapped(late,"2026-12","2026-12-22");
  assert.equal(v.tracked,8);assert.equal(v.noSpend,6,"from the 15th, not the 1st");
  assert.equal(v.fun,null,"two teas aren't enough for a month");assert.equal(v.enough,false);
  assert.equal(v.dow,null);
  // January looks back at December of the year before
  assert.equal(W.wrapped(E,"2027-01","2027-01-05").prev.label,"December");
});

test("accounts kept apart are left out; a wrapped with nothing in it",()=>{
  const E=year().concat([{id:"apart1",type:"account",kind:"bank",name:"Office"},{id:"x",type:"micro",date:"2026-06-06",amount:900000,expr:"900000",desc:"Office float",accountId:"apart1"}]);
  assert.equal(W.wrapped(E,"2026","2026-12-22").biggest.desc,"Office float");
  assert.equal(W.wrapped(E,"2026","2026-12-22",{apart:["apart1"]}).biggest.desc,"New laptop");
  const w=W.wrapped([],"2026-12","2026-12-22");
  assert.deepEqual([w.count,w.spentP,w.biggest,w.topCat,w.fun,w.tracked,w.enough],[0,0,null,null,null,0,false]);
});

test("which Wrapped Home offers: a month from its 25th to the 7th after, the year from 15 Dec to 15 Jan",()=>{
  assert.equal(W.offer("2026-11-24"),null);
  assert.equal(W.offer("2026-11-25"),"2026-11");
  assert.equal(W.offer("2026-12-07"),"2026-11");
  assert.equal(W.offer("2026-12-08"),null);
  assert.equal(W.offer("2026-12-15"),"2026");
  assert.equal(W.offer("2027-01-15"),"2026");
  assert.equal(W.offer("2027-01-16"),null);
  assert.equal(W.offer("2027-01-26"),"2027-01");
  assert.equal(W.offer("2027-03-03"),"2027-02");
});
