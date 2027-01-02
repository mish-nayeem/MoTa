/* MoTa in another language. index.html loads this and the words (lib/bn.js) only when that language is chosen in Settings, so
   nobody else carries it. The app keeps writing its screens in English; what goes into the page is put into Bangla on its way in:

   - Every screen is drawn by setting innerHTML or textContent, so those two (and a few labels) go through here.
   - What people typed themselves goes through esc() in index.html, which marks it, so it's never translated.
   - The words are looked up by their English text, with what changes taken out: # a number, $ money, @ a date, ~ a time and
     {} a name or a note ({?} when it may be missing; (s) is an s that may be missing). A sentence with bold words or a link inside is looked up whole, like "Tap <1>Save</1> to keep it".
   - What has no Bangla stays in English; tests/lang.test.js and the browser tests say which.

   Nothing that is saved changes: amounts, dates and kinds of spending are the same in the account in either language. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else{const L=root.MoTaLang=factory();if(root.MoTaBn&&root.document)L.start(root.MoTaBn)}})(typeof self!=="undefined"?self:this,function(){
"use strict";
const U="\u2063",DIG="০১২৩৪৫৬৭৮৯";
const digits=s=>String(s).replace(/[0-9]/g,d=>DIG[d]),ascii=s=>String(s).replace(/[০-৯]/g,d=>DIG.indexOf(d));
const mark=s=>U+s+U,plain=s=>String(s).split(U).join("");
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],MONL=["January","February","March","April","May","June","July","August","September","October","November","December"],
  BMON=["জানু","ফেব্রু","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টে","অক্টো","নভে","ডিসে"],BMONL=["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"],
  DAY=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],DAYL=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
  BDAY=["রবি","সোম","মঙ্গল","বুধ","বৃহঃ","শুক্র","শনি"],BDAYL=["রবিবার","সোমবার","মঙ্গলবার","বুধবার","বৃহস্পতিবার","শুক্রবার","শনিবার"];
const WORD={};MON.forEach((m,i)=>WORD[m]=BMON[i]);WORD.Sept=BMON[8];MONL.forEach((m,i)=>WORD[m]=BMONL[i]);DAY.forEach((d,i)=>WORD[d]=BDAY[i]);DAYL.forEach((d,i)=>WORD[d]=BDAYL[i]);
const M="(?:"+MONL.concat("Sept",MON).join("|")+")",W="(?:"+DAYL.concat(DAY).join("|")+")";
const DATE=`\\b\\d{4}-\\d{2}-\\d{2}\\b|(?:\\b${W},? )?\\b\\d{1,2} ${M}\\b(?:,? \\d{4}\\b)?|\\b${M} \\d{1,2}\\b(?:, \\d{4}\\b)?|\\b${M}(?: \\d{4})?\\b|\\b${W}\\b`,TIME="\\b\\d{1,2}(?::\\d{2})? ?(?:AM|PM)\\b",MONEY="[−+-]?৳ ?\\d+(?:,\\d+)*(?:\\.\\d+)?",NUM="(?<![A-Z]|[A-Za-z]-[\\d.]*)\\d+(?:[,.:]\\d+)*(?![A-Z])";   // not in a code: K7P 4QX, gemini-3.5
const TOK=new RegExp(`${U}([^${U}]*)${U}|(${DATE})|(${TIME})|(${MONEY})|(${NUM})`,"g");
// one private sign for each kind of thing that changes, so a sentence can be looked up without it
const SIGN={u:"\uE001",d:"\uE002",t:"\uE003",m:"\uE004",n:"\uE005"},ANY=/[\uE001-\uE005]/,SHOW={"\uE001":"{}","\uE002":"@","\uE003":"~","\uE004":"$","\uE005":"#"};
const KIND={"{}":"u","@":"d","~":"t","$":"m","#":"n"},toSign=k=>k.replace(/\{\}|[@~$#]/g,x=>SIGN[KIND[x]]),toShow=k=>k.replace(/[\uE001-\uE005]/g,x=>SHOW[x]);
const date=s=>digits(s.replace(/^(\d{4})-(\d\d)-(\d\d)$/,(x,y,m,d)=>+d+" "+(MON[m-1]||m)+" "+y).replace(/[A-Z][a-z]+/g,w=>WORD[w]||w));
// 10 PM is রাত ১০টা, 8:30 AM is সকাল ৮:৩০
function time(s){
  const[,h,m,x]=/(\d{1,2})(?::(\d{2}))? ?(AM|PM)/.exec(s),H=+h%12+(x==="PM"?12:0);
  const w=H<4?"রাত":H<6?"ভোর":H<12?"সকাল":H<15?"দুপুর":H<18?"বিকেল":H<20?"সন্ধ্যা":"রাত";
  return w+" "+digits(+h)+(m&&m!=="00"?":"+digits(m):"টা");
}
// a sentence, not a name: "{} of {}" isn't tried on it
const HAS=/\b(?:the|you|your|is|are|aren't|isn't|to|from|for|it|its|of|and|each|have|has|with|a|an|or|be|can|this|that|so)\b/;
const DAYM=new RegExp("^[০-৯]+ (?:"+BMON.concat(BMONL).join("|")+")$");   // ১০ ডিসে
function join(w,end){
  if(BMON.includes(w))w=BMONL[BMON.indexOf(w)];   // the short name of a month takes no ending: নভেম্বরের চেয়ে
  const c=plain(w).slice(-1),e=end.slice(1);if(e==="এ"&&DAYM.test(w))return w+" তারিখে";if(!/[\u0980-\u09e5]/.test(c)||/[\u0981\u0983\u09ce\u09cd]/.test(c))return w+end;
  if(e==="কে")return w+e;
  if(/[\u0995-\u09b9\u09bc\u09dc-\u09df]/.test(c))return w+(e==="এর"?"ের":"ে");
  if(c==="ং")return w+(e==="এর"?"য়ের":"য়ে");
  if(/[\u0985-\u0994]/.test(c))return w+(e==="এর"?"য়ের":"তে");
  return w+(e==="এর"?"র":c==="া"?"য়":"তে");
}
function make(dict){
  const say=new Map(),own=new Map(Object.entries(dict.own||{})),pats=[],memo=new Map(),miss=new Map();
  // (s) in the English may be there or not, and {?} is a name's place that can be empty
  const put1=(k,v)=>{
    const s=toSign(k.replace(/\{\?\}/g,"{}"));say.set(s,v);if(!/\{\??\}/.test(k)||/<\d/.test(k))return;
    const lit=s.split(SIGN.u),gap=k.match(/\{\??\}/g);
    // a place right after a word ("day{}", "MoTa{}") can be empty; of two together the first takes all
    const hole=i=>!gap[i]?"":i&&!lit[i]?"(.*?)":lit[i+1]===""&&gap[i+1]?"(.+)":gap[i]==="{?}"||/[A-Za-z.)\uE001-\uE005]$/.test(lit[i])?"(.*?)":"(.+?)";
    pats.push([new RegExp("^"+lit.map((x,i)=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+hole(i)).join("")+"$"),v,lit.join("").length,[...lit].sort((a,b)=>b.length-a.length)[0],lit,lit.join("").replace(/[^A-Za-z]/g,"").length<6]);
  };
  const add=o=>{for(const k in o){const v=o[k];if(k.includes("(s)")){put1(k.replace(/\(s\)/g,""),v);put1(k.replace(/\(s\)/g,"s"),v);continue}
      put1(k,v);if(/^[,·] \S/.test(k)&&/^[,·] /.test(v)&&o[k.slice(2)]==null)put1(k.slice(2),v.slice(2))}   // ", with …" also at the start of a piece
    pats.sort((a,b)=>b[2]-a[2]);memo.clear()};
  add(WORD);add(dict.say||{});
  const ONLY=new RegExp(`^(?:${DATE}|${TIME}|${MONEY}|${NUM})$`);   // a name that is only a date or a number
  // takes out what changes: "Due 5 Jan · ৳200" is "Due @ · $"
  function split(s){const t=[];return{k:s.replace(TOK,(all,u,d,h,m,n)=>{t.push(u!=null?["u",u]:d?["d",d]:h?["t",h]:m?["m",m]:["n",n]);return SIGN[t[t.length-1][0]]}),t}}
  const word=([k,v])=>k==="u"?own.get(v)||(ONLY.test(v)?tr(v):v):k==="x"?v:k==="d"?date(v):k==="t"?time(v):digits(v);
  // puts it back. {} # $ @ ~ take the next one of their kind; a line with only {} takes everything in its order; {2} takes the
  // second thing of any kind. "{}-এর" joins a Bangla word the way it's written: খাবারের, ভাড়ার, but bKash-এর
  function fill(b,t){
    const rest=[...t],mixed=/[@~$#]/.test(b),kind=x=>x[0]==="x"?"u":x[0],next=k=>{const i=mixed?rest.findIndex(x=>kind(x)===k):0;return i<0?null:rest.splice(i,1)[0]};
    return b.replace(/(\{(\d+)\}|\{\}|[@~$#])(-(?:এর|এ|কে)(?![\u0980-\u09ff]))?/g,(all,x,i,end)=>{const y=i?t[i-1]:next(KIND[x]);return y?end?join(word(y),end):word(y):""});
  }
  // "<1>$</1> of <2>$</2>" may come out as "<2>$</2>-এর <1>$</1>": what's inside a tag stays with it. Gives each its number, {2}
  function inTags(k,b){
    const each=(s,f)=>{let tag=0;return s.replace(/<(\/?)(\d+)(\/?)>|\{\d*\}|[@~$#\uE001-\uE005]/g,(x,a,n,c)=>{if(n){if(!c)tag=a?0:n;return x}return f(x,tag)})};
    const l=[],any=!/[@~$#]/.test(b);each(k,(x,tag)=>{l.push({k:Object.keys(SIGN).find(s=>SIGN[s]===x),tag});return x});each(b,x=>{const n=/\d/.exec(x);if(n)l[n[0]-1].used=1;return x});
    return each(b,(x,tag)=>{if(/\d/.test(x))return x;const ok=y=>!y.used&&(any||y.k===KIND[x]);let i=l.findIndex(y=>ok(y)&&y.tag===tag);if(i<0)i=l.findIndex(ok);if(i<0)return"";l[i].used=1;return"{"+(i+1)+"}"});
  }
  const put=(k,t)=>{let i=0;return k.replace(/[\uE001-\uE005]/g,()=>word(t[i++]))};
  // one sentence, or null when there's no Bangla for it. guess: 1 also takes "Loan to {}" for a line whose name wasn't marked,
  // when what's in the name's place is short; 2 whatever is there
  function look(k,t,guess){
    const b=say.get(k)??own.get(k);if(b!=null)return fill(b,t);
    if(guess)for(const[re,out,,has,lit,weak]of pats){if(!k.includes(has))continue;const m=re.exec(k);if(!m||(guess<2||lit.join("").length<40)&&m.slice(1).some(x=>x.length>60||/ · |\n|[.?!] /.test(x))||weak&&m.slice(1).some(x=>x.length>40||!/: /.test(lit[0])&&/,/.test(x)||HAS.test(x)))continue;
      let at=0,r=0;const args=[];
      for(let g=1;g<m.length;g++){const i=r+lit[g-1].length;for(let n=signs(k.slice(r,i));n--;)args.push(t[at++]);r=i+m[g].length;
        // what's in the name's place: a word the app knows, or as it was written
        const n=signs(m[g]),mine=t.slice(at,at+n);at+=n;args.push(["x",/^(?:e?s|y|ies)$/.test(m[g])&&/[a-z]$/.test(lit[g-1])?"":part(m[g],mine)])}
      args.push(...t.slice(at));return fill(out,args)}
    return null;
  }
  // what's in a name's place: "10 Dec · Bazar · ৳1,200" has a date, a name and money; the name stays as it was written
  const signs=x=>(x.match(/[\uE001-\uE005]/g)||[]).length;
  // money and full dates are always the app's; a plain number can be part of a name (Rafi 2)
  function kept(p,m){
    let i=0;const r=p.replace(/[\uE001-\uE005]/g,()=>m[i++][1]),w=word(["u",r]);
    return w!==r?w:/[\uE002\uE004]/.test(p)?put(p,m.map(x=>x[0]==="n"||x[0]==="d"&&!/\d/.test(x[1])?["x",x[1]]:x)):r;
  }
  function part(k,t){
    if(!/[A-Za-z\u0980-\u09ff]/.test(k))return put(k,t);
    if(say.has(k))return look(k,t);
    if(/[.?!] /.test(k)){const lost=[],r=line(k,t,lost);if(!lost.length)return r}
    // a list: lent ৳200, got back ৳50 / Food, Shopping and Transport
    const and=/ and /.test(k)&&!HAS.test(k.replace(/ and /g," ")),ps=k.split(and?/(^[ ,·(—;:.]+| · |, and | and |, )/:/(^[ ,·(—;:.]+|[.)]+$| · |, | \()/);let at=0,known=true,out="";
    for(let i=0;i<ps.length;i++){
      if(i%2){at+=signs(ps[i]);out+=/ and /.test(ps[i])?" আর ":ps[i];continue}if(!ps[i])continue;
      let r=null,j=ps.length-1;for(;j>=i;j-=2){const p=ps.slice(i,j+1).join("");if(!i&&j===ps.length-1&&i!==j)continue;r=look(p,t.slice(at,at+signs(p)),1);if(r!=null){at+=signs(p);i=j;break}}
      if(r==null){const p=ps[i],m=t.slice(at,at+signs(p));at+=m.length;r=kept(p,m);if(LET.test(p)&&!own.has(p))known=false}
      out+=r;
    }
    return known?out:look(k,t,1)??out;
  }
  const LET=/[A-Za-z]{2}|e\.g\./;
  // a line: whole, without its last sign, or piece by piece (Food · 5 Jan, two sentences, a list)
  function line(k,t,lost){
    if(!LET.test(k))return say.has(k)?look(k,t):put(k,t);   // "2 h" is a word too
    let r=look(k,t,1);if(r!=null)return r;
    const e=/^([+✓✕‹›→←•·(“"']* ?)([^]*?)( ?[.…:,·)”"'!?›→✓]*)$/.exec(k);
    if(e&&(e[1]||e[3])&&e[2]&&!ANY.test(e[1]+e[3])&&LET.test(e[2])){r=look(e[2],t,1);if(r!=null)return e[1]+r+e[3].replace(/^\.$/,"।")}
    // "Left out — Transfer ৳500: You have no accounts. Add one." is a name and then something known whole
    for(const m of k.matchAll(/: | — /g)){const a=k.slice(0,m.index),b=k.slice(m.index+m[0].length),n=(a.match(/[\uE001-\uE005]/g)||[]).length;if(!/[.?!] /.test(b))break;
      const y=look(b,t.slice(n),2);if(y!=null){const miss=[],x=line(a,t.slice(0,n),miss);return(miss.length?part(a,t.slice(0,n)):x)+m[0]+y}}
    let best=null;
    for(const sep of [/( · | \| |\n)/,/((?<=[.?!…]) +)/,/( → )/,/(: | – |; )/,/(, )/]){
      const ps=k.split(sep);if(ps.length<3)continue;let at=0,out="";const miss=[],many=/<=/.test(sep.source),take=p=>{const n=(p.match(/[\uE001-\uE005]/g)||[]).length,r=t.slice(at,at+n);at+=n;return r};
      for(let i=0;i<ps.length;i++){
        if(i%2){take(ps[i]);out+=ps[i];continue}
        // several sentences that are known together
        if(many){let hit=false;for(let j=ps.length-1;j>i;j-=2){if(!i&&j===ps.length-1)continue;const p=ps.slice(i,j+1).join(""),was=at,r=look(p,take(p),1);if(r!=null){out+=r;i=j;hit=true;break}at=was}if(hit)continue}
        out+=line(ps[i],take(ps[i]),miss);
      }
      if(!miss.length)return out;if(!best||miss.length<best[1].length&&sep.source.length>9)best=[out,miss];
      if(sep.source.startsWith("( · "))break;
    }
    r=look(k,t,2);if(r!=null)return r;
    if(best&&/ · |\n/.test(k)){lost.push(...best[1]);return best[0]}
    lost.push(k);return put(k,t);
  }
  function tr(s){
    if(typeof s!=="string")return s;if(!/[A-Za-z0-9\u2063]/.test(s))return s;
    const c=memo.get(s);if(c!=null&&!L.on)return c;
    // a message of several lines, line by line (in a screen's own markup a new line begins with spaces, and is only a space)
    if(/\S *\n(?! )/.test(s)&&/\n+(?! )\S/.test(s)){const r=s.split(/(\n+)/).map((x,i)=>i%2?x:tr(x)).join("");memo.set(s,r);return r}
    const a=/^(\s*)([^]*?)(\s*)$/.exec(s),{k,t}=split(a[2].replace(/\s+/g," ")),lost=[],r=a[1]+line(k,t,lost)+a[3];
    if(L.on)for(const x of lost)note(x,a[2]);
    if(memo.size>4000)memo.clear();memo.set(s,r);return r;
  }
  const note=(k,s)=>{const x=toShow(k);if(!miss.has(x)){miss.set(x,plain(s));if(L.on)L.on(x,plain(s))}};

  /* ---------- the page ---------- */
  const ATTR=["aria-label","title","placeholder","alt","data-old"],SKIP={SCRIPT:1,STYLE:1,CODE:1},FLOW={B:1,STRONG:1,EM:1,I:1,SPAN:1,SMALL:1,A:1,BR:1,U:1,BUTTON:1};
  function attrs(el){
    for(const a of [...el.attributes]){
      let v=a.value;if(!v)continue;
      if(ATTR.includes(a.name))v=tr(v);
      if(v.includes(U))v=plain(v);if(v!==a.value)el.setAttributeNS(a.namespaceURI,a.name,v);
    }
  }
  // words with bold ones or a link among them, as one sentence
  function whole(el){
    const kids=[...el.childNodes].filter(n=>n.nodeType===3?n.data:n.nodeType===1);if(kids.length<2||!kids.some(n=>n.nodeType===3&&LET.test(plain(n.data))))return false;
    if(!kids.every(n=>n.nodeType===3||FLOW[n.tagName]))return false;
    let src="",i=0;const els=[];
    for(const n of kids){if(n.nodeType===3){src+=n.data;continue}els.push(n);i++;const simple=[...n.childNodes].every(c=>c.nodeType===3)&&n.firstChild;src+=simple?`<${i}>${n.textContent}</${i}>`:`<${i}/>`}
    // the numbers of the tags aren't numbers of the sentence
    const tag=src.replace(/<(\/?)(\d+)(\/?)>/g,(x,a,n,b)=>a?String.fromCharCode(0xE200+ +n):b?String.fromCharCode(0xE300+ +n):String.fromCharCode(0xE100+ +n)),{k,t}=split(tag.replace(/\s+/g," ").trim());
    const key=k.replace(/[\uE100-\uE3FF]/g,c=>{const x=c.charCodeAt(0),n=x&255;return x<0xE200?`<${n}>`:x<0xE300?`</${n}>`:`<${n}/>`});
    const b=say.get(key);
    if(b==null){if(L.on&&LET.test(key.replace(/<[^>]*>/g,"")))L.whole=[toShow(key),plain(src)];return false}
    const f=document.createDocumentFragment(),out=fill(inTags(key,b).replace(/<(\/?)(\d+)(\/?)>/g,(x,a,n,c)=>a?String.fromCharCode(0xE200+ +n):c?String.fromCharCode(0xE300+ +n):String.fromCharCode(0xE100+ +n)),t);
    const lead=/^\s/.test(src)?" ":"",tail=/\s$/.test(src)?" ":"",re=/([\uE100-\uE1FF])([^\uE200-\uE2FF]*)[\uE200-\uE2FF]|([\uE300-\uE3FF])|([^\uE100-\uE3FF]+)/g;let m;if(lead)f.append(lead);
    while(m=re.exec(out)){if(m[4]){f.append(m[4]);continue}const n=els[((m[1]||m[3]).charCodeAt(0)&255)-1];if(!n)continue;if(m[1]){attrs(n);set.text.call(n,plain(m[2]))}else walk(n);f.append(n)}
    if(tail)f.append(tail);el.replaceChildren(f);return true;
  }
  function walk(el){
    if(SKIP[el.tagName])return;
    if(el.tagName==="TEXTAREA"){attrs(el);const v=el.firstChild;if(v&&v.data.includes(U))v.data=plain(v.data);return}
    if(el.tagName==="OPTION"&&!el.hasAttribute("value"))el.setAttribute("value",plain(el.textContent).trim());
    if(el.dataset&&el.dataset.fill&&el.dataset.v==null)el.dataset.v=plain(el.textContent);
    attrs(el);
    L.whole=null;if(whole(el))return;const w=L.whole;L.whole=null;
    let bad=false;const keep=L.on;if(w)L.on=()=>{bad=true};
    for(const n of [...el.childNodes])if(n.nodeType===3){const v=plain(tr(n.data));if(v!==n.data)n.data=v}
    L.on=keep;if(w&&bad&&keep){if(!miss.has(w[0])){miss.set(w[0],w[1]);keep(w[0],w[1])}}
    for(const n of [...el.children])walk(n);
    if(el.dataset&&el.dataset.kw!=null)el.dataset.kw+=" "+el.textContent.toLowerCase();
  }
  const set={};
  // from here on, what the app writes into the page arrives in Bangla
  function install(){
    const E=Element.prototype,N=Node.prototype,d=(o,k)=>Object.getOwnPropertyDescriptor(o,k),html=d(E,"innerHTML"),text=d(N,"textContent"),outer=d(E,"outerHTML"),ins=E.insertAdjacentHTML,at=E.setAttribute;
    set.text=text.set;
    const boxes=h=>h.replace(/<input\b[^>]*>/g,plain);   // what's in a box is a value (a date has to be one as it's read), not words
    const made=(el,h)=>{const x=el.cloneNode(false);html.set.call(x,boxes(h));for(const n of [...x.childNodes])if(n.nodeType===1)walk(n);else if(n.nodeType===3)n.data=plain(n.data);return x};
    Object.defineProperty(E,"innerHTML",{...html,set(v){
      v=String(v??"");if(SKIP[this.tagName]||this.tagName==="TEMPLATE"||!/[A-Za-z0-9]/.test(v))return html.set.call(this,plain(v));
      const x=this.cloneNode(false);html.set.call(x,boxes(v));const y=document.createElementNS(x.namespaceURI,x.localName);y.append(...x.childNodes);walk(y);this.replaceChildren(...y.childNodes)}});
    Object.defineProperty(E,"outerHTML",{...outer,set(v){const p=this.parentNode;if(!p)return;const x=made(p,String(v));this.replaceWith(...x.childNodes)}});
    E.insertAdjacentHTML=function(w,h){const x=made(/^(before|after)(begin|end)$/.test(w)&&w!=="beforebegin"&&w!=="afterend"?this:this.parentNode,String(h)),l=[...x.childNodes];w==="beforebegin"?this.before(...l):w==="afterend"?this.after(...l):w==="afterbegin"?this.prepend(...l):this.append(...l)};
    Object.defineProperty(N,"textContent",{...text,set(v){text.set.call(this,v==null||this.nodeType!==1||SKIP[this.tagName]||this.tagName==="TEXTAREA"?v:plain(tr(String(v))))}});
    E.setAttribute=function(k,v){return at.call(this,k,ATTR.includes(k)?plain(tr(String(v))):v)};
    for(const C of [HTMLInputElement,HTMLTextAreaElement]){const p=d(C.prototype,"placeholder");Object.defineProperty(C.prototype,"placeholder",{...p,set(v){p.set.call(this,plain(tr(String(v))))}})}
    // a Bangla keyboard gives ২৫০: an amount box holds 250, before anything reads it; so do shares after names (রাফি ৫০, মিম)
    document.addEventListener("input",e=>{const x=e.target;if(!/^(?:decimal|numeric)$/.test(x.inputMode||"")&&x.name!=="members"||!/[০-৯]/.test(x.value))return;const at=x.selectionStart;x.value=ascii(x.value);try{x.setSelectionRange(at,at)}catch(err){}},true);
    document.body&&walk(document.body);
  }
  const t=s=>plain(tr(String(s??"")));
  // Bangla only when there is one for all of it, else as it was written
  const either=s=>{s=String(s??"");const lost=[],{k,t}=split(s.replace(/\s+/g," ").trim());if(own.has(s))return own.get(s);const r=line(k,t,lost);return lost.length?s:plain(r)};
  return{t,either,add,install,miss,has:k=>say.has(toSign(k)),own,size:()=>say.size};
}
// the text a line is looked up by, as it's written in lib/bn.js
function keyOf(s){const g=[];return String(s).replace(/<\/?\d+\/?>/g,x=>{g.push(x);return"\uE0FF"}).replace(TOK,(all,u,d,h,m,n)=>u!=null?"{}":d?"@":h?"~":m?"$":"#").replace(/\s+/g," ").replace(/\uE0FF/g,()=>g.shift())}
const L={U,keyOf,digits,ascii,mark,plain,make,date,time,on:null,
  start(dict){const x=make(dict);Object.assign(L,{t:x.t,either:x.either,add:x.add,install:x.install,miss:x.miss,own:x.own})}};
return L;
});
