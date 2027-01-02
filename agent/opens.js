/* MoTa agent: what to do with a message the agent can't carry out by itself. It never ends at "I can't do that" for something MoTa
   can do: the feature the message is about is worked out here, on the phone, and that feature's own form opens with what was understood
   filled in, or its page when it has no form. The user checks it and taps Save, so nothing is saved from here.
     find(text, intent, ctx) -> {feat, go, id, pre, n, filled, hint} or {feat, off: "on" or "gone"} or null
   go is what opens ("shop:new", "tuition:edit"); pre is what's filled in; filled, the same in words. ctx: {entries, today, on(feature),
   has(feature), rooms: [{id, name, type}]}. Without a feature: near(text), the nearest thing MoTa does have.
   Loaded by the app with the first message. Nothing here goes to the AI. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./core.js"));else root.MoTaOpens=factory(root.MoTaAgent)})(this,function(A){
"use strict";
const nfc=s=>String(s==null?"":s).normalize("NFC"),L="[\\p{L}\\p{M}\\d]";
// whole words in English letters, and beginnings of words in Bangla (ব্যবসা, ব্যবসার, ব্যবসায়)
const rx=(en,bn)=>new RegExp([en&&"(?<!"+L+")(?:"+en+")(?!"+L+")",bn&&"(?<!"+L+")(?:"+nfc(bn)+")"].filter(Boolean).join("|"),"u");
const ASK=rx("koto|koy(?:ta|ti|jon)|koita|kar|kobe|kon(?:ta|ti)?|keno|kemon|kothay|what|which|who|whose|when|where|how|did|do i|does|is|are|much|many|dekhao|dekhi|show|list|hisab|report|lav|labh|profit|loss","(?:কত|কতটা|কতগুলো|কয়|কয়টা|কয়টি|কয়জন|কার|কাকে|কবে|কোন|কোনটা|কোনটি|কেন|কেমন|কোথায়|কী|কি|কে)(?![\\p{L}\\p{M}])|দেখাও|দেখি|হিসাব|রিপোর্ট|লাভ|লোকসান|লস"),
  FUTURE=rx("kor(?:te|a)\\s+(?:hobe|lagbe)|dite\\s+hobe|kor(?:bo|ba|be)|mone\\s+koriye|remind|task","করতে হবে|দিতে হবে|করব|মনে করিয়ে|টাস্ক"),
  DEL=rx("delete|remove|bad\\s+(?:dao|dio|diye)|much(?:e|o)|cancel|batil|soraw?o","ডিলিট|মুছ|বাদ দা|বাদ দি|বাতিল|সরাও|ক্যান্সেল"),
  NEW=rx("new|notun|add|jog|likho|likhe|rakho","নতুন|যোগ|অ্যাড|এড|লিখ|রাখো"),
  CHANGE=rx("change|koro|kor(?:e)?\\s+dao|korba|hobe|bar(?:h)?(?:ao|iye|lo|aisi)|komao|komiye|thik|vul|bhul|update|edit|make|set|badlao|bodlao|from\\s+now","করো|কর |করে দাও|হবে|বাড়|কমা|কমি|ঠিক|ভুল|বদল|চেঞ্জ"),
  GOT=rx("pelam|paisi|paisee|peye(?:chi|si|gesi)|pailam|dise|diye(?:che|se|chen)|dilo|diche|ferot|received?|got|paid|ashlo|ashse|esheche","পেলাম|পাইছি|পাইসি|পেয়ে|দিয়ে|দিছে|দিসে|দিলো|দিল|ফেরত|এসেছে|আসছে|আসলো"),
  BIZ=rx("(?:online\\s+)?business(?:e|er|'s)?|b[ey]+a?bsh?a(?:r|y|te)?|babsh?a(?:r|y)?|customer(?:er|ra|s)?|kastomar(?:er)?|fb\\s+ads?|boost(?:ing)?","ব্যবসা|বিজনেস|অনলাইন ব্যবসা|কাস্টমার|বুস্ট"),
  COURIER=rx("courier(?:er)?|kuriar(?:er)?|cod","কুরিয়ার"),PARTNER=rx("partners?(?:er|ra|der)?","পার্টনার"),
  CLAIM=rx("claims?(?:er|ta|gula)?|reimburse(?:ment|d)?","ক্লেইম|ক্লেম"),OFFICE=rx("office(?:er|e|r)?|ofis(?:er)?|company(?:r|er)?","অফিস|কোম্পানি"),BACK=rx("dibe|diben|ferot|dey|pay(?:s)?\\s+(?:it|me)?\\s*back|will\\s+pay|pabo|owes?\\s+me|bill\\s+korbo","দিবে|দেবে|দেবেন|ফেরত|পাব"),OWN=rx("dibe\\s+na|debe\\s+na|diben\\s+na|nijer|amar\\s+(?:nijer\\s+)?khoroch|own\\s+cost|won'?t\\s+pay","দিবে না|দেবে না|দেবেন না|নিজের"),
  TUITION=rx("tuition(?:er|e|i)?|students?(?:er|ke)?|chhatro|chatro|chhatri|chatri|poraite|porai|porai?si(?:lam)?|poralam|porailam|poraw?i|taught","টিউশন|স্টুডেন্ট|ছাত্র|পড়াই"),STUDENT=rx("students?|chhatro|chatro|chhatri|chatri|tuition","স্টুডেন্ট|ছাত্র|টিউশন"),FEE=rx("fees?|beton|betan|vetan","ফি|বেতন"),
  STOP=rx("(?:ar|r)\\s+(?:porai|porabo|poraitesi|poracchi)\\s*na|porano\\s+(?:bondho|sesh|shesh|chere)|porabo\\s+na\\s+ar|stop(?:ped)?\\s+teaching|(?:don't|no\\s+longer|not)\\s+teach\\S*(?:\\s+\\S+)*\\s+any\\s*more|no\\s+longer\\s+teach|tuition\\s+(?:chere|sesh|shesh|bondho)","আর পড়াই না|আর পড়াবো না|আর পড়াব না|পড়ানো (?:বন্ধ|শেষ|ছেড়ে)"),
  NOFEE=rx("(?:fee|beton|betan)\\s*(?:\\S+\\s+){0,3}(?:lagbe\\s+na|nibo\\s+na|maf|off|nai)|no\\s+(?:\\S+\\s+)?fee","বেতন (?:\\S+ ){0,3}(?:লাগবে না|নিব না|নেব না|মাফ|নাই)"),
  PLAN=rx("class\\s*(?:er)?\\s*(?:routine|schedule|time\\s*table)|tuition\\s*(?:er)?\\s*(?:routine|schedule)|routine|schedule","রুটিন|শিডিউল|ক্লাসের সময়"),HOME=rx("basa(?:r|y|ta|ta?r)?|basha(?:r|y)?|bari(?:r|te)?|address(?:es)?|thikana|homes?|lives?","বাসা|বাড়ি|ঠিকানা"),
  LIVE=rx("live\\s*rooms?(?:er|e)?|room\\s*code|(?:bondhu|friend)\\w*\\s+(?:\\S+\\s+){0,3}invite|invite\\s+(?:\\S+\\s+){0,2}(?:friends?|bondhu\\w*)|join\\s+(?:a\\s+|the\\s+)?room|room\\s*(?:e)?\\s+join","লাইভ রুম|রুম কোড|রুমে জয়েন|(?:বন্ধু\\S* (?:\\S+ )?ইনভাইট)"),WORK=rx("work\\s*rooms?(?:er|e)?|office(?:er)?\\s+(?:job|kaj)\\s*(?:er)?\\s*room|job\\s*room|job\\s+er\\s+advance|boss\\s*(?:er|r)?\\s*(?:kache|theke)?\\s*advance","ওয়ার্ক রুম|কাজের রুম|কাজের অগ্রিম|বসের (?:কাছে |কাছ থেকে )?অগ্রিম"),
  LMESS=rx("live\\s*mess(?:er|e)?|online\\s+mess|mess(?:er|e)?\\s+(?:\\S+\\s+){0,2}(?:invite|nijer\\s+phone)","লাইভ মেস|মেসে (?:\\S+ )?ইনভাইট"),
  LIMIT=rx("limit|bill\\s*(?:er)?\\s*(?:date|day|tarikh|din)|due\\s*(?:date|day)|maturity|mature","লিমিট|বিলের (?:তারিখ|দিন)|মেয়াদ|ম্যাচুরিটি"),
  CAME=/pelam|paisi|peye|received|\bgot\b|dise|diyeche|dilo|paid|পেলাম|পাইছি|পেয়ে|দিছে|দিয়েছে|দিসে|দিলো/u,MEAL=rx("meals?(?:er)?","মিল(?:ের|টা)?(?![\\p{L}\\p{M}])"),
  PAYBACK=rx("ferot(?:er)?|repay(?:ment)?s?|paid\\s+back|payment","ফেরত|শোধ|পেমেন্ট"),DEPOSIT=rx("deposits?|joma(?:no)?|rakha|rakhsi(?:lam)?|put\\s+aside","জমা|রাখা|রেখেছি"),PEOPLE=rx("manush|member|people|person|percent(?:age)?|share|vag","মানুষ|মেম্বার|সদস্য|পারসেন্ট|শতাংশ|ভাগ");
// what the user sells, buys or pays for is what's left when these are taken out
const FILL=new Set(nfc(`chilo silo was ছিল ছিলো ছিলাম aj ajke ajker gotokal kal kalke porshu goto today yesterday the a an to for of my i me it was is on in at with from and by ar er r e te ta ti ke ami amar amake ekta ekti ek ekjon taka takar takay takai tk bdt only
  korlam korsi korechi korchi korci kore koro dao dio hoise hoyeche holo hoilo hoy hobe dilam dise diyeche dibe diben debe nilam pelam paisi peyechi gelo gese lagse laglo khoroch khoroz cost spent paid pay bought kinlam kinsi kinechi likho likhe rakho add new notun entry
  sale sales sold sell selling bikri bikry bikroy bechlam bechsi bechechi business er online babsa bebsa bebshar bebsar babsar babsay bebsay customer customerer kastomar office officer offices ofis claim claims reimburse reimbursed back will ferot they company jonno jonne jonyo theke kache bole namer naam name nam number dam price tuition kothay likhbo likhi likhte kivabe kena buying delivery charge courier
  আজ আজকে আজকের গতকাল কাল কালকে পরশু আমি আমার আমাকে টিউশন টিউশনি টিউশনির কোথায় লিখব লিখবো কীভাবে কিভাবে একটা একটি এক একজন টাকা টাকার টাকায় করলাম করছি করেছি করসি করে করো দাও দিও হলো হইছে হয়েছে হবে দিলাম দিছে দিসে দিয়েছে দিবে দেবে দেবেন নিলাম পেলাম পাইছি পেয়েছি গেলো গেল লাগলো লাগছে খরচ কিনলাম কিনছি কিনেছি লিখো লিখে রাখো যোগ অ্যাড নতুন এন্ট্রি
  বিক্রি বিক্রয় বেচলাম বেচছি বেচেছি ব্যবসা ব্যবসার ব্যবসায় ব্যবসায়ে বিজনেস বিজনেসের অনলাইন কাস্টমার কাস্টমারকে কাস্টমারের অফিস অফিসের অফিসে ক্লেইম ফেরত কোম্পানি জন্য জন্যে থেকে কাছে নামে নামের নাম দাম কেনা ডেলিভারি চার্জ কুরিয়ার আর ও এর র কে তে এ টা টি`).split(/\s+/));
const NUM="\\d+(?:,\\d{2,3})*(?:\\.\\d{1,2})?",num=s=>+String(s).replace(/,/g,"");
const text0=t=>A.normNumbers(nfc(t)).replace(/(\d)\s?k(?![\p{L}])/giu,"$1000").replace(/[’‘]/g,"'");
// the amounts of money in a message: not a count, a date, a time or a road
const NOT_AFTER=new RegExp("^\\s*(?:-\\s*)?(?:"+nfc("ta|ti|tar|jon|meals?|class(?:es)?|tarikh\\w*|din|days?|mash|months?|weeks?|bochor|years?|%|percent|am|pm|minutes?|min|ghonta|hours?|pcs|pieces?|kg|st|nd|rd|th|টা|টি|জন|মিল|ক্লাস|তারিখ|দিন|মাস|সপ্তাহ|বছর|পিস|কেজি|মিনিট|ঘণ্টা|শতাংশ")+")(?!"+L+")|^\\s*[:/]\\s*\\d","iu"),NOT_BEFORE=new RegExp("(?:class|sector|road|mirpur|ক্লাস|সেক্টর|রোড|মিরপুর|[:/])\\s*$","iu"),TAKA=new RegExp("^\\s*(?:taka|tk|bdt|"+nfc("টাকা")+")","iu");
function money(t){const out=[];for(const m of t.matchAll(new RegExp(NUM,"g"))){const a=t.slice(m.index+m[0].length),b=t.slice(0,m.index);if(NOT_AFTER.test(a)&&!/৳\s*$/.test(b)||NOT_BEFORE.test(b))continue;const v=num(m[0]);if(v>0)out.push({v,at:m.index,end:m.index+m[0].length,tk:TAKA.test(a)||/৳\s*$/.test(b)})}return out}
const near1=(t,en,bn)=>{const w="(?:"+en+"|"+nfc(bn)+")",m=new RegExp(w+"\\S*(?:\\s+(?:chilo|cost|charge|dam|price|was|"+nfc("ছিল|ছিলো|দাম|খরচ|চার্জ")+"))*\\s*৳?\\s*("+NUM+")","iu").exec(t)||new RegExp("("+NUM+")\\s*(?:taka(?:y|te)?|tk|"+nfc("টাকা(?:য়|তে)?")+")?\\s*(?:diye|e|te|"+nfc("দিয়ে|এ")+")?\\s*"+w,"iu").exec(t);return m?num(m[1]):null};
// the day that's said, as a date that isn't ahead. null: none is said
function day(t,today){
  for(const k of["today","yesterday","day_before_yesterday"]){const d=A.resolveDate(k,[t],today);if(d)return d}
  let m=new RegExp("(\\d{1,2})\\s*(?:st|nd|rd|th)?\\s*(?:tarikh|"+nfc("তারিখ")+")","iu").exec(t);
  if(m){const two=x=>String(x).padStart(2,"0"),ym=today.slice(0,7);let d=ym+"-"+two(+m[1]);if(d>today){const p=A.addDays(ym+"-01",-1).slice(0,7);d=p+"-"+two(+m[1])}return A.validISO(d)?d:null}
  m=/\d{1,2}\s+[\p{L}\p{M}]+|[\p{L}\p{M}]+\s+\d{1,2}/gu;for(const x of t.match(m)||[]){const d=/^\d+$/.test(x)?null:A.dateIn(x,today);if(d&&d<=today)return d}
  return null;
}
const words=t=>t.match(/[\p{L}\p{M}\d'-]+/gu)||[];
// "Rafir", "রাফিকে" → the name without its ending, every way it can be read
const bare=w=>[w,...["'s","er","r","ke","e","ra","o","-er","-r","-ke","এর","ের","র","কে","ে","ও","রা"].map(nfc).filter(x=>w.length>x.length+1&&w.toLowerCase().endsWith(x)).map(x=>w.slice(0,-x.length).replace(/-$/,""))];
const same=(a,b)=>{const x=A.latinName(a),y=A.latinName(b);return x.length>1&&y.length>1&&(x===y||x.length>3&&y.length>3&&A.soundsLike(a,b))};
// the records whose name is said in the message. all: every one of them
// (a person by the first name; a thing sold by any word of its name)
function named(t,list,name=x=>x.name,any){
  const W=words(t).filter(w=>!/^\d+$/.test(w)&&!FILL.has(w.toLowerCase()));
  return list.filter(x=>{const n=words(name(x)||"").filter(w=>w.length>1);return(any?n.filter(w=>w.length>2):n.slice(0,1)).some(k=>W.some(w=>bare(w).some(b=>same(b,k))))});
}
const cap=s=>s?s[0].toUpperCase()+s.slice(1):"";
// what's left of the message when the amounts, the day, the name and the ordinary words are taken out
function rest(t,drop){const D=new Set((drop||[]).filter(Boolean).flatMap(words).map(w=>w.toLowerCase()));
  const w=words(t).filter(x=>{const l=x.toLowerCase();return!/\d/.test(x)&&!FILL.has(l)&&!D.has(l)&&!bare(l).some(b=>D.has(b)||b.length>2&&FILL.has(b))});
  return w.length&&w.length<=5?cap(w.join(" ").replace(new RegExp("(?<=\\S{2})(?:"+nfc("টা|টি")+")$","u"),"")).slice(0,60):""}
// who it's for: "Mitu ke", "to Mitu", "মিতুকে", "Mitu r kache"
function whom(t,intent){
  const ok=w=>w&&!FILL.has(w.toLowerCase())&&!/\d/.test(w)&&!BIZ.test(w.toLowerCase())?cap(w):"",N="([\\p{L}\\p{M}]{2,})";
  for(const re of[N+"\\s+ke(?!"+L+")",N+"(?:-)?"+nfc("কে")+"(?!"+L+")",N+"\\s+(?:er|r)\\s+kache",N+nfc("(?:ের|র) কাছে"),"(?<!"+L+")to\\s+"+N]){const m=new RegExp(re,"iu").exec(t);if(m&&ok(m[1]))return ok(m[1])}
  const p=intent&&intent.person;return p&&named(t,[{name:p}]).length?p:"";
}
const SALE_WORD=/^(?:sales?|product|income|earnings?|business|bikri|online business|customer payment|বিক্রি|পণ্য|ব্যবসা)$/i;
// the model's "Saree sale" is a saree; the sale is the form
const SOLD=new RegExp("\\s*(?:\\b(?:sales?|sold|bikri|bikroy|selling)\\b|"+nfc("বিক্রি|বিক্রয়")+")\\s*(?:of\\s+)?","giu");
const said=(t,d)=>{const w=words(nfc(d||""));return w.length&&w.some(x=>words(t).some(y=>bare(y.toLowerCase()).includes(x.toLowerCase())))};
const tk=v=>A.fmtTk(Math.round(v*100)),fill=l=>l.filter(Boolean).join(", ");

/* ---------- what each feature opens with ---------- */
// c: {t: the message in small letters, raw, intent, act, ask, cant, entries, today, of(type), day, on(feature)}
const SHOP_ACTS=["unsupported","app_help","help","look_up","open_page","query","add_earning","add_expense","add_project_cost","add_project_income","add_loan_given","loan_repayment","edit_entry","delete_entry"],
  BOOST=rx("boost(?:ing|er)?|ads?(?:er)?|promotion|marketing","বুস্ট|বিজ্ঞাপন|অ্যাড"),PACK=rx("packag\\S*|packet(?:er)?|packing","প্যাকে|প্যাকিং"),DELIVERED=rx("deliver(?:ed|y)?\\s*(?:hoise|hoyeche|hoye|holo|hoilo|done|korsi)|delivered|(?:parcel|product|sale)\\s+(?:\\S+\\s+){0,3}(?:ferot|back|return\\S*)|came\\s+back","ডেলিভারি (?:হয়|হইছে|হলো|হইসে)|ডেলিভার্ড|পার্সেল (?:\\S+ )?ফেরত"),
  USED=rx("purono|purana|puran|old|used|second\\s*hand|nijer|personal|my\\s+own","পুরোনো|পুরনো|পুরান|নিজের|ইউজড");
