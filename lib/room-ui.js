/* MoTa live rooms: the screens, and what goes to and comes from the database. Loaded only when the Live rooms add-on is on
   (roomsSync in index.html). What a room is, and who may do what, is in lib/room.js; firestore.rules check it again.
   A room's page is the ordinary project page (vProject): parts() says what is different on it.
   Approval, a mess's meals and a job's advance are in lib/room-types-ui.js (T here), loaded when a room or a form needs it. */
window.MoTaRoomUI=function(M){
  "use strict";
  const RO=window.MoTaRoom,PJ=window.MoTaProject;
  const{esc,escA,escT,tk,shortD,today,st,store,toast,showSheet,closeSheet,formHead,go,goPage,render,plural,openForm,vProject,confetti,lsGet,lsSet}=M;
  const FV=firebase.firestore.FieldValue,DAY=864e5,SHOWN=12;   // SHOWN: how many rooms the list keeps up to date

  /* ---------- what this phone knows ---------- */
  let U=null,fs=null,offRooms=null,got=false,denied=false,told=false;   // got: the list of rooms has arrived; told: the invite was shown to someone signed out
  let rooms={},data={},reqs={},asks=[];                   // data: a room's costs and payments; reqs: who asks to join my rooms; asks: rooms I asked to join
  let off=[],reqOff={},askOff={},tries={};
  const leaving=new Set(),seenReq=new Set();
  const ID="room:",cur=()=>typeof st.project==="string"&&st.project.startsWith(ID)?st.project.slice(ID.length):"";
  const roomRef=rid=>fs.collection("rooms").doc(rid),mine=r=>r.ownerUid===U.uid,open=r=>r.status==="open";
  const TABS=["project","mess"],draw=()=>{if(TABS.includes(st.tab)&&st.ready)render()};
  const iso=ms=>{const d=new Date(ms);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
  const clock=ms=>{const d=new Date(ms);return shortD(iso(ms))+", "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
  const photoOk=u=>typeof u==="string"&&/^https:\/\/[a-z0-9]+\.googleusercontent\.com\//.test(u)&&u.length<=300;
  const myPhoto=()=>U&&photoOk(U.photoURL)?U.photoURL:"";
  const myName=()=>RO.cleanName(U&&(U.displayName||String(U.email||"").split("@")[0]));
  const quote=n=>"“"+n+"”";
  let T=null,tyLoad=null;   // T: the screens of lib/room-types-ui.js, once loaded
  const plain=r=>(r.type||"party")==="party"&&(r.approve||"none")==="none",stuck=r=>!!data[r.id]&&data[r.id].entries.some(c=>!c.gone&&(c.next||c.state==="wait"||c.state==="no")),   // approval was turned off while something still waited
    ext=r=>T&&r&&(!plain(r)||stuck(r))?T:null;
  function types(){
    if(!tyLoad)tyLoad=(window.MoTaRoomTypes?Promise.resolve():M.loadScript("lib/room-types.js")).then(()=>window.MoTaPhotoUI||M.loadScript("lib/photo-ui.js")).then(()=>M.loadScript("lib/room-types-ui.js")).then(()=>{T=window.MoTaRoomTypesUI(X)})
      .catch(()=>{tyLoad=null;toast("Couldn't load this kind of room. Check your internet connection.",{err:true})});
    return tyLoad.then(()=>T);
  }

  /* the room's tasks (lib/room-tasks.js), loaded when a room is opened or when Tasks is on. They never stand in the way of its costs */
  let RT=null,rtLoad=null,rtSeen="";const drawTasks=()=>{if(st.ready&&(TABS.includes(st.tab)?cur():["tasks","home"].includes(st.tab)&&M.featOn("tasks")))render()};
  function roomTasks(){
    if(!rtLoad)rtLoad=[["MoTaTasks","lib/tasks.js"],["MoTaTaskRow","lib/task-row.js"],["MoTaRoomTasks","lib/room-tasks.js"]].reduce((q,[w,src])=>q.then(()=>window[w]||M.loadScript(src)),Promise.resolve()).then(()=>{RT=window.MoTaRoomTasks(X);const r=cur();if(r)RT.watch(r);if(M.featOn("tasks"))drawTasks()}).catch(()=>{rtLoad=null});
    return RT;
  }
  const openRooms=()=>U?shownRooms().filter(open).sort((a,b)=>b.createdAt-a.createdAt).slice(0,SHOWN):[];
  // what's mine in every open room, for the Tasks page and Home; the rooms a task can be put into; and the form for one
  const tasksForMe=()=>{const l=openRooms(),R=l.length?roomTasks():null;return R?R.forMe(l):[]};

  function stop(){
    if(RT)RT.stop();rtSeen="";
    if(offRooms)offRooms();offRooms=null;off.forEach(f=>f());Object.values(reqOff).forEach(f=>f());Object.values(askOff).forEach(f=>f());Object.keys(data).forEach(unwatch);
    off=[];reqOff={};askOff={};rooms={};data={};reqs={};asks=[];tries={};got=denied=false;leaving.clear();seenReq.clear();
  }
  // the app says who is signed in (null: nobody, or the add-on was turned off)
  function user(u,f){
    if(!u||!f){if(U){stop();U=null;fs=null}if(!u&&st.local&&!told){told=true;const c=invited();if(c)openSignIn(c)}return}
    if(U&&U.uid===u.uid)return;
    stop();U=u;fs=f;try{asks=JSON.parse(lsGet(askKey())||"[]")}catch(e){asks=[]}
    if(document.querySelector(".sheet .lr-signin"))closeSheet();
    ask();asks.forEach(watchAsk);
  }
  // the list of my rooms. A list that was refused stays silent for good, so it's asked for again (new rules may have been
  // published since): when the app comes back into view, or with Try again, which then says so if it's still refused
  function ask(by){
    if(offRooms)offRooms();let said=false;const say=ok=>{if(by&&!said){said=true;by(ok)}};
    offRooms=fs.collection("rooms").where("uids","array-contains",U.uid).onSnapshot({includeMetadataChanges:true},s=>{onRooms(s);if(!s.metadata.fromCache)say(true)},e=>{got=true;denied=e.code==="permission-denied";say(false);draw()});
  }
  const again=()=>new Promise(ok=>{setTimeout(()=>ok(null),8000);ask(ok)}).then(ok=>ok?"":ok===null?"Couldn't reach the database. Check your internet connection and try again.":"Still refused. After publishing, the new rules can take a minute to arrive.");
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&denied&&U)ask()});
  function onRooms(s){
    const was=rooms,first=!got;if(!s.metadata.fromCache)denied=false;if(!s.empty||!s.metadata.fromCache)got=true;
    rooms={};s.docs.forEach(d=>rooms[d.id]=Object.assign({id:d.id},d.data()));
    for(const id of Object.keys(was))if(!rooms[id]){unwatch(id);if(cur()===id){st.project=null;if(TABS.includes(st.tab))st.slide="out"}
      if(!leaving.delete(id))toast("You're not in "+quote(was[id].name)+" any more")}
    // who sees which costs has changed: ask for them again
    const shape=r=>[r.type,r.approve||"",!!r.hide].join();for(const id of Object.keys(data))if(was[id]&&rooms[id]&&shape(was[id])!==shape(rooms[id]))unwatch(id);
    for(const a of asks.slice())if(rooms[a.rid]){dropAsk(a.rid);toast("You're in "+quote(rooms[a.rid].name),{label:"Open",run:()=>openRoom(a.rid)})}
    for(const id of Object.keys(reqOff))if(!rooms[id]||!open(rooms[id])){reqOff[id]();delete reqOff[id];delete reqs[id]}
    for(const r of Object.values(rooms))if(mine(r)&&open(r)&&!reqOff[r.id])watchReqs(r.id);
    if(got){const from={};shownRooms().filter(r=>mine(r)&&r.from).sort((a,b)=>a.createdAt-b.createdAt).forEach(r=>from[r.from]=r.id);
      const of=t=>shownRooms().filter(r=>r.type===t).length,v={n:shownRooms().length,from,mess:of("mess"),work:of("work")},old=JSON.stringify(M.roomsSeen());if(JSON.stringify(v)!==old)M.setRoomsSeen(v)}
    for(const id of Object.keys(was))if(!rooms[id]&&RT)RT.unwatch(id);
    const on=openRooms().map(r=>r.id).join();if(on!==rtSeen){rtSeen=on;if(!TABS.includes(st.tab))drawTasks()}
    draw();if(first&&got){const c=invited();if(c){lsSet(M.JOIN_KEY,null);openJoin(c)}}
  }
  // a room that went back to being its owner's own bill isn't shown to them twice
  const shownRooms=()=>Object.values(rooms).filter(r=>!(r.back&&mine(r)));

  // a room's costs and payments: asked for when it's opened or in the list, then kept up to date
  function watch(rid){
    const r=rooms[rid];if(data[rid]||!r)return;if(!plain(r)&&!T){types().then(t=>{if(t)draw()});return}
    const d=data[rid]={entries:[],payments:[],meals:[],late:[],ok:{},docs:{},want:[],since:{},off:[]};
    // slot: what this question is called; two of them can fill one list (a worker's own costs, and the boss's)
    const sub=(k,q,slot=k)=>{d.want.push(slot);d.off.push(q.onSnapshot({includeMetadataChanges:true},s=>{
      if(data[rid]!==d)return;d.ok[slot]=true;tries[rid]=0;let held=false;
      d.docs[slot]=s.docs.map(x=>{const id=k+x.id,o=Object.assign({},x.data(),{id:x.id});if(x.metadata.hasPendingWrites){o.held=true;held=true;d.since[id]=d.since[id]||Date.now()}else delete d.since[id];return o});
      d[k]=[...new Map(Object.keys(d.docs).filter(n=>n.split("/")[0]===k).flatMap(n=>d.docs[n]).map(x=>[x.id,x])).values()];
      if(held)setTimeout(draw,2100);draw()},
      // a room that was just made can be asked for a moment before the database has it: try again a few times
      ()=>{if(data[rid]!==d)return;unwatch(rid);tries[rid]=(tries[rid]||0)+1;if(tries[rid]<5)setTimeout(draw,900*tries[rid])}))};
    const col=k=>roomRef(rid).collection(k);(ext(r)?T.asksFor(r,col):[["entries",col("entries")],["payments",col("payments")]]).forEach(x=>sub(...x));
  }
  function unwatch(rid){const d=data[rid];if(d){delete data[rid];d.off.forEach(f=>f())}}
  const ready=rid=>{const d=data[rid];return!!d&&d.want.length>0&&d.want.every(k=>d.ok[k])};
  // saved on this phone but not in the room yet: said when there is no internet, or when it takes more than a moment
  const waits=(d,k,x)=>!!x.held&&(navigator.onLine===false||Date.now()-(d.since[k+x.id]||0)>2000);
  const mealsOf=rid=>Object.fromEntries(((data[rid]||{}).meals||[]).map(m=>[m.id,m]));
  function proj(rid){
    const r=rooms[rid],d=data[rid];if(!r)return null;const mk=k=>d?d[k].map(x=>x.held?Object.assign({},x,{wait:waits(d,k,x)}):x):[];
    const p=RO.asProject(r,mk("entries"),mk("payments"),ID+rid,mealsOf(rid));p.loaded=ready(rid);return p;
  }
  window.addEventListener("online",draw);window.addEventListener("offline",draw);

  /* ---------- saving: every change goes with its line in the log ---------- */
  const REFUSED="The room didn't take this. Someone may have just changed it, or closed the room. Look again and try once more.";
  const unpub=()=>M.isAdmin()?"The database refused this. The new Firestore rules for Live rooms aren't published yet (see README).":"The database refused this. Try again later. If it keeps happening, tell MoTa's owner.";
  const OFFLINE="You're offline. Connect to the internet and try again.";
  const online=()=>navigator.onLine!==false;
  async function commit(b,refused){
    try{await store.sent(b.commit());return""}catch(e){return e&&e.code==="permission-denied"?refused||REFUSED:"Couldn't save. Check your connection and try again."}
  }
  // the line itself; returns its id, which the changed document carries
  function line(b,rid,kind,on,before,after){
    const ref=roomRef(rid).collection("log").doc(),l={who:U.uid,kind,on,when:FV.serverTimestamp()};
    if(before)l.before=before;if(after)l.after=after;b.set(ref,l);return ref.id;
  }
  async function changeRoom(rid,set,kind,before,after,more){
    const b=fs.batch(),log=line(b,rid,kind,rid,before,after);b.update(roomRef(rid),Object.assign({},set,{log}));if(more)more(b);return commit(b);
  }
  // one tap at a time: the button waits, and what went wrong is told
  async function busy(el,fn){
    if(el&&el.disabled)return;if(el)el.disabled=true;
    let msg="";try{msg=await fn()}catch(e){msg="Something went wrong. Try again."}
    if(el)el.disabled=false;if(msg)toast(msg,{err:true});return msg;
  }
  const form=(html,submit,bind,opt)=>showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:12px">${html}</form>`,sh=>{
    sh.querySelector("#frm").onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector("[type=submit]"),err=sh.querySelector("#ferr");if(b.disabled)return;
      b.disabled=true;err.textContent="";let msg="";try{msg=await submit(Object.fromEntries(new FormData(e.target)),sh)}catch(x){msg="Something went wrong. Try again."}
      b.disabled=false;if(msg)err.textContent=msg};if(bind)bind(sh)},opt);
  const submitRow=(label,left)=>`<div class="err" id="ferr"></div><div class="row spread">${left||"<span></span>"}<button class="btn" type="submit">${label}</button></div>`;
  const head=(t,i)=>`<div class="more-h">${i?`<div class="hi"><h1>${t}</h1>${M.infoBtn(i)}</div>`:`<h1>${t}</h1>`}<button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>`;

  /* ---------- pictures ---------- */
  const IC={invite:'<circle class="dt" cx="9.5" cy="8.5" r="3.2"/><path class="df" d="M3.5 19.5c.5-3.3 3-5.2 6-5.2s5.5 1.9 6 5.200z"/><path d="M3.5 19.500c.5-3.3 3-5.2 6-5.200s5.5 1.9 6 5.200M18.5 6.500v6M15.5 9.500h6"/>',
    people:'<path class="df" d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5z"/><circle class="dt" cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.200c2.3.2 3.9 1.8 4.4 4.8"/>',
    sum:'<path class="dt" d="M6 3.500h8.500L19 8v12.500H6z"/><path d="M14 3.500V8.500h5M9 12.500h7M9 16h5"/>',
    log:'<circle class="dt" cx="12" cy="12" r="8.5"/><path d="M12 7v5.200l3.4 2"/>'};
  const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  const face=p=>photoOk(p.photo)?`<span class="coin steel lface"><img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer"></span>`:M.steelCoin(p.name).replace("steel pc","steel pc lface");
  const LIVE='<span class="pill live">Live</span>';
  const style=document.createElement("style");style.id="roomCss";style.textContent=`
.pill.live{background:transparent;border-color:color-mix(in srgb,var(--pos) 50%,transparent);color:var(--pos)}
.pill.live::before{content:"";display:inline-block;width:6px;height:6px;margin-right:5px;border-radius:50%;background:currentColor;vertical-align:1.5px;animation:lr-dot 2.4s ease-in-out infinite}
@keyframes lr-dot{50%{opacity:.3}}
@media (prefers-reduced-motion:reduce){.pill.live::before{animation:none}}
.pill.need,.pjc .pill.need{background:var(--ink);color:var(--bg2);border-color:transparent;font-weight:600}.pjc .pill.need{background:#F6F4E8;color:#1b1a16;font-size:12.5px;vertical-align:3px}
.lroom{margin:-6px 0 0}
.lr-acts{display:flex;justify-content:center;gap:6px}
.lr-acts button{flex:0 1 104px;display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0;padding:4px 0;border:0;background:none;color:var(--ink);font:inherit;font-size:14.5px;cursor:pointer;border-radius:14px}
.lr-acts button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.lr-acts span{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--tile);box-shadow:var(--raise);color:var(--blue)}
.lr-acts svg{width:21px;height:21px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.lreq{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px 12px;align-items:center;padding:14px}
.lreq b{display:block;font-weight:600;overflow-wrap:anywhere}.lreq small{display:block;color:var(--muted);font-size:13px}
.lreq .acts{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end}
.coin.lface{width:40px;height:40px;flex:none;overflow:hidden}.coin.lface b{font-size:16px}.lface img{display:block;width:100%;height:100%;border-radius:50%}
.pcard .lr-w{grid-column:1/-1;display:flex;align-items:center;justify-content:flex-end;gap:8px 10px;flex-wrap:wrap;margin-top:6px}
.pcard .lr-w small,.pcard .pnote{font-size:14.5px;line-height:1.35;color:rgba(248,246,236,.86)}.pcard .lr-w small{margin-right:auto}.pcard .pnote{grid-column:1/-1}
.pcard .lr-w .btn{min-height:44px;padding:0 17px;font-size:15.5px;text-shadow:none;color:#F8F6EC;background:rgba(0,0,0,.42);box-shadow:inset 0 1px 3px rgba(0,0,0,.65),0 1px 0 rgba(255,255,255,.13)}
.pcard .lr-w .btn.yes{color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:var(--ivory)}
.pjc .pill.live,.pjc .pill.line{background:rgba(0,0,0,.3);color:#F8F6EC;font-size:12.5px;vertical-align:3px}
.rl .rwait{font-style:normal;font-weight:560;color:var(--paper-ink)}
.pn .pill{margin-left:4px;vertical-align:1px}
.lr-end{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 18px;margin-top:2px}.lr-end button{min-height:44px;padding:0 8px;border:0;background:none;color:var(--muted);font:inherit;font-size:15px;cursor:pointer;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:4px}
.lcode{align-self:center;font-size:40px;font-weight:600;letter-spacing:.09em;line-height:1.1;padding:14px 22px;border-radius:20px;background:var(--paper);box-shadow:var(--well);user-select:all;-webkit-user-select:all;font-variant-numeric:tabular-nums}
.field input.lin{font-size:26px;font-weight:600;letter-spacing:.14em;text-align:center;text-transform:uppercase}
.field input.lin::placeholder{font-weight:400;opacity:.5}
.lrow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:11px 14px;border-top:1px solid var(--line)}.lrow:first-child{border-top:0}
.lrow .t{font-weight:600;overflow-wrap:anywhere}.lrow .s{font-size:13px;color:var(--muted)}
.lrow .acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.lrow.pct{grid-template-columns:minmax(0,1fr) 96px}.lrow.pct input{text-align:right;padding:9px 14px}
.llog{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.llog li{padding:11px 2px;border-top:1px solid var(--line);font-size:14.5px;overflow-wrap:anywhere}.llog li:first-child{border-top:0}.llog small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.lfacts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:9px 16px;margin:0;font-size:15px}.lfacts dt{color:var(--muted)}.lfacts dd{margin:0;overflow-wrap:anywhere}
.lopts{display:flex;flex-direction:column;gap:10px}.lopts label{display:flex;gap:10px;align-items:flex-start}.lopts input{margin-top:3px;flex:none}.lopts small{display:block;color:var(--muted);font-size:13px}`;
  document.head.appendChild(style);

  /* ---------- the Projects page: rooms in the list, and what waits for an answer ---------- */
  const list=()=>{if(!U)return[];const l=shownRooms().sort((a,b)=>b.createdAt-a.createdAt);l.slice(0,SHOWN).forEach(r=>watch(r.id));return l.map(r=>proj(r.id))};
  const mark=p=>{const r=rooms[p.room],n=ext(r)&&p.loaded?T.forMe(r):0;return(n?`<span class="pill need">${n} to approve</span> `:"")+(open(r)?LIVE+" ":`<span class="pill line">Closed</span> `)};
  const reqCard=(r,q,name)=>`<div class="card lreq">${face(q)}<div><b>${esc(q.name)} wants to join${name?" "+esc(quote(r.name)):""}</b><small>Allow only someone you know.</small></div>
    <div class="acts"><button class="btn ghost sm" data-room="decline:${esc(r.id)}/${esc(q.uid)}">Decline</button><button class="btn sm" data-room="allow:${esc(r.id)}/${esc(q.uid)}">Allow</button></div></div>`;
  function asksHtml(){
    if(!U)return"";
    return(denied?`<div class="card lreq"><span class="ni">${icon("log")}</span><div><b>Live rooms can't open</b><small>The database refused. ${M.isAdmin()?"They open once the new Firestore rules are published (see README).":"Try again later. If it stays like this, tell MoTa's owner."}</small></div>
        <div class="acts"><button class="btn sm" data-room="again:">Try again</button></div></div>`:"")
      +shownRooms().flatMap(r=>(reqs[r.id]||[]).map(q=>reqCard(r,q,true))).join("")
      +asks.map(a=>`<div class="card lreq"><span class="ni">${icon("log")}</span><div><b>Waiting for ${esc(quote(a.name))}</b><small>You asked to join. It opens here once the owner allows you.</small></div>
        <div class="acts"><button class="btn ghost sm" data-room="unask:${esc(a.rid)}">Cancel</button></div></div>`).join("");
  }

  /* ---------- a room's page ---------- */
  function page(rid){
    if(!U)return st.local?"":"<p class=\"muted\">Opening the room…</p>";const r=rooms[rid],back=`<div class="pjtop"><button class="back" data-back aria-label="All projects">${M.PJ_BACK}</button></div>`;
    if(!r)return got?"":back+`<p class="muted">Opening the room…</p>`;
    if(r.type==="mess"&&st.tab==="project"&&M.featOn("mess")){st.tab="mess";setTimeout(render,0)}
    watch(rid);const R=roomTasks();if(R)R.watch(rid);if(!T&&stuck(r))types().then(t=>{if(t)draw()});if(!ready(rid))return back+`<div class="pjhead"><h1>${esc(r.name)}</h1><div class="pmeta">${online()?"Loading the costs…":"You're offline, and this room isn't on this phone yet."}</div></div>`;
    return vProject(proj(rid));
  }
  const project=()=>cur()&&U?proj(cur()):null;
  const canAdd=()=>{const r=rooms[cur()];return!!U&&!!r&&open(r)&&ready(r.id)};
  const shareId=rid=>"share-"+rid,shareOf=p=>{const n=meName(p),r=n&&PJ.calc(p).rows.find(x=>x.name===n&&x.member);return r?r.share:0};
  const meName=p=>Object.keys(p.ids).find(n=>p.ids[n]===U.uid)||"";
  function parts(p){
    const r=rooms[p.room],me=U.uid,own=mine(r),on=open(r),rows=RO.toPay(p),here=r.uids.length,names=RO.everyone(r).filter(x=>!x.leftAt&&x.id!=="team"&&!RO.isLive(r,x.id)).length;
    const act=(k,l,ic)=>`<button type="button" data-room="${k}"><span>${icon(ic)}</span>${l}</button>`;
    const count=here+" with MoTa"+(names?", "+names+" by name":""),share=!on&&r.type!=="work"&&shareOf(p);
    const offer=share>0&&!M.entries().some(e=>e.id===shareId(r.id))&&lsGet("mota-share-"+r.id)!=="1"?
      `<div class="card lreq"><span class="ni">${icon("sum")}</span><div><b>Add your share, ${tk(share)}, to your expenses?</b><small>It isn't counted in Spent until you do. Only you see it.</small></div>
      <div class="acts"><button class="btn ghost sm" data-room="noshare">No</button><button class="btn sm" data-room="myshare">Add as expense</button></div></div>`:"";
    const who=id=>id===me?"you":RO.nameIn(r,id),mn=meName(p),you=(n,w)=>n===mn?w||"you":esc(n);
    const base={ro:!on,pay:rows,edit:M.infoBtn({mess:"livemess",work:"work"}[r.type]||"live")+(own&&on?`<button class="pjed" data-room="edit">Edit</button>`:""),
      meta:`${mark(p)}${on?count:(r.closedAt?"since "+shortD(iso(r.closedAt))+", ":"")+"only to read"}`,
      asks:on?(reqs[r.id]||[]).map(q=>reqCard(r,q)).join(""):offer,
      acts:`<div class="lroom"><div class="lr-acts">${on?act("share","Invite","invite"):""}${act("people","People","people")}${act("log","Changes","log")}</div></div>`,
      // paid by one, and the other hasn't said "Got it" yet
      sent:big=>p.sent.length?`<div class="settle" role="list">${p.sent.map(x=>{const raw=data[r.id].payments.find(y=>y.id===x.id),yes=RO.canConfirm(r,me,raw),no=RO.canCancel(r,me,raw),b=big(x);
        return`<div class="pcard sentc${b?" big":""}" role="listitem"><div class="pw"><span>${you(x.from,"You")}</span><i>${M.pjIcon("arrow")}</i><span class="vh"> paid </span><span>${you(x.to)}</span></div><b class="num"${b?` style="--fs:${M.figSize(M.tk2(x.amount),36,250)}px"`:""}>${M.tk2(x.amount)}</b>
          <div class="lr-w"><small>${x.wait?"Waiting to send":yes?"Did you get it?":"Waiting for "+esc(x.to)+" to tap “Got it”"}</small>${no?`<button type="button" class="btn" data-room="unpay:${esc(x.id)}">${yes?"Not yet":"Take back"}</button>`:""}${yes?`<button type="button" class="btn yes" data-room="got:${esc(x.id)}">Got it</button>`:""}</div></div>`}).join("")}</div>`:"",
      step(t){const i=rows.findIndex(x=>x.from===t.from&&x.to===t.to),f=p.ids[t.from],to=p.ids[t.to],s=RO.payStep(r,me,f,to);
        return s==="wait"?`<small class="pnote">${esc(t.from)} taps “I paid” first</small>`:s?`<button type="button" class="btn sm paidbtn" data-room="pay:${i}">${s==="mark"?"Mark paid":f===me?"I paid":"Got it"}</button>`:""},
      note:it=>`${it.by===me?"":`, added by ${esc(who(it.by))}`}${it.edited&&it.edited!==it.by?`, changed by ${esc(who(it.edited))}`:""}${it.wait?` <em class="rwait">Waiting to send</em>`:""}`,
      tag(n){const id=p.ids[n],x=(r.people||{})[id]||{};return id===me?"":x.leftAt?` <span class="pill line">left</span>`:RO.isLive(r,id)?"":` <span class="pill line">by name</span>`},
      end:`<div class="lr-end">${on&&own?`${r.type==="work"?"":`<button type="button" data-room="keep">Make it my own bill</button>`}<button type="button" data-room="close">Close the room</button>`:on?`<button type="button" data-room="leave">Leave the room</button>`:`<button type="button" data-room="leave">Take it off my list</button>`}</div>`};
    return ext(r)?T.parts(r,p,base):base;
  }

  /* ---------- the cost form (openItem in index.html) asks these ---------- */
  const rawCost=(p,it)=>data[p.room].entries.find(x=>x.id===it.id);
  function mayEdit(p,idx){
    const r=rooms[p.room];if(idx<0)return canAdd();if(ext(r))return T.mayEdit(r,p,p.items[idx]);const it=p.items[idx],c=it&&rawCost(p,it);if(!c)return false;
    if(RO.canEditCost(r,U.uid,c))return true;openCost(p,it);return false;
  }
  function sharing(p,it){const r=rooms[p.room],L=RO.labels(r);return RO.everyone(r).filter(x=>!x.out&&(!x.leftAt||(it.some&&it.for||[]).includes(L[x.id]))).map(x=>L[x.id])}
  const wrote=(p,it)=>{const c=rawCost(p,it)||it,n=id=>id===U.uid?"you":esc(RO.nameIn(rooms[p.room],id));
    return"Added by "+n(c.createdBy)+", "+clock(c.createdAt)+(c.updatedAt?". Changed by "+n(c.updatedBy)+", "+clock(c.updatedAt):"")};
  // someone else's cost, to read
  function openCost(p,it){
    showSheet(head(esc(it.label))+`<dl class="lfacts"><dt>Amount</dt><dd class="num">${tk(it.amount)}</dd><dt>Category</dt><dd>${esc(it.cat)}</dd><dt>Paid by</dt><dd>${esc(it.paidBy||"—")}</dd>
      <dt>For</dt><dd>${it.some?esc(it.for.join(", ")):"Everyone"}</dd>${it.date?`<dt>Date</dt><dd>${shortD(it.date)}</dd>`:""}</dl>
      <p class="phelp">${wrote(p,it)}.${open(rooms[p.room])?" Only the person who added it and the room's owner can change it.":""}</p>`,null,{noFocus:true});
  }
  const inLog=(p,what,amount,paid,who)=>{const L=RO.labels(rooms[p.room]),n=ids=>ids.map(i=>L[RO.realId(rooms[p.room],i)]).filter(Boolean).join(", "),x={what,amount};
    const w=n(Object.keys(paid||{}));if(w)x.paid=w;if(who&&who.length)x.for=n(who);return x};
  // a new cost (it: null) or a changed one, from what the form holds; returns what's wrong, or ""
  async function saveCost(p,it,row){
    const r=rooms[p.room];if(!r||!open(r))return"This room is closed now.";
    const amount=Math.round(row.amount*100)/100,pay=RO.paidIds(r,row.paidBy,amount);if(pay.msg)return pay.msg;
    if(ext(r))return T.saveCost(r,p,it,row,amount,pay.ids);
    const v={cat:row.cat.slice(0,60),what:row.label.slice(0,200),amount,paidBy:pay.ids},forWho=(row.for||[]).map(n=>p.ids[n]).filter(Boolean),b=fs.batch(),col=roomRef(r.id).collection("entries");
    const after=inLog(p,v.what,amount,v.paidBy,forWho);
    if(!it){const ref=col.doc(),d=Object.assign(v,{date:today(),createdBy:U.uid,createdAt:Date.now()});if(forWho.length)d.forWho=forWho;
      d.log=line(b,r.id,"cost_add",ref.id,null,after);b.set(ref,d)}
    else{const c=rawCost(p,it);if(!c||c.gone)return"This cost was just deleted.";
      if(JSON.stringify([c.cat,c.what,c.amount,Object.entries(c.paidBy||{}).sort(),(c.forWho||[]).slice().sort()])===JSON.stringify([v.cat,v.what,amount,Object.entries(v.paidBy).sort(),forWho.slice().sort()])){closeSheet();return""}
      v.forWho=forWho.length?forWho:FV.delete();
      b.update(col.doc(c.id),Object.assign(v,{updatedBy:U.uid,updatedAt:Date.now(),log:line(b,r.id,"cost_edit",c.id,inLog(p,c.what,c.amount,c.paidBy,c.forWho),after)}))}
    const msg=await commit(b);if(!msg){closeSheet();toast(it?"Saved":"Added",{ok:true})}return msg;
  }
  const setGone=(rid,c,gone)=>{const b=fs.batch(),x={what:c.what,amount:c.amount};
    b.update(roomRef(rid).collection("entries").doc(c.id),{gone,updatedBy:U.uid,updatedAt:Date.now(),log:line(b,rid,gone?"cost_del":"cost_back",c.id,x,x)});return commit(b)};
  async function dropCost(p,it){
    const c=rawCost(p,it),rid=p.room;if(!c)return;if(ext(rooms[rid]))return T.dropCost(rooms[rid],p,c);const msg=await setGone(rid,c,true);if(msg)return toast(msg,{err:true});
    closeSheet();toast("Cost deleted",{label:"Undo",run:async()=>{const m=await setGone(rid,c,false);toast(m||"Restored",m?{err:true}:undefined)}});
  }

  /* ---------- payments ---------- */
  // the first one the person looking can record, so the form starts with it
  const firstPay=p=>{const l=RO.toPay(p),r=rooms[p.room];return l.find(t=>RO.newPayStatus(r,U.uid,p.ids[t.from],p.ids[t.to]))||l[0]};
  async function addPay(rid,from,to,amount,date){
    const r=rooms[rid],me=U.uid,status=RO.newPayStatus(r,me,from,to),N=id=>RO.nameIn(r,id);
    if(!status)return to===me?N(from)+" uses MoTa too, so they tap “I paid” first. Then you tap “Got it”.":"You can record what you paid yourself, or a payment by someone who is here by name only.";
    const b=fs.batch(),ref=roomRef(rid).collection("payments").doc(),now=Date.now(),d={from,to,amount:Math.round(amount*100)/100,status,date:date||today(),createdBy:me,createdAt:now},after={from,to,amount:d.amount};
    if(status==="done"){d.doneAt=now;after.own=true}
    d.log=line(b,rid,status==="sent"?"pay_sent":"pay_done",ref.id,null,after);b.set(ref,d);
    const msg=await commit(b);if(msg)return msg;
    if(status==="sent")toast("Now "+N(to)+" taps “Got it” on their phone",{ok:true});else{toast(paidWord(r,d),{ok:true});cheer(rid)}
    return"";
  }
  const paidWord=(r,x)=>r.type==="work"&&x.from===r.ownerUid?"Advance added":"Settled";
  const cheer=rid=>{const p=proj(rid);if(p&&p.loaded&&!p.sent.length&&!RO.toPay(p).length)confetti()};
  async function savePay(p,pm){const msg=await addPay(p.room,p.ids[pm.from],p.ids[pm.to],pm.amount,pm.date);if(!msg)closeSheet();return msg}
  async function gotIt(rid,id){
    const x=data[rid].payments.find(y=>y.id===id);if(!x)return"";const b=fs.batch(),now=Date.now();
    b.update(roomRef(rid).collection("payments").doc(id),{status:"done",doneAt:now,updatedBy:U.uid,log:line(b,rid,"pay_done",id,null,{from:x.from,to:x.to,amount:x.amount})});
    const msg=await commit(b);if(!msg){toast(paidWord(rooms[rid],x),{ok:true});cheer(rid)}return msg;
  }
  async function unpay(rid,id){
    const x=data[rid].payments.find(y=>y.id===id);if(!x)return"";const b=fs.batch();
    b.update(roomRef(rid).collection("payments").doc(id),{gone:true,updatedBy:U.uid,log:line(b,rid,"pay_no",id,{from:x.from,to:x.to,amount:x.amount})});
    const msg=await commit(b);if(!msg)toast("Taken back. It's owed again.");return msg;
  }
  function openPay(p,x){
    const r=rooms[p.room],raw=data[p.room].payments.find(y=>y.id===x.id),can=raw&&RO.canCancel(r,U.uid,raw);
    showSheet(head("Payment")+`<dl class="lfacts"><dt>Amount</dt><dd class="num">${tk(x.amount)}</dd><dt>From</dt><dd>${esc(x.from)}</dd><dt>To</dt><dd>${esc(x.to)}</dd><dt>Date</dt><dd>${shortD(x.date)||"—"}</dd></dl>
      <p class="phelp">Recorded by ${raw&&raw.createdBy===U.uid?"you":esc(RO.nameIn(r,x.by))}${raw&&raw.doneAt?", settled "+clock(raw.doneAt):""}.${can||!open(r)?"":" Only the one who got the money can take it back."}</p>
      ${can?`<div class="row" style="justify-content:flex-end"><button type="button" class="btn danger" id="pyNo"><span>Take back</span></button></div>`:""}`,sh=>{
      const b=sh.querySelector("#pyNo");if(b)b.onclick=async()=>{if(!b.classList.contains("armed")){b.classList.add("armed");b.lastChild.textContent="Tap again to take back";return}if(!await busy(b,()=>unpay(p.room,x.id)))closeSheet()}},{noFocus:true});
  }

  /* ---------- a bill goes live ---------- */
  // a code nobody uses (checked with the database); throws when it can't be reached
  async function freeCode(){for(let i=0;i<5;i++){const c=RO.newCode();if(!(await fs.collection("invites").doc(c).get({source:"server"})).exists)return c}throw new Error("code")}
  const whyNot=e=>e&&e.code==="permission-denied"?unpub():"Couldn't reach the database. Check your internet connection and try again.";
  const invite=(b,code,rid,name)=>{const until=Date.now()+RO.CODE_DAYS*DAY;b.set(fs.collection("invites").doc(code),{roomId:rid,roomName:name,createdBy:U.uid,expiresAt:new Date(until)});return until};
  // a new room with everything in it, saved in one go. m: {room, costs, pays, meals?}; more: what else goes with it
  async function create(ref,m,more){
    if(!online())return OFFLINE;if(m.msg)return m.msg;let code;try{code=await freeCode()}catch(e){return whyNot(e)}
    const b=fs.batch(),room=Object.assign({},m.room,{code,codeUntil:invite(b,code,ref.id,m.room.name)});delete room.id;
    const log=room.log=line(b,ref.id,"start",ref.id,null,{costs:m.costs.length});b.set(ref,room);
    m.costs.forEach(c=>b.set(ref.collection("entries").doc(),Object.assign({},c,{log})));m.pays.forEach(c=>b.set(ref.collection("payments").doc(),Object.assign({},c,{log})));
    for(const id of Object.keys(m.meals||{}))b.set(ref.collection("meals").doc(id),m.meals[id]);
    if(more)more(b);return commit(b,unpub());
  }
  const start=(id,x)=>Object.assign({me:U.uid,myName:myName(),photo:myPhoto(),now:Date.now(),id,today:today()},x);
  async function openLive(p,meName){
    const ref=fs.collection("rooms").doc(),msg=await create(ref,RO.fromProject(p,start(ref.id,{meName})));if(msg)return msg;
    openRoom(ref.id);openShare(ref.id);return"";
  }
  // which of the names in a bill is probably the person looking
  function guessMe(mem){const low=s=>s.trim().toLowerCase(),me=low(myName()),g=mem.filter(n=>low(n)===me),f=g.length?g:mem.filter(n=>low(n).split(" ")[0]===me.split(" ")[0]);return f.length===1?f[0]:null}
  const mePick=(mem,none)=>mem.length?`<div class="field"><label id="meL">Which one is you?</label><div class="qchips" role="group" aria-labelledby="meL">${mem.map(n=>`<button type="button" class="chip" data-me="${esc(n)}">${esc(n)}</button>`).join("")}${none?`<button type="button" class="chip" data-me="">${none}</button>`:""}</div></div>`:"";
  // the names to pick yourself from: get() tells which (null: none yet)
  function bindMe(sh,pick){const paint=()=>sh.querySelectorAll("[data-me]").forEach(x=>x.setAttribute("aria-pressed",String(pick!=null&&x.dataset.me===pick)));paint();
    sh.addEventListener("click",e=>{const b=e.target.closest("[data-me]");if(b){pick=b.dataset.me;paint()}});return()=>pick}
  function openInvite(pid){
    const p=M.entries().find(x=>x.id===pid);if(!p)return;const mem=(p.members||[]).map(m=>m.name);let me=null;
    form(`${formHead("Invite friends","live")}
      <p class="phelp">${esc(quote(p.name))} becomes a live room: everyone adds costs from their own phone and sees the same split. All its costs come along, and what you have now stays as a copy to read.</p>
      ${mePick(mem,"I'm not sharing it")}
      <p class="phelp">You let each person in yourself. Friends without MoTa stay as names, and anyone in the room can add their costs.</p>${submitRow("Open the room")}`,
      ()=>mem.length&&me()==null?"Tap which one is you.":openLive(p,me()||""),sh=>{me=bindMe(sh,guessMe(mem))},{noFocus:true});
  }
  function openRoom(rid){closeSheet();go("next");st.tab=(rooms[rid]||{}).type==="mess"&&M.featOn("mess")?"mess":"project";st.project=ID+rid;st.account=null;window.scrollTo(0,0);render()}

  /* ---------- the code and the link ---------- */
  function openShare(rid){
    const r=rooms[rid];if(!r||!r.code)return;const own=mine(r),old=(r.codeUntil||0)<Date.now(),link=RO.inviteLink(location.href,r.code),code=RO.showCode(r.code),owner=own?"You":esc(RO.nameIn(r,r.ownerUid));
    const text="Join "+quote(r.name)+" on MoTa "+({mess:"to count your meals and see your bill",work:"to write what you spend on the job"}[r.type]||"to split the bill")+". Open the link, or type the code "+code+" in MoTa (More, then Join a room).";
    const L=window.MoTaLang,say=L?L.t(text.replace(code,L.mark(code)).replace(quote(r.name),"“"+L.mark(r.name)+"”")):text;
    showSheet(head("Invite to "+esc(quote(r.name)))+(old?`<p class="phelp">The code has stopped working. ${own?"Make a new one to invite more people.":"Ask "+owner+" for a new one."}</p>`
      :`<p class="phelp">Send the link, or read out the code. ${owner} ${own?"let":"lets"} each person in; the code alone opens nothing.</p>
      <div class="lcode" id="lrCode">${esc(code)}</div><p class="phelp" style="text-align:center">Works until ${shortD(iso(r.codeUntil))}</p>
      <div class="row" style="gap:10px;justify-content:center"><button type="button" class="btn ${navigator.share?"ghost":""}" id="lrCopy">Copy link</button>${navigator.share?`<button type="button" class="btn" id="lrShare">Share</button>`:""}</div>`)
      +(own?`<div class="row" style="justify-content:center"><button type="button" class="btn ghost sm" id="lrNew">Make a new code</button></div>${old?"":`<p class="phelp" style="text-align:center">A new code stops this one.</p>`}`:""),sh=>{
      const q=s=>sh.querySelector(s);
      if(q("#lrCopy"))q("#lrCopy").onclick=async()=>{let ok=false;try{await navigator.clipboard.writeText(link);ok=true}catch(e){}toast(ok?"Link copied. Paste it in your group.":"Couldn't copy. Read out the code instead.",ok?{ok:true}:{err:true})};
      if(q("#lrShare"))q("#lrShare").onclick=()=>navigator.share({title:r.name,text:say,url:link}).catch(e=>{if(!(e&&e.name==="AbortError"))toast("Couldn't share. Copy the link instead.",{err:true})});
      if(q("#lrNew"))q("#lrNew").onclick=()=>busy(q("#lrNew"),async()=>{const msg=await newCode(rid);if(!msg){openShare(rid);toast("New code made",{ok:true})}return msg});
    },{noFocus:true});
  }
  async function newCode(rid){
    if(!online())return OFFLINE;const r=rooms[rid];let code;try{code=await freeCode()}catch(e){return whyNot(e)}
    const b=fs.batch(),old=r.code,until=invite(b,code,rid,r.name),log=line(b,rid,"code",rid);b.delete(fs.collection("invites").doc(old));
    b.update(roomRef(rid),{code,codeUntil:until,log});return commit(b);
  }

  /* ---------- joining ---------- */
  const askKey=()=>"mota-asks-"+U.uid,saveAsks=()=>lsSet(askKey(),asks.length?JSON.stringify(asks):null);
  // the code of the invite link this phone opened, if it's still fresh
  function invited(){const m=/^([A-Z0-9]{6})@(\d+)$/.exec(lsGet(M.JOIN_KEY)||"");return m&&Date.now()-m[2]<3*DAY?RO.readCode(m[1]):""}
  const IN_APP=/FBAN|FBAV|FB_IAB|Instagram|Messenger|; wv\)/i.test(navigator.userAgent);
  const homeHint=code=>M.IOS&&!navigator.standalone?`<p class="phelp">MoTa already on your Home Screen? Open it there instead and type ${code?"the code":"your code"} in More, then Join a room.</p>`:"";
  // not signed in: a room needs a name behind every person. Some apps open links inside themselves, where Google sign-in is refused
  function openSignIn(code){
    const c=code?`<div class="lcode">${RO.showCode(code)}</div>`:"",can=!!store.auth;
    showSheet(head(code?"You're invited to a live room":"Live rooms")+`<div class="lr-signin" hidden></div>
      <p class="phelp">${code?"Friends are splitting a bill in MoTa and want you in it.":"Split a bill with friends, each from their own phone."} ${can?"Sign in with Google first, so the others know who added what. Your own entries stay private.":"This needs MoTa opened from its website, with a Google account."}</p>${c}
      ${can&&IN_APP?`<div class="banner" style="margin:0">Google sign-in doesn't work inside this app. Open the link in ${M.IOS?"Safari":"Chrome"}: tap the menu at the top, then “Open in ${M.IOS?"Safari":"browser"}”.</div>`:""}${homeHint(code)}
      ${can?`<div class="row" style="justify-content:center"><button type="button" class="btn" id="lrIn" style="display:inline-flex;align-items:center;gap:9px">${M.G_LOGO.replace("<svg ",'<svg width="18" height="18" ')}Continue with Google</button></div>`:""}`,
      sh=>{const b=sh.querySelector("#lrIn");if(b)b.onclick=()=>store.signIn()},{noFocus:true});
  }
  function openJoin(code){
    if(!U)return openSignIn(code||"");
    form(`${formHead("Join a room","live")}<p class="phelp">Type the 6-letter code your friend sent, or paste the link.</p>
      <div class="field"><label for="f-code">Code</label><input id="f-code" name="code" class="lin" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7P 4QX" value="${code?RO.showCode(code):""}"></div>${submitRow("Next")}`,
      async(fd,sh)=>{const c=RO.readCode(fd.code);if(!c)return"A code has 6 letters and numbers, like K7P 4QX.";const r=await findRoom(c);if(r.msg)return r.msg;
        if(rooms[r.rid]){openRoom(r.rid);toast("You're already in "+quote(rooms[r.rid].name));return""}openAsk(c,r);return""},
      sh=>{if(code)sh.querySelector("#frm").requestSubmit()});
  }
  async function findRoom(code){
    if(!online())return{msg:OFFLINE};let s;try{s=await fs.collection("invites").doc(code).get({source:"server"})}catch(e){return{msg:whyNot(e)}}
    if(!s.exists)return{msg:"No room uses this code now. Check it, or ask your friend for a new one."};const d=s.data();
    return d.expiresAt.toMillis()<Date.now()?{msg:"This code has stopped working. Ask your friend for a new one."}:{rid:d.roomId,name:d.roomName};
  }
  function openAsk(code,r){
    form(`${formHead("Join "+esc(quote(r.name))+"?")}<p class="phelp">The room's owner sees your name${myPhoto()?" and picture":""} and lets you in. Then you see its costs and can add yours. Your own MoTa stays private: nobody in the room sees it.</p>
      <div class="field"><label for="f-name">Your name in the room</label><input id="f-name" name="name" maxlength="60" value="${esc(myName())}"></div>${submitRow("Ask to join")}`,
      async fd=>{const name=RO.cleanName(fd.name);if(!name)return"Write your name, so the owner knows it's you.";if(!online())return OFFLINE;
        const d={name,code,createdAt:Date.now()};if(myPhoto())d.photo=myPhoto();
        try{await store.sent(roomRef(r.rid).collection("requests").doc(U.uid).set(d))}catch(e){return e&&e.code==="permission-denied"?"This room can't be joined now. The code may have just stopped. Ask your friend for a new one.":whyNot(e)}
        asks=asks.filter(a=>a.rid!==r.rid);asks.push({rid:r.rid,name:r.name});saveAsks();watchAsk(asks[asks.length-1]);closeSheet();goPage("project");toast("Asked. Now the owner has to allow you.",{ok:true});return""},null,{swap:true});
  }
  // my own question: gone without the room opening means the owner said no
  function watchAsk(a){
    if(askOff[a.rid])askOff[a.rid]();
    askOff[a.rid]=roomRef(a.rid).collection("requests").doc(U.uid).onSnapshot({includeMetadataChanges:true},s=>{
      if(s.exists||s.metadata.fromCache)return;
      setTimeout(()=>{if(asks.some(x=>x.rid===a.rid)&&!rooms[a.rid]){dropAsk(a.rid);toast("You weren't let into "+quote(a.name));draw()}},4000)},()=>{});
  }
  function dropAsk(rid){if(askOff[rid]){askOff[rid]();delete askOff[rid]}asks=asks.filter(a=>a.rid!==rid);saveAsks()}
  async function unask(rid){try{await store.sent(roomRef(rid).collection("requests").doc(U.uid).delete())}catch(e){return whyNot(e)}dropAsk(rid);draw();return""}
  // someone asks to join a room of mine
  function watchReqs(rid){
    reqOff[rid]=roomRef(rid).collection("requests").onSnapshot(s=>{
      reqs[rid]=s.docs.map(d=>Object.assign({uid:d.id},d.data())).filter(q=>!rooms[rid]||!RO.isLive(rooms[rid],q.uid)).sort((a,b)=>a.createdAt-b.createdAt);
      const fresh=reqs[rid].filter(q=>!seenReq.has(rid+q.uid+q.createdAt));fresh.forEach(q=>seenReq.add(rid+q.uid+q.createdAt));
      if(fresh.length&&rooms[rid]&&!(TABS.includes(st.tab)&&(!st.project||cur()===rid)))toast(fresh[0].name+" wants to join "+quote(rooms[rid].name),{label:"See",run:()=>openRoom(rid)});
      draw()},()=>{if(reqOff[rid]){delete reqOff[rid];delete reqs[rid]}});
  }
  const freeNames=r=>RO.everyone(r).filter(x=>/^n_/.test(x.id)&&!x.leftAt);
  // Allow: if some people are in the room by name only, first ask whether this is one of them
  function allow(rid,uid,el){
    const r=rooms[rid],q=(reqs[rid]||[]).find(x=>x.uid===uid);if(!r||!q)return;const free=freeNames(r),job=r.type==="work";
    if(!free.length)return busy(el,()=>letIn(rid,q,""));
    let pick=RO.guessLink(r,q.name);const L=RO.labels(r);
    form(`${formHead("Is "+esc(q.name)+" one of these?")}<p class="phelp">If a name here is them, tap it: its costs and share become theirs. Otherwise they join as someone new${job?"":" and share the bill too"}.</p>
      <div class="qchips" role="group" aria-label="Who is it">${free.map(x=>`<button type="button" class="chip" data-who="${esc(x.id)}">${esc(L[x.id])}</button>`).join("")}<button type="button" class="chip" data-who="">Someone new</button></div>${submitRow("Let "+esc(q.name)+" in")}`,
      async()=>{const msg=await letIn(rid,q,pick);if(!msg)closeSheet();return msg},sh=>{
        const paint=()=>sh.querySelectorAll("[data-who]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.who===pick)));paint();
        sh.addEventListener("click",e=>{const b=e.target.closest("[data-who]");if(b){pick=b.dataset.who;paint()}})},{noFocus:true});
  }
  // what a name brings along when it turns out to be a member: its place, its percentage, and whether it shares
  const carry=(x,to)=>{to.at=x.at;if(x.pct!=null)to.pct=x.pct;if(x.out)to.out=true;return to};
  async function letIn(rid,q,link){
    const r=rooms[rid],was=r.people[q.uid];if(r.uids.length>=RO.MAX_PEOPLE)return"A room can have "+RO.MAX_PEOPLE+" people.";
    const x={name:RO.cleanName(q.name),at:was?was.at:Date.now()};if(was&&was.pct!=null)x.pct=was.pct;if(photoOk(q.photo))x.photo=q.photo;if(r.type==="work")x.out=true;if(link)carry(r.people[link],x);
    const set={["people."+q.uid]:x,uids:FV.arrayUnion(q.uid)},after={name:x.name};if(link){set["people."+link+".same"]=q.uid;after.link=RO.labels(r)[link]}
    const msg=await changeRoom(rid,set,"join",null,after,b=>b.delete(roomRef(rid).collection("requests").doc(q.uid)));if(!msg)toast(x.name+" is in"+(x.pct==null&&!x.out&&RO.everyone(r).some(y=>y.pct!=null)?". Set their percentage in Edit":""),{ok:true});return msg;
  }
  const decline=async(rid,uid)=>{const q=(reqs[rid]||[]).find(x=>x.uid===uid);try{await store.sent(roomRef(rid).collection("requests").doc(uid).delete())}catch(e){return whyNot(e)}toast((q?q.name:"They")+" wasn't let in");return""};

  /* ---------- people ---------- */
  function openPeople(rid){
    const r=rooms[rid],own=mine(r)&&open(r),job=r.type==="work",L=RO.labels(r),btn=(a,l)=>`<button type="button" class="btn ghost sm" data-p="${a}">${l}</button>`;
    const row=x=>{const live=RO.isLive(r,x.id),name=/^n_/.test(x.id);
      return`<div class="lrow">${face(x)}<div><div class="t">${esc(L[x.id])}${x.id===U.uid?` <span class="pill line">you</span>`:""}</div><div class="s">${x.id===r.ownerUid?(job?"Boss":"Owner"):x.leftAt?"Left on "+shortD(iso(x.leftAt)):live?"Uses MoTa":"By name only"}${x.out&&!job?", not sharing the cost":""}</div></div>
        <div class="acts">${!own||x.leftAt||x.id===U.uid?"":(name&&r.uids.length>1?btn("link:"+x.id,"Link"):"")+btn("remove:"+x.id,"Remove")}</div></div>`};
    showSheet(head("People")+`<div class="list">${RO.everyone(r).filter(x=>x.id!=="team").map(row).join("")}</div>
      ${own?`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:8px"><div class="field"><label for="f-name">Add someone without MoTa</label><div class="row" style="gap:8px;flex-wrap:nowrap"><input id="f-name" name="name" maxlength="60" placeholder="Their name" autocomplete="off"><button class="btn sm" type="submit">Add</button></div></div><div class="err" id="ferr"></div></form>
      <p class="phelp">${freeNames(r).length&&r.uids.length>1?"Link: the name turned out to be someone who joined. ":""}People with MoTa join with the code (Invite).</p>`:""}`,sh=>{
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-p]");if(!b)return;const[k,id]=b.dataset.p.split(":");k==="link"?openLink(rid,id):openRemove(rid,id)});
      const f=sh.querySelector("#frm");if(f)f.onsubmit=async e=>{e.preventDefault();const n=RO.cleanName(new FormData(f).get("name")),err=sh.querySelector("#ferr"),b=f.querySelector("button");if(!n)return err.textContent="Write their name.";
        if(Object.values(RO.labels(rooms[rid])).some(x=>x.toLowerCase()===n.toLowerCase()))return err.textContent=n+" is already here. Use another name, like “"+n+" 2nd”.";
        if(RO.everyone(rooms[rid]).length>=RO.MAX_PEOPLE)return err.textContent="A room can have "+RO.MAX_PEOPLE+" people.";
        b.disabled=true;const msg=await changeRoom(rid,{["people.n_"+Date.now().toString(36)]:Object.assign({name:n,at:Date.now()},job?{out:true}:{})},"name_add",null,{name:n});b.disabled=false;
        if(msg)return err.textContent=msg;openPeople(rid);toast(n+" added",{ok:true})};
    },{noFocus:true,swap:!!document.querySelector(".sheet")});
  }
  function openLink(rid,id){
    const r=rooms[rid],L=RO.labels(r);let pick=null;
    form(`${formHead("Who is "+esc(L[id])+"?")}<p class="phelp">Everything written for ${esc(L[id])} becomes theirs, and the name goes away. This can't be undone.</p>
      <div class="qchips" role="group" aria-label="Members">${r.uids.map(u=>`<button type="button" class="chip" data-who="${esc(u)}" aria-pressed="false">${esc(L[u])}</button>`).join("")}</div>${submitRow("Link")}`,
      async()=>{if(!pick)return"Tap who it is.";const m=r.people[pick],x=r.people[id],set={["people."+id+".same"]:pick};if(m.pct==null&&x.pct!=null)set["people."+pick+".pct"]=x.pct;if(m.out&&!x.out)set["people."+pick+".out"]=FV.delete();
        const msg=await changeRoom(rid,set,"link",{name:L[id]},{name:L[pick]});if(!msg){openPeople(rid);toast("Linked",{ok:true})}return msg},
      sh=>sh.addEventListener("click",e=>{const b=e.target.closest("[data-who]");if(b){pick=b.dataset.who;sh.querySelectorAll("[data-who]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))}}),{noFocus:true,swap:true});
  }
  function openRemove(rid,id){
    const r=rooms[rid],n=esc(RO.labels(r)[id]),live=RO.isLive(r,id),d=data[rid]||{entries:[],payments:[]};
    const used=d.entries.some(c=>id in (c.paidBy||{})||(c.forWho||[]).includes(id))||d.payments.some(x=>x.from===id||x.to===id)||Object.values(r.people).some(x=>x.same===id);
    const both=!live&&!used&&ready(rid)&&d.entries.some(c=>!c.gone);
    form(`${formHead("Remove "+n+"?")}${both?`<div class="lopts"><label><input type="radio" name="how" value="now" checked><span>From now on<small>They keep their share of the costs so far, and share nothing new.</small></span></label>
        <label><input type="radio" name="how" value="all"><span>From every cost<small>As if they were never part of this. The others' shares go up.</small></span></label></div>`
      :`<p class="phelp">${live?"They can't open the room any more. ":""}Their costs stay${r.type==="work"?"":", and they keep their share of what was bought until now"}. ${live?"To come back they have to ask again.":""}</p>`}${submitRow("Remove")}`,
      async fd=>{const gone=both&&fd.how==="all"||!live&&!used&&!both&&ready(rid),set={["people."+id+(gone?"":".leftAt")]:gone?FV.delete():Date.now()};if(live)set.uids=FV.arrayRemove(id);
        const msg=await changeRoom(rid,set,"remove",{name:RO.labels(r)[id]});if(!msg){openPeople(rid);toast("Removed")}return msg},null,{noFocus:true,swap:true});
  }

  /* ---------- the room itself ---------- */
  const openEdit=rid=>types().then(()=>{if(rooms[rid])editRoom(rid)});
  function editRoom(rid){
    const r=rooms[rid],L=RO.labels(r),bill=(r.type||"party")==="party",share=bill?RO.everyone(r).filter(x=>!x.out):[],more=T?T.settings(r):null;let pct=share.some(x=>x.pct!=null);
    form(`${formHead("Edit room")}<div class="field"><label for="f-name">Name</label><input id="f-name" name="name" maxlength="80" value="${esc(r.name)}"></div>
      <div class="field"><label for="f-date">Date</label><input id="f-date" name="date" type="date" value="${esc(r.date)}"></div>
      ${bill?`<div class="field"><label id="spL">Split</label><div class="chips" role="group" aria-labelledby="spL"><button type="button" class="chip" data-split="0">Equally</button><button type="button" class="chip" data-split="1">By percentage</button></div></div>
      <div id="pcts"><div class="list">${share.map(x=>`<div class="lrow pct field"><label for="p-${esc(x.id)}" style="padding:0;font-size:15px;color:var(--ink)">${esc(L[x.id])}</label><input id="p-${esc(x.id)}" name="p-${esc(x.id)}" inputmode="decimal" autocomplete="off" placeholder="the rest" value="${x.pct==null?"":x.pct}"></div>`).join("")}</div>
        <p class="phelp" style="margin-top:8px">Leave one empty to give them the rest. All filled in must make 100. A cost for only some people is always shared equally.</p></div>`:""}${more?more.html:""}${submitRow("Save")}`,
      async fd=>{const name=fd.name.trim(),set={},what=[];if(!name)return"Give the room a name.";let sum=0,empty=0;
        if(name!==r.name){set.name=name;what.push("the name")}if((fd.date||"")!==r.date){set.date=fd.date||"";what.push("the date")}
        const now=share.map(x=>{const v=String(fd["p-"+x.id]||"").replace(/[%\s]/g,"");if(!pct||!v){empty++;return null}const n=+v;sum+=n;return n});
        if(now.some(n=>n!=null&&!(n>=0&&n<=100)))return"A percentage is between 0 and 100.";
        if(pct&&empty<share.length&&(sum>100.001||!empty&&Math.abs(sum-100)>.001))return"The percentages make "+Math.round(sum*100)/100+". They should make 100.";
        share.forEach((x,i)=>{if((x.pct==null?null:+x.pct)!==now[i])set["people."+x.id+".pct"]=now[i]==null?FV.delete():now[i]});if(Object.keys(set).some(k=>k.startsWith("people.")))what.push("the split");
        if(more){const m=more.read(fd,set,what);if(m)return m}
        if(!what.length){closeSheet();return""}
        const msg=await changeRoom(rid,set,"edit",null,{what:what.join(" and ")});if(!msg){closeSheet();toast("Saved",{ok:true})}return msg},
      sh=>{const paint=()=>{sh.querySelectorAll("[data-split]").forEach(x=>x.setAttribute("aria-pressed",String((x.dataset.split==="1")===pct)));if(bill)sh.querySelector("#pcts").hidden=!pct};paint();if(more)more.bind(sh);
        sh.addEventListener("click",e=>{const b=e.target.closest("[data-split]");if(b){pct=b.dataset.split==="1";paint()}})});
  }
  function openLog(rid){
    const r=rooms[rid],some=ext(r)&&!T.seesAll(r);showSheet(head("What changed")+`<p class="phelp">${some?"Everything you did in this room, newest first. The boss sees everyone's.":"Every change in this room, newest first."} Nobody can edit or delete this list.</p><ul class="llog" id="lrLog"><li class="muted">Loading…</li></ul>`,async sh=>{
      const el=sh.querySelector("#lrLog");let s;const log=roomRef(rid).collection("log");try{s=await(some?log.where("who","==",U.uid):log.orderBy("when","desc").limit(100)).get()}catch(e){el.innerHTML=`<li class="muted">Couldn't load it. Check your internet connection.</li>`;return}
      const L=RO.labels(r);el.innerHTML=s.docs.map(d=>d.data({serverTimestamps:"estimate"})).sort((a,b)=>b.when.toMillis()-a.when.toMillis()).slice(0,100).map(x=>{return`<li><b>${x.who===U.uid?"You":esc(L[x.who]||"Someone")}</b> ${escT(RO.logText(r,x,tk))}<small>${clock(x.when.toMillis())}</small></li>`}).join("")||`<li class="muted">Nothing yet.</li>`;
    },{noFocus:true});
  }
  const owed=p=>{const l=RO.toPay(p),n=p.sent.length;return l.length||n?`<div class="banner" style="margin:0">Not everything is settled: ${[l.length?plural(l.length,"payment","payments")+" still to make":"",n?plural(n,"payment waits","payments wait")+" for “Got it”":""].filter(Boolean).join(", ")}. After closing, this can't change.</div>`:""};
  const unsure=r=>{const n=ext(r)?T.waiting(r):0;return n?`<div class="banner" style="margin:0">${plural(n,"thing still waits","things still wait")} for an OK. After closing, ${n===1?"it doesn't":"they don't"} count.</div>`:""};
  const shut=(b,r,back,more)=>{b.delete(fs.collection("invites").doc(r.code));(reqs[r.id]||[]).forEach(q=>b.delete(roomRef(r.id).collection("requests").doc(q.uid)));
    const set=Object.assign({status:"closed",closedAt:Date.now()},more);if(back)set.back=true;set.log=line(b,r.id,"close",r.id,null,back?{back:true}:null);b.update(roomRef(r.id),set)};
  function openClose(rid){
    const r=rooms[rid],p=proj(rid);form(`${formHead("Close "+esc(quote(r.name))+"?")}<p class="phelp">Nobody can add or change anything after this, and it can't be opened again. Everyone in it can still read it. Nothing is deleted.</p>${owed(p)}${unsure(r)}${submitRow("Close the room")}`,
      async()=>{const b=fs.batch();shut(b,r);const msg=await commit(b);if(!msg){closeSheet();toast("Room closed",{ok:true})}return msg},null,{noFocus:true});
  }
  // live → manual: the whole bill goes to the owner's own projects (over the copy it came from, if that's still there), and the room closes
  function openKeep(rid){
    const r=rooms[rid],p=proj(rid),from=r.from&&M.entries().find(e=>e.id===r.from&&e.type==="project");
    form(`${formHead("Make it your own bill?")}<p class="phelp">Every cost and settled payment in ${esc(quote(r.name))} goes into your own projects${from?", in place of the copy from before":""}. The room closes: the others can still read it, but not add to it.</p>${owed(p).replace("After closing, this can't change.","You can settle it in your own bill.")}${unsure(r)}${submitRow("Make it mine")}`,
      async()=>{if(!ready(rid))return"Wait a moment, the costs are still loading.";const d=data[rid],m=RO.toManual(r,d.entries,d.payments,mealsOf(rid)),id=from?from.id:store.newId(),b=fs.batch();if(from&&from.createdAt)m.createdAt=from.createdAt;
        b.set(store.col.doc(id),m);shut(b,r,true);const msg=await commit(b);if(msg)return msg;closeSheet();st.tab=m.split==="meals"?"mess":"project";st.project=id;window.scrollTo(0,0);render();toast(quote(r.name)+" is your own bill now",{ok:true});return""},null,{noFocus:true});
  }
  function openLeave(rid){
    const r=rooms[rid],p=proj(rid),on=open(r),n=meName(p),x=p.loaded&&PJ.calc(p).rows.find(y=>y.name===n),bal=x&&x.balP?`<div class="banner" style="margin:0">You ${x.balP>0?"still get "+tk(x.bal):"still owe "+tk(-x.bal)}.</div>`:"";
    form(`${formHead(on?"Leave "+esc(quote(r.name))+"?":"Take "+esc(quote(r.name))+" off your list?")}<p class="phelp">${on?"You can't see it any more. Your costs stay, and you keep your share of what was bought until now, but share nothing new. To come back, ask with the code again."
      :"You can't open it again. The others still can."+(mine(r)?" The copy from before goes back to being an ordinary bill.":"")}</p>${bal}${submitRow(on?"Leave":"Take it off")}`,
      async()=>{leaving.add(rid);unwatch(rid);const msg=await changeRoom(rid,{uids:FV.arrayRemove(U.uid),["people."+U.uid+".leftAt"]:(r.people[U.uid]||{}).leftAt||Date.now()},"left");
        if(msg){leaving.delete(rid);draw();return msg}closeSheet();st.project=null;render();toast(on?"You left "+quote(r.name):"Taken off your list");return""},null,{noFocus:true});
  }
  // on a closed room, once: your own share as an expense of your own
  async function addShare(rid){
    const r=rooms[rid],amount=shareOf(proj(rid));if(!(amount>0))return"";
    try{await store.put(shareId(rid),{type:"micro",date:r.date&&r.date<=today()?r.date:today(),desc:r.name.slice(0,60)+", my share",expr:String(amount),amount,createdAt:Date.now()})}catch(e){return"Couldn't save. Check your connection and try again."}
    draw();toast(tk(amount)+" added to your expenses",{ok:true});return"";
  }
  // what the add-on opens with
  function openHome(){
    if(!U)return openSignIn("");const bills=M.entries().filter(e=>e.type==="project"&&e.split!=="meals"&&!M.roomOf(e.id)).sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,4);
    showSheet(head("Live rooms","live")+`<p class="phelp">Split a trip, party or bill with friends, each from their own phone. Open any bill in Projects and tap <b>Invite friends</b>, or join a friend's room with their code.</p>
      ${bills.length?`<div class="field"><label>Invite friends to</label><div class="qchips">${bills.map(b=>`<button type="button" class="chip" data-h="invite:${esc(b.id)}">${esc(b.name)}</button>`).join("")}</div></div>`:""}
      <div class="row" style="gap:10px;justify-content:flex-end"><button type="button" class="btn ghost" data-h="new">New bill</button><button type="button" class="btn" data-h="join">Join a room</button></div>`,
      sh=>sh.addEventListener("click",e=>{const b=e.target.closest("[data-h]");if(b)act(b.dataset.h)}),{noFocus:true});
  }

  /* ---------- every button with data-room comes here ---------- */
  function act(a,el){
    const i=a.indexOf(":"),k=i<0?a:a.slice(0,i),v=i<0?"":a.slice(i+1),rid=cur(),[x,y]=v.split("/");
    if(k==="join")return openJoin("");if(k==="home")return openHome();
    if(["messhome","workhome","job","invitemess"].includes(k))return types().then(t=>{if(t)t.act(k,v,el)});
    if(!U)return openSignIn("");if(k==="invite")return openInvite(v);if(k==="new")return openForm("project");
    if(k==="allow")return allow(x,y,el);if(k==="decline")return busy(el,()=>decline(x,y));if(k==="unask")return busy(el,()=>unask(v));if(k==="again")return busy(el,again);
    if(k==="task")return void(RT&&RT.act(v,el));
    if(!rooms[rid])return;
    if(k==="pay")return busy(el,()=>{const p=proj(rid),t=RO.toPay(p)[+v];return t?addPay(rid,p.ids[t.from],p.ids[t.to],t.amount):""});
    if(k==="got")return busy(el,()=>gotIt(rid,v));if(k==="unpay")return busy(el,()=>unpay(rid,v));if(k==="myshare")return busy(el,()=>addShare(rid));
    if(k==="noshare"){lsSet("mota-share-"+rid,"1");return draw()}
    const o={share:openShare,people:openPeople,log:openLog,edit:openEdit,close:openClose,keep:openKeep,leave:openLeave}[k];if(o)o(rid);else if(ext(rooms[rid]))T.act(k,v,el);
  }
  // what the screens of the room types work with
  const X={M,FV,head,form,submitRow,busy,line,commit,icon,face,photoOk,proj,draw,clock,iso,quote,inLog,drawTasks,addPay,create,start,shut,openRoom,openShare,openSignIn,guessMe,mePick,bindMe,roomRef,mealsOf,meName,OFFLINE,online,
    me:()=>U&&U.uid,room:rid=>rooms[rid],data:rid=>data[rid],fs:()=>fs,cur};

  const roomFor=p=>ext(rooms[p.room]);
  return{types,card:p=>roomFor(p)?T.card(rooms[p.room],p):null,going:p=>{const r=rooms[p.room];return open(r)&&!!roomFor(p)&&(r.type!=="party"||T.waiting(r)>0)},extra:(p,it)=>roomFor(p)?T.extra(rooms[p.room],p,it):null,
    meal:(p,i,d)=>roomFor(p)&&T.meal(rooms[p.room],p,i,d),nextMonth:p=>roomFor(p)&&T.openNext(rooms[p.room],p),pdf:p=>roomFor(p)&&T.pdf(rooms[p.room],p),
    tasks:tasksForMe,taskRooms:openRooms,taskSection:rid=>RT?RT.section(rid):"",open:openRoom,rooms:()=>shownRooms().map(r=>({id:r.id,name:r.name,type:r.type,open:open(r)})),
    // the room, and its own cost form with what the agent understood filled in. The costs may still be on their way
    addCost(rid,pre,n){if(!n)openRoom(rid);if(cur()!==rid)return;if(canAdd())return M.openItem(proj(rid),-1,Object.assign({paidBy:meName(proj(rid))},pre));if((n||0)<40)setTimeout(()=>this.addCost(rid,pre,(n||0)+1),150)},
    addTask:(rid,pre)=>{const go=()=>{RT.watch(rid);RT.form(rid,null,pre)};if(roomTasks())go();else rtLoad.then(()=>{if(RT)go()})},
    user,act,list,mark,closed:p=>!!rooms[p.room]&&!open(rooms[p.room]),asks:asksHtml,page,project,canAdd,parts,mayEdit,sharing,wrote,saveCost,dropCost,firstPay,savePay,openPay,myName:meName};
};
