/* MoTa agent core: intent schema, validation, drafts, queries and ledger writes.
   Pure functions shared by the app (browser global MoTaAgent) and the local agent service (Node).
   The model only ever produces an intent; everything that touches money is decided here. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(()=>require("../lib/project.js"),()=>require("../lib/accounts.js"));
  else root.MoTaAgent=factory(()=>root.MoTaProject,()=>root.MoTaAccounts)})(this,function(getPJ,getAC){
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
const ACTIONS=["add_earning","add_expense","add_loan_given","add_loan_taken","loan_repayment","add_project_cost","add_project_income",
  "add_transfer","add_account","set_balance","add_emi","add_project","add_meals","add_payment","mess_next_month","edit_entry","delete_entry",
  "query","cancel","help","unsupported"];
const MORE_ACTIONS=["add_transfer","add_account","set_balance","add_emi","add_project","add_meals","add_payment","mess_next_month","edit_entry","delete_entry"];
const PERIODS=["today","yesterday","this_week","last_week","this_month","last_month","this_year","custom"];
const UNSUPPORTED=["task","recurring","budget","receivable","bulk","other"];
const QUERY_KINDS=["summary","money_left","loans","project_profit","balances","emis","project_status","list"];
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
  to_account:{type:"string",max:60},
  account_kind:{enum:["cash","mfs","bank","card","savings"]},
  fee:{type:"number"},
  months:{type:"number"},
  people:{type:"string",max:400},
  split:{enum:["equal","meals"]},
  to_person:{type:"string",max:80},
  target_type:{enum:["earning","expense","loan","project_cost","transfer","emi","account","project"]},
  target_text:{type:"string",max:120},
  target_date:{type:"string",max:20},
  target_amount:{type:"number"},
  query_kind:{enum:QUERY_KINDS},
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
// a mess: bazar is shared by meals; the fixed bills below are shared equally (same list as the app's cost form)
const MESS_CATS=["Bazar","Rent","Bua","Wi-Fi","Electricity","Gas","Water"];
const EVEN_RE=/\b(rent|bhara|vara|bua|buya|maid|khala|cook|wi-?fi|internet|net bill|electric\w*|current bill|bidyut|gas|water|pani bill|utilit\w*|service charge|dish|cable)\b|ভাড়া|বুয়া|বিদ্যুৎ|গ্যাস|ইন্টারনেট/i;
function projectCats(p){return[...new Set([...(p.split==="meals"?MESS_CATS:DEFAULT_CATS),...(p.items||[]).map(i=>i.cat).filter(Boolean)])]}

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
  repay_amount:"How much was paid back? Or say \"full\".",
  account:"Which account? (কোন অ্যাকাউন্ট?)",
  to_account:"To which account? (কোন অ্যাকাউন্টে?)",
  fee:"Was there a charge (fee)? (চার্জ কত কাটলো?)",
  account_name:"What's the account called? Like bKash, City Bank or Cash.",
  account_kind:"What kind of account is it?",
  balance:"How much is in it now? (এখন কত আছে?)",
  months:"For how many months? (কয় মাসের?)",
  project_name:"What's the project called?",
  people:"Who's in it? Write the names, like Nayeem, Noman, Jinan.",
  to_person:"Who got the money? (কাকে দিল?)",
  target_type:"Which kind of entry is it?",
  target:"Which one? (কোনটা?)",
  change:"What should change?"
};
const dateChoices=today=>[{label:"Today",value:today},{label:"Yesterday",value:addDays(today,-1)}];
const ask=(intent,field,extra)=>Object.assign({kind:"ask",field,question:Q[field],choices:[],intent},extra||{});

const UNSUPPORTED_TEXT={
  task:"The Tasks tab isn't built yet, so costs can't be attached to tasks. You can add it as a project cost instead.",
  recurring:"MoTa has no scheduler, so it can't add recurring items automatically. Tell me each time it happens and I'll add it. For a loan paid in monthly installments, add it as an EMI.",
  budget:"MoTa doesn't have budgets yet. I can show what you earned and spent in a period instead.",
  receivable:"MoTa tracks money owed through loans. Tell me something like \"I lent Rahim 500\" and I'll add it as a loan given.",
  bulk:"I change or delete one entry at a time, and you confirm each one. Tell me which one, like \"delete yesterday's lunch 250\". To clear many at once, use More → Backup to keep a copy first, then delete them from their lists.",
  other:"I can't do that. Say \"help\" to see what I can do."
};
const HELP_TEXT=["I can add, change and delete anything in MoTa. I always show a preview first and save only when you confirm.",
  "• Earnings, expenses, loans and repayments, from or into an account: \"bKash theke lunch 250\"",
  "• Accounts and balances: \"Nagad account khulo, 3000 ache\", \"bKash e ekhon 4500 ache\"",
  "• Transfers, cash out and card bills: \"bKash theke 2000 cash out\", \"card bill 5000 dilam bank theke\"",
  "• EMIs: \"phone EMI 2500 taka 12 mash, City card e\"",
  "• Projects and split bills: \"notun project Cox trip, Nayeem, Noman, Jinan\", \"Cox trip e hotel 6000, Noman dise\"",
  "• Mess: \"notun mess Basa December, Rafi, Sabbir\", \"aj Rafi 2, Sabbir 3 meal\", \"Rafi manager ke 2000 dise\", \"bua 1500 Rafi dise\", \"next month shuru koro\"",
  "• Change or delete one entry: \"gotokal er lunch 250 na, 200 hobe\", \"Rahim er loan ta delete koro\"",
  "• Questions: \"ei mashe koto khoroch?\", \"bKash e koto ache?\", \"ke koto pabe?\", \"EMI koto baki?\", \"mess er hisab\", \"aj ki ki khoroch korsi?\""].join("\n");

// which account money came into or went out of: the one the user named, or the one they picked
function linkAccount(intent,ctx,dirIn,w){
  const entries=ctx.entries;
  if(ctx.accountId){const x=entries.find(e=>e.id===ctx.accountId&&e.type==="account");if(x)return{item:x}}
  if(!intent.account)return{};
  const r=resolveAccount(entries,intent.account,{noCard:dirIn});
  if(r.status==="one")return{item:r.item};
  if(r.status==="many")return{ask:ask(intent,"account",{choices:acctChoices(r.matches)})};
  if(ctx.sms)return{}; // an SMS's account that isn't in MoTa yet: the SMS note offers to add it
  w.push(r.list.length?"There's no account called \""+intent.account+"\" in MoTa"+(dirIn?" that money can come into":"")+", so this isn't linked to any account and no balance changes."
    :"You haven't added \""+intent.account+"\" as an account in MoTa, so this isn't linked to one. Say \""+intent.account+" account khulo, balance 5000\" to add it.");
  return{};
}
function withAccount(base,acc,ctx,dirIn){
  if(!acc||!acc.item)return base;
  const r=acctRowOf(ctx.entries,acc.item.id,ctx.today),amt=base.amount||0;
  return Object.assign(base,{accountId:acc.item.id,accountName:acc.item.name,accountDir:dirIn?"in":"out",
    acctBefore:r?{kind:r.kind,balP:r.balP}:null,acctAfter:r?{kind:r.kind,balP:r.balP+(dirIn?amt:-amt)}:null});
}
// "the mess", or no project at all while there is a mess: the latest mess month
const MESS_WORD=/^(the |amar |amader )?(mess|মেস|messer|mess er|meal)$/i;
function projectFor(intent,ctx,preferMess){
  const{entries}=ctx;
  if(ctx.projectId&&entries.some(e=>e.id===ctx.projectId&&e.type==="project"))return resolveProject(intent,entries,ctx.projectId);
  const hasMess=entries.some(e=>e.type==="project"&&e.split==="meals");
  if(hasMess&&(intent.project?MESS_WORD.test(String(intent.project).trim()):preferMess))return resolveMess(Object.assign({},intent,{project:null}),entries,null);
  return resolveProject(intent,entries,ctx.projectId);
}

function plan(intent,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  const a=intent.action;
  if(a==="cancel")return{kind:"cancel"};
  if(a==="help")return{kind:"answer",text:HELP_TEXT};
  if(a==="unsupported")return{kind:"answer",text:UNSUPPORTED_TEXT[intent.unsupported_kind]||UNSUPPORTED_TEXT.other};
  if(a==="query"){
    const k=intent.query_kind;
    if(k==="project_profit"||k==="project_status"){
      const pr=k==="project_status"?projectFor(intent,ctx,true):resolveProject(intent,entries,ctx.projectId);
      if(pr.ask)return pr.ask;
      return Object.assign({kind:"answer"},runQuery(Object.assign({},intent,{projectId:pr.project.id}),ctx));
    }
    return Object.assign({kind:"answer"},runQuery(intent,ctx));
  }

  // money the user did not write is never accepted from the model
  let amount=null,expr=null;
  if(intent.amount_expr){const p=parseExprPoisha(intent.amount_expr);if(!isNaN(p)&&p>0&&p<MAX_POISHA&&amountsAllMentioned(intent.amount_expr,texts)){amount=p;expr=normDigits(intent.amount_expr).replace(/\s+/g,"")}}
  if(amount===null&&intent.amount!==null){const p=toPoisha(intent.amount);if(!isNaN(p)&&p>0&&p<MAX_POISHA&&amountMentioned(p,texts))amount=p}
  const date=intent.date&&ISO_RE.test(intent.date)&&ctx.confirmedDates&&ctx.confirmedDates.includes(intent.date)?intent.date:resolveDate(intent.date,texts,today);
  const warnings=[];
  const base={action:a,amount,date,desc:intent.description||"",expr,warnings};
  if(MORE_ACTIONS.includes(a)){const r=planMore(a,intent,ctx,base);if(r)return r}

  if(a==="add_earning"||a==="add_project_income"){
    let project=null;
    if(a==="add_project_income"){const pr=resolveProject(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;project=pr.project}
    if(amount===null)return ask(intent,"amount");
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const acc=linkAccount(intent,ctx,true,warnings);if(acc.ask)return acc.ask;
    return preview(withAccount(Object.assign(base,{type:"earning",party:intent.person||"",projectId:project?project.id:null,projectName:project?project.name:null}),acc,ctx,true),ctx);
  }
  if(a==="add_expense"){
    if(amount===null)return ask(intent,"amount");
    if(!intent.expense_kind)return ask(intent,"expense_kind",{choices:[{label:"Micro (daily)",value:"micro"},{label:"Macro (rent, bills)",value:"macro"}]});
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const acc=linkAccount(intent,ctx,false,warnings);if(acc.ask)return acc.ask;
    return preview(withAccount(Object.assign(base,{type:intent.expense_kind,expr:intent.expense_kind==="micro"?(expr||String(amount/100)):null}),acc,ctx,false),ctx);
  }
  if(a==="add_loan_given"||a==="add_loan_taken"){
    if(amount===null)return ask(intent,"amount");
    if(!intent.person)return ask(intent,"person");
    if(!date)return ask(intent,"date",{choices:dateChoices(today)});
    const rd=intent.return_date&&validISO(intent.return_date)?intent.return_date:"";
    if(intent.return_date&&!rd)warnings.push("I couldn't read the return date, so it's left empty. Add it with Edit if you know it.");
    const dirIn=a==="add_loan_taken",acc=linkAccount(intent,ctx,dirIn,warnings);if(acc.ask)return acc.ask;
    return preview(withAccount(Object.assign(base,{type:a==="add_loan_given"?"loanOut":"loanIn",party:intent.person,returnDate:rd}),acc,ctx,dirIn),ctx);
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
    const pr=projectFor(intent,ctx,false);if(pr.ask)return pr.ask;
    const p=pr.project,cats=projectCats(p),meals=p.split==="meals";
    let cat=intent.category;
    // in a mess, "bazar 850" needs no category question: a fixed bill is named, anything else is bazar
    if(!cat&&meals&&intent.description){const d=intent.description;cat=MESS_CATS.find(c=>c!=="Bazar"&&low(d).includes(low(c)))||(EVEN_RE.test(d)?d:"Bazar")}
    if(!cat)return ask(intent,"category",{choices:cats.map(c=>({label:c,value:c})),extras:{projectId:p.id}});
    const cm=cats.find(c=>low(c)===low(cat));
    if(amount===null)return ask(intent,"amount",{extras:{projectId:p.id}});
    const label=intent.description||cm||cat;
    return preview(Object.assign(base,{type:"projectItem",projectId:p.id,projectName:p.name,category:cm||cat,newCategory:!cm,
      label,paidBy:intent.paid_by||"",even:meals?EVEN_RE.test((cm||cat)+" "+label)&&!/bazar|বাজার/i.test(cm||cat):null}),ctx);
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
  if(!projects.length)return{ask:{kind:"answer",text:"You don't have any projects yet. Say \"notun project Cox trip, Nayeem, Noman\" and I'll make one."}};
  if(pickedId){const p=projects.find(x=>x.id===pickedId);if(p)return{project:p}}
  if(!intent.project)return{ask:ask(intent,"project",{choices:choices(projects)})};
  const m=matchByName(projects,intent.project,p=>p.name);
  if(m.status==="one")return{project:m.item};
  return{ask:ask(intent,"project",{question:(m.status==="many"?"More than one project matches \"":"I couldn't find a project called \"")+intent.project+"\". Which one?",choices:choices(m.status==="many"?m.matches:projects)})};
}
function preview(draft,ctx){
  const errs=validateDraft(draft,ctx);
  if(errs.length)return{kind:"answer",text:errs.join(" ")};
  if(draft.date&&draft.date>ctx.today&&!["emi","project","nextMonth"].includes(draft.type))draft.warnings.push("This date is in the future.");
  if(ctx.sms)smsCheck(draft,ctx);
  return{kind:"preview",draft};
}

/* ---------- accounts, transfers, EMI, projects, mess, payments, edits and deletes ---------- */
const KIND_NAME={cash:"Cash",mfs:"Mobile banking",bank:"Bank",card:"Credit card",savings:"Savings & FDR"};
const KIND_WORDS={cash:["cash","hand cash","wallet","ক্যাশ","হাতে"],bank:["bank","ব্যাংক"],card:["card","credit card","কার্ড"],mfs:["mobile banking","mfs"],savings:["savings","fdr","dps"]};
// the kind of account a name sounds like (bKash → mobile banking, City Bank → bank…), or null
function guessKind(name){
  const n=low(name);
  if(/bkash|nagad|rocket|upay|mcash|ok wallet|mobile banking|বিকাশ|নগদ|রকেট|উপায়/.test(n))return"mfs";
  if(/card|visa|master|amex|কার্ড/.test(n))return"card";
  if(/fdr|dps|saving|sanchay|sonchoy|সঞ্চয়/.test(n))return"savings";
  if(/bank|brac|dbbl|dutch|islami|\bebl\b|\bucb\b|sonali|janata|agrani|pubali|\bmtb\b|ব্যাংক/.test(n))return"bank";
  if(/cash|wallet|ক্যাশ|হাতে/.test(n))return"cash";
  return null;
}
// an account by its name ("bKash"), or by its kind when there's only one of that kind ("cash", "bank", "card")
function resolveAccount(entries,name,opts){
  const o=opts||{};
  const list=entries.filter(e=>e.type==="account"&&e.id!==o.exclude&&!(o.noCard&&e.kind==="card")&&!(o.only&&e.kind!==o.only));
  if(!name)return{status:"none",matches:[],list};
  const m=matchByName(list,name,a=>a.name);
  if(m.status!=="none")return Object.assign(m,{list});
  const k=Object.keys(KIND_WORDS).find(x=>KIND_WORDS[x].includes(low(name)));
  if(k){const of=list.filter(a=>a.kind===k);if(of.length===1)return{status:"one",item:of[0],list};if(of.length)return{status:"many",matches:of,list}}
  return{status:"none",matches:[],list};
}
const acctChoices=list=>list.slice().sort((a,b)=>(a.name||"").localeCompare(b.name||"")).slice(0,8).map(a=>({label:a.name,value:a.id}));
const acctRowOf=(entries,id,today)=>getAC().summarize(entries,today).rows.find(r=>r.id===id);
const balText=r=>r.kind==="card"?"due "+fmtTk(Math.max(0,-r.balP)):(r.balP<0?"−":"")+fmtTk(Math.abs(r.balP));
const tkTaka=n=>fmtTk(Math.round((+n||0)*100));
// an amount the user wrote; 0 only when a 0 is in the message
function mentionedPoisha(v,texts,allowZero){
  if(v===null||v===undefined)return null;
  const p=toPoisha(v);if(isNaN(p)||p<0||p>=MAX_POISHA)return null;
  if(p===0)return allowZero&&numbersIn(texts.join("\n")).includes(0)?0:null;
  return amountMentioned(p,texts)?p:null;
}
const countMentioned=(n,texts)=>typeof n==="number"&&Number.isFinite(n)&&numbersIn(texts.join("\n")).includes(n);
const owedSig=owed=>JSON.stringify(owed.map(t=>[t.from,t.to,t.amountP]));
const byRecent=(a,b)=>(b.date||"").localeCompare(a.date||"")||(+b.createdAt||0)-(+a.createdAt||0);
const shortDay=d=>d?+d.slice(8,10)+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+d.slice(5,7)-1]:"";
function feeChoices(amountP){
  return[["1.85","1.85%"],["1.5","1.5%"]].map(([pct,l])=>{const f=Math.round(amountP*+pct/100);return{label:l+" · "+fmtTk(f),value:String(f)}}).concat([{label:"No charge",value:"0"}]);
}
// the mess the user means: the one they name, else the latest month
function resolveMess(intent,entries,pickedId){
  const mess=entries.filter(e=>e.type==="project"&&e.split==="meals").sort(byRecent);
  if(!mess.length)return{ask:{kind:"answer",text:"You don't have a mess yet. Start one like \"notun mess Basa December, Rafi, Sabbir, Nayeem\"."}};
  if(pickedId){const p=mess.find(x=>x.id===pickedId);if(p)return{project:p}}
  if(!intent.project||MESS_WORD.test(String(intent.project).trim()))return{project:mess[0]};
  const m=matchByName(mess,intent.project,p=>p.name);
  if(m.status==="one")return{project:m.item};
  return{ask:ask(intent,"project",{question:"Which mess month?",choices:(m.status==="many"?m.matches:mess).slice(0,6).map(p=>({label:p.name,value:p.id}))})};
}

