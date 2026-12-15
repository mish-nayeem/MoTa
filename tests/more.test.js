// Unit tests for the agent's newer jobs: keeping an account apart from the main total, saying what counts in it,
// where the month is heading, everything with one person, and opening a page. All of it is worked out on the device.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const P=require("../agent/prompt.js");

const TODAY="2026-12-14";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const ctx=(entries,extra)=>Object.assign({entries,today:TODAY,texts:[]},extra||{});
const E=[
  {id:"cs",type:"account",kind:"cash",name:"Cash",opening:1000},
  {id:"bk",type:"account",kind:"mfs",name:"bKash",opening:500},
  {id:"e1",type:"earning",amount:40000,date:"2026-12-01",desc:"Salary",party:"Acme",accountId:"cs"},
  {id:"e2",type:"earning",amount:5000,date:"2026-12-05",desc:"Received",party:"Rahim",accountId:"bk"},
  {id:"m1",type:"micro",amount:280,date:"2026-12-02",desc:"Lunch",accountId:"cs"},
  {id:"m2",type:"micro",amount:700,date:"2026-12-10",desc:"Lunch with Rahim",accountId:"bk"},
  {id:"M1",type:"macro",amount:12000,date:"2026-12-03",desc:"House rent",accountId:"cs"},
  {id:"t1",type:"transfer",amount:2000,date:"2026-12-06",from:"bk",to:"cs"},
  {id:"l1",type:"loanOut",amount:3000,date:"2026-11-02",party:"Rahim",returnDate:"2026-12-10",repayments:[{amount:1000,date:"2026-11-20",accountId:"bk"}]},
  {id:"l2",type:"loanIn",amount:500,date:"2026-10-02",party:"Rahim"},
  {id:"l3",type:"loanOut",amount:900,date:"2026-12-01",party:"Rahim Uddin"},
  {id:"r1",type:"recurring",name:"Wi-Fi",amount:1200,day:20,entryType:"macro",date:"2026-01-01"},
  {id:"r2",type:"recurring",name:"Freelance",amount:8000,day:28,entryType:"earning",date:"2026-01-01",accountId:"cs"},
  {id:"b1",type:"budget",name:"Food",amount:5000},
  {id:"p1",type:"project",name:"Cox trip",date:"2026-11-01",members:[{name:"Rahim"},{name:"Me"}],items:[{amount:2000,cat:"Food",paidBy:"Me"}]}
];

test("schema: the new actions, questions and fields; every prompt example is a valid answer",()=>{
  for(const a of["set_account_total","open_page"])assert.ok(A.ACTIONS.includes(a));
  for(const k of["how_counted","forecast","person"])assert.ok(A.QUERY_KINDS.includes(k));
  assert.deepEqual(A.FIELDS.page.enum,A.PAGES);
  assert.equal(A.FIELDS.in_main.type,"boolean");
  assert.ok(P.GEMINI_SCHEMA.required.includes("in_main")&&P.GEMINI_SCHEMA.required.includes("page"));
  for(const[u,j]of P.EXAMPLES){const v=A.validateIntent(A.blankIntent(JSON.parse(j)));assert.ok(v.ok,u+": "+JSON.stringify(v.errors))}
  assert.match(P.systemPrompt(TODAY),/set_account_total/);assert.match(P.systemPrompt(TODAY),/"forecast"/);
});

