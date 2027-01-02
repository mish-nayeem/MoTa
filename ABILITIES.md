# What the agent can do

Written by `node agent/abilities.js` from the list in `agent/abilities.js`; don't change it here. `tests/abilities.test.js` runs every message in it.

- **yes**: the agent does it. It shows a preview first and saves only after Confirm.
- **→ 3a**: not yet; that step of the plan builds it.
- **by hand**: not possible yet, and no step of the plan builds it.
- **no**: it never will, for the reason written below.

For the second and the third the agent opens the feature's own form with what it understood filled in, or its page, and the user taps Save there. Every one has a message below that does.

Of 215 cells: 146 yes, 8 in part, 16 in a coming step, 25 by hand, 20 no.

| | Ask | Add | Change | Delete | Explain |
|---|---|---|---|---|---|
| Your money as a whole | yes | yes | yes | yes | yes |
| Expenses | yes | yes | yes | yes | yes |
| Earnings | yes | yes | yes | yes | yes |
| Loans | yes | yes | yes | yes | yes |
| Money paid back on a loan | yes | yes | by hand | by hand | yes |
| Monthly repeats | yes | yes | yes | yes | yes |
| Budgets | yes | yes | yes | yes | yes |
| Savings goals | yes | yes | yes | yes | yes |
| Money put aside for a goal | yes | yes | by hand | by hand | yes |
| Cash | yes | yes | yes | yes | yes |
| Mobile banking | yes | yes | yes | yes | yes |
| Bank | yes | yes | yes | yes | yes |
| Credit card | yes | yes | yes, by hand | yes | yes |
| Savings & FDR | yes | yes | yes, by hand | yes | yes |
| Transfers | yes | yes | yes | yes | yes |
| EMI | yes | yes | yes | yes | yes |
| Projects | yes | yes | yes | yes | yes |
| Costs and income of a project | yes | yes | yes | yes | yes |
| People in a project or mess | yes | by hand | by hand | by hand | yes |
| Mess & meals | yes | yes | yes | yes | yes |
| Deposits and settle-up payments | yes | yes | by hand | by hand | yes |
| Tasks | yes | yes | yes | yes | yes |
| Students | yes | → 3b | → 3b | → 3b | yes |
| Tuition fees | yes | yes | yes, → 3b | yes | yes |
| Classes given | yes | yes | yes | yes | yes |
| Class days and times | yes | yes | yes | yes, by hand | yes |
| Homes and the way | yes, → 3b | yes | yes | by hand | yes |
| Office claims | → 3c | → 3c | → 3c | yes | yes |
| Sales | yes, → 3a | → 3a | → 3a | by hand | yes |
| Business costs | yes, → 3a | → 3a | by hand | by hand | yes |
| Business partners | by hand | by hand | by hand | by hand | yes |
| Live rooms | → 3d | no | no | no | yes |
| Costs in a room | → 3d | → 3d | by hand | by hand | yes |
| Live mess | → 3d | → 3d, by hand | by hand | by hand | yes |
| Work rooms | → 3d | → 3d | no | no | yes |
| Tasks in a room | by hand | by hand | by hand | by hand | yes |
| Agent & voice | yes | no | no | no | yes |
| Agent mode | yes | yes | yes, no | yes | yes |
| What the agent remembers | yes | yes | yes | yes | yes |
| Nightly summary | yes | yes | yes | yes | yes |
| Receipt photos | no | no | no | no | yes |
| Settings | yes | no | no | no | yes |
| The app's settings for everyone | no | no | no | no | no |

## Each one, with a message to try

### Your money as a whole

- **Ask**: “ei mashe koto khoroch holo?” · “এই মাসে কত খরচ হলো?” · “how much did I spend this month?” (`summary`)
- **Ask**: “koto baki ache?” · “কত টাকা বাকি আছে?” · “how much money is left?” (`money_left`)
- **Ask**: “kothay beshi khoroch holo?” · “কোথায় বেশি খরচ হলো?” · “where did most of my money go?” (`top_spending`)
- **Ask**: “last month er sathe compare koro” · “গত মাসের সাথে তুলনা করো” · “compare with last month” (`compare`)
- **Ask**: “Food e protimash koto jay?” · “খাবারে প্রতি মাসে কত যায়?” · “how much does food cost me each month?” (`trend`)
- **Ask**: “kon din beshi khoroch hoy?” · “কোন দিন বেশি খরচ হয়?” · “which day do I spend the most?” (`spending_pattern`)
- **Ask**: “ei mash er report dao” · “এই মাসের রিপোর্ট দাও” · “give me this month's report” (`month_report`)
- **Ask**: “mash sheshe koto thakbe?” · “মাস শেষে কত থাকবে?” · “how much will be left at the end of the month?” (`forecast`)
- **Ask**: “5000 takar jacket kinle ki hobe?” · “৫০০০ টাকার জ্যাকেট কিনলে কী হবে?” · “can I afford a jacket for 5000?” (`can_afford`)
- **Ask**: “6 mash e 50000 takar bike kinte chai, kivabe save korbo?” · “৬ মাসে ৫০০০০ টাকার বাইক কিনতে চাই, কীভাবে সেভ করব?” · “I want a 50000 bike in 6 months, how do I save for it?” (`savings_plan`)
- **Ask**: “kivabe khoroch komabo?” · “কীভাবে খরচ কমাব?” · “how can I spend less?” (`save_tips`)
- **Ask**: “bKash e taka ashle total bodlabe?” · “বিকাশে টাকা আসলে টোটাল বদলাবে?” · “does money into bKash change my total?” (`how_counted`)
- **Ask**: “kono entry ki duibar likhe felsi?” · “কোনো এন্ট্রি কি দুইবার লিখে ফেলেছি?” · “did I write any entry twice?” (`duplicates`)
- **Ask**: “samne ki ki bill ar EMI dite hobe?” · “সামনে কী কী বিল আর EMI দিতে হবে?” · “what do I have to pay soon?” (`upcoming`)
- **Ask**: “last month er expense dekhao” · “গত মাসের খরচের পেজ দেখাও” · “open last month's expenses” (`open_page`)
- **Ask**: “ei mash er hisab CSV file e dao” · “এই মাসের হিসাব CSV ফাইলে দাও” · “give me this month as a CSV file” (`download`)
- **Add**: “aj bhat 120, rickshaw 40, cha 20” · “আজ ভাত ১২০, রিকশা ৪০, চা ২০” · “today rice 120, rickshaw 40, tea 20” (`add_many`)
- **Add**: “(a pasted bKash, Nagad, Rocket, bank or card SMS)” (`sms`)
- **Change**: “ajker sob micro ke macro koro” · “আজকের সব মাইক্রো খরচ ম্যাক্রো করো” · “make all of today's micro expenses macro” (`bulk_edit`)
- **Delete**: “last ta delete koro” · “শেষেরটা ডিলিট করো” · “undo the last one” (`undo_last`)
- **Delete**: “sob data delete koro” · “যত ডাটা আছে সবগুলো ডিলিট করে দাও” · “delete everything” (`bulk_delete`)
- **Explain**: “home er dial ta ki dekhay?” · “হোমের ডায়াল কী দেখায়?” · “what does the dial on Home show?” (`app_help`)
- **Explain**: “History theke PDF kivabe nibo?” · “হিস্ট্রি থেকে পিডিএফ কীভাবে নেব?” · “how do I get a PDF from History?” (`app_help`)