/* what an edit or delete can point at */
const TARGET_TYPES={earning:["earning"],expense:["micro","macro"],loan:["loanIn","loanOut"],transfer:["transfer"],emi:["emi"],account:["account"],project:["project"]};
const TARGET_NAME={earning:"earning",expense:"expense",loan:"loan",project_cost:"project cost",transfer:"transfer",emi:"EMI",account:"account",project:"project"};
const TARGET_CHOICES=Object.entries(TARGET_NAME).map(([v,l])=>({label:l[0].toUpperCase()+l.slice(1),value:v}));
function targetsOf(type,entries,intent){
  if(type==="project_cost"){
    let projs=entries.filter(e=>e.type==="project");
    if(intent.project){const m=matchByName(projs,intent.project,p=>p.name);if(m.status==="one")projs=[m.item];else if(m.status==="many")projs=m.matches;else projs=[]}
    const out=[];projs.forEach(p=>(p.items||[]).forEach((it,idx)=>{if(it)out.push({key:p.id+"#"+idx,e:it,project:p,idx,date:p.date||""})}));
    return out;
  }
  return entries.filter(e=>(TARGET_TYPES[type]||[]).includes(e.type)).map(e=>({key:e.id,e,date:e.date||""}));
}
const nameOf=(entries,id)=>{const a=entries.find(x=>x.id===id);return a?a.name||"":""};
function candText(c,entries){
  const e=c.e;
  return[e.desc,e.party,e.name,e.label,e.cat,e.expr,e.paidBy,c.project&&c.project.name,e.type==="transfer"?nameOf(entries,e.from)+" "+nameOf(entries,e.to):"",
    e.accountId?nameOf(entries,e.accountId):"",e.cardId?nameOf(entries,e.cardId):"",e.kind?KIND_NAME[e.kind]:""].filter(Boolean).join(" ").toLowerCase();
}
function candLabel(c,entries,today){
  const e=c.e;
  if(c.project)return c.project.name+" · "+(e.label||e.cat||"Cost")+" · "+tkTaka(e.amount);
  if(e.type==="account"){const r=acctRowOf(entries,e.id,today);return e.name+(r?" · "+balText(r):"")}
  if(e.type==="project")return e.name+(e.date?" · "+shortDay(e.date):"");
  const what=e.type==="transfer"?nameOf(entries,e.from)+" → "+nameOf(entries,e.to):e.type==="loanIn"?"Loan from "+(e.party||"—"):e.type==="loanOut"?"Loan to "+(e.party||"—")
    :e.type==="emi"?(e.name||"EMI")+" · "+tkTaka(e.amount)+"/month":(e.desc||e.party||TYPE_LABEL[e.type]||"Entry");
  return[shortDay(e.date),what,e.type==="emi"?"":tkTaka(e.amount)].filter(Boolean).join(" · ");
}
// the entry an edit or delete means: one, several to choose from, or none
function findTarget(intent,ctx){
  const{entries,today}=ctx,texts=ctx.texts||[];
  let list=targetsOf(intent.target_type,entries,intent).sort((a,b)=>byRecent({date:a.date,createdAt:a.e.createdAt},{date:b.date,createdAt:b.e.createdAt}));
  if(ctx.targetKey){const c=list.find(x=>x.key===ctx.targetKey);if(c)return{one:c}}
  let hinted=false;
  const d=intent.target_date?resolveDate(intent.target_date,texts,today):null;
  if(d&&intent.target_type!=="project_cost"){list=list.filter(c=>c.date===d);hinted=true}
  if(intent.target_amount!==null&&intent.target_amount!==undefined){const p=toPoisha(intent.target_amount);
    if(p>0&&amountMentioned(p,texts)){list=list.filter(c=>entryPoisha(c.e)===p);hinted=true}}
  if(intent.target_text){
    const n=low(intent.target_text),words=n.split(" ").filter(x=>x.length>1);hinted=true;
    const hit=list.filter(c=>candText(c,entries).includes(n));
    list=hit.length?hit:list.filter(c=>{const s=candText(c,entries);return words.length&&words.every(x=>s.includes(x))});
  }
  if(!list.length)return{none:true};
  if(list.length===1)return{one:list[0]};
  return{many:list.slice(0,6),hinted};
}
// the fields that tell whether an entry changed between the preview and the save
const FP_KEYS=["type","amount","date","name","desc","party","label","cat","paidBy","from","to","months","opening","kind"];
const fingerprint=e=>{const o={};FP_KEYS.forEach(k=>{if(e&&e[k]!==undefined)o[k]=e[k]});return o};
const sameVal=(a,b)=>typeof a==="number"||typeof b==="number"?Math.round((+a||0)*100)===Math.round((+b||0)*100):JSON.stringify(a??null)===JSON.stringify(b??null);
const matches=(cur,expect)=>Object.keys(expect||{}).every(k=>sameVal(cur[k],expect[k]));

