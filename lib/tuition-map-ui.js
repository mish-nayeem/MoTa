/* MoTa Tuition: the way with the traffic, on screen. lib/tuition-ui.js makes it and hands over what it works with (M) and its own helpers (U).
   The asking is in lib/tuition-map.js. Off until the user turns it on. The Google key, how they travel and the point of their own home are
   kept on this phone only; what Google answers is kept nowhere: it's in `res` and `legs` until the page closes */
window.MoTaTuitionMapUI=function(M,U){
  "use strict";
  const T=window.MoTaTuition,P=window.MoTaTuitionPlan,G=window.MoTaTuitionMap,{esc,today,st,store,toast,showSheet,closeSheet,formHead}=M;
  const KEY=()=>"mota-maps-"+(store.uid||"");
  let mem=null,memK="";
  const conf=()=>{if(!mem||memK!==KEY()){memK=KEY();try{mem=JSON.parse(localStorage.getItem(memK)||"null")||{}}catch(e){mem={}}}return mem};
  const keep=o=>{mem=Object.assign({},conf(),o);for(const k in mem)if(mem[k]==null||mem[k]==="")delete mem[k];try{localStorage.setItem(KEY(),JSON.stringify(mem))}catch(e){}};
  const S=G.make({fetch:(u,o)=>fetch(u,o),geo:navigator.geolocation,key:()=>conf().key||""});
  const on=()=>!!conf().on,ready=()=>on()&&!!conf().key&&!st.readOnly,nowM=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()},going=()=>M.ofType("student").filter(s=>!(s.till&&s.till<today()));
  const atOf=(d,m)=>{const[y,mo,da]=d.split("-").map(Number);return new Date(y,mo-1,da,0,m).getTime()};

  const style=document.createElement("style");style.id="tmapCss";style.textContent=`
.tway{display:flex;flex-direction:column;gap:12px;padding:15px 16px 14px 18px;border-radius:20px;background:color-mix(in srgb,var(--ink) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 13%,transparent)}
.tway .who{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:16px}.tway .who b{font-size:17.5px;font-weight:560;overflow-wrap:anywhere}.tway .who span{white-space:nowrap;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}
.tway .big{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 10px;margin:0}.tway .big b{font-size:34px;font-weight:600;line-height:1.1;letter-spacing:-.02em}.tway .big span{font-size:16px}
.tway p{margin:0;font-size:15.5px;line-height:1.4;overflow-wrap:anywhere}.tway .sm{font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.tway .bad{color:var(--warn)}.tway .lv{font-size:17px;font-weight:540}
.tway .do{display:flex;flex-wrap:wrap;gap:8px}.tway .do .btn{flex:1;min-width:max-content;white-space:nowrap;padding-inline:14px;text-align:center;text-decoration:none}
.tway .ft{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:-6px 0 -8px}.tway .ft .link{min-height:44px;padding:0;white-space:nowrap}
.tway .to{display:flex;gap:6px;overflow-x:auto;margin:0 -16px 0 -18px;padding:2px 16px 2px 18px;scrollbar-width:none}.tway .to::-webkit-scrollbar{display:none}.tway .to .chip{flex:none}
.tpin{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}.tpin input{min-width:0}.tpin .btn{display:flex;align-items:center;justify-content:center;white-space:nowrap;padding-inline:14px;text-decoration:none;color:var(--ink)}.tpin~small,.tkey small{display:block;margin-top:6px;font-size:14px;line-height:1.4;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}`;
  document.head.appendChild(style);

  /* ---------- the card: how long it takes now ---------- */
  const res={},legs={};   // student id -> {r, err}; "day|a>b" -> a way with the traffic of that hour
  let busy="",pick="",perm="",lastErr=0;
  // today's classes that are still to come. One that began more than a quarter of an hour ago has the user in it already
  const todays=()=>{const n=nowM();return P.day(going(),today()).timed.filter(x=>!x.took&&x.a>n-15)};
  const next=()=>{const x=todays()[0];return x?{s:x.s,x}:null};
  const target=()=>{const p=pick&&going().find(s=>s.id===pick);return p?{s:p,x:todays().find(y=>y.s===p)||null}:next()};
  function card(){
    const l=going(),known=l.filter(G.where);if(st.readOnly||!l.length)return"";
    setTimeout(auto,0);
    if(!on())return`<button type="button" class="tgoplan" data-x="tuition:m-open:"><b>How long is the way now?</b><small>With location on, the map tells you, traffic and all</small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5l7 7-7 7"/></svg></button>`;
    const t=target(),chips=known.length>1||known.length&&!t?`<div class="to" role="group" aria-label="To whose home">${known.map(s=>`<button type="button" class="chip sel" data-x="tuition:m-pick:${esc(s.id)}" aria-pressed="${!!t&&t.s===s}">${esc(s.name)}</button>`).join("")}</div>`:"";
    const foot=at=>`<div class="ft"><span class="sm">${at?"Google Maps, "+P.clock(new Date(at).getHours()*60+new Date(at).getMinutes()):""}</span><button type="button" class="link" data-x="tuition:m-open:">Map settings</button></div>`;
    if(!t)return`<section class="tway" aria-live="polite"><div class="who"><b>The way now</b></div><p class="sm">${known.length?"No class is left today. Pick whose home to see the way.":"Write where your students live, in Schedule, to see the way."}</p>${chips}${foot()}</section>`;
    const w=G.where(t.s),head=`<div class="who"><b>To ${esc(t.s.name)}'s home</b>${t.x?`<span class="num">${P.clock(t.x.a)}</span>`:""}</div>`;
    if(!w)return`<section class="tway" aria-live="polite">${head}<p class="sm">MoTa doesn't know where this home is yet.</p>${chips}<div class="do"><button type="button" class="btn" data-x="tuition:s-home:${esc(t.s.id)}">Write where it is</button></div>${foot()}</section>`;
    const open=`<a class="btn ghost" href="${esc(G.link(w,conf().mode))}" target="_blank" rel="noopener noreferrer">Google Maps</a>`,one=res[t.s.id]||{},r=one.r;
    if(!conf().key)return`<section class="tway" aria-live="polite">${head}<p class="sm">Google Maps shows the way with the traffic. To see the time right here, add a key in Map settings.</p>${chips}<div class="do">${open}</div>${foot()}</section>`;
    let mid;
    if(busy===t.s.id)mid=`<p class="sm">Looking at the road…</p>`;
    else if(one.err)mid=`<p class="bad">${G.SAY[one.err]||G.SAY.other}</p>`;
    else if(r&&r.here)mid=`<p class="lv">You're there</p>`;
    else if(r){const c=G.forClass(r,t.x?t.x.a:null,nowM());mid=`<p class="big"><b class="num">${P.lenText(r.min)}</b><span>${conf().mode==="WALK"?"on foot":G.heavy(r)?"now, the traffic is heavy":"now, with the traffic"}</span></p>
      <p class="sm">${[r.min!==r.usual&&conf().mode!=="WALK"?"Without traffic "+P.lenText(r.usual):"",r.km+" km",r.via?"by "+esc(r.via):"",w.about?"to somewhere in "+esc(w.area):""].filter(Boolean).map(x=>`<span>${x}</span>`).join(", ")}</p>${conf().mode==="TWO_WHEELER"?`<p class="sm">Google is still testing its motorbike roads, so check the way.</p>`:""}
      <p class="lv${c.late?" bad":""}">${c.leave==null?"There by "+P.clock(c.there)+" if you leave now":c.late?"Leave now: you'd be "+P.lenText(c.late)+" late":c.leave-nowM()<=5?"Leave now":"Leave by "+P.clock(c.leave)}</p>`}
    else mid=`<p class="sm">${perm==="denied"?G.SAY.blocked:"Turn on location to see how long it takes from where you are."}</p>`;
    return`<section class="tway" aria-live="polite">${head}${mid}${chips}<div class="do"><button type="button" class="btn" data-x="tuition:m-look:${esc(t.s.id)}"${busy?" disabled":""}>${r||one.err?"Look again":"Turn on location"}</button>${open}</div>${foot(r&&r.at)}</section>`;
  }
  const paint=()=>{const e=document.querySelector(".tway");if(e&&document.contains(e))M.render()};
  // the road to a student's home from where the phone is. Google is asked; what comes back is only shown
  async function look(s){
    const w=G.where(s);if(!w)throw new G.MapError("noroad");if(!conf().key)throw new G.MapError("nokey");
    const from=await S.here();perm="granted";if(w.pin&&G.apart(from.pin,w.pin)<G.AT+Math.min(from.near,150))return{here:true,min:0,usual:0,km:0,via:"",at:Date.now()};
    return S.road(from,w,{mode:conf().mode});
  }
  async function show(id){
    const s=U.find(id);if(!s||busy)return;busy=id;paint();
    try{res[id]={r:await look(s)};lastErr=0}catch(e){res[id]={err:e.code||"other"};lastErr=Date.now();if(e.code==="blocked")perm="denied"}
    busy="";paint();
  }
  /* as soon as location is allowed: the next class of today is looked up by itself, and again when what's there is old. It's only while
     the card is on the screen, and never asks for the permission: that comes with a tap */
  let asked=false;
  async function auto(){
    if(!ready()||busy||document.hidden||!document.querySelector(".tway"))return;
    if(!asked&&navigator.permissions&&navigator.permissions.query){asked=true;try{const p=await navigator.permissions.query({name:"geolocation"});perm=p.state;p.onchange=()=>{perm=p.state;lastErr=0;if(perm==="granted")for(const k in res)if(res[k].err)delete res[k];paint();auto()}}catch(e){}if(busy)return}
    if(perm!=="granted")return;const t=target(),o=t&&res[t.s.id];if(!t||!G.where(t.s))return;
    if(o&&(o.r?Date.now()-o.r.at<5*60e3:Date.now()-lastErr<60e3))return;show(t.s.id);
  }
  // back from another app, or from the phone's own panel where Location was turned on. Not right after a try that failed: closing the
  // phone's "turn on location" question comes back here too, and it would be asked again and again
  const back=()=>{if(!document.hidden&&document.querySelector(".tway")&&Date.now()-lastErr>3000){lastErr=0;auto()}};
  document.addEventListener("visibilitychange",back);window.addEventListener("focus",back);

  /* ---------- a day's roads ---------- */
  const spot=(l,id)=>id===P.HOME?G.isPin(conf().home)?{pin:conf().home}:null:G.where(l.find(s=>s.id===id));
  const roads=d=>(a,b)=>{const x=legs[d+"|"+a+">"+b]||legs[d+"|"+b+">"+a];return x&&Date.now()-x.at<30*60e3&&x.mode===(conf().mode||"DRIVE")?x:null};
  const canDay=(d,ids)=>{const l=going();return ready()&&d>=today()&&[P.HOME,...ids].filter(x=>spot(l,x)).length>1};
  /* pairs: [[a, b, the minute they leave a]]. Everything is asked at the same time; what was found is used even when one of them fails */
  async function load(d,pairs){
    const l=going(),todo=pairs.map(([a,b,m])=>[a,b,m,spot(l,a),spot(l,b)]).filter(x=>x[3]&&x[4]&&!roads(d)(x[0],x[1]));let err="";
    await Promise.all(todo.map(async([a,b,m,x,y])=>{try{const r=await S.road(x,y,{mode:conf().mode,at:atOf(d,m)});legs[d+"|"+a+">"+b]={min:r.min,km:r.km,live:true,at:r.at,mode:conf().mode||"DRIVE"}}catch(e){err=e.code||"other"}}));
    if(err)toast(G.SAY[err]||G.SAY.other,{err:true});return!err;
  }
  async function loadDay(d){
    const t=P.day(going(),d).timed.filter(x=>x.a!=null),p=[];if(!t.length)return;
    t.forEach((x,i)=>p.push(i?[t[i-1].s.id,x.s.id,t[i-1].b]:[P.HOME,x.s.id,Math.max(0,x.a-30)]));p.push([t[t.length-1].s.id,P.HOME,t[t.length-1].b]);
    if(await load(d,p)&&roads(d)(t[0].s.id,t.length>1?t[1].s.id:P.HOME))toast("The times are from the map now",{ok:true});M.render();
  }
  // every way between the ones to be arranged, each asked once
  const loadAll=(d,ids,m)=>load(d,ids.flatMap((a,i)=>[[P.HOME,a,m]].concat(ids.slice(i+1).map(b=>[a,b,m]))));

  /* ---------- a point on the map, in a form ---------- */
  const pinHtml=(id,label,p,here,why)=>`<div class="field"><label for="${id}">${label}</label><div class="tpin"><input id="${id}" autocomplete="off" spellcheck="false" maxlength="900" value="${G.pinText(p)}" placeholder="Paste it here"><button type="button" class="btn ghost" data-here="${id}">${here}</button></div><small>${why}</small><small>Or <a class="link" data-find href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer">open Google Maps</a>, hold your finger on the home until a red pin drops, and copy the numbers from the search box.</small></div>`;
  // the button fills in where the phone is. What was typed: {pin} (null: nothing), or {err}
  function pinWire(sh,err){
    sh.addEventListener("click",async e=>{
      // Google Maps opens at the area that was written
      const f=e.target.closest("[data-find]");if(f){const a=sh.querySelector("#f-place");if(a&&a.value.trim())f.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(a.value.trim());return}
      const b=e.target.closest("[data-here]");if(!b)return;b.disabled=true;err.textContent="";
      try{const p=await S.here();sh.querySelector("#"+b.dataset.here).value=G.pinText(p.pin);if(p.near>150)err.textContent="Your phone is only sure to about "+p.near+" m. Try again outside for a better point."}catch(x){err.textContent=x.message}b.disabled=false});
  }
  const pinRead=i=>{const p=G.readPin(i.value);return p==="short"?{err:"Only Google can open that short link. Open it, press and hold on the home and copy the two numbers."}:p===false?{err:"Paste the two numbers from Google Maps, like 23.8069, 90.3687."}:{pin:p}};

  /* ---------- turning it on ---------- */
  function openMap(){
    const c=conf();let mode=G.mode(c.mode)[0],gone=false;
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:16px">${formHead("Map and traffic","tuitionmap")}
      <label class="row" style="gap:10px;flex-wrap:nowrap"><input type="checkbox" id="f-on"${c.on||c.on==null?" checked":""}> <span>Tell me the way from where I am</span></label>
      <div class="field"><label id="tmM">You go by</label><div class="sel8" role="group" aria-labelledby="tmM">${G.MODES.map(x=>`<button type="button" class="chip sel" data-mode="${x[0]}">${x[1]}</button>`).join("")}</div></div>
      <div class="field tkey"><label for="f-key">Google Maps key</label><div class="${c.key?"":"tpin"}"><input id="f-key" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="${c.key?"Saved, ends in "+esc(c.key.slice(-4)):"Paste it here"}">${c.key?"":`<a class="btn ghost" href="https://developers.google.com/maps/demo-key" target="_blank" rel="noopener noreferrer">Get a free key</a>`}</div><small>${c.key?`<button type="button" class="link" data-nokey>Take the key out</button>`:"Sign in there with your own Gmail and tap Get a Demo Key. It needs no card: if a page asks for one, close it. Without a key, a button opens Google Maps instead."}</small></div>
      ${pinHtml("f-home","Your home (optional)",c.home,"I'm at home","For the way from home to your first class. When you're at home, tap I'm at home.")}
      <p class="phelp" style="margin:0">To find the road, your place and the student's home go to Google Maps. No name, number or money goes. The key and your home's point stay on this phone.</p>
      <div class="err" id="ferr"></div><div class="row spread"><span></span><button class="btn" type="submit">Save</button></div></form>`,sh=>{
      const $=q=>sh.querySelector(q),err=$("#ferr"),paintM=()=>sh.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));paintM();pinWire(sh,err);
      sh.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.mode){mode=b.dataset.mode;paintM()}else if("nokey"in b.dataset){gone=true;$("#f-key").placeholder="Paste it here";b.remove()}});
      $("#frm").onsubmit=async e=>{e.preventDefault();err.textContent="";const h=pinRead($("#f-home"));if(h.err){err.textContent=h.err;return $("#f-home").focus()}
        const key=$("#f-key").value.trim(),b=$("#frm [type=submit]");if(key&&!/^[\w.-]{20,}$/.test(key)){err.textContent=G.SAY.key;return $("#f-key").focus()}
        // a new key is tried once, on a road between two known places in Dhaka, so a wrong one is told here
        if(key){b.disabled=true;try{await G.make({fetch:(u,o)=>fetch(u,o),key:()=>key}).road({pin:{lat:23.7586,lng:90.3898}},{pin:{lat:23.8069,lng:90.3687}},{mode:"DRIVE"})}catch(x){b.disabled=false;err.textContent=x.message;return}b.disabled=false}
        for(const k in res)delete res[k];keep({on:$("#f-on").checked?1:0,mode,home:h.pin,key:key||(gone?"":conf().key)});closeSheet();toast("Saved",{ok:true});M.render();
        const t=target();if(ready()&&t&&G.where(t.s)&&perm!=="denied")show(t.s.id)}},{noFocus:true});
  }

  /* ---------- the agent: "Anika r basay jete kotokkhon lagbe?" ---------- */
  /* id: a student, or "" for the next class. o.from: another student's id, to go from there. o.d: a later day, looked up for the hour
     before that class. {s, r, x: the class, c: what it means for it, from: "here" | "home" | a name}, or {code, s} when it can't */
  async function ask(id,o){
    o=o||{};const l=going(),later=o.d&&o.d>today()?o.d:"",f=o.from&&l.find(s=>s.id===o.from),p=id&&l.find(s=>s.id===id),D=later?P.day(l,later).timed:null,x=later?p?D.find(y=>y.s===p)||null:D[0]||null:null;
    const t=later?p||x?{s:p||x.s,x}:null:p?{s:p,x:todays().find(y=>y.s===p)||null}:next();if(!t)return{code:"none"};
    const w=G.where(t.s),out={s:t.s,x:t.x,w,mode:conf().mode||"DRIVE"};if(!on()||!conf().key)return Object.assign(out,{code:"off"});if(!w)return Object.assign(out,{code:"noplace"});
    try{
      if(f){const a=G.where(f);if(!a)return Object.assign(out,{code:"noplace",s:f});out.r=await S.road(a,w,{mode:out.mode});out.from=f.name}
      else if(later){const h=G.isPin(conf().home),at=Math.max(0,(t.x?t.x.a:17*60)-30);out.r=await S.road(h?{pin:conf().home}:await S.here(),w,{mode:out.mode,at:atOf(later,at)});out.from=h?"home":"here";out.at=at;out.d=later}
      else{out.r=await look(t.s);out.from="here";res[t.s.id]={r:out.r}}
      out.c=G.forClass(out.r,t.x&&!f?t.x.a:null,later?out.at:nowM());out.heavy=G.heavy(out.r);return out;
    }catch(e){return Object.assign(out,{code:e.code||"other",text:e.message})}
  }
  function act(a,v){
    if(a==="open")openMap();else if(a==="pick"){pick=v;M.render()}else if(a==="look")show(v);else if(a==="day")loadDay(v);
  }
  return{card,act,ready,roads,canDay,loadAll,pinHtml,pinWire,pinRead,ask,openMap};
};
