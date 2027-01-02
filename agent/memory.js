/* MoTa Agent mode's memory: short facts the user asked the agent to remember. Three kinds: a nickname with its usual entry
   ("mama = tea, 20, Cash"), a regular habit, and a plan. This file reads the words; agent/memory-ui.js asks, saves and lists.
   Nothing here calls a model. A fact only ever comes from the user's own message, never from an entry's text, and it's saved
   only after the user says yes. Each is a small document of its own, numbered 1 to 50 (firestore.rules checks it again). */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./core.js"));else root.MoTaMemory=factory(root.MoTaAgent)})(this,function(A){
"use strict";
const MAX=50,KINDS=["nick","habit","plan"],LIMIT={nick:40,what:80,text:200};
const nfc=s=>String(s==null?"":s).normalize("NFC"),tidy=s=>nfc(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g," ").replace(/\s+/g," ").trim();
const rx=(s,f)=>new RegExp(s.normalize("NFC"),f||"iu"),B="(?<![\\p{L}\\p{M}\\p{N}])",E="(?![\\p{L}\\p{M}\\p{N}])";
const words=s=>nfc(A.normDigits(nfc(s))).toLowerCase().split(/[^\p{L}\p{M}\p{N}.]+/u).map(w=>w.replace(/^\.+|\.+$/g,"")).filter(Boolean);
// the same word in either script: "mama" and "মামা"
const key=w=>/[\u0980-\u09FF]/.test(w)&&!/\d/.test(w)?A.latinName(w)||w:w,keys=s=>words(s).map(key);

/* ---------- what a message asks: remember, forget, or show the list ---------- */
const KEEP="(?:mone\\s+(?:rekho|rakho|rakhio|rekhio|raikho|rakhba|rakhben|rekhen|rakhen|raikhen|rakhun|rakh|rekhe\\s+(?:dio|diyo|den|din|dao|diben))|মনে\\s+(?:রেখো|রাখো|রাখিও|রেখে?ন|রাইখো|রাইখেন|রাখবা|রাখবে|রাখবেন|রাখেন|রাখুন|রাখ|রেখে\\s+(?:দাও|দিও|দিয়ো|দিন|দেন|দিবেন)))";
const DROP="(?:bhul[ae]?e?\\s+(?:jao|jaw|zao|jan|zan|jaio|jeo|jaiyo|jaben)|ভুলে\\s+(?:যাও|যান|যেও|যেয়ো|যাইও|যাইয়ো|যাবেন))";
const SOFT="(?:(?:please|plz|pls|ektu|accha|ok|eta|eita|এটা|এইটা|একটু|প্লিজ|আচ্ছা)[\\s,:]+)*";
const K1=rx("^"+SOFT+"(?:"+KEEP+E+"|remember"+E+"(?!\\s+(?:when|what|how|who|where|why|me)"+E+"))[\\s,:।.-]*(?:(?:je|যে|that)"+E+"[\\s,:-]*)?(.*)$","isu"),
  K2=rx("^(.+?)[\\s,;:।.-]+(?:"+SOFT+KEEP+"|(?<=[,;।.]\\s*)remember(?:\\s+(?:this|it))?)[\\s।.!]*$","isu"),KEEP_ANY=rx(B+KEEP+E);
