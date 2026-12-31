/* MoTa Tuition: the screens. index.html loads this after lib/tuition.js when Tuition is on, and hands over what it works
   with (M). The counting is in lib/tuition.js. A student that's open is st.project, so back works as in a project. */
window.MoTaTuitionUI=function(M){
  "use strict";
  const T=window.MoTaTuition,SV=window.MoTaSplitView,{esc,tk,tk2,shortD,today,st,store,toast,showSheet,closeSheet,formHead,plural,ofType}=M;
  const num=P=>`<span class="num">${tk2(P/100)}</span>`,find=id=>M.entries().find(e=>e.id===id&&e.type==="student"),mName=m=>T.monthName(m,today());
  const tick='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',arrow=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d<0?"M14.5 5l-7 7 7 7":"M9.5 5l7 7-7 7"}"/></svg>`;
  let seen="",at="";   // the month that's shown on a student's page

  const style=document.createElement("style");style.id="tuitionCss";style.textContent=`
.tday{display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:0 13px;align-items:center;min-height:64px;padding:8px 0;border-top:1px solid var(--line)}.tday:first-child{border-top:0}
.tday .t{font-size:17px;font-weight:540;line-height:1.25;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.tday small{display:block;font-size:14.5px;color:color-mix(in srgb,var(--muted) 62%,var(--ink))}
.took{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 16px;border:0;border-radius:99px;font:inherit;font-size:15.5px;font-weight:540;color:var(--ink);background:color-mix(in srgb,var(--ink) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 20%,transparent);cursor:pointer}
.took svg,.tcal svg,.tnav svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.took[aria-pressed=true]{color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:var(--ivory)}
.tnav{display:flex;align-items:center;gap:2px;margin-right:-10px}.tnav button{display:grid;place-items:center;width:44px;height:44px;border:0;background:none;color:var(--ink);cursor:pointer}.tnav button:disabled{opacity:.25;cursor:default}
.tnav span{min-width:92px;text-align:center;font-size:16px}
.tcal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px 0;justify-items:center}
.tcal i{font-style:normal;font-size:13.500px;color:var(--muted);padding-bottom:2px}
.tcal button{position:relative;display:grid;place-items:center;width:42px;height:42px;padding:0;border:0;border-radius:50%;background:none;color:color-mix(in srgb,var(--ink) 58%,transparent);font:inherit;font-size:15.5px;cursor:pointer}
.tcal button.plan{color:var(--ink);box-shadow:inset 0 0 0 1.500px color-mix(in srgb,var(--ink) 34%,transparent)}
.tcal button.on{color:var(--metal-ink);font-weight:600;background:var(--brush),var(--metal);box-shadow:var(--ivory)}
.tcal button:disabled{cursor:default;opacity:.5}.tcal button.now::after{content:"";position:absolute;bottom:-5px;left:50%;width:5px;height:5px;margin-left:-2.500px;border-radius:50%;background:var(--ink)}
.tcal button:focus-visible,.took:focus-visible,.tnav button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.tsub{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:-16px 0 -18px}.tsub .link{min-height:40px}
.tfee .pw{padding-right:0}.wdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.wdays .chip{padding:0;min-height:42px;font-size:14px;text-align:center}
.lates{display:flex;flex-direction:column}.lates>div{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:10px;min-height:58px;border-top:1px solid var(--line)}.lates>div:first-child{border-top:0}
.lates .t{font-size:17px;font-weight:520}.lates small{display:block;font-size:14.5px;color:var(--warn)}
.tmsg{align-self:flex-start}
.pjc .pill.lt{color:#FFE3A8}`;
  document.head.appendChild(style);

  const daysOf=s=>T.daysText(s)||"No class days yet";
  const tookBtn=(s,d,on)=>`<button type="button" class="took" data-x="tuition:class:${esc(s.id)}|${d}" aria-pressed="${!!on}" aria-label="${on?"Taught":"Class taught"}: ${esc(s.name)}">${tick}${on?"Taught":"Class"}</button>`;
  const lateText=l=>l.length===1?mName(l[0].m)+" isn't paid":plural(l.length,"month isn't paid","months aren't paid");
  const todayRows=(x,small)=>x.today.map(r=>`<div class="tday">${M.steelCoin(r.s.name)}<div><div class="t">${esc(r.s.name)}</div><small>${r.now.taught} of ${r.now.plan} classes</small></div>${tookBtn(r.s,today(),r.day.took)}</div>`).join("");

  /* ---------- everyone ---------- */
  function card(r,i){
    const{s,now,late}=r,owes=late.length>0,big=owes?r.lateP:now.state==="paid"||now.state==="free"?now.gotP:now.leftP;
    const label=owes?lateText(late):now.state==="paid"?mName(now.m)+", paid":now.state==="free"?"No fee in "+mName(now.m):now.state==="part"?mName(now.m)+", still to come":mName(now.m)+" fee",amt=tk2(big/100);
    return `<button type="button" class="pjc" data-open="${esc(s.id)}" style="--cimg:${M.pjMetal(i)}"><span class="t">${esc(s.name)}</span><span class="s">${daysOf(s)}</span>
      <span class="pl"><span class="s">${label}</span><b class="num" style="--fs:${M.figSize(amt,33,142)}px">${amt}</b></span>
      <span class="pr"><span class="pf"><span class="num">${now.taught}</span> of <span class="num">${now.plan}</span><br>classes</span>${M.pjRing(SV.marks(now.taught,Math.max(1,now.plan),24))}</span></button>`;
  }
  function page(){
    if(st.project){const s=find(st.project);if(s)return one(s);st.project=null}
    const list=ofType("student"),x=T.summary(list,M.entries(),today()),tot=(w,l,P)=>`<div class="${w}"><small>${l}</small><b class="num">${tk2(P/100)}</b></div>`;
    if(!list.length)return `${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Tuition</h1>${M.infoBtn("tuition")}</div></div>${M.emptyBox("No students yet","Add a student with the monthly fee and class days. Tap once for each class; a fee you receive is added to your earnings.",st.readOnly?"":`<button class="btn" data-x="tuition:new:">Add a student</button>`)}`;
    return `${M.banner()}<div class="row spread pjh"><div class="hi"><h1>Tuition</h1>${M.infoBtn("tuition")}</div>${st.readOnly?"":`<button class="btn" data-x="tuition:new:">New</button>`}</div>
      <div class="pjsum">${tot("get","Received",x.gotP)}${tot("owe","Still to come",x.leftP+x.lateP)}</div>
      ${x.today.length&&!st.readOnly?`<section class="psec"><h2>Today</h2><div>${todayRows(x)}</div></section>`:""}
      ${x.open.length?`<div class="pjcards">${x.open.map(card).join("")}</div>`:""}
      ${x.over.length?`<section class="psec pjdone"><h2>Not teaching now</h2><div class="list">${x.over.map(r=>`<button type="button" class="item" data-open="${esc(r.s.id)}"><div class="main"><div class="t">${esc(r.s.name)}</div><div class="s">until ${shortD(r.s.till)} ${r.s.till.slice(0,4)}</div></div><div class="amt num">${tk2(+r.s.amount)}</div></button>`).join("")}</div></section>`:""}`;
  }

  /* ---------- one student ---------- */
  function one(s){
    const t=today(),now=T.monthOf(t),end=s.till&&s.till<t?T.monthOf(s.till):now,first=T.monthOf(s.date)||now;
    if(seen!==s.id){seen=s.id;at=end}
    const oldest=[first,...(s.classes||[]).slice(0,1).map(T.monthOf)].sort()[0];if(at>now)at=now;if(at<oldest)at=oldest;
    const x=T.month(s,at,M.entries(),t),l=T.late(s,M.entries(),t),others=l.filter(y=>y.m!==at),ro=st.readOnly,full=x.state==="paid",amt=tk2((full?x.gotP:x.leftP)/100);
    const nav=(d,on)=>`<button type="button" data-x="tuition:month:${T.addMonth(at,d)}" aria-label="${d<0?"Earlier":"Later"} month"${on?"":" disabled"}>${arrow(d)}</button>`;
    const pay=(m,big)=>ro?"":`<button type="button" class="btn ${big?"paidbtn":"ghost sm"}" data-x="tuition:pay:${esc(s.id)}|${m}">Got it</button>`;
    const fees=T.feesOf(s,M.entries()).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const fee=x.state===""?"":x.state==="free"?`<div class="tsub"><span class="muted">No fee in ${mName(at)}</span>${ro?"":`<button type="button" class="link" data-x="tuition:free:${esc(s.id)}|${at}">Count the fee again</button>`}</div>`
      :`<div class="pcard big tfee${full?" paid":""}"><div class="pw">${mName(at)} fee${x.state==="part"?`, ${num(x.gotP)} received`:""}</div><b class="num" style="--fs:${M.figSize(amt,36,full?170:190)}px">${amt}</b>${full?`<span class="pstamp">Paid<small>${x.paidOn?shortD(x.paidOn):""}</small></span>`:pay(at,true)}</div>
        ${ro||x.gotP?"":`<div class="tsub"><span></span><button type="button" class="link" data-x="tuition:free:${esc(s.id)}|${at}">No fee this month</button></div>`}`;
    const lead=new Date(at+"-01T00:00:00Z").getUTCDay(),gap=T.WEEK.indexOf(lead);
    return `<div class="pjtop"><button class="back" data-back aria-label="All students">${M.PJ_BACK}</button>${ro?"":`<button type="button" class="pjed" data-x="tuition:edit:${esc(s.id)}">Edit</button>`}</div>
      <div class="pjhead"><h1>${esc(s.name)}</h1><div class="pmeta">${s.till&&s.till<t?"Until "+shortD(s.till)+" "+s.till.slice(0,4):daysOf(s)}</div></div>
      ${fee}
      ${others.length?`<section class="psec"><h2>Not paid yet</h2><div class="lates">${others.map(y=>`<div><span><span class="t">${mName(y.m)}</span><small>${tk2(y.leftP/100)}${y.gotP?" left":""}</small></span>${pay(y.m)}</div>`).join("")}</div></section>`:""}
      ${l.length&&!ro?`<button type="button" class="btn ghost tmsg" data-x="tuition:remind:${esc(s.id)}">Send a reminder</button>`:""}
      <section class="psec"><div class="row spread"><h2>${plural(x.taught,"class","classes")}${x.plan?` <span class="note">of ${x.plan}</span>`:""}</h2><div class="tnav">${nav(-1,at>oldest)}<span>${mName(at)}</span>${nav(1,at<now)}</div></div>
        <div class="tcal" role="group" aria-label="Classes in ${mName(at)}">${T.WEEK.map(d=>`<i aria-hidden="true">${T.DAY[d].slice(0,2)}</i>`).join("")}${gap?`<i style="grid-column:span ${gap}"></i>`:""}${x.days.map(d=>`<button type="button" class="${[d.plan?"plan":"",d.took?"on":"",d.d===t?"now":""].filter(Boolean).join(" ")}" data-x="tuition:class:${esc(s.id)}|${d.d}" aria-pressed="${d.took}" aria-label="${d.n} ${mName(at)}${d.plan?", class day":""}"${d.later||ro?" disabled":""}>${d.n}</button>`).join("")}</div></section>
      ${fees.length?`<section class="psec"><h2>Fees received</h2><div class="list">${fees.slice(0,24).map(e=>`<button type="button" class="item" data-edit="${esc(e.id)}"><div class="main"><div class="t">${mName(e.forMonth)}</div><div class="s">${[shortD(e.date),e.accountId?esc(M.acctNameOr(e.accountId)):""].filter(Boolean).join(", ")}</div></div><div class="amt num pos">${tk2(+e.amount)}</div></button>`).join("")}</div></section>`:""}`;
  }

  /* ---------- Home: classes today and the month's fees, only while Tuition is on ---------- */
  function home(){
    const list=ofType("student");if(!list.length)return "";
    const x=T.summary(list,M.entries(),today()),late=x.rows.filter(r=>r.late.length);
    return `<section class="panel" id="tuition"><div class="row spread"><h2>Tuition</h2><button type="button" class="link" data-page="tuition">All ›</button></div>
      <p class="phelp"><span class="num">${tk(x.gotP/100)}</span> of <span class="num">${tk(x.feeP/100)}</span> received in ${mName(x.m)}${late.length?`. <span class="warn">${late.length===1?esc(late[0].s.name)+" is late":plural(late.length,"student is late","students are late")}</span>`:""}</p>
      ${x.today.length?`<div>${todayRows(x)}</div>`:`<p class="phelp muted">No class today</p>`}</section>`;
  }

  /* ---------- what the buttons do ---------- */
  const save=(s,x,said)=>M.safe(async()=>{const d=Object.assign({},s,x);delete d.id;for(const k in d)if(d[k]===undefined)delete d[k];await store.put(s.id,d)}).then(ok=>{if(ok&&said)toast(said,{ok:true});return ok});
  function pay(s,m){
    const x=T.month(s,m,M.entries(),today());
    M.openForm("earning",null,{title:"Fee received",amount:(x.leftP||x.feeP||Math.round(s.amount*100))/100,desc:"Tuition fee, "+mName(m),party:s.name,keep:{studentId:s.id,forMonth:m}});
  }
  function openStudent(s){
    let days=new Set(s?s.days||[]:[]);const t=today(),over=!!(s&&s.till&&s.till<=t);
    showSheet(`<form id="frm" novalidate style="display:flex;flex-direction:column;gap:14px">${formHead(s?"Edit student":"New student","tuition")}
      <div class="field"><label for="f-name">Name</label><input id="f-name" name="name" value="${esc(s?s.name:"")}" placeholder="e.g. Rafi, class 8" autocomplete="off" maxlength="60"></div>
      <div class="grid2"><div class="field"><label for="f-amount">Monthly fee</label><input id="f-amount" name="amount" inputmode="decimal" autocomplete="off" value="${s?esc(String(s.amount)):""}" placeholder="e.g. 5000"></div>
        <div class="field"><label for="f-date">Started</label><input type="date" id="f-date" name="date" value="${esc(s?s.date||"":t.slice(0,8)+"01")}"></div></div>
      <div class="field"><label id="wdL">Class days</label><div class="wdays" role="group" aria-labelledby="wdL">${T.WEEK.map(d=>`<button type="button" class="chip sel" data-wd="${d}" aria-pressed="${days.has(d)}">${T.DAY[d]}</button>`).join("")}</div></div>
      ${s?`<label class="row" style="gap:8px"><input type="checkbox" id="f-over" ${over?"checked":""}> Not teaching now</label>`:""}
      <div class="err" id="ferr"></div>
      <div class="row spread">${s?M.delBtnHtml("student"):"<span></span>"}<button class="btn" type="submit">${s?"Save changes":"Save"}</button></div></form>`,sh=>{
      sh.addEventListener("click",e=>{const b=e.target.closest("[data-wd]");if(!b)return;const d=+b.dataset.wd;if(!days.delete(d))days.add(d);b.setAttribute("aria-pressed",String(days.has(d)))});
      const del=sh.querySelector("#delBtn");if(del)del.onclick=async()=>{if(M.armed(del)&&await M.deleteWithUndo([s],"Deleted. The fees stay in your earnings"))M.navUp({project:null},"back")};
      sh.querySelector("#frm").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),err=sh.querySelector("#ferr"),amt=M.parseAmt(f.amount),name=f.name.trim();
        if(!name)return err.textContent="Write the student's name.";
        if(isNaN(amt)||amt<=0)return err.textContent="Enter the monthly fee, like 5000.";
        if(!f.date)return err.textContent="Pick the day you started.";
        const stop=!!(sh.querySelector("#f-over")||{}).checked,d=Object.assign({},s||{classes:[]},{type:"student",name,date:f.date,days:[...days].sort(),createdAt:s?s.createdAt||Date.now():Date.now()},s?T.newFee(s,amt,T.monthOf(t)):{amount:amt});
        delete d.id;if(d.was&&!d.was.length)delete d.was;if(!stop)delete d.till;else if(!over)d.till=t;
        let id;if(await M.safe(async()=>{id=await store.put(s?s.id:null,d)})){closeSheet();toast(s?"Saved":"Added",{ok:true});if(!s&&st.tab==="tuition"){M.go("next");seen="";st.project=id;window.scrollTo(0,0);M.render()}}}});
  }
  function act(a,v,el){
    const[id,x]=v.split("|"),s=find(id);
    if(a==="new")return openStudent(null);if(a==="month"){at=v;return M.render()}
    if(!s)return;
    if(a==="edit")openStudent(s);
    else if(a==="pay")pay(s,x);
    else if(a==="class"){const on=!(s.classes||[]).includes(x);if(navigator.vibrate&&on)try{navigator.vibrate(12)}catch(e){}if(on)M.impact(el);save(s,{classes:T.toggle(s,x)})}
    else if(a==="free"){const k=new Set(s.skip||[]);if(!k.delete(x))k.add(x);save(s,{skip:[...k].sort()},k.has(x)?"No fee in "+mName(x):mName(x)+" fee is back")}
    else if(a==="remind")M.openMessage("Reminder for "+s.name,T.remind(s,T.late(s,M.entries(),today()),today()),[s.name]);
  }
  return{page,home,act,add:()=>openStudent(null),addWord:()=>st.project?"":"New student"};
};
