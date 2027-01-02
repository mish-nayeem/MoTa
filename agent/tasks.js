/* MoTa agent: tasks ("kal bikal 5 tay doctor", "ajke ki ki kaj ache?", "bazar er kaj ta done"). agent/core.js hands over the
   intent and its own helpers (h); what a task is, and how days, times and repeats are read, is in lib/tasks.js.
   The model only copies the user's words for the day (`when`). Which day that is gets worked out here, so it can't be made up.
   Loaded with the first message that has a task in it. Live rooms' tasks are never here: the agent doesn't see rooms */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../lib/tasks.js"));else root.MoTaAgentTasks=factory(root.MoTaTasks)})(this,function(T){
"use strict";
// whole words in any script, whichever way a Bangla letter was typed
const W=src=>{const re=new RegExp(("(?<![\\p{L}\\p{M}])(?:"+src+")(?![\\p{L}\\p{M}])").normalize("NFC"),"iu");return s=>re.test(String(s||"").normalize("NFC"))};
const STAR=W("urgent|important|joruri|jaruri|জরুরি|জরুরী"),DID=W("done|finished|completed?|korsi|korechi|korlam|hoye ?(?:gese|geche)|শেষ ?(?:করেছি|করছি|হয়েছে)|করেছি|করলাম"),STILL=W("baki|left|বাকি"),LATE=W("late|overdue|deri|দেরি");
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s,low=s=>String(s||"").trim().toLowerCase();
const EVERY={day:"Every day",week:"Every week",month:"Every month"};
/* the day, time, repeat and cost of one task. `when` counts when its words are the user's; otherwise only what the message itself says.
   alone: it's the only task in the message, so a day anywhere in it is this task's */
function timing(intent,ctx,h,alone){
  const texts=(ctx.texts||[]).filter(Boolean),flat=s=>h.normDigits(s).normalize("NFC").toLowerCase(),all=flat(texts.join("\n"));
  const last=texts.length?T.read(texts[texts.length-1],ctx.today):T.read("",ctx.today),full=T.read(texts.join(" . "),ctx.today),none={date:"",time:"",every:"",cost:null,dates:[],times:[]};
  const w=intent.when?T.read(intent.when,ctx.today):none,own=!!intent.when&&(flat(intent.when).match(/[\p{L}\p{M}\d]+/gu)||[]).every(x=>all.includes(x));
  const s=alone?(last.dates.length||last.times.length||last.every?last:full):none,d=intent.date;
  let date=w.dates.length&&(own||full.dates.includes(w.date))?w.date:"",time=w.time&&(own||full.times.includes(w.time))?w.time:"",every=w.every&&(own||full.every===w.every)?w.every:"";
  if(!date&&d&&h.validISO(d)&&(full.dates.includes(d)||(ctx.confirmedDates||[]).includes(d)))date=d;
  if(!date&&d==="today"&&full.dates.includes(ctx.today))date=ctx.today;
  if(!date&&s.dates.length)date=s.dates[0];
  if(!time&&s.time)time=s.time;
  if(!every&&s.every)every=s.every;
  // day: the one that was said. A time or a repeat without a day starts today
  return{day:date,date:date||(time||every?ctx.today:""),time,every};
}
// what it may cost: said as money, or a number left over once the days and times are out. "5 tay" is never ৳5
function cost(intent,ctx,h){
  if(intent.amount==null)return 0;const p=h.toPoisha(intent.amount);if(!(p>0))return 0;
  const r=(ctx.texts||[]).map(t=>T.read(t,ctx.today));
  return r.some(x=>x.cost!=null&&h.toPoisha(x.cost)===p)||h.amountMentioned(p,r.map(x=>x.name))?p/100:0;
}
// "Bazar: chal, dal, tel" is one task with its steps
function split(name){
  const m=/^(.{2,60}?)\s*[:：]\s*(.+)$/u.exec(name),list=m?m[2].split(/\s*[,،;]\s*|\s+(?:ar|and|আর|ও)\s+/iu).map(x=>x.trim()).filter(Boolean):[];
  return list.length>1?{name:m[1].trim(),steps:list.slice(0,T.MAX_STEPS).map(t=>({t:cap(t.slice(0,120))}))}:{name};
}
const inText=(d,today)=>T.dayText(d,today).replace(/^(Today|Tomorrow|Yesterday)$/,x=>x.toLowerCase());   // "for today", "for Monday"
const line=(t,today,h)=>[t.name,T.whenText(t,today),t.party,t.cost?h.fmtTk(h.toPoisha(t.cost)):""].filter(Boolean).join(" · ");
const nameOf=(t,entries)=>{const p=t.projectId&&entries.find(e=>e.id===t.projectId);return p?p.name:""};
function rows(t,ctx,h){
  return[["Task",t.name],["When",T.whenText(t,ctx.today)||"No date"],t.every&&["Repeats",EVERY[t.every]],t.party&&["Who does it",t.party],nameOf(t,ctx.entries)&&["Project",nameOf(t,ctx.entries)],
    t.cost&&["May cost",h.fmtTk(h.toPoisha(t.cost))],...(t.steps||[]).map((s,i)=>[i?"":"Steps",s.t]),t.star&&["Important","Kept at the top"]].filter(Boolean);
}