function deleteDraft(c,ctx,base){
  const e=c.e,entries=ctx.entries,w=base.warnings;
  const d=Object.assign(base,{type:"delete",targetType:c.project?"project_cost":Object.keys(TARGET_TYPES).find(k=>TARGET_TYPES[k].includes(e.type)),
    label:candLabel(c,entries,ctx.today),amount:null,date:null});
  if(c.project)return Object.assign(d,{targetId:c.project.id,idx:c.idx,expect:fingerprint(e),entry:Object.assign({},e)});
  const also=[];
  if(e.type==="transfer"){const fee=entries.find(x=>x.transferId===e.id);if(fee){also.push(Object.assign({},fee));w.push("Its fee of "+tkTaka(fee.amount)+" is deleted with it.")}}
  if(e.type==="account"){const n=entries.filter(x=>x.accountId===e.id||x.from===e.id||x.to===e.id||x.cardId===e.id).length;
    if(n)w.push(n+" "+(n===1?"entry uses":"entries use")+" this account. They stay, but no longer count in any account.")}
  if(e.type==="project"){w.push("This deletes the whole "+(e.split==="meals"?"mess month":"project")+" with its "+(e.items||[]).length+" costs"+((e.payments||[]).length?" and "+e.payments.length+" payments":"")+".");
    const inc=entries.filter(x=>x.projectId===e.id).length;if(inc)w.push(inc+" linked "+(inc===1?"earning stays":"earnings stay")+", without the project.")}
  if((e.repayments||[]).length)w.push("Its "+e.repayments.length+" "+(e.repayments.length===1?"repayment goes":"repayments go")+" with it.");
  if(e.transferId)w.push("This is a transfer fee; the transfer itself stays.");
  return Object.assign(d,{targetId:e.id,expect:fingerprint(e),entry:Object.assign({},e),also});
}
const AMOUNT_TYPES=["earning","micro","macro","loanIn","loanOut","transfer","emi"];
const EDIT_LABEL={amount:"Amount",date:"Date",desc:"Description",party:"Person",returnDate:"Return by",accountId:"Account",name:"Name",label:"Item",cat:"Category",paidBy:"Paid by",months:"Months",fee:"Fee"};
function planEdit(intent,c,ctx,base){
  const e=c.e,t=c.project?"project_cost":intent.target_type,texts=ctx.texts||[],entries=ctx.entries,set={},w=base.warnings;
  const has=k=>intent[k]!==null&&intent[k]!==undefined;
  if(t==="account"&&mentionedPoisha(intent.amount,texts,true)!==null)return plan(Object.assign({},intent,{action:"set_balance"}),Object.assign({},ctx,{accountId:e.id}));
  const amt=base.amount;
  if(amt!==null&&!c.project&&!AMOUNT_TYPES.includes(e.type))w.push("A "+TARGET_NAME[t]+" has no amount of its own, so the amount is left out.");
  else if(amt!==null&&amt!==entryPoisha(e)){
    if((e.type==="loanIn"||e.type==="loanOut")&&amt<repaidPoisha(e))return{kind:"answer",text:"This loan already has "+fmtTk(repaidPoisha(e))+" paid back, so it can't be less than that."};
    set.amount=amt/100;
    if(e.type==="micro")set.expr=base.expr||String(amt/100);
    if((e.repayments||[]).length)set.settled=repaidPoisha(e)>=amt;
  }
  if(base.date&&has("date")&&base.date!==e.date&&["earning","micro","macro","loanIn","loanOut","transfer","emi","project"].includes(e.type))set.date=base.date;
  const text=(intent.description||"").trim(),diff=(k,v)=>v&&low(v)!==low(e[k]);
  if(text){
    if(c.project){if(diff("label",text))set.label=text}
    else if(["emi","account","project"].includes(e.type)){if(diff("name",text))set.name=text}
    else if(diff("desc",text))set.desc=text;
  }
  if(c.project){
    if(has("category")&&diff("cat",intent.category.trim()))set.cat=intent.category.trim();
    if(has("paid_by")&&diff("paidBy",intent.paid_by.trim()))set.paidBy=intent.paid_by.trim();
  }
  if(has("person")&&["earning","loanIn","loanOut"].includes(e.type)&&diff("party",intent.person.trim()))set.party=intent.person.trim();
  if(has("return_date")&&(e.type==="loanIn"||e.type==="loanOut")){if(validISO(intent.return_date)&&intent.return_date!==e.returnDate)set.returnDate=intent.return_date}
  if(e.type==="emi"&&has("months")&&countMentioned(intent.months,texts)&&Number.isInteger(intent.months)&&intent.months>=1&&intent.months<=600&&intent.months!==+e.months)set.months=intent.months;
  if(has("account")&&["earning","micro","macro","loanIn","loanOut"].includes(e.type)){
    const r=ctx.accountId?{status:"one",item:entries.find(x=>x.id===ctx.accountId)}:resolveAccount(entries,intent.account,{noCard:e.type==="earning"||e.type==="loanIn"});
    if(r.status==="one"&&r.item&&r.item.id!==e.accountId)set.accountId=r.item.id;
    else if(r.status==="many")return ask(intent,"account",{question:"Which account?",choices:acctChoices(r.matches),extras:{targetKey:c.key}});
    else if(r.status==="none")w.push("There's no account called \""+intent.account+"\", so the account stays as it is.");
  }
  let fee=null;
  const feeDoc=e.type==="transfer"?entries.find(x=>x.transferId===e.id)||null:null;
  if(e.type==="transfer"&&has("fee")){const f=mentionedPoisha(intent.fee,texts,true);
    if(f!==null&&f!==(feeDoc?entryPoisha(feeDoc):0))fee=f}
  if(has("expense_kind")&&(e.type==="micro"||e.type==="macro")&&intent.expense_kind!==e.type)
    w.push("A saved expense can't switch between micro and macro. Delete it and add it again as "+intent.expense_kind+".");
  if(!Object.keys(set).length&&fee===null)return ask(intent,"change",{question:"What should change on "+candLabel(c,entries,ctx.today)+"? Tell me the new amount, date or description.",choices:[],extras:{targetKey:c.key}});
  const before={};Object.keys(set).forEach(k=>{before[k]=e[k]===undefined?null:e[k]});
  return preview(Object.assign(base,{type:"edit",targetType:t,targetId:c.project?c.project.id:e.id,idx:c.project?c.idx:null,
    label:candLabel(c,entries,ctx.today),set,before,expect:fingerprint(e),amount:null,date:null,
    fee,feeBefore:feeDoc?entryPoisha(feeDoc):0,feeDoc:feeDoc?{id:feeDoc.id,expect:fingerprint(feeDoc)}:null,
    feeData:e.type==="transfer"?{date:set.date||e.date,accountId:e.from,desc:"Transaction fee · "+nameOf(entries,e.from)+" → "+nameOf(entries,e.to)}:null,
    names:Object.assign({},set.accountId?{[set.accountId]:nameOf(entries,set.accountId)}:{},e.accountId?{[e.accountId]:nameOf(entries,e.accountId)}:{})}),ctx);
}