### Expenses

- **Ask**: “Uber e 3 mash e koto gese?” · “উবারে ৩ মাসে কত গেছে?” · “how much went on Uber in 3 months?” (`list`)
- **Ask**: “last kobe bazar korsilam?” · “শেষ কবে বাজার করেছিলাম?” · “when did I last buy groceries?” (`last_time`)
- **Add**: “aj lunch 250” · “আজ দুপুরের খাবার ২৫০” · “lunch 250 today” (`add_expense`)
- **Add**: “aj Rahim ar ami lunch 600, ami dilam” · “আজ রহিম আর আমি লাঞ্চ ৬০০, আমি দিলাম” · “Rahim and I had lunch for 600 today, I paid” (`split_expense`)
- **Add**: “gotokal er lunch ta aj abar add koro” · “গতকালের লাঞ্চটা আজ আবার যোগ করো” · “add yesterday's lunch again today” (`repeat_entry`)
- **Change**: “gotokal er lunch 220 na, 200 hobe” · “গতকালের লাঞ্চ ২২০ না, ২০০ হবে” · “yesterday's lunch was 200, not 220” (`edit_entry`)
- **Delete**: “gotokal er lunch ta delete koro” · “গতকালের লাঞ্চটা মুছে দাও” · “delete yesterday's lunch” (`delete_entry`)
- **Explain**: “khoroch kothay likhbo?” · “খরচ কোথায় লিখব?” · “where do I write an expense?” (`app_help`)

### Earnings

- **Ask**: “kar kach theke beshi income?” · “কার কাছ থেকে বেশি আয়?” · “where does most of my income come from?” (`income_sources`)
- **Add**: “salary 40000 pelam aj” · “আজ বেতন ৪০০০০ পেলাম” · “got my salary today, 40000” (`add_earning`)
- **Add**: “salary 45000 pelam, kivabe vag korbo?” · “বেতন ৪৫০০০ পেলাম, কীভাবে ভাগ করব?” · “I got a salary of 45000, how should I divide it?” (`plan_salary`)
- **Change**: “Freelance logo 8000 na, 9000 hobe” · “Freelance logo ৮০০০ না, ৯০০০ হবে” · “the freelance logo was 9000, not 8000” (`edit_entry`)
- **Delete**: “Freelance logo r earning ta delete koro” · “Freelance logo-র আয়টা মুছে দাও” · “delete the freelance logo earning” (`delete_entry`)
- **Explain**: “earning kothay likhbo?” · “আয় কোথায় লিখব?” · “where do I write an earning?” (`app_help`)

### Loans

- **Ask**: “ke amar kache koto pay?” · “কে আমার কাছে কত পায়?” · “who owes whom?” (`loans`)
- **Ask**: “Rahim er sathe sob hisab” · “রহিমের সাথে সব হিসাব” · “everything between me and Rahim” (`person`)
- **Ask**: “Rahim ke taka ferot chawar ekta message likhe dao” · “রহিমকে টাকা ফেরত চাওয়ার একটা মেসেজ লিখে দাও” · “write Rahim a message to ask for my money back” (`reminder_text`)
- **Add**: “Joy ke 1000 dhar dilam aj” · “জয়কে আজ ১০০০ ধার দিলাম” · “lent Joy 1000 today” (`add_loan_given`)
- **Add**: “Mitu r kach theke 2000 dhar nilam aj” · “মিতুর কাছ থেকে আজ ২০০০ ধার নিলাম” · “borrowed 2000 from Mitu today” (`add_loan_taken`)
- **Change**: “Sabbir er loan 1500 na, 1800 hobe” · “সাব্বিরের লোন ১৫০০ না, ১৮০০ হবে” · “Sabbir's loan is 1800, not 1500” (`edit_entry`)
- **Change**: “Rahim ar amar dhar kata-kati koro” · “রহিম আর আমার ধার কাটাকাটি করো” · “cut Rahim's loans and mine against each other” (`offset_loans`)
- **Delete**: “Sabbir er loan ta delete koro” · “সাব্বিরের লোনটা মুছে দাও” · “delete Sabbir's loan” (`delete_entry`)
- **Explain**: “loan kivabe likhbo?” · “লোন কীভাবে লিখব?” · “how do I write a loan?” (`app_help`)

### Money paid back on a loan

