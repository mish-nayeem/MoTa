#!/usr/bin/env node
/* Three ordinary messages for every feature (FEATS in index.html), each in Banglish, Bangla and English, and how each one must end:
   with an answer, a preview to confirm, or an opened form or page. Never with "I can't". The app doesn't load this file:
   tests/opens.test.js runs every message the way index.html does, twice: with what the AI should make of it, and with the AI not
   understanding it at all. It fails when a feature is missing or a message ends any other way.
     node agent/everyday.js             writes EVERYDAY.md, what each message ended with as a table to read
     node agent/eval.js list            asks Gemini every message in it
   [the messages, what the AI should make of them, how it ends]
     a field of the intent with three values is one for each language: the model copies a day's words as they're said
     the end: words the answer must have · "preview <kind of draft>" · "opens <what opens>" · "guide <topic>" · "looks it up": Agent mode */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaEveryday=factory()})(this,function(){
"use strict";
const Q=(query_kind,o)=>Object.assign({action:"query",query_kind},o),I=(action,o)=>Object.assign({action},o),NO=I("unsupported",{unsupported_kind:"other"}),HELP=I("app_help"),page=(p,o)=>I("open_page",Object.assign({page:p},o));
const SAY={
cash:[
  [["Cash e koto ache?","ক্যাশে কত আছে?","how much cash do I have?"],Q("balances",{account:"Cash"}),/Cash/],
  [["aj cash theke bazar 850","আজ ক্যাশ থেকে বাজার ৮৫০","groceries 850 in cash today"],I("add_expense",{amount:850,date:"today",account:"Cash",description:"Bazar",expense_kind:"micro"}),"preview micro"],
  [["cash e ekhon 2000 ache","ক্যাশে এখন ২০০০ আছে","I have 2000 in cash now"],I("set_balance",{account:"Cash",amount:2000}),"preview balance"]],
mfs:[
  [["bKash e koto ache?","বিকাশে কত আছে?","what's my bKash balance?"],Q("balances",{account:"bKash"}),/bKash/],
  [["aj bKash theke 1000 cash out korlam","আজ বিকাশ থেকে ১০০০ ক্যাশ আউট করলাম","cashed out 1000 from bKash today"],I("add_transfer",{amount:1000,date:"today",account:"bKash",to_account:"Cash"}),"preview transfer"],
  [["amar Nagad account add koro","আমার নগদ অ্যাকাউন্ট যোগ করো","add my Nagad account"],I("add_account",{account:"Nagad"}),"preview account"]],
bank:[
  [["City Bank e koto taka ache?","সিটি ব্যাংকে কত টাকা আছে?","how much is in City Bank?"],Q("balances",{account:"City Bank"}),/City Bank/],
  [["aj City Bank theke bKash e 2000 nilam","আজ সিটি ব্যাংক থেকে বিকাশে ২০০০ নিলাম","moved 2000 from City Bank to bKash today"],I("add_transfer",{amount:2000,date:"today",account:"City Bank",to_account:"bKash"}),"preview transfer"],
  [["bank er page ta khulo","ব্যাংকের পেজটা খোলো","open my bank page"],page("accounts",{account:"bank"}),/City Bank|Accounts/]],
card:[
  [["card er bill koto hoise?","কার্ডের বিল কত হয়েছে?","how much do I owe on my card?"],Q("balances",{account:"Visa card"}),/Visa card/],
  [["aj Visa card diye juta 1500","আজ ভিসা কার্ড দিয়ে জুতা ১৫০০","shoes 1500 on my Visa card today"],I("add_expense",{amount:1500,date:"today",account:"Visa card",description:"Shoes",expense_kind:"micro"}),"preview micro"],
  [["card er limit 60000 koro","কার্ডের লিমিট ৬০০০০ করো","set my card limit to 60000"],I("edit_entry",{target_type:"account",target_text:"Visa card",amount:60000}),"opens acct:edit"]],
savings:[
  [["DPS e koto jomlo?","ডিপিএসে কত জমলো?","how much is in my DPS?"],Q("balances",{account:"DPS"}),/DPS/],
  [["aj cash theke DPS e 2000 rakhlam","আজ ক্যাশ থেকে ডিপিএসে ২০০০ রাখলাম","put 2000 from cash into my DPS today"],I("add_transfer",{amount:2000,date:"today",account:"Cash",to_account:"DPS"}),"preview transfer"],
  [["DPS er maturity kobe?","ডিপিএস-এর মেয়াদ কবে শেষ?","when does my DPS mature?"],Q("balances",{account:"DPS"}),/matures on 1 Jan 2029/]],
emi:[
  [["phone er EMI koto baki?","ফোনের EMI কত বাকি?","how much of the phone EMI is left?"],Q("emis",{target_text:"Phone"}),/Phone/],
  [["fridge kinlam EMI te, mash e 3000 kore 12 mash, aj theke","ফ্রিজ কিনলাম EMI-তে, মাসে ৩০০০ করে ১২ মাস, আজ থেকে","bought a fridge on EMI, 3000 a month for 12 months from today"],I("add_emi",{amount:3000,months:12,date:"today",description:"Fridge"}),"preview emi"],
  [["ei mash er EMI dite hobe kobe?","এই মাসের EMI কবে দিতে হবে?","when is my next EMI due?"],Q("upcoming"),/Phone/]],
mess:[
  [["mess er meal rate koto?","মেসের মিল রেট কত?","what's the meal rate in my mess?"],Q("project_status",{project:"mess"}),/meal/i],
  [["aj Rafi 2, Sabbir 3 meal","আজ Rafi ২, Sabbir ৩ মিল","meals today: Rafi 2, Sabbir 3"],I("add_meals",{people:"Rafi 2, Sabbir 3",date:"today"}),"preview meals"],
  [["mess e aj 650 takar bazar korlo Sabbir","মেসে আজ ৬৫০ টাকার বাজার করল Sabbir","Sabbir bought 650 of groceries for the mess today"],I("add_project_cost",{project:"mess",category:"Bazar",description:"Bazar",amount:650,paid_by:"Sabbir",date:"today"}),"preview projectItem"]],
agent:[
  [["tumi ki ki paro?","তুমি কী কী পারো?","what can you do?"],I("help"),/I can add, change and delete/],
  [["voice e kivabe likhbo?","ভয়েসে কীভাবে লিখব?","how do I write with my voice?"],HELP,"guide agent"],
  [["Banglay uttor dao","বাংলায় উত্তর দাও","answer me in Bangla"],NO,"opens language"]],
agentmode:[
  [["Agent mode on koro","এজেন্ট মোড চালু করো","turn on Agent mode"],HELP,"guide agentmode"],
  [["ei mashe eto khoroch keno holo?","এই মাসে এত খরচ কেন হলো?","why did so much go this month?"],I("look_up"),"looks it up"],
  [["Agent mode e ki amar hisab Google e jay?","এজেন্ট মোডে কি আমার হিসাব গুগলে যায়?","does Agent mode send my entries to Google?"],HELP,"guide agentmode"]],
live:[
  [["ekta live room khulo","একটা লাইভ রুম খোলো","open a live room"],page("live"),"opens live:home"],
  [["BBQ Night e 800 takar coal kinlam","BBQ Night-এ ৮০০ টাকার কয়লা কিনলাম","bought coal for 800 for BBQ Night"],I("add_project_cost",{project:"BBQ Night",amount:800,description:"Coal"}),"opens room:cost"],
  [["BBQ Night e ke koto pabe?","BBQ Night-এ কে কত পাবে?","who gets how much in BBQ Night?"],Q("project_status",{project:"BBQ Night"}),"opens room:open"]],
livemess:[
  [["live mess khulbo","লাইভ মেস খুলব","start a live mess"],page("live"),"opens livemess:home"],
  [["Flat 5B te aj amar 2 ta meal","Flat 5B-তে আজ আমার ২টা মিল","2 meals for me in Flat 5B today"],I("add_meals",{project:"Flat 5B",people:"me 2",date:"today"}),"opens room:open"],
  [["Flat 5B er bazar 900 dilam","Flat 5B-এর বাজার ৯০০ দিলাম","paid 900 for groceries in Flat 5B"],I("add_project_cost",{project:"Flat 5B",amount:900,category:"Bazar",description:"Bazar"}),"opens room:cost"]],
work:[
  [["work room khulo","ওয়ার্ক রুম খোলো","open work rooms"],page("work"),"opens work:home"],
  [["Wedding shoot e light vara 500 dilam","Wedding shoot-এ লাইট ভাড়া ৫০০ দিলাম","paid 500 to rent lights for Wedding shoot"],I("add_project_cost",{project:"Wedding shoot",amount:500,description:"Light rent"}),"opens room:cost"],
  [["Wedding shoot er advance koto baki?","Wedding shoot-এর অ্যাডভান্স কত বাকি?","how much advance is left in Wedding shoot?"],Q("project_status",{project:"Wedding shoot"}),"opens room:open"]],
tuition:[
  [["notun student Mim, beton 4000, mash e 12 ta class","নতুন স্টুডেন্ট মিম, বেতন ৪০০০, মাসে ১২টা ক্লাস","new student Mim, 4000 a month, 12 classes"],page("tuition",{person:["Mim","মিম","Mim"],amount:4000}),"opens tuition:new"],
  [["aj Rafi ke poraisi","আজ Rafi-কে পড়াইছি","I taught Rafi today"],I("class_taken",{person:"Rafi",when:["aj","আজ","today"]}),"preview tuition"],
  [["Rafi r beton 4500 koro","Rafi-র বেতন ৪৫০০ করো","change Rafi's fee to 4500"],page("tuition",{person:"Rafi",amount:4500}),"opens tuition:edit"]],
claims:[
  [["office er kaje aj cng 450 dilam, office dibe","অফিসের কাজে আজ সিএনজি ৪৫০ দিলাম, অফিস দিবে","paid 450 for a CNG for office work today, the office will pay back"],I("add_expense",{amount:450,description:"CNG",date:"today",expense_kind:"micro"}),"opens claims:new"],
  [["office er kache koto pabo?","অফিসের কাছে কত পাব?","how much does the office owe me?"],Q("person",{person:"Office"}),/Office owes you|800/],
  [["office theke Taxi r taka peyechi","অফিস থেকে Taxi-র টাকা পেয়েছি","got the Taxi money back from the office"],I("loan_repayment",{person:"Office",loan_direction:"given",repay_full:true}),"preview repayment"]],
shop:[
  [["1500 takay bikri korlam","১৫০০ টাকায় বিক্রি করলাম","sold it for 1500"],I("add_earning",{amount:1500}),"opens shop:new"],
  [["aj koto bikri holo?","আজ কত বিক্রি হলো?","how much did I sell today?"],Q("summary",{period:"today"}),"opens shop:page"],
  [["fb te boosting e 500 dilam","ফেসবুকে বুস্টিং-এ ৫০০ দিলাম","paid 500 for Facebook boosting"],I("add_expense",{amount:500,description:"Boosting",expense_kind:"micro"}),"opens shop:cost"]],
tasks:[
  [["kal bikal 5 tay doctor er kache jabo","কাল বিকাল ৫টায় ডাক্তারের কাছে যাব","doctor tomorrow at 5 pm"],I("add_task",{description:"Doctor",when:["kal bikal 5 tay","কাল বিকাল ৫টায়","tomorrow at 5 pm"]}),"preview task"],
  [["aj ki ki kaj ache?","আজ কী কী কাজ আছে?","what do I have to do today?"],Q("tasks",{when:["aj","আজ","today"]}),/task|nothing/i],
  [["doctor er kaj ta hoye gese","ডাক্তারের কাজটা হয়ে গেছে","the doctor task is done"],I("finish_task",{target_text:"Doctor"}),"preview taskDone"]]
};
const each=()=>Object.entries(SAY).flatMap(([feat,l])=>l.flatMap(([say,i,end],n)=>say.map((text,k)=>({feat,n,k,text,end,intent:Object.fromEntries(Object.entries(i).map(([f,v])=>[f,Array.isArray(v)?v[k]:v]))}))));
return{SAY,each};
});
