#!/usr/bin/env node
/* One list of what the agent can do. For every feature (FEATS in index.html) and every kind of record: how it does each of ask, add,
   change, delete and explain, or why it can't. The app doesn't load this file: tests/abilities.test.js runs every message in it, and
   fails when a feature, a kind of record, an action or a question is missing, or when a line has no message or no test.
     node agent/abilities.js            writes ABILITIES.md, the same list as a table to read
     node agent/eval.js list            asks Gemini every message in it
   A cell is a list of:
     can(action, [Banglish, Bangla, English], intent, out)   what the model makes of the message, and what MoTa does with it on the phone.
         An intent field with three values is one for each language: the model copies a day's or a distance's words as they're said.
         out: the kind of draft to confirm, or words the answer must have
     seen(action, messages, "file: test")                    the test that covers it, when the message doesn't go that way
     how(topic, messages)                                    a question about the app itself: the topic of the guide that answers it
     gap(step, why)                                          not yet. step: the part of the plan that builds it; "" when none does
     no(why)                                                 never, and why */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAbilities=factory()})(this,function(){
"use strict";
const VERBS=["ask","add","change","delete","explain"];
const can=(act,say,i,out)=>({act,say,i:i||{},out}),seen=(act,say,test)=>({act,say,test}),how=(topic,say)=>({act:"app_help",say,topic}),gap=(step,why)=>({step,no:why}),no=why=>({no:why});
const Q=(kind,say,i,out)=>can(kind,say,Object.assign({query_kind:kind},i),out);   // a question
const HAND="Not asked for yet. Today it's done by hand: ",ROOM="Not asked for yet: step 3d is answering and adding a cost. Everyone in the room sees the change, so it's made ";

const ROWS=[
/* ---------- money ---------- */
{n:"Your money as a whole",ask:[
    Q("summary",["ei mashe koto khoroch holo?","এই মাসে কত খরচ হলো?","how much did I spend this month?"],{period:"this_month"},/Spent ৳/),
    Q("money_left",["koto baki ache?","কত টাকা বাকি আছে?","how much money is left?"],{period:"this_month"},/Money left/),
    Q("top_spending",["kothay beshi khoroch holo?","কোথায় বেশি খরচ হলো?","where did most of my money go?"],{period:"this_month"},/Laptop|55,000/),
    Q("compare",["last month er sathe compare koro","গত মাসের সাথে তুলনা করো","compare with last month"],{period:"this_month"},/Nov|last month/i),
    Q("trend",["Food e protimash koto jay?","খাবারে প্রতি মাসে কত যায়?","how much does food cost me each month?"],{category:"Food",period:"last_6_months"},/Food/),
    Q("spending_pattern",["kon din beshi khoroch hoy?","কোন দিন বেশি খরচ হয়?","which day do I spend the most?"],{},/day/i),
    Q("month_report",["ei mash er report dao","এই মাসের রিপোর্ট দাও","give me this month's report"],{period:"this_month"},/Earned/),
    Q("forecast",["mash sheshe koto thakbe?","মাস শেষে কত থাকবে?","how much will be left at the end of the month?"],{},/৳/),
    Q("can_afford",["5000 takar jacket kinle ki hobe?","৫০০০ টাকার জ্যাকেট কিনলে কী হবে?","can I afford a jacket for 5000?"],{amount:5000,description:"Jacket"},/5,000/),
    Q("savings_plan",["6 mash e 50000 takar bike kinte chai, kivabe save korbo?","৬ মাসে ৫০০০০ টাকার বাইক কিনতে চাই, কীভাবে সেভ করব?","I want a 50000 bike in 6 months, how do I save for it?"],{amount:50000,months:6,description:"Bike"},/8,33[34]/),
    Q("save_tips",["kivabe khoroch komabo?","কীভাবে খরচ কমাব?","how can I spend less?"],{},/৳|spend/i),
    Q("how_counted",["bKash e taka ashle total bodlabe?","বিকাশে টাকা আসলে টোটাল বদলাবে?","does money into bKash change my total?"],{account:"bKash"},/total/i),
    Q("duplicates",["kono entry ki duibar likhe felsi?","কোনো এন্ট্রি কি দুইবার লিখে ফেলেছি?","did I write any entry twice?"],{},/twice|same/i),
    Q("upcoming",["samne ki ki bill ar EMI dite hobe?","সামনে কী কী বিল আর EMI দিতে হবে?","what do I have to pay soon?"],{},/Phone|House rent/),
    can("open_page",["last month er expense dekhao","গত মাসের খরচের পেজ দেখাও","open last month's expenses"],{page:"expense",period:"last_month"},/Nov|last month|Expense/i),
    can("download",["ei mash er hisab CSV file e dao","এই মাসের হিসাব CSV ফাইলে দাও","give me this month as a CSV file"],{format:"csv",period:"this_month"},/CSV/)],
  add:[can("add_many",["aj bhat 120, rickshaw 40, cha 20","আজ ভাত ১২০, রিকশা ৪০, চা ২০","today rice 120, rickshaw 40, tea 20"],{date:"today",items:[{action:"add_expense",amount:120,description:"Rice",expense_kind:"micro"},{action:"add_expense",amount:40,description:"Rickshaw",expense_kind:"micro"},{action:"add_expense",amount:20,description:"Tea",expense_kind:"micro"}]},"batch"),
    seen("sms",["(a pasted bKash, Nagad, Rocket, bank or card SMS)"],"sms.test.js: sms → transfer: cash out with its fee, the SMS balance agrees, pasting it again saves nothing")],
  change:[can("bulk_edit",["ajker sob micro ke macro koro","আজকের সব মাইক্রো খরচ ম্যাক্রো করো","make all of today's micro expenses macro"],{target_type:"expense",period:"today",expense_kind:"macro"},"bulk")],
  delete:[can("undo_last",["last ta delete koro","শেষেরটা ডিলিট করো","undo the last one"],{},"delete"),
    can("bulk_delete",["sob data delete koro","যত ডাটা আছে সবগুলো ডিলিট করে দাও","delete everything"],{target_type:"all",period:"all"},"bulk")],
  explain:[how("left",["home er dial ta ki dekhay?","হোমের ডায়াল কী দেখায়?","what does the dial on Home show?"]),how("history",["History theke PDF kivabe nibo?","হিস্ট্রি থেকে পিডিএফ কীভাবে নেব?","how do I get a PDF from History?"])]},
{n:"Expenses",kind:["micro","macro"],ask:[
    Q("list",["Uber e 3 mash e koto gese?","উবারে ৩ মাসে কত গেছে?","how much went on Uber in 3 months?"],{target_type:"expense",target_text:"Uber",period:"last_3_months"},/650/),
    Q("last_time",["last kobe bazar korsilam?","শেষ কবে বাজার করেছিলাম?","when did I last buy groceries?"],{target_text:"Bazar"},/6 Dec/)],
  add:[can("add_expense",["aj lunch 250","আজ দুপুরের খাবার ২৫০","lunch 250 today"],{amount:250,description:"Lunch",date:"today",expense_kind:"micro"},"micro"),
    can("split_expense",["aj Rahim ar ami lunch 600, ami dilam","আজ রহিম আর আমি লাঞ্চ ৬০০, আমি দিলাম","Rahim and I had lunch for 600 today, I paid"],{amount:600,date:"today",people:"Rahim",description:"Lunch",expense_kind:"micro"},"batch"),
    can("repeat_entry",["gotokal er lunch ta aj abar add koro","গতকালের লাঞ্চটা আজ আবার যোগ করো","add yesterday's lunch again today"],{target_type:"expense",target_text:"Lunch",target_date:"yesterday",date:"today"},"micro")],
  change:[can("edit_entry",["gotokal er lunch 220 na, 200 hobe","গতকালের লাঞ্চ ২২০ না, ২০০ হবে","yesterday's lunch was 200, not 220"],{target_type:"expense",target_text:"Lunch",target_date:"yesterday",amount:200},"edit")],
  delete:[can("delete_entry",["gotokal er lunch ta delete koro","গতকালের লাঞ্চটা মুছে দাও","delete yesterday's lunch"],{target_type:"expense",target_text:"Lunch",target_date:"yesterday"},"delete")],
  explain:[how("expense",["khoroch kothay likhbo?","খরচ কোথায় লিখব?","where do I write an expense?"])]},
{n:"Earnings",kind:["earning"],ask:[
    Q("income_sources",["kar kach theke beshi income?","কার কাছ থেকে বেশি আয়?","where does most of my income come from?"],{},/Salary/)],
  add:[can("add_earning",["salary 40000 pelam aj","আজ বেতন ৪০০০০ পেলাম","got my salary today, 40000"],{amount:40000,description:"Salary",date:"today"},"earning"),
    can("plan_salary",["salary 45000 pelam, kivabe vag korbo?","বেতন ৪৫০০০ পেলাম, কীভাবে ভাগ করব?","I got a salary of 45000, how should I divide it?"],{amount:45000},"salaryPlan")],
  change:[can("edit_entry",["Freelance logo 8000 na, 9000 hobe","Freelance logo ৮০০০ না, ৯০০০ হবে","the freelance logo was 9000, not 8000"],{target_type:"earning",target_text:"Freelance",amount:9000},"edit")],
  delete:[can("delete_entry",["Freelance logo r earning ta delete koro","Freelance logo-র আয়টা মুছে দাও","delete the freelance logo earning"],{target_type:"earning",target_text:"Freelance"},"delete")],
  explain:[how("earning",["earning kothay likhbo?","আয় কোথায় লিখব?","where do I write an earning?"])]},
{n:"Loans",kind:["loanOut","loanIn"],ask:[
    Q("loans",["ke amar kache koto pay?","কে আমার কাছে কত পায়?","who owes whom?"],{},/Karim/),
    Q("person",["Rahim er sathe sob hisab","রহিমের সাথে সব হিসাব","everything between me and Rahim"],{person:"Rahim"},/Rahim/),
    Q("reminder_text",["Rahim ke taka ferot chawar ekta message likhe dao","রহিমকে টাকা ফেরত চাওয়ার একটা মেসেজ লিখে দাও","write Rahim a message to ask for my money back"],{person:"Rahim"},/Rahim/)],
  add:[can("add_loan_given",["Joy ke 1000 dhar dilam aj","জয়কে আজ ১০০০ ধার দিলাম","lent Joy 1000 today"],{amount:1000,person:"Joy",date:"today"},"loanOut"),
    can("add_loan_taken",["Mitu r kach theke 2000 dhar nilam aj","মিতুর কাছ থেকে আজ ২০০০ ধার নিলাম","borrowed 2000 from Mitu today"],{amount:2000,person:"Mitu",date:"today"},"loanIn")],
  change:[can("edit_entry",["Sabbir er loan 1500 na, 1800 hobe","সাব্বিরের লোন ১৫০০ না, ১৮০০ হবে","Sabbir's loan is 1800, not 1500"],{target_type:"loan",target_text:"Sabbir",amount:1800},"edit"),
    can("offset_loans",["Rahim ar amar dhar kata-kati koro","রহিম আর আমার ধার কাটাকাটি করো","cut Rahim's loans and mine against each other"],{person:"Rahim"},"batch")],
  delete:[can("delete_entry",["Sabbir er loan ta delete koro","সাব্বিরের লোনটা মুছে দাও","delete Sabbir's loan"],{target_type:"loan",target_text:"Sabbir"},"delete")],
  explain:[how("loan",["loan kivabe likhbo?","লোন কীভাবে লিখব?","how do I write a loan?"])]},
{n:"Money paid back on a loan",part:["repayments"],ask:[Q("person",["Rahim koto ferot dise?","রহিম কত ফেরত দিয়েছে?","how much has Rahim paid back?"],{person:"Rahim"},/1,000/)],
  add:[can("loan_repayment",["Sabbir 500 ferot dise aj","সাব্বির আজ ৫০০ ফেরত দিয়েছে","Sabbir paid back 500 today"],{amount:500,person:"Sabbir",loan_direction:"given",date:"today"},"repayment")],
  change:[gap("",HAND+"open the loan and tap the payment.")],delete:[gap("",HAND+"open the loan and tap the payment.")],
  explain:[how("loan",["loan er taka ferot pele ki korbo?","লোনের টাকা ফেরত পেলে কী করব?","a loan came back, what do I do?"])]},
{n:"Monthly repeats",kind:["recurring"],part:["done"],ask:[Q("regulars",["proti mash e ki ki khoroch hoy?","প্রতি মাসে কী কী খরচ হয়?","what do I pay every month?"],{},/Rent|Internet|month/i)],
  add:[can("add_recurring",["proti mash er 1 tarikh e wifi bill 1000","প্রতি মাসের ১ তারিখে ওয়াইফাই বিল ১০০০","wifi bill 1000 on the 1st of every month"],{amount:1000,description:"Wi-Fi bill",day:1,recurring_type:"expense",expense_kind:"macro"},"recurring")],
  change:[can("edit_entry",["House rent er monthly repeat 14000 koro","House rent-এর মাসিক হিসাব ১৪০০০ করো","make the monthly house rent 14000"],{target_type:"recurring",target_text:"House rent",amount:14000},"edit")],
  delete:[can("delete_entry",["House rent er monthly repeat ta delete koro","House rent-এর মাসিক হিসাবটা মুছে দাও","stop repeating the house rent"],{target_type:"recurring",target_text:"House rent"},"delete")],
  explain:[how("soon",["samne ki ki ashbe ta kothay dekhbo?","সামনে কী কী আসছে তা কোথায় দেখব?","where do I see what's due soon?"])]},
{n:"Budgets",kind:["budget"],ask:[Q("budget",["budget koto baki?","বাজেট কত বাকি?","how much of my budget is left?"],{},/Food/)],
  add:[can("set_budget",["Transport e mash e 2000 budget","যাতায়াতে মাসে ২০০০ বাজেট","a budget of 2000 a month for transport"],{category:"Transport",amount:2000},"budget"),
    can("plan_budgets",["amar jonno budget banao","আমার জন্য বাজেট বানাও","make budgets for me"],{},"budgets")],
  change:[can("edit_entry",["Food budget 4000 koro","Food বাজেট ৪০০০ করো","change the Food budget to 4000"],{target_type:"budget",target_text:"Food",amount:4000},"edit")],
  delete:[can("delete_entry",["Food budget ta delete koro","Food বাজেটটা মুছে দাও","delete the Food budget"],{target_type:"budget",target_text:"Food"},"delete")],
  explain:[how("budget",["budget kothay set korbo?","বাজেট কোথায় সেট করব?","where do I set a budget?"])]},
{n:"Savings goals",kind:["goal"],ask:[Q("goals",["amar goal koto dur?","আমার গোল কত দূর?","how close are my goals?"],{},/10,000/)],
  add:[can("add_goal",["Laptop er jonno 80000 er goal, 10 mash e","ল্যাপটপের জন্য ৮০০০০ এর গোল, ১০ মাসে","a goal of 80000 for a laptop in 10 months"],{description:"Laptop",amount:80000,months:10},"goal")],
  change:[can("edit_entry",["Bike goal 65000 koro","Bike গোল ৬৫০০০ করো","change the Bike goal to 65000"],{target_type:"goal",target_text:"Bike",amount:65000},"edit")],
  delete:[can("delete_entry",["Bike goal ta delete koro","Bike গোলটা মুছে দাও","delete the Bike goal"],{target_type:"goal",target_text:"Bike"},"delete")],
  explain:[how("goal",["savings goal kivabe banabo?","সেভিংস গোল কীভাবে বানাব?","how do I start a savings goal?"])]},
{n:"Money put aside for a goal",part:["deposits"],ask:[Q("goals",["Bike er jonno koto jomlo?","Bike-এর জন্য কত জমল?","how much have I saved for the Bike?"],{target_text:"Bike"},/10,000/)],
  add:[can("goal_deposit",["Bike goal e 2000 rakhlam","Bike গোলে ২০০০ রাখলাম","put 2000 into the Bike goal"],{target_text:"Bike",amount:2000},"deposit")],
  change:[gap("",HAND+"open the goal and take the line away, then add it again.")],delete:[gap("",HAND+"open the goal and take the line away with ✕.")],
  explain:[how("goal",["goal e taka kivabe rakhbo?","গোলে টাকা কীভাবে রাখব?","how do I put money into a goal?"])]},

/* ---------- accounts ---------- */
{n:"Cash",feat:["cash"],kind:["account"],ask:[Q("balances",["cash e koto ache?","ক্যাশে কত আছে?","how much cash do I have?"],{account:"Cash"},/Cash/)],
  add:[can("add_account",["Wallet namer notun cash account khulo, 1500 ache","Wallet নামে নতুন ক্যাশ অ্যাকাউন্ট খোলো, ১৫০০ আছে","add a cash account called Wallet with 1500 in it"],{account:"Wallet",account_kind:"cash",amount:1500},"account")],
  change:[can("set_balance",["cash e ekhon 1800 ache","ক্যাশে এখন ১৮০০ আছে","I have 1800 in cash now"],{account:"Cash",amount:1800},"balance")],
  delete:[can("delete_entry",["Cash account ta delete koro","Cash অ্যাকাউন্টটা মুছে দাও","delete the Cash account"],{target_type:"account",target_text:"Cash"},"delete")],
  explain:[how("cash",["cash er hisab kivabe rakhbo?","ক্যাশের হিসাব কীভাবে রাখব?","how do I keep track of cash?"])]},
{n:"Mobile banking",feat:["mfs"],ask:[Q("balances",["bKash e koto taka ache?","বিকাশে কত টাকা আছে?","how much is in bKash?"],{account:"bKash"},/bKash/),
    Q("by_account",["ei mashe kon account theke koto khoroch holo?","এই মাসে কোন অ্যাকাউন্ট থেকে কত খরচ হলো?","how much did I spend from each account this month?"],{period:"this_month"},/bKash/)],
  add:[can("add_account",["Nagad account khulo, 3000 ache","নগদ অ্যাকাউন্ট খোলো, ৩০০০ আছে","add a Nagad account with 3000 in it"],{account:"Nagad",account_kind:"mfs",amount:3000},"account")],
  change:[can("set_balance",["bKash e ekhon 4500 ache","বিকাশে এখন ৪৫০০ আছে","bKash has 4500 now"],{account:"bKash",amount:4500},"balance"),
    can("set_account_total",["bKash alada rakho","বিকাশ আলাদা রাখো","keep bKash out of my total"],{account:"bKash",in_main:false},/bKash/)],
  delete:[can("delete_entry",["bKash account ta delete koro","বিকাশ অ্যাকাউন্টটা মুছে দাও","delete the bKash account"],{target_type:"account",target_text:"bKash"},"delete")],
  explain:[how("mfs",["bKash er balance kivabe rakhbo?","বিকাশের ব্যালেন্স কীভাবে রাখব?","how do I keep my bKash balance?"])]},
{n:"Bank",feat:["bank"],ask:[Q("balances",["City Bank e koto ache?","City Bank-এ কত আছে?","how much is in City Bank?"],{account:"City Bank"},/City Bank/)],
  add:[can("add_account",["BRAC Bank account khulo, 12000 ache","BRAC Bank অ্যাকাউন্ট খোলো, ১২০০০ আছে","add a BRAC Bank account with 12000"],{account:"BRAC Bank",account_kind:"bank",amount:12000},"account")],
  change:[can("edit_entry",["City Bank er nam DBBL koro","City Bank-এর নাম DBBL করো","rename City Bank to DBBL"],{target_type:"account",target_text:"City Bank",description:"DBBL"},"edit")],
  delete:[can("delete_entry",["City Bank account ta delete koro","City Bank অ্যাকাউন্টটা মুছে দাও","delete the City Bank account"],{target_type:"account",target_text:"City Bank"},"delete")],
  explain:[how("bank",["bank account kivabe add korbo?","ব্যাংক অ্যাকাউন্ট কীভাবে যোগ করব?","how do I add a bank account?"])]},
{n:"Credit card",feat:["card"],ask:[Q("balances",["Visa card e koto due?","Visa কার্ডে কত বাকি?","how much do I owe on the Visa card?"],{account:"Visa card"},/Visa/)],
  add:[can("add_account",["Amex credit card add koro, 3000 due","Amex ক্রেডিট কার্ড যোগ করো, ৩০০০ বাকি","add an Amex credit card, 3000 owed"],{account:"Amex",account_kind:"card",amount:3000},"account")],
  change:[can("set_balance",["Visa card e ekhon 6000 due","Visa কার্ডে এখন ৬০০০ বাকি","the Visa card has 6000 due now"],{account:"Visa card",amount:6000},"balance"),gap("",HAND+"the card's limit, its bill day and its pay-by day are on the card's page.")],
  delete:[can("delete_entry",["Visa card ta delete koro","Visa কার্ডটা মুছে দাও","delete the Visa card"],{target_type:"account",target_text:"Visa"},"delete")],
  explain:[how("card",["credit card er bill er hisab kivabe rakhbo?","ক্রেডিট কার্ডের বিলের হিসাব কীভাবে রাখব?","how does a credit card work here?"])]},
{n:"Savings & FDR",feat:["savings"],ask:[Q("balances",["DPS e koto jomse?","DPS-এ কত জমেছে?","how much is in my DPS?"],{account:"DPS"},/DPS/)],
  add:[can("add_account",["Sonchoypotro FDR khulo, 100000 ache","Sonchoypotro FDR খোলো, ১০০০০০ আছে","add an FDR called Sonchoypotro with 100000"],{account:"Sonchoypotro",account_kind:"savings",amount:100000},"account")],
  change:[can("set_balance",["DPS e ekhon 12000 ache","DPS-এ এখন ১২০০০ আছে","the DPS has 12000 now"],{account:"DPS",amount:12000},"balance"),gap("",HAND+"the maturity date is on the account's page.")],
  delete:[can("delete_entry",["DPS account ta delete koro","DPS অ্যাকাউন্টটা মুছে দাও","delete the DPS account"],{target_type:"account",target_text:"DPS"},"delete")],
  explain:[how("savings",["FDR ba DPS kivabe likhbo?","FDR বা DPS কীভাবে লিখব?","how do I write an FDR or DPS?"])]},
{n:"Transfers",kind:["transfer"],ask:[Q("list",["bKash er sob transfer dekhao","বিকাশের সব ট্রান্সফার দেখাও","show my bKash transfers"],{target_type:"transfer",target_text:"bKash",period:"all"},/1,000/)],
  add:[can("add_transfer",["aj bKash theke 2000 cash out, charge 37","আজ বিকাশ থেকে ২০০০ ক্যাশ আউট, চার্জ ৩৭","cashed out 2000 from bKash today, charge 37"],{date:"today",fee:37,amount:2000,account:"bKash",to_account:"cash"},"transfer")],
  change:[can("edit_entry",["1000 takar transfer ta 1200 koro","১০০০ টাকার ট্রান্সফারটা ১২০০ করো","change the 1000 transfer to 1200"],{target_type:"transfer",target_amount:1000,amount:1200},"edit")],
  delete:[can("delete_entry",["1000 takar transfer ta delete koro","১০০০ টাকার ট্রান্সফারটা মুছে দাও","delete the 1000 transfer"],{target_type:"transfer",target_amount:1000},"delete")],
  explain:[how("transfer",["transfer kivabe kore?","ট্রান্সফার কীভাবে করে?","how do I write a transfer?"])]},
{n:"EMI",feat:["emi"],kind:["emi"],ask:[Q("emis",["EMI koto baki?","EMI কত বাকি?","how much EMI is left?"],{},/Phone/)],
  add:[can("add_emi",["fridge EMI 3000 taka 12 mash, aj theke","ফ্রিজের EMI ৩০০০ টাকা ১২ মাস, আজ থেকে","fridge EMI, 3000 for 12 months, starting today"],{date:"today",description:"Fridge",amount:3000,months:12},"emi")],
  change:[can("edit_entry",["Phone EMI 2600 koro","Phone EMI ২৬০০ করো","change the Phone EMI to 2600"],{target_type:"emi",target_text:"Phone",amount:2600},"edit")],
  delete:[can("delete_entry",["Phone EMI ta delete koro","Phone EMI-টা মুছে দাও","delete the Phone EMI"],{target_type:"emi",target_text:"Phone"},"delete")],
  explain:[how("emi",["EMI kivabe add korbo?","EMI কীভাবে যোগ করব?","how do I add an EMI?"])]},

/* ---------- projects and mess ---------- */
{n:"Projects",kind:["project"],ask:[
    Q("project_status",["Picnic e ke kake koto dibe?","Picnic-এ কে কাকে কত দেবে?","who pays whom for the Picnic?"],{project:"Picnic"},/1,500/),
    Q("project_profit",["Picnic e koto lav holo?","Picnic-এ কত লাভ হলো?","did the Picnic make a profit?"],{project:"Picnic"},/Picnic/)],
  add:[can("add_project",["notun project Cox trip, Nayeem, Noman, Jinan","নতুন প্রজেক্ট Cox trip, Nayeem, Noman, Jinan","new project Cox trip with Nayeem, Noman, Jinan"],{project:"Cox trip",people:"Nayeem, Noman, Jinan"},"project")],
  change:[can("edit_entry",["Picnic project er nam Gazipur picnic koro","Picnic প্রজেক্টের নাম Gazipur picnic করো","rename the Picnic project to Gazipur picnic"],{target_type:"project",target_text:"Picnic",description:"Gazipur picnic"},"edit")],
  delete:[can("delete_entry",["Picnic project ta delete koro","Picnic প্রজেক্টটা মুছে দাও","delete the Picnic project"],{target_type:"project",target_text:"Picnic"},"delete")],
  explain:[how("project",["project er khoroch vag kivabe hoy?","প্রজেক্টের খরচ ভাগ কীভাবে হয়?","how do I split a project?"])]},
{n:"Costs and income of a project",part:["items"],ask:[Q("project_status",["Picnic er hisab dao","Picnic-এর হিসাব দাও","show the Picnic's costs"],{project:"Picnic"},/5,000/)],
  add:[can("add_project_cost",["Picnic e dim 600, Karim dise","Picnic-এ ডিম ৬০০, করিম দিয়েছে","eggs for the Picnic 600, Karim paid"],{project:"Picnic",amount:600,category:"Food",description:"Eggs",paid_by:"Karim"},"projectItem"),
    can("add_project_income",["Picnic er jonno 2000 pelam aj","Picnic-এর জন্য আজ ২০০০ পেলাম","got 2000 for the Picnic today"],{project:"Picnic",amount:2000,date:"today"},"earning")],
  change:[can("edit_entry",["Picnic er Bus 1000 na, 1200 hobe","Picnic-এর Bus ১০০০ না, ১২০০ হবে","the Picnic bus was 1200, not 1000"],{target_type:"project_cost",project:"Picnic",target_text:"Bus",amount:1200},"edit")],
  delete:[can("delete_entry",["Picnic er Bus er cost ta delete koro","Picnic-এর Bus-এর খরচটা মুছে দাও","delete the bus cost from the Picnic"],{target_type:"project_cost",project:"Picnic",target_text:"Bus"},"delete")],
  explain:[how("project",["project e cost kivabe add korbo?","প্রজেক্টে খরচ কীভাবে যোগ করব?","how do I add a cost to a project?"])]},
{n:"People in a project or mess",part:["members"],ask:[Q("project_status",["Picnic e ke ke ache?","Picnic-এ কে কে আছে?","who is in the Picnic?"],{project:"Picnic"},/Karim/)],
  add:[gap("","Not asked for yet. The people are named when it starts; someone who joins later is added by hand on the project's page.")],
  change:[gap("",HAND+"names and percents are on the project's page.")],delete:[gap("",HAND+"open the project and take the person out. Their costs have to go to someone else first.")],
  explain:[how("project",["project e manush kivabe add korbo?","প্রজেক্টে মানুষ কীভাবে যোগ করব?","how do I add people to a project?"])]},
{n:"Mess & meals",feat:["mess"],ask:[Q("project_status",["mess er hisab dao","মেসের হিসাব দাও","show the mess account"],{project:"mess"},/meal/i)],
  add:[can("add_project",["notun mess Basa January, Rafi, Sabbir, Nayeem","নতুন মেস Basa January, Rafi, Sabbir, Nayeem","new mess Basa January with Rafi, Sabbir, Nayeem"],{project:"Basa January",people:"Rafi, Sabbir, Nayeem",split:"meals"},"project"),
    can("add_meals",["aj Rafi 2, Sabbir 3 meal","আজ Rafi ২, Sabbir ৩ মিল","meals today: Rafi 2, Sabbir 3"],{people:"Rafi 2, Sabbir 3",date:"today"},"meals"),
    can("mess_next_month",["next month shuru koro","পরের মাস শুরু করো","start the next mess month"],{},"nextMonth")],
  change:[can("add_meals",["gotokal Rafi 1 meal","গতকাল Rafi ১ মিল","yesterday Rafi had 1 meal"],{people:"Rafi 1",date:"yesterday"},"meals")],
  delete:[can("delete_entry",["Basa December mess ta delete koro","Basa December মেসটা মুছে দাও","delete the Basa December mess"],{target_type:"project",target_text:"Basa December"},"delete")],
  explain:[how("mess",["mess er meal rate kivabe ber hoy?","মেসের মিল রেট কীভাবে বের হয়?","how does the mess meal rate work?"])]},
{n:"Deposits and settle-up payments",part:["payments"],ask:[Q("project_status",["mess e ke koto joma dise?","মেসে কে কত জমা দিয়েছে?","who has paid the mess manager?"],{project:"mess"},/Sabbir/)],
  add:[can("add_payment",["Sabbir Rafi ke 2000 dise mess e aj","মেসে আজ Sabbir Rafi কে ২০০০ দিয়েছে","Sabbir gave Rafi 2000 for the mess today"],{project:"mess",person:"Sabbir",to_person:"Rafi",amount:2000,date:"today"},"payment")],
  change:[gap("",HAND+"open the project and tap the payment.")],delete:[gap("",HAND+"open the project and tap the payment.")],
  explain:[how("mess",["mess e deposit kivabe likhbo?","মেসে জমা কীভাবে লিখব?","how do I write a mess deposit?"])]},

/* ---------- tasks ---------- */
{n:"Tasks",feat:["tasks"],kind:["task"],part:["steps","did"],ask:[Q("tasks",["ki ki kaj baki?","কী কী কাজ বাকি?","what do I still have to do?"],{},/Doctor/)],
  add:[can("add_task",["kal bikal 5 tay dentist, 800 taka lagbe","কাল বিকাল ৫টায় ডেন্টিস্ট, ৮০০ টাকা লাগবে","dentist tomorrow at 5 pm, it may cost 800"],{description:"Dentist",when:["kal bikal 5 tay","কাল বিকাল ৫টায়","tomorrow at 5 pm"],amount:800},"task")],
  change:[can("edit_entry",["Doctor er task ta porshu koro","Doctor-এর কাজটা পরশু করো","move the Doctor task to Thursday"],{target_type:"task",target_text:"Doctor",when:["porshu","পরশু","Thursday"]},"edit"),
    can("finish_task",["Doctor er kaj ta done","Doctor-এর কাজটা হয়ে গেছে","the Doctor task is done"],{target_text:"Doctor"},"taskDone")],
  delete:[can("delete_entry",["Doctor er task ta delete koro","Doctor-এর কাজটা মুছে দাও","delete the Doctor task"],{target_type:"task",target_text:"Doctor"},"delete")],
  explain:[how("tasks",["task kivabe add korbo?","টাস্ক কীভাবে যোগ করব?","how do I add a task?"])]},

/* ---------- Tuition ---------- */
{n:"Students",feat:["tuition"],kind:["student"],ask:[Q("classes",["Rafi r ki khobor?","Rafi-র কী খবর?","how is Rafi doing?"],{person:"Rafi"},/Rafi/)],
  add:[gap("3b","A new student is written by hand today: Tuition → New.")],change:[gap("3b","The fee, the name and how many classes make a fee are changed by hand today, in the student's form.")],delete:[gap("3b","Stop teaching is a button in the student's form today.")],
  explain:[how("tuition",["tuition er page kothay?","টিউশন কীভাবে কাজ করে?","how does Tuition work?"])]},
{n:"Tuition fees",part:["skip","was","rounds"],ask:[Q("classes",["tuition er beton ke ke ekhono dey nai?","টিউশনের বেতন কে কে এখনো দেয়নি?","who hasn't paid the tuition fee yet?"],{},/Tania/)],
  add:[can("add_earning",["Rafi beton 3000 dilo aj","Rafi আজ বেতন ৩০০০ দিল","Rafi paid the 3000 tuition fee today"],{amount:3000,person:"Rafi",description:"Tuition fee",date:"today"},"earning")],
  change:[can("edit_entry",["Tania r beton 2500 na, 2600 hobe","Tania-র বেতন ২৫০০ না, ২৬০০ হবে","Tania's fee was 2600, not 2500"],{target_type:"earning",target_text:"Tania",amount:2600},"edit"),gap("3b","No fee this month is a button on the student's page today.")],
  delete:[can("delete_entry",["Tania r beton er entry ta delete koro","Tania-র বেতনের এন্ট্রিটা মুছে দাও","delete Tania's fee"],{target_type:"earning",target_text:"Tania"},"delete")],
  explain:[how("tuition",["tuition er beton kivabe likhbo?","টিউশনের বেতন কীভাবে লিখব?","how do I write a tuition fee?"])]},
{n:"Classes given",part:["classes"],ask:[Q("classes",["Rafi r koyta class hoise?","Rafi-র কয়টা ক্লাস হয়েছে?","how many classes has Rafi had?"],{person:"Rafi"},/6/)],
  add:[can("class_taken",["Rafi ke ajke poraisi","Rafi-কে আজকে পড়াইছি","I taught Rafi today"],{person:"Rafi",when:["ajke","আজকে","today"]},"tuition")],
  change:[can("class_off",["Rafi r 13 tarikh er class ta hoy nai, remove koro","Rafi-র ১৩ তারিখের ক্লাসটা হয়নি, বাদ দাও","Rafi's class on 13 Dec didn't happen, remove it"],{person:"Rafi",when:["13 tarikh","১৩ তারিখ","13 Dec"]},"tuition")],
  delete:[can("class_off",["goto porshu Rafi r class hoy nai, bad dao","গত পরশু Rafi-র ক্লাস হয়নি, বাদ দাও","Rafi had no class the day before yesterday, take it off"],{person:"Rafi",when:["goto porshu","গত পরশু","day before yesterday"]},"tuition")],
  explain:[how("tuition",["tuition er class kivabe gone?","টিউশনের ক্লাস কীভাবে গোনে?","how are tuition classes counted?"])]},
{n:"Class days and times",part:["days","slots","once"],ask:[Q("classes",["kal kar kar class ache?","কাল কার কার ক্লাস আছে?","who do I teach tomorrow?"],{when:["kal","কাল","tomorrow"]},/class/i)],
  add:[can("set_class_time",["Tania ke proti shukrobar bikal 5 tay porai, dedh ghonta","Tania-কে প্রতি শুক্রবার বিকাল ৫টায় পড়াই, দেড় ঘণ্টা","I teach Tania every Friday at 5 pm for 90 minutes"],{person:"Tania",when:["proti shukrobar bikal 5 tay dedh ghonta","প্রতি শুক্রবার বিকাল ৫টায় দেড় ঘণ্টা","every Friday at 5 pm for 90 minutes"]},"tuition")],
  change:[can("set_class_time",["kal Rafi r class 7 tay","কাল Rafi-র ক্লাস ৭টায়","Rafi's class tomorrow is at 7 pm"],{person:"Rafi",when:["kal 7 tay","কাল ৭টায়","tomorrow at 7 pm"]},"tuition"),
    can("plan_day",["kal Rafi ar Tania ke porabo 4 ta theke rat 9 tar moddhe, time ta thik koro","কাল Rafi আর Tania-কে পড়াব ৪টা থেকে রাত ৯টার মধ্যে, সময় ঠিক করো","I teach Rafi and Tania tomorrow from 4 pm to 9 pm, arrange the times"],{person:"Rafi, Tania",when:["kal 4 ta theke rat 9 tar moddhe","কাল ৪টা থেকে রাত ৯টার মধ্যে","tomorrow from 4 pm to 9 pm"]},"tuition")],
  delete:[can("class_off",["porshu Rafi ke porabo na, class cancel","পরশু Rafi-কে পড়াবো না, ক্লাস ক্যান্সেল","cancel Rafi's class on Thursday"],{person:"Rafi",when:["porshu","পরশু","Thursday"]},"tuition"),gap("","Not asked for yet. A weekly day is taken away by hand, in Tuition → Schedule.")],
  explain:[how("tuitionplan",["tuition er class routine kothay?","টিউশনের রুটিন কোথায়?","where is the class routine?"])]},
{n:"Homes and the way",part:["ways","pin"],ask:[seen("classes",["Rafi r basay jete ekhn kotokkhon lagbe?","Rafi-র বাসায় যেতে এখন কতক্ষণ লাগবে?","how long does it take to get to Rafi's home now?"],"tuition-agent.test.js: agent: how long the way takes is a question for the map: to whom, from where, which day; and what's written when there's none"),gap("3b","Where a student lives, and the list of all the homes.")],
  add:[can("set_travel",["Rafi theke Tania r basa 20 minute","Rafi থেকে Tania-র বাসা ২০ মিনিট","Tania's home is 20 minutes from Rafi's"],{person:"Rafi",to_person:"Tania",when:["20 minute","২০ মিনিট","20 minutes"]},"tuition")],
  change:[can("set_travel",["Rafi r basa Mirpur 10 e","Rafi-র বাসা Mirpur 10","Rafi lives in Mirpur 10"],{person:"Rafi",description:"Mirpur 10"},"tuition")],
  delete:[gap("",HAND+"empty the field in Tuition → Schedule → Homes and the way.")],
  explain:[how("tuitionmap",["Google map e rasta kivabe dekhbo?","ম্যাপে রাস্তা কীভাবে দেখব?","how does the map show the traffic?"])]},

/* ---------- Office claims ---------- */
{n:"Office claims",feat:["claims"],claim:true,ask:[gap("3c","A claim shows among the loans today. What's still to come, and how long the oldest waits, isn't answered yet.")],
  add:[gap("3c","Written by hand today: Office claims → New.")],change:[gap("3c","Received and my own cost are buttons on the claim today.")],
  delete:[can("delete_entry",["Taxi r office claim ta delete koro","Taxi-র অফিস ক্লেইমটা মুছে দাও","delete the Taxi office claim"],{target_type:"loan",target_text:"Taxi"},"delete")],
  explain:[how("claims",["office claim kivabe kore?","অফিস ক্লেইম কীভাবে করে?","how do office claims work?"])]},

/* ---------- Online business ---------- */
{n:"Sales",feat:["shop"],kind:["sale"],ask:[seen("look_up",["ei mashe online business e lav koto?","এই মাসে অনলাইন ব্যবসায় লাভ কত?","what is my business profit this month?"],"mode.test.js: Tuition and Online business: a tool each, only while the add-on is on, that reads and never saves"),gap("3a","Only Agent mode answers it today; the ordinary path doesn't.")],
  add:[gap("3a","A new sale is written by hand today.")],change:[gap("3a","Delivered, came back and courier paid are buttons on the sale today.")],delete:[gap("","Not in step 3a. A sale is deleted by hand, from its page.")],
  explain:[how("shop",["online business e sale kivabe likhbo?","অনলাইন ব্যবসা কীভাবে কাজ করে?","how does Online business work?"])]},
{n:"Business costs",kind:["shopcost"],ask:[seen("look_up",["ei mashe ads e koto gelo?","এই মাসে বিজ্ঞাপনে কত গেল?","what did my business spend on ads this month?"],"mode.test.js: Tuition and Online business: a tool each, only while the add-on is on, that reads and never saves"),gap("3a","Only Agent mode answers it today; the ordinary path doesn't.")],
  add:[gap("3a","Written by hand today.")],change:[gap("","Not in step 3a. A cost is changed by hand, from its page.")],delete:[gap("","Not in step 3a. A cost is deleted by hand, from its page.")],
  explain:[how("shop",["business er khoroch kothay likhbo?","ব্যবসার খরচ কোথায় লিখব?","where do I write a business cost?"])]},
{n:"Business partners",kind:["shopteam"],ask:[gap("","Not in step 3a. Who gets how much is on the Partners page.")],add:[gap("","Not in step 3a. The partners and their percents are written by hand.")],change:[gap("","Not in step 3a. Changed by hand on the Partners page.")],delete:[gap("","Not in step 3a. Done by hand on the Partners page.")],
  explain:[how("shop",["business partner er vag kivabe hoy?","ব্যবসার পার্টনারের ভাগ কীভাবে হয়?","how do business partners share the profit?"])]},

/* ---------- rooms ---------- */
{n:"Live rooms",feat:["live"],col:["rooms","requests","invites","log"],ask:[gap("3d","The room is known, but what's in it isn't answered yet: MoTa will look it up on the phone, and none of it goes to the AI.")],
  add:[no("A room gives other people a way in, so it's started and its link is shared only by your own tap.")],change:[no("Who may join, who leaves and closing the room decide what other people can see, so they're changed only in the room, by its owner.")],delete:[no("Closing or leaving a room can't be undone for the others, so it's done only in the room.")],
  explain:[how("live",["live room kivabe khule?","লাইভ রুম কীভাবে খোলে?","how do I open a live room?"])]},
{n:"Costs in a room",col:["entries"],ask:[gap("3d","Only what you can see in the room yourself, looked up on the phone.")],add:[gap("3d","A cost of your own, with the room's approval rules.")],
  change:[gap("",ROOM+"in the room, and it may need approval again.")],delete:[gap("",ROOM+"in the room.")],
  explain:[how("live",["live room e cost kivabe add korbo?","লাইভ রুমে খরচ কীভাবে যোগ করব?","how do I add a cost in a live room?"])]},
{n:"Live mess",feat:["livemess"],col:["meals","late","payments"],ask:[gap("3d","Only what you can see in the room yourself, looked up on the phone.")],add:[gap("3d","A cost of your own, with the mess's approval rules."),gap("","Not in step 3d: your own meals and a payment are written in the mess.")],
  change:[gap("",ROOM+"in the mess. After the cut-off time the manager has to allow it.")],delete:[gap("",ROOM+"in the mess.")],
  explain:[how("livemess",["live mess kivabe kaj kore?","লাইভ মেস কীভাবে কাজ করে?","how does Live mess work?"])]},
{n:"Work rooms",feat:["work"],ask:[gap("3d","Only what you can see in the job yourself, looked up on the phone.")],add:[gap("3d","A cost of your own, with the boss's approval. Its photo is added by hand.")],
  change:[no("Approving, declining and the advance are the boss's decisions about other people's money, so they're made only in the room.")],delete:[no("A job's costs are its record for everyone in it, so they're taken back only in the room.")],
  explain:[how("work",["work room kivabe kaj kore?","ওয়ার্ক রুম কীভাবে কাজ করে?","how do work rooms work?"])]},
{n:"Tasks in a room",col:["tasks"],ask:[gap("","Not in step 3d. They're in Tasks and in the room.")],add:[gap("","Not in step 3d. Everyone in the room gets it, so it's written there.")],change:[gap("","Not in step 3d. Done in Tasks or in the room.")],delete:[gap("","Not in step 3d. Done in the room.")],
  explain:[how("live",["room er task kivabe kaj kore?","রুমের টাস্ক কীভাবে কাজ করে?","how do tasks in a room work?"])]},

/* ---------- the agent itself and the app ---------- */
{n:"Agent & voice",feat:["agent"],ask:[can("help",["tumi ki ki paro?","তুমি কী কী পারো?","what can you do?"],{},/I can add, change and delete/)],
  add:[no("There's nothing to save here: this is the agent itself.")],change:[no("Which AI answers and its key decide where your words go, so they're changed only by hand, in Agent settings.")],delete:[no("There's nothing saved here to delete. The chat is cleared with the button at the top of the Agent page.")],
  explain:[how("agent",["agent ke diye ki ki korano jay?","এজেন্ট কীভাবে কাজ করে?","how does the agent work?"])]},
{n:"Agent mode",feat:["agentmode"],ask:[seen("look_up",["ei mashe eto khoroch keno holo, ar Rahim ki taka ferot dise?","এই মাসে এত খরচ কেন হলো, আর রহিম কি টাকা ফেরত দিয়েছে?","why did so much go this month, and did Rahim pay me back?"],"mode.test.js: two questions: it reads the month, the one before and the loan, then answers both, with the real steps")],
  add:[seen("look_up",["goto masher soman basa bhara aj dilam","গত মাসের সমান বাসা ভাড়া আজ দিলাম","paid the rent today, same as last month"],"mode.test.js: an amount the user didn't write has to come from what was looked up")],
  change:[seen("look_up",["lunch ta 200 koro ar Uber ta delete koro","লাঞ্চটা ২০০ করো আর উবারটা ডিলিট করো","make the lunch 200 and delete the Uber"],"mode.test.js: proposing saves nothing: it goes through validateIntent and plan, and several stay apart"),no("Turning it on sends your entries to Google, so only your own tap does it. The answer has the button.")],
  delete:[seen("look_up",["Uber ta delete koro ar lunch ta 200 koro","উবারটা ডিলিট করো আর লাঞ্চটা ২০০ করো","delete the Uber and make the lunch 200"],"mode.test.js: proposing saves nothing: it goes through validateIntent and plan, and several stay apart")],
  explain:[how("agentmode",["Agent mode off korbo kivabe?","এজেন্ট মোড বন্ধ করব কীভাবে?","how do I turn off Agent mode?"])]},
{n:"What the agent remembers",col:["memory"],ask:[seen("memory",["ki ki mone rekhecho?","কী কী মনে রেখেছ?","what do you remember?"],"abilities.test.js: the words for the memory are read on the phone")],
  add:[seen("memory",["mone rekho mama mane cha 20 taka","মনে রেখো মামা মানে চা ২০ টাকা","remember that mama means tea 20 taka"],"memory.test.js: mone rekho: a nickname with its usual entry, in Banglish, Bangla or English, before or after")],
  change:[seen("memory",["mone rekho mama mane cha 30 taka","মনে রেখো মামা মানে চা ৩০ টাকা","remember that mama means tea 30 taka"],"memory.test.js: mone rekho: a nickname with its usual entry, in Banglish, Bangla or English, before or after")],
  delete:[seen("memory",["mama bhule jao","মামা ভুলে যাও","forget mama"],"memory.test.js: bhule jao removes the one that's meant")],
  explain:[how("memory",["agent er memory kivabe kaj kore?","এজেন্ট কী মনে রাখে?","what does the agent's memory keep?"])]},
{n:"Nightly summary",col:["devices"],ask:[how("notify",["nightly summary kokhon ashe?","রাতের সামারি কখন আসে?","when does the nightly summary come?"])],
  add:[can("set_summary",["nightly summary chalu koro","রাতের সামারি চালু করো","turn on the nightly summary"],{enabled:true},"notify")],change:[can("set_summary",["rat 9 tay summary dio","রাত ৯টায় সামারি দিও","send the summary at 9 pm"],{hour:21,enabled:true},"notify")],delete:[can("set_summary",["summary bondho koro","সামারি বন্ধ করো","stop the nightly summary"],{enabled:false},"notify")],
  explain:[how("notify",["nightly notification kivabe kaj kore?","রাতের নোটিফিকেশন কীভাবে কাজ করে?","how does the nightly notification work?"])]},
{n:"Receipt photos",col:["photos"],ask:[no("A photo is never sent to the AI, and the agent can't read one.")],add:[no("A photo is taken or picked with your own hands, on the claim or the cost.")],change:[no("A photo is changed where it is, on the claim or the cost.")],delete:[no("It goes with its claim or cost, or by hand there.")],
  explain:[how("claims",["office claim er receipt er chhobi kothay thake?","অফিস ক্লেইমের রসিদের ছবি কোথায় থাকে?","where does a claim's receipt photo stay?"])]},
{n:"Settings",ask:[can("open_page",["settings khulo","সেটিংস খোলো","open settings"],{page:"settings"},/Settings/)],
  add:[no("There's nothing to add: every setting is there already.")],change:[no("Theme, language, app lock and which features are on change how the app behaves, so they change only by your own tap. The answer opens the right page.")],delete:[no("A setting can't be deleted, only turned off, by your own tap.")],
  explain:[how("settings",["settings kothay?","সেটিংস কোথায়?","where is settings?"])]},
{n:"The app's settings for everyone",col:["app","admins"],ask:[no("Only the owner of MoTa sees them, on the Admin page.")],add:[no("It changes the app for everyone, so it's only on the Admin page.")],change:[no("It changes the app for everyone, so it's only on the Admin page.")],delete:[no("It changes the app for everyone, so it's only on the Admin page.")],
  explain:[no("The guide leaves the Admin page out for everyone but the owner.")]}
];

/* ---------- the same list as a table ---------- */
// where a gap takes the user today: a message, and what the agent opens for it (agent/opens.js). tests/opens.test.js sends every one
const OPENS={
"Money paid back on a loan":{change:[["Rahim er ferot deya 500 ta bhul, 600 hobe","entry:open"]],delete:[["Rahim je 500 ferot dise oita delete koro","entry:open"]]},
"Money put aside for a goal":{change:[["Bike goal er deposit ta bhul, 3000 hobe","goal:open"]],delete:[["Bike goal er 2000 deposit ta bhul chilo, muche dao","goal:open"]]},
"Credit card":{change:[["card er bill day 5 tarikh koro","acct:edit"]]},"Savings & FDR":{change:[["DPS er maturity date 1 January 2030 koro","acct:edit"]]},
"People in a project or mess":{add:[["Picnic project e Karim ke add koro","project:edit"]],change:[["Picnic e Noman er share 40 percent koro","project:edit"]],delete:[["Picnic theke Noman ke bad dao","project:edit"]]},
"Deposits and settle-up payments":{change:[["Picnic er settle up payment ta bhul, 300 hobe","project:open"]],delete:[["Picnic er settle up payment ta delete koro","project:open"]]},
"Students":{add:[["notun student Tuba, beton 3000","tuition:new"]],change:[["Rafi r beton 4500 koro","tuition:edit"]],delete:[["Rafi ke ar porabo na","tuition:edit"]]},
"Tuition fees":{change:[["Rafi r ei mash er beton lagbe na","tuition:one"]]},
"Class days and times":{delete:[["Rafi r shombar er class ta ekebare bad dao","tuition:edit"]]},
"Homes and the way":{ask:[["sob student er basar address dao","tuition:plan"]],delete:[["Rafi r basar thikana muche dao","tuition:plan"]]},
"Office claims":{ask:[["office theke koto pabo?","claims:page"]],add:[["office claim lunch 300","claims:new"]],change:[["claim er taka ta office ar dibe na, amar nijer khoroch","claims:page"]]},
"Sales":{ask:[["aj koto bikri holo?","shop:page"]],add:[["1500 takay saree bikri korlam","shop:new"]],change:[["Kurti ta ferot ashse","shop:sale"]],delete:[["Kurti r sale ta delete koro","shop:sale"]]},
"Business costs":{ask:[["business e koto khoroch holo?","shop:page"]],add:[["boosting e 500 khoroch","shop:cost"]],change:[["boosting er khoroch ta bhul, 600 hobe","shop:page"]],delete:[["boosting er khoroch ta delete koro","shop:page"]]},
"Business partners":{ask:[["partner der moddhe ke koto pabe?","shop:team"]],add:[["business partner Mitu add koro","shop:team"]],change:[["business partner Mitu 40 percent koro","shop:team"]],delete:[["business partner Mitu ke bad dao","shop:team"]]},
"Live rooms":{ask:[["BBQ Night e ke koto dibe?","room:open"]]},
"Costs in a room":{ask:[["BBQ Night e koto khoroch holo?","room:open"]],add:[["BBQ Night e 800 takar coal kinlam","room:cost"]],change:[["BBQ Night er coal er dam bhul likhsi","room:open"]],delete:[["BBQ Night er coal er khoroch ta delete koro","room:open"]]},
"Live mess":{ask:[["Flat 5B te ke koto dibe?","room:open"]],add:[["Flat 5B te bazar 650 dilam","room:cost"],["Flat 5B te aj amar 2 ta meal","room:open"]],change:[["Flat 5B te amar kal er meal ta change koro","room:open"]],delete:[["Flat 5B te amar meal off","room:open"]]},
"Work rooms":{ask:[["work room e koto khoroch holo?","work:home"]],add:[["work room e cement 1200 kinlam","work:home"]]},
"Tasks in a room":{ask:[["BBQ Night e ki ki kaj baki?","room:open"]],add:[["work room e ekta task dao: ceiling paint","work:home"]],change:[["work room er task ta done","work:home"]],delete:[["work room er task ta delete koro","work:home"]]}};
for(const r of ROWS)for(const v of VERBS)r[v].filter(x=>"step" in x).forEach((x,k)=>{const o=(OPENS[r.n]&&OPENS[r.n][v]||[])[k];if(o){x.open=o[0];x.go=o[1]}});
const MARK=x=>x.no?x.step?"\u2192 "+x.step:"step" in x?"by hand":"no":"yes",cellMark=c=>[...new Set(c.map(MARK))].join(", ");
const cap=s=>s[0].toUpperCase()+s.slice(1);
function counts(){const n={yes:0,part:0,next:0,hand:0,no:0};for(const r of ROWS)for(const v of VERBS){const m=r[v].map(MARK);n[m.includes("yes")?m.length>1&&m.some(x=>x!=="yes")?"part":"yes":m.some(x=>x[0]==="\u2192")?"next":m.includes("by hand")?"hand":"no"]++}return n}
function table(){
  const n=counts(),all=ROWS.length*VERBS.length,L=["# What the agent can do","",
    "Written by `node agent/abilities.js` from the list in `agent/abilities.js`; don't change it here. `tests/abilities.test.js` runs every message in it.","",
    "- **yes**: the agent does it. It shows a preview first and saves only after Confirm.","- **\u2192 3a**: not yet; that step of the plan builds it.","- **by hand**: not possible yet, and no step of the plan builds it.","- **no**: it never will, for the reason written below.","","For the second and the third the agent opens the feature's own form with what it understood filled in, or its page, and the user taps Save there. Every one has a message below that does.","",
    "Of "+all+" cells: "+n.yes+" yes, "+n.part+" in part, "+n.next+" in a coming step, "+n.hand+" by hand, "+n.no+" no.","",
    "| | "+VERBS.map(cap).join(" | ")+" |","|---|"+VERBS.map(()=>"---").join("|")+"|",...ROWS.map(r=>"| "+r.n+" | "+VERBS.map(v=>cellMark(r[v])).join(" | ")+" |"),"","## Each one, with a message to try",""];
  for(const r of ROWS){L.push("### "+r.n,"");for(const v of VERBS)for(const x of r[v])L.push("- **"+cap(v)+"**: "+(x.no?(x.step?"step "+x.step+". ":"step" in x?"by hand. ":"no. ")+x.no+(x.open?" \u201c"+x.open+"\u201d opens it.":""):x.say.map(s=>"\u201c"+s+"\u201d").join(" \u00b7 ")+" (`"+x.act+"`)"));L.push("")}
  return L.join("\n");
}
// what one message should come out as: the intent's fields in that language
const intentOf=(x,k)=>Object.assign({action:x.i.query_kind?"query":x.act},Object.fromEntries(Object.entries(x.i).map(([f,v])=>[f,Array.isArray(v)&&f!=="items"?v[k]:v])));
const each=()=>ROWS.flatMap(r=>VERBS.flatMap(v=>r[v].map(x=>({r,v,x}))));
return{VERBS,ROWS,table,counts,intentOf,each,cellMark};
});
if(typeof require==="function"&&require.main===module){const A=module.exports;require("fs").writeFileSync(require("path").join(__dirname,"..","ABILITIES.md"),A.table());console.log("ABILITIES.md written.",A.counts())}