- **Ask**: “Rahim koto ferot dise?” · “রহিম কত ফেরত দিয়েছে?” · “how much has Rahim paid back?” (`person`)
- **Add**: “Sabbir 500 ferot dise aj” · “সাব্বির আজ ৫০০ ফেরত দিয়েছে” · “Sabbir paid back 500 today” (`loan_repayment`)
- **Change**: by hand. Not asked for yet. Today it's done by hand: open the loan and tap the payment. “Rahim er ferot deya 500 ta bhul, 600 hobe” opens it.
- **Delete**: by hand. Not asked for yet. Today it's done by hand: open the loan and tap the payment. “Rahim je 500 ferot dise oita delete koro” opens it.
- **Explain**: “loan er taka ferot pele ki korbo?” · “লোনের টাকা ফেরত পেলে কী করব?” · “a loan came back, what do I do?” (`app_help`)

### Monthly repeats

- **Ask**: “proti mash e ki ki khoroch hoy?” · “প্রতি মাসে কী কী খরচ হয়?” · “what do I pay every month?” (`regulars`)
- **Add**: “proti mash er 1 tarikh e wifi bill 1000” · “প্রতি মাসের ১ তারিখে ওয়াইফাই বিল ১০০০” · “wifi bill 1000 on the 1st of every month” (`add_recurring`)
- **Change**: “House rent er monthly repeat 14000 koro” · “House rent-এর মাসিক হিসাব ১৪০০০ করো” · “make the monthly house rent 14000” (`edit_entry`)
- **Delete**: “House rent er monthly repeat ta delete koro” · “House rent-এর মাসিক হিসাবটা মুছে দাও” · “stop repeating the house rent” (`delete_entry`)
- **Explain**: “samne ki ki ashbe ta kothay dekhbo?” · “সামনে কী কী আসছে তা কোথায় দেখব?” · “where do I see what's due soon?” (`app_help`)

### Budgets

- **Ask**: “budget koto baki?” · “বাজেট কত বাকি?” · “how much of my budget is left?” (`budget`)
- **Add**: “Transport e mash e 2000 budget” · “যাতায়াতে মাসে ২০০০ বাজেট” · “a budget of 2000 a month for transport” (`set_budget`)
- **Add**: “amar jonno budget banao” · “আমার জন্য বাজেট বানাও” · “make budgets for me” (`plan_budgets`)
- **Change**: “Food budget 4000 koro” · “Food বাজেট ৪০০০ করো” · “change the Food budget to 4000” (`edit_entry`)
- **Delete**: “Food budget ta delete koro” · “Food বাজেটটা মুছে দাও” · “delete the Food budget” (`delete_entry`)
- **Explain**: “budget kothay set korbo?” · “বাজেট কোথায় সেট করব?” · “where do I set a budget?” (`app_help`)

### Savings goals

- **Ask**: “amar goal koto dur?” · “আমার গোল কত দূর?” · “how close are my goals?” (`goals`)
- **Add**: “Laptop er jonno 80000 er goal, 10 mash e” · “ল্যাপটপের জন্য ৮০০০০ এর গোল, ১০ মাসে” · “a goal of 80000 for a laptop in 10 months” (`add_goal`)
- **Change**: “Bike goal 65000 koro” · “Bike গোল ৬৫০০০ করো” · “change the Bike goal to 65000” (`edit_entry`)
- **Delete**: “Bike goal ta delete koro” · “Bike গোলটা মুছে দাও” · “delete the Bike goal” (`delete_entry`)
- **Explain**: “savings goal kivabe banabo?” · “সেভিংস গোল কীভাবে বানাব?” · “how do I start a savings goal?” (`app_help`)

### Money put aside for a goal

- **Ask**: “Bike er jonno koto jomlo?” · “Bike-এর জন্য কত জমল?” · “how much have I saved for the Bike?” (`goals`)
- **Add**: “Bike goal e 2000 rakhlam” · “Bike গোলে ২০০০ রাখলাম” · “put 2000 into the Bike goal” (`goal_deposit`)
- **Change**: by hand. Not asked for yet. Today it's done by hand: open the goal and take the line away, then add it again. “Bike goal er deposit ta bhul, 3000 hobe” opens it.
- **Delete**: by hand. Not asked for yet. Today it's done by hand: open the goal and take the line away with ✕. “Bike goal er 2000 deposit ta bhul chilo, muche dao” opens it.
- **Explain**: “goal e taka kivabe rakhbo?” · “গোলে টাকা কীভাবে রাখব?” · “how do I put money into a goal?” (`app_help`)

### Cash

- **Ask**: “cash e koto ache?” · “ক্যাশে কত আছে?” · “how much cash do I have?” (`balances`)
- **Add**: “Wallet namer notun cash account khulo, 1500 ache” · “Wallet নামে নতুন ক্যাশ অ্যাকাউন্ট খোলো, ১৫০০ আছে” · “add a cash account called Wallet with 1500 in it” (`add_account`)
- **Change**: “cash e ekhon 1800 ache” · “ক্যাশে এখন ১৮০০ আছে” · “I have 1800 in cash now” (`set_balance`)
- **Delete**: “Cash account ta delete koro” · “Cash অ্যাকাউন্টটা মুছে দাও” · “delete the Cash account” (`delete_entry`)
- **Explain**: “cash er hisab kivabe rakhbo?” · “ক্যাশের হিসাব কীভাবে রাখব?” · “how do I keep track of cash?” (`app_help`)

### Mobile banking

