/* MoTa Tuition: the schedule. Who is taught when, how long the way from one home to the next takes, what clashes, and an order
   for a day that fits. Pure functions shared by the screens (lib/tuition-plan-ui.js, browser global MoTaTuitionPlan), the agent
   (agent/tuition.js) and the tests (Node). A distance is what the user said, or for a while what the map says now (roads, from
   lib/tuition-map-ui.js: a function of two ids that gives {min, km, live} or null), and that one is never saved.
   ways: [{to: a student's id or "home", min, km?}] is kept with one of the two; km alone is counted as 10 km an hour, and says "about" */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./tuition.js"));else root.MoTaTuitionPlan=factory(root.MoTaTuition)})(typeof self!=="undefined"?self:this,function(T){
"use strict";
const HOME="home",GUESS=15,MAX_ONCE=200,TIME=/^([01]\d|2[0-3]):[0-5]\d$/,pad=n=>String(n).padStart(2,"0");
const mins=t=>TIME.test(t||"")?+t.slice(0,2)*60+ +t.slice(3):null,hhmm=n=>pad(Math.floor(n/60)%24)+":"+pad(n%60);
const clock=n=>{if(typeof n==="string")n=mins(n);if(n==null)return"";const h=Math.floor(n/60)%24;return(h%12||12)+":"+pad(n%60)+(h<12?" AM":" PM")};
const up=(n,to)=>Math.ceil(n/to)*to;
const lenText=m=>m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+m%60+" min":"");

/* ---------- the way between two homes ---------- */
function way(list,a,b){
  if(a===b)return null;const of=(x,y)=>{const s=x!==HOME&&list.find(z=>z.id===x),w=s&&(s.ways||[]).find(z=>z.to===y);return w||null},w=of(a,b)||of(b,a);if(!w)return null;
  const min=+w.min||0,km=+w.km||0;return min?{min,km}:km?{min:Math.max(5,up(km*6,5)),km,about:true}:null;
}
// what's typed for a way: "20", "20 min", "1 h 10 min", "3 km". null: nothing, false: it can't be read
function readWay(text){
  const s=String(text||"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6)).trim().toLowerCase();if(!s)return null;
  const k=/^(?:about\s*)?(\d+(?:\.\d+)?)\s*(?:km|kilo\w*|কিমি|কিলো\S*)$/u.exec(s);if(k)return+k[1]>0&&+k[1]<=200?{km:+k[1]}:false;
  const h=/^(?:(\d+(?:\.\d+)?)\s*(?:h|hr|hour|hours|ghonta|ঘণ্টা|ঘন্টা))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes|minit|মিনিট|মি)?)?$/u.exec(s),n=h?Math.round((+h[1]||0)*60)+(+h[2]||0):0;return n>0&&n<=600?{min:n}:false;
}
// it's always kept with the same one of the two, so it can't be there twice. v: {min, km}, or null to forget it
function setWay(list,a,b,v){
  const[id,to]=a===HOME?[b,a]:b===HOME||a<b?[a,b]:[b,a],s=list.find(x=>x.id===id);if(!s)return null;
  const ways=(s.ways||[]).filter(w=>w.to!==to&&(w.to===HOME||list.some(x=>x.id===w.to)));
  if(v&&(+v.min>0||+v.km>0))ways.push(Object.assign({to},+v.min>0?{min:Math.round(+v.min)}:{},+v.km>0?{km:Math.round(+v.km*10)/10}:{}));
  return{s,ways};
}

/* ---------- a day ---------- */
/* d: a date, or a weekday for the usual week. Each class says how long the way to it is from the one before (from home for the
   first), and what's wrong: clash "over" (they overlap by `short` minutes) or "tight" (the way takes `short` minutes more than there are) */
function day(list,d,roads){
  const W=(a,b)=>roads&&a!==b&&roads(a,b)||way(list,a,b);
  const all=list.map(s=>{const c=T.planOn(s,d),a=c&&mins(c.t);return c&&{s,m:c.m,once:c.once,a,b:a==null?null:a+c.m,took:typeof d==="string"&&(s.classes||[]).includes(d)}}).filter(Boolean);
  const timed=all.filter(x=>x.a!=null).sort((x,y)=>x.a-y.a||x.b-y.b),none=all.filter(x=>x.a==null);let p=null,travel=0,unknown=0;
  for(const x of timed){
    x.prev=p;x.way=W(p?p.s.id:HOME,x.s.id);x.clash="";x.short=0;if(x.way)travel+=x.way.min;else if(p)unknown++;
    if(p){x.gap=x.a-p.b;x.short=(x.way?x.way.min:0)-x.gap;if(x.gap<0){x.clash="over";x.short=-x.gap}else if(x.short>0)x.clash="tight";else x.short=0}
    else if(x.way)x.leave=x.a-x.way.min;
    if(!p||x.b>p.b)p=x;
  }
  const back=p&&W(p.s.id,HOME);if(back)travel+=back.min;
  return{d,timed,none,n:all.length,travel,unknown,clashes:timed.filter(x=>x.clash),back:back&&p?p.b+back.min:null};
}
// a week, starting on Saturday: the dates, or only the weekdays when nothing is said about dates
const weekOf=d=>{const i=T.WEEK.indexOf(T.weekday(d));let x=new Date(Date.parse(d+"T00:00:00Z")-i*864e5).toISOString().slice(0,10);return T.WEEK.map(()=>{const r=x;x=T.nextDay(x);return r})};
const week=(list,d)=>(d?weekOf(d):T.WEEK).map(x=>day(list,x));
const daysFrom=(d,n)=>{const l=[];for(let i=0;i<n;i++){l.push(d);d=T.nextDay(d)}return l};