const SPENT=rx("khoroch|khoroz|cost|spent|kinlam|kinsi|kinechi|bill|vara|bhara|rent","খরচ|কিনলাম|কিনছি|কিনেছি|বিল|ভাড়া");
const amountOf=c=>{const m=c.money,i=c.intent.amount;return i!=null&&m.some(x=>x.v===i)?i:(m.find(x=>x.tk)||m[m.length-1]||{}).v||null};
// "student er fee add koro": money for one who is there, not a new one
const FEE_TO=rx("students?(?:er|r)?\\s+(?:er\\s+|r\\s+)?(?:fee|beton|class)\\S*\\s+(?:add|jog|likho)","স্টুডেন্টের (?:বেতন|ক্লাস) (?:যোগ|লিখ|অ্যাড)");
const FEE_OF=new RegExp("[\\p{L}\\p{M}]{2,}(?:'s|-?(?:er|r)|\\s+(?:er|r)|-?"+nfc("(?:ের|র)")+")\\s+(?:monthly\\s+)?(?:fees?|beton|betan|vetan|"+nfc("বেতন|ফি")+")(?!"+L+")","iu"),WHERE=rx("kothay|where|address|thikana","কোথায়|ঠিকানা");
const TUITION_DOES=["class_taken","class_off","set_class_time","set_travel","plan_day"];
const FIND=[
function shop(c){
  const sale=c.force||A.SALE.test(c.t)&&!A.BOUGHT.test(c.t),biz=BIZ.test(c.t),cour=COURIER.test(c.t),sales=c.of("sale"),page=hint=>({feat:"shop",go:"shop:page",n:"Online business",hint}),form=(go,n,pre,words,o)=>Object.assign({feat:"shop",go,n,pre,filled:fill(words)},o);
  // a parcel that arrived or came back, or something they sold, by its name
  const sold=c.on("shop")&&c.cant?named(c.t,sales,x=>x.name,true):[],moved=c.on("shop")&&c.cant&&(DELIVERED.test(c.t)||sold.length>0&&/ferot|back|return|deliver|ফেরত|ডেলিভ/u.test(c.t));
  if(!SHOP_ACTS.includes(c.act)||!sale&&!biz&&!moved&&!(c.on("shop")&&c.cant&&PARTNER.test(c.t))&&!(cour&&c.on("shop"))&&!(c.act==="open_page"&&c.intent.page==="shop"))return null;
  if(c.intent.project&&["add_project_cost","add_project_income"].includes(c.act))return null;
  // someone without the add-on sells something: an ordinary earning, as always. Unless they plainly mean the add-on
  if(!c.on("shop")&&!(/online\s+(?:business|shop)|f-?commerce|অনলাইন ব্যবসা/u.test(c.t)||c.cant&&(biz||sale&&c.ask)||c.act==="open_page"&&c.intent.page==="shop"))return null;
  if(FUTURE.test(c.t)&&!c.cant&&!c.force)return null;
  if(PARTNER.test(c.t)){const t=c.of("shopteam").length&&c.ask;return t?page():form("shop:team","Partners",null,[])}
  const handed=/(?:customer|kastomar|কাস্টমার)\S*\s+(?:\S+\s+){0,6}(?:dilam|disi|diyechi|path(?:alam|aisi|iyechi)|দিলাম|দিছি|দিসি|দিয়েছি|পাঠালাম|পাঠাইছি|পাঠিয়েছি)/u.test(c.t)&&!SPENT.test(c.t),sells=sale||c.force||handed||c.act==="open_page"&&c.intent.page==="shop"&&!SPENT.test(c.t)&&!BOOST.test(c.t)&&!PACK.test(c.t);
  const who=named(c.t,sales.filter(s=>s.party),s=>s.party).concat(named(c.t,sales,x=>x.name,true)).sort((a,b)=>(b.date||"").localeCompare(a.date||"")),one=who[0]||null,sheet=hint=>({feat:"shop",go:"shop:sale",id:one.id,n:one.name||"the sale",hint}),a=amountOf(c);
  if(DEL.test(c.t)&&!c.force&&(sale||one||biz))return one?sheet("Delete is at the bottom."):page(sale?"Tap the sale you mean.":"Tap the one you mean.");
  if(one&&!c.force&&(c.act==="edit_entry"||/vul|bhul|thik|change|edit|ভুল|ঠিক|বদল|চেঞ্জ/u.test(c.t)))return sheet("Tap Edit there.");
  // a cost that was written wrong: the page, never a new one
  if(c.act==="edit_entry"||c.act==="delete_entry"||biz&&!sale&&!c.force&&c.cant&&/(?<![\p{L}\p{M}])(?:vul|bhul|wrong|ভুল)/u.test(c.t))return sale||biz?page("Tap the one you mean."):null;
  if(c.ask&&(!a||c.act==="query"))return page();
  // an earning of one's own, maybe: an old phone, or something of their own. Then the agent asks instead
  if(sale&&!c.force&&USED.test(c.t)&&c.act==="add_earning")return null;
  if(cour&&GOT.test(c.t)&&!sale){const l=c.couriers(),h=named(c.t,l),x=h.length===1?h[0]:l.length===1?l[0]:null;return x?{feat:"shop",go:"shop:pay",id:x.name,n:"Money from "+x.name}:page("When the courier pays, tap its name there.")}
  // the owner takes money out, or puts some in
  if(biz&&!sale&&a&&/business|b[ey]+a?bsh?a|babsh?a|ব্যবসা|বিজনেস/u.test(c.t)){
    if(/theke|from|out of|থেকে/u.test(c.t)&&!/customer|kastomar|কাস্টমার/u.test(c.t))return form("shop:took","Owner took",{amount:a,date:c.day},[tk(a),c.dayWord]);
    if(!BOOST.test(c.t)&&/invest|rakhlam|dhukai|dhukal|\bput\b|(?:e|te)\s+(?:\S+\s+){0,3}di(?:lam|si|yechi)|ইনভেস্ট|রাখলাম|ঢুকাই|ঢুকাল/u.test(c.t)&&!/khoroch|jonn|খরচ|জন্য/u.test(c.t))return form("shop:put","Put money in",{amount:a,date:c.day},[tk(a),c.dayWord])}
  // a customer pays what was still owed, or a parcel arrived or came back: the sale itself has the buttons
  if(!sale&&one&&(GOT.test(c.t)||moved||DELIVERED.test(c.t)))return sheet("The buttons for it are there.");
  if(!sale&&(moved||DELIVERED.test(c.t))&&!a)return page("Tap the sale, and the buttons for it are there.");
  if(!sells&&a&&(!GOT.test(c.t)||BOOST.test(c.t)||PACK.test(c.t))){
    const cat=BOOST.test(c.t)?"Ads":PACK.test(c.t)?"Packaging":/(?<!\p{L})(?:mal|maal|goods|stock|products?)(?!\p{L})|পণ্য|মাল/u.test(c.t)?"Goods":"Other",
      d=c.label()||rest(c.t)||(cour?"Courier charge":"");
    return form("shop:cost","New cost",{cat,amount:a,date:c.day,desc:d},[d,tk(a),c.dayWord],{own:"expense"})}
  if(!sale&&!a&&!NEW.test(c.t))return page();
  // a sale
  const cost=near1(c.t,"kena|kina|kinsi|kinsilam|kinechi(?:lam)?|buying|cost","কেনা|কিনছি|কিনেছি"),ship=near1(c.t,"delivery|courier","ডেলিভারি|কুরিয়ার"),m=c.money.filter(x=>x.v!==cost&&x.v!==ship),
    price=c.intent.amount!=null&&m.some(x=>x.v===c.intent.amount)?c.intent.amount:(m.find(x=>x.tk)||m[0]||{}).v||null,party=whom(c.raw,c.intent),
    d=c.label()||rest(c.t,[party,"delivery","buying"]);
  return form("shop:new","New sale",{name:d,amount:price,cost:cost||"",ship:ship||"",party,date:c.day},[d,price&&tk(price),cost&&"buying cost "+tk(cost),ship&&"delivery "+tk(ship),party,c.dayWord],{own:"earning"});
},
function claims(c){
  const claim=CLAIM.test(c.t),open=c.of("loanOut").filter(x=>x.claim===true&&A.outstandingPoisha(x)>0),mine=open.filter(x=>words(x.desc||"").some(w=>w.length>2&&words(c.t).some(y=>bare(y).some(b=>same(b,w))))),
    got=OFFICE.test(c.t)&&CAME.test(c.t)&&open.length>0&&(c.cant||mine.length>0),off=OFFICE.test(c.t)&&BACK.test(c.t)||got;
  const where=c.cant&&c.ask&&c.on("claims")&&OFFICE.test(c.t)&&/taka|money|bill|টাকা|বিল/u.test(c.t);
  if(!claim&&!where&&!(off&&(c.on("claims")||c.cant))&&!(c.act==="open_page"&&c.intent.page==="claims"))return null;
  // who owes what, and a claim paid back in full or in part, are the agent's own: the office is a person there
  if(c.act==="add_task"||c.act==="loan_repayment"&&c.intent.person||c.act==="query"&&["person","loans"].includes(c.intent.query_kind))return null;
  const a=amountOf(c),page=hint=>({feat:"claims",go:"claims:page",n:"Office claims",hint});
  const hit=mine.length?mine:a?open.filter(x=>x.amount===a):[];
  if(DEL.test(c.t))return["delete_entry","bulk_delete"].includes(c.act)?null:hit.length===1?{feat:"claims",go:"claims:open",id:hit[0].id,n:hit[0].desc||"Office claim",hint:"Delete is at the bottom."}:page("Tap the claim you mean.");
  if(OWN.test(c.t)&&open.length)return hit.length===1?{feat:"claims",go:"claims:open",id:hit[0].id,n:hit[0].desc||"Office claim",hint:"Tap “make it my own cost” there."}:page("Tap the claim, then make it your own cost.");
  if(c.ask&&!(a&&NEW.test(c.t)))return page();
  if(CAME.test(c.t)&&!NEW.test(c.t)&&open.length&&(claim||c.act!=="add_expense"))
    return{feat:"claims",go:"claims:got",id:hit.length===1?hit[0].id:"",n:"Money received",filled:hit.length===1?hit[0].desc||"":""};
  if(!a&&!NEW.test(c.t))return page();
  const d=c.intent.description&&said(c.t,c.intent.description)&&!/claim|office/i.test(c.intent.description)?c.intent.description:rest(c.t,["boss","pay","bill"]);
  return{feat:"claims",go:"claims:new",n:"New claim",pre:{amount:a,desc:d,date:c.day},filled:fill([d,a&&tk(a),c.dayWord])};
},
function rooms(c){
  const k=LMESS.test(c.t)?"livemess":WORK.test(c.t)?"work":LIVE.test(c.t)?"live":c.act==="open_page"&&["live","work"].includes(c.intent.page)?c.intent.page:"",N={live:"Live rooms",work:"Work rooms",livemess:"Live mess"};
  const hit=c.rooms.length?named(c.t,c.rooms).filter(r=>!c.of("project").some(p=>p.name===r.name&&!p.live)):[],r=hit.length===1?hit[0]:null;
  if(!k&&!r)return null;const feat=k||(r.type==="mess"?"livemess":r.type==="work"?"work":"live");
  if(["add_task","class_taken","class_off"].includes(c.act))return null;
  if(k&&!c.on(k))return{feat:k,go:k+":home",n:N[k]};
  const a=r?amountOf(Object.assign({},c,{money:money(c.t.replace(nfc(r.name).toLowerCase()," "))})):null;
  if(r&&a&&!c.ask){const d=c.intent.description&&said(c.t,c.intent.description)?c.intent.description:rest(c.t,[r.name,"room","live","work","mess"]);return{feat,go:"room:cost",id:r.id,n:"Add cost in "+r.name,pre:{label:d,amount:a,cat:c.intent.category||""},filled:fill([d,tk(a)])}}
  return r?{feat,go:"room:open",id:r.id,n:r.name}:{feat,go:k+":home",n:N[k]};
},
function tuition(c){
  const list=c.of("student"),who=c.on("tuition")?named(c.t,list):[],s=who.length===1?who[0]:null,word=TUITION.test(c.t),pg=c.act==="open_page"&&["tuition","schedule"].includes(c.intent.page)?c.intent.page:"";
  const does=TUITION_DOES.includes(c.act)||c.act==="query"&&c.intent.query_kind==="classes";
  const page=(go,hint)=>({feat:"tuition",go:"tuition:"+go,n:go==="plan"?"Schedule":"Tuition",hint});
  const feeOf=c.cant&&CHANGE.test(c.t)&&FEE_OF.test(c.t)&&!/(?<![\p{L}\p{M}])(?:amar|my|bua|maid|driver|guard|staff|আমার|বুয়া|ড্রাইভার)/u.test(c.t);
  if(!c.on("tuition")&&!(pg||feeOf||c.cant&&(word||PLAN.test(c.t))||STUDENT.test(c.t)&&NEW.test(c.t)&&!c.ask))return null;
  if(c.act==="add_task"||c.act==="finish_task")return null;
  const per=(()=>{const m=new RegExp("(\\d{1,2})\\s*(?:ta|ti|"+nfc("টা|টি")+")?\\s*(?:kore\\s+)?(?:class(?:es)?|"+nfc("ক্লাস")+")(?!\\s*\\d)","iu").exec(c.t);return m&&+m[1]>0&&+m[1]<=60&&!/shoptah|soptah|week|সপ্তাহ/u.test(c.t)?+m[1]:0})(),a=amountOf(c);
  // a new one: a name that isn't there yet
  if(STUDENT.test(c.t)&&NEW.test(c.t)&&!c.ask&&!DEL.test(c.t)&&!does&&!FEE_TO.test(c.t)){
    const W="([\\p{L}\\p{M}]{2,})",m=new RegExp(W+"\\s*(?:namer|nam|naam|name|"+nfc("নামের|নামে")+")(?!"+L+")","iu").exec(c.raw)||new RegExp("(?:students?|chhatro|chatro|chhatri|chatri|"+nfc("স্টুডেন্ট|ছাত্রী|ছাত্র")+")\\s*[:,-]?\\s*(?:called\\s+|named\\s+|nam\\s+|"+nfc("নাম ")+")?"+W,"iu").exec(c.raw),
      w=m&&!FILL.has(m[1].toLowerCase())&&!FEE.test(m[1].toLowerCase())&&!/^(?:holo|ashlo|aslo|paisi|joined|started|who|with|at|হলো|আসলো|এসেছে)$/i.test(m[1])?m[1]:"",name=w?cap(w):c.intent.person&&said(c.t,c.intent.person)?c.intent.person:"",days=weekdays(c.t);
    return{feat:"tuition",go:"tuition:new",n:"New student",pre:{name,amount:a,per,days,date:c.day},filled:fill([name,a&&tk(a),per&&per+" classes",c.dayWord])};
  }
  if(s&&STOP.test(c.t))return{feat:"tuition",go:"tuition:edit",id:s.id,n:s.name+", Edit student",pre:{stop:true},filled:"Not teaching now"};
  if(s&&NOFEE.test(c.t))return{feat:"tuition",go:"tuition:one",id:s.id,n:s.name,hint:"Tap No fee this month there."};
  const fix=new RegExp("\\d\\s*(?:taka\\s*)?(?:na|noy|not|"+nfc("টাকা না|না|নয়")+")(?!"+L+")","iu").test(c.t);
  if(s&&FEE.test(c.t)&&a&&CHANGE.test(c.t)&&!GOT.test(c.t)&&!fix&&!c.ask&&c.act!=="add_earning")return{feat:"tuition",go:"tuition:edit",id:s.id,n:s.name+", Edit student",pre:{amount:a,per},filled:fill([tk(a),per&&per+" classes"])};
  if(s&&per&&CHANGE.test(c.t)&&!c.ask&&/mash|month|মাস|fee|beton|বেতন/u.test(c.t)&&!GOT.test(c.t))return{feat:"tuition",go:"tuition:edit",id:s.id,n:s.name+", Edit student",pre:{per},filled:per+" classes"};
  if(pg)return s?{feat:"tuition",go:"tuition:one",id:s.id,n:s.name}:page(pg==="schedule"?"plan":"page");
  if(does&&!c.cant||c.cant&&MEAL.test(c.t)&&c.on("mess"))return null;
  // where someone lives is never sent anywhere: the list of homes is on the Schedule page
  if(HOME.test(c.t)&&(s||who.length||STUDENT.test(c.t)||c.cant&&list.length&&WHERE.test(c.t)&&!/(?<![\p{L}\p{M}])(?:amar|my|আমার)\s/u.test(c.t))&&c.act!=="set_travel")return page("plan","Everyone's home is under Homes and the way.");
  const edit=hint=>({feat:"tuition",go:"tuition:edit",id:s.id,n:s.name+", Edit student",hint});
  if(s&&c.cant&&!c.ask&&!FEE.test(c.t)&&(DEL.test(c.t)||CHANGE.test(c.t))&&weekdays(c.t).length)return edit("The class days are in the form.");
  if(s&&c.cant&&!c.ask&&CHANGE.test(c.t)&&/(?<![\p{L}\p{M}])(?:naam|nam|name|number|phone|note|নাম|নম্বর|ফোন|নোট)/u.test(c.t))return edit();
  if(s&&DEL.test(c.t)&&["delete_entry","unsupported"].includes(c.act)&&!FEE.test(c.t))return{feat:"tuition",go:"tuition:edit",id:s.id,n:s.name+", Edit student",hint:"Delete is at the bottom. Not teaching now keeps the past classes."};
  if(!c.cant)return null;
  if(!s&&(NOFEE.test(c.t)||STOP.test(c.t)||per&&CHANGE.test(c.t)))return page("page","Tap the student, then Edit.");
  return s?{feat:"tuition",go:"tuition:one",id:s.id,n:s.name}:PLAN.test(c.t)?page("plan"):word||feeOf||who.length?page("page"):null;
},
/* ---------- the parts of the older features that are still done by hand ---------- */
function byHand(c){
  const acc=c.of("account"),A1=named(c.t,acc),one=A1.length===1?A1[0]:null;
  if(LIMIT.test(c.t)&&!c.ask&&["unsupported","edit_entry","set_balance","set_budget","add_account","open_page"].includes(c.act)){
    const x=one||(l=>l.length===1?l[0]:null)(acc.filter(e=>/maturity|mature|মেয়াদ|ম্যাচুরিটি/u.test(c.t)?e.kind==="savings":e.kind==="card"));
    if(x&&["card","savings"].includes(x.kind)){const a=amountOf(c),lim=x.kind==="card"&&/limit|লিমিট/u.test(c.t)&&a;return{feat:x.kind,go:"acct:edit",id:x.id,n:x.name,pre:lim?{limit:a}:null,filled:lim?"limit "+tk(a):""}}
  }
  const loans=c.of("loanOut").concat(c.of("loanIn")).filter(l=>!l.claim&&(l.repayments||[]).length),l=named(c.t,loans,x=>x.party);
  if(l.length&&PAYBACK.test(c.t)&&(DEL.test(c.t)||/vul|bhul|change|ভুল|বদল/u.test(c.t))&&["unsupported","delete_entry","edit_entry","undo_last"].includes(c.act))return{feat:"loan",go:"entry:open",id:l[0].id,n:l[0].party,hint:"The money paid back is listed there, each with its ✕."};
  const g=named(c.t,c.of("goal"));
  if(g.length===1&&DEPOSIT.test(c.t)&&(DEL.test(c.t)||/vul|bhul|change|ভুল|বদল/u.test(c.t))&&["unsupported","delete_entry","edit_entry","undo_last"].includes(c.act))return{feat:"goal",go:"goal:open",id:g[0].id,n:g[0].name,hint:"What was put aside is listed there, each with its ✕."};
  const p=named(c.t,c.of("project").filter(x=>!x.live)),q=p.length===1?p[0]:null;
  if(q&&/payment|settle|deposit|joma|পেমেন্ট|জমা/u.test(c.t)&&(DEL.test(c.t)||/vul|bhul|change|ভুল|বদল/u.test(c.t))&&["unsupported","delete_entry","edit_entry","undo_last"].includes(c.act))return{feat:q.split==="meals"?"mess":"project",go:"project:open",id:q.id,n:q.name,hint:(q.payments||[]).length?"The payments are listed there.":""};
  if(q&&!c.money.length&&!c.ask&&(PEOPLE.test(c.t)||/(?<!\S)(?:ke|[\p{L}\p{M}]+কে)(?!\S).*(?:add|jog|remove|bad|join|যোগ|বাদ|অ্যাড)/u.test(c.t)||/\b(?:add|remove)\b.*\b(?:to|from)\b/u.test(c.t))&&["unsupported","add_project","edit_entry","delete_entry","add_project_cost"].includes(c.act))return{feat:q.split==="meals"?"mess":"project",go:"project:edit",id:q.id,n:q.name,hint:"The people are in the form. Write the names there."};
  return null;
}];
const WD=[["sun(?:day)?|robi(?:bar)?|rabi(?:bar)?","রবি"],["mon(?:day)?|shom(?:bar)?|som(?:bar)?","সোম"],["tue(?:s|sday)?|mongol(?:bar)?|mangal(?:bar)?","মঙ্গল"],["wed(?:nesday)?|budh(?:bar)?","বুধ"],["thu(?:rs|rsday)?|brihospoti(?:bar)?|brihoshpoti(?:bar)?|bishud(?:bar)?","বৃহস্পতি|বিষ্যুদ"],["fri(?:day)?|shukro(?:bar)?|sukro(?:bar)?","শুক্র"],["sat(?:urday)?|shoni(?:bar)?|soni(?:bar)?","শনি"]].map(([e,b])=>rx(e,b));
const weekdays=t=>WD.flatMap((r,i)=>r.test(t)?[i]:[]);