test("apart: asked when unclear; kept apart with this month's change; already apart; counted again; no accounts",()=>{
  let r=A.plan(I({action:"set_account_total",account:"bKash"}),ctx(E));
  assert.equal(r.kind,"ask");assert.equal(r.field,"in_main");assert.equal(r.extras.accountId,"bk");
  assert.deepEqual(r.choices.map(c=>c.value),["false","true"]);
  r=A.plan(I({action:"set_account_total",in_main:false}),ctx(E,{accountId:"bk"}));
  assert.equal(r.kind,"answer");assert.deepEqual(r.apply.apart,{id:"bk",name:"bKash",on:true});
  assert.match(r.text,/bKash is now kept apart/);
  assert.match(r.text,/earned ৳45,000 → ৳40,000, spent ৳12,980 → ৳12,280, left ৳32,020 → ৳27,720/);
  assert.match(r.text,/cash out, send money\) still isn't earning or spending/);
  assert.match(r.basis,/this device only/);
  r=A.plan(I({action:"set_account_total",account:"bKash",in_main:false}),ctx(E,{apart:["bk"]}));
  assert.equal(r.apply,undefined);assert.match(r.text,/already kept apart/);
  r=A.plan(I({action:"set_account_total",account:"bkash",in_main:true}),ctx(E,{apart:["bk"]}));
  assert.deepEqual(r.apply.apart,{id:"bk",name:"bKash",on:false});assert.match(r.text,/counts in your main total again/);
  r=A.plan(I({action:"set_account_total",account:"Nagad",in_main:false}),ctx(E));
  assert.equal(r.field,"account");assert.match(r.question,/no account called “Nagad”/);
  r=A.plan(I({action:"set_account_total",account:"bKash",in_main:false}),ctx(E.filter(e=>e.type!=="account")));
  assert.match(r.text,/no accounts yet/);
});

test("apart: the month's answers leave it out and say so; balances and lists don't; a deleted account isn't apart",()=>{
  const c=ctx(E,{apart:["bk"]});
  let r=A.runQuery(I({action:"query",query_kind:"summary"}),c);
  assert.match(r.text,/Earned ৳40,000 · Spent ৳12,280/);assert.match(r.basis,/Not counting bKash \(kept apart/);
  r=A.runQuery(I({action:"query",query_kind:"money_left"}),c);assert.match(r.text,/Money left this month: ৳27,720/);
  r=A.runQuery(I({action:"query",query_kind:"budget"}),c);assert.match(r.text,/Food: ৳280 of ৳5,000/);
  r=A.runQuery(I({action:"query",query_kind:"top_spending"}),c);assert.doesNotMatch(r.text,/Lunch with Rahim/);
  // asking about bKash itself still answers in full
  r=A.runQuery(I({action:"query",query_kind:"top_spending",account:"bKash"}),c);assert.match(r.text,/Spent ৳700 this month from bKash/);
  r=A.runQuery(I({action:"query",query_kind:"balances",account:"bKash"}),c);assert.match(r.text,/bKash: ৳3,800/);
  r=A.runQuery(I({action:"query",query_kind:"list",account:"bKash"}),c);assert.match(r.text,/Earned ৳5,000/);
  // the transfer and the loan repayment aren't earnings or spending either way
  assert.deepEqual(A.mainOnly(E,c).map(e=>e.id).filter(id=>!E.find(x=>x.id===id&&x.type==="account")).sort(),
    E.filter(e=>e.type!=="account"&&e.id!=="e2"&&e.id!=="m2").map(e=>e.id).sort());
  assert.equal(A.apartOf(ctx(E,{apart:["gone","bk"]})).size,1);
});

test("apart: a preview into a kept-apart account says it won't count; it doesn't fill a budget",()=>{
  let r=A.plan(I({action:"add_expense",amount:600,date:"today",description:"Lunch",expense_kind:"micro",account:"bKash"}),Object.assign(ctx(E,{apart:["bk"]}),{texts:["aj bKash theke lunch 600"]}));
  assert.equal(r.kind,"preview");
  assert.ok(r.draft.warnings.includes("bKash is kept apart from your main total, so this doesn't count in Spent on Home."));
  assert.equal(r.draft.budgets.length,0);
  r=A.plan(I({action:"add_expense",amount:600,date:"today",description:"Lunch",expense_kind:"micro",account:"Cash"}),Object.assign(ctx(E,{apart:["bk"]}),{texts:["aj lunch 600"]}));
  assert.ok(!r.draft.warnings.some(w=>/kept apart/.test(w)));
  assert.equal(r.draft.budgets[0].beforeP,28000);
  r=A.plan(I({action:"add_earning",amount:300,date:"today",account:"bKash"}),Object.assign(ctx(E,{apart:["bk"]}),{texts:["aj bKash e 300 pelam"]}));
  assert.ok(r.draft.warnings.some(w=>/doesn't count in Earned on Home/.test(w)));
});

test("how it counts: for an account, for loans, and everything",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"how_counted",account:"bKash",target_type:"earning"}),ctx(E));
  assert.match(r.text,/^bKash counts in your main total/);assert.match(r.text,/December 2026 in bKash: earned ৳5,000, spent ৳700 \(counted\)/);
  assert.match(r.text,/bKash alada rakho/);assert.match(r.text,/received” SMS is saved as an earning/);assert.doesNotMatch(r.text,/A loan you give/);
  r=A.runQuery(I({action:"query",query_kind:"how_counted",account:"bKash"}),ctx(E,{apart:["bk"]}));
  assert.match(r.text,/^bKash is kept apart/);assert.match(r.text,/\(not counted\)/);assert.match(r.text,/A transfer/);
  r=A.runQuery(I({action:"query",query_kind:"how_counted",target_type:"loan"}),ctx(E,{apart:["bk"]}));
  assert.match(r.text,/^Kept apart from your main total: bKash\./);assert.match(r.text,/money paid back on it, doesn't change Earned, Spent or Left/);
  assert.match(r.text,/December 2026 so far: earned ৳40,000, spent ৳12,280, left ৳27,720/);
  r=A.runQuery(I({action:"query",query_kind:"how_counted"}),ctx(E));
  assert.match(r.text,/EMI installment/);assert.match(r.text,/Project and mess costs/);
  assert.match(A.runQuery(I({action:"query",query_kind:"how_counted",account:"Nagad"}),ctx(E)).text,/no account called “Nagad”/);
});

