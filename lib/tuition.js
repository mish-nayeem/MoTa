/* MoTa Tuition: the classes and fees of the students someone teaches. Pure functions shared by the screens
   (lib/tuition-ui.js, browser global MoTaTuition) and the tests (Node).
   A student is one entry: {type:"student", name, amount: the monthly fee, date: the first day, days: [0-6, Sunday is 0],
   classes: the dates taught, was: [{until:"2026-11", amount}] (what the fee used to be), skip: months without a fee,
   till: the last day, once it's over, rounds: [{from, per}] when the fee comes after a number of classes,
   slots: [{d, t: "17:00", m: minutes}] the time of a class day, once: [{on, t, m}] or [{on, off:true}] for one day that's different
   from the week, place: where they live, ways: how far that is from the others (lib/tuition-plan.js)}. A fee that's paid is an ordinary earning that names the student and the month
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
const nextDay=d=>new Date(Date.parse(d+"T00:00:00Z")+864e5).toISOString().slice(0,10);
const going=(s,today)=>!s.till||s.till>=today;
const teaches=(s,d)=>(!s.date||d>=s.date)&&(!s.till||d<=s.till);
/* the class that's planned on a day, or null. What was said for that one day goes before the week's: another time, or no class.
   d: a date, or a weekday (0-6) for the week as it usually is. t is "" when the day is fixed and the time isn't */
const lenOf=s=>{const l=(s.slots||[]).concat(s.once||[]).filter(x=>x.m);return l.length?l[l.length-1].m:60};
function planOn(s,d){
  const wd=typeof d==="number"?d:weekday(d);if(typeof d!=="number"){if(!teaches(s,d))return null;
    const o=(s.once||[]).find(x=>x.on===d);if(o)return o.off?null:{t:o.t||"",m:o.m||lenOf(s),once:true}}
  if(!(s.days||[]).includes(wd))return null;const k=(s.slots||[]).find(x=>x.d===wd);return{t:k&&k.t||"",m:k&&k.m||lenOf(s),once:false};
}

// what the fee was in a month: a new fee doesn't change the months before it
function feeP(s,m){for(const w of (s.was||[]).slice().sort((a,b)=>a.until<b.until?-1:1))if(m<=w.until)return P(w);return P(s)}
// the fee changed: the months before `from` keep the old one
function newFee(s,amount,from){
  const was=(s.was||[]).filter(w=>w.until<from),before=addMonth(from,-1);
  if(P(s)!==P({amount})&&monthOf(s.date)<from&&!was.some(w=>w.until===before))was.push({until:before,amount:s.amount});
  return{amount,was};
}
const feesOf=(s,entries)=>(entries||[]).filter(e=>e&&e.type==="earning"&&e.studentId===s.id);

/* The fee after a number of classes instead of every month. rounds: [{from, per}]: how many classes make one fee, from that
   day on ("" is from the first day); per 0 is every month again. The classes are counted in order, whatever month they're in:
   each `per` of them is a round, and its fee is due as soon as it's full. */
const plans=s=>(s.rounds||[]).filter(Boolean).sort((a,b)=>a.from<b.from?-1:1);
const perOn=(s,d)=>plans(s).reduce((n,r)=>r.from<=d?r.per:n,0),perIn=(s,m)=>perOn(s,m+"-31");   // 0: every month
const lastPer=s=>{const l=plans(s);return l.length?l[l.length-1].per:0};
/* the rounds, oldest first; the one that's still being counted is last, and has no `full`. What was paid fills them in order,
   so a fee paid early is there when its round is done, and a class that's taken off again moves nothing.
   state: "paid", "part", "due" or "open" */
