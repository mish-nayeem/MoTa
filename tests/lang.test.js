// The app in Bangla (lib/lang.js, lib/bn.js, lib/bn-help.js): how a line is looked up, that what changes in it (money, dates, names)
// comes out right, that every line in the lists is sound, and that the help and the features all have their Bangla.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
global.window={};
require("../lib/info.js");
const HOW=global.window.MoTaInfo.HOW,ABOUT=require("../lib/about.js");
const L=require("../lib/lang.js"),BN=require("../lib/bn.js"),HELP=require("../lib/bn-help.js");
const make=()=>{const x=L.make(BN);x.add(HELP);return x},B=make(),t=B.t,me=L.mark,app=read("index.html");

test("names people know stay in English, and what isn't known stays as it was",()=>{
  for(const s of ["Sign in","Sign out","MoTa","PIN","bKash"])assert.equal(t(s),s);
  assert.equal(t("Zxqv blorp"),"Zxqv blorp");
  assert.match(t("Continue with Google"),/Google/);
});
test("money, numbers, dates and times in Bangla",()=>{
  assert.deepEqual([t("2 h"),t("1 h 30 min"),t("45 min")],["২ ঘণ্টা","১ ঘণ্টা ৩০ মিনিট","৪৫ মিনিট"]);
  assert.equal(L.digits("1,20,450.50"),"১,২০,৪৫০.৫০");assert.equal(L.ascii("২৫০"),"250");
  assert.equal(t("৳1,250"),"৳১,২৫০");assert.equal(t("5 Jan"),"৫ জানু");assert.equal(t("30 December 2026"),"৩০ ডিসেম্বর ২০২৬");assert.equal(t("2026-12-05"),"৫ ডিসে ২০২৬");assert.equal(t("Wednesday"),"বুধবার");
  assert.equal(t("10 PM"),"রাত ১০টা");assert.equal(t("8:30 AM"),"সকাল ৮:৩০");assert.equal(t("3 PM"),"বিকেল ৩টা");assert.equal(t("12 PM"),"দুপুর ১২টা");
  // a code and a model's name aren't numbers
  assert.equal(t("K7P 4QX"),"K7P 4QX");assert.equal(t("gemini-3.5-flash-lite"),"gemini-3.5-flash-lite");
});
test("a name or a note stays the way it was written, with a Bangla ending after it",()=>{
  assert.equal(t("Loan to "+me("Rahim")),"Rahim-কে ধার");assert.equal(t("Loan to "+me("রহিম")),"রহিমকে ধার");
  assert.equal(t(me("Rafi 2")),"Rafi 2");assert.equal(t(me("Flat 12B, road 7")),"Flat 12B, road 7");assert.equal(t(me("Sign the 3 papers")),"Sign the 3 papers");
  // the ready-made names have Bangla, wherever they are
  assert.equal(t(me("Groceries")),"বাজার-সদাই");assert.equal(B.either("Food"),"খাবার");assert.equal(t("Office claim"),"অফিসের পাওনা");
  // either: Bangla only when there is Bangla for all of it
  assert.equal(B.either("Loan to Rahim"),"Rahim-কে ধার");assert.equal(B.either("Dinner with Rafi"),"Dinner with Rafi");
});
test("a list, two sentences and a line in parts",()=>{
  assert.equal(t("Due today"),"আজ দেওয়ার দিন");assert.equal(t("e.g. 1500"),"যেমন ১৫০০");assert.equal(t("Due in 3 days"),"৩ দিনে ফেরত");
  assert.equal(t("Due today · 5 Jan"),"আজ দেওয়ার দিন · ৫ জানু");assert.equal(t("Food · 5 Jan"),"খাবার · ৫ জানু");
  assert.equal(t("Split: Rafi, Nayeem, Sabbir"),"ভাগে আছেন: Rafi, Nayeem, Sabbir");
  // a message for others keeps its lines
  assert.equal(t("Food\n৳250\n\nDue today"),"খাবার\n৳২৫০\n\nআজ দেওয়ার দিন");
});
// # $ @ ~ and names of a line, whatever their order, and its bold words and links
const holes=s=>(s.replace(/<\/?\d+\/?>/g,"").match(/\{\??\}|[#$@~]/g)||[]).map(x=>x[0]==="{"?"{}":x),tags=s=>(s.match(/<\/?\d+\/?>/g)||[]).sort().join(" ");
test("every line has the same figures, names and bold words in both languages",()=>{
  const bad=[];let n=0;
  for(const D of [BN.say,HELP])for(const k in D){const v=D[k];n++;
    if(!v||typeof v!=="string"){bad.push(k);continue}
    if(tags(k)!==tags(v))bad.push("tags: "+k+" => "+v);
    const a=holes(k),num=[...v.matchAll(/\{(\d+)\}/g)].map(m=>+m[1]);
    if(num.some(i=>i<1||i>a.length))bad.push("no such place: "+k+" => "+v);
    if(/[#$@~]/.test(v)){for(const s of "#$@~"){const c=x=>x.filter(y=>y===s).length;if(c(holes(v))>c(a))bad.push(s+": "+k+" => "+v)}}
    else if((v.match(/\{\}/g)||[]).length>a.length)bad.push("{}: "+k+" => "+v);
    if(/\p{Extended_Pictographic}|\u2014/u.test(v)&&!/\p{Extended_Pictographic}|\u2014/u.test(k))bad.push("sign: "+v);
    if(/undefined|null|NaN|\s{2}/.test(v))bad.push("odd: "+v)}
  assert.ok(n>3500,String(n));assert.deepEqual(bad.slice(0,8),[]);
});
test("a line whose figures change places still gives each its own",()=>{
  const x=L.make({own:{},say:{"{} of {} paid":"মোট {2}, দিয়েছে {1}","$ from {} by @":"{}-এর কাছে $, @-এর মধ্যে","# day(s) left":"# দিন বাকি"}});
  assert.equal(x.t(me("A")+" of "+me("B")+" paid"),"মোট B, দিয়েছে A");assert.equal(x.t("৳50 from "+me("Mim")+" by 5 Jan"),"Mim-এর কাছে ৳৫০, ৫ জানুর মধ্যে");
  assert.equal(x.t("1 day left"),"১ দিন বাকি");assert.equal(x.t("4 days left"),"৪ দিন বাকি");
});
// a text of the app: Bangla for all of it, but for names like Google, PDF or bKash
const EN=/^(?:Sign|in|out|MoTa|PIN|PDF|SMS|EMI|FDR|DPS|CSV|Excel|Google|Drive|Sheets|Gmail|Gemini|Claude|Ollama|AI|API|bKash|Nagad|Rocket|Upay|Pathao|Steadfast|RedX|Facebook|WhatsApp|Messenger|Wrapped|Olive|Plum|Orange|Pearl|Chrome|Safari|iPhone|Android|Wi|Fi|GitHub|Firebase|Enter|Esc|OK|QR|URL|json|Share|Install|app|Add|to|Home|Screen|Save|as|Allow|CNG|Cox|Bazar|Rafi|Rahim|Sadia|Nayeem|ATM|GB|MB|KB|AM|PM|Banglish|JPG|Uber|Foodpanda|Netflix|Daraz|Jan|x|lunch|MRP|BDT|City|Bank|Visa|BRAC|DBBL|Tk|TK)$/;
const latin=s=>(s.replace(/<[^>]+>/g," ").match(/[A-Za-z]+/g)||[]).filter(w=>!EN.test(w));
const all=(l,what)=>{const bad=[];for(const s of l){if(!s||!/[A-Za-z]{3}/.test(s))continue;const o=t(s);if(!/[\u0980-\u09ff]/.test(o)&&latin(o).length||latin(o).length>2)bad.push(s+" => "+o)}assert.deepEqual(bad.slice(0,6),[],what)};
test("every feature in Choose features has its Bangla",()=>{
  const rows=[.../const FEATS=\[([\s\S]*?)\]\];/.exec(app)[1].matchAll(/^\s*\["(\w+)","([^"]+)","([^"]+)"/gm)];assert.ok(rows.length>=15);
  all(rows.map(m=>m[2]),"names");
  for(const m of rows)assert.ok(BN.say[L.keyOf(m[3]+"<1/>")]||BN.say[L.keyOf(m[3])],m[1]+": "+m[3]);
});
test("every help card and all of About the app have their Bangla",()=>{
  const inTags=s=>{let i=0;return s.replace(/<(\/?)b>/g,(x,end)=>end?"</"+i+">":"<"+ ++i+">")},has=new Set(Object.keys(HELP).concat(Object.keys(BN.say),Object.keys(BN.own)));
  const known=s=>has.has(L.keyOf(inTags(s)))||has.has(inTags(s))||t(s.replace(/<\/?b>/g,""))!==s.replace(/<\/?b>/g,"");
  const bad=[];for(const k in HOW){const h=HOW[k];for(const s of [h.lead,h.note,...h.steps.flat(),...h.manage.flat()])if(s&&!known(s))bad.push(k+": "+s)}
  for(const k in ABOUT.N){const n=ABOUT.N[k];for(const s of [n.n,n.lead,...(n.steps||[]).flat()])if(s&&/[A-Za-z]{3}/.test(s)&&!known(s)&&latin(s).length)bad.push("about "+k+": "+s)}
  for(const e of ABOUT.E)for(const s of e.slice(3))if(typeof s==="string"&&/ /.test(s)&&!known(s))bad.push("way: "+s);
  assert.deepEqual(bad.slice(0,8),[]);
});
test("Wrapped: every little thing it counts, and the lines around it, have their Bangla",()=>{
  for(const f of require("../lib/wrapped.js").FUN)assert.deepEqual(latin(t("12 "+f.label+" "+f.emoji)),[],f.label);
  assert.equal(t("You kept 58% · ৳26,132"),"আয়ের ৫৮% হাতে রেখেছেন · ৳২৬,১৩২");
  assert.equal(t("Spending up 46% from November, the same days."),"নভেম্বরের একই কদিনের চেয়ে ৪৬% বেশি খরচ।");
  assert.equal(t("You kept ৳32,100. December cost the most: ৳18,868."),"৳৩২,১০০ হাতে রেখেছেন। সবচেয়ে বেশি খরচ ডিসেম্বর মাসে: ৳১৮,৮৬৮।");
  assert.equal(t("৳5,000 in 2 parts, over 1 month"),"৳৫,০০০, ২ কিস্তিতে, ১ মাসে");
});
test("English loads none of it: the two files are only asked for when the phone is set to Bangla",()=>{
  assert.equal((app.match(/MOTA_JS\(\["lib\/bn\.js","lib\/lang\.js"\]\)/g)||[]).length,1);
  assert.match(app,/if\(localStorage\.getItem\("mota-lang"\)!=="bn"\)return;/);assert.ok(!/bn\.js|lang\.js/.test(read("sw.js")));
});