test("forecast: daily pace, repeats still to come, the month's end and a daily limit",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"forecast"}),ctx(E));
  assert.match(r.text,/^December 2026, 17 days to go:/);
  assert.match(r.text,/So far: earned ৳45,000, spent ৳12,980 \(micro ৳980, macro ৳12,000\), left ৳32,020/);
  assert.match(r.text,/about ৳70 a day, so about ৳1,190 more by the 31st/);
  assert.match(r.text,/• 20 Dec · Wi-Fi −৳1,200\n• 28 Dec · Freelance \+৳8,000/);
  assert.match(r.text,/earned about ৳53,000, spent about ৳15,370, so about ৳37,630 left/);
  assert.match(r.text,/up to about ৳2,283 a day/);
  // a repeat already added or skipped this month isn't counted again
  const done=E.map(e=>e.id==="r1"?Object.assign({},e,{done:["2026-12"]}):e);
  assert.doesNotMatch(A.runQuery(I({action:"query",query_kind:"forecast"}),ctx(done)).text,/Wi-Fi/);
  // in the first days, last month's pace
  r=A.runQuery(I({action:"query",query_kind:"forecast"}),Object.assign(ctx(E.concat([{id:"n1",type:"micro",amount:3000,date:"2026-11-15",desc:"Bazar"}])),{today:"2026-12-03"}));
  assert.match(r.text,/about ৳100 a day \(from November 2026\)/);
  // spending more than coming in
  r=A.runQuery(I({action:"query",query_kind:"forecast"}),ctx([{id:"x",type:"micro",amount:1400,date:"2026-12-07"},{id:"y",type:"earning",amount:1000,date:"2026-12-01"}]));
  assert.match(r.text,/more spent than earned/);assert.match(r.text,/Even with no more daily spending|keep daily spending under/);
  assert.match(A.runQuery(I({action:"query",query_kind:"forecast"}),ctx([])).text,/I need some of December 2026/);
});

test("person: loans both ways, money from them, expenses naming them, projects; an exact name wins",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"person",person:"rahim"}),ctx(E));
  assert.match(r.text,/^Rahim:/);
  assert.match(r.text,/You lent ৳3,000 · ৳2,000 still owed to you\n• 2 Nov · ৳3,000 · ৳1,000 paid back · ৳2,000 left · due 10 Dec \(4 days overdue\)/);
  assert.match(r.text,/You borrowed ৳500 · you still owe ৳500/);
  assert.match(r.text,/Money from Rahim: ৳5,000 in 1 earning/);
  assert.match(r.text,/Expenses that mention rahim: ৳700 in 1 entry/);
  assert.match(r.text,/• Cox trip: Rahim owes ৳1,000/);
  assert.match(r.text,/In all, Rahim owes you ৳1,500\./);
  assert.doesNotMatch(r.text,/900/,"Rahim Uddin is someone else");
  r=A.runQuery(I({action:"query",query_kind:"person",person:"Uddin"}),ctx(E));
  assert.match(r.text,/^Rahim Uddin:/);assert.match(r.text,/৳900 still owed to you/);
  assert.match(A.runQuery(I({action:"query",query_kind:"person",person:"Karim"}),ctx(E)).text,/found nothing with “Karim”/);
  assert.match(A.runQuery(I({action:"query",query_kind:"person"}),ctx(E)).text,/^Whose\?/);
});

