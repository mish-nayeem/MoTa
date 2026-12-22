// Unit tests for the heads-ups said right after a save (an entry written twice, a day far above a usual one) and the
// day money runs out at this pace. All of it is worked out on the device.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");

const T="2026-12-22";
// 30 days of lunch at ৳300, and rent
function ledger(){
  const E=[];let n=0;const add=o=>E.push(Object.assign({id:"e"+(n++)},o));
  for(let i=1;i<=30;i++)add({type:"micro",date:"2026-11-"+String(i).padStart(2,"0"),amount:300,expr:"300",desc:"Lunch"});
  add({type:"macro",date:"2026-12-02",amount:12000,desc:"House rent"});
  return E;
}
const odd=(E,e,today)=>A.oddSpend(E.concat([e]),e,today||T);

test("written twice: the same kind, day, amount and words; not a different day, amount or thing",()=>{
  const E=ledger().concat([{id:"l",type:"micro",date:T,amount:250,expr:"250",desc:"Lunch at office"}]);
  assert.deepEqual(odd(E,{id:"n",type:"micro",date:T,amount:250,expr:"250",desc:"lunch"}),{kind:"twice",otherId:"l",text:"Entered twice? “lunch” ৳250 was already added today."});
  assert.equal(odd(E,{id:"n",type:"micro",date:"2026-12-21",amount:250,expr:"250",desc:"Lunch"}),null,"another day");
  assert.equal(odd(E,{id:"n",type:"micro",date:T,amount:260,expr:"260",desc:"Lunch"}),null,"another amount");
  assert.equal(odd(E,{id:"n",type:"micro",date:T,amount:250,expr:"250",desc:"Rickshaw"}),null,"another thing");
  assert.equal(odd(E,{id:"n",type:"macro",date:T,amount:250,desc:"Lunch"}),null,"another kind");
  const S=[{id:"s",type:"earning",date:"2026-12-01",amount:40000,desc:"Salary"}];
  assert.match(odd(S,{id:"n",type:"earning",date:"2026-12-01",amount:40000,desc:"Salary"}).text,/^Entered twice\? “Salary” ৳40,000 was already added on 1 Dec\.$/);
  assert.equal(odd(S,{id:"n",type:"earning",date:"2026-12-01",amount:40000,desc:"Bonus"}),null);
});

test("a day far above a usual one: 3 times the middle day of the last 90 days and ৳300 more, said once that day",()=>{
  const E=ledger();
  let r=odd(E,{id:"n",type:"micro",date:T,amount:950,expr:"950",desc:"Biriyani"});
  assert.equal(r.kind,"big");assert.equal(r.text,"Food today: ৳950, about 3 times a usual Food day (৳300).");
  assert.equal(odd(E,{id:"n",type:"micro",date:T,amount:800,expr:"800",desc:"Biriyani"}),null,"under 3 times");
  // already past it before this one: not said again
  const big=E.concat([{id:"b",type:"micro",date:T,amount:1000,expr:"1000",desc:"Biriyani"}]);
  assert.equal(odd(big,{id:"n",type:"micro",date:T,amount:200,expr:"200",desc:"Tea"}),null);
  // the other entries of the day count
  r=odd(E.concat([{id:"t",type:"micro",date:T,amount:600,expr:"600",desc:"Lunch"}]),{id:"n",type:"micro",date:T,amount:400,expr:"400",desc:"Dinner"});
  assert.equal(r.text,"Food today: ৳1,000, about 3 times a usual Food day (৳300).");
  assert.match(odd(E,{id:"n",type:"micro",date:"2026-12-20",amount:1500,expr:"1500",desc:"Pizza"}).text,/^Food on 20 Dec: ৳1,500, about 5 times/);
  // rent, bills and the like are big on their day by nature; too little history says nothing
  assert.equal(odd(E,{id:"n",type:"macro",date:T,amount:15000,desc:"House rent"}),null);
  assert.equal(odd(E.slice(0,5),{id:"n",type:"micro",date:T,amount:2000,expr:"2000",desc:"Biriyani"}),null,"fewer than 8 days of it");
  assert.equal(odd(E,{id:"n",type:"micro",date:T,amount:5000,expr:"5000",desc:"Something"}),null,"a kind not worked out");
});

test("money runs out: the day what's left goes below zero at this pace, with what a day keeps it going; none when the month ends fine",()=>{
  const M=[{id:"s",type:"earning",date:"2026-12-01",amount:30000,desc:"Salary"},{id:"r",type:"macro",date:"2026-12-02",amount:12000,desc:"Rent"}];
  for(let d=3;d<=15;d++)M.push({id:"m"+d,type:"micro",date:"2026-12-"+String(d).padStart(2,"0"),amount:1200,expr:"1200",desc:"Food"});
  let r=A.runOut({entries:M,today:"2026-12-15"});
  assert.deepEqual([r.date,r.now,r.leftP,r.paceP,r.dayP],["2026-12-18",false,240000,104000,15000]);
  assert.equal(r.text,"At this pace, money runs out around 18 Dec. Keep daily spending under ৳150 to make it to the end of the month.");
  // a repeat still to come counts on its day
  const rep=M.concat([{id:"w",type:"recurring",name:"Freelance",amount:5000,entryType:"earning",day:17,date:"2026-10-17",done:[]}]);
  r=A.runOut({entries:rep,today:"2026-12-15"});assert.equal(r.date,"2026-12-23","৳5,000 on the 17th puts it off 5 days");
  assert.equal(A.runOut({entries:M.slice(0,6),today:"2026-12-15"}),null,"a slow month lasts");
  assert.equal(A.runOut({entries:M.slice(1),today:"2026-12-15"}),null,"nothing earned: nothing to run out of");
  // already more spent than earned
  r=A.runOut({entries:M.concat([{id:"x",type:"macro",date:"2026-12-14",amount:5000,desc:"Phone"}]),today:"2026-12-15"});
  assert.equal(r.now,true);assert.match(r.text,/^This month you've already spent more than you earned\. Even with no more daily spending/);
  assert.equal(A.runOut({entries:M,today:"2026-12-31"}),null,"the last day: nothing left to run out");
});
