// Unit tests for numbers written in words, replies the app reads itself (no model call), a list that stays whole when
// one of its lines is said again, and Gemini's busy servers. The messages are the ones a user really sent.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const A=require("../agent/core.js");
const G=require("../agent/gemini.js");

const TODAY="2026-12-15";
const I=o=>{const v=A.validateIntent(A.blankIntent(o));assert.ok(v.ok,JSON.stringify(v.errors));return v.intent};
const E=[{id:"cs",type:"account",kind:"cash",name:"Cash",opening:1000}];
const USER="লোন ক্রিয়েট করো যেখানে লিখবে নীরা ১৫ হাজার অপূর্ব ৫০০০ জিসান ২৫০০ চশমা তেরোশ ো আম্মু পনেরশো সুইটি আপু ৫০০ সাদাত ২৪ হাজার এইগুলা এড করে দেওয়া ল";
const lines=r=>r.draft.items.map(d=>d.party+" "+d.amount/100+" "+d.date);

test("numbers in words become digits when they are money; other words stay",()=>{
  const cases={
    "চশমা তেরোশ ো":"চশমা 1300 ো","আম্মু পনেরশো":"আম্মু 1500","তেরশো টাকা":"1300 টাকা","থার্টিন হান্ড্রেড":"1300","নীরা ১৫ হাজার":"নীরা 15000",
    "দেড় হাজার":"1500","সাড়ে তিন হাজার টাকা":"3500 টাকা","পৌনে দুই হাজার":"1750","আড়াইশো":"250","দুশো টাকা":"200 টাকা","পঁচিশ":"25",
    "এক লাখ বিশ হাজার":"120000","পঁচিশ হাজার পাঁচশো":"25500","তিন শো টাকা":"300 টাকা","দশ টাকার চা":"10 টাকার চা",
    "panchsho taka":"500 taka","der hajar":"1500","tin sho":"300","1.5 lakh":"150000","সাড়ে ৩ হাজার":"3500",
    "one thousand five hundred":"1500","twenty five hundred":"2500","twenty-five taka":"25 taka","fifteen hundred fifty":"1550",
    // a share isn't সাড়ে, unless a thousand or a hundred follows
    "amar share 500 taka":"amar share 500 taka","share 5 taka":"share 5 taka","সাড়ে ৫ টাকা":"5.5 টাকা","share tin hajar":"3500",
    // not money, or not clear: left as written
    "দুই বার দিলাম":"দুই বার দিলাম","eta noy":"eta noy","at 5 pm":"at 5 pm","Ashi ke 500 dilam":"Ashi ke 500 dilam","45k":"45k",
    "সাড়ে তিনটায় আসবো":"সাড়ে তিনটায় আসবো","মাসে ১২ বার":"মাসে 12 বার","১৫ হাজার ২ তারিখে":"15000 2 তারিখে",
    "Tanvir ar amar dhar kata-kati koro":"Tanvir ar amar dhar kata-kati koro","one-time 500":"one-time 500"
  };
  for(const[i,o]of Object.entries(cases))assert.equal(A.normNumbers(i),o,i);
  // text without numbers in words is never changed, not even its Unicode form
  for(const t of["ভাড়া দিলাম","রাস্তায় খরচ","ভা\u09A1\u09BCা"])assert.equal(A.normNumbers(t),t);
  assert.ok(A.amountMentioned(130000,["চশমা তেরোশ ো"]));
  assert.ok(A.amountMentioned(150000,["সাদাত দেড় হাজার"]));
  assert.ok(A.amountMentioned(130000,["থার্টিন হান্ড্রেড"]));
  assert.ok(!A.amountMentioned(130000,["চশমা কিনলাম"]));
});

test("a name with apu, bhai or mama keeps both words; the user's seven loans are seven pairs",()=>{
  assert.deepEqual(A.pairsIn([USER]).map(x=>x.word+" "+x.p/100),
    ["নীরা 15000","অপূর্ব 5000","জিসান 2500","চশমা 1300","আম্মু 1500","সুইটি আপু 500","সাদাত 24000"]);
  assert.deepEqual(A.pairsIn(["Rahim bhai ke 500 dilam, Karim 300"]).map(x=>x.word+" "+x.p/100),["Rahim bhai 500","Karim 300"]);
});

