/* MoTa Tuition: the classes and fees of the students someone teaches. Pure functions shared by the screens
   (lib/tuition-ui.js, browser global MoTaTuition) and the tests (Node).
   A student is one entry: {type:"student", name, amount: the monthly fee, date: the first day, days: [0-6, Sunday is 0],
   classes: the dates taught, was: [{until:"2026-11", amount}] (what the fee used to be), skip: months without a fee,
   till: the last day, once it's over}. A fee that's paid is an ordinary earning that names the student and the month
   (studentId, forMonth), so it's counted once, and deleting the earning makes the month unpaid again. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"));else root.MoTaTuition=factory(root.MoTaAgent)})(this,function(core){
"use strict";
const P=core.entryPoisha,WEEK=[6,0,1,2,3,4,5];   // a week starts on Saturday here
const DAY=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const MONTH=["January","February","March","April","May","June","July","August","September","October","November","December"];
const pad=n=>String(n).padStart(2,"0"),monthOf=d=>String(d||"").slice(0,7);
const monthName=(m,today)=>MONTH[+m.slice(5,7)-1]+(today&&m.slice(0,4)!==today.slice(0,4)?" "+m.slice(0,4):"");
const addMonth=(m,n)=>{const k=+m.slice(0,4)*12+ +m.slice(5,7)-1+n;return Math.floor(k/12)+"-"+pad(k%12+1)};
const daysIn=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate(),weekday=d=>new Date(d+"T00:00:00Z").getUTCDay();
const daysText=s=>WEEK.filter(d=>(s.days||[]).includes(d)).map(d=>DAY[d]).join(", ");
const going=(s,today)=>!s.till||s.till>=today;
const teaches=(s,d)=>(!s.date||d>=s.date)&&(!s.till||d<=s.till);

// what the fee was in a month: a new fee doesn't change the months before it
function feeP(s,m){for(const w of (s.was||[]).slice().sort((a,b)=>a.until<b.until?-1:1))if(m<=w.until)return P(w);return P(s)}
// the fee changed: the months before `from` keep the old one
function newFee(s,amount,from){
  const was=(s.was||[]).filter(w=>w.until<from),before=addMonth(from,-1);
  if(P(s)!==P({amount})&&monthOf(s.date)<from&&!was.some(w=>w.until===before))was.push({until:before,amount:s.amount});
  return{amount,was};
}
const feesOf=(s,entries)=>(entries||[]).filter(e=>e&&e.type==="earning"&&e.studentId===s.id);

/* one month of one student. state: "paid", "part", "due", "free" (no fee that month) or "" (not taught then) */
function month(s,m,entries,today){
  const n=daysIn(m),took=new Set(s.classes||[]),days=[];
  for(let i=1;i<=n;i++){const d=m+"-"+pad(i),on=teaches(s,d);days.push({d,n:i,plan:on&&(s.days||[]).includes(weekday(d)),took:took.has(d),later:d>today,on})}
  const from=monthOf(s.date),to=s.till?monthOf(s.till):"9999-12",taught=days.filter(x=>x.took).length,plan=days.filter(x=>x.plan).length;
  const list=feesOf(s,entries).filter(e=>e.forMonth===m),gotP=list.reduce((t,e)=>t+P(e),0),free=(s.skip||[]).includes(m),inside=m>=from&&m<=to,full=inside&&!free?feeP(s,m):0,leftP=Math.max(0,full-gotP);
  return{m,days,taught,plan,feeP:full,gotP,leftP,paidOn:list.map(e=>e.date||"").sort().pop()||"",state:!inside?"":free?"free":!leftP?"paid":gotP?"part":"due"};
}
// the months before this one that still aren't paid in full, oldest first
function late(s,entries,today){
  const out=[],now=monthOf(today);
  for(let m=monthOf(s.date)||now;m<now&&out.length<60;m=addMonth(m,1)){const x=month(s,m,entries,today);if(x.leftP)out.push(x)}
  return out;
}
/* everyone together: this month's fees, what's late, and who has a class today */
function summary(students,entries,today){
  const m=monthOf(today),rows=students.map(s=>({s,now:month(s,m,entries,today),late:late(s,entries,today),going:going(s,today)}));
  rows.forEach(r=>{r.lateP=r.late.reduce((t,x)=>t+x.leftP,0);r.day=r.now.days[+today.slice(8,10)-1]});
  rows.sort((a,b)=>b.going-a.going||b.lateP-a.lateP||String(a.s.name).localeCompare(String(b.s.name)));
  const all=f=>rows.reduce((t,r)=>t+f(r),0);
  return{m,rows,open:rows.filter(r=>r.going||r.lateP||r.now.leftP),over:rows.filter(r=>!r.going&&!r.lateP&&!r.now.leftP),
    today:rows.filter(r=>r.going&&(r.day.plan||r.day.took)),feeP:all(r=>r.now.feeP),gotP:all(r=>r.now.gotP),leftP:all(r=>r.now.leftP),lateP:all(r=>r.lateP)};
}
// a class on that day, or not after all
function toggle(s,d){const l=new Set(s.classes||[]);if(!l.delete(d))l.add(d);return[...l].sort()}

/* the message for a fee that's late: the loan reminder's tone, for a guardian */
function remind(s,months,today){
  const tk=core.fmtTk,left=months.reduce((t,x)=>t+x.leftP,0),names=months.map(x=>monthName(x.m,today)),got=months.reduce((t,x)=>t+x.gotP,0);
  const which=names.length>1?names.slice(0,-1).join(", ")+" ar "+names[names.length-1]:names[0],one=months.length===1&&months[0].taught;
  return "Assalamu alaikum. "+s.name+" er "+which+" masher tuition fee "+(got?"er "+tk(got)+" peyechi, baki "+tk(left)+".":tk(left)+" ekhono baki ache.")
    +(one?" "+which+" e "+one+" ta class hoyeche.":"")+" Shubidha moto diye dile khub upokar hoy. Dhonnobad!";
}
return{WEEK,DAY,MONTH,monthOf,monthName,addMonth,daysText,going,feeP,newFee,feesOf,month,late,summary,toggle,remind};
});
