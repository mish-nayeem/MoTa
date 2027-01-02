/* MoTa agent: tuition ("Anika ke poraisi", "ajker class ta hoy nai", "Anika ke shoni shom budh bikal 5 tay porai", "Anika theke Mim er
   basa 20 minute", "ajker tuition gula shajao", "kal kar kar class ache?"). agent/core.js hands over the intent and its own helpers (h).
   The counting is lib/tuition.js, the schedule lib/tuition-plan.js. The model only copies the user's words for a day, a time or a
   distance (`when`); what they mean is worked out here, so a day or a distance can't be made up.
   Loaded with the first message about tuition, and only while Tuition is on */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../lib/tuition.js"),require("../lib/tuition-plan.js"),require("../lib/tasks.js"));else root.MoTaAgentTuition=factory(root.MoTaTuition,root.MoTaTuitionPlan,root.MoTaTasks)})(this,function(T,P,R){
"use strict";
/* ---------- reading a day, a time, a length and a distance ---------- */
const re=(src,f)=>new RegExp(("(?<![\\p{L}\\p{M}])(?:"+src+")(?![\\p{L}\\p{M}])").normalize("NFC"),f||"iu"),has=(src)=>{const r=re(src);return s=>r.test(flat(s))};
const flat=s=>String(s??"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6)).normalize("NFC").replace(/\s+/g," ");
const add=(iso,n)=>R.add(iso,n);
// a weekday as people shorten it in a schedule: "shoni shom budh"
const SHORT=["robi|রবি","shom|som|সোম","mongol|মঙ্গল","budh|buddho|বুধ","brihoshpoti|brihospoti|brihos|bristi|বৃহস্পতি","shukro|sukro|shukkur|শুক্র","shoni|soni|sat|শনি"];
const NOW=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const GONE="goto|gato|gelo|last|previous|গত",KAL="kal(?:ke|ker|kei)?|কাল(?:কে|কের|কেই)?",PORSHU="por[uo]?shu(?:r|din)?|porsu(?:r)?|parshu|পরশু(?:র|দিন)?";
// which days a message says. past: a class that was given or missed, so "kal" is yesterday and "shonibar" the last one
function read(text,today,past){
  let s=" "+flat(text)+" ";SHORT.forEach((w,i)=>{s=s.replace(re(w,"giu"),NOW[i])});
  // "1, 3 ar 5 tarikh"
  s=s.replace(/((?:\d{1,2}(?:\s*,\s*|\s+(?:ar|o|and|ও|আর)\s+))+)(\d{1,2})\s*(tarikh|তারিখ)/giu,(m,l,z,w)=>(l.match(/\d+/g)||[]).concat(z).map(n=>n+" "+w).join(" , "));
  s=s.replace(re("(?:"+GONE+")\\s*(?:"+PORSHU+")|day before yesterday","giu"),add(today,-2)).replace(re("(?:"+GONE+")\\s*(?:"+KAL+")|yesterday(?:'s)?","giu"),add(today,-1));
  if(past){
    s=s.replace(re(KAL,"giu"),add(today,-1)).replace(re(PORSHU,"giu"),add(today,-2));
    R.WD.forEach((w,i)=>{s=s.replace(re("(?:("+GONE+")\\s+)?(?:"+w+")(?:\\s*er)?","giu"),(m,g)=>{let d=g?add(today,-1):today;while(T.weekday(d)!==i)d=add(d,-1);return d})});
    s=s.replace(/(?<!\d)(\d{1,2})\s*(?:tarikh(?:e|er)?|তারিখ(?:ে|ের)?)/giu,(m,n)=>{for(let d=today,i=0;i<62;i++,d=add(d,-1))if(+d.slice(8)===+n)return d;return m});
  }
  const r=R.read(s,today);
  // "3 Jan" that was months ago, not next year
  if(past)r.dates=r.dates.map(d=>d>add(today,14)?String(+d.slice(0,4)-1)+d.slice(4):d);
  r.dates=[...new Set(r.dates)].sort();r.week=[...new Set(r.week)];return r;
}
const HR="(?:ghont[ae]?|ghant[ae]?|gont[ae]|hours?|hrs?|ঘণ্টা|ঘন্টা)",MI="(?:minutes?|mins?|minit|minute?r|মিনিট)";
const LEN=[["(?:dedh|derh|der|deer|one and a half|দেড়)\\s*"+HR,90],["(?:arai|adhai|aray|আড়াই)\\s*"+HR,150],["(?:adha|aadha|adh|half an?|half|আধা|আধ)\\s*"+HR,30],["(?:ek|an|one|এক)\\s*"+HR,60],["(?:dui|two|দুই)\\s*"+HR,120]];
// a length of time in a text, in minutes, and the text without it
function length(text){
  let s=flat(text),m=0;const take=(r,f)=>{if(!m)s=s.replace(r,(...a)=>{m=f(...a);return" "})};
  take(re("(\\d+(?:\\.\\d+)?)\\s*(?:ta\\s*)?"+HR+"(?:\\s*(?:ar\\s*)?(\\d+)\\s*"+MI+")?"),(x,h,n)=>Math.round(+h*60)+(+n||0));LEN.forEach(([w,n])=>take(re(w),()=>n));take(re("(\\d+)\\s*(?:ta\\s*)?"+MI),(x,n)=>+n);
  return{m,s};
}
const KM=re("(\\d+(?:\\.\\d+)?)\\s*(?:km|kms|kilo|kilometers?|kilomit[ae]r|কিমি|কি\\.?মি\\.?|কিলো|কিলোমিটার)"),METER=re("(\\d{2,4})\\s*(?:m|meters?|mitar|মিটার)");
function distance(text){const s=flat(text),k=KM.exec(s),t=METER.exec(s),{m}=length(s);return m||k||t?{min:m||0,km:k?+k[1]:t&&!m?Math.round(+t[1]/100)/10:0}:null}
const PARTS=has(Object.values(R.PART).join("|")+"|am|pm|a\\.m\\.|p\\.m\\."),PARTSRC="(?:(?:"+Object.values(R.PART).join("|")+")\\s*)?";
const TA="(?:\\s*(?:ta|tay|tar|টা|টায়|টার))?(?:\\s*(?:am|pm))?",RANGE=new RegExp(("("+PARTSRC+"\\d{1,2}(?:[:.]\\d{2})?"+TA+")\\s*(?:theke|to|till|-|–|থেকে)\\s*("+PARTSRC+"\\d{1,2}(?:[:.]\\d{2})?"+TA+")(?!\\s*(?:tarikh|তারিখ|\\d))").normalize("NFC"),"iu");
/* one time as it's said, in minutes. Nothing said about the part of the day: a lesson is between noon and ten at night, and it says
   that it took it so (guess) */
function clockOf(text,today){
  const s=flat(text).replace(/(\d)\.(\d{2})(?!\d)/g,"$1:$2"),part=PARTS(s),x=part||/\d\s*(?:tay|টায়)/iu.test(s)?s:s.replace(/(\d{1,2}(?:[:.]\d{2})?)(?:\s*(?:ta|tar|টা|টার))?(?![\d:.])/iu,(m,n)=>/[:.]/.test(n)?n.replace(".",":"):n+" tay");
  let a=P.mins(R.read(x,today).time);if(a==null)return null;
  const guess=!part&&a%720>=8*60;if(!part&&a<10*60&&a>=60)a+=720;return{a,guess};
}
// when a class is: "bikal 5 tay", "5 ta theke 6:30", "5 tay 1.5 ghonta"
function times(text,today){
  const{m,s}=length(text),r=RANGE.exec(s);
  if(r){const a=clockOf(r[1],today),b=clockOf(r[2],today);if(a&&b){let e=b.a;while(e<=a.a)e+=720;if(e-a.a<=300)return{t:P.hhmm(a.a),m:e-a.a,guess:a.guess,rest:s.replace(r[0]," ")}}}
  const x=/(?<![\d/-])\d{1,2}(?:[:.]\d{2})?\s*(?:ta|tay|tar|am|pm|a\.m\.|p\.m\.|টা|টায়|টার)(?![\p{L}\p{M}])(?!\s*(?:class|student|din|ক্লাস|দিন))|(?<!\d)\d{1,2}:\d{2}(?!\d)/iu,p=new RegExp((PARTSRC+"(?:"+x.source+")").normalize("NFC"),"iu").exec(s)||new RegExp(("(?:"+Object.values(R.PART).join("|")+")\\s*\\d{1,2}(?:[:.]\\d{2})?(?!\\s*(?:tarikh|তারিখ))").normalize("NFC"),"iu").exec(s)||new RegExp(("\\d{1,2}(?:[:.]\\d{2})?\\s*(?:"+Object.values(R.PART).join("|")+")").normalize("NFC"),"iu").exec(s);
  const a=p&&clockOf(p[0],today);return{t:a?P.hhmm(a.a):"",m,guess:!!(a&&a.guess),rest:p?s.replace(p[0]," "):s};
}

/* ---------- who and which words ---------- */
const NOT=has("(?:hoy|hoi|koi|kori|korai|porai|nei|ney|jai|gelam|gesi|hoye|ashe|ase)\\s*(?:nai|ni|nei)|hoyni|hoini|korini|koraini|poraini|neini|jaini|didn'?t|did not|hoyeni|(?:হয়|করি|করাই|পড়াই|নেই|যাই|হয়ে|আসে)\\s*(?:নাই|নি)|হয়নি|করিনি|করাইনি|পড়াইনি|নেইনি|যাইনি|হলো\\s*না|হল\\s*না|holo\\s*na|hoilo\\s*na");
const WONT=has("(?:porabo|nibo|nebo|korabo|hobe|jabo|porbe|ashbe)\\s*na|cancel(?:led)?|won'?t|(?:পড়াবো|পড়াব|নেবো|নেব|নিবো|নিব|করাবো|হবে|যাবো|যাব|পড়বে)\\s*না|ক্যান্সেল|ক্যানসেল|ক্যান্সাল|বাতিল");
const EACH=has("sob|shob|sobai|shobai|sobgula|sobgulo|shobgula|all|everyone|everybody|সব|সবাই|সবাইকে|সবগুলা|সবগুলো");
const MOVE=has("shift|move|moved|instead|bodle|bodol|bodle|poriborte|jaygay|niye\\s*(?:jao|jabo|nao|aso)|sor(?:ao|iye)|বদলে|বদল|পরিবর্তে|জায়গায়|সরাও|সরিয়ে|নিয়ে\\s*(?:যাও|নাও|আসো)");
// "ajker class kal 4 tay nibo", "shonibar er class robibar 5 tay": the day before "class" gives way to the one after it. null when
// it's two days with a class each
const CLASSES=re("class(?:\\s*(?:ta|ti))?|ক্লাস(?:টা|টি)?","giu"),BOTH=has("ar|o|and|ebong|আর|ও|এবং"),OF=/(?:er|r|'s|এর|ের|র)\s*$/iu;
function shift(text,t){
  const p=flat(text).split(CLASSES);if(p.length!==2||!OF.test(p[0])||BOTH(p[1]))return null;
  const a=read(p[0],t).dates,b=read(p[1],t).dates;return a.length===1&&b.length===1&&a[0]!==b[0]?{from:a[0],to:b[0]}:null;
}
const HOME=has("amar|ammar|nijer|my|amader|home|আমার|নিজের|আমাদের"),CLASH=has("clash(?:es)?|overlap|conflict|eki\\s*(?:time|shomoy)e?|somossa|ক্ল্যাশ|ক্লাশ|একই\\s*(?:সময়|টাইম)ে?|সমস্যা"),
  MONEY=has("payment|beton|fee|fees|salary|taka|baki|bokeya|due|paona|পেমেন্ট|বেতন|টাকা|বাকি|ফি|স্যালারি|পাওনা|বকেয়া"),COUNT=has("koy(?:ta|di?n)|koto(?:\\s*din|\\s*class|\\s*ta|gula)?|how many|count|কয়টা|কয়দিন|কতদিন|কতগুলা|কত"),
  WEEKS=has("week|weekly|shoptah(?:e|er)?|soptah(?:e|er)?|routine|schedule|সপ্তাহ(?:ে|ের)?|রুটিন|শিডিউল"),NEXT=has("next|porer|kobe|কবে|পরের"),FEE=has("tuition|tution|beton|fee|fees|salary|payment|class(?:er)?|poran[oi]r?|টিউশন(?:ের|ির)?|টিউশনি(?:র)?|বেতন|ফি|স্যালারি|পেমেন্ট|ক্লাস(?:ের)?|পড়ানোর");
const going=ctx=>ctx.entries.filter(e=>e.type==="student"&&!(e.till&&e.till<ctx.today)).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
const said=ctx=>(ctx.texts||[]).filter(Boolean),last=ctx=>said(ctx).slice(-1)[0]||"",all=ctx=>said(ctx).join(" . ");
const and=l=>l.length<2?l.join(""):l.slice(0,-1).join(", ")+" and "+l[l.length-1],names=l=>and(l.map(s=>s.name));
const NONE={kind:"answer",text:"You have no students yet. Add one on the Tuition page: More → Tuition → New."};
/* the students a message names. [] when it names nobody. {r}: an answer or a question instead */
function who(raw,intent,ctx,h,field){
  const list=going(ctx);raw=String(raw||"").trim();if(!raw||EACH(raw))return{s:[],each:!!raw};
  const parts=raw.split(/\s*[,،;&+]\s*|\s+(?:ar|and|o|ও|আর|এবং)\s+/iu).map(x=>x.trim()).filter(Boolean),out=[];
  for(const p of parts){
    let m=h.matchByName(list,p,s=>s.name);
    if(m.status==="none"){const q=p.replace(/(?:\s*ke|\s*r|er|কে|ের|র|'s)$/iu,"");if(q&&q!==p)m=h.matchByName(list,q,s=>s.name)}
    if(m.status==="none")return{r:{kind:"answer",text:"There's no student called \u201c"+p+"\u201d. "+(list.length?"Your students: "+list.map(s=>s.name).join(", ")+".":"Nobody is being taught now.")}};
    if(m.status==="many")return{r:h.ask(intent,field||"person",{question:"Which student? (কোন স্টুডেন্ট?)",choices:m.matches.slice(0,8).map(s=>({label:s.name,value:parts.map(x=>x===p?s.name:x).join(", ")}))})};
    if(!out.includes(m.item))out.push(m.item);
  }
  return{s:out};
}
const which=(intent,h,list,more)=>h.ask(intent,"person",{question:"Which student? (কোন স্টুডেন্ট?)",choices:list.slice(0,8).map(s=>({label:s.name,value:s.name})).concat(more&&list.length>1?[{label:"All of them",value:list.map(s=>s.name).join(", ")}]:[])});
/* the days this is about. In a list each line has its own words; alone, whatever the message says. A day the model wrote counts only
   when the message says it */
function days(intent,ctx,past){
  const t=ctx.today,own=intent.when&&(flat(intent.when).toLowerCase().match(/[\p{L}\p{M}\d]+/gu)||[]).every(w=>flat(all(ctx)).toLowerCase().includes(w));
  let r=own?read(intent.when,t,past):null;if(r&&r.dates.length)return r;
  if(!ctx.inList){r=read(last(ctx),t,past);if(!r.dates.length)r=read(all(ctx),t,past)}else r=read("",t,past);
  const d=intent.date,f=read(all(ctx),t,past);if(!r.dates.length&&d){const iso={today:t,yesterday:add(t,-1),day_before_yesterday:add(t,-2)}[d]||d;if(f.dates.includes(iso))r.dates=[iso]}
  return r;
}
// a day the way the user says it, inside an example of what to write: "ajke", "shombar", "12 tarikh"; with of: "ajker", "shombar er"
const SAYD=["robibar","shombar","mongolbar","budhbar","brihospotibar","shukrobar","shonibar"],say=(d,t,of)=>{const w=typeof d==="number"?SAYD[d]:d===t?"ajke":d===T.nextDay(t)?"kal":T.nextDay(d)===t?"gotokal":d>t&&d<=P.daysFrom(t,7)[6]?SAYD[T.weekday(d)]:+d.slice(8)+" tarikh";return of?w==="ajke"?"ajker":w==="kal"?"kalker":w+" er":w};
const dayT=(d,t)=>R.dayText(d,t),inText=(d,t)=>dayT(d,t).replace(/^(Today|Tomorrow|Yesterday)$/,x=>x.toLowerCase()),on=(d,t)=>/^\d/.test(dayT(d,t))||/day$/.test(dayT(d,t))&&!/^(To|Yes)/.test(dayT(d,t))?"on "+dayT(d,t):inText(d,t);
const taught=(s,d)=>(s.classes||[]).includes(d);
// how many there are now: of a count, or in the month
function count(s,ctx,d){const r=T.rounds(s,ctx.entries,ctx.today);if(d||r.length)for(const x of r)if(!x.full&&(!d||!r.some(y=>y.full&&y.classes.includes(d))))return{n:x.taught,of:x.per};const f=d&&r.find(x=>x.classes.includes(d));if(f)return{n:f.taught,of:f.per,full:f};const m=T.month(s,T.monthOf(d||ctx.today),ctx.entries,ctx.today);return{n:m.taught,of:0,m:m.m}}
const countT=(c,t)=>c.of?c.n+" of "+c.of:c.n+" in "+T.monthName(c.m||T.monthOf(t),t);
const KEYS=["classes","days","slots","once","place","ways"];
const step=(s,set)=>({id:s.id,set,expect:Object.assign({type:"student",name:s.name},Object.fromEntries(Object.keys(set).filter(k=>s[k]!==undefined).map(k=>[k,s[k]])))});
const changed=(s,set)=>Object.keys(set).some(k=>JSON.stringify(set[k])!==JSON.stringify(s[k]===undefined?(k==="place"?"":[]):s[k]));
// the students as they'll be once the steps are saved
const after=(entries,steps)=>entries.map(e=>{const l=steps.filter(x=>x.id===e.id);return l.length?l.reduce((o,x)=>Object.assign({},o,x.set),e):e});
const make=(base,ctx,h,o)=>h.preview(Object.assign(base,{type:"tuition",amount:null,date:null,desc:""},o,{warnings:(base.warnings||[]).concat(o.warnings||[])}),ctx);

/* ---------- a class was given, or wasn't ---------- */
function taken(intent,ctx,base,h){
  const list=going(ctx);if(!list.length)return NONE;
  const t=ctx.today,W=who(intent.person||intent.target_text,intent,ctx,h);if(W.r)return W.r;
  const r=days(intent,ctx,true),ds=r.dates.length?r.dates.filter(d=>d<=t):[t];
  if(!ds.length)return{kind:"answer",text:"That day hasn't come yet. Tell me once the class is over, or say \u201c"+(W.s[0]||list[0]).name+" er class "+say(r.dates[0],t)+" 5 tay\u201d to plan it."};
  const n=/(\d+)\s*(?:ta|টা|টি)?\s*(?:class|ক্লাস)/iu.exec(flat(last(ctx)));
  if(n&&+n[1]>1&&+n[1]>ds.length&&W.s.length<2)return{kind:"answer",text:"Which days were they? A class is counted on its date, so say them, like \u201c1, 3 ar 5 tarikh e "+(W.s[0]||list[0]).name+" ke poraisi\u201d."};
  let who1=W.s;
  if(!who1.length){
    const plan=list.filter(s=>ds.some(d=>T.planOn(s,d)&&!taught(s,d)));
    if(plan.length===1||plan.length&&(W.each||h.allMentioned(ctx.texts)))who1=plan;else if(list.length===1)who1=list;else return which(intent,h,plan.length?plan:list,plan.length>0);
  }
  const steps=[],rows=[],ok=[],have=[],done=[];
  for(const s of who1){
    const add1=ds.filter(d=>!taught(s,d)&&(!s.date||d>=s.date));if(!add1.length){have.push(s);continue}
    const classes=add1.reduce((l,d)=>T.toggle(Object.assign({},s,{classes:l}),d),s.classes||[]),x=Object.assign({},s,{classes}),c1=Object.assign({},ctx,{entries:ctx.entries.map(e=>e===s?x:e)}),b=count(s,ctx),full=T.rounds(x,ctx.entries,t).filter(y=>y.full&&y.classes.some(d=>add1.includes(d))).pop(),a=full?{n:full.taught,of:full.per}:count(x,c1);
    steps.push(step(s,{classes}));ok.push({s,d:add1,a,full});
    rows.push(["Student",s.name],[add1.length>1?"Classes":"Class",and(add1.map((d,i)=>i?inText(d,t):dayT(d,t)))],["Count",b.of&&a.of?b.n+" → "+a.n+" of "+a.of:countT(b,t).replace(/^\d+/,m=>m+" → "+a.n)]);
    if(full)rows.push(["Payment",full.leftP?h.fmtTk(full.leftP)+" to collect: "+full.taught+" classes done":"Paid already"]),done.push({s,full});
  }
  if(!steps.length){const s=have[0],early=ds.every(d=>s.date&&d<s.date);return{kind:"answer",text:early?s.name+"\u2019s first day is "+dayT(s.date,t)+", so a class before that isn't counted. Change the day on "+s.name+"\u2019s page with Edit.":and(have.map(x=>x.name+": "+countT(count(x,ctx,ds[ds.length-1]),t)))+". "+(ds.length>1?"Those days are":"The class "+inText(ds[0],t)+" is")+" counted already."}}
  const w=have.map(s=>s.name+"\u2019s class "+inText(ds[0],t)+" is counted already.");
  return make(base,ctx,h,{title:"Class given",steps,rows,warnings:w,line:"Class given: "+ok.map(x=>x.s.name+", "+and(x.d.map(d=>inText(d,t)))+" ("+countT(x.a,t)+")").join("; "),
    said:ok.map(x=>"Counted ✓ "+x.s.name+", "+and(x.d.map(d=>inText(d,t)))+": "+countT(x.a,t)+(x.a.of?" classes":"")+".").join("\n")+done.map(({s,full})=>" "+s.name+"\u2019s "+full.taught+" classes are done"+(full.leftP?": collect "+h.fmtTk(full.leftP)+". The PDF of the dates is on "+s.name+"\u2019s page.":", and it's paid.")).join("")});
}
function off(intent,ctx,base,h){
  const list=going(ctx);if(!list.length)return NONE;
  const t=ctx.today,W=who(intent.person||intent.target_text,intent,ctx,h);if(W.r)return W.r;
  const words=last(ctx),wont=WONT(words)||!NOT(words)&&WONT(all(ctx)),past=!wont&&NOT(words)||!wont&&/remove|delete|minus|komao|kete|badd?|বাদ|মুছে|কমাও|কেটে/iu.test(words);
  let r=days(intent,ctx,past);
  // "kal" can be either way when nothing else tells: the one that has a class
  const hit=(s,d)=>taught(s,d)||!!T.planOn(s,d),pool=W.s.length?W.s:list;
  if(!past&&r.dates.length&&!r.dates.some(d=>pool.some(s=>hit(s,d)))){const q=days(intent,ctx,true);if(q.dates.some(d=>pool.some(s=>taught(s,d))))r=q}
  let ds=r.dates.length?r.dates:[t],who1=W.s;
  if(!who1.length){
    const l=list.filter(s=>ds.some(d=>hit(s,d)));
    if(!l.length)return{kind:"answer",text:"No class is written or planned "+on(ds[0],t)+", so there's nothing to take off."};
    if(l.length===1||W.each||h.allMentioned(ctx.texts))who1=l;else return which(intent,h,l,true);
  }
  // no day said and nothing today: the last one that was written
  if(!r.dates.length&&!wont&&who1.length===1&&!hit(who1[0],t)){const d=(who1[0].classes||[]).filter(x=>x<=t).sort().pop();if(d)ds=[d]}
  const steps=[],rows=[],ok=[],none=[];
  for(const s of who1){
    const gone=ds.filter(d=>taught(s,d)),plan=ds.filter(d=>d>=t&&T.planOn(s,d));if(!gone.length&&!plan.length){none.push(s);continue}
    const set={};if(gone.length)set.classes=(s.classes||[]).filter(d=>!gone.includes(d));if(plan.length)set.once=plan.reduce((x,d)=>Object.assign({},x,P.setOnce(x,d,{off:true},t)),s).once;
    const x=Object.assign({},s,set),c1=Object.assign({},ctx,{entries:ctx.entries.map(e=>e===s?x:e)}),b=gone.length?count(s,ctx,gone[gone.length-1]):count(s,ctx),a=count(x,c1);
    steps.push(step(s,set));ok.push({s,gone,plan,a});
    rows.push(["Student",s.name]);if(gone.length)rows.push(["Taken off",and(gone.map((d,i)=>i?inText(d,t):dayT(d,t)))],["Count",b.of&&a.of?b.n+" → "+a.n+" of "+a.of:countT(b,t).replace(/^\d+/,m=>m+" → "+a.n)]);
    const only=plan.filter(d=>!gone.includes(d));if(only.length)rows.push(["No class",and(only.map((d,i)=>i?inText(d,t):dayT(d,t)))],["Count",countT(a,t)+", as it is"]);
  }
  if(!steps.length)return{kind:"answer",text:and(none.map(s=>s.name+": "+countT(count(s,ctx),t)+(count(s,ctx).of?" classes":"")))+". No class is written or planned "+on(ds[0],t)+", so there's nothing to take off."};
  return make(base,ctx,h,{title:ok.some(x=>x.gone.length)?"Class taken off":"Class cancelled",steps,rows,line:"No class: "+ok.map(x=>x.s.name+", "+and([...new Set(x.gone.concat(x.plan))].sort().map(d=>inText(d,t)))).join("; "),
    said:ok.map(x=>"Done ✓ "+x.s.name+": "+(x.gone.length?"the class "+and(x.gone.map(d=>on(d,t)))+" is taken off":"no class "+and(x.plan.map(d=>on(d,t))))+", "+countT(x.a,t)+(x.a.of?" classes":"")+".").join("\n")});
}

/* ---------- the schedule ---------- */
const clk=n=>P.clock(n),slotT=x=>x.a!=null?clk(x.a)+" – "+clk(x.b):"no time yet";
const clashT=x=>x.clash==="over"?x.s.name+" ("+slotT(x)+") starts before "+x.prev.s.name+" ("+slotT(x.prev)+") is over":"Only "+x.gap+" min between "+x.prev.s.name+" and "+x.s.name+", and the way takes "+x.way.min;
// what goes wrong for these students on those days
function troubles(list,ds,ids,t){
  const out=[];for(const d of ds)for(const x of P.day(list,d).clashes)if(!ids||ids.includes(x.s.id)||ids.includes(x.prev.s.id))out.push({d,x,text:(typeof d==="number"?"Every "+NOW[d]:dayT(d,t))+": "+clashT(x)+"."});
  return out;
}
function time(intent,ctx,base,h){
  const list=going(ctx);if(!list.length)return NONE;
  const t=ctx.today,W=who(intent.person||intent.target_text,intent,ctx,h);if(W.r)return W.r;
  const who1=W.s.length?W.s:W.each||list.length===1?list:null;if(!who1)return which(intent,h,list);
  const own=intent.when&&(flat(intent.when).toLowerCase().match(/[\p{L}\p{M}\d]+/gu)||[]).every(w=>flat(all(ctx)).toLowerCase().includes(w)),src=ctx.inList?own?intent.when:"":last(ctx),full=ctx.inList?src:all(ctx);
  let c=times(own&&times(intent.when,t).t?intent.when:src,t);if(!c.t&&!ctx.inList)c=times(full,t);if(!c.m)c.m=length(src).m||(ctx.inList?0:length(full).m);
  let r=read(own?intent.when:src,t,false);if(!r.dates.length)r=read(src,t,false);if(!r.dates.length)r=read(full,t,false);
  const fixed=r.dates.filter(d=>!r.week.includes(T.weekday(d))||flat(full).includes(d)),s0=who1[0];let wk=r.week,once=[...new Set(fixed)];
  const daily=r.every==="day";if(daily){wk=T.WEEK.slice();once=[]}
  if(!wk.length&&!once.length){
    if(!c.t&&!c.m)return h.ask(intent,"change",{question:"Which days and what time for "+names(who1)+"? Like \u201cshoni, shom, budh bikal 5 tay\u201d.",choices:[]});
    if(!(s0.days||[]).length)return h.ask(intent,"change",{question:"Which days? Like \u201cshoni, shom, budh\u201d, or one date. (কোন কোন দিন?)",choices:[]});
    wk=T.WEEK.filter(d=>s0.days.includes(d));
  }
  const sh=who1.length===1&&(ctx.inList?[src]:said(ctx)).map(x=>shift(x,t)).find(x=>x&&T.planOn(s0,x.from))||null;
  const move=!!sh||MOVE(full)&&who1.length===1&&(wk.length+once.length===2);let from=null,to=null;
  if(sh){from=sh.from;to=sh.to}
  else if(move){const seq=r.dates.length===2?r.dates.slice():[];if(seq.length===2){const a=seq.find(d=>T.planOn(s0,d)),b=seq.find(d=>d!==a);if(a&&b){from=a;to=b}}}
  // one weekday by itself: every week, or only the next one?
  const weekly=daily||r.every==="week"||wk.length>1&&!move||WEEKS(full);
  let scope=once.length&&(!wk.length||sh)?"once":weekly?"week":ctx.scope;
  if(!scope&&wk.length===1&&!move&&!(s0.days||[]).includes(wk[0])&&!(s0.days||[]).length)scope="week";
  if(!scope){const d=from||r.dates.find(x=>wk.includes(T.weekday(x)))||r.dates[0]||t;
    return h.ask(intent,"scope",{question:"Every week, or only this time? (প্রতি সপ্তাহে, নাকি শুধু এবার?)",choices:[{label:from?"Every week":"Every "+NOW[T.weekday(d)],value:"week"},{label:"Only "+dayT(d,t),value:"once"}]})}
  const steps=[],rows=[],ids=who1.map(s=>s.id),w=[],m0=s=>c.m||T.lenOf(s);let line="",ds;
  for(const s of who1){
    const was=from&&T.planOn(s,from),tm=c.t||was&&was.t||"";let set;
    if(from&&scope==="once"){const a=Object.assign({},s,P.setOnce(s,from,{off:true},t));set=P.setOnce(a,to,{t:tm,m:m0(s)},t);ds=[to]}
    else if(from){const a=Object.assign({},s,P.dropWeek(s,[T.weekday(from)]));set=P.setWeek(a,[T.weekday(to)],tm,m0(s));ds=[T.weekday(to)]}
    else if(scope==="once"){ds=once.concat(r.dates.filter(d=>wk.includes(T.weekday(d)))).filter((d,i,l)=>l.indexOf(d)===i).sort();if(ds[0]<t)return{kind:"answer",text:dayT(ds[0],t)+" has passed. To count a class that was given, say \u201c"+s.name+" ke "+say(ds[0],t)+" poraisi\u201d."};
      set=ds.reduce((x,d)=>Object.assign({},x,P.setOnce(x,d,{t:tm||(T.planOn(s,d)||{}).t||"",m:m0(s)},t)),s);set={once:set.once}}
    else{ds=T.WEEK.filter(d=>wk.includes(d));const old=Object.fromEntries((s.slots||[]).map(x=>[x.d,x.t]));set=ds.reduce((x,d)=>Object.assign({},x,P.setWeek(x,[d],tm||old[d]||"",m0(s))),s);set={days:set.days,slots:set.slots}}
    if(!changed(s,set))continue;steps.push(step(s,set));
    const at=tm?clk(tm)+" – "+clk(P.mins(tm)+m0(s)):"No time yet",when=from?(scope==="once"?dayT(from,t)+" → "+dayT(to,t):"Every "+NOW[T.weekday(from)]+" → every "+NOW[T.weekday(to)]):scope==="once"?and(ds.map((d,i)=>i?inText(d,t):dayT(d,t))):ds.length===7?"Every day":"Every "+and(ds.map(d=>NOW[d]));
    rows.push(["Student",s.name],["Day",when],["Time",at],["How long",P.lenText(m0(s))]);line+=(line?"; ":"")+s.name+", "+when.replace(/^(Every|Today|Tomorrow)/,x=>x.toLowerCase())+(tm?", "+clk(tm):"");
  }
  if(!steps.length)return{kind:"answer",text:names(who1)+": that's how the schedule is already."};
  const now=going(Object.assign({},ctx,{entries:after(ctx.entries,steps)})),bad=troubles(now,ds,ids,t);bad.slice(0,3).forEach(x=>w.push("Clash. "+x.text));
  if(bad.length&&who1.length===1&&c.t){const f=P.free(now,now.find(s=>s.id===s0.id),ds.find(d=>bad.some(x=>x.d===d)),m0(s0),P.mins(c.t),ds.includes(t)&&ctx.now?{after:P.mins(ctx.now)}:null);if(f.length)w.push("Free then: "+f.map(clk).join(", ")+".")}
  if(c.guess&&c.t)w.push("I took it as "+clk(c.t)+". Say \u201csokal\u201d or \u201crat\u201d if it isn't.");
  return make(base,ctx,h,{title:"Class time",steps,rows,warnings:w,line:"Class time: "+line,said:"Saved ✓ "+line+"."+(bad.length?" It clashes: "+bad[0].text:"")});
}
function travel(intent,ctx,base,h){
  const list=going(ctx),t=ctx.today;if(!list.length)return NONE;
  const src=ctx.inList?intent.when||"":last(ctx),v0=distance(intent.when&&flat(all(ctx)).toLowerCase().includes(flat(intent.when).toLowerCase())?intent.when:src)||distance(src),place=String(intent.description||"").trim().slice(0,80);
  let a=who(intent.person||intent.target_text,intent,ctx,h);if(a.r&&!HOME(intent.person||""))return a.r;if(a.r)a={s:[]};
  let b={s:[]};const toHome=!intent.to_person||HOME(intent.to_person);if(!toHome){b=who(intent.to_person,intent,ctx,h,"to_person");if(b.r)return b.r}
  let x=a.s[0],y=b.s[0]||a.s[1];if(!x){x=y;y=null}if(!x)return which(intent,h,list);if(y===x)y=null;
  const flatPlace=place&&flat(all(ctx)).toLowerCase().includes(flat(place).toLowerCase())?place:"";
  if(!v0&&!flatPlace)return h.ask(intent,"change",{question:"How far is it from "+(y?x.name+"\u2019s to "+y.name+"\u2019s":"your home to "+x.name+"\u2019s")+"? Like \u201c20 minute\u201d or \u201c3 km\u201d.",choices:[]});
  const steps=[],rows=[];let text="";
  if(flatPlace&&flatPlace!==x.place){steps.push(step(x,{place:flatPlace}));rows.push(["Student",x.name],["Lives in",flatPlace]);text=x.name+" lives in "+flatPlace}
  if(v0){
    const L=after(list,steps),r=P.setWay(L,x.id,y?y.id:P.HOME,v0),s=list.find(e=>e.id===r.s.id),n=after(L,[{id:s.id,set:{ways:r.ways}}]),w=P.way(n,x.id,y?y.id:P.HOME);
    if(changed(s,{ways:r.ways}))steps.push(step(s,{ways:r.ways}));
    const how=w.about?w.km+" km, about "+w.min+" min":w.min+" min"+(w.km?", "+w.km+" km":"");rows.push(["Between",(y?x.name+" and "+y.name:"Your home and "+x.name)],["The way",how]);text+=(text?", and ":"")+(y?x.name+" to "+y.name:"your home to "+x.name)+" is "+how;
  }
  if(!steps.length)return{kind:"answer",text:"That's what I have already: "+text+"."};
  const ids=[x.id].concat(y?[y.id]:[]),before=new Set(troubles(list,T.WEEK,null,ctx.today).map(z=>z.text)),bad=troubles(after(list,steps),T.WEEK,ids,ctx.today).filter(z=>!before.has(z.text));
  return make(base,ctx,h,{title:"Student\u2019s home",steps,rows,warnings:bad.slice(0,3).map(z=>"Clash. "+z.text),line:text[0].toUpperCase()+text.slice(1),said:"Saved ✓ "+text[0].toUpperCase()+text.slice(1)+"."+(bad.length?" Now it clashes: "+bad[0].text+" Say \u201c"+say(bad[0].d,t,1)+" tuition gula shajao\u201d and I'll fit them.":"")});
}
/* "ajker tuition gula time moto shajao", "kal Anika, Mim ar Rafi ke porabo 4 ta theke rat 9 tar moddhe": an order that fits */
function plan(intent,ctx,base,h){
  const list=going(ctx);if(!list.length)return NONE;
  const t=ctx.today,W=who(intent.person||intent.target_text,intent,ctx,h);if(W.r)return W.r;
  const r=days(intent,ctx,false),d=r.dates.find(x=>x>=t)||(r.dates.length?null:t);if(!d)return{kind:"answer",text:"That day has passed."};
  const D=P.day(list,d),planned=D.timed.concat(D.none).filter(x=>!x.took),pick=(W.s.length?W.s.map(s=>planned.find(x=>x.s===s)||{s,m:T.lenOf(s),a:null}):planned).filter(x=>!taught(x.s,d));
  const day1=on(d,t);
  if(!pick.length)return{kind:"answer",text:"No class is planned "+day1+". Say who you'll teach, like \u201c"+say(d,t)+" "+list.slice(0,3).map(s=>s.name).join(", ")+" ke porabo, time ta shajao\u201d."};
  const s=length(last(ctx)).s,rg=RANGE.exec(s);let from=null,until=null;
  if(rg){const a=clockOf(rg[1],t),b=clockOf(rg[2],t);if(a&&b){from=a.a;until=b.a;while(until<=from)until+=720}}
  else{const g=(x,k)=>{const m=new RegExp(x.normalize("NFC"),"iu").exec(s);const c=m&&clockOf(m[1],t);return c?c.a:k},N="("+PARTSRC+"\\d{1,2}(?:[:.]\\d{2})?"+TA+")";from=g(N+"\\s*(?:theke|por|er por|pore|থেকে|পর|পরে)",g("(?:from|after)\\s+"+N,null));until=g(N+"\\s*(?:(?:r|er)\\s*)?(?:moddhe|modhye|age|agei|porjonto|মধ্যে|আগে|পর্যন্ত)",g("(?:by|before|until|till)\\s+"+N,null))}
  // today, a class can't start in the past
  const clock=d===t&&ctx.now?P.mins(ctx.now):null,least=clock!=null?Math.ceil((clock+5)/15)*15:0,A=P.arrange(list,pick.map(x=>({s:x.s,m:x.m,own:x.a})),{from:from!=null?Math.max(from,least):clock!=null?Math.max(least,pick.some(x=>x.a!=null)?Math.min(...pick.filter(x=>x.a!=null).map(x=>x.a)):Math.max(least,17*60)):undefined,until,fresh:from!=null&&pick.every(x=>x.a==null||x.a<from)});
  const steps=[],rows=[["Day",dayT(d,t)]],w=[];
  for(const x of A.list){const p=T.planOn(x.s,d);if(!p||p.t!==P.hhmm(x.a)||p.m!==x.m)steps.push(step(x.s,P.setOnce(x.s,d,{t:P.hhmm(x.a),m:x.m},t)))}
  A.list.forEach((x,i)=>{const q=i?A.list[i-1]:null;if(i||x.way)rows.push([i?"":"Leave home",i?(x.way?x.way.min+" min to "+x.s.name+"\u2019s":"About "+P.GUESS+" min to "+x.s.name+"\u2019s, not told yet"):clk(A.leave)]);rows.push([x.s.name,clk(x.a)+" – "+clk(x.b)+(x.moved?", was "+clk(x.own):"")])});
  if(A.home!=null)rows.push(["Home by",clk(A.home)]);if(A.travel)rows.push(["The way",P.lenText(A.travel)+" in all"]);
  A.unknown.slice(0,2).forEach(([a,b])=>w.push("I don't know how far "+a.name+"\u2019s is from "+b.name+"\u2019s. Say \u201c"+a.name+" theke "+b.name+" er basa 20 minute\u201d."));
  if(until!=null&&A.late)w.push("It ends at "+clk(A.end)+", after the "+clk(until)+" you said. "+(A.list.length>1?"They don't all fit: move one to another day.":""));else if(A.late)w.push("They don't all fit before midnight.");
  const other=planned.filter(x=>!pick.includes(x));if(other.length)troubles(after(list,steps),[d],pick.map(x=>x.s.id),t).filter(z=>other.some(o=>o.s.id===z.x.s.id||o.s.id===z.x.prev.s.id)).slice(0,2).forEach(z=>w.push("Clash. "+z.text));
  const text=A.list.map(x=>x.s.name+" "+clk(x.a)).join(", ");
  if(!steps.length)return{kind:"answer",text:(A.list.length>1?"They fit already ":"One class ")+day1+": "+text+"."+(A.leave!=null?" Leave home at "+clk(A.leave)+".":"")+(w.length?"\n"+w.join("\n"):"")};
  return make(base,ctx,h,{title:"The day\u2019s classes",steps,rows,warnings:w,line:"Classes "+day1+": "+text,said:"Saved ✓ "+dayT(d,t)+": "+text+"."+(A.leave!=null?" Leave home at "+clk(A.leave)+".":"")});
}

/* ---------- asking ---------- */
const dayLines=(D,t)=>D.timed.map(x=>"• "+slotT(x)+" · "+x.s.name+(x.took?" · given":"")+(x.clash?" · clash":x.way?" · "+x.way.min+" min "+(x.prev?"from "+x.prev.s.name+"\u2019s":"from home"):"")).concat(D.none.map(x=>"• "+x.s.name+(x.took?" · given":" · no time yet")));
/* ---------- the way now ---------- */
/* "Anika r basay jete ekhn kotokkhon lagbe?", "rastay jam kemon?", "kokhon ber hobo?": a question for the map (lib/tuition-map.js). Only
   the screen can ask it, so the answer goes back with what to look for (apply.road) and, in case there's no map, what's written */
const LONG=has("k[ou]to\\s*k?kh?[oa]?n|kotok?kh?[oa]n|koto\\s*(?:somoy|shomoy|time|minute?s?|minit|ghonta|deri)|how long|how many minutes|কত\\s*ক্ষ[ণন]|কত\\s*(?:সময়|মিনিট|ঘণ্টা|ঘন্টা|দেরি)"),
  GO=has("jete|jaite|jabo|jawar|pouch\\w*|powch\\w*|rasta\\w*|basa\\w*|bari\\w*|reach|get (?:to|there)|drive|the way|যেতে|যাইতে|যাব|যাবো|যাওয়ার|পৌঁছ[^\\s]*|পৌছ[^\\s]*|রাস্তা[^\\s]*|বাসা[^\\s]*|বাড়ি[^\\s]*"),
  JAM=has("traffic|jam|jaam|jame|ট্রাফিক|জ্যাম[^\\s]*|যানজট[^\\s]*"),OUT=has("(?:kokhon|koytay|kotay|kokhn|when)\\s*(?:\\S+\\s+){0,2}(?:ber|rowna|rawna|leave|baher)(?:\\s*ho\\w*)?|(?:কখন|কয়টায়)\\s*(?:\\S+\\s+){0,2}(?:বের|রওনা)");
const isWay=t=>LONG(t)&&GO(t)||JAM(t)||OUT(t);
// the model may have read it as a distance to write down, or as something MoTa can't do
const wayIntent=(i,text)=>isWay(text)&&!distance(text)&&(["unsupported","app_help","help"].includes(i.action)||i.action==="set_travel"&&!i.when)?Object.assign({},i,{action:"query",query_kind:"classes",person:[i.person,i.to_person].filter(Boolean).join(", ")||null}):i;
function road(q,ctx,h,W,d,list){
  const t=last(ctx);if(!isWay(t)||d&&d<ctx.today)return null;const[a,b]=W.s,pair=!!b&&re("theke|thika|from|থেকে").test(flat(t)),s=pair?b:a;
  // whoever is named before "theke" is where it starts; after an English "from", whoever comes first
  let from=pair?a:null,to=s;if(pair){const f=flat(t).toLowerCase(),at=x=>f.indexOf(String(x.name).toLowerCase()),eng=/\bfrom\b/.test(f),i=f.search(re("theke|thika|from|থেকে")),pa=at(a),pb=at(b);if(pb>=0&&(eng?pb>i&&(pa<i||pb<pa):pb<i&&(pa>i||pa<0))){from=b;to=a}}
  const w=to&&P.way(list,from?from.id:P.HOME,to.id);
  return{id:to?to.id:"",from:from?from.id:"",d:d&&d>ctx.today?d:"",out:OUT(t),written:w?"You wrote "+P.lenText(w.min)+(w.about?" (about, "+w.km+" km)":"")+" from "+(from?from.name+"'s home":"home")+" to "+to.name+"'s.":""};
}
/* x: what the map said ({s, r, x, c, from, mode, heavy} or {code}). In words. No road and no place is named to the model: this is for the screen */
function roadText(x,w,today){
  const n=x.s&&x.s.name,ON="For the time with the traffic, turn on the map: Tuition → How long is the way now?",old=w.written?w.written+" ":"",go={act:"tab:tuition",n:"Tuition"};
  if(x.code==="none")return{text:"No class is left today. Say whose home, like \u201cAnika r basay jete kotokkhon lagbe?\u201d."};
  if(x.code==="off")return{text:old+ON,go};
  if(x.code==="noplace")return{text:old+"I don't know where "+n+" lives. Write the area or the exact spot: Tuition → Schedule → Homes and the way.",go};
  if(x.code)return{text:old+(x.text||"Google Maps couldn't answer right now. Try again."),err:!old};
  if(x.r.here)return{text:"You're at "+n+"'s home already."};
  const r=x.r,foot=x.mode==="WALK",from=x.from==="here"?"":x.from==="home"?" from your home":" from "+x.from+"'s",L=[(x.d?"About ":"")+P.lenText(r.min)+" to "+n+"'s home"+from+(x.d?" "+on(x.d,today)+" around "+clk(x.at):" now")+(foot?", on foot":x.heavy?", the traffic is heavy":", with the traffic")+"."];
  L.push((r.min!==r.usual&&!foot?"Without traffic it's "+P.lenText(r.usual)+". ":"")+r.km+" km"+(r.via?", by "+r.via:"")+"."+(x.w&&x.w.about?" I only know the area, "+x.w.area+", so this is about.":""));
  if(x.x&&!w.from)L.push("The class is at "+clk(x.x.a)+". "+(x.c.late&&!x.d?"Leave now: you'd be "+P.lenText(x.c.late)+" late.":!x.d&&x.c.leave-(x.c.there-r.min)<=5?"Leave now.":"Leave by "+clk(x.c.leave)+"."));
  else if(!x.d)L.push("You'd be there by "+clk(x.c.there)+".");
  return{text:L.join("\n"),basis:"Google Maps, just now. Traffic changes, so ask again before you leave."};
}

function query(q,ctx,h){
  const list=going(ctx),t=ctx.today,words=last(ctx),basis="Your Tuition page: the classes you tapped, the class days and times you set. Travel times are the ones you told MoTa.";if(!list.length)return{text:NONE.text};
  const W=who(q.person||q.target_text,q,ctx,h);if(W.r)return{text:W.r.text||W.r.question+" "+W.r.choices.map(c=>c.label).join(", ")};
  const r=q.when?read(q.when,t,false):read(words,t,false),d=r.dates[0]||(q.period==="today"?t:""),week=WEEKS(words)||q.period==="this_week",to=road(q,ctx,h,W,d,list),late=list.map(s=>({s,o:T.owed(s,ctx.entries,t)})).filter(x=>x.o.length);
  const due=x=>x.s.name+" · "+x.o.map(y=>h.fmtTk(y.leftP)+" for "+(y.full?y.taught+" classes ("+dayT(y.from,t)+" to "+dayT(y.to,t)+")":T.monthName(y.m,t))).join(", ");
  if(to){const t1=to.written||(to.id?"I don't know how long the way to "+list.find(s=>s.id===to.id).name+"'s home takes.":"");return{basis,text:t1||"I don't know how long the way takes.",apply:{road:to}}}
  if(CLASH(words)){
    const ds=d?[d]:P.daysFrom(t,7),bad=troubles(list,ds,W.s.length?W.s.map(s=>s.id):null,t),D=ds.map(x=>P.day(list,x)),un=D.reduce((n,x)=>n+x.unknown,0);
    return{basis,text:(bad.length?(bad.length===1?"One clash":bad.length+" clashes")+" "+(d?on(d,t):"in the next 7 days")+":\n"+bad.slice(0,8).map(x=>"• "+x.text).join("\n")+"\nSay \u201c"+say(bad[0].d,t,1)+" tuition gula shajao\u201d and I'll fit them.":"No clash "+(d?on(d,t):"in the next 7 days")+".")+(un?"\nI don't know "+(un===1?"one of the ways":un+" of the ways")+" between their homes, so those aren't checked.":"")};
  }
  if(W.s.length){
    const L=W.s.map(s=>{
      const c=count(s,ctx),n=P.daysFrom(t,15).find(x=>T.planOn(s,x)&&!taught(s,x)),p=n&&T.planOn(s,n),o=late.find(x=>x.s===s),lastD=(s.classes||[]).filter(x=>x<=t).sort().slice(-5);
      const when=T.WEEK.filter(x=>(s.days||[]).includes(x)).map(x=>{const y=(s.slots||[]).find(z=>z.d===x);return NOW[x].slice(0,3)+(y&&y.t?" "+clk(y.t):"")}).join(", ");
      return[s.name+": "+countT(c,t)+(c.of?" classes":""),o&&"To collect: "+due(o).replace(s.name+" · ",""),n&&"Next class: "+dayT(n,t)+(p.t?", "+clk(p.t):""),when&&"Every week: "+when,lastD.length&&"Last given: "+lastD.map(x=>dayT(x,t)).join(", "),s.place&&"Lives in "+s.place].filter(Boolean).join("\n")});
    if(d&&!COUNT(words)&&!MONEY(words)){const on1=W.s.map(s=>{const p=T.planOn(s,d);return s.name+" "+on(d,t)+": "+(taught(s,d)?"given":p?p.t?clk(p.t)+" – "+clk(P.mins(p.t)+p.m):"a class, no time yet":"no class")});return{text:on1.join("\n"),basis}}
    return{text:L.join("\n\n"),basis};
  }
  if(MONEY(words)&&!d)return{basis,text:late.length?"To collect:\n"+late.map(x=>"• "+due(x)).join("\n"):"No one owes a fee right now."};
  if(COUNT(words)&&!d&&!week&&!NEXT(words)||EACH(words)&&!d&&!week)return{basis,text:"Classes now:\n"+list.map(s=>{const c=count(s,ctx);return"• "+s.name+": "+countT(c,t)+(c.of?" classes":"")}).join("\n")};
  if(week){const l=P.daysFrom(t,7).map(x=>P.day(list,x)).filter(x=>x.n);return{basis,text:l.length?"The next 7 days:\n"+l.map(x=>dayT(x.d,t)+"\n"+dayLines(x,t).join("\n")).join("\n"):"No class is planned in the next 7 days."}}
  let x=P.day(list,d||t);if(!x.n&&!d){const n=P.daysFrom(t,15).find(y=>P.day(list,y).n);if(n)return{basis,text:"No class is planned today. Next, "+inText(n,t)+":\n"+dayLines(P.day(list,n),t).join("\n")}}
  if(!x.n)return{basis,text:"No class is planned "+on(d||t,t)+"."};
  const first=x.timed[0];return{basis,text:x.n+" "+(x.n===1?"class":"classes")+" "+on(x.d,t)+":\n"+dayLines(x,t).join("\n")+(first&&first.leave!=null&&!first.took?"\nLeave home at "+clk(first.leave)+".":"")+(x.clashes.length?"\n"+x.clashes.map(y=>"Clash: "+clashT(y)+".").join("\n")+"\nSay \u201c"+say(x.d,t,1)+" tuition gula shajao\u201d and I'll fit them.":"")};
}
/* "Anika beton 5000 dilo": the earning is that student's fee, for the classes that are done or the month that isn't paid. Only when the
   person is a student by name and the message is about a fee, or the amount is just what's due */
function fee(draft,intent,ctx,h){
  const list=going(ctx);if(!list.length||!intent.person)return draft;const m=h.matchByName(list,intent.person,s=>s.name);if(m.status!=="one")return draft;
  const s=m.item,o=T.owed(s,ctx.entries,ctx.today),due=o.find(x=>x.full)||o[0],open=T.rounds(s,ctx.entries,ctx.today).find(x=>!x.full&&x.leftP),x=due||open||T.month(s,T.monthOf(draft.date),ctx.entries,ctx.today);
  if(!FEE(all(ctx)+" "+(intent.description||""))&&!(x.leftP&&draft.amount===x.leftP))return draft;
  draft.fee1={studentId:s.id,forMonth:x.m};draft.feeOf=s.name+", "+(x.per?(x.full?x.taught+" classes, "+dayT(x.from,ctx.today)+" to "+dayT(x.to,ctx.today):"this count of "+x.per+" classes, early"):T.monthName(x.m,ctx.today));
  draft.party=s.name;if(!draft.desc)draft.desc="Tuition fee";if(x.leftP&&draft.amount<x.leftP)draft.warnings.push(h.fmtTk(x.leftP-draft.amount)+" of "+s.name+"\u2019s fee will still be left.");
  return draft;
}
return{taken,off,time,travel,plan,query,fee,after,read,length,distance,times,KEYS,troubles,isWay,wayIntent,roadText};
});
