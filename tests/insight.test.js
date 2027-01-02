// Unit tests for the shape of spending, where to spend less, loans cut against each other, statement downloads,
// names written in Bangla or English letters, and deleting many projects at once.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const P=require("../agent/prompt.js");

const T="2026-12-15";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const E=[{id:"cs",type:"account",kind:"cash",name:"Cash",opening:3000},{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:2000}];
// 95 days: tea every day, a hangout every Friday and Saturday, food delivery every 10 days, two subscriptions on the 5th
for(let i=0;i<95;i++){const d=new Date(Date.UTC(2026,11,15-i)).toISOString().slice(0,10),wd=new Date(d+"T00:00:00Z").getUTCDay();
  E.push({id:"c"+i,type:"micro",amount:20,date:d,desc:"Cha"});
  if(wd===5||wd===6)E.push({id:"w"+i,type:"micro",amount:600,date:d,desc:"Hangout"});
  if(i%10===0)E.push({id:"f"+i,type:"micro",amount:700,date:d,desc:"Foodpanda"});
  if(d.endsWith("-05"))E.push({id:"n"+i,type:"macro",amount:800,date:d,desc:"Netflix"},{id:"s"+i,type:"macro",amount:300,date:d,desc:"Spotify"})}
E.push({id:"p1",type:"project",name:"Srimangal trip",date:"2026-12-14",members:[{name:"Nayeem"}],items:[{amount:6000,cat:"Food",label:"Hotel"},{amount:4000,cat:"Transportation",label:"Bus"}]},
  {id:"p2",type:"project",name:"Bandarban trip",date:"2026-12-14",members:[{name:"Nayeem"}],items:[{amount:9600,cat:"Food",label:"All"}]},
  {id:"p3",type:"project",name:"Old trip",date:"2026-10-01",members:[],items:[]},
  {id:"lo",type:"loanOut",amount:3000,date:"2026-11-01",party:"Rahim"},{id:"li",type:"loanIn",amount:1000,date:"2026-12-01",party:"Rahim"},
  {id:"li2",type:"loanIn",amount:500,date:"2026-12-03",party:"Rahim"},{id:"k1",type:"loanOut",amount:200,date:"2026-12-01",party:"Karim"});
const P_=(o,t,x)=>A.plan(I(o),Object.assign({entries:E,today:T,texts:[t]},x||{}));

test("schema and prompt: the new questions, actions and the file format",()=>{
  for(const k of["spending_pattern","save_tips"])assert.ok(A.QUERY_KINDS.includes(k));
  for(const a of["offset_loans","download"])assert.ok(A.ACTIONS.includes(a));
  assert.deepEqual(A.FIELDS.format.enum,["csv","pdf"]);assert.ok(P.GEMINI_SCHEMA.required.includes("format"));
  const sp=P.systemPrompt(T);for(const w of["spending_pattern","save_tips","offset_loans","download"])assert.match(sp,new RegExp(w));
  assert.match(sp,/target_type any kind: expense, earning, loan, transfer, project/);assert.match(sp,/"all" for everything of every kind/);
  for(const[u,j]of P.EXAMPLES){const v=A.validateIntent(A.blankIntent(JSON.parse(j)));assert.ok(v.ok,u+": "+JSON.stringify(v.errors))}
});

test("names in Bangla or English letters sound alike",()=>{
  for(const[a,b]of[["শ্রীমঙ্গল","Srimangal"],["শ্রীমঙ্গলের","Srimangal"],["বান্দরবান","Bandarban"],["বিকাশ","bKash"],["নগদ","Nagad"],["রহিম","Rahim"],
    ["জিসান","Jisan"],["নাঈম","Nayeem"],["কক্সবাজার","Cox's Bazar"],["ব্যাংক","Bank"],["ভাড়া","vara"],["ফাহিম","Fahim"]])assert.equal(A.phonKey(a),A.phonKey(b),a+" / "+b);
  assert.ok(A.soundsLike("শ্রীমঙ্গল ট্রিপ প্রোজেক্টটা","Srimangal trip"));
  assert.ok(!A.soundsLike("বান্দরবান","Srimangal trip"));
  assert.ok(!A.soundsLike("রনি","Rahim"));
});

