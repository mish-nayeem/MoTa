/* What the add-ons' screens share (Office claims and Online business): a list with line icons, a sheet's rows, and a list to
   tick with a total. Loaded with whichever of them is on. */
window.MoTaExtraUI=function(M){
  "use strict";
  const{esc,escT,shortD,today,tk2}=M;
  if(!document.getElementById("extraCss")){const s=document.createElement("style");s.id="extraCss";s.textContent=`
.xsub{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:-14px 0 -14px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}.xsub .link{min-height:44px;white-space:nowrap}
.xlist .item{grid-template-columns:auto minmax(0,1fr) auto}.xlist .mi{width:34px;height:34px;color:var(--mi,var(--ink))}.xlist .t{overflow-wrap:anywhere}
.xlist .got .mi,.xlist .got .amt{opacity:.62}
.xbig{font-size:34px;font-weight:370;letter-spacing:-.03em;line-height:1.1}
.xrows{display:flex;flex-direction:column}.xrows>div{display:flex;justify-content:space-between;align-items:center;gap:14px;min-height:46px;padding:6px 0;border-top:1px solid var(--line)}.xrows>div:first-child{border-top:0}
.xrows small{font-size:15px;color:var(--muted)}.xrows span{text-align:right;overflow-wrap:anywhere;min-width:0}.xrows .link{min-height:44px;margin-left:12px}
.xpick{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:1px 12px;align-items:center;min-height:62px;padding:9px 0;border-top:1px solid var(--line);cursor:pointer}.xpick:first-child{border-top:0}.xpick input{grid-row:1/3;width:22px;height:22px}
.xpick .t{overflow-wrap:anywhere;font-size:16.5px}.xpick small{grid-column:2;font-size:14px;color:var(--muted)}.xpick .num{grid-column:3;grid-row:1/3}
.xhome{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-top:4px}.xhome b{display:block;font-size:24px;font-weight:420;letter-spacing:-.02em;line-height:1.2}.xhome small{display:block;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}`;document.head.appendChild(s)}
  const get=(k,or)=>{try{return localStorage.getItem(k)||or||""}catch(e){return or||""}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
  const amt=P=>(P<0?"−":"")+tk2(Math.abs(P)/100);
  return{get,set,amt,num:P=>`<span class="num">${amt(P)}</span>`,strip:e=>{const d=Object.assign({},e);delete d.id;return d},
    day:d=>shortD(d)+(d&&d.slice(0,4)!==today().slice(0,4)?" "+d.slice(0,4):""),ago:n=>n<=0?"today":n===1?"yesterday":n+" days ago",
    rows:l=>`<div class="xrows">${l.filter(Boolean).map(([k,v])=>`<div><small>${k}</small><span>${v}</span></div>`).join("")}</div>`,
    // items: [{id, t, s, P}], all ticked to begin with; picked(sheet) gives the ids that still are
    picks:(items,label)=>`<div role="group" aria-label="${label}">${items.map(x=>`<label class="xpick"><input type="checkbox" value="${esc(x.id)}" checked><span class="t">${escT(x.t)}</span><small>${escT(x.s)}</small><span class="num">${amt(x.P)}</span></label>`).join("")}</div>`,
    picked:sh=>[...sh.querySelectorAll(".xpick input:checked")].map(i=>i.value)};
};