/* ---------- the one a message is about ---------- */
function find(text,intent,ctx){
  const raw=text0(text),t=raw.toLowerCase(),i=Object.assign({},intent),act=i.action||"unsupported",D=day(t,ctx.today)||ctx.whole&&day(text0(ctx.whole).toLowerCase(),ctx.today);if(t.length>600)return null;
  const c={raw,t,intent:i,act,label:()=>{const d=String(i.description||"").replace(SOLD,"").trim();return d&&!SALE_WORD.test(d)&&said(t,d)?cap(d):""},force:!!ctx.force,couriers:()=>(ctx.couriers?ctx.couriers():[]).map(x=>typeof x==="string"?{name:x}:x),ask:/[?？]\s*$/.test(t)||ASK.test(t),cant:["unsupported","app_help","help","look_up"].includes(act)||act==="open_page"&&!i.account&&!i.project,entries:ctx.entries,today:ctx.today,rooms:ctx.rooms||[],on:ctx.on,money:money(t),day:D||ctx.today,dayWord:D&&D!==ctx.today?A.shortDay(D):"",of:k=>ctx.entries.filter(e=>e.type===k)};
  if(act==="add_many"||act==="cancel")return null;
  for(const f of ctx.force?[FIND[0]]:FIND){const r=f(c);if(!r)continue;if(c.ask)r.ask=true;const k=r.feat,switched=["loan","goal","project"].includes(k);
    return switched||ctx.on(k)?r:Object.assign(r,{off:ctx.has(k)?"on":"gone"})}
  return null;
}
// a line the user says is the business's: the sale form, whatever else the message holds
const FORM=/:(?:new|cost|team|took|put|edit|got|pay)$/,SAVE={"claims:got":"Received","shop:pay":"Received","acct:edit":"Save changes","tuition:edit":"Save changes","project:edit":"Save changes"};
// (text: its part of the message; whole: all of it, which may say the day)
const sale=(text,intent,ctx,whole)=>find(text,Object.assign({},intent,{action:"add_earning"}),Object.assign({},ctx,{force:true,whole}))||{feat:"shop",go:"shop:new",n:"New sale",pre:{}};
const apartLine=r=>"That's a business sale, so it isn't in this list. Its form opens with "+(r.filled||"nothing")+" filled in, when you tap it.";
// the one line that says what was opened
const line=r=>(FORM.test(r.go)?"I opened "+r.n+(r.filled?" with "+r.filled+" filled in.":".")+" Check it, then tap "+(SAVE[r.go]||"Save")+".":"I opened "+r.n+".")+(r.hint?" "+r.hint:"");
const offLine=(r,label)=>r.off==="gone"?label+" isn't available in MoTa yet.":label+" is turned off. Turn it on, and I'll "+(r.again?"go on with this":"open "+(!r.n||r.n===label?"it":r.n))+".";
/* what the app does with a message once the model has read it: {do: "plan"}, the ordinary way; "open", a form or a page (r);
   "guide", MoTa's own guide answers; "near", it isn't something MoTa does (r: what it says). ctx.topic(text): what the guide has
   closest to the message, {act, n, feat}. A switch is never turned from here: the guide's answer has its button */