function planMore(a,intent,ctx,base){
  const{entries,today}=ctx,texts=ctx.texts||[],w=base.warnings;
  const accounts=entries.filter(e=>e.type==="account");
  const pick=(field,name,opts,question)=>{
    const id=ctx[field==="to_account"?"toAccountId":"accountId"];
    if(id){const x=accounts.find(e=>e.id===id);if(x)return{item:x}}
    const r=resolveAccount(entries,name,opts);
    if(r.status==="one")return{item:r.item};
    const list=r.status==="many"?r.matches:r.list;
    if(!list.length)return{ask:{kind:"answer",text:"You don't have an account for that in MoTa yet. Add it first, like \""+(name||"bKash")+" account khulo, balance 5000\"."}};
    return{ask:ask(intent,field,{question:(name&&r.status==="none"?"I couldn't find \""+name+"\". ":"")+question,choices:acctChoices(list)})};
  };
  if(a==="add_transfer"){
    if(accounts.length<2)return{kind:"answer",text:"A transfer moves money between two of your accounts, and you have "+(accounts.length?"only one":"none")+" in MoTa. Add them first, like \"bKash account khulo, balance 5000\" and \"Cash 1000\"."};
    const fr=pick("account",intent.account,{},"From which account? (কোন অ্যাকাউন্ট থেকে?)");if(fr.ask)return fr.ask;
    const to=pick("to_account",intent.to_account,{exclude:fr.item.id},"To which account? (কোন অ্যাকাউন্টে?)");if(to.ask)return to.ask;
    const toRow=to.item.kind==="card"?acctRowOf(entries,to.item.id,today):null;
    let amount=base.amount;
    if(amount===null&&ctx.payDue&&toRow)amount=Math.max(0,-toRow.balP);
    if(amount===null)return ask(intent,"amount",{choices:toRow&&toRow.balP<0?[{label:"Full due "+fmtTk(-toRow.balP),value:"due"}]:[]});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today)});
    let fee=0;
    if(ctx.feeP!=null)fee=ctx.feeP;
    else if(intent.fee!==null){const f=mentionedPoisha(intent.fee,texts,true);if(f===null)return ask(intent,"fee",{choices:feeChoices(amount)});fee=f}
    else if(fr.item.kind==="mfs"&&to.item.kind==="cash")return ask(intent,"fee",{choices:feeChoices(amount)});
    return preview(Object.assign(base,{type:"transfer",amount,from:fr.item.id,to:to.item.id,fromName:fr.item.name,toName:to.item.name,fee,
      fromBefore:acctRowOf(entries,fr.item.id,today),toBefore:acctRowOf(entries,to.item.id,today)}),ctx);
  }
  if(a==="add_account"){
    const name=(intent.account||intent.description||"").trim();
    if(!name)return ask(intent,"account_name",{choices:[]});
    if(accounts.some(x=>low(x.name)===low(name)))return{kind:"answer",text:"You already have an account called \""+name+"\". To change its balance, say \""+name+" e ekhon 3000 ache\"."};
    const kind=intent.account_kind||guessKind(name);
    if(!kind)return ask(intent,"account_kind",{choices:Object.entries(KIND_NAME).map(([v,l])=>({label:l,value:v}))});
    const bal=ctx.balanceP!=null?ctx.balanceP:mentionedPoisha(intent.amount,texts,true);
    if(bal===null)return ask(intent,"balance",{question:kind==="card"?"How much do you owe on it now? (এখন কত বাকি?)":"How much is in it now? (এখন কত আছে?)",choices:[{label:kind==="card"?"Nothing due":"0",value:"0"}]});
    if(kind==="card")w.push("Add the card's limit and bill dates later: More → Accounts → tap the card → Edit.");
    return preview(Object.assign(base,{type:"account",kind,name,amount:bal,date:null}),ctx);
  }
  if(a==="set_balance"){
    if(!accounts.length)return{kind:"answer",text:"You haven't added any accounts yet. Say something like \"bKash account khulo, balance 5000\"."};
    const ac=pick("account",intent.account,{},"Which account? (কোন অ্যাকাউন্ট?)");if(ac.ask)return ac.ask;
    const r=acctRowOf(entries,ac.item.id,today),card=ac.item.kind==="card";
    const want=ctx.balanceP!=null?ctx.balanceP:mentionedPoisha(intent.amount,texts,true);
    if(want===null)return ask(intent,"balance",{question:card?"How much do you owe on "+ac.item.name+" now?":"How much is in "+ac.item.name+" now?",choices:[{label:card?"Nothing due":"0",value:"0"}],extras:{accountId:ac.item.id}});
    const wantBal=card?-want:want;
    if(wantBal===r.balP)return{kind:"answer",text:ac.item.name+" is already at "+balText(r)+". Nothing to change."};
    return preview(Object.assign(base,{type:"balance",amount:want,date:null,accountId:ac.item.id,name:ac.item.name,kind:ac.item.kind,beforeP:r.balP,afterP:wantBal,
      opening:getAC().openingFor(ac.item.id,wantBal,entries,today),openingBefore:ac.item.opening}),ctx);
  }
  if(a==="add_emi"){
    if(base.amount===null)return ask(intent,"amount",{question:"How much is each monthly installment? (মাসে কত?)"});
    const n=ctx.months||(countMentioned(intent.months,texts)?intent.months:null);
    if(!n)return ask(intent,"months",{choices:[3,6,12,18,24].map(x=>({label:x+" months",value:String(x)}))});
    if(!Number.isInteger(n)||n<1||n>600)return{kind:"answer",text:"The number of months should be a whole number from 1 to 600."};
    let card=null;
    if(ctx.accountId)card=accounts.find(x=>x.id===ctx.accountId&&x.kind==="card")||null;
    else if(intent.account){const r=resolveAccount(entries,intent.account,{only:"card"});
      if(r.status==="one")card=r.item;
      else if(r.status==="many")return ask(intent,"account",{question:"Which card?",choices:acctChoices(r.matches)});
      else w.push("There's no credit card called \""+intent.account+"\" in MoTa, so this EMI isn't on a card.")}
    if(!base.date)return ask(intent,"date",{question:"When was the first installment? (প্রথম কিস্তি কবে?)",choices:dateChoices(today)});
    return preview(Object.assign(base,{type:"emi",name:(intent.description||"").trim()||"EMI",months:n,cardId:card?card.id:null,cardName:card?card.name:null}),ctx);
  }
  if(a==="add_project"){
    const name=(intent.project||intent.description||"").trim(),split=intent.split==="meals"?"meals":"";
    if(!name)return ask(intent,"project_name",{question:split?"What's the mess month called? Like \"Basa December\".":"What's the project called?",choices:[]});
    if(entries.some(e=>e.type==="project"&&low(e.name)===low(name)))return{kind:"answer",text:"You already have a project called \""+name+"\". Add costs to it, like \""+name+" e lunch 500, Nayeem dise\"."};
    const people=intent.people||"",said=numbersIn(texts.join("\n"));
    if(numbersIn(people).some(n=>!said.includes(n)))return ask(intent,"people",{question:"Who's sharing it? Write the names, like Nayeem, Noman, Jinan.",choices:[]});
    const members=getPJ().parseMembers(people,split),ds=getPJ().describeSplit(members,split);
    if(!members.length)w.push("No people yet. Add them later with Edit on the "+(split?"mess":"project")+" page.");
    else if(!ds.ok)w.push(ds.text);
    return preview(Object.assign(base,{type:"project",name,date:base.date||today,members,split,splitText:members.length?ds.text:"",amount:null}),ctx);
  }
  if(a==="add_meals"){
    const pr=resolveMess(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;const p=pr.project;
    const pairs=String(intent.people||"").split(",").map(s=>s.trim()).filter(Boolean).map(s=>{const m=normDigits(s).match(/^(.*?)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(?:meals?|ta|টা|মিল)?$/i);return m&&m[1].trim()?{name:m[1].trim(),n:+m[2]}:{name:s,n:null}});
    const said=numbersIn(texts.join("\n"));
    if(!pairs.length||pairs.some(x=>x.n===null||!said.includes(x.n)||x.n>50))return ask(intent,"people",{question:"Whose meals, and how many? Like \"Rafi 2, Sabbir 3\".",choices:[],extras:{projectId:p.id}});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today),extras:{projectId:p.id}});
    const mem=p.members||[],changes=[],missing=[];
    for(const x of pairs){
      const m=matchByName(mem,x.name,y=>y.name);
      if(m.status!=="one"){missing.push(x.name);continue}
      const before=+((m.item.days||{})[base.date])||0,total=+m.item.meals>0?+m.item.meals:0;
      changes.push({name:m.item.name,before,after:x.n,totalAfter:Math.round((total-before+x.n)*100)/100});
    }
    if(missing.length)return{kind:"answer",text:missing.join(", ")+(missing.length>1?" aren't":" isn't")+" in "+p.name+". People there: "+(mem.map(m=>m.name).join(", ")||"nobody yet")+". Add someone with Edit on the mess page."};
    if(changes.every(x=>x.before===x.after))return{kind:"answer",text:"Those meals are already written for "+base.date+" in "+p.name+". Nothing to change."};
    return preview(Object.assign(base,{type:"meals",projectId:p.id,projectName:p.name,changes,amount:null}),ctx);
  }
  if(a==="add_payment"){
    const pr=projectFor(intent,ctx,true);if(pr.ask)return pr.ask;
    const p=pr.project,meals=p.split==="meals",c=getPJ().calc(p),names=c.rows.map(r=>r.name);
    const who=n=>{const m=matchByName(c.rows,n,r=>r.name);return m.status==="one"?m.item.name:null};
    const ex={projectId:p.id};
    if(!intent.person)return ask(intent,"person",{question:meals?"Who gave the money? (কে দিল?)":"Who paid? (কে দিল?)",choices:names.map(n=>({label:n,value:n})),extras:ex});
    const from=who(intent.person);
    if(!from)return{kind:"answer",text:"\""+intent.person+"\" isn't in "+p.name+". People there: "+(names.join(", ")||"nobody yet")+"."};
    let to=intent.to_person?who(intent.to_person):null,manager=false;
    if(intent.to_person&&!to)return{kind:"answer",text:"\""+intent.to_person+"\" isn't in "+p.name+". People there: "+names.join(", ")+"."};
    if(!to&&meals){const mgr=c.rows.filter(r=>r.member&&r.name!==from).sort((x,y)=>y.paidP-x.paidP)[0];if(mgr&&mgr.paidP>0){to=mgr.name;manager=true}}
    if(!to)return ask(intent,"to_person",{choices:names.filter(n=>n!==from).map(n=>({label:n,value:n})),extras:ex});
    if(to===from)return{kind:"answer",text:"The payer and the receiver are the same person. Who did "+from+" give it to?"};
    if(base.amount===null)return ask(intent,"amount",{extras:ex});
    if(!base.date)return ask(intent,"date",{choices:dateChoices(today),extras:ex});
    if(manager)w.push(to+" is taken as the manager (the one who has paid the most). Say \"to\" someone else if it went to them.");
    return preview(Object.assign(base,{type:"payment",projectId:p.id,projectName:p.name,from,to,meals}),ctx);
  }
  if(a==="mess_next_month"){
    const pr=resolveMess(intent,entries,ctx.projectId);if(pr.ask)return pr.ask;const p=pr.project;
    const r=getPJ().startNextMonth(p,{now:0,today});
    if(entries.some(e=>e.type==="project"&&low(e.name)===low(r.next.name)))return{kind:"answer",text:"\""+r.next.name+"\" already exists, so the next month has been started."};
    return preview(Object.assign(base,{type:"nextMonth",projectId:p.id,projectName:p.name,nextName:r.next.name,date:r.next.date,amount:null,today,
      people:r.next.members.map(m=>m.name),bills:r.bills.map(b=>b.cat+" "+tkTaka(b.amount)),owed:r.owed.map(t=>t.from+" → "+t.to+" "+fmtTk(t.amountP)),owedSig:owedSig(r.owed)}),ctx);
  }
  if(a==="edit_entry"||a==="delete_entry"){
    if(!intent.target_type)return ask(intent,"target_type",{choices:TARGET_CHOICES});
    const f=findTarget(intent,ctx);
    if(f.none)return{kind:"answer",text:"I couldn't find "+(/^[aeiou]/i.test(TARGET_NAME[intent.target_type])?"an ":"a ")+TARGET_NAME[intent.target_type]+" like that. Tell me its date, amount or what it was for, or find it in its list and tap it."};
    if(f.many)return ask(intent,"target",{question:"Which one? (কোনটা?)",choices:f.many.map(c=>({label:candLabel(c,entries,today),value:c.key}))});
    if(a==="delete_entry")return preview(deleteDraft(f.one,ctx,base),ctx);
    return planEdit(intent,f.one,ctx,base);
  }
  return null;
}