- **Ask**: “bKash e koto taka ache?” · “বিকাশে কত টাকা আছে?” · “how much is in bKash?” (`balances`)
- **Ask**: “ei mashe kon account theke koto khoroch holo?” · “এই মাসে কোন অ্যাকাউন্ট থেকে কত খরচ হলো?” · “how much did I spend from each account this month?” (`by_account`)
- **Add**: “Nagad account khulo, 3000 ache” · “নগদ অ্যাকাউন্ট খোলো, ৩০০০ আছে” · “add a Nagad account with 3000 in it” (`add_account`)
- **Change**: “bKash e ekhon 4500 ache” · “বিকাশে এখন ৪৫০০ আছে” · “bKash has 4500 now” (`set_balance`)
- **Change**: “bKash alada rakho” · “বিকাশ আলাদা রাখো” · “keep bKash out of my total” (`set_account_total`)
- **Delete**: “bKash account ta delete koro” · “বিকাশ অ্যাকাউন্টটা মুছে দাও” · “delete the bKash account” (`delete_entry`)
- **Explain**: “bKash er balance kivabe rakhbo?” · “বিকাশের ব্যালেন্স কীভাবে রাখব?” · “how do I keep my bKash balance?” (`app_help`)

### Bank

- **Ask**: “City Bank e koto ache?” · “City Bank-এ কত আছে?” · “how much is in City Bank?” (`balances`)
- **Add**: “BRAC Bank account khulo, 12000 ache” · “BRAC Bank অ্যাকাউন্ট খোলো, ১২০০০ আছে” · “add a BRAC Bank account with 12000” (`add_account`)
- **Change**: “City Bank er nam DBBL koro” · “City Bank-এর নাম DBBL করো” · “rename City Bank to DBBL” (`edit_entry`)
- **Delete**: “City Bank account ta delete koro” · “City Bank অ্যাকাউন্টটা মুছে দাও” · “delete the City Bank account” (`delete_entry`)
- **Explain**: “bank account kivabe add korbo?” · “ব্যাংক অ্যাকাউন্ট কীভাবে যোগ করব?” · “how do I add a bank account?” (`app_help`)

### Credit card

- **Ask**: “Visa card e koto due?” · “Visa কার্ডে কত বাকি?” · “how much do I owe on the Visa card?” (`balances`)
- **Add**: “Amex credit card add koro, 3000 due” · “Amex ক্রেডিট কার্ড যোগ করো, ৩০০০ বাকি” · “add an Amex credit card, 3000 owed” (`add_account`)
- **Change**: “Visa card e ekhon 6000 due” · “Visa কার্ডে এখন ৬০০০ বাকি” · “the Visa card has 6000 due now” (`set_balance`)
- **Change**: by hand. Not asked for yet. Today it's done by hand: the card's limit, its bill day and its pay-by day are on the card's page. “card er bill day 5 tarikh koro” opens it.
- **Delete**: “Visa card ta delete koro” · “Visa কার্ডটা মুছে দাও” · “delete the Visa card” (`delete_entry`)
- **Explain**: “credit card er bill er hisab kivabe rakhbo?” · “ক্রেডিট কার্ডের বিলের হিসাব কীভাবে রাখব?” · “how does a credit card work here?” (`app_help`)

### Savings & FDR

- **Ask**: “DPS e koto jomse?” · “DPS-এ কত জমেছে?” · “how much is in my DPS?” (`balances`)
- **Add**: “Sonchoypotro FDR khulo, 100000 ache” · “Sonchoypotro FDR খোলো, ১০০০০০ আছে” · “add an FDR called Sonchoypotro with 100000” (`add_account`)
- **Change**: “DPS e ekhon 12000 ache” · “DPS-এ এখন ১২০০০ আছে” · “the DPS has 12000 now” (`set_balance`)
- **Change**: by hand. Not asked for yet. Today it's done by hand: the maturity date is on the account's page. “DPS er maturity date 1 January 2030 koro” opens it.
- **Delete**: “DPS account ta delete koro” · “DPS অ্যাকাউন্টটা মুছে দাও” · “delete the DPS account” (`delete_entry`)
- **Explain**: “FDR ba DPS kivabe likhbo?” · “FDR বা DPS কীভাবে লিখব?” · “how do I write an FDR or DPS?” (`app_help`)

### Transfers

- **Ask**: “bKash er sob transfer dekhao” · “বিকাশের সব ট্রান্সফার দেখাও” · “show my bKash transfers” (`list`)
- **Add**: “aj bKash theke 2000 cash out, charge 37” · “আজ বিকাশ থেকে ২০০০ ক্যাশ আউট, চার্জ ৩৭” · “cashed out 2000 from bKash today, charge 37” (`add_transfer`)
- **Change**: “1000 takar transfer ta 1200 koro” · “১০০০ টাকার ট্রান্সফারটা ১২০০ করো” · “change the 1000 transfer to 1200” (`edit_entry`)
- **Delete**: “1000 takar transfer ta delete koro” · “১০০০ টাকার ট্রান্সফারটা মুছে দাও” · “delete the 1000 transfer” (`delete_entry`)
- **Explain**: “transfer kivabe kore?” · “ট্রান্সফার কীভাবে করে?” · “how do I write a transfer?” (`app_help`)

### EMI

- **Ask**: “EMI koto baki?” · “EMI কত বাকি?” · “how much EMI is left?” (`emis`)
- **Add**: “fridge EMI 3000 taka 12 mash, aj theke” · “ফ্রিজের EMI ৩০০০ টাকা ১২ মাস, আজ থেকে” · “fridge EMI, 3000 for 12 months, starting today” (`add_emi`)
- **Change**: “Phone EMI 2600 koro” · “Phone EMI ২৬০০ করো” · “change the Phone EMI to 2600” (`edit_entry`)
- **Delete**: “Phone EMI ta delete koro” · “Phone EMI-টা মুছে দাও” · “delete the Phone EMI” (`delete_entry`)
- **Explain**: “EMI kivabe add korbo?” · “EMI কীভাবে যোগ করব?” · “how do I add an EMI?” (`app_help`)

### Projects

