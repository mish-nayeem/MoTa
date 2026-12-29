/* MoTa live rooms: the screens for a mess and a job, and for approving costs in any room. lib/room-ui.js loads this when a
   room or a form needs it and hands over what it works with (X); what the types are, and who may do what, is in
   lib/room-types.js; firestore.rules check it again. */
window.MoTaRoomTypesUI=function(X){
  "use strict";
  const RO=window.MoTaRoom,RT=window.MoTaRoomTypes,PJ=window.MoTaProject,SV=window.MoTaSplitView,{M,FV,head,form,submitRow,busy,line,commit,clock,quote}=X;
  const{esc,tk,tk2,shortD,today,st,toast,showSheet,closeSheet,formHead,plural,lsGet,lsSet}=M,DEL=()=>FV.delete(),r2=n=>Math.round(n*100)/100;
  const num=P=>`<span class="num">${tk2(P/100)}</span>`,costs=r=>(X.data(r.id)||{}).entries||[],lates=r=>(X.data(r.id)||{}).late||[],raw=(r,id)=>costs(r).find(c=>c.id===id);
  const col=(r,k)=>X.roomRef(r.id).collection(k),N=(r,id)=>id===X.me()?"You":RO.nameIn(r,id),you=(r,id)=>id===X.me()?"you":esc(RO.nameIn(r,id)),own=r=>r.ownerUid===X.me();
  const addDay=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*864e5).toISOString().slice(0,10),day=()=>st.mealDate||today();

  const style=document.createElement("style");style.id="roomTypesCss";style.textContent=`
.tstrip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;margin:-4px 0 2px;text-align:center}
.tstrip>div{padding:0 6px;min-width:0}.tstrip>div+div{border-left:1px solid var(--line)}
.tstrip small{display:block;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}
.tstrip b{display:block;margin-top:2px;font-size:20px;font-weight:460;letter-spacing:-.02em;white-space:nowrap}
.wq{display:flex;flex-direction:column;gap:10px}
.wc{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:2px 12px;align-items:center;padding:14px}
.wc .coin.lface{grid-row:1/3}.wc>button.wb{grid-column:2/4;grid-row:1/3;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:baseline;border:0;background:none;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.wb .t{font-size:17px;font-weight:560;overflow-wrap:anywhere}.wb .a{font-size:18px;font-weight:480;white-space:nowrap}.wb .a s{opacity:.6;font-size:15px;margin-right:4px}
.wb small{grid-column:1/-1;font-size:14.5px;line-height:1.35;color:color-mix(in srgb,var(--muted) 55%,var(--ink))}
.wc .acts{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;margin-top:12px}.wc .acts .btn{min-height:42px}
.wl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;width:100%;padding:12px 0;border:0;border-top:1px solid var(--line);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.wl:first-child{border-top:0}
.wl .t{font-size:16.5px;font-weight:520;overflow-wrap:anywhere}.wl .a{font-size:16.5px;white-space:nowrap}.wl .a s{opacity:.6;margin-right:4px}.wl small{grid-column:1/-1;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}
.wl.no small{color:var(--owe)}
.talk{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.talk li{align-self:flex-start;max-width:88%;padding:9px 13px;border-radius:16px 16px 16px 5px;background:var(--tile);box-shadow:var(--raise);font-size:15.5px;overflow-wrap:anywhere}
.talk li.me{align-self:flex-end;border-radius:16px 16px 5px 16px}.talk small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px}
.pshot{display:block;width:100%;max-height:62vh;object-fit:contain;border-radius:16px;background:var(--paper)}
.pthumb{display:flex;align-items:center;gap:12px}.pthumb img{width:64px;height:64px;object-fit:cover;border-radius:12px}
.field.askline{display:flex;flex-direction:row;gap:8px}.askline input{flex:1;min-width:0}
.mr .late{color:var(--dgold)}`;
  document.head.appendChild(style);

  /* ---------- what to ask the database for ---------- */
  const seesAll=r=>RT.seesAll(r,X.me());
  const asksFor=(r,c)=>[...(seesAll(r)?[["entries",c("entries")]]:[["entries",c("entries").where("createdBy","==",X.me()),"entries/mine"],["entries",c("entries").where("createdBy","==",r.ownerUid),"entries/boss"]]),
    ["payments",c("payments")],...(r.type==="mess"?[["meals",c("meals")],["late",c("late")]]:[])];
  const waits=r=>RT.waits(r,costs(r),lates(r),X.me()),forMe=r=>RT.forMe(r,costs(r),lates(r),X.me()),waiting=r=>waits(r).filter(x=>x.k!=="no").length;
  const approver=(r,by)=>r.approve==="boss"&&r.ownerUid!==by?(own(r)?"you":r.type==="work"?"the boss":esc(RO.nameIn(r,r.ownerUid))):"someone else";

  /* ---------- a cost: written, changed, deleted; approved or refused by someone else ---------- */
  const facts=(p,c,x)=>Object.assign(X.inLog(p,c.what,c.amount,c.paidBy,c.forWho),x);
  const sameCost=(a,b)=>JSON.stringify([a.cat,a.what,a.amount,Object.entries(a.paidBy||{}).sort(),(a.forWho||[]).slice().sort(),!!a.even,a.photo||""])===JSON.stringify([b.cat,b.what,b.amount,Object.entries(b.paidBy||{}).sort(),(b.forWho||[]).slice().sort(),!!b.even,b.photo||""]);
  const whole=v=>Object.assign({},v,{forWho:v.forWho||DEL(),even:v.even||DEL(),photo:v.photo||DEL()}),noNext=()=>({next:DEL(),nextBy:DEL(),nextAt:DEL()});
  async function saveCost(r,p,it,row,amount,paidBy){
    const me=X.me(),b=X.fs().batch(),v={cat:row.cat.slice(0,60),what:row.label.slice(0,200),amount,paidBy},forWho=(row.for||[]).map(n=>p.ids[n]).filter(Boolean),ref=it?col(r,"entries").doc(it.id):col(r,"entries").doc(),ph=row.photo;
    if(forWho.length)v.forWho=forWho;if(row.even&&r.type==="mess")v.even=true;
    if(ph&&ph.id)v.photo=ph.id;else if(ph&&ph.bytes){const f=col(r,"photos").doc();v.photo=f.id;b.set(f,{by:me,at:Date.now(),cost:ref.id,w:ph.w,h:ph.h,jpg:firebase.firestore.Blob.fromUint8Array(ph.bytes)})}
    if(r.needPhoto&&!v.photo)return"Add a photo. In this room every cost needs one.";
    const ask=RT.needsOk(r);let said;
    if(!it){const d=Object.assign(v,{date:today(),createdBy:me,createdAt:Date.now()});if(ask)d.state="wait";d.log=line(b,r.id,"cost_add",ref.id,null,facts(p,v));b.set(ref,d);
      said=ask?"Added. It counts once "+approver(r,me)+" approves it":"Added"}
    else{const c=raw(r,it.id);if(!c||c.gone)return"This cost was just deleted.";const how=RT.changeHow(r,me,c);if(!how)return"This can't be changed right now. Look again.";
      if(how==="ask"){if(sameCost(v,c)){if(c.next)return undo(r,c);closeSheet();return""}
        b.update(ref,{next:v,nextBy:me,nextAt:Date.now(),log:line(b,r.id,"cost_ask",c.id,facts(p,c),facts(p,v))});said="Asked. "+tk(c.amount)+" counts until "+approver(r,me)+" approves the change"}
      else{if(sameCost(v,c)&&c.state!=="no"&&!c.next){closeSheet();return""}
        b.update(ref,Object.assign(whole(v),noNext(),{state:ask?"wait":DEL(),okBy:DEL(),updatedBy:me,updatedAt:Date.now(),log:line(b,r.id,"cost_edit",c.id,facts(p,c),facts(p,v))}));
        if(c.photo&&c.photo!==v.photo&&c.createdBy===me&&(!c.updatedBy||c.updatedBy===me))b.delete(col(r,"photos").doc(c.photo));said=ask?"Saved. It waits for "+approver(r,me):"Saved"}}
    const msg=await commit(b);if(!msg){closeSheet();toast(said,{ok:true})}return msg;
  }
  function setGone(r,c,gone){const b=X.fs().batch(),x={what:c.what,amount:c.amount};
    b.update(col(r,"entries").doc(c.id),Object.assign({gone,state:RT.needsOk(r)?"wait":DEL(),okBy:DEL(),updatedBy:X.me(),updatedAt:Date.now(),log:line(b,r.id,gone?"cost_del":"cost_back",c.id,x,x)},noNext()));return commit(b)}
  async function dropCost(r,p,c){
    const how=RT.changeHow(r,X.me(),c);if(!how)return toast("This can't be deleted right now. Look again.",{err:true});
    if(how==="now"){const msg=await setGone(r,c,true);if(msg)return toast(msg,{err:true});closeSheet();
      return toast("Cost deleted",{label:"Undo",run:async()=>{const m=await setGone(r,raw(r,c.id)||c,false);toast(m||"Restored",m?{err:true}:undefined)}})}
    const b=X.fs().batch();b.update(col(r,"entries").doc(c.id),{next:{gone:true},nextBy:X.me(),nextAt:Date.now(),log:line(b,r.id,"cost_ask",c.id,{what:c.what,amount:c.amount},{gone:true})});
    const msg=await commit(b);if(msg)return toast(msg,{err:true});closeSheet();toast("Asked. It's deleted once "+approver(r,X.me()).replace(/^you$/,"someone else")+" approves",{ok:true});
  }
  async function undo(r,c){const b=X.fs().batch();b.update(col(r,"entries").doc(c.id),Object.assign(noNext(),{log:line(b,r.id,"cost_undo",c.id,{what:c.what,amount:c.amount})}));
    const msg=await commit(b);if(!msg){closeSheet();toast("Taken back. Nothing changes.")}return msg}
  // the line in the log names the change it answers (seen), so nobody approves something that was changed a moment ago
  async function approve(r,c){
    const k=RT.waitsOn(c),b=X.fs().batch(),n=c.next,ref=col(r,"entries").doc(c.id),me=X.me();if(!k)return"";
    if(k==="new")b.update(ref,{state:"ok",okBy:me,log:line(b,r.id,"cost_ok",c.id,null,{what:c.what,amount:c.amount,seen:c.log})});
    else if(k==="del")b.update(ref,Object.assign(noNext(),{gone:true,okBy:me,log:line(b,r.id,"cost_ok",c.id,null,{what:c.what,amount:c.amount,gone:true,seen:c.log})}));
    else b.update(ref,Object.assign(whole({cat:n.cat,what:n.what,amount:n.amount,paidBy:n.paidBy,forWho:n.forWho,even:n.even,photo:n.photo}),noNext(),{okBy:me,updatedBy:c.nextBy,updatedAt:Date.now(),log:line(b,r.id,"cost_ok",c.id,null,{what:n.what,amount:n.amount,was:c.amount,seen:c.log})}));
    const msg=await commit(b);if(!msg)toast(k==="del"?"Deleted":"Approved",{ok:true});return msg;
  }
  async function reject(r,c,why){
    const k=RT.waitsOn(c),b=X.fs().batch(),me=X.me();if(!k)return"";const set=k==="new"?{state:"no"}:noNext();set.okBy=me;
    if(why&&(c.talk||[]).length<RT.MAX_TALK)set.talk=FV.arrayUnion({who:me,text:why,at:Date.now(),no:true});
    const after={what:c.what,amount:c.amount,seen:c.log};if(k==="new")after.new=true;if(why)after.why=why;set.log=line(b,r.id,"cost_no",c.id,null,after);b.update(col(r,"entries").doc(c.id),set);
    const msg=await commit(b);if(!msg){closeSheet();toast("Refused. "+N(r,RT.askedBy(c))+" can see why")}return msg;
  }
  // a cost that stayed waiting when approval stopped (everyone else left, or the owner turned it off): counted by hand
  async function countIt(r,c){const b=X.fs().batch(),x={what:c.what,amount:c.amount};b.update(col(r,"entries").doc(c.id),Object.assign({state:DEL(),okBy:DEL(),updatedBy:X.me(),updatedAt:Date.now(),log:line(b,r.id,"cost_edit",c.id,x,x)},noNext()));return commit(b)}
  const openReject=(r,c)=>form(`${formHead("Refuse "+esc(quote(c.what))+"?")}<p class="phelp">${RT.waitsOn(c)==="new"?"It isn't counted.":"The cost stays as it is."} ${you(r,RT.askedBy(c)).replace(/^./,x=>x.toUpperCase())} can see your reason, change it and ask again.</p>
    <div class="field"><label for="f-why">Why (you can leave this empty)</label><input id="f-why" name="why" maxlength="200" autocomplete="off" placeholder="e.g. No receipt"></div>${submitRow("Refuse")}`,fd=>reject(r,raw(r,c.id)||c,fd.why.trim()),null,{swap:!!document.querySelector(".sheet")});
  async function say(r,c,text){
    if((c.talk||[]).length>=RT.MAX_TALK)return"There's no room for more here. Talk about this one in your group.";
    const b=X.fs().batch();b.update(col(r,"entries").doc(c.id),{talk:FV.arrayUnion({who:X.me(),text,at:Date.now()}),log:line(b,r.id,"cost_talk",c.id,null,{what:c.what,amount:c.amount,text})});return commit(b);
  }

  /* ---------- photos: each in its own document, asked for when someone wants to see it ---------- */
  const photoCode=()=>window.MoTaPhoto?Promise.resolve():M.loadScript("lib/photo.js");
  const getPhoto=async(r,id)=>{const s=await col(r,"photos").doc(id).get();if(!s.exists)throw new Error("gone");const d=s.data();return{bytes:d.jpg.toUint8Array(),w:d.w,h:d.h}};
  async function showPhoto(r,id,box){
    box.innerHTML=`<p class="phelp">Opening the photo…</p>`;
    try{await photoCode();const f=await getPhoto(r,id);box.innerHTML=`<img class="pshot" alt="Photo of this cost" src="${window.MoTaPhoto.url(f.bytes)}">`}
    catch(e){box.innerHTML=`<p class="phelp">Couldn't open the photo. ${X.online()?"Try again in a moment.":"You're offline."}</p>`}
  }
  // the photo line in the cost form: {html, bind, val}
  function extra(r,p,it){
    const c=it&&it.id?raw(r,it.id):null;let v=it&&it.photo?{id:it.photo}:null,wait=null,url="";
    return{cats:r.type==="work"?["Bus","Food","Tickets","Other"]:null,job:r.type==="work",
      html:`<div class="field"><label id="phL">Photo${r.needPhoto?"":" (if you have one)"}</label><div id="phBox"></div><input type="file" id="phIn" accept="image/*" hidden><div class="hint" id="phHint" aria-live="polite">${r.needPhoto?"Every cost in this room needs one, like the ticket or the receipt.":"The receipt or the ticket. It's made small on your phone first."}</div></div>`,
      bind(sh){const box=sh.querySelector("#phBox"),inp=sh.querySelector("#phIn"),hint=sh.querySelector("#phHint");
        const paint=()=>{box.innerHTML=v?`<div class="pthumb">${url?`<img src="${url}" alt="The photo you added">`:""}<button type="button" class="btn ghost sm" data-ph="pick">Change</button>${r.needPhoto?"":`<button type="button" class="btn ghost sm" data-ph="drop">Remove</button>`}${v.id?`<span class="hint">Photo added</span>`:""}</div>`:`<button type="button" class="btn ghost" data-ph="pick">Add a photo</button>`};paint();
        box.addEventListener("click",e=>{const b=e.target.closest("[data-ph]");if(!b)return;if(b.dataset.ph==="pick")inp.click();else{v=null;url="";paint()}});
        inp.onchange=()=>{const f=inp.files[0];inp.value="";if(!f)return;hint.classList.remove("bad");hint.textContent="Making it small…";
          wait=photoCode().then(()=>window.MoTaPhoto.shrink(f)).then(x=>{v=x;url=window.MoTaPhoto.url(x.bytes);hint.textContent=Math.round(x.bytes.length/1024)+" KB, without the place it was taken.";paint()}).catch(()=>{hint.classList.add("bad");hint.textContent="This photo couldn't be read. Try another one."}).finally(()=>{wait=null})}},
      async val(){if(wait)await wait;return v},wrote:c&&(c.talk||[]).length?plural(c.talk.length,"message","messages"):""};
  }

  /* ---------- the sheet of one cost: what it is, what waits, the photo, and questions about it ---------- */
  let editNow="";
  const asItem=(r,c)=>{const x=Object.assign({},c);delete x.next;delete x.state;return RO.asProject(r,[x],[]).items[0]};
  function edit(r,c){const p=X.proj(r.id),n=c.next&&!c.next.gone&&c.nextBy===X.me()?Object.assign({},c,{forWho:undefined,even:undefined,photo:undefined},c.next):c;editNow=c.id;M.openItem(Object.assign({},p,{items:[...p.items,asItem(r,n)]}),p.items.length)}
  function mayEdit(r,p,it){if(!it)return false;if(editNow===it.id){editNow="";return true}openCost(r,it.id);return false}
  function openCost(r,id,o={}){
    const c=raw(r,id);if(!c)return;const p=X.proj(r.id),it=asItem(r,c),k=RT.waitsOn(c),by=RT.askedBy(c),ok=k&&RT.mayOk(r,X.me(),by),how=RT.changeHow(r,X.me(),c),n=c.next,talk=c.talk||[],on=r.status==="open",off=k&&!RT.needsOk(r)&&on&&(c.createdBy===X.me()||own(r));
    const row=(a,b)=>`<dt>${a}</dt><dd>${b}</dd>`,to=(a,b,f=esc)=>n&&!n.gone&&b!==a?`${f(a)} → <b>${f(b)}</b>`:f(a),nt=n&&!n.gone?asItem(r,Object.assign({},c,{forWho:undefined,even:undefined},n)):it,split=x=>r.type==="mess"?(x.even?"Shared equally":"Shared by meals"):x.some?x.for.join(", "):"Everyone";
    const note=k==="new"?(off?"Nobody else is here to approve it.":ok?you(r,by).replace(/^./,x=>x.toUpperCase())+" added this. It counts once you approve it.":"Waits for "+approver(r,by)+". It isn't counted yet."):k==="edit"?(by===X.me()?"You":esc(RO.nameIn(r,by)))+" asked for this change. "+tk(c.amount)+" counts until it's approved.":k==="del"?(by===X.me()?"You":esc(RO.nameIn(r,by)))+" asked to delete this. It counts until that's approved.":c.state==="no"?"Refused. It isn't counted.":"";
    const ph=n&&!n.gone?n.photo||c.photo:c.photo;
    showSheet(head(esc(c.what))+`${note?`<div class="banner" style="margin:0">${note}</div>`:""}
      <dl class="lfacts">${row("Amount",`<span class="num">${to(tk2(c.amount),n&&!n.gone?tk2(n.amount):"")}</span>`)}${n&&!n.gone&&n.what!==c.what?row("What",to(c.what,n.what)):""}${row("Category",to(c.cat,nt.cat))}${row("Paid by",to(it.paidBy||"—",nt.paidBy||"—"))}${r.type==="work"?"":row("For",to(split(it),split(nt)))}${c.date?row("Date",shortD(c.date)):""}</dl>
      ${ph?`<div id="phShow"><button type="button" class="btn ghost" data-c="photo">See the photo</button></div>`:""}
      ${talk.length?`<ul class="talk" aria-label="Questions and answers">${talk.map(t=>`<li class="${t.who===X.me()?"me":""}">${t.no?"Refused: ":""}${esc(t.text)}<small>${t.who===X.me()?"You":esc(RO.nameIn(r,t.who))}, ${clock(t.at)}</small></li>`).join("")}</ul>`:""}
      <p class="phelp">Added by ${you(r,c.createdBy)}, ${clock(c.createdAt)}${c.updatedAt?". Changed by "+you(r,c.updatedBy)+", "+clock(c.updatedAt):""}${c.okBy&&c.state!=="no"&&!k?". Approved by "+you(r,c.okBy):""}.${on&&!how&&!n&&!k&&c.state!=="no"?" Only "+(c.createdBy===r.ownerUid?"":you(r,c.createdBy)+" or ")+(r.type==="work"?"the boss":esc(RO.nameIn(r,r.ownerUid)))+" can change it.":""}</p>
      ${on&&(RT.needsOk(r)||talk.length)?`<form class="field askline" id="askF"><input id="askT" maxlength="200" autocomplete="off" aria-label="Ask or answer" placeholder="${c.createdBy===X.me()?"Answer or add a note":"Ask about this cost"}"><button class="btn ghost" type="submit">Send</button></form>`:""}
      <div class="row spread sheet-acts">${ok?`<button type="button" class="btn ghost" data-c="no">Refuse</button><button type="button" class="btn" data-c="ok">Approve</button>`:off?`<span></span><button type="button" class="btn" data-c="count">${k==="new"?"Count it":"Keep it as it was"}</button>`:`${n&&by===X.me()?`<button type="button" class="btn ghost" data-c="undo">Take back</button>`:"<span></span>"}${how&&!(n&&n.gone)?`<button type="button" class="btn" data-c="edit">${c.state==="no"?"Change and send again":"Edit"}</button>`:""}`}</div>`,sh=>{
      if(o.photo&&ph)showPhoto(r,ph,sh.querySelector("#phShow"));if(o.ask){const t=sh.querySelector("#askT");if(t)setTimeout(()=>t.focus(),80)}
      const f=sh.querySelector("#askF");if(f)f.onsubmit=e=>{e.preventDefault();const t=f.querySelector("input"),v=t.value.trim();if(!v)return;busy(f.querySelector("button"),async()=>{const m=await say(r,raw(r,id)||c,v);if(!m)setTimeout(()=>{if(sh.isConnected)openCost(X.room(r.id)||r,id,{swap:true})},60);return m})};
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;const a=b.dataset.c,now=raw(r,id)||c;
        if(a==="photo")showPhoto(r,ph,sh.querySelector("#phShow"));else if(a==="edit")edit(r,now);else if(a==="no")openReject(r,now);
        else busy(b,async()=>{const m=await(a==="ok"?approve(r,c):a==="undo"?undo(r,now):countIt(r,now));if(!m&&a!=="undo")closeSheet();return m})})},{noFocus:true,swap:!!o.swap});
  }

  /* ---------- what waits, on the room's page ---------- */
  const meta=(r,c,x)=>[x,c.date?shortD(c.date):"",c.photo||c.next&&c.next.photo?"photo":"",(c.talk||[]).length?plural(c.talk.length,"message","messages"):""].filter(Boolean).join(", ");
  function waitHtml(r,p){
    const all=waits(r);if(!all.length)return"";const mine=all.filter(x=>x.mine),rest=all.filter(x=>!x.mine),amt=(x)=>{const c=x.c;return x.k==="edit"&&c.next.amount!==c.amount?`<s>${tk2(c.amount)}</s>${tk2(c.next.amount)}`:tk2(c.amount)};
    const words=(x)=>{const c=x.c,by=RT.askedBy(c),paid=RO.asProject(r,[Object.assign({},c,{state:undefined,next:undefined})],[]).items[0].paidBy,w=N(r,by);
      return x.k==="new"?meta(r,c,esc(w)+" added it"+(paid&&paid!==RO.nameIn(r,by)?", paid by "+esc(paid):"")):x.k==="edit"?meta(r,c,esc(w)+" changed "+(c.next.amount!==c.amount?"the amount":c.next.what!==c.what?"the name":"it")):x.k==="del"?esc(w)+(by===X.me()?" want":" wants")+" to delete it":"Refused"+((c.talk||[]).some(t=>t.no)?": "+esc(c.talk.filter(t=>t.no).pop().text):"")+". Tap to change it"};
    const mealWords=l=>`${l.pid===X.me()?"Your":l.pid===l.by&&l.by!==X.me()?"Their":esc(RO.nameIn(r,l.pid))+"’s"} meals on ${shortD(l.day)}, asked by ${you(r,l.by)}`;
    const card=x=>x.k==="meal"?`<div class="card wc" role="listitem">${X.face(r.people[x.l.pid]||{name:"?"})}<div class="wb" style="grid-column:2/4;grid-row:1/3;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px"><span class="t">${esc(RO.nameIn(r,x.l.pid))}</span><span class="a num"><s>${x.l.was}</s>${plural(x.l.n,"meal","meals")}</span><small>${shortD(x.l.day)}, after the time to change it</small></div>
        <div class="acts"><button type="button" class="btn ghost sm" data-room="mealno:${esc(x.l.id)}">Refuse</button><button type="button" class="btn sm" data-room="mealok:${esc(x.l.id)}">Approve</button></div></div>`
      :`<div class="card wc" role="listitem">${X.face(r.people[RT.askedBy(x.c)]||{name:"?"})}<button type="button" class="wb" data-room="cost:${esc(x.c.id)}"><span class="t">${esc(x.k==="edit"?x.c.next.what:x.c.what)}</span><span class="a num">${amt(x)}</span><small>${words(x)}</small></button>
        <div class="acts"><button type="button" class="btn ghost sm" data-room="refuse:${esc(x.c.id)}">Refuse</button><button type="button" class="btn ghost sm" data-room="askon:${esc(x.c.id)}">Ask</button><button type="button" class="btn sm" data-room="approve:${esc(x.c.id)}">${x.k==="del"?"Delete":"Approve"}</button></div></div>`;
    const row=x=>x.k==="meal"?`<button type="button" class="wl" data-room="mealback:${esc(x.l.id)}"><span class="t">${mealWords(x.l)}</span><span class="a num"><s>${x.l.was}</s>${x.l.n}</span><small>Waits for ${approver(r,x.l.by)}</small></button>`
      :`<button type="button" class="wl${x.k==="no"?" no":""}" data-room="cost:${esc(x.c.id)}"><span class="t">${esc(x.k==="edit"?x.c.next.what:x.c.what)}</span><span class="a num">${amt(x)}</span><small>${words(x)}${x.k==="no"?"":RT.needsOk(r)?". Waits for "+approver(r,RT.askedBy(x.c)):". Tap to count it"}</small></button>`;
    return`<section class="psec wait-s"><div class="row spread"><h2>Waiting</h2>${mine.length?`<span class="note">${mine.length} for you</span>`:""}</div>${mine.length?`<div class="wq" role="list">${mine.map(card).join("")}</div>`:""}${rest.length?`<div class="list">${rest.map(row).join("")}</div>`:""}</section>`;
  }
  const strip=l=>`<div class="tstrip">${l.map(([a,b])=>`<div><small>${a}</small><b class="num">${b}</b></div>`).join("")}</div>`;
  const okKey=r=>"mota-okd-"+r.id;

  function parts(r,p,b){
    const on=r.status==="open",ask=RT.needsOk(r),o=Object.assign({},b),nx=r.next&&X.room(r.next);
    if(on&&ask&&!r.prev&&lsGet(okKey(r))!=="1")o.asks=(b.asks||"")+`<div class="card nextstep"><span class="ni">${M.pjIcon("check")}</span><div><b>New costs need an OK now</b><small>${r.approve==="boss"?(own(r)?"You approve what the others add, and one of them approves yours.":"The "+(r.type==="work"?"boss":"owner")+" approves what you add."):"One other person approves each new cost or change."}${p.items.length?" Costs from before still count.":""}</small></div><button type="button" class="btn sm" data-room="okd">OK</button></div>`;
    if(!on&&nx)o.asks=`<div class="card nextstep"><span class="ni">${M.pjIcon("arrow")}</span><div><b>${esc(nx.name)} goes on in a new room</b><small>${r.nextName?"What was still owed went along to it.":"This month is only to read now."}</small></div><button type="button" class="btn sm" data-open="room:${esc(nx.id)}">Open it</button></div>`+(b.asks||"");
    o.wait=waitHtml(r,p);
    o.note=it=>b.note(it)+(it.photo?", photo":"")+(it.next?` <em class="rwait">${it.next.gone?"Asked to delete it":it.next.amount!==it.amount?tk2(it.amount)+" → "+tk2(it.next.amount)+" waits":"A change waits"}</em>`:"");
    if(r.type==="mess")messParts(r,p,o,on);if(r.type==="work")jobParts(r,p,o,on);return o;
  }

  /* ---------- a mess ---------- */
  const mealsDoc=(r,pid)=>(X.mealsOf(r.id)[pid]||{}).days||{};
  function messParts(r,p,o,on){
    const c=PJ.calc(p),me=c.rows.find(x=>x.name===X.meName(p)&&x.member);
    o.strip=strip([["Meal rate",c.totalMeals&&c.mealP?tk2(r2(c.mealRate)):"—"],["Your meals",me?String(me.meals):"—"],["Your bill",me&&c.pctOk?tk2(r2(me.share)):"—"]]);
    o.maxDay=on?addDay(today(),1):today();o.next=on&&own(r);
    o.closes=on?`${day()===today()||day()>today()?(Date.now()<RT.closesAt(r,day())?"Change them until "+RT.clock(r.cut):"Closed at "+RT.clock(r.cut)+(RT.needsOk(r)?". A change needs an OK now":"")):RT.needsOk(r)?"This day is over. A change needs an OK":""}`:"";
    o.meal=m=>{const pid=p.ids[m.name],how=RT.mealHow(r,X.me(),pid,day(),Date.now()),l=how||on?lates(r).find(x=>x.pid===pid&&x.day===day()):null;return{how,mine:pid===X.me(),wait:l?l.n:null,was:l?l.was:0}};
  }
  // a meal more or less: at once, or as a question to the others when it's too late
  async function meal(r,p,i,d){
    const m=p.members[i],pid=m&&p.ids[m.name],dy=day(),me=X.me();if(!pid)return;const how=RT.mealHow(r,me,pid,dy,Date.now()),cur=+mealsDoc(r,pid)[dy]||0,b=X.fs().batch(),id=RT.lateId(pid,dy),l=lates(r).find(x=>x.id===id);
    if(!how)return;let msg;
    if(how==="free"){const n=Math.min(50,Math.max(0,r2(cur+d)));if(n===cur)return;b.set(col(r,"meals").doc(pid),{days:{[dy]:n},day:dy,by:me,at:Date.now()},{merge:true});msg=await commit(b,"The time to change these meals is over. Try again, and someone else approves it.")}
    else{const n=Math.min(50,Math.max(0,r2((l?l.n:cur)+d)));if(l&&l.by!==me)return toast(N(r,l.by)+" already asked to change this. Approve or refuse that first.");if(n===(l?l.n:cur))return;
      if(n===cur)b.delete(col(r,"late").doc(id));else b.set(col(r,"late").doc(id),{pid,day:dy,n,was:cur,by:me,at:Date.now()});msg=await commit(b);if(!msg&&!l)toast("Asked. It counts once "+approver(r,me)+" approves",{ok:true})}
    if(msg)toast(msg,{err:true});
  }
  async function mealOk(r,id){const l=lates(r).find(x=>x.id===id);if(!l)return"";const b=X.fs().batch(),was=+mealsDoc(r,l.pid)[l.day]||0;
    b.set(col(r,"meals").doc(l.pid),{days:{[l.day]:l.n},day:l.day,by:X.me(),at:Date.now(),log:line(b,r.id,"meal_ok",l.pid,{n:was},{n:l.n,day:l.day})},{merge:true});b.delete(col(r,"late").doc(id));
    const msg=await commit(b);if(!msg)toast("Approved",{ok:true});return msg}
  async function mealNo(r,id,back){const b=X.fs().batch();b.delete(col(r,"late").doc(id));const msg=await commit(b);if(!msg)toast(back?"Taken back":"Refused. The meals stay as they were");return msg}

  const cutField=v=>`<div class="field"><label for="f-cut">A day's meals can be changed until</label><input id="f-cut" name="cut" type="time" value="${RT.toTime(v==null?RT.CUT:v)}"><div class="hint">Everyone sets their own. After this time someone else has to approve the change.</div></div>`;
  function openInviteMess(pid){
    const p=M.entries().find(x=>x.id===pid);if(!p)return;const mem=(p.members||[]).map(m=>m.name);let me=null;if(!mem.length)return toast("Add the people of the mess first, in Edit.",{err:true});
    form(`${formHead("Invite the mess")}<p class="phelp">${esc(quote(p.name))} becomes a live room. Everyone counts their own meals, adds bazar and bills, and sees the meal rate and their own bill. Everything in it comes along, and this month stays here as a copy to read.</p>
      ${X.mePick(mem,"")}${cutField()}<p class="phelp">Once someone joins, one other person has to approve each new cost. You can change that in Edit. People without MoTa stay as names, and anyone can count for them.</p>${submitRow("Open the room")}`,
      async fd=>{if(!me())return"Tap which one is you.";const cut=RT.toMin(fd.cut);if(cut==null)return"Pick a time.";const ref=X.fs().collection("rooms").doc(),m=RT.fromMess(p,X.start(ref.id,{meName:me(),tz:-new Date().getTimezoneOffset()}));if(m.msg)return m.msg;m.room.cut=cut;
        const msg=await X.create(ref,m);if(msg)return msg;X.openRoom(ref.id);X.openShare(ref.id);return""},sh=>{me=X.bindMe(sh,X.guessMe(mem))},{noFocus:true});
  }
  function openNext(r,p){
    if(!own(r)||r.status!=="open")return;const{next,owed,bills}=PJ.startNextMonth(p,{today:today()}),n=waiting(r);
    form(`${formHead("Start next month")}<p class="phelp">${esc(quote(r.name))} closes and a new room opens with everyone already in it. Meals start at 0.</p>
      ${n?`<div class="banner" style="margin:0">${plural(n,"thing still waits","things still wait")} for an OK. ${n===1?"It won't":"They won't"} count in ${esc(r.name)}.</div>`:""}
      <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" maxlength="80" value="${esc(next.name)}"></div><div class="field"><label for="f-date">Starts</label><input id="f-date" name="date" type="date" value="${esc(next.date)}"></div>
      ${bills.length?`<label class="row nmopt"><input type="checkbox" name="bills" checked><span>Copy the fixed bills<small class="muted">${esc(bills.map(b=>`${b.cat} ${tk(+b.amount)}`).join(", "))}.${RT.needsOk(r)?" They wait for someone's OK, like any cost.":""}</small></span></label>`:""}
      ${owed.length?`<label class="row nmopt"><input type="checkbox" name="carry" checked><span>Carry over what's still owed<small class="muted">${esc(owed.map(t=>`${t.from} → ${t.to} ${tk(t.amount)}`).join(", "))}</small></span></label>`:""}${submitRow("Start")}`,
      async fd=>{if(!fd.name.trim())return"Give the month a name.";const d=X.data(r.id),ref=X.fs().collection("rooms").doc(),m=RT.nextMonth(r,d.entries,d.payments,X.mealsOf(r.id),{me:X.me(),now:Date.now(),today:today(),name:fd.name.trim(),date:fd.date||next.date,copyBills:!!fd.bills,carry:!!fd.carry});
        const msg=await X.create(ref,m,b=>X.shut(b,r,false,Object.assign({next:ref.id},m.set)));if(msg)return msg;X.openRoom(ref.id);toast("Started "+m.room.name,{ok:true});return""},null,{noFocus:true});
  }

  /* ---------- a job ---------- */
  const jobMine=(r,p,s)=>own(r)?null:s.rows.find(x=>x.name===X.meName(p));
  // the job on the dial: the lit part is what's spent of the advance, gold what went over it
  function jobDial(r,p){
    const s=RT.jobSum(p),w=jobMine(r,p,s),mine=w&&(w.gotP||w.spentP||!seesAll(r)),got=mine?w.gotP-w.backP:s.advanceP-s.backP,spent=mine?w.spentP:got-s.leftP,left=mine?w.leftP:s.leftP;
    return{label:left<0?(mine?"You get back":own(r)?"You owe the team":"Owed to the team"):left>0?(mine?"You have left":"Cash left"):spent?"All spent":"No advance yet",word:left<0?(mine?"get":"owe"):"",amt:Math.abs(left)/100,m:SV.marks(Math.max(0,spent),Math.max(0,got)),spentP:Math.max(0,spent),gotP:Math.max(0,got),
      sub:got||spent?`spent ${num(Math.max(0,spent)).replace(/\.00(?=<)/,"")} of ${num(Math.max(0,got)).replace(/\.00(?=<)/,"")}`:""};
  }
  function jobPeople(r,p,s){
    const all=seesAll(r),rows=s.rows.filter(x=>all?x.name!=="Team"||x.gotP||x.spentP:x.name===X.meName(p)),max=Math.max(1,...rows.map(x=>Math.max(x.gotP-x.backP,x.spentP))),pc=v=>+(Math.max(0,v)/max*100).toFixed(2),n=rows.length;
    const row=x=>{const me=x.name===X.meName(p),got=x.gotP-x.backP,l=x.leftP;return`<div class="pp" role="listitem" data-pp="${esc(x.name.toLowerCase())}">${M.steelCoin(x.name)}<div class="pm"><div class="pn"><span class="t">${me?"You":esc(x.name)}</span><span class="bal ${l<0?"get":""}">${l<0?`${me?"get":"gets"} <b class="num">${tk2(-l/100)}</b>`:l>0?`${me?"have":"has"} <b class="num">${tk2(l/100)}</b>`:"even"}</span></div>
      <div class="s">${[`got ${num(x.gotP)}`,`spent ${num(x.spentP)}`,x.waitP?`${num(x.waitP)} waits`:"",x.backP?`gave back ${num(x.backP)}`:""].filter(Boolean).join(` <i class="sp"></i> `)}</div>
      <div class="gv" aria-hidden="true" style="--p:${pc(Math.min(got,x.spentP))};--x:${pc(x.spentP)};--n:${pc(got)}"><i class="go"></i><i class="gx"></i><i class="gp"></i>${got>0?"<b></b>":""}</div></div></div>`};
    return n?`<section class="psec ppl"><div class="row spread"><h2>${all?"The team":"You"}</h2>${all?"":`<span class="note">only the boss sees everyone’s</span>`}</div><div role="list">${rows.map(row).join("")}</div></section>`
      :own(r)&&r.status==="open"?`<div class="card nextstep"><span class="ni">${M.pjIcon("people")}</span><div><b>Invite the workers</b><small>Send them the code. Then give each one an advance, or one to the whole team.</small></div><button type="button" class="btn sm" data-room="share">Invite</button></div>`:"";
  }
  function jobParts(r,p,o,on){
    const s=RT.jobSum(p),w=jobMine(r,p,s),all=seesAll(r),me=X.meName(p),v=all?s:w||{gotP:0,spentP:0,waitP:0};
    o.dial=jobDial(r,p);o.strip=strip([["Advance",tk2((all?s.advanceP:v.gotP)/100)],["Approved",tk2(v.spentP/100)],["Waiting",tk2(v.waitP/100)]]);
    o.people=jobPeople(r,p,s);o.early=on&&!s.spentP&&!s.waitP;o.stl=on?"When the job is done":"";o.billTitle="Costs";if(!all)o.pay=o.pay.filter(t=>t.from===me||t.to===me);o.hidden=!all;o.paysTitle="Advances and payments";
    o.foot=(end,ic)=>[on&&own(r)?end('data-room="advance"',ic.part,"Give advance"):"",on&&!own(r)&&w&&w.leftP>0?end("data-addpay",ic.part,"Give back cash"):"",p.items.length?end('data-room="pdf"',ic.share,"Job PDF"):""].join("");
    o.meta=(o.meta||"").replace(/<\/span>\s*(?=\d)/,m=>m+(own(r)?"You're the boss, ":"Boss "+esc(RO.nameIn(r,r.ownerUid))+", "));
  }
  const card=(r,p)=>{if(r.type!=="work")return null;const d=jobDial(r,p);return{label:d.label,amt:d.amt,marks:SV.marks(d.spentP,d.gotP,24),spentP:d.spentP,gotP:d.gotP}};
  function openJob(){
    if(!X.me())return X.openSignIn("");
    form(`${formHead("New job")}<p class="phelp">You're the boss: you give the advance and approve what's spent. The workers join with a code and write each cost from their own phone.</p>
      <div class="field"><label for="f-name">Job</label><input id="f-name" name="name" maxlength="80" placeholder="e.g. Cox's Bazar shoot"></div>
      <div class="grid2"><div class="field"><label for="f-adv">Advance to the whole team</label><input id="f-adv" name="advance" inputmode="decimal" autocomplete="off" placeholder="Leave empty for later"></div><div class="field"><label for="f-date">Date</label><input id="f-date" name="date" type="date" value="${today()}"></div></div>
      ${jobOpts({})}${submitRow("Start the job")}`,async fd=>{if(!fd.name.trim())return"Give the job a name.";const a=fd.advance.trim()?M.parseAmt(fd.advance):0;if(isNaN(a)||a<0)return"Write the advance as a number, or leave it empty.";
      const ref=X.fs().collection("rooms").doc(),m=RT.newJob(X.start(ref.id,{name:fd.name,date:fd.date,advance:a,hide:!!fd.hide,needPhoto:!!fd.needPhoto})),msg=await X.create(ref,m);if(msg)return msg;X.openRoom(ref.id);X.openShare(ref.id);return""});
  }
  const jobOpts=r=>`<label class="row nmopt"><input type="checkbox" name="needPhoto"${r.needPhoto?" checked":""}><span>Every cost needs a photo<small class="muted">Of the ticket or the receipt.</small></span></label>
    <label class="row nmopt"><input type="checkbox" name="hide"${r.hide?" checked":""}><span>Workers don't see each other's costs<small class="muted">Only you see everyone's. Advances are still in everyone's list.</small></span></label>`;
  function openAdvance(r){
    const L=RO.labels(r),who=RO.everyone(r).filter(x=>x.id!==X.me()&&!x.leftAt);let to=RT.TEAM;
    form(`${formHead("Give advance")}<div class="field"><label id="adL">To</label><div class="qchips" role="group" aria-labelledby="adL">${who.map(x=>`<button type="button" class="chip" data-to="${esc(x.id)}">${x.id===RT.TEAM?"The whole team":esc(L[x.id])}</button>`).join("")}</div><div class="hint" id="adH" aria-live="polite"></div></div>
      <div class="grid2"><div class="field"><label for="f-amount">Amount</label><input id="f-amount" name="amount" inputmode="decimal" autocomplete="off" placeholder="e.g. 5000"></div><div class="field"><label for="f-date">Date</label><input id="f-date" name="date" type="date" value="${today()}"></div></div>${submitRow("Give")}`,
      async fd=>{const a=M.parseAmt(fd.amount);if(isNaN(a)||a<=0)return"Enter an amount above zero.";const msg=await X.addPay(r.id,X.me(),to,a,fd.date);if(!msg)closeSheet();return msg},sh=>{
        const paint=()=>{sh.querySelectorAll("[data-to]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.to===to)));sh.querySelector("#adH").textContent=to===RT.TEAM?"Costs paid from the team's money are written as paid by Team.":RO.isLive(r,to)?"They tap “Got it” on their phone, and then it counts.":"It counts at once."};paint();
        sh.addEventListener("click",e=>{const b=e.target.closest("[data-to]");if(b){to=b.dataset.to;paint()}})});
  }
  async function pdf(r,p,el){
    // four photos at a time, so a long job on a slow phone doesn't ask for everything at once
    const load=async()=>{const photos={},l=p.items.filter(c=>c.photo);let missing=0;const one=async()=>{for(let c;c=l.shift();)try{photos[c.id]=await getPhoto(r,c.photo)}catch(e){missing++}};
      await Promise.all([one(),one(),one(),one()]);return{photos,missing}};
    await busy(el,async()=>{try{if(!window.MoTaJobPdf)await M.loadScript("lib/jobpdf.js")}catch(e){return"Couldn't make the PDF. Check your internet connection."}
      window.MoTaJobPdf.open({p,sum:RT.jobSum(p),boss:RO.nameIn(r,r.ownerUid),by:id=>RO.nameIn(r,id),load,M});return""});
  }

  /* ---------- the owner's choices, in Edit room ---------- */
  function settings(r){
    let ok=r.approve||"none";const work=r.type==="work",mess=r.type==="mess",opts=[["none","Nobody, it counts at once"],["member",work?"Anyone else in the job":"Any other member"],["boss",work?"Me, the boss":"Me, the owner"]];
    return{html:`<div class="field"><label id="okL">Who approves a new cost</label><div class="qchips" role="group" aria-labelledby="okL">${opts.map(([k,l])=>`<button type="button" class="chip" data-ok="${k}">${l}</button>`).join("")}</div><div class="hint" id="okH" aria-live="polite"></div></div>${mess?cutField(r.cut):""}${work?jobOpts(r):""}`,
      bind(sh){const paint=()=>{sh.querySelectorAll("[data-ok]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.ok===ok)));sh.querySelector("#okH").textContent=ok==="none"?"":(r.uids.length<2?"While you're the only one here with MoTa, costs count at once. ":"")+(ok==="boss"?"What you add yourself, one of the others approves.":"Nobody approves their own.")};paint();
        sh.addEventListener("click",e=>{const b=e.target.closest("[data-ok]");if(b){ok=b.dataset.ok;paint()}})},
      read(fd,set,what){if(ok!==(r.approve||"none")){set.approve=ok;what.push("who approves costs")}
        if(mess){const c=RT.toMin(fd.cut);if(c==null)return"Pick a time for the meals.";if(c!==r.cut&&!(r.cut>=1440&&c===1439)){set.cut=c;what.push("the time for meals")}}
        if(work){if(!!fd.needPhoto!==!!r.needPhoto){set.needPhoto=!!fd.needPhoto;what.push("photos")}if(!!fd.hide!==!!r.hide){set.hide=!!fd.hide;what.push("who sees the costs")}}return""}};
  }

  /* ---------- what the add-ons open with ---------- */
  function messHome(){
    if(!X.me())return X.openSignIn("");const l=M.entries().filter(e=>e.type==="project"&&e.split==="meals"&&!M.roomOf(e.id)&&!(e.payments||[]).some(x=>x.carriedTo)).sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,4);
    showSheet(head("Live mess")+`<p class="phelp">Everyone in the mess counts their own meals and sees their own bill, each from their own phone. Open a month and tap <b>Invite the mess</b>, or join with a friend's code.</p>
      ${l.length?`<div class="field"><label>Invite the mess to</label><div class="qchips">${l.map(b=>`<button type="button" class="chip" data-room="invitemess:${esc(b.id)}">${esc(b.name)}</button>`).join("")}</div></div>`:""}
      <div class="row" style="gap:10px;justify-content:flex-end"><button type="button" class="btn ghost" data-room="join">Join with a code</button><button type="button" class="btn" data-h="new">New month</button></div>`,sh=>sh.addEventListener("click",e=>{const b=e.target.closest("[data-room],[data-h]");if(!b)return;if(b.dataset.h)M.openForm("project",null,{split:"meals"});else M.roomAct(b.dataset.room,b)}),{noFocus:true});
  }
  function workHome(){
    if(!X.me())return X.openSignIn("");
    showSheet(head("Work rooms")+`<p class="phelp">For a shoot, a tour or any job. The boss gives an advance, the workers write what they spend with a photo, and the boss approves it. At the end it's all in one PDF.</p>
      <div class="row" style="gap:10px;justify-content:flex-end"><button type="button" class="btn ghost" data-room="join">Join with a code</button><button type="button" class="btn" data-room="job">New job</button></div>`,sh=>sh.addEventListener("click",e=>{const b=e.target.closest("[data-room]");if(b)M.roomAct(b.dataset.room,b)}),{noFocus:true});
  }
  function act(k,v,el){
    if(k==="messhome")return messHome();if(k==="workhome")return workHome();if(k==="job")return openJob();if(k==="invitemess")return X.me()?openInviteMess(v):X.openSignIn("");
    const r=X.room(X.cur());if(!r)return;const c=raw(r,v);
    if(k==="cost")return openCost(r,v);if(k==="askon")return openCost(r,v,{ask:true});if(k==="refuse"&&c)return openReject(r,c);if(k==="approve"&&c)return busy(el,()=>approve(r,c));
    if(k==="mealok")return busy(el,()=>mealOk(r,v));if(k==="mealno")return busy(el,()=>mealNo(r,v));if(k==="mealback"){const l=lates(r).find(x=>x.id===v);if(l&&l.by===X.me())return busy(el,()=>mealNo(r,v,true));return}
    if(k==="okd"){lsSet(okKey(r),"1");return X.draw()}if(k==="advance")return openAdvance(r);if(k==="pdf")return pdf(r,X.proj(r.id),el);
  }
  return{asksFor,seesAll,forMe,waiting,parts,mayEdit,saveCost,dropCost,settings,card,extra,meal,openNext,act,pdf};
};