test("a reply that is only an amount or only a date is read without the model",()=>{
  const amt=t=>(A.localAnswer("amount",t,TODAY)||{}).amount;
  assert.equal(amt("তেরশো টাকা"),1300);assert.equal(amt("থার্টিন হান্ড্রেড"),1300);assert.equal(amt("1300"),1300);
  assert.equal(amt("১,৩০০ tk"),1300);assert.equal(amt("৳1300"),1300);assert.equal(amt("1300tk"),1300);assert.equal(amt("matro 250 taka"),250);
  assert.equal(amt("পনেরশো"),1500);assert.equal(amt("15 হাজার"),15000);assert.equal(amt("12.50"),12.5);
  for(const t of["1500 ammu","cancel","koto?","0","nai","1300 ar 200"])assert.equal(A.localAnswer("amount",t,TODAY),null,t);
  const day=t=>(A.localAnswer("date",t,TODAY)||{}).date;
  assert.equal(day("সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ"),"2026-11-10");
  assert.equal(day("Nov 10"),"2026-11-10");assert.equal(day("১০ নভেম্বর"),"2026-11-10");assert.equal(day("10th November"),"2026-11-10");
  assert.equal(day("নভেম্বরের ১০ তারিখ"),"2026-11-10");assert.equal(day("10/11"),"2026-11-10");assert.equal(day("10/11/2026"),"2026-11-10");
  assert.equal(day("2026-11-10"),"2026-11-10");assert.equal(day("all of them are on nov 10"),"2026-11-10");assert.equal(day("১লা ডিসেম্বর"),"2026-12-01");
  assert.equal(day("gotokal"),"2026-12-14");assert.equal(day("আজকে"),TODAY);assert.equal(day("porshu"),"2026-12-13");
  assert.equal((A.localAnswer("date","Dec 28","2027-01-05")||{}).date,"2026-12-28","a date ahead of today is last year's");
  for(const t of["10 tarikh","kal","Feb 30","Nov 10 1500","rahim 500","Nov 10 na, 12","cancel"])assert.equal(A.localAnswer("date",t,TODAY),null,t);
  assert.equal(A.localAnswer("account","bKash",TODAY),null,"other questions still go to the model");
});

test("the user's seven loans: one date answer covers every line, a missed amount is asked and read on the device",()=>{
  // what the model gives back for the message (it now sees "চশমা 1300" and "আম্মু 1500"), with one amount missed
  const people=[["নীরা",15000],["অপূর্ব",5000],["জিসান",2500],["চশমা",null],["আম্মু",1500],["সুইটি আপু",500],["সাদাত",24000]];
  let intent=I({action:"add_many",items:people.map(([person,amount])=>({action:"add_loan_given",person,amount}))});
  const texts=[USER],X={confirmedDates:[]};
  const plan=()=>A.plan(intent,Object.assign({entries:E,today:TODAY,texts},X));
  let r=plan();
  assert.equal(r.kind,"ask");assert.equal(r.field,"date");assert.match(r.question,/^নীরা ৳15,000 — Which date\?/);
  // "সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ": the app sets the list's date, so lines without their own take it
  const d=A.localAnswer("date","সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ",TODAY).date;
  intent=Object.assign({},intent,{date:d});X.confirmedDates.push(d);texts.push("সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ");
  r=plan();
  assert.equal(r.kind,"ask");assert.equal(r.field,"amount");assert.match(r.question,/^চশমা — How much was it\?/);
  // "তেরশো টাকা" fills that line
  const items=intent.items.slice();items[3]=Object.assign({},items[3],{amount:A.localAnswer("amount","তেরশো টাকা",TODAY).amount});
  intent=Object.assign({},intent,{items});texts.push("তেরশো টাকা");
  r=plan();
  assert.equal(r.kind,"preview");assert.equal(r.draft.type,"batch");
  assert.deepEqual(lines(r),people.map(([n,a])=>n+" "+(a||1300)+" 2026-11-10"));
  // and when the model had read "তেরোশো" itself, nothing is asked about it: the words count as written
  const all=I({action:"add_many",date:"2026-11-10",items:people.map(([person,amount])=>({action:"add_loan_given",person,amount:amount||1300}))});
  r=A.plan(all,{entries:E,today:TODAY,texts:[USER,"নভেম্বর ১০"]});
  assert.equal(r.kind,"preview");assert.equal(r.draft.items.length,7);
});