const F1=rx("^"+SOFT+"(?:"+DROP+E+"|forget"+E+"(?:\\s+about"+E+")?)[\\s,:।.-]*(.*)$","isu"),F2=rx("^(.+?)[\\s,;:।.-]+"+DROP+"[\\s।.!]*$","isu");
const SHOW=rx("(?:(?:ki\\s+ki|ki|কী\\s+কী|কি\\s+কি|কী|কি|ja\\s+ja|যা\\s+যা)\\s+(?:mone\\s+(?:rekhecho|rekhechen|rekhso|rakhso|rakhsen|rekhsen|rekhco|ache|ase)|মনে\\s+(?:রেখেছ|রেখেছো|রেখেছেন|রাখছ|রাখছো|রাখছেন|আছে))|what\\s+(?:do|did|have)\\s+you\\s+remember(?:ed)?)");
const NOT=rx("^(?:na|nah|না|নাহ)"+E);
/* -> {do:"save"|"forget", rest} | {do:"list"} | {do:"mixed"} | null. mixed: something to remember inside a longer message */
function read(text){
  const t=tidy(text);if(!t||t.length>600)return null;
  if(SHOW.test(t))return{do:"list"};
  let m=F1.exec(t)||F2.exec(t);if(m)return{do:"forget",rest:m[1].trim()};
  if(/[?？]\s*$/.test(t))return null;
  if(m=K1.exec(t))return NOT.test(m[1])?null:{do:"save",rest:m[1].trim()};
  if(m=K2.exec(t))return{do:"save",rest:m[1].trim()};
  return KEEP_ANY.test(t)?{do:"mixed"}:null;
}

/* ---------- the words after "mone rekho" -> a fact ---------- */
const SPLIT=rx("^\\s*[\"'“”‘’]*([^=:]{1,60}?)[\"'“”‘’]*\\s*(?:=|:|\\s(?:mane|manei|means|mean|stands\\s+for|bolte|bolle|bollei|likhle|likhlei|মানে|মানেই|বলতে|বললে|বললেই|লিখলে|লিখলেই)\\s)\\s*(.+)$","isu");
const TAIL=rx("[\\s,]+(?:bujhba|bujhbe|bujhben|bujhio|bujhe\\s+nio|dhorba|dhorbe|dhorben|dhorio|dhore\\s+nio|hobe|বুঝবা|বুঝবে|বুঝবেন|বুঝে\\s+নিও|ধরবা|ধরবে|ধরবেন|ধরে\\s+নিও)[\\s।.!]*$");
const TAKA="(?:taka|tk|bdt|টাকা)",AMT=rx("(?:৳|"+B+"(?:tk\\.?|bdt)\\s?)?\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(?:"+TAKA+"(?:r|র)?"+E+")?","giu");
const GLUE=["theke","thke","e","te","er","r","diye","dia","ar","and","from","in","by","taka","tk","থেকে","এ","তে","এর","র","দিয়ে","আর","ও","টাকা"].map(nfc);
const ACC_WORD=rx("(?:cash|bkash|bikash|nagad|rocket|upay|bank|card|ক্যাশ|বিকাশ|নগদ|রকেট|ব্যাংক|কার্ড)");
const EARN=rx(B+"(?:salary|income|earning|earnings|freelance|beton\\s+(?:pai|pabo|pelam)|আয়|ইনকাম|বেতন\\s+(?:পাই|পাবো|পেলাম))"+E);
// "ami December e bike kinbo": something still to come. Without one of these it's a habit; the card lets the user change it
const PLAN=rx(B+"(?:korbo|kinbo|jabo|zabo|dibo|debo|nibo|nebo|rakhbo|jomabo|bachabo|khulbo|banabo|chharbo|charbo|hobo|shodh\\s+korbo|jomate|kinte|plan|planning|goal|target|going\\s+to|want\\s+to|will|next\\s+(?:month|year|week)|"
  +"করব|করবো|কিনব|কিনবো|যাব|যাবো|দেব|দেবো|দিব|দিবো|নেব|নেবো|নিব|নিবো|রাখব|রাখবো|জমাব|জমাবো|বাঁচাব|বাঁচাবো|খুলব|খুলবো|বানাব|বানাবো|ছাড়ব|ছাড়বো|জমাতে|কিনতে|প্ল্যান|পরিকল্পনা|লক্ষ্য)"+E);