test("a project named in Bangla is found; this month's projects deleted together with their costs",()=>{
  let r=P_({action:"delete_entry",target_type:"project",target_text:"শ্রীমঙ্গল"},"শ্রীমঙ্গলের প্রজেক্টটা ডিলিট করে দাও");
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"delete");assert.deepEqual(A.describeDraft(r.draft,{entries:E})[1],["Entry","Srimangal trip · 14 Dec"]);
  r=P_({action:"delete_entry",target_type:"project",target_text:"শ্রীমঙ্গল ট্রিপ প্রোজেক্টটা"},"শ্রীমঙ্গল ট্রিপ প্রোজেক্টটা ডিলিট কর");assert.equal(r.kind,"preview");
  // a person and an account written in Bangla
  r=P_({action:"loan_repayment",amount:500,person:"রহিম",loan_direction:"given",date:"today"},"aj রহিম 500 ferot dilo");assert.equal(r.draft.loanId,"lo");
  r=P_({action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro",account:"বিকাশ",date:"today"},"aj বিকাশ theke bhat 120");assert.equal(r.draft.accountId,"bk");
  r=P_({action:"bulk_delete",target_type:"project",period:"this_month"},"এই মাসের যতগুলো প্রজেক্ট ক্রিয়েট করা আছে সেগুলো ডিলিট কর");
  assert.equal(r.kind,"preview");
  const rows=A.describeDraft(r.draft,{entries:E});
  assert.deepEqual(rows.slice(0,4),[["Type","Delete 2 projects"],["Which","this month"],["Entries","Srimangal trip · 14 Dec"],["","Bandarban trip · 14 Dec"]]);
  assert.deepEqual(rows.at(-1),["Their costs","৳19,600"]);
  assert.deepEqual(r.draft.warnings,["Their 3 costs go with them."]);
  assert.deepEqual(r.draft.ops.map(o=>o.id).sort(),["p1","p2"]);
  assert.equal(A.doneText(r.draft),"Deleted ✓ 2 projects.");
  // all of them, when the user says so; projects aren't changed many at a time
  r=P_({action:"bulk_delete",target_type:"project"},"sob project delete koro");
  assert.equal(r.kind,"preview");assert.deepEqual(A.describeDraft(r.draft,{entries:E}).slice(0,2),[["Type","Delete all 3 projects"],["Which","All of them"]]);
  assert.match(P_({action:"bulk_edit",target_type:"project",period:"this_month",description:"x"},"ei mash er project er nam x koro").text,/^I can change many earnings, expenses, loans or transfers at once/);
});

test("spending pattern: by day of the week, weekends, halves of the month, the busiest day",()=>{
  const r=P_({action:"query",query_kind:"spending_pattern"},"kon din beshi khoroch hoy?");
  const L=r.text.split("\n");
  assert.match(L[0],/^Your spending in the last 3 months \(since 1 Oct\), 76 days:$/);
  assert.match(L[1],/^About ৳\d+ a day in all; ৳\d+ of it is daily \(micro\) spending\.$/);
  assert.equal(L[2],"Daily spending by day of the week:");
  assert.deepEqual(L.slice(3,10).map(x=>x.slice(2,5)),["Sat","Sun","Mon","Tue","Wed","Thu","Fri"]);
  assert.match(r.text,/Weekend \(Fri–Sat\): about ৳684 a day; other days about ৳\d+\./);
  assert.match(r.text,/Busiest day: \w+day \d+ \w+, ৳1,320\./);
  assert.match(r.text,/Days with no daily spending: 0 of 76\./);
  assert.match(A.plan(I({action:"query",query_kind:"spending_pattern",period:"today"}),{entries:E,today:T,texts:["aj"]}).text,/^I need at least a week/);
});

test("where to spend less: weekends, a kind with no budget, delivery, small things, subscriptions, with a total",()=>{
  const r=P_({action:"query",query_kind:"save_tips"},"kivabe khoroch komabo?");
  const L=r.text.split("\n");
  assert.equal(L[0],"Where you could spend less (from the last 90 days):");
  assert.match(r.text,/\d\. Weekends cost about ৳\d+ a day, other days about ৳\d+\. Cutting weekend spending halfway to a normal day saves about ৳[\d,]+ a month\./);
  assert.match(r.text,/\d\. Eating out and delivery: about ৳2,100 a month\./);
  assert.match(r.text,/\d\. Cha: 90 times in 90 days, about ৳600 a month\. Half as often saves about ৳300 a month\./);
  assert.match(r.text,/\d\. Paid every month: Netflix ৳800, Spotify ৳300, about ৳13,200 a year\./);
  assert.match(r.text,/No budget for Fun yet/);
  assert.match(L.at(-1),/^Together, about ৳[\d,]+ a month: ৳[\d,]+ in a year\.$/);
  assert.match(A.plan(I({action:"query",query_kind:"save_tips"}),{entries:[],today:T,texts:["x"]}).text,/^I need some of your expenses/);
});

test("loans both ways with one person cut against each other; one way only; who",()=>{
  let r=P_({action:"offset_loans",person:"Rahim"},"Rahim ar amar dhar kata-kati koro");
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"batch");
  assert.deepEqual(r.draft.items.map(x=>[x.loanId,x.amount/100,x.accountId||null]),[["lo",1500,null],["li",1000,null],["li2",500,null]]);
  assert.deepEqual(r.draft.warnings,["Rahim owes you ৳3,000 and you owe Rahim ৳1,500. Cut against each other, both go down by ৳1,500; no money moves and no account changes.","After this, Rahim owes you ৳1,500."]);
  const rows=A.describeDraft(r.draft,{entries:E});
  assert.deepEqual(rows[0],["Type","Loans cut against each other"]);assert.deepEqual(rows.at(-1),["Each side","৳1,500 less, no money moves"]);
  assert.deepEqual(A.validateDraft(r.draft,{entries:E}),[]);
  assert.equal(A.doneText(r.draft),"Saved ✓ Loans with Rahim cut against each other: ৳1,500 less on each side.");
  const op=A.draftToOp(r.draft,{uid:"u",opId:A.newOperationId(),now:1});assert.equal(JSON.stringify(op).match(/"do":"repay"/g).length,3);
  assert.match(P_({action:"offset_loans",person:"Karim"},"Karim ar amar dhar kata-kati koro").text,/^Karim owes you ৳200, and you don't owe Karim anything, so there's nothing to cut against each other\./);
  r=P_({action:"offset_loans"},"dhar kata-kati koro");assert.equal(r.kind,"ask");assert.deepEqual(r.choices,[{label:"Rahim",value:"Rahim"}]);
  assert.match(P_({action:"offset_loans",person:"Joy"},"Joy er sathe kata-kati").text,/^There are no open loans with “Joy”/);
});

