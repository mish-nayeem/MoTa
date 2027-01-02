/* MoTa Tasks: what has to be done, by when, by whom and what it may cost. Pure functions shared by the screens
   (lib/tasks-ui.js, browser global MoTaTasks), the agent (agent/core.js) and the tests (Node).
   A task is one entry, and no money is counted from it:
     {type:"task", name, date: the day it's for or "", time?: "17:30", state: "todo"|"doing"|"done", doneOn?,
      every?: "day"|"week"|"month" (day: the day of the month it keeps to), did?: the days a repeating one was done,
      party?: who does it when it isn't you, cost?: what it may cost, projectId?, steps?: [{t, ok}], desc?: a note, star?}
   A repeating task is never "done": ticking it moves it to its next day and keeps the day in `did`.
   A task in a live room is a document of the room (rooms/{r}/tasks): {what, who: a person's id or "", date, time?, state,
   note?, createdBy, createdAt, updatedBy?, updatedAt?, doneOn?, doneBy?, gone?}; fromRoom makes it look like the ones above. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaTasks=factory()})(typeof self!=="undefined"?self:this,function(){
"use strict";
const pad=n=>String(n).padStart(2,"0"),ISO=/^\d{4}-\d{2}-\d{2}$/,TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
const add=(iso,n)=>{const[y,m,d]=iso.split("-").map(Number);return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10)};
const wday=iso=>new Date(iso+"T00:00:00Z").getUTCDay(),daysIn=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const real=iso=>ISO.test(iso)&&+iso.slice(5,7)>=1&&+iso.slice(5,7)<=12&&+iso.slice(8)>=1&&+iso.slice(8)<=daysIn(+iso.slice(0,4),+iso.slice(5,7));
const DAY=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const STATES=["todo","doing","done"],EVERY=["day","week","month"],MAX_STEPS=30,MAX_DID=400;

/* ---------- repeating ---------- */
// the next day it's for, always after today: a week late, it isn't asked for seven times
function nextDate(t,today){
  const from=ISO.test(t.date||"")?t.date:today;
  if(t.every==="day")return add(from>today?from:today,1);
  if(t.every==="week"){let d=add(from,7);while(d<=today)d=add(d,7);return d}
  const keep=t.day||+from.slice(8);let y=+from.slice(0,4),m=+from.slice(5,7),d;
  do{m++;if(m>12){m=1;y++}d=y+"-"+pad(m)+"-"+pad(Math.min(keep,daysIn(y,m)))}while(d<=today);
  return d;
}
const fresh=steps=>(steps||[]).map(s=>({t:s.t}));
// what ticking it changes
function finish(t,today){
  if(!t.every)return{state:"done",doneOn:today};
  const p={date:nextDate(t,today),state:"todo",did:[...new Set([...(t.did||[]),today])].slice(-MAX_DID)};
  if(t.steps)p.steps=fresh(t.steps);return p;
}
// and what puts it back
function reopen(t){return{state:"todo",doneOn:undefined}}
const isOpen=t=>t.state!=="done",doneOn=(t,d)=>t.every?(t.did||[]).includes(d):t.state==="done"&&t.doneOn===d;

