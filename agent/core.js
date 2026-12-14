/* MoTa agent core: intent schema, validation, drafts, queries and ledger writes.
   Pure functions shared by the app (browser global MoTaAgent) and the local agent service (Node).
   The model only ever produces an intent; everything that touches money is decided here. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAgent=factory()})(this,function(){
"use strict";

/* ---------- money: integer poisha everywhere ---------- */
const MAX_POISHA=1e13; // 100 billion taka
function toPoisha(x){
  if(typeof x!=="number"||!Number.isFinite(x))return NaN;
  const p=Math.round(x*100);
  if(Math.abs(x*100-p)>1e-6)return NaN; // more than 2 decimals
  return p;
}
// stored amounts may carry float noise from older entries, so round each one to poisha
const entryPoisha=e=>Math.round((+(e&&e.amount)||0)*100);
const sumPoisha=list=>list.reduce((s,e)=>s+entryPoisha(e),0);
function parseExprPoisha(str){
  const s=normDigits(String(str??"")).replace(/,/g,"").trim();
  if(!/^[-+]?\s*\d*\.?\d+(\s*[-+]\s*\d*\.?\d+)*$/.test(s))return NaN;
  let t=0,bad=false;
  s.replace(/([-+]?)\s*(\d*\.?\d+)/g,(_,sg,n)=>{const p=toPoisha(parseFloat(n));if(isNaN(p))bad=true;t+=(sg==="-"?-1:1)*p});
  return bad?NaN:t;
}
const fmtTk=p=>"৳"+(p/100).toLocaleString("en-IN",{maximumFractionDigits:2});