// these would go to Google with a message that needs them, so they're never kept
const SECRET=rx(B+"(?:pin|pincode|password|passcode|otp|cvv|cvc|পিন|পাসওয়ার্ড|ওটিপি)"+E),LONG_NO=/(?:\d[ -]?){12,}/;
const secret=s=>SECRET.test(nfc(s))||LONG_NO.test(A.normDigits(nfc(s)));
/* -> {fact, lost?} or {error}. lost: an account it names that MoTa doesn't have */
function parse(rest,entries){
  const t=tidy(rest).replace(/[\s।.!,;:]+$/u,"");
  if(t.length<3)return{error:"empty"};if(secret(t))return{error:"secret"};
  const m=SPLIT.exec(t),name=m&&tidy(m[1]).replace(/^[\s,.-]+|[\s,.-]+$/g,"");
  if(m&&name&&words(name).length<=3&&name.length<=LIMIT.nick&&!/\d/.test(A.normDigits(name))){
    const r=nick(name,m[2],entries);if(r)return r;
  }
  if(t.length>LIMIT.text)return{error:"long"};
  return{fact:{kind:PLAN.test(t)?"plan":"habit",text:t}};
}
function nick(name,said,entries){
  let v=A.normNumbers(tidy(said).replace(TAIL,"")),nums=[];
  v=v.replace(AMT,(all,n)=>{nums.push(n);return" , "});
  if(nums.length>1)return{error:"amounts"};
  const f={kind:"nick",nick:name,what:""},p=nums.length?A.toPoisha(+nums[0].replace(/,/g,"")):0;
  if(nums.length){if(!(p>0&&p<A.MAX_POISHA))return{error:"amounts"};f.amount=p/100}
  // the account: one of the user's own, by its name, or by its kind ("cash") when there's only one of that kind
  const acc=(entries||[]).filter(e=>e&&e.type==="account"&&e.name).sort((a,b)=>b.name.length-a.name.length);let lost="";
  const parts=v.split(/[,;]+/).map(tidy).filter(Boolean),out=[];
  for(const x of parts){
    let w=x,hit=null;
    if(!f.account)for(const a of acc){const re=rx(B+a.name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+E);if(re.test(nfc(w))){hit=a;w=nfc(w).replace(re," ");break}}
    if(!hit&&!f.account){const k=ACC_WORD.exec(nfc(w));if(k&&rx(B+ACC_WORD.source+E).test(nfc(w))){const r=A.resolveAccount(entries||[],k[0]);if(r.status==="one")hit=r.item;else lost=k[0];w=nfc(w).replace(k[0]," ")}}
    if(hit)f.account=hit.id;
    let l=w.split(/\s+/).filter(Boolean);
    while(l.length&&GLUE.includes(l[l.length-1].toLowerCase()))l.pop();if(w!==x)while(l.length&&GLUE.includes(l[0].toLowerCase()))l.shift();
    if(l.length)out.push(l.join(" "));
  }
  f.what=out.join(", ").slice(0,LIMIT.what).trim()||name;
  if(!nums.length&&!f.account&&!out.length)return null;
  if(EARN.test(f.what))f.earn=true;
  return Object.assign({fact:f},lost&&!f.account?{lost}:{});
}
// the same checks the database makes
function valid(f){
  const s=(v,a,b)=>typeof v==="string"&&v.length>=a&&v.length<=b&&v===v.trim();
  if(!f||typeof f!=="object"||!KINDS.includes(f.kind))return false;
  if(f.kind!=="nick")return s(f.text,3,LIMIT.text)&&!secret(f.text);
  return s(f.nick,1,LIMIT.nick)&&words(f.nick).length>0&&s(f.what,1,LIMIT.what)&&(f.amount==null||typeof f.amount==="number"&&f.amount>0&&f.amount<1e11)&&(f.account==null||typeof f.account==="string"&&f.account.length>0&&f.account.length<=128)
    &&(f.earn==null||f.earn===true)&&!secret(f.nick+" "+f.what);
}
// only the fields a fact may have, as they're written to the database
function pack(f,now){
  const o={kind:f.kind};
  if(f.kind==="nick"){o.nick=f.nick;o.what=f.what;if(f.amount!=null)o.amount=f.amount;if(f.account)o.account=f.account;if(f.earn)o.earn=true}else o.text=f.text;
  o.at=Number.isInteger(f.at)?f.at:now;return o;
}
const acctName=(f,entries)=>{const a=f.account&&(entries||[]).find(e=>e.id===f.account&&e.type==="account");return a?a.name:""};
const say=(f,entries,tk)=>f.kind==="nick"?f.nick+" = "+[f.what,f.amount!=null?tk(f.amount):"",acctName(f,entries)].filter(Boolean).join(", "):f.text;
// as the user reads it, and as the model does
const line=(f,entries)=>say(f,entries,v=>A.fmtTk(A.toPoisha(v)));
const forModel=(f,entries)=>f.kind==="nick"?JSON.stringify(f.nick)+" = "+say(Object.assign({},f,{nick:""}),entries,v=>v+" taka").slice(3)+(f.earn?" (money received)":""):(f.kind==="plan"?"Plan: ":"Habit: ")+f.text;

