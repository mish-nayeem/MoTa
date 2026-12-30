/* MoTa history: every entry as statement rows (earnings, expenses, loans with their repayments, projects),
   filtered by period and type, with totals in integer poisha. Pure functions shared by the app (browser global
   MoTaHistory) and the tests (Node). */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"));else root.MoTaHistory=factory(root.MoTaAgent)})(this,function(core){
"use strict";
const ep=core.entryPoisha;
const KIND_LABEL={earning:"Earning",micro:"Micro expense",macro:"Macro expense",loanOut:"Loan given",loanIn:"Loan taken",
  repayIn:"Repayment in",repayOut:"Repayment out",project:"Project"};
// which filter each row kind belongs to
const KIND_TYPE={earning:"earning",micro:"expense",macro:"expense",loanOut:"loan",loanIn:"loan",repayIn:"loan",repayOut:"loan",project:"project"};
const TYPES=["all","earning","expense","loan","project"];

/* Every entry becomes one row; each loan repayment is its own row on its own date.
   dir: "in" = money came to you, "out" = money left you, null = shared project cost (not your own spending, same as Home). */
function buildRows(entries){
  const rows=[],projects={};
  for(const e of entries||[])if(e&&e.type==="project")projects[e.id]=e;
  for(const e of entries||[]){
    if(!e||typeof e!=="object")continue;
    const base={id:e.id,date:e.date||"",createdAt:+e.createdAt||0,acct:e.accountId||""};
    if(e.type==="earning"){
      const p=e.projectId&&projects[e.projectId];
      rows.push(Object.assign(base,{key:e.id,kind:"earning",dir:"in",poisha:ep(e),title:e.desc||"Earning",
        sub:[e.party?"From "+e.party:"",p?"Project: "+(p.name||""):""].filter(Boolean).join(" · ")}));
    }else if(e.type==="micro"||e.type==="macro"){
      rows.push(Object.assign(base,{key:e.id,kind:e.type,dir:"out",poisha:ep(e),title:e.desc||"Expense",
        sub:e.type==="micro"&&e.expr&&e.expr!==String(e.amount)?e.expr:""}));
    }else if(e.type==="loanIn"||e.type==="loanOut"){
      const given=e.type==="loanOut",party=e.party||"—";
      const open=core.outstandingPoisha(e),repaid=core.repaidPoisha(e);
      const status=e.settled?"Returned":repaid>0?core.fmtTk(open)+" left":"Open";
      rows.push(Object.assign(base,{key:e.id,kind:e.type,dir:given?"out":"in",poisha:ep(e),
        title:e.claim?e.desc||"Office claim":(given?"Loan to ":"Loan from ")+party,status:e.claim&&e.settled?"Paid back":status,label:e.claim?"Office claim":"",
        sub:[e.claim?party+" pays it back":e.desc||"",e.returnDate?"Return by "+fmtDate(e.returnDate):""].filter(Boolean).join(" · ")}));
      (e.repayments||[]).forEach((r,i)=>{
        if(!r)return;
        rows.push({id:e.id,key:e.id+"#"+i,date:r.date||"",createdAt:+r.createdAt||0,kind:given?"repayIn":"repayOut",dir:given?"in":"out",
          poisha:ep(r),title:given?"Repayment from "+party:"Repayment to "+party,sub:e.claim?"Office claim: "+(e.desc||""):e.desc?"Loan: "+e.desc:"",label:e.claim?"Claim paid back":""});
      });
    }else if(e.type==="project"){
      const items=e.items||[],members=(e.members||[]).map(m=>m&&m.name).filter(Boolean);
      rows.push(Object.assign(base,{key:e.id,kind:"project",dir:null,poisha:core.sumPoisha(items),title:e.name||"Project",
        sub:[items.length+(items.length===1?" cost":" costs"),members.length?"Split: "+members.join(", "):""].filter(Boolean).join(" · ")}));
    }
  }
  return rows;
}