/* ---------- text ---------- */
function normDigits(s){return String(s??"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6))}
const MULT=/(\d)\s*k\b|hazar|hajar|হাজার|thousand|lakh|lac|লাখ|লক্ষ|crore|koti|কোটি/i;
function numbersIn(text){return (normDigits(text).replace(/(\d),(\d)/g,"$1$2").match(/\d+(?:\.\d+)?/g)||[]).map(Number)}
// true when the amount (in poisha) was actually written by the user, directly or as N thousand/lakh/crore
function amountMentioned(p,texts){
  const all=texts.join("\n"),nums=numbersIn(all),hasMult=MULT.test(all);
  return nums.some(n=>{
    const c=[n];if(hasMult)c.push(n*1000,n*1e5,n*1e7);
    return c.some(v=>Math.round(v*100)===p);
  });
}

/* ---------- dates (app timezone = the browser's local time, same as the rest of MoTa) ---------- */
const ISO_RE=/^\d{4}-\d{2}-\d{2}$/;
function validISO(s){
  if(typeof s!=="string"||!ISO_RE.test(s))return false;
  const[y,m,d]=s.split("-").map(Number),dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function addDays(iso,n){const[y,m,d]=iso.split("-").map(Number);return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10)}
function localToday(now){const d=now||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
const DATE_WORDS={
  today:/\b(today|aj|aaj|ajk[e]?|aajke)\b|আজ/i,
  yesterday:/\b(yesterday|gotokal|gotkal|goto\s*kal|gotokaal)\b|গতকাল|গত\s*কাল/i,
  day_before_yesterday:/\b(porshu|porsu|day before yesterday)\b|পরশু/i
};
// resolve the model's date token; only accept it if the user actually said something that supports it
function resolveDate(tok,texts,today){
  if(tok==null)return null;
  const all=texts.join("\n");
  if(tok in DATE_WORDS){
    if(!DATE_WORDS[tok].test(all))return null;
    return addDays(today,{today:0,yesterday:-1,day_before_yesterday:-2}[tok]);
  }
  if(validISO(tok)&&numbersIn(all).includes(+tok.slice(8,10)))return tok;
  return null;
}

/* ---------- intent schema (AI-003) ---------- */
const ACTIONS=["add_earning","add_expense","add_loan_given","add_loan_taken","loan_repayment","add_project_cost","add_project_income","query","cancel","help","unsupported"];
const PERIODS=["today","yesterday","this_week","last_week","this_month","last_month","this_year","custom"];
const UNSUPPORTED=["transfer","task","recurring","budget","account_balance","receivable","delete_or_edit","other"];
const FIELDS={
  action:{enum:ACTIONS,required:true},
  amount:{type:"number"},
  amount_expr:{type:"string",max:200},
  date:{type:"string",max:20},
  description:{type:"string",max:200},
  person:{type:"string",max:80},
  expense_kind:{enum:["micro","macro"]},
  project:{type:"string",max:120},
  category:{type:"string",max:60},
  paid_by:{type:"string",max:80},
  return_date:{type:"string",max:20},
  repay_full:{type:"boolean"},
  loan_direction:{enum:["given","taken"]},
  account:{type:"string",max:60},
  query_kind:{enum:["summary","money_left","loans","project_profit"]},
  period:{enum:PERIODS},
  period_from:{type:"string",max:10},
  period_to:{type:"string",max:10},
  unsupported_kind:{enum:UNSUPPORTED}
};
const INTENT_JSON_SCHEMA={type:"object",additionalProperties:false,required:Object.keys(FIELDS),
  properties:Object.fromEntries(Object.entries(FIELDS).map(([k,f])=>[k,f.enum?{enum:f.required?f.enum:[...f.enum,null]}:{type:[f.type,"null"]}]))};

// model output is untrusted: reject unknown fields and wrong types, normalise empties to null
function validateIntent(raw){
  const errors=[];
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return{ok:false,errors:["not an object"]};
  for(const k of Object.keys(raw))if(!(k in FIELDS))errors.push("unexpected field "+k);
  const out={};
  for(const[k,f]of Object.entries(FIELDS)){
    let v=raw[k];
    if(typeof v==="string"){v=v.replace(/[\u0000-\u001f\u007f]/g," ").trim();if(v===""||v.toLowerCase()==="null")v=null}
    if(v===undefined)v=null;
    if(v===null){if(f.required)errors.push(k+" is required");out[k]=null;continue}
    if(f.enum){if(!f.enum.includes(v))errors.push(k+" has an unsupported value");out[k]=v;continue}
    if(f.type==="number"&&(typeof v!=="number"||!Number.isFinite(v)))errors.push(k+" must be a number");
    else if(f.type!=="number"&&typeof v!==f.type)errors.push(k+" must be a "+f.type);
    else if(f.max&&v.length>f.max)errors.push(k+" is too long");
    out[k]=v;
  }
  return errors.length?{ok:false,errors}:{ok:true,intent:out};
}
// a follow-up keeps the pending draft and lets the new message fill or correct fields
function mergeIntent(pending,next){
  if(!pending||!next||next.action!==pending.action)return next;
  const m=Object.assign({},pending);
  for(const k of Object.keys(FIELDS))if(next[k]!==null)m[k]=next[k];
  return m;
}

/* ---------- lookups ---------- */
const low=s=>String(s??"").trim().toLowerCase().replace(/\s+/g," ");
// exact (case-insensitive) match wins; otherwise a single partial match; otherwise ambiguous/none
function matchByName(list,name,key){
  const n=low(name);if(!n)return{status:"none",matches:[]};
  const exact=list.filter(x=>low(key(x))===n);
  if(exact.length===1)return{status:"one",item:exact[0]};
  if(exact.length>1)return{status:"many",matches:exact};
  const part=list.filter(x=>{const v=low(key(x));return v&&(v.includes(n)||n.includes(v))});
  if(part.length===1)return{status:"one",item:part[0]};
  return{status:part.length?"many":"none",matches:part};
}
const repaidPoisha=l=>(l.repayments||[]).reduce((s,r)=>s+entryPoisha(r),0);
const outstandingPoisha=l=>l.settled?0:Math.max(0,entryPoisha(l)-repaidPoisha(l));
const DEFAULT_CATS=["Transportation","Food","Rent","Equipment"];
function projectCats(p){return[...new Set([...DEFAULT_CATS,...(p.items||[]).map(i=>i.cat).filter(Boolean)])]}

/* ---------- planning: intent -> question | preview | answer ---------- */
const Q={
  amount:"How much was it? (কত টাকা?)",
  date:"Which date? (কোন তারিখে?)",
  expense_kind:"Is this a micro (daily) or macro (rent, bills) expense?",
  person:"Who was it with? (কার সাথে?)",
  project:"Which project is this for?",
  category:"Which cost category?",
  loan_direction:"Did someone pay you back, or did you pay back a loan you took?",
  loan:"Which loan is this?",
  repay_amount:"How much was paid back? Or say \"full\"."
};
const dateChoices=today=>[{label:"Today",value:today},{label:"Yesterday",value:addDays(today,-1)}];
const ask=(intent,field,extra)=>Object.assign({kind:"ask",field,question:Q[field],choices:[],intent},extra||{});

const UNSUPPORTED_TEXT={
  transfer:"I can't add transfers yet. Open More → Transfer (or Cash out) to move money between your accounts. A transfer isn't income or spending, so your totals don't change; only a fee counts as spent.",
  task:"The Tasks tab isn't built yet, so costs can't be attached to tasks. You can add it as a project cost instead.",
  recurring:"MoTa has no scheduler, so it can't add recurring items automatically. Tell me each time it happens and I'll add it.",
  budget:"MoTa doesn't have budgets yet. I can show what you earned and spent in a period instead.",
  receivable:"MoTa tracks money owed through loans. Tell me something like \"I lent Rahim 500\" and I'll add it as a loan given.",
  delete_or_edit:"I can only add new entries. To change or delete one, tap it in its list (each entry has a pencil), then save your change or tap Delete. A deleted entry can be brought back with Undo.",
  other:"I can't do that. I can add earnings, expenses, loans, loan repayments and project costs or income, and answer questions about totals, loans and projects."
};
const HELP_TEXT="I can add earnings, expenses (micro or macro), loans given or taken, loan repayments, and project costs or income. I can also answer questions like \"how much did I spend this month?\", \"who owes me?\" or \"profit of Sunday shoot\". I'll always show you a preview before saving.";

function plan(intent,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  const a=intent.action;
  if(a==="cancel")return{kind:"cancel"};
  if(a==="help")return{kind:"answer",text:HELP_TEXT};
  if(a==="unsupported"){
    const k=intent.unsupported_kind||"other";
    if(k==="account_balance"){const r=runQuery({query_kind:"money_left",period:"this_month"},ctx);
      return{kind:"answer",text:"I can't read account balances yet. Open More → Accounts to see each balance and your net worth. Here's your money left this month instead.\n"+r.text,basis:r.basis}}
    return{kind:"answer",text:UNSUPPORTED_TEXT[k]||UNSUPPORTED_TEXT.other};
  }
  if(a==="query"){
    if(intent.query_kind==="project_profit"){
      const pr=resolveProject(intent,entries,ctx.projectId);
      if(pr.ask)return pr.ask;
      return Object.assign({kind:"answer"},runQuery(Object.assign({},intent,{projectId:pr.project.id}),ctx));
    }
    return Object.assign({kind:"answer"},runQuery(intent,ctx));
  }

  // money the user did not write is never accepted from the model
  let amount=null,expr=null;
  if(intent.amount_expr){const p=parseExprPoisha(intent.amount_expr);if(!isNaN(p)&&p>0&&amountsAllMentioned(intent.amount_expr,texts)){amount=p;expr=normDigits(intent.amount_expr).replace(/\s+/g,"")}}
  if(amount===null&&intent.amount!==null){const p=toPoisha(intent.amount);if(!isNaN(p)&&p>0&&p<MAX_POISHA&&amountMentioned(p,texts))amount=p}
  const date=intent.date&&ISO_RE.test(intent.date)&&ctx.confirmedDates&&ctx.confirmedDates.includes(intent.date)?intent.date:resolveDate(intent.date,texts,today);
  const warnings=[];
  if(intent.account)warnings.push("I can't pick an account yet, so \""+intent.account+"\" won't be linked and no balance changes. After saving, tap the entry and choose it under Paid from / Received in.");
  const base={action:a,amount,date,desc:intent.description||"",warnings};

  if(a==="add_earning"||a==="add_project_income"){
    let project=null;
    if(a==="add_project_income"){const pr=resolveProject(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;project=pr.project}
    if(amount===null)return ask(intent,"amount");
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    return preview(Object.assign(base,{type:"earning",party:intent.person||"",projectId:project?project.id:null,projectName:project?project.name:null}),ctx);
  }
  if(a==="add_expense"){
    if(amount===null)return ask(intent,"amount");
    if(!intent.expense_kind)return ask(intent,"expense_kind",{choices:[{label:"Micro (daily)",value:"micro"},{label:"Macro (rent, bills)",value:"macro"}]});
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    return preview(Object.assign(base,{type:intent.expense_kind,expr:intent.expense_kind==="micro"?(expr||String(amount/100)):null}),ctx);
  }
  if(a==="add_loan_given"||a==="add_loan_taken"){
    if(amount===null)return ask(intent,"amount");
    if(!intent.person)return ask(intent,"person");
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const rd=intent.return_date&&validISO(intent.return_date)?intent.return_date:"";
    if(intent.return_date&&!rd)warnings.push("I couldn't read the return date, so it's left empty. Add it with Edit if you know it.");
    return preview(Object.assign(base,{type:a==="add_loan_given"?"loanOut":"loanIn",party:intent.person,returnDate:rd}),ctx);
  }
  if(a==="loan_repayment"){
    const open=entries.filter(e=>(e.type==="loanIn"||e.type==="loanOut")&&outstandingPoisha(e)>0);
    let dir=intent.loan_direction,pool=open;
    if(dir)pool=open.filter(e=>e.type===(dir==="given"?"loanOut":"loanIn"));
    if(ctx.loanId){const l=open.find(e=>e.id===ctx.loanId);if(l)pool=[l]}
    else{
      if(!intent.person)return ask(intent,"person");
      const m=matchByName(pool,intent.person,l=>l.party);
      if(m.status==="none")return{kind:"answer",text:"I couldn't find an open loan "+(dir==="taken"?"from":dir==="given"?"to":"with")+" \""+intent.person+"\". Check the Loan tab."};
      if(m.status==="many")return ask(intent,"loan",{choices:m.matches.map(l=>({label:(l.type==="loanIn"?"From ":"To ")+l.party+" · "+fmtTk(outstandingPoisha(l))+" left · "+l.date,value:l.id}))});
      pool=[m.item];
    }
    const loan=pool[0],out=outstandingPoisha(loan);
    let amt=intent.repay_full?out:amount;
    if(amt===null)return ask(intent,"repay_amount",{field:"amount",choices:[{label:"Full "+fmtTk(out),value:"full"}],loanId:loan.id});
    if(amt>out)return{kind:"answer",text:"That's more than the "+fmtTk(out)+" still open on this loan. MoTa doesn't track interest, so I can't split the extra. Enter the principal part only, or update the loan by hand."};
    if(!date)return ask(intent,"date",{choices:dateChoices(today),loanId:loan.id});
    return preview(Object.assign(base,{type:"repayment",amount:amt,loanId:loan.id,loanType:loan.type,party:loan.party,outstandingBefore:out}),ctx);
  }
  if(a==="add_project_cost"){
    const pr=resolveProject(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;
    const p=pr.project,cats=projectCats(p);
    if(!intent.category)return ask(intent,"category",{choices:cats.map(c=>({label:c,value:c}))});
    const cm=cats.find(c=>low(c)===low(intent.category));
    if(amount===null)return ask(intent,"amount");
    return preview(Object.assign(base,{type:"projectItem",projectId:p.id,projectName:p.name,category:cm||intent.category,newCategory:!cm,
      label:intent.description||cm||intent.category,paidBy:intent.paid_by||""}),ctx);
  }
  return{kind:"answer",text:UNSUPPORTED_TEXT.other};
}
function amountsAllMentioned(expr,texts){
  const terms=normDigits(expr).match(/\d*\.?\d+/g)||[];
  const nums=numbersIn(texts.join("\n"));
  return terms.length>0&&terms.every(t=>nums.includes(+t));
}
function resolveProject(intent,entries,pickedId){
  const projects=entries.filter(e=>e.type==="project");
  const choices=list=>list.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,6).map(p=>({label:p.name,value:p.id}));
  if(!projects.length)return{ask:{kind:"answer",text:"You don't have any projects yet. Create one in the Project tab first."}};
  if(pickedId){const p=projects.find(x=>x.id===pickedId);if(p)return{project:p}}
  if(!intent.project)return{ask:ask(intent,"project",{choices:choices(projects)})};
  const m=matchByName(projects,intent.project,p=>p.name);
  if(m.status==="one")return{project:m.item};
  return{ask:ask(intent,"project",{question:(m.status==="many"?"More than one project matches \"":"I couldn't find a project called \"")+intent.project+"\". Which one?",choices:choices(m.status==="many"?m.matches:projects)})};
}
function preview(draft,ctx){
  const errs=validateDraft(draft,ctx);
  if(errs.length)return{kind:"answer",text:errs.join(" ")};
  if(draft.date&&draft.date>ctx.today)draft.warnings.push("This date is in the future.");
  return{kind:"preview",draft};
}

/* ---------- draft validation (runs on preview, after every edit, and again inside the write) ---------- */
const DRAFT_TYPES=["earning","micro","macro","loanIn","loanOut","repayment","projectItem"];
function validateDraft(d,ctx){
  const e=[];
  if(!d||!DRAFT_TYPES.includes(d.type))return["Unknown entry type."];
  if(!Number.isInteger(d.amount)||d.amount<=0||d.amount>=MAX_POISHA)e.push("Amount must be above zero.");
  if(d.type!=="projectItem"&&!validISO(d.date))e.push("Pick a valid date.");
  for(const k of["desc","party","label","category","paidBy","expr"])if(d[k]!=null&&(typeof d[k]!=="string"||d[k].length>200))e.push("A text field is too long.");
  if((d.type==="loanIn"||d.type==="loanOut")&&!String(d.party||"").trim())e.push("Add who the loan is with.");
  if(d.returnDate&&!validISO(d.returnDate))e.push("Return date isn't a valid date.");
  if(d.type==="micro"&&d.expr){const p=parseExprPoisha(d.expr);if(p!==d.amount)e.push("The amounts don't add up to the total.")}
  if(d.type==="projectItem"&&!String(d.category||"").trim())e.push("Pick a category.");
  const ents=ctx&&ctx.entries;
  if(ents&&d.projectId&&!ents.some(x=>x.id===d.projectId&&x.type==="project"))e.push("That project no longer exists.");
  if(ents&&d.type==="repayment"){
    const l=ents.find(x=>x.id===d.loanId);
    if(!l)e.push("That loan no longer exists.");
    else if(d.amount>outstandingPoisha(l))e.push("Only "+fmtTk(outstandingPoisha(l))+" is still open on this loan.");
  }
  return e;
}
const TYPE_LABEL={earning:"Earning",micro:"Micro expense",macro:"Macro expense",loanIn:"Loan received",loanOut:"Loan given",repayment:"Loan repayment",projectItem:"Project cost"};
function describeDraft(d){
  const rows=[["Type",TYPE_LABEL[d.type]],["Amount",fmtTk(d.amount)]];
  if(d.type==="micro"&&d.expr&&/[+-]/.test(d.expr.replace(/^[-+]/,"")))rows.push(["Adds up",d.expr]);
  if(d.date)rows.push(["Date",d.date]);
  if(d.type==="repayment"){
    rows.push(["Loan",(d.loanType==="loanIn"?"From ":"To ")+d.party]);
    rows.push(["Open before",fmtTk(d.outstandingBefore)],["Open after",fmtTk(d.outstandingBefore-d.amount)]);
    if(d.outstandingBefore-d.amount===0)rows.push(["Status","Marked as returned"]);
  }
  if(d.type==="projectItem"){rows.push(["Project",d.projectName],["Category",d.category+(d.newCategory?" (new)":"")],["Item",d.label]);if(d.paidBy)rows.push(["Paid by",d.paidBy])}
  else if(d.projectName)rows.push(["Project",d.projectName]);
  if(d.party&&d.type!=="repayment")rows.push([d.type==="loanOut"?"To":"From",d.party]);
  if(d.desc&&d.type!=="projectItem")rows.push(["Description",d.desc]);
  if(d.returnDate)rows.push(["Return by",d.returnDate]);
  return rows;
}

/* ---------- writes (FB-003 atomic, FB-004 idempotent, FB-006 audit) ---------- */
function newOperationId(rand){
  const b=new Uint8Array(12);(rand||(a=>globalThis.crypto.getRandomValues(a)))(b);
  return"ag_"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
}
function draftToOp(d,{uid,opId,now}){
  const audit={source:"ai_agent",operationId:opId,createdBy:uid};
  const amount=d.amount/100;
  if(d.type==="projectItem")return{kind:"appendItem",opId,docId:d.projectId,item:Object.assign({cat:d.category.trim(),label:(d.label||d.category).trim(),amount,paidBy:(d.paidBy||"").trim()},audit,{createdAt:now})};
  if(d.type==="repayment")return{kind:"repay",opId,docId:d.loanId,repayment:Object.assign({date:d.date,amount},audit,{createdAt:now})};
  const data=Object.assign({type:d.type,createdAt:now,date:d.date,amount,desc:(d.desc||"").trim()},audit);
  if(d.type==="micro")data.expr=d.expr||String(amount);
  if(d.type==="earning"||d.type==="loanIn"||d.type==="loanOut")data.party=(d.party||"").trim();
  if(d.type==="loanIn"||d.type==="loanOut"){data.returnDate=d.returnDate||"";data.settled=false}
  if(d.type==="earning"&&d.projectId)data.projectId=d.projectId;
  return{kind:"create",opId,docId:opId,data};
}
class OpError extends Error{constructor(code,msg){super(msg);this.code=code}}
// db: {runTransaction(fn), doc(id)} with Firestore-compat transaction semantics
async function commitOp(op,db){
  return db.runTransaction(async tx=>{
    const ref=db.doc(op.docId),snap=await tx.get(ref);
    if(op.kind==="create"){
      if(snap.exists)return{status:"duplicate",id:op.docId};
      tx.set(ref,op.data);return{status:"saved",id:op.docId};
    }
    if(!snap.exists)throw new OpError("not_found","That entry no longer exists.");
    const cur=snap.data();
    if(op.kind==="appendItem"){
      if(cur.type!=="project")throw new OpError("bad_target","That isn't a project.");
      const items=cur.items||[];
      if(items.some(i=>i.operationId===op.opId))return{status:"duplicate",id:op.docId};
      tx.update(ref,{items:items.concat([op.item])});return{status:"saved",id:op.docId};
    }
    if(op.kind==="repay"){
      if(cur.type!=="loanIn"&&cur.type!=="loanOut")throw new OpError("bad_target","That isn't a loan.");
      const reps=cur.repayments||[];
      if(reps.some(r=>r.operationId===op.opId))return{status:"duplicate",id:op.docId};
      const out=outstandingPoisha(cur),amt=entryPoisha(op.repayment);
      if(amt<=0||amt>out)throw new OpError("over_repay","Only "+fmtTk(out)+" is still open on this loan.");
      tx.update(ref,{repayments:reps.concat([op.repayment]),settled:out-amt===0});return{status:"saved",id:op.docId};
    }
    throw new OpError("bad_op","Unknown operation.");
  });
}

/* ---------- queries (QRY-*): always computed from stored entries, never by the model ---------- */
function periodRange(period,today,from,to){
  const[y,m]=today.split("-").map(Number),dow=new Date(today+"T00:00:00Z").getUTCDay(); // week starts Saturday
  const sat=addDays(today,-((dow+1)%7));
  const mStart=(yy,mm)=>yy+"-"+String(mm).padStart(2,"0")+"-01";
  const mEnd=(yy,mm)=>addDays(mm===12?mStart(yy+1,1):mStart(yy,mm+1),-1);
  switch(period){
    case"today":return[today,today,"today"];
    case"yesterday":{const d=addDays(today,-1);return[d,d,"yesterday"]}
    case"this_week":return[sat,today,"this week (from Saturday)"];
    case"last_week":return[addDays(sat,-7),addDays(sat,-1),"last week (Saturday to Friday)"];
    case"last_month":{const py=m===1?y-1:y,pm=m===1?12:m-1;return[mStart(py,pm),mEnd(py,pm),"last month"]}
    case"this_year":return[y+"-01-01",today,"this year"];
    case"custom":if(validISO(from)&&validISO(to)&&from<=to)return[from,to,from+" to "+to];return null;
    default:return[mStart(y,m),mEnd(y,m),"this month"];
  }
}
function runQuery(q,ctx){
  const{entries,today}=ctx,of=t=>entries.filter(e=>e.type===t);
  if(q.query_kind==="loans"){
    const open=t=>of(t).filter(l=>outstandingPoisha(l)>0);
    const line=l=>{const d=l.returnDate?Math.round((new Date(l.returnDate+"T00:00:00Z")-new Date(today+"T00:00:00Z"))/864e5):null;
      return"• "+l.party+": "+fmtTk(outstandingPoisha(l))+(repaidPoisha(l)?" left of "+fmtTk(entryPoisha(l)):"")+(l.returnDate?" · due "+l.returnDate+(d<0?" ("+(-d)+" days overdue)":""):"")};
    const ins=open("loanIn"),outs=open("loanOut");
    const tin=ins.reduce((s,l)=>s+outstandingPoisha(l),0),tout=outs.reduce((s,l)=>s+outstandingPoisha(l),0);
    const text=["Owed to you: "+fmtTk(tout),...outs.map(line),"You owe: "+fmtTk(tin),...ins.map(line)].join("\n");
    return{text,basis:"Open loans only, as of "+today+". Amounts are principal minus repayments; interest isn't tracked."};
  }
  if(q.query_kind==="project_profit"){
    const p=entries.find(e=>e.id===q.projectId);
    const inc=of("earning").filter(e=>e.projectId===p.id),ip=sumPoisha(inc),cp=sumPoisha(p.items||[]);
    const cats={};(p.items||[]).forEach(i=>{cats[i.cat]=(cats[i.cat]||0)+entryPoisha(i)});
    const text=[p.name+": income "+fmtTk(ip)+", costs "+fmtTk(cp)+", net "+(ip-cp<0?"−":"")+fmtTk(Math.abs(ip-cp)),
      ...Object.entries(cats).map(([c,v])=>"• "+c+": "+fmtTk(v))].join("\n");
    return{text,basis:"Income = "+inc.length+" earning entr"+(inc.length===1?"y":"ies")+" linked to this project. Costs = all "+(p.items||[]).length+" project cost items (shared costs, whoever paid). Unlinked or unpaid amounts aren't included."};
  }
  const r=periodRange(q.period||"this_month",today,q.period_from,q.period_to);
  if(!r)return{text:"I need a valid start and end date for that period."};
  const[from,to,label]=r,inR=e=>e.date>=from&&e.date<=to;
  const ep=sumPoisha(of("earning").filter(inR)),mi=sumPoisha(of("micro").filter(inR)),ma=sumPoisha(of("macro").filter(inR));
  const left=ep-mi-ma;
  const text=(q.query_kind==="money_left"?"Money left "+label+": "+(left<0?"−":"")+fmtTk(Math.abs(left))+"\n":"")+
    "Earned "+fmtTk(ep)+" · Spent "+fmtTk(mi+ma)+" (micro "+fmtTk(mi)+", macro "+fmtTk(ma)+")"+(q.query_kind==="money_left"?"":"\nLeft: "+(left<0?"−":"")+fmtTk(Math.abs(left)));
  return{text,basis:"Cash-flow totals by entry date, "+from+" to "+to+" ("+label+"). Earnings minus micro and macro expenses. Loans and project costs aren't included."};
}

return{MAX_POISHA,toPoisha,entryPoisha,sumPoisha,parseExprPoisha,fmtTk,normDigits,amountMentioned,validISO,addDays,localToday,resolveDate,
  ACTIONS,FIELDS,INTENT_JSON_SCHEMA,validateIntent,mergeIntent,matchByName,outstandingPoisha,repaidPoisha,projectCats,
  plan,validateDraft,describeDraft,newOperationId,draftToOp,commitOp,OpError,periodRange,runQuery,TYPE_LABEL};
});