function add(intent,ctx,base,h){
  const raw=(intent.description||intent.target_text||"").trim();
  if(!raw)return h.ask(intent,"task_name",{field:"description"});
  const alone=!ctx.inList,w=timing(intent,ctx,h,alone),s=split(raw);let pr=null;
  if(intent.project||ctx.projectId){const r=h.resolveProject(intent,ctx.entries,ctx.projectId);if(r.ask)return r.ask;pr=r.project}
  const t=T.clean(Object.assign({name:cap(s.name),steps:s.steps,party:intent.person||"",cost:cost(intent,ctx,h),projectId:pr&&pr.id,star:STAR(intent.description)||alone&&STAR((ctx.texts||[]).join(" "))},w));
  delete t.createdAt;
  const same=ctx.entries.find(e=>e.type==="task"&&T.isOpen(e)&&low(e.name)===low(t.name)&&(e.date||"")===t.date);
  if(same)base.warnings.push("You already have this task"+(t.date?" on that day":"")+". Saving adds it again.");
  if(t.date&&t.date<ctx.today)base.warnings.push("That day has passed, so it shows as late.");
  return h.preview(Object.assign(base,{type:"task",amount:null,date:null,desc:"",task:t,line:line(t,ctx.today,h),when:T.whenText(t,ctx.today),rows:rows(t,ctx,h)}),ctx);
}

