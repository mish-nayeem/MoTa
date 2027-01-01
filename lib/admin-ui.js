/* MoTa Admin: the page where the admin decides what everyone sees and how MoTa looks for everyone. index.html loads it only for
   the admin and hands over what it works with (M). What may be saved, and what it means, is in lib/appset.js; firestore.rules
   let nobody else write it. Every change is saved at once and can be taken back. */
window.MoTaAdminUI=function(M){
  "use strict";
  const S=window.MoTaAppSet,{esc,escA,toast,FEATS,NEEDS}=M,name=k=>FEATS.find(f=>f[0]===k)[1];
  const style=document.createElement("style");style.id="adminCss";style.textContent=`
.adrow{display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;gap:4px 14px;min-height:60px;padding:8px 0;border-top:1px solid var(--line);font-size:17px}
h2+.adrow,.phelp+.adrow{border-top:0}
.adrow>svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.45;stroke-linecap:round;stroke-linejoin:round}
.adrow.plain{grid-template-columns:minmax(0,1fr) auto}.adrow b{font-weight:430;overflow-wrap:anywhere}.adrow small{display:block;font-size:14.5px;line-height:1.35;color:var(--muted)}
.adrow label{display:block;min-width:0;cursor:pointer}
.adsel{appearance:none;-webkit-appearance:none;min-height:44px;width:122px;padding:0 34px 0 14px;border:0;border-radius:12px;font:inherit;font-size:15.5px;color:var(--ink);background:var(--paper) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23A8A69A' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9.500l6 6 6-6'/%3E%3C/svg%3E") right 10px center/16px no-repeat;box-shadow:var(--well);cursor:pointer}
.adsel.me{color:var(--warn)}.adsel:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.adlook{display:flex;flex-direction:column;gap:10px;padding:14px 0 6px;border-top:1px solid var(--line)}h2+.adlook,.phelp+.adlook{border-top:0;padding-top:6px}
.adlook h3{margin:0;font-size:17px;font-weight:500}.adlook .chip{min-height:44px;display:inline-flex;align-items:center;gap:8px}.adlook .chip .tsw{width:20px;height:20px}.adlook .chip .tsw::after{display:none}
.adlook .adrow{border-top:0;min-height:48px;padding:0}
.grp.adgrp{padding-bottom:16px}.adgrp .phelp b{color:var(--ink);font-weight:500}.adgrp .phelp{margin:0 0 6px;font-size:15px}`;
  document.head.appendChild(style);

  const HERE=[["about","About the app","The flow chart and what each feature does","about"],["lock","App lock","Whoever has a PIN keeps this","lock"],["notify","Nightly summary","Whoever turned it on keeps this","bell"],
    ["sms","Paste an SMS","Also in the agent","sms"],["wrapped","Wrapped","In More, and on Home at the end of a month","wrapped"],["tasks","Tasks","Not made yet: it only says Soon","tasks"]];
  const LOOK=[["theme","Theme",Object.keys(M.THEMES).map(k=>[k,`<span class="tsw ${k}" aria-hidden="true"></span>${M.THEMES[k].label}`]),"olive"],
    ["glow","Night glow",Object.entries(M.GLOW_WORD),"auto"],["light","Moving light",[["on","On"],["off","Off"]],"on"]];
  const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${M.AC_ICON[k]||""}</svg>`;
  const WORD={on:"Starts on",add:"Can add",me:"Only me"};
  let foc="";   // what was just touched, so it keeps the focus when the page is drawn again

  function feat([k,l,,ic]){
    const c=M.cfg(),v=S.state(c,k),by=v!=="me"&&(NEEDS[k]||[]).filter(n=>!S.offered(c,n,false,NEEDS)),note=by&&by.length?"Hidden too: it needs "+by.map(name).join(" and "):"";
    return `<div class="adrow">${icon(ic)}<label for="ad-${k}"><b>${escA(l)}</b>${note?`<small>${escA(note)}</small>`:""}</label><select class="adsel${v==="me"?" me":""}" id="ad-${k}" data-ad="${k}">${S.STATES.filter(x=>!(k==="agentmode"&&x==="on")).map(x=>`<option value="${x}"${x===v?" selected":""}>${WORD[x]}</option>`).join("")}</select></div>`;
  }
  const sw=(id,label,sub,on,ic)=>`<div class="adrow${ic?"":" plain"}">${ic?icon(ic):""}<label for="${id}"><b>${label}</b>${sub?`<small>${sub}</small>`:""}</label><input type="checkbox" class="sw" role="switch" id="${id}"${on?" checked":""}></div>`;
  function look([k,l,opts,first]){
    const c=M.cfg(),open=S.open(c,k),now=c[k]||(open?first:"");
    return `<div class="adlook"><h3 id="al-${k}">${l}</h3><div class="qchips" role="group" aria-labelledby="al-${k}">${opts.map(([v,t])=>`<button type="button" class="chip sel" id="ac-${k}-${v}" data-look="${k}:${v}" aria-pressed="${v===now}">${t}</button>`).join("")}</div>
      ${sw("ao-"+k,"People can choose",open?"The one above is for a new person":c[k]?"Everyone has the one above":"Not chosen yet: each phone keeps its own",open)}</div>`;
  }
  function page(){
    const c=M.cfg();
    return `<h1>Admin</h1><p class="phelp" style="font-size:16px">Only you can open this page. What you change here changes for everyone who uses MoTa.</p>
      <section class="grp mgrp adgrp"><h2>Features</h2><p class="phelp"><b>Starts on</b> is there for a new person. <b>Only me</b> hides it from everyone else, except someone who already has entries in it.</p>${FEATS.map(feat).join("")}</section>
      <section class="grp mgrp adgrp"><h2>What people see</h2>${HERE.map(([k,l,d,ic])=>sw("as-"+k,l,d,S.shown(c,k,false),ic)).join("")}<p class="phelp" style="padding-top:8px">Backup is always there, so people can keep a copy of their own entries.</p></section>
      <section class="grp mgrp adgrp"><h2>How it looks</h2>${LOOK.map(look).join("")}</section>
      <section class="grp mgrp adgrp"><h2>Agent</h2><form id="adModel" class="field" novalidate><label for="ad-model">Gemini model for everyone</label><input id="ad-model" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.model||"")}" placeholder="${esc(M.model())}">
        <div class="hint" id="adMh">Leave it empty for the one MoTa came with.</div><div class="row" style="gap:10px;margin-top:4px"><button class="btn sm" type="submit">Save</button>${M.agentReady()?`<button type="button" class="btn ghost sm" id="adEng">AI engine on this phone</button>`:""}</div></form></section>
      <section class="grp mgrp adgrp"><h2>Database rules</h2><p class="phelp">When MoTa learns to save something new, you publish its rules once in Firebase. This checks yours and copies the latest.</p><button type="button" class="btn sm" id="adRules">Check and copy</button></section>
      ${S.isEmpty(c)?"":`<div><button type="button" class="link" id="adBack" style="min-height:44px">Put everything back as MoTa came</button></div>`}`;
  }
  async function change(fn,said){
    const old=M.cfg(),c=S.clean(old);fn(c);
    if(await M.save(c))toast(said||"Changed for everyone",{ok:true,label:"Undo",run:async()=>{if(await M.save(old))toast("Put back")}});
  }
  function bind(v){
    if(foc){const el=document.getElementById(foc);if(el&&el!==document.activeElement&&(!document.activeElement||document.activeElement===document.body))el.focus({preventScroll:true})}
    const f=v.querySelector("#adModel");
    if(f)f.onsubmit=e=>{e.preventDefault();const x=f.querySelector("#ad-model").value.trim();if(x&&!S.MODEL.test(x)){f.querySelector("#adMh").textContent="Write a model name like "+M.model()+".";return}
      foc="";change(c=>{if(x)c.model=x;else delete c.model})};
  }
  document.getElementById("view").addEventListener("change",e=>{
    const x=e.target,id=x.id||"",k=id.slice(3);if(!/^a[dso]-/.test(id)||id==="ad-model")return;foc=id;
    if(x.dataset.ad){const l=name(x.dataset.ad),v=x.value;change(c=>{c.feat[k]=v},l+": "+(v==="me"?"only you see it now":v==="on"?"on from the start":"people can add it"))}
    else if(id.startsWith("as-"))change(c=>{c.show[k]=x.checked},HERE.find(h=>h[0]===k)[1]+(x.checked?": everyone sees it":": only you see it now"));
    else change(c=>{c.open[k]=x.checked;const L=LOOK.find(l=>l[0]===k);if(!x.checked&&!c[k])c[k]=L[3]});
  });
  function click(e){
    const b=e.target.closest("button");if(!b)return false;
    if(b.dataset.look){const[k,v]=b.dataset.look.split(":");foc=b.id;change(c=>{c[k]=v});return true}
    if(b.id==="adRules"){M.checkRules();return true}
    if(b.id==="adEng"){M.agConnect();return true}
    if(b.id==="adBack"){if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent="Tap again to put everything back";M.impact(b)}else{foc="";const old=M.cfg();M.save(S.clean({})).then(ok=>{if(ok)toast("Everything is as MoTa came",{ok:true,label:"Undo",run:()=>M.save(old)})})}return true}
    return false;
  }
  return{page,bind,click};
};