function rounds(s,entries,today){
  const out=[];let r={classes:[]};
  for(const d of (s.classes||[]).slice().sort()){
    const per=perOn(s,d);if(!per){r={classes:[]};continue}
    r.classes.push(d);r.per=per;if(r.classes.length>=per){r.full=true;out.push(r);r={classes:[]}}
  }
  // nothing in the next one yet: another number that starts tomorrow is its number already
  const last=plans(s).pop(),per=!r.classes.length&&last&&last.per&&last.from<=nextDay(today)?last.per:perOn(s,today);if(per){r.per=per;out.push(r)}
  const fees=feesOf(s,entries).filter(e=>perIn(s,e.forMonth)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));let i=0,has=fees.length?P(fees[0]):0;
  out.forEach((x,k)=>{
    x.n=k+1;x.from=x.classes[0]||"";x.to=x.classes[x.classes.length-1]||"";x.m=x.full?monthOf(x.to):monthOf(today);x.feeP=feeP(s,x.m);x.gotP=0;x.paidOn="";x.taught=x.classes.length;
    while(x.gotP<x.feeP&&i<fees.length){const t=Math.min(has,x.feeP-x.gotP);x.gotP+=t;has-=t;x.paidOn=fees[i].date||"";if(!has)has=++i<fees.length?P(fees[i]):0}
    x.leftP=x.feeP-x.gotP;x.state=!x.full?"open":!x.leftP?"paid":x.gotP?"part":"due";
  });
  return out;
}
/* another number of classes from now on: the rounds that are done keep theirs. from: the day it counts from, when the fee was
   every month until now. per 0: every month again, from this month, or the next one if a round ended in this */
function setPer(s,per,from,today){
  const was=lastPer(s);if(per===was)return s.rounds||[];
  const l=rounds(s,[],today),done=l.filter(x=>x.full).pop(),open=l.find(x=>!x.full),last=plans(s).pop();let cut=from||"";
  if(!per){const m=monthOf(today);cut=(done&&monthOf(done.to)>=m?addMonth(m,1):m)+"-01"}
  else if(was)cut=!done||done.to<last.from?last.from:open&&open.from||nextDay(done.to);
  const out=plans(s).filter(r=>(r.from||s.date||"")<cut).concat({from:cut,per});
  while(out.length&&!out[0].per)out.shift();
  return out;
}
// where the count starts when it's turned on for someone who's been taught for a while: after the last month that's paid, this month at the latest
function countFrom(s,entries,today){
  const m=feesOf(s,entries).map(e=>e.forMonth||"").sort().pop();if(!m)return s.date||today;
  const n=addMonth(m,1),now=monthOf(today);return(n<now?n:now)+"-01";
}

/* one month of one student. state: "paid", "part", "due", "free" (no fee that month), "count" (the fee comes after a number of
   classes: what's here is of the rounds that ended in this month) or "" (not taught then) */