/* ---------- it's done ---------- */
function doneDraft(t,ctx,h,base){
  const p=T.finish(t,ctx.today),next=t.every?T.dayText(p.date,ctx.today):"";
  return Object.assign({action:"finish_task",warnings:[]},base||{},{type:"taskDone",amount:null,date:null,desc:"",targetId:t.id,name:t.name,set:p,expect:h.fingerprint(t),line:"Done: "+t.name,
    next,cost:+t.cost||0,rows:[["Task",t.name],T.whenText(t,ctx.today)&&["When",T.whenText(t,ctx.today)],next&&["Next time",next]].filter(Boolean)});
}
function finish(intent,ctx,base,h){
  const open=ctx.entries.filter(e=>e.type==="task"&&T.isOpen(e)),text=(intent.target_text||intent.description||"").trim(),w=timing(Object.assign({},intent,{date:null}),ctx,h,!ctx.inList);
  if(!open.length)return{kind:"answer",text:"You have no open tasks."};
  const on=w.day?open.filter(t=>t.date===w.day):[];
  // "ajker sob kaj done"
  if(!text&&!ctx.targetKey&&!ctx.inList&&h.allMentioned(ctx.texts)){
    const l=(w.day?on:open.filter(t=>t.date&&t.date<=ctx.today)).slice(0,20);
    if(!l.length)return{kind:"answer",text:"There are no open tasks for "+(w.day?inText(w.day,ctx.today):"today")+"."};
    return l.length===1?h.preview(doneDraft(l[0],ctx,h,base),ctx):h.preview({action:"add_many",type:"batch",items:l.map(t=>doneDraft(t,ctx,h)),amount:null,date:null,desc:"",warnings:[],moves:[]},ctx);
  }
  const look=l=>h.findTarget(Object.assign({},intent,{target_type:"task",target_text:text||null,target_date:null,target_amount:null}),Object.assign({},ctx,{entries:l}));
  let f=on.length&&!ctx.targetKey?look(on):{none:true};if(f.none)f=look(open);
  if(f.none)return{kind:"answer",text:"I couldn't find an open task like that. Ask \u201cki ki kaj baki?\u201d to see them all."};
  if(f.many)return h.ask(intent,"target",{question:"Which one is done? (কোনটা শেষ?)",choices:f.many.map(c=>({label:line(c.e,ctx.today,h),value:c.key}))});
  const t=f.one.e,d=doneDraft(t,ctx,h,base),paid=cost(intent,ctx,h);
  if(!paid||ctx.inList){if(d.cost)d.rows.push(["May cost",h.fmtTk(h.toPoisha(d.cost))]);return h.preview(d,ctx)}
  // "wifi bill 800 dilam, kaj ta done": the money is an expense of its own, asked about the way any expense is
  const r=h.plan(h.blankIntent({action:"add_expense",amount:paid,description:t.name,date:ctx.today,expense_kind:intent.expense_kind,account:intent.account,category:intent.category}),
    Object.assign({},ctx,{confirmedDates:[ctx.today],texts:(ctx.texts||[]).concat([String(paid)])}));
  if(r.kind==="ask")return Object.assign({},r,{intent,extras:Object.assign({},r.extras,{targetKey:t.id})});
  if(r.kind!=="preview"){d.warnings.push(r.text||"The expense can't be added.");return h.preview(d,ctx)}
  return h.preview({action:"add_many",type:"batch",items:[r.draft,d],amount:null,date:null,desc:"",warnings:r.draft.warnings||[],moves:h.accountMoves([r.draft],ctx)},ctx);
}