/* ---------- in groups, by when ---------- */
const order=(a,b)=>(b.star?1:0)-(a.star?1:0)||String(a.date||"9999").localeCompare(String(b.date||"9999"))||String(a.time||"99").localeCompare(String(b.time||"99"))||(a.createdAt||0)-(b.createdAt||0);
function when(t,today){
  const d=t.date||"";
  return!d?"none":d<today?"late":d===today?"today":d===add(today,1)?"tomorrow":d<=add(today,7)?"week":"later";
}
const GROUPS=[["late","Late"],["today","Today"],["tomorrow","Tomorrow"],["week","Next 7 days"],["later","After that"],["none","No date"]];
function groups(list,today){
  const g={};for(const t of list)(g[when(t,today)]=g[when(t,today)]||[]).push(t);
  return GROUPS.filter(([k])=>g[k]).map(([k,n])=>({k,n,list:g[k].sort(k==="late"?(a,b)=>a.date.localeCompare(b.date)||order(a,b):order)}));
}
/* everything together: how today goes, what's late and what the open ones may cost */
function summary(tasks,today){
  const open=tasks.filter(isOpen),P=l=>l.reduce((n,t)=>n+Math.round((+t.cost||0)*100),0);
  const late=open.filter(t=>t.date&&t.date<today),now=open.filter(t=>t.date===today),did=tasks.filter(t=>doneOn(t,today)),month=today.slice(0,7);
  return{open:open.length,todo:open.filter(t=>t.state!=="doing").length,doing:open.filter(t=>t.state==="doing").length,done:tasks.length-open.length,
    late:late.length,today:now.length,did:did.length,all:late.length+now.length+did.length,
    // what's still to come this month, with whatever has no date
    costP:P(open.filter(t=>!t.date||t.date.slice(0,7)<=month)),laterP:P(open.filter(t=>t.date&&t.date.slice(0,7)>month))};
}
const people=tasks=>{const seen=new Map();for(const t of tasks)if(isOpen(t)&&t.party){const k=t.party.trim().toLowerCase();if(!seen.has(k))seen.set(k,t.party.trim())}return[...seen.values()].sort((a,b)=>a.localeCompare(b))};
const stepsDone=t=>(t.steps||[]).filter(s=>s.ok).length;