function month(s,m,entries,today){
  const n=daysIn(m),took=new Set(s.classes||[]),days=[];
  for(let i=1;i<=n;i++){const d=m+"-"+pad(i),on=teaches(s,d);days.push({d,n:i,plan:!!planOn(s,d),took:took.has(d),later:d>today,on})}
  const from=monthOf(s.date),to=s.till?monthOf(s.till):"9999-12",taught=days.filter(x=>x.took).length,plan=days.filter(x=>x.plan).length;
  const list=feesOf(s,entries).filter(e=>e.forMonth===m),gotP=list.reduce((t,e)=>t+P(e),0),free=(s.skip||[]).includes(m),inside=m>=from&&m<=to;
  if(perIn(s,m)){const left=rounds(s,entries,today).reduce((t,x)=>t+(x.full&&x.m===m?x.leftP:0),0);return{m,days,taught,plan,feeP:gotP+left,gotP,leftP:left,paidOn:"",state:inside||taught?"count":""}}
  const full=inside&&!free?feeP(s,m):0,leftP=Math.max(0,full-gotP);
  return{m,days,taught,plan,feeP:full,gotP,leftP,paidOn:list.map(e=>e.date||"").sort().pop()||"",state:!inside?"":free?"free":!leftP?"paid":gotP?"part":"due"};
}
// the months before this one that still aren't paid in full, oldest first
function late(s,entries,today){
  const out=[],now=monthOf(today);
  for(let m=monthOf(s.date)||now;m<now&&out.length<60;m=addMonth(m,1)){const x=month(s,m,entries,today);if(x.leftP&&x.state!=="count")out.push(x)}
  return out.concat(rounds(s,entries,today).filter(x=>x.full&&x.leftP&&x.m<now));
}
// what can be asked for now: the late ones, and a round that was finished this month
const owed=(s,entries,today)=>late(s,entries,today).concat(rounds(s,entries,today).filter(x=>x.full&&x.leftP&&x.m===monthOf(today)));
/* everyone together: this month's fees, what's late, and who has a class today */
function summary(students,entries,today){
  const m=monthOf(today),rows=students.map(s=>({s,now:month(s,m,entries,today),late:late(s,entries,today),owed:owed(s,entries,today),round:rounds(s,entries,today).find(x=>!x.full)||null,going:going(s,today)}));
  rows.forEach(r=>{r.lateP=r.late.reduce((t,x)=>t+x.leftP,0);r.owedP=r.owed.reduce((t,x)=>t+x.leftP,0);r.day=r.now.days[+today.slice(8,10)-1]});
  rows.sort((a,b)=>b.going-a.going||b.owedP-a.owedP||String(a.s.name).localeCompare(String(b.s.name)));
  const all=f=>rows.reduce((t,r)=>t+f(r),0);
  return{m,rows,open:rows.filter(r=>r.going||r.lateP||r.now.leftP),over:rows.filter(r=>!r.going&&!r.lateP&&!r.now.leftP),
    today:rows.filter(r=>r.going&&(r.day.plan||r.day.took)),
    // nobody knows their days beforehand: any day can be one
    any:rows.filter(r=>r.going&&r.round&&!r.day.took&&!(r.s.days||[]).length),due:rows.filter(r=>r.owed.some(x=>x.full)),feeP:all(r=>r.now.feeP),gotP:all(r=>r.now.gotP),leftP:all(r=>r.now.leftP),lateP:all(r=>r.lateP)};
}
// a class on that day, or not after all
function toggle(s,d){const l=new Set(s.classes||[]);if(!l.delete(d))l.add(d);return[...l].sort()}

const dayWord=(d,today)=>+d.slice(8)+" "+MONTH[+d.slice(5,7)-1]+(today&&d.slice(0,4)!==today.slice(0,4)?" "+d.slice(0,4):"");
/* the message for a fee that's late: the loan reminder's tone, for a guardian */
function remind(s,months,today){
  const tk=core.fmtTk,done=months.filter(x=>x.full);
  if(done.length){
    const left=months.reduce((t,x)=>t+x.leftP,0),got=months.reduce((t,x)=>t+x.gotP,0),n=done.reduce((t,x)=>t+x.taught,0),older=months.filter(x=>!x.full);
    return "Assalamu alaikum. "+s.name+" er "+n+" ta class shesh hoyeche, "+dayWord(done[0].from,today)+" theke "+dayWord(done[done.length-1].to,today)+" porjonto."
      +(older.length?" "+older.map(x=>monthName(x.m,today)).join(", ")+" er fee o baki.":"")+" Tuition fee "+(got?"er "+tk(got)+" peyechi, baki "+tk(left)+".":tk(left)+" ekhono baki ache.")+" Shubidha moto diye dile khub upokar hoy. Dhonnobad!";
  }
  const left=months.reduce((t,x)=>t+x.leftP,0),names=months.map(x=>monthName(x.m,today)),got=months.reduce((t,x)=>t+x.gotP,0);
  const which=names.length>1?names.slice(0,-1).join(", ")+" ar "+names[names.length-1]:names[0],one=months.length===1&&months[0].taught;
  return "Assalamu alaikum. "+s.name+" er "+which+" masher tuition fee "+(got?"er "+tk(got)+" peyechi, baki "+tk(left)+".":tk(left)+" ekhono baki ache.")
    +(one?" "+which+" e "+one+" ta class hoyeche.":"")+" Shubidha moto diye dile khub upokar hoy. Dhonnobad!";
}
return{WEEK,DAY,MONTH,weekday,nextDay,lenOf,planOn,monthOf,monthName,addMonth,dayWord,daysText,going,feeP,newFee,feesOf,perIn,lastPer,rounds,setPer,countFrom,month,late,owed,summary,toggle,remind};
});
