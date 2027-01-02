/* MoTa Office claims: the screens. index.html loads this after lib/claims.js when Office claims is on, and hands over what it
   works with (M). What a claim is and how it's counted is in lib/claims.js. The switch on the expense form is here too (field). */
window.MoTaClaimsUI=function(M){
  "use strict";
  const C=window.MoTaClaims,PU=window.MoTaPhotoUI(M),{esc,tk,tk2,shortD,today,st,store,toast,showSheet,closeSheet,formHead,plural,ofType}=M;
  const{get,set,amt,num,strip,day,ago,rows,picks,picked}=window.MoTaExtraUI(M),find=id=>M.entries().find(e=>e.id===id&&C.isClaim(e)),sum=()=>C.summary(M.entries(),today());

  const style=document.createElement("style");style.id="claimsCss";style.textContent=".clmore{display:flex;flex-direction:column;gap:12px}.clmore[hidden]{display:none}";document.head.appendChild(style);

  /* ---------- saving: a claim and its photo go together, or not at all ---------- */
  const photos=()=>store.fs&&store.uid?store.fs.collection("users/"+store.uid+"/photos"):null;
  async function write(sets,dels,photo){
    if(store.col&&store.fs){const b=store.fs.batch();if(photo)b.set(photos().doc(photo.id),Object.assign({at:Date.now()},PU.pack(photo)));
      sets.forEach(([id,d])=>b.set(store.col.doc(id),d));(dels||[]).forEach(id=>b.delete(store.col.doc(id)));return store.sent(b.commit())}
    for(const[id,d]of sets)await store.put(id,d);for(const id of dels||[])await store.del(id);
  }
  // a photo nobody points to any more is deleted a little later, so Undo still finds it. The database is asked first, so a phone
  // that hasn't loaded everything yet never deletes a photo that's still in use. Each one has its own time: a look that was due for
  // an older one leaves it alone
  const DEL="mota-photo-del",WAIT=15000,gone=()=>{try{return JSON.parse(get(DEL,"[]")).map(x=>typeof x==="string"?{id:x,at:0}:x)}catch(e){return[]}},keepDel=l=>set(DEL,JSON.stringify(l));
  async function sweep(){
    const ph=photos(),col=store.col,now=Date.now(),due=x=>Math.abs(now-x.at)>WAIT-500,l=gone().filter(due);if(!l.length||!ph)return;keepDel(gone().filter(x=>!due(x)));
    for(const{id,at}of l)try{if((await col.where("photo","==",id).limit(1).get({source:"server"})).empty)await ph.doc(id).delete()}catch(e){if(!gone().some(x=>x.id===id))keepDel(gone().concat({id,at}))}
  }
  function drop(id){if(!id)return;keepDel(gone().filter(x=>x.id!==id).concat({id,at:Date.now()}));setTimeout(sweep,WAIT)}
  // claims deleted somewhere else (the agent's "delete everything") leave their photos too
  let had={u:"",m:new Map()};
  function watch(){
    if(had.u!==store.uid)had={u:store.uid,m:new Map()};const now=new Map(ofType("loanOut").filter(c=>c.claim&&c.photo).map(c=>[c.id,c.photo])),keep=new Set(now.values());
    for(const[id,ph]of had.m)if(!keep.has(ph)&&!gone().some(x=>x.id===ph))drop(ph);had.m=now;
  }
  setTimeout(sweep,20000);
  const undo=(sets,dels)=>({label:"Undo",ok:true,run:async()=>{if(await M.safe(()=>write(sets,dels)))toast("Restored")}});

  /* ---------- the switch on the expense form ----------
     field(v): v.claimOf is the claim that's being changed; claimOn, claimWho and claimPhoto are what was picked before a switch
     between Micro and Macro. Hands back {html, bind, on, keep, save} */
  function field(v,old){
    const c=v.claimOf||null,start=!!(c||v.claimOn),f=photos()?PU.field({id:c&&c.photo,was:v.claimPhoto,hint:"The receipt or the ticket. It's made small on your phone first, and only you can see it."}):null;
    if(old&&old.transferId||(old||v.keep||{}).shop)return null;   // a transfer's fee stays with its transfer, and money put into the business is that
    let sh=null;const on=()=>!!c||!!(sh&&sh.querySelector("#clOn").checked),who=()=>sh.querySelector("#clWho").value.trim();
    return{on,
      html:`${c?"":`<label class="item feat clsw"><span class="main"><span class="t">Office will pay back</span><span class="s">It isn't counted as your spending. It waits in Office claims.</span></span><input type="checkbox" class="sw" role="switch" id="clOn"${start?" checked":""}></label>`}
        <div class="clmore" id="clMore"${start?"":" hidden"}><div class="field"><label for="clWho">Who pays it back</label><input id="clWho" autocomplete="off" maxlength="60" value="${esc(c?c.party||C.OFFICE:v.claimWho||get("mota-claim-who",C.OFFICE))}"></div>${f?f.html:`<div class="hint">Sign in to keep a photo of the receipt with it.</div>`}</div>`,
      bind(el){sh=el;if(f)f.bind(el);const h=el.querySelector("#catHint"),b=el.querySelector("#clOn"),paint=()=>{if(h)h.hidden=on();el.querySelector("#clMore").hidden=!on()};if(b)b.onchange=paint;paint()},
      keep:()=>sh?{claimOf:c||undefined,claimOn:on(),claimWho:who(),claimPhoto:f?f.was():undefined}:{},
      async save(d){
        const ph=f?await f.val():c&&c.photo?{id:c.photo}:null,photo=ph&&ph.bytes?Object.assign({id:photos().doc().id},ph):null,n=C.toClaim(d,who(),photo?photo.id:ph?ph.id:"",c);
        if(!c){delete n.operationId;delete n.source;delete n.createdBy;set("mota-claim-who",n.party)}else n.createdAt=c.createdAt||n.createdAt;
        const id=c?c.id:store.newId();await write([[id,n]],old?[old.id]:[],photo);
        if(c&&c.photo&&c.photo!==n.photo)drop(c.photo);return id},
      said:c?"Saved":"In Office claims. It isn't counted as your spending"};
  }
  const kindOf=c=>c.expr?"micro":"macro";
  const edit=c=>M.openForm(kindOf(c),null,{title:"Edit claim",claimOf:c,date:c.date,amount:c.amount,expr:c.expr||String(c.amount),desc:c.desc,cat:c.cat,accountId:c.accountId||""});
  const add=pre=>M.openForm("micro",null,Object.assign({title:"New claim",claimOn:true},pre));

  /* ---------- the page ---------- */
  const names=l=>[...new Set(l.map(c=>c.party||C.OFFICE))],waits=x=>plural(x.open.length,"claim","claims")+(x.days>0?", "+(x.open.length>1?"oldest ":"from ")+ago(x.days):"");
  function row(c,many){
    const got=C.paid(c),left=C.left(c),done=left<=0,when=done?"Paid back"+((c.repayments||[]).length?" "+day((c.repayments||[]).map(r=>r.date||"").sort().pop()):""):day(c.date);
    const sub=[when,many?esc(c.party||C.OFFICE):"",!done&&got?`${num(got)} of ${num(got+left)} back`:"",c.photo?"photo":""].filter(Boolean).join(", ");
    return `<button type="button" class="item${done?" got":""}" data-x="claims:open:${esc(c.id)}">${M.claimIc(c)}<div class="main"><div class="t">${esc(c.desc||"Office claim")}</div><div class="s">${sub}</div></div><div class="amt num">${amt(done?Math.round(c.amount*100):left)}</div></button>`;
  }
  function page(){
    watch();const x=sum(),ro=st.readOnly,who=names(x.open),many=names([...x.open,...x.done]).length>1,a=amt(x.leftP),newB=`<button class="btn" data-x="claims:new:">New</button>`;
    const head=`${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Office claims</h1>${M.infoBtn("claims")}</div>${ro?"":newB}</div>`;
    if(!x.open.length&&!x.done.length)return head.replace(newB,"")+M.emptyBox("No claims yet","When you pay something for the office, tick Office will pay back on the expense. It isn't counted as your spending, and it waits here until the money comes.",ro?"":`<button class="btn" data-x="claims:new:">Add a claim</button>`);
    return head+(x.open.length?`<div class="pcard big clcard"><div class="pw">${who.length===1?esc(who[0])+(/s$/i.test(who[0])&&/ /.test(who[0])?" owe you":" owes you"):"To come back to you"}</div><b class="num" style="--fs:${M.figSize(a,36,180)}px">${a}</b>${ro?"":`<button type="button" class="btn paidbtn" data-x="claims:receive:">Received</button>`}</div>
      <div class="xsub"><span>${waits(x)}</span>${ro?"":`<button type="button" class="link" data-x="claims:list:">Send the list</button>`}</div>
      <section class="psec"><h2>Not paid back yet</h2><div class="list xlist">${x.open.map(c=>row(c,many)).join("")}</div></section>`:`<p class="phelp">Nothing is waiting. The office has paid you everything.</p>`)
      +(x.done.length?`<section class="psec pjdone"><h2>Paid back</h2><div class="list xlist">${x.done.slice(0,40).map(c=>row(c,many)).join("")}</div></section>`:"");
  }
  function home(){
    watch();const x=sum();if(!x.open.length)return"";
    return `<section class="panel" id="claims"><div class="row spread"><h2>Office claims</h2><button type="button" class="link" data-page="claims">All ›</button></div>
      <div class="xhome"><span><b class="num">${amt(x.leftP)}</b><small>${waits(x)}</small></span>${st.readOnly?"":`<button type="button" class="btn ghost" data-x="claims:receive:">Received</button>`}</div></section>`;
  }

  /* ---------- one claim ---------- */
  function open(c){
    if(!c)return;const left=C.left(c),got=C.paid(c),ro=st.readOnly,cat=M.catOf(c),reps=c.repayments||[],ac=c.accountId?M.acctNameOr(c.accountId):"";
    showSheet(`${formHead(esc(c.desc||"Office claim"))}<b class="num xbig">${amt(Math.round(c.amount*100))}</b>
      ${rows([["Paid on",day(c.date)],["Who pays it back",esc(c.party||C.OFFICE)],ac&&["Paid from",esc(ac)],cat&&cat!=="Other"&&["Kind",esc(cat)],
        ...reps.map((p,i)=>["Came back "+day(p.date),`<span class="num pos">+${tk2(+p.amount)}</span>${ro?"":`<button type="button" class="link" data-c="rep" data-i="${i}" aria-label="Remove ${tk2(+p.amount)} received on ${day(p.date)}">Remove</button>`}`]),got&&left>0&&["Still to come",num(left)]])}
      ${c.photo&&photos()?`<div id="phShow"><button type="button" class="btn ghost" data-c="photo">See the photo</button></div>`:""}
      ${!ro&&left>0?`<div><button type="button" class="link" data-c="own">${got?"The rest won't come: make "+amt(left)+" my own cost":"They won't pay: make it my own cost"}</button></div>`:""}
      ${ro?"":`<div class="row spread sheet-acts">${M.delBtnHtml("claim")}<span class="row" style="gap:8px"><button type="button" class="btn ghost" data-c="edit">Edit</button>${left>0?`<button type="button" class="btn" data-c="got">Received</button>`:""}</span></div>`}`,sh=>{
      const del=sh.querySelector("#delBtn");if(del)del.onclick=async()=>{if(M.armed(del)&&await M.deleteWithUndo([c],"Deleted"))drop(c.photo)};
      sh.addEventListener("click",async e=>{const b=e.target.closest("[data-c]");if(!b)return;const a=b.dataset.c;
        if(a==="photo")PU.show(sh.querySelector("#phShow"),async()=>PU.unpack(await photos().doc(c.photo).get()),"Photo of the receipt");
        else if(a==="edit")edit(c);else if(a==="got")receive([c.id]);
        else if(a==="own"){const o=C.toOwn(c,kindOf(c)),id=store.newId();if(o.own)o.own.createdAt=Date.now();
          if(await M.safe(()=>write([[id,o.own],...(o.claim?[[c.id,o.claim]]:[])],o.claim?[]:[c.id]))){closeSheet();if(!o.claim)drop(c.photo);toast(amt(left)+" is your own spending now",undo([[c.id,strip(c)]],[id]))}}
        else if(a==="rep"){const d=strip(c);d.repayments=reps.filter((_,i)=>i!==+b.dataset.i);d.settled=C.paid(d)>=Math.round(d.amount*100);if(await M.safe(()=>write([[c.id,d]]))){closeSheet();toast("Removed",undo([[c.id,strip(c)]]))}}})},{noFocus:true});
  }

  /* ---------- the money came: one claim (or a part of it), or everything that's ticked ---------- */
  function receive(ids){
    const all=sum().open.filter(c=>!ids||ids.includes(c.id));if(!all.length)return;const one=all.length===1?all[0]:null,many=names(all).length>1;
    const accts=ofType("account").filter(a=>a.kind!=="card").sort((a,b)=>(a.name||"").localeCompare(b.name||"")),from=[...new Set(all.map(c=>c.accountId||""))],last=get("mota-acct-in")||(from.length===1?from[0]:"");
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead("Money received","claims")}
      ${one?`<p class="muted" style="margin:0">${esc(one.desc||"Office claim")}, ${day(one.date)}</p><div class="field"><label for="f-amount">Amount</label><input id="f-amount" name="amount" inputmode="decimal" autocomplete="off" value="${C.left(one)/100}"><div class="hint">Write less if only a part came.</div></div>`
        :picks(all.map(c=>({id:c.id,t:c.desc||"Office claim",s:day(c.date)+(many?", "+(c.party||C.OFFICE):""),P:C.left(c)})),"Which claims were paid")}
      <div class="grid2"><div class="field"><label for="f-date">Date</label><input type="date" id="f-date" name="date" value="${today()}" max="${today()}"></div>
        ${accts.length?`<div class="field"><label for="f-acc">Received in</label><select id="f-acc" name="acc"><option value="">Not set</option>${accts.map(a=>`<option value="${esc(a.id)}"${a.id===last?" selected":""}>${esc(a.name)}</option>`).join("")}</select></div>`:""}</div>
      <div class="err" id="ferr"></div><div class="row spread"><span></span><button class="btn" type="submit" id="clGo">Received ${amt(all.reduce((t,c)=>t+C.left(c),0))}</button></div></form>`,sh=>{
      const go=sh.querySelector("#clGo"),ticked=()=>one?all:all.filter(c=>picked(sh).includes(c.id));
      const totP=()=>{if(!one)return ticked().reduce((t,c)=>t+C.left(c),0);const a=M.parseAmt(sh.querySelector("#f-amount").value);return isNaN(a)?0:Math.round(a*100)};
      sh.addEventListener("input",()=>{go.textContent="Received "+amt(Math.max(0,totP()))});
      sh.querySelector("#frm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),err=sh.querySelector("#ferr"),l=ticked(),P=totP();
        if(!l.length)return err.textContent="Tick what was paid.";if(P<=0)return err.textContent="Enter how much came, like 500.";
        if(one&&P>C.left(one))return err.textContent="Only "+amt(C.left(one))+" is still to come for this one.";
        if(!f.date)return err.textContent="Pick the date.";
        const now=Date.now(),sets=l.map((c,i)=>[c.id,C.receive(c,{amount:(one?P:C.left(c))/100,date:f.date,accountId:f.acc||"",now:now+i})]);if("acc" in f)set("mota-acct-in",f.acc);
        if(await M.safe(()=>write(sets))){closeSheet();toast(amt(P)+" received",undo(l.map(c=>[c.id,strip(c)])))}}});
  }
  function act(a,v){
    if(a==="new")add();else if(a==="open")open(find(v));else if(a==="receive")receive(v?[v]:null);
    else if(a==="list")M.openMessage("Claims to send",C.listText(sum().open));
  }
  return{page,home,act,add,addWord:()=>"New claim",field,open};
};