/* ---------- a day in words ---------- */
const clock=t=>{if(!TIME.test(t||""))return"";const h=+t.slice(0,2);return(h%12||12)+":"+t.slice(3)+(h<12?" AM":" PM")};
function dayText(d,today){
  if(!d)return"";const n=Math.round((Date.parse(d+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/864e5);
  return n===0?"Today":n===1?"Tomorrow":n===-1?"Yesterday":n>1&&n<7?DAY[wday(d)]:+d.slice(8)+" "+MON[+d.slice(5,7)-1]+(d.slice(0,4)===today.slice(0,4)?"":" "+d.slice(0,4));
}
const whenText=(t,today)=>[dayText(t.date,today),clock(t.time)].filter(Boolean).join(", ");

/* ---------- a line as it's typed: "kal bikal 5tay bazar 500 taka", "Friday doctor", "protidin sokale hata" ----------
   Days, times and money are taken out of it; what's left is the task. Nothing is guessed: what isn't said stays empty */
const digits=s=>String(s||"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6));
// letters and marks of any script, so a Bangla word ends where it ends
const B="(?<![\\p{L}\\p{M}\\p{N}])",E="(?![\\p{L}\\p{M}\\p{N}])",word=s=>new RegExp(B+"(?:"+s+")"+E,"giu");
const WD=[["sunday|sun|robibar(?:e)?|robbar(?:e)?|রবিবার(?:ে)?|রোববার(?:ে)?"],["monday|mon|shombar(?:e)?|sombar(?:e)?|সোমবার(?:ে)?"],["tuesday|tue|tues|mongolbar(?:e)?|মঙ্গলবার(?:ে)?"],["wednesday|wed|budhbar(?:e)?|বুধবার(?:ে)?"],
  ["thursday|thu|thurs|brihoshpotibar(?:e)?|brihospotibar(?:e)?|বৃহস্পতিবার(?:ে)?"],["friday|fri|shukrobar(?:e)?|sukrobar(?:e)?|shukkurbar(?:e)?|শুক্রবার(?:ে)?"],["saturday|sat(?=\\s*(?:$|[,.]))|shonibar(?:e)?|sonibar(?:e)?|শনিবার(?:ে)?"]].map(x=>x[0]);
const MO=["jan(?:uary)?|জানুয়ারি|জানুয়ারি","feb(?:ruary)?|ফেব্রুয়ারি|ফেব্রুয়ারি","mar(?:ch)?|মার্চ","apr(?:il)?|এপ্রিল","may|মে","june?|জুন","july?|জুলাই","aug(?:ust)?|আগস্ট","sept?(?:ember)?|সেপ্টেম্বর","oct(?:ober)?|অক্টোবর","nov(?:ember)?|নভেম্বর","dec(?:ember)?|ডিসেম্বর"];
const DAYS=[[2,"day after tomorrow|(?:agami\\s*)?por[uo]?shu|(?:agami\\s*)?porsu|parshu|(?:আগামী\\s*)?পরশু(?:র)?"],[1,"tomorrow(?:'s)?|tmrw|tomorow|agami\\s*kal(?:ker?)?|agamikal(?:ker?)?|kal(?:ker?|kei)?|আগামীকাল(?:কের?)?|আগামী\\s*কাল(?:কের?)?|কাল(?:কের?|কেই)?"],[0,"today(?:'s)?|tonight|aa?j(?:k|ker?|kei)?|আজ(?:কের?|কেই)?"]];
const PART={am:"sokal(?:e)?|shokal(?:e)?|bhor(?:e)?|সকাল(?:ে)?|ভোর(?:ে)?|in the morning",pm:"dupur(?:e)?|bikal(?:e)?|bikel(?:e)?|shondha(?:y)?|sondha(?:y)?|দুপুর(?:ে)?|বিকাল(?:ে)?|বিকেল(?:ে)?|সন্ধ্যা(?:য়|য়)?|in the (?:afternoon|evening)",night:"raat(?:e)?|rat(?:e)?|রাত(?:ে)?|at night"};
const TA="\\s*(?:tay|ta|tar\\s+dike|টায়|টায়|টা|টার\\s+দিকে|o'?clock)";
function read(text,today){
  let s=" "+digits(text).normalize("NFC").replace(/\s+/g," ")+" ";const out={name:"",date:"",time:"",every:"",cost:null,dates:[],times:[],week:[]},y=+today.slice(0,4);
  const take=(re,fn)=>{s=s.replace(re,(...a)=>{const r=fn(...a);return r===false?a[0]:" \u0001 "})},day=d=>{if(!real(d))return false;out.dates.push(d)};
  const near=d=>{const x=new Date(today+"T00:00:00Z").getUTCDay();return add(today,(d-x+7)%7)};
  // money: only when it says so
  take(new RegExp("৳\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)|"+B+"(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(k|hajar|hazar|হাজার)?\\s*(?:tk|tka|taka|bdt|টাকা)(?:r|র)?"+E,"giu"),(m,a,b,k)=>{const n=+String(a||b).replace(/,/g,"")*(k?1000:1);if(!(n>0))return false;if(out.cost==null)out.cost=n});
  // how often
  const ev=(k,src)=>take(word(src),()=>{if(out.every)return false;out.every=k});
  ev("day","every\\s*day|daily|prot[i]?\\s*din|protidin(?:i)?|roj(?:\\s*roj)?|প্রতিদিন(?:ই)?|রোজ");
  WD.forEach((w,i)=>take(new RegExp(B+"(?:every|proti|protti|প্রতি)\\s*(?:"+w+")"+E,"giu"),()=>{if(out.every)return false;out.every="week";out.week.push(i);out.dates.push(near(i))}));
  ev("week","every\\s*week|weekly|proti\\s*(?:shoptah(?:e|o)?|soptah(?:e|o)?|shoptaho)|প্রতি\\s*সপ্তাহ(?:ে)?");ev("month","every\\s*month|monthly|proti\\s*mash(?:e)?|proti\\s*mas(?:e)?|প্রতি\\s*মাস(?:ে)?");
  // dates: 2027-01-15, 15/1, 15 Jan, Jan 15, 15 tarikh, then words
  take(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g,(m,a,b,c)=>day(a+"-"+pad(b)+"-"+pad(c)));
  const md=(m,d)=>{const t=y+"-"+pad(m)+"-"+pad(d);return day(t<today?(y+1)+t.slice(4):t)};
  take(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/g,(m,d,mo,yy)=>yy?day(yy+"-"+pad(mo)+"-"+pad(d)):md(+mo,+d));
  MO.forEach((w,i)=>{take(new RegExp(B+"(\\d{1,2})(?:st|nd|rd|th|ই|শে)?\\s*(?:"+w+")(?:\\s+(20\\d\\d))?"+E,"giu"),(m,d,yy)=>yy?day(yy+"-"+pad(i+1)+"-"+pad(d)):md(i+1,+d));
    take(new RegExp(B+"(?:"+w+")\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?"+E+"(?!\\s*:)","giu"),(m,d,yy)=>yy?day(yy+"-"+pad(i+1)+"-"+pad(d)):md(i+1,+d))});
  take(new RegExp(B+"(\\d{1,2})\\s*(?:tarikh(?:e|er)?|তারিখ(?:ে|ের)?)"+E,"giu"),(m,d)=>{let t=today.slice(0,8)+pad(d);if(!real(t)||t<today){const n=today.slice(5,7)==="12"?(y+1)+"-01":y+"-"+pad(+today.slice(5,7)+1);t=n+"-"+pad(d)}return day(t)});
  DAYS.forEach(([n,w])=>take(word(w),m=>{out.dates.push(add(today,n));if(/tonight/i.test(m))out.night=true}));
  WD.forEach((w,i)=>take(new RegExp(B+"(?:(next|agami|আগামী)\\s+|this\\s+|on\\s+)?(?:"+w+")"+E,"giu"),(m,nx)=>{const d=near(i);out.week.push(i);out.dates.push(nx&&d===today?add(d,7):d)}));
  // times. A part of the day alone ("bikale") stays in the words: it isn't a time
  const time=(h,mi,ap)=>{h=+h;mi=+mi||0;if(mi>59||h>24)return false;if(ap==="pm"&&h<12)h+=12;if(ap==="am"&&h===12)h=0;if(ap==="night"){if(h===12)h=0;else if(h>=6&&h<12)h+=12}if(h>23)return false;out.times.push(pad(h)+":"+pad(mi))};
  const N="(\\d{1,2})(?:[:.](\\d{2}))?";
  for(const k in PART){take(new RegExp(B+"(?:"+PART[k]+")\\s*"+N+"(?:"+TA+")?"+E,"giu"),(m,h,mi)=>time(h,mi,k));take(new RegExp(B+N+"(?:"+TA+")?\\s+(?:"+PART[k]+")"+E,"giu"),(m,h,mi)=>time(h,mi,k))}
  take(new RegExp(B+"(?:at\\s+)?"+N+"\\s*(am|pm|a\\.m\\.|p\\.m\\.)"+E,"giu"),(m,h,mi,ap)=>+h>12?false:time(h,mi,ap[0].toLowerCase()+"m"));
  take(new RegExp(B+"(?:at\\s+)?(\\d{1,2}):(\\d{2})(?:"+TA+")?"+E,"giu"),(m,h,mi)=>time(h,mi,""));
  // "5 tay" with nothing else: an hour people are awake for
  take(new RegExp(B+"(?:at\\s+)?(\\d{1,2})\\s*(?:tay|টায়|টায়|o'?clock)"+E,"giu"),(m,h)=>+h<1||+h>12?false:time(h,0,out.night?"night":+h<8||+h===12?"pm":"am"));
  out.date=out.dates[0]||"";out.time=out.times[0]||"";
  // repeating without a day starts today; a time without a day is today's
  if(!out.date&&(out.every||out.time))out.date=today;
  // what hung on a word that was taken out goes with it: "shukrobar e", "15 Jan er moddhe"
  s=s.replace(/\u0001\s+(?:e|te|er(?:\s+moddhe)?|এ|তে|এর(?:\s+মধ্যে)?|by|on|at)(?![\p{L}\p{M}\p{N}])/giu," ").replace(/(?<![\p{L}\p{M}\p{N}])(?:by|on|at|before)\s+\u0001/giu," ").replace(/\u0001/g," ");
  out.name=s.replace(word("(?:amake\\s+)?mone\\s+kor(?:iye|ie)\\s+(?:dio|diyo|dis|diben|dao)|remind\\s+me(?:\\s+to)?|(?:আমাকে\\s+)?মনে\\s+করিয়ে\\s+(?:দিও|দিয়ো|দাও|দেবেন)|(?:আমাকে\\s+)?মনে\\s+করিয়ে\\s+(?:দিও|দিয়ো|দাও|দেবেন)")," ")
    .replace(/\s+([,.;:!?।])/g,"$1").replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g,"").replace(/\s+/g," ").trim().slice(0,120);
  if(out.name)out.name=out.name[0].toUpperCase()+out.name.slice(1);
  return out;
}

/* ---------- for someone else, and for the phone's calendar ---------- */
const BN_DAY={Today:"ajke",Tomorrow:"kalke"};
function ask(t,today){
  const d=dayText(t.date,today),w=[BN_DAY[d]||d,clock(t.time)].filter(Boolean).join(", ");
  return(t.party?t.party+", ":"")+"ei kaj ta ektu kore dio: "+t.name+(w?" ("+w+")":"")+"."+((t.steps||[]).length?"\n"+t.steps.map(s=>"- "+s.t).join("\n"):"")+(t.desc?"\n"+t.desc:"")+"\nHoye gele amake janio. Dhonnobad!";
}
// Google Calendar's own "new event" page, filled in. It opens when the person taps, and nothing is sent before they save it there
function calendar(t,today){
  const d=(t.date||today).replace(/-/g,""),hm=(t.time||"").replace(":",""),q=new URLSearchParams({action:"TEMPLATE",text:t.name});
  if(hm){const h=+hm.slice(0,2),end=h===23?d+"T2359":d+"T"+pad(h+1)+hm.slice(2);q.set("dates",d+"T"+hm+"00/"+end+"00")}else q.set("dates",d+"/"+add(t.date||today,1).replace(/-/g,""));
  const more=[t.desc,...(t.steps||[]).map(s=>"- "+s.t)].filter(Boolean).join("\n");if(more)q.set("details",more.slice(0,800));
  if(t.every)q.set("recur","RRULE:FREQ="+{day:"DAILY",week:"WEEKLY",month:"MONTHLY"}[t.every]);
  return"https://calendar.google.com/calendar/render?"+q;
}

/* ---------- saving ---------- */
// steps written one to a line; the ones that were ticked stay ticked
function stepsOf(text,old){
  const ok=new Map((old||[]).map(s=>[s.t,!!s.ok]));
  return String(text||"").split(/\n/).map(x=>x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,"").trim().slice(0,120)).filter(Boolean).slice(0,MAX_STEPS).map(t=>ok.get(t)?{t,ok:true}:{t});
}
// only what's filled in is kept, in the shape the rules allow
function clean(x){
  const d={type:"task",name:String(x.name||"").trim().slice(0,120),date:real(x.date||"")?x.date:"",state:STATES.includes(x.state)?x.state:"todo",createdAt:x.createdAt||Date.now()};
  if(d.date&&TIME.test(x.time||""))d.time=x.time;
  if(d.date&&EVERY.includes(x.every)){d.every=x.every;if(d.every==="month")d.day=x.day&&x.date===x.was?x.day:+d.date.slice(8);if((x.did||[]).length)d.did=x.did.slice(-MAX_DID)}
  if(d.every&&d.state==="done")d.state="todo";
  if(d.state==="done")d.doneOn=real(x.doneOn||"")?x.doneOn:"";
  if(String(x.party||"").trim())d.party=String(x.party).trim().slice(0,60);
  if(+x.cost>0)d.cost=Math.round(+x.cost*100)/100;
  if(x.projectId)d.projectId=x.projectId;
  if((x.steps||[]).length)d.steps=x.steps.slice(0,MAX_STEPS).map(s=>s.ok?{t:s.t,ok:true}:{t:s.t});
  if(String(x.desc||"").trim())d.desc=String(x.desc).trim().slice(0,500);
  if(x.star)d.star=true;
  for(const k of["source","operationId","createdBy"])if(x[k])d[k]=x[k];
  return d;
}

/* ---------- live rooms ---------- */
// a room's task like one of your own. name(id) gives a person's name in that room
function fromRoom(x,room,me,name){
  return{id:x.id,room:room.id,roomName:room.name,type:"task",name:x.what,date:x.date||"",time:x.time||"",state:x.state||"todo",doneOn:x.doneOn||"",desc:x.note||"",createdAt:x.createdAt,
    who:x.who||"",mine:x.who===me,party:x.who&&x.who!==me?name(x.who):"",by:x.createdBy,doneBy:x.doneBy||"",held:!!x.held};
}
// the same as the rules: whoever does it moves it along, its writer and the owner change or delete it; one that's nobody's, anyone takes
const roomMay=(room,me,x,live)=>{const on=room.status==="open"&&(room.uids||[]).includes(me),own=on&&(x.createdBy===me||room.ownerUid===me);return{edit:own,move:own||on&&(x.who===me||!x.who||!live(x.who))}};

return{STATES,EVERY,MAX_STEPS,DAY,add,nextDate,finish,reopen,isOpen,doneOn,when,groups,summary,people,stepsDone,clock,dayText,whenText,read,WD,PART,ask,calendar,stepsOf,clean,fromRoom,roomMay,order};
});