test("open a page: Expense for last month's macro, an account, a project, History for a period; asks or explains otherwise",()=>{
  let r=A.plan(I({action:"open_page",page:"expense",expense_kind:"macro",period:"last_month"}),ctx(E));
  assert.deepEqual(r.nav,{tab:"expense",seg:"macro",month:"2026-11"});assert.equal(r.text,"Opening Macro expenses for November 2026.");
  r=A.plan(I({action:"open_page",account:"bkash"}),ctx(E));assert.deepEqual(r.nav,{tab:"accounts",account:"bk"});
  r=A.plan(I({action:"open_page",page:"project",project:"cox"}),ctx(E));assert.deepEqual(r.nav,{tab:"project",project:"p1"});
  r=A.plan(I({action:"open_page",page:"loan",loan_direction:"given"}),ctx(E));assert.deepEqual(r.nav,{tab:"loan",loanSeg:"loanOut"});
  r=A.plan(I({action:"open_page",page:"history",period:"last_3_months"}),ctx(E));
  assert.deepEqual(r.nav,{tab:"history",hist:{period:"custom",from:"2026-10-01",to:TODAY}});
  r=A.plan(I({action:"open_page",page:"history",period:"this_month"}),ctx(E));assert.deepEqual(r.nav,{tab:"history",month:"2026-12",hist:{period:"month"}});
  r=A.plan(I({action:"open_page",page:"history"}),ctx(E));assert.deepEqual(r.nav.hist,{period:"all"});
  assert.match(A.plan(I({action:"open_page",page:"accounts",account:"Nagad"}),ctx(E)).text,/no account called “Nagad”\. Your accounts: Cash, bKash/);
  assert.equal(A.plan(I({action:"open_page"}),ctx(E)).nav,undefined);
  // a mess opens on the Mess page
  const mess={id:"ms",type:"project",name:"Basa December",split:"meals",date:"2026-12-01",members:[{name:"Rafi"}],items:[]};
  r=A.plan(I({action:"open_page",page:"mess",project:"mess"}),ctx(E.concat([mess])));assert.deepEqual(r.nav,{tab:"mess",project:"ms"});
});

test("savings plan with an account kept apart still counts its balance as money you have",()=>{
  const old=[];for(const m of["2026-09","2026-10","2026-11"])old.push({id:"s"+m,type:"earning",amount:30000,date:m+"-01",accountId:"cs"},{id:"x"+m,type:"micro",amount:20000,date:m+"-05",accountId:"cs"});
  const r=A.runQuery(I({action:"query",query_kind:"savings_plan",amount:20000,months:4,description:"Phone"}),Object.assign(ctx(E.concat(old),{apart:["bk"]}),{texts:["4 mash e 20000 takar phone"]}));
  assert.match(r.text,/You also have ৳[\d,]+ in cash, mobile banking and bank now/);
  const have=+r.text.match(/You also have ৳([\d,]+)/)[1].replace(/,/g,"");
  assert.ok(have>3000,"bKash's own balance is part of it");
  assert.match(r.basis,/Not counting bKash/);
});