/* period: {from,to} as YYYY-MM-DD, either may be empty (open-ended). With any bound set, undated rows are left out. */
function inPeriod(r,from,to){
  if(!from&&!to)return true;
  if(!r.date)return false;
  return(!from||r.date>=from)&&(!to||r.date<=to);
}
function filterRows(rows,{from="",to="",type="all"}={}){
  if(from&&to&&from>to)[from,to]=[to,from];
  return rows.filter(r=>inPeriod(r,from,to)&&(type==="all"||KIND_TYPE[r.kind]===type));
}
// newest first by default; same-day rows keep the order they were written in
function sortRows(rows,order="desc"){
  const k=order==="asc"?1:-1;
  return rows.slice().sort((a,b)=>{
    if(a.date!==b.date){if(!a.date)return 1;if(!b.date)return -1;return k*a.date.localeCompare(b.date)}
    return k*(a.createdAt-b.createdAt)||a.key.localeCompare(b.key);
  });
}
function totals(rows){
  const t={earned:0,micro:0,macro:0,spent:0,saved:0,loanGiven:0,loanTaken:0,repaidIn:0,repaidOut:0,project:0,in:0,out:0,count:rows.length};
  const field={earning:"earned",micro:"micro",macro:"macro",loanOut:"loanGiven",loanIn:"loanTaken",repayIn:"repaidIn",repayOut:"repaidOut",project:"project"};
  for(const r of rows){t[field[r.kind]]+=r.poisha;if(r.dir==="in")t.in+=r.poisha;else if(r.dir==="out")t.out+=r.poisha}
  t.spent=t.micro+t.macro;t.saved=t.earned-t.spent;
  return t;
}
// rows (already sorted) -> [{month:"YYYY-MM" or "", rows, in, out}] in the same order
function groupByMonth(rows){
  const groups=[];let g=null;
  for(const r of rows){
    const m=r.date.slice(0,7);
    if(!g||g.month!==m){g={month:m,rows:[],in:0,out:0};groups.push(g)}
    g.rows.push(r);if(r.dir==="in")g.in+=r.poisha;else if(r.dir==="out")g.out+=r.poisha;
  }
  return groups;
}
const MONTHS_L=["January","February","March","April","May","June","July","August","September","October","November","December"];
const MONTHS=MONTHS_L.map(m=>m.slice(0,3));
function fmtDate(d){return d&&core.validISO(d)?+d.slice(8,10)+" "+MONTHS[+d.slice(5,7)-1]+" "+d.slice(0,4):"—"}
function monthLabel(m){return m?MONTHS_L[+m.slice(5,7)-1]+" "+m.slice(0,4):"No date"}
function lastDayOfMonth(m){const[y,mo]=m.split("-").map(Number);return m+"-"+String(new Date(y,mo,0).getDate()).padStart(2,"0")}
// view settings -> {from,to,label}
function periodRange({period="all",month="",from="",to=""}){
  if(period==="month"&&/^\d{4}-\d{2}$/.test(month))return{from:month+"-01",to:lastDayOfMonth(month),label:monthLabel(month)};
  if(period==="custom"){
    if(from&&to&&from>to)[from,to]=[to,from];
    const label=from&&to?fmtDate(from)+" – "+fmtDate(to):from?"From "+fmtDate(from):to?"Up to "+fmtDate(to):"All time";
    return{from,to,label};
  }
  return{from:"",to:"",label:"All time"};
}

/* Spreadsheet export (opens in Excel, Google Sheets, Numbers). One row per statement row; amounts are plain numbers
   in taka so they can be summed. Starts with a byte-order mark so Excel reads Bangla text as UTF-8. */
// a text cell that starts with = + - @ (or a tab/return) would run as a formula in Excel: a leading ' keeps it text
function csvCell(v){
  let s=v==null?"":String(v);
  if(typeof v==="string"&&/^[=+\-@\t\r]/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
const taka=p=>(p/100).toFixed(2);
const CSV_HEAD=["Date","Type","Details","Note","Status","Account","Money in (BDT)","Money out (BDT)","Not counted (BDT)"];
// accountName(id) -> name, for rows linked to an account; say(text) -> the app's own words in the language it's set to
function toCSV(rows,{accountName,say=s=>s}={}){
  const lines=[CSV_HEAD.map(h=>csvCell(say(h))).join(",")];
  for(const r of rows){
    lines.push([r.date||"",say(r.label||KIND_LABEL[r.kind]||r.kind),say(r.title||""),(r.sub||"").split(" · ").map(say).join(" · "),say(r.status||""),r.acct&&accountName?say(accountName(r.acct)||""):"",
      r.dir==="in"?taka(r.poisha):"",r.dir==="out"?taka(r.poisha):"",r.dir==null?taka(r.poisha):""].map(csvCell).join(","));
  }
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
}
return{KIND_LABEL,KIND_TYPE,TYPES,buildRows,filterRows,sortRows,totals,groupByMonth,periodRange,fmtDate,monthLabel,lastDayOfMonth,csvCell,toCSV};
});