// "how do I …" is for the guide; "how much" is about their money
const how=t=>A.asksHow(t)&&!/\bhow (?:much|many|far)\b/i.test(t);
function route(text,intent,ctx){
  const r=find(text,intent,ctx),act=intent.action,low=text0(text).toLowerCase();
  // "tuition off korbo kivabe": how to do it by hand is the guide's, unless an entry was said with it, or someone's home is asked for
  if(r&&!(["app_help","unsupported"].includes(act)&&how(text)&&!r.filled&&!r.id&&!HOME.test(low)&&(!ctx.topic||ctx.topic(text))))return{do:"open",r};
  if(act==="unsupported"&&WHAT.test(text0(text).toLowerCase()))return{do:"plan",intent:A.blankIntent({action:"help"})};
  if(act!=="app_help"&&(act!=="unsupported"||intent.unsupported_kind==="bulk"))return{do:"plan"};
  const t=ctx.topic?ctx.topic(text):null,l=text0(text).toLowerCase(),ask=how(text)||/[?？]\s*$/.test(l)||ASK.test(l),x=act==="unsupported"&&!how(text)&&NEAR.find(([re])=>re.test(l));
  if(x)return{do:"near",r:near(text)};
  if(act==="unsupported"&&(!t||t.act==="tab:tasks")&&(DO.test(l)||AHEAD.test(l)&&money(l).every(m=>m.v<=12&&!m.tk))&&!DEL.test(l))return{do:"open",r:ctx.on("tasks")?{feat:"tasks",go:"more",id:"tab:tasks",n:"Tasks"}:{feat:"tasks",go:"more",id:"tab:tasks",n:"Tasks",off:ctx.has("tasks")?"on":"gone"}};
  // "mone rekho mama = cha, 20": remembering comes with Agent mode, which reads it before this when it's on
  if(!ctx.on("agentmode")&&MEMO.test(l)&&!how(text))return{do:"near",r:{text:ctx.has("agentmode")?"Remembering things comes with Agent mode. It reads your entries, which sends them to Google, so it's off until you turn it on.":"Agent mode isn't available in MoTa yet.",go:ctx.has("agentmode")?{act:"agmode:",n:"Agent mode"}:null}};
  if(act==="unsupported"&&WHY.test(l)&&/koto|eto|beshi|khoroch|taka|spen|much|money|খরচ|টাকা|এত|বেশি/u.test(l))return{do:"near",r:why(ctx)};
  // an amount that was paid or got, and nothing more is clear: the ordinary form with the amount in it
  const a=act==="unsupported"&&!DEL.test(l)&&!/[?？]\s*$/.test(l)?money(l).filter(m=>m.v>=5):[],IN=EARNED.test(l);
  if(a.length===1&&(IN||PAID.test(l)||a[0].tk)&&(!t||["","expense","earning"].includes(t.feat||""))){const d=rest(l),D=day(l,ctx.today);return{do:"open",r:{feat:"",go:"entry:new",id:IN?"earning":"micro",n:IN?"New earning":"New expense",pre:{amount:a[0].v,desc:d,date:D||ctx.today},filled:fill([d,tk(a[0].v),D&&D!==ctx.today?A.shortDay(D):""])}}}
  // a question about money that it couldn't read: how to ask it
  if(!t&&act==="unsupported"&&ask&&/taka|khoroch|money|spen[dt]|টাকা|খরচ/u.test(l))return{do:"near",r:{text:"I couldn't read that question. Ask \u201cei mashe koto khoroch holo?\u201d or \u201cwhere did most of my money go?\u201d",all:true}};
  if(!t&&act!=="app_help")return{do:"near",r:near(text)};
  // the AI didn't know what to make of a question about their own money: the page that shows it
  const own=act==="unsupported"&&!how(text)&&t&&/^(?:acct|emi|tab):/.test(t.act||"")&&!/[?？]\s*$/.test(l)||act==="unsupported"&&t&&/^(?:acct|emi):/.test(t.act||"")&&!how(text);
  if(ask&&!own||!t||!t.act||/^(?:glow|light|agmode|theme):/.test(t.act))return{do:"guide"};
  return{do:"open",r:t.feat&&!ctx.on(t.feat)?{feat:t.feat,go:"add",id:t.feat,n:t.n,off:ctx.has(t.feat)?"on":"gone"}:{feat:t.feat||"",go:"more",id:t.act,n:t.n}};
}

