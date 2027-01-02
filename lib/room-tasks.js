/* A live room's tasks: what has to be done and who does it. lib/room-ui.js loads this (after lib/tasks.js and lib/task-row.js)
   when a room is opened, or when Tasks is on, and hands over what it works with (X). They're asked for apart from the room's
   costs: if the database refuses them (its new rules aren't published yet), the room works as it did before.
   Who may change what: roomMay in lib/tasks.js, and the rules */
window.MoTaRoomTasks=function(X){
  "use strict";
  const{M,FV}=X,T=window.MoTaTasks,RO=window.MoTaRoom,K=window.MoTaTaskRow(M),{esc,today,toast,showSheet,closeSheet,plural}=M;
  let box={},more="";   // box: each room's tasks as they come in; more: the room whose done tasks are shown

  function watch(rid){
    const old=box[rid];if(old&&!(old.no&&Date.now()-old.no>60000))return;
    const b=box[rid]={list:[],ok:false,no:0,off:()=>{}};
    b.off=X.roomRef(rid).collection("tasks").orderBy("createdAt","desc").limit(200).onSnapshot({includeMetadataChanges:true},s=>{
      if(box[rid]!==b)return;const l=s.docs.map(d=>Object.assign({},d.data(),{id:d.id,held:d.metadata.hasPendingWrites})).filter(x=>!x.gone),same=JSON.stringify(l)===JSON.stringify(b.list)&&(b.ok||!M.featOn("tasks"));
      b.list=l;b.ok=true;b.no=0;if(!same)X.drawTasks()},()=>{if(box[rid]===b){const had=b.list.length;b.no=Date.now();b.list=[];if(had||M.isAdmin()||M.featOn("tasks"))X.drawTasks()}});   // nothing to show: nothing is drawn again
  }
  function unwatch(rid){const b=box[rid];if(b){delete box[rid];b.off()}}
  const stop=()=>Object.keys(box).forEach(unwatch);
  // a task for a name that joined later is that member's
  const listOf=r=>((box[r.id]||{}).list||[]).map(x=>x.who?Object.assign({},x,{who:RO.realId(r,x.who)}):x);
  const raw=(r,id)=>listOf(r).find(x=>x.id===id),live=r=>id=>(r.uids||[]).includes(id),may=(r,x)=>T.roomMay(r,X.me(),x,live(r));
  const nameOf=(r,id)=>id===X.me()?"You":RO.nameIn(r,id);
  const mine=(r,x)=>Object.assign(T.fromRoom(x,r,X.me(),id=>RO.nameIn(r,id)),{can:may(r,x).move});
  const attr=(rid,id)=>k=>`data-room="task:${esc(rid)}|${esc(id)}|${k}"`;

  /* ---------- in the room ---------- */
  function section(rid){
    const r=X.room(rid),b=box[rid];if(!r)return"";const on=r.status==="open",l=listOf(r),open=l.filter(T.isOpen).map(x=>mine(r,x)).sort(T.order),done=l.filter(x=>!T.isOpen(x)).sort((a,c)=>(c.updatedAt||0)-(a.updatedAt||0)).map(x=>mine(r,x));
    if(!l.length&&(!on||!M.featOn("tasks")))return"";
    if(b&&b.no)return M.isAdmin()?`<section class="psec"><h2>Tasks</h2><p class="phelp">The database refused this room's tasks. The new Firestore rules for Tasks aren't published yet (More, Admin).</p></section>`:"";
    const row=t=>K.row(t,{group:"",attr:attr(rid,t.id),can:t.can,who:t.who?(t.mine?"you":esc(t.party)):"for anyone"}),all=more===rid;
    return `<section class="psec tkgrp" id="roomTasks"><div class="row spread"><h2>Tasks${l.length?` <span class="note">${done.length} of ${l.length} done</span>`:""}</h2>${on?`<button type="button" class="link" data-room="task:${esc(rid)}||new">+ Add</button>`:""}</div>
      ${l.length?`<div class="tkl">${open.map(row).join("")}${all?done.map(row).join(""):""}</div>${done.length?`<button type="button" class="link" style="align-self:flex-start;min-height:44px" data-room="task:${esc(rid)}||done">${all?"Hide what's done":"Show what's done ("+done.length+")"}</button>`:""}`:`<p class="phelp">Write what has to be done and who does it. Everyone in the room sees it.</p>`}</section>`;
  }
  /* ---------- for the Tasks page and Home: what's mine in every open room, and what's nobody's yet ---------- */
  const forMe=rooms=>rooms.flatMap(r=>{watch(r.id);return listOf(r).filter(x=>x.who===X.me()||!x.who&&T.isOpen(x)).map(x=>mine(r,x))});

  /* ---------- saving ---------- */
  const save=(rid,id,set)=>{const b=X.fs().batch(),c=X.roomRef(rid).collection("tasks");
    if(id)b.update(c.doc(id),Object.assign({},set,{updatedBy:X.me(),updatedAt:Date.now()}));else b.set(c.doc(),Object.assign({state:"todo",createdBy:X.me(),createdAt:Date.now()},set));return X.commit(b,"The room didn't take this. Someone may have just changed it, or the new Firestore rules aren't published yet.")};
  const doneSet=()=>({state:"done",doneOn:today(),doneBy:X.me()}),openSet=s=>({state:s||"todo",doneOn:FV.delete(),doneBy:FV.delete()});
  const say=(msg,x)=>{if(msg)toast(msg,{err:true});else if(x)toast(x,{ok:true});return!msg};
  async function move(r,x,k){
    const take=!x.who?{who:X.me()}:{};   // started or taken by someone: it's theirs from now on
    if(k==="done")return say(await save(r.id,x.id,doneSet()),"Done");if(k==="again")return say(await save(r.id,x.id,openSet()),"It's open again");
    if(k==="start")return say(await save(r.id,x.id,Object.assign({state:"doing"},take)));if(k==="stop")return say(await save(r.id,x.id,{state:"todo"}));if(k==="take")return say(await save(r.id,x.id,take),"It's yours");
  }

  /* ---------- a task, opened ---------- */
  function openOne(r,x){
    const m=may(r,x),d=today(),t=mine(r,x),open=T.isOpen(x),big=(k,l,g)=>`<button type="button" class="btn${g?" ghost":""}" data-tk="${k}">${l}</button>`,link=(k,l)=>`<button type="button" class="link" data-tk="${k}">${l}</button>`;
    showSheet(`<div style="display:flex;flex-direction:column;gap:14px">${X.head(esc(x.what),"tasks")}
      ${K.rows([["When",T.whenText(t,d)||"No date"],["Who",x.who?esc(nameOf(r,x.who)):"Anyone"],x.state==="doing"?["Now","in progress"]:!open?["Done",[T.dayText(x.doneOn,d),x.doneBy?"by "+(x.doneBy===X.me()?"you":esc(nameOf(r,x.doneBy))):""].filter(Boolean).join(", ")]:null,["Written by",esc(nameOf(r,x.createdBy))],["Room",esc(r.name)],x.note?["Note",esc(x.note)]:null])}
      ${!m.move?"":open?`<div class="tkacts">${x.state==="doing"?big("stop","Not started",1):big("start","Start",1)}${big("done","Done")}</div>`:`<div class="tkacts">${big("again","Open it again")}</div>`}
      <div class="tklinks">${m.move&&open&&!x.who?link("take","I'll do it"):""}${m.edit?link("edit","Edit"):""}${open?`<a class="link" href="${esc(T.calendar(t,d))}" target="_blank" rel="noopener">Google Calendar</a>`:""}</div></div>`,
      sh=>sh.addEventListener("click",async e=>{const b=e.target.closest("[data-tk]");if(!b||b.disabled)return;if(b.dataset.tk==="edit")return form(r.id,x);b.disabled=true;const ok=await move(r,x,b.dataset.tk);b.disabled=false;if(ok)closeSheet()}),{noFocus:true});
  }

  /* ---------- the form ---------- */
  function form(rid,x,pre){
    const r=X.room(rid);if(!r)return;const v=Object.assign({what:"",who:x?"":X.me(),date:today(),time:"",note:""},pre||{},x||{}),ids=RO.everyone(r).map(x=>x.id).filter(id=>!(r.people[id]||{}).leftAt||id===v.who);ids.sort((a,b)=>(b===X.me())-(a===X.me()));
    let who=v.who;
    X.form(`${X.head(x?"Edit task":"New task","tasks")}
      <div class="field"><label for="f-what">What has to be done</label><input id="f-what" name="what" value="${esc(v.what)}" placeholder="e.g. Book the tent" autocomplete="off" maxlength="120"></div>
      <div class="field"><label id="whL">Who does it</label><div class="qchips" role="group" aria-labelledby="whL">${ids.map(id=>`<button type="button" class="chip sel" data-tkw="${esc(id)}" aria-pressed="${who===id}">${id===X.me()?"Me":esc(RO.nameIn(r,id))}</button>`).join("")}<button type="button" class="chip sel" data-tkw="" aria-pressed="${!who}">Anyone</button></div></div>
      ${K.dayField(v.date||"",v.time)}
      <div class="field"><label for="f-note">Note</label><textarea id="f-note" name="note" rows="2" maxlength="500">${esc(v.note||"")}</textarea></div>
      <div class="hint muted" style="font-size:14px">Everyone in ${X.quote(esc(r.name))} sees it.</div>
      ${X.submitRow(x?"Save changes":"Add task",x?M.delBtnHtml("task"):"")}`,
      async f=>{const what=f.what.trim();if(!what)return"Write what has to be done.";if(f.time&&!f.date)return"Pick the day for that time.";
        const d={what,who,date:f.date||""},note=f.note.trim();if(x){d.time=f.time||FV.delete();d.note=note||FV.delete()}else{if(f.time)d.time=f.time;if(note)d.note=note}
        const msg=await save(rid,x?x.id:null,d);if(!msg){closeSheet();toast(x?"Saved":who&&who!==X.me()?"Added for "+RO.nameIn(r,who):"Added",{ok:true})}return msg},
      sh=>{K.bindDay(sh);sh.addEventListener("click",e=>{const b=e.target.closest("[data-tkw]");if(!b)return;who=b.dataset.tkw;sh.querySelectorAll("[data-tkw]").forEach(y=>y.setAttribute("aria-pressed",String(y===b)))});
        const del=sh.querySelector("#delBtn");if(del)del.onclick=async()=>{if(!M.armed(del))return;del.disabled=true;const ok=say(await save(rid,x.id,{gone:true}),"Task deleted");del.disabled=false;if(ok)closeSheet()}});
  }
  // "room|task|what to do"
  function act(a,el){
    const[rid,id,k]=a.split("|"),r=X.room(rid);if(!r)return;if(k==="new")return form(rid);if(k==="done"&&!id){more=more===rid?"":rid;return X.drawTasks()}
    const x=raw(r,id);if(!x)return;if(k==="open")return openOne(r,x);
    if(k==="tick"){if(T.isOpen(x))K.press(el,()=>move(r,x,"done").then(ok=>{if(!ok)X.drawTasks()}));else move(r,x,"again")}
  }
  return{watch,unwatch,stop,section,forMe,act,form};
};
