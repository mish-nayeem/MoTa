/* MoTa Online business: for people who sell on Facebook or Instagram. Pure functions shared by the screens (lib/shop-ui.js,
   browser global MoTaShop) and the tests (Node). Business money is kept apart from your own: sales and business costs are kinds
   of entry that no personal total counts.
     sale:     {type:"sale", name, party, amount (what the customer pays, delivery included), cost (buying), ship (delivery),
                via ("" by hand, or the courier), state: "sent" on the way | "done" delivered | "back" returned, doneOn,
                repayments: what the customer paid you, paidOut: the day the courier paid you}
     shopcost: {type:"shopcost", cat, amount, desc}; Goods and Start change the business's money but not its profit: a sale has
               its own buying cost, and Start is what the business had before MoTa. paidBy ("Nayeem 500, Rafi 300") names the
               partners who paid it from their own pockets; without it, the business's money paid.
     shopteam: {type:"shopteam", members:[{name, pct}], payments:[{from, to, amount, date}]}: the partners, at most one of these.
               What they paid is shared by their percentages with the project engine (lib/project.js), like a split bill.
   Money between the two is one ordinary entry of yours with a mark: an earning with shop:"took" (Owner took), or an
   expense with shop:"put" (you put your own money in). */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"),require("./project.js"));else root.MoTaShop=factory(root.MoTaAgent,root.MoTaProject)})(this,function(core,project){
"use strict";
const P=core.entryPoisha,got=core.repaidPoisha,p=v=>Math.round((+v||0)*100);
const COURIERS=["Pathao","Steadfast","RedX"],CATS=[["Ads","Facebook ads"],["Packing","Packing"],["Other","Other cost"],["Goods","Goods bought"]],LATE=3;
const sales=l=>(l||[]).filter(e=>e&&e.type==="sale"),costs=l=>(l||[]).filter(e=>e&&e.type==="shopcost");

// what one sale earned: one that came back earns only what the customer paid before, less the delivery
const profitP=s=>s.state==="back"?got(s)-p(s.ship):P(s)-p(s.cost)-p(s.ship);
// what the customer still owes you: only for what you gave by hand. With a courier, the courier collects it
const owesP=s=>s.via||s.state==="back"?0:Math.max(0,P(s)-got(s));
// what a courier has to pay you for a parcel: what it collected less its charge; below zero for one that came back
const courierP=s=>!s.via||s.state==="sent"||s.paidOut?0:(s.state==="back"?0:P(s)-got(s))-p(s.ship);
const byCourier=s=>!!s.via&&s.state!=="sent"&&!s.paidOut;

/* one day, a month, or any dates: what was sold, what it cost and what's left */
function totals(entries,from,to){
  const on=e=>e.date>=from&&e.date<=to,S=sales(entries).filter(on),K=costs(entries).filter(on),sum=(l,f)=>l.reduce((t,x)=>t+f(x),0),of=c=>sum(K.filter(x=>x.cat===c),P);
  const kept=S.filter(s=>s.state!=="back"),t={n:kept.length,back:S.length-kept.length,soldP:sum(kept,P)+sum(S.filter(s=>s.state==="back"),got),costP:sum(kept,s=>p(s.cost)),shipP:sum(S,s=>p(s.ship)),adsP:of("Ads"),packP:of("Packing"),otherP:of("Other")+of("Courier")};
  t.profitP=sum(S,profitP)-t.adsP-t.packP-t.otherP;t.wayP=sum(S.filter(s=>s.via&&s.state==="sent"),profitP);return t;
}
/* the business's own money: what came in less what went out, with what you took and what you put in */
function money(entries){
  let P0=0;const t={tookP:0,putP:0};
  for(const s of sales(entries)){P0+=got(s);if(s.via){if(s.paidOut)P0+=(s.state==="back"?0:P(s)-got(s))-p(s.ship)}else P0-=p(s.ship)}
  for(const c of costs(entries))P0+=c.cat==="Start"?P(c):c.paidBy?0:-P(c);   // a partner's own pocket isn't the business's money
  for(const e of entries||[])if(e&&e.shop==="took"&&e.type==="earning")t.tookP+=P(e);else if(e&&e.shop==="put"&&(e.type==="macro"||e.type==="micro"))t.putP+=P(e);
  t.leftP=P0+t.putP-t.tookP;return t;
}
const days=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);
/* delivered but not paid out, by courier, the longest wait first. after(name): how many days it usually takes to pay */
function couriers(entries,today,after){
  const by=new Map();for(const s of sales(entries))if(byCourier(s)){if(!by.has(s.via))by.set(s.via,[]);by.get(s.via).push(s)}
  return[...by].map(([name,list])=>{list.sort((a,b)=>String(a.doneOn||a.date).localeCompare(String(b.doneOn||b.date)));
    const paying=list.filter(s=>courierP(s)>0),old=paying.length?Math.max(0,days(paying[0].doneOn||paying[0].date,today)):0;
    return{name,list,P:list.reduce((t,s)=>t+courierP(s),0),old,late:Math.max(0,old-(after?after(name):LATE))}}).sort((a,b)=>b.late-a.late||b.old-a.old||b.P-a.P);
}
// customers who still owe, the most first
function owing(entries){
  const by=new Map();for(const s of sales(entries))if(owesP(s)>0){const k=(s.party||"").trim().toLowerCase();if(!by.has(k))by.set(k,{name:(s.party||"").trim(),list:[]});by.get(k).list.push(s)}
  return[...by.values()].map(x=>Object.assign(x,{P:x.list.reduce((t,s)=>t+owesP(s),0),list:x.list.sort((a,b)=>a.date.localeCompare(b.date))})).sort((a,b)=>b.P-a.P);
}
const way=entries=>sales(entries).filter(s=>s.via&&s.state==="sent").sort((a,b)=>a.date.localeCompare(b.date)||(a.createdAt||0)-(b.createdAt||0));
const strip=e=>{const d=Object.assign({},e);delete d.id;return d};

