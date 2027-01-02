/* MoTa Tasks: the screens. index.html loads this after lib/tasks.js and lib/task-row.js when Tasks is on, and hands over what it
   works with (M). What a task is, how it repeats and how a typed line is read is in lib/tasks.js. Tasks of live rooms
   (lib/room-tasks.js) that are yours, or nobody's yet, are listed here with your own. */
window.MoTaTasksUI=function(M){
  "use strict";
  const T=window.MoTaTasks,K=window.MoTaTaskRow(M),{esc,escT,tk,today,st,store,toast,showSheet,closeSheet,formHead,plural,ofType}=M;
  const find=id=>M.entries().find(e=>e.id===id&&e.type==="task"),own=()=>ofType("task"),room=()=>M.roomTasks(),proj=id=>M.entries().find(e=>e.id===id&&e.type==="project");
  let seg="open",who="",draft="";   // what the page shows; draft: the line that's being typed

  const style=document.createElement("style");style.id="tasksCss";style.textContent=`
.tkhero{cursor:default}.tkq{display:grid;grid-template-columns:minmax(0,1fr) 50px;gap:0 9px}.tkq input{min-width:0;border:1px solid transparent;background:var(--paper);border-radius:14px;padding:13px 15px;min-height:50px;font-size:17px;color:var(--ink);box-shadow:var(--well)}
.tkq input:focus{outline:none;box-shadow:var(--well),0 0 0 2px var(--tint)}.tkq input::placeholder{color:var(--muted);opacity:.75}
.tkq button{display:grid;place-items:center;width:50px;height:50px;border:0;border-radius:14px;color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:var(--ivory);cursor:pointer}.tkq button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.100;stroke-linecap:round}
.tkq button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}.tkq p{grid-column:1/-1;margin:8px 2px 0;font-size:14.5px;color:var(--muted)}.tkq p[hidden]{display:none}.tkq p b{font-weight:540;color:var(--ink)}
.tkwho{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;margin:-10px -16px -8px;padding:2px 16px}.tkwho::-webkit-scrollbar{display:none}.tkwho .chip{flex:none}
.tkgrp .row .link{min-height:40px}.tkgrp h2{display:flex;gap:8px;align-items:baseline}
.tkmore summary{display:flex;align-items:center;justify-content:space-between;min-height:46px;cursor:pointer;list-style:none;font-size:16px}.tkmore summary::-webkit-details-marker{display:none}.tkmore summary svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.800;stroke-linecap:round;stroke-linejoin:round;transition:rotate .2s}.tkmore[open] summary svg{rotate:180deg}
.tkmore>div{display:flex;flex-direction:column;gap:14px;padding-top:6px}.field textarea#f-steps,.field textarea#f-note{min-height:0}
.tksteps{display:flex;flex-direction:column}.tksteps .tkr{min-height:50px}.tksteps .tkm{padding:6px 0;cursor:default}.tksteps .tkm .t{font-size:16.500px;font-weight:460}`;
  document.head.appendChild(style);

  const plus='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',down='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const attr=t=>t.room?k=>`data-room="task:${esc(t.room)}|${esc(t.id)}|${k}"`:k=>`data-x="tasks:${k}:${esc(t.id)}"`;
  const partOf=t=>{if(t.room)return t.roomName;const p=t.projectId&&proj(t.projectId);return p?p.name:""};
  const row=(t,group)=>K.row(t,{group,attr:attr(t),can:!st.readOnly&&(!t.room||t.can),who:t.party?esc(t.party):t.room&&!t.who?"for anyone":"",of:partOf(t)});
  const list=(l,group)=>`<div class="tkl">${l.map(t=>row(t,group)).join("")}</div>`;

  /* ---------- the page ---------- */
  function hint(x){
    if(!x||!x.name)return"";const w=T.whenText(x,today());
    return[w,x.every?K.EV[x.every]:"",x.cost?tk(x.cost):""].filter(Boolean).join(", ");
  }
  const quick=()=>`<form class="tkq" id="tkForm"><input id="tkIn" value="${esc(draft)}" placeholder="Like: bazar tomorrow 5 pm" aria-label="New task" autocomplete="off" maxlength="200" enterkeyhint="done"><button type="submit" aria-label="Add the task">${plus}</button><p id="tkHint" aria-live="polite"${hint(T.read(draft,today()))?"":" hidden"}>${hintHtml()}</p></form>`;
  function hintHtml(){const h=hint(T.read(draft,today()));return h?`<b>${h}</b>`:""}
  function card(x,all){
    const d=today(),n=x.late+x.today,day=T.DAY[new Date(d+"T00:00:00Z").getUTCDay()]+", "+M.shortD(d),next=n?null:all.filter(t=>T.isOpen(t)&&t.date>d).sort(T.order)[0];
    const label=n?"To do today"+(x.late?", "+x.late+" late":""):x.did?"Today is done":"Nothing for today";
    return `<div class="pjc tkhero" style="--cimg:${M.pjMetal(0)}"><span class="t">Today</span><span class="s">${day}</span>
      <span class="pl"><span class="s"${n?` style="display:block;white-space:nowrap;overflow:visible"`:""}>${label}</span>${n?`<b class="num" style="--fs:40px">${n}</b>`:next?`<span class="s">Next: ${esc(next.name)}, ${T.whenText(next,d)}</span>`:""}</span>
      <span class="pr">${x.all?`<span class="pf">${x.did} of ${x.all} done</span>`:""}${M.pjRing({on:x.all?Math.round(x.did/x.all*24):0,gold:0})}</span></div>`;
  }
  const names=l=>T.people(l);
  function page(){
    const inp=document.getElementById("tkIn");if(inp&&document.activeElement===inp)setTimeout(()=>{const n=document.getElementById("tkIn");if(n&&document.activeElement!==n){n.focus({preventScroll:true});n.setSelectionRange(draft.length,draft.length)}});
    const mine=own(),all=mine.concat(room()),t=today(),x=T.summary(all,t),ro=st.readOnly;
    const head=`${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Tasks</h1>${M.infoBtn("tasks")}</div>${ro||!all.length?"":`<button class="btn" data-x="tasks:new:">New</button>`}</div>`;
    if(!all.length)return head+(ro?"":quick())+M.emptyBox("No tasks yet","Write what has to be done, with the day and the time if you like. It shows on Home on its day.",ro?"":`<button class="btn" data-x="tasks:new:">New task</button>`);
    const P=names(all);if(who&&who!=="me"&&!P.some(n=>n===who))who="";
    const fits=y=>!who||(who==="me"?!y.party&&(!y.room||y.mine):y.party===who),L=all.filter(fits),open=L.filter(T.isOpen),doing=open.filter(y=>y.state==="doing"),done=L.filter(y=>!T.isOpen(y)).sort((a,b)=>String(b.doneOn||"").localeCompare(String(a.doneOn||""))||(b.createdAt||0)-(a.createdAt||0));
    const now=seg==="open"?open:seg==="doing"?doing:done,cost=x.costP,S=(k,l,n)=>`<button type="button" data-x="tasks:seg:${k}" aria-pressed="${seg===k}">${l}${n?`<span class="segamt num">${n}</span>`:""}</button>`,C=(v,l)=>`<button type="button" class="chip sel" data-x="tasks:who:${esc(v)}" aria-pressed="${who===v}">${l}</button>`;
    const body=seg==="done"?(done.length?`<section class="psec tkgrp"><div class="row spread"><h2>Done</h2>${ro||!done.some(y=>!y.room)?"":`<button type="button" class="link" data-x="tasks:clear:">Delete them</button>`}</div>${list(done.slice(0,60),"done")}</section>`:`<p class="muted">Nothing is done yet.</p>`)
      :now.length?T.groups(now,t).map(g=>`<section class="psec tkgrp"><div class="row spread"><h2>${g.n}</h2>${g.k==="late"&&!ro&&g.list.some(y=>!y.room)?`<button type="button" class="link" data-x="tasks:today:">Move to today</button>`:""}</div>${list(g.list,g.k)}</section>`).join("")
      :`<p class="muted">${seg==="doing"?"Nothing is in progress. Open a task and tap Start.":who?"Nothing here for now.":"All done. Write the next one above."}</p>`;
    return `${head}${card(x,all)}${ro?"":quick()}
      <div class="seg ind" role="group" aria-label="Which tasks">${S("open","To do",open.length)}${S("doing","In progress",doing.length)}${S("done","Done",0)}</div>
      ${P.length?`<div class="tkwho" role="group" aria-label="Who does it">${C("","All")}${C("me","Me")}${P.map(n=>C(n,esc(n))).join("")}</div>`:""}
      ${body}${cost&&seg!=="done"?`<p class="phelp">What's open may cost <span class="num">${tk(cost/100)}</span> this month.</p>`:""}`;
  }

  /* ---------- Home: what's late or for today, only when there is something ---------- */
  function day(){
    const t=today(),l=own().concat(room()).filter(y=>T.isOpen(y)&&y.date&&y.date<=t&&(!y.room||y.mine)).sort((a,b)=>(a.date<t?0:1)-(b.date<t?0:1)||T.order(a,b));if(!l.length)return"";
    return `<section class="panel" id="tasksHome"><div class="row spread"><h2>Tasks</h2><button type="button" class="link" data-page="tasks">All ›</button></div><div class="tkl tkhome">${l.slice(0,4).map(y=>row(y,y.date===t?"today":"late")).join("")}</div>${l.length>4?`<p class="phelp">and ${l.length-4} more</p>`:""}</section>`;
  }
  // on a project's own page: its tasks
  function section(p,ro){
    const l=own().filter(t=>t.projectId===p.id),open=l.filter(T.isOpen).sort(T.order),done=l.filter(t=>!T.isOpen(t)),add=ro||st.readOnly?"":`<button type="button" class="link" data-x="tasks:new:${esc(p.id)}">+ Add</button>`;
    if(!l.length&&!add)return"";
    return `<section class="psec tkgrp"><div class="row spread"><h2>Tasks${l.length?` <span class="note">${done.length} of ${l.length} done</span>`:""}</h2>${add}</div>${open.length||done.length?`<div class="tkl">${open.concat(done.slice(-3)).map(t=>K.row(t,{group:"",attr:attr(t),can:!st.readOnly,who:t.party?esc(t.party):""})).join("")}</div>`:`<p class="phelp">What has to be done for it, and who does it.</p>`}</section>`;
  }

  /* ---------- saving ---------- */
  const strip=t=>{const d=Object.assign({},t);delete d.id;for(const k in d)if(d[k]===undefined)delete d[k];return d};
  const put=(t,x)=>M.safe(()=>store.put(t.id,strip(Object.assign({},t,x))));
  const back=(t,msg)=>({ok:true,label:"Undo",run:async()=>{if(await M.safe(()=>store.put(t.id,strip(t))))toast(msg||"Put back")}});
  async function done(t){
    if(!(await put(t,T.finish(t,today()))))return false;
    const next=t.every?T.nextDate(t,today()):"",said=next?"Done. Next: "+T.dayText(next,today()):"Done";
    if(t.cost)toast(said+". Did it cost "+tk(t.cost)+"?",{ok:true,label:"Add expense",ms:9000,run:()=>spend(t)});else toast(said,back(t));return true;
  }
  // what it cost, in the form it always goes in: the project's own, or a normal expense
  function spend(t){
    const p=t.projectId&&proj(t.projectId);if(p&&!M.roomOf(p.id))return M.openItem(p,-1,{label:t.name,amount:t.cost});
    M.openForm("micro",null,{title:"Add expense",amount:t.cost,expr:String(t.cost),desc:t.name});
  }
  async function add(text){
    const x=T.read(text,today());if(!x.name){toast("Write what has to be done",{err:true});return false}
    const d=T.clean(x);let id;draft="";if(!(await M.safe(async()=>{id=await store.put(null,d)}))){draft=text;return false}
    const w=T.whenText(d,today());toast(w?"Added for "+w:"Added",{ok:true,label:"Change",run:()=>{const t=find(id);if(t)form(t)}});return true;
  }

  /* ---------- a task, opened ---------- */
  function openTask(t){
    const d=today(),p=partOf(t),open=T.isOpen(t),ro=st.readOnly,steps=t.steps||[],big=(k,l,g)=>`<button type="button" class="btn${g?" ghost":""}" data-tk="${k}">${l}</button>`,link=(k,l)=>`<button type="button" class="link" data-tk="${k}">${l}</button>`;
    const mv=[["Today",d],["Tomorrow",T.add(d,1)],["In a week",T.add(d,7)]].filter(([,v])=>v!==t.date);
    showSheet(`<div style="display:flex;flex-direction:column;gap:14px">${formHead(esc(t.name))}
      ${K.rows([["When",T.whenText(t,d)||"No date"],t.every?["Repeats",K.EV[t.every]+((t.did||[]).length?", done "+plural(t.did.length,"time","times"):"")]:null,t.state==="doing"?["Now","in progress"]:!open?["Done",t.doneOn?T.dayText(t.doneOn,d):"Yes"]:null,t.party?["Who",esc(t.party)]:null,p?["Part of",esc(p)]:null,t.cost?["May cost",`<span class="num">${tk(t.cost)}</span>`]:null,t.desc?["Note",esc(t.desc)]:null])}
      ${steps.length?`<div class="tksteps" role="group" aria-label="Steps">${steps.map((s,i)=>`<div class="tkr${s.ok?" done":""}"><button type="button" class="tkc" data-tks="${i}" aria-pressed="${!!s.ok}" aria-label="${esc(s.t)}"${ro?" disabled":""}><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></i></button><span class="tkm"><span class="t">${esc(s.t)}</span></span></div>`).join("")}</div>`:""}
      ${ro?"":open?`<div class="field"><label id="mvL">Move to</label><div class="qchips" role="group" aria-labelledby="mvL">${mv.map(([l,v])=>`<button type="button" class="chip" data-tkmv="${v}">${l}</button>`).join("")}${t.every?`<button type="button" class="chip" data-tk="skip">Skip this time</button>`:""}</div></div>
      <div class="tkacts">${t.state==="doing"?big("stop","Not started",1):big("start","Start",1)}${big("done","Done")}</div>`:`<div class="tkacts">${big("again","Open it again")}</div>`}
      ${ro?"":`<div class="tklinks">${link("edit","Edit")}${link("send",t.party?"Ask "+esc(t.party):"Send it to someone")}${open?`<a class="link" href="${esc(T.calendar(t,d))}" target="_blank" rel="noopener">Google Calendar</a>`:""}</div>`}</div>`,sh=>{
      let cur=t;
      sh.addEventListener("click",async e=>{
        const s=e.target.closest("[data-tks]");
        if(s){const i=+s.dataset.tks,n=(cur.steps||[]).map((y,j)=>j===i?y.ok?{t:y.t}:{t:y.t,ok:true}:y),on=!!n[i].ok;s.setAttribute("aria-pressed",String(on));s.closest(".tkr").classList.toggle("done",on);if(on)M.impact(s);
          const was=cur;cur=Object.assign({},cur,{steps:n});if(!(await put(cur,{}))){cur=was;s.setAttribute("aria-pressed",String(!on));s.closest(".tkr").classList.toggle("done",!on)}return}
        const m=e.target.closest("[data-tkmv]");if(m){if(await put(cur,T.clean(Object.assign({},cur,{date:m.dataset.tkmv,was:cur.date})))){closeSheet();toast("Moved to "+T.dayText(m.dataset.tkmv,today()),back(cur))}return}
        const b=e.target.closest("[data-tk]");if(!b||b.disabled)return;const k=b.dataset.tk;
        if(k==="edit")return form(cur);if(k==="send")return M.openMessage(cur.party?"Ask "+cur.party:"Send the task",T.ask(cur,today()),[cur.party,cur.name].filter(Boolean));
        b.disabled=true;let ok;
        if(k==="done")ok=await done(cur);else if(k==="again")ok=await put(cur,T.reopen(cur));else if(k==="skip"){const n=T.nextDate(cur,today());ok=await put(cur,{date:n,state:"todo"});if(ok)toast("Skipped. Next: "+T.dayText(n,today()),back(cur))}
        else ok=await put(cur,{state:k==="start"?"doing":"todo"});
        b.disabled=false;if(ok)closeSheet()});
    },{noFocus:true});
  }

  /* ---------- the form ---------- */
  function form(t,pre){
    const v=Object.assign({name:"",date:today(),time:"",every:"",party:"",cost:"",projectId:"",steps:[],desc:"",star:false},pre||{},t||{}),rooms=t?[]:M.roomList(),projects=ofType("project").filter(p=>!M.roomOf(p.id)||p.id===v.projectId).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).slice(0,30);
    const people=[...new Map([...T.people(own().concat(own().filter(y=>y.party).map(y=>Object.assign({},y,{state:"todo"})))),...projects.slice(0,4).flatMap(p=>(p.members||[]).map(m=>m.name))].map(n=>[n.toLowerCase(),n])).values()].slice(0,8);
    let every=v.every;const more=!!(t&&(v.party||v.cost||v.steps.length||v.desc||v.star))||!!v.projectId;
    const E=[["","Never"],["day","Daily"],["week","Weekly"],["month","Monthly"]];
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(t?"Edit task":"New task","tasks")}
      <div class="field"><label for="f-name">What has to be done</label><input id="f-name" name="name" value="${esc(v.name)}" placeholder="e.g. Pay the wifi bill" autocomplete="off" maxlength="120"></div>
      ${K.dayField(v.date,v.time)}
      <div class="field"><label id="evL">Repeat it</label><div class="qchips" role="group" aria-labelledby="evL">${E.map(([k,l])=>`<button type="button" class="chip sel" data-tke="${k}" aria-pressed="${every===k}">${l}</button>`).join("")}</div><div class="hint" id="evH" hidden></div></div>
      <details class="tkmore"${more?" open":""}><summary>Who, cost, steps and note${down}</summary><div>
        <div class="field"><label for="f-party">Who does it</label><input id="f-party" name="party" value="${esc(v.party)}" placeholder="You" autocomplete="off" maxlength="60">${people.length?`<div class="qchips" role="group" aria-label="People">${people.map(n=>`<button type="button" class="chip" data-tkp="${esc(n)}" aria-pressed="${n===v.party}">${esc(n)}</button>`).join("")}</div>`:""}</div>
        <div class="field"><label for="f-cost">What it may cost</label><input id="f-cost" name="cost" inputmode="decimal" autocomplete="off" value="${v.cost?esc(String(v.cost)):""}" placeholder="Only if it costs something"><div class="hint">It isn't counted as spent. When the task is done, one tap adds it as an expense.</div></div>
        ${projects.length||rooms.length?`<div class="field"><label for="f-of">Part of</label><select id="f-of" name="projectId"><option value="">My own tasks</option>${projects.map(p=>`<option value="${esc(p.id)}"${p.id===v.projectId?" selected":""}>${esc(p.name)}</option>`).join("")}${rooms.map(r=>`<option value="room:${esc(r.id)}">${esc(r.name)} (live room)</option>`).join("")}</select></div>`:""}
        <div class="field"><label for="f-steps">Steps, one on each line</label><textarea id="f-steps" name="steps" rows="3" placeholder="Rice&#10;Lentils&#10;Oil">${esc((v.steps||[]).map(s=>s.t).join("\n"))}</textarea></div>
        <div class="field"><label for="f-note">Note</label><textarea id="f-note" name="desc" rows="2" maxlength="500">${esc(v.desc)}</textarea></div>
        <label class="row" style="gap:8px"><input type="checkbox" id="f-star" ${v.star?"checked":""}> Important: keep it at the top</label></div></details>
      <div class="err" id="ferr"></div>
      <div class="row spread">${t?M.delBtnHtml("task"):"<span></span>"}<button class="btn" type="submit">${t?"Save changes":"Save"}</button></div></form>`,sh=>{
      K.bindDay(sh);const q=s=>sh.querySelector(s),evH=q("#evH"),date=q("#f-date");
      const paint=()=>{sh.querySelectorAll("[data-tke]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tke===every)));evH.hidden=!every;evH.textContent=every==="day"?"When you tick it, it comes back the next day.":"When you tick it, it comes back on its next day."};paint();
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-tke]"),p=e.target.closest("[data-tkp]");
        if(b){every=b.dataset.tke;if(every&&!date.value){date.value=today();date.dispatchEvent(new Event("input"))}paint()}
        if(p){const i=q("#f-party");i.value=i.value===p.dataset.tkp?"":p.dataset.tkp;sh.querySelectorAll("[data-tkp]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.tkp===i.value)))}});
      const of=q("#f-of");if(of)of.onchange=()=>{if(of.value.startsWith("room:"))M.roomTask(of.value.slice(5),{name:q("#f-name").value,date:date.value,time:q("#f-time").value,note:q("#f-note").value})};
      const del=q("#delBtn");if(del)del.onclick=async()=>{if(M.armed(del))await M.deleteWithUndo([t],"Task deleted")};
      q("#frm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),err=q("#ferr"),c=String(f.cost||"").trim()?M.parseAmt(f.cost):0;
        if(!f.name.trim())return err.textContent="Write what has to be done.";
        if(every&&!f.date)return err.textContent="Pick the day it starts.";
        if(f.time&&!f.date)return err.textContent="Pick the day for that time.";
        if(isNaN(c)||c<0)return err.textContent="Write the cost as a number, like 500.";
        const d=T.clean(Object.assign({},t||{},f,{every,cost:c,star:q("#f-star").checked,steps:T.stepsOf(f.steps,t&&t.steps),was:t?t.date:""}));
        if(await M.safe(()=>store.put(t?t.id:null,d))){closeSheet();const w=T.whenText(d,today());toast(t?"Saved":w?"Added for "+w:"Added",{ok:true})}}});
  }

  /* ---------- what the buttons do ---------- */
  function act(a,v,el){
    if(a==="new"){const p=v&&proj(v);return form(null,Object.assign(T.read(draft,today()),{projectId:p?p.id:""},draft?{}:{date:today()}))}
    if(a==="seg"){seg=v;return M.render()}if(a==="who"){who=v;return M.render()}
    if(a==="today"){const l=own().filter(t=>T.isOpen(t)&&t.date&&t.date<today());return void M.safe(async()=>{for(const t of l)await store.put(t.id,T.clean(Object.assign({},t,{date:today(),was:t.date})))}).then(ok=>{if(ok)toast(plural(l.length,"task","tasks")+" moved to today",{ok:true,label:"Undo",run:async()=>{if(await M.safe(async()=>{for(const t of l)await store.put(t.id,strip(t))}))toast("Put back")}})})}
    if(a==="clear"){const l=own().filter(t=>!T.isOpen(t));return void M.deleteWithUndo(l,plural(l.length,"done task","done tasks")+" deleted")}
    const t=find(v);if(!t)return;
    if(a==="open")openTask(t);
    else if(a==="tick"){if(T.isOpen(t)){K.press(el,()=>done(t).then(ok=>{if(!ok)M.render()}))}else put(t,T.reopen(t)).then(ok=>{if(ok)toast("It's open again",back(t))})}
  }
  document.addEventListener("input",e=>{if(e.target.id!=="tkIn")return;draft=e.target.value;const p=document.getElementById("tkHint"),h=hintHtml();if(p){p.innerHTML=h;p.hidden=!h}});
  document.addEventListener("submit",e=>{if(e.target.id!=="tkForm")return;e.preventDefault();const i=document.getElementById("tkIn");draft=i.value;if(!draft.trim())return form(null,{date:today()});
    const b=e.target.querySelector("button");if(b.disabled)return;b.disabled=true;const show=()=>{const n=document.getElementById("tkIn"),p=document.getElementById("tkHint"),h=hintHtml();if(n)n.value=draft;if(p){p.innerHTML=h;p.hidden=!h}},q=add(draft);show();q.then(()=>{b.disabled=false;show()})});
  return{page,home:()=>"",day,section,act,add:()=>form(null,Object.assign(T.read(draft,today()),draft?{}:{date:today()})),open:t=>openTask(t),addWord:()=>"New task"};
};
