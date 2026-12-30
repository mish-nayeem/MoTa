/* What each new add-on does and how you manage it: the text behind its small "i", and the card that shows it.
   Loaded the first time an "i" is touched. The card comes out of the "i" and goes back into it on a tap outside, Esc or Back.
   HOW is plain text except for <b> around the names of buttons; keep those the same as on the screens. */
window.MoTaInfo=(function(){
"use strict";
const HOW={
  live:{lead:"One bill that everyone adds to from their own phone.",
    steps:[["Invite","In a project, tap <b>Invite friends</b>. Send the code or the link."],
      ["Let them in","A friend signs in and asks to join. Nobody gets in until you tap <b>Allow</b>."],
      ["Add costs","Everyone adds what they paid, for all or only some people. Each cost says who added it."],
      ["Settle up","The one who pays taps <b>I paid</b>, the one who gets it taps <b>Got it</b>. Then it's settled."]],
    manage:[["Fix a cost","The person who added it, or the room's owner, can change or delete it."],
      ["People","The owner adds or removes someone in <b>People</b>. <b>Changes</b> lists what everyone did."],
      ["When it's over","At the bottom, <b>Close the room</b> keeps it to read. <b>Make it my own bill</b> takes it back. A member can leave; their costs stay."]],
    note:"Your own earnings, expenses and loans are never in a room."},
  livemess:{lead:"Everyone in the mess counts their own meals and sees their own bill.",
    steps:[["Invite the mess","In this month's mess, tap <b>Invite the mess</b> and send the code. Allow each person who asks."],
      ["Count meals","Each person counts their own until 10 PM, or the time you pick. A later change waits for someone's OK."],
      ["Add bazar and bills","Anyone can add them. A new cost waits until it's approved, then it's in the bill."],
      ["See the bill","Bazar goes by meals; rent, Bua and Wi-Fi equally. Everyone sees the rate and what they owe."]],
    manage:[["No MoTa","They stay in the mess by name, and anyone can count their meals."],
      ["Your rules","The owner taps <b>Edit</b> to pick who approves costs and until when meals can change."],
      ["Next month","<b>Start next month</b> closes this one and opens a new one with the same people. What's still owed can go along."]],
    note:"A mess you keep alone on one phone works as before."},
  work:{lead:"The boss gives an advance, the workers write what they spend, and the boss approves it.",
    steps:[["Start a job","More, <b>New job</b>: write its name and the advance, then send the workers the code."],
      ["Spend","Workers write each cost, like bus or food, from the team's money or their own. A photo can go along."],
      ["Approve","The boss taps <b>Approve</b> or <b>Refuse</b>, or asks about it. Only approved costs count."],
      ["Finish","<b>Job PDF</b> has the totals, each person, and every approved cost with its photo."]],
    manage:[["More money","<b>Give advance</b> adds more, to the team or to one person."],
      ["Your rules","In <b>Edit</b> the boss can ask for a photo with every cost, or hide workers' costs from each other."],
      ["When it's over","<b>Close the room</b> at the bottom. It stays there to read."]],
    note:"Your own earnings, expenses and loans are never in a room."},
  tuition:{lead:"Each student's classes and monthly fee, and who hasn't paid yet.",
    steps:[["Add a student","Write the name, the monthly fee, the class days and the day you started."],
      ["Tap after a class","One tap marks today's class as taught. A second tap takes it off."],
      ["Take the fee","When it comes, tap <b>Got it</b>, pick the account and save. It becomes an ordinary earning."],
      ["Remind","A month that isn't paid shows as late. <b>Send a reminder</b> writes a polite message."]],
    manage:[["Past classes","Open the student and tap the day on the calendar."],
      ["New fee","Tap <b>Edit</b>. It counts from this month; earlier months keep the old fee."],
      ["A break","<b>No fee this month</b> skips a month. <b>Not teaching now</b>, in Edit, ends the fees and keeps what's owed."]],
    note:"MoTa sends nothing by itself: you copy or share the message."},
  claims:{lead:"What you paid for the office, until the money comes back.",
    steps:[["Mark the expense","Add an expense, tick <b>Office will pay back</b> and add a photo of the receipt."],
      ["It's kept apart","It leaves your account, but it isn't in your spending or your budgets."],
      ["Ask for it","<b>Send the list</b> writes every claim and the total as a message to share."],
      ["Money comes","Tap <b>Received</b>, tick what was paid and pick the account."]],
    manage:[["Only a part came","Open that claim and write the smaller amount. The rest keeps waiting."],
      ["They won't pay","Open the claim and make it your own cost. You can undo it."],
      ["An old expense","Edit it and tick <b>Office will pay back</b>."]],
    note:"Photos need Google sign-in and only you can open them. They aren't in the backup file."},
  shop:{lead:"Today's real profit, the courier's money and who still owes you.",
    steps:[["Write each sale","What the customer pays, the buying cost and the delivery cost. The profit shows while you type."],
      ["Add other costs","Facebook ads, packing and the like. They come out of the profit."],
      ["Follow the parcel","It's on the way until you tap <b>Delivered</b>, or <b>It came back</b>."],
      ["Get the courier's money","<b>Courier money</b> shows who owes you and how late it is. When it pays, tick the parcels."]],
    manage:[["Take your pay","<b>Owner took</b> moves money to you as one earning. <b>Put money in</b> does the opposite."],
      ["A customer owes","They're under <b>Customers who owe</b>, with a reminder to send."],
      ["Buying goods","Save it as <b>Goods bought</b>. It comes out of the business's money, not the profit."]],
    note:"Business money is never mixed with your own earnings, spending or net worth."},
  agentmode:{lead:"The agent looks through your entries to answer bigger questions.",
    steps:[["Ask","Like “ei mashe eto khoroch keno holo?”, or two questions at once."],
      ["It looks things up","You see each real step, and how many AI calls the answer took. Five at most."],
      ["You check","Several changes come as one list. Untick what you don't want."],
      ["You confirm","Nothing is saved until you do."]],
    manage:[["Goes to Google","The names, amounts and notes your question needs. On the free tier Google may use them to improve its products."],
      ["Never goes","Entries from live rooms, and the text of an SMS."],
      ["Small messages","“lunch 250” works as before, and only that message is sent."]],
    note:"It works with the Gemini engine."}
};
const CSS=`
.ipop{position:fixed;inset:0;z-index:30}
.ishade{position:absolute;inset:0;background:var(--scrim);touch-action:none}
.icard{position:absolute;overflow:hidden;border-radius:26px;background:linear-gradient(180deg,var(--sheet-2) 0%,var(--sheet) 60%);color:var(--ink);box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 18%,transparent)}
.icard.still{box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 18%,transparent),0 26px 50px -18px var(--shade)}
.icard:focus{outline:none}.icard:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
.iin{max-height:inherit;overflow:auto;overscroll-behavior:contain;padding:20px 20px 18px;display:flex;flex-direction:column;gap:16px;scrollbar-width:none}.iin::-webkit-scrollbar{display:none}
.iin.more{-webkit-mask-image:linear-gradient(#000 calc(100% - 54px),transparent);mask-image:linear-gradient(#000 calc(100% - 54px),transparent)}
.iin h2{margin:0;font-size:21px;font-weight:540;letter-spacing:-.02em;line-height:1.2;color:var(--ink)}
.ilead{margin:5px 0 0;font-size:16px;line-height:1.4;color:color-mix(in srgb,var(--muted) 45%,var(--ink))}
.isteps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.isteps li{position:relative;display:grid;grid-template-columns:30px minmax(0,1fr);gap:0 13px;padding-bottom:13px}.isteps li:last-child{padding-bottom:0}
.isteps li::before{content:"";position:absolute;left:14.5px;top:32px;bottom:2px;width:1px;background:color-mix(in srgb,var(--ink) 20%,transparent)}.isteps li:last-child::before{display:none}
.isteps i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:14.5px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 3px 6px -2px var(--shade)}
.isteps b.h{display:block;font-size:16.5px;font-weight:560;line-height:1.25;padding-top:4px;color:var(--ink)}
.iin p.x,.iin dd{margin:2px 0 0;font-size:15px;line-height:1.42;color:color-mix(in srgb,var(--muted) 70%,var(--ink))}
.iin p.x b,.iin dd b{font-weight:560;color:var(--ink)}
.ihd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px}.ihd .ilead{grid-column:1/-1}.ihd h2{align-self:center}
.ips{display:grid}.ips>*{grid-area:1/1;min-width:0}.ips>.off{visibility:hidden}
.iman{margin:0}.iman>div{padding:9px 0;border-top:1px solid var(--line)}.iman>div:first-child{border-top:0;padding-top:2px}
.iman dt{font-size:16px;font-weight:540;color:var(--ink)}
.ifoot{margin:0;padding-top:12px;border-top:1px solid var(--line);font-size:14.5px;line-height:1.42;color:var(--muted)}.ifoot b{font-weight:540;color:var(--ink)}
.ilit{position:absolute;display:grid;place-items:center;color:var(--metal-ink)}.ilit svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;border-radius:50%;background:var(--metal);box-shadow:var(--ivory)}
@media (min-width:640px){.iin{padding:24px 24px 20px}}`;
const EASE="cubic-bezier(.32,.72,0,1)",IN="cubic-bezier(.5,0,.6,1)",R=13;   // R: the "i" as a circle, where the card starts and ends
let cur=null;
const still=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
const html=(k,name)=>{const h=HOW[k],row=([t,x])=>`<div><dt>${t}</dt><dd>${x}</dd></div>`;
  return `<div class="ihd"><h2 id="iT">${name}</h2><button type="button" class="icon-btn" data-ix aria-label="Close">✕</button><p class="ilead">${h.lead}</p></div>
    <div class="seg" role="group" aria-label="Show"><button type="button" data-ip="0" aria-pressed="true">How it works</button><button type="button" data-ip="1" aria-pressed="false">Manage it</button></div>
    <div class="ips"><ol class="isteps">${h.steps.map(([t,x],i)=>`<li><i aria-hidden="true">${i+1}</i><div><b class="h">${t}</b><p class="x">${x}</p></div></li>`).join("")}</ol>
    <dl class="iman off">${h.manage.concat([["Turn it off","In More, <b>Choose features</b>."+(k==="agentmode"?"":" With saved entries it stays on, so nothing is hidden.")]]).map(row).join("")}</dl></div>
    <p class="ifoot">${h.note}</p>`};
/* Where the card goes: under the "i" or over it, whichever has room for all of it. When neither has, it lies across the "i",
   with room left outside to tap */
function place(card,b){
  const m=12,gap=6,W=innerWidth,H=innerHeight,w=Math.min(W-2*m,400),cx=b.left+b.width/2,cy=b.top+b.height/2;
  card.style.width=w+"px";card.style.maxHeight=Math.min(H-2*m,H-88)+"px";const h=card.offsetHeight,x=Math.max(m,Math.min(W-m-w,cx-w*.5));
  const under=H-m-(cy+R+gap),over=cy-R-gap-m;let y,up=false;
  if(h<=under)y=cy+R+gap;
  else if(h<=over){y=cy-R-gap-h;up=true}
  else{y=Math.max(m,Math.min(H-m-h,cy-h/2));up=cy>y+h/2}
  card.style.left=x+"px";card.style.top=y+"px";
  return{x,y,w,h,up,cx,cy,covers:cy>y-R&&cy<y+h+R};
}
// the card, small enough to be the "i": moved over it and cut to its circle
function shut(g){
  const dy=Math.min(0,g.cy-R-g.y)+Math.max(0,g.cy+R-(g.y+g.h)),t=g.cy-R-g.y-dy,l=g.cx-R-g.x;
  return{transform:`translate3d(0,${dy}px,0)`,clipPath:`inset(${t}px ${g.w-l-2*R}px ${g.h-t-2*R}px ${l}px round ${R}px)`};
}
const OPEN={transform:"translate3d(0,0,0)",clipPath:"inset(0px 0px 0px 0px round 26px)"};
function open(btn,k,name,segs){
  if(cur)close(true);if(!HOW[k])return;
  if(!document.getElementById("infoCss")){const s=document.createElement("style");s.id="infoCss";s.textContent=CSS;document.head.appendChild(s)}
  const el=document.createElement("div");el.className="ipop";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","iT");
  el.innerHTML=`<div class="ishade"></div><div class="icard" tabindex="0"><div class="iin">${html(k,name)}</div></div>`;
  const b=btn.getBoundingClientRect();document.body.appendChild(el);
  const card=el.querySelector(".icard"),inn=el.querySelector(".iin"),g=place(card,b);
  if(!g.covers){const x=document.createElement("span");x.className="ilit";x.setAttribute("aria-hidden","true");x.innerHTML=btn.innerHTML;   // the "i" itself stays lit beside its card
    Object.assign(x.style,{left:b.left+"px",top:b.top+"px",width:b.width+"px",height:b.height+"px"});el.appendChild(x)}
  if(segs)segs(el);
  const more=()=>inn.classList.toggle("more",inn.scrollHeight-inn.clientHeight-inn.scrollTop>4);inn.addEventListener("scroll",more,{passive:true});more();   // a short screen: what's cut off fades out
  btn.setAttribute("aria-expanded","true");
  cur={el,card,inn,btn,k,g};
  el.addEventListener("click",e=>{const p=e.target.closest("[data-ip]");if(!card.contains(e.target)||e.target.closest("[data-ix]"))return close();if(p)part(+p.dataset.ip,segs)});
  document.addEventListener("keydown",key,true);addEventListener("resize",gone);
  card.focus({preventScroll:true});
  const done=()=>card.classList.add("still");if(still())return done();
  const s=g.up?1:-1;   // the text comes from the side the "i" is on
  el.firstChild.animate([{opacity:0},{opacity:1}],{duration:320,easing:"ease-out"});
  card.animate([shut(g),OPEN],{duration:520,easing:EASE}).finished.then(done,()=>{});
  inn.animate([{transform:`translate3d(0,${s*g.h*.32}px,0)`,opacity:.2},{transform:"none",opacity:1}],{duration:560,easing:EASE});
}
// How it works or Manage it: they share one place, so the card keeps its size
function part(i,segs){
  const c=cur,[a,b]=c.el.querySelector(".ips").children,on=i?b:a,off=i?a:b;if(!on.classList.contains("off"))return;
  c.el.querySelectorAll("[data-ip]").forEach(x=>x.setAttribute("aria-pressed",String(+x.dataset.ip===i)));if(segs)segs(c.el);
  off.classList.add("off");on.classList.remove("off");if(!still())on.animate([{opacity:0,transform:`translate3d(${i?18:-18}px,0,0)`},{opacity:1,transform:"none"}],{duration:380,easing:EASE});
}
function close(now){
  if(!cur)return false;const c=cur;cur=null;
  document.removeEventListener("keydown",key,true);removeEventListener("resize",gone);
  // the page may have been drawn again under the card (a friend added a cost): the "i" is looked up again
  const btn=c.btn.isConnected?c.btn:[...document.querySelectorAll(`[data-info="${c.k}"]`)].find(x=>x.offsetWidth);
  if(btn){btn.setAttribute("aria-expanded","false");if(now!==true)btn.focus({preventScroll:true})}
  if(now===true||still()){c.el.remove();return true}
  c.el.inert=true;c.el.style.pointerEvents="none";c.card.classList.remove("still");
  const b=btn&&btn.getBoundingClientRect();if(b){c.g.cx=b.left+b.width/2;c.g.cy=b.top+b.height/2}
  const o={duration:380,easing:IN,fill:"forwards"};
  c.el.firstChild.animate([{opacity:1},{opacity:0}],o);
  c.inn.animate([{transform:"none",opacity:1},{transform:`translate3d(0,${(c.g.up?1:-1)*c.g.h*.42}px,0)`,opacity:.25}],o);
  const end=()=>{if(!c.el.isConnected)return;c.el.remove();if(btn&&btn.isConnected)btn.firstElementChild.animate([{transform:"scale(1)"},{transform:"scale(1.22)"},{transform:"scale(1)"}],{duration:320,easing:"ease-out"})};
  c.card.animate([OPEN,shut(c.g)],o).finished.then(end,end);setTimeout(end,600);
  return true;
}
const gone=()=>close(true);
// first in line for the keys, so Esc closes only this and not the sheet under it, and Tab stays in here
function key(e){
  if(e.key==="Escape"){e.stopImmediatePropagation();e.preventDefault();close()}
  else if(e.key==="Tab"&&cur){e.preventDefault();const l=[cur.card,...cur.el.querySelectorAll("button")],i=l.indexOf(document.activeElement);l[(i+(e.shiftKey?-1:1)+l.length)%l.length].focus()}
}
return{open,close,HOW,get isOpen(){return!!cur}};
})();