const MEMO=rx("mone\\s+r[ae]kh(?:o|ben|is)|remember|bhule\\s+jao|vule\\s+jao|forget","মনে রেখো|মনে রাখো|মনে রাখবে|ভুলে যাও"),WHY=rx("keno|kano|why|how\\s+come","কেন|কী কারণে"),EARNED=rx("pelam|paisi|peye(?:chi|si)|bikri|bechlam|bechsi|sold|earn(?:ed)?|received?|got|salary|income","পেলাম|পাইছি|পাইসি|পেয়েছি|বিক্রি|বেচ|আয়|বেতন পে"),PAID=rx("dilam|disi|diyechi|kinlam|kinsi|khoroch|lagse|laglo|gelo|gese|paid|spent|bought|cost","দিলাম|দিছি|দিসি|দিয়েছি|কিনলাম|কিনছি|কিনেছি|খরচ|লাগলো|লাগছে|গেলো|গেল");
const why=ctx=>{const has=ctx.has("agentmode")&&!ctx.on("agentmode");return{text:(has?"Agent mode looks into why. It reads your entries, which sends them to Google, so it's off until you turn it on. ":"")+(has?"Without it, ask":"Ask")+" \u201ccompare with last month\u201d or \u201cwhere did most of my money go?\u201d",go:has?{act:"agmode:",n:"Agent mode"}:null}};
const WHAT=/(?:ki ki|ki) (?:paro|parba|korte paro)|what (?:can|do) you do|(?:কী কী|কি কি|কী|কি) (?:পারো|পারবা|করতে পারো)/u,
  DO=rx("kaj(?:er|ta|gula)?|tasks?|to-?do|have to do|need to do","কাজ|টাস্ক"),AHEAD=rx("kal(?:ke)?|porshu|tomorrow|next|samne|tonight|aj\\s+rat|mone\\s+koriye|remind","কাল|কালকে|পরশু|আগামী|সামনে|আজ রাত|মনে করিয়ে");