- **Ask**: “Picnic e ke kake koto dibe?” · “Picnic-এ কে কাকে কত দেবে?” · “who pays whom for the Picnic?” (`project_status`)
- **Ask**: “Picnic e koto lav holo?” · “Picnic-এ কত লাভ হলো?” · “did the Picnic make a profit?” (`project_profit`)
- **Add**: “notun project Cox trip, Nayeem, Noman, Jinan” · “নতুন প্রজেক্ট Cox trip, Nayeem, Noman, Jinan” · “new project Cox trip with Nayeem, Noman, Jinan” (`add_project`)
- **Change**: “Picnic project er nam Gazipur picnic koro” · “Picnic প্রজেক্টের নাম Gazipur picnic করো” · “rename the Picnic project to Gazipur picnic” (`edit_entry`)
- **Delete**: “Picnic project ta delete koro” · “Picnic প্রজেক্টটা মুছে দাও” · “delete the Picnic project” (`delete_entry`)
- **Explain**: “project er khoroch vag kivabe hoy?” · “প্রজেক্টের খরচ ভাগ কীভাবে হয়?” · “how do I split a project?” (`app_help`)

### Costs and income of a project

- **Ask**: “Picnic er hisab dao” · “Picnic-এর হিসাব দাও” · “show the Picnic's costs” (`project_status`)
- **Add**: “Picnic e dim 600, Karim dise” · “Picnic-এ ডিম ৬০০, করিম দিয়েছে” · “eggs for the Picnic 600, Karim paid” (`add_project_cost`)
- **Add**: “Picnic er jonno 2000 pelam aj” · “Picnic-এর জন্য আজ ২০০০ পেলাম” · “got 2000 for the Picnic today” (`add_project_income`)
- **Change**: “Picnic er Bus 1000 na, 1200 hobe” · “Picnic-এর Bus ১০০০ না, ১২০০ হবে” · “the Picnic bus was 1200, not 1000” (`edit_entry`)
- **Delete**: “Picnic er Bus er cost ta delete koro” · “Picnic-এর Bus-এর খরচটা মুছে দাও” · “delete the bus cost from the Picnic” (`delete_entry`)
- **Explain**: “project e cost kivabe add korbo?” · “প্রজেক্টে খরচ কীভাবে যোগ করব?” · “how do I add a cost to a project?” (`app_help`)

### People in a project or mess

- **Ask**: “Picnic e ke ke ache?” · “Picnic-এ কে কে আছে?” · “who is in the Picnic?” (`project_status`)
- **Add**: by hand. Not asked for yet. The people are named when it starts; someone who joins later is added by hand on the project's page. “Picnic project e Karim ke add koro” opens it.
- **Change**: by hand. Not asked for yet. Today it's done by hand: names and percents are on the project's page. “Picnic e Noman er share 40 percent koro” opens it.
- **Delete**: by hand. Not asked for yet. Today it's done by hand: open the project and take the person out. Their costs have to go to someone else first. “Picnic theke Noman ke bad dao” opens it.
- **Explain**: “project e manush kivabe add korbo?” · “প্রজেক্টে মানুষ কীভাবে যোগ করব?” · “how do I add people to a project?” (`app_help`)

### Mess & meals

- **Ask**: “mess er hisab dao” · “মেসের হিসাব দাও” · “show the mess account” (`project_status`)
- **Add**: “notun mess Basa January, Rafi, Sabbir, Nayeem” · “নতুন মেস Basa January, Rafi, Sabbir, Nayeem” · “new mess Basa January with Rafi, Sabbir, Nayeem” (`add_project`)
- **Add**: “aj Rafi 2, Sabbir 3 meal” · “আজ Rafi ২, Sabbir ৩ মিল” · “meals today: Rafi 2, Sabbir 3” (`add_meals`)
- **Add**: “next month shuru koro” · “পরের মাস শুরু করো” · “start the next mess month” (`mess_next_month`)
- **Change**: “gotokal Rafi 1 meal” · “গতকাল Rafi ১ মিল” · “yesterday Rafi had 1 meal” (`add_meals`)
- **Delete**: “Basa December mess ta delete koro” · “Basa December মেসটা মুছে দাও” · “delete the Basa December mess” (`delete_entry`)
- **Explain**: “mess er meal rate kivabe ber hoy?” · “মেসের মিল রেট কীভাবে বের হয়?” · “how does the mess meal rate work?” (`app_help`)

### Deposits and settle-up payments

- **Ask**: “mess e ke koto joma dise?” · “মেসে কে কত জমা দিয়েছে?” · “who has paid the mess manager?” (`project_status`)
- **Add**: “Sabbir Rafi ke 2000 dise mess e aj” · “মেসে আজ Sabbir Rafi কে ২০০০ দিয়েছে” · “Sabbir gave Rafi 2000 for the mess today” (`add_payment`)
- **Change**: by hand. Not asked for yet. Today it's done by hand: open the project and tap the payment. “Picnic er settle up payment ta bhul, 300 hobe” opens it.
- **Delete**: by hand. Not asked for yet. Today it's done by hand: open the project and tap the payment. “Picnic er settle up payment ta delete koro” opens it.
- **Explain**: “mess e deposit kivabe likhbo?” · “মেসে জমা কীভাবে লিখব?” · “how do I write a mess deposit?” (`app_help`)

### Tasks

- **Ask**: “ki ki kaj baki?” · “কী কী কাজ বাকি?” · “what do I still have to do?” (`tasks`)
- **Add**: “kal bikal 5 tay dentist, 800 taka lagbe” · “কাল বিকাল ৫টায় ডেন্টিস্ট, ৮০০ টাকা লাগবে” · “dentist tomorrow at 5 pm, it may cost 800” (`add_task`)
- **Change**: “Doctor er task ta porshu koro” · “Doctor-এর কাজটা পরশু করো” · “move the Doctor task to Thursday” (`edit_entry`)
- **Change**: “Doctor er kaj ta done” · “Doctor-এর কাজটা হয়ে গেছে” · “the Doctor task is done” (`finish_task`)
- **Delete**: “Doctor er task ta delete koro” · “Doctor-এর কাজটা মুছে দাও” · “delete the Doctor task” (`delete_entry`)
- **Explain**: “task kivabe add korbo?” · “টাস্ক কীভাবে যোগ করব?” · “how do I add a task?” (`app_help`)

