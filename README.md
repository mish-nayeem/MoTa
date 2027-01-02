# MoTa

A personal money management app. Single file, no build step.

**Live:** https://mish-nayeem.github.io/MoTa/

## Features
MoTa starts simple. **Earning, Expense, Loan, Projects and Split bill**, plus History and Backup, are always there. Everything else is an add-on, so someone without a bank account or a credit card never sees them:
- **Turn on what you use** in More → Settings → **Choose features**, or tap a tile under **Add to MoTa** (it turns on and opens). The add-ons are:
  - Cash, Mobile banking, Bank, Credit card, Savings & FDR: each one separately, so you only see the ones you have.
  - EMI, Mess & meals, Live rooms, Live mess, Work rooms, Tuition, Office claims, Online business, the Agent & voice and Agent mode. The agent is on to begin with. Live mess, Work rooms and Agent mode turn on what they need, and say so.
- **A small i on every feature** tells how it works and how to manage it: beside the name of each page (Loans, Accounts, Projects, Full history…), each form (New expense, Savings goal, Transfer, App lock…), each part of Home (the dial, the day scale, budgets, goals…), and each row of Choose features and *Add to MoTa*, before or after you turn it on. Tap outside, or Back, and the text goes back into the i; the page or form under it stays as it was. The text is in [`lib/info.js`](lib/info.js), loaded the first time you tap one.
- **About the app** (More) shows how everything fits together. *Flow chart* is one big coloured map: how an entry is written, which account it moves, and what it does to **Left this month** and **Net worth**, with your own two totals on it. Tap anything and only its connections stay lit; the buttons on top show just what changes Left, what changes Net worth, or what is kept apart. *Every feature* has each one in detail with a small chart of its own, one group at a time, and a search. *Which one?* settles the ones people mix up, like a savings goal and a savings account. The list of features and connections is in [`lib/about.js`](lib/about.js), and `tests/about.test.js` checks what it says about the two totals against the code that counts them; the page is in [`lib/about-ui.js`](lib/about-ui.js), loaded when you open it.
- **When an add-on is on**, it appears everywhere it belongs: More, the Home *Accounts* cards with net worth, *Received in / Paid from* on forms, *Cash out* or *Pay card bill*, and *By meals* on a project.
- **An add-on with saved entries stays on**, so nothing you saved is ever hidden. For example, a bKash account keeps Mobile banking on; delete the account to turn it off.
- **A credit card brings EMI with it.**
- **Student**, **Job** and **Business** at the top of Choose features tick what people like you usually use (Job: Bank, Credit card with EMI, Office claims; Business: Mobile banking, Online business). Change anything, then **Save**; nothing is turned on before that, and *Cancel* puts it back.
- **The choice is remembered on that device**, like the theme. On another device, add-ons with saved entries are on by themselves.
- **New users see an *Add what you use* link on Home** until they open Choose features once.

