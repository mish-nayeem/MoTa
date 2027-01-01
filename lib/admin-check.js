/* Are the published Firestore rules the latest, and why Admin isn't there (…/MoTa/?admin, and Admin → Database rules). Asks the
   database, from this phone and this account: do the published rules know the newest thing MoTa saves and the Admin page, and is
   there a document under admins/ with this address. Then it says what to do about it, with a button that copies the rules.
   index.html loads this only from that link or that row. It changes nothing and shows only what the person signed in may see: their own address. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAdminCheck=factory()})(this,function(){
"use strict";
// what the newest part of firestore.rules is about: a look at it is refused while older rules are published. Change it with the rules
const NEWEST="memory/1",KNOWN=/match \/users\/\{uid\}\/memory\//;
const CON="https://console.firebase.google.com/project/money-ledger-fdda7/firestore/";
// what the answers mean: rules and doc are "yes", "no", "refused" or "offline"
function verdict(r){
  if(r.rules==="offline"||r.doc==="offline")return"offline";
  if(!r.verified)return"unverified";
  if(r.rules==="refused"||r.doc==="refused")return"rules";
  return r.doc==="yes"?"ok":"missing";
}
const SAY={
  ok:["You're the admin","Admin is in More, under This app.",[]],
  offline:["No answer from the database","Check the internet connection, then check again.",[]],
  unverified:["This address isn't verified","Sign out in More and sign in again with Google.",[]],
  rules:["The new rules aren't published yet","The database still works by the old ones, so it refused the question.",[
    ["Copy the rules","With the button below. One tap copies all of them."],
    ["Open Rules in Firebase","Delete everything that's there, then paste."],
    ["Tap Publish","Wait a minute and check again."]]],
  missing:["No admin document with this address","The rules are fine. The database looked for the address above in admins, letter by letter, and found nothing.",[
    ["Copy your address","With the button below. Typed by hand, a space can hide at its end."],
    ["Open Data in Firebase","Look at the first column on the left. If admins isn't there, it was made inside another document: tap Start collection in the first column and name it admins."],
    ["Add the document in admins","Paste the address as the Document ID, add the field note with owner, then Save."]]]
};
return function(M){
  const{u,fs,esc}=M,mail=u.email||"";
  const ask=async ref=>{try{return(await ref.get({source:"server"})).exists?"yes":"no"}catch(e){return e&&e.code==="permission-denied"?"refused":"offline"}};
  const copy=async(text,said)=>{let ok=false;try{await navigator.clipboard.writeText(text);ok=true}catch(e){}M.toast(ok?said:"Couldn't copy. Hold the text to copy it.",ok?undefined:{err:true})};
  // the rules are fetched as the sheet opens: an iPhone lets a page copy only right at the tap, not after waiting for the internet
  let latest="";
  const load=async()=>{try{const r=await fetch("firestore.rules",{cache:"no-store"}),t=r.ok?await r.text():"";if(KNOWN.test(t))latest=t}catch(e){}return latest};
  load();
  const fact=(l,v,ok)=>`<div class="acf"><span>${l}</span><b${ok===false?' class="bad"':""}>${v}</b></div>`;
  const css=`<style>.acf{display:flex;justify-content:space-between;gap:14px;padding:11px 0;border-top:1px solid var(--line);font-size:15.5px}.acf span{flex:none;color:var(--muted)}.acf b{font-weight:500;text-align:right;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}.acf .bad{color:var(--warn)}
    a.btn.ghost{display:flex;align-items:center;justify-content:center;text-decoration:none}#acS{padding-inline:0}#acS span{font-size:15px}</style>`;
  function show(r,swap){
    const v=r&&verdict(r),[title,text,steps]=r?SAY[v]:["Checking…","Asking the database about this account.",[]];
    const word=(x,yes,no)=>x==="yes"?yes:x==="no"?no:x==="refused"?"Refused":"No answer";
    M.showSheet(`${css}${M.formHead("Admin check")}<div>${fact("Signed in as",esc(mail)||"No address",!!mail)}
      ${r?fact("Rules",r.rules==="refused"?"Old ones":r.rules==="offline"?"No answer":"New ones",r.rules==="yes"||r.rules==="no")+fact("Admin document",word(r.doc,"Found","Not found"),r.doc==="yes"):""}</div>
      <div role="status"><h2 style="font-size:19px;margin:4px 0 6px;color:var(--ink)">${title}</h2><p class="phelp" style="font-size:15.5px;margin:0">${text}</p></div>
      ${steps.length?`<ol class="steps" id="acS">${steps.map(([h,t])=>`<li><b>${h}</b><span>${t}</span></li>`).join("")}</ol>`:""}
      ${v==="rules"||v==="ok"?`<div class="row" style="gap:10px"><button type="button" class="btn${v==="ok"?" ghost":""}" style="flex:1" id="acR">Copy the rules</button><a class="btn ghost" style="flex:1" href="${CON}rules" target="_blank" rel="noopener">Open Rules</a></div>`:""}
      ${v==="missing"?`<div class="row" style="gap:10px"><button type="button" class="btn" style="flex:1" id="acM">Copy address</button><a class="btn ghost" style="flex:1" href="${CON}data" target="_blank" rel="noopener">Open Data</a></div>`:""}
      ${v==="ok"?`<button type="button" class="btn" id="acO">Open Admin</button>`:r?`<button type="button" class="btn${v==="rules"||v==="missing"?" ghost":""}" id="acA">Check again</button>`:""}`,sh=>{
      const on=(id,f)=>{const b=sh.querySelector("#"+id);if(b)b.onclick=f};
      on("acO",()=>{M.closeSheet();M.open()});on("acA",run);on("acM",()=>copy(mail,"Address copied"));
      on("acR",async()=>{const t=latest||await load();if(!t)return M.toast("Couldn't get the rules. Check the internet connection.",{err:true});
        try{await navigator.clipboard.writeText(t)}catch(e){return byHand(sh,t)}M.toast("Rules copied",{ok:true})});
    },{noFocus:true,swap});
  }
  // the browser wouldn't copy: the rules in a box, already selected
  function byHand(sh,t){
    let b=sh.querySelector("#acT");
    if(!b){b=document.createElement("textarea");b.id="acT";b.readOnly=true;b.rows=5;b.setAttribute("aria-label","Firestore rules");b.style.cssText="flex:none;height:120px;width:100%;font:13px/1.4 monospace";sh.querySelector("#acR").parentNode.after(b)}
    b.value=t;b.focus();b.select();b.setSelectionRange(0,t.length);let ok=false;try{ok=document.execCommand("copy")}catch(e){}
    M.toast(ok?"Rules copied":"Everything in the box is selected. Tap Copy on your phone.",ok?{ok:true}:undefined);
  }
  async function run(){
    show(null,run.again);run.again=true;
    const[app,last,doc]=await Promise.all([ask(fs.doc("app/settings")),ask(fs.doc("users/"+u.uid+"/"+NEWEST)),mail?ask(fs.collection("admins").doc(mail)):"no"]);
    if(!document.getElementById("modal").firstChild)return;   // closed meanwhile
    const rules=["refused","offline"].find(x=>x===app||x===last)||app;
    show({verified:!!u.emailVerified,rules,doc},true);
  }
  run();
};
});
