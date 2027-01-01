/* MoTa Agent mode's memory: asking, saving and the list. index.html loads this after agent/memory.js, only while Agent mode is on
   (or for a backup's facts), and hands over what it works with (X). Each fact is a document of its own in the user's account:
   users/<uid>/memory/<1 to 50>. Nothing is written before the user taps Remember, or saves it in the form on the list's page. */
window.MoTaMemoryUI=function(X){
  "use strict";
  const M=window.MoTaMemory,A=window.MoTaAgent,{esc,escA,ag,store,toast,showSheet,closeSheet,plural,lsGet,lsSet}=X,KIND={nick:"Nickname",habit:"Habit",plan:"Plan"};
  const col=()=>store.fs.collection("users/"+store.uid+"/memory"),line=f=>M.line(f,X.entries()),noKey=()=>"mota-agent-nofact-"+store.uid;
  let uid=null,off=null,list=[],got=false,wait=[],open=null;

  const style=document.createElement("style");style.id="memoryCss";style.textContent=`
.mems{display:flex;flex-direction:column}.memr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;align-items:center;padding:13px 0;border-top:1px solid var(--line)}.memr:first-child{border-top:0}
.memr .t{font-size:17px;font-weight:520;line-height:1.3;overflow-wrap:anywhere}.memr small{display:block;margin-top:2px;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}
.memr .row{gap:2px;flex-wrap:nowrap;margin-right:-10px}.memr .row button{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:none;color:var(--ink);cursor:pointer}
.memr .row svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.memr .row button:focus-visible{outline:2px solid var(--blue);outline-offset:-4px}
.memf{display:flex;flex-direction:column;gap:12px}.memf [hidden]{display:none}.memf textarea{min-height:84px;resize:vertical}`;
  document.head.appendChild(style);

  /* ---------- the facts, kept up to date while the app is open ---------- */
  function ready(){
    if(uid!==store.uid){if(off)off();off=null;uid=store.uid;list=[];got=false}
    if(!off){got=false;const mine=uid,done=()=>{got=true;wait.splice(0).forEach(f=>f())};
      off=col().onSnapshot(s=>{if(mine!==store.uid)return;list=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(M.valid).sort((a,b)=>(a.at||0)-(b.at||0));done();if(open)open()},
        ()=>{off=null;done()})}   // refused (the rules aren't published yet) or signed out: nothing is remembered, and the agent works as before
    return got?Promise.resolve():new Promise(ok=>{wait.push(ok);setTimeout(ok,2500)});
  }
  const problem=e=>e&&e.code==="full"?"I can remember "+M.MAX+" things at most. Delete one in Agent settings first.":e&&e.code==="permission-denied"?X.dbNo():e&&(e.code==="unavailable"||navigator.onLine===false)?"You seem to be offline. Nothing was kept.":"Couldn't keep that. Try again.";
  // at: the one it takes the place of. A new one takes the first free number, looked up in the database, so two phones never pick the same
  async function write(f,at){
    const data=M.pack(f,Date.now()),c=col();let id=at;
    if(at)await store.sent(c.doc(at).set(data));
    else{
      const free=M.freeSlots(list).slice(0,8);if(!free.length)throw{code:"full"};
      id=await store.fs.runTransaction(async t=>{for(const s of free){const d=await t.get(c.doc(s));if(!d.exists){t.set(c.doc(s),data);return s}}throw{code:"full"}});
    }
    list=list.filter(x=>x.id!==id).concat(Object.assign({id},data)).sort((a,b)=>(a.at||0)-(b.at||0));
  }
  async function remove(f){
    await store.sent(col().doc(f.id).delete());list=list.filter(x=>x.id!==f.id);
    toast("Forgotten",{label:"Undo",run:async()=>{try{await write(f,list.some(x=>x.id===f.id)?null:f.id);toast("Remembered again",{ok:true})}catch(e){toast(problem(e),{err:true})}if(open)open()}});
  }

  /* ---------- in the chat ---------- */
  const show=()=>{X.agSave();X.renderAgent()};
  const say=(t,o)=>X.agSay(t,Object.assign({own:true},o));
  const ERR={empty:"What should I remember? Say it like \u201cmone rekho mama = tea, 20, Cash\u201d.",secret:"I don't keep PINs, passwords or card numbers.",amounts:"A nickname stands for one entry with one amount, like \u201cmama = tea, 20, Cash\u201d.",long:"That's too long to keep. Say it in one short line."};
  // the question, with what it would keep. What was waiting before it comes back after the answer
  function ask(fact,o){
    const old=fact.kind==="nick"?list.find(x=>M.same(x,fact)):null;
    if(list.some(x=>M.same(x,fact)&&line(x)===line(fact)))return say("I remember that already.");
    const back=ag.pending&&ag.pending.stage==="fact"?ag.pending.back:ag.pending;
    ag.pending=Object.assign({stage:"fact",fact,at:old?old.id:null,was:old?line(old):"",texts:[],from:ag.msgs.length-1,back:back||null},o);
    say(o&&o.say||"Should I remember this?");
  }
  const drop=()=>{const p=ag.pending,w=p.offer&&p.fact.kind==="nick"?M.keys(p.fact.nick).join(" "):"";ag.pending=p.back||null;
    if(w)try{const l=JSON.parse(lsGet(noKey())||"[]").filter(x=>x!==w);lsSet(noKey(),JSON.stringify(l.concat(w).slice(-60)))}catch(e){}   // an offer that was turned down isn't made again
  };
  function no(){drop();say("Okay, I won't remember it.");show()}
  async function yes(){
    const p=ag.pending;if(!p||p.stage!=="fact"||ag.busy)return;ag.busy=true;p.saving=true;X.renderAgent();
    try{await ready();await write(p.fact,p.at&&list.some(x=>x.id===p.at)?p.at:null);ag.pending=p.back||null;say("Remembered \u2713 "+line(p.fact)+".")}
    catch(e){say(problem(e),{err:true})}
    finally{ag.busy=false;p.saving=false;show()}
  }
  async function forget(f){
    ag.pending=ag.pending&&ag.pending.field==="forget"?ag.pending.back||null:ag.pending;
    try{await remove(f);say("Forgotten \u2713 "+line(f)+".")}catch(e){say(problem(e),{err:true})}show();
  }
  function which(l,text){
    ag.pending={stage:"ask",field:"forget",choices:l.slice(0,12).map(f=>({label:line(f),value:f.id})),intent:A.blankIntent({action:"help"}),texts:[text],extras:{confirmedDates:[]},from:ag.msgs.length-1,opId:null,draft:null,back:ag.pending&&ag.pending.field!=="forget"?ag.pending:null};
    say("Which one should I forget?");
  }
  /* a message that's only about the memory, or only a nickname: done here, with no model call -> true. Anything else -> false */
  const take=text=>{const m=ag.msgs.at(-1),r=mine(text);if(r===true&&m)m.own=true;return!!r};   // own: it isn't sent along with a later message either
  function mine(text){
    let p=ag.pending;
    if(p&&p.stage==="fact"){
      const y=M.yes(text);if(y===true){yes();return true}if(y===false){no();return true}
      ag.pending=p.back||null;const r=M.read(text);if(!r||r.do!=="save")ag.msgs.splice(-1,0,{role:"agent",own:true,text:"I didn't keep that one: "+line(p.fact)+"."});p=ag.pending;   // something else was said: not a yes
    }
    if(p&&p.stage==="ask"&&p.field==="forget"){const h=M.find(text,list).hits;if(h&&h.length===1){forget(h[0]);return true}ag.pending=p=p.back||null}
    const r=M.read(text);
    if(r&&r.do==="list"){say(list.length?"I remember "+plural(list.length,"thing","things")+".":"I don't remember anything yet. Say \u201cmone rekho mama = tea, 20, Cash\u201d.");show();if(list.length)page();return true}
    if(r&&r.do==="save"){const f=M.parse(r.rest,X.entries());if(f.error)say(ERR[f.error]);else ask(f.fact,{lost:f.lost||""});show();return true}
    if(r&&r.do==="forget"){
      const f=M.find(r.rest,list);
      if(f.bare){if(p||!list.length&&r.rest)return false;if(list.length)which(list,text);else say("I don't remember anything yet.");show();return true}
      if(f.hits.length===1){forget(f.hits[0]);return true}
      if(f.hits.length){which(f.hits,text);show();return true}
      // "last ta bhule jao" may be about an entry: that goes on as it always did
      if(p||f.what.split(" ").length>3||/\d|last|sesh|shesh|entry|expense|khoroch|kal|aj|\u09b6\u09c7\u09b7|\u0996\u09b0\u099a|\u0997\u09a4/i.test(A.normDigits(f.what)))return false;
      say("I don't remember anything about \u201c"+f.what+"\u201d.");show();return true;
    }
    if(p&&p.stage!=="list")return false;
    const n=M.alone(text,list);if(!n)return false;
    const e=M.entryOf(n,X.entries(),X.today());
    if(p)X.agApply(e.intent,text,p,e.extras);else X.agPlan({intent:e.intent,texts:[text],extras:e.extras,from:ag.msgs.length-1,opId:null});
    show();return"nick";
  }
  // what goes along with a message: the nicknames it uses, and for a look-up the habits and plans it may need
  const facts=(text,look)=>M.need(text,list,look);
  const own=l=>l.map(f=>M.forModel(f,X.entries()));
  /* a nickname that had to be explained twice, the same way: offered once. Only from what was typed in this chat */
  function saved(p){
    const t=p.texts&&p.texts[0];if(!t||!p.draft||!p.intent)return;
    const at=ag.msgs.findLastIndex(m=>m.role==="user"&&m.text===t);if(at<0)return;
    let no=[];try{no=JSON.parse(lsGet(noKey())||"[]")}catch(e){}
    const f=M.offer(t,p.draft,p.intent.action,ag.msgs.slice(0,at).filter(m=>m.role==="user"),list,no);ag.msgs[at].got=p.draft.amount;
    if(f&&!ag.pending&&list.length<M.MAX)ask(f,{offer:true,say:"You've written \u201c"+f.nick+"\u201d for "+A.fmtTk(p.draft.amount)+" twice. Should I remember it?"});
  }
  // the facts Agent mode offers after a message, one question each
  const offers=l=>l.slice().reverse().forEach(f=>{const b=ag.pending;ask(f,{offer:true});if(ag.pending&&ag.pending.stage==="fact"&&b&&b.stage==="fact")ag.pending.back=b});
  const card=p=>{const f=p.fact,busy=p.saving?" disabled":"",a=f.account&&X.entries().find(e=>e.id===f.account),row=(k,v)=>v?`<tr><td>${k}</td><td>${v}</td></tr>`:"";
    return `<div class="preview" id="factCard"><div class="pv-top"><h2>${escA(KIND[f.kind])}<span class="vh">, not kept yet</span></h2><button type="button" class="pv-x" id="agNo" aria-label="Don't remember" title="Don't remember"${busy}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>
      <table>${f.kind==="nick"?row("When you write",esc(f.nick))+row("It means",esc(f.what)+(f.earn?" <span class=\"pill g\">Earning</span>":""))+row("Amount",f.amount!=null?esc(A.fmtTk(A.toPoisha(f.amount))):"You say it each time")+row(f.earn?"Received in":"Paid from",a?esc(a.name):""):row(f.kind==="plan"?"Your plan":"You do this",esc(f.text))}</table>
      ${p.lost?`<div class="note">There's no account called ${esc(p.lost)} in MoTa, so it's left out.</div>`:""}${p.was?`<div class="note">Takes the place of: ${esc(p.was)}</div>`:""}
      <p class="phelp" style="margin:10px 0 0">Kept in your own account. It goes to Google only with a message that needs it.</p>
      <div class="pv-acts"><button class="btn ghost" id="agEditBtn"${busy}>Change</button><button class="btn" id="agOk"${busy}>${p.saving?`<span class="shim">Saving…</span>`:"Remember"}</button></div></div>`};

  /* ---------- the page in Agent settings ---------- */
  const PEN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 19.5l1-4.2L15.8 5a2.1 2.1 0 0 1 3 3L8.700 18.300z"/><path d="M13.800 7l3 3"/></svg>',BIN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 11v5M14 11v5M6.500 7l.8 12.500h9.400L17.500 7M9.500 7V4.500h5V7"/></svg>';
  function page(swap){
    const acc=f=>f.account&&X.entries().find(e=>e.id===f.account),what=f=>[esc(f.what),f.amount!=null?escA(A.fmtTk(A.toPoisha(f.amount))):"",acc(f)?esc(acc(f).name):""].filter(Boolean).join(", ");
    const row=f=>`<div class="memr"><div><div class="t">${esc(f.kind==="nick"?f.nick:f.text)}</div><small>${f.kind==="nick"?what(f):KIND[f.kind]}</small></div><div class="row"><button type="button" data-fe="${esc(f.id)}" aria-label="Edit: ${esc(f.nick||f.text)}">${PEN}</button><button type="button" data-fd="${esc(f.id)}" aria-label="Delete: ${esc(f.nick||f.text)}">${BIN}</button></div></div>`;
    const draw=()=>`<div class="mems" id="mems">${list.map(row).join("")||`<p class="muted" style="margin:0">Nothing yet. Write \u201cmone rekho mama = tea, 20, Cash\u201d to the agent, or add one here.</p>`}</div><p class="phelp" id="memN" style="margin:0">${list.length} of ${M.MAX}. Kept in your own account. One goes to Google only with a message that needs it.</p>`;
    showSheet(`${X.formHead("What I remember","memory")}<div id="memBox" class="memf">${draw()}</div>
      <div class="row sheet-acts" style="gap:10px;flex-wrap:nowrap"><button type="button" class="btn" style="flex:1" id="memAdd"${list.length>=M.MAX?" disabled":""}>Add one</button></div>`,sh=>{
      sh.style.display="flex";sh.style.flexDirection="column";sh.style.gap="14px";
      const again=()=>{if(!sh.isConnected||sh.closest(".closing")){if(open===again)open=null;return}sh.querySelector("#memBox").innerHTML=draw();sh.querySelector("#memAdd").disabled=list.length>=M.MAX};open=again;ready().then(again);
      sh.addEventListener("click",async e=>{const b=e.target.closest("[data-fe],[data-fd],#memAdd");if(!b)return;
        if(b.id==="memAdd")return form(null,()=>page(true));
        const f=list.find(x=>x.id===(b.dataset.fe||b.dataset.fd));if(!f)return;
        if(b.dataset.fe)return form(f,()=>page(true));
        b.disabled=true;try{await remove(f)}catch(err){toast(problem(err),{err:true})}again()});
    },{noFocus:true,swap});
  }
  // keep: what to do with the changed fact instead of saving it (the card in the chat); otherwise it's saved here, it's the user's own form
  function form(f,then,keep){
    const v=f||{kind:"nick"},acc=X.entries().filter(e=>e.type==="account").sort((a,b)=>(a.name||"").localeCompare(b.name||""));let kind=v.kind;
    const fld=(k,l,ph,val,x)=>`<div class="field"><label for="f-${k}">${l}</label><input id="f-${k}" name="${k}" type="text" autocomplete="off" placeholder="${escA(ph)}" value="${esc(val==null?"":val)}" ${x||""}></div>`;
    showSheet(`<form id="frm" class="memf" novalidate>${X.formHead(f?"Change what I remember":"Something to remember","memory")}
      <div class="seg" role="group" aria-label="Kind">${M.KINDS.map(k=>`<button type="button" data-fk="${k}" aria-pressed="${k===kind}">${KIND[k]}</button>`).join("")}</div>
      <div class="memf" data-for="nick">${fld("nick","When I write","e.g. mama",v.nick,`maxlength="${M.LIMIT.nick}"`)}${fld("what","It means","e.g. tea",v.what,`maxlength="${M.LIMIT.what}"`)}${fld("amount","Amount, if it's always the same","e.g. 20",v.amount,'inputmode="decimal"')}
        ${acc.length?`<div class="field"><label for="f-account">Account</label><select id="f-account" name="account"><option value="">Ask, or as last time</option>${acc.map(a=>`<option value="${esc(a.id)}"${a.id===v.account?" selected":""}>${esc(a.name)}</option>`).join("")}</select></div>`:""}
        <label class="row" style="gap:10px;min-height:44px;cursor:pointer"><input type="checkbox" name="earn"${v.earn?" checked":""}><span>It's money I receive</span></label></div>
      <div class="memf" data-for="text"><div class="field"><label for="f-text">In your own words</label><textarea id="f-text" name="text" maxlength="${M.LIMIT.text}">${esc(v.text||"")}</textarea></div></div>
      <div class="err" id="ferr"></div>
      <div class="row sheet-acts" style="gap:10px;flex-wrap:nowrap"><button type="button" class="btn ghost" style="flex:1" id="memBack">Back</button><button class="btn" type="submit" style="flex:1">${keep?"Done":"Save"}</button></div></form>`,sh=>{
      const paint=()=>{sh.querySelectorAll("[data-fk]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.fk===kind)));sh.querySelector("[data-for=nick]").hidden=kind!=="nick";sh.querySelector("[data-for=text]").hidden=kind==="nick"};paint();
      const ta=sh.querySelector("#f-text");ta.placeholder=X.LT("e.g. I take the bus to work, 40 taka a day");
      sh.querySelectorAll("[data-fk]").forEach(b=>b.onclick=()=>{kind=b.dataset.fk;paint()});
      sh.querySelector("#memBack").onclick=()=>then?then():closeSheet();
      sh.querySelector("#frm").onsubmit=async e=>{
        e.preventDefault();const d=Object.fromEntries(new FormData(e.target)),err=sh.querySelector("#ferr"),t=s=>String(s||"").replace(/\s+/g," ").trim(),n={kind};
        if(kind==="nick"){n.nick=t(d.nick);n.what=t(d.what);if(!n.nick||!n.what)return err.textContent="Write the nickname and what it means.";
          if(t(d.amount)){const p=A.parseExprPoisha(d.amount);if(isNaN(p)||p<=0)return err.textContent="Enter an amount above zero.";n.amount=p/100}if(d.account)n.account=d.account;if(d.earn)n.earn=true}
        else{n.text=t(d.text);if(n.text.length<3)return err.textContent="Write it in a few words."}
        if(M.secret(kind==="nick"?n.nick+" "+n.what:n.text))return err.textContent=ERR.secret;if(!M.valid(n))return err.textContent="That can't be kept. Make it shorter.";
        if(keep){closeSheet();return keep(n)}
        const twin=list.find(x=>M.same(x,n)&&!(f&&x.id===f.id));if(twin)return err.textContent=kind==="nick"?"That nickname is there already. Change that one.":"That's there already.";
        if(f)n.at=f.at;const b=sh.querySelector("[type=submit]");b.disabled=true;
        try{await write(n,f&&list.some(x=>x.id===f.id)?f.id:null)}catch(x){b.disabled=false;return err.textContent=problem(x)}
        toast(f?"Saved":"Remembered",{ok:true});then&&then();
      };
    },{swap:!keep});
  }
  const edit=()=>{const p=ag.pending;if(p&&p.stage==="fact")form(p.fact,null,f=>{const old=f.kind==="nick"?list.find(x=>M.same(x,f)):null;ag.pending=Object.assign(p,{fact:f,at:old?old.id:null,was:old?line(old):"",lost:""});show()})};

  /* ---------- backup files ---------- */
  async function all(){const s=await col().get();return s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(M.valid)}
  const plan=async file=>M.planRestore(await all(),file,null);
  async function restore(add){for(const f of add)await write(f,null)}
  return{ready,take,facts,own,saved,offers,card,yes,no,edit,page,forgetId:id=>{const f=list.find(x=>x.id===id);if(f)forget(f);else{ag.pending=ag.pending&&ag.pending.back||null;show()}},count:()=>list.length,memory:(text)=>({lib:M,facts:list,send:facts(text,true)}),all,plan,restore,lib:M};
};