// the courier paid for these parcels. When it sent less than expected, the difference is its extra charge, a cost of that day
function payout(list,sentP,date,now){
  const want=list.reduce((t,s)=>t+courierP(s),0),less=want-sentP;
  if(less<0)return{error:"more",wantP:want};
  return{sets:list.map(s=>[s.id,Object.assign(strip(s),{paidOut:date})]),cost:less?{type:"shopcost",cat:"Courier",amount:less/100,date,desc:(list[0].via||"Courier")+" charges",createdAt:now}:null};
}
// a customer paid: it goes to their oldest sale first
function receive(list,amtP,date,now){
  const sets=[];let left=amtP;for(const s of list){const x=Math.min(left,owesP(s));if(x<=0)continue;left-=x;sets.push([s.id,Object.assign(strip(s),{repayments:(s.repayments||[]).concat([{date,amount:x/100,createdAt:now}])})])}return sets;
}
// things sold lately, to write the next sale with one tap: the latest price and cost of each
function usual(entries,n){const seen=new Set(),out=[];for(const s of sales(entries).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))){const k=(s.name||"").trim().toLowerCase();if(!k||seen.has(k))continue;seen.add(k);out.push(s);if(out.length>=(n||4))break}return out}
const viaOf=entries=>[...new Set([...COURIERS,...sales(entries).map(s=>s.via).filter(Boolean)])];

const MON="January February March April May June July August September October November December".split(" ");
// a polite message for a customer, like the one for a loan
function remind(x,today){
  const tk=core.fmtTk,one=x.list.length===1,d=s=>+s.date.slice(8,10)+" "+MON[+s.date.slice(5,7)-1];
  return "Assalamu alaikum"+(x.name?" "+x.name:"")+". "+(one?x.list[0].name+" ("+d(x.list[0])+") er "+tk(x.P)+" ekhono baki ache.":"Apnar order gulor "+tk(x.P)+" ekhono baki ache:\n"+x.list.map(s=>s.name+", "+d(s)+": "+tk(owesP(s))).join("\n"))+"\nSomoy kore pathiye dile khub upokar hoy. Dhonnobad.";
}
// what "Other cost" was for before ("Shop rent"), the most used first
function others(list){const m=new Map();costs(list).forEach(c=>{const n=String(c.desc||"").trim(),k=n.toLowerCase();if(c.cat!=="Other"||!n||n.length>30)return;const x=m.get(k);if(x)x.n++;else m.set(k,{n:1,name:n})});return[...m.values()].sort((a,b)=>b.n-a.n).map(x=>x.name)}
/* ---------- partners: what each paid from their own pocket, against their percentage of it all ---------- */
const team=l=>(l||[]).find(e=>e&&e.type==="shopteam")||null,low=x=>String(x||"").trim().toLowerCase();
const payers=c=>project.payersOf(c.paidBy,c.amount).list;
function partners(entries){
  const t=team(entries);if(!t)return null;
  const items=costs(entries).filter(c=>c.paidBy),c=project.calc({members:t.members,payments:t.payments,items:items.map(k=>({cat:k.cat,label:k.desc,amount:k.amount,paidBy:k.paidBy}))});
  return{team:t,items,totalP:c.totalP,rows:c.rows,due:project.settle(c.rows)};
}
/* the partners as they were written, checked: rows [{name, pct ("" shares what's left)}] -> {members} or {error} */
function readTeam(rows){
  const l=rows.map(r=>({name:String(r.name||"").replace(/\s+/g," ").trim(),pct:String(r.pct==null?"":r.pct).replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6)).replace("%","").trim()})).filter(r=>r.name||r.pct),seen=new Set();
  for(const r of l){
    if(!r.name)return{error:"Write a name next to "+r.pct+"%."};
    if(/[,\d]$|,/.test(r.name))return{error:"“"+r.name+"”: a name can't have a comma or end with a number."};
    if(seen.has(low(r.name)))return{error:"“"+r.name+"” is there twice."};seen.add(low(r.name));
    if(r.pct!==""&&!(+r.pct>=0&&+r.pct<=100))return{error:"Write "+r.name+"'s percent as a number, like 40."};
  }
  if(l.length<2)return{error:"Write at least two partners."};
  const members=l.map(r=>({name:r.name,pct:r.pct===""?null:+r.pct})),d=project.describeSplit(members);
  return d.ok?{members,text:d.text}:{error:d.text};
}
// partners were given other names (was -> now): the costs and payments that name them follow. Returns [[id, entry]] to save
function renamed(entries,members,names){
  const to=x=>names[low(x)]||x,t=team(entries),sets=[],now=l=>l.map(x=>to(x.name)+" "+x.P/100).join(", ");
  if(!Object.keys(names).length)return sets;
  for(const c of costs(entries))if(c.paidBy){const l=payers(c);if(l.some(x=>names[low(x.name)]))sets.push([c.id,Object.assign(strip(c),{paidBy:l.length===1?to(l[0].name):now(l)})])}
  sets.push([t.id,Object.assign(strip(t),{members,payments:(t.payments||[]).map(x=>Object.assign({},x,{from:to(x.from),to:to(x.to)}))})]);return sets;
}
return{COURIERS,CATS,LATE,team,payers,partners,readTeam,renamed,others,profitP,owesP,courierP,totals,money,couriers,owing,way,payout,receive,usual,viaOf,remind,sales,costs};
});
