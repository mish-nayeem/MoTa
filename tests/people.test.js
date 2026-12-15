// Unit tests for one message with several people, each with their own amount: one entry for each person,
// even when the model hands back only one; and amounts the user wrote that a single entry would leave out.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const P=require("../agent/prompt.js");

const TODAY="2026-12-15";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const E=[
  {id:"cs",type:"account",kind:"cash",name:"Cash",opening:1000},
  {id:"lr",type:"loanOut",amount:3000,date:"2026-11-02",party:"Rahim"},
  {id:"lk",type:"loanOut",amount:800,date:"2026-11-01",party:"Karim"},
  {id:"m1",type:"micro",amount:60,date:"2026-12-01",desc:"Bus"}
];
const go=(o,t,extra)=>A.plan(I(Object.assign({date:"today"},o)),Object.assign({entries:E,today:TODAY,texts:[t]},extra||{}));
const lines=r=>r.draft.items.map(d=>d.type+" "+(d.party||d.desc)+" "+d.amount/100);
const USER="loan create koro nayeem 6000 pay jisan 7000 pay ajke oder theke ei taka loan nisi";

test("pairs: each name with its own amount; days, counts, dates and phone numbers left out",()=>{
  assert.deepEqual(A.pairsIn([USER]),[{word:"nayeem",link:"",p:600000},{word:"jisan",link:"",p:700000}]);
  assert.deepEqual(A.pairsIn(["নাঈমকে ৬,০০০ আর জিসানের কাছ থেকে ৭০০০ টাকা"]).map(x=>[x.word,x.link,x.p]),[["নাঈম","ke",600000],["জিসান","er kache theke",700000]]);
  assert.deepEqual(A.pairsIn(["Rahim ke 1000 dilam, 15 tarikh e ferot dibe, 2 jon, Dec 15, 15/12, 01712345678"]).map(x=>[x.word,x.p]),[["Rahim",100000]]);
  assert.deepEqual(A.pairsIn(["Sabbir 6k, Rafi 5 hazar, bazar 20+300+40"]).map(x=>[x.word,x.p]),[["Sabbir",600000],["Rafi",500000]]);
  assert.deepEqual(A.pairsIn(["aj 500 pelam"]),[{word:null,link:"",p:50000}]);
});

test("one loan from the model for two people becomes one loan each, in one preview",()=>{
  for(const amount of[6000,13000,7000]){   // the first person's amount, the total, or the other one
    const r=go({action:"add_loan_taken",amount,person:"Nayeem"},USER);
    assert.equal(r.kind,"preview");assert.equal(r.draft.type,"batch");
    assert.deepEqual(lines(r),["loanIn Nayeem 6000","loanIn Jisan 7000"]);
    assert.ok(r.draft.items.every(d=>d.date===TODAY));
    assert.equal(r.draft.warnings[0],"Your message has 2 people, each with their own amount, so each gets their own entry.");
    assert.equal(r.intent.action,"add_many");assert.equal(r.intent.items.length,2);
  }
  // in Bangla, with the model's spelling kept for the one it named
  const b=go({action:"add_loan_given",amount:500,person:"Rahim"},"আজ রহিমকে ৫০০ আর করিমকে ৭০০ টাকা ধার দিলাম");
  assert.deepEqual(lines(b),["loanOut Rahim 500","loanOut করিম 700"]);
  // paid back by two people: each repayment goes to that person's own loan
  const rp=go({action:"loan_repayment",amount:1000,person:"Rahim",loan_direction:"given"},"aj Rahim 1000 ar Karim 300 ferot dilo");
  assert.deepEqual(rp.draft.items.map(d=>d.type+" "+d.loanId+" "+d.amount/100),["repayment lr 1000","repayment lk 300"]);
  // saved together, each as its own loan
  const op=A.draftToOp(go({action:"add_loan_taken",amount:6000,person:"Nayeem"},USER).draft,{uid:"u",opId:A.newOperationId(),now:1});
  assert.equal(JSON.stringify(op).match(/"loanIn"/g).length,2);
});