/* ---------- pasted SMS (read by lib/sms.js on the device, never by the model) ---------- */
const blankIntent=o=>Object.assign(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,null])),o||{});
// the same SMS always gets the same operation id, so pasting it twice can't save it twice
function smsOpId(s){
  const key=s.ref?(s.provider||s.channel||"")+"|"+s.ref:s.raw.toLowerCase().replace(/\s+/g," ");
  let h1=0x811c9dc5,h2=0x9e3779b9,h3=0x85ebca6b;
  for(let i=0;i<key.length;i++){const c=key.charCodeAt(i);h1=Math.imul(h1^c,16777619);h2=Math.imul(h2^c,2246822507);h3=Math.imul(h3^c,3266489909)}
  for(let r=0;r<3;r++){h1=Math.imul(h1^(h2>>>15),2246822507);h2=Math.imul(h2^(h3>>>13),3266489909);h3=Math.imul(h3^(h1>>>16),16777619)}
  return"ag_"+[h1,h2,h3].map(h=>(h>>>0).toString(16).padStart(8,"0")).join("");
}
const SMS_WHAT={cashout:"cash out",cashin:"cash in",addmoney:"add money",atm:"ATM withdrawal",cardpay:"card payment",recharge:"recharge",bill:"bill payment",
  received:"money received",send:"send money",payment:"payment",debit:"debit"};
// the account an SMS is about: one whose name has the card or account's last 4 digits, else the wallet's name or the kind
function smsAccountName(s,entries){
  if(s.last4){const a=entries.filter(e=>e.type==="account"&&String(e.name||"").includes(s.last4));if(a.length===1)return a[0].name}
  return s.provider||(s.channel==="mfs"?"mobile banking":s.channel);
}
/* SMS → the same intent the model would give, plus extras only the app sets (fee, date, the SMS itself).
   Returns {answer} when there's nothing to save. */
function fromSms(s,ctx){
  const{entries}=ctx,tk=p=>p/100,opId=smsOpId(s);
  const has=n=>!!n&&resolveAccount(entries,n).status!=="none";
  const where=s.provider||(s.channel==="bank"?"bank":s.channel==="card"?"card":"mobile banking");
  const label=(s.provider||(s.channel==="card"?"Card":s.channel==="bank"?"Bank":"Mobile banking"))+" SMS · "+SMS_WHAT[s.kind]+(s.ref?" · "+s.ref:"");
  const saved=entries.find(e=>e.id===opId);
  if(saved)return{answer:"This SMS is already in MoTa ("+label+", saved for "+(saved.date||"")+"). Nothing new to add.",opId};
  const own=smsAccountName(s,entries),ref=s.ref?" · "+s.ref:"",amt=tk(s.amountP);
  const meta={label,balanceP:s.channel==="card"?null:s.balanceP,account:own,provider:s.provider,channel:s.channel,last4:s.last4,side:"acct",kind:s.kind};
  const extras={sms:meta,confirmedDates:s.date?[s.date]:[]};
  const I=o=>blankIntent(Object.assign({date:s.date,amount:amt},o));
  const out=(intent,more)=>Object.assign({intent,extras:Object.assign(extras,more||{}),opId});
  const moves=(fromName,toName,side,fee)=>{meta.side=side;return out(I({action:"add_transfer",account:fromName,to_account:toName,description:SMS_WHAT[s.kind][0].toUpperCase()+SMS_WHAT[s.kind].slice(1)+ref}),{feeP:fee||0})};
  const own2=k=>"Cash out, cash in and transfers move your own money, so they aren't income or spending. Add your "+(s.provider||where)+" and Cash accounts in MoTa to keep their balances.";
  switch(s.kind){
    case"cashout":case"atm":
      if(has(own)&&has("cash"))return moves(own,"cash","from",s.feeP);
      if(s.feeP>0){meta.note=own2();return out(I({action:"add_expense",amount:tk(s.feeP),expense_kind:"micro",account:has(own)?own:null,description:(s.kind==="atm"?"ATM":"Cash out")+" charge · "+where+ref}))}
      return{answer:"This "+SMS_WHAT[s.kind]+" of "+fmtTk(s.amountP)+" had no charge, so there's nothing to add. "+own2(),opId};
    case"cashin":
      if(has(own)&&has("cash"))return moves("cash",own,"to",0);
      return{answer:"This cash in of "+fmtTk(s.amountP)+" moves your own money, so there's nothing to add. "+own2(),opId};
    case"addmoney":
      if(has(own)&&entries.filter(e=>e.type==="account").length>1)return moves(has(s.party)?s.party:null,own,"to",s.feeP);
      return{answer:"Add money of "+fmtTk(s.amountP)+" moves your own money into "+where+", so there's nothing to add. "+own2(),opId};
    case"cardpay":
      if(has(own))return moves(null,own,"to",0);
      return{answer:"This card payment of "+fmtTk(s.amountP)+" moves your own money, so there's nothing to add. Add your card in MoTa (More → Accounts) to track what you owe on it.",opId};
    case"received":
      return out(I({action:"add_earning",person:s.party,account:own,description:(s.salary?"Salary":"Received"+(s.party?" from "+s.party:""))+ref}));
    case"recharge":
      return out(I({action:"add_expense",expense_kind:"micro",account:own,description:"Mobile recharge"+(s.party?" "+s.party:"")+ref}));
    case"bill":
      return out(I({action:"add_expense",expense_kind:"macro",account:own,description:"Bill"+(s.party?": "+s.party:"")+ref}));
    default:{ // send, payment, debit: spending; a fee is part of what was spent
      const fee=s.feeP>0?s.feeP:0;
      const what=s.kind==="send"?"Send money"+(s.party?" to "+s.party:""):s.kind==="payment"?(s.party?"Payment to "+s.party:"Payment"):"Debit"+(s.party?" · "+s.party:"");
      return out(I(Object.assign({action:"add_expense",account:own,description:what+ref},fee?{amount:null,amount_expr:amt+"+"+tk(fee)}:{})));
    }
  }
}
// on the preview: where the SMS came from, and whether its balance agrees with what MoTa will show
function smsCheck(d,ctx){
  const s=ctx.sms;if(!s)return;
  let id=null,afterP=null;
  if(d.type==="transfer"){id=s.side==="to"?d.to:d.from;const b=s.side==="to"?d.toBefore:d.fromBefore;if(b)afterP=s.side==="to"?b.balP+d.amount:b.balP-d.amount-d.fee}
  else if(d.accountId){id=d.accountId;afterP=d.acctAfter?d.acctAfter.balP:null}
  const a=id&&ctx.entries.find(e=>e.id===id);
  if(a&&a.kind==="card")afterP=null;
  d.sms={label:s.label,balanceP:s.balanceP,afterP:s.balanceP!=null?afterP:null,accountId:id||null,accountName:a?a.name:null,
    provider:s.provider,channel:s.channel,last4:s.last4};
  if(s.note)d.warnings.push(s.note);
  if(!id&&s.balanceP!=null)d.warnings.push("This isn't linked to an account. After saving I can add your "+smsNewName(d.sms)+" account with the SMS balance.");
}
const smsNewName=s=>s.provider||(s.channel==="bank"?"Bank"+(s.last4?" "+s.last4:""):"mobile banking");
// after saving: offer to match the SMS balance, or to add the account the SMS is about
function smsFollowUp(d){
  const s=d.sms;if(!s||s.balanceP==null)return null;
  if(s.accountId&&s.afterP!=null){
    if(s.afterP===s.balanceP)return null;
    return{field:"sms_balance",question:"The SMS says "+s.accountName+" has "+fmtTk(s.balanceP)+", but MoTa shows "+sign(s.afterP)+". Set "+s.accountName+" to "+fmtTk(s.balanceP)+"? Past entries stay; only its opening amount changes.",
      choices:[{label:"Set to "+fmtTk(s.balanceP),value:"match"},{label:"Leave it",value:"skip"}],accountId:s.accountId,balanceP:s.balanceP};
  }
  if(!s.accountId&&(s.provider||s.channel==="bank")){
    const name=smsNewName(s);
    return{field:"sms_account",question:"Add your "+name+" account with "+fmtTk(s.balanceP)+" (the balance in this SMS)? Then the next SMS keeps it up to date.",
      choices:[{label:"Add "+name+" · "+fmtTk(s.balanceP),value:"add"},{label:"Not now",value:"skip"}],name,kind:s.provider?"mfs":"bank",balanceP:s.balanceP};
  }
  return null;
}

