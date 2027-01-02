/* MoTa's nightly summary: today and this month in a few short lines, for a notification at night.
   Pure functions shared by the app (browser global MoTaSummary: the Preview button) and the job that sends it
   (notify/daily-summary.js, in Node). Amounts are worked out in integer poisha, like the rest of MoTa. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"));else root.MoTaSummary=factory(root.MoTaAgent)})(typeof self!=="undefined"?self:this,function(core){
"use strict";
const tk=p=>"৳"+(Math.round(p)/100).toLocaleString("en-IN");
const nextDay=d=>{const t=new Date(d+"T00:00:00Z");t.setUTCDate(t.getUTCDate()+1);return t.toISOString().slice(0,10)};
const daysIn=m=>{const[y,mo]=m.split("-").map(Number);return new Date(Date.UTC(y,mo,0)).getUTCDate()};

/* entries: everything in the account; today: "YYYY-MM-DD" on the phone's clock.
   opt.apart: account ids kept apart from the main total; opt.loansInLeft: "Count loans in Left" is on;
   opt.hideAmounts: no amounts at all (they would show on the lock screen). */
function daySummary(entries,today,opt){
  opt=opt||{};entries=(entries||[]).filter(Boolean);
  const main=core.mainOnly(entries,{entries,apart:opt.apart||[]}),m=today.slice(0,7),tomorrow=nextDay(today);
  const on=(types,f)=>main.filter(e=>types.includes(e.type)&&f(e.date||""));
  const spentP=core.sumPoisha(on(["micro","macro"],d=>d===today)),earnedP=core.sumPoisha(on(["earning"],d=>d===today));
  const added=on(["micro","macro","earning"],d=>d===today).length;
  const lf=opt.loansInLeft?core.loanFlow(entries,m):null;
  const leftP=core.sumPoisha(on(["earning"],d=>d.slice(0,7)===m))-core.sumPoisha(on(["micro","macro"],d=>d.slice(0,7)===m))+(lf?lf.netP:0);
  const after=daysIn(m)-+today.slice(8,10);   // days still to come this month, today done
  const budgets=entries.filter(e=>e.type==="budget").map(b=>core.budgetStatus(b,main,today)).filter(b=>b.limitP>0&&b.pct>=80).sort((a,b)=>b.pct-a.pct);
  const soon=core.upcomingList(entries,today,1).filter(u=>u.date<=tomorrow&&(u.date===tomorrow||u.overdue));
  // the user's own tasks: what was for today or before and isn't done, and what's for tomorrow. Names only, never on a phone that hides amounts
  const todo=entries.filter(e=>e.type==="task"&&e.state!=="done"&&e.date&&e.date<=tomorrow).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"99").localeCompare(b.time||"99")),undone=todo.filter(t=>t.date<=today),next=todo.filter(t=>t.date===tomorrow);
  const tag="mota-daily-"+today,url="./";

  if(opt.hideAmounts){
    const bits=[added?added+" "+(added===1?"entry":"entries")+" today":"Nothing added today"];
    if(budgets.length)bits.push(budgets.length===1?"1 budget near its limit":budgets.length+" budgets near their limit");
    if(soon.length)bits.push(soon.length===1?"1 thing due tomorrow":soon.length+" things due tomorrow");
    if(undone.length)bits.push(undone.length===1?"1 task not done":undone.length+" tasks not done");
    if(next.length)bits.push(next.length===1?"1 task for tomorrow":next.length+" tasks for tomorrow");
    return{title:"Your MoTa summary for today",body:bits.join(" · ")+".\nTap to see it in MoTa.",tag,url};
  }
  const title=spentP&&earnedP?`Today: ${tk(spentP)} spent, ${tk(earnedP)} earned`:spentP?`Today: ${tk(spentP)} spent`
    :earnedP?`Today: ${tk(earnedP)} earned, nothing spent`:"Nothing added today";
  const lines=[];
  const monthHas=on(["micro","macro","earning"],d=>d.slice(0,7)===m).length||(lf&&(lf.inP||lf.outP));
  if(monthHas)lines.push(leftP<0?`Over this month by ${tk(-leftP)}`:`Left this month: ${tk(leftP)}`
    +(leftP>0&&after>0?` · about ${tk(Math.floor(leftP/after/100)*100)} a day for the ${after} day${after===1?"":"s"} left`:after===0?" · the month ends today":""));
  if(budgets.length)lines.push(budgets.slice(0,2).map(b=>b.leftP<0?`${b.name} budget: over by ${tk(-b.leftP)}`:`${b.name} budget: ${b.pct}% used`).join(" · "));
  const say=(head,list)=>list.length?head+list.slice(0,2).map(u=>u.label+" "+tk(u.amountP)).join(" · ")+(list.length>2?` and ${list.length-2} more`:""):"";
  const due=[say("Tomorrow: ",soon.filter(u=>u.date===tomorrow)),say("Overdue: ",soon.filter(u=>u.date!==tomorrow))].filter(Boolean);
  if(due.length)lines.push(due.join("\n"));
  const names=(head,list)=>list.length?head+list.slice(0,2).map(t=>t.name).join(" · ")+(list.length>2?` and ${list.length-2} more`:""):"",tasks=[names("Tasks not done: ",undone),names("Tasks for tomorrow: ",next)].filter(Boolean);
  if(tasks.length)lines.push(tasks.join("\n"));
  if(!added)lines.push("Spent anything? Tap to add it before you forget.");
  return{title,body:lines.join("\n"),tag,url};
}