### Students

- **Ask**: “Rafi r ki khobor?” · “Rafi-র কী খবর?” · “how is Rafi doing?” (`classes`)
- **Add**: step 3b. A new student is written by hand today: Tuition → New. “notun student Tuba, beton 3000” opens it.
- **Change**: step 3b. The fee, the name and how many classes make a fee are changed by hand today, in the student's form. “Rafi r beton 4500 koro” opens it.
- **Delete**: step 3b. Stop teaching is a button in the student's form today. “Rafi ke ar porabo na” opens it.
- **Explain**: “tuition er page kothay?” · “টিউশন কীভাবে কাজ করে?” · “how does Tuition work?” (`app_help`)

### Tuition fees

- **Ask**: “tuition er beton ke ke ekhono dey nai?” · “টিউশনের বেতন কে কে এখনো দেয়নি?” · “who hasn't paid the tuition fee yet?” (`classes`)
- **Add**: “Rafi beton 3000 dilo aj” · “Rafi আজ বেতন ৩০০০ দিল” · “Rafi paid the 3000 tuition fee today” (`add_earning`)
- **Change**: “Tania r beton 2500 na, 2600 hobe” · “Tania-র বেতন ২৫০০ না, ২৬০০ হবে” · “Tania's fee was 2600, not 2500” (`edit_entry`)
- **Change**: step 3b. No fee this month is a button on the student's page today. “Rafi r ei mash er beton lagbe na” opens it.
- **Delete**: “Tania r beton er entry ta delete koro” · “Tania-র বেতনের এন্ট্রিটা মুছে দাও” · “delete Tania's fee” (`delete_entry`)
- **Explain**: “tuition er beton kivabe likhbo?” · “টিউশনের বেতন কীভাবে লিখব?” · “how do I write a tuition fee?” (`app_help`)

### Classes given

- **Ask**: “Rafi r koyta class hoise?” · “Rafi-র কয়টা ক্লাস হয়েছে?” · “how many classes has Rafi had?” (`classes`)
- **Add**: “Rafi ke ajke poraisi” · “Rafi-কে আজকে পড়াইছি” · “I taught Rafi today” (`class_taken`)
- **Change**: “Rafi r 13 tarikh er class ta hoy nai, remove koro” · “Rafi-র ১৩ তারিখের ক্লাসটা হয়নি, বাদ দাও” · “Rafi's class on 13 Dec didn't happen, remove it” (`class_off`)
- **Delete**: “goto porshu Rafi r class hoy nai, bad dao” · “গত পরশু Rafi-র ক্লাস হয়নি, বাদ দাও” · “Rafi had no class the day before yesterday, take it off” (`class_off`)
- **Explain**: “tuition er class kivabe gone?” · “টিউশনের ক্লাস কীভাবে গোনে?” · “how are tuition classes counted?” (`app_help`)

### Class days and times

- **Ask**: “kal kar kar class ache?” · “কাল কার কার ক্লাস আছে?” · “who do I teach tomorrow?” (`classes`)
- **Add**: “Tania ke proti shukrobar bikal 5 tay porai, dedh ghonta” · “Tania-কে প্রতি শুক্রবার বিকাল ৫টায় পড়াই, দেড় ঘণ্টা” · “I teach Tania every Friday at 5 pm for 90 minutes” (`set_class_time`)
- **Change**: “kal Rafi r class 7 tay” · “কাল Rafi-র ক্লাস ৭টায়” · “Rafi's class tomorrow is at 7 pm” (`set_class_time`)
- **Change**: “kal Rafi ar Tania ke porabo 4 ta theke rat 9 tar moddhe, time ta thik koro” · “কাল Rafi আর Tania-কে পড়াব ৪টা থেকে রাত ৯টার মধ্যে, সময় ঠিক করো” · “I teach Rafi and Tania tomorrow from 4 pm to 9 pm, arrange the times” (`plan_day`)
- **Delete**: “porshu Rafi ke porabo na, class cancel” · “পরশু Rafi-কে পড়াবো না, ক্লাস ক্যান্সেল” · “cancel Rafi's class on Thursday” (`class_off`)
- **Delete**: by hand. Not asked for yet. A weekly day is taken away by hand, in Tuition → Schedule. “Rafi r shombar er class ta ekebare bad dao” opens it.
- **Explain**: “tuition er class routine kothay?” · “টিউশনের রুটিন কোথায়?” · “where is the class routine?” (`app_help`)

### Homes and the way

- **Ask**: “Rafi r basay jete ekhn kotokkhon lagbe?” · “Rafi-র বাসায় যেতে এখন কতক্ষণ লাগবে?” · “how long does it take to get to Rafi's home now?” (`classes`)
- **Ask**: step 3b. Where a student lives, and the list of all the homes. “sob student er basar address dao” opens it.
- **Add**: “Rafi theke Tania r basa 20 minute” · “Rafi থেকে Tania-র বাসা ২০ মিনিট” · “Tania's home is 20 minutes from Rafi's” (`set_travel`)
- **Change**: “Rafi r basa Mirpur 10 e” · “Rafi-র বাসা Mirpur 10” · “Rafi lives in Mirpur 10” (`set_travel`)
- **Delete**: by hand. Not asked for yet. Today it's done by hand: empty the field in Tuition → Schedule → Homes and the way. “Rafi r basar thikana muche dao” opens it.
- **Explain**: “Google map e rasta kivabe dekhbo?” · “ম্যাপে রাস্তা কীভাবে দেখব?” · “how does the map show the traffic?” (`app_help`)

### Office claims