/* ---------- changing it ---------- */
const KEYS=["name","date","time","state","doneOn","every","day","did","party","cost","projectId","steps","desc","star"];
function diff(t,n){const set={},unset=[];for(const k of KEYS){if(n[k]===undefined){if(t[k]!==undefined)unset.push(k)}else if(JSON.stringify(n[k])!==JSON.stringify(t[k]))set[k]=n[k]}return{set,unset}}
// another day for it. One that was done is open again
function moved(t,w){
  const n=Object.assign({},t),d=w.day||!t.date&&w.date;if(d)n.date=d;if(w.time)n.time=w.time;if(w.every)n.every=w.every;
  if(n.state==="done"&&d){n.state="todo";delete n.doneOn}return n;
}
function edit(intent,c,ctx,base,h){
  const t=c.e,w=timing(intent,ctx,h,!ctx.inList);
  // "kalker doctor ta porshu koro": the day it's on now isn't the new one
  if(!intent.when&&w.day&&w.day===t.date)w.day=T.read((ctx.texts||[]).slice(-1)[0]||"",ctx.today).dates.find(d=>d!==t.date)||w.day;
  const n=moved(t,w),text=(intent.description||"").trim();
  if(text&&low(text)!==low(t.name)){const s=split(text);n.name=cap(s.name);if(s.steps)n.steps=T.stepsOf(s.steps.map(x=>x.t).join("\n"),t.steps)}
  const p=cost(intent,ctx,h);if(p)n.cost=p;if(intent.person)n.party=intent.person;
  if(intent.project||ctx.projectId){const r=h.resolveProject(intent,ctx.entries,ctx.projectId);if(r.ask)return Object.assign({},r.ask,r.ask.kind==="ask"?{extras:Object.assign({},r.ask.extras,{targetKey:c.key})}:{});n.projectId=r.project.id}
  const x=T.clean(Object.assign({},n,{was:t.date})),{set,unset}=diff(t,x);
  if(!Object.keys(set).length&&!unset.length)return h.ask(intent,"change",{question:"What should change on "+t.name+"? Tell me the new day, time, name or who does it.",choices:[],extras:{targetKey:c.key}});
  const R=(l,a,b)=>(a||"")===(b||"")?null:[l,(a||"—")+" → "+(b||"—")],tk=v=>v?h.fmtTk(h.toPoisha(+v)):"";
  return h.preview(Object.assign(base,{type:"edit",targetType:"task",targetId:t.id,idx:null,label:t.name,set,unset,before:{},expect:h.fingerprint(t),amount:null,date:null,retype:null,entry:null,fee:null,names:{},
    rows:[R("Name",t.name,x.name),R("When",T.whenText(t,ctx.today)||"No date",T.whenText(x,ctx.today)||"No date"),R("Repeats",EVERY[t.every]||"Never",EVERY[x.every]||"Never"),R("Who does it",t.party||"You",x.party||"You"),R("Project",nameOf(t,ctx.entries),nameOf(x,ctx.entries)),
      R("May cost",tk(t.cost),tk(x.cost)),x.steps&&JSON.stringify(x.steps)!==JSON.stringify(t.steps)&&["Steps",x.steps.map(s=>s.t).join(", ")],t.state==="done"&&x.state!=="done"&&["Done","Open again"]].filter(Boolean)}),ctx);
}
// "ajker sob kaj kalke niye jao", "late gula kalke dao": the late ones and today's, unless it says which
function move(intent,ctx,base,h){
  const w=timing(Object.assign({},intent,{date:null}),ctx,h,false),all=(ctx.texts||[]).join(" "),dates=T.read(all,ctx.today).dates;
  const to=w.day||dates.filter(d=>d!==ctx.today)[0]||"";
  if(!to)return h.ask(intent,"change",{question:"Which day should they move to?",choices:[]});
  const late=LATE(all);let l=ctx.entries.filter(t=>t.type==="task"&&T.isOpen(t)&&t.date&&(late?t.date<ctx.today:t.date<=ctx.today)&&t.date!==to);
  if(!late&&dates.includes(ctx.today))l=l.filter(t=>t.date===ctx.today);
  if(intent.target_text){const q=low(intent.target_text);l=l.filter(t=>low([t.name,t.party].join(" ")).includes(q))}
  if(!l.length)return{kind:"answer",text:"There are no open tasks to move."};
  const ops=l.sort(T.order).slice(0,100).map(t=>({id:t.id,expect:h.fingerprint(t),set:diff(t,T.clean(Object.assign(moved(t,{day:to}),{was:t.date}))).set,retype:null,copy:null,entry:Object.assign({},t)}));
  return h.preview(Object.assign(base,{type:"bulk",targetType:"task",filters:[late?"Late":l.every(t=>t.date===ctx.today)?"Today":"Late and today's"],amount:null,date:null,mode:"edit",count:ops.length,totalP:null,
    labels:ops.slice(0,8).map(o=>o.entry.name),ops,changeRows:[["When","→ "+T.dayText(to,ctx.today)]],projectId:null,names:{}}),ctx);
}