/* ---------- which facts a message needs ---------- */
const sameKeys=(a,b)=>a.length===b.length&&a.every((w,i)=>w===b[i]);
// "mama ke 500 dilam" is about a person, not the nickname
const PERSON=["ke","k","re","theke","kache","kach","er","r","কে","রে","থেকে","কাছে","কাছ","এর"].map(nfc);
function nickIn(text,f){
  const w=words(text),t=w.map(key),n=keys(f.nick);if(!n.length)return false;
  for(let i=0;i+n.length<=t.length;i++)if(sameKeys(t.slice(i,i+n.length),n)&&!PERSON.includes(w[i+n.length]))return true;
  return false;
}
// words that say nothing about which fact is meant
const COMMON=new Set("amar ami amr tumi apni this that with from have what when much many money taka koto koita kobe kono keno kivabe kemon protidin protimash every month week year mash mashe din dine ajke kalke gotokal khoroch spent spend korbo korsi korlam dilam nilam hobe hoise holo ache jabe lage lagbe jonno theke moddhe sathe shathe আমার আমি এই মাসে কত টাকা খরচ কেন কবে কিভাবে কীভাবে প্রতিদিন প্রতি আজকে গতকাল হবে আছে লাগে জন্য থেকে করব করবো করি দিলাম".normalize("NFC").split(" "));
const ADVICE=rx(B+"(?:plan|plans|save|saving|savings|advice|afford|budget|goal|goals|jomabo|jomate|bachabo|bachate|komabo|komate|parbo|porikolpona|প্ল্যান|পরিকল্পনা|জমাব|জমাবো|জমাতে|বাঁচাব|বাঁচাবো|বাঁচাতে|কমাব|কমাবো|কমাতে|পারব|পারবো|বাজেট|লক্ষ্য)"+E);
const near=(a,b)=>a===b||a.length>=4&&b.length>=4&&(a.startsWith(b)||b.startsWith(a));
/* the facts to send with a message, at most 5. A nickname: when the message uses it. Habits and plans only when Agent mode looks things
   up (look): when they share a word with the message, and plans also when it asks about saving, affording or planning */