- **Home** – what's left this month on a metal dial, what each day cost, loans, accounts, plans and recent entries. **The theme switch** is three small dials beside the greeting: Olive, Plum and Orange. (It's also in More.) **+** in the middle of the bar at the bottom adds an entry. Tap the month at the top to jump to any month.
  - **The dial**: outside, a mark for every day of the month, longer the more that day cost, and a hand on today; inside, an arc for how much of the earning is spent. While the arc is behind the hand, you're spending slower than the month goes. It turns warm once you spend more than you earned. Under it, for this month: *Spent so far* and *A day, until Thu* (what's left for each day to the month's end; with nothing left, how many days there are to go); for an earlier month, what a day cost on average.
  - **Turn the dial**: put a finger on its rim and go round, or tap a mark. The hand goes to that day, the middle says what it cost, and the day scale follows. Let go and the hand goes back to today; the day you picked stays open on the scale.
  - **Night glow**: after sunset the metal goes dark and the marks glow green, like a watch. The sunset is worked out from the date and the phone's time zone; nothing is asked or sent. It's chosen for everyone on the [Admin page](#admin-what-everyone-gets): *After sunset*, *Always* or *Off*.
  - **The day scale**: a metal ruler with the month's days and a bar for what each one cost. Swipe it, or tap a date: that day's spending shows above it, and below it what was spent, earned and lent or paid back, with the entries. A day with nothing written says so, with **+ Expense** beside it. A day far above the others (rent, say) has its bar cut, so the rest can still be read.
  - **PDF** beside the day makes a one-page statement of that day (longer days go on to more pages): the totals, every expense, earning, loan and repayment, transfers, shared costs, and where the day sits in the month. Save it or share it. It's made on the phone in the theme's metal, the text can be searched and copied (Bangla is in the picture only), and nothing is sent anywhere. A day in Money's chart has it too, and so does the agent: *"12 tarikh er PDF dao"*.
  - **Accounts** (once you add one) are engraved metal cards, each with its own mark (a leaf for savings, a phone for mobile banking), and each in a metal of its own (sapphire, emerald, wine, rose, gold and others), so two banks never look the same until there are more than twelve accounts. A new account doesn't change the colour of an old one. Tap a card to open it. *Net worth* above them opens all accounts.
  - *Earned* and *Spent* are two lines with the last six months; tap one to open Earning or Expense. *Owed to you* and *You owe* share one bar.
- **Favourites** – tap the heart in an earning or expense form to keep it (say *Rickshaw ৳40*) as a chip on Home. One tap opens it filled in with today's date; tap the heart again to remove it. Favourites stay on that device.
- **Money** (bottom bar) – Earning and Expense in one tab, as two big buttons at the top: the open one is filled, tap the other to switch. Under them, *Spent in December* (or *Earned*) is the month's total, and the Micro and Macro buttons show their own. The tab remembers which one you had open. Below the total: a bar for each day (tap one for its entries), then each kind of spending with a fine line, longest first, and what's left of its budget; tap one for its entries.
  - **The list reads like a bank statement**: the day on the left, its entries on the right, and the day's total when there's more than one. Tap an entry and it opens where it is, with *Edit*, *Repeat* (the same again, today) and *Delete*.
- **Earning** – date, amount, description, person/company
- **Expense** – Micro (type `20+300+40`, total is calculated) and Macro (rent, bills). **Kind of spending** (Food, Groceries, Transport, Bills…) is a row of chips: tap one, or leave it and MoTa reads it from the description (*Looks like Food*). Budgets count by it.
  - **Your own kinds**: tap *Other* and write any word (*Pets*, *Barir kaj*). It gets its own line in Money and is a button of its own the next time, in this form and in the budget form. One nobody uses any more goes away by itself. The agent knows them too: "cat food 850, kind Pets", or later just "Pets e koto gelo?".
- **Budgets** (More → Budgets, or *Set a budget* on Home) – a monthly limit for a kind of spending or for all of it, like *Food ৳5,000*. *Other* lets you write your own, like *Car servicing*: it counts the expenses you mark with it and those with that word in their description. A kind can have one budget.
  - **On Home**, *Budgets this month* shows each one with what's spent, what's left and a bar: it turns amber with *Almost at your limit* from 80% and red with *Over the limit* past it. Tap one to change the amount or delete it (with *Undo*). The agent sets them too ("Food e mash e 5000 budget").
  - **A heads-up**: when you save an expense for this month that takes a budget past 80% (*Food budget: 84% used, ৳800 left*) or past its limit (*Food budget is used up: over by ৳120*), a message follows the *Added*. Accounts kept apart from the main total don't count.
- **Savings goals** (More → Goals, or *Save for something* on Home) – what you're saving for, how much, and by when (optional).
  - **Put aside** money one amount at a time, with its date, like loan repayments. The form shows a bar, what's saved and left and, with a date, how much a month it takes to reach it (rounded up to whole taka).
  - **On Home**, *Savings goals* shows a jar for each goal, drawn with a line, as full of coins as you are far along, with a bar, the share saved and the monthly amount. Put money aside and coins drop into the jar. Reaching one fills it and shows *Reached* (with confetti).
  - A goal only keeps count. It doesn't move money between your accounts or change Left this month.
- **Heads-ups right after a save** (worked out on the phone, from your own entries):
  - **Written twice?** An expense or earning with the same day, amount and words as one already saved says *Entered twice? “Cha” ৳20 was already added today.*, with **Delete this one** for 9 seconds.
  - **A day far above usual**: when a kind of spending (Food, Shopping…) passes 3 times a usual day of it and at least ৳300 more, you get *Food today: ৳950, about 3 times a usual Food day (৳300).* “Usual” is the middle of the days you spent on it in the 90 days before, and needs at least 8 of them. Rent, bills, health, education and fees are left out: they're big by nature.
  - A budget heads-up, if there is one, comes first. The agent says the same after it saves (*Heads-up: …*), except for a copy you asked for (“singara ta abar dao”), whose preview already says it's on the same day.
- **Before the month runs out** – from the 5th, Home shows *Money may run out on the 26th* when this month's pace (daily spending, monthly repeats still to come) uses up what's left before the month ends. It says how much a day keeps you to the end, with a bar from the 1st to the month's end: today, the days money lasts and the days after. With the agent on, *Where the month is heading ›* asks it for the full forecast. With the nightly summary on, the phone also gets this once, between the 12th and the 25th (see below).
- **Spending calendar** (Money → Expense, the small squares beside *By day*; MoTa remembers which one you had) – the month as a small calendar, Saturday first. Each day is shaded by what was spent (micro and macro in the main total): four steps from light to dark, by the month's own quarters, with *most on 2 Dec, ৳12,300* and a legend. Tap a day for its entries (tap one to edit it), what was spent and earned, and *+ Add an expense on this day*.
- **MoTa Wrapped** (More → Wrapped; on Home from a month's 25th to the 7th after, and for the year from 15 December to 15 January) – a month or a year as a story, like Spotify Wrapped:
  - **Pages**: what came in and went out and the share you kept, against the same days of the month (or year) before; the kind of spending you chose most (rent and bills left out); the little thing you bought most often (*297 cups of tea 🍵*, rickshaw rides, biriyani, deliveries, bazar trips…); the biggest single spend and what added up most; the day of the week that costs most; days with nothing spent; for a year, the best saving month (only whole months) and what you put aside for goals.
  - **Moving through it**: each page fills its bar at the top in about 5 seconds and goes on; tap the right side for the next, the left for the last, hold to pause; the arrow keys and Escape work too, and Back closes it. Numbers count up and pages rise in; with *Reduce motion* on, nothing moves and pages wait for a tap.
  - **Amounts** at the top hides every amount (only percentages and counts stay), on screen and in the picture, and is remembered.
  - **Share** on the last page makes a 1080 × 1350 picture of it and opens the phone's share sheet; where the browser can't share files, it saves the picture. *Save picture* always saves it.
  - It's worked out on the phone; nothing is sent anywhere. Once opened (or hidden with ✕), Home stops offering it; More always has it.
- **Loan** – one page with *You will get* and *You will pay*, each with its total and the people under it: who, how much is left, the approx. return date or how late it is. Open a loan to see what has been paid back: remove a wrong repayment or add one (*Returned in full* ticks itself when repayments reach the amount). Once a loan is returned, *Open / Returned / All* at the top choose which ones to see
  - **Paid back in parts**: each person is a small dial, and its arc is the part that's back (*৳2,800 of ৳7,000 back*). The loan form shows a bar with the same above its repayments.
  - **A coin when it's all back**: a loan returned in full is struck as a metal coin, with the amount, the name and the day: gold-toned metal of the theme for money that came back to you, steel for money you paid back. *Returned* (at the top) keeps them all. Tap one to open its loan; *Share* makes a picture of it on the phone.
  - **Send a reminder** shows under a loan you gave once it's due: a polite message with the amount and date, written on the phone. Change it, then send or copy it. Nothing is sent by itself.
  - **Count loans in Left** (a switch at the bottom of the Loan page, off by default, saved on this device): when it's on, *Left this month* on Home adds a loan you take and money paid back to you, and takes away a loan you give and money you pay back, each in the month of its date. A line under the balance shows what came in and went out through loans. Earned and Spent stay the same, and the agent's answers about what's left (month report, where the month is heading, "what counts") follow the switch. A loan ticked *Returned in full* with no repayment written down has no date for the money coming back, so add the repayment if you want it counted.
- **Project** – shared costs for a shoot, trip or event. The Project tab has a short *How projects work* guide. In short:
  1. **Create a project**: name, date and the people sharing the cost (`Nayeem, Noman, Jinan` = equal split; `Nayeem 10, Noman 25, Jinan` = 10%, 25% and the rest). The form previews the split as you type.
  2. **Add every cost**: category, what it was, amount (sums like `500+370` work) and who paid. Tap a category or a person to fill it in. Paid in parts? Tap each person and write their part, like `Noman 500, Nayeem 300` (a name without an amount takes the rest); the hint under it adds them up. Someone outside the split who paid gets all of it back.
  3. **Settle up**: the project shows the fewest payments that make everyone even ("Jinan pays Nayeem ৳1,970"), plus each person's share, what they paid and what they get back or owe.
     - **The dial** is about you, if one of the people has the name on your account: *You owe Jisan ৳306.67*, or *Joy owes you ৳1,000*. Its sixty marks are your share, the lit ones what you've paid of it, and the gold ones what you paid on top. If nobody has your name, it shows the total and how much is left to settle.
     - **Everyone** has a groove each, all on one scale, with a notch at that person's share: white is paid, gold is paid on top, and the hatched part is still missing.
     - **Settle up** has your own payments on the big cards and other people's on the slim ones. **Mark paid** stamps the card.
     - **The bill** is the receipt: every cost with who paid, the total and each person's share. Tap a line to change it. With more than 12 costs, the newest 12 show first and **Show all** opens the rest.
  4. **Add income** (optional, at the end of the page): link an earning to the project (from the project, or the *Project* box on the earning form) to see the profit after costs.
  Project costs are kept out of your monthly *Spent*. The list has what you get and what you owe in all; each project that isn't settled has a metal card with your part, and settled ones are plain lines below.
- **Split bill** (the shortcuts at the top of More, always on) – projects work like Splitwise for a trip with friends or a bachelor mess:
  - **Mark paid** under *Settle up* records that payment; the list then shows only what's still owed, and **Undo** takes it back. **Part payment** at the end of the page saves part of a payment, like ৳500 of ৳1,200. Tap a payment to change or delete it
- **Live rooms** (add-on, off until you turn it on; needs Google sign-in) – one bill that everyone adds to from their own phone. A bill you keep by yourself works as before; nothing changes unless you turn this on.
  1. **Invite friends** on any project copies it into a *room* with all its costs and payments, and shows a 6-letter code and a link (copy or share). Your old project stays as a copy to read. In the Projects list a room has a small *Live* mark.
  2. **Joining:** a friend opens the link, or types the code in More → **Join a room**, signs in with Google and asks to join. You see *Sabbir wants to join* and tap **Allow** or **Decline**. If Sabbir was already in the bill as a name, pick it and its costs become theirs. Nobody gets in with a code alone. A code works for 7 days, and *Make a new code* stops the old one.
  3. **Costs:** everyone in the room can add one, also for someone without MoTa (they stay in the room as a name). Each cost says who added it, and only that person or the room's owner can change or delete it. **For whom** shares a cost between only some of the people. Without internet a cost says *Waiting to send* and goes by itself later.
  4. **Settle up:** the one who pays taps **I paid**, the one who gets it taps **Got it**, and only then is it settled. With someone who is there by name only, the other one confirms alone.
  5. **People, Summary, Changes:** the owner adds and removes people and links a name to someone who joined. Summary is a text for WhatsApp. Changes lists everything anyone did, and nobody can edit it.
  6. **Leaving and closing:** a member can leave; their costs stay. The owner can **close** the room (read-only for everyone, for good) or **make it my own bill** again, with every cost in it. When a room closes, MoTa asks once whether to add your share to your own expenses.

  Your own earnings, expenses, loans and accounts are never in a room, and the agent can't see or change rooms. There is no phone notification for a request yet: you see it when MoTa is open.
- **Approval in a room** – in a live mess and a work room a new cost says *Waiting* and isn't in any total until someone approves it. The owner picks who in **Edit**: nobody, any one other member, or the owner. An ordinary live room starts with *nobody*.
  1. A change keeps the old amount until it's approved, and both are shown (850 → 950). A delete works the same way. Nobody approves their own cost or change; the database's rules check that too.
  2. The one who approves can also **Refuse** with a reason or **Ask** a question on that cost. The writer sees it, changes the cost and sends it again.
  3. While the owner is the only one with MoTa, costs count at once. Once a second person joins, new costs need an OK, and the room says so. The number waiting for you is on the room and in the list.
  4. **Photos:** a receipt can go with a cost. It's made small on the phone first (about 150 KB), without the place and time the camera wrote into it, and opens only when someone taps it.
- **Live mess** (add-on; needs Mess and Live rooms) – **Invite the mess** on a mess month makes it a room for everyone in it:
  1. Everyone sees the meal rate, their own meals and their own bill, and adds bazar and bills.
  2. Each person counts their own meals until the time the owner picked (10 PM to start with). After that a change waits for someone else's OK. Anyone can count for people who are there by name only.
  3. **Start next month** closes the room and opens a new one with everyone in it. Fixed bills can be copied, and what's still owed goes along.
  4. A mess that one person keeps on one phone works as before.
- **Work rooms** (add-on; needs Live rooms) – for a boss and workers on a shoot, a tour or any job:
  1. **New job**: the boss writes a name and the advance for the team, and invites the workers. **Give advance** adds more, to the team or to one person (it counts after that person's *Got it*).
  2. Workers write what they spend: bus, food, tickets or anything else, paid from the team's money or their own. The boss can make a photo required for every cost, and approves them.
  3. Everyone sees the advance, what's approved, what waits, and the cash left or owed. The boss can choose that workers don't see each other's costs; then the database doesn't give them out either.
  4. **Job PDF** has the totals, each person, every approved cost and its photo.
- **Tuition** (add-on; More → *Tuition*) – for students who teach. Add each student with the monthly fee, the day you started and how many classes you teach a month:
  1. **One tap for a class**, on the page, on the month's calendar or on Home's Tuition card. A second tap takes it off.
  2. **Classes a month** (8, 12, 16, 20 or your own number): the days don't have to be fixed. Tap each day you teach; the count goes on over the month's end until they're all done. Then the student's card says **Collect payment**, Home shows it too, and the count starts again. A fee that comes early waits for its count.
  3. **Classes PDF** has every date that was taught, in order and on a calendar, with the fee and what's left to pay. **Share** sends it on WhatsApp or anywhere else. It's made on the phone.
  4. Without a number the fee is due every month, as before, and *Class days* can be set if they're fixed. Someone you already teach can be changed under *Edit*: you pick the day the count starts, and the months before it stay as they were.
  5. **Got it** on the fee opens an earning that's already filled in; choose the account and save. It's an ordinary earning, so nothing is counted twice, and deleting it makes the month unpaid again. A part of the fee works too.
  6. A month before this one that isn't paid shows as late, with **Send a reminder**: a polite message to change, copy or share. MoTa sends nothing by itself.
  7. A new fee counts from this month; earlier months keep the old one. **No fee this month** is for a break, and *Not teaching now* (under Edit) ends the fees but keeps what's still owed.
- **Office claims** (add-on; More → *Office claims*) – for what you pay for the office and get back:
  1. On an expense, tick **Office will pay back** and add a photo of the receipt. It leaves the account you paid from, but it isn't counted as your spending, in your budgets or in the calendar. An expense you already wrote can be turned into a claim the same way.
  2. The page and Home show what's still to come and how long the oldest one waits. **Send the list** writes the claims and the total as a message to copy or share.
  3. **Received**: tick what was paid, pick the account, and all of it is marked at once. For one claim you can write a smaller amount; the rest keeps waiting.
  4. *They won't pay* makes a claim, or what's left of it, your own spending, with **Undo**.
  - A claim is saved as money you lent, so the Loan page, net worth and account balances already count it right; the Loan page shows all claims as one row.
  - Photos need Google sign-in. They're made small on the phone (about 150 KB, without the place), only you can open them, and they aren't in backup files.
- **Online business** (add-on; More → *Online business*) – for people who sell on Facebook or Instagram:
  1. **New sale**: what the customer pays, the buying cost and the delivery cost; the profit shows while you type. Things you sold before are one tap at the top.
  2. The page shows **today's real profit** (or a month's): sales less buying cost, delivery, ads, packing and other costs (*Other* on a cost takes your own words, like *Shop rent*, and offers them again next time). A parcel that came back earns nothing and costs its delivery.
  3. **Courier money**: a parcel is *On the way* until you tap **Delivered** or *It came back*. Then the page says what each courier owes you and how many days late it is (3 days after delivery, or what you set for that courier). When it pays, tick the parcels; if it sent less, the difference is saved as its charge.
  4. **Customers who owe**, with the same kind of reminder as a loan.
  5. **Business money** is kept apart from yours: no sale or business cost is in your earnings, spending, net worth, history or statement. **Owner took** makes one earning of yours, and **Put money in** one expense of yours; that's the only way money moves between the two. *Goods bought* comes out of the business's money but not out of the profit, because each sale has its own buying cost.
  6. **Partners**, for a business run by two or more (up to 20): **Add partners**, each with a percent (leave one empty and it takes the rest). When you add a cost, tap who paid it: *Business money*, one partner, or several with a part each. Then the page says who gives whom how much, like *Nayeem gives Rafi ৳2,000*: each partner's percent of everything partners paid, against what they paid themselves, with the fewest payments (the same engine as Split bill). **Given** saves a payment, all of it or a part; tap a partner for the whole sum and what they paid for.
     - A cost a partner paid comes out of the profit like any other, but not out of *Business money*, because it wasn't the business's money. Costs without a partner are as they always were.
     - New percentages count for the earlier costs too. Giving a partner another name changes it in the saved costs and payments. *Owner took* and *Put money in* aren't part of the split.
  - There's no stock, invoice or tax in it. Sales are in the backup file, not in the CSV or PDF of your own ledger.
- **Mess** (add-on; More → *Mess and meals*) – a meal manager for a mess or shared flat, one entry per month:
  1. **Start a mess**: its name and everyone living there. Meals start at 0.
  2. **Count meals every day**: on the month's page, tap **+ / −** next to each person for today, or pick another day to fill in one you missed. A guest's meal counts for whoever brought them. Each person's month total adds up by itself. **Meal chart** shows every day in a table.
  3. **Add bazar and bills**:
     - Bazar is shared by meals. The **meal rate** is bazar ÷ all meals.
     - **Rent, Bua, Wi-Fi, Electricity, Gas and Water** are shared **equally**. Picking one of these categories sets *Equally* for you.
  4. **Deposits**: money each person gives the manager. The form starts with whoever has paid the most as the receiver.
  5. **End of the month**:
     - **Share summary** gives a text with the meal rate, the bills, each person's meals, cost and what they put in, and who pays whom. You can paste it into the mess WhatsApp or Messenger group.
     - **Mark paid** as people settle.
     - **Start next month** creates the next month in one go: the same people with meals at 0, the fixed bills copied, and anything still owed carried over. The old month then shows as settled.

  You can also type meal totals in *Edit* (`Rafi 30, Sabbir 26.5`). The day-by-day counts are kept, and anything typed beyond them shows as *Not by day* in the chart.
- **Backup & export** (More → Settings) – **Excel (CSV)** of every entry (History also has an *Excel (CSV)* button for the rows on screen), the PDF statement, a **backup file** (.json) to download or share (what the agent remembers is in it too), **Restore from a file** (shows what will be added or updated first and never deletes anything), and **Save to Google Drive** into a *MoTa backups* folder. Drive needs one setup step, below
- **History** – Home → *Full history*: every earning, expense, loan, repayment and project in one statement table, grouped by month, for all time, one month or a custom date range, filtered by type. **Download PDF** opens the print dialog: choose *Save as PDF* (on iPhone: Print → Share → Save to Files)
- **The dock** – one metal bar at the bottom: Home, Money, **+**, Loan and Agent. With the agent turned off, Projects takes its place; otherwise Projects is in More. It draws in as you read down, and comes back when you scroll up. **+** opens a panel out of it: *Expense*, *Earning*, *Loan* and *Transfer* (or *Project*), and a line for your own words, like *Lunch 250*, typed or spoken, which goes to the agent. On the Agent page the writing line is where the dock was, with a button for Home at its left.
- **More** (your round picture at the top right) – who's signed in, four shortcuts, then everything else as plain rows with what each one is at now, like *Food, 92%* beside Budgets. The magnifier searches it (type *bKash* or *বুয়া*). It shows only what's on:
  - Your money (Accounts, Budgets, Goals, Pay card bill, EMI): with some saved, Budgets and Goals go to them on Home; with none, they start one;
  - With others (Projects, Mess and meals) and Look back (Wrapped, Full history);
  - This app: **About the app**, **Settings**, Paste an SMS, and **Admin** for the owner of the app only.
  - **Settings** has what you choose once: *How it looks* (Language, Theme), *How it works* (Choose features, Nightly summary, **Agent mode** on or off in one tap, Agent settings) and *Safety* (App lock, Backup and export). The search in More finds each of these too.

  Add-ons that are off are listed under **Add to MoTa**
- **Accounts** (add-ons, one per kind) – Cash, Mobile banking (bKash, Nagad, Rocket, Upay), Bank, Credit card and Savings/FDR/DPS, with **Net worth** (accounts + savings − card dues − EMI still to pay + money owed to you − money you owe)
  - Add an account with its balance today. Then pick it in *Received in* / *Paid from* when you add an earning, expense or loan, and its balance follows. If a balance is ever off, edit the account and type the real one
  - **Transfer** moves money between your accounts. It isn't income or spending, so totals don't change. A fee (chips for 1.85% / 1.5%, or type it) is added to Spent as *Transaction fee*. *Cash out* and *Pay card bill* are transfers with the accounts filled in
  - **Credit card**: due now, limit, available (limit − due − EMI still to be billed), bill date and pay-by date. Home shows *Card bills coming up* in the last 7 days before the pay-by date (inside the app; there are no phone notifications)
  - **EMI**: monthly installment, months and first installment date; shows how many are paid and what's left. On a card, one installment is added to the card's due each month. Installments aren't added to Spent
  - Tap an account to see everything that went in and out of it
  - **Count in main total**: turn it off on an account's page (or in its form) to keep it apart, like a separate wallet. Its earnings and expenses then don't count in Earned, Spent and Left on Home, the Earning and Expense totals or budgets; its rows show *Apart*, and Home says what isn't counted. Its balance and History stay the same. Saved on this device. The agent does it too: "bKash er hisab main total theke alada koro"
- **App lock** (More → Settings → *App lock*) – asks for a 4 to 6 digit PIN whenever MoTa opens on this phone.
  - **Turn it on** with the PIN typed twice. Where the phone has a fingerprint or face unlock (and the browser offers it to web apps), *Fingerprint or face* can open MoTa instead; the PIN always works too.
  - **Lock again**: right away, or after 1, 5, 15, 30 or 60 minutes away from MoTa.
  - **Wrong PIN**: the dots shake; after 5 wrong tries it waits 30 seconds, even if you reload.
  - **Forgot PIN?** Signed in: sign out to remove the lock; your entries stay in your Google account. Without an account: the only way in is to erase what MoTa keeps on that phone (two taps).
  - **What it is**: a lock for this device only, set on each phone separately. The PIN is never saved, only a salted PBKDF2 hash of it in the browser's storage. It keeps a borrowed or unlocked phone out of MoTa; it doesn't encrypt the data, and someone with the phone's browser developer tools could still remove it.
  - Changing the PIN, turning on the fingerprint or turning the lock off asks for the PIN first.
- **Nightly summary** (More → Settings → *Nightly summary*) – a notification on your phone every night at 10 PM (or any hour from noon to 11 PM). You can also tell the agent: "rat 9 tay summary dio". It comes even when MoTa is closed.
  - **What it says**: what you spent and earned today, what's left this month and about how much a day that leaves, budgets at 80% or over, and what's due tomorrow or overdue (monthly repeats, EMIs, loans, card bills). On a day with nothing added, it reminds you to add what you spent.
  - It counts the way Home does on that phone: accounts kept apart stay out, and loans count in Left if *Count loans in Left* is on.
  - **Show amounts** off: the note only says how many entries, budgets and due things there are, so no amounts show on the lock screen.
  - **Budget alerts**: when a budget reaches 80% (*Food budget: 84% used*, with what's left and about how much a day) and again when it goes over (*Food budget is used up*), the phone gets a notification within the hour, once each per budget per month. Only between 8 AM and 11 PM on the phone's clock; one that happens at night comes in the morning.
  - **A mid-month heads-up**: once a month, between the 12th and the 25th, if this month's pace runs out of money before the month ends: *Money may run out around 21 Dec*, with how much a day keeps you to the end.
  - Both follow the summary's settings: on with it, off with it, and without amounts when *Show amounts* is off (*Tap to see it in MoTa*).
  - **Preview** shows tonight's note on the phone right away.
  - It needs a Google sign-in (the note is made from the entries in your account) and a browser that can show notifications: Chrome, Edge or Samsung Internet on Android or a computer. On an iPhone, add MoTa to the Home Screen first (iOS 16.4 or later). Signing out stops it on that phone.
  - The owner of the app sets it up once: see [Nightly summary setup](#nightly-summary-setup).
- **Tasks** (an add-on, off until you turn it on in More → *Add to MoTa*) – what you have to do, with its day, time, person and cost:
  - **Write a line** and it reads the rest: "kal bikal 5 tay doctor 800 taka" becomes *Doctor*, tomorrow, 5:00 PM, ৳800. What it read is shown before you add it. *More* opens the full form.
  - **Lists:** late, today, tomorrow, the next 7 days, after that and no date, under *To do*, *In progress* and *Done*. The ring shows how much of today is done. All the late ones move to today with one tap.
  - **A task can have** a repeat (every day, week or month: ticking it moves it to its next day), steps to tick off, a person (who can get it as a ready message), a note, a star and a cost. It can go into Google Calendar.
  - **Money:** when a task with a cost is done, *Add expense* opens the expense form filled in. Nothing is added by itself, and an open task never counts in any total.
  - **In a project** its own tasks are on its page, and the cost goes into that project. **In a live room** everyone sees who does what; you tick what's yours or what's for anyone, and only the writer or the room's owner changes or deletes a task.
  - **On Home** what's late or for today, only when there is something; the **nightly summary** names what isn't done and what's for tomorrow (only how many, with *Show amounts* off).
  - **The agent** adds, finishes, changes, moves and lists them: "kal bikal 5 tay doctor er kache jabo", "bazar 650 dilam, kaj ta done", "ajke ki ki kaj ache?".
  - The app's owner publishes the new `firestore.rules` once before this can save.
- **Edit & delete** – tap an entry and it opens in the list: *Edit* changes it, *Delete* takes it away. After a delete, **Undo** in the message at the bottom brings it back for a few seconds. Project costs work the same; a whole project is deleted from its *Edit* button
- **Admin** (More → *Admin*; only the owner of the app sees it) – what MoTa is like for everyone: which features there are, what people see, the look and the agent's model. See [Admin](#admin-what-everyone-gets)
- **Agent** (on unless you turn it off in Choose features; then Projects takes its tab) – add, change or delete anything (earnings, expenses, loans, accounts and balances, transfers and cash out, EMIs, projects, mess meals, deposits and the next month) and ask about any of it, in Bangla, Banglish or English. Paste a bKash, Nagad, Rocket, bank or card SMS and it adds that too (the SMS is read on your phone, not sent to the AI). Several entries in one message ("aj nasta 80, bus 30, bhat 150"), monthly budgets ("Food e mash e 5000 budget"), monthly repeats like rent or salary ("proti mash er 1 tarikh e basa bhara 8000"), changing or deleting many at once ("ajker sob micro ke macro koro"), and deleting all of one kind ("sob loan delete koro", "Cox trip er sob cost delete koro") or everything ("যত ডাটা আছে সবগুলো ডিলিট করে দাও": it offers a backup first, Delete needs a second tap, and Undo brings it all back). It also answers where the money went, compares months, plans savings ("6 mash e 50000 takar bike kinte chai"), says where the month is heading ("mash sheshe koto thakbe?"), sums up everything with one person ("Rahim er sathe sob hisab"), explains what changes your total ("bKash e taka ashle total bodlabe?"), keeps an account apart from it ("bKash alada rakho"), opens a page ("bKash er page khulo"), shows a month-by-month trend ("Food e protimash koto jay?") and where income comes from, finds entries written twice or bills that come back every month, splits a bill with friends ("Rahim ar ami lunch 600, ami dilam"), takes back its last save ("last ta delete koro"), shows money by account, writes a message to ask for a loan back, with a Copy button, gives a month report ("ei mash er report dao"), tells you if you can afford something ("5000 takar jacket kinle ki hobe?"), when you last did something ("last kobe bazar korsilam?"), adds an earlier entry again ("gotokal er lunch ta aj abar"), shows which days you spend most ("kon din beshi khoroch hoy?") and where you could spend less ("kivabe khoroch komabo?"), cuts loans with one person against each other ("Rahim ar amar dhar kata-kati koro"), downloads a statement as a CSV or PDF ("ei mash er hisab CSV file e dao"), starts and fills savings goals ("Laptop er jonno 80000 er goal, December 2027 er moddhe", "Laptop goal e 2000 rakhlam"), makes budgets for you from what you usually spend ("amar jonno budget banao"), plans a salary when it comes in ("salary 45000 pelam, kivabe vag korbo?": what's due, each goal's share, what's left a day) and sets the nightly summary ("rat 9 tay summary dio"). After a message you spoke, it reads its reply aloud (in English, the language of its replies; change it in the agent's settings). Names can be written in Bangla or English letters ("শ্রীমঙ্গলের প্রজেক্টটা ডিলিট করে দাও" finds *Srimangal trip*). Tap **What I can do** on the Agent page to see all of it, with examples to try. It remembers what you chose before for the same place (micro or macro, the account, the kind of spending), and a loan paid back goes back into its account. It uses free AI (Gemini via Firebase, or a local Ollama model). Always shows a preview first; a delete can be undone. Setup: [AGENT.md](AGENT.md)
- **Agent mode** (an add-on, off until you turn it on; Gemini engine only) – for bigger questions and several things at once: "ei mashe eto khoroch keno holo, ar Rahim ki taka ferot dise?", "goto masher shoman basa bhara aj dilam", "gotokal er lunch ta 260 koro ar Uber ta delete koro". The agent looks through your entries in a few steps, shows the real steps while it works, and says how many AI calls the answer took (at most 5). It can also work out whether you can afford something, when you last bought it, your spending pattern, entries written twice, a savings plan and what counts in the totals, several in one message. It can read Tuition and Online business while those are on, and answers in Bangla when the app is in Bangla. Several changes come as one list where you can untick any, and nothing is saved until you confirm. **Memory:** "mone rekho mama = tea, 20, Cash" keeps a nickname, a habit or a plan after asking you; then "mama" alone makes the usual entry for you to confirm, with the amount marked as from memory, and "bhule jao mama" removes it. *Agent settings → What I remember* lists them (50 at most) to edit and delete. **Privacy:** ordinarily only the message you type goes to the AI, never your ledger. With Agent mode on, the names, amounts and notes a question needs go to Google too (with Tuition or Online business in use, also your students, their fees and classes, and your sales, couriers and customers who owe; of what you asked it to remember, only what the message needs), and on Gemini's free tier Google may use them to improve its products. It says so before it turns on. Entries from live rooms and the text of an SMS are never sent. Off means exactly as before. More: [AGENT.md](AGENT.md#agent-mode)
  - **On Home**: *This week* compares your spending with the same days last week; a monthly repeat shows under *Due now* from its day, with *Add* (saves it, with *Undo*) and *Skip*, or adds itself if you asked for that; each budget shows a bar with what's spent and left this month
  - **Questions about MoTa itself**: "settings kothay?", "agent mode off korbo kivabe?", "backup nibo kivabe?". It answers from MoTa's own help (the small *i* cards and About the app), with the way to tap and a button that opens the place. Without the AI (no free limit left, or another engine) it finds the feature on the phone and shows its help. It can't change a setting itself. See [AGENT.md](AGENT.md#questions-about-the-app)
  - **Typing**: Enter starts a new line; tap the round **↑** Send button to send (Ctrl + Enter on a keyboard). Several people with their own amounts in one message ("nayeem 6000 pay, jisan 7000 pay, oder theke loan nisi") become one entry each. Numbers can be words ("চশমা তেরোশো", "দেড় হাজার", "thirteen hundred"). A short answer to *How much?* or *Which date?* ("তেরশো টাকা", "সবগুলাই নভেম্বর ১০") is read on the phone without the AI, and one date answers a whole list. If Gemini's servers are busy, MoTa tries again by itself.
  - **Voice**: tap the mic and say it, like "আজকে দুপুরের খাবারে ২৫০ টাকা খরচ হলো" or "spent 120 on tea today". The button left of the box switches between **বাং** (Bangla) and **EN** (English). While it listens, the dial's rim moves with your voice and your words are written large under it, and the mic keeps listening when you pause: nothing is sent until you tap **↑** Send. Tap the mic to stop listening and fix the words first (typing in the box also stops it). It stops by itself after a minute of quiet, and the words stay in the box. The preview still waits for *Save*. Voice typing uses the browser's speech recognition: Chrome on Android or desktop and Safari on iPhone, with internet. The first time, allow the microphone

## Look & install as an app
Every kind of spending has its own small line drawing, on the idea of the phone's emoji (a bowl of rice, a cart, a CNG, a house, a light bulb and so on), in Money, the budgets, every entry and the form. Each is drawn with one line, which draws itself when you first see it on a page and when you choose that kind. Totals roll when they change, cards lean toward your finger, saves end with a check that draws itself, and a loan paid back in full becomes a coin. With **Reduce motion** on in the phone's settings, MoTa keeps still.

The round button at the top right is you: your Google photo (or first letter) once signed in. It opens **More**, with your name and email and **Sign in** / **Sign out** at the top.

Three themes; switch on Home or in More → Settings (remembered on that device). All three share one design: big light numbers, engraved lines, and brushed metal for the one thing on a page that matters most, the dial, a card or a coin. Each has its own ground:
- **Olive** (default): a deep olive black under a soft light from the top left, with each section on a polished graphite plate, and olive metal
- **Plum**: the same light on a deep plum black, with each section on a plum graphite plate, and plum metal (a phone that had the old Glass theme opens in this one)
- **Orange**: glossy black that catches a window's reflection, black plates and orange metal, with the day scale on a plate of white brushed metal

**Language:** More → Settings → Language: **English** (default) or **বাংলা**. In বাংলা every page, form, message, help card, agent answer, PDF, shared picture and Excel file is in everyday Bangla, with Bangla numbers, dates and times. Words everyone knows by their English stay in English: Sign in, Sign out, PDF, SMS, EMI, PIN, bKash. It's remembered on that phone.
- What you wrote yourself (names, notes) stays the way you wrote it. Ready-made names like *Groceries*, *Rent* or *Cash* show in Bangla but are saved in English, so a mess, a room and a second phone see the same entries whatever language each one uses.
- An amount can be typed with Bangla digits (২৫০), and the examples the agent shows are in Bangla too.
- **How it works:** [`lib/lang.js`](lib/lang.js) turns what the app writes into the page into Bangla as it's written there; the words are in [`lib/bn.js`](lib/bn.js) and, for the help cards and About the app, [`lib/bn-help.js`](lib/bn-help.js). None of it is loaded in English.
- **New text in the app** needs its line in `lib/bn.js`; without one it shows in English. In the code, `esc()` is for what someone wrote (never translated), `escA()` for the app's own words and `escT()` for a line that can be either. `MoTaLang.miss` in the browser's console lists what a page had no Bangla for, and `tests/lang.test.js` checks the lists.
- Notifications from the nightly summary still come in English.

**On a computer** (a window at least 1000 px wide and 560 px tall), Home is two columns side by side under the top bar. The left one has the month: the greeting, the dial, the day scale, earned and spent, loans, accounts and Full history. The right one has what's coming and what was written: Wrapped, the month-end warning, this week, what's due, budgets, goals, upcoming card bills and loans, and recent entries. Each column scrolls on its own, a save or a new month keeps both where they were, and Back brings them back to the same spot. Other pages, and Home on a phone or a narrow window, stay as one column.

Home starts with a greeting (the day, *Good morning / afternoon / evening / night* and your first name), then the dial and the day scale. Money (Earning and Expense) and Loan are in the dock and in **+**, so Home has no separate row of buttons for them; History is the *Full history* card. The Agent page has a dial of its own: large with a star and things to try when nothing's been said, ringed by your voice while it listens, and small at the top of a conversation, where an arc goes round it as the agent thinks. Your messages are on metal at the right, the agent's at the left, and what it's about to save comes as a slip: the amount large, the rest in lines, *Change* and *Save*.

Icons are thin lines with a faint fill of the same colour inside (the open tab's fill is a little stronger). The favourite heart stays an outline until you turn it on.

Fonts: Mona Sans (Latin and numbers), Noto Sans Bengali (Bangla) and, when the app is in Bangla, Anek Bangla, all under the SIL Open Font License and kept in `fonts/` with their licences, so nothing is loaded from Google Fonts. The metal in `metal/` is rendered in 3D and saved as small pictures (a phone only loads the ones it shows). The History PDF looks the same in every theme.

Amounts: the ৳ sign is a little smaller (and raised on the big totals), and poisha are lighter (*৳1,240.5*). A sum you typed, like `1200+40.5`, stays as you wrote it.

Back: the phone's Back button (or the back swipe) goes to the page you came from, at the spot you left it. An open form, menu, coin or the **+** panel closes first. On Home, the first Back says so and the next one leaves MoTa. A page's own ‹ button works the same way, and reloading stays on the page you were on.

Motion: everything moves on one small set of curves (a quick glide that settles softly, a gentle spring for taps and pills, and an iOS-style curve for sheets), and nothing animates a blur, so it stays smooth on phones. Pages slide in from the side you're heading, the active tab and segment pills slide between choices, sheets rise and sink (the row you tapped stays lit underneath), and buttons give under the finger and spring back. Tap the open tab again to glide back to the top. Also:
- **Pages you open** (History, a project, an account) zoom toward you from where you tapped. Page titles rise in letter by letter.
- **A new month** rises in card by card, from below for a later month and from above for an earlier one. The dial's hand goes once round (forward or back), its arc is drawn again, the big number rolls to its total, the trend lines draw themselves and light crosses the dial.
- **The background** drifts slower than the page as you scroll.
- **Opening and saving:** every card opens out of what you tapped, in its shape and place, like + Add cost, Edit, a row or the top bar buttons. When the button sits above where the card ends up, the card starts over it and glides down into place. The saved row pops into its list, and the success check bursts.
- **A coin for every entry:** what you save in the form leaves the Save button as a turning ৳ coin, drawn with a line, and lands on the dial where the arc ends (in the middle for money that came in). Then the hand and the arc move, and the big number rolls to its new amount like a meter, digit by digit. On another page the coin goes to that page's total, or to Home in the bar.
- **Moving light:** tilt the phone and the light runs round the edge of the dial and across the account cards, the way it does on a real watch; on a computer it follows the mouse. The tilt is only used on the phone, never saved or sent. The [Admin page](#admin-what-everyone-gets) turns it on or off for everyone. An iPhone asks for permission first, so there it starts off and has its own row in Settings.
- **Errors and Delete:** a failed save or agent error gives a soft shake, and Delete takes a small hit when it's armed.
- **Metal:** buttons sink when pressed and light runs across them; the dial leans toward your finger, and its shine turns as you scroll. Account cards are dealt out one by one, a tapped one slides up and becomes the top of its page, and bars and lines grow from the left.
- **Theme:** the new theme goes round the dial once, like a watch hand, and the page changes behind it.
- **Opening MoTa:** the dial is there in the dark while your ledger loads; then light goes round it, the marks come up day by day, the hand sweeps to today and the sections rise into place. When a month or an entry changes it, the hand and the arc move from where they were.
- **The day scale** glides and settles on a day, with a faint tick in the hand for each one that passes (Android).
- **Agent:** the empty agent box types out things you can say, and its dial moves and changes size instead of being swapped.

If the phone is set to reduce motion, all of this is off.

MoTa has a web app manifest and icons (`manifest.webmanifest`, `icons/`), so it opens full screen like an app. The icon is Home's dial in orange metal on a black tile, with a wider arc and hand so it still reads at 32 px; the Android version keeps the whole dial inside the part every launcher shape shows (round, Samsung or Xiaomi style). The lock screen and the landing page show the same dial in the theme's own metal.

To install it:
- **Android (Chrome):** open the site → ⋮ menu → **Install app** / **Add to Home screen**
- **iPhone (Safari):** open the site → Share → **Add to Home Screen**

To wrap it as a store app, point a PWA/WebView wrapper (for example PWABuilder or Capacitor) at `https://mish-nayeem.github.io/MoTa/`. Google sign-in inside a plain WebView can be blocked by Google, so prefer a wrapper that uses Chrome (Trusted Web Activity) or the system browser for sign-in.

## Run
Open `index.html` in a browser, or host it with GitHub Pages:
Settings → Pages → Deploy from branch → `main` / root.

## Data
If you aren't signed in, MoTa opens on a landing page first: a headline with the dial, **Get started** (Google sign-in) and **Try without an account**, then Features, About and FAQ. It follows the theme, and on a wide screen the picture sits beside the headline with Features / About / FAQ links at the top. Choosing to go on without an account is remembered on that device until you next sign out. If you're signed in, the app opens straight to Home.

Sign in with Google (Get started or Sign in on the landing page, or the round button at the top right of the app) to save your data in Firebase Firestore under `users/<uid>/entries`. It syncs across all your devices and works offline.
The first time you sign in, entries already saved in that browser are copied to your account.

The photo of an office claim is saved under `users/<uid>/photos`, one small JPEG each; only its owner can read it.

A live room is saved apart from your entries, under `rooms/<room>` (its costs in `entries`, then `payments`, `requests`, `photos`, a mess's `meals` and `late` changes, its `tasks`, and the `log` of what changed), and its code under `invites/<code>`. Only the people let into a room can read it; the rules check that on the server, along with who may change what.

Without signing in, data stays in the browser's localStorage on that device only. Clearing browser data deletes it.
Google sign-in needs the page served over http(s), so opening `index.html` as a file uses localStorage only.

### Admin: what everyone gets
The owner of the app has one more page, **More → Admin**. What's changed there changes for everyone who uses MoTa, at once on phones that are open and at the next opening on the others. It has:
- **Features:** each add-on is *Starts on* (a new person has it from the start), *Can add* (in Choose features and Add to MoTa, as before) or *Only me* (hidden from everyone else). Whoever already has saved entries in a feature keeps it, and so does someone invited into a live room, so nobody loses anything.
- **What people see:** About the app, App lock, Nightly summary, Paste an SMS and Wrapped, each shown or hidden. Whoever has a PIN or gets the nightly summary keeps its row. Backup is always there.
- **How it looks:** the theme, Night glow and Moving light for everyone, and for each one whether people can choose their own. Out of the box people choose only the theme.
- **Agent:** the Gemini model for everyone, and the AI engine of this phone (Claude and Ollama are for the admin; other people see only what the agent sends, reading aloud and clearing the chat).
- **Put everything back as MoTa came.** Each change also has *Undo*.

To become the admin, once:
1. Publish [`firestore.rules`](firestore.rules) (see [Firebase setup](#firebase-setup-project-money-ledger-fdda7)).
2. Open https://console.firebase.google.com/project/money-ledger-fdda7/firestore/data and tap **Start collection**. Collection ID: `admins`. Tap **Next**.
3. **Document ID:** the Google address you sign in to MoTa with, exactly as More shows it under your name. Add one field, like `note` (string) `owner`, and tap **Save**.
4. In MoTa tap your picture at the top right (More) and scroll to *This app*: **Admin** is under Settings. If MoTa was open, it comes by itself in a moment.

No Admin there? Open https://mish-nayeem.github.io/MoTa/?admin while signed in. It asks the database and says what's missing: the rules, the document or the internet, with buttons that copy the rules and your address (a space typed at the end of the Document ID is easy to miss, and `admins` has to be in the first column, not inside another document). It changes nothing (`lib/admin-check.js`).

A second admin is a second document. To take it away, delete the document. No address is written in this repository: the app asks the database only whether its own address is there, and the rules let nobody read another's or add one from the app. The settings are in `app/settings`; the rules let every signed-in phone read it and only an admin change it (`lib/appset.js` has what it can hold, `lib/admin-ui.js` is the page).

### Firebase setup (project `money-ledger-fdda7`)
- Authentication → Sign-in method → enable **Google**
- Authentication → Settings → Authorized domains → add `mish-nayeem.github.io` (`localhost` is allowed by default)
- Firestore Database → create it, then open **Rules**, paste the contents of [`firestore.rules`](firestore.rules) and **Publish**.
  The rules let each person read and write only their own entries and check every entry's shape on the server.
  **When the app is updated, publish the rules again.** For example, accounts, transfers and EMIs, a mess project or a *Mark paid* payment, and the agent's budgets, monthly repeats and kinds of spending, **savings goals**, a phone's **nightly summary** setting, **live rooms**, **live mess**, **work rooms**, a business's **partners**, the **Admin** page and **what the agent remembers** only save once the rules that know them are published; until then saving one shows "The database refused this".
  To publish them:
  1. Open https://console.firebase.google.com/project/money-ledger-fdda7/firestore/rules
  2. Copy the rules: in MoTa, *Admin* → *Database rules* → **Check and copy** → **Copy the rules** (or open https://mish-nayeem.github.io/MoTa/?admin while signed in). It also says if yours are old. Or open [`firestore.rules`](firestore.rules) on GitHub and tap **Copy raw file**. Paste it over everything in the console's editor.
  3. Tap **Publish**. It takes up to a minute to reach every phone.

  New rules only add things, so they can be published before the app is updated: the version people are using keeps working.
- **The Admin page** needs one document made by hand: see [Admin](#admin-what-everyone-gets).
- **Nightly summary** needs the one-time setup in [Nightly summary setup](#nightly-summary-setup).
- **Save to Google Drive** needs the Google Drive API turned on once for this Firebase project: open https://console.cloud.google.com/apis/library/drive.googleapis.com?project=money-ledger-fdda7 and click **Enable**. MoTa asks only for the `drive.file` permission, so it can see just the files it made itself (the *MoTa backups* folder), not the rest of your Drive. Until the API is on, the Drive row says so; downloading or sharing the backup file works without it

### Nightly summary setup
The nightly summary comes from a small job, [`notify/daily-summary.js`](notify/daily-summary.js). GitHub Actions runs it every hour ([`.github/workflows/daily-summary.yml`](.github/workflows/daily-summary.yml)), free for a public repository.
- **What the job does**
  - It looks at every phone that turned the summary on.
  - When it's past that phone's hour on the phone's own clock, and the phone hasn't had today's summary yet, it builds the summary from that account's entries ([`lib/summary.js`](lib/summary.js), the same code as *Preview*) and sends it through Firebase Cloud Messaging (free on the Spark plan).
  - It removes phones whose notifications were turned off.
  - **Alerts** (budgets at 80% and over, the mid-month heads-up), between 8 AM and 11 PM: it first reads one small note per account (`users/<uid>/notify/state`) and the newest entry, so an hour with nothing new costs 2 reads. With something new, it reads this month's entries and the budgets, monthly repeats, accounts and loans, and sends what hasn't been sent this month.
  - That note is written only by the job (with the service account); the rules have no rule for it, so no phone can read or change it, and **the rules don't need publishing again for alerts**.
  - Amounts never go into the job's log.
- **Set it up once**
  1. Publish [`firestore.rules`](firestore.rules) again. They now know a phone's summary setting (`users/<uid>/devices`).
  2. In the Firebase console, go to ⚙ **Project settings** → **Cloud Messaging** and check that **Firebase Cloud Messaging API (V1)** says *Enabled*.
  3. Still in **Project settings**, go to **Service accounts** → **Generate new private key**. This downloads a `.json` file. It's a password for your whole Firebase project, so never commit or share it.
  4. On GitHub, go to this repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Set **Name** to `FIREBASE_SERVICE_ACCOUNT`, paste the whole `.json` file as the **Secret**, and save. Then delete the downloaded file.
  5. In MoTa: **You** → **Nightly summary** → turn on **Every night**, then tap **Allow** when the browser asks.
- **Until the secret is set**, the hourly job just says so and stops.
- **To test it**:
  - **Actions** → **Nightly summary** → **Run workflow**. It sends to any phone that is past its hour today and hasn't had today's summary yet.
  - Or tap **Preview** in the app.
- **When it arrives**: GitHub starts scheduled jobs late and skips some. In the week we checked, a 10 PM summary would have come between 10:13 and 11:38 PM, and one night not at all. An earlier hour, like 8 PM, gives it more chances before midnight.
- **If it stops**: GitHub pauses scheduled jobs in a repository with no activity for 60 days. Turn it back on under **Actions** → **Nightly summary**.
- **If turning it on says "Couldn't turn it on"**: check that the project's browser API key (Google Cloud console → **APIs & Services** → **Credentials**) isn't limited to APIs that leave out *Firebase Installations API* and *FCM Registration API*.
- **The service worker** ([`sw.js`](sw.js)) only shows the notification and opens MoTa when it's tapped. It has no fetch handler, so the app always loads fresh from the network.

### Run locally
`python3 -m http.server 8000`, then open http://localhost:8000
