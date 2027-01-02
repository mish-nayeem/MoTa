/* MoTa Tuition: the schedule's screens. lib/tuition-ui.js opens them and hands over what they work with (M) and its own helpers (U).
   The week, the clashes and an order that fits are worked out in lib/tuition-plan.js. It's a page of Tuition: st.project is "~plan" */
window.MoTaTuitionPlanUI=function(M,U){
  "use strict";
  const T=window.MoTaTuition,P=window.MoTaTuitionPlan,{esc,shortD,today,st,store,toast,showSheet,closeSheet,formHead,plural}=M;
  const MON=["January","February","March","April","May","June","July","August","September","October","November","December"],DAY=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const going=()=>M.ofType("student").filter(s=>!(s.till&&s.till<today())),long=d=>d===today()?"Today":DAY[T.weekday(d)]+", "+(+d.slice(8))+" "+MON[+d.slice(5,7)-1];
  const clk=P.clock,range=x=>{const a=clk(x.a),b=clk(x.b);return a.slice(-2)===b.slice(-2)?a.slice(0,-3)+" – "+b:a+" – "+b};
  const arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d<0?"M14.5 5l-7 7 7 7":"M9.5 5l7 7-7 7"}"/></svg>`;
  const MU=U.map,dayP=(l,d)=>P.day(l,d,MU.roads(d));let day="";

  const style=document.createElement("style");style.id="tplanCss";style.textContent=`
.tgoplan{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;align-items:center;width:100%;min-height:68px;padding:12px 16px 12px 18px;border:0;border-radius:20px;text-align:left;color:var(--ink);font:inherit;background:color-mix(in srgb,var(--ink) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 13%,transparent);cursor:pointer}
.tgoplan b{font-size:17.5px;font-weight:560}.tgoplan small{font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink));overflow-wrap:anywhere}.tgoplan small.warn{color:var(--warn)}.tgoplan svg{grid-row:1/3;grid-column:2;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.7}
.twk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.twk button{display:flex;flex-direction:column;align-items:center;gap:1px;min-height:74px;padding:9px 0 8px;border:0;border-radius:16px;background:none;color:color-mix(in srgb,var(--ink) 72%,transparent);font:inherit;cursor:pointer}
.twk i{font-style:normal;font-size:13px}.twk b{font-size:19px;font-weight:520;line-height:1.25}.twk .now b{text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1.5px}.twk s{display:flex;gap:3px;height:6px;margin-top:4px;text-decoration:none}.twk s u{width:5px;height:5px;border-radius:50%;background:currentColor}
.twk .bad:not(.on) s u{background:var(--warn)}.twk .on{color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:var(--ivory)}.twk button:focus-visible,.tgoplan:focus-visible,.tcls>button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.tline{display:flex;flex-direction:column}.tleg{position:relative;padding:9px 0 9px 32px;font-size:14.5px;line-height:1.35;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.tleg::before{content:"";position:absolute;left:10px;top:0;bottom:0;border-left:2px dashed color-mix(in srgb,var(--ink) 26%,transparent)}
.tleg.warn{color:var(--warn)}.tleg.end::after{content:"";position:absolute;left:6px;width:10px;height:10px;border-radius:50%;background:var(--metal);box-shadow:0 0 0 4px var(--page)}.tleg.first::after{top:13px}.tleg.first::before{top:22px}.tleg.last::after{top:13px}.tleg.last::before{bottom:auto;height:14px}
.tcls{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;min-height:70px;padding:10px 12px 10px 16px;border-radius:18px;background:color-mix(in srgb,var(--ink) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 13%,transparent)}.tcls.bad{box-shadow:inset 0 0 0 1.5px var(--warn)}.tcls+.tcls{margin-top:8px}
.tcls>button:first-child{padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:48px}.tcls .h{display:block;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.tcls .t{display:block;font-size:18px;font-weight:560;line-height:1.25;overflow-wrap:anywhere}
.tres{display:flex;flex-direction:column;border-top:1px solid var(--line)}.tres>div{display:grid;grid-template-columns:132px minmax(0,1fr);gap:10px;padding:10px 0;border-bottom:1px solid var(--line);font-size:16px}.tres small{display:block;font-size:13.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.tres b{font-weight:560;overflow-wrap:anywhere}
.tclash{margin:0;font-size:14.5px;line-height:1.4;color:var(--warn)}.tdo{display:flex;flex-wrap:wrap;gap:8px}.tdo:empty{display:none}.tdo .btn{flex:1;min-width:max-content;white-space:nowrap}.tab2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tab2 input{padding-inline:12px 8px;min-width:0}.tfree{margin-top:8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.thow{display:grid;grid-template-columns:minmax(0,1fr) 132px;gap:8px 12px;align-items:center}.thow .field input{padding-block:10px}.thow>label{margin:0;font-size:16px;color:var(--ink);overflow-wrap:anywhere}.tout{display:flex;flex-wrap:wrap;gap:4px 18px}.tout .link{min-height:44px;padding:0}`;
  document.head.appendChild(style);

  /* ---------- the page ---------- */
  const clashT=x=>x.clash==="over"?`Starts ${P.lenText(x.short)} before ${esc(x.prev.s.name)}'s class is over`:`${x.gap} min to get there, the way takes ${x.way.min}`;
  const wayT=w=>w.min+" min"+(w.live?", "+w.km+" km":w.about?" (about, "+w.km+" km)":w.km?", "+w.km+" km":"");
  // what the Tuition page says about it
  function entry(){
    const l=going(),D=dayP(l,today()),bad=P.daysFrom(today(),7).map(d=>dayP(l,d)).filter(x=>x.clashes.length);
    return `<button type="button" class="tgoplan" data-x="tuition:s-open:"><b>Schedule</b><small${bad.length?' class="warn"':""}>${bad.length?(bad[0].d===today()?"A clash today":"A clash on "+DAY[T.weekday(bad[0].d)]):D.timed.length?"Today: "+D.timed.map(x=>clk(x.a)+" "+esc(x.s.name)).join(", "):l.some(s=>(s.slots||[]).some(x=>x.t))?"Days, times and the way between homes":"Set who you teach, on which day, at what time"}</small>${arrow(1)}</button>`;
  }
  function page(){
    const t=today(),l=going(),ro=st.readOnly;if(!day)day=t;const ds=P.weekOf(day),W=ds.map(d=>dayP(l,d)),D=W.find(x=>x.d===day),n=l.reduce((x,s)=>x+(s.days||[]).length,0),last=ds[6],mon=d=>MON[+d.slice(5,7)-1].slice(0,3);
    const homes=l.filter(s=>!s.place&&!P.way(l,P.HOME,s.id)).length,past=day<t;
    return `<div class="pjtop"><button class="back" data-back aria-label="All students">${M.PJ_BACK}</button>${ro||!l.length?"":`<button type="button" class="pjed" data-x="tuition:s-class:|${day}">Add class</button>`}</div>
      <div class="pjhead"><div class="hi" style="justify-content:center"><h1>Schedule</h1>${M.infoBtn("tuitionplan")}</div><div class="pmeta">${plural(l.length,"student","students")}${n?", "+plural(n,"class a week","classes a week"):""}</div></div>
      ${day===t?MU.card():""}
      <section class="psec"><div class="row spread"><h2>${ds.includes(t)?"This week":+ds[0].slice(8)+(mon(ds[0])===mon(last)?"":" "+mon(ds[0]))+" – "+ +last.slice(8)+" "+mon(last)}</h2><div class="tnav"><button type="button" data-x="tuition:s-week:-7" aria-label="Earlier week">${arrow(-1)}</button><button type="button" data-x="tuition:s-week:7" aria-label="Later week">${arrow(1)}</button></div></div>
        <div class="twk" role="group" aria-label="Days">${W.map(x=>`<button type="button" class="${[x.d===day?"on":"",x.d===t?"now":"",x.clashes.length?"bad":""].filter(Boolean).join(" ")}" data-x="tuition:s-day:${x.d}" aria-pressed="${x.d===day}" aria-label="${DAY[T.weekday(x.d)]} ${+x.d.slice(8)}, ${plural(x.n,"class","classes")}${x.clashes.length?", clash":""}"><i>${T.DAY[T.weekday(x.d)]}</i><b class="num">${+x.d.slice(8)}</b><s aria-hidden="true">${"<u></u>".repeat(Math.min(5,x.n))}</s></button>`).join("")}</div></section>
      <section class="psec"><h2>${long(day)}</h2>
        ${D.n?`<div class="tline">${line(D,ro)}</div>`:`<p class="phelp muted">${l.length?"No class this day":"Add your students on the Tuition page first."}</p>`}
        ${D.timed.some(x=>x.way&&x.way.live)?`<p class="phelp muted">The times on the way are from Google Maps, for the traffic at that hour.</p>`:""}
        ${ro||past||!l.length?"":`<div class="tdo">${D.timed.length&&MU.canDay(day,D.timed.map(x=>x.s.id))?`<button type="button" class="btn ghost" data-x="tuition:m-day:${day}">Check the roads</button>`:""}${l.length<2?"":`<button type="button" class="btn ghost" data-x="tuition:s-arrange:${day}">Arrange this day</button>`}</div>`}</section>
      ${l.length?`<section class="psec"><h2>Homes and the way</h2>${homes===l.length?`<p class="phelp">Write how far each home is, and a clash also counts the time on the way.</p>`:""}<div class="list">${l.map(s=>{const w=P.way(l,P.HOME,s.id),k=l.filter(x=>x!==s&&P.way(l,s.id,x.id)).length;
        return`<button type="button" class="item" data-x="tuition:s-home:${esc(s.id)}"${ro?" disabled":""}><div class="main"><div class="t">${esc(s.name)}</div><div class="s">${[s.place?esc(s.place):"",w?wayT(w)+" from home":"",k?"way to "+plural(k,"other","others"):""].filter(Boolean).join(", ")||"Not written yet"}</div></div><div class="amt" aria-hidden="true">›</div></button>`}).join("")}</div></section>`:""}`;
  }
  function line(D,ro){
    const L=[],cls=(x,t)=>`<div class="tcls${x.clash?" bad":""}"><button type="button" data-x="tuition:s-class:${esc(x.s.id)}|${D.d}"${ro?" disabled":""} aria-label="${esc(x.s.name)}, ${t}"><span class="h num">${t}</span><span class="t">${esc(x.s.name)}</span>${x.s.place?`<span class="h">${esc(x.s.place)}</span>`:""}</button>${ro||D.d>today()?"<span></span>":U.tookBtn(x.s,D.d,x.took)}</div>`;
    D.timed.forEach((x,i)=>{
      if(!i&&x.way)L.push(`<div class="tleg end first">Leave home at ${clk(x.leave)}, ${wayT(x.way)}</div>`);
      if(i)L.push(`<div class="tleg${x.clash?" warn":""}">${x.clash?clashT(x):x.way?`${wayT(x.way)} on the way${x.gap>x.way.min?", "+P.lenText(x.gap-x.way.min)+" free":""}`:`${P.lenText(x.gap)} in between, the way isn't written`}</div>`);
      L.push(cls(x,range(x)))});
    if(D.back!=null)L.push(`<div class="tleg end last">Home by ${clk(D.back)}</div>`);
    if(D.none.length&&D.timed.length)L.push('<div style="height:8px"></div>');
    D.none.forEach(x=>L.push(cls(x,"No time yet")));return L.join("");
  }

  /* ---------- one class: who, when, how long ---------- */
  const LENS=[45,60,90,120];
  function openClass(s,d){
    const list=going();if(!list.length)return;
    const now=s&&T.planOn(s,d),own=s&&(s.once||[]).find(o=>o.on===d),wd=T.weekday(d),slot=s&&(s.slots||[]).find(x=>x.d===wd),t0=today();
    // the days that share this time are changed together
    const same=slot?s.slots.filter(x=>x.t===slot.t&&x.m===slot.m&&(s.days||[]).includes(x.d)).map(x=>x.d):[wd];
    let who=s||(list.length===1?list[0]:null),once=!!own,days=new Set(same),t=now&&now.t||"",m=now?now.m:who?T.lenOf(who):60,other=!LENS.includes(m);
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(s?esc(s.name)+"'s class":"New class time","tuitionplan")}
      ${s||list.length===1?"":`<div class="field"><label id="tcW">Student</label><div class="sel8" role="group" aria-labelledby="tcW">${list.map(x=>`<button type="button" class="chip sel" data-who="${esc(x.id)}" aria-pressed="false">${esc(x.name)}</button>`).join("")}</div></div>`}
      <div class="field"><label id="tcO">When</label><div class="sel8" role="group" aria-labelledby="tcO"><button type="button" class="chip sel" data-once="0">Every week</button><button type="button" class="chip sel" data-once="1">One day only</button></div></div>
      <div class="wdays" id="tcD" role="group" aria-label="Days of the week">${T.WEEK.map(x=>`<button type="button" class="chip sel" data-wd="${x}">${T.DAY[x]}</button>`).join("")}</div>
      <div class="field" id="tcX"><label for="f-on">Date</label><input type="date" id="f-on" value="${d}"></div>
      <div class="field"><label for="f-time">Starts at</label><input type="time" id="f-time" value="${t}"></div>
      <div class="field"><label id="tcL">How long</label><div class="sel8" role="group" aria-labelledby="tcL">${LENS.map(x=>`<button type="button" class="chip sel" data-len="${x}">${P.lenText(x)}</button>`).join("")}<button type="button" class="chip sel" data-len="other">Other</button><input id="f-len" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Minutes" placeholder="minutes" value="${other?m:""}"></div></div>
      <div id="tcC" aria-live="polite"></div>
      ${now?`<div class="tout"><button type="button" class="link" data-out="day">No class ${d===t0?"today":"on "+shortD(d)}</button>${!own&&slot?`<button type="button" class="link" data-out="week">Take out of every week</button>`:""}${own?`<button type="button" class="link" data-out="back">${slot?"Back to the usual time":"Take it out"}</button>`:""}</div>`:""}
      <div class="err" id="ferr"></div><div class="row spread"><span></span><button class="btn" type="submit">Save</button></div></form>`,sh=>{
      const $=q=>sh.querySelector(q),li=$("#f-len"),len=()=>{const n=other?M.parseAmt(li.value):m;return Number.isInteger(n)&&n>=10&&n<=360?n:0};
      const next=()=>{const n=len();t=$("#f-time").value;if(!who||!t||!n)return null;const on=$("#f-on").value;
        if(once){if(!on)return null;let x=who;if(s&&on!==d)x=Object.assign({},x,P.setOnce(x,d,(s.days||[]).includes(wd)?{off:true}:null,t0));return Object.assign({on},{set:{once:P.setOnce(x,on,{t,m:n},t0).once}})}
        if(!days.size)return null;let x=Object.assign({},who,s?P.dropWeek(who,same):{});const w=P.setWeek(x,[...days],t,n),set={days:w.days,slots:w.slots};if(own)set.once=P.setOnce(who,d,null,t0).once;return{set}};
      const paint=()=>{
        const on=(q,f)=>sh.querySelectorAll(q).forEach(b=>b.setAttribute("aria-pressed",String(f(b.dataset))));on("[data-who]",x=>who&&x.who===who.id);on("[data-once]",x=>!!+x.once===once);on("[data-wd]",x=>days.has(+x.wd));on("[data-len]",x=>x.len==="other"?other:!other&&+x.len===m);
        $("#tcD").hidden=once;$("#tcX").hidden=!once;li.hidden=!other;
        const n=next(),box=$("#tcC");if(!n)return box.innerHTML="";
        const l=list.map(x=>x.id===who.id?Object.assign({},x,n.set):x),at=once?[n.on]:T.WEEK.filter(x=>days.has(x)),bad=at.map(x=>P.day(l,x)).flatMap(D=>D.clashes.filter(c=>c.s.id===who.id||c.prev.s.id===who.id).map(c=>({d:D.d,c})));
        if(!bad.length)return box.innerHTML="";const b=bad[0],o=b.c.s.id===who.id?b.c.prev:b.c,f=P.free(list,list.find(x=>x.id===who.id),b.d,len(),P.mins(t),b.d===t0?{after:new Date().getHours()*60+new Date().getMinutes()}:null);
        box.innerHTML=`<p class="tclash">${b.c.clash==="over"?`Clashes with ${esc(o.s.name)}, ${range(o)}`:`Too close to ${esc(o.s.name)}, ${range(o)}: the way takes ${b.c.way.min} min`}${typeof b.d==="number"&&at.length>1?" on "+DAY[b.d]:""}</p>${f.length?`<div class="tfree"><span class="muted">Free</span>${f.map(x=>`<button type="button" class="chip" data-at="${P.hhmm(x)}">${clk(x)}</button>`).join("")}</div>`:""}`};
      paint();sh.addEventListener("input",paint);
      sh.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const v=b.dataset;
        if(v.who){who=list.find(x=>x.id===v.who);if(!other&&!$("#f-time").value)m=T.lenOf(who);other=!LENS.includes(m);if(other)li.value=m}
        else if(v.once)once=!!+v.once;else if(v.wd){const x=+v.wd;if(!days.delete(x))days.add(x)}
        else if(v.len){other=v.len==="other";if(!other)m=+v.len;paint();if(other)li.focus();return}
        else if(v.at)$("#f-time").value=v.at;
        else if(v.out){const set=v.out==="week"?P.dropWeek(s,same):P.setOnce(s,d,v.out==="day"?{off:true}:null,t0);if(await U.save(s,set,v.out==="day"?"No class that day":"Saved"))closeSheet();return}
        else return;paint()});
      $("#frm").onsubmit=async e=>{e.preventDefault();const err=$("#ferr"),n=next();
        if(!who)return err.textContent="Pick the student.";if(!$("#f-time").value)return err.textContent="Pick the time it starts.";if(!len())return err.textContent="Write how many minutes, 10 to 360.";
        if(!n)return err.textContent=once?"Pick the date.":"Pick at least one day.";
        if(await U.save(who,n.set,"Saved")){closeSheet();day=once?n.on:days.has(T.weekday(day))?day:P.weekOf(day).find(x=>days.has(T.weekday(x)));M.render()}}},s?undefined:{noFocus:true});
  }

  /* ---------- where they live, and how far that is ---------- */
  function openHome(s){
    const list=going(),to=[[P.HOME,"Your home"]].concat(list.filter(x=>x.id!==s.id).map(x=>[x.id,x.name])),val=id=>{const w=P.way(list,s.id,id);return w?w.about?w.km+" km":w.min+" min":""};
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(esc(s.name)+"'s home","tuitionplan")}
      <div class="field"><label for="f-place">Area</label><input id="f-place" maxlength="80" autocomplete="off" value="${esc(s.place||"")}" placeholder="e.g. Mirpur 10, Dhaka"></div>
      ${MU.pinHtml("f-pin","Exact spot (optional)",s.pin,"I'm here now","Only if the area isn't exact enough. When you're at their home, tap I'm here now.")}
      <p class="phelp" style="margin:0">${MU.ready()?"You can leave these empty: Check the roads, in Schedule, takes the times from the map.":"How long the way takes, like 20 min or 3 km. Leave it empty if you don't know."}</p>
      <div class="thow">${to.map(([id,n],i)=>`<label for="f-w${i}">${id===P.HOME?"From your home":"To "+esc(n)+"'s home"}</label><div class="field"><input id="f-w${i}" data-to="${esc(id)}" maxlength="20" autocomplete="off" value="${val(id)}" placeholder="min or km"></div>`).join("")}</div>
      <div class="err" id="ferr"></div><div class="row spread"><span></span><button class="btn" type="submit">Save</button></div></form>`,sh=>{
      const err=sh.querySelector("#ferr"),pi=sh.querySelector("#f-pin");MU.pinWire(sh,err);
      sh.querySelector("#frm").onsubmit=async e=>{e.preventDefault();err.textContent="";const pin=MU.pinRead(pi);if(pin.err){err.textContent=pin.err;return pi.focus()}let l=list.map(x=>x);const put=(id,o)=>{l=l.map(x=>x.id===id?Object.assign({},x,o):x)},place=sh.querySelector("#f-place").value.trim();
        if(place!==(s.place||""))put(s.id,{place});if(JSON.stringify(pin.pin)!==JSON.stringify(s.pin||null))put(s.id,{pin:pin.pin||undefined});
        for(const i of sh.querySelectorAll("[data-to]")){if(i.value.trim()===val(i.dataset.to))continue;const v=P.readWay(i.value);if(v===false){err.textContent="Write minutes or kilometres, like 20 min or 3 km.";return i.focus()}const r=P.setWay(l,s.id,i.dataset.to,v);put(r.s.id,{ways:r.ways})}
        const ch=l.filter((x,i)=>x!==list[i]);if(ch.length&&!await M.safe(async()=>{for(const x of ch){const d=Object.assign({},x);delete d.id;for(const k in d)if(d[k]===undefined)delete d[k];if(!d.place)delete d.place;if(d.ways&&!d.ways.length)delete d.ways;await store.put(x.id,d)}}))return;
        closeSheet();if(ch.length)toast("Saved",{ok:true})}});
  }

  /* ---------- a day put in order ---------- */
  function openArrange(d){
    const list=going(),D=P.day(list,d),on=D.timed.concat(D.none).filter(x=>!x.took),rest=list.filter(s=>!on.some(x=>x.s===s)&&!(s.classes||[]).includes(d)),add=new Set(),wd=DAY[T.weekday(d)];let fresh=!on.some(x=>x.a!=null),week=false,R=null;
    const first=on.filter(x=>x.a!=null).map(x=>x.a),nowM=()=>{if(d!==today())return 0;const n=new Date();return Math.ceil((n.getHours()*60+n.getMinutes()+5)/15)*15},start=Math.max(nowM(),first.length?Math.min(...first):17*60);
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(d===today()?"Arrange today":"Arrange "+wd,"tuitionplan")}
      ${rest.length?`<div class="field"><label id="taW">Also teach ${d===today()?"today":"that day"}</label><div class="sel8" role="group" aria-labelledby="taW">${rest.map(s=>`<button type="button" class="chip sel" data-add="${esc(s.id)}" aria-pressed="false">${esc(s.name)}</button>`).join("")}</div></div>`:""}
      <div class="sel8" role="group" aria-label="How"><button type="button" class="chip sel" data-fresh="0">Keep my times</button><button type="button" class="chip sel" data-fresh="1">One after another</button></div>
      <div class="tab2"><div class="field"><label for="f-a">Start from</label><input type="time" id="f-a" value="${P.hhmm(start)}"></div><div class="field"><label for="f-b">Finish by</label><input type="time" id="f-b"></div></div>
      <div id="taR" aria-live="polite"></div>
      ${MU.canDay(d,list.map(s=>s.id))?`<button type="button" class="btn ghost" data-roads>Take the way from the map</button>`:""}
      <label class="row" style="gap:8px"><input type="checkbox" id="f-week"> The same every ${wd}</label>
      <div class="err" id="ferr"></div><div class="row spread"><span></span><button class="btn" type="submit">Save</button></div></form>`,sh=>{
      const $=q=>sh.querySelector(q);
      const paint=()=>{sh.querySelectorAll("[data-add]").forEach(b=>b.setAttribute("aria-pressed",String(add.has(b.dataset.add))));sh.querySelectorAll("[data-fresh]").forEach(b=>b.setAttribute("aria-pressed",String(!!+b.dataset.fresh===fresh)));
        const it=on.map(x=>({s:x.s,m:x.m,own:x.a})).concat(rest.filter(s=>add.has(s.id)).map(s=>({s,m:T.lenOf(s),own:null}))),a=P.mins($("#f-a").value),b=P.mins($("#f-b").value),box=$("#taR");
        if(!it.length){R=null;return box.innerHTML=`<p class="phelp muted" style="margin:0">Pick who you teach ${d===today()?"today":"that day"}.</p>`}
        R=P.arrange(list,it,{from:a==null?start:a,until:b,fresh,roads:MU.roads(d)});
        box.innerHTML=`<div class="tres">${R.list.map((x,i)=>`<div><span class="num">${range(x)}</span><span><b>${esc(x.s.name)}</b>${x.moved?`<small>was ${clk(x.own)}</small>`:""}${i||x.way?`<small>${x.way?wayT(x.way)+" on the way":"The way isn't written: "+P.GUESS+" min is left"}</small>`:""}</span></div>`).join("")}</div>
          <p class="phelp" style="margin:8px 0 0">${[R.leave!=null?"Leave home at "+clk(R.leave):"",R.home!=null?"Home by "+clk(R.home):"Done at "+clk(R.end)].filter(Boolean).join(". ")}</p>${R.list.some(x=>x.way&&x.way.live)?`<p class="phelp muted" style="margin:4px 0 0">The times on the way are from Google Maps, for the traffic at that hour.</p>`:""}${R.late?`<p class="tclash">They don't all fit. Move one to another day.</p>`:""}`};
      paint();sh.addEventListener("input",paint);
      sh.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;if("roads"in b.dataset){const ids=R?R.list.map(x=>x.s.id):[];if(!ids.length)return;b.disabled=true;await MU.loadAll(d,ids.slice(0,6),P.mins($("#f-a").value)??start);b.disabled=false;
        // today: the first one can't start before there's time to get there
        paint();const n=new Date(),now=n.getHours()*60+n.getMinutes();if(d===today()&&R&&R.leave!=null&&R.leave<now)$("#f-a").value=P.hhmm(Math.ceil((now+R.list[0].way.min)/15)*15)}else if(b.dataset.add){if(!add.delete(b.dataset.add))add.add(b.dataset.add)}else if(b.dataset.fresh)fresh=!!+b.dataset.fresh;else return;paint()});
      $("#frm").onsubmit=async e=>{e.preventDefault();if(!R)return $("#ferr").textContent="Pick at least one student.";week=$("#f-week").checked;
        const ch=R.list.map(x=>{const t=P.hhmm(x.a),p=T.planOn(x.s,d),w=(x.s.slots||[]).find(y=>y.d===T.weekday(d)),inWeek=(x.s.days||[]).includes(T.weekday(d));if(week)return inWeek&&w&&w.t===t&&w.m===x.m&&!(p&&p.once)?null:[x.s,Object.assign({},P.setWeek(x.s,[T.weekday(d)],t,x.m),P.setOnce(x.s,d,null,today()))];return p&&p.t===t&&p.m===x.m?null:[x.s,P.setOnce(x.s,d,{t,m:x.m},today())]}).filter(Boolean);
        if(ch.length&&!await M.safe(async()=>{for(const[s,o]of ch){const x=Object.assign({},s,o);delete x.id;for(const k in x)if(x[k]===undefined||["once","slots","days"].includes(k)&&!x[k].length&&!(s[k]||[]).length)delete x[k];await store.put(s.id,x)}}))return;
        closeSheet();toast(ch.length?"Saved":"It fits already",{ok:true})}},{noFocus:true});
  }

  function act(a,v){
    if(a==="open"){M.go("next");day=today();st.project="~plan";window.scrollTo(0,0);return M.render()}
    if(a==="day"){day=v;return M.render()}
    if(a==="week"){let d=new Date(Date.parse(day+"T00:00:00Z")+ +v*864e5).toISOString().slice(0,10);const w=P.weekOf(d);if(w.includes(today()))d=today();day=d;return M.render()}
    const[id,x]=v.split("|"),s=U.find(id);
    if(a==="class")openClass(s||null,x);else if(a==="home"&&s)openHome(s);else if(a==="arrange")openArrange(v);
  }
  // on the Tuition page it's there for those who wrote a time or a home
  const now=()=>going().some(s=>s.place||s.pin||(s.slots||[]).some(x=>x.t)||(s.once||[]).some(x=>x.t))?MU.card():"";
  return{page,entry,now,act,range,clashT};
};