/* ---------- what MoTa really can't do, and the nearest thing it can ---------- */
// [the words, what isn't done, the nearest thing, the button: [what it opens, its name]]
const NEAR=[
  [rx("recharge|send\\s+money|(?:taka\\s+)?path(?:ao|iye\\s+dao)|transfer\\s+kore\\s+dao|(?:bill|payment|pay)\\s+(?:kore|diye|koro)\\s*(?:dao)?|pay\\s+(?:my|the|his|her)|withdraw","রিচার্জ|টাকা পাঠ|পাঠিয়ে দাও|বিল দিয়ে দাও|পেমেন্ট কর"),"MoTa can't move real money.","Once you've paid or sent it, tell me and I'll write it down.",["tr:","Transfer"]],
  [rx("photo|picture|image|scan|chh?obi|camera|screenshot","ছবি|স্ক্যান|ক্যামেরা|স্ক্রিনশট"),"I can't read a photo.","The nearest thing is an SMS: paste it here and I'll read it on your phone.",["sms:","Paste an SMS"]],
  [rx("(?:bkash|nagad|rocket|bank|card|account|wallet)\\S*\\s+(?:\\S+\\s+){0,3}(?:connect|link|sync)|(?:connect|link|sync)\\s+(?:\\S+\\s+){0,3}(?:bkash|nagad|rocket|bank|card|account|wallet)|auto(?:matic)?\\s+sms|sms\\s+(?:auto|nije)","কানেক্ট|লিংক কর|সিঙ্ক"),"MoTa isn't connected to a bank or a wallet.","The nearest thing is an SMS: paste it here and I'll read it on your phone.",["sms:","Paste an SMS"]],
  [rx("call|phone\\s+(?:koro|dao|dio)|whatsapp|messenger|message\\s+(?:pathao|send)|sms\\s+(?:pathao|send)|email","কল কর|ফোন কর|হোয়াটসঅ্যাপ|মেসেজ পাঠা|ইমেইল"),"I can't call or message anyone.","I can write a message for a loan you want back, and you send it. Say whose loan it is.",["tab:loan","Loan"]],
  [rx("alarm|ghum|wake","অ্যালার্ম|ঘুম"),"MoTa has no alarm.","The nearest thing is a task with a day and a time.",["tab:tasks","Tasks"]],
  [rx("stock|share\\s*(?:market|bazar)|crypto|bitcoin|gold|invest(?:ment)?|binance|forex","শেয়ার|স্টক|সোনা|বিনিয়োগ|ক্রিপ্টো|বিটকয়েন"),"I don't give advice on where to invest, and I don't know today's prices.","The nearest thing is a savings goal, or an FDR or DPS with its date.",["goal:","Savings goals"]],
  [rx("dollars?|usd|euro|rupees?|riyal|currency|convert","ডলার|ইউরো|রুপি|রিয়াল|কারেন্সি"),"MoTa counts in taka only.","Write the amount in taka and I'll save it.",null]];
function near(text){const t=text0(text).toLowerCase(),x=NEAR.find(([re])=>re.test(t));
  return x?{text:x[1]+" "+x[2],go:x[3]?{act:x[3][0],n:x[3][1]}:null}:{text:"I couldn't match that to anything in MoTa. The nearest I can do is write down your money, loans, bills and tasks, and answer about them.",all:true}}
return{find,route,sale,apartLine,line,offLine,near,money,day,rest,whom,named,NEAR};
});
