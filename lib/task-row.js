/* What the two places with tasks share (your own, lib/tasks-ui.js, and a live room's, lib/room-tasks.js): how a task looks in
   a list, its round tick, and a few pieces of its sheets. Loaded with whichever of them is opened */
window.MoTaTaskRow=function(M){
  "use strict";
  const T=window.MoTaTasks,{esc,escT,shortD,today,tk}=M;
  if(!document.getElementById("taskCss")){const s=document.createElement("style");s.id="taskCss";s.textContent=`
.tkl{display:flex;flex-direction:column}
.tkr{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:0 7px;align-items:center;min-height:62px;margin-left:-9px;position:relative}
.tkr+.tkr::before{content:"";position:absolute;top:0;left:51px;right:0;height:1px;background:var(--line)}
.tkc{display:grid;place-items:center;width:44px;height:52px;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.tkc i{display:grid;place-items:center;width:27px;height:27px;border-radius:50%;box-shadow:inset 0 0 0 1.700px color-mix(in srgb,var(--ink) 42%,transparent);transition:box-shadow .2s,scale .2s cubic-bezier(.3,1.500,.5,1)}
.tkc svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2.500;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:24;stroke-dashoffset:24;transition:stroke-dashoffset .24s .05s}
.tkc.half i{box-shadow:inset 0 0 0 1.700px var(--ink),inset 0 0 0 5px var(--paper),inset 0 0 0 20px color-mix(in srgb,var(--ink) 55%,transparent)}
.tkc[aria-pressed=true] i{color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:var(--ivory)}.tkc[aria-pressed=true] svg{stroke-dashoffset:0}
.tkc:active i{scale:.9}.tkc:disabled{cursor:default;opacity:.45}.tkc:focus-visible{outline:none}.tkc:focus-visible i{outline:2px solid var(--blue);outline-offset:3px}
.tkm{display:block;min-width:0;padding:10px 0;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer}.tkm:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:8px}
.tkm .t{display:block;font-size:17px;font-weight:520;line-height:1.27;overflow-wrap:anywhere}.tkm .s{display:block;margin-top:2px;font-size:14.5px;line-height:1.35;color:color-mix(in srgb,var(--muted) 62%,var(--ink));overflow-wrap:anywhere}
.tkm .s .warn{color:var(--warn)}.tkm .st{display:inline-block;width:15px;height:15px;margin:0 6px 0 0;vertical-align:-1.500px;fill:var(--warn);stroke:none}
.tkr>.num{font-size:16px;padding-left:5px}.tkr.done .tkm .t{color:var(--muted);text-decoration:line-through;text-decoration-thickness:1px}.tkr.done>.num{opacity:.6}
@media(prefers-reduced-motion:reduce){.tkc i,.tkc svg{transition:none}}
.tkrows{display:flex;flex-direction:column}.tkrows>div{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:10px 0;border-top:1px solid var(--line)}.tkrows>div:first-child{border-top:0}
.tkrows small{flex:none;font-size:15px;color:var(--muted)}.tkrows span{min-width:0;text-align:right;overflow-wrap:anywhere;white-space:pre-line}
.tkdt{grid-template-columns:minmax(0,1.160fr) minmax(0,1fr)}.tkdt input{padding-inline:13px 10px}
.tkacts{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px}.tkacts .btn{min-width:0;padding-inline:10px}
.tklinks{display:flex;flex-wrap:wrap;gap:2px 20px;justify-content:center}.tklinks .link{display:inline-flex;align-items:center;min-height:44px;text-decoration:none}`;document.head.appendChild(s)}
  const tick='<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></i>',star='<svg class="st" viewBox="0 0 24 24" role="img" aria-label="Important"><path d="M12 3l2.700 5.800 6.300.700-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.700z"/></svg>';
  const EV={day:"every day",week:"every week",month:"every month"};
  /* how it stands, under its name. group: the heading it's under, so the day isn't said twice */
  function sub(t,o){
    const d=today(),done=t.state==="done",late=!done&&t.date&&t.date<d,days=late?Math.round((Date.parse(d+"T00:00:00Z")-Date.parse(t.date+"T00:00:00Z"))/864e5):0,day=late&&days<31?days===1?"1 day late":days+" days late":done?(t.doneOn?"done "+T.dayText(t.doneOn,d).replace(/^(Today|Yesterday)$/,x=>x.toLowerCase()):"done"):["today","tomorrow"].includes(o.group)?"":T.dayText(t.date,d);
    return[day?`<span${late?' class="warn"':""}>${day}</span>`:"",done?"":T.clock(t.time),t.state==="doing"?"in progress":"",t.every?EV[t.every]:"",o.who||"",o.of?esc(o.of):"",(t.steps||[]).length?T.stepsDone(t)+" of "+t.steps.length+" steps":""].filter(Boolean).join(", ");
  }
  /* o: {group, attr: what the tick and the name do (data-x="…" or data-room="…"), can: may this person tick it, who, of} */
  function row(t,o){
    const done=t.state==="done",s=sub(t,o);
    return `<div class="tkr${done?" done":""}"><button type="button" class="tkc${t.state==="doing"?" half":""}" ${o.attr("tick")} aria-pressed="${done}" aria-label="${done?"Not done":"Done"}: ${esc(t.name)}"${o.can?"":" disabled"}>${tick}</button>
      <button type="button" class="tkm" ${o.attr("open")}><span class="t">${t.star?star:""}${esc(t.name)}</span>${s?`<span class="s">${s}</span>`:""}</button>${t.cost?`<span class="num">${tk(t.cost)}</span>`:""}</div>`;
  }
  const rows=l=>`<div class="tkrows">${l.filter(Boolean).map(([k,v])=>`<div><small>${k}</small><span>${v}</span></div>`).join("")}</div>`;
  // the day and the time in a form, with the two days that are picked most
  const dayField=(date,time)=>{const t=today(),c=(v,l)=>`<button type="button" class="chip sel" data-tkd="${v}" aria-pressed="${date===v}">${l}</button>`;
    return `<div class="grid2 keep tkdt"><div class="field"><label for="f-date">Day</label><input type="date" id="f-date" name="date" value="${esc(date)}"></div><div class="field"><label for="f-time">Time</label><input type="time" id="f-time" name="time" value="${esc(time||"")}"></div></div>
      <div class="qchips" role="group" aria-label="Day" style="margin-top:-6px">${c(t,"Today")}${c(T.add(t,1),"Tomorrow")}${c("","No date")}</div>`};
  const bindDay=sh=>{const d=sh.querySelector("#f-date"),paint=()=>sh.querySelectorAll("[data-tkd]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tkd===d.value)));
    d.addEventListener("input",paint);sh.addEventListener("click",e=>{const b=e.target.closest("[data-tkd]");if(b){d.value=b.dataset.tkd;d.dispatchEvent(new Event("input"))}})};
  // the tick fills before the list moves, so what was tapped is seen to be done
  const press=(el,fn)=>{if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}if(el&&el.classList.contains("tkc")){el.setAttribute("aria-pressed","true");setTimeout(fn,M.motionOff&&M.motionOff()?0:330)}else fn()};
  return{T,row,rows,dayField,bindDay,press,EV};
};
