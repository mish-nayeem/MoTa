/* MoTa Wrapped: a month or a year in a few fun numbers, for the story in the app and the picture it shares.
   Pure functions on the ledger, worked out on the phone (browser global MoTaWrapped; Node for the tests).
   Amounts are in integer poisha, like the rest of MoTa. Accounts kept apart from the main total are left out. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"));else root.MoTaWrapped=factory(root.MoTaAgent)})(typeof self!=="undefined"?self:this,function(core){
"use strict";
const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const FIXED=["Rent","Bills","Health","Education","Fees"];
const DOW=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const pad=n=>String(n).padStart(2,"0");
const lastDay=m=>{const[y,mo]=m.split("-").map(Number);return m+"-"+pad(new Date(Date.UTC(y,mo,0)).getUTCDate())};
const addDays=(d,n)=>{const t=new Date(d+"T00:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const daysBetween=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5)+1;
// words that name the little things people buy again and again; Bangla words are matched as whole words too
const word=(latin,bangla)=>new RegExp("(^|[^\\p{L}])("+latin+(bangla?"|"+bangla:"")+")([^\\p{L}]|$)","iu");
const FUN=[
  ["tea",word("cha|chaa|tea","চা"),"cups of tea","🍵"],
  ["coffee",word("coffee|cofee","কফি"),"coffees","☕"],
  ["biriyani",word("biri?yani|biryani|kacchi|tehari","বিরিয়ানি|কাচ্চি|তেহারি"),"plates of biriyani","🍛"],
  ["delivery",word("foodpanda|food panda|pathao food|hungrynaki"),"food deliveries","🛵"],
  ["rickshaw",word("rickshaw|riksha|rikshaw|ricksha","রিকশা|রিক্সা"),"rickshaw rides","🛺"],
  ["ride",word("uber|pathao|obhai|indrive"),"ride-share trips","🚗"],
  ["bazar",word("bazar|bazaar","বাজার"),"trips to the bazar","🧺"],
  ["recharge",word("recharge|flexiload|mb pack|data pack","রিচার্জ"),"phone recharges","📱"],
  ["snack",word("singara|samosa|puri|fuchka|chotpoti|jhalmuri","সিঙ্গারা|ফুচকা|চটপটি|ঝালমুড়ি"),"street snacks","🥟"]];

/* period: "YYYY-MM" (a month) or "YYYY" (a year); today: "YYYY-MM-DD" (the period counts up to today) */
function periodOf(period,today){
  const year=/^\d{4}$/.test(period),from=year?period+"-01-01":period+"-01",end=year?period+"-12-31":lastDay(period);
  const to=today&&today<end?today:end;
  const prev=year?String(+period-1):(()=>{let[y,m]=period.split("-").map(Number);m--;if(!m){m=12;y--}return y+"-"+pad(m)})();
  return{period,year,from,to,end,prev,label:year?period:MONTHS[+period.slice(5,7)-1]+" "+period.slice(0,4),
    short:year?period:MONTHS[+period.slice(5,7)-1]};
}
function wrapped(entries,period,today,opt){
  opt=opt||{};entries=(entries||[]).filter(Boolean);
  const P=periodOf(period,today),main=core.mainOnly(entries,{entries,apart:opt.apart||[]});
  const inP=e=>(e.date||"")>=P.from&&(e.date||"")<=P.to;
  const spend=main.filter(e=>(e.type==="micro"||e.type==="macro")&&inP(e)),earn=main.filter(e=>e.type==="earning"&&inP(e));
  const spentP=core.sumPoisha(spend),earnedP=core.sumPoisha(earn),keptP=earnedP-spentP;
  const out={period:P.period,year:P.year,label:P.label,short:P.short,from:P.from,to:P.to,spentP,earnedP,keptP,
    keptPct:earnedP>0?Math.round(keptP*100/earnedP):null,count:spend.length+earn.length,days:P.to>=P.from?daysBetween(P.from,P.to):0};
  // kinds of spending, the biggest first
  const cats={};for(const e of spend){const c=core.spendCat(e);cats[c]=(cats[c]||0)+core.entryPoisha(e)}
  out.cats=Object.entries(cats).map(([name,p])=>({name,p,pct:spentP?Math.round(p*100/spentP):0})).sort((a,b)=>b.p-a.p);
  // the kind you chose to spend on (rent and bills are what they are)
  out.topCat=out.cats.find(c=>c.name!=="Other"&&!FIXED.includes(c.name))||null;
  // the biggest single expense and the biggest day
  const big=[...spend].sort((a,b)=>core.entryPoisha(b)-core.entryPoisha(a))[0];
  out.biggest=big?{desc:big.desc||(big.type==="macro"?"A big expense":"An expense"),p:core.entryPoisha(big),date:big.date}:null;
  const byDay={};for(const e of spend)byDay[e.date]=(byDay[e.date]||0)+core.entryPoisha(e);
  const topDay=Object.entries(byDay).sort((a,b)=>b[1]-a[1])[0];out.bigDay=topDay?{date:topDay[0],p:topDay[1]}:null;
  // days with nothing spent, from the first day anything was written (a new user's empty days aren't "no-spend")
  const first=entries.filter(e=>e.date&&["micro","macro","earning"].includes(e.type)).map(e=>e.date).sort()[0];
  const start=first&&first>P.from?first:P.from;
  let noSpend=0;if(first&&start<=P.to)for(let d=start;d<=P.to;d=addDays(d,1))if(!byDay[d])noSpend++;
  out.noSpend=noSpend;out.tracked=first&&start<=P.to?daysBetween(start,P.to):0;
  // the day of the week small daily costs are highest, on average over the weeks in the period
  const dow=[0,0,0,0,0,0,0],seen=[0,0,0,0,0,0,0];
  if(out.tracked)for(let d=start;d<=P.to;d=addDays(d,1))seen[new Date(d+"T00:00:00Z").getUTCDay()]++;
  for(const e of spend)if(e.type==="micro")dow[new Date(e.date+"T00:00:00Z").getUTCDay()]+=core.entryPoisha(e);
  const avg=dow.map((p,i)=>seen[i]?p/seen[i]:0),hi=avg.indexOf(Math.max(...avg)),lo=avg.indexOf(Math.min(...avg.filter((v,i)=>seen[i])));
  out.dow=avg.some(Boolean)&&spend.filter(e=>e.type==="micro").length>=7?{day:DOW[hi],avgP:Math.round(avg[hi]),lowDay:DOW[lo],lowP:Math.round(avg[lo])}:null;
  // the little thing bought most often
  const fun=FUN.map(([key,re,label,emoji])=>({key,label,emoji,n:spend.filter(e=>re.test(String(e.desc||""))).length,
    p:core.sumPoisha(spend.filter(e=>re.test(String(e.desc||""))))})).filter(f=>f.n>=(P.year?5:3)).sort((a,b)=>b.n-a.n);
  out.fun=fun[0]||null;
  // the place or thing that took the most, by what's written (two or more times)
  const places={};for(const e of spend){if(FIXED.includes(core.spendCat(e)))continue;const k=String(e.desc||"").trim().toLowerCase();if(k.length<2)continue;const x=places[k]||(places[k]={name:String(e.desc).trim(),n:0,p:0});x.n++;x.p+=core.entryPoisha(e)}
  out.top=Object.values(places).filter(x=>x.n>=2).sort((a,b)=>b.p-a.p)[0]||null;
  // a year: the month you kept the most, and the one that cost the most
  if(P.year){
    const ms=[];for(let i=1;i<=12;i++){const m=P.period+"-"+pad(i);if(m+"-01">P.to)break;
      const s=core.sumPoisha(spend.filter(e=>e.date.slice(0,7)===m)),r=core.sumPoisha(earn.filter(e=>e.date.slice(0,7)===m));
      if(s||r)ms.push({m,name:MONTHS[i-1],spentP:s,earnedP:r,keptP:r-s})}
    out.months=ms;
    // a month not over yet would win by having fewer days to spend in, so it's left out (unless it's the only one)
    const whole=ms.filter(x=>lastDay(x.m)<=P.to),pick=whole.length?whole:ms;
    out.bestMonth=pick.filter(x=>x.earnedP>0).sort((a,b)=>b.keptP-a.keptP)[0]||null;
    out.costMonth=[...ms].sort((a,b)=>b.spentP-a.spentP)[0]||null;
  }
  // put aside for goals in the period
  out.goalsP=entries.filter(e=>e.type==="goal").reduce((t,g)=>t+(g.deposits||[]).filter(d=>d&&inP(d)).reduce((s,d)=>s+core.entryPoisha(d),0),0);
  // against the period before, the same number of days in
  const Q=periodOf(P.prev,null),qTo=P.year?(+P.prev)+P.to.slice(4):(()=>{const d=Math.min(+P.to.slice(8,10),+Q.end.slice(8,10));return P.prev+"-"+pad(d)})();
  const before=core.sumPoisha(main.filter(e=>(e.type==="micro"||e.type==="macro")&&e.date>=Q.from&&e.date<=qTo));
  out.prev={label:Q.short,spentP:before,pct:before?Math.round((spentP-before)*100/before):null};
  out.enough=out.count>=(P.year?20:8);
  return out;
}
/* which Wrapped to offer on Home: the month from its 25th to the 7th of the next, the year from 15 December to 15 January */
function offer(today){
  const y=+today.slice(0,4),m=+today.slice(5,7),d=+today.slice(8,10);
  if(m===12&&d>=15)return String(y);
  if(m===1&&d<=15)return String(y-1);
  if(d>=25)return today.slice(0,7);
  if(d<=7){let py=y,pm=m-1;if(!pm){pm=12;py--}return py+"-"+pad(pm)}
  return null;
}
return{wrapped,offer,periodOf,FUN:FUN.map(([key,,label,emoji])=>({key,label,emoji}))};
});
