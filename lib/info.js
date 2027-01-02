/* What each page, tool and add-on does and how you manage it: the text behind its small "i", and the card that shows it.
   Loaded the first time an "i" is touched. The card comes out of the "i" and goes back into it on a tap outside, Esc or Back.
   HOW is plain text except for <b> around the names of buttons; keep those the same as on the screens. */
window.MoTaInfo=(function(){
"use strict";
const HOW={
  // the pages and tools that were here first
  home:{lead:"What's left this month, on a dial you can read at a glance.",
    steps:[["The big number","What you earned this month minus what you spent."],
      ["The marks outside","One for each day. A longer mark is a day that cost more, and the hand is on today."],
      ["The arc inside","How much of your earning is spent. While it's behind the hand, you're slower than the month."],
      ["Turn it","Put a finger on the rim and go round. The middle shows what that day cost."]],
    manage:[["Another month","Tap the month at the top, or the arrows beside it."],
      ["Keep an account apart","On the account's page, turn off <b>Count in main total</b>."],
      ["Loans too","At the bottom of the Loans page, <b>Count loans in Left</b> adds and takes them away here."],
      ["Colours","The small palette at the top opens the themes."]],
    note:"It turns warm when you've spent more than you earned."},
  scale:{lead:"What each day of the month cost, on a ruler.",
    steps:[["Swipe it","Or tap a date. A taller bar is a day that cost more."],
      ["Read the day","Its spending is above. Below are what you spent, earned and lent that day, with the entries."],
      ["Take it with you","<b>PDF</b> makes a statement of that day to save or share."]],
    manage:[["Forgot to write something","Go to that day and tap <b>Expense</b>. The date is already filled in."],
      ["Fix an entry","Tap it, then <b>Edit</b> or <b>Delete</b>."],
      ["A bar with a cut","That day was far above the others, like rent day. The cut keeps the rest readable."]],
    note:"The PDF is made on your phone. Nothing is sent anywhere."},
  week:{lead:"Your spending this week beside the same days of last week.",
    steps:[["The same days","Three days into this week, it's compared with the first three days of last week."],
      ["What went up","Under it, the kinds of spending that rose most, and by how much."]],
    manage:[["Nothing to set up","It comes by itself once both weeks have entries."],["Spend less on one of them","Give it a budget: More, <b>Budgets</b>."]],
    note:"Worked out on your phone, from your own entries."},
  runout:{lead:"A warning when this month's money may end before the month does.",
    steps:[["It looks at your pace","From the 5th, it takes your daily spending and the monthly bills still to come."],
      ["It finds the day","The day what's left would reach zero, shown on the bar."],
      ["It says what helps","How much a day keeps you to the end of the month."]],
    manage:[["Make it go away","Spend less than that a day, or add an earning you forgot. It's worked out again every time."],
      ["On your phone too","With <b>Nightly summary</b> on, it also comes once between the 12th and the 25th."]],
    note:"Worked out on your phone, from your own entries."},
  due:{lead:"What repeats every month, like rent or salary, and what's due in the next 3 days.",
    steps:[["Set one up","Tell the agent, like “proti mash er 1 tarikh e basa bhara 8000”."],
      ["It shows on its day","Here on Home, until you do something with it."],
      ["Add or skip","<b>Add</b> writes it down with one tap. <b>Skip</b> leaves out this month only."]],
    manage:[["By itself","Ask the agent to add it automatically. Then it's saved when you open MoTa from that day on."],
      ["Change or stop it","Tell the agent the new amount, or to delete that monthly repeat."]],
    note:"EMI installments show here too. They're never added to your spending."},
  earning:{lead:"Money that comes in: salary, a client's payment, anything you're paid.",
    steps:[["Add it","Tap +, then <b>Earning</b>. Write the amount, what it was for and who it came from."],
      ["Say where it went","Pick the account in <b>Received in</b>, and its balance goes up."],
      ["See the month","Money shows everything earned this month, day by day."]],
    manage:[["Fix or repeat","Tap an entry in the list: <b>Edit</b>, <b>Repeat</b> or <b>Delete</b>. After a delete you can undo for a few seconds."],
      ["The same every time","Tap the heart in the form. It stays on Home, ready with one tap."],
      ["Every month","Tell the agent, like “proti mash er 5 tarikh e salary 45000”."]],
    note:"A loan you take or a transfer between your accounts isn't an earning."},
  expense:{lead:"Everything you spend, small or big, and where it goes.",
    steps:[["Micro, day to day","Small things together, like 20+300+40. The total adds itself."],
      ["Macro, big bills","Rent, bills and fees, one amount each."],
      ["Kind of spending","Tap one, like Food, or <b>Other</b> to write your own. Leave it and MoTa reads it from your words."],
      ["See where it goes","Money shows each day as bars or a calendar, then each kind, longest first."]],
    manage:[["Fix or repeat","Tap an entry in the list: <b>Edit</b>, <b>Repeat</b> or <b>Delete</b>. After a delete you can undo for a few seconds."],
      ["Used often","Tap the heart in the form. It stays on Home, ready with one tap."],
      ["Written twice","MoTa asks when the same one is already there. <b>Delete this one</b> takes it away."]],
    note:"When a day goes far above your usual for something, MoTa tells you right after you save."},
  loan:{lead:"Money you lent or borrowed: who, how much, and when it comes back.",
    steps:[["Write it","Tap +, then <b>Loan</b>. Pick <b>I gave it</b> or <b>I took it</b>, the person and the return date."],
      ["Add what's paid back","Open the loan and add each payment. The ring shows how much is back."],
      ["When all of it is back","It becomes a metal coin. Tap <b>Returned</b> at the top to see them."]],
    manage:[["Ask for it","<b>Send a reminder</b> shows under a loan once it's due. It writes a message, you send it."],
      ["A wrong payment","Open the loan and remove it with the ✕ beside it."],
      ["In what's left this month","<b>Count loans in Left</b>, at the bottom of the page, makes loans count on Home."]],
    note:"A loan isn't an earning or an expense."},
  budget:{lead:"The most you want to spend in a month, for one kind or for everything.",
    steps:[["Pick what it's for","Food, Transport, another kind, or All spending. Tap <b>Other</b> to write your own, like Pets."],
      ["Set the amount","How much it may cost each month, then <b>Save</b>."],
      ["Watch it on Home","The bar shows what's spent and what's left. It turns amber at 80% and red past the limit."],
      ["Get told in time","When something you save takes it past 80% or over, MoTa says so."]],
    manage:[["Change or delete","Tap the budget on Home."],["Each month","It starts from zero on the 1st by itself."],
      ["On your phone too","With <b>Nightly summary</b> on, the warning comes as a notification."]],
    note:"A budget only warns you. It never stops you from adding an expense."},
  goal:{lead:"Something you're saving for, and how far you've come.",
    steps:[["Name it","What it's for, how much it costs, and by when if you know."],
      ["Put money aside","Under <b>Put aside</b>, write the amount and tap <b>Add</b>. Then save."],
      ["Watch it fill","Its jar on Home fills with coins. With a date, you see how much a month it takes."],
      ["Reached","When it's full, the goal says <b>Reached</b>."]],
    manage:[["Put in more later","Tap the goal on Home, add the amount, then <b>Save changes</b>."],
      ["A wrong amount","Take it away with the ✕ beside it."],["Delete it","Open the goal. The button is at the bottom."]],
    note:"It only keeps count. It doesn't move money between your accounts."},
  accounts:{lead:"What you have in each place, and what you're worth in all.",
    steps:[["Add an account","Its name and what's in it today. You type the balance only once."],
      ["Pick it when you save","In <b>Received in</b> or <b>Paid from</b> on a form. Its balance follows."],
      ["Read your net worth","Accounts, savings and what people owe you, minus card dues, EMI and what you owe."]],
    manage:[["The balance is off","Open the account, tap <b>Edit</b> and type the real one."],
      ["Move money","<b>Transfer</b> takes it from one account to another."],
      ["Keep one apart","On its page, turn off <b>Count in main total</b>."]],
    note:"MoTa isn't connected to any bank. It counts what you write."},
  cash:{lead:"The money in your hand, counted for you.",
    steps:[["Add it","Write how much you have in hand today."],["Pay with it","Pick it in <b>Paid from</b> when you add an expense. The balance goes down."],
      ["Fill it up","<b>Cash out</b> or <b>Transfer</b> brings money in from another account."]],
    manage:[["The count is off","Count your cash, open the account, tap <b>Edit</b> and type the real amount."],["More than one","Add another, like a wallet and a drawer at home."]],
    note:"An entry with no account picked doesn't change any balance."},
  mfs:{lead:"Your bKash, Nagad, Rocket or Upay balance, and what cash out costs.",
    steps:[["Add it","Pick the name and type today's balance."],["Use it","Pick it in <b>Received in</b> or <b>Paid from</b>, and the balance follows."],
      ["Cash out","<b>Cash out</b> moves it to your cash and adds the fee to your spending."]],
    manage:[["Paste the SMS","Copy a bKash or Nagad SMS, then More, <b>Paste an SMS</b>. You check it before it's saved."],
      ["The balance is off","Open the account, tap <b>Edit</b> and type the real one."]],
    note:"MoTa isn't connected to bKash or Nagad, and never asks for your PIN."},
  bank:{lead:"Each bank account with its own card and balance.",
    steps:[["Add it","Pick or type the bank's name, and today's balance."],["Use it","Pick it in <b>Received in</b> or <b>Paid from</b>, and the balance follows."],
      ["Move money","<b>Transfer</b> sends it to bKash, cash or another bank."]],
    manage:[["See what happened","Tap the account: everything that went in and out is there."],["The balance is off","Open the account, tap <b>Edit</b> and type the real one."]],
    note:"MoTa isn't connected to your bank. Never type an account number or a password here."},
  card:{lead:"What you owe on the card, and by which day to pay it.",
    steps:[["Add the card","What's due now, the limit, the bill date and the pay-by date."],["Pay with it","Pick it in <b>Paid from</b>. It adds to what's due, not to what you've paid."],
      ["Get reminded","Home shows the bill in the last 7 days before the pay-by date."],["Pay the bill","<b>Pay card bill</b> moves money from your bank to the card."]],
    manage:[["What you can still use","The limit, minus what's due and the EMI still to be billed."],["EMI on the card","Add it with <b>Add EMI</b>. One installment joins what's due each month."]],
    note:"Never type your card number or PIN here. A name is enough."},
  savings:{lead:"Money you've put away: savings, FDR and DPS.",
    steps:[["Add it","Its name, what's in it today, and the day it matures if it has one."],["Put money in","<b>Transfer</b> from your bank or cash, like a DPS each month."],
      ["See it grow","It's part of your net worth, apart from the money you spend from."]],
    manage:[["Interest came","Open it, tap <b>Edit</b> and type the new balance."],["It matured","<b>Transfer</b> the money to your bank."]],
    note:"Saving for one thing, like a laptop? A savings goal shows how far you are."},
  transfer:{lead:"Your own money, moved from one account to another.",
    steps:[["From and to","Pick the two accounts. Each one shows what's in it."],["The amount","And the fee, if there was one: tap 1.85% or 1.5%, or type it."],
      ["Both balances change","One goes down, the other goes up."]],
    manage:[["Fix or delete","On the Accounts page, under <b>Recent transfers</b>, tap it."],["To another person","That isn't a transfer. Add an expense or a loan."]],
    note:"It isn't an earning or an expense. Only the fee counts as spent."},
  cashout:{lead:"From bKash, Nagad or another wallet to cash in your hand, with its fee.",
    steps:[["From and to","Your mobile banking and your cash are already picked."],["The amount","How much cash you took."],["The fee","Tap 1.85% or 1.5%, or type what the SMS says. It's added to your spending."]],
    manage:[["Fix or delete","On the Accounts page, under <b>Recent transfers</b>, tap it."],["From a bank or an ATM","Pick the bank in <b>From</b>."]],
    note:"Only the fee counts as spent. The cash is still yours."},
  paybill:{lead:"Money from your bank or bKash that goes to your credit card.",
    steps:[["What's due is filled in","Change the amount if you're paying only a part."],["Pick where it's from","Its balance goes down, and so does what you owe on the card."]],
    manage:[["Fix or delete","On the Accounts page, under <b>Recent transfers</b>, tap it."],["When to pay","Home reminds you in the last 7 days before the pay-by date."]],
    note:"It doesn't count as spending. What you bought with the card was already counted."},
  emi:{lead:"Something you pay off every month, and how much of it is left.",
    steps:[["Add it","What you bought, how much a month, for how many months, and the first date."],["On a card","Pick the card, and one installment joins what's due on it each month."],
      ["See what's left","How many are paid and what's still to pay, moving on by itself on each date."]],
    manage:[["Change or delete","On the Accounts page, tap the EMI."],["Coming up","Home shows the next installment 3 days before."]],
    note:"Installments aren't added to your spending, but your net worth counts what's left."},
  project:{lead:"One shared bill, a shoot, a trip or a dinner, and who pays whom.",
    steps:[["Write the people","Like Nayeem, Noman, Jinan for equal parts, or Nayeem 10, Noman 25, Jinan for percent."],
      ["Add every cost","What it was, how much, and who paid. Two people paid? Give each one their part."],
      ["Settle up","MoTa finds the fewest payments that make everyone even."],
      ["Mark it paid","When someone pays, tap <b>Mark paid</b>."]],
    manage:[["Change or delete","Tap a cost to fix it. <b>Edit</b> at the top changes the people or deletes the project."],
      ["Send it to everyone","<b>Summary</b> writes who paid and who pays whom, ready to share."],
      ["Paid by an outsider","Pick them anyway. They get all of it back."],
      ["You got paid for it","Add the income as well, and you see the profit."]],
    note:"Project costs aren't in your own spending. Add your share as an expense if you want it there."},
  mess:{lead:"Meals, bazar and bills of your mess, and what each person pays.",
    steps:[["Start the month","The mess name and everyone living there. Meals start at 0."],
      ["Count meals every day","Tap + for each meal. A guest's meal counts for the one who brought them."],
      ["Add bazar and bills","Bazar is shared by meals. Rent, Bua, Wi-Fi, gas and water are shared equally."],
      ["Add deposits","Money each person gives the manager."]],
    manage:[["End of the month","Share the <b>Mess summary</b> in your group and tap <b>Mark paid</b> as people settle."],
      ["The next month","<b>Start next month</b> keeps the people, the fixed bills and what's still owed."],
      ["A wrong count","Pick the day above the meals and change it."]],
    note:"Everyone counting from their own phone? That's Live mess."},
  history:{lead:"Everything you ever saved, in one statement.",
    steps:[["Pick the time","<b>All time</b>, a month, or your own dates."],["Pick what","Earnings, expenses, loans, projects or all of it."],
      ["Take it out","<b>Download PDF</b> opens the print page: choose Save as PDF. <b>Excel (CSV)</b> is for a spreadsheet."]],
    manage:[["Oldest first","Tap <b>Newest first</b> to turn the list round."],["Only one day","On Home, pick the day on the ruler and tap <b>PDF</b>."]],
    note:"Transfers and project costs aren't in money in or money out."},
  backup:{lead:"Your own copy of everything, in case something goes wrong.",
    steps:[["Save a copy","<b>Download backup file</b>, or <b>Save to Google Drive</b> in a folder called MoTa backups."],
      ["Bring it back","<b>Restore from a file</b> shows what will be added or changed before it does anything."],
      ["Open it in Excel","<b>Excel (CSV)</b> has every entry, but can't be restored."]],
    manage:[["How often","Once a month is enough. The newest file has everything."],["A new phone","Signed in with Google, your entries come by themselves. Without it, use the backup file."]],
    note:"Restoring never deletes anything. Keep the file private: it holds your whole ledger."},
  wrapped:{lead:"Your month or year as a short story, with a few surprises.",
    steps:[["Pick one","A month or a year that has entries."],["Watch it","It moves on by itself. Tap the right side for the next page, the left to go back, hold to stop."],
      ["Share it","The last page makes a picture. You choose where it goes."]],
    manage:[["Hide the amounts","Tap <b>Amounts</b> at the top. Only percentages and counts stay, in the picture too."],["See it again","It's always here in More. Home offers it at the end of a month."]],
    note:"Worked out on your phone. Nothing is sent anywhere."},
  lock:{lead:"A PIN or your fingerprint before MoTa opens on this phone.",
    steps:[["Choose a PIN","4 to 6 digits, typed twice, then <b>Turn on</b>."],["Use your finger","Where the phone can, <b>Fingerprint or face</b> opens it too. The PIN always works."],
      ["Say when","<b>Lock again</b> right away, or after you've been away for a while, up to an hour."]],
    manage:[["Change or turn off","Open this again and type your PIN first."],["Forgot the PIN","Signed in with Google: sign out on the lock screen. Your entries are safe in your account."],
      ["Wrong PIN","After 5 wrong tries it waits 30 seconds."]],
    note:"It's for this phone only. Without a Google sign-in, a forgotten PIN means erasing what's saved here."},
  notify:{lead:"A short note on your phone every night, even when MoTa is closed.",
    steps:[["Turn it on","<b>Every night</b>, then tap Allow when the phone asks."],["Pick the hour","Any hour from noon to 11 PM. An earlier hour is safer, because it can come late."],
      ["What it says","What you spent and earned today, what's left, and what's due tomorrow."]],
    manage:[["Hide the amounts","Turn off <b>Show amounts</b> to keep them off the lock screen."],["See one now","<b>Preview</b> sends one to this phone."],
      ["It also warns you","When a budget reaches 80% or goes over, and when the month's money may run out."]],
    note:"It needs a Google sign-in. Each phone is turned on by itself."},
  theme:{lead:"Four looks for the whole app: Olive, Plum, Orange and Pearl.",
    steps:[["Tap a dial","The colour goes round once and every page changes."],["Olive","Deep olive black with olive metal."],["Plum","Deep plum black with plum metal."],["Orange","Glossy black with orange metal."],["Pearl","White with silver metal, and each box in a soft colour of its own."]],
    manage:[["From any page","Tap the small palette at the top. The themes roll out like balls; tap one."],["On another device","Pick it there too. It's remembered on each one."]],
    note:"Only the look changes. Your entries stay as they are."},
  glow:{lead:"After sunset the dial goes dark and its marks glow, like a watch.",
    steps:[["After sunset","It starts and stops by itself with the evening."],["Always","The dial glows all day."],["Off","The dial never glows."]],
    manage:[["Change it","Tap the row: each tap goes to the next one."],["In Pearl","The dial stays silver, day and night."]],
    note:"The time of sunset comes from the date and your phone's time zone. Your location isn't asked."},
  light:{lead:"Light that runs over the metal when you tilt the phone.",
    steps:[["Tilt the phone","The light goes round the dial and across your account cards."],["On a computer","It follows the mouse."]],
    manage:[["Turn it on or off","Tap the row. An iPhone asks for permission first."],["Everything still","Turn on Reduce motion in the phone's settings, and nothing in MoTa moves."]],
    note:"The tilt is used only on the phone. It's never saved or sent."},
  sms:{lead:"A bKash, Nagad, Rocket, bank or card SMS becomes an entry.",
    steps:[["Copy the SMS","In your messages, press and hold it, then copy."],["Paste it here","Tap <b>Paste an SMS</b>. Your phone may ask to allow pasting."],
      ["Check it","The amount, the fee, the account and the date are filled in."],["Save","Nothing is saved before you tap it."]],
    manage:[["Something is wrong","Tap <b>Change</b> before saving, or edit the entry later."],["It didn't work","Hold the agent's message box and paste it there."]],
    note:"The SMS is read on your phone. It's never sent to the AI."},
  agent:{lead:"Write or say it in your own words, and MoTa does it.",
    steps:[["Say what happened","Like “aj lunch 250, rickshaw 60”, in Bangla, Banglish or English."],["Check the slip","It shows what it's about to save."],
      ["Save","Or <b>Change</b> it first. Nothing is saved until you say so."],["Ask anything","Like “e mashe khabare koto gelo?”"]],
    manage:[["Speak instead","Tap the mic. The button left of it switches between Bangla and English."],["See what it can do","<b>What I can do</b>, at the top, has examples to tap."],
      ["Change how it works","The button beside it opens <b>Agent settings</b>: reading aloud, and clearing the chat."]],
    note:"Only the message you type goes to the AI, not your ledger."},
  settings:{lead:"What you choose once and then leave alone.",
    steps:[["How it looks","Pick a theme. The rest of the app changes with it."],["How it works","<b>Choose features</b> adds and removes things. <b>Nightly summary</b> writes to your phone at night."],
      ["Safety","<b>App lock</b> asks for a PIN. <b>Backup and export</b> keeps a copy of your entries."]],
    manage:[["Find one quickly","Search in More finds these too, like “lock” or “backup”."]],
    note:"These are yours alone. Changing one never changes your entries."},
  features:{lead:"Turn on only what you use. The rest stays out of the way.",
    steps:[["Start from a set","<b>Student</b>, <b>Job</b> or <b>Business</b> ticks what people like you use. Change it, then save."],["Or pick one by one","Each switch turns one thing on or off."],
      ["Read about it first","The small i beside a name says how it works."]],
    manage:[["Something stays on","It has saved entries, so nothing you wrote is ever hidden."],["Another phone","Choose there too. What has saved entries is on by itself."]],
    note:"Turning something off never deletes anything."},
  // the add-ons
  live:{lead:"One bill that everyone adds to from their own phone.",
    steps:[["Invite","In a project, tap <b>Invite friends</b>. Send the code or the link."],
      ["Let them in","A friend signs in and asks to join. Nobody gets in until you tap <b>Allow</b>."],
      ["Add costs","Everyone adds what they paid, for all or only some people. Each cost says who added it."],
      ["Settle up","The one who pays taps <b>I paid</b>, the one who gets it taps <b>Got it</b>. Then it's settled."]],
    manage:[["Fix a cost","The person who added it, or the room's owner, can change or delete it."],
      ["People","The owner adds or removes someone in <b>People</b>. <b>Changes</b> lists what everyone did."],
      ["When it's over","At the bottom, <b>Close the room</b> keeps it to read. <b>Make it my own bill</b> takes it back. A member can leave; their costs stay."]],
    note:"Your own earnings, expenses and loans are never in a room."},
  livemess:{lead:"Everyone in the mess counts their own meals and sees their own bill.",
    steps:[["Invite the mess","In this month's mess, tap <b>Invite the mess</b> and send the code. Allow each person who asks."],
      ["Count meals","Each person counts their own until 10 PM, or the time you pick. A later change waits for someone's OK."],
      ["Add bazar and bills","Anyone can add them. A new cost waits until it's approved, then it's in the bill."],
      ["See the bill","Bazar goes by meals; rent, Bua and Wi-Fi equally. Everyone sees the rate and what they owe."]],
    manage:[["No MoTa","They stay in the mess by name, and anyone can count their meals."],
      ["Your rules","The owner taps <b>Edit</b> to pick who approves costs and until when meals can change."],
      ["Next month","<b>Start next month</b> closes this one and opens a new one with the same people. What's still owed can go along."]],
    note:"A mess you keep alone on one phone works as before."},
  work:{lead:"The boss gives an advance, the workers write what they spend, and the boss approves it.",
    steps:[["Start a job","More, <b>New job</b>: write its name and the advance, then send the workers the code."],
      ["Spend","Workers write each cost, like bus or food, from the team's money or their own. A photo can go along."],
      ["Approve","The boss taps <b>Approve</b> or <b>Refuse</b>, or asks about it. Only approved costs count."],
      ["Finish","<b>Job PDF</b> has the totals, each person, and every approved cost with its photo."]],
    manage:[["More money","<b>Give advance</b> adds more, to the team or to one person."],
      ["Your rules","In <b>Edit</b> the boss can ask for a photo with every cost, or hide workers' costs from each other."],
      ["When it's over","<b>Close the room</b> at the bottom. It stays there to read."]],
    note:"Your own earnings, expenses and loans are never in a room."},
  tuition:{lead:"Each student's classes and monthly fee, and who hasn't paid yet.",
    steps:[["Add a student","Write the name and the monthly fee, then tap how many classes a month: 8, 12, 16, 20 or your own number."],
      ["Tap each class","Tap the day on the calendar, or today's class with one tap. A second tap takes it off."],
      ["When they're all done","The student's card says <b>Collect payment</b>, and the count starts again. It goes on over the month's end."],
      ["Take the fee","When it comes, tap <b>Collected</b> or <b>Got it</b>, pick the account and save. It becomes an ordinary earning."],
      ["Ask for the fee","<b>Classes PDF</b> has every date and the fee; <b>Share</b> sends it on WhatsApp. <b>Send a reminder</b> writes a polite message."]],
    manage:[["Every month instead","No number under <b>Classes a month</b>: the fee is due every month, however many classes."],
      ["Someone you already teach","Tap <b>Edit</b>, pick the number and the day the count starts. Months before it stay as they were."],
      ["New fee","Tap <b>Edit</b>. It counts from this month; earlier months keep the old fee."],
      ["Times and clashes","<b>Schedule</b> has each class's day, time and the way between homes. It shows what clashes, and can put a day in order."],
      ["A break","<b>No fee this month</b> skips a month. <b>Not teaching now</b>, in Edit, ends the fees and keeps what's owed."]],
    note:"MoTa sends nothing by itself: you copy or share the message."},
  tuitionplan:{lead:"Who you teach on which day and at what time, and if you can get from one home to the next.",
    steps:[["Add the classes","Tap <b>Add class</b>: the student, the days of the week or <b>One day only</b>, the time and how long."],
      ["Write how far","Under Homes and the way, tap a student: the minutes or kilometres from your home and to the others."],
      ["See a clash","The day shows the way between classes. It turns red when two overlap, or the way takes longer than the gap."],
      ["Let it fit","<b>Arrange this day</b> puts the classes in an order with the least time on the way. You see it before you save."]],
    manage:[["A different day","Tap the class. <b>One day only</b> moves it once; the other weeks stay as they are."],
      ["Cancelled","Tap the class, then <b>No class today</b> or the date. The count doesn't change."],
      ["With the agent","Say \u201cAnika theke Mim er basa 20 minute\u201d or \u201cajker tuition gula shajao\u201d."]],
    note:"The ways are the ones you write, until the map is on. Kilometres alone are counted as 10 km an hour."},
  tuitionmap:{lead:"Turn on location and the map tells how long the way to a student's home takes, with the traffic.",
    steps:[["Say where they live","In <b>Schedule</b>, under Homes and the way, tap a student. The area with the city is enough; <b>Exact spot</b> is for when it isn't."],
      ["Get a free key","In Map settings tap <b>Get a free key</b>, sign in with your Gmail, then Get a Demo Key. It needs no card: a page that asks for one is the wrong page."],
      ["Turn it on","Tap <b>How long is the way now?</b>, paste the key, pick how you go and save. Then allow location."],
      ["See the time","The next class shows by itself: how long the way takes now, and when to leave or how late you'd be."]],
    manage:[["Without a key","<b>Google Maps</b> shows the way and the traffic there. It's free and needs nothing."],
      ["A day ahead","<b>Check the roads</b>, in Schedule, asks for the traffic at the hour of each class and counts the clashes with it."],
      ["Putting a day in order","In <b>Arrange this day</b>, tap <b>Take the way from the map</b>."],
      ["With the agent","Say \u201cAnika r basay jete ekhn kotokkhon lagbe?\u201d. It gets only the minutes, never the place."],
      ["The free limit","Google gives about 100 roads a day for a demo key, and can change that. MoTa asks only when you look."]],
    note:"It works while MoTa is open. Your place and the home go to Google Maps, without names. The times aren't kept."},
  claims:{lead:"What you paid for the office, until the money comes back.",
    steps:[["Mark the expense","Add an expense, tick <b>Office will pay back</b> and add a photo of the receipt."],
      ["It's kept apart","It leaves your account, but it isn't in your spending or your budgets."],
      ["Ask for it","<b>Send the list</b> writes every claim and the total as a message to share."],
      ["Money comes","Tap <b>Received</b>, tick what was paid and pick the account."]],
    manage:[["Only a part came","Open that claim and write the smaller amount. The rest keeps waiting."],
      ["They won't pay","Open the claim and make it your own cost. You can undo it."],
      ["An old expense","Edit it and tick <b>Office will pay back</b>."]],
    note:"Photos need Google sign-in and only you can open them. They aren't in the backup file."},
  tasks:{lead:"What you have to do, on its day, with who does it and what it may cost.",
    steps:[["Write it in one line","Like “bazar tomorrow 5 pm 500 taka”. The day, the time and the cost are read from it, in Bangla too."],
      ["Tap the circle when it's done","One that repeats comes back on its next day by itself."],
      ["Add more when you need it","<b>New</b> has steps to tick, a note, how often it repeats, and who does it."],
      ["If it cost something","When it's done, <b>Add expense</b> opens the form, already filled in."]],
    manage:[["Move it","Open a task: Today, Tomorrow or In a week. <b>Start</b> puts it under In progress."],
      ["Someone else does it","Write their name. <b>Ask</b> makes a message to send them."],
      ["In a live room","Everyone sees the room's tasks. Whoever it's for ticks it; its writer and the room's owner can change it."],
      ["A reminder at the exact time","<b>Google Calendar</b> puts it in your calendar, which reminds you."]],
    note:"Late and today's tasks are on Home, and in the nightly summary. No money is counted from a task."},
  shop:{lead:"Today's real profit, the courier's money and who still owes you.",
    steps:[["Write each sale","What the customer pays, the buying cost and the delivery cost. The profit shows while you type."],
      ["Add other costs","Facebook ads, packing, or <b>Other</b> for anything else, like shop rent. They come out of the profit."],
      ["Follow the parcel","It's on the way until you tap <b>Delivered</b>, or <b>It came back</b>."],
      ["Get the courier's money","<b>Courier money</b> shows who owes you and how late it is. When it pays, tick the parcels."]],
    manage:[["Take your pay","<b>Owner took</b> moves money to you as one earning. <b>Put money in</b> does the opposite."],
      ["A customer owes","They're under <b>Customers who owe</b>, with a reminder to send."],
      ["Buying goods","Save it as <b>Goods bought</b>. It comes out of the business's money, not the profit."],
      ["With partners","<b>Add partners</b> with each one's percent, and tap who paid each cost. <b>Partners</b> then shows who gives whom how much."]],
    note:"Business money is never mixed with your own earnings, spending or net worth."},
  agentmode:{lead:"The agent looks through your entries to answer bigger questions.",
    steps:[["Ask","Like “ei mashe eto khoroch keno holo?”, or two questions at once."],
      ["It looks things up","You see each real step, and how many AI calls the answer took. Five at most."],
      ["You check","Several changes come as one list. Untick what you don't want."],
      ["You confirm","Nothing is saved until you do."]],
    manage:[["Goes to Google","The names, amounts and notes your question needs. On the free tier Google may use them to improve its products."],["Tuition and business too","If you use those add-ons: your students, their fees and classes, and your sales, couriers and customers who owe."],
      ["Never goes","Entries from live rooms, and the text of an SMS."],
      ["Small messages","“lunch 250” works as before, and only that message is sent."]],
    note:"It works with the Gemini engine."},
  memory:{lead:"Short facts you asked the agent to remember, so you can write less.",
    steps:[["Tell it","Write “mone rekho mama = tea, 20, Cash”, or a habit or plan in your own words."],
      ["Say yes","It shows what it would keep. Nothing is kept until you tap <b>Remember</b>."],
      ["Write only “mama”","The usual entry comes up, with the amount marked as from memory. You still confirm it."]],
    manage:[["Change or delete","In Agent settings, <b>What I remember</b> lists them all."],
      ["Forget one","Write “bhule jao mama”. You can undo it."],
      ["Goes to Google","Only the facts a message needs. Don't keep a secret here; PINs and passwords are refused."],
      ["In your backup","They're in the backup file with your entries."]],
    note:"Comes with Agent mode. Up to 50, kept in your own account."}
};
const CSS=`
.ipop{position:fixed;inset:0;z-index:30}
.ishade{position:absolute;inset:0;background:var(--scrim);touch-action:none}
.icard{position:absolute;overflow:hidden;border-radius:26px;background:linear-gradient(180deg,var(--sheet-2) 0%,var(--sheet) 60%);color:var(--ink);box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 18%,transparent)}
.icard.still{box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 18%,transparent),0 26px 50px -18px var(--shade)}
.icard:focus{outline:none}.icard:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
.iin{max-height:inherit;overflow:auto;overscroll-behavior:contain;padding:20px 20px 18px;display:flex;flex-direction:column;gap:16px;scrollbar-width:none}.iin::-webkit-scrollbar{display:none}
.iin.more{-webkit-mask-image:linear-gradient(#000 calc(100% - 54px),transparent);mask-image:linear-gradient(#000 calc(100% - 54px),transparent)}
.iin h2{margin:0;font-size:21px;font-weight:540;letter-spacing:-.02em;line-height:1.2;color:var(--ink)}
.ilead{margin:5px 0 0;font-size:16px;line-height:1.4;color:color-mix(in srgb,var(--muted) 45%,var(--ink))}
.isteps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.isteps li{position:relative;display:grid;grid-template-columns:30px minmax(0,1fr);gap:0 13px;padding-bottom:13px}.isteps li:last-child{padding-bottom:0}
.isteps li::before{content:"";position:absolute;left:14.5px;top:32px;bottom:2px;width:1px;background:color-mix(in srgb,var(--ink) 20%,transparent)}.isteps li:last-child::before{display:none}
.isteps i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:14.5px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--metal-ink);background:var(--brush),var(--metal);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 3px 6px -2px var(--shade)}
.isteps b.h{display:block;font-size:16.5px;font-weight:560;line-height:1.25;padding-top:4px;color:var(--ink)}
.iin p.x,.iin dd{margin:2px 0 0;font-size:15px;line-height:1.42;color:color-mix(in srgb,var(--muted) 70%,var(--ink))}
.iin p.x b,.iin dd b{font-weight:560;color:var(--ink)}
.ihd{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 10px}.ihd .ilead{grid-column:1/-1}.ihd h2{align-self:center}
.ips{display:grid}.ips>*{grid-area:1/1;min-width:0}.ips>.off{visibility:hidden}
.iman{margin:0}.iman>div{padding:9px 0;border-top:1px solid var(--line)}.iman>div:first-child{border-top:0;padding-top:2px}
.iman dt{font-size:16px;font-weight:540;color:var(--ink)}
.ifoot{margin:0;padding-top:12px;border-top:1px solid var(--line);font-size:14.5px;line-height:1.42;color:var(--muted)}.ifoot b{font-weight:540;color:var(--ink)}
.ilit[hidden]{display:none}.ilit{position:absolute;display:grid;place-items:center;color:var(--metal-ink)}.ilit svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;border-radius:50%;background:var(--metal);box-shadow:var(--ivory)}
@media (min-width:640px){.iin{padding:24px 24px 20px}}`;
const EASE="cubic-bezier(.32,.72,0,1)",IN="cubic-bezier(.5,0,.6,1)",R=13;   // R: the "i" as a circle, where the card starts and ends
let cur=null;
const still=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
const html=(k,name,off)=>{const h=HOW[k],row=([t,x])=>`<div><dt>${t}</dt><dd>${x}</dd></div>`;
  return `<div class="ihd"><h2 id="iT">${name}</h2><button type="button" class="icon-btn" data-ix aria-label="Close">✕</button><p class="ilead">${h.lead}</p></div>
    <div class="seg" role="group" aria-label="Show"><button type="button" data-ip="0" aria-pressed="true">How it works</button><button type="button" data-ip="1" aria-pressed="false">Manage it</button></div>
    <div class="ips"><ol class="isteps">${h.steps.map(([t,x],i)=>`<li><i aria-hidden="true">${i+1}</i><div><b class="h">${t}</b><p class="x">${x}</p></div></li>`).join("")}</ol>
    <dl class="iman off">${h.manage.concat(off?[["Turn it off",k==="agentmode"?"In More, <b>Settings</b>, <b>Agent mode</b>. Or the button at the top of the Agent page.":"In More, <b>Settings</b>, <b>Choose features</b>."+(k==="agent"?"":" With saved entries it stays on, so nothing is hidden.")]]:[]).map(row).join("")}</dl></div>
    <p class="ifoot">${h.note}</p>`};
/* Where the card goes: under the "i" or over it, whichever has room for all of it. When neither has, it lies across the "i",
   with room left outside to tap */
function place(card,b){
  const m=12,gap=6,W=innerWidth,H=innerHeight,w=Math.min(W-2*m,400),cx=b.left+b.width/2,cy=b.top+b.height/2;
  card.style.width=w+"px";card.style.maxHeight=Math.min(H-2*m,H-88)+"px";const h=card.offsetHeight,x=Math.max(m,Math.min(W-m-w,cx-w*.5));
  const under=H-m-(cy+R+gap),over=cy-R-gap-m;let y,up=false;
  if(h<=under)y=cy+R+gap;
  else if(h<=over){y=cy-R-gap-h;up=true}
  else{y=Math.max(m,Math.min(H-m-h,cy-h/2));up=cy>y+h/2}
  card.style.left=x+"px";card.style.top=y+"px";
  return{x,y,w,h,up,cx,cy,covers:cy>y-R&&cy<y+h+R};
}
// the card, small enough to be the "i": moved over it and cut to its circle
function shut(g){
  const dy=Math.min(0,g.cy-R-g.y)+Math.max(0,g.cy+R-(g.y+g.h)),t=g.cy-R-g.y-dy,l=g.cx-R-g.x;
  return{transform:`translate3d(0,${dy}px,0)`,clipPath:`inset(${t}px ${g.w-l-2*R}px ${g.h-t-2*R}px ${l}px round ${R}px)`};
}
const glow=(x,b,g)=>{x.hidden=g.covers;Object.assign(x.style,{left:b.left+"px",top:b.top+"px",width:b.width+"px",height:b.height+"px"})};
const OPEN={transform:"translate3d(0,0,0)",clipPath:"inset(0px 0px 0px 0px round 26px)"};
// off: it can be turned off in Choose features
function open(btn,k,name,segs,off){
  if(cur)close(true);if(!HOW[k])return;
  if(!document.getElementById("infoCss")){const s=document.createElement("style");s.id="infoCss";s.textContent=CSS;document.head.appendChild(s)}
  const el=document.createElement("div");el.className="ipop";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","iT");
  el.innerHTML=`<div class="ishade"></div><div class="icard" tabindex="0"><div class="iin">${html(k,name,off)}</div></div>`;
  const b=btn.getBoundingClientRect();document.body.appendChild(el);
  const card=el.querySelector(".icard"),inn=el.querySelector(".iin"),g=place(card,b);
  const lit=document.createElement("span");lit.className="ilit";lit.setAttribute("aria-hidden","true");lit.innerHTML=btn.innerHTML;el.appendChild(lit);glow(lit,b,g);   // the "i" itself stays lit beside its card
  if(segs)segs(el);
  const more=()=>inn.classList.toggle("more",inn.scrollHeight-inn.clientHeight-inn.scrollTop>4);inn.addEventListener("scroll",more,{passive:true});more();   // a short screen: what's cut off fades out
  btn.setAttribute("aria-expanded","true");
  cur={el,card,inn,btn,k,g,lit};
  el.addEventListener("click",e=>{const p=e.target.closest("[data-ip]");if(!card.contains(e.target)||e.target.closest("[data-ix]"))return close();if(p)part(+p.dataset.ip,segs)});
  document.addEventListener("keydown",key,true);addEventListener("resize",moved);
  card.focus({preventScroll:true});
  const done=()=>card.classList.add("still");if(still())return done();
  const s=g.up?1:-1;   // the text comes from the side the "i" is on
  el.firstChild.animate([{opacity:0},{opacity:1}],{duration:320,easing:"ease-out"});
  card.animate([shut(g),OPEN],{duration:520,easing:EASE}).finished.then(done,()=>{});
  inn.animate([{transform:`translate3d(0,${s*g.h*.32}px,0)`,opacity:.2},{transform:"none",opacity:1}],{duration:560,easing:EASE});
}
// How it works or Manage it: they share one place, so the card keeps its size
function part(i,segs){
  const c=cur,[a,b]=c.el.querySelector(".ips").children,on=i?b:a,off=i?a:b;if(!on.classList.contains("off"))return;
  c.el.querySelectorAll("[data-ip]").forEach(x=>x.setAttribute("aria-pressed",String(+x.dataset.ip===i)));if(segs)segs(c.el);
  off.classList.add("off");on.classList.remove("off");if(!still())on.animate([{opacity:0,transform:`translate3d(${i?18:-18}px,0,0)`},{opacity:1,transform:"none"}],{duration:380,easing:EASE});
}
function close(now){
  if(!cur)return false;const c=cur;cur=null;
  document.removeEventListener("keydown",key,true);removeEventListener("resize",moved);
  // the page may have been drawn again under the card (a friend added a cost): the "i" is looked up again
  const btn=c.btn.isConnected?c.btn:[...document.querySelectorAll(`[data-info="${c.k}"]`)].find(x=>x.offsetWidth);
  if(btn){btn.setAttribute("aria-expanded","false");if(now!==true)btn.focus({preventScroll:true})}
  if(now===true||still()){c.el.remove();return true}
  c.el.inert=true;c.el.style.pointerEvents="none";c.card.classList.remove("still");
  const b=btn&&btn.getBoundingClientRect();if(b){c.g.cx=b.left+b.width/2;c.g.cy=b.top+b.height/2}
  const o={duration:380,easing:IN,fill:"forwards"};
  c.el.firstChild.animate([{opacity:1},{opacity:0}],o);
  c.inn.animate([{transform:"none",opacity:1},{transform:`translate3d(0,${(c.g.up?1:-1)*c.g.h*.42}px,0)`,opacity:.25}],o);
  const end=()=>{if(!c.el.isConnected)return;c.el.remove();if(btn&&btn.isConnected)btn.firstElementChild.animate([{transform:"scale(1)"},{transform:"scale(1.22)"},{transform:"scale(1)"}],{duration:320,easing:"ease-out"})};
  c.card.animate([OPEN,shut(c.g)],o).finished.then(end,end);setTimeout(end,600);
  return true;
}
// the window changed size (the keyboard went down, the phone was turned): the card goes along with its "i"
function moved(){
  const c=cur;if(!c)return;if(!c.btn.isConnected)return close(true);
  [c.el.firstChild,c.card,c.inn].forEach(x=>x.getAnimations().forEach(a=>a.finish()));const b=c.btn.getBoundingClientRect();c.g=place(c.card,b);glow(c.lit,b,c.g);
}
// first in line for the keys, so Esc closes only this and not the sheet under it, and Tab stays in here
function key(e){
  if(e.key==="Escape"){e.stopImmediatePropagation();e.preventDefault();close()}
  else if(e.key==="Tab"&&cur){e.preventDefault();const l=[cur.card,...cur.el.querySelectorAll("button")],i=l.indexOf(document.activeElement);l[(i+(e.shiftKey?-1:1)+l.length)%l.length].focus()}
}
return{open,close,HOW,get isOpen(){return!!cur}};
})();