// six months of a salary, a freelance client every other month, Netflix, rent (already a repeat) and lunches
function history(){
  const L=[{id:"cs",type:"account",kind:"cash",name:"Cash"},{id:"bk",type:"account",kind:"mfs",name:"bKash"},
    {id:"rec",type:"recurring",name:"House rent",amount:12000,day:2,entryType:"macro",date:"2026-01-01"}];
  ["2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"].forEach((m,i)=>{
    L.push({id:"s"+i,type:"earning",amount:40000,date:m+"-01",desc:"Salary",party:"Acme"});
    if(i%2)L.push({id:"f"+i,type:"earning",amount:5000,date:m+"-15",desc:"Freelance",party:"Upwork",accountId:"bk"});
    L.push({id:"n"+i,type:"micro",amount:1100,date:m+"-05",desc:"Netflix"},{id:"r"+i,type:"macro",amount:12000,date:m+"-02",desc:"House rent"});
    for(let d=3;d<28;d+=4){const day=m+"-"+String(d).padStart(2,"0");if(day<=TODAY)L.push({id:"l"+i+"_"+d,type:"micro",amount:200,date:day,desc:"Lunch"})}
  });
  return L;
}

test("trend: a kind of spending month by month with the average; income; everything; one word; an account kept apart",()=>{
  const H=history();
  let r=A.runQuery(I({action:"query",query_kind:"trend",category:"Food"}),ctx(H));
  assert.match(r.text,/^Food, month by month:\n• Jul 2026: ৳1,400\n/);assert.match(r.text,/• Dec 2026 \(so far\): ৳600/);
  assert.match(r.text,/Average ৳1,400 a month over the last 5 full months\. The same every month\./);
  assert.match(r.text,/This month so far: ৳600, 43% of the average, on day 14 of 31\./);
  r=A.runQuery(I({action:"query",query_kind:"trend",target_type:"earning"}),ctx(H));
  assert.match(r.text,/• Jul 2026: ৳45,000\n• Aug 2026: ৳40,000/);assert.match(r.text,/Highest Jul 2026 \(৳45,000\), lowest Aug 2026 \(৳40,000\)/);
  r=A.runQuery(I({action:"query",query_kind:"trend",target_type:"earning"}),ctx(H,{apart:["bk"]}));
  assert.match(r.text,/• Jul 2026: ৳40,000/);assert.match(r.basis,/Not counting bKash/);
  r=A.runQuery(I({action:"query",query_kind:"trend",period:"last_3_months"}),ctx(H));
  assert.match(r.text,/^Month by month:\n• Oct 2026: earned ৳40,000, spent ৳14,500, left ৳25,500\n• Nov 2026: earned ৳45,000/);
  assert.match(r.text,/On average over 2 full months: earned ৳42,500, spent ৳14,500, left ৳28,000 a month\./);
  r=A.runQuery(I({action:"query",query_kind:"trend",target_text:"Netflix"}),ctx(H));assert.match(r.text,/^“Netflix”, month by month:/);
  r=A.runQuery(I({action:"query",query_kind:"trend",target_text:"Foodpanda"}),ctx(H));assert.match(r.text,/Nothing spent on “Foodpanda” in the last 6 months/);
});