test("one line said again while the list waits goes into that line; the list stays",()=>{
  const list=I({action:"add_many",date:"2026-11-10",items:[{action:"add_loan_given",person:"চশমা"},{action:"add_loan_given",person:"আম্মু"},{action:"add_loan_given",person:"Sadat",amount:24000}]});
  // "1500 ammu": the model makes it a new loan, in English letters and the other direction
  let m=A.intoList(list,I({action:"add_loan_taken",person:"ammu",amount:1500}),0);
  assert.equal(m.at,1);assert.equal(m.intent.items.length,3);
  assert.deepEqual(m.intent.items[1],Object.assign({},list.items[1],{amount:1500}),"the line keeps its kind and name");
  assert.equal(m.intent.items[0].amount,null);
  // no name: it answers the line that was asked about
  m=A.intoList(list,I({action:"add_loan_given",amount:1300}),0);assert.equal(m.at,0);assert.equal(m.intent.items[0].amount,1300);
  // someone who isn't in the list, a question, or nothing new: not part of the list
  assert.equal(A.intoList(list,I({action:"add_loan_given",person:"Karim",amount:200}),0),null);
  assert.equal(A.intoList(list,I({action:"query",query_kind:"loans"}),0),null);
  assert.equal(A.intoList(list,I({action:"add_loan_given",person:"Sadat"}),0),null);
  assert.equal(A.intoList(I({action:"add_loan_given",person:"ammu"}),I({action:"add_loan_given",person:"ammu",amount:5}),null),null);
});

// Gemini's servers full for a moment: tried again on its own, and the message says it isn't the user's limit
const blank=o=>Object.assign(Object.fromEntries(Object.keys(A.FIELDS).map(k=>[k,null])),o);
const req={today:TODAY,messages:[{role:"user",content:"aj lunch 250"}],pending:null};
const overloaded=()=>Object.assign(new Error("AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/p/models/m:generateContent: [429 ] Gemini Developer API is overloaded. Please try again later. (AI/fetch-error)"),
  {code:"fetch-error",customErrorData:{status:429,errorDetails:[{reason:"GEMINI_DEVELOPER_OVERLOADED"}]}});
function fake(replies){
  const calls=[];
  return{calls,getModel:params=>({generateContent:async()=>{calls.push(params);const x=replies.shift();if(x instanceof Error)throw x;return{response:{text:()=>x}}}})};
}
test("gemini overloaded: asked again after a short wait, then a busy message (not 'limit used up')",async()=>{
  let f=fake([overloaded(),overloaded(),JSON.stringify(blank({action:"help"}))]);
  assert.equal((await G.parseIntent(f.getModel,req,"m",1000,[0,0,0])).action,"help");
  assert.equal(f.calls.length,3);
  f=fake([overloaded(),overloaded(),overloaded()]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m",1000,[0,0]),e=>{
    assert.equal(e.code,"overloaded");assert.match(e.message,/busy/);assert.match(e.message,/isn't used up/);
    assert.match(e.detail,/^429 GEMINI_DEVELOPER_OVERLOADED: Gemini Developer API is overloaded/);
    return true;
  });
  assert.equal(f.calls.length,3,"two waits, three tries");
  assert.deepEqual(G.BUSY_WAITS.length,3);
  // a 503 is the same; a real quota error is still the limit, and isn't retried
  f=fake([Object.assign(new Error("Service Unavailable"),{code:"fetch-error",customErrorData:{status:503}})]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m",1000,[]),e=>e.code==="overloaded");
  f=fake([Object.assign(new Error("Resource exhausted"),{code:"fetch-error",customErrorData:{status:429}})]);
  await assert.rejects(G.parseIntent(f.getModel,req,"m",1000,[0,0]),e=>e.code==="quota"&&/limit/.test(e.message));
  assert.equal(f.calls.length,1);
});