test("a question for one person's line goes to that line only",()=>{
  const two=E.concat([{id:"lr2",type:"loanOut",amount:500,date:"2026-12-01",party:"Rahim"}]);
  const t="aj Rahim 1000 ar Karim 300 ferot dilo";
  const r=A.plan(I({action:"loan_repayment",amount:1000,person:"Rahim",loan_direction:"given",date:"today"}),{entries:two,today:TODAY,texts:[t]});
  assert.equal(r.kind,"ask");assert.equal(r.field,"loan");assert.match(r.question,/^Rahim ৳1,000 — /);
  assert.equal(r.extras.askItem,0);assert.equal(r.intent.action,"add_many");
  // the app answers with a chip: the loan is kept for that line, and the list is planned again
  const sig=A.itemSig(r.intent.items[0]),X={confirmedDates:[],itemExtras:{[sig]:{loanId:"lr"}}};
  const r2=A.plan(r.intent,Object.assign({entries:two,today:TODAY,texts:[t]},X));
  assert.equal(r2.kind,"preview");assert.deepEqual(r2.draft.items.map(d=>d.loanId),["lr","lk"]);
});

test("not split: things that aren't people, amounts written differently, one person, an SMS",()=>{
  // "bus" is spending, not a person: one loan, and the bus fare is pointed out
  let r=go({action:"add_loan_given",amount:1000,person:"Rahim"},"aj Rahim 1000 dhar dilam, bus 50");
  assert.equal(r.draft.type,"loanOut");
  assert.deepEqual(r.draft.warnings,["You also wrote Bus ৳50, which isn't in this preview. If it's a separate entry, save this one, then tell me about that one on its own."]);
  // written two different ways: not guessed, but not lost either
  r=go({action:"add_loan_given",amount:500,person:"Rahim"},"aj Rahim ke 500, Karim 700 dhar dilam");
  assert.equal(r.draft.type,"loanOut");assert.match(r.draft.warnings.join(" "),/You also wrote Karim ৳700/);
  // one person with a return date: nothing extra
  r=go({action:"add_loan_given",amount:1000,person:"Rahim",return_date:"2027-01-15"},"aj Rahim ke 1000 dhar dilam 15 jan e ferot dibe");
  assert.deepEqual(r.draft.warnings,[]);
  // an expense the model gave alone: the other amount is pointed out, never added by guess
  r=go({action:"add_expense",amount:120,description:"Bhat",expense_kind:"micro"},"aj bhat 120, rickshaw 40");
  assert.equal(r.draft.type,"micro");assert.match(r.draft.warnings.join(" "),/You also wrote Rickshaw ৳40/);
  // a list the model already split is left as it is
  r=go({action:"add_many",items:[{action:"add_loan_taken",amount:6000,person:"Nayeem"},{action:"add_loan_taken",amount:7000,person:"Jisan"}]},USER);
  assert.deepEqual(lines(r),["loanIn Nayeem 6000","loanIn Jisan 7000"]);
  assert.ok(!r.draft.warnings.some(w=>/each gets their own/.test(w)));
  // an amount nobody wrote is still never accepted
  r=go({action:"add_loan_taken",amount:9000,person:"Nayeem"},USER);
  assert.notEqual(r.kind==="preview"&&r.draft.type,"batch");
});

test("prompt: the rule and the examples for several people",()=>{
  const sp=P.systemPrompt(TODAY);
  assert.match(sp,/Several people, each with their own amount, are add_many with one item per person/);
  const ex=P.EXAMPLES.find(([u])=>u===USER);assert.ok(ex);
  const j=JSON.parse(ex[1]);assert.equal(j.action,"add_many");assert.deepEqual(j.items.map(x=>x.person),["Nayeem","Jisan"]);
});