test("income sources, things written twice, and spending that comes back every month",()=>{
  const H=history();
  let r=A.runQuery(I({action:"query",query_kind:"income_sources"}),ctx(H));
  assert.match(r.text,/^Earned ৳2,95,000 this year from 2 sources:\n• Acme: ৳2,80,000 \(95%\) · 7 times, last 1 Dec\n• Upwork: ৳15,000 \(5%\) · 3 times, last 15 Nov/);
  assert.match(r.text,/Acme is 95% of what came in\./);
  r=A.runQuery(I({action:"query",query_kind:"income_sources",period:"last_month"}),ctx(H,{apart:["bk"]}));assert.match(r.text,/from 1 source:/);
  // the same tea twice; a cake at the same price isn't the same thing
  const D=H.concat([{id:"d1",type:"micro",amount:250,date:"2026-12-10",desc:"Tea"},{id:"d2",type:"micro",amount:250,date:"2026-12-10",desc:"tea"},{id:"d3",type:"micro",amount:250,date:"2026-12-10",desc:"Cake"}]);
  r=A.runQuery(I({action:"query",query_kind:"duplicates"}),ctx(D));
  assert.match(r.text,/• 10 Dec · Tea · ৳250 — 2 times/);assert.doesNotMatch(r.text,/Cake/);assert.match(r.text,/"10 Dec er Tea 250 delete koro"/);
  assert.match(A.runQuery(I({action:"query",query_kind:"duplicates"}),ctx(H)).text,/^Nothing looks written twice/);
  r=A.runQuery(I({action:"query",query_kind:"regulars"}),ctx(H));
  assert.match(r.text,/• Netflix: about ৳1,100 a month, 6 of 6 months, around the 5th/);
  assert.doesNotMatch(r.text,/Lunch/,"several times a month isn't a monthly bill");
  assert.match(r.text,/Already set as monthly repeats: House rent\./);assert.match(r.text,/"proti mash er 5 tarikh e Netflix 1100"/);
  assert.match(A.runQuery(I({action:"query",query_kind:"regulars"}),ctx([])).text,/didn't find spending that comes back/);
});

function fakeDb(list){
  const docs=new Map(list.map(e=>{const d=Object.assign({},e);delete d.id;return[e.id,JSON.parse(JSON.stringify(d))]}));
  return{docs,doc:id=>({id}),async runTransaction(fn){const writes=[];
    const tx={get:async ref=>({exists:docs.has(ref.id),data:()=>JSON.parse(JSON.stringify(docs.get(ref.id)))}),
      set:(ref,d)=>writes.push(()=>docs.set(ref.id,JSON.parse(JSON.stringify(d)))),
      update:(ref,patch)=>writes.push(()=>docs.set(ref.id,Object.assign(docs.get(ref.id),JSON.parse(JSON.stringify(patch))))),
      delete:ref=>writes.push(()=>docs.delete(ref.id))};
    const r=await fn(tx);writes.forEach(w=>w());return r}};
}
const SAVED=E.concat([
  {id:"a1",type:"micro",amount:120,date:"2026-12-13",desc:"Bhat",source:"ai_agent",operationId:"a1",createdAt:Date.parse("2026-12-13T09:00:00")},
  {id:"a2",type:"micro",amount:40,date:"2026-12-14",desc:"Rickshaw",source:"ai_agent",operationId:"a2",createdAt:Date.parse("2026-12-14T13:05:00")},
  {id:"a3",type:"loanOut",amount:1000,date:"2026-12-14",party:"Joy",source:"ai_agent",operationId:"a3",createdAt:Date.parse("2026-12-14T13:05:00")}]);

test("take back the last save: everything saved at once is shown and deleted together; one; nothing to take back",async()=>{
  let r=A.plan(I({action:"undo_last"}),ctx(SAVED));
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"bulk");assert.equal(r.draft.mode,"delete");assert.equal(r.draft.count,2);
  const rows=A.describeDraft(r.draft);
  assert.deepEqual(rows[0],["Type","Delete 2 entries"]);assert.ok(rows.some(([,v])=>v==="14 Dec · Loan to Joy · ৳1,000"));
  assert.match(r.draft.warnings[0],/^The last thing I saved \(2 entries at once\), at 13:05 today\. Undo brings it back\./);
  assert.deepEqual(A.validateDraft(r.draft,{entries:SAVED}),[]);
  const db=fakeDb(SAVED),res=await A.commitOp(A.draftToOp(r.draft,{uid:"u1",opId:A.newOperationId(),now:1}),db);
  assert.equal(res.status,"saved");assert.ok(!db.docs.has("a2")&&!db.docs.has("a3")&&db.docs.has("a1"));
  assert.equal(A.doneText(r.draft),"Deleted ✓ 2 entries.");
  r=A.plan(I({action:"undo_last"}),ctx(SAVED.filter(e=>e.id!=="a2"&&e.id!=="a3")));
  assert.equal(r.draft.type,"delete");assert.match(r.draft.warnings[0],/at 09:00 on 13 Dec/);
  assert.match(A.plan(I({action:"undo_last"}),ctx(E)).text,/nothing I saved that I can take back/);
});