- **Ask**: step 3c. A claim shows among the loans today. What's still to come, and how long the oldest waits, isn't answered yet. “office theke koto pabo?” opens it.
- **Add**: step 3c. Written by hand today: Office claims → New. “office claim lunch 300” opens it.
- **Change**: step 3c. Received and my own cost are buttons on the claim today. “claim er taka ta office ar dibe na, amar nijer khoroch” opens it.
- **Delete**: “Taxi r office claim ta delete koro” · “Taxi-র অফিস ক্লেইমটা মুছে দাও” · “delete the Taxi office claim” (`delete_entry`)
- **Explain**: “office claim kivabe kore?” · “অফিস ক্লেইম কীভাবে করে?” · “how do office claims work?” (`app_help`)

### Sales

- **Ask**: “ei mashe online business e lav koto?” · “এই মাসে অনলাইন ব্যবসায় লাভ কত?” · “what is my business profit this month?” (`look_up`)
- **Ask**: step 3a. Only Agent mode answers it today; the ordinary path doesn't. “aj koto bikri holo?” opens it.
- **Add**: step 3a. A new sale is written by hand today. “1500 takay saree bikri korlam” opens it.
- **Change**: step 3a. Delivered, came back and courier paid are buttons on the sale today. “Kurti ta ferot ashse” opens it.
- **Delete**: by hand. Not in step 3a. A sale is deleted by hand, from its page. “Kurti r sale ta delete koro” opens it.
- **Explain**: “online business e sale kivabe likhbo?” · “অনলাইন ব্যবসা কীভাবে কাজ করে?” · “how does Online business work?” (`app_help`)

### Business costs

- **Ask**: “ei mashe ads e koto gelo?” · “এই মাসে বিজ্ঞাপনে কত গেল?” · “what did my business spend on ads this month?” (`look_up`)
- **Ask**: step 3a. Only Agent mode answers it today; the ordinary path doesn't. “business e koto khoroch holo?” opens it.
- **Add**: step 3a. Written by hand today. “boosting e 500 khoroch” opens it.
- **Change**: by hand. Not in step 3a. A cost is changed by hand, from its page. “boosting er khoroch ta bhul, 600 hobe” opens it.
- **Delete**: by hand. Not in step 3a. A cost is deleted by hand, from its page. “boosting er khoroch ta delete koro” opens it.
- **Explain**: “business er khoroch kothay likhbo?” · “ব্যবসার খরচ কোথায় লিখব?” · “where do I write a business cost?” (`app_help`)

### Business partners

- **Ask**: by hand. Not in step 3a. Who gets how much is on the Partners page. “partner der moddhe ke koto pabe?” opens it.
- **Add**: by hand. Not in step 3a. The partners and their percents are written by hand. “business partner Mitu add koro” opens it.
- **Change**: by hand. Not in step 3a. Changed by hand on the Partners page. “business partner Mitu 40 percent koro” opens it.
- **Delete**: by hand. Not in step 3a. Done by hand on the Partners page. “business partner Mitu ke bad dao” opens it.
- **Explain**: “business partner er vag kivabe hoy?” · “ব্যবসার পার্টনারের ভাগ কীভাবে হয়?” · “how do business partners share the profit?” (`app_help`)

### Live rooms

- **Ask**: step 3d. The room is known, but what's in it isn't answered yet: MoTa will look it up on the phone, and none of it goes to the AI. “BBQ Night e ke koto dibe?” opens it.
- **Add**: no. A room gives other people a way in, so it's started and its link is shared only by your own tap.
- **Change**: no. Who may join, who leaves and closing the room decide what other people can see, so they're changed only in the room, by its owner.
- **Delete**: no. Closing or leaving a room can't be undone for the others, so it's done only in the room.
- **Explain**: “live room kivabe khule?” · “লাইভ রুম কীভাবে খোলে?” · “how do I open a live room?” (`app_help`)

### Costs in a room

- **Ask**: step 3d. Only what you can see in the room yourself, looked up on the phone. “BBQ Night e koto khoroch holo?” opens it.
- **Add**: step 3d. A cost of your own, with the room's approval rules. “BBQ Night e 800 takar coal kinlam” opens it.
- **Change**: by hand. Not asked for yet: step 3d is answering and adding a cost. Everyone in the room sees the change, so it's made in the room, and it may need approval again. “BBQ Night er coal er dam bhul likhsi” opens it.
- **Delete**: by hand. Not asked for yet: step 3d is answering and adding a cost. Everyone in the room sees the change, so it's made in the room. “BBQ Night er coal er khoroch ta delete koro” opens it.
- **Explain**: “live room e cost kivabe add korbo?” · “লাইভ রুমে খরচ কীভাবে যোগ করব?” · “how do I add a cost in a live room?” (`app_help`)

### Live mess

- **Ask**: step 3d. Only what you can see in the room yourself, looked up on the phone. “Flat 5B te ke koto dibe?” opens it.
- **Add**: step 3d. A cost of your own, with the mess's approval rules. “Flat 5B te bazar 650 dilam” opens it.
- **Add**: by hand. Not in step 3d: your own meals and a payment are written in the mess. “Flat 5B te aj amar 2 ta meal” opens it.
- **Change**: by hand. Not asked for yet: step 3d is answering and adding a cost. Everyone in the room sees the change, so it's made in the mess. After the cut-off time the manager has to allow it. “Flat 5B te amar kal er meal ta change koro” opens it.
- **Delete**: by hand. Not asked for yet: step 3d is answering and adding a cost. Everyone in the room sees the change, so it's made in the mess. “Flat 5B te amar meal off” opens it.
- **Explain**: “live mess kivabe kaj kore?” · “লাইভ মেস কীভাবে কাজ করে?” · “how does Live mess work?” (`app_help`)

### Work rooms

