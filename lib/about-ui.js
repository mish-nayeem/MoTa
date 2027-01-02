/* The page About the app: its big flow chart, every feature with a small one, and the ones people mix up.
   What it says is in lib/about.js; index.html hands over what it needs (M) when the page opens. */
window.MoTaAboutUI=function(M){
"use strict";
const A=window.MoTaAbout,{G,N,E,W}=A,esc=M.esc,NS="http://www.w3.org/2000/svg";
const S=M.st.about=M.st.about||{v:"map",view:"all",on:"",g:"write",open:"",how:"",q:"",w:-1};
const IC=Object.assign({},M.icons,{plus:'<path d="M12 5v14M5 12h14"/>',
  month:'<rect class="dt" x="3.5" y="5" width="17" height="15.500" rx="2.600"/><path d="M3.500 10h17M8 3v4M16 3v4M9.200 15.200a3 3 0 0 0 5.400 1M14.800 14.800a3 3 0 0 0-5.400-1"/>',
  left:'<circle class="dt" cx="12" cy="12" r="8.800"/><path d="M12 5.200v1.600M18.800 12h-1.600M12 18.800v-1.600M5.200 12h1.600M12 12l3.400-3.800"/>',
  scale:'<path d="M3.500 19.500h17M5 19.500v-4M8.500 19.500V9M12 19.500v-6M15.500 19.500V6M19 19.500v-7"/>',
  week:'<path class="dt" d="M3.500 6.500h17v13h-17z"/><path d="M3.500 10.500h17M8 14.200h3M8 16.800h5.500M8 4v4M16 4v4"/>',
  runout:'<path d="M3.500 7l5 5 3.500-2.500 8 8M20 12.500v5h-5"/>',
  theme:'<path class="dt" d="M12 3.500a8.500 8.500 0 1 0 0 17c1.700 0 1.900-1.300 1.300-2.300-.7-1.300.1-2.700 1.700-2.700h2.300a3.200 3.200 0 0 0 3.200-3.300c0-4.900-3.900-8.700-8.500-8.700z"/><path d="M8 11.500h.01M11 7.800h.01M15.500 9h.01"/>'});
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]||IC.all}</svg>`;
const PART={write:["Ways to write it","plus"],shared:["Projects and rooms","project"],entry:["Your entries","history"],acct:["The account you pick","all"],watch:["What MoTa watches","scale"],read:["Look back","history"]};
const nameOf=k=>A.part(k)?PART[A.part(k)][0]:N[k].n,iconOf=k=>A.part(k)?PART[A.part(k)][1]:N[k].ic;
// not for this person: the admin keeps it off for everyone (Admin, lib/appset.js), so the page doesn't speak of it
const gone=k=>!A.part(k)&&M.gone(k),told=k=>A.told(k).filter(x=>!gone(x.k));
const off=k=>{const f=!A.part(k)&&N[k].feat;return!!f&&(f==="acct"?!M.anyAcct():!M.featOn(f))};
const how=k=>N[k].how&&M.how()[N[k].how]||{},leadOf=k=>N[k].lead||how(k).lead||"",stepsOf=k=>N[k].steps||how(k).steps||[];
const SIGN={"+":["up","M12 6v12M6 12h12"],"-":["down","M6 12h12"],"*":["dep","M12 4.500v9M7.500 9h9M7.500 18h9"],"0":["same","M7 9.500h10M7 14.500h10"]};
const sign=(s,cls)=>`<i class="sg ${SIGN[s][0]} ${cls||""}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${SIGN[s][1]}"/></svg></i>`;
const bg=k=>`--m:url(metal/card-${A.metalOf(k)}.webp);--c:${A.colorOf(k)}`;

if(!document.getElementById("aboutCss")){const s=document.createElement("style");s.id="aboutCss";s.textContent=`
.ab-views,.ab-gs{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -20px;padding:2px 20px}.ab-views::-webkit-scrollbar,.ab-gs::-webkit-scrollbar{display:none}
.ab-page{display:flex;flex-direction:column;gap:14px;min-width:0}.ab-views .chip{flex:none;white-space:nowrap}#abBody{display:flex;flex-direction:column;gap:14px;min-width:0}
@media (max-width:420px){.ab-page>.seg button{padding:9px 4px;font-size:14.500px}}
.ab-cap{margin:0;font-size:15.500px;line-height:1.4;min-height:2.8em;color:color-mix(in srgb,var(--muted) 45%,var(--ink))}.ab-cap b{font-weight:560;color:var(--ink)}
.ab-key{display:flex;flex-wrap:wrap;gap:5px 16px;margin:0;font-size:13.500px;color:var(--muted)}.ab-key span{display:inline-flex;align-items:center;gap:7px}.ab-key svg{width:26px;height:8px;overflow:visible}
.sg{flex:none;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;color:#14110D;background:#BFC4BC}.sg svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round}
.sg.up{background:#74D6A2}.sg.down{background:#FF8E96}.sg.dep{background:#EDD08A}.sg.dep svg{stroke-width:2.400}
.fm{position:relative;margin:0 -12px;padding:2px 21px;display:flex;flex-direction:column;gap:38px}
.fm>svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}.fm>svg.fl{z-index:0}.fm>svg.fp{z-index:3}
.fb{border-radius:20px;padding:9px 9px 10px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 17%,#14150F),color-mix(in srgb,var(--c) 8%,#0E0F0B));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 34%,transparent),inset 0 1px 0 color-mix(in srgb,var(--c) 40%,transparent)}
.fb h2{position:relative;z-index:1;display:inline-flex;align-items:center;gap:7px;margin:0 0 13px;padding:1px 7px 1px 1px;border-radius:12px;font-size:15.500px;font-weight:560;letter-spacing:0;line-height:1.3;color:var(--c);background:color-mix(in srgb,var(--c) 16%,#12130E)}
.fb h2 i{font-style:normal;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;font-size:12.500px;font-weight:700;color:#14110D;background:var(--c)}
.ft{display:grid;gap:19px 6px}
.fn{position:relative;z-index:1;min-width:0;min-height:66px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:7px 2px 6px;border:0;border-radius:14px;color:#FBF8EF;font:inherit;font-size:13px;font-weight:560;letter-spacing:-.01em;line-height:1.12;text-align:center;cursor:pointer;
  background:linear-gradient(180deg,color-mix(in srgb,var(--c) 40%,transparent),color-mix(in srgb,var(--c) 10%,transparent)),var(--m) center/100% 100%;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 0 0 1px color-mix(in srgb,var(--c) 50%,transparent),0 8px 12px -7px #000;text-shadow:0 1px 2px rgba(0,0,0,.65);transition:opacity .25s,box-shadow .25s}
.fn svg,.ati svg,.mt3 svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.600;stroke-linecap:round;stroke-linejoin:round}.fn .dt,.fn .df,.fn .db,.ati .dt,.ati .df,.ati .db,.mt3 .dt,.mt3 .df,.mt3 .db{fill:rgba(255,255,255,.2)}
.fn span{overflow-wrap:break-word;max-width:100%}
.ab-key .o1{width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.500px currentColor}.fn .o{position:absolute;right:5px;top:5px;width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.500px rgba(255,255,255,.75)}
.fb[data-p=entry] .fn{min-height:82px;font-size:15px}.fb[data-p=entry] .fn svg{width:28px;height:28px}
.fb[data-p=acct] .fn,.fb[data-p=watch] .fn{font-size:14px;min-height:70px}.fb[data-p=read] .ft,.fb[data-p=look] .ft{gap:5px}.fb[data-p=read] .fn,.fb[data-p=look] .fn{font-size:11.900px;letter-spacing:-.02em;padding-inline:0}
.fb[data-p=total] h2{margin-bottom:16px}.fb[data-p=total] .ft{gap:9px}
.fn.duo{min-height:128px;padding:12px 8px;gap:3px;font-size:16px;border-radius:18px}.fn.duo b{font-size:21px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.fn.duo small{font-size:12.500px;font-weight:460;line-height:1.25;opacity:.92}.fn.duo svg{width:30px;height:30px}
.fm.some .fn:not(.on),.fm.some .fb h2{opacity:.3}.fm.some .fb.lit h2{opacity:1}.fm.some .fl .base,.fm.some .fp .base{opacity:0}
.fn.on{box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 0 0 1.500px var(--c),0 0 16px -3px var(--c)}
.fn.sel1{box-shadow:inset 0 0 0 2.500px #fff,0 0 22px -2px var(--c)}
.fn:focus-visible,.arow:focus-visible,.mt3:focus-visible{outline:2px solid #fff;outline-offset:2px}
.fl path{fill:none;stroke-width:2.600;stroke-linecap:round;stroke-linejoin:round}.fl path.h{stroke:#0B0C09;stroke-width:6}.fl path.d{stroke-dasharray:1 6.500}
.fl path.run{stroke:#fff;stroke-width:2.600;stroke-dasharray:2 22;opacity:.95}
@media (prefers-reduced-motion:no-preference){.fl path.run{animation:abrun 1.1s linear infinite}@keyframes abrun{to{stroke-dashoffset:-24}}}
/* it sticks to the bottom of the screen, not fixed: the page slides in, and what's fixed in something that moves goes along with it */
#abCard{position:sticky;bottom:calc(94px + env(safe-area-inset-bottom,0px));z-index:5;margin:-14px -8px 0}#abCard:empty{display:none}
.abcard{width:100%;max-width:600px;margin:0 auto;border-radius:22px;padding:13px 14px 14px;display:grid;gap:10px;color:var(--ink);background:linear-gradient(180deg,color-mix(in srgb,var(--c) 22%,var(--sheet-2)),var(--sheet));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent),0 24px 40px -10px #000}
.abcard .hd{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 11px;align-items:center}.abcard h3{margin:0;font-size:18.500px;font-weight:560;letter-spacing:-.01em;line-height:1.2}.abcard p{margin:0;font-size:14.500px;line-height:1.35;color:color-mix(in srgb,var(--muted) 45%,var(--ink))}
.abcard .btn{justify-self:stretch}
.ati{flex:none;width:44px;height:44px;border-radius:13px;display:grid;place-items:center;color:#FBF8EF;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 30%,transparent),transparent 75%),var(--m) center/100% 100%;box-shadow:inset 0 1px 0 rgba(255,255,255,.34),inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent)}
.fx{display:grid;gap:7px;margin:0}.fx>div{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 10px;align-items:start}.fx dt{display:contents}.fx dd{margin:0;font-size:14.500px;line-height:1.38;color:color-mix(in srgb,var(--muted) 40%,var(--ink))}.fx dd b{font-weight:580;color:var(--ink)}
.al{display:flex;flex-direction:column}
.ai1{border-top:1px solid var(--line)}.ai1:first-child{border-top:0}
.arow{width:100%;display:grid;grid-template-columns:auto minmax(0,1fr) 20px;gap:0 12px;align-items:center;padding:11px 0;border:0;background:none;color:var(--ink);font:inherit;text-align:left;cursor:pointer;border-radius:12px}
.arow b{display:block;font-size:17px;font-weight:540;line-height:1.25}.arow small{display:block;margin-top:2px;font-size:14px;line-height:1.35;color:var(--muted)}
.arow .ch{width:20px;height:20px;fill:none;stroke:var(--muted);stroke-width:1.800;stroke-linecap:round;stroke-linejoin:round;transition:transform .25s}.arow[aria-expanded=true] .ch{transform:rotate(180deg)}
.abd{display:flex;flex-direction:column;gap:15px;padding:3px 0 18px}
.abd h4{margin:0 0 7px;font-size:14.500px;font-weight:560;color:var(--muted)}.abd>.seg button{padding:7px 8px;font-size:14.500px}
.mini{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.82fr) minmax(0,1fr);gap:0 28px;align-items:center;padding:12px 10px;border-radius:18px;background:#0E0F0B;box-shadow:inset 0 0 0 1px var(--line)}
.mini.one{grid-template-columns:repeat(2,minmax(0,112px));justify-content:center;gap:0 44px}.mini>svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}.mini .mc{display:grid;gap:7px;min-width:0}
.mt3{position:relative;z-index:1;width:100%;min-width:0;min-height:42px;display:flex;align-items:center;justify-content:center;gap:5px;padding:5px 4px;border:0;border-radius:12px;color:#FBF8EF;font:inherit;font-size:12.500px;font-weight:540;line-height:1.12;text-align:center;cursor:pointer;text-shadow:0 1px 2px rgba(0,0,0,.6);background:linear-gradient(180deg,color-mix(in srgb,var(--c) 30%,transparent),transparent 75%),var(--m) center/100% 100%;box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent)}
.mt3 svg{width:17px;height:17px;flex:none}.mt3 span{min-width:0;overflow-wrap:break-word}.mt3.sel1{flex-direction:column;min-height:72px;font-size:13.500px;box-shadow:inset 0 0 0 2px #fff,0 0 18px -4px var(--c)}.mt3.sel1 svg{width:25px;height:25px}
.arel{list-style:none;margin:0;padding:0;display:grid;gap:9px}.arel li{display:grid;grid-template-columns:10px minmax(0,1fr);gap:0 10px;font-size:15px;line-height:1.4;color:color-mix(in srgb,var(--muted) 60%,var(--ink))}.arel b{font-weight:560;color:var(--ink)}
.arel i{width:10px;height:10px;margin-top:6px;border-radius:50%;background:var(--c)}
.arel button{border:0;padding:0;background:none;color:var(--c);font:inherit;font-weight:560;cursor:pointer;text-align:left}
.asteps{margin:0;padding:0;list-style:none;display:grid;gap:8px;counter-reset:s}.asteps li{counter-increment:s;display:grid;grid-template-columns:22px minmax(0,1fr);gap:0 10px;font-size:15px;line-height:1.4;color:color-mix(in srgb,var(--muted) 60%,var(--ink))}.asteps li::before{content:counter(s);width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12.500px;font-weight:650;color:var(--metal-ink);background:var(--metal)}.asteps b{font-weight:560;color:var(--ink)}
.aoff{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0;font-size:14.500px;color:var(--muted)}
.wq{font-size:17px;font-weight:540;line-height:1.3}.wh{grid-template-columns:auto minmax(0,1fr) 20px}.wh .pr{display:flex}.wh .pr .ati{width:36px;height:36px;border-radius:11px}.wh .pr .ati+.ati{margin-left:-10px}.wh .pr svg{width:19px;height:19px}
.w2{display:grid;grid-template-columns:1fr 1fr;gap:9px}.w2>div{border-radius:16px;padding:12px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 20%,#14150F),color-mix(in srgb,var(--c) 8%,#0E0F0B));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 38%,transparent);color:#F3F0E6}.w2 b{display:block;margin:0 0 4px;font-size:15.500px;font-weight:580;color:var(--c)}.w2 p{margin:0;font-size:14.500px;line-height:1.38}
.wn{margin:0;font-size:15px;line-height:1.4;color:color-mix(in srgb,var(--muted) 40%,var(--ink))}
@media (min-width:640px){.ab-gs{flex-wrap:wrap;margin:0;padding:0}.fm{margin:0;padding:2px 26px}.fn,.fb[data-p=acct] .fn,.fb[data-p=watch] .fn,.fb[data-p=read] .fn,.fb[data-p=look] .fn{min-height:78px;font-size:15px;letter-spacing:0}.fn svg{width:26px;height:26px}.ft{gap:20px 10px}.fb{padding:12px 13px 14px}.fb h2{font-size:15.500px}.fb[data-p=entry] .fn{min-height:92px;font-size:16px}.fn.duo{font-size:18px}.fn.duo b{font-size:26px}.mini{gap:0 60px}.mt3{font-size:14px;min-height:46px}}
@media (min-width:640px){.mini.one{grid-template-columns:repeat(2,minmax(0,170px));gap:0 60px}}
@media (max-width:339px){.fn{font-size:11.500px}.mini{gap:0 22px}}`;document.head.appendChild(s)}

/* ---------- the big map ---------- */
const mapTiles=p=>Object.keys(N).filter(k=>N[k].g===p&&N[k].map!==0&&!gone(k));
const cols=p=>{const n=mapTiles(p).length,m=G[p][4];return m===5&&n===6?3:Math.min(m,n)||1};
function tile(k){
  const n=N[k];if(n.g==="total"){const v=M.now()[k];return`<button type="button" class="fn duo" data-n="${k}" style="${bg(k)}">${svg(n.ic)}<span>${n.n}</span><b class="num">${esc(v)}</b><small>${n.f}</small></button>`}
  return`<button type="button" class="fn" data-n="${k}" style="${bg(k)}">${svg(n.ic)}<span>${esc(n.s||n.n)}</span>${off(k)?`<i class="o" title="Off"></i><span class="vh">, off now</span>`:""}</button>`;
}
const mapHtml=()=>`<div class="ab-views" role="group" aria-label="Show on the map">${A.VIEWS.map(([k,l])=>`<button type="button" class="chip sel" data-av="${k}" aria-pressed="${S.view===k}">${l}</button>`).join("")}</div>
  <p class="ab-cap" id="abCap" aria-live="polite">${A.VIEWS.find(v=>v[0]===S.view)[2]}</p>
  <p class="ab-key"><span><svg viewBox="0 0 26 8" aria-hidden="true"><path d="M1 4h24" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>by itself</span><span><svg viewBox="0 0 26 8" aria-hidden="true"><path d="M1 4h24" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-dasharray="1 6"/></svg>when you do it</span>${Object.keys(N).some(k=>off(k)&&!gone(k))?`<span><i class="o1"></i>off now</span>`:""}</p>
  <div class="fm" id="abMap"><svg class="fl" aria-hidden="true"><g class="base"></g><g class="sel"></g></svg><svg class="fp" aria-hidden="true"><g class="base"></g><g class="sel"></g></svg>
  ${Object.keys(G).map((p,i)=>`<section class="fb" data-p="${p}" style="--c:${G[p][3]}"><h2><i aria-hidden="true">${i+1}</i>${G[p][0]}</h2><div class="ft" style="grid-template-columns:repeat(${cols(p)},minmax(0,1fr))">${mapTiles(p).map(tile).join("")}</div></section>`).join("")}</div>`;

/* Lines run only down, along the free space between two rows, and along the two edges of the map, like on a metro map, so
   they never cross a tile. A way goes: out of a tile at its bottom, along the space under it, down an edge when there are
   rows in between, along the space over the other tile, and in at its top. */
function geometry(map){
  const T={},rows=[],P={};
  map.querySelectorAll(".fb").forEach(s=>{const p=s.dataset.p;P[p]={x0:s.offsetLeft,x1:s.offsetLeft+s.offsetWidth,t:s.offsetTop,b:s.offsetTop+s.offsetHeight,r0:rows.length};
    s.querySelectorAll(".fn").forEach(b=>{const t=b.offsetTop;let r=rows.length-1;if(r<P[p].r0||Math.abs(rows[r].t-t)>4){rows.push({t,b:t+b.offsetHeight,p});r++}
      T[b.dataset.n]={x:b.offsetLeft+b.offsetWidth/2,w:b.offsetWidth,t,b:t+b.offsetHeight,r0:r,r1:r}});P[p].r1=rows.length-1});
  const gap=i=>rows[i].p===(rows[i+1]||{}).p?[rows[i].b,rows[i+1].t]:[P[rows[i].p].b,rows[i+1]?P[rows[i+1].p].t:P[rows[i].p].b+24];
  return{T,P,rows,gap,W:map.offsetWidth,H:map.offsetHeight};
}
function routes(geo,edges){
  const end=k=>A.part(k)?Object.assign({part:1},geo.P[A.part(k)]):geo.T[k],R=[];
  for(const e of edges){const a=end(e[0]),b=end(e[1]);if(!a||!b)continue;
    const o=e[4],r={e,a,b,net:o.net||e[0],side:o.side||"r",g1:a.r1,same:!a.part&&!b.part&&a.r0===b.r0};
    r.far=!r.same&&b.r0>a.r1+1;if(!r.same&&b.r0<=a.r1)continue;
    r.g2=r.same?r.g1:b.r0-1;
    const edge=(z,s)=>s==="l"?z.x0+20:z.x1-20;
    r.ax=a.part?(r.far?edge(a,r.side):b.part?(a.x0+a.x1)/2:b.x):a.x;r.bx=b.part?(r.far?edge(b,r.side):r.ax):b.x;R.push(r)}
  // where the ways into one tile land, beside each other: from the left on the left, straight from above in the middle
  const land={};R.forEach(r=>{if(r.b.part)return;const id=r.e[1]+(r.same?"^":"");(land[id]=land[id]||new Map()).set(r.net,Math.abs(r.ax-r.b.x)<2&&!r.far?0:r.far?(r.side==="l"?-1e4:1e4):r.ax-r.b.x)});
  for(const id in land){const l=[...land[id]].sort((p,q)=>p[1]-q[1]),signed=R.some(r=>r.e[1]===id&&r.e[2]),step=l.length>2&&!signed?0:Math.min(18,(geo.T[id.replace("^","")].w-14)/Math.max(1,l.length));let c=l.findIndex(x=>x[1]===0);if(c<0)c=(l.length-1)/2;
    l.forEach(([net],i)=>R.forEach(r=>{if(!r.b.part&&r.e[1]+(r.same?"^":"")===id&&r.net===net)r.bx=r.b.x+(i-c)*step}))}
  // a place along each space and edge for every net, side by side where they'd lie on each other
  const pack=list=>{const lanes=[];list.sort((p,q)=>(p.hi-p.lo)-(q.hi-q.lo)).forEach(x=>{let i=lanes.findIndex(l=>l.every(y=>x.hi<y.lo-3||x.lo>y.hi+3));if(i<0){lanes.push([]);i=lanes.length-1}lanes[i].push(x);x.i=i});return lanes.length};
  const L={l:new Map(),r:new Map()},H=new Map(),put=(m,k,lo,hi)=>{const x=m.get(k)||{lo:1e9,hi:-1e9};x.lo=Math.min(x.lo,lo,hi);x.hi=Math.max(x.hi,lo,hi);m.set(k,x);return x};
  R.forEach(r=>{if(r.far)put(L[r.side],r.net,r.g1,r.g2)});
  for(const s of["l","r"]){const l=[...L[s].values()];l.forEach(x=>{x.lo*=10;x.hi*=10});const n=pack(l),room=geo.P.entry.x0-5,step=Math.min(7,room/Math.max(1,n));l.forEach(x=>x.at=s==="l"?geo.P.entry.x0-6-x.i*step:geo.P.entry.x1+6+x.i*step)}
  const over=(g,net,a,b)=>{const k=g+"|"+net,m=H.get(g)||new Map();H.set(g,m);return put(m,net,a,b)};
  R.forEach(r=>{if(r.far){const x=L[r.side].get(r.net).at;over(r.g1,r.net,r.ax,x);over(r.g2,r.net,x,r.bx)}else if(Math.abs(r.ax-r.bx)>2)over(r.g1,r.net,r.ax,r.bx)});
  H.forEach((m,g)=>{const l=[...m.values()],n=pack(l),[y0,y1]=geo.gap(g);l.forEach(x=>x.at=y0+(y1-y0)*(x.i+1)/(n+1))});
  R.forEach(r=>{const y=g=>H.get(g).get(r.net).at,p=[[r.ax,r.a.b]],to=r.same?r.b.b:r.b.t;
    if(r.far){const x=L[r.side].get(r.net).at;p.push([r.ax,y(r.g1)],[x,y(r.g1)],[x,y(r.g2)],[r.bx,y(r.g2)])}else if(Math.abs(r.ax-r.bx)>2)p.push([r.ax,y(r.g1)],[r.bx,y(r.g1)]);else r.bx=r.ax;
    p.push([r.bx,r.e[2]?to:r.same?to+5:to-5]);r.p=p;r.tip=to});
  return R;
}
// a line through the points with round corners
function pathOf(p){
  let d="M"+p[0].map(v=>v.toFixed(1)).join(" ");
  for(let i=1;i<p.length;i++){const[a,b,c]=[p[i-1],p[i],p[i+1]];if(!c){d+="L"+b.map(v=>v.toFixed(1)).join(" ");break}
    const l1=Math.hypot(b[0]-a[0],b[1]-a[1]),l2=Math.hypot(c[0]-b[0],c[1]-b[1]),q=Math.min(9,l1/2,l2/2);if(q<.6){d+="L"+b.map(v=>v.toFixed(1)).join(" ");continue}
    const m=[b[0]+(a[0]-b[0])*q/l1,b[1]+(a[1]-b[1])*q/l1],n=[b[0]+(c[0]-b[0])*q/l2,b[1]+(c[1]-b[1])*q/l2];d+=`L${m.map(v=>v.toFixed(1)).join(" ")}Q${b.map(v=>v.toFixed(1)).join(" ")} ${n.map(v=>v.toFixed(1)).join(" ")}`}
  return d;
}
const mark=(x,y,c,s,upward)=>s==="+"||s==="-"||s==="*"?`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="8.200" fill="${s==="+"?"#74D6A2":s==="-"?"#FF8E96":"#EDD08A"}" stroke="#0B0C09" stroke-width="2"/><path d="${s==="+"?"M-3.800 0h7.600M0-3.800v7.600":s==="-"?"M-3.800 0h7.600":"M-3.400-1.400h6.800M0-4.800v6.800M-3.400 4.400h6.800"}" fill="none" stroke="#14110D" stroke-width="2" stroke-linecap="round"/></g>`
  :`<path d="M${x-5.5} ${upward?y+9:y-9}h11l-5.500 ${upward?-9:9}z" fill="${c}" stroke="#0B0C09" stroke-width="1.500" stroke-linejoin="round"/>`;
function paint(map,edges,cls,run){
  const geo=geometry(map),R=routes(geo,edges),nets={};R.forEach(r=>(nets[r.net]=nets[r.net]||new Set()).add(r.e[1]));
  const line=map.querySelector(".fl ."+cls),dots=map.querySelector(".fp ."+cls),col=r=>A.colorOf(r.e[0]);
  // the halo first, so where two lines cross the one below makes way
  line.innerHTML=R.map(r=>{const p=nets[r.net].size===1&&r.e[4].d?r.p.slice().reverse():r.p,d=pathOf(p);return`<path class="h" data-e="${r.e[0]}>${r.e[1]}" d="${d}"/><path class="${r.e[4].d?"d":""}" d="${d}" stroke="${col(r)}" style="--s:${col(r)}"${r.e[4].d?` stroke-width="3.400"`:""}/>${run?`<path class="run" d="${pathOf(r.p)}"/>`:""}`}).join("");
  const seen=new Set();dots.innerHTML=R.map(r=>{const x=r.bx,y=r.tip,id=x.toFixed(0)+"|"+y.toFixed(0);if(seen.has(id))return"";seen.add(id);return mark(x,y,col(r),r.e[2],r.same)}).join("");
}
let sized=null;
function light(v){
  const map=v.querySelector("#abMap");if(!map)return;
  let on=null,edges=[];
  if(S.on){const w=A.ways(S.on).filter(x=>A.part(x.k)||N[x.k].map!==0);on=new Set([S.on]);w.forEach(x=>{edges.push(x.e);[x.e[0],x.e[1]].forEach(k=>{if(k===S.on)return;const p=A.part(k);if(!p)on.add(k);else if(p!==N[S.on].g)mapTiles(p).forEach(t=>{if(!(x.e[4].x||[]).includes(t))on.add(t)})})})}
  else if(S.view!=="all"){on=new Set();A.inView[S.view].forEach(k=>A.part(k)?mapTiles(A.part(k)).forEach(t=>on.add(t)):on.add(k));edges=E.filter(e=>A.wayIn(S.view,e))}
  map.classList.toggle("some",!!on);map.querySelectorAll(".fn").forEach(b=>{b.classList.toggle("on",!!on&&on.has(b.dataset.n));b.classList.toggle("sel1",b.dataset.n===S.on);b.setAttribute("aria-pressed",String(b.dataset.n===S.on))});
  map.querySelectorAll(".fb").forEach(s=>s.classList.toggle("lit",!!s.querySelector(".fn.on")));
  paint(map,E.filter(e=>e[4].m),"base");
  if(on)paint(map,[...new Set(edges)],"sel",!M.motionOff());else map.querySelectorAll(".sel").forEach(g=>g.innerHTML="");
  const c=v.querySelector("#abCard");c.innerHTML=S.on?cardHtml(S.on):"";
}
const effects=k=>N[k].T?`<dl class="fx">${[["Left this month",N[k].T[0]],["Net worth",N[k].T[1]]].map(([l,[s,t]])=>`<div>${sign(s)}<dd><b>${l}:</b> <span>${t.charAt(0).toLowerCase()+t.slice(1)}</span></dd></div>`).join("")}</dl>`:"";
const cardHtml=k=>`<section class="abcard" style="${bg(k)}" aria-label="${esc(N[k].n)}"><div class="hd"><span class="ati">${svg(N[k].ic)}</span><h3>${esc(N[k].n)}</h3><button type="button" class="icon-btn" data-ax aria-label="Close">✕</button></div>${N[k].T&&N[k].g!=="look"?effects(k):`<p>${leadOf(k)}</p>`}<button type="button" class="btn sm" data-aread="${k}">Read more</button></section>`;

/* ---------- every feature ---------- */
const DOWN='<svg class="ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg>';
function mini(k){
  const w=told(k),I=w.filter(x=>!x.out),O=w.filter(x=>x.out);if(!w.length)return"";
  const t=(x,cls)=>`<button type="button" class="mt3" data-jump="${x.k}" data-side="${cls}" data-s="${x.s}" data-d="${x.d||""}" style="${bg(x.k)}">${svg(iconOf(x.k))}<span>${esc(A.part(x.k)?nameOf(x.k):N[x.k].s||N[x.k].n)}</span></button>`;
  return`<div class="mini${I.length&&O.length?"":" one"}" data-mini="${k}"><svg aria-hidden="true"></svg>${I.length?`<div class="mc">${I.map(x=>t(x,"in")).join("")}</div>`:""}<div class="mc"><div class="mt3 sel1" style="${bg(k)}">${svg(N[k].ic)}<span>${esc(N[k].s||N[k].n)}</span></div></div>${O.length?`<div class="mc">${O.map(x=>t(x,"out")).join("")}</div>`:""}</div>`;
}
function miniLines(root){root.querySelectorAll(".mini").forEach(m=>{
  const k=m.dataset.mini,R=m.getBoundingClientRect(),q=b=>{const r=b.getBoundingClientRect();return{l:r.left-R.left,r:r.right-R.left,y:r.top-R.top+r.height/2,h:r.height}},me=q(m.querySelector(".sel1"));let s="",dots="";
  for(const side of["in","out"]){const l=[...m.querySelectorAll(`[data-side=${side}]`)];l.forEach((b,i)=>{const p=q(b),y=me.y+(l.length>1?(i-(l.length-1)/2)*Math.min(13,(me.h-20)/(l.length-1)):0),[x0,y0,x1,y1]=side==="in"?[p.r,p.y,me.l,y]:[me.r,y,p.l,p.y],h=(x1-x0)*.5;
    const c=A.colorOf(side==="in"?b.dataset.jump:k),sg=b.dataset.s;s+=`<path d="M${x0} ${y0}C${x0+h} ${y0} ${x1-h} ${y1} ${x1-(side==="out"&&sg?6:3)} ${y1}" fill="none" stroke="${c}" style="--s:${c}" stroke-width="2.400" stroke-linecap="round"${b.dataset.d?' stroke-dasharray="1 6"':""}/>`;
    if(side==="out"&&sg)dots+=mark(x1-9,y1,c,sg).replace('r="8.200"','r="7.400"');else if(side==="out"||l.length<4)dots+=`<path d="M${x1-7} ${y1-4.5}l7 4.500-7 4.500z" fill="${c}"/>`})}
  m.querySelector("svg").innerHTML=s+dots})}
const body=k=>{const w=told(k);return`<div class="abd">${effects(k)}
  <div class="seg" role="group" aria-label="Show">${[["","Connected to"],["1","How to use it"]].map(([h,l])=>`<button type="button" data-ahow="${h}" aria-pressed="${S.how===h}">${l}</button>`).join("")}</div>
  ${S.how?"":w.length?`${mini(k)}${[["Comes from",false],["Goes to",true]].map(([h,o])=>{const l=w.filter(x=>x.out===o);return l.length?`<div><h4>${h}</h4><ul class="arel">${l.map(x=>`<li style="--c:${A.colorOf(x.k)}"><i aria-hidden="true"></i><span><button type="button" data-jump="${x.k}">${esc(nameOf(x.k))}</button>: <span>${x.t}</span></span></li>`).join("")}</ul></div>`:""}).join("")}`:`<p class="wn">${N[k].g==="look"?"It isn't connected to your money or to any other feature.":k==="work"?"It stands on its own. Nothing in a job goes into your entries, and nothing of yours goes into it.":"It stands on its own. You add to it by hand, and it moves no money."}</p>`}
  ${S.how?`<ol class="asteps">${stepsOf(k).map(([t,x])=>`<li><span><b>${t}.</b> <span>${x}</span></span></li>`).join("")}</ol>`:""}
  <button type="button" class="btn ghost sm" data-amap="${N[k].map===0?"transfer":k}">See it on the flow chart</button>
  ${off(k)?`<p class="aoff"><span>Off now. Turn it on to use it.</span><button type="button" class="btn ghost sm" data-afeat>Choose features</button></p>`:""}</div>`};
const plain=s=>s.replace(/<[^>]+>/g,"");
const BN=window.MoTaLang,found={};   // in Bangla the search knows a feature's words in both languages
const words=k=>BN&&found[k]||(found[k]=[N[k].n,leadOf(k),...told(k).flatMap(x=>[nameOf(x.k),plain(x.t)]),...(N[k].T||[]).map(t=>t[1])].flatMap(s=>BN?[s,BN.t(s)]:[s]).join(" ").toLowerCase());
const row=k=>`<div class="ai1" id="ab-${k}"><button type="button" class="arow" data-aopen="${k}" aria-expanded="${S.open===k}"><span class="ati" style="${bg(k)}">${svg(N[k].ic)}</span><span><b>${esc(N[k].n)}</b><small>${leadOf(k)}</small></span>${DOWN}</button>${S.open===k?body(k):""}</div>`;
function listHtml(){
  const q=S.q.trim().toLowerCase().split(/\s+/).filter(Boolean),keys=Object.keys(N).filter(k=>!gone(k)).filter(k=>q.length?q.every(w=>words(k).includes(w)):N[k].g===S.g);
  return keys.length?`<div class="al">${keys.map(row).join("")}</div>`:`<p class="muted">Nothing matches. Try “savings”, “fee” or “loan”.</p>`;
}
const allHtml=()=>`<label class="msearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input type="search" id="abQ" value="${esc(S.q)}" placeholder="Search, like fee, savings or loan" aria-label="Search the features" autocomplete="off"></label>
  <div class="ab-gs" role="group" aria-label="Show">${Object.keys(G).map(p=>`<button type="button" class="abt" data-ag="${p}" aria-pressed="${!S.q&&S.g===p}" style="--c:${G[p][3]}">${svg({write:"plus",shared:"project",entry:"transfer",acct:"all",total:"left",watch:"scale",read:"history",look:"lock"}[p])}${G[p][1]}<span class="n">${Object.keys(N).filter(k=>N[k].g===p&&!gone(k)).length}</span></button>`).join("")}</div>
  <div id="abList">${listHtml()}</div>`;

/* ---------- which one? ---------- */
const whichHtml=()=>`<p class="ab-cap" style="min-height:0">Two things that look alike. Tap one to see which you need.</p><div class="al">${W.map(([q,a,b,note],i)=>gone(a[0])||gone(b[0])?"":`<div class="ai1"><button type="button" class="arow wh" data-aw="${i}" aria-expanded="${S.w===i}"><span class="pr" aria-hidden="true">${[a,b].map(x=>`<span class="ati" style="${bg(x[0])}">${svg(N[x[0]].ic)}</span>`).join("")}</span><span class="wq">${q}</span>${DOWN}</button>
  ${S.w===i?`<div class="abd"><div class="w2">${[a,b].map((x,j)=>`<div style="--c:${A.colorOf(x[0])}"><b>${a[0]===b[0]?["Micro","Macro"][j]:esc(N[x[0]].n)}</b><p>${a[0]===b[0]?x[1].replace(/^M\w+: (.)/,(m,c)=>c.toUpperCase()):x[1]}</p></div>`).join("")}</div><p class="wn">${note}</p></div>`:""}</div>`).join("")}</div>`;

/* ---------- the page ---------- */
const page=()=>`<h1>About the app</h1><div class="ab-page"><div class="seg" role="group" aria-label="Show">${[["map","Flow chart"],["all","Every feature"],["which","Which one?"]].map(([k,l])=>`<button type="button" data-apage="${k}" aria-pressed="${S.v===k}">${l}</button>`).join("")}</div>
  <div id="abBody">${S.v==="map"?mapHtml():S.v==="all"?allHtml():whichHtml()}</div><div id="abCard"></div></div>`;
function show(k){S.v="all";S.q="";S.on="";S.g=A.part(k)||N[k].g;S.open=A.part(k)?"":k;M.render();
  const el=document.getElementById("ab-"+k);if(el){const y=el.getBoundingClientRect().top+scrollY-150;scrollTo({top:Math.max(0,y),behavior:"auto"})}else scrollTo(0,0)}
function bind(v){
  if(sized)sized.disconnect();const map=v.querySelector("#abMap");
  if(map){light(v);sized=new ResizeObserver(()=>{if(map.isConnected)light(v)});sized.observe(map);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(map.isConnected)light(v)})}
  miniLines(v);const Q=v.querySelector("#abQ");
  if(Q)Q.oninput=()=>{S.q=Q.value;S.open="";v.querySelectorAll("[data-ag]").forEach(b=>b.setAttribute("aria-pressed",String(!S.q.trim()&&b.dataset.ag===S.g)));v.querySelector("#abList").innerHTML=listHtml()};
}
// the tapped one stays in sight, over the card that came up
function over(t,v,smooth){const c=v.querySelector(".abcard");if(!c)return;const r=t.getBoundingClientRect(),o=r.bottom+14-c.getBoundingClientRect().top;if(o>0||r.top<90)scrollBy({top:o>0?o:r.top-170,behavior:smooth?"smooth":"auto"})}
addEventListener("keydown",e=>{const v=document.getElementById("view");if(e.key==="Escape"&&S.on&&v.querySelector(".abcard")&&!document.querySelector(".overlay")){S.on="";light(v)}});
const list=v=>{v.querySelector("#abList").innerHTML=listHtml();miniLines(v);M.syncSegs(v)};
function click(e,v){
  const t=e.target.closest("button,.fm");if(!t||!v.querySelector(".ab-page"))return false;const d=t.dataset;
  if(d.apage){S.v=d.apage;S.on="";scrollTo(0,0);M.render()}
  else if(d.av){S.view=d.av;S.on="";v.querySelectorAll("[data-av]").forEach(b=>b.setAttribute("aria-pressed",String(b===t)));v.querySelector("#abCap").innerHTML=A.VIEWS.find(x=>x[0]===d.av)[2];t.scrollIntoView({inline:"center",block:"nearest"});light(v)}
  else if(d.n){S.on=S.on===d.n?"":d.n;light(v);over(t,v,!M.motionOff())}
  else if(t.id==="abMap"||"ax" in d){if(S.on){const was=S.on;S.on="";light(v);if("ax" in d){const b=v.querySelector(`[data-n=${was}]`);if(b)b.focus({preventScroll:true})}}}
  else if(d.aread)show(d.aread);
  else if(d.ag){S.g=d.ag;S.q="";S.open="";const q=v.querySelector("#abQ");q.value="";v.querySelectorAll("[data-ag]").forEach(b=>b.setAttribute("aria-pressed",String(b===t)));const r=t.parentNode;r.scrollTo({left:t.offsetLeft-(r.clientWidth-t.offsetWidth)/2,behavior:M.motionOff()?"auto":"smooth"});list(v)}
  else if(d.aopen){const y=t.getBoundingClientRect().top;S.open=S.open===d.aopen?"":d.aopen;list(v);const b=v.querySelector(`[data-aopen=${d.aopen}]`);b.focus({preventScroll:true});scrollBy(0,b.getBoundingClientRect().top-y)}
  else if("ahow" in d){S.how=d.ahow;list(v);v.querySelector(`[data-ahow="${d.ahow}"]`).focus({preventScroll:true})}
  else if(d.jump)show(d.jump);
  else if(d.amap){S.v="map";S.view="all";S.on=d.amap;M.render();over(v.querySelector(`[data-n=${d.amap}]`),v,false)}
  else if(d.aw){const y=t.getBoundingClientRect().top;S.w=S.w===+d.aw?-1:+d.aw;v.querySelector("#abBody").innerHTML=whichHtml();const b=v.querySelector(`[data-aw="${d.aw}"]`);b.focus({preventScroll:true});scrollBy(0,b.getBoundingClientRect().top-y)}
  else if("afeat" in d)M.openFeatures();
  else return false;
  return true;
}
return{page,bind,click,show,S};
};
