/* MoTa Online business: the screens. index.html loads this after lib/shop.js when Online business is on, and hands over what it
   works with (M). The counting is in lib/shop.js. */
window.MoTaShopUI=function(M){
  "use strict";
  const S=window.MoTaShop,{esc,escA,escT,tk2,today,st,store,toast,showSheet,closeSheet,formHead,plural}=M;
  const{get,set,amt,num,strip,day,ago,rows,picks,picked}=window.MoTaExtraUI(M),E=()=>M.entries(),find=id=>E().find(e=>e.id===id&&(e.type==="sale"||e.type==="shopcost"));
  const p=v=>Math.round((+v||0)*100),MON="January February March April May June July August September October November December".split(" ");
  const since=d=>Math.max(0,Math.round((Date.parse(today()+"T00:00:00Z")-Date.parse(d+"T00:00:00Z"))/864e5)),afterKey=n=>"mota-courier-"+n.toLowerCase(),after=n=>{const v=get(afterKey(n));return v===""?S.LATE:Math.max(0,+v||0)};
  const arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d<0?"M14.5 5l-7 7 7 7":"M9.5 5l7 7-7 7"}"/></svg>`,tick='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  let mode="day",at="";   // what the top card shows: today, or a month

  const style=document.createElement("style");style.id="shopCss";style.textContent=`
.shper{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:-6px 0 -6px}.shper .seg{flex:0 1 230px}.shper .seg button{padding:8px 14px}
.shnav{display:flex;margin-right:-10px}.shnav button{display:grid;place-items:center;width:44px;height:44px;border:0;background:none;color:var(--ink);cursor:pointer}.shnav button:disabled{opacity:.25;cursor:default}
.shnav svg,.shgo svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}.shnav button:focus-visible{outline:2px solid var(--blue);outline-offset:-4px}
.shcard .shn2{align-self:end;text-align:right;font-size:15.5px;line-height:1.35;color:rgba(248,246,236,.9)}
.shacts{display:flex;gap:10px;margin:-8px 0 0}.shacts .btn{flex:1}
.shrow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 12px;align-items:center;min-height:68px;padding:8px 0;border-top:1px solid var(--line)}.shrow:first-child{border-top:0}
.shrow .sb{display:block;min-width:0;min-height:48px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.shrow .sb:focus-visible{outline:2px solid var(--blue);outline-offset:3px;border-radius:8px}
.shrow .t{display:block;font-size:17px;font-weight:520;line-height:1.28;overflow-wrap:anywhere}.shrow small{display:block;margin-top:2px;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.shrow small .warn{color:var(--warn)}
.shgo{display:inline-flex;align-items:center;gap:7px;min-height:44px;white-space:nowrap}
.shbig{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.shbig h2{font-size:18px;font-weight:520;color:var(--ink);letter-spacing:-.01em}.shbig b{font-size:29px;font-weight:380;letter-spacing:-.03em}
.sh2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px 12px}.sh2 input{min-width:0;width:100%}
.shpay{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:0 12px;align-items:center;min-height:64px;padding:8px 0;border-top:1px solid var(--line);font-size:17px;line-height:1.3}.shpay:first-child{border-top:0}.shpay span{overflow-wrap:anywhere}.shpay b{font-weight:520}
.shteam{display:flex;flex-direction:column;gap:10px}.shteam>div{display:grid;grid-template-columns:minmax(0,1fr) 88px 44px;gap:8px;align-items:center}.shteam input{min-width:0;width:100%}.shteam .icon-btn{width:44px;height:44px}
.shpc{position:relative}.shpc input{padding-right:32px;text-align:right}.shpc::after{content:"%";position:absolute;right:13px;top:50%;translate:0 -50%;color:var(--muted);pointer-events:none}
.shprof{display:flex;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:14px;background:color-mix(in srgb,var(--ink) 7%,transparent)}.shprof b{font-weight:560}`;
  document.head.appendChild(style);

  /* ---------- saving ---------- */
  async function write(sets,dels){
    while(store.col&&store.fs&&sets.length>400){const b=store.fs.batch();sets.slice(0,400).forEach(([id,d])=>b.set(store.col.doc(id),d));await store.sent(b.commit());sets=sets.slice(400)}   // a batch takes 500
    if(store.col&&store.fs){const b=store.fs.batch();sets.forEach(([id,d])=>b.set(store.col.doc(id),d));(dels||[]).forEach(id=>b.delete(store.col.doc(id)));return store.sent(b.commit())}
    for(const[id,d]of sets)await store.put(id,d);for(const id of dels||[])await store.del(id);
  }
  // save, close, say what happened, and offer to take it back
  async function change(sets,said,old,added){
    if(!await M.safe(()=>write(sets)))return false;closeSheet();
    toast(said,{ok:true,label:"Undo",run:async()=>{if(await M.safe(()=>write(old.map(s=>[s.id,strip(s)]),added)))toast("Restored")}});return true;
  }

  /* ---------- the page ---------- */
  const period=()=>{const t=today(),m=at||t.slice(0,7);return mode==="day"?{from:t,to:t,w:"today",m}:{from:m+"-01",to:m+"-31",w:"in "+MON[+m.slice(5)-1]+(m.slice(0,4)===t.slice(0,4)?"":" "+m.slice(0,4)),m}};
  const addM=(m,n)=>{const d=new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+n,1));return d.toISOString().slice(0,7)};
  const where=s=>!s.via?s.ship?"by hand":"":s.state==="sent"?s.via+", on the way":s.state==="back"?s.via+", came back":s.paidOut?s.via+" paid you":s.via+", delivered";
  function saleRow(s){
    const o=S.owesP(s),P=S.profitP(s),sub=[s.party?esc(s.party):"",esc(where(s)),o?`<span class="warn">${amt(o)} not paid</span>`:"",`${amt(Math.abs(P))} ${P<0?"loss":"profit"}`].filter(Boolean).join(", ");
    return `<div class="shrow"><button type="button" class="sb" data-x="shop:open:${esc(s.id)}"><span class="t">${esc(s.name)}</span><small>${mode==="day"?"":day(s.date)+", "}${sub}</small></button><span class="num${s.state==="back"?" muted":""}">${s.state==="back"?`<s>${tk2(+s.amount)}</s>`:tk2(+s.amount)}</span></div>`;
  }
  const CATN=c=>({Courier:"Courier charge",Start:"Money it had"}[c]||(S.CATS.find(x=>x[0]===c)||["","Cost"])[1]);
  const who=l=>l.length>2?l.slice(0,-1).join(", ")+" and "+l[l.length-1]:l.join(" and ");
  const costRow=c=>`<div class="shrow"><button type="button" class="sb" data-x="shop:open:${esc(c.id)}"><span class="t">${escT(c.desc||CATN(c.cat))}</span><small>${mode==="day"?"":day(c.date)+", "}${c.desc?CATN(c.cat):"Cost"}${c.paidBy?", "+esc(who(S.payers(c).map(x=>x.name)))+" paid":""}</small></button><span class="num">${c.cat==="Start"?"+":"−"}${tk2(+c.amount)}</span></div>`;
  function courierRow(c){
    const when=c.late>0?`<span class="warn">${plural(c.late,"day","days")} late</span>`:c.P>0?"delivered "+ago(c.old):"";
    return `<div class="shrow"><button type="button" class="sb" data-x="shop:pay:${encodeURIComponent(c.name)}"><span class="t">${esc(c.name)}</span><small>${[plural(c.list.length,"parcel","parcels"),when].filter(Boolean).join(", ")}</small></button><span class="num">${amt(c.P)}</span></div>`;
  }
  const wayRow=s=>`<div class="shrow"><button type="button" class="sb" data-x="shop:open:${esc(s.id)}"><span class="t">${esc(s.name)}</span><small>${[s.party?esc(s.party):"",esc(s.via),"sent "+ago(since(s.date))].filter(Boolean).join(", ")}</small></button>${st.readOnly?num(p(s.amount)):`<button type="button" class="btn ghost shgo" data-x="shop:done:${esc(s.id)}" aria-label="Delivered: ${esc(s.name)}">${tick}Delivered</button>`}</div>`;
  const sec=(h,tot,body,id)=>`<section class="psec"${id?` id="${id}"`:""}><div class="shbig"><h2>${h}</h2>${tot===null?"":`<span class="num">${tot}</span>`}</div><div>${body}</div></section>`;
  function page(){
    const l=E(),all=S.sales(l),ks=S.costs(l),ro=st.readOnly;
    if(!all.length&&!ks.length&&!S.team(l))return `${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Online business</h1>${M.infoBtn("shop")}</div></div>${M.emptyBox("No sales yet","Write each sale with its buying and delivery cost, and MoTa shows the real profit. Business money stays apart from your own.",ro?"":`<div class="row" style="justify-content:center;flex-wrap:wrap"><button class="btn" data-x="shop:new:">Add a sale</button><button class="btn ghost" data-x="shop:cost:">Add a cost</button></div>`)}`;
    const w=period(),t=S.totals(l,w.from,w.to),m=S.money(l),cs=S.couriers(l,today(),after),ow=S.owing(l),wy=S.way(l),loss=t.profitP<0,a=amt(Math.abs(t.profitP)),now=today().slice(0,7),first=[...all,...ks].map(e=>(e.date||now).slice(0,7)).sort()[0];
    const line=(n,P,plus)=>P?[n,`<span class="num">${plus?"":"−"}${amt(P)}</span>`]:null,sum=x=>x.reduce((u,y)=>u+y.P,0),inP=e=>e.date>=w.from&&e.date<=w.to;
    const list=[...all.filter(inP).map(s=>[s,saleRow]),...ks.filter(inP).map(c=>[c,costRow])].sort((x,y)=>y[0].date.localeCompare(x[0].date)||(y[0].createdAt||0)-(x[0].createdAt||0)).slice(0,80);
    return `${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Online business</h1>${M.infoBtn("shop")}</div></div>
      <div class="shper"><div class="seg" role="group" aria-label="Which days"><button type="button" data-x="shop:mode:day" aria-pressed="${mode==="day"}">Today</button><button type="button" data-x="shop:mode:month" aria-pressed="${mode==="month"}">${mode==="month"?MON[+w.m.slice(5)-1]:"Month"}</button></div>
        ${mode==="month"?`<div class="shnav"><button type="button" data-x="shop:month:${addM(w.m,-1)}" aria-label="Earlier month"${w.m>first?"":" disabled"}>${arrow(-1)}</button><button type="button" data-x="shop:month:${addM(w.m,1)}" aria-label="Later month"${w.m<now?"":" disabled"}>${arrow(1)}</button></div>`:""}</div>
      <div class="pcard big shcard"><div class="pw">${loss?"Loss":"Profit"} ${w.w}</div><b class="num" style="--fs:${M.figSize(a,40,205)}px">${a}</b><span class="shn2">${plural(t.n,"sale","sales")}${t.back?`<br>${t.back} came back`:""}</span></div>
      ${t.soldP||t.costP||t.shipP||t.adsP||t.packP||t.otherP?`<section class="psec">${rows([line("Sales",t.soldP,true),line("Buying cost",t.costP),line("Delivery",t.shipP),line("Facebook ads",t.adsP),line("Packing",t.packP),line("Other",t.otherP)])}${t.wayP>0?`<p class="phelp" style="margin:0">${num(t.wayP)} of the profit is still on the way.</p>`:""}</section>`:""}
      ${ro?"":`<div class="shacts"><button type="button" class="btn" data-x="shop:new:">New sale</button><button type="button" class="btn ghost" data-x="shop:cost:">Add a cost</button></div>`}
      ${cs.length?sec("Courier money",amt(sum(cs)),cs.map(courierRow).join(""),"shCourier"):""}
      ${wy.length?sec("On the way",null,wy.map(wayRow).join(""),"shWay"):""}
      ${ow.length?sec("Customers who owe",amt(sum(ow)),ow.map(o=>`<div class="shrow"><button type="button" class="sb" data-x="shop:who:${esc(o.list[0].id)}"><span class="t">${esc(o.name||"No name")}</span><small>${o.list.length===1?esc(o.list[0].name):plural(o.list.length,"sale","sales")+", oldest"}${o.list.length===1?", ":" "}${ago(since(o.list[0].date))}</small></button>${num(o.P)}</div>`).join(""),"shOwe"):""}
      <section class="psec" id="shMoney"><div class="shbig"><h2>Business money</h2><b class="num${m.leftP<0?" neg":""}">${amt(m.leftP)}</b></div>
        <p class="phelp" style="margin:0">${m.tookP?`You took ${num(m.tookP)} so far. `:""}It isn't in your own totals.</p>
        ${ro?"":`<div class="shacts" style="margin:6px 0 0"><button type="button" class="btn ghost" data-x="shop:took:">Owner took</button><button type="button" class="btn ghost" data-x="shop:put:">Put money in</button></div>${ks.some(c=>c.cat==="Start")?"":`<button type="button" class="link" style="align-self:flex-start;min-height:44px" data-x="shop:start:">It had money before</button>`}`}</section>
      ${teamSec(l,ro)}
      ${list.length?sec(mode==="day"?"Today":MON[+w.m.slice(5)-1],null,list.map(([e,f])=>f(e)).join("")):""}`;
  }
  /* ---------- partners: who paid what from their own pocket, their share by percent, and who gives whom how much ---------- */
  const pc=x=>Math.round(x*10)/10+"%";
  function teamSec(l,ro){
    const T=S.partners(l);
    if(!T)return ro?"":`<section class="psec" id="shTeam"><div class="shbig"><h2>Partners</h2></div><p class="phelp" style="margin:0">Doing it with someone? Write each partner's percent and who paid each cost. MoTa shows who gets how much from whom.</p><div class="shacts" style="margin:6px 0 0"><button type="button" class="btn ghost" data-x="shop:team:">Add partners</button></div></section>`;
    const state=r=>Math.abs(r.balP)<1?`<span class="muted">Even</span>`:`<span class="num ${r.balP>0?"pos":"neg"}">${r.balP>0?"+":"−"}${amt(Math.abs(r.balP))}</span>`;
    return `<section class="psec" id="shTeam"><div class="shbig"><h2>Partners</h2>${ro?"":`<button type="button" class="link" data-x="shop:team:" style="min-height:44px">Edit</button>`}</div>
      <div>${T.due.map((d,i)=>`<div class="shpay"><span><b>${esc(d.from)}</b> gives <b>${esc(d.to)}</b></span>${num(d.amountP)}${ro?"<span></span>":`<button type="button" class="btn ghost shgo" data-x="shop:settle:${i}" aria-label="Given: ${esc(d.from)} to ${esc(d.to)}">${tick}Given</button>`}</div>`).join("")||`<p class="phelp" style="margin:0">${T.totalP?"Everyone is even.":"No partner has paid a cost yet. When you add one, tap who paid it."}</p>`}</div>
      <div>${T.rows.map((r,i)=>`<div class="shrow"><button type="button" class="sb" data-x="shop:partner:${i}"><span class="t">${esc(r.name)}</span><small>${r.member?pc(r.pct)+", ":""}paid ${amt(r.paidP)}</small></button>${state(r)}</div>`).join("")}</div></section>`;
  }
  function openPartner(i){
    const T=S.partners(E()),r=T&&T.rows[i];if(!r)return;const ro=st.readOnly,me=x=>String(x).trim().toLowerCase()===r.name.toLowerCase(),even=Math.abs(r.balP)<1;
    const paid=T.items.map(c=>[c,S.payers(c).filter(x=>me(x.name)).reduce((t,x)=>t+x.P,0)]).filter(x=>x[1]>0).sort((a,b)=>b[0].date.localeCompare(a[0].date));
    showSheet(`${formHead(esc(r.name),"shop")}<div><p class="muted" style="margin:0">${even?"Everything is even":r.balP>0?"Gets back":"Has to give"}</p>${even?"":`<b class="num xbig ${r.balP>0?"pos":"neg"}">${amt(Math.abs(r.balP))}</b>`}</div>
      ${rows([["All that partners paid",num(T.totalP)],[pc(r.pct)+" of it is "+esc(r.name)+"'s part",num(r.shareP)],[esc(r.name)+" paid",num(r.paidP)],
        ...T.team.payments.map((x,n)=>me(x.from)||me(x.to)?[(me(x.from)?"Gave "+esc(x.to):"Got from "+esc(x.from))+" "+day(x.date),`${num(p(x.amount))}${ro?"":`<button type="button" class="link" data-rm="${n}" aria-label="Remove this payment">Remove</button>`}`]:null)])}
      ${paid.length?`<div class="shbig"><h2>Paid for</h2></div><div>${paid.slice(0,60).map(([c,P])=>`<div class="shrow"><button type="button" class="sb" data-o="${esc(c.id)}"><span class="t">${escT(c.desc||CATN(c.cat))}</span><small>${day(c.date)}${P<p(c.amount)?", part of "+amt(p(c.amount)):""}</small></button>${num(P)}</div>`).join("")}</div>`:""}`,sh=>
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-rm],[data-o]");if(!b)return;if(b.dataset.o)return open(find(b.dataset.o));const t=T.team;change([[t.id,Object.assign(strip(t),{payments:t.payments.filter((_,n)=>n!==+b.dataset.rm)})]],"Removed",[t])}),{noFocus:true});
  }
  function formSettle(i){
    const T=S.partners(E()),d=T&&T.due[i];if(!d)return;
    sheet(esc(d.from)+" gives "+esc(d.to),`<div class="sh2">${moneyF("amount","Amount",d.amountP/100)}${dateF()}</div><div class="hint">Write less if only a part was given.</div>`,["Save"],null,f=>{
      const a=p(val(f.amount));if(!(a>0))return"Enter how much was given, like 500.";if(a>d.amountP)return"Only "+amt(d.amountP)+" is left to give.";if(!f.date)return"Pick the date.";
      const t=T.team;return change([[t.id,Object.assign(strip(t),{payments:t.payments.concat([{from:d.from,to:d.to,amount:a/100,date:f.date,createdAt:Date.now()}])})]],d.from+" gave "+d.to+" "+amt(a),[t])});
  }
  function formTeam(){
    const T=S.partners(E()),t=T&&T.team,me=(store.user&&store.user.displayName||"").trim().split(/\s+/)[0]||"";
    const row=(m,k)=>`<div data-tr="${k}"><input name="tn" maxlength="40" autocomplete="off" aria-label="Partner's name" placeholder="Name" value="${esc(m.name)}" data-was="${esc(m.was||"")}"><span class="shpc"><input name="tp" inputmode="decimal" autocomplete="off" aria-label="Percent" placeholder="rest" value="${m.pct==null?"":m.pct}"></span><button type="button" class="icon-btn" data-tx aria-label="Remove this partner">✕</button></div>`;
    const first=t?t.members.map(m=>Object.assign({was:m.name},m)):[{name:me,pct:50},{name:"",pct:50}];
    sheet(t?"Partners":"Add partners",`<p class="phelp" style="margin:0">Each partner's name and part of the costs. Leave a percent empty and that person takes the rest.</p>
      <div class="field shteam" id="shTm">${first.map(row).join("")}</div><button type="button" class="link" id="shAdd" style="align-self:flex-start;min-height:44px">Add another partner</button>
      <div class="hint" id="shTh" aria-live="polite"></div>${T&&T.totalP?`<div class="hint">New percentages count for the earlier costs too.</div>`:""}`,["Save",t?M.delBtnHtml("partners"):""],sh=>{
      const box=sh.querySelector("#shTm"),h=sh.querySelector("#shTh");sh.team=()=>[...box.children].map(d=>({name:d.querySelector("[name=tn]").value,pct:d.querySelector("[name=tp]").value,was:d.querySelector("[name=tn]").dataset.was}));
      const paint=()=>{const l=sh.team(),r=S.readTeam(l);h.textContent=l.every(x=>x.name.trim())&&l.length>1?r.error||r.text:"";h.classList.toggle("bad",!!r.error&&!!h.textContent);box.querySelectorAll("[data-tx]").forEach(b=>b.disabled=box.children.length<3)};
      sh.addEventListener("input",paint);sh.addEventListener("click",e=>{const x=e.target.closest("[data-tx],#shAdd");if(!x)return;if(x.id==="shAdd"){if(box.children.length>=20)return;box.insertAdjacentHTML("beforeend",row({name:"",pct:null},0));box.lastElementChild.querySelector("input").focus()}else x.closest("[data-tr]").remove();paint()});paint();
      const del=sh.querySelector("#delBtn");if(del)del.onclick=()=>{if(M.armed(del))M.deleteWithUndo([t],"Partners removed")};
    },(f,sh)=>{
      const l=sh.team(),r=S.readTeam(l);if(r.error)return r.error;
      if(!t)return M.safe(()=>write([[store.newId(),{type:"shopteam",createdAt:Date.now(),date:today(),members:r.members,payments:[]}]])).then(ok=>{if(ok){closeSheet();toast("Partners added. When you add a cost, tap who paid it",{ok:true})}});
      const names={};l.forEach(x=>{const n=x.name.replace(/\s+/g," ").trim();if(x.was&&n&&x.was!==n)names[x.was.trim().toLowerCase()]=n});
      const sets=Object.keys(names).length?S.renamed(E(),r.members,names):[[t.id,Object.assign(strip(t),{members:r.members})]];
      return change(sets,"Saved",sets.map(([id])=>E().find(e=>e.id===id)))});
  }
  function home(){
    const l=E();if(!S.sales(l).length)return"";const t=S.totals(l,today(),today()),cs=S.couriers(l,today(),after),P=cs.reduce((u,c)=>u+c.P,0),late=Math.max(0,...cs.map(c=>c.late));
    return `<section class="panel" id="shop"><div class="row spread"><h2>Online business</h2><button type="button" class="link" data-page="shop">All ›</button></div>
      <div class="xhome"><span><b class="num">${amt(Math.abs(t.profitP))}</b><small>${t.profitP<0?"loss":"profit"} today, ${plural(t.n,"sale","sales")}</small></span>${st.readOnly?"":`<button type="button" class="btn ghost" data-x="shop:new:">New sale</button>`}</div>
      ${P>0?`<p class="phelp" style="margin:8px 0 0">Couriers owe ${num(P)}${late?`, <span class="warn">${plural(late,"day","days")} late</span>`:""}</p>`:""}</section>`;
  }

  /* ---------- one sale ---------- */
  function openSale(s){
    if(!s)return;const ro=st.readOnly,o=S.owesP(s),P=S.profitP(s),c=S.courierP(s),reps=s.repayments||[];
    const btn=(k,l,g)=>`<button type="button" class="btn${g?" ghost":""}" data-c="${k}">${l}</button>`,rm=(k,i,l)=>ro?"":`<button type="button" class="link" data-c="${k}" data-i="${i}" aria-label="Remove: ${l}">Remove</button>`;
    const main=ro?"":s.via&&s.state==="sent"?btn("back","It came back",1)+btn("done","Delivered"):o?btn("remind","Send a reminder",1)+btn("got","Got it"):"";
    showSheet(`${formHead(esc(s.name))}<b class="num xbig">${tk2(+s.amount)}</b>
      ${rows([["Date",day(s.date)],s.party&&["Customer",esc(s.party)],["Delivery",s.via?esc(where(s))+(s.state!=="sent"&&!s.paidOut&&s.doneOn?" "+day(s.doneOn):""):"By hand"],["Buying cost",num(p(s.cost))],s.ship&&["Delivery cost",num(p(s.ship))],[P<0?"Loss":"Profit",`<b class="num ${P<0?"neg":"pos"}">${amt(Math.abs(P))}</b>`],
        ...reps.map((r,i)=>["Paid "+day(r.date),`<span class="num pos">+${tk2(+r.amount)}</span>${rm("rep",i,tk2(+r.amount)+" paid on "+day(r.date))}`]),o&&["Still owes",num(o)],c>0&&[esc(s.via)+" owes you",num(c)],s.paidOut&&[esc(s.via)+" paid you",day(s.paidOut)+rm("out",0,s.via+" paid you")]])}
      ${main?`<div class="row" style="gap:10px;flex-wrap:nowrap">${main.replace(/class="btn/g,'style="flex:1" class="btn')}</div>`:""}
      ${!ro&&s.via&&s.state==="done"&&!s.paidOut?`<div><button type="button" class="link" data-c="back">It came back after all</button></div>`:""}
      ${ro?"":`<div class="row spread sheet-acts">${M.delBtnHtml("sale")}<button type="button" class="btn ghost" data-c="edit">Edit</button></div>`}`,sh=>{
      const del=sh.querySelector("#delBtn");if(del)del.onclick=()=>{if(M.armed(del))M.deleteWithUndo([s],"Deleted")};
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;const a=b.dataset.c,put=(x,said)=>change([[s.id,Object.assign(strip(s),x)]],said,[s]);
        if(a==="edit")formSale(s);else if(a==="done")done(s);else if(a==="back")back(s);else if(a==="got")got([s]);else if(a==="remind")remind(s);
        else if(a==="rep")put({repayments:reps.filter((_,i)=>i!==+b.dataset.i)},"Removed");else if(a==="out"){const d=strip(s);delete d.paidOut;change([[s.id,d]],"Removed",[s])}})},{noFocus:true});
  }
  const done=s=>{const d=Object.assign(strip(s),{state:"done",doneOn:today()}),P=S.courierP(d);return change([[s.id,d]],P>0?s.via+" owes you "+amt(P):"Delivered",[s])};
  const back=s=>{const d=Object.assign(strip(s),{state:"back",doneOn:today()});delete d.paidOut;return change([[s.id,d]],"Came back. It isn't counted as a sale",[s])};
  const theirs=s=>S.owing(E()).find(o=>o.list.some(x=>x.id===s.id));
  function remind(s){const o=theirs(s);if(o)M.openMessage("Reminder for "+(o.name||"your customer"),S.remind(o,today()),[o.name,...o.list.map(x=>x.name)])}
  // a customer with more than one sale not paid: all of them, and one button for the money
  function openWho(s){
    const o=theirs(s);if(!o)return;if(o.list.length===1)return openSale(s);
    showSheet(`${formHead(esc(o.name||"No name"))}<b class="num xbig">${amt(o.P)}</b><div>${o.list.map(x=>`<div class="shrow"><button type="button" class="sb" data-o="${esc(x.id)}"><span class="t">${esc(x.name)}</span><small>${day(x.date)}</small></button>${num(S.owesP(x))}</div>`).join("")}</div>
      ${st.readOnly?"":`<div class="row sheet-acts" style="gap:10px;flex-wrap:nowrap"><button type="button" class="btn ghost" style="flex:1" data-c="remind">Send a reminder</button><button type="button" class="btn" style="flex:1" data-c="got">Got it</button></div>`}`,sh=>
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-c],[data-o]");if(!b)return;if(b.dataset.o)openSale(find(b.dataset.o));else if(b.dataset.c==="got")got(o.list,o.name);else remind(s)}),{noFocus:true});
  }
  const sheet=(title,body,go,bind,submit)=>showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(title,"shop")}${body}<div class="err" id="ferr"></div><div class="row spread">${go[1]||"<span></span>"}<button class="btn" type="submit" id="shGo">${go[0]}</button></div></form>`,sh=>{
    const err=sh.querySelector("#ferr");if(bind)bind(sh);sh.querySelector("#frm").onsubmit=async e=>{e.preventDefault();err.textContent="";const m=await submit(Object.fromEntries(new FormData(e.target)),sh);if(typeof m==="string")err.textContent=m}});
  const dateF=(v,l)=>`<div class="field"><label for="f-date">${l||"Date"}</label><input type="date" id="f-date" name="date" value="${esc(v||today())}"></div>`;
  const moneyF=(id,l,v,ph)=>`<div class="field"><label for="f-${id}">${l}</label><input id="f-${id}" name="${id}" inputmode="decimal" autocomplete="off" value="${v===undefined||v===null||v===""?"":esc(String(v))}" placeholder="${ph||"0"}"></div>`;
  const val=x=>String(x||"").trim()===""?0:M.parseAmt(x);
  function got(list,name){
    const P=list.reduce((t,s)=>t+S.owesP(s),0);
    sheet("Money received",`<p class="muted" style="margin:0">${esc(name||list[0].party||list[0].name)}</p><div class="sh2">${moneyF("amount","Amount",P/100)}${dateF()}</div><div class="hint">Write less if only a part came. It goes into the business's money.</div>`,["Save"],null,f=>{
      const a=p(val(f.amount));if(!(a>0))return"Enter how much came, like 500.";if(a>P)return"Only "+amt(P)+" is still to come.";if(!f.date)return"Pick the date.";
      return change(S.receive(list,a,f.date,Date.now()).map(x=>x),amt(a)+" received",list)});
  }

  /* ---------- the courier paid ---------- */
  function openPay(name){
    const c=S.couriers(E(),today(),after).find(x=>x.name===name);if(!c)return;const ro=st.readOnly,items=c.list.map(s=>({id:s.id,t:s.name,s:[s.party,s.state==="back"?"came back":"delivered "+ago(since(s.doneOn||s.date))].filter(Boolean).join(", "),P:S.courierP(s)}));
    if(ro)return showSheet(formHead(esc(name))+rows(items.map(x=>[escT(x.t),num(x.P)])),null,{noFocus:true});
    sheet("Money from "+esc(name),`${picks(items,"Which parcels were paid")}
      <div class="sh2">${moneyF("amount",esc(name)+" sent",Math.max(0,c.P)/100)}${dateF()}</div><div class="hint" id="shLess" aria-live="polite"></div>
      <div class="field"><label for="f-after">${esc(name)} usually pays within (days)</label><input id="f-after" name="after" type="number" min="0" max="60" inputmode="numeric" value="${after(name)}"></div>`,["Received"],sh=>{
      const a=sh.querySelector("#f-amount"),less=sh.querySelector("#shLess");let own=false;
      const list=()=>{const l=picked(sh);return c.list.filter(s=>l.includes(s.id))},want=()=>list().reduce((t,s)=>t+S.courierP(s),0);
      const paint=()=>{if(!own)a.value=Math.max(0,want())/100;const d=want()-p(val(a.value));less.textContent=want()<0?"These parcels only cost you: "+amt(-want())+" to "+name+".":d>0?amt(d)+" less than expected. It's saved as "+name+"'s charge.":""};
      a.oninput=()=>{own=a.value.trim()!=="";paint()};sh.querySelectorAll(".xpick input").forEach(i=>i.onchange=paint);paint();
      sh.querySelector("#f-after").onchange=e=>set(afterKey(name),String(Math.max(0,Math.min(60,Math.round(+e.target.value)||0))));
    },(f,sh)=>{
      const l=picked(sh),list=c.list.filter(s=>l.includes(s.id)),want=list.reduce((t,s)=>t+S.courierP(s),0),a=want<0?want:p(val(f.amount));if(!list.length)return"Tick the parcels it paid for.";if(isNaN(a))return"Enter how much it sent.";if(!f.date)return"Pick the date.";
      const r=S.payout(list,a,f.date,Date.now());if(r.error)return"That's more than these parcels bring ("+amt(want)+"). If its charge was lower, change the delivery cost of a parcel first.";
      const id=r.cost?store.newId():"";return change([...r.sets,...(r.cost?[[id,r.cost]]:[])],want<0?"Saved":amt(a)+" received from "+name,list,r.cost?[id]:[])});
  }

  /* ---------- the forms ---------- */
  // pre: what the agent understood, filled in on a new one. It's saved only with the Save button
  function formSale(s,pre){
    const ed=!!s,v=s||pre||{},vias=S.viaOf(E()),chip=(k,l,on,at)=>`<button type="button" class="chip sel" data-${at}="${esc(k)}" aria-pressed="${on}">${escA(l)}</button>`,us=ed?[]:S.usual(E());
    let via=ed?v.via||"":get("mota-shop-via"),other=false,paid="";if(via&&!vias.includes(via))via="";
    sheet(ed?"Edit sale":"New sale",`${us.length?`<div class="qchips" role="group" aria-label="Sold before">${us.map((x,i)=>`<button type="button" class="chip" data-us="${i}">${esc(x.name.length>24?x.name.slice(0,23)+"…":x.name)}</button>`).join("")}</div>`:""}
      <div class="field"><label for="f-name">What you sold</label><input id="f-name" name="name" maxlength="100" autocomplete="off" value="${esc(v.name||"")}" placeholder="e.g. Cotton saree"></div>
      <div class="sh2">${moneyF("amount","Customer pays",v.amount,"e.g. 1500")}${moneyF("cost","Buying cost",v.cost,"e.g. 900")}</div>
      <div class="field"><label id="viaL">Delivery</label><div class="qchips" role="group" aria-labelledby="viaL">${chip("","By hand",via==="","via")}${vias.map(k=>chip(k,k,via===k,"via")).join("")}<button type="button" class="chip sel" data-via="*" aria-pressed="false">Other</button></div><input id="f-via" name="via" maxlength="40" autocomplete="off" placeholder="Courier's name" aria-label="Courier's name" hidden></div>
      <div class="sh2">${moneyF("ship","Delivery cost",v.ship,"e.g. 70")}${dateF(v.date)}</div>
      <div class="field"><label for="f-party" id="partyL">Customer</label><input id="f-party" name="party" maxlength="60" autocomplete="off" value="${esc(v.party||"")}" placeholder="Name"></div>
      ${ed?"":`<div class="field"><label id="paidL">Paid</label><div class="qchips" role="group" aria-labelledby="paidL" id="paidC"></div><input id="f-adv" name="adv" inputmode="decimal" autocomplete="off" placeholder="How much is paid" aria-label="How much is paid" hidden></div>`}
      <div class="shprof" aria-live="polite"><span id="prL">Profit</span><b class="num" id="prV"></b></div>`,[ed?"Save changes":"Save",ed?"<span></span>":""],sh=>{
      const q=x=>sh.querySelector(x),pc=q("#paidC"),adv=q("#f-adv"),V=()=>other?q("#f-via").value.trim():via;
      const paint=()=>{const hand=!other&&!via;sh.querySelectorAll("[data-via]").forEach(b=>b.setAttribute("aria-pressed",String(other?b.dataset.via==="*":b.dataset.via===via)));q("#f-via").hidden=!other;
        if(pc){const L=hand?[["all","All of it"],["no","Nothing yet"],["part","A part"]]:[["no","Courier collects"],["all","All of it"],["part","A part"]];if(!paid)paid=L[0][0];pc.innerHTML=L.map(([k,l])=>chip(k,l,paid===k,"paid")).join("");adv.hidden=paid!=="part"}calc()};
      const calc=()=>{const a=val(q("#f-amount").value),c=val(q("#f-cost").value),h=val(q("#f-ship").value),P=p(a)-p(c)-p(h),ok=![a,c,h].some(isNaN)&&a>0;q("#prL").textContent=ok&&P<0?"Loss":"Profit";q("#prV").textContent=ok?amt(Math.abs(P)):"";q("#prV").className="num "+(P<0?"neg":"pos")};
      sh.addEventListener("input",calc);let touched=false;
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-via],[data-paid],[data-us]");if(!b)return;
        if(b.dataset.via!==undefined){other=b.dataset.via==="*";if(!other)via=b.dataset.via;if(!touched)paid="";if(other)q("#f-via").focus()}
        else if(b.dataset.paid){paid=b.dataset.paid;touched=true;if(paid==="part")setTimeout(()=>adv.focus(),30)}
        else{const x=us[+b.dataset.us];q("#f-name").value=x.name;q("#f-amount").value=x.amount;q("#f-cost").value=x.cost||"";if(x.ship)q("#f-ship").value=x.ship;if(!touched){via=x.via||"";other=false;paid=""}}
        paint()});
      sh.via=V;sh.paid=()=>paid;paint();
    },(f,sh)=>{
      const name=f.name.trim(),a=val(f.amount),c=val(f.cost),h=val(f.ship),w=sh.via(),party=f.party.trim(),how=sh.paid();
      if(!name)return"Write what you sold.";if(!(a>0))return"Enter what the customer pays, like 1500.";if(isNaN(c)||c<0)return"Enter the buying cost, like 900, or leave it empty.";if(isNaN(h)||h<0)return"Enter the delivery cost, like 70, or leave it empty.";
      if(sh.querySelector("[data-via='*']").getAttribute("aria-pressed")==="true"&&!w)return"Write the courier's name.";if(!f.date)return"Pick a date.";
      const d=Object.assign(ed?strip(s):{createdAt:Date.now(),repayments:[]},{type:"sale",name,party,amount:a,cost:c,ship:h,via:w,date:f.date});
      if(!ed||!!v.via!==!!w){d.state=w?"sent":"done";if(w){delete d.doneOn}else d.doneOn=f.date;delete d.paidOut}
      if(!ed){const x=how==="all"?a:how==="part"?val(f.adv):0;if(how==="part"&&!(x>0))return"Enter how much is paid.";if(x>a)return"That's more than the customer pays.";if(!w&&x<a&&!party)return"Write who owes the rest.";if(x>0)d.repayments=[{date:f.date,amount:x,createdAt:Date.now()}]}
      else if(S.sales([d]).length&&(d.repayments||[]).reduce((t,r)=>t+p(r.amount),0)>p(a))return"The customer already paid more than that.";
      set("mota-shop-via",w);return M.safe(async()=>{await write([[ed?s.id:store.newId(),d]])}).then(ok=>{if(ok){closeSheet();toast(ed?"Saved":"Added",{ok:true})}})});
  }
  function formCost(c,start,pre){
    const ed=!!c,v=c||pre||{};let cat=start?"Start":ed?c.cat:v.cat||get("mota-shop-cat","Ads");const fix=cat==="Start",T=S.team(E()),own=S.others(E()).slice(0,6),was=ed&&c.paidBy?S.payers(c):[],crew=fix?[]:[...new Map([...(T?T.members:[]),...was].map(m=>[m.name.toLowerCase(),m.name])).values()],cats=[...S.CATS.filter(x=>x[0]!=="Other"),...(ed&&cat==="Courier"?[["Courier","Courier charge"]]:[]),...own.map(n=>["Other",n,n]),["Other","Other",""]];
    sheet(fix?"Money it had before":ed?"Edit cost":"New cost",`${fix?`<p class="phelp" style="margin:0">What the business had, in hand or in its own bKash, before you wrote it here.</p>`:`<div class="field"><label id="kcL">What for</label><div class="qchips" role="group" aria-labelledby="kcL">${cats.map(([k,l,n])=>`<button type="button" class="chip sel" data-kc="${k}"${n==null?"":` data-kn="${esc(n)}"`} aria-pressed="false">${escA(l)}</button>`).join("")}</div><div class="hint" id="kcH"></div></div>`}
      <div class="sh2">${moneyF("amount","Amount",v.amount,"e.g. 500")}${dateF(v.date)}</div>
      ${crew.length?`<div class="field"><label id="pbL">Paid by</label><div class="qchips" role="group" aria-labelledby="pbL"><button type="button" class="chip sel" data-pb="" aria-pressed="false">Business money</button>${crew.map(n=>`<button type="button" class="chip sel" data-pb="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join("")}</div><div class="sh2" id="pbA" hidden></div><div class="hint" id="pbH" aria-live="polite"></div></div>`:""}${fix?"":`<div class="field"><label for="f-desc" id="kcN">Note</label><input id="f-desc" name="desc" maxlength="200" autocomplete="off" value="${esc(v.desc||"")}" placeholder="e.g. Eid collection boost"></div>`}`,[ed?"Save changes":"Save",ed?M.delBtnHtml("cost"):""],sh=>{
      const say=sh.querySelector("#f-desc"),low=x=>x.trim().toLowerCase();
      // Other: the note is what it was for, in their own words, and it's a button of its own the next time
      const paint=()=>{const w=say?low(say.value):"",mine=cat==="Other"&&own.find(n=>low(n)===w)||"";sh.querySelectorAll("[data-kc]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.kc===cat&&(b.dataset.kn==null||b.dataset.kn===mine))));
        if(say){sh.querySelector("#kcN").textContent=cat==="Other"?"What was it for":"Note";say.placeholder=cat==="Other"?"Write your own, e.g. Shop rent":"e.g. Eid collection boost"}
        const h=sh.querySelector("#kcH");if(h)h.textContent=cat==="Goods"?"It comes out of the business's money. It isn't taken from the profit, because each sale has its own buying cost.":""};paint();
      // who paid: the business, one partner, or several with a part each. A part left empty takes what's left
      const pay=new Map(was.map(x=>[crew.find(n=>low(n)===low(x.name))||x.name,was.length>1?String(x.P/100):""])),box=sh.querySelector("#pbA"),ph=sh.querySelector("#pbH");
      sh.paidBy=()=>pay.size===1?[...pay.keys()][0]:[...pay].map(([n,a])=>n+(a.trim()&&val(a)>0?" "+val(a):"")).join(", ");
      const say2=()=>{if(!ph)return;const a=val(sh.querySelector("#f-amount").value),r=window.MoTaProject.payersOf(sh.paidBy(),a>0?a:0,{strict:true});ph.classList.toggle("bad",pay.size>1&&a>0&&!r.ok);
        ph.textContent=!pay.size?"":pay.size===1?"From their own pocket. It's shared by everyone's percent.":!(a>0)?"Write the amount first.":r.ok?r.list.map(x=>x.name+" "+amt(x.P)).join(", ")+". Shared by everyone's percent.":r.msg};
      const crewPaint=()=>{if(!box)return;sh.querySelectorAll("[data-pb]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.pb?pay.has(b.dataset.pb):!pay.size)));box.hidden=pay.size<2;
        box.innerHTML=pay.size<2?"":[...pay].map(([n,a],i)=>`<div class="field"><label for="pb-${i}">${esc(n)}</label><input id="pb-${i}" data-pa="${esc(n)}" inputmode="decimal" autocomplete="off" value="${esc(a)}" placeholder="the rest"></div>`).join("");say2()};crewPaint();
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-pb]");if(!b)return;const n=b.dataset.pb;if(!n)pay.clear();else if(!pay.delete(n))pay.set(n,"");if(pay.size<2)for(const k of pay.keys())pay.set(k,"");crewPaint()});
      sh.addEventListener("input",e=>{if(e.target.dataset.pa)pay.set(e.target.dataset.pa,e.target.value);if(e.target.dataset.pa||e.target.id==="f-amount")say2()});
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-kc]");if(!b)return;const was=cat==="Other"&&own.some(n=>low(n)===low(say.value));cat=b.dataset.kc;if(b.dataset.kn)say.value=b.dataset.kn;else if(was)say.value="";paint();if(b.dataset.kn===""){say.focus();say.scrollIntoView({block:"nearest"})}});if(say)say.addEventListener("input",paint);
      const del=sh.querySelector("#delBtn");if(del)del.onclick=()=>{if(M.armed(del))M.deleteWithUndo([c],"Deleted")};
    },(f,sh)=>{const a=val(f.amount);if(!(a>0))return"Enter an amount above zero, like 500.";if(!f.date)return"Pick a date.";
      const by=crew.length?sh.paidBy():"",r=by?window.MoTaProject.payersOf(by,a,{strict:true}):null;if(r&&!r.ok)return r.msg;if(by.length>300)return"Too many people for one cost. Split it into two costs.";
      if(!fix)set("mota-shop-cat",cat);const d=Object.assign(ed?strip(c):{createdAt:Date.now()},{type:"shopcost",cat,amount:a,date:f.date,desc:(f.desc||"").trim()});if(by)d.paidBy=by;else delete d.paidBy;
      return M.safe(async()=>{await write([[ed?c.id:store.newId(),d]])}).then(ok=>{if(ok){closeSheet();toast(ed?"Saved":"Added",{ok:true})}})});
  }
  const open=e=>{if(e)e.type==="sale"?openSale(e):st.readOnly?null:formCost(e)};
  function act(a,v){
    if(a==="new")formSale(null);else if(a==="open")open(find(v));else if(a==="cost")formCost(null);else if(a==="start")formCost(null,true);
    else if(a==="done"){const s=find(v);if(s)done(s)}else if(a==="who"){const s=find(v);if(s)openWho(s)}else if(a==="pay")openPay(decodeURIComponent(v));else if(a==="team")formTeam();else if(a==="partner")openPartner(+v);else if(a==="settle")formSettle(+v);
    else if(a==="mode"){mode=v;if(v==="day")at="";M.render()}else if(a==="month"){at=v;M.render()}
    else if(a==="took"||a==="put")own(a);
  }
  const own=(a,pre)=>a==="took"?M.openForm("earning",null,Object.assign({title:"Owner took",desc:"From my business",party:"My business",keep:{shop:"took"}},pre)):M.openForm("macro",null,Object.assign({title:"Put money in",desc:"Put into my business",keep:{shop:"put"}},pre));
  return{page,home,act,open,after,own,add:pre=>formSale(null,pre),cost:pre=>formCost(null,false,pre),pay:openPay,addWord:()=>"New sale"};
};