/* budgets that reached 80% or went over this month and haven't been told yet. sent: keys already told this month
   ("Food@80", "Food@100"). Each comes with and without amounts, for a phone that hides them on the lock screen */
function budgetAlerts(entries,today,sent,opt){
  opt=opt||{};entries=(entries||[]).filter(Boolean);sent=sent||[];
  const main=core.mainOnly(entries,{entries,apart:opt.apart||[]}),m=today.slice(0,7),out=[];
  for(const b of entries.filter(e=>e.type==="budget")){
    const s=core.budgetStatus(b,main,today);if(s.limitP<=0||s.pct<80)continue;
    const over=s.leftP<0,key=s.name+(over?"@100":"@80");
    if(sent.includes(key))continue;
    const tag="mota-budget-"+m+"-"+s.name,url="./",hide={title:over?`${s.name} budget is used up`:`${s.name} budget: ${s.pct}% used`,body:"Tap to see it in MoTa.",tag,url};
    const full=over?{title:`${s.name} budget is used up`,body:`Over by ${tk(-s.leftP)}: ${tk(s.spentP)} of ${tk(s.limitP)} this month.`,tag,url}
      :{title:`${s.name} budget: ${s.pct}% used`,body:`${tk(s.spentP)} of ${tk(s.limitP)} · ${tk(s.leftP)} left`+(s.daysLeft>0?` for ${s.daysLeft} day${s.daysLeft===1?"":"s"}, about ${tk(Math.floor(s.leftP/s.daysLeft/100)*100)} a day.`:"."),tag,url};
    // going over says both: 80% isn't told after it
    out.push({keys:over?[s.name+"@80",key]:[key],full,hide});
  }
  return out;
}
/* once mid-month: the day money runs out at this pace, if it's before the month ends */
function runOutAlert(entries,today,opt){
  opt=opt||{};entries=(entries||[]).filter(Boolean);
  const r=core.runOut({entries,today,apart:opt.apart||[],loansInTotal:!!opt.loansInLeft});if(!r)return null;
  const m=today.slice(0,7),tag="mota-runout-"+m,url="./",month=new Date(m+"-01T00:00:00Z").toLocaleString("en-GB",{month:"long",timeZone:"UTC"});
  const keep=r.dayP?` Keep daily spending under ${tk(r.dayP)} to make it to the end of ${month}.`:" Even with no more daily spending, this month spends more than it earns.";
  const full=r.now?{title:`${month}: more spent than earned`,body:`You've spent more than you earned this month.`+keep,tag,url}
    :{title:`Money may run out around ${+r.date.slice(8,10)} ${month.slice(0,3)}`,body:`At this pace (about ${tk(r.paceP)} a day), what's left this month runs out around ${+r.date.slice(8,10)} ${month}.`+keep,tag,url};
  return{date:r.date,full,hide:{title:`Heads-up for ${month}`,body:"At this pace, money may run out before the month ends. Tap to see more.",tag,url}};
}
/* the phone's date and hour in its own time zone (Asia/Dhaka if it's unknown) */
function localNow(tz,now){
  let f;try{f=new Intl.DateTimeFormat("en-CA",{timeZone:tz||"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"})}
  catch(e){f=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"})}
  const p=Object.fromEntries(f.formatToParts(now).map(x=>[x.type,x.value]));
  return{date:p.year+"-"+p.month+"-"+p.day,hour:+p.hour%24};
}
/* a phone gets one summary a day: at the first run at or after its hour (10 PM unless it chose another), until midnight */
function dueDate(dev,now){
  if(!dev||dev.on!==true||typeof dev.token!=="string"||!dev.token)return null;
  const L=localNow(dev.tz,now),h=Number.isInteger(dev.hour)&&dev.hour>=0&&dev.hour<=23?dev.hour:22;
  return L.hour>=h&&dev.lastSent!==L.date?L.date:null;
}
return{daySummary,budgetAlerts,runOutAlert,localNow,dueDate,tk};
});