test("download: History for the period, as Excel (CSV) or PDF; asks which when not said",()=>{
  let r=P_({action:"download",format:"csv",period:"this_month"},"ei mash er hisab CSV file e dao");
  assert.deepEqual(r.nav,{tab:"history",month:"2026-12",hist:{period:"month",type:"all"},download:"csv"});
  assert.match(r.text,/^Downloading the Excel \(CSV\) file for December 2026\./);
  r=P_({action:"download",format:"pdf",period:"last_month",target_type:"expense"},"last month er khoroch er PDF statement dao");
  assert.deepEqual(r.nav,{tab:"history",month:"2026-11",hist:{period:"month",type:"expense"},download:"pdf"});
  assert.match(r.text,/^Making the PDF statement for November 2026 \(expense only\)\./);
  // one day: its own page rather than the statement
  r=P_({action:"download",format:"pdf",period:"today"},"ajker hisab er PDF dao");
  assert.equal(r.nav.hist.from,T);assert.equal(r.nav.hist.to,T);assert.equal(r.nav.download,"pdf");
  assert.match(r.text,/^Here's the PDF for today: spending, income and loans/);assert.doesNotMatch(r.text,/print window/);
  r=P_({action:"download",format:"csv"},"sob hisab excel e dao");assert.deepEqual(r.nav.hist,{period:"all",type:"all"});assert.match(r.text,/for all time/);
  r=P_({action:"download",period:"all"},"sob hisab dao file e");assert.equal(r.kind,"ask");assert.equal(r.field,"format");
  assert.deepEqual(r.choices.map(c=>c.value),["csv","pdf"]);
});

test("What I can do: every action and question is listed, each with a line about it and something to try",()=>{
  const listed=A.ABILITIES.flatMap(g=>g.items.flatMap(i=>i.do));
  const need=[...A.ACTIONS.filter(a=>!["query","cancel","help","unsupported"].includes(a)),...A.QUERY_KINDS];
  assert.deepEqual(need.filter(x=>!listed.includes(x)),[],"listed nowhere");
  assert.deepEqual(listed.filter(x=>!need.includes(x)),[],"not an action or a question");
  assert.equal(new Set(listed).size,listed.length,"listed twice");
  const ex=[];
  assert.deepEqual(A.ABILITIES.map(g=>g.key),["add","change","accounts","loans","projects","budgets","ask","plan","tuition","files"]);   // each has a colour and an icon in index.html
  for(const g of A.ABILITIES){assert.ok(g.group&&g.items.length);assert.ok(!g.feat||["acct","emi","mess","tuition"].includes(g.feat));
    for(const i of g.items){assert.ok(i.t&&i.d.endsWith("."),i.t);assert.ok(i.ex.length||i.paste,i.t);assert.ok(!i.feat||["acct","emi","mess","tasks"].includes(i.feat));ex.push(...i.ex)}}
  assert.equal(new Set(ex).size,ex.length,"an example twice");
  // the examples the model was taught answer as listed
  const taught=new Map(P.EXAMPLES.map(([u,j])=>[u,JSON.parse(j)]));
  for(const g of A.ABILITIES)for(const i of g.items)for(const x of i.ex)if(taught.has(x)){const j=taught.get(x);assert.ok(i.do.includes(j.action==="query"?j.query_kind:j.action),x)}
});

test("agent: a project cost paid by several people; parts must be written and add up; an edit keeps them in step",()=>{
  const E2=[{id:"px",type:"project",name:"Cox trip",date:"2026-12-10",members:[{name:"Nayeem"},{name:"Noman"},{name:"Jisan"}],items:[{cat:"Food",label:"Dinner",amount:900,paidBy:"Noman 600, Nayeem 300"}]}];
  const go=(o,t)=>A.plan(I(o),{entries:E2,today:T,texts:[t]});
  const cost=pb=>({action:"add_project_cost",amount:800,project:"Cox trip",category:"Food",paid_by:pb,description:"Lunch"});
  let r=go(cost("Noman 500, Nayeem 300"),"Cox trip e lunch 800, Noman 500 ar Nayeem 300 dise");
  assert.equal(r.kind,"preview");assert.deepEqual(A.describeDraft(r.draft,{entries:E2}).at(-1),["Paid by","Noman ৳500 · Nayeem ৳300"]);
  assert.deepEqual(A.validateDraft(r.draft,{entries:E2}),[]);assert.match(JSON.stringify(A.draftToOp(r.draft,{uid:"u",opId:A.newOperationId(),now:1})),/"paidBy":"Noman 500, Nayeem 300"/);
  assert.match(A.validateDraft(Object.assign({},r.draft,{amount:90000}),{entries:E2})[0],/^The parts add up to ৳800, but the cost is ৳900\./);
  r=go(cost("Noman 500, Nayeem"),"Cox trip e lunch 800, Noman 500 baki Nayeem");assert.deepEqual(A.describeDraft(r.draft,{entries:E2}).at(-1),["Paid by","Noman ৳500 · Nayeem ৳300"]);
  r=go(cost("Noman 500, Nayeem 200"),"Cox trip e lunch 800, Noman 500 ar Nayeem 200 dise");assert.equal(r.kind,"ask");assert.match(r.question,/^The parts add up to ৳700, but the cost is ৳800\./);
  r=go(cost("Noman 500, Nayeem 300"),"Cox trip e lunch 800, Noman ar Nayeem dise");   // parts the user never wrote
  assert.equal(r.kind,"ask");assert.match(r.question,/^Who paid how much\?/);
  assert.equal(go({action:"edit_entry",target_type:"project_cost",target_text:"Dinner",amount:1000},"Cox trip er dinner 1000 hobe").text,
    "Who paid adds up to ৳900 (Noman 600, Nayeem 300), not ৳1,000. Say who paid how much of the ৳1,000 too.");
  r=go({action:"edit_entry",target_type:"project_cost",target_text:"Dinner",amount:1000,paid_by:"Noman 600, Nayeem 400"},"Cox trip er dinner 1000, Noman 600 Nayeem 400");
  assert.equal(r.kind,"preview");assert.deepEqual(r.draft.set,{amount:1000,paidBy:"Noman 600, Nayeem 400"});
});