- **Ask**: step 3d. Only what you can see in the job yourself, looked up on the phone. “work room e koto khoroch holo?” opens it.
- **Add**: step 3d. A cost of your own, with the boss's approval. Its photo is added by hand. “work room e cement 1200 kinlam” opens it.
- **Change**: no. Approving, declining and the advance are the boss's decisions about other people's money, so they're made only in the room.
- **Delete**: no. A job's costs are its record for everyone in it, so they're taken back only in the room.
- **Explain**: “work room kivabe kaj kore?” · “ওয়ার্ক রুম কীভাবে কাজ করে?” · “how do work rooms work?” (`app_help`)

### Tasks in a room

- **Ask**: by hand. Not in step 3d. They're in Tasks and in the room. “BBQ Night e ki ki kaj baki?” opens it.
- **Add**: by hand. Not in step 3d. Everyone in the room gets it, so it's written there. “work room e ekta task dao: ceiling paint” opens it.
- **Change**: by hand. Not in step 3d. Done in Tasks or in the room. “work room er task ta done” opens it.
- **Delete**: by hand. Not in step 3d. Done in the room. “work room er task ta delete koro” opens it.
- **Explain**: “room er task kivabe kaj kore?” · “রুমের টাস্ক কীভাবে কাজ করে?” · “how do tasks in a room work?” (`app_help`)

### Agent & voice

- **Ask**: “tumi ki ki paro?” · “তুমি কী কী পারো?” · “what can you do?” (`help`)
- **Add**: no. There's nothing to save here: this is the agent itself.
- **Change**: no. Which AI answers and its key decide where your words go, so they're changed only by hand, in Agent settings.
- **Delete**: no. There's nothing saved here to delete. The chat is cleared with the button at the top of the Agent page.
- **Explain**: “agent ke diye ki ki korano jay?” · “এজেন্ট কীভাবে কাজ করে?” · “how does the agent work?” (`app_help`)

### Agent mode

- **Ask**: “ei mashe eto khoroch keno holo, ar Rahim ki taka ferot dise?” · “এই মাসে এত খরচ কেন হলো, আর রহিম কি টাকা ফেরত দিয়েছে?” · “why did so much go this month, and did Rahim pay me back?” (`look_up`)
- **Add**: “goto masher soman basa bhara aj dilam” · “গত মাসের সমান বাসা ভাড়া আজ দিলাম” · “paid the rent today, same as last month” (`look_up`)
- **Change**: “lunch ta 200 koro ar Uber ta delete koro” · “লাঞ্চটা ২০০ করো আর উবারটা ডিলিট করো” · “make the lunch 200 and delete the Uber” (`look_up`)
- **Change**: no. Turning it on sends your entries to Google, so only your own tap does it. The answer has the button.
- **Delete**: “Uber ta delete koro ar lunch ta 200 koro” · “উবারটা ডিলিট করো আর লাঞ্চটা ২০০ করো” · “delete the Uber and make the lunch 200” (`look_up`)
- **Explain**: “Agent mode off korbo kivabe?” · “এজেন্ট মোড বন্ধ করব কীভাবে?” · “how do I turn off Agent mode?” (`app_help`)

### What the agent remembers

- **Ask**: “ki ki mone rekhecho?” · “কী কী মনে রেখেছ?” · “what do you remember?” (`memory`)
- **Add**: “mone rekho mama mane cha 20 taka” · “মনে রেখো মামা মানে চা ২০ টাকা” · “remember that mama means tea 20 taka” (`memory`)
- **Change**: “mone rekho mama mane cha 30 taka” · “মনে রেখো মামা মানে চা ৩০ টাকা” · “remember that mama means tea 30 taka” (`memory`)
- **Delete**: “mama bhule jao” · “মামা ভুলে যাও” · “forget mama” (`memory`)
- **Explain**: “agent er memory kivabe kaj kore?” · “এজেন্ট কী মনে রাখে?” · “what does the agent's memory keep?” (`app_help`)

### Nightly summary

- **Ask**: “nightly summary kokhon ashe?” · “রাতের সামারি কখন আসে?” · “when does the nightly summary come?” (`app_help`)
- **Add**: “nightly summary chalu koro” · “রাতের সামারি চালু করো” · “turn on the nightly summary” (`set_summary`)
- **Change**: “rat 9 tay summary dio” · “রাত ৯টায় সামারি দিও” · “send the summary at 9 pm” (`set_summary`)
- **Delete**: “summary bondho koro” · “সামারি বন্ধ করো” · “stop the nightly summary” (`set_summary`)
- **Explain**: “nightly notification kivabe kaj kore?” · “রাতের নোটিফিকেশন কীভাবে কাজ করে?” · “how does the nightly notification work?” (`app_help`)

### Receipt photos

- **Ask**: no. A photo is never sent to the AI, and the agent can't read one.
- **Add**: no. A photo is taken or picked with your own hands, on the claim or the cost.
- **Change**: no. A photo is changed where it is, on the claim or the cost.
- **Delete**: no. It goes with its claim or cost, or by hand there.
- **Explain**: “office claim er receipt er chhobi kothay thake?” · “অফিস ক্লেইমের রসিদের ছবি কোথায় থাকে?” · “where does a claim's receipt photo stay?” (`app_help`)

### Settings

- **Ask**: “settings khulo” · “সেটিংস খোলো” · “open settings” (`open_page`)
- **Add**: no. There's nothing to add: every setting is there already.
- **Change**: no. Theme, language, app lock and which features are on change how the app behaves, so they change only by your own tap. The answer opens the right page.
- **Delete**: no. A setting can't be deleted, only turned off, by your own tap.
- **Explain**: “settings kothay?” · “সেটিংস কোথায়?” · “where is settings?” (`app_help`)

### The app's settings for everyone

- **Ask**: no. Only the owner of MoTa sees them, on the Admin page.
- **Add**: no. It changes the app for everyone, so it's only on the Admin page.
- **Change**: no. It changes the app for everyone, so it's only on the Admin page.
- **Delete**: no. It changes the app for everyone, so it's only on the Admin page.
- **Explain**: no. The guide leaves the Admin page out for everyone but the owner.