/* ---------- an order that fits ---------- */
function orders(n){const out=[],go=(l,left)=>{if(!left.length)return out.push(l);left.forEach((x,i)=>go(l.concat(x),left.filter((_,j)=>j!==i)))};go([],[...Array(n).keys()]);return out}
/* items: [{s, m, own: the minute it starts at now, or null}]. from: the earliest start. fresh: the times there are now don't count.
   Of every order, the one that moves the set times least and is shortest on the way. The time for a way nobody told is taken as 15
   minutes, and said. until: the minute everything should be over.
   roads: as in day() */
function arrange(list,items,o){
  o=o||{};const own=x=>o.fresh?null:x.own,known=items.map(own).filter(x=>x!=null),from=o.from!=null?o.from:known.length?Math.min(...known):17*60;
  const ids=items.map(x=>x.s.id),W={};for(const a of[HOME,...ids])for(const b of[...ids,HOME])if(a!==b)W[a+">"+b]=o.roads&&o.roads(a,b)||way(list,a,b);
  // an unknown way counts as the longest one known, so an order isn't picked just because nobody told how far it is
  const far=Math.max(GUESS,...Object.values(W).filter(Boolean).map(w=>w.min));
  const run=l=>{
    let t=from,prev=null,travel=0,unknown=[],cost=0;const out=[];
    for(const i of l){
      const x=items[i],w=W[(prev?prev.s.id:HOME)+">"+x.s.id],min=w?w.min:prev?GUESS:0;if(!w&&prev)unknown.push([prev.s,x.s]);travel+=w?w.min:0;
      // from home it's only the start that counts: when to leave is said apart
      const there=up(prev?t+min:from,5),a=own(x)==null?there:Math.max(there,own(x));
      cost+=(w?w.min:far)+(own(x)==null?0:(a-own(x))*2)+Math.max(0,a-there)*.25;t=a+x.m;prev=x;
      out.push({s:x.s,m:x.m,a,b:t,own:x.own==null?null:x.own,moved:x.own!=null&&x.own!==a,way:w,min});
    }
    const back=prev&&W[prev.s.id+">"+HOME];cost+=back?back.min:far;if(back)travel+=back.min;
    return{list:out,travel,unknown,cost:cost+t*.01,end:t,leave:out[0]&&out[0].way?out[0].a-out[0].way.min:null,home:back?t+back.min:null};
  };
  if(!items.length)return{list:[],travel:0,unknown:[],end:from,leave:null,home:null,late:false};
  // more than seven in a day: in the order of their times
  const l=items.length<=7?orders(items.length):[items.map((x,i)=>i).sort((a,b)=>(items[a].own==null?9999:items[a].own)-(items[b].own==null?9999:items[b].own))];
  const best=l.map(run).reduce((a,b)=>b.cost<a.cost-1e-9?b:a);best.late=o.until!=null&&best.end>o.until||best.end>24*60;return best;
}
// where a class of m minutes fits on a day without touching the others: the starts nearest to `near`
function free(list,s,d,m,near,o){
  o=Object.assign({lo:7*60,hi:22*60+30,n:3},o);const rest=day(list.filter(x=>x.id!==s.id),d).timed,w=x=>{const y=way(list,s.id,x.s.id);return y?y.min:0},out=[];
  // today, only what's still to come
  if(o.after!=null)o.lo=Math.max(o.lo,Math.ceil(o.after/15)*15);
  for(let a=o.lo;a+m<=o.hi;a+=15)if(rest.every(x=>a+m+w(x)<=x.a||x.b+w(x)<=a))out.push(a);
  return out.sort((a,b)=>Math.abs(a-near)-Math.abs(b-near)||a-b).slice(0,o.n).sort((a,b)=>a-b);
}

/* ---------- what to save ---------- */
const byDay=l=>l.sort((a,b)=>T.WEEK.indexOf(a.d)-T.WEEK.indexOf(b.d));
// these weekdays at this time from now on
function setWeek(s,days,t,m){
  const has=new Set(days);return{days:[...new Set([...(s.days||[]),...days])].sort(),slots:byDay((s.slots||[]).filter(x=>!has.has(x.d)).concat(days.map(d=>Object.assign({d},t?{t}:{},{m:m||T.lenOf(s)}))))};
}
const dropWeek=(s,days)=>({days:(s.days||[]).filter(d=>!days.includes(d)),slots:(s.slots||[]).filter(x=>!days.includes(x.d))});
// one day that's different. Days that are long over are let go: what was taught is in `classes`
function setOnce(s,on,v,today){
  const old=new Date(Date.parse((today||on)+"T00:00:00Z")-60*864e5).toISOString().slice(0,10),l=(s.once||[]).filter(x=>x.on!==on&&x.on>=old);
  if(v)l.push(v.off?{on,off:true}:Object.assign({on},v.t?{t:v.t}:{},{m:v.m||T.lenOf(s)}));
  return{once:l.sort((a,b)=>a.on<b.on?-1:1).slice(-MAX_ONCE)};
}
return{HOME,GUESS,mins,hhmm,clock,lenText,way,readWay,setWay,day,week,weekOf,daysFrom,arrange,free,setWeek,dropWeek,setOnce};
});