/* ---------- draft validation (runs on preview, after every edit, and again inside the write) ---------- */
const DRAFT_TYPES=["earning","micro","macro","loanIn","loanOut","repayment","projectItem",
  "transfer","account","balance","emi","project","meals","payment","nextMonth","edit","delete"];
const NEEDS_AMOUNT=["earning","micro","macro","loanIn","loanOut","repayment","projectItem","transfer","emi","payment"];
const NEEDS_DATE=["earning","micro","macro","loanIn","loanOut","repayment","transfer","emi","project","meals","payment","nextMonth"];
function validateDraft(d,ctx){
  const e=[];
  if(!d||!DRAFT_TYPES.includes(d.type))return["Unknown entry type."];
  const t=d.type,ents=ctx&&ctx.entries,find=id=>ents&&ents.find(x=>x.id===id);
  const isAcct=id=>{const x=find(id);return!!x&&x.type==="account"};
  if(NEEDS_AMOUNT.includes(t)&&(!Number.isInteger(d.amount)||d.amount<=0||d.amount>=MAX_POISHA))e.push("Amount must be above zero.");
  if((t==="account"||t==="balance")&&(!Number.isInteger(d.amount)||d.amount<0||d.amount>=MAX_POISHA))e.push("Enter an amount of zero or more.");
  if(NEEDS_DATE.includes(t)&&!validISO(d.date))e.push("Pick a valid date.");
  for(const k of["desc","party","category","paidBy","expr","name","from","to"])if(d[k]!=null&&(typeof d[k]!=="string"||d[k].length>200))e.push("A text field is too long.");
  if(t==="projectItem"&&(typeof d.label!=="string"||d.label.length>200))e.push("A text field is too long.");
  if((t==="loanIn"||t==="loanOut")&&!String(d.party||"").trim())e.push("Add who the loan is with.");
  if(d.returnDate&&!validISO(d.returnDate))e.push("Return date isn't a valid date.");
  if(t==="micro"&&d.expr){const p=parseExprPoisha(d.expr);if(p!==d.amount)e.push("The amounts don't add up to the total.")}
  if(t==="projectItem"&&!String(d.category||"").trim())e.push("Pick a category.");
  if(ents&&d.projectId&&!ents.some(x=>x.id===d.projectId&&x.type==="project"))e.push("That project no longer exists.");
  if(ents&&d.accountId&&!isAcct(d.accountId))e.push("That account no longer exists.");
  if(ents&&t==="repayment"){
    const l=find(d.loanId);
    if(!l)e.push("That loan no longer exists.");
    else if(d.amount>outstandingPoisha(l))e.push("Only "+fmtTk(outstandingPoisha(l))+" is still open on this loan.");
  }
  if(t==="transfer"){
    if(!d.from||!d.to||d.from===d.to)e.push("Pick two different accounts.");
    else if(ents&&(!isAcct(d.from)||!isAcct(d.to)))e.push("That account no longer exists.");
    if(!Number.isInteger(d.fee)||d.fee<0||d.fee>=MAX_POISHA)e.push("The fee must be zero or more.");
  }
  if(t==="account"){
    if(!KIND_NAME[d.kind])e.push("Pick what kind of account it is.");
    if(!String(d.name||"").trim()||d.name.length>60)e.push("Give the account a short name.");
  }
  if(t==="emi"){
    if(!Number.isInteger(d.months)||d.months<1||d.months>600)e.push("Months must be a whole number from 1 to 600.");
    if(!String(d.name||"").trim())e.push("Give the EMI a name.");
    if(ents&&d.cardId){const c=find(d.cardId);if(!c||c.type!=="account"||c.kind!=="card")e.push("That card no longer exists.")}
  }
  if(t==="project"){
    if(!String(d.name||"").trim())e.push("Give the project a name.");
    if(!Array.isArray(d.members)||d.members.length>100)e.push("Too many people.");
  }
  const proj=()=>find(d.projectId);
  if(t==="meals"){
    if(!Array.isArray(d.changes)||!d.changes.length||d.changes.some(c=>typeof c.after!=="number"||!(c.after>=0)||c.after>50))e.push("Meals must be from 0 to 50 a day.");
    if(ents&&proj()&&proj().split!=="meals")e.push("That isn't a mess.");
  }
  if(t==="payment"&&(!String(d.from||"").trim()||!String(d.to||"").trim()||low(d.from)===low(d.to)))e.push("Pick two different people.");
  if(t==="edit"){
    const s=d.set||{};
    if(!Object.keys(s).length&&d.fee==null)e.push("Nothing to change.");
    if("amount" in s&&!(toPoisha(s.amount)>0&&toPoisha(s.amount)<MAX_POISHA))e.push("Amount must be above zero.");
    if("date" in s&&!validISO(s.date))e.push("Pick a valid date.");
    if("returnDate" in s&&s.returnDate&&!validISO(s.returnDate))e.push("Return date isn't a valid date.");
    if("months" in s&&!(Number.isInteger(s.months)&&s.months>=1&&s.months<=600))e.push("Months must be a whole number from 1 to 600.");
    for(const k of["desc","party","name","label","cat","paidBy"])if(k in s&&(typeof s[k]!=="string"||s[k].length>200||(["name","label","cat"].includes(k)&&!s[k].trim())))e.push("A text field is empty or too long.");
    if(ents&&s.accountId&&!isAcct(s.accountId))e.push("That account no longer exists.");
    if(d.fee!=null&&(!Number.isInteger(d.fee)||d.fee<0||d.fee>=MAX_POISHA))e.push("The fee must be zero or more.");
  }
  if((t==="edit"||t==="delete")&&ents){
    const x=find(d.targetId);
    if(!x||(d.idx!=null&&x.type!=="project"))e.push("That entry no longer exists.");
  }
  return e;
}
const TYPE_LABEL={earning:"Earning",micro:"Micro expense",macro:"Macro expense",loanIn:"Loan received",loanOut:"Loan given",repayment:"Loan repayment",projectItem:"Project cost",
  transfer:"Transfer",account:"New account",balance:"Balance update",emi:"EMI",project:"New project",meals:"Meals",payment:"Payment",nextMonth:"Next mess month",edit:"Change",delete:"Delete"};