/* ---------- asking ---------- */
function query(q,ctx,h){
  const{entries,today}=ctx,last=(ctx.texts||[]).slice(-1)[0]||"",own=entries.filter(e=>e.type==="task"),basis="Your own tasks. A live room's tasks are on its page.";
  if(!own.length)return{text:"You have no tasks yet. Write one like \u201ckal bikal 5 tay doctor\u201d.",tasks:[]};
  const w=q.when?T.read(q.when,today):T.read(last,today),date=w.dates[0]||"",f=[];let l=own,label="";
  if(q.person){const n=low(q.person);l=l.filter(t=>low(t.party).includes(n)||h.soundsLike(q.person,t.party||""));f.push("for "+q.person)}
  if(q.project){const m=h.matchByName(entries.filter(e=>e.type==="project"),q.project,p=>p.name);if(m.status!=="one")return{text:"I couldn't find a project called \u201c"+q.project+"\u201d."};l=l.filter(t=>t.projectId===m.item.id);f.push("in "+m.item.name)}
  if(q.target_text){const n=low(q.target_text),hit=l.filter(t=>low([t.name,t.party,t.desc].join(" ")).includes(n));l=hit.length?hit:l.filter(t=>h.soundsLike(q.target_text,t.name));f.push("with \u201c"+q.target_text+"\u201d")}
  const extra=f.length?" "+f.join(", "):"",range=!date&&q.period&&!["all","today"].includes(q.period)?h.periodRange(q.period,today,q.period_from,q.period_to):null,day=date||(q.period==="today"?today:"");
  // "aj ki ki korlam?": what was done
  if(DID(last)&&!STILL(last)){
    const on=t=>t.every?(t.did||[]):t.state==="done"&&t.doneOn?[t.doneOn]:[],ok=d=>day?d===day:range?d>=range[0]&&d<=range[1]:true;
    const done=l.flatMap(t=>on(t).filter(ok).map(d=>({t,d}))).sort((a,b)=>b.d.localeCompare(a.d)),at=day?" "+inText(day,today):range?" "+range[2]:"";
    return{tasks:done.map(x=>x.t),basis,text:done.length?done.length+" "+(done.length===1?"task":"tasks")+" done"+at+extra+":\n"+done.slice(0,15).map(x=>"• "+x.t.name+(day?"":" · "+T.dayText(x.d,today))).join("\n")+(done.length>15?"\n…and "+(done.length-15)+" more":""):"No tasks done"+at+extra+"."};
  }
  let open=l.filter(T.isOpen);
  if(LATE(last)){open=open.filter(t=>t.date&&t.date<today);label="late"}
  else if(day){open=open.filter(t=>t.date===day||day===today&&t.date&&t.date<today);label="for "+inText(day,today)}
  else if(range){const to=q.period==="this_week"?T.add(today,6):q.period==="this_month"?range[1]<today?today:today.slice(0,8)+"31":range[1];open=open.filter(t=>t.date&&t.date<=to);label=q.period==="this_week"?"for the next 7 days":range[2]}
  const n=open.length;if(!n)return{text:"No open tasks"+(label?" "+label:"")+extra+".",basis,tasks:[]};
  const L=[n+" open "+(n===1?"task":"tasks")+(label?" "+label:"")+extra+":"];let left=15;const g=T.groups(open,today);
  for(const x of g){if(left<=0)break;if(g.length>1)L.push(x.n+":");for(const t of x.list.slice(0,left)){left--;
    L.push("• "+[t.name,x.k==="late"||x.k==="week"||x.k==="later"?T.whenText(t,today):T.clock(t.time),t.party,t.state==="doing"?"in progress":"",(t.steps||[]).length?T.stepsDone(t)+" of "+t.steps.length+" steps":"",t.cost?h.fmtTk(h.toPoisha(t.cost)):""].filter(Boolean).join(" · "))}}
  if(n>15)L.push("…and "+(n-15)+" more");
  const P=open.reduce((s,t)=>s+(t.cost?h.toPoisha(t.cost):0),0);if(P&&n>1)L.push("They may cost "+h.fmtTk(P)+" in all.");
  return{text:L.join("\n"),basis,tasks:open};
}
return{add,finish,edit,move,query,line};
});
