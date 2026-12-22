// savings goals: progress, what's left, a month's share to reach the date; goals survive a backup
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const B=require("../lib/backup.js");

const T="2026-12-22";
test("a goal's progress: saved, left, percent, done",()=>{
  const g={id:"g1",type:"goal",name:"New laptop",amount:80000,date:"",deposits:[{date:"2026-11-02",amount:20000},{date:"2026-12-01",amount:16000.5}]};
  const s=A.goalStatus(g,T);
  assert.deepEqual([s.targetP,s.savedP,s.leftP,s.pct,s.done],[8000000,3600050,4399950,45,false]);
  assert.equal(s.monthsLeft,null);assert.equal(s.perMonthP,null,"no date, no monthly share");
  assert.equal(A.goalStatus(Object.assign({},g,{deposits:[]}),T).pct,0);
  assert.equal(A.goalStatus({amount:100,deposits:[{amount:99.99}]},T).pct,99,"it shows 100% only when it's reached");
  const full=A.goalStatus(Object.assign({},g,{deposits:[{date:T,amount:90000}]}),T);
  assert.deepEqual([full.pct,full.leftP,full.done],[100,0,true],"more than the goal counts as reached");
});
test("with a date: the months from this one to the goal's, and a month's share; a passed date is late",()=>{
  const g={amount:70000,date:"2027-06-30",deposits:[{date:"2026-12-01",amount:7000}]};
  const s=A.goalStatus(g,T);
  assert.equal(s.monthsLeft,7,"December to June, both counted");
  assert.equal(s.perMonthP,900000,"৳63,000 left over 7 months is ৳9,000 a month");
  const thisMonth=A.goalStatus(Object.assign({},g,{date:"2026-12-31"}),T);
  assert.deepEqual([thisMonth.monthsLeft,thisMonth.perMonthP],[1,6300000],"due this month: all of what's left");
  const late=A.goalStatus(Object.assign({},g,{date:"2026-12-01"}),T);
  assert.deepEqual([late.late,late.monthsLeft,late.perMonthP],[true,0,null]);
  assert.equal(A.goalStatus(Object.assign({},g,{deposits:[{amount:70000}],date:"2026-01-01"}),T).late,false,"a reached goal is never late");
});
test("a goal and its deposits go into a backup and come back",()=>{
  const g={id:"goal1",type:"goal",createdAt:1,name:"Eid",amount:15000,date:"2027-03-20",deposits:[{date:"2026-12-05",amount:2000}]};
  const file=B.makeBackup([g],0);
  assert.deepEqual(file.entries[0],g);
  const back=B.parseBackup(JSON.stringify(file));
  assert.equal(back.ok,true);assert.deepEqual(back.entries,[g]);
  assert.equal(A.TYPE_LABEL.goal,"Savings goal");
});
test("a month's share is rounded up to whole taka",()=>{
  const s=A.goalStatus({amount:80000,date:"2027-06-30",deposits:[{amount:36000}]},T);
  assert.equal(s.perMonthP,628600,"৳44,000 over 7 months: ৳6,286 a month, not ৳6,285.72");
});
