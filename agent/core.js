/* MoTa agent core: intent schema, validation, drafts, queries and ledger writes.
   Pure functions shared by the app (browser global MoTaAgent) and the local agent service (Node).
   The model only ever produces an intent; everything that touches money is decided here. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(()=>require("../lib/project.js"),()=>require("../lib/accounts.js"),()=>require("./tasks.js"),()=>require("./tuition.js"));
  else root.MoTaAgent=factory(()=>root.MoTaProject,()=>root.MoTaAccounts,()=>root.MoTaAgentTasks,()=>root.MoTaAgentTuition)})(this,function(getPJ,getAC,getTK,getTU){
"use strict";

/* ---------- money: integer poisha everywhere ---------- */
const MAX_POISHA=1e13; // 100 billion taka
function toPoisha(x){
  if(typeof x!=="number"||!Number.isFinite(x))return NaN;
  const p=Math.round(x*100);
  if(Math.abs(x*100-p)>1e-6)return NaN; // more than 2 decimals
  return p;
}
// stored amounts may carry float noise from older entries, so round each one to poisha
const entryPoisha=e=>Math.round((+(e&&e.amount)||0)*100);
const sumPoisha=list=>list.reduce((s,e)=>s+entryPoisha(e),0);
function parseExprPoisha(str){
  const s=normDigits(String(str??"")).replace(/,/g,"").trim();
  if(!/^[-+]?\s*\d*\.?\d+(\s*[-+]\s*\d*\.?\d+)*$/.test(s))return NaN;
  let t=0,bad=false;
  s.replace(/([-+]?)\s*(\d*\.?\d+)/g,(_,sg,n)=>{const p=toPoisha(parseFloat(n));if(isNaN(p))bad=true;t+=(sg==="-"?-1:1)*p});
  return bad?NaN:t;
}
const fmtTk=p=>"৳"+(p/100).toLocaleString("en-IN",{maximumFractionDigits:2});

/* ---------- text ---------- */
function normDigits(s){return String(s??"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6))}
/* numbers written in words, as people type or say them: "তেরোশো" 1300, "পনেরশো" 1500, "দেড় হাজার" 1500, "সাড়ে তিন হাজার" 3500,
   "thirteen hundred", "থার্টিন হান্ড্রেড" (English said into the Bangla mic), "panchsho", "১৫ হাজার" 15000.
   Words only become digits when they are clearly money: hundred, thousand or lakh is in them, taka follows them, or they are
   the whole message ("পঁচিশ" answering "How much?"). So "দুই বার" (twice) and "eta noy" (it isn't) stay words. */
const NW_NUM=new Map(),NW_FUSE=new Map(),NW_HUN=new Set(),NW_BIG=new Map(),NW_FRAC=new Map();
const nwKey=w=>String(w).normalize("NFC").toLowerCase();
const NW_BN=[["এক",1],["দুই",2],["দুই",2],["দু",2],["তিন",3],["চার",4],["পাঁচ",5],["ছয়",6],["ছয়",6],["ছ",6],["সাত",7],["আট",8],["নয়",9],["নয়",9],["দশ",10],
  ["এগারো",11],["এগার",11],["বারো",12],["বার",12],["তেরো",13],["তের",13],["চৌদ্দ",14],["চোদ্দ",14],["পনেরো",15],["পনের",15],["ষোলো",16],["ষোল",16],
  ["সতেরো",17],["সতের",17],["আঠারো",18],["আঠার",18],["উনিশ",19],["ঊনিশ",19],["বিশ",20],["কুড়ি",20],["একুশ",21],["বাইশ",22],["তেইশ",23],["চব্বিশ",24],
  ["পঁচিশ",25],["পচিশ",25],["ছাব্বিশ",26],["সাতাশ",27],["আঠাশ",28],["ঊনত্রিশ",29],["উনত্রিশ",29],["ত্রিশ",30],["তিরিশ",30],["একত্রিশ",31],["বত্রিশ",32],
  ["তেত্রিশ",33],["চৌত্রিশ",34],["পঁয়ত্রিশ",35],["ছত্রিশ",36],["সাঁইত্রিশ",37],["আটত্রিশ",38],["ঊনচল্লিশ",39],["উনচল্লিশ",39],["চল্লিশ",40],
  ["একচল্লিশ",41],["বিয়াল্লিশ",42],["তেতাল্লিশ",43],["চুয়াল্লিশ",44],["পঁয়তাল্লিশ",45],["ছেচল্লিশ",46],["সাতচল্লিশ",47],["আটচল্লিশ",48],
  ["ঊনপঞ্চাশ",49],["উনপঞ্চাশ",49],["পঞ্চাশ",50],["একান্ন",51],["বাহান্ন",52],["বায়ান্ন",52],["তিপ্পান্ন",53],["চুয়ান্ন",54],["পঞ্চান্ন",55],["ছাপ্পান্ন",56],
  ["সাতান্ন",57],["আটান্ন",58],["ঊনষাট",59],["উনষাট",59],["ষাট",60],["একষট্টি",61],["বাষট্টি",62],["তেষট্টি",63],["চৌষট্টি",64],["পঁয়ষট্টি",65],
  ["ছেষট্টি",66],["সাতষট্টি",67],["আটষট্টি",68],["ঊনসত্তর",69],["উনসত্তর",69],["সত্তর",70],["একাত্তর",71],["বাহাত্তর",72],["তিয়াত্তর",73],
  ["চুয়াত্তর",74],["পঁচাত্তর",75],["ছিয়াত্তর",76],["সাতাত্তর",77],["আটাত্তর",78],["ঊনআশি",79],["উনআশি",79],["আশি",80],["একাশি",81],
  ["বিরাশি",82],["তিরাশি",83],["চুরাশি",84],["পঁচাশি",85],["ছিয়াশি",86],["সাতাশি",87],["অষ্টআশি",88],["অষ্টাশি",88],["ঊননব্বই",89],
  ["উননব্বই",89],["নব্বই",90],["একানব্বই",91],["বিরানব্বই",92],["তিরানব্বই",93],["চুরানব্বই",94],["পঁচানব্বই",95],["ছিয়ানব্বই",96],
  ["সাতানব্বই",97],["আটানব্বই",98],["নিরানব্বই",99],["দেড়",1.5],["আড়াই",2.5]];
const NW_LATIN=[["ek",1],["dui",2],["du",2],["tin",3],["char",4],["panch",5],["pach",5],["paach",5],["paanch",5],["choy",6],["chhoy",6],["choi",6],
  ["sat",7],["saat",7],["at",8],["aat",8],["noy",9],["noi",9],["dosh",10],["dos",10],["egaro",11],["baro",12],["tero",13],["choddo",14],["chouddo",14],
  ["ponero",15],["ponoro",15],["sholo",16],["solo",16],["shotero",17],["sotero",17],["atharo",18],["unish",19],["bish",20],["bis",20],["pochish",25],
  ["ponchish",25],["tirish",30],["trish",30],["chollish",40],["ponchash",50],["shat",60],["shaat",60],["sottor",70],["ashi",80],["nobboi",90],
  ["der",1.5],["dedh",1.5],["arai",2.5],["adai",2.5]];
NW_BN.concat(NW_LATIN,[
  // English said into the Bangla mic comes out in Bangla letters
  ["ওয়ান",1],["টু",2],["থ্রি",3],["ফোর",4],["ফাইভ",5],["সিক্স",6],["সেভেন",7],["এইট",8],["নাইন",9],["টেন",10],["ইলেভেন",11],["টুয়েলভ",12],
  ["টোয়েলভ",12],["থার্টিন",13],["থারটিন",13],["ফোর্টিন",14],["ফোরটিন",14],["ফিফটিন",15],["সিক্সটিন",16],["সেভেনটিন",17],["এইটিন",18],
  ["নাইনটিন",19],["টুয়েন্টি",20],["টোয়েন্টি",20],["থার্টি",30],["থারটি",30],["ফোর্টি",40],["ফোরটি",40],["ফিফটি",50],["সিক্সটি",60],
  ["সেভেনটি",70],["এইটি",80],["নাইনটি",90],
  ["one",1],["two",2],["three",3],["four",4],["five",5],["six",6],["seven",7],["eight",8],["nine",9],["ten",10],["eleven",11],["twelve",12],
  ["thirteen",13],["fourteen",14],["fifteen",15],["sixteen",16],["seventeen",17],["eighteen",18],["nineteen",19],["twenty",20],["thirty",30],
  ["forty",40],["fourty",40],["fifty",50],["sixty",60],["seventy",70],["eighty",80],["ninety",90]]).forEach(([w,v])=>NW_NUM.set(nwKey(w),v));
// a number and "hundred" in one word: "তেরোশো", "পাঁচশ", "দুশো", "দেড়শো", "panchsho"
NW_BN.forEach(([w,v])=>["শো","শ","শত"].forEach(h=>NW_FUSE.set(nwKey(w+h),v)));
NW_LATIN.forEach(([w,v])=>["sho","shoo"].forEach(h=>NW_FUSE.set(w+h,v)));
["শো","শ","শত","sho","shoo","hundred","hundreds","হান্ড্রেড","হানড্রেড"].forEach(w=>NW_HUN.add(nwKey(w)));
[["হাজার",1e3],["hajar",1e3],["hazar",1e3],["thousand",1e3],["থাউজেন্ড",1e3],["থাউজ্যান্ড",1e3],["থাউজেন্ট",1e3],["লাখ",1e5],["লক্ষ",1e5],
  ["lakh",1e5],["lac",1e5],["lakhs",1e5],["কোটি",1e7],["koti",1e7],["crore",1e7],["million",1e6],["মিলিয়ন",1e6]].forEach(([w,v])=>NW_BIG.set(nwKey(w),v));
[["সাড়ে",.5],["sare",.5],["share",.5],["saare",.5],["সোয়া",.25],["shoa",.25],["sowa",.25],["পৌনে",-.25],["poune",-.25]].forEach(([w,v])=>NW_FRAC.set(nwKey(w),v));
const NW_CUR=new Set(["৳","taka","tk","tka","bdt","takar","টাকা","টাকার"].map(nwKey));
function nwClass(t){
  if(/^\d/.test(t))return{k:"num",v:Number(t.replace(/,/g,"")),digit:true};
  const w=nwKey(t);
  if(NW_NUM.has(w))return{k:"num",v:NW_NUM.get(w)};
  if(NW_FUSE.has(w))return{k:"fuse",v:NW_FUSE.get(w)};
  if(NW_HUN.has(w))return{k:"hun"};
  if(NW_BIG.has(w))return{k:"big",v:NW_BIG.get(w)};
  if(NW_FRAC.has(w))return{k:"frac",v:NW_FRAC.get(w)};
  return null;
}
function normNumbers(s){
  // only the words that become digits change; everything else stays exactly as written
  const tk=normDigits(s).match(/\d+(?:,\d{2,3})*(?:\.\d+)?|[\p{L}\p{M}]+|\s+|[^]/gu)||[];
  const sig=[];tk.forEach((t,i)=>{if(!/^\s+$/.test(t))sig.push(i)});   // the tokens that aren't spaces
  const out=tk.slice();
  for(let a=0;a<sig.length;a++){
    const c0=nwClass(tk[sig[a]]);
    if(!c0||c0.k==="hun"||c0.k==="big")continue;
    let total=0,cur=null,frac=0,last=null,lastD=false,end=-1,words=false,mul=false;
    for(let b=a;b<sig.length;b++){
      // "twenty-five": a hyphen joins two number words that touch it
      if(tk[sig[b]]==="-"&&b>a&&sig[b-1]===sig[b]-1&&sig[b+1]===sig[b]+1&&last==="num"&&nwClass(tk[sig[b+1]])?.k==="num")continue;
      const c=nwClass(tk[sig[b]]);if(!c)break;
      if(c.digit&&b>a&&last!=="frac")break;   // "১৫ হাজার ২ তারিখে" is 15000 on the 2nd, not 15002
      if(c.k==="num"){
        if(cur===null)cur=c.v;
        else if(last==="hun"&&c.v<100)cur+=c.v;                    // "পাঁচশো পঞ্চাশ", "fifteen hundred fifty"
        else if(last==="num"&&!c.digit&&!lastD&&cur>=20&&cur<100&&cur%10===0&&c.v<10&&Number.isInteger(c.v))cur+=c.v;   // "twenty five"
        else break;
      }else if(c.k==="fuse"){if(cur!==null)break;cur=(c.v+frac)*100;frac=0;mul=true}
      else if(c.k==="hun"){if(cur===null||last!=="num")break;cur=(cur+frac)*100;frac=0;mul=true}
      else if(c.k==="big"){if(cur===null)break;total+=(cur+frac)*c.v;cur=null;frac=0;mul=true}
      else{if(cur!==null||frac)break;frac=c.v}
      if(!c.digit)words=true;
      last=c.k==="fuse"?"hun":c.k;lastD=!!c.digit;
      if(c.k!=="frac")end=b;
    }
    if(end<0||!words)continue;
    // "amar share 500 taka" is a share, not সাড়ে; and nobody says সাড়ে 500
    if(frac&&!mul&&(cur>=100||/^share$/i.test(tk[sig[a]])))continue;
    const value=Math.round((total+(cur===null?0:cur+frac))*100)/100;
    if(!(value>0))continue;
    const next=sig[end+1]!=null?nwKey(tk[sig[end+1]]):"";
    const rest=sig.filter((i,k)=>k<a||k>end).map(i=>nwKey(tk[i])).filter(t=>!NW_CUR.has(t)&&/[\p{L}\p{N}]/u.test(t));
    if(!(mul||NW_CUR.has(next)||!rest.length))continue;
    out[sig[a]]=String(value);for(let k=sig[a]+1;k<=sig[end];k++)out[k]="";
    a=end;
  }
  return out.join("");
}
const MULT=/(\d)\s*k\b|hazar|hajar|হাজার|thousand|lakh|lac|লাখ|লক্ষ|crore|koti|কোটি/i;
function numbersIn(text){return (normNumbers(text).replace(/(\d),(\d)/g,"$1$2").match(/\d+(?:\.\d+)?/g)||[]).map(Number)}
// true when the amount (in poisha) was actually written by the user, directly, in words or as N thousand/lakh/crore
function amountMentioned(p,texts){
  if(texts.seen&&texts.seen.has(p))return true;   // Agent mode: MoTa itself just looked this amount up
  const all=texts.join("\n"),nums=numbersIn(all),hasMult=MULT.test(normNumbers(all));
  return nums.some(n=>{
    const c=[n];if(hasMult)c.push(n*1000,n*1e5,n*1e7);
    return c.some(v=>Math.round(v*100)===p);
  });
}

/* ---------- dates (app timezone = the browser's local time, same as the rest of MoTa) ---------- */
const ISO_RE=/^\d{4}-\d{2}-\d{2}$/;
function validISO(s){
  if(typeof s!=="string"||!ISO_RE.test(s))return false;
  const[y,m,d]=s.split("-").map(Number),dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function addDays(iso,n){const[y,m,d]=iso.split("-").map(Number);return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10)}
function localToday(now){const d=now||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
const DATE_WORDS={
  today:/\b(today'?s?|aj|aaj|ajk[e]?|aajke|aa?jk?er)\b|আজ/i,
  yesterday:/\b(yesterday'?s?|gotokal|gotkal|goto\s*kal|gotokaal|goto\s*kaler|gotokaler)\b|গতকাল|গত\s*কাল/i,
  day_before_yesterday:/\b(porshu|porsu|porshur|porsur|day before yesterday)\b|পরশু/i
};
// resolve the model's date token; only accept it if the user actually said something that supports it
function resolveDate(tok,texts,today){
  if(tok==null)return null;
  const all=texts.join("\n");
  if(tok in DATE_WORDS){
    if(!DATE_WORDS[tok].test(all))return null;
    return addDays(today,{today:0,yesterday:-1,day_before_yesterday:-2}[tok]);
  }
  if(validISO(tok)&&numbersIn(all).includes(+tok.slice(8,10)))return tok;
  return null;
}

// a reply that is only a date: "Nov 10", "১০ নভেম্বর", "সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ", "10/11", "gotokal" -> ISO, else null
const MONTH_IX={};
[["jan","january","জানুয়ারি","জানুয়ারী"],["feb","february","ফেব্রুয়ারি","ফেব্রুয়ারী"],["mar","march","মার্চ"],["apr","april","এপ্রিল"],["may","মে"],
  ["jun","june","জুন"],["jul","july","জুলাই"],["aug","august","আগস্ট","অগাস্ট","আগষ্ট"],["sep","sept","september","সেপ্টেম্বর"],["oct","october","অক্টোবর"],
  ["nov","november","নভেম্বর"],["dec","december","ডিসেম্বর"]].forEach((a,i)=>a.forEach(w=>MONTH_IX[nwKey(w)]=i+1));
const DATE_FILL=new Set(["sob","shob","sobgula","sobgulai","sobgulo","sobguloi","shobgula","shobgulai","sobi","shobi","egula","eigula","egulo","eigulo",
  "hocche","hoche","hobe","holo","hoilo","chilo","silo","tarikh","tarikhe","tarik","tarike","date","dated","e","er","ei","ta","te","din","dine","all","of","them",
  "these","those","are","is","was","were","on","the","it","its","for","everything","every","each","one","st","nd","rd","th","ki","to","toh","ar","and","same",
  "সব","সবগুলা","সবগুলাই","সবগুলো","সবগুলোই","সবগুলি","সবই","সবকটা","সবকটাই","গুলা","গুলো","এগুলা","এগুলো","এইগুলা","এইগুলো","হচ্ছে","হবে","হলো","হল",
  "ছিল","ছিলো","তারিখ","তারিখে","তারিখের","তারিখই","এ","ই","ও","এর","র","দিন","দিনে","টা","তে","কে","একই","শে","লা","রা","ঠা","তো"].map(nwKey));
function dateIn(text,today){
  let s=normDigits(String(text??"")).normalize("NFC").toLowerCase(),found=[];
  const ty=+today.slice(0,4);
  const mk=(y,m,d)=>{let yy=y==null?ty:y<100?2000+y:y,iso=yy+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0");
    if(y==null&&validISO(iso)&&iso>addDays(today,60)){yy--;iso=yy+"-"+iso.slice(5)}   // "Dec 28" said in January is last December
    found.push(validISO(iso)?iso:"bad");return " "};
  s=s.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g,(m,y,mo,d)=>mk(+y,+mo,+d));
  s=s.replace(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/g,(m,d,mo,y)=>mk(y?+y:null,+mo,+d));
  for(const[k,re]of Object.entries(DATE_WORDS))s=s.replace(new RegExp(re.source,"gi"),()=>{found.push(addDays(today,{today:0,yesterday:-1,day_before_yesterday:-2}[k]));return " "});
  let month=[],day=[],year=[];
  for(const t of s.match(/[\p{L}\p{M}]+|\d+|[^\s\p{P}]/gu)||[]){
    const w=nwKey(t),bm=w.replace(/(ের|এর|ে|এ|র)$/u,"");
    if(MONTH_IX[w]||MONTH_IX[bm])month.push(MONTH_IX[w]||MONTH_IX[bm]);
    else if(/^\d{1,2}$/.test(w)&&+w>=1&&+w<=31)day.push(+w);
    else if(/^\d{4}$/.test(w)&&+w>=2000&&+w<=2100)year.push(+w);
    else if(!DATE_FILL.has(w))return null;              // something else is in the message: the model reads it
  }
  if(month.length||day.length||year.length){
    if(month.length!==1||day.length!==1||year.length>1)return null;
    mk(year.length?year[0]:null,month[0],day[0]);
  }
  return found.length===1&&found[0]!=="bad"?found[0]:null;
}

/* ---------- intent schema (AI-003) ---------- */
const ACTIONS=["add_earning","add_expense","add_loan_given","add_loan_taken","loan_repayment","add_project_cost","add_project_income",
  "add_transfer","add_account","set_balance","add_emi","add_project","add_meals","add_payment","mess_next_month","edit_entry","delete_entry",
  "add_many","set_budget","add_recurring","bulk_edit","bulk_delete","set_account_total","open_page","split_expense","undo_last","repeat_entry","offset_loans","download",
  "add_goal","goal_deposit","plan_budgets","plan_salary","set_summary","add_task","finish_task","class_taken","class_off","set_class_time","set_travel","plan_day",
  "query","cancel","help","app_help","unsupported"];
const MORE_ACTIONS=["add_transfer","add_account","set_balance","add_emi","add_project","add_meals","add_payment","mess_next_month","edit_entry","delete_entry",
  "set_budget","add_recurring","bulk_edit","bulk_delete"];
const PERIODS=["today","yesterday","this_week","last_week","this_month","last_month","last_3_months","last_6_months","this_year","all","custom"];
const UNSUPPORTED=["receivable","bulk","other"];
const QUERY_KINDS=["summary","money_left","loans","project_profit","balances","emis","project_status","list","top_spending","compare","budget","upcoming","savings_plan",
  "how_counted","forecast","person","trend","income_sources","duplicates","regulars","by_account","reminder_text","month_report","can_afford","last_time","spending_pattern","save_tips","goals","tasks","classes"];
// pages the agent can open ("expense page khulo", "bKash er page dekhao")
const PAGES=["home","earning","expense","loan","project","mess","accounts","history","tasks","settings","more","tuition","schedule","shop","claims","live","work"];
const TARGET_KINDS=["earning","expense","loan","project_cost","transfer","emi","account","project","budget","recurring","goal","task","all"];
// what one line of a message with several entries can be ("lunch 120, rickshaw 40, Rahim ke 1000 dhar")
const ITEM_ACTIONS=["add_expense","add_earning","add_loan_given","add_loan_taken","loan_repayment","add_project_cost","add_project_income","add_transfer","add_task","finish_task","class_taken","class_off","set_class_time","set_travel"];
const MAX_ITEMS=20;
const ITEM_FIELDS={
  action:{enum:ITEM_ACTIONS,required:true},
  amount:{type:"number"},
  amount_expr:{type:"string",max:200},
  date:{type:"string",max:20},
  description:{type:"string",max:200},
  person:{type:"string",max:80},
  expense_kind:{enum:["micro","macro"]},
  account:{type:"string",max:60},
  to_account:{type:"string",max:60},
  fee:{type:"number"},
  project:{type:"string",max:120},
  category:{type:"string",max:60},
  paid_by:{type:"string",max:80},
  loan_direction:{enum:["given","taken"]},
  repay_full:{type:"boolean"},
  return_date:{type:"string",max:20},
  to_person:{type:"string",max:80},
  when:{type:"string",max:120}
};
const FIELDS={
  action:{enum:ACTIONS,required:true},
  amount:{type:"number"},
  amount_expr:{type:"string",max:200},
  date:{type:"string",max:20},
  description:{type:"string",max:200},
  person:{type:"string",max:80},
  expense_kind:{enum:["micro","macro"]},
  project:{type:"string",max:120},
  category:{type:"string",max:60},
  paid_by:{type:"string",max:80},
  return_date:{type:"string",max:20},
  repay_full:{type:"boolean"},
  loan_direction:{enum:["given","taken"]},
  account:{type:"string",max:60},
  to_account:{type:"string",max:60},
  account_kind:{enum:["cash","mfs","bank","card","savings"]},
  fee:{type:"number"},
  months:{type:"number"},
  day:{type:"number"},
  when:{type:"string",max:120},   // a day, a time, a repeat or a distance, in the user's own words (agent/tasks.js and agent/tuition.js read them)
  auto_add:{type:"boolean"},
  recurring_type:{enum:["expense","earning"]},
  people:{type:"string",max:400},
  split:{enum:["equal","meals"]},
  to_person:{type:"string",max:80},
  items:{of:ITEM_FIELDS,max:MAX_ITEMS},
  target_type:{enum:TARGET_KINDS},
  target_text:{type:"string",max:120},
  target_date:{type:"string",max:20},
  target_amount:{type:"number"},
  query_kind:{enum:QUERY_KINDS},
  in_main:{type:"boolean"},
  page:{enum:PAGES},
  format:{enum:["csv","pdf"]},
  period:{enum:PERIODS},
  period_from:{type:"string",max:10},
  period_to:{type:"string",max:10},
  hour:{type:"number"},
  enabled:{type:"boolean"},
  show_amounts:{type:"boolean"},
  unsupported_kind:{enum:UNSUPPORTED}
};
// JSON Schema for the model's answer: every top-level field is present (null when not said); a list item needs only its action
function fieldSchema(f){
  if(f.of)return{type:["array","null"],maxItems:f.max,items:objSchema(f.of,false)};
  return f.enum?{enum:f.required?f.enum:[...f.enum,null]}:{type:[f.type,"null"]};
}
function objSchema(fields,allRequired){
  return{type:"object",additionalProperties:false,required:allRequired?Object.keys(fields):Object.keys(fields).filter(k=>fields[k].required),
    properties:Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,fieldSchema(f)]))};
}
const INTENT_JSON_SCHEMA=objSchema(FIELDS,true);

// model output is untrusted: reject unknown fields and wrong types, normalise empties to null
function checkFields(raw,fields,errors,at){
  for(const k of Object.keys(raw))if(!(k in fields))errors.push("unexpected field "+at+k);
  const out={};
  for(const[k,f]of Object.entries(fields)){
    let v=raw[k];
    if(typeof v==="string"){v=v.replace(/[\u0000-\u001f\u007f]/g," ").trim();if(v===""||v.toLowerCase()==="null")v=null}
    if(v===undefined)v=null;
    if(Array.isArray(v)&&!v.length&&f.of)v=null;
    if(v===null){if(f.required)errors.push(at+k+" is required");out[k]=null;continue}
    if(f.of){
      if(!Array.isArray(v))errors.push(at+k+" must be a list");
      else if(v.length>f.max)errors.push(at+k+" has more than "+f.max+" items");
      else out[k]=v.map((x,i)=>{if(!x||typeof x!=="object"||Array.isArray(x)){errors.push(at+k+"["+i+"] is not an object");return null}return checkFields(x,f.of,errors,at+k+"["+i+"].")});
      continue;
    }
    if(f.enum){if(!f.enum.includes(v))errors.push(at+k+" has an unsupported value");out[k]=v;continue}
    if(f.type==="number"&&(typeof v!=="number"||!Number.isFinite(v)))errors.push(at+k+" must be a number");
    else if(f.type!=="number"&&typeof v!==f.type)errors.push(at+k+" must be a "+f.type);
    else if(f.max&&v.length>f.max)errors.push(at+k+" is too long");
    out[k]=v;
  }
  return out;
}
function validateIntent(raw){
  const errors=[];
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return{ok:false,errors:["not an object"]};
  const out=checkFields(raw,FIELDS,errors,"");
  return errors.length?{ok:false,errors}:{ok:true,intent:out};
}
// a follow-up keeps the pending draft and lets the new message fill or correct fields
function mergeIntent(pending,next){
  if(!pending||!next||next.action!==pending.action)return next;
  const m=Object.assign({},pending);
  for(const k of Object.keys(FIELDS))if(next[k]!==null)m[k]=next[k];
  return m;
}

/* ---------- names written in Bangla or English letters: "শ্রীমঙ্গল" finds "Srimangal trip", "বিকাশ" finds "bKash" ---------- */
const BN_L={"ক":"k","খ":"kh","গ":"g","ঘ":"gh","ঙ":"ng","চ":"ch","ছ":"ch","জ":"j","ঝ":"jh","ঞ":"n","ট":"t","ঠ":"th","ড":"d","ঢ":"dh","ণ":"n","ত":"t","থ":"th","দ":"d",
  "ধ":"dh","ন":"n","প":"p","ফ":"f","ব":"b","ভ":"bh","ম":"m","য":"j","র":"r","ল":"l","শ":"sh","ষ":"sh","স":"s","হ":"h","ৎ":"t","ং":"ng","ঃ":"h",
  "অ":"o","আ":"a","ই":"i","ঈ":"i","উ":"u","ঊ":"u","ঋ":"ri","এ":"e","ঐ":"oi","ও":"o","ঔ":"ou","া":"a","ি":"i","ী":"i","ু":"u","ূ":"u","ৃ":"ri","ে":"e","ৈ":"oi","ো":"o","ৌ":"ou"};
// endings Bangla adds to a name: শ্রীমঙ্গলের, প্রজেক্টটা, রহিমকে, বন্ধুদের
const BN_END=/(গুলো|গুলা|গুলি|দের|টার|টির|খানা|টা|টি|কে|ের|এর|তে)$/u;
function bnToLatin(w){
  return w.normalize("NFD").replace(/ড়/g,"র").replace(/ঢ়/g,"র").replace(/য়/g,"y")
    .replace(/্[যব]/g,"").replace(/[়্ঁৗ]/g,"").replace(/[ঀ-৿]/g,c=>BN_L[c]||"");
}
// a sound key: consonants only, with the spellings that sound alike folded together (sh/s, ph/f, v/bh, z/j, x/ks, c/k)
function phonKey(w){
  let s=String(w||"").toLowerCase().normalize("NFC");
  if(/[ঀ-৿]/.test(s))s=bnToLatin(s.replace(BN_END,"")||s);
  s=s.replace(/[^a-z]/g,"").replace(/x/g,"ks").replace(/q/g,"k").replace(/z/g,"j").replace(/v/g,"bh")
    .replace(/([kgcjtdpbs])h/g,(m,c)=>c==="p"?"f":c).replace(/c/g,"k").replace(/ng([kg])/g,"n$1").replace(/[aeiouyw]/g,"").replace(/(.)\1+/g,"$1");
  return s;
}
const phonWords=s=>String(s||"").split(/[^\p{L}\p{M}0-9]+/u).filter(Boolean).map(phonKey).filter(k=>k.length>=2);
const sameWord=(a,b)=>a===b||a.length>=3&&b.length>=3&&(b.startsWith(a)&&b.length-a.length<=2||a.startsWith(b)&&a.length-b.length<=2);
const GENERIC_KEYS=new Set(["prjkt"]);   // "project", "প্রজেক্ট": the kind, not the name
// every word of what the user wrote sounds like a word in the name
function soundsLike(query,name){
  const q=phonWords(query).filter(k=>!GENERIC_KEYS.has(k)),n=phonWords(name);
  return q.length>0&&n.length>0&&q.every(k=>n.some(x=>sameWord(k,x)));
}
/* ---------- lookups ---------- */
const low=s=>String(s??"").trim().toLowerCase().replace(/\s+/g," ");
// exact (case-insensitive) match wins; otherwise a single partial match; otherwise ambiguous/none
function matchByName(list,name,key){
  const n=low(name);if(!n)return{status:"none",matches:[]};
  const exact=list.filter(x=>low(key(x))===n);
  if(exact.length===1)return{status:"one",item:exact[0]};
  if(exact.length>1)return{status:"many",matches:exact};
  const part=list.filter(x=>{const v=low(key(x));return v&&(v.includes(n)||n.includes(v))});
  if(part.length===1)return{status:"one",item:part[0]};
  if(part.length)return{status:"many",matches:part};
  // written in the other script, or spelled another way: "শ্রীমঙ্গল" → Srimangal trip
  const like=list.filter(x=>soundsLike(name,key(x)));
  if(like.length===1)return{status:"one",item:like[0]};
  return{status:like.length?"many":"none",matches:like};
}
const repaidPoisha=l=>(l.repayments||[]).reduce((s,r)=>s+entryPoisha(r),0);
const outstandingPoisha=l=>l.settled?0:Math.max(0,entryPoisha(l)-repaidPoisha(l));
const DEFAULT_CATS=["Transportation","Food","Rent","Equipment"];
// a mess: bazar is shared by meals; the fixed bills below are shared equally (same list as the app's cost form)
const MESS_CATS=["Bazar","Rent","Bua","Wi-Fi","Electricity","Gas","Water"];
const EVEN_RE=/\b(rent|bhara|vara|bua|buya|maid|khala|cook|wi-?fi|internet|net bill|electric\w*|current bill|bidyut|gas|water|pani bill|utilit\w*|service charge|dish|cable)\b|ভাড়া|বুয়া|বিদ্যুৎ|গ্যাস|ইন্টারনেট/i;
function projectCats(p){return[...new Set([...(p.split==="meals"?MESS_CATS:DEFAULT_CATS),...(p.items||[]).map(i=>i.cat).filter(Boolean)])]}

/* ---------- planning: intent -> question | preview | answer ---------- */
const Q={
  amount:"How much was it? (কত টাকা?)",
  date:"Which date? (কোন তারিখে?)",
  expense_kind:"Is this a micro (daily) or macro (rent, bills) expense?",
  person:"Who was it with? (কার সাথে?)",
  project:"Which project is this for?",
  category:"Which cost category?",
  loan_direction:"Did someone pay you back, or did you pay back a loan you took?",
  loan:"Which loan is this?",
  repay_amount:"How much was paid back? Or say \"full\".",
  account:"Which account? (কোন অ্যাকাউন্ট?)",
  to_account:"To which account? (কোন অ্যাকাউন্টে?)",
  fee:"Was there a charge (fee)? (চার্জ কত কাটলো?)",
  account_name:"What's the account called? Like bKash, City Bank or Cash.",
  account_kind:"What kind of account is it?",
  balance:"How much is in it now? (এখন কত আছে?)",
  months:"For how many months? (কয় মাসের?)",
  project_name:"What's the project called?",
  people:"Who's in it? Write the names, like Nayeem, Noman, Jinan.",
  to_person:"Who got the money? (কাকে দিল?)",
  target_type:"Which kind of entry is it?",
  target:"Which one? (কোনটা?)",
  change:"What should change?",
  budget_for:"A budget for what? Like Food, Transport, or all spending.",
  day:"Which day of the month? (মাসের কত তারিখে?)",
  recurring_type:"Is this money you pay every month, or money you get?",
  rec_name:"What is it for? Like House rent, Wi-Fi or Salary.",
  paid_by:"Who paid for these? (কে দিয়েছিল?)",
  in_main:"Should it count in your main total?",
  goal_name:"What are you saving for? Like a laptop, Eid or an emergency fund.",
  goal:"Which goal? (কোন goal?)",
  sale:"Is this a business sale, or your own earning? (ব্যবসার বিক্রি, নাকি নিজের আয়?)",
  task_name:"What has to be done? (কী করতে হবে?)",
  format:"Excel (CSV) or a PDF statement?"
};
const SALE_CHOICES=[{label:"Business sale",value:"business"},{label:"My own earning",value:"own"}];
// "1500 takay bikri korlam": the words of a sale, and the ones that only look like it ("sale e kinlam")
const LTR="[\\p{L}\\p{M}\\d]",SALE=new RegExp("(?<!"+LTR+")(?:bikk?r[iy]\\S{0,3}|bikro[iy]\\S*|be(?:ch|c)(?:lam|si|chi|chhi|echi|eche|echilam|te|a(?!ra))\\S*|sold|sell(?:ing)?|sales?)(?!"+LTR+")|(?<!"+LTR+")(?:বিক্রি|বিক্রয়|বিক্রয়|বেচ)","iu"),
  BOUGHT=/\b(?:on|at|in|from)\s+(?:an?\s+|the\s+)?(?:\w+\s+)?sale\b|\bsale\s*(?:theke|e|er|r|te)?\s+(?:\S+\s+){0,4}k(?:in|en)|\bbought\b.*\bsale\b/iu;
// the part of the message that holds this amount, when it's about something sold. The label the model wrote counts too
function saleClause(intent,texts,amount){
  const own=String(intent.description||"").normalize("NFC"),parts=texts.flatMap(t=>normNumbers(String(t).normalize("NFC")).split(/[;\n।]|,(?!\d)|\.(?!\d)|\s(?:ar|and|plus|tarpor|then)\s|\sআর\s/iu)).filter(x=>x.trim());
  const at=parts.filter(x=>numbersIn(x).length&&amountMentioned(amount,[x])),look=at.length?at:parts,hit=look.find(x=>SALE.test(x)&&!BOUGHT.test(x));
  return hit?hit.trim():SALE.test(own)&&!BOUGHT.test(texts.join(" "))?(look[0]||own).trim():"";
}
const dateChoices=today=>[{label:"Today",value:today},{label:"Yesterday",value:addDays(today,-1)}];
const ask=(intent,field,extra)=>Object.assign({kind:"ask",field,question:Q[field],choices:[],intent},extra||{});

const UNSUPPORTED_TEXT={
  receivable:"Say it like \"Karim er kach theke 2000 pai\" (Karim owes you) or \"Karim amar kache 2000 pabe\" (you owe Karim), and I'll add it as a loan.",
  bulk:"I won't change everything at once. Tell me which ones, like \"ei mash er sob Uber bKash theke\". Deleting works for anything: \"gotokal er sob khoroch delete koro\", \"sob loan delete koro\" or even \"sob data delete koro\", and I'll show it before anything changes.",
  other:"I can't do that. Say \"help\" to see what I can do."
};
/* ---------- everything the agent can do, for the "What I can do" list on the Agent page ----------
   key = its colour and icon on the page, t = what it is, d = one line about it, ex = messages to try, do = the actions and questions it covers
   (a test checks every action and question is listed), feat = a feature it needs turned on */
const ABILITIES=[
  {group:"Add",key:"add",items:[
    {t:"Earnings and expenses",d:"From or into any account. It remembers micro or macro and the account you chose before for the same place.",ex:["aj lunch 250","bKash theke bazar 800","salary 30000 pelam bank e"],do:["add_expense","add_earning"]},
    {t:"Several at once",d:"Many entries in one message, each saved on its own.",ex:["aj nasta 80, bus 30, bhat 150"],do:["add_many"]},
    {t:"Loans given or taken",d:"With a return date if you say one. Several people with their own amounts become one loan each.",ex:["Rahim ke 2000 dhar dilam aj","nayeem 6000 ar jisan 7000, oder theke loan nilam aj"],do:["add_loan_given","add_loan_taken"]},
    {t:"Loan paid back",d:"Part or all of it. The money goes back into its account.",ex:["Rahim 500 ferot dilo aj","Karim er puro taka shodh korlam"],do:["loan_repayment"]},
    {t:"Split a bill with friends",d:"Your share is your expense; the rest is saved as loans between you and them.",ex:["Rahim ar ami lunch 600, ami dilam"],do:["split_expense"]},
    {t:"The same entry again",d:"An earlier expense or earning added again, today unless you say a day.",ex:["gotokal er lunch ta aj abar add koro"],do:["repeat_entry"]},
    {t:"From an SMS",d:"Paste a bKash, Nagad, Rocket, bank or card SMS and Send. It's read on your phone, never sent to the AI.",ex:[],paste:true,do:[]}]},
  {group:"Change, delete and undo",key:"change",items:[
    {t:"Change or delete one entry",d:"Say a word from it, a date or the amount. If more than one fits, it asks which.",ex:["gotokal er lunch 250 na, 200 hobe","Rahim er loan ta delete koro"],do:["edit_entry","delete_entry"]},
    {t:"Change or delete many",d:"Change up to 100 at once, by a period, a date, an amount or a word. Delete any of them, all of one kind (expenses, loans, projects, a project's costs, accounts, EMIs, budgets, repeats), or everything. Undo brings them back.",ex:["ajker sob micro ke macro koro","ei mash er sob project delete koro","sob loan delete koro","Cox trip er sob cost delete koro","যত ডাটা আছে সবগুলো ডিলিট করে দাও"],do:["bulk_edit","bulk_delete"]},
    {t:"Take back the last save",d:"Deletes what the agent saved last, with Undo.",ex:["last ta delete koro"],do:["undo_last"]},
    {t:"Entries written twice",d:"Finds the same amount on the same day written more than once.",ex:["kono entry ki duibar likhe felsi?"],do:["duplicates"]}]},
  {group:"Accounts",key:"accounts",feat:"acct",items:[
    {t:"New account",d:"Cash, bKash, Nagad, bank, card or savings, with what's in it now.",ex:["Nagad account khulo, 3000 ache"],do:["add_account"]},
    {t:"Set a balance",d:"Say what's in an account now, and its balance is set to that.",ex:["bKash e ekhon 4500 ache"],do:["set_balance"]},
    {t:"Transfers, cash out and card bills",d:"Between your accounts, with the fee.",ex:["bKash theke 2000 cash out","card bill 5000 dilam bank theke"],do:["add_transfer"]},
    {t:"Balances",d:"One account, or all of them and what you're worth.",ex:["bKash e koto taka ache?"],do:["balances"]},
    {t:"Keep an account apart",d:"Out of your main total, or back in. Ask what changes your total.",ex:["bKash alada rakho","bKash e taka ashle total bodlabe?"],do:["set_account_total","how_counted"]},
    {t:"Money by account",d:"What went in and out of each account.",ex:["ei mashe kon account theke koto khoroch holo?"],do:["by_account"]},
    {t:"EMIs",d:"Things bought in installments: what's paid and what's left.",ex:["phone EMI 2500 taka 12 mash","EMI koto baki?"],do:["add_emi","emis"],feat:"emi"}]},
  {group:"Loans and people",key:"loans",items:[
    {t:"Who owes whom",d:"Every open loan, both ways.",ex:["ke amar kache koto pay?"],do:["loans"]},
    {t:"Everything with one person",d:"Loans, repayments and what you shared, with one name.",ex:["Rahim er sathe sob hisab"],do:["person"]},
    {t:"A message to ask for it back",d:"A polite message with the amount, with Copy and Share.",ex:["Rahim ke taka ferot chawar ekta message likhe dao"],do:["reminder_text"]},
    {t:"Cut loans against each other",d:"When you lent someone and also borrowed from them, both go down by the smaller one. No money moves.",ex:["Rahim ar amar dhar kata-kati koro"],do:["offset_loans"]}]},
  {group:"Projects and mess",key:"projects",items:[
    {t:"New project or trip",d:"With the people and how to split it.",ex:["notun project Cox trip, Nayeem, Noman, Jinan"],do:["add_project"]},
    {t:"Project costs and income",d:"Who paid (one person, or several with their parts), the kind of cost, and money received for it.",ex:["Cox trip e hotel 6000, Noman dise aj","Cox trip e lunch 800, Noman 500 ar Nayeem 300 dise","Shoot er client 20000 dise aj"],do:["add_project_cost","add_project_income"]},
    {t:"Shares, profit and who pays whom",d:"For a project or the mess.",ex:["Cox trip e ke kake koto dibe?","Shoot e koto lav holo?","mess er hisab dao"],do:["project_status","project_profit"]},
    {t:"Mess meals and deposits",d:"Meals by day, deposits to the manager, settle-up payments.",ex:["aj Rafi 2, Sabbir 3 meal","Sabbir manager ke 2000 dise aj"],do:["add_meals","add_payment"],feat:"mess"},
    {t:"Next mess month",d:"Starts it with the same people and bills, and carries over who owes whom.",ex:["next month shuru koro"],do:["mess_next_month"],feat:"mess"}]},
  {group:"Budgets and every month",key:"budgets",items:[
    {t:"Budgets",d:"A monthly limit for a kind of spending, and what's left of it.",ex:["Food e mash e 5000 budget","budget koto baki?"],do:["set_budget","budget"]},
    {t:"Budgets made for you",d:"From what each kind of spending cost in the last 3 months, a little lower so you save. Rent and bills stay as they are.",ex:["amar jonno budget banao","mash e 25000 er moddhe budget banao"],do:["plan_budgets"]},
    {t:"Monthly bills and salary",d:"Shows up on Home when it's due. Say \"auto\" and it adds itself.",ex:["proti mash er 1 tarikh e basa bhara 8000"],do:["add_recurring"]},
    {t:"What's due soon",d:"Card bills, EMIs, loans to return and monthly repeats.",ex:["samne ki ki bill ar EMI dite hobe?"],do:["upcoming"]},
    {t:"What comes back every month",d:"Subscriptions and bills you could set as monthly repeats.",ex:["proti mash e ki ki subscription e taka jay?"],do:["regulars"]},
    {t:"Nightly summary",d:"Turn it on or off, change when it comes (noon to 11 PM), or keep amounts off the lock screen.",ex:["rat 9 tay summary dio","summary te amount dekhabe na"],do:["set_summary"]}]},
  {group:"Ask about your money",key:"ask",items:[
    {t:"Earned, spent and left",d:"For any period.",ex:["ei mashe koto khoroch holo?","koto baki ache?"],do:["summary","money_left"]},
    {t:"Where it went",d:"The top kinds of spending.",ex:["kothay beshi khoroch holo?"],do:["top_spending"]},
    {t:"Compare with last month",d:"The same days, part way through a month.",ex:["last month er sathe compare koro"],do:["compare"]},
    {t:"Find and total",d:"Every entry with a word, a person or a kind, with the total.",ex:["Foodpanda te 3 mash e koto gese?"],do:["list"]},
    {t:"Month by month",d:"One kind, earnings, or everything, for the last 6 months.",ex:["Food e protimash koto jay?"],do:["trend"]},
    {t:"Where income comes from",d:"By source or person.",ex:["kar kach theke beshi income?"],do:["income_sources"]},
    {t:"Month report",d:"Earned, spent, kept, top kinds, the biggest cost and what's higher than usual.",ex:["ei mash er report dao"],do:["month_report"]},
    {t:"The last time",d:"When you last did something, and about when it comes again.",ex:["last kobe bazar korsilam?"],do:["last_time"]},
    {t:"Which days you spend most",d:"By day of the week, weekends, and the two halves of the month.",ex:["kon din beshi khoroch hoy?"],do:["spending_pattern"]}]},
  {group:"Plan and save",key:"plan",items:[
    {t:"Where the month is heading",d:"How the month ends at this pace, and what you can spend a day.",ex:["mash sheshe koto thakbe?"],do:["forecast"]},
    {t:"Can I afford it?",d:"How the month ends after it, what's in your accounts and what's due.",ex:["5000 takar jacket kinle ki hobe?"],do:["can_afford"]},
    {t:"Saving for something",d:"How much a month, and where it can come from.",ex:["6 mash e 50000 takar bike kinte chai, kivabe save korbo?"],do:["savings_plan"]},
    {t:"Savings goals",d:"Start one with a date if you like, put money aside, and see how close you are and how much a month it takes.",ex:["Laptop er jonno 80000 er goal, December 2027 er moddhe","Laptop goal e 2000 rakhlam","amar goal koto dur?"],do:["add_goal","goal_deposit","goals"]},
    {t:"Tasks",feat:"tasks",d:"What has to be done, on its day, with a time, a repeat, who does it and what it may cost. Ask what's left, move it, or say it's done.",ex:["kal bikal 5 tay doctor, 800 taka lagbe","shukrobar bazar: chal, dal, tel","ajke ki ki kaj ache?","bazar er kaj ta done"],do:["add_task","finish_task","tasks"]},
    {t:"Plan your salary",d:"What has to be paid before the next one, your goals' share and what's left a day. Saving puts the goals' share aside.",ex:["salary 45000 pelam, kivabe vag korbo?"],do:["plan_salary"]},
    {t:"Where to spend less",d:"Small things that add up, eating out, subscriptions, weekends, with what each saves.",ex:["kivabe khoroch komabo?"],do:["save_tips"]}]},
  {group:"Tuition",key:"tuition",feat:"tuition",items:[
    {t:"A class given, or not",d:"Say you taught someone and the class is counted. Say it didn't happen and it's taken off again.",ex:["Anika ke ajke poraisi","gotokal er class ta hoy nai, remove koro","ajke Anika ke porabo na, class cancel"],do:["class_taken","class_off"]},
    {t:"Class days and times",d:"Every week or one day only. It says when two clash, and which times are free.",ex:["Anika ke shoni shom budh bikal 5 tay porai, dedh ghonta","kal Mim er class 7 tay"],do:["set_class_time"]},
    {t:"How far their homes are",d:"In minutes or kilometres, from your home or from one student to another.",ex:["Anika theke Mim er basa 20 minute","amar basa theke Rafi 3 km"],do:["set_travel"]},
    {t:"Arrange a day",d:"Puts that day's classes in an order that fits, with the way in between and when to leave home.",ex:["ajker tuition gula time moto shajao","kal Anika, Mim ar Rafi ke porabo 4 ta theke rat 9 tar moddhe, time ta thik koro"],do:["plan_day"]},
    {t:"Ask about your classes",d:"Who you teach on a day, how many classes someone has had, what clashes, and who owes a fee.",ex:["kal kar kar class ache?","Anika r koyta class hoise?","ei shoptah e kono clash ache?"],do:["classes"]},
    {t:"How long the way takes now",d:"From where you are to a student's home, with the traffic, and when to leave. Turn on the map in Tuition first.",ex:["Mim er basay jete ekhn koto time lagbe?","ajke kokhon ber hobo?"],do:[]}]},
  {group:"Pages and files",key:"files",items:[
    {t:"How MoTa works",d:"Where something is, how to turn it on or off, and what it does.",ex:["settings kothay?","night glow off korbo kivabe?","budget kothay set korbo?"],do:["app_help"]},
    {t:"Open a page",d:"Any page, account, project, or History for a period.",ex:["bKash er page khulo","last month er expense dekhao"],do:["open_page"]},
    {t:"Anything else in MoTa",d:"What I can't do myself yet, I open for you: its own form, filled in with what you said. Nothing is saved until you check it and tap Save.",ex:["notun student Tuba, beton 3000","saree 1500 takay bikri korlam","office claim lunch 300"],do:[]},
    {t:"Download a statement",d:"Excel (CSV) or a PDF, for any period and type.",ex:["ei mash er hisab CSV file e dao","last month er PDF statement dao"],do:["download"]}]}];

const HELP_TEXT=["I can add, change and delete anything in MoTa. I always show a preview first and save only when you confirm. I remember what you chose before for the same place, like Bashundhara → macro, from bKash.",
  "• Earnings, expenses, loans and repayments, from or into an account: \"bKash theke lunch 250\"",
  "• Accounts and balances: \"Nagad account khulo, 3000 ache\", \"bKash e ekhon 4500 ache\"",
  "• Transfers, cash out and card bills: \"bKash theke 2000 cash out\", \"card bill 5000 dilam bank theke\"",
  "• EMIs: \"phone EMI 2500 taka 12 mash, City card e\"",
  "• Projects and split bills: \"notun project Cox trip, Nayeem, Noman, Jinan\", \"Cox trip e hotel 6000, Noman dise\"",
  "• Mess: \"notun mess Basa December, Rafi, Sabbir\", \"aj Rafi 2, Sabbir 3 meal\", \"Rafi manager ke 2000 dise\", \"bua 1500 Rafi dise\", \"next month shuru koro\"",
  "• Several at once: \"aj bhat 120, rickshaw 40, cha 20\", \"salary 15000 bank e pelam, bank theke 5000 bKash e pathalam\"",
  "• Loans: \"Karim er kach theke 2000 pai\", \"Rahul taka ferot dise\" (the money goes back into its account)",
  "• Budgets: \"Food e mash e 5000 budget\", \"budget koto baki?\", or made for you from what you spend: \"amar jonno budget banao\"",
  "• Savings goals: \"Laptop er jonno 80000 er goal, December er moddhe\", \"Laptop goal e 2000 rakhlam\", \"goal koto dur?\"",
  "• Tasks: \"kal bikal 5 tay doctor\", \"ajke ki ki kaj ache?\", \"bazar er kaj ta done\"",
  "• Salary day: \"salary 45000 pelam, kivabe vag korbo?\" (bills due, your goals' share, and what's left a day)",
  "• Nightly summary: \"rat 9 tay summary dio\", \"summary bondho koro\"",
  "• Every month: \"proti mash er 1 tarikh e basa bhara 8000\". It shows up on Home when it's due, and you add it with one tap. Say \"auto\" and it adds itself",
  "• Saving for something: \"6 mash e 50000 takar bike kinte chai, kivabe save korbo?\"",
  "• Change or delete one entry: \"gotokal er lunch 250 na, 200 hobe\", \"Rahim er loan ta delete koro\"",
  "• Change or delete many: \"gotokal er sob micro ke macro koro\", \"ei mash er sob Uber Cox trip e dao, Nayeem dise\", \"sob loan delete koro\", \"sob data delete koro\"",
  "• Keep an account out of your main total: \"bKash alada rakho\". Ask what counts: \"bKash e taka ashle total bodlabe?\", \"loan ferot pele total bade?\"",
  "• Where the month is heading: \"mash sheshe koto thakbe?\"",
  "• Everything with one person: \"Rahim er sathe sob hisab\"",
  "• Open a page: \"bKash er page khulo\", \"last month er expense dekhao\"",
  "• Questions about the app itself: \"settings kothay?\", \"app lock off korbo kivabe?\"",
  "• Month by month: \"Food e protimash koto jay?\", \"6 mash er income\". Where money comes from: \"kar kach theke beshi income?\"",
  "• Checks: \"kono entry ki duibar likhsi?\", \"proti mash e ki ki khoroch hoy?\" (to set them as monthly repeats), \"kon account theke koto gelo?\"",
  "• Share a bill: \"Rahim ar ami lunch 600, ami dilam\". Take back the last save: \"last ta delete koro\". Ask for a loan back: \"Rahim ke taka chawar message likhe dao\"",
  "• Month report: \"ei mash er report dao\", \"last month kemon gelo?\". Before buying: \"5000 takar jacket kinle ki hobe?\"",
  "• When last: \"last kobe bazar korsilam?\". The same again: \"gotokal er lunch ta aj abar add koro\"",
  "• Patterns and saving: \"kon din beshi khoroch hoy?\", \"kivabe khoroch komabo?\". Loans both ways: \"Rahim ar amar dhar kata-kati koro\". A file: \"ei mash er hisab PDF dao\"",
  "• Questions: \"ei mashe koto khoroch?\", \"kothay beshi khoroch holo?\", \"last month er sathe compare koro\", \"Foodpanda te 3 mash e koto gese?\", \"bKash e koto ache?\", \"ke koto pabe?\", \"samne ki ki dite hobe?\"",
  "The full list, with examples to try: tap What I can do in the top bar."].join("\n");

// which account money came into or went out of: the one the user named, or the one they picked
function linkAccount(intent,ctx,dirIn,w,mem){
  const entries=ctx.entries;
  if(ctx.accountId){const x=entries.find(e=>e.id===ctx.accountId&&e.type==="account");if(x)return{item:x}}
  if(!intent.account){
    // the account most of the earlier entries for the same thing used (only when nearly all of them used one)
    if(mem&&mem.length&&!ctx.sms){const id=consensus(mem,e=>e.accountId||null,true),x=id&&entries.find(e=>e.id===id&&e.type==="account"&&!(dirIn&&e.kind==="card"));if(x)return{item:x,learned:true}}
    return{};
  }
  const r=resolveAccount(entries,intent.account,{noCard:dirIn});
  if(r.status==="one")return{item:r.item};
  if(r.status==="many")return{ask:ask(intent,"account",{choices:acctChoices(r.matches)})};
  if(ctx.sms)return{}; // an SMS's account that isn't in MoTa yet: the SMS note offers to add it
  w.push(r.list.length?"There's no account called \""+intent.account+"\" in MoTa"+(dirIn?" that money can come into":"")+", so this isn't linked to any account and no balance changes."
    :"You haven't added \""+intent.account+"\" as an account in MoTa, so this isn't linked to one. Say \""+intent.account+" account khulo, balance 5000\" to add it.");
  return{};
}
function withAccount(base,acc,ctx,dirIn){
  if(!acc||!acc.item)return base;
  const r=acctRowOf(ctx.entries,acc.item.id,ctx.today),amt=base.amount||0;
  return Object.assign(base,{accountId:acc.item.id,accountName:acc.item.name,accountDir:dirIn?"in":"out",
    acctBefore:r?{kind:r.kind,balP:r.balP}:null,acctAfter:r?{kind:r.kind,balP:r.balP+(dirIn?amt:-amt)}:null});
}
// "the mess", or no project at all while there is a mess: the latest mess month
const MESS_WORD=/^(the |amar |amader )?(mess|মেস|messer|mess er|meal)$/i;
function projectFor(intent,ctx,preferMess){
  const{entries}=ctx;
  if(ctx.projectId&&entries.some(e=>e.id===ctx.projectId&&e.type==="project"))return resolveProject(intent,entries,ctx.projectId);
  const hasMess=entries.some(e=>e.type==="project"&&e.split==="meals");
  if(hasMess&&(intent.project?MESS_WORD.test(String(intent.project).trim()):preferMess))return resolveMess(Object.assign({},intent,{project:null}),entries,null);
  return resolveProject(intent,entries,ctx.projectId);
}

// what agent/tasks.js works with; the app loads it with the first message that has a task in it
const TH=()=>({ask,preview,plan,findTarget,resolveProject,fingerprint,fmtTk,toPoisha,amountMentioned,normDigits,validISO,blankIntent,allMentioned,matchByName,soundsLike,periodRange,accountMoves});
const NO_TASKS={kind:"answer",text:"Couldn't open Tasks. Check your internet connection and try again."};
const NO_TUITION={kind:"answer",text:"Couldn't open Tuition. Check your internet connection and try again."};
// agent/tuition.js, the same way: what it does for each action
const TU_DO={class_taken:"taken",class_off:"off",set_class_time:"time",set_travel:"travel",plan_day:"plan"};
const needsTuition=i=>!!i&&[i].concat(i.items||[]).some(x=>x&&(x.action in TU_DO||x.query_kind==="classes"));
const needsTasks=i=>!!i&&[i].concat(i.items||[]).some(x=>x&&(x.action==="add_task"||x.action==="finish_task"||x.query_kind==="tasks"||x.target_type==="task"));
function planOne(intent,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  const a=intent.action;
  if(a==="cancel")return{kind:"cancel"};
  if(a==="help"||a==="app_help")return{kind:"answer",text:HELP_TEXT};   // app_help is answered by agent/guide.js, in the app
  if(a==="unsupported")return{kind:"answer",text:UNSUPPORTED_TEXT[intent.unsupported_kind]||UNSUPPORTED_TEXT.other};
  if(a==="add_many")return planMany(intent,ctx);
  if(a==="set_account_total")return planApart(intent,ctx);
  if(a==="open_page")return planOpen(intent,ctx);
  if(a==="download")return planDownload(intent,ctx);
  if(a==="query"){
    const k=intent.query_kind;
    if(k==="project_profit"||k==="project_status"){
      const pr=k==="project_status"?projectFor(intent,ctx,true):resolveProject(intent,entries,ctx.projectId);
      if(pr.ask)return pr.ask;
      return Object.assign({kind:"answer"},runQuery(Object.assign({},intent,{projectId:pr.project.id}),ctx));
    }
    return Object.assign({kind:"answer"},runQuery(intent,ctx));
  }

  // money the user did not write is never accepted from the model
  let amount=null,expr=null;
  if(intent.amount_expr){const p=parseExprPoisha(intent.amount_expr);if(!isNaN(p)&&p>0&&p<MAX_POISHA&&amountsAllMentioned(intent.amount_expr,texts)){amount=p;expr=normDigits(intent.amount_expr).replace(/\s+/g,"")}}
  if(amount===null&&intent.amount!==null){const p=toPoisha(intent.amount);if(!isNaN(p)&&p>0&&p<MAX_POISHA&&amountMentioned(p,texts))amount=p}
  const date=intent.date&&ISO_RE.test(intent.date)&&ctx.confirmedDates&&ctx.confirmedDates.includes(intent.date)?intent.date:resolveDate(intent.date,texts,today);
  const warnings=[];
  const base={action:a,amount,date,desc:intent.description||"",expr,warnings};
  if(MORE_ACTIONS.includes(a)){const r=planMore(a,intent,ctx,base);if(r)return r}
  if(a==="undo_last")return planUndoLast(intent,ctx,base);
  if(a==="split_expense")return planSplit(intent,ctx,base);
  if(a==="repeat_entry")return planRepeat(intent,ctx,base);
  if(a==="offset_loans")return planOffset(intent,ctx,base);
  if(a==="add_goal")return planGoal(intent,ctx,base);
  if(a==="goal_deposit")return planDeposit(intent,ctx,base);
  if(a==="plan_budgets")return planBudgets(intent,ctx,base);
  if(a==="plan_salary")return planSalary(intent,ctx,base);
  if(a==="set_summary")return planSummary(intent,ctx);
  if(a==="add_task"||a==="finish_task"){if(ctx.tasksOff)return{kind:"answer",text:ctx.tasksOff,off:"tasks"};const K=getTK();return K?K[a==="add_task"?"add":"finish"](intent,ctx,base,TH()):NO_TASKS}
  if(a in TU_DO){if(ctx.tuitionOff)return{kind:"answer",text:ctx.tuitionOff,off:"tuition"};const K=getTU();return K?K[TU_DO[a]](intent,ctx,base,TH()):NO_TUITION}

  if(a==="add_earning"||a==="add_project_income"){
    let project=null;
    if(a==="add_project_income"){const pr=resolveProject(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;project=pr.project}
    if(amount===null)return ask(intent,"amount");
    // with Online business on, a sale is the business's: it's never an earning of one's own unless the user says so
    if(!project&&ctx.shopOn&&!ctx.saleOwn&&!ctx.sms&&saleClause(intent,texts,amount))return ask(intent,"sale",{choices:SALE_CHOICES});
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const mem=recall(entries,(intent.description||"")+" "+(intent.person||""),["earning"]);
    const acc=linkAccount(intent,ctx,true,warnings,mem);if(acc.ask)return acc.ask;
    const K=ctx.tuitionOff||project?null:getTU(),d=withAccount(Object.assign(base,{type:"earning",party:intent.person||"",projectId:project?project.id:null,projectName:project?project.name:null},
      learnedOf(mem,acc.learned?["into "+acc.item.name]:[])),acc,ctx,true);
    return preview(K?K.fee(d,intent,ctx,TH()):d,ctx);   // a student's fee: it's that month's or those classes'
  }
  if(a==="add_expense"){
    if(amount===null)return ask(intent,"amount");
    // what the user did last time with the same place or thing ("Bashundhara", "Netflix") fills what they didn't say
    const mem=recall(entries,(intent.description||"")+" "+(intent.person||""),["micro","macro"]),learned=[];
    let kind=intent.expense_kind;
    if(!kind&&(kind=consensus(mem,e=>e.type)))learned.push(TYPE_LABEL[kind].toLowerCase());
    if(!kind)return ask(intent,"expense_kind",{choices:[{label:"Micro (daily)",value:"micro"},{label:"Macro (rent, bills)",value:"macro"}]});
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const acc=linkAccount(intent,ctx,false,warnings,mem);if(acc.ask)return acc.ask;
    if(acc.learned)learned.push("from "+acc.item.name);
    let cat=knownCat(intent.category,entries)||saidKind(intent.category,ctx,true);
    // a kind the user gave this place before wins over the built-in words (Bashundhara is Shopping unless they said otherwise)
    if(!cat&&(cat=consensus(mem,e=>e.cat||null)))learned.push(cat);
    return preview(withAccount(Object.assign(base,{type:kind,expr:kind==="micro"?(expr||String(amount/100)):null},cat?{cat}:{},learnedOf(mem,learned)),acc,ctx,false),ctx);
  }
  if(a==="add_loan_given"||a==="add_loan_taken"){
    if(amount===null)return ask(intent,"amount");
    if(!intent.person)return ask(intent,"person");
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const rd=intent.return_date&&validISO(intent.return_date)?intent.return_date:"";
    if(intent.return_date&&!rd)warnings.push("I couldn't read the return date, so it's left empty. Add it with Edit if you know it.");
    const dirIn=a==="add_loan_taken",acc=linkAccount(intent,ctx,dirIn,warnings);if(acc.ask)return acc.ask;
    return preview(withAccount(Object.assign(base,{type:a==="add_loan_given"?"loanOut":"loanIn",party:intent.person,returnDate:rd}),acc,ctx,dirIn),ctx);
  }
  if(a==="loan_repayment"){
    const open=entries.filter(e=>(e.type==="loanIn"||e.type==="loanOut")&&outstandingPoisha(e)>0);
    let dir=intent.loan_direction,pool=open;
    if(dir)pool=open.filter(e=>e.type===(dir==="given"?"loanOut":"loanIn"));
    if(ctx.loanId){const l=open.find(e=>e.id===ctx.loanId);if(l)pool=[l]}
    else{
      if(!intent.person)return ask(intent,"person");
      const m=matchByName(pool,intent.person,l=>l.party);
      if(m.status==="none")return{kind:"answer",text:"I couldn't find an open loan "+(dir==="taken"?"from":dir==="given"?"to":"with")+" \""+intent.person+"\". Check the Loan tab."};
      if(m.status==="many")return ask(intent,"loan",{choices:m.matches.map(l=>({label:(l.type==="loanIn"?"From ":"To ")+l.party+" · "+fmtTk(outstandingPoisha(l))+" left · "+l.date,value:l.id}))});
      pool=[m.item];
    }
    const loan=pool[0],out=outstandingPoisha(loan);
    let amt=intent.repay_full?out:amount;
    // "Rahul taka ferot dise" with no amount at all: the whole loan
    if(amt===null&&!numbersIn(texts.join("\n")).length){amt=out;warnings.push("You didn't say how much, so this is the full "+fmtTk(out)+" still open. Tap Change if it was less.")}
    if(amt===null)return ask(intent,"repay_amount",{field:"amount",choices:[{label:"Full "+fmtTk(out),value:"full"}],loanId:loan.id});
    if(amt>out)return{kind:"answer",text:"That's more than the "+fmtTk(out)+" still open on this loan. MoTa doesn't track interest, so I can't split the extra. Enter the principal part only, or update the loan by hand."};
    if(!date)return ask(intent,"date",{choices:dateChoices(today),loanId:loan.id});
    // the money comes back into (or goes out of) the account named, else the one the loan used
    const dirIn=loan.type==="loanOut";let acc=linkAccount(intent,ctx,dirIn,warnings);if(acc.ask)return acc.ask;
    if(!acc.item&&!intent.account&&loan.accountId){const x=entries.find(e=>e.id===loan.accountId&&e.type==="account"&&!(dirIn&&e.kind==="card"));if(x)acc={item:x}}
    return preview(withAccount(Object.assign(base,{type:"repayment",amount:amt,loanId:loan.id,loanType:loan.type,party:loan.party,outstandingBefore:out}),acc,ctx,dirIn),ctx);
  }
  if(a==="add_project_cost"){
    const pr=projectFor(intent,ctx,false);if(pr.ask)return pr.ask;
    const p=pr.project,cats=projectCats(p),meals=p.split==="meals";
    let cat=intent.category;
    // in a mess, "bazar 850" needs no category question: a fixed bill is named, anything else is bazar
    if(!cat&&meals&&intent.description){const d=intent.description;cat=MESS_CATS.find(c=>c!=="Bazar"&&low(d).includes(low(c)))||(EVEN_RE.test(d)?d:"Bazar")}
    if(!cat)return ask(intent,"category",{choices:cats.map(c=>({label:c,value:c})),extras:{projectId:p.id}});
    const cm=cats.find(c=>low(c)===low(cat));
    if(amount===null)return ask(intent,"amount",{extras:{projectId:p.id}});
    const label=intent.description||cm||cat;
    // several people paid parts of it: "Noman 500, Nayeem 300"; each part has to be one the user wrote, and they add up
    const pay=payersCheck(intent.paid_by,amount,texts);if(pay)return ask(intent,"paid_by",{question:pay,extras:{projectId:p.id}});
    return preview(Object.assign(base,{type:"projectItem",projectId:p.id,projectName:p.name,category:cm||cat,newCategory:!cm,
      label,paidBy:intent.paid_by||"",even:meals?EVEN_RE.test((cm||cat)+" "+label)&&!/bazar|বাজার/i.test(cm||cat):null}),ctx);
  }
  return{kind:"answer",text:UNSUPPORTED_TEXT.other};
}
function amountsAllMentioned(expr,texts){
  const terms=normDigits(expr).match(/\d*\.?\d+/g)||[];
  const nums=numbersIn(texts.join("\n"));
  return terms.length>0&&terms.every(t=>nums.includes(+t));
}
function resolveProject(intent,entries,pickedId){
  const projects=entries.filter(e=>e.type==="project");
  const choices=list=>list.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,6).map(p=>({label:p.name,value:p.id}));
  if(!projects.length)return{ask:{kind:"answer",text:"You don't have any projects yet. Say \"notun project Cox trip, Nayeem, Noman\" and I'll make one."}};
  // live: it became a live room, and what's left here is a copy to read. The agent never sees or changes a room
  const found=p=>p.live?{ask:{kind:"answer",text:"\""+p.name+"\" is a live room now. Open it in Projects to add a cost or see who pays whom. I can't see or change rooms.",room:{id:p.id,name:p.name}}}:{project:p};
  if(pickedId){const p=projects.find(x=>x.id===pickedId);if(p)return found(p)}
  if(!intent.project)return projects.every(p=>p.live)?found(projects[0]):{ask:ask(intent,"project",{choices:choices(projects.filter(p=>!p.live))})};
  const m=matchByName(projects,intent.project,p=>p.name);
  if(m.status==="one")return found(m.item);
  return{ask:ask(intent,"project",{question:(m.status==="many"?"More than one project matches \"":"I couldn't find a project called \"")+intent.project+"\". Which one?",choices:choices(m.status==="many"?m.matches:projects)})};
}
function preview(draft,ctx){
  const errs=validateDraft(draft,ctx);
  if(errs.length)return{kind:"answer",text:errs.join(" ")};
  if(draft.date&&draft.date>ctx.today&&!["emi","project","nextMonth","recurring","goal"].includes(draft.type))draft.warnings.push("This date is in the future.");
  if(ctx.sms)smsCheck(draft,ctx);
  if(!ctx.noBudget&&["micro","macro","batch"].includes(draft.type))budgetCheck(draft,ctx);
  if(!draft.recurring)linkRecurring(draft,ctx);
  // Agent mode's memory: an amount that came from a nickname, and not from this message, is marked so the user sees it before saving
  if(ctx.mem)(draft.type==="batch"?draft.items:[draft]).forEach(x=>{const m=ctx.mem.find(f=>f.p===x.amount);if(m&&!amountMentioned(x.amount,(ctx.texts||[]).slice()))x.mem=m.nick});
  // money into or out of an account the user keeps apart: say so before it's saved
  const ap=apartOf(ctx),apart=(draft.type==="batch"?draft.items:[draft]).filter(x=>isApartIn(x,ap));
  if(apart.length){const nm=andList([...new Set(apart.map(x=>nameOf(ctx.entries,x.accountId)))]);
    draft.warnings.push(nm+(apart.length>1||/ and /.test(nm)?" are":" is")+" kept apart from your main total, so "+(apart.length>1?"these don't":"this doesn't")+" count in "+(apart.every(x=>x.type==="earning")?"Earned":apart.every(x=>x.type!=="earning")?"Spent":"Earned or Spent")+" on Home.")}
  return{kind:"preview",draft};
}

/* ---------- accounts, transfers, EMI, projects, mess, payments, edits and deletes ---------- */
const KIND_NAME={cash:"Cash",mfs:"Mobile banking",bank:"Bank",card:"Credit card",savings:"Savings & FDR"};
const KIND_WORDS={cash:["cash","hand cash","wallet","ক্যাশ","হাতে"],bank:["bank","ব্যাংক"],card:["card","credit card","কার্ড"],mfs:["mobile banking","mfs"],savings:["savings","fdr","dps"]};
// the kind of account a name sounds like (bKash → mobile banking, City Bank → bank…), or null
function guessKind(name){
  const n=low(name);
  if(/bkash|nagad|rocket|upay|mcash|ok wallet|mobile banking|বিকাশ|নগদ|রকেট|উপায়/.test(n))return"mfs";
  if(/card|visa|master|amex|কার্ড/.test(n))return"card";
  if(/fdr|dps|saving|sanchay|sonchoy|সঞ্চয়/.test(n))return"savings";
  if(/bank|brac|dbbl|dutch|islami|\bebl\b|\bucb\b|sonali|janata|agrani|pubali|\bmtb\b|ব্যাংক/.test(n))return"bank";
  if(/cash|wallet|ক্যাশ|হাতে/.test(n))return"cash";
  return null;
}
// an account by its name ("bKash"), or by its kind when there's only one of that kind ("cash", "bank", "card")
function resolveAccount(entries,name,opts){
  const o=opts||{};
  const list=entries.filter(e=>e.type==="account"&&e.id!==o.exclude&&!(o.noCard&&e.kind==="card")&&!(o.only&&e.kind!==o.only));
  if(!name)return{status:"none",matches:[],list};
  const m=matchByName(list,name,a=>a.name);
  if(m.status!=="none")return Object.assign(m,{list});
  const k=Object.keys(KIND_WORDS).find(x=>KIND_WORDS[x].includes(low(name)));
  if(k){const of=list.filter(a=>a.kind===k);if(of.length===1)return{status:"one",item:of[0],list};if(of.length)return{status:"many",matches:of,list}}
  return{status:"none",matches:[],list};
}
const acctChoices=list=>list.slice().sort((a,b)=>(a.name||"").localeCompare(b.name||"")).slice(0,8).map(a=>({label:a.name,value:a.id}));
const acctRowOf=(entries,id,today)=>getAC().summarize(entries,today).rows.find(r=>r.id===id);
const balText=r=>r.kind==="card"?"due "+fmtTk(Math.max(0,-r.balP)):(r.balP<0?"−":"")+fmtTk(Math.abs(r.balP));
const tkTaka=n=>fmtTk(Math.round((+n||0)*100));
// an amount the user wrote; 0 only when a 0 is in the message
function mentionedPoisha(v,texts,allowZero){
  if(v===null||v===undefined)return null;
  const p=toPoisha(v);if(isNaN(p)||p<0||p>=MAX_POISHA)return null;
  if(p===0)return allowZero&&numbersIn(texts.join("\n")).includes(0)?0:null;
  return amountMentioned(p,texts)?p:null;
}
const countMentioned=(n,texts)=>typeof n==="number"&&Number.isFinite(n)&&numbersIn(texts.join("\n")).includes(n);
const owedSig=owed=>JSON.stringify(owed.map(t=>[t.from,t.to,t.amountP]));
const byRecent=(a,b)=>(b.date||"").localeCompare(a.date||"")||(+b.createdAt||0)-(+a.createdAt||0);
const shortDay=d=>d?+d.slice(8,10)+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+d.slice(5,7)-1]:"";
function feeChoices(amountP){
  return[["1.85","1.85%"],["1.5","1.5%"]].map(([pct,l])=>{const f=Math.round(amountP*+pct/100);return{label:l+" · "+fmtTk(f),value:String(f)}}).concat([{label:"No charge",value:"0"}]);
}
// the mess the user means: the one they name, else the latest month
function resolveMess(intent,entries,pickedId){
  const mess=entries.filter(e=>e.type==="project"&&e.split==="meals").sort(byRecent);
  if(!mess.length)return{ask:{kind:"answer",text:"You don't have a mess yet. Start one like \"notun mess Basa December, Rafi, Sabbir, Nayeem\"."}};
  if(pickedId){const p=mess.find(x=>x.id===pickedId);if(p)return{project:p}}
  if(!intent.project||MESS_WORD.test(String(intent.project).trim()))return{project:mess[0]};
  const m=matchByName(mess,intent.project,p=>p.name);
  if(m.status==="one")return{project:m.item};
  return{ask:ask(intent,"project",{question:"Which mess month?",choices:(m.status==="many"?m.matches:mess).slice(0,6).map(p=>({label:p.name,value:p.id}))})};
}

/* what an edit or delete can point at */
const TARGET_TYPES={earning:["earning"],expense:["micro","macro"],loan:["loanIn","loanOut"],transfer:["transfer"],emi:["emi"],account:["account"],project:["project"],
  budget:["budget"],recurring:["recurring"],goal:["goal"],task:["task"]};
const TARGET_NAME={earning:"earning",expense:"expense",loan:"loan",project_cost:"project cost",transfer:"transfer",emi:"EMI",account:"account",project:"project",
  budget:"budget",recurring:"monthly repeat",goal:"savings goal",task:"task"};
const targetChoices=entries=>Object.entries(TARGET_NAME).filter(([v])=>v!=="task"||entries.some(e=>e.type==="task")).map(([v,l])=>({label:l[0].toUpperCase()+l.slice(1),value:v}));
function targetsOf(type,entries,intent){
  if(type==="project_cost"){
    let projs=entries.filter(e=>e.type==="project"&&!e.live);
    if(intent.project){const m=matchByName(projs,intent.project,p=>p.name);if(m.status==="one")projs=[m.item];else if(m.status==="many")projs=m.matches;else projs=[]}
    const out=[];projs.forEach(p=>(p.items||[]).forEach((it,idx)=>{if(it)out.push({key:p.id+"#"+idx,e:it,project:p,idx,date:p.date||""})}));
    return out;
  }
  return entries.filter(e=>(TARGET_TYPES[type]||[]).includes(e.type)&&!e.live).map(e=>({key:e.id,e,date:e.date||""}));
}
const nameOf=(entries,id)=>{const a=entries.find(x=>x.id===id);return a?a.name||"":""};
function candText(c,entries){
  const e=c.e;
  return[e.desc,e.party,e.name,e.label,e.cat,e.expr,e.paidBy,c.project&&c.project.name,e.type==="transfer"?nameOf(entries,e.from)+" "+nameOf(entries,e.to):"",
    e.accountId?nameOf(entries,e.accountId):"",e.cardId?nameOf(entries,e.cardId):"",e.kind?KIND_NAME[e.kind]:""].filter(Boolean).join(" ").toLowerCase();
}
function candLabel(c,entries,today){
  const e=c.e;
  if(c.project)return c.project.name+" · "+(e.label||e.cat||"Cost")+" · "+tkTaka(e.amount);
  if(e.type==="account"){const r=acctRowOf(entries,e.id,today);return e.name+(r?" · "+balText(r):"")}
  if(e.type==="project")return e.name+(e.date?" · "+shortDay(e.date):"");
  if(e.type==="budget")return e.name+" budget · "+tkTaka(e.amount)+" a month";
  if(e.type==="recurring")return e.name+" · "+tkTaka(e.amount)+" every month on the "+ordinal(+e.day);
  if(e.type==="task")return[e.name,e.date?shortDay(e.date):"",e.party,e.state==="done"?"done":""].filter(Boolean).join(" · ");
  if(e.type==="goal"){const g=goalStatus(e,today||localToday());return e.name+" goal · "+fmtTk(g.savedP)+" of "+fmtTk(g.targetP)}
  const what=e.type==="transfer"?nameOf(entries,e.from)+" → "+nameOf(entries,e.to):e.type==="loanIn"?"Loan from "+(e.party||"—"):e.claim?"Office claim: "+(e.desc||e.party||"—"):e.type==="loanOut"?"Loan to "+(e.party||"—")
    :e.type==="emi"?(e.name||"EMI")+" · "+tkTaka(e.amount)+"/month":(e.desc||e.party||TYPE_LABEL[e.type]||"Entry");
  return[shortDay(e.date),what,e.type==="emi"?"":tkTaka(e.amount)].filter(Boolean).join(" · ");
}
// the entry an edit or delete means: one, several to choose from, or none
function findTarget(intent,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  let list=targetsOf(intent.target_type,entries,intent).sort((a,b)=>byRecent({date:a.date,createdAt:a.e.createdAt},{date:b.date,createdAt:b.e.createdAt}));
  if(ctx.targetKey){const c=list.find(x=>x.key===ctx.targetKey);if(c)return{one:c}}
  let hinted=false;
  const d=intent.target_date?resolveDate(intent.target_date,texts,today):null;
  if(d&&intent.target_type!=="project_cost"){list=list.filter(c=>c.date===d);hinted=true}
  if(intent.target_amount!==null&&intent.target_amount!==undefined){const p=toPoisha(intent.target_amount);
    if(p>0&&amountMentioned(p,texts)){list=list.filter(c=>entryPoisha(c.e)===p);hinted=true}}
  if(intent.target_text){
    const n=low(intent.target_text),words=n.split(" ").filter(x=>x.length>1);hinted=true;
    const hit=list.filter(c=>candText(c,entries).includes(n));
    const all=hit.length?hit:list.filter(c=>{const s=candText(c,entries);return words.length&&words.every(x=>s.includes(x))});
    list=all.length?all:list.filter(c=>soundsLike(intent.target_text,candText(c,entries)));
  }
  if(!list.length)return{none:true};
  if(list.length===1)return{one:list[0]};
  return{many:list.slice(0,6),hinted};
}
// the fields that tell whether an entry changed between the preview and the save
const FP_KEYS=["type","amount","date","name","desc","party","label","cat","paidBy","from","to","months","opening","kind","day","entryType","accountId","state","time","every"];
const fingerprint=e=>{const o={};FP_KEYS.forEach(k=>{if(e&&e[k]!==undefined)o[k]=e[k]});return o};
const inOrder=v=>Array.isArray(v)?v.map(inOrder):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,inOrder(v[k])])):v;   // the same whichever way round its fields are
const sameVal=(a,b)=>typeof a==="number"||typeof b==="number"?Math.round((+a||0)*100)===Math.round((+b||0)*100):JSON.stringify(inOrder(a??null))===JSON.stringify(inOrder(b??null));
const matches=(cur,expect)=>Object.keys(expect||{}).every(k=>sameVal(cur[k],expect[k]));

function deleteDraft(c,ctx,base){
  const e=c.e,entries=ctx.entries,w=base.warnings;
  const d=Object.assign(base,{type:"delete",targetType:c.project?"project_cost":Object.keys(TARGET_TYPES).find(k=>TARGET_TYPES[k].includes(e.type)),
    label:candLabel(c,entries,ctx.today),amount:null,date:null});
  if(c.project)return Object.assign(d,{targetId:c.project.id,idx:c.idx,expect:fingerprint(e),entry:Object.assign({},e)});
  const also=[];
  if(e.type==="transfer"){const fee=entries.find(x=>x.transferId===e.id);if(fee){also.push(Object.assign({},fee));w.push("Its fee of "+tkTaka(fee.amount)+" is deleted with it.")}}
  if(e.type==="account"){const n=entries.filter(x=>x.accountId===e.id||x.from===e.id||x.to===e.id||x.cardId===e.id).length;
    if(n)w.push(n+" "+(n===1?"entry uses":"entries use")+" this account. They stay, but no longer count in any account.")}
  if(e.type==="project"){w.push("This deletes the whole "+(e.split==="meals"?"mess month":"project")+" with its "+(e.items||[]).length+" costs"+((e.payments||[]).length?" and "+e.payments.length+" payments":"")+".");
    const inc=entries.filter(x=>x.projectId===e.id).length;if(inc)w.push(inc+" linked "+(inc===1?"earning stays":"earnings stay")+", without the project.")}
  if(e.type==="goal"){const sv=goalStatus(e,ctx.today).savedP;if(sv)w.push("What you put aside for it ("+fmtTk(sv)+") is forgotten with it. Your accounts don't change.")}
  if((e.repayments||[]).length)w.push("Its "+e.repayments.length+" "+(e.repayments.length===1?"repayment goes":"repayments go")+" with it.");
  if(e.transferId)w.push("This is a transfer fee; the transfer itself stays.");
  return Object.assign(d,{targetId:e.id,expect:fingerprint(e),entry:Object.assign({},e),also});
}
const AMOUNT_TYPES=["earning","micro","macro","loanIn","loanOut","transfer","emi","budget","recurring","goal"];
const EDIT_LABEL={amount:"Amount",date:"Date",desc:"Description",party:"Person",returnDate:"Return by",accountId:"Account",name:"Name",label:"Item",cat:"Category",paidBy:"Paid by",months:"Months",auto:"Adds itself",fee:"Fee",
  day:"Day of month",entryType:"Saves as"};
function planEdit(intent,c,ctx,base){
  const e=c.e,t=c.project?"project_cost":intent.target_type,texts=ctx.texts||[],entries=ctx.entries,set={},w=base.warnings;
  if(t==="task"){const K=getTK();return K?K.edit(intent,c,ctx,base,TH()):NO_TASKS}
  const has=k=>intent[k]!==null&&intent[k]!==undefined;
  if(t==="account"&&mentionedPoisha(intent.amount,texts,true)!==null)return plan(Object.assign({},intent,{action:"set_balance"}),Object.assign({},ctx,{accountId:e.id}));
  const amt=base.amount;
  if(amt!==null&&!c.project&&!AMOUNT_TYPES.includes(e.type))w.push("A "+TARGET_NAME[t]+" has no amount of its own, so the amount is left out.");
  else if(amt!==null&&amt!==entryPoisha(e)){
    if((e.type==="loanIn"||e.type==="loanOut")&&amt<repaidPoisha(e))return{kind:"answer",text:"This loan already has "+fmtTk(repaidPoisha(e))+" paid back, so it can't be less than that."};
    set.amount=amt/100;
    if(e.type==="micro")set.expr=base.expr||String(amt/100);
    if((e.repayments||[]).length)set.settled=repaidPoisha(e)>=amt;
  }
  if(e.type==="goal"&&(has("date")||has("months"))){const g=goalDate(intent,ctx);if(g.date&&g.date!==e.date)set.date=g.date;else if(g.bad)w.push("I couldn't read the date to reach it by, so it stays as it is. Say a month, like \u201cDecember er moddhe\u201d.")}
  if(base.date&&has("date")&&base.date!==e.date&&["earning","micro","macro","loanIn","loanOut","transfer","emi","project"].includes(e.type))set.date=base.date;
  const text=(intent.description||"").trim(),diff=(k,v)=>v&&low(v)!==low(e[k]);
  if(text){
    if(c.project){if(diff("label",text))set.label=text}
    else if(e.type==="budget"){const n=budgetName(text);if(diff("name",n))set.name=n}
    else if(["emi","account","project","recurring","goal"].includes(e.type)){if(diff("name",text))set.name=text.slice(0,60)}
    else if(diff("desc",text))set.desc=text;
  }
  if(c.project){
    if(has("category")&&diff("cat",intent.category.trim()))set.cat=intent.category.trim();
    if(has("paid_by")&&diff("paidBy",intent.paid_by.trim()))set.paidBy=intent.paid_by.trim();
  }
  else if((e.type==="micro"||e.type==="macro")&&has("category")){const k=knownCat(intent.category,entries)||saidKind(intent.category,ctx);if(k&&k!==e.cat)set.cat=k}
  if(has("person")&&["earning","loanIn","loanOut"].includes(e.type)&&diff("party",intent.person.trim()))set.party=intent.person.trim();
  if(has("return_date")&&(e.type==="loanIn"||e.type==="loanOut")){if(validISO(intent.return_date)&&intent.return_date!==e.returnDate)set.returnDate=intent.return_date}
  if(e.type==="emi"&&has("months")&&countMentioned(intent.months,texts)&&Number.isInteger(intent.months)&&intent.months>=1&&intent.months<=600&&intent.months!==+e.months)set.months=intent.months;
  if(e.type==="recurring"){
    const dy=ctx.day||(has("day")&&countMentioned(intent.day,texts)?intent.day:null);
    if(Number.isInteger(dy)&&dy>=1&&dy<=31&&dy!==+e.day)set.day=dy;
    if(has("expense_kind")&&e.entryType!=="earning"&&intent.expense_kind!==e.entryType)set.entryType=intent.expense_kind;
    if(has("auto_add")&&!!intent.auto_add!==!!e.auto)set.auto=!!intent.auto_add;
  }
  if(has("account")&&["earning","micro","macro","loanIn","loanOut","recurring"].includes(e.type)){
    const r=ctx.accountId?{status:"one",item:entries.find(x=>x.id===ctx.accountId)}:resolveAccount(entries,intent.account,{noCard:e.type==="earning"||e.type==="loanIn"||e.entryType==="earning"});
    if(r.status==="one"&&r.item&&r.item.id!==e.accountId)set.accountId=r.item.id;
    else if(r.status==="many")return ask(intent,"account",{question:"Which account?",choices:acctChoices(r.matches),extras:{targetKey:c.key}});
    else if(r.status==="none")w.push("There's no account called \""+intent.account+"\", so the account stays as it is.");
  }
  let fee=null;
  const feeDoc=e.type==="transfer"?entries.find(x=>x.transferId===e.id)||null:null;
  if(e.type==="transfer"&&has("fee")){const f=mentionedPoisha(intent.fee,texts,true);
    if(f!==null&&f!==(feeDoc?entryPoisha(feeDoc):0))fee=f}
  // micro ↔ macro: the entry is saved again as the other kind (same date, amount and description), under a new id
  const retype=has("expense_kind")&&(e.type==="micro"||e.type==="macro")&&!e.transferId&&intent.expense_kind!==e.type?intent.expense_kind:null;
  if(has("expense_kind")&&e.transferId&&intent.expense_kind!==e.type)w.push("A transfer fee stays a micro expense.");
  if(c.project&&("paidBy" in set||"amount" in set)){const pay=payersCheck(set.paidBy??e.paidBy,Math.round((set.amount??e.amount)*100),texts.concat([String(e.paidBy||"")]));   // the parts already saved count as written
    if(pay&&"paidBy" in set)return{kind:"answer",text:pay.replace(/ Who paid how much\?$/,"")};
    if(pay){const sum=getPJ().payersOf(e.paidBy,e.amount).list.reduce((t,x)=>t+x.P,0);
      return{kind:"answer",text:"Who paid adds up to "+fmtTk(sum)+" ("+e.paidBy+"), not "+fmtTk(Math.round(set.amount*100))+". Say who paid how much of the "+fmtTk(Math.round(set.amount*100))+" too."}}}
  if(!Object.keys(set).length&&fee===null&&!retype)return ask(intent,"change",{question:"What should change on "+candLabel(c,entries,ctx.today)+"? Tell me the new amount, date or description.",choices:[],extras:{targetKey:c.key}});
  const before={};Object.keys(set).forEach(k=>{before[k]=e[k]===undefined?null:e[k]});
  return preview(Object.assign(base,{type:"edit",targetType:t,targetId:c.project?c.project.id:e.id,idx:c.project?c.idx:null,
    label:candLabel(c,entries,ctx.today),set,before,expect:fingerprint(e),amount:null,date:null,retype,entry:retype?Object.assign({},e):null,
    fee,feeBefore:feeDoc?entryPoisha(feeDoc):0,feeDoc:feeDoc?{id:feeDoc.id,expect:fingerprint(feeDoc)}:null,
    feeData:e.type==="transfer"?{date:set.date||e.date,accountId:e.from,desc:"Transaction fee · "+nameOf(entries,e.from)+" → "+nameOf(entries,e.to)}:null,
    names:Object.assign({},set.accountId?{[set.accountId]:nameOf(entries,set.accountId)}:{},e.accountId?{[e.accountId]:nameOf(entries,e.accountId)}:{})}),ctx);
}

// who paid a project cost, when it's in parts: null when fine, else what to ask
function payersCheck(paidBy,amountP,texts){
  if(!paidBy||!/\d|[০-৯]/.test(paidBy))return null;
  const r=getPJ().payersOf(paidBy,amountP/100,{strict:true});
  if(r.list.some(x=>!x.rest&&x.P>0&&r.list.length>1&&!amountMentioned(x.P,texts)))return "Who paid how much? Write each one with their part, like “Noman 500, Nayeem 300”.";
  return r.ok?null:r.msg+" Who paid how much?";
}
function planMore(a,intent,ctx,base){
  const{entries,today}=ctx,texts=ctx.texts||[],w=base.warnings;
  const accounts=entries.filter(e=>e.type==="account");
  const pick=(field,name,opts,question)=>{
    const id=ctx[field==="to_account"?"toAccountId":"accountId"];
    if(id){const x=accounts.find(e=>e.id===id);if(x)return{item:x}}
    const r=resolveAccount(entries,name,opts);
    if(r.status==="one")return{item:r.item};
    const list=r.status==="many"?r.matches:r.list;
    if(!list.length)return{ask:{kind:"answer",text:"You don't have an account for that in MoTa yet. Add it first, like \""+(name||"bKash")+" account khulo, balance 5000\"."}};
    return{ask:ask(intent,field,{question:(name&&r.status==="none"?"I couldn't find \""+name+"\". ":"")+question,choices:acctChoices(list)})};
  };
  if(a==="add_transfer"){
    if(accounts.length<2)return{kind:"answer",text:"A transfer moves money between two of your accounts, and you have "+(accounts.length?"only one":"none")+" in MoTa. Add them first, like \"bKash account khulo, balance 5000\" and \"Cash 1000\"."};
    const fr=pick("account",intent.account,{},"From which account? (কোন অ্যাকাউন্ট থেকে?)");if(fr.ask)return fr.ask;
    const to=pick("to_account",intent.to_account,{exclude:fr.item.id},"To which account? (কোন অ্যাকাউন্টে?)");if(to.ask)return to.ask;
    const toRow=to.item.kind==="card"?acctRowOf(entries,to.item.id,today):null;
    let amount=base.amount;
    if(amount===null&&ctx.payDue&&toRow)amount=Math.max(0,-toRow.balP);
    if(amount===null)return ask(intent,"amount",{choices:toRow&&toRow.balP<0?[{label:"Full due "+fmtTk(-toRow.balP),value:"due"}]:[]});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today)});
    let fee=0;
    if(ctx.feeP!=null)fee=ctx.feeP;
    else if(intent.fee!==null){const f=mentionedPoisha(intent.fee,texts,true);if(f===null)return ask(intent,"fee",{choices:feeChoices(amount)});fee=f}
    else if(fr.item.kind==="mfs"&&to.item.kind==="cash")return ask(intent,"fee",{choices:feeChoices(amount)});
    return preview(Object.assign(base,{type:"transfer",amount,from:fr.item.id,to:to.item.id,fromName:fr.item.name,toName:to.item.name,fee,
      fromBefore:acctRowOf(entries,fr.item.id,today),toBefore:acctRowOf(entries,to.item.id,today)}),ctx);
  }
  if(a==="add_account"){
    const name=(intent.account||intent.description||"").trim();
    if(!name)return ask(intent,"account_name",{choices:[]});
    if(accounts.some(x=>low(x.name)===low(name)))return{kind:"answer",text:"You already have an account called \""+name+"\". To change its balance, say \""+name+" e ekhon 3000 ache\"."};
    const kind=intent.account_kind||guessKind(name);
    if(!kind)return ask(intent,"account_kind",{choices:Object.entries(KIND_NAME).map(([v,l])=>({label:l,value:v}))});
    const bal=ctx.balanceP!=null?ctx.balanceP:mentionedPoisha(intent.amount,texts,true);
    if(bal===null)return ask(intent,"balance",{question:kind==="card"?"How much do you owe on it now? (এখন কত বাকি?)":"How much is in it now? (এখন কত আছে?)",choices:[{label:kind==="card"?"Nothing due":"0",value:"0"}]});
    if(kind==="card")w.push("Add the card's limit and bill dates later: More → Accounts → tap the card → Edit.");
    return preview(Object.assign(base,{type:"account",kind,name,amount:bal,date:null}),ctx);
  }
  if(a==="set_balance"){
    if(!accounts.length)return{kind:"answer",text:"You haven't added any accounts yet. Say something like \"bKash account khulo, balance 5000\"."};
    const ac=pick("account",intent.account,{},"Which account? (কোন অ্যাকাউন্ট?)");if(ac.ask)return ac.ask;
    const r=acctRowOf(entries,ac.item.id,today),card=ac.item.kind==="card";
    const want=ctx.balanceP!=null?ctx.balanceP:mentionedPoisha(intent.amount,texts,true);
    if(want===null)return ask(intent,"balance",{question:card?"How much do you owe on "+ac.item.name+" now?":"How much is in "+ac.item.name+" now?",choices:[{label:card?"Nothing due":"0",value:"0"}],extras:{accountId:ac.item.id}});
    const wantBal=card?-want:want;
    if(wantBal===r.balP)return{kind:"answer",text:ac.item.name+" is already at "+balText(r)+". Nothing to change."};
    return preview(Object.assign(base,{type:"balance",amount:want,date:null,accountId:ac.item.id,name:ac.item.name,kind:ac.item.kind,beforeP:r.balP,afterP:wantBal,
      opening:getAC().openingFor(ac.item.id,wantBal,entries,today),openingBefore:ac.item.opening}),ctx);
  }
  if(a==="add_emi"){
    if(base.amount===null)return ask(intent,"amount",{question:"How much is each monthly installment? (মাসে কত?)"});
    const n=ctx.months||(countMentioned(intent.months,texts)?intent.months:null);
    if(!n)return ask(intent,"months",{choices:[3,6,12,18,24].map(x=>({label:x+" months",value:String(x)}))});
    if(!Number.isInteger(n)||n<1||n>600)return{kind:"answer",text:"The number of months should be a whole number from 1 to 600."};
    let card=null;
    if(ctx.accountId)card=accounts.find(x=>x.id===ctx.accountId&&x.kind==="card")||null;
    else if(intent.account){const r=resolveAccount(entries,intent.account,{only:"card"});
      if(r.status==="one")card=r.item;
      else if(r.status==="many")return ask(intent,"account",{question:"Which card?",choices:acctChoices(r.matches)});
      else w.push("There's no credit card called \""+intent.account+"\" in MoTa, so this EMI isn't on a card.")}
    if(!base.date)return ask(intent,"date",{question:"When was the first installment? (প্রথম কিস্তি কবে?)",choices:dateChoices(today)});
    return preview(Object.assign(base,{type:"emi",name:(intent.description||"").trim()||"EMI",months:n,cardId:card?card.id:null,cardName:card?card.name:null}),ctx);
  }
  if(a==="add_project"){
    const name=(intent.project||intent.description||"").trim(),split=intent.split==="meals"?"meals":"";
    if(!name)return ask(intent,"project_name",{question:split?"What's the mess month called? Like \"Basa December\".":"What's the project called?",choices:[]});
    if(entries.some(e=>e.type==="project"&&low(e.name)===low(name)))return{kind:"answer",text:"You already have a project called \""+name+"\". Add costs to it, like \""+name+" e lunch 500, Nayeem dise\"."};
    const people=intent.people||"",said=numbersIn(texts.join("\n"));
    if(numbersIn(people).some(n=>!said.includes(n)))return ask(intent,"people",{question:"Who's sharing it? Write the names, like Nayeem, Noman, Jinan.",choices:[]});
    const members=getPJ().parseMembers(people,split),ds=getPJ().describeSplit(members,split);
    if(!members.length)w.push("No people yet. Add them later with Edit on the "+(split?"mess":"project")+" page.");
    else if(!ds.ok)w.push(ds.text);
    return preview(Object.assign(base,{type:"project",name,date:base.date||today,members,split,splitText:members.length?ds.text:"",amount:null}),ctx);
  }
  if(a==="add_meals"){
    const pr=resolveMess(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;const p=pr.project;
    const pairs=String(intent.people||"").split(",").map(s=>s.trim()).filter(Boolean).map(s=>{const m=normDigits(s).match(/^(.*?)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:meals?|ta|টা|মিল)?$/i);return m&&m[1].trim()?{name:m[1].trim(),n:+m[2]}:{name:s,n:null}});
    const said=numbersIn(texts.join("\n"));
    if(!pairs.length||pairs.some(x=>x.n===null||!said.includes(x.n)||x.n>50))return ask(intent,"people",{question:"Whose meals, and how many? Like \"Rafi 2, Sabbir 3\".",choices:[],extras:{projectId:p.id}});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today),extras:{projectId:p.id}});
    const mem=p.members||[],changes=[],missing=[];
    for(const x of pairs){
      const m=matchByName(mem,x.name,y=>y.name);
      if(m.status!=="one"){missing.push(x.name);continue}
      const before=+((m.item.days||{})[base.date])||0,total=+m.item.meals>0?+m.item.meals:0;
      changes.push({name:m.item.name,before,after:x.n,totalAfter:Math.round((total-before+x.n)*100)/100});
    }
    if(missing.length)return{kind:"answer",text:missing.join(", ")+(missing.length>1?" aren't":" isn't")+" in "+p.name+". People there: "+(mem.map(m=>m.name).join(", ")||"nobody yet")+". Add someone with Edit on the mess page."};
    if(changes.every(x=>x.before===x.after))return{kind:"answer",text:"Those meals are already written for "+base.date+" in "+p.name+". Nothing to change."};
    return preview(Object.assign(base,{type:"meals",projectId:p.id,projectName:p.name,changes,amount:null}),ctx);
  }
  if(a==="add_payment"){
    const pr=projectFor(intent,ctx,true);if(pr.ask)return pr.ask;
    const p=pr.project,meals=p.split==="meals",c=getPJ().calc(p),names=c.rows.map(r=>r.name);
    const who=n=>{const m=matchByName(c.rows,n,r=>r.name);return m.status==="one"?m.item.name:null};
    const ex={projectId:p.id};
    if(!intent.person)return ask(intent,"person",{question:meals?"Who gave the money? (কে দিল?)":"Who paid? (কে দিল?)",choices:names.map(n=>({label:n,value:n})),extras:ex});
    const from=who(intent.person);
    if(!from)return{kind:"answer",text:"\""+intent.person+"\" isn't in "+p.name+". People there: "+(names.join(", ")||"nobody yet")+"."};
    let to=intent.to_person?who(intent.to_person):null,manager=false;
    if(intent.to_person&&!to)return{kind:"answer",text:"\""+intent.to_person+"\" isn't in "+p.name+". People there: "+names.join(", ")+"."};
    if(!to&&meals){const mgr=c.rows.filter(r=>r.member&&r.name!==from).sort((x,y)=>y.paidP-x.paidP)[0];if(mgr&&mgr.paidP>0){to=mgr.name;manager=true}}
    if(!to)return ask(intent,"to_person",{choices:names.filter(n=>n!==from).map(n=>({label:n,value:n})),extras:ex});
    if(to===from)return{kind:"answer",text:"The payer and the receiver are the same person. Who did "+from+" give it to?"};
    if(base.amount===null)return ask(intent,"amount",{extras:ex});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today),extras:ex});
    if(manager)w.push(to+" is taken as the manager (the one who has paid the most). Say \"to\" someone else if it went to them.");
    return preview(Object.assign(base,{type:"payment",projectId:p.id,projectName:p.name,from,to,meals}),ctx);
  }
  if(a==="mess_next_month"){
    const pr=resolveMess(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;const p=pr.project;
    const r=getPJ().startNextMonth(p,{now:0,today});
    if(entries.some(e=>e.type==="project"&&low(e.name)===low(r.next.name)))return{kind:"answer",text:"\""+r.next.name+"\" already exists, so the next month has been started."};
    return preview(Object.assign(base,{type:"nextMonth",projectId:p.id,projectName:p.name,nextName:r.next.name,date:r.next.date,amount:null,today,
      people:r.next.members.map(m=>m.name),bills:r.bills.map(b=>b.cat+" "+tkTaka(b.amount)),owed:r.owed.map(t=>t.from+" → "+t.to+" "+fmtTk(t.amountP)),owedSig:owedSig(r.owed)}),ctx);
  }
  if(a==="delete_entry"&&intent.target_type==="all")return planBulk("bulk_delete",intent,ctx,base);
  if(a==="edit_entry"||a==="delete_entry"){
    if(!intent.target_type||intent.target_type==="all")return ask(intent,"target_type",{choices:targetChoices(entries)});
    const f=findTarget(intent,ctx);
    if(f.none)return{kind:"answer",text:"I couldn't find "+(/^[aeiou]/i.test(TARGET_NAME[intent.target_type])?"an ":"a ")+TARGET_NAME[intent.target_type]+" like that. Tell me its date, amount or what it was for, or find it in its list and tap it."};
    if(f.many)return ask(intent,"target",{question:"Which one? (কোনটা?)",choices:f.many.map(c=>({label:candLabel(c,entries,today),value:c.key}))});
    if(a==="delete_entry")return preview(deleteDraft(f.one,ctx,base),ctx);
    return planEdit(intent,f.one,ctx,base);
  }
  if(a==="bulk_edit"||a==="bulk_delete")return planBulk(a,intent,ctx,base);
  if(a==="set_budget"){
    const raw=intent.category||intent.description||intent.target_text;
    if(!raw)return ask(intent,"budget_for",{field:"category",choices:["All spending","Food","Groceries","Transport","Bills","Shopping"].map(c=>({label:c,value:c}))});
    const name=budgetName(raw);
    if(base.amount===null)return ask(intent,"amount",{question:"How much a month for "+name+"? (মাসে কত?)"});
    const old=entries.find(e=>e.type==="budget"&&low(e.name)===low(name));
    if(old&&entryPoisha(old)===base.amount)return{kind:"answer",text:"Your "+name+" budget is already "+fmtTk(base.amount)+" a month."};
    const st=budgetStatus({name,amount:base.amount/100},entries,today);
    return preview(Object.assign(base,{type:"budget",name,date:null,existingId:old?old.id:null,before:old?entryPoisha(old):null,expect:old?fingerprint(old):null,
      spentP:st.spentP,what:budgetWhat(name),month:today.slice(0,7)}),ctx);
  }
  if(a==="add_recurring"){
    const rt=intent.recurring_type||(intent.expense_kind?"expense":null);
    if(!rt)return ask(intent,"recurring_type",{choices:[{label:"I pay it (expense)",value:"expense"},{label:"I get it (earning)",value:"earning"}]});
    const name=(intent.description||"").trim();
    if(!name)return ask(intent,"rec_name",{field:"description",choices:[]});
    if(base.amount===null)return ask(intent,"amount",{question:"How much each month? (প্রতি মাসে কত?)"});
    if(rt==="expense"&&!intent.expense_kind)return ask(intent,"expense_kind",{choices:[{label:"Micro (daily)",value:"micro"},{label:"Macro (rent, bills)",value:"macro"}]});
    const said=countMentioned(intent.day,texts)&&Number.isInteger(intent.day)&&intent.day>=1&&intent.day<=31?intent.day:null;
    const day=ctx.day>=1&&ctx.day<=31?ctx.day:said;
    if(!day){const td=+today.slice(8,10);return ask(intent,"day",{choices:[...new Set([1,5,10,td])].sort((x,y)=>x-y).map(n=>({label:ordinal(n),value:String(n)}))})}
    if(entries.some(e=>e.type==="recurring"&&low(e.name)===low(name)))return{kind:"answer",text:"You already have \""+name+"\" every month. To change it, say something like \""+name+" "+(base.amount/100)+" hobe\"."};
    const dirIn=rt==="earning",acc=linkAccount(intent,ctx,dirIn,w);if(acc.ask)return acc.ask;
    const first=getAC().nextDay(day,today);
    return preview(Object.assign(base,{type:"recurring",name,entryType:dirIn?"earning":intent.expense_kind,day,date:first,party:dirIn?(intent.person||"").trim():"",auto:intent.auto_add===true},
      acc.item?{accountId:acc.item.id,accountName:acc.item.name,accountDir:dirIn?"in":"out"}:{}),ctx);
  }
  return null;
}

/* ---------- pasted SMS (read by lib/sms.js on the device, never by the model) ---------- */
const blankIntent=o=>Object.assign(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,null])),o||{});
// the same SMS always gets the same operation id, so pasting it twice can't save it twice
function smsOpId(s){return hashId(s.ref?(s.provider||s.channel||"")+"|"+s.ref:s.raw.toLowerCase().replace(/\s+/g," "))}
// an operation id made from text: the same text always gives the same id
function hashId(key){
  let h1=0x811c9dc5,h2=0x9e3779b9,h3=0x85ebca6b;
  for(let i=0;i<key.length;i++){const c=key.charCodeAt(i);h1=Math.imul(h1^c,16777619);h2=Math.imul(h2^c,2246822507);h3=Math.imul(h3^c,3266489909)}
  for(let r=0;r<3;r++){h1=Math.imul(h1^(h2>>>15),2246822507);h2=Math.imul(h2^(h3>>>13),3266489909);h3=Math.imul(h3^(h1>>>16),16777619)}
  return"ag_"+[h1,h2,h3].map(h=>(h>>>0).toString(16).padStart(8,"0")).join("");
}
const SMS_WHAT={cashout:"cash out",cashin:"cash in",addmoney:"add money",atm:"ATM withdrawal",cardpay:"card payment",recharge:"recharge",bill:"bill payment",
  received:"money received",send:"send money",payment:"payment",debit:"debit"};
// the account an SMS is about: one whose name has the card or account's last 4 digits, else the wallet's name or the kind
function smsAccountName(s,entries){
  if(s.last4){const a=entries.filter(e=>e.type==="account"&&String(e.name||"").includes(s.last4));if(a.length===1)return a[0].name}
  return s.provider||(s.channel==="mfs"?"mobile banking":s.channel);
}
/* SMS → the same intent the model would give, plus extras only the app sets (fee, date, the SMS itself).
   Returns {answer} when there's nothing to save. */
function fromSms(s,ctx){
  const{entries}=ctx,tk=p=>p/100,opId=smsOpId(s);
  const has=n=>!!n&&resolveAccount(entries,n).status!=="none";
  const where=s.provider||(s.channel==="bank"?"bank":s.channel==="card"?"card":"mobile banking");
  const label=(s.provider||(s.channel==="card"?"Card":s.channel==="bank"?"Bank":"Mobile banking"))+" SMS · "+SMS_WHAT[s.kind]+(s.ref?" · "+s.ref:"");
  const saved=entries.find(e=>e.id===opId);
  if(saved)return{answer:"This SMS is already in MoTa ("+label+", saved for "+(saved.date||"")+"). Nothing new to add.",opId};
  const own=smsAccountName(s,entries),ref=s.ref?" · "+s.ref:"",amt=tk(s.amountP);
  const meta={label,balanceP:s.channel==="card"?null:s.balanceP,account:own,provider:s.provider,channel:s.channel,last4:s.last4,side:"acct",kind:s.kind};
  const extras={sms:meta,confirmedDates:s.date?[s.date]:[]};
  const I=o=>blankIntent(Object.assign({date:s.date,amount:amt},o));
  const out=(intent,more)=>Object.assign({intent,extras:Object.assign(extras,more||{}),opId});
  const moves=(fromName,toName,side,fee)=>{meta.side=side;return out(I({action:"add_transfer",account:fromName,to_account:toName,description:SMS_WHAT[s.kind][0].toUpperCase()+SMS_WHAT[s.kind].slice(1)+ref}),{feeP:fee||0})};
  const own2=k=>"Cash out, cash in and transfers move your own money, so they aren't income or spending. Add your "+(s.provider||where)+" and Cash accounts in MoTa to keep their balances.";
  switch(s.kind){
    case"cashout":case"atm":
      if(has(own)&&has("cash"))return moves(own,"cash","from",s.feeP);
      if(s.feeP>0){meta.note=own2();return out(I({action:"add_expense",amount:tk(s.feeP),expense_kind:"micro",account:has(own)?own:null,description:(s.kind==="atm"?"ATM":"Cash out")+" charge · "+where+ref}))}
      return{answer:"This "+SMS_WHAT[s.kind]+" of "+fmtTk(s.amountP)+" had no charge, so there's nothing to add. "+own2(),opId};
    case"cashin":
      if(has(own)&&has("cash"))return moves("cash",own,"to",0);
      return{answer:"This cash in of "+fmtTk(s.amountP)+" moves your own money, so there's nothing to add. "+own2(),opId};
    case"addmoney":
      if(has(own)&&entries.filter(e=>e.type==="account").length>1)return moves(has(s.party)?s.party:null,own,"to",s.feeP);
      return{answer:"Add money of "+fmtTk(s.amountP)+" moves your own money into "+where+", so there's nothing to add. "+own2(),opId};
    case"cardpay":
      if(has(own))return moves(null,own,"to",0);
      return{answer:"This card payment of "+fmtTk(s.amountP)+" moves your own money, so there's nothing to add. Add your card in MoTa (More → Accounts) to track what you owe on it.",opId};
    case"received":
      return out(I({action:"add_earning",person:s.party,account:own,description:(s.salary?"Salary":"Received"+(s.party?" from "+s.party:""))+ref}));
    case"recharge":
      return out(I({action:"add_expense",expense_kind:"micro",account:own,description:"Mobile recharge"+(s.party?" "+s.party:"")+ref}));
    case"bill":
      return out(I({action:"add_expense",expense_kind:"macro",account:own,description:"Bill"+(s.party?": "+s.party:"")+ref}));
    default:{ // send, payment, debit: spending; a fee is part of what was spent
      const fee=s.feeP>0?s.feeP:0;
      const what=s.kind==="send"?"Send money"+(s.party?" to "+s.party:""):s.kind==="payment"?(s.party?"Payment to "+s.party:"Payment"):"Debit"+(s.party?" · "+s.party:"");
      return out(I(Object.assign({action:"add_expense",account:own,description:what+ref},fee?{amount:null,amount_expr:amt+"+"+tk(fee)}:{})));
    }
  }
}
// on the preview: where the SMS came from, and whether its balance agrees with what MoTa will show
function smsCheck(d,ctx){
  const s=ctx.sms;if(!s)return;
  let id=null,afterP=null;
  if(d.type==="transfer"){id=s.side==="to"?d.to:d.from;const b=s.side==="to"?d.toBefore:d.fromBefore;if(b)afterP=s.side==="to"?b.balP+d.amount:b.balP-d.amount-d.fee}
  else if(d.accountId){id=d.accountId;afterP=d.acctAfter?d.acctAfter.balP:null}
  const a=id&&ctx.entries.find(e=>e.id===id);
  if(a&&a.kind==="card")afterP=null;
  d.sms={label:s.label,balanceP:s.balanceP,afterP:s.balanceP!=null?afterP:null,accountId:id||null,accountName:a?a.name:null,
    provider:s.provider,channel:s.channel,last4:s.last4};
  if(s.note)d.warnings.push(s.note);
  if(!id&&s.balanceP!=null)d.warnings.push("This isn't linked to an account. After saving I can add your "+smsNewName(d.sms)+" account with the SMS balance.");
}
const smsNewName=s=>s.provider||(s.channel==="bank"?"Bank"+(s.last4?" "+s.last4:""):"mobile banking");
// after saving: offer to match the SMS balance, or to add the account the SMS is about
function smsFollowUp(d){
  const s=d.sms;if(!s||s.balanceP==null)return null;
  if(s.accountId&&s.afterP!=null){
    if(s.afterP===s.balanceP)return null;
    return{field:"sms_balance",question:"The SMS says "+s.accountName+" has "+fmtTk(s.balanceP)+", but MoTa shows "+sign(s.afterP)+". Set "+s.accountName+" to "+fmtTk(s.balanceP)+"? Past entries stay; only its opening amount changes.",
      choices:[{label:"Set to "+fmtTk(s.balanceP),value:"match"},{label:"Leave it",value:"skip"}],accountId:s.accountId,balanceP:s.balanceP};
  }
  if(!s.accountId&&(s.provider||s.channel==="bank")){
    const name=smsNewName(s);
    return{field:"sms_account",question:"Add your "+name+" account with "+fmtTk(s.balanceP)+" (the balance in this SMS)? Then the next SMS keeps it up to date.",
      choices:[{label:"Add "+name+" · "+fmtTk(s.balanceP),value:"add"},{label:"Not now",value:"skip"}],name,kind:s.provider?"mfs":"bank",balanceP:s.balanceP};
  }
  return null;
}

/* ---------- what an expense was for, read from the words in it (nothing is stored; budgets and questions use it) ---------- */
const SPEND_CATS=[
  ["Food",/\b(lunch|dinner|breakfast|nasta|nashta|khabar|khawa|bhat|cha|tea|coffee|snacks?|restaurant|resturant|cafe|foodpanda|food|biriyani|biryani|kacchi|burger|pizza|fuchka|chotpoti|juice|drinks?|meal|iftar|sehri)\b|খাবার|ভাত|চা|নাস্তা|দুপুর|রাতের/i],
  ["Groceries",/\b(bazar|bazaar|grocer(y|ies)|chal|rice|dal|mach|fish|mangsho|meat|murgi|chicken|egg|dim|sobji|vegetables?|tel|shwapno|swapno|agora|meena bazar|chaldal|unimart|lavender|milk|dudh)\b|বাজার|চাল|ডাল|মাছ|মাংস|সবজি/i],
  ["Transport",/\b(rickshaw|riksha|uber|pathao|bus|cng|taxi|train|launch|metro|fare|car|gari|fuel|petrol|octane|diesel|parking|toll|bike|ride|obhai|indrive|shohoz|bus ticket|air ticket|biman|us-?bangla|novoair|green line|hanif|shyamoli)\b|রিকশা|বাস|সিএনজি|ট্রেন|উবার|পাঠাও|গাড়ি/i],
  ["Rent",/\b(rent|house rent|basa vara|basha vara|basa bhara|basha bhara|flat rent|room rent)\b|বাসা ভাড়া|ভাড়া/i],
  ["Bills",/\b(bills?|electric\w*|current|bidyut|gas|water|wasa|wi-?fi|internet|broadband|recharge|mobile|dish|cable|desco|dpdc|titas|nesco|palli bidyut|grameenphone|gp|robi|banglalink|airtel|teletalk|link3|amber ?it|carnival)\b|বিল|বিদ্যুৎ|গ্যাস|পানি|ইন্টারনেট|রিচার্জ/i],
  ["Shopping",/\b(shopping|daraz|cloth\w*|dress|shirt|pant|jama|kapor|shoes?|juta|aarong|bag|watch|gadget|electronics?|bashundhara|boshundhara|jamuna future park|jfp|future park|new ?market|elephant road|mall|yellow|ecstasy|richman|sailor|le reve|bata|apex|pickaboo|othoba|star tech|ryans)\b|জামা|কাপড়|জুতা|বসুন্ধরা|যমুনা ফিউচার পার্ক|নিউমার্কেট/i],
  ["Health",/\b(medicine|oushudh|osud|ousudh|doctor|hospital|clinic|pharmacy|lab test|dental|checkup|lazz|popular diagnostic|labaid|ibn sina|square hospital|evercare|united hospital)\b|ওষুধ|ডাক্তার|হাসপাতাল/i],
  ["Education",/\b(tuition|school|college|university|varsity|course|class|books?|boi|exam|admission|coaching|rokomari|udemy|coursera)\b|বই|স্কুল|কলেজ|টিউশন/i],
  ["Fun",/\b(movie|cinema|cineplex|star cineplex|blockbuster|netflix|spotify|hoichoi|chorki|toffee|bongo|youtube premium|game|gaming|steam|concert|fantasy kingdom|trip|tour|travel|hangout|party)\b|সিনেমা/i],
  ["Fees",/\b(fee|charge)\b|চার্জ/i]
];
const CAT_EG={Food:"lunch, tea, restaurant",Groceries:"bazar, rice, fish",Transport:"rickshaw, bus, Uber",Rent:"house rent",Bills:"electricity, gas, Wi-Fi, recharge",
  Shopping:"clothes, Daraz, Bashundhara",Health:"medicine, doctor",Education:"tuition, books",Fun:"movies, trips",Fees:"transaction fees, charges"};
const ALL_SPEND=/^(?:(?:all|total|overall|everything|monthly|sob|mot|মোট|সব)(?:\s+(?:spending|expenses?|khoroch|খরচ))?|spending|expenses?|khoroch|খরচ)$/i;
function spendCat(e){if(typeof e.cat==="string"&&e.cat.trim())return e.cat;const t=(e.desc||"")+" "+(e.party||"");for(const[c,re]of SPEND_CATS)if(re.test(t))return c;return"Other"}
/* kinds of spending of the user's own ("Pets", "Barir kaj"): any short name that isn't one of the ready ones. There is no list of
   them to keep: they're the ones their expenses and budgets have, the most used first */
const KIND_MAX=30,NOT_KIND=/^(micro|macro|other)$/i;
const readyCat=n=>(SPEND_CATS.find(([k])=>low(k)===low(n))||[null])[0];
function myKinds(entries){
  const m=new Map(),add=n=>{n=String(n||"").trim();const k=low(n);if(!n||n.length>40||readyCat(n)||NOT_KIND.test(n)||ALL_SPEND.test(n))return;const x=m.get(k);if(x)x.n++;else m.set(k,{name:n,n:1})};
  (entries||[]).forEach(e=>{if(e&&(e.type==="micro"||e.type==="macro"||e.claim)&&typeof e.cat==="string")add(e.cat);else if(e&&e.type==="budget")add(e.name)});
  return[...m.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name)).map(x=>x.name);
}
// what someone wrote as a kind: a ready one or one they have, by its own spelling, or else a new one. "" when it can't be a kind
function kindName(raw,entries){
  const n=String(raw||"").replace(/\s+/g," ").trim().slice(0,KIND_MAX).trim();if(!n||/^(micro|macro)$/i.test(n)||ALL_SPEND.test(n))return"";
  if(/^other$/i.test(n))return"Other";
  return readyCat(n)||myKinds(entries).find(k=>low(k)===low(n))||n[0].toUpperCase()+n.slice(1);
}
// the one of their own kinds a description names, by whole words ("cat food for pets": Pets, but "carrot" isn't Car), or ""
function kindIn(text,kinds){const w=s=>" "+low(String(s||"")).replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim()+" ",t=w(text);return(kinds||[]).find(k=>w(k).trim()&&t.includes(w(k)))||""}
// a kind of spending the user named ("shopping", "khabar", "Bills", or one of their own), or null
function knownCat(raw,entries){
  const n=String(raw||"").trim();if(!n)return null;
  const c=readyCat(n)||myKinds(entries).find(k=>low(k)===low(n));if(c)return c;
  const r=SPEND_CATS.find(([,re])=>re.test(n));return r?r[0]:null;
}

const okKind=c=>typeof c==="string"&&!!c.trim()&&c.length<=40;
/* a new kind of their own, from a message: only when the word is really in what they wrote. For an entry being added they also have
   to say it's the kind ("kind Pets", "Pets hisebe dhoro"), or else every new word would become one */
const KIND_WORD=/\b(kinds?|categor(y|ies)|catagory|khate?|dhoro|dhorba|hisebe|hishebe|hisabe)\b|ক্যাটাগরি|ক্যাটেগরি|খাত|ধরন|ধরো|হিসেবে|হিসাবে/i;
const saidKind=(raw,ctx,named)=>{const n=low(String(raw||"").trim());return n&&(ctx.texts||[]).some(t=>low(t).includes(n)&&(!named||KIND_WORD.test(t)))?kindName(raw,ctx.entries)||null:null};

/* ---------- memory: what the user did before with the same place, thing or person, read from their own entries on the device ---------- */
const MEM_SKIP=new Set(["taka","tk","bdt","khoroch","khorch","korlam","korsi","dilam","dise","diyechi","pelam","paisi","holo","hoise","the","and","for","from","with",
  "theke","aj","aaj","ajke","today","er","bill","expense","earning","payment","month","mash","টাকা","খরচ","দিলাম","থেকে","আজ"]);
const memKeys=s=>low(String(s||"").replace(/wi-?fi/ig,"wifi")).split(/[^a-z0-9\u0980-\u09ff]+/).filter(w=>w.length>2&&!MEM_SKIP.has(w)&&!/^[0-9\u09e6-\u09ef]+$/.test(w));
const memHit=(keys,words)=>words.some(w=>keys.some(k=>w===k||(Math.min(w.length,k.length)>=4&&(w.startsWith(k)||k.startsWith(w)))));
// the newest earlier entries of these types that share a word with the text
function recall(entries,text,types){
  const keys=memKeys(text);if(!keys.length)return[];
  return(entries||[]).filter(e=>e&&types.includes(e.type)&&!e.transferId&&memHit(keys,memKeys((e.desc||"")+" "+(e.party||"")))).sort(byRecent).slice(0,12);
}
// the value at least two in three of them share, or null; strict counts the ones without a value too
function consensus(list,fn,strict){
  const v=list.map(fn).map(x=>x==null||x===""?null:x).filter(x=>strict||x!==null);if(!v.length)return null;
  const n=new Map();v.forEach(x=>n.set(x,(n.get(x)||0)+1));
  const[top,c]=[...n.entries()].sort((a,b)=>b[1]-a[1])[0];
  return top!==null&&c*3>=v.length*2?top:null;
}
const learnedOf=(mem,what)=>what.length?{learned:what.join(", ")+", like your last \u201c"+((mem[0].desc||mem[0].party||"").split(" · ")[0].trim()||"entry")+"\u201d"}:{};
// a budget's name: a known kind of spending, all spending, micro or macro, or any words to look for
function budgetName(raw){
  const n=String(raw||"").trim();if(!n)return"";
  if(ALL_SPEND.test(n))return"All spending";
  const c=readyCat(n);if(c)return c;
  if(/^(micro|macro)$/i.test(n))return n[0].toUpperCase()+n.slice(1).toLowerCase();
  return n.slice(0,60);
}
function budgetHits(name,e){
  if(e.type!=="micro"&&e.type!=="macro")return false;
  const n=low(name);
  if(n==="all spending")return true;
  if(n==="micro"||n==="macro")return e.type===n;
  const c=readyCat(n);if(c)return spendCat(e)===c;
  if(n==="other")return spendCat(e)==="Other";
  return low(e.cat||"")===n||low((e.desc||"")+" "+(e.party||"")).includes(n);
}
function budgetWhat(name){
  const n=low(name);
  if(n==="all spending")return"All your micro and macro expenses";
  if(n==="micro"||n==="macro")return"All your "+n+" expenses";
  if(CAT_EG[name])return"Expenses whose description sounds like "+n+" ("+CAT_EG[name]+"…)";
  return"Expenses you mark as "+name+", or with \u201c"+name+"\u201d in their description";
}
const pad2=n=>String(n).padStart(2,"0");
const monthDays=m=>{const[y,mm]=m.split("-").map(Number);return new Date(Date.UTC(y,mm,0)).getUTCDate()};
const shiftMonth=(m,k)=>{let[y,mm]=m.split("-").map(Number);mm+=k;y+=Math.floor((mm-1)/12);mm=((mm-1)%12+12)%12+1;return y+"-"+pad2(mm)};
const MONTH_NAMES=["January","February","March","April","May","June","July","August","September","October","November","December"];
const monthName=m=>MONTH_NAMES[+m.slice(5,7)-1]+" "+m.slice(0,4);
function budgetStatus(b,entries,today){
  const m=today.slice(0,7),limitP=entryPoisha(b);
  const spentP=sumPoisha((entries||[]).filter(e=>(e.date||"").slice(0,7)===m&&budgetHits(b.name,e)));
  const daysLeft=monthDays(m)-+today.slice(8,10)+1;
  return{id:b.id,name:b.name,limitP,spentP,leftP:limitP-spentP,pct:limitP?Math.round(spentP*100/limitP):0,daysLeft};
}
/* a savings goal: what's put aside (its deposits), what's left, and, with a date to reach it by, how much a month that takes
   (the months from this one to the goal's month, both counted, rounded up to whole taka; none left once the date has passed) */
function goalStatus(g,today){
  const targetP=entryPoisha(g),savedP=sumPoisha(((g&&g.deposits)||[]).filter(Boolean)),leftP=Math.max(0,targetP-savedP);
  const pct=targetP?Math.min(100,Math.floor(savedP*100/targetP)):0,done=targetP>0&&savedP>=targetP;
  let monthsLeft=null,perMonthP=null,late=false;
  if(g&&/^\d{4}-\d{2}-\d{2}$/.test(g.date||"")&&!done){
    const[ty,tm]=today.split("-").map(Number),[gy,gm]=g.date.split("-").map(Number);
    if(g.date<today){late=true;monthsLeft=0}
    else{monthsLeft=(gy-ty)*12+(gm-tm)+1;perMonthP=Math.ceil(leftP/monthsLeft/100)*100}
  }
  return{id:g&&g.id,name:(g&&g.name)||"",targetP,savedP,leftP,pct,done,monthsLeft,perMonthP,late};
}
// this month's budgets that the new expenses count against, before and after them
function budgetRows(list,ctx){
  const m=ctx.today.slice(0,7),out=[],ap=apartOf(ctx),main=mainOnly(ctx.entries,ctx);
  for(const b of ctx.entries.filter(e=>e.type==="budget")){
    const add=list.filter(x=>(x.date||"").slice(0,7)===m&&budgetHits(b.name,x)&&!(x.accountId&&ap.has(x.accountId))).reduce((t,x)=>t+x.amount,0);
    if(!add)continue;
    const st=budgetStatus(b,main,ctx.today);
    out.push({name:b.name,limitP:st.limitP,beforeP:st.spentP,afterP:st.spentP+add});
  }
  return out;
}
function budgetCheck(d,ctx){
  const list=d.type==="batch"?d.items.filter(x=>x.type==="micro"||x.type==="macro"):[d];
  d.budgets=budgetRows(list,ctx);
  d.budgets.forEach(b=>{if(b.afterP>b.limitP)d.warnings.push(b.beforeP>b.limitP?"Your "+b.name+" budget is already over for this month.":"This goes over your "+b.name+" budget by "+fmtTk(b.afterP-b.limitP)+".");
    else if(b.afterP*5>=b.limitP*4&&b.beforeP*5<b.limitP*4)d.warnings.push("This uses "+Math.round(b.afterP*100/b.limitP)+"% of your "+b.name+" budget, with "+fmtTk(b.limitP-b.afterP)+" left this month.")});
}

/* ---------- money that repeats every month (rent, Wi-Fi, salary): it shows up when it's due and is added with a tap ---------- */
const ordinal=n=>n+([11,12,13].includes(n%100)?"th":({1:"st",2:"nd",3:"rd"}[n%10]||"th"));
const dueIn=(month,day)=>month+"-"+pad2(Math.min(day,monthDays(month)));
// the entry a repeat adds for one month always gets the same id, so it can't be added twice
const occId=(r,month)=>hashId("rec|"+r.id+"|"+month);
function recurringDue(entries,today){
  const out=[],m=today.slice(0,7);
  for(const r of(entries||[]).filter(e=>e&&e.type==="recurring")){
    for(const mm of[shiftMonth(m,-1),m]){
      const d=dueIn(mm,+r.day);
      if(d>today||d<(r.date||"")||(r.done||[]).includes(mm))continue;
      const id=occId(r,mm);if(entries.some(e=>e.id===id))continue;
      out.push({rec:r,month:mm,date:d,id,amountP:entryPoisha(r)});
    }
  }
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
// the next time a repeat comes due (from today on), or ""
function recurringNext(r,today){
  const m=today.slice(0,7);
  for(let k=0;k<3;k++){const mm=shiftMonth(m,k),d=dueIn(mm,+r.day);if(d>=today&&d>=(r.date||"")&&!(r.done||[]).includes(mm))return d}
  return"";
}
// one month of a repeat as a draft (the Home card shows it; Add saves it)
function recurringDraft(r,month,ctx){
  const amount=entryPoisha(r),t=r.entryType;
  const acc=r.accountId?ctx.entries.find(e=>e.id===r.accountId&&e.type==="account"):null;
  const base={action:"recurring",type:t,amount,date:dueIn(month,+r.day),desc:r.name||"",party:t==="earning"?r.party||"":"",expr:t==="micro"?String(amount/100):null,
    warnings:[],recurring:{id:r.id,month,name:r.name}};
  return Object.assign(preview(withAccount(base,acc?{item:acc}:null,ctx,t==="earning"),ctx),{opId:occId(r,month)});
}
// skipping a month: it is marked as handled without adding anything
const skipOp=(r,month)=>({kind:"steps",opId:occId(r,month),docId:r.id,steps:[{do:"addTo",id:r.id,field:"done",value:month}]});
// an expense or earning the user adds by hand that matches a repeat still due that month counts as it
function linkRecurring(d,ctx){
  if(!["micro","macro","earning"].includes(d.type)||!d.date||!Number.isInteger(d.amount))return;
  const m=d.date.slice(0,7);
  const due=ctx.entries.filter(r=>r.type==="recurring"&&r.entryType===d.type&&entryPoisha(r)===d.amount&&!(r.done||[]).includes(m)&&(r.date||"").slice(0,7)<=m);
  const named=due.filter(r=>{const a=low(r.name),b=low(d.desc);return a&&b&&(a.includes(b)||b.includes(a))});
  const r=named.length===1?named[0]:due.length===1?due[0]:null;
  if(r)d.recurring={id:r.id,month:m,name:r.name};
}
// what's due or coming up in the next `days` days: repeats, EMIs, loan returns and card bills
function upcomingList(entries,today,days){
  const AC=getAC(),until=addDays(today,days),out=[];
  for(const r of entries.filter(e=>e.type==="recurring")){const d=recurringNext(r,addDays(today,1));if(d&&d<=until)out.push({kind:"recurring",date:d,label:r.name,amountP:entryPoisha(r),entryType:r.entryType,rec:r})}
  for(const e of entries.filter(x=>x.type==="emi")){const s=AC.emiStatus(e,today);if(!s.done&&s.next&&s.next<=until)out.push({kind:"emi",date:s.next,label:(e.name||"EMI")+" installment",amountP:s.monthlyP,card:e.cardId?nameOf(entries,e.cardId):""})}
  for(const l of entries.filter(x=>(x.type==="loanIn"||x.type==="loanOut")&&x.returnDate&&outstandingPoisha(x)>0&&x.returnDate<=until))
    out.push({kind:"loan",date:l.returnDate,label:l.type==="loanOut"?(l.party||"—")+" returns your loan":"You return "+(l.party||"—")+"'s loan",amountP:outstandingPoisha(l),overdue:l.returnDate<today,owe:l.type==="loanIn"});
  for(const r of AC.summarize(entries,today).rows.filter(r=>r.kind==="card"&&r.dueP>0&&r.nextDue&&r.nextDue<=until))
    out.push({kind:"card",date:r.nextDue,label:r.name+" bill",amountP:r.dueP});
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}

/* ---------- several people, each with their own amount ("nayeem 6000 pay, jisan 7000 pay"): one entry each ---------- */
const nfc=s=>String(s??"").normalize("NFC");
const wordSet=a=>new Set(a.map(x=>nfc(x).toLowerCase()));
// small words between a name and its amount: "Rahim ke 500", "Rahim er kach theke 500", "জিসানের কাছে ৭০০০"
const LINKS={ke:"ke",k:"ke",re:"ke",to:"ke",er:"er",r:"er",from:"er",theke:"theke",thke:"theke",kache:"kache",kach:"kache",kase:"kache",kas:"kache",e:"e",te:"e"};
[["কে","ke"],["রে","ke"],["এর","er"],["র","er"],["থেকে","theke"],["কাছে","kache"],["কাছ","kache"],["এ","e"],["তে","e"]].forEach(([k,v])=>LINKS[nfc(k)]=v);
const FILLERS=wordSet(["pay","pai","paay","pabe","pabo","paibo","dilam","disi","dichi","diyechi","dise","dilo","diyeche","nilam","nisi","nichi","niyechi","nise","nilo","niyeche","dhar","dhaar","loan","rin",
  "পায়","পাই","পাবে","দিলাম","দিছি","দিয়েছি","দিল","দিসে","নিলাম","নিছি","নিয়েছি","নিল","ধার","লোন","ঋণ"]);
const CURW=wordSet(["৳","taka","tk","bdt","takar","টাকা","টাকার"]);
const MULTW={k:1e3,hazar:1e3,hajar:1e3,thousand:1e3,lakh:1e5,lac:1e5,crore:1e7,koti:1e7};
[["হাজার",1e3],["লাখ",1e5],["লক্ষ",1e5],["কোটি",1e7]].forEach(([k,v])=>MULTW[nfc(k)]=v);
// a number followed by these is a count, a day or a time, not money
const UNITW=wordSet(["tarikh","tarik","din","days","day","mash","mas","month","months","bochor","year","years","ta","ti","jon","pcs","piece","pieces","kg","gram","g","liter","litre","l","ml",
  "ghonta","hour","hours","minute","minutes","min","percent","th","st","nd","rd","no","number","nombor","bar","times","pice",
  "তারিখ","দিন","মাস","বছর","টা","টি","জন","কেজি","লিটার","ঘণ্টা","ঘন্টা","মিনিট","বার","নম্বর"]);
const MONTHW=wordSet(["jan","january","feb","february","mar","march","apr","april","may","jun","june","jul","july","aug","august","sep","sept","september","oct","october","nov","november","dec","december",
  "জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"]);
// words that are never a name or a thing
const STOPW=wordSet(["ami","amar","amake","amra","amader","tumi","tomar","apni","apnar","se","she","he","o","ora","oder","tader","tara","era","eder","ar","and","or","ba","ebong","aj","ajke","ajk","kal","kalke","gotokal","porshu",
  "today","yesterday","tomorrow","ei","oi","eta","ota","je","jei","holo","hoilo","hoyeche","korlam","korsi","korechi","koro","kore","korte","create","add","make","entry","give","gave","got","get","take","took",
  "lent","lend","borrow","borrowed","paid","payment","repay","repaid","ferot","back","return","returned","only","matro","prai","around","about","approx","more","aro","baki","due","each","prottek","proti",
  "per","of","for","the","a","an","is","was","in","on","at","with","by","my","his","her","their","them","him","me","i","we","you","they","it","total","mot","moto","shob","sob","all","dibe","dibo","debe","debo","nibe","nibo",
  "pelam","paisi","peyechi","khoroch","khorch","spent","spend","owe","owes","owed","sathe","shathe","hisab","hisheb","koto","kono",
  "আমি","আমার","আমাকে","আমরা","সে","ও","ওরা","ওদের","তাদের","তারা","আর","এবং","আজ","আজকে","কাল","গতকাল","এই","ওই","মোট","সব","হলো","করলাম","ফেরত","দিবে","দেবে","নিবে","পেলাম","খরচ"]);
// spending, income and accounts people often write before an amount: never taken for a person
const THINGW=wordSet(["bhat","cha","tea","coffee","nasta","nashta","lunch","dinner","breakfast","khabar","khana","food","bazar","bajar","rickshaw","riksha","rikshaw","bus","cng","uber","pathao","train","launch",
  "fuel","tel","petrol","octane","diesel","gas","bill","current","electricity","internet","wifi","mobile","recharge","flexiload","rent","vara","bhara","basa","medicine","oshudh","doctor","hospital","school",
  "fee","fees","tuition","salary","beton","bonus","profit","shopping","kapor","dress","shoe","juta","gift","phone","laptop","book","boi","movie","snacks","fruit","fol","mach","mangsho","chal","dal","egg",
  "dim","milk","dudh","water","pani","parking","toll","ticket","hotel","cake","pizza","burger","biryani","kacchi","sweets","misti","cigarette","savings","dps","emi","insurance","tax","vat","card","bkash",
  "nagad","rocket","upay","bank","cash","wallet","office","income","earning","freelance","project","mess","meal",
  "ভাত","চা","নাস্তা","বাজার","রিকশা","বাস","ভাড়া","বিল","বেতন","ঔষধ","বিকাশ","নগদ","রকেট","ব্যাংক","ক্যাশ","খাবার","লাঞ্চ","ডিনার"]);
const HONOR=wordSet(["apu","apa","bhai","vai","bhaiya","vaiya","bhaia","mama","khala","chacha","fufu","fupu","kaka","kaki","dada","didi","da","di","bro","sir","uncle","aunty","auntie",
  "আপু","আপা","ভাই","ভাইয়া","মামা","খালা","চাচা","ফুপু","কাকা","কাকি","দাদা","দিদি","দা","দি","স্যার","আংকেল","আন্টি"]);
const isNum=t=>/^\d/.test(t);
const plainWord=w=>!!w&&w.length>=2&&!isNum(w)&&!CURW.has(w)&&!FILLERS.has(w)&&!STOPW.has(w)&&!LINKS[w]&&!MULTW[w]&&!UNITW.has(w)&&!MONTHW.has(w);
// every "word amount" the user wrote, with the small words between them; counts, days and dates are left out
function pairsIn(texts){
  const out=[];
  (texts||[]).forEach(t=>{
    const tk=(nfc(normNumbers(t)).replace(/(\d),(?=\d{3}\b)/g,"$1").match(/৳|\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu)||[]),lw=tk.map(x=>x.toLowerCase());
    for(let i=0;i<tk.length;i++){
      if(!isNum(tk[i])||/^0\d/.test(tk[i]))continue;            // phone numbers and codes start with 0
      let n=Number(tk[i]),j=i+1;
      if(MULTW[lw[j]]){n*=MULTW[lw[j]];j++}
      if(isNum(lw[j]||"")||UNITW.has(lw[j])||MONTHW.has(lw[j]))continue;
      let k=i-1;const link=[];
      while(k>=0&&(CURW.has(lw[k])||FILLERS.has(lw[k])||LINKS[lw[k]])&&i-k<6){if(LINKS[lw[k]])link.unshift(LINKS[lw[k]]);k--}
      if(k>=0&&(MONTHW.has(lw[k])||isNum(lw[k])))continue;     // "Dec 15", "15/12"
      let w=k>=0?tk[k]:"";
      const sfx=w.match(/^([\p{L}\p{M}]{2,}?)(কে|ের|এর)$/u);
      if(sfx){w=sfx[1];link.unshift(sfx[2]==="কে"?"ke":"er")}
      // "সুইটি আপু", "Rahim bhai": the name is both words
      if(HONOR.has(low(w))&&k>0&&plainWord(lw[k-1])&&!HONOR.has(lw[k-1]))w=tk[k-1]+" "+w;
      const p=Math.round(n*100);if(!(p>0&&p<MAX_POISHA))continue;
      out.push({word:plainWord(w.toLowerCase())?w:null,link:link.join(" "),p});
    }
  });
  return out;
}
const nameCase=w=>/^[a-z]/.test(w)?w[0].toUpperCase()+w.slice(1):w;
// people the user already has (loans, projects, money from them) and things already written as spending or income
function knownWords(entries){
  const people=new Set(),things=new Set(),add=(s,v)=>{const x=low(nfc(v));if(x)s.add(x)};
  (entries||[]).forEach(e=>{
    if(e.type==="loanIn"||e.type==="loanOut")add(people,e.party);
    else if(e.type==="project")(e.members||[]).forEach(m=>add(people,m&&m.name||m));
    else if(e.type==="account")add(things,e.name);
    else if(e.type==="micro"||e.type==="macro"||e.type==="earning"){add(things,e.desc);if(e.type==="earning")add(people,e.party||e.person)}
  });
  return{people,things};
}
const isPersonWord=(w,known)=>{const x=low(w);return known.people.has(x)||!THINGW.has(x)&&!known.things.has(x)};
const PEOPLE_ACTIONS=["add_loan_given","add_loan_taken","loan_repayment"];
// one loan from the model, but the message names two or more people, each with their own amount written the same way
function byPeople(intent,ctx){
  if(!PEOPLE_ACTIONS.includes(intent.action)||intent.amount==null&&!intent.amount_expr)return null;
  const known=knownWords(ctx.entries),ps=pairsIn(ctx.texts);
  if(ps.length<2||ps.length>MAX_ITEMS||!ps.every(x=>x.word&&isPersonWord(x.word,known)))return null;
  const names=ps.map(x=>low(x.word));
  if(new Set(names).size<ps.length||new Set(ps.map(x=>x.link)).size>1)return null;
  const amt=intent.amount_expr?parseExprPoisha(intent.amount_expr):toPoisha(intent.amount),sum=ps.reduce((t,x)=>t+x.p,0);
  if(!(amt===sum||ps.some(x=>x.p===amt)))return null;
  const who=low(nfc(intent.person)),bn=x=>/[\u0980-\u09FF]/.test(x);let at=names.indexOf(who);
  // the model wrote the name in the other script ("Rahim" for রহিম): matched by its amount instead, so it joins that person's loans
  if(at<0&&who){const k=ps.findIndex(x=>x.p===amt);if(k>=0&&bn(ps[k].word)!==bn(who))at=k}
  const keepDesc=intent.description&&!names.some(n=>low(intent.description).includes(n))?intent.description:null;
  const items=ps.map((x,i)=>Object.assign(blankItem(),{action:intent.action,amount:x.p/100,person:i===at?intent.person:nameCase(x.word),description:keepDesc,
    account:intent.account,return_date:intent.return_date,loan_direction:intent.loan_direction}));
  return{intent:Object.assign(blankIntent({action:"add_many"}),{date:intent.date,items}),
    note:"Your message has "+ps.length+" people, each with their own amount, so each gets their own entry."};
}
// amounts the user wrote that this one entry leaves out: "You also wrote Jisan ৳7,000…"
function leftOut(intent,draft,ctx){
  const used=new Set([draft.amount,draft.fee,toPoisha(intent.amount),toPoisha(intent.fee)].filter(x=>x!=null&&!isNaN(x)));
  if(intent.amount_expr)numbersIn(intent.amount_expr).forEach(n=>used.add(Math.round(n*100)));
  const seen=new Set();
  pairsIn(ctx.texts).filter(x=>x.word&&!used.has(x.p)).slice(0,3).forEach(x=>{const k=low(x.word)+x.p;if(seen.has(k))return;seen.add(k);
    draft.warnings.push("You also wrote "+nameCase(x.word)+" "+fmtTk(x.p)+", which isn't in this preview. If it's a separate entry, save this one, then tell me about that one on its own.")});
}
function plan(intent,ctx){
  if(ctx.seen&&!(ctx.texts||[]).seen)ctx=Object.assign({},ctx,{texts:Object.assign((ctx.texts||[]).slice(),{seen:new Set(ctx.seen)})});
  const own=!ctx.many&&!ctx.sms;
  const m=own&&byPeople(intent,ctx);
  if(m){const r=planMany(m.intent,ctx);if(r.kind==="preview"&&r.draft.type==="batch")r.draft.warnings.unshift(m.note);return Object.assign(r,{intent:m.intent})}
  const r=planOne(intent,ctx);
  if(own&&r.kind==="preview"&&r.draft&&!["batch","tuition"].includes(r.draft.type)&&ITEM_ACTIONS.includes(intent.action)&&Array.isArray(r.draft.warnings))leftOut(intent,r.draft,ctx);
  return r;
}

/* ---------- replies the app reads itself ---------- */
// a short reply to "How much?" or "Which date?" needs no model: "তেরশো টাকা", "1,300 tk", "Nov 10", "সবগুলাই নভেম্বর ১০ তারিখ"
const AMT_FILL=new Set(["only","matro","just","mot","total","sob","মাত্র","মোট","শুধু"].map(nwKey));
function localAnswer(field,text,today){
  if(field==="amount"){
    const t=nwKey(normNumbers(text)).replace(/[.!?।]+$/u,"").split(/\s+/).map(w=>w.replace(/^৳|(?:tk|taka|টাকা)$/u,"")).filter(w=>w&&!NW_CUR.has(w)&&!AMT_FILL.has(w));
    if(t.length!==1||!/^\d+(?:,\d{2,3})*(?:\.\d{1,2})?$/.test(t[0]))return null;
    const v=Number(t[0].replace(/,/g,"")),p=toPoisha(v);
    return p>0&&p<MAX_POISHA?{amount:v}:null;
  }
  if(field==="date"){const d=dateIn(text,today);return d?{date:d}:null}
  return null;
}
const latinName=w=>{const x=nwKey(w||"").trim();return /[\u0980-\u09FF]/.test(x)?bnToLatin(x):x.replace(/[^a-z]/g,"")};
const sameName=(a,b)=>!!a&&!!b&&(low(nfc(a))===low(nfc(b))||latinName(a).length>=2&&latinName(a)===latinName(b)||soundsLike(a,b));
// one line of a list that is waiting, said again ("1500 ammu" while it asks about আম্মু): it fills that line and the list stays
function intoList(list,one,at){
  const items=list&&list.action==="add_many"&&list.items||[];
  if(!items.length||!one||!ITEM_ACTIONS.includes(one.action))return null;
  const keys=x=>[x.person,x.description].filter(Boolean);
  let i=items.findIndex(x=>keys(one).some(a=>keys(x).some(b=>sameName(a,b))));
  if(i<0&&!one.person&&at!=null&&items[at]&&items[at].action===one.action)i=at;
  if(i<0)return null;
  const set={};for(const k of Object.keys(ITEM_FIELDS))if(!["action","person","description"].includes(k)&&one[k]!=null)set[k]=one[k];
  if(!Object.keys(set).length)return null;
  const next=items.slice();next[i]=Object.assign({},items[i],set);
  return{intent:Object.assign({},list,{items:next}),at:i};
}

/* ---------- several entries in one message: each line is planned like its own message, then saved together ---------- */
const itemSig=it=>[it.action,it.amount,it.amount_expr,low(it.description)].join("|");
const ITEM_WORD={add_expense:"Expense",add_earning:"Earning",add_loan_given:"Loan given",add_loan_taken:"Loan taken",loan_repayment:"Repayment",add_task:"Task",finish_task:"Task",class_taken:"Class",class_off:"Class",set_class_time:"Class time",set_travel:"Distance",
  add_project_cost:"Project cost",add_project_income:"Project income",add_transfer:"Transfer"};
// a line as the user wrote it; an amount only shows when it is in the message
const itemName=(it,texts)=>(it.description||it.person||it.project||ITEM_WORD[it.action])+(it.amount!=null&&amountMentioned(toPoisha(it.amount),texts)?" "+tkTaka(it.amount):"");
const subOpId=(opId,i)=>i?hashId(opId+"#"+i):opId;
// what a line's own answers (account, loan, project…) are kept as; a line never sees another line's answers
const ITEM_CTX={accountId:null,toAccountId:null,feeP:null,loanId:null,projectId:null,payDue:null,targetKey:null,balanceP:null,months:null,day:null,scope:null,
  itemExtras:null,askItem:null,sms:null,noBudget:true,many:true};
function planMany(intent,ctx){
  const items=(intent.items||[]).filter(x=>x&&ITEM_ACTIONS.includes(x.action));
  if(!items.length)return{kind:"answer",text:"Tell me each one with its amount, like \"lunch 120, rickshaw 40, cha 20\"."};
  const IX=ctx.itemExtras||{},drafts=[],left=[];
  for(let i=0;i<items.length;i++){
    const it=items[i],sig=itemSig(it),X=IX[sig]||{};
    const sub=blankIntent(it);if(!sub.date)sub.date=intent.date;if(!sub.when)sub.when=intent.when;
    const r=plan(sub,Object.assign({},ctx,ITEM_CTX,X,{inList:items.length>1,confirmedDates:(ctx.confirmedDates||[]).concat(X.confirmedDates||[])}));
    if(r.kind==="ask"){
      const mine=Object.assign({},X,r.extras||{},r.loanId?{loanId:r.loanId}:{});
      return Object.assign({},r,{intent,loanId:undefined,question:(items.length>1?itemName(it,ctx.texts||[])+" — ":"")+r.question,
        extras:{askItem:i,itemExtras:Object.assign({},IX,{[sig]:mine})}});
    }
    // two lines about the same student: the second one goes on from the first
    if(r.kind==="preview"){drafts.push(r.draft);if(r.draft.type==="tuition")ctx=Object.assign({},ctx,{entries:getTU().after(ctx.entries,r.draft.steps)})}
    else left.push(itemName(it,ctx.texts||[])+": "+(r.text||"can't be added."));
  }
  if(!drafts.length)return{kind:"answer",text:"I couldn't add any of these.\n"+left.join("\n")};
  const w=left.map(x=>"Left out — "+x);
  if(drafts.length===1){const d=drafts[0];budgetCheck(d,ctx);if(w.length)d.warnings=w.concat(d.warnings||[]);return{kind:"preview",draft:d}}
  drafts.forEach(d=>(d.warnings||[]).forEach(x=>w.push(lineOf(d,false)+": "+x)));
  return preview({action:"add_many",type:"batch",items:drafts,amount:null,date:null,desc:"",warnings:w,moves:accountMoves(drafts,ctx)},ctx);
}
// each account's balance before and after the whole list
function accountMoves(drafts,ctx){
  const delta={},add=(id,p)=>{if(id)delta[id]=(delta[id]||0)+p};
  for(const d of drafts){
    if(d.accountId&&["earning","micro","macro","loanIn","loanOut","repayment"].includes(d.type))add(d.accountId,d.accountDir==="in"?d.amount:-d.amount);
    if(d.type==="transfer"){add(d.from,-(d.amount+d.fee));add(d.to,d.amount)}
  }
  return Object.keys(delta).map(id=>{const r=acctRowOf(ctx.entries,id,ctx.today);return r?{id,name:r.name,kind:r.kind,before:r.balP,after:r.balP+delta[id]}:null}).filter(Boolean);
}
function lineOf(x,withDate,mem){
  const t=x.type,acct=x.accountName?" · "+x.accountName:"";
  if(t==="task"||t==="taskDone"||t==="tuition")return x.line;
  const what=t==="earning"?(x.desc||"Earning")+(x.party?" from "+x.party:""):t==="loanOut"?"To "+x.party+(x.desc?" · "+x.desc:""):t==="loanIn"?"From "+x.party+(x.desc?" · "+x.desc:"")
    :t==="repayment"?(x.loanType==="loanOut"?x.party+" paid you back":"You paid "+x.party+" back"):t==="projectItem"?x.projectName+" · "+x.label+(x.paidBy?", paid by "+x.paidBy:"")
    :t==="transfer"?x.fromName+" → "+x.toName+(x.fee?" (fee "+fmtTk(x.fee)+")":""):(x.desc||TYPE_LABEL[t]);
  return what+" · "+fmtTk(x.amount)+(mem&&x.mem?" · amount from memory":"")+(t==="transfer"?"":acct)+(withDate&&x.date?" · "+shortDay(x.date):"");
}
// something that ends in a preview to confirm, not a question or a setting
/* plainly about the app itself and not about money ("settings kothay", "night mode off kore kivabe"): answered from MoTa's own guide
   (agent/guide.js), without asking the model first what kind of message it is. Anything less plain goes to the model, which says app_help */
const APP_WORD=/sett?ings?\b|agent ?mode|night ?(?:mode|glow)|dark ?mode|light ?mode|moving ?light|app ?lock|choose features?|\bfeatures?\b|\btheme\b(?! ?park)|\blanguage\b|back ?up|\bwrapped\b|nightly summary|notification|sign ?out|log ?out|সেটিং|এজেন্ট ?মোড|নাইট ?(?:মোড|গ্লো)|ডার্ক ?মোড|লাইট ?মোড|অ্যাপ ?লক|ফিচার|থিম|ভাষা|ব্যাকআপ|নোটিফিকেশন|লগ ?আউট|সাইন ?আউট/u,
  APP_SWITCH=/agent ?mode|night ?(?:mode|glow)|dark ?mode|light ?mode|moving ?light|app ?lock|এজেন্ট ?মোড|নাইট ?(?:মোড|গ্লো)|ডার্ক ?মোড|লাইট ?মোড|অ্যাপ ?লক/u,
  APP_ASK=/\bkoth?a[yie]+\b|\bki+[abhv]{2,6}e\b|\bk(?:e|a)?mne\b|\bk(?:e)?no\b|\bki jinis|\bki kaj|\bki kore\b|khuje pa|\bpa(?:i|cchi) ?na|\bwhere\b|\bhow\b|\bwhy\b|what (?:is|does)|কোথায়|কোথায়|কিভাবে|কীভাবে|কেমনে|কেন|কী কাজ|কি কাজ|খুঁজে|পাই না|পাচ্ছি না/u,
  APP_ONOFF=/\b(?:on|off|bondho|bondo|chalu)\b|বন্ধ|চালু|অন কর|অফ কর/u,APP_MONEY=/\d{2,}|[০-৯]{2,}|\bkoto\b|khoroch|\btaka\b|\btk\b|৳|spent|কত|খরচ|টাকা/u;
const isAppQuestion=t=>{const s=String(t||"").normalize("NFC").toLowerCase();return s.length<200&&!APP_MONEY.test(s)&&APP_WORD.test(s)&&(APP_ASK.test(s)||APP_SWITCH.test(s)&&APP_ONOFF.test(s))};
const isEntryAction=i=>!["query","cancel","help","app_help","unsupported","open_page","download","set_summary","set_account_total"].includes(i.action);
// a few words for an action that isn't a draft yet
const ACTION_WORD=i=>[i.action.replace(/^(add|loan)_/,"").replace(/_/g," "),i.description||i.person||i.target_text||i.category||i.account||"",i.amount!=null?fmtTk(toPoisha(i.amount)):""].filter(Boolean).join(" ");
const TOTAL_GROUPS=[["Spent",["micro","macro"]],["Earned",["earning"]],["Lent",["loanOut"]],["Borrowed",["loanIn"]],["Paid back",["repayment"]],["Project costs",["projectItem"]],["Moved",["transfer"]]];
const totalsText=items=>TOTAL_GROUPS.map(([l,ts])=>{const p=items.filter(x=>ts.includes(x.type)).reduce((t,x)=>t+x.amount,0);return p?l+" "+fmtTk(p):""}).filter(Boolean).join(" · ");
// the operations a single draft becomes, as steps of one write
function opSteps(op){
  if(op.kind==="steps")return op.steps;
  if(op.kind==="create")return[{do:"create",id:op.docId,data:op.data}];
  if(op.kind==="appendItem")return[{do:"push",id:op.docId,field:"items",item:op.item}];
  if(op.kind==="repay")return[{do:"repay",id:op.docId,repayment:op.repayment}];
  throw new OpError("bad_op","Unknown operation.");
}

/* ---------- changing or deleting many at once ----------
   A change is narrowed by a day, a period, words or an amount (up to 100). A delete can also be all of one kind, or everything
   ("all"), but only when the user said "all" (sob, সব, everything…) or picked it from the question; it's two taps in the app. */
const BULK_TYPES=["expense","earning","loan","transfer"];
const DELETE_TYPES=["expense","earning","loan","transfer","project","project_cost","account","emi","budget","recurring","task","all"];
const MAX_BULK=100,MAX_BULK_DELETE=5000,BULK_CHUNK=200;
const plural=(w,n)=>n===1?w:w==="entry"?"entries":w==="monthly repeat"?"monthly repeats":w+"s";
const bulkName=t=>t==="all"?"entry":TARGET_NAME[t]||"entry";
const ALL_EN=/(^|[^a-z])(sob|shob|sb|sobgula|sobgulo|shobgula|all|everything|every|entire|whole|sokol|shokol|somosto|shomosto|puro|pura|purai|joto|jto|jotogula|reset|wipe)([^a-z]|$)/i,ALL_BN=/সব|সমস্ত|সকল|পুরো|যত|যতগুলো/;
const allMentioned=texts=>(texts||[]).some(t=>ALL_EN.test(String(t))||ALL_BN.test(String(t)));
const MONEY_KINDS=["expense","earning","loan","transfer","project","project_cost"];
// what "everything" is made of, for the preview
const KIND_GROUPS=[["Earnings",["earning"],1],["Expenses",["micro","macro"],1],["Loans",["loanIn","loanOut"],1],["Transfers",["transfer"],1],["Projects and mess months",["project"],0],
  ["Accounts",["account"],0],["EMIs",["emi"],0],["Budgets",["budget"],0],["Monthly repeats",["recurring"],0],["Savings goals",["goal"],0],["Tasks",["task"],0],["Students",["student"],0],["Business sales and costs",["sale","shopcost","shopteam"],0]];
function selectMany(intent,ctx,opt){
  const{entries,today}=ctx,texts=ctx.texts||[],f=[],all=!!(opt&&opt.all);
  let list=intent.target_type==="all"?entries.map(e=>({key:e.id,e,date:e.date||""})):targetsOf(intent.target_type,entries,intent);
  // "all" has no date limit: accounts, budgets and repeats have no date and still count
  if(intent.period&&intent.period!=="all"){const r=periodRange(intent.period,today,intent.period_from,intent.period_to);if(!r)return{answer:"I need a valid start and end date for that period."};
    list=list.filter(c=>c.date>=r[0]&&c.date<=r[1]);f.push(r[2])}
  if(intent.target_date){const d=resolveDate(intent.target_date,texts,today);if(!d)return{answer:"Which day? Say it like \"gotokal\" or \"12 December\"."};
    list=list.filter(c=>c.date===d);f.push(d)}
  if(intent.target_amount!==null&&intent.target_amount!==undefined){const p=toPoisha(intent.target_amount);
    if(p>0&&amountMentioned(p,texts)){list=list.filter(c=>entryPoisha(c.e)===p);f.push(fmtTk(p))}}
  if(intent.target_text){const n=low(intent.target_text),words=n.split(" ").filter(x=>x.length>1);
    const hit=list.filter(c=>{const s=candText(c,entries);return s.includes(n)||(words.length>0&&words.every(x=>s.includes(x)))});
    list=hit.length?hit:list.filter(c=>soundsLike(intent.target_text,candText(c,entries)));f.push("\u201c"+intent.target_text+"\u201d")}
  if(!f.length&&intent.period==="all"&&!all)f.push("all time");
  if(!f.length&&!all)return{answer:UNSUPPORTED_TEXT.bulk};
  return{list:list.sort((a,b)=>byRecent({date:a.date,createdAt:a.e.createdAt},{date:b.date,createdAt:b.e.createdAt})),filters:f};
}
const kindLabel=v=>v==="all"?"Everything":v==="recurring"?"Monthly repeats":v==="emi"?"EMIs":TARGET_NAME[v][0].toUpperCase()+TARGET_NAME[v].slice(1)+"s";
function planBulk(a,intent,ctx,base){
  const{entries,today}=ctx,w=base.warnings,texts=ctx.texts||[],del=a==="bulk_delete";
  const okTypes=del?DELETE_TYPES:BULK_TYPES;
  if(!del&&intent.target_type==="task"){const K=getTK();return K?K.move(intent,ctx,base,TH()):NO_TASKS}
  if(!intent.target_type)return ask(intent,"target_type",{question:"Which kind of entries?",choices:okTypes.map(v=>({label:kindLabel(v),value:v}))});
  if(!okTypes.includes(intent.target_type))return{kind:"answer",text:"I can change many earnings, expenses, loans or transfers at once. Other kinds go one at a time, like \"Cox trip project er nam bodlao\". Deleting works for any kind."};
  if(!del)return planBulkEdit(intent,ctx,base);
  const T=intent.target_type,tn=bulkName(T);
  // a question answered with a chip: "all", or a period
  if(ctx.scope&&ctx.scope!=="all")intent=Object.assign({},intent,{period:ctx.scope});
  // a project's costs: the project named, or every project's
  if(T==="project_cost"&&(intent.project||ctx.projectId)){const pr=resolveProject(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;intent=Object.assign({},intent,{project:pr.project.name});ctx=Object.assign({},ctx,{costsOf:pr.project.id})}
  const amtP=intent.target_amount!=null?toPoisha(intent.target_amount):0;
  const narrowed=!!(intent.target_date||intent.target_text||intent.period&&intent.period!=="all"||amtP>0&&amountMentioned(amtP,texts));
  const kindOk=c=>T!=="expense"||!intent.expense_kind||c.e.type===intent.expense_kind;
  const pool=()=>(T==="all"?entries.map(e=>({e})):targetsOf(T,entries,intent)).filter(c=>kindOk(c)&&(!ctx.costsOf||c.project&&c.project.id===ctx.costsOf));
  if(!narrowed&&ctx.scope!=="all"&&!allMentioned(texts)){
    const n=pool().length,what=T==="expense"&&intent.expense_kind?intent.expense_kind+" "+plural("expense",2):plural(tn,2)+(ctx.costsOf?" in "+intent.project:"");
    if(!n)return{kind:"answer",text:T==="all"?"There's nothing saved yet, so there's nothing to delete.":"You don't have any "+what+", so there's nothing to delete."};
    return ask(intent,"scope",{question:T==="all"?"Delete everything in MoTa? (সব মুছে ফেলবো?)":"Which "+what+"? (কোনগুলো?)",
      choices:[{label:T==="all"?"Everything ("+n+" "+plural("entry",n)+")":"All "+n+" "+(n===1?tn:what),value:"all"},{label:"This month",value:"this_month"},{label:"Today",value:"today"}]});
  }
  const all=!narrowed;
  const sel=selectMany(intent,ctx,{all});if(sel.answer)return{kind:"answer",text:sel.answer};
  const filters=all?[T==="all"?"Everything":"All of them"].concat(sel.filters):sel.filters;
  let list=sel.list.filter(c=>kindOk(c)&&(!ctx.costsOf||c.project&&c.project.id===ctx.costsOf));
  if(T==="expense"&&intent.expense_kind)filters.push(intent.expense_kind);
  if(!list.length)return{kind:"answer",text:"No "+plural(tn,2)+" match "+filters.join(" · ")+", so there's nothing to delete."};
  if(list.length>MAX_BULK_DELETE)return{kind:"answer",text:"That's "+list.length+" "+plural(tn,2)+". I can delete up to "+MAX_BULK_DELETE+" at once. Narrow it down, like \"ei bochor er sob\"."};
  const ents=list.map(c=>c.e);
  if(T==="project_cost"){
    // each cost comes out of its project; the last ones first, so the places of the others don't move
    const ops=list.slice().sort((x,y)=>x.project.id===y.project.id?y.idx-x.idx:x.project.id<y.project.id?-1:1).map(c=>({id:c.project.id,idx:c.idx,expect:fingerprint(c.e)}));
    const projs=[...new Map(list.map(c=>[c.project.id,c.project])).values()];
    if(projs.length>1)w.push("From "+projs.length+" projects: "+projs.slice(0,4).map(p=>p.name).join(", ")+(projs.length>4?"…":"")+".");
    w.push("Who pays whom is worked out again without them.");
    return preview(Object.assign(base,{type:"bulk",targetType:T,filters,amount:null,date:null,mode:"delete",all,count:list.length,totalP:sumPoisha(ents),
      labels:list.slice(0,8).map(c=>candLabel(c,entries,today)),ops,entries:projs.map(p=>Object.assign({},p)),also:[]}),ctx);
  }
  const fees=ents.filter(e=>e.type==="transfer").map(e=>entries.find(x=>x.transferId===e.id)).filter(x=>x&&!ents.includes(x));
  if(fees.length)w.push("Their "+fees.length+" transfer "+(fees.length===1?"fee is":"fees are")+" deleted with them.");
  const reps=ents.reduce((t,e)=>t+(e.repayments||[]).length,0);if(reps)w.push(reps+" "+(reps===1?"repayment goes":"repayments go")+" with them.");
  // a project goes with its costs and payments; a mess month is one too
  const pr=ents.filter(e=>e.type==="project");
  if(pr.length){const c=pr.reduce((t,e)=>t+(e.items||[]).filter(Boolean).length,0),pay=pr.reduce((t,e)=>t+(e.payments||[]).length,0),mess=pr.filter(e=>e.split==="meals").length;
    if(c||pay)w.push("Their "+[c&&c+" "+(c===1?"cost":"costs"),pay&&pay+" "+(pay===1?"payment":"payments")].filter(Boolean).join(" and ")+" go with them.");
    if(mess)w.push(mess===1?"One of them is a mess month, with its meals and bills.":mess+" of them are mess months, with their meals and bills.")}
  if(T==="account"){const ids=new Set(ents.map(e=>e.id)),used=entries.filter(e=>!ids.has(e.id)&&(ids.has(e.accountId)||ids.has(e.cardId)||ids.has(e.from)||ids.has(e.to))).length;
    if(used)w.push(used+" "+plural("entry",used)+" used "+(ents.length===1?"it":"them")+"; they stay, without an account.")}
  if(T==="recurring")w.push("What they already added stays; they just stop adding more.");
  if(T==="all"&&all)w.push("Everything saved in MoTa goes: entries, accounts, projects, EMIs, budgets and repeats. Your settings on this phone stay.");
  if(all)w.push("Undo shows for a few seconds after. To keep a copy, download a backup first.");
  const kinds=T==="all"?KIND_GROUPS.map(([l,ts,money])=>{const g=ents.filter(e=>ts.includes(e.type));return[l,g.length,money?sumPoisha(g):0]}).filter(k=>k[1]):null;
  const totalP=T==="project"?ents.reduce((t,e)=>t+(e.items||[]).reduce((u,i)=>u+(i?entryPoisha(i):0),0),0):MONEY_KINDS.includes(T)?sumPoisha(ents):null;
  return preview(Object.assign(base,{type:"bulk",targetType:T,filters,amount:null,date:null,mode:"delete",all,count:ents.length,totalP,kinds,
    labels:T==="all"?[]:list.slice(0,8).map(c=>candLabel(c,entries,today)),
    ops:ents.map(e=>({id:e.id,expect:fingerprint(e)})),entries:ents.map(e=>Object.assign({},e)),also:fees.map(x=>Object.assign({},x))}),ctx);
}
function planBulkEdit(intent,ctx,base){
  const{entries,today}=ctx,w=base.warnings;
  const sel=selectMany(intent,ctx);if(sel.answer)return{kind:"answer",text:sel.answer};
  const tn=TARGET_NAME[intent.target_type];
  const list=sel.list.map(c=>c.e);
  if(!list.length)return{kind:"answer",text:"No "+plural(tn,2)+" match "+sel.filters.join(" · ")+", so there's nothing to change."};
  if(list.length>MAX_BULK)return{kind:"answer",text:"That's "+list.length+" "+plural(tn,2)+". I can do up to "+MAX_BULK+" at once. Narrow it down, like a shorter period."};
  const common={type:"bulk",targetType:intent.target_type,filters:sel.filters,amount:null,date:null};
  // bulk_edit: what changes
  const T=intent.target_type,kind=T==="expense"?intent.expense_kind:null,desc=(intent.description||"").trim(),person=T==="earning"||T==="loan"?(intent.person||"").trim():"";
  let acc=null,proj=null,cat=null,paidBy=null;
  if(intent.account||ctx.accountId){const r=ctx.accountId?{status:"one",item:entries.find(x=>x.id===ctx.accountId)}:resolveAccount(entries,intent.account,{noCard:T==="earning"});
    if(r.status==="one"&&r.item)acc=r.item;
    else if(r.status==="many")return ask(intent,"account",{choices:acctChoices(r.matches)});
    else return{kind:"answer",text:"There's no account called \""+intent.account+"\" in MoTa. Add it first, like \""+intent.account+" account khulo, balance 5000\"."}}
  if(intent.project){const pr=projectFor(intent,ctx,false);if(pr.ask)return pr.ask;proj=pr.project}
  if(proj&&T==="expense"){
    const cats=projectCats(proj),mem=(proj.members||[]).map(m=>m.name).filter(Boolean),ex={projectId:proj.id};
    if(!intent.category)return ask(intent,"category",{question:"Which cost category in "+proj.name+"?",choices:cats.map(c=>({label:c,value:c})),extras:ex});
    cat=cats.find(c=>low(c)===low(intent.category))||intent.category.trim();
    const m=intent.paid_by?matchByName(mem.map(n=>({n})),intent.paid_by,x=>x.n):{status:"none"};
    if(m.status!=="one")return ask(intent,"paid_by",{question:(intent.paid_by?"\""+intent.paid_by+"\" isn't in "+proj.name+". ":"")+Q.paid_by,choices:mem.map(n=>({label:n,value:n})),extras:ex});
    paidBy=m.item.n;
  }
  const spend=T==="expense"&&!proj?knownCat(intent.category,entries)||saidKind(intent.category,ctx):null;
  if(!kind&&!acc&&!desc&&!person&&!proj&&!spend)return ask(intent,"change",{question:"What should change on these "+list.length+" "+plural(tn,list.length)+"? Like \"macro koro\", \"bKash e dao\" or \"Cox trip e dao\".",choices:[]});
  const inProj=e=>proj&&(proj.items||[]).some(it=>it&&low(it.label)===low(e.desc||"Expense")&&entryPoisha(it)===entryPoisha(e));
  const ops=[];let fees=0,copied=0;
  for(const e of list){
    if(e.transferId){fees++;continue}
    const set={};let retype=null,copy=null;
    if(kind&&(e.type==="micro"||e.type==="macro")&&e.type!==kind)retype=kind;
    if(acc&&["earning","micro","macro","loanIn","loanOut"].includes(e.type)&&e.accountId!==acc.id&&!(acc.kind==="card"&&(e.type==="earning"||e.type==="loanIn")))set.accountId=acc.id;
    if(desc&&low(e.desc)!==low(desc))set.desc=desc;
    if(person&&["earning","loanIn","loanOut"].includes(e.type)&&low(e.party)!==low(person))set.party=person;
    if(proj&&e.type==="earning"&&e.projectId!==proj.id)set.projectId=proj.id;
    if(spend&&(e.type==="micro"||e.type==="macro")&&e.cat!==spend)set.cat=spend;
    if(proj&&(e.type==="micro"||e.type==="macro")){if(inProj(e))copied++;else copy={cat,label:(e.desc||"Expense").split(" · ")[0].slice(0,200),amount:entryPoisha(e)/100,paidBy}}
    if(!Object.keys(set).length&&!retype&&!copy)continue;
    ops.push({id:e.id,expect:fingerprint(e),set,retype,copy,entry:Object.assign({},e)});
  }
  if(fees)w.push(fees+" transfer "+(fees===1?"fee is":"fees are")+" left as "+(fees===1?"it is":"they are")+"; change the transfer instead.");
  if(copied)w.push(copied+" "+(copied===1?"is":"are")+" already in "+proj.name+", so "+(copied===1?"it's":"they're")+" skipped.");
  if(!ops.length)return{kind:"answer",text:"All "+list.length+" "+plural(tn,list.length)+" ("+sel.filters.join(" · ")+") are already like that. Nothing to change."};
  const rows=[],n=f=>ops.filter(f).length;
  if(kind)rows.push(["Kind",(kind==="macro"?"Micro → Macro":"Macro → Micro")+" ("+n(o=>o.retype)+")"]);
  if(acc)rows.push(["Account","→ "+acc.name+" ("+n(o=>o.set.accountId)+")"]);
  if(desc)rows.push(["Description","→ "+desc+" ("+n(o=>o.set.desc)+")"]);
  if(person)rows.push(["Person","→ "+person+" ("+n(o=>o.set.party)+")"]);
  if(spend)rows.push(["Kind of spending","→ "+spend+" ("+n(o=>o.set.cat)+")"]);
  if(proj&&T==="earning")rows.push(["Project","Linked to "+proj.name+" ("+n(o=>o.set.projectId)+")"]);
  if(proj&&T==="expense"){rows.push(["Project","Copied into "+proj.name+" as "+cat+", paid by "+paidBy+" ("+n(o=>o.copy)+")"]);
    w.push("Your expenses stay as they are. "+proj.name+" gets them as costs, so it can split them between its people.")}
  if(acc)w.push("Account balances change to match.");
  return preview(Object.assign(base,common,{mode:"edit",count:ops.length,totalP:ops.reduce((t,o)=>t+entryPoisha(o.entry),0),labels:ops.slice(0,8).map(o=>candLabel({e:o.entry},entries,today)),
    ops,changeRows:rows,projectId:proj&&T==="expense"?proj.id:null,names:acc?{[acc.id]:acc.name}:{}}),ctx);
}

/* ---------- draft validation (runs on preview, after every edit, and again inside the write) ---------- */
const DRAFT_TYPES=["earning","micro","macro","loanIn","loanOut","repayment","projectItem",
  "transfer","account","balance","emi","project","meals","payment","nextMonth","edit","delete","batch","bulk","budget","recurring","goal","deposit","budgets","salaryPlan","task","taskDone","tuition"];
const ITEM_TYPES=["earning","micro","macro","loanIn","loanOut","repayment","projectItem","transfer","task","taskDone","tuition"];
const NEEDS_AMOUNT=["earning","micro","macro","loanIn","loanOut","repayment","projectItem","transfer","emi","payment","budget","recurring","goal","deposit","salaryPlan"];
const NEEDS_DATE=["earning","micro","macro","loanIn","loanOut","repayment","transfer","emi","project","meals","payment","nextMonth","deposit","salaryPlan"];
const okP=p=>Number.isInteger(p)&&p>0&&p<MAX_POISHA;
function validateDraft(d,ctx){
  const e=[];
  if(!d||!DRAFT_TYPES.includes(d.type))return["Unknown entry type."];
  const t=d.type,ents=ctx&&ctx.entries,find=id=>ents&&ents.find(x=>x.id===id);
  const isAcct=id=>{const x=find(id);return!!x&&x.type==="account"};
  if(t==="batch"){
    if(!Array.isArray(d.items)||d.items.length<2||d.items.length>MAX_ITEMS)return["A list needs 2 to "+MAX_ITEMS+" entries."];
    for(const x of d.items){if(!x||!ITEM_TYPES.includes(x.type))return["Unknown entry type."];validateDraft(x,ctx).forEach(m=>{if(!e.includes(m))e.push(m)})}
    return e;
  }
  if(t==="bulk"){
    if(!Array.isArray(d.ops)||!d.ops.length||d.ops.length>(d.mode==="delete"?MAX_BULK_DELETE:MAX_BULK)||!["edit","delete"].includes(d.mode))return["Nothing to change."];
    if(ents&&d.ops.some(o=>!find(o.id)))e.push("Some of these entries no longer exist.");
    if(d.mode==="edit"){
      if(d.ops.some(o=>o.retype&&!["micro","macro"].includes(o.retype)))e.push("Unknown entry type.");
      if(ents&&d.ops.some(o=>o.set&&o.set.accountId&&!isAcct(o.set.accountId)))e.push("That account no longer exists.");
      if(ents&&d.ops.some(o=>(o.copy||o.set&&o.set.projectId)&&!ents.some(x=>x.id===(o.copy?d.projectId:o.set.projectId)&&x.type==="project")))e.push("That project no longer exists.");
      if(d.ops.some(o=>o.set&&o.set.desc!=null&&(typeof o.set.desc!=="string"||o.set.desc.length>200)))e.push("A text field is too long.");
      if(d.ops.some(o=>o.set&&o.set.cat!=null&&!okKind(o.set.cat)))e.push("Unknown kind of spending.");
    }
    return e;
  }
  if(t==="task"){
    const k=d.task;if(!k||typeof k!=="object"||k.type!=="task"||!String(k.name||"").trim()||k.name.length>120)return["Say what has to be done."];
    if(k.date&&!validISO(k.date))e.push("Pick a valid date.");if(ents&&k.projectId&&!ents.some(x=>x.id===k.projectId&&x.type==="project"))e.push("That project no longer exists.");
    return e;
  }
  if(t==="taskDone"){const x=find(d.targetId);if(!d.set||ents&&(!x||x.type!=="task"))e.push("That task no longer exists.");return e}
  // a student's classes and schedule: only those fields, and never the fee or the name
  if(t==="tuition"){
    if(!Array.isArray(d.steps)||!d.steps.length||d.steps.some(x=>!x||!x.set||Object.keys(x.set).some(k=>!["classes","days","slots","once","place","ways"].includes(k))))return["Nothing to change."];
    if(ents&&d.steps.some(x=>!ents.some(y=>y.id===x.id&&y.type==="student")))e.push("That student no longer exists.");return e;
  }
  if(t==="budgets"){
    if(!Array.isArray(d.items)||!d.items.length||d.items.length>10)return["Nothing to set."];
    d.items.forEach(x=>{if(!x||!okP(x.amount))e.push("Amount must be above zero.");else if(typeof x.name!=="string"||!x.name.trim()||x.name.length>60)e.push("Give the budget a short name.");
      else if(ents&&x.existingId&&!ents.some(y=>y.id===x.existingId&&y.type==="budget"))e.push("That budget no longer exists.")});
    return[...new Set(e)];
  }
  if(t==="salaryPlan"&&(!Array.isArray(d.goals)||d.goals.some(x=>!x||!okP(x.amount))))e.push("Amount must be above zero.");
  if((t==="deposit"||t==="salaryPlan")&&ents){const ids=t==="deposit"?[d.goalId]:d.goals.map(x=>x.goalId);
    if(ids.some(id=>!ents.some(y=>y.id===id&&y.type==="goal")))e.push("That goal no longer exists.")}
  if(t==="goal"&&(!String(d.name||"").trim()||d.name.length>60))e.push("Give the goal a short name.");
  if(t==="goal"&&d.date&&!validISO(d.date))e.push("Pick a valid date.");
  if(NEEDS_AMOUNT.includes(t)&&(!Number.isInteger(d.amount)||d.amount<=0||d.amount>=MAX_POISHA))e.push("Amount must be above zero.");
  if((t==="account"||t==="balance")&&(!Number.isInteger(d.amount)||d.amount<0||d.amount>=MAX_POISHA))e.push("Enter an amount of zero or more.");
  if(NEEDS_DATE.includes(t)&&!validISO(d.date))e.push("Pick a valid date.");
  for(const k of["desc","party","category","paidBy","expr","name","from","to"])if(d[k]!=null&&(typeof d[k]!=="string"||d[k].length>200))e.push("A text field is too long.");
  if(t==="projectItem"&&(typeof d.label!=="string"||d.label.length>200))e.push("A text field is too long.");
  if((t==="loanIn"||t==="loanOut")&&!String(d.party||"").trim())e.push("Add who the loan is with.");
  if(d.returnDate&&!validISO(d.returnDate))e.push("Return date isn't a valid date.");
  if(t==="micro"&&d.expr){const p=parseExprPoisha(d.expr);if(p!==d.amount)e.push("The amounts don't add up to the total.")}
  if(d.cat!=null&&t!=="projectItem"&&!((t==="micro"||t==="macro")&&okKind(d.cat)))e.push("Unknown kind of spending.");
  if(t==="projectItem"&&!String(d.category||"").trim())e.push("Pick a category.");
  if(t==="projectItem"&&d.paidBy&&Number.isInteger(d.amount)){const r=getPJ().payersOf(d.paidBy,d.amount/100,{strict:true});if(!r.ok)e.push(r.msg)}
  if(ents&&d.projectId&&!ents.some(x=>x.id===d.projectId&&x.type==="project"))e.push("That project no longer exists.");
  if(ents&&d.accountId&&!isAcct(d.accountId))e.push("That account no longer exists.");
  if(ents&&t==="repayment"){
    const l=find(d.loanId);
    if(!l)e.push("That loan no longer exists.");
    else if(d.amount>outstandingPoisha(l))e.push("Only "+fmtTk(outstandingPoisha(l))+" is still open on this loan.");
  }
  if(t==="transfer"){
    if(!d.from||!d.to||d.from===d.to)e.push("Pick two different accounts.");
    else if(ents&&(!isAcct(d.from)||!isAcct(d.to)))e.push("That account no longer exists.");
    if(!Number.isInteger(d.fee)||d.fee<0||d.fee>=MAX_POISHA)e.push("The fee must be zero or more.");
  }
  if(t==="account"){
    if(!KIND_NAME[d.kind])e.push("Pick what kind of account it is.");
    if(!String(d.name||"").trim()||d.name.length>60)e.push("Give the account a short name.");
  }
  if(t==="emi"){
    if(!Number.isInteger(d.months)||d.months<1||d.months>600)e.push("Months must be a whole number from 1 to 600.");
    if(!String(d.name||"").trim())e.push("Give the EMI a name.");
    if(ents&&d.cardId){const c=find(d.cardId);if(!c||c.type!=="account"||c.kind!=="card")e.push("That card no longer exists.")}
  }
  if(t==="project"){
    if(!String(d.name||"").trim())e.push("Give the project a name.");
    if(!Array.isArray(d.members)||d.members.length>100)e.push("Too many people.");
  }
  const proj=()=>find(d.projectId);
  if(t==="meals"){
    if(!Array.isArray(d.changes)||!d.changes.length||d.changes.some(c=>typeof c.after!=="number"||!(c.after>=0)||c.after>50))e.push("Meals must be from 0 to 50 a day.");
    if(ents&&proj()&&proj().split!=="meals")e.push("That isn't a mess.");
  }
  if(t==="payment"&&(!String(d.from||"").trim()||!String(d.to||"").trim()||low(d.from)===low(d.to)))e.push("Pick two different people.");
  if(t==="budget"&&(!String(d.name||"").trim()||d.name.length>60))e.push("Give the budget a short name.");
  if(t==="budget"&&ents&&d.existingId&&!ents.some(x=>x.id===d.existingId&&x.type==="budget"))e.push("That budget no longer exists.");
  if(t==="recurring"){
    if(!String(d.name||"").trim())e.push("Give it a name, like House rent.");
    if(!["micro","macro","earning"].includes(d.entryType))e.push("Pick whether it's an expense or an earning.");
    if(!Number.isInteger(d.day)||d.day<1||d.day>31)e.push("The day of the month must be from 1 to 31.");
  }
  if(t==="edit"){
    const s=d.set||{};
    if(!Object.keys(s).length&&d.fee==null&&!d.retype&&!(d.unset||[]).length)e.push("Nothing to change.");
    if(d.retype&&!["micro","macro"].includes(d.retype))e.push("Unknown entry type.");
    if("day" in s&&!(Number.isInteger(s.day)&&s.day>=1&&s.day<=31))e.push("The day of the month must be from 1 to 31.");
    if("entryType" in s&&!["micro","macro"].includes(s.entryType))e.push("Unknown entry type.");
    if("auto" in s&&typeof s.auto!=="boolean")e.push("Unknown setting.");
    if("amount" in s&&!(toPoisha(s.amount)>0&&toPoisha(s.amount)<MAX_POISHA))e.push("Amount must be above zero.");
    if("date" in s&&!validISO(s.date)&&!(d.targetType==="task"&&s.date===""))e.push("Pick a valid date.");
    if("returnDate" in s&&s.returnDate&&!validISO(s.returnDate))e.push("Return date isn't a valid date.");
    if("months" in s&&!(Number.isInteger(s.months)&&s.months>=1&&s.months<=600))e.push("Months must be a whole number from 1 to 600.");
    for(const k of["desc","party","name","label","cat","paidBy"])if(k in s&&(typeof s[k]!=="string"||s[k].length>200||(["name","label","cat"].includes(k)&&!s[k].trim())))e.push("A text field is empty or too long.");
    if(ents&&s.accountId&&!isAcct(s.accountId))e.push("That account no longer exists.");
    if(d.fee!=null&&(!Number.isInteger(d.fee)||d.fee<0||d.fee>=MAX_POISHA))e.push("The fee must be zero or more.");
  }
  if((t==="edit"||t==="delete")&&ents){
    const x=find(d.targetId);
    if(!x||(d.idx!=null&&x.type!=="project"))e.push("That entry no longer exists.");
  }
  return e;
}
const TYPE_LABEL={earning:"Earning",micro:"Micro expense",macro:"Macro expense",loanIn:"Loan received",loanOut:"Loan given",repayment:"Loan repayment",projectItem:"Project cost",
  transfer:"Transfer",account:"New account",balance:"Balance update",emi:"EMI",project:"New project",meals:"Meals",payment:"Payment",nextMonth:"Next mess month",edit:"Change",delete:"Delete",
  batch:"Several entries",bulk:"Many entries",budget:"Budget",recurring:"Every month",goal:"Savings goal",deposit:"Put aside",budgets:"Budgets made for you",salaryPlan:"Salary plan",task:"New task",taskDone:"Task done",tuition:"Tuition"};
const sign=p=>(p<0?"−":"")+fmtTk(Math.abs(p));
const moveText=(name,b,a)=>name+(b?" · "+balText(b)+" → "+balText(a):"");
function editValue(k,v,d){
  if(k==="auto")return v?"Yes, on its day":"No, I tap Add";
  if(v===null||v===undefined||v==="")return"—";
  if(k==="amount")return tkTaka(v);
  if(k==="accountId")return(d.names&&d.names[v])||"(removed account)";
  if(k==="entryType")return TYPE_LABEL[v]||String(v);
  return String(v);
}
function describeDraft(d){
  if(d.type==="batch")return describeBatch(d);
  if(d.type==="goal"){const rows=[["Type",TYPE_LABEL.goal],["Saving for",d.name],["Amount",fmtTk(d.amount)],["By",d.date?shortDay(d.date)+" "+d.date.slice(0,4):"No date"]];
    if(d.perMonthP)rows.push(["A month",fmtTk(d.perMonthP)+" for "+d.monthsLeft+" month"+(d.monthsLeft===1?"":"s")+", this one counted"]);
    rows.push(["How","Say \u201c"+d.name+" goal e 2000 rakhlam\u201d when you put money aside. It doesn't move money between your accounts."]);return rows}
  if(d.type==="deposit")return[["Type","Put aside for a goal"],["Goal",d.name],["Amount",fmtTk(d.amount)],["Date",d.date],
    ["Saved",fmtTk(d.beforeP)+" → "+fmtTk(d.afterP)+" of "+fmtTk(d.targetP)+" ("+d.pct+"%)"+(d.reaches?" · reached":"")],["How","It counts toward the goal. Your accounts don't change."]];
  if(d.type==="budgets"){const rows=[["Type",TYPE_LABEL.budgets],["Based on",d.basis]];
    d.items.forEach(x=>rows.push([x.name,(x.existingId&&!x.same?fmtTk(x.before)+" → ":"")+fmtTk(x.amount)+" a month"+(x.same?" (already set)":"")+" · usually "+fmtTk(x.avgP)]));
    rows.push(["Total",fmtTk(d.items.reduce((t,x)=>t+x.amount,0))+" a month · you spend about "+fmtTk(d.spendAvgP)]);
    if(d.earnAvgP)rows.push(["Earned","about "+fmtTk(d.earnAvgP)+" a month"]);
    return rows}
  if(d.type==="salaryPlan"){const rows=[["Type",TYPE_LABEL.salaryPlan],["Salary",fmtTk(d.amount)],["Until",shortDay(d.next)+" ("+d.days+" days)"],
    ["To pay",d.bills.length?fmtTk(d.billsP):"Nothing due"]];
    d.bills.slice(0,6).forEach(x=>rows.push(["",shortDay(x.date)+" · "+x.label+" "+fmtTk(x.amountP)]));
    if(d.bills.length>6)rows.push(["","…and "+(d.bills.length-6)+" more"]);
    rows.push(["Put aside",fmtTk(d.goalsP)]);
    d.goals.forEach(x=>rows.push(["",x.name+" "+fmtTk(x.amount)+" · "+x.why]));
    rows.push(["To spend",sign(d.restP)+(d.perDayP?" · about "+fmtTk(d.perDayP)+" a day":"")]);
    if(d.budSumP)rows.push(["Budgets",fmtTk(d.budSumP)+" a month"]);
    rows.push(["How","Saving adds these amounts to your goals. It doesn't move money between your accounts."]);return rows}
  if(d.type==="bulk")return describeBulk(d);
  if(d.type==="recurring"){
    const rows=[["Type",TYPE_LABEL.recurring],["Name",d.name],["Each month",fmtTk(d.amount)],["Saves as",TYPE_LABEL[d.entryType]],["Repeats","Every month on the "+ordinal(d.day)],["First",d.date]];
    if(d.accountName)rows.push([d.entryType==="earning"?"Received in":"Paid from",d.accountName]);
    if(d.party)rows.push(["From",d.party]);
    rows.push(["How",d.auto?"Adds itself on its day when you open MoTa, with Undo. Home shows it 3 days before.":"When it's due it shows on Home. Tap Add to save it, or Skip."]);
    return rows;
  }
  const t=d.type,rows=[["Type",t==="project"&&d.split==="meals"?"New mess month":t==="edit"||t==="delete"?TYPE_LABEL[t]+" "+(TARGET_NAME[d.targetType]||"entry"):TYPE_LABEL[t]]];
  if(t==="task"||t==="taskDone")return rows.concat(d.rows);
  if(t==="tuition")return[["Type",d.title]].concat(d.rows);
  if(t==="budget"&&d.existingId)rows.push(["Budget for",d.name],["Each month",fmtTk(d.before)+" → "+fmtTk(d.amount)]);
  else if(t==="budget")rows.push(["Budget for",d.name],["Each month",fmtTk(d.amount)]);
  else if(NEEDS_AMOUNT.includes(t))rows.push([t==="emi"?"Each month":"Amount",fmtTk(d.amount)]);
  if(t==="micro"&&d.expr&&/[+-]/.test(d.expr.replace(/^[-+]/,"")))rows.push(["Adds up",d.expr]);
  if(d.date&&!["emi","nextMonth","project","recurring"].includes(t))rows.push(["Date",d.date]);
  if(t==="repayment"){
    rows.push(["Loan",(d.loanType==="loanIn"?"From ":"To ")+d.party]);
    rows.push(["Open before",fmtTk(d.outstandingBefore)],["Open after",fmtTk(d.outstandingBefore-d.amount)]);
    if(d.outstandingBefore-d.amount===0)rows.push(["Status","Marked as returned"]);
  }
  if(t==="projectItem"){rows.push([/^mess$/i.test(d.projectName)?"Mess":"Project",d.projectName],["Category",d.category+(d.newCategory?" (new)":"")],["Item",d.label]);if(d.paidBy){const pl=getPJ().payersOf(d.paidBy,d.amount/100).list;rows.push(["Paid by",pl.length>1?pl.map(x=>x.name+" "+fmtTk(x.P)).join(" · "):d.paidBy])}
    if(d.even!=null)rows.push(["Shared",d.even?"Equally (fixed bill)":"By meals"])}
  else if(d.projectName&&!["meals","payment","nextMonth"].includes(t))rows.push(["Project",d.projectName]);
  if(d.party&&t!=="repayment")rows.push([t==="loanOut"?"To":"From",d.party]);if(d.feeOf)rows.push(["Fee for",d.feeOf]);
  if(d.accountId&&d.accountName&&t!=="balance")rows.push([d.accountDir==="in"?"Received in":"Paid from",moveText(d.accountName,d.acctBefore,d.acctAfter)]);
  if(t==="transfer"){
    const fb=d.fromBefore,tb=d.toBefore;
    rows.push(["From",moveText(d.fromName,fb,fb&&{kind:fb.kind,balP:fb.balP-d.amount-d.fee})],["To",moveText(d.toName,tb,tb&&{kind:tb.kind,balP:tb.balP+d.amount})]);
    if(d.fee)rows.push(["Fee",fmtTk(d.fee)+" from "+d.fromName+", counts as spent"]);
  }
  if(t==="account")rows.push(["Name",d.name],["Kind",KIND_NAME[d.kind]],[d.kind==="card"?"Due now":"Balance now",fmtTk(d.amount)]);
  if(t==="balance")rows.push(["Account",d.name],[d.kind==="card"?"Due before":"Balance before",d.kind==="card"?fmtTk(Math.max(0,-d.beforeP)):sign(d.beforeP)],
    [d.kind==="card"?"Due now":"Balance now",fmtTk(d.amount)],["How","The opening amount changes so the balance matches. Past entries stay."]);
  if(t==="budget"){rows.push(["Counts",d.what],["Spent so far",fmtTk(d.spentP)+" in "+monthName(d.month)+" ("+Math.round(d.spentP*100/d.amount)+"%)"])}
  if(t==="emi"){rows.push(["Name",d.name],["Months",String(d.months)],["Total",fmtTk(d.amount*d.months)],["First installment",d.date]);if(d.cardName)rows.push(["Card",d.cardName])}
  if(t==="project"){rows.push(["Name",d.name],["Starts",d.date],["Split",d.splitText||(d.split==="meals"?"By meals":"Equally")])}
  if(t==="meals"){rows.push(["Mess",d.projectName]);d.changes.forEach(c=>rows.push([c.name,(c.before===c.after?"":c.before+" → ")+c.after+" meal"+(c.after===1?"":"s")+" (month "+c.totalAfter+")"]))}
  if(t==="payment")rows.push([d.meals?"Mess":"Project",d.projectName],[d.meals?"Who gave":"Who paid",d.from],["To",d.to]);
  if(t==="nextMonth"){rows.push(["From",d.projectName],["New month",d.nextName],["Starts",d.date],["People",d.people.join(", ")||"—"]);
    if(d.bills.length)rows.push(["Bills copied",d.bills.join(" · ")]);
    rows.push(["Still owed",d.owed.length?d.owed.join(" · ")+" (carried over)":"Nothing"])}
  if(t==="edit"&&d.rows)rows.push(["Task",d.label],...d.rows);
  else if(t==="edit"){rows.push(["Entry",d.label]);
    if(d.retype)rows.push(["Kind",TYPE_LABEL[d.entry.type]+" → "+TYPE_LABEL[d.retype]]);
    Object.keys(d.set).filter(k=>EDIT_LABEL[k]).forEach(k=>rows.push([EDIT_LABEL[k],editValue(k,d.before[k],d)+" → "+editValue(k,d.set[k],d)]));
    if(d.fee!=null)rows.push(["Fee",fmtTk(d.feeBefore)+" → "+fmtTk(d.fee)])}
  if(t==="delete")rows.push(["Entry",d.label]);
  if(d.desc&&!["projectItem","account","emi","project","edit","delete","meals","nextMonth","budget"].includes(t))rows.push(["Description",d.desc]);
  if(d.sms){rows.push(["Read from",d.sms.label]);
    if(d.sms.balanceP!=null&&d.sms.afterP!=null)rows.push(["SMS balance",fmtTk(d.sms.balanceP)+(d.sms.afterP===d.sms.balanceP?" ✓ same as MoTa":" · MoTa will show "+sign(d.sms.afterP))])}
  if(d.returnDate)rows.push(["Return by",d.returnDate]);
  if(d.cat&&(t==="micro"||t==="macro"))rows.push(["Kind of spending",d.cat]);
  if(d.learned)rows.push(["Remembered",d.learned]);
  budgetLines(d,rows);
  if(d.recurring&&t!=="recurring")rows.push(["Repeats","Counts as "+d.recurring.name+" for "+monthName(d.recurring.month)]);
  return rows;
}
const budgetLines=(d,rows)=>(d.budgets||[]).forEach(b=>rows.push(["Budget",b.name+": "+fmtTk(b.afterP)+" of "+fmtTk(b.limitP)+" this month ("+Math.round(b.afterP*100/b.limitP)+"%)"]));
function describeBatch(d){
  const off=d.action==="offset_loans",each=off?d.items.filter(x=>x.loanType==="loanOut").reduce((t,x)=>t+x.amount,0):0;
  const rows=[["Type",off?"Loans cut against each other":d.items.length+" entries"]],dates=[...new Set(d.items.map(x=>x.date))];
  if(dates.length===1&&dates[0])rows.push(["Date",dates[0]]);
  d.items.forEach((x,i)=>rows.push([(i+1)+". "+TYPE_LABEL[x.type],lineOf(x,dates.length>1,true)]));
  (d.moves||[]).forEach(m=>rows.push([m.name,balText({kind:m.kind,balP:m.before})+" → "+balText({kind:m.kind,balP:m.after})]));
  budgetLines(d,rows);
  d.items.filter(x=>x.recurring).forEach(x=>rows.push(["Repeats",(x.desc||TYPE_LABEL[x.type])+" counts as "+x.recurring.name+" for "+monthName(x.recurring.month)]));
  const sums=totalsText(d.items);if(off||sums)rows.push(off?["Each side",fmtTk(each)+" less, no money moves"]:["Total",sums]);
  return rows;
}
function describeBulk(d){
  const tn=bulkName(d.targetType),everything=d.targetType==="all"&&d.all;
  const rows=[["Type",everything?"Delete everything: "+d.count+" "+plural("entry",d.count):(d.mode==="delete"?"Delete ":"Change ")+(d.all?"all ":"")+d.count+" "+plural(tn,d.count)],["Which",d.filters.join(" · ")]];
  (d.kinds||[]).forEach(([l,n,p],i)=>rows.push([i?"":"What",l+" "+n+(p?" · "+fmtTk(p):"")]));
  d.labels.forEach((l,i)=>rows.push([i?"":"Entries",l]));
  if(d.labels.length&&d.count>d.labels.length)rows.push(["","…and "+(d.count-d.labels.length)+" more"]);
  (d.changeRows||[]).forEach(r=>rows.push(r));
  if(d.totalP!=null)rows.push([d.targetType==="project"?"Their costs":"Total",fmtTk(d.totalP)]);
  return rows;
}
// the chat line after a save
function doneText(d){
  const t=d.type;
  if(t==="task")return"Saved ✓ Task: "+d.task.name+(d.when?", "+d.when:"")+".";
  if(t==="taskDone")return"Done ✓ "+d.name+(d.next?". Next: "+d.next:"")+"."+(d.cost?" It may have cost "+tkTaka(d.cost)+": say \u201c"+d.name+" "+d.cost+"\u201d to save it as an expense.":"");
  if(t==="tuition")return d.said;
  if(t==="transfer")return"Saved ✓ Transfer "+fmtTk(d.amount)+", "+d.fromName+" → "+d.toName+(d.fee?", fee "+fmtTk(d.fee):"")+".";
  if(t==="account")return"Saved ✓ "+d.name+" ("+KIND_NAME[d.kind]+") with "+(d.kind==="card"?"due ":"")+fmtTk(d.amount)+".";
  if(t==="balance")return"Saved ✓ "+d.name+" is now "+(d.kind==="card"?"due "+fmtTk(d.amount):fmtTk(d.amount))+".";
  if(t==="emi")return"Saved ✓ EMI "+d.name+", "+fmtTk(d.amount)+" a month for "+d.months+" months.";
  if(t==="project")return"Saved ✓ "+(d.split==="meals"?"Mess month ":"Project ")+d.name+".";
  if(t==="meals")return"Saved ✓ Meals for "+d.date+" in "+d.projectName+".";
  if(t==="payment")return"Saved ✓ "+d.from+" → "+d.to+" "+fmtTk(d.amount)+" in "+d.projectName+".";
  if(t==="nextMonth")return"Started ✓ "+d.nextName+".";
  if(t==="edit")return"Changed ✓ "+d.label+(d.retype?" (now "+d.retype+")":"")+".";
  if(t==="batch"&&d.action==="offset_loans")return"Saved ✓ Loans with "+d.items[0].party+" cut against each other: "+fmtTk(d.items.filter(x=>x.loanType==="loanOut").reduce((u,x)=>u+x.amount,0))+" less on each side.";
  if(t==="batch"&&d.items.every(x=>x.type==="tuition"))return d.items.map(x=>x.said).join("\n");
  if(t==="batch")return"Saved ✓ "+d.items.length+" entries: "+totalsText(d.items)+".";
  if(t==="bulk")return d.targetType==="all"&&d.all?"Deleted ✓ everything: "+d.count+" "+plural("entry",d.count)+".":(d.mode==="delete"?"Deleted ✓ ":"Changed ✓ ")+d.count+" "+plural(bulkName(d.targetType),d.count)+".";
  if(t==="budget")return"Saved ✓ "+d.name+" budget: "+fmtTk(d.amount)+" a month.";
  if(t==="goal")return"Saved ✓ Savings goal "+d.name+": "+fmtTk(d.amount)+(d.date?" by "+monthName(d.date.slice(0,7))+(d.perMonthP?", "+fmtTk(d.perMonthP)+" a month":""):"")+".";
  if(t==="deposit")return"Saved ✓ "+fmtTk(d.amount)+" put aside for "+d.name+": "+fmtTk(d.afterP)+" of "+fmtTk(d.targetP)+" ("+d.pct+"%)"+(d.reaches?". You reached it!":".");
  if(t==="budgets"){const k=d.items.filter(x=>!x.same);return"Saved ✓ "+k.length+" budget"+(k.length===1?"":"s")+": "+k.map(x=>x.name+" "+fmtTk(x.amount)).join(", ")+". I'll warn you before you go over."}
  if(t==="salaryPlan")return"Done ✓ Put aside "+fmtTk(d.goalsP)+": "+d.goals.map(x=>x.name+" "+fmtTk(x.amount)).join(", ")+". Keep "+sign(d.restP)+" for the next "+d.days+" days"+(d.perDayP?", about "+fmtTk(d.perDayP)+" a day":"")+".";
  if(t==="recurring")return"Saved ✓ "+d.name+", "+fmtTk(d.amount)+" every month on the "+ordinal(d.day)+". The first one is due "+d.date+(d.auto?" and adds itself.":".");
  if(t==="delete")return"Deleted ✓ "+d.label+".";
  return"Saved ✓ "+TYPE_LABEL[t]+" "+fmtTk(d.amount)+".";
}

/* ---------- writes (FB-003 atomic, FB-004 idempotent, FB-006 audit) ---------- */
function newOperationId(rand){
  const b=new Uint8Array(12);(rand||(a=>globalThis.crypto.getRandomValues(a)))(b);
  return"ag_"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
}
function draftToOp(d,{uid,opId,now}){
  const audit={source:"ai_agent",operationId:opId,createdBy:uid};
  const amount=d.amount/100,t=d.type;
  if(t==="projectItem"){const item=Object.assign({cat:d.category.trim(),label:(d.label||d.category).trim(),amount,paidBy:(d.paidBy||"").trim()},d.even?{even:true}:{},audit,{createdAt:now});
    return{kind:"appendItem",opId,docId:d.projectId,item}}
  if(t==="repayment")return{kind:"repay",opId,docId:d.loanId,repayment:Object.assign({date:d.date,amount},d.accountId?{accountId:d.accountId}:{},audit,{createdAt:now})};
  const steps=[],create=(id,data)=>steps.push({do:"create",id,data});
  if(t==="task"){create(opId,Object.assign({},d.task,{createdAt:now},audit));return{kind:"steps",opId,docId:opId,steps}}
  if(t==="tuition")return{kind:"steps",opId,docId:d.steps[0].id,steps:d.steps.map(x=>({do:"update",id:x.id,set:x.set,expect:x.expect}))};
  if(t==="taskDone")return{kind:"steps",opId,docId:d.targetId,steps:[{do:"update",id:d.targetId,set:d.set,expect:d.expect}]};
  // an entry saved again as the other kind of expense: new id, same fields, its own audit stamp
  const retyped=(e,set,type,id)=>{const x=Object.assign({},e,set,{type,source:"ai_agent",operationId:id,createdBy:uid});delete x.id;
    if(type==="micro")x.expr=set&&set.expr||String(x.amount);else delete x.expr;return x};
  if(t==="batch"){
    d.items.forEach((x,i)=>opSteps(draftToOp(x,{uid,opId:subOpId(opId,i),now})).forEach(s=>steps.push(s)));
    return{kind:"steps",opId,docId:steps[0].id,steps};
  }
  if(t==="bulk"){
    d.ops.forEach((o,i)=>{
      if(d.mode==="delete")return steps.push(o.idx!=null?{do:"item",id:o.id,idx:o.idx,expect:o.expect,remove:true}:{do:"delete",id:o.id,expect:o.expect});
      if(o.retype){const nid=hashId(opId+"#r"+i);steps.push({do:"create",id:nid,data:retyped(o.entry,o.set,o.retype,nid)},{do:"delete",id:o.id,expect:o.expect})}
      else if(Object.keys(o.set).length)steps.push({do:"update",id:o.id,set:o.set,expect:o.expect});
      if(o.copy)steps.push({do:"push",id:d.projectId,field:"items",item:Object.assign({},o.copy,{source:"ai_agent",operationId:hashId(opId+"#c"+i),createdBy:uid,createdAt:now})});
    });
    if(d.mode==="delete")(d.also||[]).forEach(x=>steps.push({do:"delete",id:x.id,optional:true}));
    // a long delete is saved in parts (each part all or nothing)
    return Object.assign({kind:"steps",opId,docId:steps[0].id,steps},d.mode==="delete"&&steps.length>BULK_CHUNK?{chunk:BULK_CHUNK}:{});
  }
  if(t==="budget"){
    if(d.existingId)steps.push({do:"update",id:d.existingId,set:{amount},expect:d.expect});
    else create(opId,Object.assign({type:"budget",name:d.name.trim(),amount,createdAt:now},audit));
    return{kind:"steps",opId,docId:steps[0].id,steps};
  }
  if(t==="goal"){create(opId,Object.assign({type:"goal",name:d.name.trim(),amount,date:d.date||"",deposits:[],createdAt:now},audit));return{kind:"steps",opId,docId:opId,steps}}
  const dep=(goalId,amountP,id)=>({do:"deposit",id:goalId,item:{date:d.date,amount:amountP/100,source:"ai_agent",operationId:id,createdBy:uid,createdAt:now}});
  if(t==="deposit")return{kind:"steps",opId,docId:d.goalId,steps:[dep(d.goalId,d.amount,opId)]};
  if(t==="salaryPlan"){d.goals.forEach((x,i)=>steps.push(dep(x.goalId,x.amount,subOpId(opId,i))));return{kind:"steps",opId,docId:steps[0].id,steps}}
  if(t==="budgets"){
    d.items.forEach((x,i)=>{if(x.same)return;const a=x.amount/100;
      if(x.existingId)steps.push({do:"update",id:x.existingId,set:{amount:a},expect:x.expect});
      else{const id=subOpId(opId,i);create(id,Object.assign({type:"budget",name:x.name,amount:a,createdAt:now},audit,{operationId:id}))}});
    return{kind:"steps",opId,docId:steps[0].id,steps};
  }
  if(t==="recurring"){
    create(opId,Object.assign({type:"recurring",name:d.name.trim(),amount,entryType:d.entryType,day:d.day,date:d.date,done:[],createdAt:now},
      d.accountId?{accountId:d.accountId}:{},d.party?{party:d.party.trim()}:{},d.auto?{auto:true}:{},audit));
    return{kind:"steps",opId,docId:opId,steps};
  }
  if(t==="transfer"){
    create(opId,Object.assign({type:"transfer",createdAt:now,date:d.date,amount,from:d.from,to:d.to,desc:(d.desc||"").trim()},audit));
    // the fee is a small expense from the sending account, saved with the transfer (same id + "_fee", like the app does)
    if(d.fee>0)create(opId+"_fee",{type:"micro",date:d.date,amount:d.fee/100,expr:String(d.fee/100),desc:"Transaction fee · "+d.fromName+" → "+d.toName,accountId:d.from,transferId:opId,createdAt:now});
  }
  else if(t==="account")create(opId,Object.assign({type:"account",kind:d.kind,name:d.name.trim(),opening:d.kind==="card"?(d.amount?-amount:0):amount,createdAt:now},audit));
  else if(t==="balance")steps.push({do:"update",id:d.accountId,set:{opening:d.opening},expect:{opening:d.openingBefore??null}});
  else if(t==="emi")create(opId,Object.assign({type:"emi",name:d.name.trim(),amount,months:d.months,date:d.date,createdAt:now},d.cardId?{cardId:d.cardId}:{},audit));
  else if(t==="project")create(opId,Object.assign({type:"project",name:d.name.trim(),date:d.date,createdAt:now,members:d.members,items:[]},d.split==="meals"?{split:"meals"}:{},audit));
  else if(t==="meals")steps.push({do:"meals",id:d.projectId,date:d.date,changes:d.changes.map(c=>({name:c.name,before:c.before,after:c.after}))});
  else if(t==="payment")steps.push({do:"push",id:d.projectId,field:"payments",item:Object.assign({from:d.from,to:d.to,amount,date:d.date},audit,{createdAt:now})});
  else if(t==="nextMonth")steps.push({do:"nextMonth",id:d.projectId,newId:opId,name:d.nextName,date:d.date,today:d.today,owedSig:d.owedSig,now,audit});
  else if(t==="edit"){
    if(d.retype){const nid=hashId(opId+"#r");steps.push({do:"create",id:nid,data:retyped(d.entry,d.set,d.retype,nid)},{do:"delete",id:d.targetId,expect:d.expect})}
    else if(Object.keys(d.set).length||(d.unset||[]).length)steps.push(d.idx!=null?{do:"item",id:d.targetId,idx:d.idx,expect:d.expect,set:d.set}:Object.assign({do:"update",id:d.targetId,set:d.set,expect:d.expect},(d.unset||[]).length?{unset:d.unset}:{}));
    const fd=d.feeData,fee=d.fee;
    if(fd&&d.feeDoc&&fee===0)steps.push({do:"delete",id:d.feeDoc.id,expect:d.feeDoc.expect});
    else if(fd&&d.feeDoc&&(fee!=null||d.set.date))steps.push({do:"update",id:d.feeDoc.id,expect:d.feeDoc.expect,
      set:Object.assign({},fee!=null?{amount:fee/100,expr:String(fee/100)}:{},d.set.date?{date:d.set.date}:{})});
    else if(fd&&!d.feeDoc&&fee>0)steps.push({do:"create",id:d.targetId+"_fee",data:{type:"micro",date:fd.date,amount:fee/100,expr:String(fee/100),desc:fd.desc,accountId:fd.accountId,transferId:d.targetId,createdAt:now}});
  }
  else if(t==="delete"){
    if(d.idx!=null)steps.push({do:"item",id:d.targetId,idx:d.idx,expect:d.expect,remove:true});
    else{steps.push({do:"delete",id:d.targetId,expect:d.expect});(d.also||[]).forEach(x=>steps.push({do:"delete",id:x.id,optional:true}))}
  }
  if(steps.length)return{kind:"steps",opId,docId:steps[0].id,steps};
  const data=Object.assign({type:t,createdAt:now,date:d.date,amount,desc:(d.desc||"").trim()},audit);
  if(t==="micro")data.expr=d.expr||String(amount);
  if(t==="earning"||t==="loanIn"||t==="loanOut")data.party=(d.party||"").trim();
  if(t==="loanIn"||t==="loanOut"){data.returnDate=d.returnDate||"";data.settled=false}
  if(t==="earning"&&d.projectId)data.projectId=d.projectId;if(t==="earning"&&d.fee1)Object.assign(data,d.fee1);
  if((t==="micro"||t==="macro")&&d.cat)data.cat=d.cat;
  if(d.accountId)data.accountId=d.accountId;
  // a repeat's month: saved with the entry, so it stops showing as due
  if(d.recurring)return{kind:"steps",opId,docId:opId,steps:[{do:"create",id:opId,data},{do:"addTo",id:d.recurring.id,field:"done",value:d.recurring.month,optional:true}]};
  return{kind:"create",opId,docId:opId,data};
}
class OpError extends Error{constructor(code,msg){super(msg);this.code=code}}
const CHANGED="This changed since the preview (maybe on another device). Nothing was saved. Ask me again to see it as it is now.";
const r2=x=>Math.round(x*100)/100;
// a project item by position, or where it moved to if the list changed
function findItem(items,idx,expect){
  if(items[idx]&&matches(items[idx],expect))return idx;
  const at=items.map((x,i)=>x&&matches(x,expect)?i:-1).filter(i=>i>=0);
  return at.length===1?at[0]:-1;
}
// one step of a multi-document write; returns false when it was already done (a retry), throws when the data moved on
function applyStep(s,docs,op){
  const cur=docs[s.id];
  if(s.do==="create"){if(cur)return false;docs[s.id]={data:s.data,write:"set"};return true}
  if(!cur||cur.write==="delete"){if(s.do==="delete"||s.optional)return false;throw new OpError("not_found","That entry no longer exists.")}
  const d=cur.data;
  if(s.do==="delete"){if(s.expect&&!matches(d,s.expect))throw new OpError("conflict",CHANGED);docs[s.id]={data:d,write:"delete"};return true}
  const put=nd=>{docs[s.id]={data:nd,write:"set"};return true};
  if(s.do==="update"){
    if(Object.keys(s.set).length&&matches(d,s.set)&&!(s.unset||[]).some(k=>k in d))return false;
    if(s.expect&&!matches(d,s.expect))throw new OpError("conflict",CHANGED);
    const nd=Object.assign({},d,s.set);(s.unset||[]).forEach(k=>{delete nd[k]});return put(nd);
  }
  if(s.do==="addTo"){const list=Array.isArray(d[s.field])?d[s.field]:[];if(list.includes(s.value))return false;return put(Object.assign({},d,{[s.field]:list.concat([s.value]).slice(-600)}))}
  if(s.do==="repay"){
    if(d.type!=="loanIn"&&d.type!=="loanOut")throw new OpError("bad_target","That isn't a loan.");
    const reps=d.repayments||[];
    if(reps.some(r=>r&&r.operationId===s.repayment.operationId))return false;
    const out=outstandingPoisha(d),amt=entryPoisha(s.repayment);
    if(amt<=0||amt>out)throw new OpError("over_repay","Only "+fmtTk(out)+" is still open on the loan with "+(d.party||"them")+".");
    return put(Object.assign({},d,{repayments:reps.concat([s.repayment]),settled:out-amt===0}));
  }
  if(s.do==="deposit"){
    if(d.type!=="goal")throw new OpError("bad_target","That isn't a savings goal.");
    const list=(d.deposits||[]).filter(Boolean);
    if(list.some(x=>x.operationId===s.item.operationId))return false;
    if(list.length>=1000)throw new OpError("too_many","This goal has too many amounts put aside. Start a new one.");
    return put(Object.assign({},d,{deposits:list.concat([s.item])}));
  }
  if(d.type!=="project")throw new OpError("bad_target","That isn't a project.");
  if(s.do==="push"){
    const list=d[s.field]||[];
    if(list.some(x=>x&&x.operationId===s.item.operationId))return false;
    return put(Object.assign({},d,{[s.field]:list.concat([s.item])}));
  }
  if(s.do==="item"){
    const items=(d.items||[]).slice(),i=findItem(items,s.idx,s.expect);
    if(s.remove){if(i<0)return false;items.splice(i,1);return put(Object.assign({},d,{items}))}
    if(i<0){if(items.some(x=>x&&matches(x,s.set)))return false;throw new OpError("conflict",CHANGED)}
    items[i]=Object.assign({},items[i],s.set);return put(Object.assign({},d,{items}));
  }
  if(s.do==="meals"){
    if(d.split!=="meals")throw new OpError("bad_target","That isn't a mess.");
    let members=(d.members||[]).map(m=>Object.assign({},m,m.days?{days:Object.assign({},m.days)}:{}));
    const at=s.changes.map(c=>members.findIndex(m=>low(m.name)===low(c.name)));
    if(at.some(i=>i<0))throw new OpError("conflict",CHANGED);
    const now=s.changes.map((c,k)=>+((members[at[k]].days||{})[s.date])||0);
    if(s.changes.every((c,k)=>now[k]===c.after))return false;
    if(s.changes.some((c,k)=>now[k]!==c.before))throw new OpError("conflict",CHANGED);
    s.changes.forEach((c,k)=>{const PJ=getPJ();members=PJ.stepMeal(members,at[k],s.date,r2(c.after-c.before))});
    return put(Object.assign({},d,{members}));
  }
  if(s.do==="nextMonth"){
    if(d.split!=="meals")throw new OpError("bad_target","That isn't a mess.");
    if(docs[s.newId])return false;
    const r=getPJ().startNextMonth(Object.assign({},d),{name:s.name,date:s.date,now:s.now,today:s.today});
    if(owedSig(r.owed)!==s.owedSig)throw new OpError("conflict",CHANGED);
    docs[s.newId]={data:Object.assign(r.next,s.audit),write:"set"};
    if(r.moved.length)put(Object.assign({},d,{payments:(d.payments||[]).concat(r.moved)}));
    return true;
  }
  throw new OpError("bad_op","Unknown operation.");
}
// db: {runTransaction(fn), doc(id)} with Firestore-compat transaction semantics
async function commitOp(op,db){
  if(op.kind==="steps"){
    const size=op.chunk||op.steps.length;let did=0;
    for(let i=0;i<op.steps.length;i+=size){const part=op.steps.slice(i,i+size);
      did+=await db.runTransaction(async tx=>{
        // every read comes before any write, as Firestore transactions require
        const ids=[...new Set(part.flatMap(s=>s.newId?[s.id,s.newId]:[s.id]))],docs={},refs={};
        await Promise.all(ids.map(async id=>{refs[id]=db.doc(id);const sn=await tx.get(refs[id]);docs[id]=sn.exists?{data:sn.data(),write:null}:null}));
        let n=0;for(const s of part)if(applyStep(s,docs,op))n++;
        if(n)for(const id of ids){const x=docs[id];if(!x||!x.write)continue;if(x.write==="delete")tx.delete(refs[id]);else tx.set(refs[id],x.data)}
        return n;
      });
    }
    return{status:did?"saved":"duplicate",id:op.docId};
  }
  return db.runTransaction(async tx=>{
    const ref=db.doc(op.docId),snap=await tx.get(ref);
    if(op.kind==="create"){
      if(snap.exists)return{status:"duplicate",id:op.docId};
      tx.set(ref,op.data);return{status:"saved",id:op.docId};
    }
    if(!snap.exists)throw new OpError("not_found","That entry no longer exists.");
    const cur=snap.data();
    if(op.kind==="appendItem"){
      if(cur.type!=="project")throw new OpError("bad_target","That isn't a project.");
      const items=cur.items||[];
      if(items.some(i=>i.operationId===op.opId))return{status:"duplicate",id:op.docId};
      tx.update(ref,{items:items.concat([op.item])});return{status:"saved",id:op.docId};
    }
    if(op.kind==="repay"){
      if(cur.type!=="loanIn"&&cur.type!=="loanOut")throw new OpError("bad_target","That isn't a loan.");
      const reps=cur.repayments||[];
      if(reps.some(r=>r.operationId===op.opId))return{status:"duplicate",id:op.docId};
      const out=outstandingPoisha(cur),amt=entryPoisha(op.repayment);
      if(amt<=0||amt>out)throw new OpError("over_repay","Only "+fmtTk(out)+" is still open on this loan.");
      tx.update(ref,{repayments:reps.concat([op.repayment]),settled:out-amt===0});return{status:"saved",id:op.docId};
    }
    throw new OpError("bad_op","Unknown operation.");
  });
}

/* ---------- savings goals, budgets made for you, a plan for the salary, and the nightly summary's settings ---------- */
// a month the user named ("December", "ডিসেম্বর", "decemberer"), by its number
function monthMentioned(m,texts){
  for(const t of normDigits(texts.join("\n")).normalize("NFC").toLowerCase().match(/[\p{L}\p{M}]+/gu)||[]){
    const w=nwKey(t);
    if([w,w.replace(/(ের|এর|ে|এ|র)$/u,""),w.replace(/(er|e|r)$/,"")].some(x=>MONTH_IX[x]===m))return true;
  }
  return false;
}
// the day a goal should be reached by: "6 mash e" (the end of the 6th month, this one counted), or a date or month the user said
function goalDate(intent,ctx){
  const texts=ctx.texts||[],today=ctx.today,mo=intent.months,d=intent.date;
  if(Number.isInteger(mo)&&mo>=1&&mo<=120&&countMentioned(mo,texts)){const m=shiftMonth(today.slice(0,7),mo-1);return{date:m+"-"+pad2(monthDays(m))}}
  const nums=numbersIn(texts.join("\n"));
  if(validISO(d)&&d>today&&(nums.includes(+d.slice(8,10))||nums.includes(+d.slice(0,4))||monthMentioned(+d.slice(5,7),texts)))return{date:d};
  return{date:"",bad:!!(d||mo)};
}
const goalLine=(g,today)=>{const s=goalStatus(g,today);
  return g.name+": "+fmtTk(s.savedP)+" of "+fmtTk(s.targetP)+" ("+s.pct+"%)"+(s.done?" · reached ✓":" · "+fmtTk(s.leftP)+" to go"+
    (s.perMonthP?" · "+fmtTk(s.perMonthP)+" a month to reach it by "+monthName(g.date.slice(0,7)):s.late?" · its date has passed":""))};
// the goal a message means: the one named, the only one still open, or a question
function pickGoal(intent,ctx){
  const goals=ctx.entries.filter(e=>e.type==="goal"),today=ctx.today;
  if(!goals.length)return{ask:{kind:"answer",text:"You have no savings goals yet. Start one like \u201cLaptop er jonno 80000 er goal, December er moddhe\u201d."}};
  if(ctx.goalId){const g=goals.find(x=>x.id===ctx.goalId);if(g)return{goal:g}}
  const choices=list=>list.slice(0,6).map(g=>({label:g.name+" · "+goalStatus(g,today).pct+"%",value:g.id}));
  const name=intent.target_text||intent.description;
  if(name){
    const m=matchByName(goals,name,g=>g.name);
    if(m.status==="one")return{goal:m.item};
    return{ask:ask(intent,"goal",{question:(m.status==="many"?"More than one goal matches \u201c":"I couldn't find a goal called \u201c")+name+"\u201d. Which one?",choices:choices(m.status==="many"?m.matches:goals)})};
  }
  const open=goals.filter(g=>!goalStatus(g,today).done);
  if(open.length===1)return{goal:open[0]};
  return{ask:ask(intent,"goal",{choices:choices(open.length?open:goals)})};
}
const GOAL_IDEAS=["Emergency fund","Laptop","New phone","Eid","Trip","Bike"];
function planGoal(intent,ctx,base){
  const name=String(intent.description||intent.target_text||"").trim().slice(0,60);
  if(!name)return ask(intent,"goal_name",{field:"description",choices:GOAL_IDEAS.map(n=>({label:n,value:n}))});
  if(base.amount===null)return ask(intent,"amount",{question:"How much do you want to save for "+name+"? (কত টাকা?)"});
  const old=ctx.entries.find(e=>e.type==="goal"&&low(e.name)===low(name));
  if(old)return{kind:"answer",text:"You already have a goal for "+old.name+" ("+goalLine(old,ctx.today)+"). Say \u201c"+old.name+" goal e 2000 rakhlam\u201d to put money aside, or \u201c"+old.name+" goal "+(base.amount/100)+" koro\u201d to change it."};
  const by=goalDate(intent,ctx);
  if(by.bad)base.warnings.push("I couldn't read the date to reach it by, so it has none. Say \u201c"+name+" goal December er moddhe\u201d to add one.");
  const st=goalStatus({amount:base.amount/100,date:by.date,deposits:[]},ctx.today);
  return preview(Object.assign(base,{type:"goal",name,date:by.date,perMonthP:st.perMonthP,monthsLeft:st.monthsLeft}),ctx);
}
function planDeposit(intent,ctx,base){
  const pg=pickGoal(intent,ctx);if(pg.ask)return pg.ask;
  const g=pg.goal,st=goalStatus(g,ctx.today),extras={goalId:g.id};
  if(base.amount===null)return ask(intent,"amount",{question:"How much did you put aside for "+g.name+"? (কত রাখলেন?)",extras});
  // no day said: today
  let date=base.date;
  if(!date&&intent.date)return ask(intent,"date",{choices:dateChoices(ctx.today),extras});
  if(!date)date=ctx.today;
  const after=goalStatus(Object.assign({},g,{deposits:(g.deposits||[]).concat([{date,amount:base.amount/100}])}),ctx.today);
  if(st.done)base.warnings.push("You already reached this goal. This adds to it anyway.");
  return preview(Object.assign(base,{type:"deposit",date,goalId:g.id,name:g.name,targetP:st.targetP,beforeP:st.savedP,afterP:after.savedP,pct:after.pct,
    reaches:after.done&&!st.done,expect:fingerprint(g)}),ctx);
}
function goalsQuery(q,ctx){
  const today=ctx.today;let goals=ctx.entries.filter(e=>e.type==="goal");
  if(!goals.length)return{text:"You have no savings goals yet. Start one like \u201cLaptop er jonno 80000 er goal, December er moddhe\u201d, or tap Plan on Home."};
  if(q.target_text){const m=matchByName(goals,q.target_text,g=>g.name);if(m.status==="none")return{text:"There's no goal called \u201c"+q.target_text+"\u201d. Your goals: "+goals.map(g=>g.name).join(", ")+"."};goals=m.status==="one"?[m.item]:m.matches}
  const L=goals.map(g=>"• "+goalLine(g,today));
  const open=goals.filter(g=>!goalStatus(g,today).done),month=open.reduce((t,g)=>t+(goalStatus(g,today).perMonthP||0),0);
  if(goals.length>1)L.push("Saved in all: "+fmtTk(goals.reduce((t,g)=>t+goalStatus(g,today).savedP,0))+(month?" · "+fmtTk(month)+" a month keeps the dated ones on time":""));
  const last=goals.flatMap(g=>(g.deposits||[]).filter(Boolean).map(x=>({g,x}))).sort((a,b)=>String(b.x.date).localeCompare(String(a.x.date))||(+b.x.createdAt||0)-(+a.x.createdAt||0))[0];   // the same day: the one saved later
  if(last)L.push("Last put aside: "+tkTaka(last.x.amount)+" for "+last.g.name+" on "+shortDay(last.x.date)+".");
  return{text:L.join("\n"),basis:"What you put aside in each goal, as of "+today+". \u201cA month\u201d counts this month and the goal's month; goals don't move money between your accounts."};
}

/* budgets made for you: what each kind of spending usually costs a month (the last 3 whole months, or this month so far),
   kept for rent and bills and a little lower for the rest, more so when spending is close to or above income */
const FIXED_CATS=["Rent","Bills","Health","Education","Fees"];
const roundBudget=(p,up)=>{const step=p>=200000?50000:10000,f=up?Math.ceil:Math.round;return Math.max(step,f(p/step)*step)};
const monthsLabel=ms=>ms.length===1?monthName(ms[0]):(ms[0].slice(0,4)===ms[ms.length-1].slice(0,4)?MONTH_NAMES[+ms[0].slice(5,7)-1]:monthName(ms[0]))+" to "+monthName(ms[ms.length-1])+" ("+ms.length+" months)";
function planBudgets(intent,ctx,base){
  const today=ctx.today,m=today.slice(0,7),main=mainOnly(ctx.entries,ctx),texts=ctx.texts||[];
  const spend=main.filter(e=>(e.type==="micro"||e.type==="macro")&&e.date&&e.date<=today);
  if(!spend.length)return{kind:"answer",text:"There's no spending in MoTa yet to make budgets from. Add your expenses for a few weeks, then ask me again. Or set one yourself: \u201cFood e mash e 5000 budget\u201d."};
  const first=spend.reduce((a,e)=>e.date<a?e.date:a,"9999-99").slice(0,7);
  let months=[3,2,1].map(k=>shiftMonth(m,-k)).filter(x=>x>=first),scale=1,label;
  if(!months.length){
    const day=+today.slice(8,10);
    if(day<10)return{kind:"answer",text:"You started adding spending this month, so there isn't enough to go on yet. Ask me again after the 10th, or set one yourself: \u201cFood e mash e 5000 budget\u201d."};
    months=[m];scale=monthDays(m)/day;label=monthName(m)+" so far ("+day+" days), stretched to a whole month";
  }else label=monthsLabel(months);
  const inMs=e=>months.includes(e.date.slice(0,7)),n=months.length;
  const cats=byCat(spend.filter(inMs)),avg=c=>Math.round(cats[c]*scale/n);
  const spendAvgP=Object.keys(cats).reduce((t,c)=>t+avg(c),0);
  const earnAvgP=Math.round(sumPoisha(main.filter(e=>e.type==="earning"&&e.date&&inMs(e)))*scale/n);
  const ratio=earnAvgP?spendAvgP/earnAvgP:null,cut=ratio!==null&&ratio>=1?20:ratio!==null&&ratio>=0.8?15:10;
  let items=Object.keys(cats).filter(c=>c!=="Other"&&avg(c)>=30000).sort((a,b)=>cats[b]-cats[a]).slice(0,6)
    .map(c=>{const a=avg(c),fixed=FIXED_CATS.includes(c);return{name:c,avgP:a,fixed,amount:fixed?roundBudget(a,true):roundBudget(a*(100-cut)/100)}});
  if(!items.length)return{kind:"answer",text:"Your spending is too small, or doesn't fit a kind I know (Food, Transport, Bills…), to suggest budgets. Set one yourself: \u201cFood e mash e 5000 budget\u201d."};
  const w=base.warnings,capP=base.amount;
  if(capP!==null){
    const fixedP=items.filter(x=>x.fixed).reduce((t,x)=>t+x.amount,0),flex=items.filter(x=>!x.fixed),flexAvg=flex.reduce((t,x)=>t+x.avgP,0);
    if(fixedP>=capP)return{kind:"answer",text:andList(items.filter(x=>x.fixed).map(x=>x.name))+" alone usually cost "+fmtTk(fixedP)+" a month, more than "+fmtTk(capP)+". Try a bigger amount, or ask without one."};
    if(flexAvg){const k=Math.min(1,(capP-fixedP)/flexAvg);flex.forEach(x=>{x.amount=Math.max(10000,Math.floor(x.avgP*k/10000)*10000)})}
    w.push(capP>=spendAvgP?"That's more than you usually spend ("+fmtTk(spendAvgP)+" a month), so these are about what each usually costs."
      :"To fit "+fmtTk(capP)+" a month, "+andList(flex.map(x=>x.name))+" are lower than usual; "+(fixedP?andList(items.filter(x=>x.fixed).map(x=>x.name))+" stay as they are.":"nothing else changes."));
  }else{
    if(ratio!==null&&ratio>=1)w.push("You usually spend more than you earn ("+fmtTk(spendAvgP)+" against "+fmtTk(earnAvgP)+" a month), so these are "+cut+"% lower than usual.");
    else w.push("These are about "+cut+"% lower than what you usually spend, to help you save"+(items.some(x=>x.fixed)?". "+andList(items.filter(x=>x.fixed).map(x=>x.name))+" stay at what "+(items.filter(x=>x.fixed).length>1?"they cost":"it costs"):"")+".");
  }
  if(cats.Other&&avg("Other")>=30000)w.push(fmtTk(avg("Other"))+" a month didn't fit a kind, so it has no budget. Words like lunch, bus or rent in the description help.");
  const list=items.map(x=>{const old=ctx.entries.find(e=>e.type==="budget"&&low(e.name)===low(x.name));
    return Object.assign(x,old?{existingId:old.id,before:entryPoisha(old),expect:fingerprint(old),same:entryPoisha(old)===x.amount}:{})});
  if(list.every(x=>x.same))return{kind:"answer",text:"Your budgets already match what I'd suggest: "+list.map(x=>x.name+" "+fmtTk(x.amount)).join(", ")+"."};
  const others=ctx.entries.filter(e=>e.type==="budget"&&!list.some(x=>low(x.name)===low(e.name))).map(e=>e.name);
  if(others.length)w.push("Your "+andList(others)+" budget"+(others.length>1?"s stay":" stays")+" as "+(others.length>1?"they are":"it is")+".");
  const eg=list.find(x=>!x.fixed)||list[0];
  w.push("To change one after saving, say \u201c"+eg.name+" e mash e "+(eg.amount/100+(eg.amount>=200000?500:100))+" budget\u201d.");
  return preview(Object.assign(base,{type:"budgets",amount:null,date:null,items:list,basis:label,cut,spendAvgP,earnAvgP,capP}),ctx);
}

/* a plan for the salary: what has to be paid before the next one, the savings goals' share, and what's left a day.
   Confirm adds the goals' share to them (it doesn't move money between accounts) */
const SALARY_RE=/\b(salary|salery|selary|betan|beton|baton|bonus|pay ?check|wages?)\b|বেতন|স্যালারি|সেলারি|বোনাস/i;
const isSalary=x=>!!x&&x.type==="earning"&&!x.projectId&&(SALARY_RE.test(x.desc||"")||!!x.recurring||x.amount>=1000000);
// a saved earning that's worth a plan: a salary, a monthly earning, or ৳10,000 or more
function salaryOffer(d){const list=d&&d.type==="batch"?d.items:[d];const s=list.find(isSalary);return s?s.amount:null}
function planSalary(intent,ctx,base){
  const{entries,today}=ctx,main=mainOnly(entries,ctx);
  let amt=Number.isInteger(ctx.salaryP)&&ctx.salaryP>0?ctx.salaryP:base.amount;
  if(amt===null){
    const recent=main.filter(e=>e.type==="earning"&&!e.projectId&&e.date>=addDays(today,-7)&&e.date<=today).sort(byRecent);
    const s=recent.find(e=>SALARY_RE.test(e.desc||""))||recent.find(e=>entryPoisha(e)>=1000000);
    if(!s)return ask(intent,"amount",{question:"How much did you get? (কত টাকা পেলেন?)"});
    amt=entryPoisha(s);base.warnings.push("This is for your "+(s.desc||"earning")+" of "+fmtTk(amt)+" on "+shortDay(s.date)+".");
  }
  // until the next salary: a monthly earning's next day, else 30 days
  const recs=entries.filter(r=>r.type==="recurring"&&r.entryType==="earning").sort((a,b)=>entryPoisha(b)-entryPoisha(a));
  const sr=recs.find(r=>SALARY_RE.test(r.name||""))||recs[0];
  const next=(sr&&recurringNext(sr,addDays(today,1)))||addDays(today,30),until=addDays(next,-1),days=dayCount(today,until);
  // what has to be paid before then: repeats you pay (due now or coming), EMIs not on a card, loans you return, card bills
  const bills=[...recurringDue(entries,today).filter(x=>x.rec.entryType!=="earning").map(x=>({label:x.rec.name,amountP:x.amountP,date:x.date})),
    ...upcomingList(entries,today,days-1).filter(x=>x.kind==="recurring"?x.entryType!=="earning":x.kind==="emi"?!x.card:x.kind==="loan"?x.owe:x.kind==="card")
      .map(x=>({label:x.label,amountP:x.amountP,date:x.date}))].sort((a,b)=>a.date.localeCompare(b.date));
  const billsP=bills.reduce((t,x)=>t+x.amountP,0);
  // the goals' share: a dated goal's month, else 10% of the salary shared by the goals without a date; at most half of what's left after bills
  const open=entries.filter(e=>e.type==="goal").map(g=>({g,s:goalStatus(g,today)})).filter(x=>!x.s.done);
  const undated=open.filter(x=>!x.s.perMonthP),tenth=Math.floor(amt/10/100)*100;
  let goals=open.map(({g,s})=>{const a=s.perMonthP?Math.min(s.perMonthP,s.leftP):Math.min(s.leftP,Math.floor(tenth/undated.length/100)*100);
    return{goalId:g.id,name:g.name,amount:a,beforeP:s.savedP,targetP:s.targetP,why:s.perMonthP?"its month, to reach it by "+monthName(g.date.slice(0,7)):undated.length>1?"a share of 10%":"10% of it",expect:fingerprint(g)}}).filter(x=>x.amount>0);
  const room=Math.max(0,Math.floor((amt-billsP)/2/100)*100);let goalsP=goals.reduce((t,x)=>t+x.amount,0);
  if(goalsP>room){const k=room/goalsP;goals.forEach(x=>{x.amount=Math.floor(x.amount*k/100)*100});goals=goals.filter(x=>x.amount>0);goalsP=goals.reduce((t,x)=>t+x.amount,0);
    base.warnings.push(billsP>=amt?"Bills due before your next salary ("+fmtTk(billsP)+") are more than this "+fmtTk(amt)+", so nothing goes to your goals this time.":"Your goals' full share doesn't fit after the bills, so they get less this time and the rest stays for the month.")}
  const save=goals.length||open.length?0:tenth,restP=amt-billsP-goalsP-save,perDayP=restP>0?Math.floor(restP/days/100)*100:0;
  const budSumP=entries.filter(e=>e.type==="budget"&&!/^(micro|macro)$/i.test(e.name||"")).reduce((t,b)=>low(b.name)==="all spending"?Math.max(t,entryPoisha(b)):t+entryPoisha(b),0);
  const plan={amount:amt,date:today,next,until,days,bills,billsP,goals,goalsP,save,restP,perDayP,budSumP};
  if(budSumP&&restP<budSumP)base.warnings.push("What's left ("+fmtTk(restP)+") is less than your budgets add up to ("+fmtTk(budSumP)+" a month).");
  if(goals.length)return preview(Object.assign(base,plan,{type:"salaryPlan"}),ctx);
  const L=["Plan for your "+fmtTk(amt)+", until "+shortDay(next)+" ("+days+" days):"];
  L.push("• To pay: "+(bills.length?fmtTk(billsP):"nothing due"),...bills.slice(0,6).map(x=>"   "+shortDay(x.date)+" · "+x.label+" "+fmtTk(x.amountP)));
  if(bills.length>6)L.push("   …and "+(bills.length-6)+" more");
  if(save)L.push("• Save: "+fmtTk(save)+" (10%). Start a goal and I'll count it: \u201cEmergency fund e 50000 er goal\u201d.");
  else if(open.length)L.push("• Goals: nothing this time, after the bills.");
  L.push("• To spend: "+sign(restP)+(perDayP?", about "+fmtTk(perDayP)+" a day":""));
  if(budSumP)L.push("Your budgets add up to "+fmtTk(budSumP)+" a month.");
  base.warnings.forEach(x=>L.push(x));
  return{kind:"answer",text:L.join("\n"),basis:"To pay = monthly repeats you pay, EMIs not on a card, loans you return and card bills due before "+next+". Nothing is saved."};
}

/* the nightly summary's time, and whether it's on or shows amounts: a setting on this phone, applied by the app */
const MORNING_RE=/\b(sokal|shokal|sokale|shokale|bhore|vore|morning|am|a\.m\.?|dupur|dupure|noon)\b|সকাল|ভোর|দুপুর/i;
const NOON_RE=/\b(dupur|dupure|bikal|bikale|bikel|bikele|afternoon|pm|p\.m\.?)\b|দুপুর|বিকাল|বিকেল/i;
function planSummary(intent,ctx){
  const texts=ctx.texts||[];let hour=null;
  const h=intent.hour;
  // "rat 9 tay" is 9 PM and "bikal 4 tay" 4 PM; "sokal 8 tay" stays morning (and isn't allowed)
  if(Number.isInteger(h)&&h>=0&&h<=23&&(countMentioned(h,texts)||countMentioned(h%12||12,texts)))hour=h>=6&&h<=11&&!MORNING_RE.test(texts.join(" "))||h>=1&&h<=5&&NOON_RE.test(texts.join(" "))?h+12:h;
  if(h!=null&&hour===null)return{kind:"answer",text:"I couldn't read the time. Say it like \u201crat 9 tay summary dio\u201d."};
  if(hour!==null&&(hour<12||hour>23))return{kind:"answer",text:"The nightly summary can come from noon to 11 PM. Say a time like \u201crat 9 tay\u201d."};
  const on=typeof intent.enabled==="boolean"?intent.enabled:hour!==null?true:null,amounts=typeof intent.show_amounts==="boolean"?intent.show_amounts:null;
  return{kind:"answer",text:"",apply:{notify:{on,hour,amounts}}};
}

/* ---------- queries (QRY-*): always computed from stored entries, never by the model ---------- */
const mStart=(yy,mm)=>yy+"-"+String(mm).padStart(2,"0")+"-01";
const mEnd=(yy,mm)=>addDays(mm===12?mStart(yy+1,1):mStart(yy,mm+1),-1);
function periodRange(period,today,from,to){
  const[y,m]=today.split("-").map(Number),dow=new Date(today+"T00:00:00Z").getUTCDay(); // week starts Saturday
  const sat=addDays(today,-((dow+1)%7));
  switch(period){
    case"today":return[today,today,"today"];
    case"yesterday":{const d=addDays(today,-1);return[d,d,"yesterday"]}
    case"this_week":return[sat,today,"this week (from Saturday)"];
    case"last_week":return[addDays(sat,-7),addDays(sat,-1),"last week (Saturday to Friday)"];
    case"last_month":{const py=m===1?y-1:y,pm=m===1?12:m-1;return[mStart(py,pm),mEnd(py,pm),"last month"]}
    case"this_year":return[y+"-01-01",today,"this year"];
    case"last_3_months":case"last_6_months":{const f=shiftMonth(today.slice(0,7),period==="last_3_months"?-2:-5)+"-01";return[f,today,"in the last "+(period==="last_3_months"?3:6)+" months (since "+shortDay(f)+")"]}
    case"all":return["0000-01-01","9999-12-31","so far"];
    case"custom":if(validISO(from)&&validISO(to)&&from<=to)return[from,to,from+" to "+to];return null;
    default:return[mStart(y,m),mEnd(y,m),"this month"];
  }
}
// the period to compare with: the same days one period earlier (and, for this month, all of last month too)
function compareRanges(period,today,from,to){
  const r=periodRange(period,today,from,to);if(!r||period==="all")return null;
  const[f,t]=r,AC=getAC(),span=(a,b)=>shortDay(a)+(a===b?"":"–"+shortDay(b));
  if(period==="this_month"){const pf=AC.addMonths(f,-1),pt=AC.addMonths(today,-1),pm=pf.slice(0,7);
    return{cur:[f,today,"This month so far ("+span(f,today)+")"],prev:[pf,pt,"the same days last month ("+span(pf,pt)+")"],whole:[pf,mEnd(+pm.slice(0,4),+pm.slice(5)),"All of "+monthName(pm)]}}
  if(period==="last_month"){const pf=AC.addMonths(f,-1),pm=pf.slice(0,7);return{cur:[f,t,monthName(f.slice(0,7))],prev:[pf,mEnd(+pm.slice(0,4),+pm.slice(5)),monthName(pm)]}}
  if(period==="this_year"){const py=+today.slice(0,4)-1;return{cur:[f,today,"This year so far"],prev:[py+"-01-01",AC.addMonths(today,-12),"the same days last year"]}}
  const n=Math.round((Date.parse(t+"T00:00:00Z")-Date.parse(f+"T00:00:00Z"))/864e5)+1;
  const label=period==="today"?"Today":period==="yesterday"?"Yesterday":period==="this_week"?"This week":period==="last_week"?"Last week":"From "+shortDay(f)+" to "+shortDay(t);
  const prevLabel=period==="today"?"yesterday":period==="yesterday"?"the day before":period==="this_week"?"the same days last week":period==="last_week"?"the week before":"the "+n+" days before";
  return{cur:[f,period==="this_week"?today:t,label],prev:[addDays(f,-n),addDays(period==="this_week"?today:t,-n),prevLabel]};
}
const spendIn=(entries,f,t,acc)=>entries.filter(e=>(e.type==="micro"||e.type==="macro")&&e.date>=f&&e.date<=t&&(!acc||e.accountId===acc));
function byCat(list){const m={};list.forEach(e=>{const c=spendCat(e);m[c]=(m[c]||0)+entryPoisha(e)});return m}
const pctOf=(x,y)=>y?Math.round(x*100/y):0;
const change=(x,y)=>x===y?"same":!y?"up from ৳0":(x>y?"▲ ":"▼ ")+Math.abs(pctOf(x-y,y))+"%";
/* ---------- saving for something ("6 mash e 50000 takar bike"): from the last 3 full months, worked out on the device ---------- */
// what to spend less on first, and at most how much of it (rent, bills, health and education stay)
const FLEX=[["Fun",0.5],["Shopping",0.5],["Other",0.3],["Food",0.25],["Transport",0.2],["Groceries",0.1]];
function savingsPlan(q,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  const goalP=q.amount!=null&&toPoisha(q.amount)>0&&amountMentioned(toPoisha(q.amount),texts)?toPoisha(q.amount):null;
  // "6 mash" says 6; "1 bochore" / "2 years" says 12 / 24
  const yrs=(normDigits(texts.join("\n")).match(/(\d+)\s*(?:bochor\w*|bosor\w*|years?|বছর\w*)/gi)||[]).map(x=>parseInt(x,10)*12);
  const months=Number.isInteger(q.months)&&q.months>=1&&q.months<=120&&(countMentioned(q.months,texts)||yrs.includes(q.months))?q.months:null;
  const what=(q.description||"").trim();
  if(!goalP||!months)return{text:"How much do you want to save, and in how many months? Say it like \"6 mash e 50000 takar bike kinbo\"."};
  const m0=today.slice(0,7),inM=(e,m)=>(e.date||"").slice(0,7)===m;
  const base=[-3,-2,-1].map(k=>shiftMonth(m0,k)).filter(m=>entries.some(e=>inM(e,m)&&["earning","micro","macro"].includes(e.type)));
  if(!base.length)return{text:"I need at least one full month of earnings and spending in MoTa to plan from. Keep adding them, and ask me again next month."};
  const n=base.length,avg=p=>Math.round(p/n),inBase=e=>base.some(m=>inM(e,m));
  const earnP=avg(sumPoisha(entries.filter(e=>e.type==="earning"&&inBase(e))));
  const spent=entries.filter(e=>(e.type==="micro"||e.type==="macro")&&inBase(e)),spendP=avg(sumPoisha(spent)),by=byCat(spent);
  const saveP=earnP-spendP,needP=Math.ceil(goalP/months/100)*100,by_=k=>monthName(shiftMonth(m0,k)),it=what?"the "+what.toLowerCase():"it";
  const span=n===1?monthName(base[0]):MONTH_NAMES[+base[0].slice(5)-1]+"–"+monthName(base[n-1]);
  const L=["Goal: "+fmtTk(goalP)+(what?" for "+it:"")+" in "+months+" month"+(months===1?"":"s")+", so about "+fmtTk(needP)+" a month.",
    "Your last "+(n===1?"month":n+" months")+" ("+span+") on average: earned "+fmtTk(earnP)+", spent "+fmtTk(spendP)+", so "+(saveP>=0?fmtTk(saveP)+" left over":fmtTk(-saveP)+" more spent than earned")+" a month."];
  const cuts=[];
  if(saveP>=needP)L.push("You can do it: put "+fmtTk(needP)+" aside each month, right when you get paid. That still leaves about "+fmtTk(saveP-needP)+" a month, and you'd have "+it+" by "+by_(months)+".");
  else{
    let gap=needP-Math.max(0,saveP);
    for(const[c,share]of FLEX){
      if(gap<=0)break;
      const have=avg(by[c]||0),cut=Math.min(Math.ceil(gap/1000)*1000,Math.floor(have*share/1000)*1000);
      if(cut>0){cuts.push({c,have,cut});gap-=cut}
    }
    const freed=cuts.reduce((t,x)=>t+x.cut,0);
    if(cuts.length){L.push("To get there, spend less on:");
      cuts.forEach(x=>L.push("• "+x.c+": "+fmtTk(x.have)+" → "+fmtTk(x.have-x.cut)+" a month ("+fmtTk(x.cut)+" less, about "+fmtTk(Math.ceil(x.cut/3000)*100)+" a day)"))}
    if(gap<=0)L.push("That frees "+fmtTk(freed)+" a month, enough to save "+fmtTk(needP)+" and have "+it+" by "+by_(months)+". Rent, bills, health and education stay as they are.");
    else{const can=Math.max(0,saveP)+freed;
      L.push(can>0?(cuts.length?"Even with these cuts":"At this rate")+" you'd save about "+fmtTk(can)+" a month, so plan for "+Math.ceil(goalP/can)+" months instead (by "+by_(Math.ceil(goalP/can))+"), or a smaller goal."
        :"Right now you spend more than you earn, so the first step is bringing spending under "+fmtTk(earnP)+" a month.")}
  }
  const ac=getAC().summarize(ctx.allEntries||entries,today);
  if(ac.rows.length&&ac.spendP>0)L.push("You also have "+fmtTk(ac.spendP)+" in cash, mobile banking and bank now. Using part of it gets you there sooner.");
  if(cuts.length)L.push("Tip: say \""+cuts[0].c+" e mash e "+Math.round((cuts[0].have-cuts[0].cut)/100)+" budget\" and MoTa warns you before you go over.");
  return{text:L.join("\n"),basis:"From your earnings and expenses in "+base.map(monthName).join(", ")+". Worked out on your phone from your entries; the AI only read your question. Loans, transfers and EMIs aren't counted."};
}
// this week so far against the same days last week, by kind of spending (Home shows it)
function weekInsight(entries,today){
  const from=periodRange("this_week",today)[0],pf=addDays(from,-7),pt=addDays(today,-7);
  const now=spendIn(entries,from,today),before=spendIn(entries,pf,pt),a=byCat(now),b=byCat(before),up=[];
  // up by at least ৳200 and 20%, or ৳1,000 or more on something that was (almost) nothing last week
  for(const c of Object.keys(a)){const x=a[c],y=b[c]||0;
    if(y>=20000&&x-y>=20000&&x*5>=y*6)up.push({cat:c,nowP:x,beforeP:y,pct:Math.round((x-y)*100/y)});
    else if(y<20000&&x>=100000)up.push({cat:c,nowP:x,beforeP:y,pct:null})}
  return{from,days:Math.round((Date.parse(today)-Date.parse(from))/864e5)+1,nowP:sumPoisha(now),beforeP:sumPoisha(before),up:up.sort((p,q)=>(q.nowP-q.beforeP)-(p.nowP-p.beforeP)).slice(0,2)};
}
/* ---------- odd spending, said right after a save: the same entry twice, or a day far above a usual one ----------
   entries: the ledger with the saved entry in it (the app leaves out accounts kept apart); e: the entry just saved */
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(n%2?s[(n-1)/2]:Math.round((s[n/2-1]+s[n/2])/2)):0};
const sameWords=(a,b)=>{a=low(a);b=low(b);return a===b||a.length>=3&&b.length>=3&&(a.includes(b)||b.includes(a))};
function oddSpend(entries,e,today){
  if(!e||!["micro","macro","earning"].includes(e.type)||!e.date)return null;
  const p=entryPoisha(e),others=entries.filter(x=>x&&x.id!==e.id),when=e.date===today?"today":"on "+shortDay(e.date);
  // the same kind, day and amount, and the same words (or none): written twice?
  const twin=others.find(x=>x.type===e.type&&x.date===e.date&&entryPoisha(x)===p&&sameWords(x.desc||"",e.desc||""));
  if(twin)return{kind:"twice",otherId:twin.id,text:"Entered twice? "+(e.desc?"“"+e.desc+"” ":"")+fmtTk(p)+" was already added "+when+"."};
  if(e.type==="earning")return null;
  const cat=spendCat(e);if(cat==="Other"||FIXED_CATS.includes(cat))return null;
  // a usual day of this kind: the middle day of the last 90 days that had any of it
  const from=addDays(e.date,-90),days={};
  for(const x of others)if((x.type==="micro"||x.type==="macro")&&x.date>=from&&x.date<e.date&&spendCat(x)===cat)days[x.date]=(days[x.date]||0)+entryPoisha(x);
  const list=Object.values(days);if(list.length<8)return null;
  const usual=median(list),dayP=others.filter(x=>(x.type==="micro"||x.type==="macro")&&x.date===e.date&&spendCat(x)===cat).reduce((t,x)=>t+entryPoisha(x),0)+p;
  // said once: when this entry takes the day past 3 times a usual one (and ৳300 or more above it)
  const odd=t=>usual>0&&t>=usual*3&&t-usual>=30000;
  if(!odd(dayP)||odd(dayP-p))return null;
  return{kind:"big",cat,dayP,usualP:usual,times:Math.round(dayP/usual),text:cat+" "+when+": "+fmtTk(dayP)+", about "+Math.round(dayP/usual)+" times a usual "+cat+" day ("+fmtTk(usual)+")."};
}
/* ---------- the day money runs out at this pace: what's left this month, less the daily pace and the repeats to come ---------- */
function runOut(ctx){
  const a=monthAhead(ctx),{today}=ctx;
  if(a.empty||!a.rest||a.earnEnd<=0||a.leftEnd>=0)return null;
  const signed=x=>x.r.entryType==="earning"?x.p:-x.p;
  let left=a.t.leftP+a.reps.filter(x=>x.date<=today).reduce((t,x)=>t+signed(x),0),date=null;
  if(left<0)date=today;
  else for(let i=1;i<=a.rest&&!date;i++){const day=addDays(today,i);left-=a.pace;for(const x of a.reps)if(x.date===day)left+=signed(x);if(left<0)date=day}
  if(!date)return null;
  const room=a.earnEnd-a.t.spentP-a.repOut+a.t.loanP,dayP=room>0?Math.floor(room/a.rest/100)*100:0;
  return{date,now:date===today,leftP:a.t.leftP,leftEndP:a.leftEnd,paceP:a.pace,rest:a.rest,dayP,
    text:(date===today?"This month you've already spent more than you earned.":"At this pace, money runs out around "+shortDay(date)+".")
      +(dayP?" Keep daily spending under "+fmtTk(dayP)+" to make it to the end of the month.":" Even with no more daily spending, this month spends more than it earns.")};
}
/* ---------- accounts kept apart from the main total ("bKash alada rakho") ----------
   A setting on the user's device; the app sends the ids in ctx.apart. Their earnings and expenses don't count in
   Earned, Spent or Left, budgets or the month's answers. Their balances, their pages and History still show everything. */
function apartOf(ctx){const ids=(ctx&&ctx.apart)||[],ents=(ctx&&ctx.entries)||[];return new Set(ids.filter(id=>ents.some(e=>e.id===id&&e.type==="account")))}
const isApartIn=(e,set)=>!!e.accountId&&set.has(e.accountId)&&(e.type==="earning"||e.type==="micro"||e.type==="macro");
function mainOnly(entries,ctx){const s=apartOf(ctx);return s.size?entries.filter(e=>!isApartIn(e,s)):entries}
const andList=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const apartNames=ctx=>[...apartOf(ctx)].map(id=>nameOf(ctx.entries,id)).filter(Boolean);
const apartNote=ctx=>{const n=apartNames(ctx);return n.length?" Not counting "+andList(n)+" (kept apart from your main total).":""};
/* Loans in Left (a setting on the Loan page, off by default): the money that moved through loans in month m.
   A loan you take and money paid back to you came in; a loan you give and money you paid back went out.
   Repayments count on their own dates. A loan ticked "Returned in full" without its repayments written down has
   no date for the money coming back, so only the repayments that were written down count (as in History). */
// when: a month ("YYYY-MM") or a test on the date ("YYYY-MM-DD")
function loanFlow(entries,when){
  const f={takenP:0,givenP:0,backInP:0,backOutP:0},ok=typeof when==="function"?d=>!!d&&when(d):d=>d.slice(0,7)===when;
  for(const e of entries||[]){
    if(!e||(e.type!=="loanIn"&&e.type!=="loanOut"))continue;
    const given=e.type==="loanOut";
    if(ok(e.date||"")){if(given)f.givenP+=entryPoisha(e);else f.takenP+=entryPoisha(e)}
    for(const r of e.repayments||[])if(r&&ok(r.date||"")){if(given)f.backInP+=entryPoisha(r);else f.backOutP+=entryPoisha(r)}
  }
  f.inP=f.takenP+f.backInP;f.outP=f.givenP+f.backOutP;f.netP=f.inP-f.outP;
  return f;
}
// loans: true counts loanFlow in Left, as Home does when the setting is on
function monthTotals(entries,m,loans){
  const of=t=>sumPoisha(entries.filter(e=>e.type===t&&(e.date||"").slice(0,7)===m));
  const earnP=of("earning"),microP=of("micro"),macroP=of("macro"),loanP=loans?loanFlow(entries,m).netP:0;
  return{earnP,microP,macroP,spentP:microP+macroP,loanP,leftP:earnP-microP-macroP+loanP};
}
const loansOn=ctx=>!!(ctx&&ctx.loansInTotal);
const pmTk=p=>(p<0?"−":"+")+fmtTk(Math.abs(p));
function planApart(intent,ctx){
  const{entries,today}=ctx,accts=entries.filter(e=>e.type==="account");
  if(!accts.length)return{kind:"answer",text:"You have no accounts yet. Add one first, like \"bKash account khulo, 5000 ache\". Then I can keep it apart from your main total."};
  let acc=ctx.accountId?accts.find(a=>a.id===ctx.accountId)||null:null;
  if(!acc){
    const r=resolveAccount(entries,intent.account);
    if(r.status==="one")acc=r.item;
    else return ask(intent,"account",{question:r.status==="none"&&intent.account?"There's no account called “"+intent.account+"”. Which one?":"Which account?",choices:acctChoices(r.status==="many"?r.matches:accts)});
  }
  const ap=apartOf(ctx),now=!ap.has(acc.id),want=intent.in_main;
  if(typeof want!=="boolean")return ask(intent,"in_main",{question:now?acc.name+" counts in your main total now (Earned, Spent and Left on Home). Keep it apart?":acc.name+" is kept apart from your main total now. Count it again?",
    choices:now?[{label:"Keep it apart",value:"false"},{label:"Leave it counted",value:"true"}]:[{label:"Count it again",value:"true"},{label:"Keep it apart",value:"false"}],extras:{accountId:acc.id}});
  const undo="\""+acc.name+(now?" alada rakho":" main total e rakho")+"\"";
  if(want===now)return{kind:"answer",text:acc.name+(now?" already counts in your main total.":" is already kept apart from your main total.")+" To change it, say "+undo+" or use the switch on its page."};
  const next=[...ap].filter(id=>id!==acc.id).concat(want?[]:[acc.id]),m=today.slice(0,7);
  const b=monthTotals(mainOnly(entries,ctx),m,loansOn(ctx)),a=monthTotals(mainOnly(entries,Object.assign({},ctx,{apart:next})),m,loansOn(ctx));
  const L=[want?acc.name+" counts in your main total again.":acc.name+" is now kept apart from your main total.",
    want?"Its earnings and expenses count in Earned, Spent and Left on Home, in budgets and in my answers about your month."
      :"Its earnings and expenses no longer count in Earned, Spent and Left on Home, in budgets or in my answers about your month. Its balance is still kept, and its entries still show on its page and in History."];
  if(b.earnP!==a.earnP||b.spentP!==a.spentP)L.push(monthName(m)+": earned "+fmtTk(b.earnP)+" → "+fmtTk(a.earnP)+", spent "+fmtTk(b.spentP)+" → "+fmtTk(a.spentP)+", left "+sign(b.leftP)+" → "+sign(a.leftP)+".");
  if(!want)L.push("Moving money between "+acc.name+" and your other accounts (cash out, send money) still isn't earning or spending.");
  L.push("To undo, say \""+acc.name+(want?" alada rakho":" main total e rakho")+"\" or use the switch on its page.");
  return{kind:"answer",text:L.join("\n"),apply:{apart:{id:acc.id,name:acc.name,on:!want}},basis:"A setting on this device only, like your feature choices. No entry was changed."};
}
/* ---------- "does this change my total?": the rules Home uses, for the user's own accounts ---------- */
const COUNT_RULES={
  earning:"• An earning (salary, money you receive) adds to Earned, so Left goes up. A bKash or Nagad “received” SMS is saved as an earning.",
  expense:"• An expense adds to Spent, so Left goes down.",
  loan:"• A loan you give or take, and money paid back on it, doesn't change Earned, Spent or Left. It changes the account's balance and Owed to you or You owe.",
  transfer:"• A transfer (cash out, cash in, bank → bKash, paying a card bill) only moves your own money, so the totals stay the same. Only its fee counts as Spent.",
  project_cost:"• Project and mess costs stay in the project; they don't count in your month.",
  emi:"• An EMI installment adds to the card's due, not to Spent.",
  budget:"• Budgets count this month's expenses, the same ones as Spent.",
  recurring:"• A monthly repeat counts once it's added for that month, as an earning or an expense."
};
// loans count in Left only when the Loan page's switch is on
const loanRule=ctx=>loansOn(ctx)
  ?"• Loans count in Left (your setting on the Loan page): a loan you take, and money paid back to you, adds to Left; a loan you give, and money you pay back, takes away from it. Earned and Spent stay the same. To leave loans out, turn off “Count loans in Left” on the Loan page."
  :COUNT_RULES.loan+" To count them in Left, turn on “Count loans in Left” on the Loan page.";
function howCounted(q,ctx){
  const{entries,today}=ctx,ap=apartOf(ctx),m=today.slice(0,7),L=[];
  let acc=null;
  if(q.account){const r=resolveAccount(entries,q.account);
    if(r.status==="one")acc=r.item;
    else return{text:r.status==="many"?"Which account? "+r.matches.map(a=>a.name).join(", ")+".":"There's no account called “"+q.account+"”."}}
  if(acc){
    const apart=ap.has(acc.id),t=monthTotals(entries.filter(e=>e.accountId===acc.id),m);
    L.push(apart?acc.name+" is kept apart from your main total. Money that comes into it or goes out of it doesn't change Earned, Spent or Left on Home."
      :acc.name+" counts in your main total. An earning into it adds to Earned and spending from it adds to Spent, the same as cash.");
    if(t.earnP||t.spentP)L.push(monthName(m)+" in "+acc.name+": earned "+fmtTk(t.earnP)+", spent "+fmtTk(t.spentP)+(apart?" (not counted).":" (counted)."));
    L.push(apart?"To count it again, say \""+acc.name+" main total e rakho\".":"To keep it apart, say \""+acc.name+" alada rakho\".");
  }else if(ap.size)L.push("Kept apart from your main total: "+andList(apartNames(ctx))+".");
  const key=q.target_type&&COUNT_RULES[q.target_type]?q.target_type:null;
  const keys=key?[key]:acc?["earning","expense","loan","transfer"]:["earning","expense","loan","transfer","project_cost","emi"];
  L.push(acc||key?"How it counts:":"What changes your main total (Earned, Spent, Left on Home):",...keys.map(k=>k==="loan"?loanRule(ctx):COUNT_RULES[k]));
  const t=monthTotals(mainOnly(entries,ctx),m,loansOn(ctx));
  L.push(monthName(m)+" so far: earned "+fmtTk(t.earnP)+", spent "+fmtTk(t.spentP)+(t.loanP?", loans "+pmTk(t.loanP):"")+", left "+sign(t.leftP)+".");
  return{text:L.join("\n"),basis:"The rules MoTa uses for the totals on Home, with this month's entries by date."+apartNote(ctx)};
}
/* ---------- where this month is heading: today's pace plus the repeats still to come ---------- */
// this month's numbers so far and at its end, from today's pace and the repeats still to come (Home's accounts kept apart are left out)
function monthAhead(ctx){
  const{today}=ctx,entries=mainOnly(ctx.entries,ctx),ap=apartOf(ctx),m=today.slice(0,7),D=monthDays(m),d=+today.slice(8,10),rest=D-d;
  const t=monthTotals(entries,m,loansOn(ctx)),micro=entries.filter(e=>e.type==="micro"&&(e.date||"").slice(0,7)===m&&e.date<=today);
  // small daily costs set the pace; in the first week last month's pace is steadier
  const taka=p=>Math.round(p/100)*100;
  let pace=taka(sumPoisha(micro)/d),from="";
  if(d<7){const pm=shiftMonth(m,-1),p=sumPoisha(entries.filter(e=>e.type==="micro"&&(e.date||"").slice(0,7)===pm));if(p){pace=taka(p/monthDays(pm));from=monthName(pm)}}
  // monthly repeats not added or skipped yet this month (rent, Wi-Fi, salary)
  const reps=ctx.entries.filter(r=>r.type==="recurring"&&!(r.accountId&&ap.has(r.accountId))).map(r=>({r,date:dueIn(m,+r.day),p:entryPoisha(r)}))
    .filter(x=>x.date>=(x.r.date||"")&&!(x.r.done||[]).includes(m)&&!ctx.entries.some(e=>e.id===occId(x.r,m))).sort((a,b)=>a.date.localeCompare(b.date));
  const repOut=reps.filter(x=>x.r.entryType!=="earning").reduce((s,x)=>s+x.p,0),repIn=reps.filter(x=>x.r.entryType==="earning").reduce((s,x)=>s+x.p,0);
  const more=pace*rest,spendEnd=t.spentP+more+repOut,earnEnd=t.earnP+repIn,leftEnd=earnEnd-spendEnd+t.loanP;
  return{m,D,d,rest,t,pace,from,reps,repOut,repIn,more,spendEnd,earnEnd,leftEnd,empty:!t.earnP&&!t.spentP&&!reps.length&&!pace};
}
function forecast(q,ctx){
  const{today}=ctx,{m,D,d,rest,t,pace,from,reps,repOut,more,spendEnd,earnEnd,leftEnd,empty}=monthAhead(ctx);
  if(empty)return{text:"I need some of "+monthName(m)+"'s earnings and expenses to see where the month is heading. Add them and ask again."};
  const L=[monthName(m)+(rest?", "+rest+" day"+(rest===1?"":"s")+" to go:":", last day:"),
    "So far: earned "+fmtTk(t.earnP)+", spent "+fmtTk(t.spentP)+" (micro "+fmtTk(t.microP)+", macro "+fmtTk(t.macroP)+")"+(t.loanP?", loans "+pmTk(t.loanP):"")+", left "+sign(t.leftP)+"."];
  if(rest&&pace)L.push("Daily spending: about "+fmtTk(pace)+" a day"+(from?" (from "+from+")":"")+", so about "+fmtTk(more)+" more by the "+ordinal(D)+".");
  if(reps.length)L.push("Still to come this month:",...reps.map(x=>"• "+shortDay(x.date)+" · "+(x.r.name||"Repeat")+" "+(x.r.entryType==="earning"?"+":"−")+fmtTk(x.p)+(x.date<=today?" (due now)":"")));
  if(rest||reps.length){
    L.push("By the end of "+MONTH_NAMES[+m.slice(5)-1]+": earned about "+fmtTk(earnEnd)+", spent about "+fmtTk(spendEnd)+(t.loanP?", loans "+pmTk(t.loanP):"")+", so "+(leftEnd>=0?"about "+fmtTk(leftEnd)+" left.":"about "+fmtTk(-leftEnd)+(t.loanP?" below zero.":" more spent than earned.")));
    if(rest){const room=earnEnd-t.spentP-repOut+t.loanP,day=Math.floor(Math.max(0,room)/rest/100)*100;
      L.push(room<=0?"Even with no more daily spending, this month spends more than it earns.":leftEnd<0?"To not go below zero, keep daily spending under "+fmtTk(day)+" for the rest of the month."
        :"You can spend up to about "+fmtTk(day)+" a day and still not go below zero.")}
  }
  return{text:L.join("\n"),basis:"Worked out on your phone: micro spending so far ÷ "+(from?monthDays(shiftMonth(m,-1))+" days of "+from:d+" day"+(d===1?"":"s"))+" × "+rest+" days left, plus monthly repeats not yet added. Macro costs count only when written or set to repeat. Loans, transfers, EMIs and project costs aren't counted."+apartNote(ctx)};
}
/* ---------- everything with one person: loans both ways, money from them, expenses naming them, projects they're in ---------- */
function personQuery(q,ctx){
  const{entries,today}=ctx,name=String(q.person||q.target_text||"").trim(),n=low(name);
  if(n.length<2)return{text:"Whose? Say it like \"Rahim er sathe sob hisab\"."};
  const near=s=>{const v=low(s);return!!v&&(v===n||v.includes(n)||(v.length>=3&&n.includes(v)))};
  const withParty=entries.filter(e=>["loanIn","loanOut","earning"].includes(e.type)&&near(e.party));
  // when someone is named exactly ("Rahim"), "Rahim Uddin" isn't mixed in
  const exact=withParty.filter(e=>low(e.party)===n),pl=exact.length?exact:withParty,who=pl.length?pl[0].party:name;
  const names=[...new Set(pl.map(e=>e.party))];
  const loans=t=>pl.filter(e=>e.type===t).sort(byRecent),gave=loans("loanOut"),took=loans("loanIn"),earn=pl.filter(e=>e.type==="earning").sort(byRecent);
  const spent=entries.filter(e=>(e.type==="micro"||e.type==="macro")&&n.length>=3&&low(e.desc).includes(n)).sort(byRecent);
  const PJ=getPJ(),proj=[];
  for(const p of entries.filter(e=>e.type==="project"&&!e.live).sort(byRecent)){
    const c=PJ.calc(p),r=c.rows.find(x=>low(x.name)===n)||c.rows.find(x=>near(x.name));
    if(r)proj.push({p,r,ok:c.pctOk})}
  if(!pl.length&&!spent.length&&!proj.length)return{text:"I found nothing with “"+name+"”: no loans, earnings, expenses or projects."};
  const L=[who+":"],loanLine=l=>{const o=outstandingPoisha(l),r=repaidPoisha(l),d=l.returnDate?Math.round((Date.parse(l.returnDate)-Date.parse(today))/864e5):null;
    return"• "+shortDay(l.date)+" · "+fmtTk(entryPoisha(l))+(o===0?" · paid back":(r?" · "+fmtTk(r)+" paid back · "+fmtTk(o)+" left":"")+(l.returnDate?" · due "+shortDay(l.returnDate)+(d<0?" ("+(-d)+" days overdue)":""):""))};
  const sum=l=>l.reduce((s,x)=>s+outstandingPoisha(x),0),owedP=sum(gave),oweP=sum(took);
  if(gave.length)L.push("You lent "+fmtTk(sumPoisha(gave))+(gave.length>1?" in "+gave.length+" loans":"")+" · "+(owedP?fmtTk(owedP)+" still owed to you":"all paid back"),...gave.slice(0,5).map(loanLine));
  if(took.length)L.push("You borrowed "+fmtTk(sumPoisha(took))+(took.length>1?" in "+took.length+" loans":"")+" · "+(oweP?"you still owe "+fmtTk(oweP):"all paid back"),...took.slice(0,5).map(loanLine));
  if(earn.length)L.push("Money from "+who+": "+fmtTk(sumPoisha(earn))+" in "+earn.length+" "+plural("earning",earn.length)+" (last "+shortDay(earn[0].date)+")");
  if(spent.length)L.push("Expenses that mention "+name+": "+fmtTk(sumPoisha(spent))+" in "+spent.length+" "+plural("entry",spent.length)+" (last "+shortDay(spent[0].date)+", "+(spent[0].desc||"")+")");
  if(proj.length)L.push("Projects:",...proj.slice(0,5).map(({p,r,ok})=>"• "+p.name+(p.split==="meals"?" (mess)":"")+": "+(!ok?"share not worked out yet":r.balP===0?"even":r.balP>0?r.name+" gets back "+fmtTk(r.balP):r.name+" owes "+fmtTk(-r.balP))));
  if(gave.length||took.length){const net=owedP-oweP;L.push(net>0?"In all, "+who+" owes you "+fmtTk(net)+".":net<0?"In all, you owe "+who+" "+fmtTk(-net)+".":"You're even on loans with "+who+".")}
  if(names.length>1)L.push("Names that matched: "+names.join(", ")+".");
  return{loans:[...gave,...took],text:L.join("\n"),basis:"Loans and earnings with "+andList(names.length?names:[name])+" as the person, expenses with “"+name+"” in the description, and projects they're in. Loan amounts are what's left after repayments; interest isn't tracked."};
}
/* ---------- opening a page ("expense page khulo", "bKash er page dekhao", "last month er history") ---------- */
const PAGE_NAME={home:"Home",earning:"Earning",expense:"Expense",loan:"Loan",project:"Projects",mess:"Mess",accounts:"Accounts",history:"History",tasks:"Tasks",settings:"Settings",more:"More",
  tuition:"Tuition",schedule:"Schedule",shop:"Online business",claims:"Office claims",live:"Live rooms",work:"Work rooms"};
// those that aren't a page of their own: the schedule is a part of Tuition, and the rooms open from Projects
const PAGE_AT={schedule:{tab:"tuition",project:"~plan"},live:{tab:"project",room:"home"},work:{tab:"project",room:"workhome"}};
function planOpen(intent,ctx){
  const{entries,today}=ctx;
  let page=intent.page||(intent.account||ctx.accountId?"accounts":intent.project||ctx.projectId?"project":null);
  if(!page)return{kind:"answer",text:"Which page? Home, Earning, Expense, Loan, Projects, Mess, Accounts, History, Tasks, Settings, Tuition, Schedule, Online business, Office claims, Live rooms or Work rooms."};
  const nav=Object.assign({tab:page},PAGE_AT[page]);let what=PAGE_NAME[page];
  if(page==="accounts"&&(intent.account||ctx.accountId)){
    const accts=entries.filter(e=>e.type==="account");let acc=ctx.accountId?accts.find(a=>a.id===ctx.accountId)||null:null;
    if(!acc){const r=resolveAccount(entries,intent.account);
      if(r.status==="one")acc=r.item;
      else if(r.status==="many")return ask(intent,"account",{choices:acctChoices(r.matches)});
      else return{kind:"answer",text:"There's no account called “"+intent.account+"”."+(accts.length?" Your accounts: "+accts.map(a=>a.name).join(", ")+".":"")}}
    nav.account=acc.id;what=acc.name;
  }
  if((page==="project"||page==="mess")&&(intent.project||ctx.projectId)){
    const pr=projectFor(intent,ctx,page==="mess");if(pr.ask)return pr.ask;
    nav.tab=pr.project.split==="meals"?"mess":"project";nav.project=pr.project.id;what=pr.project.name;
  }
  if(page==="expense"&&intent.expense_kind){nav.seg=intent.expense_kind;what=(intent.expense_kind==="micro"?"Micro":"Macro")+" expenses"}
  if(page==="loan"&&intent.loan_direction){nav.loanSeg=intent.loan_direction==="given"?"loanOut":"loanIn";what=intent.loan_direction==="given"?"Loans you gave":"Loans you took"}
  const p=intent.period,m0=today.slice(0,7);
  if((p==="this_month"||p==="last_month")&&["home","earning","expense","history"].includes(page)){nav.month=p==="this_month"?m0:shiftMonth(m0,-1);what+=" for "+monthName(nav.month)}
  if(page==="history"){
    if(nav.month)nav.hist={period:"month"};
    else{const r=p&&p!=="all"?periodRange(p,today,intent.period_from,intent.period_to):null;
      nav.hist=r?{period:"custom",from:r[0],to:r[1]}:{period:"all"};if(r)what+=", "+r[2]}
  }
  return{kind:"answer",text:"Opening "+what+".",nav};
}
/* ---------- month by month ("Food e protimash koto jay?", "6 mash er income") ---------- */
function trendQuery(q,ctx){
  const{today}=ctx,m0=today.slice(0,7);
  let acc=null;
  if(q.account){const r=resolveAccount(ctx.entries,q.account);if(r.status==="one")acc=r.item;else return{text:r.status==="many"?"Which account? "+r.matches.map(a=>a.name).join(", ")+".":"There's no account called “"+q.account+"”."}}
  const ents=acc?ctx.entries.filter(e=>e.accountId===acc.id):mainOnly(ctx.entries,ctx);
  const n=q.period==="last_3_months"?3:q.period==="this_year"?Math.max(2,+m0.slice(5)):q.period==="all"?12:6;
  const months=Array.from({length:n},(_,i)=>shiftMonth(m0,i-n+1)),inM=(e,m)=>(e.date||"").slice(0,7)===m;
  const cat=knownCat(q.category,ctx.entries),word=!cat&&q.target_text?String(q.target_text).trim():"",earn=q.target_type==="earning";
  const short=m=>MONTH_NAMES[+m.slice(5)-1].slice(0,3)+" "+m.slice(0,4),cur=m=>m===m0?" (so far)":"";
  const day=+today.slice(8,10),D=monthDays(m0),L=[];
  let vals=null,what="";
  if(earn){vals=months.map(m=>sumPoisha(ents.filter(e=>e.type==="earning"&&inM(e,m)&&(!word||low((e.desc||"")+" "+(e.party||"")).includes(low(word))))));what="Earned"+(word?" from “"+word+"”":"")}
  else if(cat||word||q.target_type==="expense"){const name=cat||word||"All spending";vals=months.map(m=>sumPoisha(ents.filter(e=>inM(e,m)&&budgetHits(name,e))));what=cat?cat:word?"“"+word+"”":"Spent"}
  const tail=acc?" in "+acc.name:"";
  if(vals){
    L.push(what+tail+", month by month:",...months.map((m,i)=>"• "+short(m)+cur(m)+": "+fmtTk(vals[i])));
    const full=vals.slice(0,-1),have=full.filter(v=>v>0);
    if(have.length){const avg=Math.round(full.reduce((s,v)=>s+v,0)/full.length/100)*100,hi=full.indexOf(Math.max(...full)),lo=full.indexOf(Math.min(...full));
      L.push("Average "+fmtTk(avg)+" a month over the last "+full.length+" full months."+(full[hi]===full[lo]?" The same every month.":" Highest "+short(months[hi])+" ("+fmtTk(full[hi])+"), lowest "+short(months[lo])+" ("+fmtTk(full[lo])+")."));
      const now=vals[vals.length-1];
      if(avg>0)L.push("This month so far: "+fmtTk(now)+", "+pctOf(now,avg)+"% of the average, on day "+day+" of "+D+".")}
    else if(!vals.some(v=>v))return{text:"Nothing "+(earn?"earned":"spent")+(what&&what!=="Earned"&&what!=="Spent"?" on "+what:"")+tail+" in the last "+n+" months."};
  }else{
    const rows=months.map(m=>{const t=monthTotals(ents,m);return t});
    if(!rows.some(t=>t.earnP||t.spentP))return{text:"Nothing written"+tail+" in the last "+n+" months yet."};
    L.push("Month by month"+tail+":",...months.map((m,i)=>"• "+short(m)+cur(m)+": earned "+fmtTk(rows[i].earnP)+", spent "+fmtTk(rows[i].spentP)+", left "+sign(rows[i].leftP)));
    const full=rows.slice(0,-1);
    if(full.length){const a=k=>Math.round(full.reduce((s,t)=>s+t[k],0)/full.length/100)*100;
      L.push("On average over "+full.length+" full months: earned "+fmtTk(a("earnP"))+", spent "+fmtTk(a("spentP"))+", left "+sign(a("leftP"))+" a month.")}
  }
  return{text:L.join("\n"),basis:(cat?"Expenses whose kind is "+cat+" ("+(CAT_EG[cat]||"by their description")+")":word?"Entries with “"+word+"” in the description or person":earn?"Earnings":vals?"Micro and macro expenses":"Earnings, micro and macro expenses")+" by month, "+months[0]+" to "+m0+(acc?", in "+acc.name:"")+". Loans, transfers and project costs aren't included."+(acc?"":apartNote(ctx))};
}
/* ---------- where the money comes from ("kar kach theke beshi income") ---------- */
function incomeSources(q,ctx){
  const{today}=ctx,r=periodRange(q.period||"this_year",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  const[from,to,label]=r,list=mainOnly(ctx.entries,ctx).filter(e=>e.type==="earning"&&e.date>=from&&e.date<=to);
  if(!list.length)return{text:"No earnings "+label+"."};
  const g={};
  for(const e of list){const nm=String(e.party||"").trim()||String(e.desc||"").split(" · ")[0].trim()||"Not named",k=low(nm);
    const x=g[k]||(g[k]={name:nm,p:0,n:0,last:""});x.p+=entryPoisha(e);x.n++;if(e.date>x.last)x.last=e.date}
  const tot=sumPoisha(list),rows=Object.values(g).sort((a,b)=>b.p-a.p);
  const L=["Earned "+fmtTk(tot)+" "+label+" from "+rows.length+" source"+(rows.length===1?"":"s")+":",
    ...rows.slice(0,8).map(x=>"• "+x.name+": "+fmtTk(x.p)+" ("+pctOf(x.p,tot)+"%) · "+x.n+" time"+(x.n===1?"":"s")+", last "+shortDay(x.last))];
  if(rows.length>8){const rest=rows.slice(8).reduce((s,x)=>s+x.p,0);L.push("• Everyone else: "+fmtTk(rest)+" ("+pctOf(rest,tot)+"%)")}
  if(rows.length>1&&pctOf(rows[0].p,tot)>=70)L.push(rows[0].name+" is "+pctOf(rows[0].p,tot)+"% of what came in.");
  return{text:L.join("\n"),basis:"Earnings by the person or company they're from (or their description when no one is named), "+(from==="0000-01-01"?"all dates":from+" to "+(to>today?today:to))+"."+apartNote(ctx)};
}
/* ---------- entries that may have been written twice ---------- */
function duplicates(q,ctx){
  const{entries,today}=ctx,r=periodRange(q.period||"last_3_months",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  const[from,to,label]=r,T=["earning","micro","macro","loanIn","loanOut","transfer"];
  const list=entries.filter(e=>T.includes(e.type)&&e.date>=from&&e.date<=to&&!e.transferId);
  const g={};
  for(const e of list){const k=[e.type,e.date,entryPoisha(e),e.type==="transfer"?e.from+">"+e.to:low(e.party)].join("|");(g[k]=g[k]||[]).push(e)}
  const same=(a,b)=>{const x=low(a.desc),y=low(b.desc);return!x||!y||x===y||x.includes(y)||y.includes(x)};
  const found=[];
  for(const grp of Object.values(g)){if(grp.length<2)continue;
    const used=new Set();
    for(let i=0;i<grp.length;i++){if(used.has(i))continue;const set=[grp[i]];
      for(let j=i+1;j<grp.length;j++)if(!used.has(j)&&same(grp[i],grp[j])){set.push(grp[j]);used.add(j)}
      if(set.length>1)found.push(set)}}
  if(!found.length)return{text:"Nothing looks written twice "+label+": no two entries of the same kind with the same amount, date and description."};
  found.sort((a,b)=>b[0].date.localeCompare(a[0].date));
  const L=["These might be written twice ("+label+"):",...found.slice(0,12).map(s=>"• "+candLabel({e:s[0]},entries,today)+" — "+s.length+" times")];
  if(found.length>12)L.push("…and "+(found.length-12)+" more.");
  L.push("If one is a mistake, say something like \""+shortDay(found[0][0].date)+" er "+(found[0][0].desc||TYPE_LABEL[found[0][0].type])+" "+Math.round(entryPoisha(found[0][0])/100)+" delete koro\" and pick one. Two teas on the same day can be real, so check first.");
  return{text:L.join("\n"),basis:"Entries of the same kind, date and amount (and person, or accounts for a transfer) whose descriptions match or are empty, "+from+" to "+(to>today?today:to)+". Nothing was changed."};
}
/* ---------- spending that comes back every month (Netflix, Wi-Fi, rent), to set as monthly repeats ---------- */
function regulars(q,ctx){
  const{entries,today}=ctx,m0=today.slice(0,7),months=[6,5,4,3,2,1].map(k=>shiftMonth(m0,-k)),start=months[0]+"-01";
  const recs=entries.filter(e=>e.type==="recurring"),isRec=k=>recs.some(r=>{const n=low(r.name);return n&&(n===k||n.includes(k)||k.includes(n))});
  const g={};
  for(const e of entries)if((e.type==="micro"||e.type==="macro")&&!e.transferId&&e.date>=start&&e.date<=today){
    const k=low(String(e.desc||"").split(" · ")[0]);if(k.length<2)continue;(g[k]=g[k]||[]).push(e)}
  const out=[],set=[];
  for(const[k,list]of Object.entries(g)){
    const by=months.map(m=>list.filter(e=>e.date.slice(0,7)===m));
    const on=by.filter(x=>x.length);
    if(on.length<3||on.some(x=>x.length>2))continue;   // most months, about once a month
    const sums=on.map(x=>sumPoisha(x)).sort((a,b)=>a-b),mid=sums[Math.floor(sums.length/2)];
    if(sums[sums.length-1]>sums[0]*1.5)continue;
    const days=on.map(x=>+x[0].date.slice(8,10)).sort((a,b)=>a-b),dayM=days[Math.floor(days.length/2)];
    const row={name:String(list[0].desc).split(" · ")[0],p:mid,n:on.length,day:dayM,type:list[list.length-1].type};
    (isRec(k)?set:out).push(row);
  }
  out.sort((a,b)=>b.n-a.n||b.p-a.p);
  const L=[];
  if(out.length){
    L.push("Spending that comes back almost every month (last 6 full months):",...out.slice(0,10).map(x=>"• "+x.name+": about "+fmtTk(x.p)+" a month, "+x.n+" of 6 months, around the "+ordinal(x.day)));
    L.push("Together about "+fmtTk(out.reduce((s,x)=>s+x.p,0))+" a month.");
    const x=out[0];L.push("To have one show up on Home when it's due, say \"proti mash er "+x.day+" tarikh e "+x.name+" "+Math.round(x.p/100)+"\". Add \"auto\" to add it by itself.");
  }else L.push("I didn't find spending that comes back every month in the last 6 full months. Things you pay monthly (rent, Wi-Fi, Netflix) show up here once they're in at least 3 months.");
  if(set.length||recs.length)L.push("Already set as monthly repeats: "+andList(recs.map(r=>r.name).filter(Boolean))+".");
  return{text:L.join("\n"),basis:"Micro and macro expenses with the same description in at least 3 of "+monthName(months[0])+"–"+monthName(months[5])+", at most twice a month, with monthly totals within 50% of each other."};
}
/* ---------- "last ta delete koro": the newest thing the agent saved, with a preview, Confirm and Undo ---------- */
function planUndoLast(intent,ctx,base){
  const{entries,today}=ctx,mine=entries.filter(e=>e.source==="ai_agent"&&+e.createdAt>0&&e.type!=="account"&&e.type!=="project");
  // money put aside for a goal lives inside the goal: the goal itself isn't deleted for it
  const dep=entries.filter(e=>e.type==="goal").flatMap(g=>(g.deposits||[]).filter(x=>x&&x.source==="ai_agent"&&+x.createdAt>0).map(x=>({g,x}))).sort((a,b)=>b.x.createdAt-a.x.createdAt)[0];
  const t=mine.length?Math.max(...mine.map(e=>+e.createdAt)):0;
  if(dep&&+dep.x.createdAt>t)return{kind:"answer",text:"The last thing I saved was "+tkTaka(dep.x.amount)+" put aside for "+dep.g.name+". To take it back, tap the goal on Home and remove it with ✕."};
  if(!mine.length)return{kind:"answer",text:"There's nothing I saved that I can take back. To delete something else, say what it was, like \"gotokal er lunch delete koro\"."};
  const last=mine.filter(e=>+e.createdAt===t);
  const when=new Date(t),hm=pad2(when.getHours())+":"+pad2(when.getMinutes());
  base.warnings.push("The last thing I saved"+(last.length>1?" ("+last.length+" entries at once)":"")+", at "+hm+(localToday(when)===today?" today":" on "+shortDay(localToday(when)))+". Undo brings it back.");
  if(last.length===1)return preview(deleteDraft({key:last[0].id,e:last[0],date:last[0].date||""},ctx,base),ctx);
  const types=[...new Set(last.map(e=>Object.keys(TARGET_TYPES).find(k=>TARGET_TYPES[k].includes(e.type))))];
  const fees=last.filter(e=>e.type==="transfer").map(e=>entries.find(x=>x.transferId===e.id)).filter(x=>x&&!last.includes(x));
  return preview(Object.assign(base,{type:"bulk",targetType:types.length===1?types[0]:"entry",filters:["The last thing I saved"],amount:null,date:null,mode:"delete",count:last.length,
    totalP:sumPoisha(last),labels:last.slice(0,8).map(e=>candLabel({e},entries,today)),ops:last.map(e=>({id:e.id,expect:fingerprint(e)})),
    entries:last.map(e=>Object.assign({},e)),also:fees.map(x=>Object.assign({},x))}),ctx);
}
/* ---------- a bill shared with friends ("Rahim ar ami lunch 600, ami dilam"): my share is an expense; the others' shares are
   loans I gave them, or, when someone else paid, my share is also a loan I owe them ---------- */
const ME_RE=/^(ami|amar|amake|me|i|myself|mine|nije|আমি|আমার|নিজে)$/i;
function planSplit(intent,ctx,base){
  const{entries,today}=ctx,texts=ctx.texts||[];
  if(base.amount===null)return ask(intent,"amount",{question:"How much was the whole bill? (মোট কত?)"});
  const names=String(intent.people||"").split(/\s*(?:,|\band\b|\bar\b|\baar\b|&|\+|ও|আর)\s*/i).map(x=>x.replace(/\d+(\.\d+)?/g,"").trim()).filter(Boolean);
  const others=[...new Map(names.filter(n=>!ME_RE.test(n)).map(n=>[low(n),n])).values()];
  if(!others.length)return ask(intent,"people",{question:"Who did you share it with? Write the names, like Rahim, Karim."});
  const payer=intent.paid_by&&!ME_RE.test(String(intent.paid_by).trim())?String(intent.paid_by).trim():null;
  if(payer&&!others.some(n=>low(n)===low(payer)))others.push(payer);
  const n=others.length+1,share=Math.floor(base.amount/n),mineP=base.amount-share*(others.length);
  const taka=p=>String(p/100);
  // shares are worked out here from a total the user wrote, so they pass the "only amounts the user said" check
  const tx=texts.concat(["shares: "+[mineP,share].map(taka).join(" ")]);
  const desc=(intent.description||"").trim()||"Shared bill";
  const date=intent.date;
  const items=[Object.assign(blankItem(),{action:"add_expense",amount:mineP/100,description:desc,expense_kind:intent.expense_kind,category:intent.category,account:payer?null:intent.account})];
  if(payer)items.push(Object.assign(blankItem(),{action:"add_loan_taken",amount:mineP/100,person:payer,description:"My share · "+desc}));
  else others.forEach(o=>items.push(Object.assign(blankItem(),{action:"add_loan_given",amount:share/100,person:o,description:"Share · "+desc,account:intent.account})));
  // an account picked from the chips applies to every line that moved money (all of them, when you paid)
  const IX=Object.assign({},ctx.itemExtras);
  if(ctx.accountId&&!payer)items.forEach(it=>{const sg=itemSig(it);IX[sg]=Object.assign({confirmedDates:[]},IX[sg],{accountId:ctx.accountId})});
  const r=planMany(Object.assign({},intent,{action:"add_many",items,date}),Object.assign({},ctx,{texts:tx,itemExtras:IX}));
  if(r.kind==="ask")return Object.assign(r,{intent});
  if(r.kind!=="preview")return r;
  r.draft.warnings.unshift(fmtTk(base.amount)+" split equally between "+andList(["you"].concat(others))+": "+fmtTk(share)+" each"+(mineP!==share?" (yours "+fmtTk(mineP)+")":"")+". "
    +(payer?payer+" paid, so your share is also saved as money you owe "+payer+".":"You paid, so "+(others.length>1?"their shares are":others[0]+"'s share is")+" saved as money owed to you."));
  return r;
}
const blankItem=()=>Object.fromEntries(Object.keys(ITEM_FIELDS).map(k=>[k,null]));
/* ---------- money in and out of each account ---------- */
function byAccount(q,ctx){
  const{entries,today}=ctx,r=periodRange(q.period||"this_month",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  const[from,to,label]=r,ap=apartOf(ctx),inR=e=>e.date>=from&&e.date<=to;
  const accts=entries.filter(e=>e.type==="account");
  if(!accts.length)return{text:"You have no accounts yet, so everything is in one place. Add one like \"bKash account khulo, 5000 ache\"."};
  const rows=accts.map(a=>{const of=t=>sumPoisha(entries.filter(e=>t.includes(e.type)&&e.accountId===a.id&&inR(e)));
    const tin=sumPoisha(entries.filter(e=>e.type==="transfer"&&e.to===a.id&&inR(e))),tout=sumPoisha(entries.filter(e=>e.type==="transfer"&&e.from===a.id&&inR(e)));
    return{a,earn:of(["earning"]),spent:of(["micro","macro"]),loans:of(["loanIn"])-of(["loanOut"]),tin,tout}}).filter(x=>x.earn||x.spent||x.tin||x.tout||x.loans);
  const loose=entries.filter(e=>inR(e)&&!e.accountId&&["earning","micro","macro"].includes(e.type));
  if(!rows.length&&!loose.length)return{text:"No money moved "+label+"."};
  rows.sort((x,y)=>y.spent-x.spent||y.earn-x.earn);
  const L=["By account, "+label+":",...rows.map(x=>"• "+x.a.name+(ap.has(x.a.id)?" (kept apart)":"")+": earned "+fmtTk(x.earn)+", spent "+fmtTk(x.spent)+(x.tin||x.tout?" · moved in "+fmtTk(x.tin)+", out "+fmtTk(x.tout):"")+(x.loans?" · loans "+(x.loans>0?"+":"−")+fmtTk(Math.abs(x.loans)):""))];
  if(loose.length)L.push("• No account named: earned "+fmtTk(sumPoisha(loose.filter(e=>e.type==="earning")))+", spent "+fmtTk(sumPoisha(loose.filter(e=>e.type!=="earning"))));
  const top=rows[0];if(top&&top.spent)L.push("Most spending went out of "+top.a.name+".");
  return{text:L.join("\n"),basis:"Earnings, expenses and loans linked to each account, and transfers between them, "+from+" to "+(to>today?today:to)+". Repayments aren't included."};
}
/* ---------- a polite message asking for a loan back, to copy or share ---------- */
function reminderText(q,ctx){
  const{entries,today}=ctx,name=String(q.person||"").trim(),n=low(name);
  if(n.length<2)return{text:"Who should I write it to? Say it like \"Rahim ke taka chawar message likhe dao\"."};
  const open=t=>{const all=entries.filter(e=>e.type===t&&outstandingPoisha(e)>0&&low(e.party).includes(n));const ex=all.filter(e=>low(e.party)===n);return(ex.length?ex:all).sort(byRecent)};
  const gave=open("loanOut"),took=open("loanIn");
  if(!gave.length){
    if(took.length){const p=took.reduce((s,l)=>s+outstandingPoisha(l),0);return{text:"You owe "+took[0].party+" "+fmtTk(p)+", so there's nothing to ask for. When you pay it back, say \""+took[0].party+" ke "+Math.round(p/100)+" ferot dilam\"."}}
    return{text:"No open loan with “"+name+"”, so there's nothing to ask for."};
  }
  const who=gave[0].party,left=gave.reduce((s,l)=>s+outstandingPoisha(l),0),due=gave.map(l=>l.returnDate).filter(Boolean).sort()[0];
  const first=gave[gave.length-1],paid=gave.reduce((s,l)=>s+repaidPoisha(l),0);
  const msg=who+", kemon achen? "+(gave.length===1?shortDay(first.date)+" e je "+fmtTk(entryPoisha(first))+" dhar nisilen":gave.length+" bar mile je "+fmtTk(sumPoisha(gave))+" dhar nisilen")
    +(paid?", tar "+fmtTk(paid)+" peyechi, baki "+fmtTk(left)+".":", seta ekhono baki ache.")
    +(due?" "+shortDay(due)+(due<today?" er moddhe dewar kotha chilo.":" er moddhe dile bhalo hoy."):"")
    +" Shubidha moto diye dile khub upokar hoy. Dhonnobad!";
  return{text:"Here's a message for "+who+" ("+fmtTk(left)+" still owed to you). Copy it or share it:\n\n"+msg,copy:msg,
    basis:"Written on your phone from your open loans to "+who+": what's left after repayments"+(due?" and the return date":"")+". Nothing is sent by itself."};
}
/* ---------- a month in one look: earned, spent, kept, where it went, what was higher than usual ---------- */
function monthReport(q,ctx){
  const{today}=ctx,entries=ctx.entries,cur=today.slice(0,7);
  const m=q.period==="last_month"?shiftMonth(cur,-1):q.period==="custom"&&q.period_from&&ISO_RE.test(q.period_from)?q.period_from.slice(0,7):cur;
  if(m>cur)return{text:monthName(m)+" hasn't started yet."};
  const partial=m===cur,D=monthDays(m),d=partial?+today.slice(8,10):D,from=m+"-01",to=partial?today:m+"-"+pad2(D);
  const t=monthTotals(entries,m,loansOn(ctx)),spend=spendIn(entries,from,to),kept=t.earnP-t.spentP;
  if(!t.earnP&&!t.spentP&&!entries.some(e=>(e.type==="loanIn"||e.type==="loanOut")&&(e.date||"").slice(0,7)===m))
    return{text:"There's nothing in "+monthName(m)+" yet: no earnings or expenses."};
  const L=[monthName(m)+(partial?", so far ("+d+" of "+D+" days):":":")];
  L.push("Earned "+fmtTk(t.earnP)+" · Spent "+fmtTk(t.spentP)+" (micro "+fmtTk(t.microP)+", macro "+fmtTk(t.macroP)+")"+(t.loanP?" · Loans "+pmTk(t.loanP):"")+" · Left "+sign(t.leftP));
  if(t.earnP)L.push(kept>=0?"You kept "+pctOf(kept,t.earnP)+"% of what you earned.":"You spent "+fmtTk(-kept)+" more than you earned.");
  // last month, the same number of days when this month isn't over
  const pm=shiftMonth(m,-1),pTo=pm+"-"+pad2(Math.min(d,monthDays(pm))),pSpent=sumPoisha(spendIn(entries,pm+"-01",partial?pTo:pm+"-"+pad2(monthDays(pm))));
  if(pSpent)L.push("Spending vs "+MONTH_NAMES[+pm.slice(5)-1]+(partial?" (first "+d+" days)":"")+": "+change(t.spentP,pSpent)+" ("+fmtTk(pSpent)+").");
  if(spend.length){
    const cats=Object.entries(byCat(spend)).sort((a,b)=>b[1]-a[1]);
    L.push("Where it went: "+cats.slice(0,3).map(([c,p])=>c+" "+fmtTk(p)+" ("+pctOf(p,t.spentP)+"%)").join(", ")+".");
    const big=spend.slice().sort((a,b)=>entryPoisha(b)-entryPoisha(a))[0];
    L.push("Biggest: "+candLabel({e:big},entries,today)+".");
    // a kind well above its average in the months before that have spending; part way through a month only daily (micro)
    // costs are compared, for the same share of the month, since rent and bills come once
    const only=x=>partial?x.filter(e=>e.type==="micro"):x,now=byCat(only(spend));
    const pc=[1,2,3].map(k=>shiftMonth(m,-k)).map(x=>byCat(only(spendIn(entries,x+"-01",x+"-"+pad2(monthDays(x)))))).filter(x=>Object.keys(x).length);
    if(pc.length>=2){
      const high=Object.entries(now).sort((a,b)=>b[1]-a[1]).filter(([c])=>pc.filter(x=>x[c]).length>=2)
        .map(([c,p])=>({c,p,avg:Math.round(pc.reduce((s,x)=>s+(x[c]||0),0)/pc.length*(d/D)/10000)*10000}))   // to the nearest ৳100
        .filter(x=>x.p>=x.avg*1.5&&x.p-x.avg>=50000).slice(0,3);
      if(high.length)L.push("Higher than usual: "+high.map(x=>x.c+" "+fmtTk(x.p)+" (usually about "+fmtTk(x.avg)+(partial?" by now":"")+")").join(", ")+".");
    }
  }
  const days=new Set(spend.map(e=>e.date)),none=d-[...days].filter(x=>x>=from&&x<=to).length;
  if(spend.length&&none>0)L.push("Days with no spending: "+none+" of "+d+".");
  const bs=entries.filter(e=>e.type==="budget");
  if(bs.length){
    const row=b=>{const sp=sumPoisha(entries.filter(e=>(e.date||"").slice(0,7)===m&&budgetHits(b.name,e))),lim=entryPoisha(b);
      return b.name+" "+(sp>lim?"over by "+fmtTk(sp-lim):fmtTk(sp)+" of "+fmtTk(lim))};
    L.push("Budgets: "+bs.slice(0,5).map(row).join(", ")+".");
  }
  const lo=entries.filter(e=>(e.type==="loanIn"||e.type==="loanOut")&&(e.date||"").slice(0,7)===m);
  const rep=entries.filter(e=>e.type==="loanIn"||e.type==="loanOut").flatMap(l=>(l.repayments||[]).filter(r=>(r.date||"").slice(0,7)===m).map(r=>({l,p:entryPoisha(r)})));
  const lent=sumPoisha(lo.filter(e=>e.type==="loanOut")),borrowed=sumPoisha(lo.filter(e=>e.type==="loanIn"));
  const back=rep.filter(x=>x.l.type==="loanOut").reduce((s,x)=>s+x.p,0),paid=rep.filter(x=>x.l.type==="loanIn").reduce((s,x)=>s+x.p,0);
  const ln=[lent&&"lent "+fmtTk(lent),borrowed&&"borrowed "+fmtTk(borrowed),back&&"got back "+fmtTk(back),paid&&"paid back "+fmtTk(paid)].filter(Boolean);
  if(ln.length)L.push("Loans: "+ln.join(", ")+(loansOn(ctx)?" (counted in Left, not in Spent or Earned).":" (not counted in Spent or Earned)."));
  if(partial)L.push("For where the month is heading, ask \"mash sheshe koto thakbe?\".");
  return{text:L.join("\n"),basis:"Your earnings and micro and macro expenses dated in "+monthName(m)+(partial?" up to today":"")+". \"Usually\" is the average of the months before (up to 3) that have spending"+(partial?", daily spending only, for the same share of the month":"")+". Kinds come from the words in each description."};
}
/* ---------- "can I buy it?": this month after it, the money in your accounts, and what's due soon ---------- */
function canAfford(q,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[],p=q.amount!=null?toPoisha(q.amount):NaN;
  if(!(p>0&&p<MAX_POISHA&&amountMentioned(p,texts)))return{text:"How much is it? Say it like \"5000 takar jacket kinle ki hobe?\"."};
  const what=String(q.description||"").trim(),F=monthAhead(ctx),L=[(what?what[0].toUpperCase()+what.slice(1)+" for ":"Spending ")+fmtTk(p)+" now:"];
  const after=F.leftEnd-p,mon=MONTH_NAMES[+F.m.slice(5)-1];
  if(!F.empty)L.push("• This month: about "+sign(F.leftEnd)+" left by the end of "+mon+" at your pace; after this, about "+sign(after)+".");
  // money you have now (cards aren't money you have) and what you must pay in the next 30 days
  const rows=entries.filter(e=>e.type==="account").map(a=>acctRowOf(entries,a.id,today)).filter(r=>r&&r.kind!=="card");
  const cash=rows.length?rows.reduce((s,r)=>s+Math.max(0,r.balP),0):null;
  const dues=upcomingList(entries,today,30).filter(x=>x.kind==="card"||x.kind==="loan"&&/^You return/.test(x.label)||x.kind==="recurring"&&x.entryType!=="earning");
  const dueP=dues.reduce((s,x)=>s+x.amountP,0);
  if(cash!==null)L.push("• Your accounts: "+fmtTk(cash)+" now (cards not counted); after paying, "+sign(cash-p)+".");
  if(dues.length)L.push("• Due in the next 30 days: "+fmtTk(dueP)+" ("+dues.slice(0,4).map(x=>x.label+" "+fmtTk(x.amountP)+" on "+shortDay(x.date)).join(", ")+(dues.length>4?", …":"")+").");
  // the budget it would count in
  const cat=knownCat(q.category,entries),pseudo={type:"micro",desc:what,cat:cat||undefined,amount:p/100};
  const b=entries.filter(e=>e.type==="budget").find(x=>budgetHits(x.name,pseudo));
  let over="";
  if(b){const s=budgetStatus(b,mainOnly(entries,ctx),today),left=s.leftP-p;
    L.push("• "+b.name+" budget: "+fmtTk(Math.max(0,s.leftP))+" left this month; "+(left>=0?"after this, "+fmtTk(left)+".":"this goes over it by "+fmtTk(-left)+"."));
    if(left<0)over=" It goes over your "+b.name+" budget by "+fmtTk(-left)+"."}
  let v;
  if(cash!==null&&cash<p)v="Not right now: your accounts have "+fmtTk(cash)+", less than "+fmtTk(p)+".";
  else if(cash!==null&&cash-p-dueP<0)v="You can pay for it now, but then you'd be "+fmtTk(-(cash-p-dueP))+" short for what's due in the next 30 days.";
  else if(!F.empty&&after<0)v=cash!==null?"You can pay for it from what you have, but "+mon+" would end about "+fmtTk(-after)+" below zero.":"It would put "+mon+" about "+fmtTk(-after)+" below zero.";
  else if(cash===null&&F.empty)v="I can't tell yet: add your accounts or this month's earnings and expenses, and ask again.";
  else v="Yes, you can afford it."+(cash!==null?" You'd still have about "+fmtTk(cash-p-dueP)+" after it"+(dues.length?" and what's due":"")+".":"")+(!F.empty?" "+mon+" would end with about "+fmtTk(after)+" left.":"");
  L.push(v+over);
  return{text:L.join("\n"),basis:"Worked out on your phone: this month's pace (as in \"mash sheshe koto thakbe?\"), your account balances without cards, and what's due in the next 30 days: card bills, loans you have to return and monthly repeats not added yet. Nothing was saved."+apartNote(ctx)};
}
/* ---------- "last kobe bazar korsilam?": the last time, the ones before, and how often ---------- */
function lastTime(q,ctx){
  const{entries,today}=ctx,word=String(q.target_text||q.description||q.person||"").trim(),n=low(word),cat=knownCat(q.category,entries);
  if(!n&&!cat)return{text:"The last time of what? Say it like \"last kobe bazar korsilam?\" or \"Rahim ke last kobe taka dilam?\"."};
  const types=q.target_type&&TARGET_TYPES[q.target_type]&&q.target_type!=="account"?TARGET_TYPES[q.target_type]:["micro","macro","earning","loanIn","loanOut","transfer"];
  // "given": money went from the user to them; "taken": it came from them to the user
  const dirOf={loanOut:"given",micro:"given",macro:"given",loanIn:"taken",earning:"taken"},want=q.loan_direction,ev=[];
  entries.filter(e=>types.includes(e.type)&&e.date&&e.date<=today).forEach(e=>{
    const hit=(!n||candText({e},entries).includes(n))&&(!cat||(e.type==="micro"||e.type==="macro")&&spendCat(e)===cat);
    if(hit&&(!want||dirOf[e.type]===want))ev.push({date:e.date,p:entryPoisha(e),label:candLabel({e},entries,today)});
    // money paid back on a loan with that person counts as a time too
    if((e.type==="loanIn"||e.type==="loanOut")&&n&&low(e.party).includes(n)&&(!want||(e.type==="loanOut"?"taken":"given")===want))(e.repayments||[]).forEach(r=>{if(r.date&&r.date<=today)
      ev.push({date:r.date,p:entryPoisha(r),label:shortDay(r.date)+" · "+(e.type==="loanOut"?(e.party||"—")+" paid you back":"You paid "+(e.party||"—")+" back")+" · "+fmtTk(entryPoisha(r))})});
  });
  const what=word||cat;
  if(!ev.length)return{text:"I can't find any “"+what+"” in your entries."};
  ev.sort((a,b)=>b.date.localeCompare(a.date));
  const ago=x=>{const k=Math.round((Date.parse(today+"T00:00:00Z")-Date.parse(x+"T00:00:00Z"))/864e5);return k===0?"today":k===1?"yesterday":k+" days ago"};
  const L=["Last time: "+ev[0].label+" ("+ago(ev[0].date)+")."];
  if(ev.length>1)L.push("Before that: "+ev.slice(1,4).map(x=>shortDay(x.date)+" "+fmtTk(x.p)).join(", ")+".");
  const since=addDays(today,-90),r=ev.filter(x=>x.date>=since);
  if(r.length>=2){
    L.push("In the last 90 days: "+r.length+" times, "+fmtTk(r.reduce((s,x)=>s+x.p,0))+" in all.");
    const days=[...new Set(r.map(x=>x.date))].sort();
    if(days.length>=3){const gap=Math.round((Date.parse(days[days.length-1])-Date.parse(days[0]))/864e5/(days.length-1));
      if(gap>=2){const next=addDays(days[days.length-1],gap);L.push("That's about every "+gap+" days"+(next>=today?", so the next one is likely around "+shortDay(next)+".":"."))}}
  }
  return{text:L.join("\n"),basis:"Your entries "+(n?"with “"+word+"” in them":"of the kind "+cat)+", newest first, up to today"+(types.length<6?" ("+(TARGET_NAME[q.target_type]||"entries")+" only)":"")+"."};
}
/* ---------- the same again: a copy of an earlier expense or earning on a new day ("gotokal er lunch ta aj abar") ---------- */
function planRepeat(intent,ctx,base){
  const{entries,today}=ctx,w=base.warnings;
  const tt=intent.target_type==="earning"||intent.target_type==="expense"?[intent.target_type]:["expense","earning"];
  const text=intent.target_text||intent.description||null,hinted=!!(text||intent.target_date||intent.target_amount!=null);
  let c=null;
  if(ctx.targetKey){const e=entries.find(x=>x.id===ctx.targetKey&&["micro","macro","earning"].includes(x.type));if(e)c={key:e.id,e,date:e.date||""}}
  if(!c&&hinted){
    const found=tt.map(t=>findTarget(Object.assign({},intent,{target_type:t,target_text:text}),ctx));
    const all=found.flatMap(f=>f.one?[f.one]:f.many||[]).sort((a,b)=>byRecent({date:a.date,createdAt:a.e.createdAt},{date:b.date,createdAt:b.e.createdAt}));
    if(!all.length)return{kind:"answer",text:"I can't find "+(text?"“"+text+"”":"that entry")+" to add again. Say what it was, like \"gotokal er lunch ta aj abar\"."};
    // several of the same thing ("bazar" three times): the newest one; different things: ask
    const same=all.every(x=>x.e.type===all[0].e.type&&low(x.e.desc)===low(all[0].e.desc));
    if(all.length>1&&!same)
      return ask(intent,"target",{question:"Which one should I add again? (কোনটা?)",choices:all.slice(0,6).map(x=>({label:candLabel(x,entries,today),value:x.key}))});
    c=all[0];
  }
  if(!c){const last=entries.filter(e=>["micro","macro","earning"].includes(e.type)&&tt.some(t=>TARGET_TYPES[t].includes(e.type))).sort((a,b)=>(+b.createdAt||0)-(+a.createdAt||0)||byRecent(a,b))[0];
    if(!last)return{kind:"answer",text:"There's nothing to add again yet."};c={key:last.id,e:last,date:last.date||""}}
  const e=c.e,isEarn=e.type==="earning",amount=base.amount||entryPoisha(e),date=base.date||today;
  w.push("A copy of "+candLabel(c,entries,today)+(base.amount&&base.amount!==entryPoisha(e)?", with the new amount":"")+".");
  if(date===e.date)w.push("That one is on the same day, so you'd have it twice on "+shortDay(date)+".");
  // the same account as before, unless another one was named
  let acc={};
  if(intent.account){acc=linkAccount(intent,ctx,isEarn,w);if(acc.ask)return acc.ask}
  else if(e.accountId){const x=entries.find(a=>a.id===e.accountId&&a.type==="account");if(x)acc={item:x}}
  return preview(withAccount(Object.assign(base,{type:e.type,amount,date,desc:e.desc||"",expr:e.type==="micro"?String(amount/100):null},
    isEarn?{party:e.party||"",projectId:null,projectName:null}:{},!isEarn&&e.cat?{cat:e.cat}:{}),acc,ctx,isEarn),ctx);
}
/* ---------- the shape of spending: by day of the week, weekends, early or late in the month, the busiest day ---------- */
const WD=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],WD_FULL=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],WD_ORDER=[6,0,1,2,3,4,5];
const dow=iso=>new Date(iso+"T00:00:00Z").getUTCDay();
const dayCount=(f,t)=>Math.round((Date.parse(t+"T00:00:00Z")-Date.parse(f+"T00:00:00Z"))/864e5)+1;
const per=(p,n)=>n?Math.round(p/n/100)*100:0;   // a day's average, to the nearest taka
function spendingPattern(q,ctx){
  const{entries,today}=ctx,r=periodRange(q.period||"last_3_months",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  let[from,to,label]=r;if(to>today)to=today;
  const all=spendIn(entries,from,to);
  if(from==="0000-01-01"){const first=all.map(e=>e.date).sort()[0];from=first||today}
  const micro=all.filter(e=>e.type==="micro"),days=dayCount(from,to);
  if(!micro.length||days<7)return{text:"I need at least a week of daily (micro) spending "+label+" to see a pattern."};
  const cnt=[0,0,0,0,0,0,0],sum=[0,0,0,0,0,0,0];
  for(let i=0;i<days;i++)cnt[dow(addDays(from,i))]++;
  micro.forEach(e=>sum[dow(e.date)]+=entryPoisha(e));
  const avg=sum.map((s,i)=>per(s,cnt[i])),mt=sumPoisha(micro);
  const L=["Your spending "+label+", "+days+" days:","About "+fmtTk(per(sumPoisha(all),days))+" a day in all; "+fmtTk(per(mt,days))+" of it is daily (micro) spending.",
    "Daily spending by day of the week:",...WD_ORDER.map(i=>"• "+WD[i]+": about "+fmtTk(avg[i]))];
  const hi=WD_ORDER.reduce((a,i)=>avg[i]>avg[a]?i:a,WD_ORDER[0]),lo=WD_ORDER.reduce((a,i)=>avg[i]<avg[a]?i:a,WD_ORDER[0]);
  if(avg[hi]>avg[lo])L.push(WD_FULL[hi]+"s cost the most, "+WD_FULL[lo]+"s the least.");
  const we=per(sum[5]+sum[6],cnt[5]+cnt[6]),wd=per(sum[0]+sum[1]+sum[2]+sum[3]+sum[4],cnt[0]+cnt[1]+cnt[2]+cnt[3]+cnt[4]);
  if(cnt[5]+cnt[6])L.push("Weekend (Fri–Sat): about "+fmtTk(we)+" a day; other days about "+fmtTk(wd)+".");
  // early or late in the month
  let d1=0,d2=0;for(let i=0;i<days;i++)(+addDays(from,i).slice(8,10)<=15?d1++:d2++);
  const a1=per(sumPoisha(micro.filter(e=>+e.date.slice(8,10)<=15)),d1),a2=per(sumPoisha(micro.filter(e=>+e.date.slice(8,10)>15)),d2);
  if(d1&&d2)L.push("1st–15th: about "+fmtTk(a1)+" a day; 16th to the end: about "+fmtTk(a2)+"."+(a1>a2*1.3?" More goes early in the month.":a2>a1*1.3?" More goes late in the month.":""));
  const byDay={};micro.forEach(e=>byDay[e.date]=(byDay[e.date]||0)+entryPoisha(e));
  const top=Object.entries(byDay).sort((a,b)=>b[1]-a[1]||b[0].localeCompare(a[0]))[0];
  L.push("Busiest day: "+WD_FULL[dow(top[0])]+" "+shortDay(top[0])+", "+fmtTk(top[1])+".","Days with no daily spending: "+(days-Object.keys(byDay).length)+" of "+days+".");
  return{text:L.join("\n"),basis:"Micro expenses dated "+from+" to "+to+". A weekday's figure is its total ÷ how many of that weekday the period has. Rent and other macro costs come once a month, so they're only in the first line."};
}
/* ---------- "kivabe khoroch komabo?": where the last 90 days' money could be cut, with what each saves a month ---------- */
const SUBS_RE=/\b(netflix|spotify|youtube|prime|hoichoi|chorki|toffee|bongo|icloud|google one|chatgpt|gym|subscription|wi-?fi|internet|broadband|dish|cable)\b/i;
const OUT_RE=/\b(foodpanda|pathao food|restaurant|resturant|kfc|pizza|burger|biryani|biriyani|kacchi|cafe|coffee|takeout|delivery|khana pina)\b/i;
function saveTips(q,ctx){
  const{entries,today}=ctx,first=spendIn(entries,"0000-01-01",today).map(e=>e.date).sort()[0];
  if(!first)return{text:"I need some of your expenses to find where to cut back. Add them and ask again."};
  const start=first>addDays(today,-89)?first:addDays(today,-89),days=dayCount(start,today);
  if(days<14)return{text:"I need about two weeks of expenses to see where your money goes. Ask again in a few days."};
  const list=spendIn(entries,start,today),k=30/days,mo=p=>Math.round(p*k/10000)*10000,tips=[];   // a month's share, to the nearest ৳100
  const name=e=>String(e.desc||"").split(" · ")[0].trim(),key=e=>low(name(e));
  // small things that add up
  const g={};list.filter(e=>e.type==="micro").forEach(e=>{const x=key(e);if(x.length>1)(g[x]=g[x]||{n:0,p:0,name:name(e)}),g[x].n++,g[x].p+=entryPoisha(e)});
  Object.values(g).filter(x=>x.n>=8&&x.p/x.n<=30000&&!OUT_RE.test(x.name)).sort((a,b)=>b.p-a.p).slice(0,2).forEach(x=>{const m=mo(x.p);if(m>=20000)
    tips.push({save:mo(x.p/2),text:x.name+": "+x.n+" times in "+days+" days, about "+fmtTk(m)+" a month. Half as often saves about "+fmtTk(mo(x.p/2))+" a month."})});
  // eating out and delivery
  const out=sumPoisha(list.filter(e=>OUT_RE.test(e.desc||"")));
  if(mo(out)>=100000)tips.push({save:mo(out*0.3),text:"Eating out and delivery: about "+fmtTk(mo(out))+" a month. Cooking a few of those at home could save about "+fmtTk(mo(out*0.3))+" a month."});
  // subscriptions and plans that come every month
  const subs={};list.filter(e=>SUBS_RE.test(e.desc||"")).forEach(e=>{const x=key(e);(subs[x]=subs[x]||{name:name(e),months:new Set(),p:0}).months.add(e.date.slice(0,7));subs[x].p+=entryPoisha(e)});
  const sl=Object.values(subs).filter(x=>x.months.size>=2).map(x=>({name:x.name,p:Math.round(x.p/x.months.size)})).sort((a,b)=>b.p-a.p);
  if(sl.length)tips.push({save:sl.length>1?sl[sl.length-1].p:0,text:"Paid every month: "+sl.slice(0,4).map(x=>x.name+" "+fmtTk(x.p)).join(", ")+", about "+fmtTk(sl.reduce((s,x)=>s+x.p,0)*12)+" a year."+(sl.length>1?" Dropping one you rarely use saves "+fmtTk(sl[sl.length-1].p)+" or more a month.":" Check it's still worth it.")});
  // weekends
  const micro=list.filter(e=>e.type==="micro"),cnt=[0,0],sum=[0,0];
  for(let i=0;i<days;i++)cnt[[5,6].includes(dow(addDays(start,i)))?1:0]++;
  micro.forEach(e=>sum[[5,6].includes(dow(e.date))?1:0]+=entryPoisha(e));
  const wd=per(sum[0],cnt[0]),we=per(sum[1],cnt[1]);
  if(cnt[1]&&we>=wd*1.5&&(we-wd)*8.6>=50000)tips.push({save:Math.round((we-wd)*8.6/2/10000)*10000,text:"Weekends cost about "+fmtTk(we)+" a day, other days about "+fmtTk(wd)+". Cutting weekend spending halfway to a normal day saves about "+fmtTk(Math.round((we-wd)*8.6/2/10000)*10000)+" a month."});
  // a kind that's up this month
  const m0=today.slice(0,7),d=+today.slice(8,10),D=monthDays(m0),now=byCat(spendIn(entries,m0+"-01",today).filter(e=>e.type==="micro"));
  const prev=[1,2,3].map(x=>shiftMonth(m0,-x)).map(x=>byCat(spendIn(entries,x+"-01",x+"-"+pad2(monthDays(x))).filter(e=>e.type==="micro"))).filter(x=>Object.keys(x).length);
  if(prev.length&&d>=7)Object.entries(now).forEach(([c,p])=>{const usual=prev.reduce((s,x)=>s+(x[c]||0),0)/prev.length*d/D;
    if(usual>0&&p>=usual*1.3&&p-usual>=100000){const up=Math.round((p-usual)*D/d/10000)*10000;tips.push({save:up,text:c+" is up: "+fmtTk(p)+" so far this month, usually about "+fmtTk(Math.round(usual/10000)*10000)+" by now. Back to usual saves about "+fmtTk(up)+" this month."})}});
  // the biggest kind with no budget
  const cats=Object.entries(byCat(list)).filter(([c])=>c!=="Rent"&&c!=="Other").sort((a,b)=>b[1]-a[1]),bud=entries.filter(e=>e.type==="budget");
  const nob=cats.find(([c])=>!bud.some(b=>low(b.name)===low(c)));
  if(nob&&mo(nob[1])>=200000){const lim=Math.round(mo(nob[1])*0.9/50000)*500;tips.push({save:mo(nob[1])-lim*100,text:"No budget for "+nob[0]+" yet: about "+fmtTk(mo(nob[1]))+" a month goes there. A limit a little under that helps, like \""+nob[0]+" e mash e "+lim+" budget\"."})}
  if(!tips.length)return{text:"Nothing stands out to cut: no small costs piling up, no big jump this month, and your weekends look like other days. Ask \"kothay beshi khoroch holo?\" to see where it all goes.",basis:"Your expenses from "+start+" to "+today+"."};
  tips.sort((a,b)=>b.save-a.save);
  const shown=tips.slice(0,5),total=shown.reduce((s,x)=>s+x.save,0);
  const L=["Where you could spend less (from the last "+days+" days):",...shown.map((x,i)=>(i+1)+". "+x.text)];
  if(total)L.push("Together, about "+fmtTk(total)+" a month: "+fmtTk(total*12)+" in a year.");
  return{text:L.join("\n"),basis:"Worked out on your phone from your expenses dated "+start+" to "+today+", scaled to a 30-day month. These are ideas, not rules: only you know what's worth it."};
}
/* ---------- "Rahim ar amar dhar kata-kati koro": loans both ways with one person cut against each other; no money moves ---------- */
function planOffset(intent,ctx,base){
  const{entries,today}=ctx,open=entries.filter(e=>(e.type==="loanIn"||e.type==="loanOut")&&outstandingPoisha(e)>0);
  if(!intent.person)return ask(intent,"person",{question:"With whom? (কার সাথে?)",choices:[...new Set(open.map(l=>l.party).filter(p=>p&&open.some(x=>x.party===p&&x.type==="loanIn")&&open.some(x=>x.party===p&&x.type==="loanOut")))].slice(0,6).map(p=>({label:p,value:p}))});
  const n=low(intent.person);
  let mine=open.filter(l=>low(l.party)===n);
  if(!mine.length){const ps=[...new Set(open.filter(l=>low(l.party).includes(n)).map(l=>l.party))];
    if(ps.length>1)return ask(intent,"person",{question:"Which one? (কোনজন?)",choices:ps.slice(0,6).map(p=>({label:p,value:p}))});
    mine=ps.length?open.filter(l=>l.party===ps[0]):[]}
  if(!mine.length)return{kind:"answer",text:"There are no open loans with “"+intent.person+"”."};
  const who=mine[0].party,old=(a,b)=>(a.date||"").localeCompare(b.date||"")||(+a.createdAt||0)-(+b.createdAt||0);
  const outs=mine.filter(l=>l.type==="loanOut").sort(old),ins=mine.filter(l=>l.type==="loanIn").sort(old);
  const owedP=outs.reduce((s,l)=>s+outstandingPoisha(l),0),oweP=ins.reduce((s,l)=>s+outstandingPoisha(l),0);
  if(!outs.length||!ins.length)return{kind:"answer",text:(outs.length?who+" owes you "+fmtTk(owedP)+", and you don't owe "+who+" anything":"You owe "+who+" "+fmtTk(oweP)+", and "+who+" doesn't owe you anything")+
    ", so there's nothing to cut against each other. When money is paid, say \""+who+" "+Math.round((owedP||oweP)/100)+" ferot "+(outs.length?"dise":"dilam")+"\"."};
  const off=Math.min(owedP,oweP),date=base.date||today,items=[];
  // the oldest loans first, on both sides
  for(const side of[outs,ins]){let left=off;for(const l of side){if(!left)break;const p=Math.min(left,outstandingPoisha(l));left-=p;
    items.push({action:"offset_loans",type:"repayment",amount:p,date,desc:"",expr:null,warnings:[],loanId:l.id,loanType:l.type,party:l.party,outstandingBefore:outstandingPoisha(l)})}}
  const net=owedP-oweP;
  const w=[who+" owes you "+fmtTk(owedP)+" and you owe "+who+" "+fmtTk(oweP)+". Cut against each other, both go down by "+fmtTk(off)+"; no money moves and no account changes.",
    net>0?"After this, "+who+" owes you "+fmtTk(net)+".":net<0?"After this, you owe "+who+" "+fmtTk(-net)+".":"After this, you and "+who+" are even."];
  return preview({action:"offset_loans",type:"batch",items,amount:null,date:null,desc:"",warnings:w,moves:[]},ctx);
}
/* ---------- "ei mash er hisab CSV dao": History for that period, downloaded as Excel (CSV) or a PDF statement ---------- */
const HIST_TYPE={earning:"earning",expense:"expense",loan:"loan",project_cost:"project"};
function planDownload(intent,ctx){
  if(!intent.format)return ask(intent,"format",{choices:[{label:"Excel (CSV)",value:"csv"},{label:"PDF statement",value:"pdf"}]});
  const r=planOpen(Object.assign({},intent,{page:"history",period:intent.period||"all",account:null,project:null}),ctx);
  if(!r.nav)return r;
  const nav=Object.assign({},r.nav,{download:intent.format}),t=HIST_TYPE[intent.target_type]||"all";
  nav.hist=Object.assign({},nav.hist,{type:t});
  const what=nav.month?monthName(nav.month):nav.hist.period==="all"?"all time":r.text.replace(/^Opening History, /,"").replace(/\.$/,"");
  // one day only: the day's own PDF page, with a picture of it first
  if(intent.format==="pdf"&&nav.hist.from&&nav.hist.from===nav.hist.to)return{kind:"answer",nav,text:"Here's the PDF for "+what+": spending, income and loans. Save it or share it.",
    basis:"Made on your phone; nothing is sent anywhere."};
  return{kind:"answer",nav,text:(intent.format==="pdf"?"Making the PDF statement":"Downloading the Excel (CSV) file")+" for "+what+(t!=="all"?" ("+t+" only)":"")+". "+(intent.format==="pdf"?"Choose Save as PDF in the print window.":"It opens in Excel or Google Sheets."),
    basis:"Made on your phone from the History page; nothing is sent anywhere."};
}
function runQuery(q,ctx){
  const k=q.query_kind;
  if(k==="how_counted")return howCounted(q,ctx);
  if(k==="forecast")return forecast(q,ctx);
  if(k==="person")return personQuery(q,ctx);
  if(k==="trend")return trendQuery(q,ctx);
  if(k==="income_sources")return incomeSources(q,ctx);
  if(k==="duplicates")return duplicates(q,ctx);
  if(k==="regulars")return regulars(q,ctx);
  if(k==="by_account")return byAccount(q,ctx);
  if(k==="reminder_text")return reminderText(q,ctx);
  if(k==="can_afford")return canAfford(q,ctx);
  if(k==="month_report"){const r=monthReport(q,Object.assign({},ctx,{apart:null,entries:mainOnly(ctx.entries,ctx)}));if(r.basis)r.basis+=apartNote(ctx);return r}
  if(k==="last_time")return lastTime(q,ctx);
  if(k==="goals")return goalsQuery(q,ctx);
  if(k==="classes"){if(ctx.tuitionOff)return{text:ctx.tuitionOff,off:"tuition"};const K=getTU();return K?K.query(q,ctx,TH()):{text:NO_TUITION.text}}
  if(k==="tasks"){if(ctx.tasksOff)return{text:ctx.tasksOff,off:"tasks"};const K=getTK();return K?K.query(q,ctx,TH()):{text:NO_TASKS.text}}
  // the month's numbers leave out accounts kept apart; a named account's own spending is still answered in full
  const note=["summary","money_left","compare","budget","savings_plan","spending_pattern","save_tips"].includes(k)||(k==="top_spending"&&!q.account)?apartNote(ctx):"";
  if(note){const r=runQuery(q,Object.assign({},ctx,{apart:null,allEntries:ctx.entries,entries:mainOnly(ctx.entries,ctx)}));if(r.basis)r.basis+=note;return r}
  const{entries,today}=ctx,of=t=>entries.filter(e=>e.type===t);
  if(q.query_kind==="savings_plan")return savingsPlan(q,ctx);
  if(k==="spending_pattern")return spendingPattern(q,ctx);
  if(k==="save_tips")return saveTips(q,ctx);
  if(q.query_kind==="top_spending"){
    const r=periodRange(q.period||"this_month",today,q.period_from,q.period_to);
    if(!r)return{text:"I need a valid start and end date for that period."};
    const[from,to,label]=r;
    let acc=null;
    if(q.account){const m=resolveAccount(entries,q.account);if(m.status==="one")acc=m.item.id;else return{text:m.status==="many"?"Which account? "+m.matches.map(a=>a.name).join(", ")+".":"There's no account called \""+q.account+"\"."}}
    const list=spendIn(entries,from,to,acc);
    if(!list.length)return{text:"No spending "+label+(acc?" from "+nameOf(entries,acc):"")+"."};
    const tot=sumPoisha(list),cats=Object.entries(byCat(list)).sort((a,b)=>b[1]-a[1]);
    const L=["Spent "+fmtTk(tot)+" "+label+(acc?" from "+nameOf(entries,acc):"")+" (micro "+fmtTk(sumPoisha(list.filter(e=>e.type==="micro")))+", macro "+fmtTk(sumPoisha(list.filter(e=>e.type==="macro")))+")","By kind:"];
    cats.slice(0,6).forEach(([c,p])=>L.push("• "+c+": "+fmtTk(p)+" ("+pctOf(p,tot)+"%)"));
    if(cats.length>6){const rest=cats.slice(6).reduce((t,[,p])=>t+p,0);L.push("• Everything else: "+fmtTk(rest)+" ("+pctOf(rest,tot)+"%)")}
    const big=list.slice().sort((a,b)=>entryPoisha(b)-entryPoisha(a)).slice(0,3);
    L.push("Biggest:",...big.map(e=>"• "+candLabel({e},entries,today)));
    const often={};list.forEach(e=>{const d=low(String(e.desc||"").split(" · ")[0]);if(d){const o=often[d]||(often[d]={n:0,p:0,name:String(e.desc).split(" · ")[0]});o.n++;o.p+=entryPoisha(e)}});
    const top=Object.values(often).filter(o=>o.n>=3).sort((a,b)=>b.n-a.n||b.p-a.p)[0];
    if(top)L.push("Most often: "+top.name+", "+top.n+" times, "+fmtTk(top.p)+" in all.");
    return{text:L.join("\n"),basis:"Micro and macro expenses from "+(from==="0000-01-01"?"the start":from)+" to "+(to==="9999-12-31"?today:to)+". The kind comes from the words in each description (lunch → Food, rickshaw → Transport, rent → Rent); \"Other\" didn't match any. Project costs, loans and transfers aren't included; transfer fees count as Fees."};
  }
  if(q.query_kind==="compare"){
    const R=compareRanges(q.period||"this_month",today,q.period_from,q.period_to);
    if(!R)return{text:"Tell me which period to compare, like this month, last month or this week."};
    const sums=([f,t])=>{const s=spendIn(entries,f,t);return{spent:sumPoisha(s),earn:sumPoisha(of("earning").filter(e=>e.date>=f&&e.date<=t)),cats:byCat(s)}};
    const a=sums(R.cur),b=sums(R.prev);
    const L=[R.cur[2]+" vs "+R.prev[2]+":","Spent "+fmtTk(a.spent)+" vs "+fmtTk(b.spent)+" ("+change(a.spent,b.spent)+")",
      "Earned "+fmtTk(a.earn)+" vs "+fmtTk(b.earn)+" ("+change(a.earn,b.earn)+")","Left "+sign(a.earn-a.spent)+" vs "+sign(b.earn-b.spent)];
    const diffs=[...new Set([...Object.keys(a.cats),...Object.keys(b.cats)])].map(c=>[c,(a.cats[c]||0)-(b.cats[c]||0)]).filter(([,d])=>d).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1])).slice(0,4);
    if(diffs.length)L.push("Biggest changes:",...diffs.map(([c,d])=>"• "+c+": "+fmtTk(a.cats[c]||0)+" vs "+fmtTk(b.cats[c]||0)+" ("+(d>0?"▲ ":"▼ ")+fmtTk(Math.abs(d))+")"));
    if(R.whole){const w=sums(R.whole);L.push(R.whole[2]+": spent "+fmtTk(w.spent)+", earned "+fmtTk(w.earn)+".")}
    return{ranges:[R.cur,R.prev],text:L.join("\n"),basis:"Earnings and micro and macro expenses by entry date: "+R.cur[0]+" to "+R.cur[1]+" against "+R.prev[0]+" to "+R.prev[1]+". The kinds come from the words in each description. Loans, transfers and project costs aren't included."};
  }
  if(q.query_kind==="budget"){
    const bs=of("budget");
    if(!bs.length)return{text:"You have no budgets yet. Say \"Food e mash e 5000 budget\" to set one."};
    const L=bs.map(b=>{const s=budgetStatus(b,entries,today);
      return"• "+b.name+": "+fmtTk(s.spentP)+" of "+fmtTk(s.limitP)+" ("+s.pct+"%) · "+(s.leftP>=0?fmtTk(s.leftP)+" left"+(s.leftP>0&&s.daysLeft>0?", about "+fmtTk(Math.floor(s.leftP/s.daysLeft/100)*100)+" a day for the "+s.daysLeft+" days left":""):"over by "+fmtTk(-s.leftP))});
    return{text:monthName(today.slice(0,7))+" budgets:\n"+L.join("\n"),basis:"This month's micro and macro expenses. "+bs.map(b=>b.name+": "+budgetWhat(b.name)).join(". ")+"."};
  }
  if(q.query_kind==="upcoming"){
    const due=recurringDue(entries,today),soon=upcomingList(entries,today,30);
    if(!due.length&&!soon.length)return{text:"Nothing is due in the next 30 days: no repeats, EMIs, loan returns or card bills. Add a monthly one like \"proti mash er 1 tarikh e basa bhara 8000\"."};
    const L=[];
    if(due.length)L.push("Due now, not added yet:",...due.map(x=>"• "+shortDay(x.date)+" · "+x.rec.name+" "+fmtTk(x.amountP)+" (add or skip it on Home)"));
    if(soon.length)L.push("Next 30 days:",...soon.map(x=>"• "+shortDay(x.date)+" · "+x.label+" "+fmtTk(x.amountP)+(x.card?" · on "+x.card:"")+(x.overdue?" (overdue)":"")));
    return{text:L.join("\n"),basis:"Monthly repeats, EMI installments, loans with a return date and credit card bills with a pay-by day, up to "+addDays(today,30)+"."};
  }
  if(q.query_kind==="loans"){
    const open=t=>of(t).filter(l=>outstandingPoisha(l)>0);
    const line=l=>{const d=l.returnDate?Math.round((new Date(l.returnDate+"T00:00:00Z")-new Date(today+"T00:00:00Z"))/864e5):null;
      return"• "+l.party+": "+fmtTk(outstandingPoisha(l))+(repaidPoisha(l)?" left of "+fmtTk(entryPoisha(l)):"")+(l.returnDate?" · due "+l.returnDate+(d<0?" ("+(-d)+" days overdue)":""):"")};
    const ins=open("loanIn"),outs=open("loanOut");
    const tin=ins.reduce((s,l)=>s+outstandingPoisha(l),0),tout=outs.reduce((s,l)=>s+outstandingPoisha(l),0);
    const L=["Owed to you: "+fmtTk(tout),...outs.map(line),"You owe: "+fmtTk(tin),...ins.map(line)];
    // both ways: one number for all of it
    if(tin&&tout)L.push(tin===tout?"In all: even. You owe as much as you're owed.":"In all: "+(tin>tout?"you owe "+fmtTk(tin-tout)+" more than you're owed.":"you're owed "+fmtTk(tout-tin)+" more than you owe."));
    else if(!tin&&!tout)L.push("No open loans.");
    const text=L.join("\n");
    return{text,basis:"Open loans only, as of "+today+". Amounts are principal minus repayments; interest isn't tracked."};
  }
  if(q.query_kind==="project_profit"){
    const p=entries.find(e=>e.id===q.projectId);
    const inc=of("earning").filter(e=>e.projectId===p.id),ip=sumPoisha(inc),cp=sumPoisha(p.items||[]);
    const cats={};(p.items||[]).forEach(i=>{cats[i.cat]=(cats[i.cat]||0)+entryPoisha(i)});
    const text=[p.name+": income "+fmtTk(ip)+", costs "+fmtTk(cp)+", net "+(ip-cp<0?"−":"")+fmtTk(Math.abs(ip-cp)),
      ...Object.entries(cats).map(([c,v])=>"• "+c+": "+fmtTk(v))].join("\n");
    return{text,basis:"Income = "+inc.length+" earning entr"+(inc.length===1?"y":"ies")+" linked to this project. Costs = all "+(p.items||[]).length+" project cost items (shared costs, whoever paid). Unlinked or unpaid amounts aren't included."};
  }
  if(q.query_kind==="balances"){
    const AC=getAC(),s=AC.summarize(entries,today);
    if(!s.rows.length)return{text:"You haven't added any accounts yet. Say \"bKash account khulo, balance 5000\" and I'll add one."};
    const row=r=>"• "+r.name+": "+(r.kind==="card"?"due "+fmtTk(r.dueP)+(r.availP!=null?" · "+sign(r.availP)+" available":""):sign(r.balP)+(r.kind==="savings"&&(x=>x&&x.maturity?" · matures on "+shortDay(x.maturity)+" "+x.maturity.slice(0,4):"")(entries.find(e=>e.id===r.id))||""));
    if(q.account){
      const m=resolveAccount(entries,q.account);
      if(m.status==="none")return{text:"There's no account called \""+q.account+"\". Your accounts: "+s.rows.map(r=>r.name).join(", ")+"."};
      const pick=m.status==="one"?[m.item]:m.matches,rows=s.rows.filter(r=>pick.some(a=>a.id===r.id));
      const lines=rows.map(row);
      if(rows.length===1){
        const mv=AC.movements(rows[0].id,entries,today).slice(0,5);
        if(mv.length)lines.push("Last moves:",...mv.map(x=>"  "+shortDay(x.date)+" · "+(x.emi?(x.entry.name||"EMI")+" installment "+x.emi:x.entry.type==="transfer"?"Transfer "+nameOf(entries,x.entry.from)+" → "+nameOf(entries,x.entry.to):(x.entry.desc||x.entry.party||TYPE_LABEL[x.entry.type]))+" · "+(x.p<0?"−":"+")+fmtTk(Math.abs(x.p))));
      }
      return{text:lines.join("\n"),basis:"Balance = opening amount + money in − money out of entries linked to the account, its transfers"+(rows.some(r=>r.kind==="card")?" and EMI installments billed to the card":"")+", up to "+today+"."};
    }
    const owed=of("loanOut").reduce((t,l)=>t+outstandingPoisha(l),0),owe=of("loanIn").reduce((t,l)=>t+outstandingPoisha(l),0);
    const L=[...s.rows.map(row),"","Cash, mobile and bank: "+sign(s.spendP)];
    if(s.rows.some(r=>r.kind==="savings"))L.push("Savings: "+sign(s.savingsP));
    if(s.rows.some(r=>r.kind==="card"))L.push("Cards owed: "+fmtTk(Math.max(0,-s.cardP)));
    if(s.emiLeftP)L.push("EMIs still to pay: "+fmtTk(s.emiLeftP));
    L.push("Net worth: "+sign(s.netP));
    if(owed||owe)L.push("With loans (owed to you "+fmtTk(owed)+", you owe "+fmtTk(owe)+"): "+sign(s.netP+owed-owe));
    return{text:L.join("\n"),basis:"Each balance = its opening amount + money in − money out of entries linked to it, transfers, and EMI installments billed to cards up to "+today+". Entries without an account don't change any balance. Net worth = accounts − EMIs still to pay."};
  }
  if(q.query_kind==="emis"){
    const AC=getAC(),list=of("emi").map(e=>Object.assign({e},AC.emiStatus(e,today)));
    if(!list.length)return{text:"You have no EMIs in MoTa. Add one like \"phone EMI 2500 taka 12 mash\"."};
    const open=list.filter(x=>!x.done),left=open.reduce((t,x)=>t+x.leftP,0);
    const L=list.map(x=>"• "+(x.e.name||"EMI")+": "+fmtTk(x.monthlyP)+"/month, "+x.paid+" of "+x.months+" paid"+(x.done?" · done":" · "+fmtTk(x.leftP)+" left · next "+x.next)+(x.e.cardId?" · on "+nameOf(entries,x.e.cardId):""));
    L.push("Still to pay: "+fmtTk(left)+(open.length?", "+fmtTk(open.reduce((t,x)=>t+x.monthlyP,0))+" a month":""));
    return{text:L.join("\n"),basis:"Installments due on or before "+today+" count as paid. Interest isn't added; the amount is what you entered for each month."};
  }
  if(q.query_kind==="project_status"){
    const p=entries.find(e=>e.id===q.projectId),PJ=getPJ();
    if(p.split==="meals")return{text:PJ.messSummary(p,tkTaka),basis:"Meal rate = bazar ÷ all meals. Fixed bills are shared equally. Deposits and payments already made are counted."};
    const c=PJ.calc(p),pay=c.pctOk?PJ.settle(c.rows):[];
    const L=[p.name+": costs "+fmtTk(c.totalP)+" ("+c.count+" item"+(c.count===1?"":"s")+")",...c.rows.map(r=>"• "+r.name+": share "+fmtTk(r.shareP)+", paid "+fmtTk(r.paidP+r.sentP-r.gotP)+" → "+(r.balP===0?"even":r.balP>0?"gets back "+fmtTk(r.balP):"owes "+fmtTk(-r.balP)))];
    if(!c.pctOk)L.push("The split doesn't add up to 100%, so who pays whom can't be worked out yet.");
    else if(pay.length)L.push("To settle:",...pay.map(t=>t.from+" → "+t.to+": "+fmtTk(t.amountP)));
    else if(c.rows.length)L.push("Everyone is even.");
    return{text:L.join("\n"),basis:"Shares follow the project's split ("+(c.mode==="equal"?"equal":"percentages")+"). Payments already made are counted."};
  }
  if(q.query_kind==="list"){
    const r=periodRange(q.period||(q.target_text?"all":"this_month"),today,q.period_from,q.period_to);
    if(!r)return{text:"I need a valid start and end date for that period."};
    const[from,to,label]=r;
    const types=q.target_type&&TARGET_TYPES[q.target_type]?TARGET_TYPES[q.target_type]:["earning","micro","macro","loanIn","loanOut","transfer"];
    let acc=null;
    if(q.account){const m=resolveAccount(entries,q.account);if(m.status==="one")acc=m.item.id;else return{text:m.status==="many"?"Which account? "+m.matches.map(a=>a.name).join(", ")+".":"There's no account called \""+q.account+"\"."}}
    const txt=q.target_text?low(q.target_text):"",words=txt.split(" ").filter(x=>x.length>1);
    const hit=e=>{if(!txt)return true;const s=candText({e},entries);return s.includes(txt)||(words.length>0&&words.every(x=>s.includes(x)))};
    const list=entries.filter(e=>types.includes(e.type)&&e.date>=from&&e.date<=to&&(!acc||e.accountId===acc||e.from===acc||e.to===acc)&&hit(e)).sort(byRecent);
    if(!list.length)return{list,text:"Nothing "+(txt?"with \u201c"+q.target_text+"\u201d ":"")+label+(acc?" in "+nameOf(entries,acc):"")+"."};
    const L=list.slice(0,15).map(e=>"• "+candLabel({e,date:e.date},entries,today)+(e.type==="micro"||e.type==="macro"?"":" ("+TYPE_LABEL[e.type]+")"));
    if(list.length>15)L.push("…and "+(list.length-15)+" more.");
    const sum=t=>sumPoisha(list.filter(e=>t.includes(e.type)));
    const tot=[["Earned",["earning"]],["Spent",["micro","macro"]],["Lent",["loanOut"]],["Borrowed",["loanIn"]],["Moved",["transfer"]]].filter(([,t])=>list.some(e=>t.includes(e.type))).map(([l,t])=>l+" "+fmtTk(sum(t)));
    L.push(tot.join(" · "));
    const open=list.filter(e=>(e.type==="loanIn"||e.type==="loanOut")&&outstandingPoisha(e)>0);
    if(open.length)L.push("Still open: "+open.map(l=>(l.type==="loanOut"?"owed to you ":"you owe ")+fmtTk(outstandingPoisha(l))).join(", "));
    return{list,text:L.join("\n"),basis:list.length+" entr"+(list.length===1?"y":"ies")+" by date, "+(from==="0000-01-01"?"all dates":from+" to "+to+" ("+label+")")+(txt?", with \u201c"+q.target_text+"\u201d in the description, person or account":"")+(acc?", in "+nameOf(entries,acc):"")+"."};
  }
  const r=periodRange(q.period||"this_month",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  const[from,to,label]=r,inR=e=>e.date>=from&&e.date<=to;
  const ep=sumPoisha(of("earning").filter(inR)),mi=sumPoisha(of("micro").filter(inR)),ma=sumPoisha(of("macro").filter(inR));
  const lp=loansOn(ctx)?loanFlow(ctx.allEntries||entries,d=>d>=from&&d<=to).netP:0,left=ep-mi-ma+lp;
  const text=(q.query_kind==="money_left"?"Money left "+label+": "+(left<0?"−":"")+fmtTk(Math.abs(left))+"\n":"")+
    "Earned "+fmtTk(ep)+" · Spent "+fmtTk(mi+ma)+" (micro "+fmtTk(mi)+", macro "+fmtTk(ma)+")"+(lp?" · Loans "+pmTk(lp):"")+(q.query_kind==="money_left"?"":"\nLeft: "+(left<0?"−":"")+fmtTk(Math.abs(left)));
  return{text,basis:"Cash-flow totals by entry date, "+from+" to "+to+" ("+label+"). "+(loansOn(ctx)
    ?"Earnings minus micro and macro expenses, plus loans you took and money paid back to you, minus loans you gave and money you paid back (Count loans in Left is on). Project costs aren't included."
    :"Earnings minus micro and macro expenses. Loans and project costs aren't included.")};
}

return{oddSpend,runOut,opSteps,MAX_POISHA,toPoisha,entryPoisha,sumPoisha,parseExprPoisha,fmtTk,normDigits,normNumbers,dateIn,localAnswer,intoList,amountMentioned,validISO,addDays,localToday,resolveDate,
  ACTIONS,FIELDS,INTENT_JSON_SCHEMA,validateIntent,mergeIntent,matchByName,outstandingPoisha,repaidPoisha,projectCats,
  plan,lineOf,ACTION_WORD,isEntryAction,pairsIn,phonKey,soundsLike,validateDraft,describeDraft,doneText,newOperationId,draftToOp,commitOp,OpError,periodRange,runQuery,TYPE_LABEL,KIND_NAME,guessKind,resolveAccount,
  blankIntent,latinName,smsOpId,fromSms,smsFollowUp,ITEM_FIELDS,ITEM_ACTIONS,hashId,spendCat,budgetName,budgetHits,budgetStatus,budgetWhat,goalStatus,
  recurringDue,recurringNext,recurringDraft,upcomingList,occId,skipOp,ordinal,monthName,itemSig,knownCat,myKinds,kindName,kindIn,recall,consensus,weekInsight,SPEND_CATS,
  needsTasks,needsTuition,shortDay,PAGES,QUERY_KINDS,mainOnly,apartOf,monthTotals,loanFlow,ABILITIES,isAppQuestion,asksHow:t=>APP_ASK.test(String(t||"").normalize("NFC").toLowerCase()),salaryOffer,isSalary,SALE,BOUGHT,saleClause};
});