const sign=p=>(p<0?"−":"")+fmtTk(Math.abs(p));
const moveText=(name,b,a)=>name+(b?" · "+balText(b)+" → "+balText(a):"");
function editValue(k,v,d){
  if(v===null||v===undefined||v==="")return"—";
  if(k==="amount")return tkTaka(v);
  if(k==="accountId")return(d.names&&d.names[v])||"(removed account)";
  return String(v);
}
function describeDraft(d){
  const t=d.type,rows=[["Type",t==="project"&&d.split==="meals"?"New mess month":t==="edit"||t==="delete"?TYPE_LABEL[t]+" "+(TARGET_NAME[d.targetType]||"entry"):TYPE_LABEL[t]]];
  if(NEEDS_AMOUNT.includes(t))rows.push([t==="emi"?"Each month":"Amount",fmtTk(d.amount)]);
  if(t==="micro"&&d.expr&&/[+-]/.test(d.expr.replace(/^[-+]/,"")))rows.push(["Adds up",d.expr]);
  if(d.date&&!["emi","nextMonth","project"].includes(t))rows.push(["Date",d.date]);
  if(t==="repayment"){
    rows.push(["Loan",(d.loanType==="loanIn"?"From ":"To ")+d.party]);
    rows.push(["Open before",fmtTk(d.outstandingBefore)],["Open after",fmtTk(d.outstandingBefore-d.amount)]);
    if(d.outstandingBefore-d.amount===0)rows.push(["Status","Marked as returned"]);
  }
  if(t==="projectItem"){rows.push([/^mess$/i.test(d.projectName)?"Mess":"Project",d.projectName],["Category",d.category+(d.newCategory?" (new)":"")],["Item",d.label]);if(d.paidBy)rows.push(["Paid by",d.paidBy]);
    if(d.even!=null)rows.push(["Shared",d.even?"Equally (fixed bill)":"By meals"])}
  else if(d.projectName&&!["meals","payment","nextMonth"].includes(t))rows.push(["Project",d.projectName]);
  if(d.party&&t!=="repayment")rows.push([t==="loanOut"?"To":"From",d.party]);
  if(d.accountId&&d.accountName&&t!=="balance")rows.push([d.accountDir==="in"?"Received in":"Paid from",moveText(d.accountName,d.acctBefore,d.acctAfter)]);
  if(t==="transfer"){
    const fb=d.fromBefore,tb=d.toBefore;
    rows.push(["From",moveText(d.fromName,fb,fb&&{kind:fb.kind,balP:fb.balP-d.amount-d.fee})],["To",moveText(d.toName,tb,tb&&{kind:tb.kind,balP:tb.balP+d.amount})]);
    if(d.fee)rows.push(["Fee",fmtTk(d.fee)+" from "+d.fromName+", counts as spent"]);
  }
  if(t==="account")rows.push(["Name",d.name],["Kind",KIND_NAME[d.kind]],[d.kind==="card"?"Due now":"Balance now",fmtTk(d.amount)]);
  if(t==="balance")rows.push(["Account",d.name],[d.kind==="card"?"Due before":"Balance before",d.kind==="card"?fmtTk(Math.max(0,-d.beforeP)):sign(d.beforeP)],
    [d.kind==="card"?"Due now":"Balance now",fmtTk(d.amount)],["How","The opening amount changes so the balance matches. Past entries stay."]);
  if(t==="emi"){rows.push(["Name",d.name],["Months",String(d.months)],["Total",fmtTk(d.amount*d.months)],["First installment",d.date]);if(d.cardName)rows.push(["Card",d.cardName])}
  if(t==="project"){rows.push(["Name",d.name],["Starts",d.date],["Split",d.splitText||(d.split==="meals"?"By meals":"Equally")])}
  if(t==="meals"){rows.push(["Mess",d.projectName]);d.changes.forEach(c=>rows.push([c.name,(c.before===c.after?"":c.before+" → ")+c.after+" meal"+(c.after===1?"":"s")+" (month "+c.totalAfter+")"]))}
  if(t==="payment")rows.push([d.meals?"Mess":"Project",d.projectName],[d.meals?"Who gave":"Who paid",d.from],["To",d.to]);
  if(t==="nextMonth"){rows.push(["From",d.projectName],["New month",d.nextName],["Starts",d.date],["People",d.people.join(", ")||"—"]);
    if(d.bills.length)rows.push(["Bills copied",d.bills.join(" · ")]);
    rows.push(["Still owed",d.owed.length?d.owed.join(" · ")+" (carried over)":"Nothing"])}
  if(t==="edit"){rows.push(["Entry",d.label]);
    Object.keys(d.set).filter(k=>EDIT_LABEL[k]).forEach(k=>rows.push([EDIT_LABEL[k],editValue(k,d.before[k],d)+" → "+editValue(k,d.set[k],d)]));
    if(d.fee!=null)rows.push(["Fee",fmtTk(d.feeBefore)+" → "+fmtTk(d.fee)])}
  if(t==="delete")rows.push(["Entry",d.label]);
  if(d.desc&&!["projectItem","account","emi","project","edit","delete","meals","nextMonth"].includes(t))rows.push(["Description",d.desc]);
  if(d.sms){rows.push(["Read from",d.sms.label]);
    if(d.sms.balanceP!=null&&d.sms.afterP!=null)rows.push(["SMS balance",fmtTk(d.sms.balanceP)+(d.sms.afterP===d.sms.balanceP?" ✓ same as MoTa":" · MoTa will show "+sign(d.sms.afterP))])}
  if(d.returnDate)rows.push(["Return by",d.returnDate]);
  return rows;
}
// the chat line after a save
function doneText(d){
  const t=d.type;
  if(t==="transfer")return"Saved ✓ Transfer "+fmtTk(d.amount)+", "+d.fromName+" → "+d.toName+(d.fee?", fee "+fmtTk(d.fee):"")+".";
  if(t==="account")return"Saved ✓ "+d.name+" ("+KIND_NAME[d.kind]+") with "+(d.kind==="card"?"due ":"")+fmtTk(d.amount)+".";
  if(t==="balance")return"Saved ✓ "+d.name+" is now "+(d.kind==="card"?"due "+fmtTk(d.amount):fmtTk(d.amount))+".";
  if(t==="emi")return"Saved ✓ EMI "+d.name+", "+fmtTk(d.amount)+" a month for "+d.months+" months.";
  if(t==="project")return"Saved ✓ "+(d.split==="meals"?"Mess month ":"Project ")+d.name+".";
  if(t==="meals")return"Saved ✓ Meals for "+d.date+" in "+d.projectName+".";
  if(t==="payment")return"Saved ✓ "+d.from+" → "+d.to+" "+fmtTk(d.amount)+" in "+d.projectName+".";
  if(t==="nextMonth")return"Started ✓ "+d.nextName+".";
  if(t==="edit")return"Changed ✓ "+d.label+".";
  if(t==="delete")return"Deleted ✓ "+d.label+".";
  return"Saved ✓ "+TYPE_LABEL[t]+" "+fmtTk(d.amount)+".";
}

