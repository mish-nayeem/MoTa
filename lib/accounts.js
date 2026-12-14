/* MoTa accounts: where your money sits (cash, mobile banking, bank, credit card, savings), transfers between
   them, credit card dues and EMIs. Pure functions in integer poisha, shared by the app (browser global
   MoTaAccounts) and the tests (Node).

   An account's balance = its opening amount + what came in − what went out:
   - earnings and loans received with accountId add to it; expenses and loans given with accountId take from it
   - a repayment with accountId: money paid back to you adds to it, money you pay back takes from it
   - a transfer takes from `from` and adds to `to` (it is not income or spending, so totals don't change)
   - an EMI on a credit card adds one installment to the card's due each month, on the first installment's day
   A credit card's balance is normally below zero: what you owe on it (the due). */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAccounts=factory()})(this,function(){
"use strict";
const P=v=>Math.round((+v||0)*100);
const KINDS=[["cash","Cash"],["mfs","Mobile banking"],["bank","Bank"],["card","Credit card"],["savings","Savings & FDR"]];
const KIND_LABEL=Object.fromEntries(KINDS);
const SPENDABLE=["cash","mfs","bank"];
const IN_TYPES=["earning","loanIn"],OUT_TYPES=["micro","macro","loanOut"];
const pad=n=>String(n).padStart(2,"0");
const daysInMonth=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();   // m is 1–12
const daysBetween=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);

// "YYYY-MM-DD" moved by k months; the day is kept, or the month's last day if the month is shorter
function addMonths(date,k){
  let[y,m,d]=date.split("-").map(Number);m+=k;
  y+=Math.floor((m-1)/12);m=((m-1)%12+12)%12+1;
  return y+"-"+pad(m)+"-"+pad(Math.min(d,daysInMonth(y,m)));
}
// the first date on or after `today` that falls on day `d` of a month (clamped in short months)
function nextDay(d,today){
  d=Math.floor(+d||0);if(d<1||d>31)return "";
  const[y,m]=today.split("-").map(Number),on=(y,m)=>y+"-"+pad(m)+"-"+pad(Math.min(d,daysInMonth(y,m)));
  const t=on(y,m);return t>=today?t:(m===12?on(y+1,1):on(y,m+1));
}

/* EMI {amount: monthly installment, months, date: first installment}. Installments due on or before today
   count as paid (billed). */
function emiStatus(e,today){
  const n=Math.max(0,Math.floor(+e.months||0)),mP=P(e.amount);
  let paid=0;if(e.date)while(paid<n&&addMonths(e.date,paid)<=today)paid++;
  return{months:n,paid,left:n-paid,monthlyP:mP,totalP:mP*n,billedP:mP*paid,leftP:mP*(n-paid),
    next:e.date&&paid<n?addMonths(e.date,paid):"",end:e.date&&n?addMonths(e.date,n-1):"",done:paid>=n};
}

// accountId → money in, money out and EMI installments billed, from every entry that names the account
function flows(entries,today){
  const f={},at=id=>f[id]||(f[id]={inP:0,outP:0,emiP:0});
  for(const e of entries||[]){
    if(!e)continue;
    if(e.accountId&&IN_TYPES.includes(e.type))at(e.accountId).inP+=P(e.amount);
    else if(e.accountId&&OUT_TYPES.includes(e.type))at(e.accountId).outP+=P(e.amount);
    else if(e.type==="transfer"){if(e.from)at(e.from).outP+=P(e.amount);if(e.to)at(e.to).inP+=P(e.amount)}
    else if(e.type==="emi"&&e.cardId)at(e.cardId).emiP+=emiStatus(e,today).billedP;
    // a repayment that names an account: money back from a loan you gave comes in; paying back a loan you took goes out
    if((e.type==="loanOut"||e.type==="loanIn")&&Array.isArray(e.repayments))for(const r of e.repayments)
      if(r&&r.accountId){if(e.type==="loanOut")at(r.accountId).inP+=P(r.amount);else at(r.accountId).outP+=P(r.amount)}
  }
  return f;
}
const NONE={inP:0,outP:0,emiP:0};

function cardDates(a,today){
  const nextBill=nextDay(a.billDay,today),nextDue=nextDay(a.dueDay,today);
  return{nextBill,nextDue,daysToDue:nextDue?daysBetween(today,nextDue):null};
}

/* Every account with its balance; cards also get due, limit, available (limit − due − EMI still to be billed)
   and their next bill and pay-by dates. Totals: spendable (cash, mobile, bank), savings, cards (negative when
   you owe), EMIs still to pay, and their sum. */
function summarize(entries,today){
  const f=flows(entries,today);
  const emis=(entries||[]).filter(e=>e&&e.type==="emi").map(e=>Object.assign({entry:e},emiStatus(e,today)));
  const rows=(entries||[]).filter(e=>e&&e.type==="account").map(a=>{
    const x=f[a.id]||NONE,balP=P(a.opening)+x.inP-x.outP-x.emiP;
    const r={id:a.id,account:a,kind:a.kind,name:a.name||"",balP,inP:x.inP,outP:x.outP,emiP:x.emiP};
    if(a.kind==="card"){
      const limitP=P(a.limit),dueP=Math.max(0,-balP),emiLeftP=emis.filter(m=>m.entry.cardId===a.id).reduce((s,m)=>s+m.leftP,0);
      Object.assign(r,{limitP,dueP,emiLeftP,availP:limitP?limitP-dueP-emiLeftP:null},cardDates(a,today));
    }
    return r;
  });
  const total=ks=>rows.filter(r=>ks.includes(r.kind)).reduce((s,r)=>s+r.balP,0);
  const spendP=total(SPENDABLE),savingsP=total(["savings"]),cardP=total(["card"]),emiLeftP=emis.reduce((s,m)=>s+m.leftP,0);
  return{rows,emis,spendP,savingsP,cardP,emiLeftP,netP:spendP+savingsP+cardP-emiLeftP};
}

// the opening amount that makes the account's balance come out at wantP (to set "balance now")
function openingFor(id,wantP,entries,today){
  const x=flows(entries,today)[id]||NONE;
  return(wantP-x.inP+x.outP+x.emiP)/100;
}

// a fee as a percentage of the amount, to the poisha (2,000 at 1.85% → 37)
const feeFor=(amount,pct)=>Math.round(P(amount)*(+pct||0)/100)/100;

/* What moved in or out of one account, newest first: {entry, date, p (+ in, − out), emi (installment number)} */
function movements(id,entries,today){
  const out=[];
  for(const e of entries||[]){
    if(!e)continue;
    if(e.accountId===id&&IN_TYPES.includes(e.type))out.push({entry:e,date:e.date||"",p:P(e.amount)});
    else if(e.accountId===id&&OUT_TYPES.includes(e.type))out.push({entry:e,date:e.date||"",p:-P(e.amount)});
    else if(e.type==="transfer"&&(e.from===id||e.to===id)){
      if(e.from===id)out.push({entry:e,date:e.date||"",p:-P(e.amount)});
      if(e.to===id)out.push({entry:e,date:e.date||"",p:P(e.amount)});
    }else if(e.type==="emi"&&e.cardId===id&&e.date){
      const s=emiStatus(e,today);
      for(let k=0;k<s.paid;k++)out.push({entry:e,date:addMonths(e.date,k),p:-s.monthlyP,emi:k+1});
    }
    if((e.type==="loanOut"||e.type==="loanIn")&&Array.isArray(e.repayments))for(const r of e.repayments)
      if(r&&r.accountId===id)out.push({entry:e,date:r.date||"",p:e.type==="loanOut"?P(r.amount):-P(r.amount),repay:true});
  }
  return out.sort((a,b)=>b.date.localeCompare(a.date)||(+b.entry.createdAt||0)-(+a.entry.createdAt||0));
}

return{KINDS,KIND_LABEL,SPENDABLE,addMonths,nextDay,emiStatus,flows,summarize,openingFor,feeFor,movements,cardDates};
});
