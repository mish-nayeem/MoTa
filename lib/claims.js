/* MoTa Office claims: what someone paid for the office and gets back. Pure functions shared by the screens
   (lib/claims-ui.js, browser global MoTaClaims) and the tests (Node).
   A claim is money the office owes, so it's kept as money lent, {type:"loanOut", claim:true, party: who pays it back, desc, cat,
   photo}: it leaves the account it was paid from, never counts as spending, shows in what's owed to you, and comes back as
   repayments. "My own cost" turns it into an ordinary expense, and the other way round. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"));else root.MoTaClaims=factory(root.MoTaAgent)})(this,function(core){
"use strict";
const P=core.entryPoisha,left=core.outstandingPoisha,paid=core.repaidPoisha,OFFICE="Office";
const isClaim=e=>!!e&&e.type==="loanOut"&&e.claim===true;
const drop=(d,ks)=>{ks.forEach(k=>delete d[k]);return d};

// what the expense form wrote → a claim (x: the claim it was, when one is changed)
function toClaim(d,who,photo,x){
  const c=drop(Object.assign({},x&&isClaim(x)?x:{},d),["id","photo"]),name=String(who||"").trim()||OFFICE;
  Object.assign(c,{type:"loanOut",claim:true,party:name.slice(0,60),returnDate:""});if(photo)c.photo=photo;
  c.settled=P(c)>0&&paid(c)>=P(c);return c;
}
// the office won't pay it, or not all of it: what's left is my own cost, and what was paid back stays a claim
function toOwn(c,kind){
  const p=paid(c),rest=P(c)-p,own=drop(Object.assign({},c),["id","claim","party","returnDate","settled","repayments","photo"]);
  Object.assign(own,{type:kind||(c.expr?"micro":"macro"),amount:rest/100});if(own.type==="micro")own.expr=p?String(own.amount):c.expr||String(own.amount);else delete own.expr;
  return{own:rest>0?own:null,claim:p?drop(Object.assign({},c,{amount:p/100,settled:true}),["id","expr"]):null};
}
// money came back: into an account or not, all of it or a part
function receive(c,{amount,date,accountId,now}){
  const r={date,amount,createdAt:now};if(accountId)r.accountId=accountId;
  const d=drop(Object.assign({},c,{repayments:(c.repayments||[]).concat([r])}),["id"]);d.settled=paid(d)>=P(d);return d;
}
const days=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);
/* everything at once: what's still to come (oldest first), what came back (latest first), and how long the oldest waits */
function summary(entries,today){
  const all=(entries||[]).filter(isClaim),last=c=>(c.repayments||[]).map(r=>r.date||"").sort().pop()||c.date||"";
  const open=all.filter(c=>left(c)>0).sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.createdAt||0)-(b.createdAt||0)),done=all.filter(c=>left(c)<=0).sort((a,b)=>last(b).localeCompare(last(a)));
  const m=today.slice(0,7),gotP=all.reduce((t,c)=>t+(c.repayments||[]).filter(r=>(r.date||"").slice(0,7)===m).reduce((u,r)=>u+P(r),0),0);
  return{open,done,leftP:open.reduce((t,c)=>t+left(c),0),gotP,days:open.length&&open[0].date?Math.max(0,days(open[0].date,today)):0,last};
}
const MON="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),short=d=>d?+d.slice(8,10)+" "+MON[+d.slice(5,7)-1]:"";
// the list to send to the office
function listText(open){
  const tk=core.fmtTk;
  return"Expense claim\n"+open.map((c,i)=>(i+1)+". "+[short(c.date),c.desc||"Cost"].filter(Boolean).join(", ")+": "+tk(left(c))+(paid(c)?" (of "+tk(P(c))+")":"")+(c.photo?", receipt kept":"")).join("\n")+"\nTotal: "+tk(open.reduce((t,c)=>t+left(c),0));
}
return{OFFICE,isClaim,toClaim,toOwn,receive,summary,listText,left,paid};
});