/* ---------- writes (FB-003 atomic, FB-004 idempotent, FB-006 audit) ---------- */
function newOperationId(rand){
  const b=new Uint8Array(12);(rand||(a=>globalThis.crypto.getRandomValues(a)))(b);
  return"ag_"+Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
}
function draftToOp(d,{uid,opId,now}){
  const audit={source:"ai_agent",operationId:opId,createdBy:uid};
  const amount=d.amount/100,t=d.type;
  if(t==="projectItem"){const item=Object.assign({cat:d.category.trim(),label:(d.label||d.category).trim(),amount,paidBy:(d.paidBy||"").trim()},d.even?{even:true}:{},audit,{createdAt:now});
    return{kind:"appendItem",opId,docId:d.projectId,item}}
  if(t==="repayment")return{kind:"repay",opId,docId:d.loanId,repayment:Object.assign({date:d.date,amount},audit,{createdAt:now})};
  const steps=[],create=(id,data)=>steps.push({do:"create",id,data});
  if(t==="transfer"){
    create(opId,Object.assign({type:"transfer",createdAt:now,date:d.date,amount,from:d.from,to:d.to,desc:(d.desc||"").trim()},audit));
    // the fee is a small expense from the sending account, saved with the transfer (same id + "_fee", like the app does)
    if(d.fee>0)create(opId+"_fee",{type:"micro",date:d.date,amount:d.fee/100,expr:String(d.fee/100),desc:"Transaction fee · "+d.fromName+" → "+d.toName,accountId:d.from,transferId:opId,createdAt:now});
  }
  else if(t==="account")create(opId,Object.assign({type:"account",kind:d.kind,name:d.name.trim(),opening:d.kind==="card"?(d.amount?-amount:0):amount,createdAt:now},audit));
  else if(t==="balance")steps.push({do:"update",id:d.accountId,set:{opening:d.opening},expect:{opening:d.openingBefore??null}});
  else if(t==="emi")create(opId,Object.assign({type:"emi",name:d.name.trim(),amount,months:d.months,date:d.date,createdAt:now},d.cardId?{cardId:d.cardId}:{},audit));
  else if(t==="project")create(opId,Object.assign({type:"project",name:d.name.trim(),date:d.date,createdAt:now,members:d.members,items:[]},d.split==="meals"?{split:"meals"}:{},audit));
  else if(t==="meals")steps.push({do:"meals",id:d.projectId,date:d.date,changes:d.changes.map(c=>({name:c.name,before:c.before,after:c.after}))});
  else if(t==="payment")steps.push({do:"push",id:d.projectId,field:"payments",item:Object.assign({from:d.from,to:d.to,amount,date:d.date},audit,{createdAt:now})});
  else if(t==="nextMonth")steps.push({do:"nextMonth",id:d.projectId,newId:opId,name:d.nextName,date:d.date,today:d.today,owedSig:d.owedSig,now,audit});
  else if(t==="edit"){
    if(Object.keys(d.set).length)steps.push(d.idx!=null?{do:"item",id:d.targetId,idx:d.idx,expect:d.expect,set:d.set}:{do:"update",id:d.targetId,set:d.set,expect:d.expect});
    const fd=d.feeData,fee=d.fee;
    if(fd&&d.feeDoc&&fee===0)steps.push({do:"delete",id:d.feeDoc.id,expect:d.feeDoc.expect});
    else if(fd&&d.feeDoc&&(fee!=null||d.set.date))steps.push({do:"update",id:d.feeDoc.id,expect:d.feeDoc.expect,
      set:Object.assign({},fee!=null?{amount:fee/100,expr:String(fee/100)}:{},d.set.date?{date:d.set.date}:{})});
    else if(fd&&!d.feeDoc&&fee>0)steps.push({do:"create",id:d.targetId+"_fee",data:{type:"micro",date:fd.date,amount:fee/100,expr:String(fee/100),desc:fd.desc,accountId:fd.accountId,transferId:d.targetId,createdAt:now}});
  }
  else if(t==="delete"){
    if(d.idx!=null)steps.push({do:"item",id:d.targetId,idx:d.idx,expect:d.expect,remove:true});
    else{steps.push({do:"delete",id:d.targetId,expect:d.expect});(d.also||[]).forEach(x=>steps.push({do:"delete",id:x.id,optional:true}))}
  }
  if(steps.length)return{kind:"steps",opId,docId:steps[0].id,steps};
  const data=Object.assign({type:t,createdAt:now,date:d.date,amount,desc:(d.desc||"").trim()},audit);
  if(t==="micro")data.expr=d.expr||String(amount);
  if(t==="earning"||t==="loanIn"||t==="loanOut")data.party=(d.party||"").trim();
  if(t==="loanIn"||t==="loanOut"){data.returnDate=d.returnDate||"";data.settled=false}
  if(t==="earning"&&d.projectId)data.projectId=d.projectId;
  if(d.accountId)data.accountId=d.accountId;
  return{kind:"create",opId,docId:opId,data};
}
class OpError extends Error{constructor(code,msg){super(msg);this.code=code}}
const CHANGED="This changed since the preview (maybe on another device). Nothing was saved. Ask me again to see it as it is now.";
const r2=x=>Math.round(x*100)/100;
// a project item by position, or where it moved to if the list changed
function findItem(items,idx,expect){
  if(items[idx]&&matches(items[idx],expect))return idx;
  const at=items.map((x,i)=>x&&matches(x,expect)?i:-1).filter(i=>i>=0);
  return at.length===1?at[0]:-1;
}
// one step of a multi-document write; returns false when it was already done (a retry), throws when the data moved on
function applyStep(s,docs,op){
  const cur=docs[s.id];
  if(s.do==="create"){if(cur)return false;docs[s.id]={data:s.data,write:"set"};return true}
  if(!cur||cur.write==="delete"){if(s.do==="delete")return false;throw new OpError("not_found","That entry no longer exists.")}
  const d=cur.data;
  if(s.do==="delete"){if(s.expect&&!matches(d,s.expect))throw new OpError("conflict",CHANGED);docs[s.id]={data:d,write:"delete"};return true}
  const put=nd=>{docs[s.id]={data:nd,write:"set"};return true};
  if(s.do==="update"){
    if(Object.keys(s.set).length&&matches(d,s.set))return false;
    if(s.expect&&!matches(d,s.expect))throw new OpError("conflict",CHANGED);
    return put(Object.assign({},d,s.set));
  }
  if(d.type!=="project")throw new OpError("bad_target","That isn't a project.");
  if(s.do==="push"){
    const list=d[s.field]||[];
    if(list.some(x=>x&&x.operationId===s.item.operationId))return false;
    return put(Object.assign({},d,{[s.field]:list.concat([s.item])}));
  }
  if(s.do==="item"){
    const items=(d.items||[]).slice(),i=findItem(items,s.idx,s.expect);
    if(s.remove){if(i<0)return false;items.splice(i,1);return put(Object.assign({},d,{items}))}
    if(i<0){if(items.some(x=>x&&matches(x,s.set)))return false;throw new OpError("conflict",CHANGED)}
    items[i]=Object.assign({},items[i],s.set);return put(Object.assign({},d,{items}));
  }
  if(s.do==="meals"){
    if(d.split!=="meals")throw new OpError("bad_target","That isn't a mess.");
    let members=(d.members||[]).map(m=>Object.assign({},m,m.days?{days:Object.assign({},m.days)}:{}));
    const at=s.changes.map(c=>members.findIndex(m=>low(m.name)===low(c.name)));
    if(at.some(i=>i<0))throw new OpError("conflict",CHANGED);
    const now=s.changes.map((c,k)=>+((members[at[k]].days||{})[s.date])||0);
    if(s.changes.every((c,k)=>now[k]===c.after))return false;
    if(s.changes.some((c,k)=>now[k]!==c.before))throw new OpError("conflict",CHANGED);
    s.changes.forEach((c,k)=>{const PJ=getPJ();members=PJ.stepMeal(members,at[k],s.date,r2(c.after-c.before))});
    return put(Object.assign({},d,{members}));
  }
  if(s.do==="nextMonth"){
    if(d.split!=="meals")throw new OpError("bad_target","That isn't a mess.");
    if(docs[s.newId])return false;
    const r=getPJ().startNextMonth(Object.assign({},d),{name:s.name,date:s.date,now:s.now,today:s.today});
    if(owedSig(r.owed)!==s.owedSig)throw new OpError("conflict",CHANGED);
    docs[s.newId]={data:Object.assign(r.next,s.audit),write:"set"};
    if(r.moved.length)put(Object.assign({},d,{payments:(d.payments||[]).concat(r.moved)}));
    return true;
  }
  throw new OpError("bad_op","Unknown operation.");
}
// db: {runTransaction(fn), doc(id)} with Firestore-compat transaction semantics
async function commitOp(op,db){
  return db.runTransaction(async tx=>{
    if(op.kind==="steps"){
      // every read comes before any write, as Firestore transactions require
      const ids=[...new Set(op.steps.flatMap(s=>s.newId?[s.id,s.newId]:[s.id]))],docs={},refs={};
      for(const id of ids){refs[id]=db.doc(id);const sn=await tx.get(refs[id]);docs[id]=sn.exists?{data:sn.data(),write:null}:null}
      let did=0;for(const s of op.steps)if(applyStep(s,docs,op))did++;
      if(!did)return{status:"duplicate",id:op.docId};
      for(const id of ids){const x=docs[id];if(!x||!x.write)continue;if(x.write==="delete")tx.delete(refs[id]);else tx.set(refs[id],x.data)}
      return{status:"saved",id:op.docId};
    }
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
  if(q.query_kind==="balances"){
    const AC=getAC(),s=AC.summarize(entries,today);
    if(!s.rows.length)return{text:"You haven't added any accounts yet. Say \"bKash account khulo, balance 5000\" and I'll add one."};
    const row=r=>"• "+r.name+": "+(r.kind==="card"?"due "+fmtTk(r.dueP)+(r.availP!=null?" · "+sign(r.availP)+" available":""):sign(r.balP));
    if(q.account){
      const m=resolveAccount(entries,q.account);
      if(m.status==="none")return{text:"There's no account called \""+q.account+"\". Your accounts: "+s.rows.map(r=>r.name).join(", ")+"."};
      const pick=m.status==="one"?[m.item]:m.matches,rows=s.rows.filter(r=>pick.some(a=>a.id===r.id));
      const lines=rows.map(row);
      if(rows.length===1){
        const mv=AC.movements(rows[0].id,entries,today).slice(0,5);
        if(mv.length)lines.push("Last moves:",...mv.map(x=>"  "+shortDay(x.date)+" · "+(x.emi?(x.entry.name||"EMI")+" installment "+x.emi:x.entry.type==="transfer"?"Transfer "+nameOf(entries,x.entry.from)+" → "+nameOf(entries,x.entry.to):(x.entry.desc||x.entry.party||TYPE_LABEL[x.entry.type]))+" · "+(x.p<0?"−":"+")+fmtTk(Math.abs(x.p))));
      }
      return{text:lines.join("\n"),basis:"Balance = opening amount + money in − money out of entries linked to the account, its transfers"+(rows.some(r=>r.kind==="card")?" and EMI installments billed to the card":"")+", up to "+today+"."};
    }
    const owed=of("loanOut").reduce((t,l)=>t+outstandingPoisha(l),0),owe=of("loanIn").reduce((t,l)=>t+outstandingPoisha(l),0);
    const L=[...s.rows.map(row),"","Cash, mobile and bank: "+sign(s.spendP)];
    if(s.rows.some(r=>r.kind==="savings"))L.push("Savings: "+sign(s.savingsP));
    if(s.rows.some(r=>r.kind==="card"))L.push("Cards owed: "+fmtTk(Math.max(0,-s.cardP)));
    if(s.emiLeftP)L.push("EMIs still to pay: "+fmtTk(s.emiLeftP));
    L.push("Net worth: "+sign(s.netP));
    if(owed||owe)L.push("With loans (owed to you "+fmtTk(owed)+", you owe "+fmtTk(owe)+"): "+sign(s.netP+owed-owe));
    return{text:L.join("\n"),basis:"Each balance = its opening amount + money in − money out of entries linked to it, transfers, and EMI installments billed to cards up to "+today+". Entries without an account don't change any balance. Net worth = accounts − EMIs still to pay."};
  }
  if(q.query_kind==="emis"){
    const AC=getAC(),list=of("emi").map(e=>Object.assign({e},AC.emiStatus(e,today)));
    if(!list.length)return{text:"You have no EMIs in MoTa. Add one like \"phone EMI 2500 taka 12 mash\"."};
    const open=list.filter(x=>!x.done),left=open.reduce((t,x)=>t+x.leftP,0);
    const L=list.map(x=>"• "+(x.e.name||"EMI")+": "+fmtTk(x.monthlyP)+"/month, "+x.paid+" of "+x.months+" paid"+(x.done?" · done":" · "+fmtTk(x.leftP)+" left · next "+x.next)+(x.e.cardId?" · on "+nameOf(entries,x.e.cardId):""));
    L.push("Still to pay: "+fmtTk(left)+(open.length?", "+fmtTk(open.reduce((t,x)=>t+x.monthlyP,0))+" a month":""));
    return{text:L.join("\n"),basis:"Installments due on or before "+today+" count as paid. Interest isn't added; the amount is what you entered for each month."};
  }
  if(q.query_kind==="project_status"){
    const p=entries.find(e=>e.id===q.projectId),PJ=getPJ();
    if(p.split==="meals")return{text:PJ.messSummary(p,tkTaka),basis:"Meal rate = bazar ÷ all meals. Fixed bills are shared equally. Deposits and payments already made are counted."};
    const c=PJ.calc(p),pay=c.pctOk?PJ.settle(c.rows):[];
    const L=[p.name+": costs "+fmtTk(c.totalP)+" ("+c.count+" item"+(c.count===1?"":"s")+")",...c.rows.map(r=>"• "+r.name+": share "+fmtTk(r.shareP)+", paid "+fmtTk(r.paidP+r.sentP-r.gotP)+" → "+(r.balP===0?"even":r.balP>0?"gets back "+fmtTk(r.balP):"owes "+fmtTk(-r.balP)))];
    if(!c.pctOk)L.push("The split doesn't add up to 100%, so who pays whom can't be worked out yet.");
    else if(pay.length)L.push("To settle:",...pay.map(t=>t.from+" → "+t.to+": "+fmtTk(t.amountP)));
    else if(c.rows.length)L.push("Everyone is even.");
    return{text:L.join("\n"),basis:"Shares follow the project's split ("+(c.mode==="equal"?"equal":"percentages")+"). Payments already made are counted."};
  }
  if(q.query_kind==="list"){
    const r=periodRange(q.period||"this_month",today,q.period_from,q.period_to);
    if(!r)return{text:"I need a valid start and end date for that period."};
    const[from,to,label]=r;
    const types=q.target_type&&TARGET_TYPES[q.target_type]?TARGET_TYPES[q.target_type]:["earning","micro","macro","loanIn","loanOut","transfer"];
    let acc=null;
    if(q.account){const m=resolveAccount(entries,q.account);if(m.status==="one")acc=m.item.id;else return{text:m.status==="many"?"Which account? "+m.matches.map(a=>a.name).join(", ")+".":"There's no account called \""+q.account+"\"."}}
    const list=entries.filter(e=>types.includes(e.type)&&e.date>=from&&e.date<=to&&(!acc||e.accountId===acc||e.from===acc||e.to===acc)).sort(byRecent);
    if(!list.length)return{text:"Nothing "+label+(acc?" in "+nameOf(entries,acc):"")+"."};
    const L=list.slice(0,15).map(e=>"• "+candLabel({e,date:e.date},entries,today)+(e.type==="micro"||e.type==="macro"?"":" ("+TYPE_LABEL[e.type]+")"));
    if(list.length>15)L.push("…and "+(list.length-15)+" more.");
    const sum=t=>sumPoisha(list.filter(e=>t.includes(e.type)));
    const tot=[["Earned",["earning"]],["Spent",["micro","macro"]],["Lent",["loanOut"]],["Borrowed",["loanIn"]],["Moved",["transfer"]]].filter(([,t])=>list.some(e=>t.includes(e.type))).map(([l,t])=>l+" "+fmtTk(sum(t)));
    L.push(tot.join(" · "));
    return{text:L.join("\n"),basis:list.length+" entr"+(list.length===1?"y":"ies")+" by date, "+from+" to "+to+" ("+label+")"+(acc?", in "+nameOf(entries,acc):"")+"."};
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
  plan,validateDraft,describeDraft,doneText,newOperationId,draftToOp,commitOp,OpError,periodRange,runQuery,TYPE_LABEL,KIND_NAME,guessKind,resolveAccount,
  blankIntent,smsOpId,fromSms,smsFollowUp};
});