function need(text,facts,look){
  const nicks=(facts||[]).filter(f=>f.kind==="nick"&&nickIn(text,f));if(!look)return nicks.slice(0,5);
  const t=words(text).filter(w=>w.length>=3&&!COMMON.has(w)&&!/^[\d.]+$/.test(w)).map(key),ask=ADVICE.test(nfc(text));
  const rest=(facts||[]).filter(f=>f.kind!=="nick").map(f=>({f,n:words(f.text).filter(w=>w.length>=3&&!COMMON.has(w)).map(key).filter(w=>t.some(x=>near(x,w))).length+(ask&&f.kind==="plan"?.5:0)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).map(x=>x.f);
  return nicks.concat(rest).slice(0,5);
}
/* the message is only a nickname, with at most an amount ("mama", "mama 30", "aj mama") -> {fact, p} (p: the amount said, or null) */
const TODAY=["aj","ajke","ajk","today","আজ","আজকে"].map(nfc),CUR=["taka","tk","bdt","টাকা"].map(nfc);
function alone(text,facts){
  const w=words(A.normNumbers(nfc(text)).replace(/৳/g," ")).filter(x=>!CUR.includes(x)),num=w.filter(x=>/^\d+(?:\.\d{1,2})?$/.test(x)),t=w.filter(x=>!num.includes(x));
  if(num.length>1||!t.length||/[?？]/.test(text))return null;
  for(const l of[t,t.filter(x=>!TODAY.includes(x))]){const k=l.map(key),f=k.length&&(facts||[]).find(x=>x.kind==="nick"&&sameKeys(keys(x.nick),k));if(f)return{fact:f,p:num.length?A.toPoisha(+num[0]):null}}
  return null;
}
// that message as an ordinary entry, for the usual preview
function entryOf({fact:f,p},entries,today){
  const acc=acctName(f,entries),amount=p!=null?p/100:f.amount!=null?f.amount:null;
  return{intent:A.blankIntent({action:f.earn?"add_earning":"add_expense",amount,description:f.what,account:acc||null,expense_kind:f.earn?null:usualKind(f,entries),date:today}),
    extras:Object.assign({confirmedDates:[today]},acc?{accountId:f.account}:{},marks([f]))};
}
// micro, unless the same thing has been macro before
const usualKind=(f,entries)=>A.consensus(A.recall(entries||[],f.what,["micro","macro"]),e=>e.type)||"micro";
// what plan() may take as said (seen), and what the preview marks as from memory (mem)
function marks(facts){const l=(facts||[]).filter(f=>f.kind==="nick"&&f.amount!=null).map(f=>({nick:f.nick,p:A.toPoisha(f.amount)}));return l.length?{seen:l.map(x=>x.p),mem:l}:{}}

/* ---------- forgetting ---------- */
const ABOUT=rx("(?:^(?:amar|ei|oi|je|about|the|my|আমার|ওই|এই|যে)\\s+)|(?:(?:\\s+(?:er|r|ke|এর|কে))?\\s+(?:kotha|kothata|ta|টা|কথা|কথাটা|nickname|fact)|\\s+(?:ke|er|r|কে|এর))$","giu");
const BARE=rx("^(?:|eta|ota|oita|eita|it|this|that|sob|shob|all|everything|sobkichu|sob\\s+kichu|এটা|ওটা|এইটা|ওইটা|সব|সবকিছু|সব\\s+কিছু)$");
/* -> {bare:true} (nothing named) or {hits:[facts]}: the nickname itself, otherwise the facts with all of those words in them */
function find(rest,facts){
  const t=tidy(rest).replace(/["'“”‘’]/g,"").replace(ABOUT," ").trim();if(BARE.test(t))return{bare:true};
  const k=keys(t),n=(facts||[]).filter(f=>f.kind==="nick"&&sameKeys(keys(f.nick),k));if(n.length)return{hits:n,what:t};
  const all=k.filter(w=>w.length>1);return{what:t,hits:all.length?(facts||[]).filter(f=>{const h=keys(f.kind==="nick"?f.nick+" "+f.what:f.text);return all.every(w=>h.some(x=>near(x,w)))}):[]};
}

/* ---------- offering to remember ----------
   The same short message, the same amount, twice in the chat that's on the screen: "mama" that had to be explained both times */
function offer(text,draft,action,earlier,facts,no){
  // "aj gari" is about "gari"; one with another day in it isn't a word of its own
  const bare=s=>tidy(s).replace(/[।.!,]+$/u,"").split(" ").filter(x=>!TODAY.includes(x.toLowerCase())).join(" "),t=bare(text),w=words(t);
  if(w.some(x=>["kal","gotokal","gotokalke","porshu","yesterday","কাল","গতকাল","পরশু"].includes(x.toLowerCase())))return null;
  if(!["add_expense","add_earning"].includes(action)||!draft||!["micro","macro","earning"].includes(draft.type)||!(draft.amount>0))return null;
  if(!w.length||w.length>3||t.length>LIMIT.nick||/\d/.test(A.normDigits(A.normNumbers(t)))||yes(t)!=null)return null;
  const k=keys(t);if((no||[]).includes(k.join(" "))||(facts||[]).some(f=>f.kind==="nick"&&sameKeys(keys(f.nick),k)))return null;
  if(!(earlier||[]).some(m=>m.got===draft.amount&&sameKeys(keys(bare(m.text)),k)))return null;
  const f={kind:"nick",nick:t,what:tidy(draft.desc).slice(0,LIMIT.what).trim()||t,amount:draft.amount/100};
  if(draft.accountId)f.account=draft.accountId;if(draft.type==="earning")f.earn=true;
  return valid(f)?f:null;
}
/* the model's remember_fact (agent/mode.js): a habit or plan is a piece of the user's own message, word for word, and every part of a
   nickname is in it. Anything else, like words out of an entry, is refused */
function fromModel(a,texts,entries){
  const flat=s=>words(s).map(key).join(" "),all=texts.map(t=>" "+flat(A.normNumbers(nfc(t)))+" "),said=s=>{const k=flat(A.normNumbers(nfc(s)));return!!k&&all.some(t=>t.includes(" "+k+" "))};
  if(a.kind==="nickname"){
    const n=tidy(a.nickname),what=tidy(a.what),p=typeof a.amount==="number"&&isFinite(a.amount)&&a.amount>0?A.toPoisha(a.amount):0;
    if(!n||!what||!said(n)||!said(what)||p&&!A.amountMentioned(p,texts.slice()))return{error:"own"};
    const r=a.account&&said(a.account)?A.resolveAccount(entries,tidy(a.account)):null,f={kind:"nick",nick:n,what};if(p)f.amount=p/100;if(r&&r.status==="one")f.account=r.item.id;
    return valid(f)?{fact:f}:{error:"own"};
  }
  const t=tidy(a.words);if(!t||!said(t))return{error:"own"};const f={kind:a.kind==="plan"?"plan":"habit",text:t};return valid(f)?{fact:f}:{error:"own"};
}
const same=(a,b)=>a.kind==="nick"?b.kind==="nick"&&sameKeys(keys(a.nick),keys(b.nick)):b.kind!=="nick"&&sameKeys(keys(a.text),keys(b.text));
const freeSlots=facts=>{const has=new Set((facts||[]).map(f=>String(f.id)));return Array.from({length:MAX},(_,i)=>String(i+1)).filter(i=>!has.has(i))};
// "ha", "na": a typed answer to "Should I remember this?" -> true, false or null
const YES=rx("^(?:ha|haa|hae|hya|hyan|hmm?|ji|jee|yes|yep|y|ok|okay|okey|thik\\s+ache|thik\\s+ase|accha|acha|rakho|mone\\s+rakho|save|save\\s+koro|sure|হ্যাঁ|হ্যা|হা|হুম|জি|জ্বি|ঠিক\\s+আছে|আচ্ছা|রাখো|মনে\\s+রাখো|সেভ)$"),NO=rx("^(?:na|nah|no|nope|n|lagbe\\s+na|dorkar\\s+nai|thak|bad\\s+dao|cancel|না|নাহ|লাগবে\\s+না|দরকার\\s+নাই|দরকার\\s+নেই|থাক|বাদ\\s+দাও)$");
function yes(text){const t=tidy(text).replace(/[।.!,]+$/u,"");return YES.test(t)?true:NO.test(t)?false:null}
/* a backup's facts -> what restoring adds: only whole facts that aren't there yet, as many as there's room for */
function planRestore(now,file,accounts){
  const add=[];let skipped=0,full=0;const slots=freeSlots(now);
  for(const x of Array.isArray(file)?file:[]){
    const f=x&&typeof x==="object"&&KINDS.includes(x.kind)?pack(x,0):null;if(!f||!valid(f)){skipped++;continue}
    if(f.account&&accounts&&!accounts.has(f.account))delete f.account;
    if((now||[]).concat(add).some(y=>same(f,y)))continue;
    if(add.length>=slots.length){full++;continue}add.push(Object.assign({id:slots[add.length]},f));
  }
  return{add,skipped,full};
}
return{MAX,KINDS,LIMIT,read,parse,valid,pack,line,forModel,need,nickIn,alone,entryOf,marks,find,offer,fromModel,same,freeSlots,yes,secret,planRestore,keys};
});