test("split a bill: my share is spent, the others' shares are owed to me; someone else paid; odd amounts; asks",()=>{
  const sx=(o,t)=>A.plan(I(Object.assign({action:"split_expense",date:"today",expense_kind:"micro"},o)),Object.assign(ctx(E),{texts:[t]}));
  let r=sx({amount:600,people:"Rahim, ami",description:"Lunch",account:"bKash"},"aj Rahim ar ami lunch 600, ami dilam bKash theke");
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"batch");
  assert.deepEqual(r.draft.items.map(d=>[d.type,d.amount,d.party||"",d.accountId||""]),[["micro",30000,"","bk"],["loanOut",30000,"Rahim","bk"]]);
  assert.match(r.draft.warnings[0],/^৳600 split equally between you and Rahim: ৳300 each\. You paid, so Rahim's share is saved as money owed to you\./);
  r=sx({amount:1000,people:"Rahim, Karim",description:"Dinner"},"aj Rahim, Karim ar ami dinner 1000");
  assert.deepEqual(r.draft.items.map(d=>d.amount),[33334,33333,33333]);assert.match(r.draft.warnings[0],/between you, Rahim and Karim: ৳333.33 each \(yours ৳333.34\)/);
  r=sx({amount:900,people:"Rahim, Karim",paid_by:"Karim",description:"Pizza"},"aj Rahim, Karim ar ami pizza 900, Karim dise");
  assert.deepEqual(r.draft.items.map(d=>[d.type,d.amount,d.party||""]),[["micro",30000,""],["loanIn",30000,"Karim"]]);
  assert.match(r.draft.warnings[0],/Karim paid, so your share is also saved as money you owe Karim\./);
  // an amount the user never wrote isn't split
  assert.equal(sx({amount:700,people:"Rahim"},"aj Rahim ar ami lunch khailam").field,"amount");
  assert.equal(sx({amount:600},"aj 600 bill share korlam").field,"people");
  // micro or macro is asked about when it can't be remembered from earlier entries
  r=A.plan(I({action:"split_expense",date:"today",amount:600,people:"Rahim",description:"Kacchi"}),Object.assign(ctx(E),{texts:["aj Rahim ar ami kacchi 600"]}));
  assert.equal(r.field,"expense_kind");assert.match(r.question,/^Kacchi ৳300 — /);
  // an account picked from the chips goes on every line
  r=A.plan(I({action:"split_expense",date:"today",amount:600,people:"Rahim",description:"Lunch",expense_kind:"micro"}),Object.assign(ctx(E),{texts:["aj Rahim ar ami lunch 600"],accountId:"cs"}));
  assert.deepEqual(r.draft.items.map(d=>d.accountId),["cs","cs"]);
});

test("by account, and a message asking for a loan back",()=>{
  let r=A.runQuery(I({action:"query",query_kind:"by_account"}),ctx(E,{apart:["bk"]}));
  assert.match(r.text,/^By account, this month:\n• Cash: earned ৳40,000, spent ৳12,280 · moved in ৳2,000, out ৳0\n• bKash \(kept apart\): earned ৳5,000, spent ৳700 · moved in ৳0, out ৳2,000/);
  assert.match(r.text,/Most spending went out of Cash\./);
  assert.match(A.runQuery(I({action:"query",query_kind:"by_account"}),ctx(E.filter(e=>e.type!=="account"))).text,/no accounts yet/);
  r=A.runQuery(I({action:"query",query_kind:"reminder_text",person:"rahim"}),ctx(E));
  assert.equal(r.copy,"Rahim, kemon achen? 2 Nov e je ৳3,000 dhar nisilen, tar ৳1,000 peyechi, baki ৳2,000. 10 Dec er moddhe dewar kotha chilo. Shubidha moto diye dile khub upokar hoy. Dhonnobad!");
  assert.match(r.text,/^Here's a message for Rahim \(৳2,000 still owed to you\)/);
  r=A.runQuery(I({action:"query",query_kind:"reminder_text",person:"Uddin"}),ctx(E));assert.match(r.copy,/^Rahim Uddin, kemon achen\? 1 Dec e je ৳900 dhar nisilen, seta ekhono baki ache\. Shubidha/);
  const owe=[{id:"x",type:"loanIn",amount:500,date:"2026-12-01",party:"Joy"}];
  r=A.runQuery(I({action:"query",query_kind:"reminder_text",person:"Joy"}),ctx(owe));assert.equal(r.copy,undefined);assert.match(r.text,/You owe Joy ৳500/);
  assert.match(A.runQuery(I({action:"query",query_kind:"reminder_text",person:"Nobody"}),ctx(E)).text,/No open loan with “Nobody”/);
});
