/* MoTa's own map, More → About the app: a flow chart of every feature and what it does to Left this month and Net worth,
   the same things one by one with a small chart each, and the ones people mix up. Loaded when the page opens
   (index.html keeps only the row in More).
   N has the features and what each does to the two totals, E has the ways between them. Both charts and every sentence
   about a connection come from E, so they can't say different things. How to use a feature comes from lib/info.js. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAbout=factory()})(this,function(){
"use strict";
// the parts of the map, top to bottom: [name on the map, name on its button, metal, colour of its lines, tiles in a row]
const G={
  write:["You write it","Write it","steel","#C3CDD4",4],
  shared:["Shared and work, kept apart","Shared and work","plum","#D3A9E0",4],
  entry:["It becomes an entry","Entries","emerald","#74D6A2",4],
  acct:["The balance follows","Accounts","teal","#62D2CF",3],
  total:["The two totals","Totals","orange","#FFA45C",2],
  watch:["MoTa keeps an eye on it","Watches","bronze","#E5B07A",3],
  read:["Look back at it","Look back","indigo","#ACB0FA",5],
  look:["Never touches your money","Look and lock","graphite","#AEB6BC",5]};
/* a feature: g part, n name, s name on the map when that's shorter, ic icon, m metal and c line colour when they aren't its
   part's, how its text in lib/info.js, feat the switch it needs, map:0 not on the big map (it's part of another tile),
   L and W: what it does to Left this month and to Net worth, as [sign, words]. Signs: + up, - down, * depends, 0 no change */
const SAME=[["0","No change. It only reads."],["0","No change. It only reads."]],LOOK=[["0","Nothing to do with money."],["0","Nothing to do with money."]],
  LATER=[["0","No change, until you add your share as an expense."],["0","No change, until you add your share."]],
  HOLDS=[["0","No change. Left counts entries, not balances."],["+","Its balance is part of it."]],AS=[["*","As the entry you write."],["*","As the entry you write."]];
const N={
  plus:{g:"write",n:"+ button",ic:"plus",T:AS,lead:"The quickest way to write something down, from any page.",steps:[["Tap +","It's in the middle of the bar at the bottom."],["Pick what happened","Expense, earning, loan, and a project or a transfer."],["Fill in the form","The amount, the date and the account. Then <b>Save</b>."]]},
  agent:{g:"write",n:"Agent & voice",s:"Agent",ic:"agent",how:"agent",feat:"agent",T:AS},
  sms:{g:"write",n:"Paste an SMS",s:"Paste SMS",ic:"sms",how:"sms",feat:"agent",T:AS},
  due:{g:"write",n:"Every month",ic:"month",how:"due",T:[["0","No change until its day, when you tap Add."],["0","No change until it's added."]]},
  project:{g:"shared",n:"Projects & Split bill",s:"Projects",ic:"project",how:"project",T:LATER},
  live:{g:"shared",n:"Live rooms",ic:"live",how:"live",feat:"live",T:LATER},
  mess:{g:"shared",n:"Mess & meals",s:"Mess",ic:"mess",how:"mess",feat:"mess",T:LATER},
  livemess:{g:"shared",n:"Live mess",ic:"livemess",how:"livemess",feat:"livemess",T:LATER},
  work:{g:"shared",n:"Work rooms",ic:"work",how:"work",feat:"work",T:[["0","No change. A job has its own money."],["0","No change. A job has its own money."]]},
  tuition:{g:"shared",n:"Tuition",ic:"tuition",how:"tuition",feat:"tuition",T:[["+","Goes up when you take a fee."],["+","Goes up when the fee goes into an account."]]},
  tuitionplan:{g:"shared",n:"Tuition schedule",s:"Schedule",ic:"tuition",how:"tuitionplan",feat:"tuition",map:0,T:[["0","No change. It's only days and times."],["0","No change. It's only days and times."]]},
  tuitionmap:{g:"shared",n:"Map and traffic",s:"Map",ic:"tuition",how:"tuitionmap",feat:"tuition",map:0,T:[["0","No change. It's only the time on the way."],["0","No change. It's only the time on the way."]]},
  shop:{g:"shared",n:"Online business",s:"Online business",ic:"shop",how:"shop",feat:"shop",T:[["0","No change, until you take money out for yourself."],["0","No change. The business's money isn't yours until you take it."]]},
  tasks:{g:"shared",n:"Tasks",ic:"tasks",how:"tasks",feat:"tasks",T:[["0","No change. What it may cost is only a guess."],["0","No change, until you add what it cost."]]},
  claims:{g:"shared",n:"Office claims",ic:"claims",how:"claims",feat:"claims",T:[["0","No change. It isn't your own spending."],["0","Stays the same: it left your account, and the office owes you the same."]]},
  expense:{g:"entry",n:"Expense",ic:"expense",m:"wine",c:"#FF8E96",how:"expense",T:[["-","Goes down by the amount."],["-","Goes down too, when you pick the account you paid from."]]},
  earning:{g:"entry",n:"Earning",ic:"earning",m:"emerald",c:"#74D6A2",how:"earning",T:[["+","Goes up by the amount."],["+","Goes up too, when you pick the account it came into."]]},
  transfer:{g:"entry",n:"Transfer",ic:"transfer",m:"sapphire",c:"#7FBAFF",how:"transfer",feat:"acct",T:[["0","No change. Only a fee counts as spent."],["0","No change. Only a fee takes a little away."]]},
  loan:{g:"entry",n:"Loan",ic:"loan",m:"gold",c:"#EDD08A",how:"loan",T:[["0","No change, unless you turn on Count loans in Left."],["0","Stays the same when you pick the account: the money moves, and just as much is owed."]]},
  cashout:{g:"entry",n:"Cash out",ic:"cashout",m:"sapphire",c:"#7FBAFF",how:"cashout",feat:"mfs",map:0,T:[["-","Only the fee goes down."],["-","Only the fee goes down. The cash is still yours."]]},
  paybill:{g:"entry",n:"Pay card bill",ic:"paybill",m:"sapphire",c:"#7FBAFF",how:"paybill",feat:"card",map:0,T:[["0","No change. What you bought was counted that day."],["0","No change. The bank goes down, and so does the due."]]},
  cash:{g:"acct",n:"Cash",ic:"cash",how:"cash",feat:"cash",T:HOLDS},
  mfs:{g:"acct",n:"Mobile banking",ic:"mfs",how:"mfs",feat:"mfs",T:HOLDS},
  bank:{g:"acct",n:"Bank",ic:"bank",how:"bank",feat:"bank",T:HOLDS},
  savings:{g:"acct",n:"Savings & FDR",ic:"savings",how:"savings",feat:"savings",T:HOLDS},
  card:{g:"acct",n:"Credit card",ic:"card",how:"card",feat:"card",T:[["0","No change by itself. What you buy with it counts that day."],["-","What's due on it is taken off."]]},
  emi:{g:"acct",n:"EMI",ic:"emi",how:"emi",feat:"emi",T:[["0","No change. Installments aren't in Spent."],["-","What's still to pay is taken off."]]},
  left:{g:"total",n:"Left this month",ic:"left",how:"home",lead:"What you earned this month minus what you spent. It's the big number on Home.",f:"Earned − Spent"},
  net:{g:"total",n:"Net worth",ic:"all",m:"olive",c:"#C9DD9B",how:"accounts",lead:"Everything you have, plus what people owe you, minus everything you owe.",f:"What you have − what you owe"},
  scale:{g:"watch",n:"Day by day",ic:"scale",how:"scale",T:SAME},
  week:{g:"watch",n:"This week",ic:"week",how:"week",T:SAME},
  runout:{g:"watch",n:"Money running out",s:"Running out",ic:"runout",how:"runout",T:SAME},
  budget:{g:"watch",n:"Budgets",ic:"budget",how:"budget",T:SAME},
  soon:{g:"watch",n:"Coming up",ic:"bell",how:"due",T:SAME,lead:"What has to be paid or comes back soon, on Home before its day.",steps:[["It comes by itself","Card bills, EMI installments, loans with a return date and what repeats every month."],["Do it from there","Pay the bill, add the entry or skip it for this month."]]},
  goal:{g:"watch",n:"Savings goals",ic:"goal",how:"goal",T:[["0","No change. A goal only counts."],["0","No change. No money moves."]]},
  history:{g:"read",n:"Full history",s:"History",ic:"history",how:"history",T:SAME},
  wrapped:{g:"read",n:"Wrapped",ic:"wrapped",how:"wrapped",T:SAME},
  notify:{g:"read",n:"Nightly summary",s:"Nightly",ic:"moon",how:"notify",T:SAME},
  backup:{g:"read",n:"Backup and export",s:"Backup",ic:"backup",how:"backup",T:SAME},
  agentmode:{g:"read",n:"Agent mode",ic:"agentmode",how:"agentmode",feat:"agentmode",T:[["0","No change until you confirm something."],["0","No change until you confirm something."]]},
  memory:{g:"read",n:"What the agent remembers",s:"Memory",ic:"memory",how:"memory",feat:"agentmode",T:[["0","No change. It only remembers words."],["0","No change. It only remembers words."]]},
  theme:{g:"look",n:"Theme",ic:"theme",how:"theme",T:LOOK},
  glow:{g:"look",n:"Night glow",ic:"moon",how:"glow",T:LOOK},
  light:{g:"look",n:"Moving light",ic:"light",how:"light",T:LOOK},
  lock:{g:"look",n:"App lock",ic:"lock",how:"lock",T:LOOK},
  settings:{g:"look",n:"Settings",ic:"gear",how:"settings",T:LOOK},
  features:{g:"look",n:"Choose features",s:"Features",ic:"features",how:"features",T:LOOK}};
/* the ways: [from, to, sign, what happens, how it's drawn]. "@acct" is a whole part of the map.
   m: on the map before anything is tapped (the others show when one of their ends is tapped). net: ways of the same net share
   one line. side: which edge of the map a long way goes along. d: dashed, it happens only when you do it. */
const FEE="Only the fee is written as an expense, called Transaction fee.";
const E=[
  ["plus","@entry","","Writes an earning, an expense, a loan or a transfer.",{m:1,net:"write",side:"l",x:["cashout","paybill"]}],
  ["agent","@entry","","Turns your words into an entry of any kind, once you save it.",{m:1,net:"write",side:"l"}],
  ["sms","@entry","","Turns a bKash, Nagad, bank or card SMS into an earning, an expense or a transfer.",{m:1,net:"write",side:"l",x:["loan"]}],
  ["due","@entry","","On its day, <b>Add</b> writes it as an expense or an earning.",{m:1,net:"write",side:"l",x:["loan","transfer","cashout","paybill"]}],
  ["project","live","","<b>Invite friends</b> turns a project into a room everyone adds to.",{}],
  ["mess","livemess","","<b>Invite the mess</b> turns this month into a live mess.",{}],
  ["project","expense","-","Its costs aren't your own spending. Your share counts once you add it as an expense.",{m:1,net:"share",side:"l",d:1}],
  ["live","expense","-","When the room is closed, MoTa offers to add your share to your expenses.",{m:1,net:"share",side:"l",d:1}],
  ["mess","expense","-","Your mess bill counts once you add it as an expense.",{m:1,net:"share",side:"l",d:1}],
  ["livemess","expense","-","When the month is closed, MoTa offers to add your bill to your expenses.",{m:1,net:"share",side:"l",d:1}],
  ["tuitionplan","tuition","","A class on the schedule is counted when you tap it.",{}],
  ["tuitionmap","tuitionplan","","The map gives the time on the way, with the traffic.",{}],
  ["tuition","earning","+","<b>Got it</b> saves a fee as an ordinary earning.",{m:1}],
  ["shop","earning","+","<b>Owner took</b> brings money home as one earning of yours.",{m:1,d:1}],
  ["shop","expense","-","<b>Put money in</b> is saved as one expense of yours.",{d:1}],
  ["tasks","expense","-","When a task is done, <b>Add expense</b> saves what it cost.",{m:1,d:1}],
  ["claims","loan","","It's kept as money the office owes you, until it comes back.",{m:1}],
  ["transfer","expense","-",FEE,{}],
  ["cashout","expense","-",FEE,{x:["expense"]}],
  ["expense","@acct","-","The account in <b>Paid from</b> goes down. On a card, what's due goes up.",{m:1}],
  ["earning","@acct","+","The account in <b>Received in</b> goes up.",{m:1}],
  ["transfer","@acct","*","One account goes down, the other goes up.",{m:1}],
  ["loan","@acct","*","Money you lend leaves the account, and comes back with each payment. Money you borrow does the opposite.",{m:1}],
  ["mfs","cashout","","The money comes from here.",{}],
  ["cashout","cash","+","The amount goes into your cash.",{}],
  ["bank","paybill","","The money comes from here, or from your mobile banking.",{}],
  ["paybill","card","","What's due on the card goes down.",{}],
  ["expense","left","-","Every expense comes off what's left.",{m:1,side:"l"}],
  ["earning","left","+","Every earning adds to what's left.",{m:1,side:"l"}],
  ["loan","left","*","Only when <b>Count loans in Left</b> is on, at the bottom of the Loans page.",{side:"l",d:1}],
  ["loan","net","*","What people owe you is added. What you owe is taken off.",{m:1,side:"r"}],
  ["cash","net","+","Its balance is added.",{g:"@acct"}],["mfs","net","+","Its balance is added.",{g:"@acct"}],["bank","net","+","Its balance is added.",{g:"@acct"}],
  ["savings","net","+","Its balance is added, like any other account.",{g:"@acct"}],
  ["card","net","-","What's due on it is taken off.",{g:"@acct"}],
  ["emi","net","-","All the installments still to pay are taken off.",{g:"@acct"}],
  ["@acct","net","+","Balances and savings are added. Card dues and EMI are taken off.",{m:1}],
  ["emi","card","-","An EMI on a card adds one installment to what's due each month.",{}],
  ["card","soon","","The bill shows on Home in the last 7 days before you must pay.",{side:"r"}],
  ["emi","soon","","The next installment shows 3 days before.",{side:"r"}],
  ["loan","soon","","A loan with a return date shows when it's near.",{side:"r"}],
  ["due","soon","","Rent, salary and the like show up when their day is near.",{side:"r"}],
  ["left","@watch","","Your spending and what's left are watched all month.",{m:1}],
  ["expense","scale","","Each day's spending is one mark on the ruler.",{side:"l"}],
  ["expense","week","","This week's spending beside the same days of last week.",{side:"l"}],
  ["expense","budget","","Each expense fills the budget of its kind.",{side:"l"}],
  ["left","runout","","Finds the day when what's left would reach zero.",{}],
  ["due","runout","","Bills still to come this month are counted in.",{side:"r"}],
  ["left","notify","","Tells you every night what's left.",{side:"l"}],
  ["budget","notify","","A budget at 80% or over its limit comes as a notification too.",{}],
  ["runout","notify","","The warning can come as a notification, once a month.",{}],
  ["soon","notify","","What's due tomorrow is in it.",{}],
  ["@entry","@read","","Every entry you saved can be read again.",{m:1,side:"r"}],
  ["@entry","history","","Every earning, expense and loan, as a list, a PDF or for Excel.",{g:"@read",side:"r"}],
  ["@entry","wrapped","","A month or a year of them, told as a story.",{g:"@read",side:"r"}],
  ["@entry","backup","","A copy of all of them that you keep.",{g:"@read",side:"r"}],
  ["@entry","agentmode","","Looks through them to answer a bigger question.",{g:"@read",side:"r"}],
  ["memory","agentmode","","Tells it what your own words mean, only when a message needs it.",{}]];
/* the ones people mix up: [question, [one, when], [other, when], what to remember] */
const W=[
  ["Left this month or Net worth?",["left","This month only: what you earned minus what you spent. It starts again on the 1st."],["net","Everything you have and are owed, minus what you owe. It goes on from month to month."],"Put money in savings and neither one changes. Buy a phone and both go down."],
  ["Transfer or Expense?",["transfer","Both accounts are yours. The money only changes its place."],["expense","It went to a shop or a person, and it's gone."],"Cash out and a card bill are transfers. Only the fee is spent."],
  ["Loan or Expense?",["loan","It comes back, or you have to give it back."],["expense","It won't come back."],"A loan you take isn't an earning either."],
  ["Card bill: when is it counted?",["expense","The day you buy. Pick the card in Paid from: Spent goes up, and so does what's due."],["paybill","The day you pay the bill. Money goes from your bank to the card, and nothing is spent again."],"So the same thing is never counted twice."],
  ["Savings goal or Savings account?",["goal","To see how near you are to one thing. It only counts."],["savings","Where the money really is: DPS, FDR or a savings account. It's part of your net worth."],"Use both: transfer the money, then add the same amount to the goal."],
  ["EMI or Every month?",["emi","Something you bought and are paying off. It ends, and it isn't in Spent."],["due","Rent, salary, internet. It comes every month and is saved as an expense or an earning."],"Both show on Home before their day."],
  ["Office claim or Loan?",["claims","You paid for the office. It keeps the receipt and makes the list to send."],["loan","You lent to a person, or borrowed from one."],"Neither is your own spending, and net worth counts both."],
  ["Project or Live room?",["project","You write down every cost, on your phone."],["live","Everyone adds their own costs, each from their own phone."],"Start with a project. You can invite friends to it any time."],
  ["Mess or Live mess?",["mess","One person counts everyone's meals and bazar."],["livemess","Everyone counts their own meals and sees their own bill."],"The meal rate is worked out the same way in both."],
  ["Business partners or Split bill?",["shop","Partners of a business that sells. Its costs are shared by percent, beside its profit."],["project","One trip, event or bill with friends, with a total of its own."],"Both show who gives whom how much."],
  ["Online business or Earning?",["shop","What customers pay, what goods and delivery cost. It has its own totals."],["earning","What you take home from it."],"Owner took writes that earning for you, so it's counted once."],
  ["Agent or Agent mode?",["agent","Writes entries and answers short questions. Only your message is sent."],["agentmode","For bigger questions. It looks through your entries, so what it reads goes to Google."],"Both save nothing until you say so."],
  ["Micro or Macro?",["expense","Micro: small things of a day together, like 20+300+40."],["expense","Macro: one big bill, like rent or a fee."],"They count the same in Spent. It only keeps your list tidy."]];
const part=k=>k[0]==="@"?k.slice(1):"",colorOf=k=>part(k)?G[part(k)][3]:N[k].c||G[N[k].g][3],metalOf=k=>part(k)?G[part(k)][2]:N[k].m||G[N[k].g][2];
/* every way in or out of one feature: {e, out, k: what's at the other end}. An entry shares the ways of all entries, and an
   account those of all accounts, but not the ones that leave it out (x), and not twice (g: said again for one of a part) */
function ways(k){
  const g=N[k].g,mine="@"+g,shares=(g==="entry"||g==="acct")&&k!=="emi",out=[];
  for(const e of E){const o=e[4],skip=(o.x||[]).includes(k);if(skip)continue;
    if(e[1]===k&&!o.g||e[1]===k&&g==="read")out.push({e,out:false,k:e[0]});else if(e[0]===k)out.push({e,out:true,k:e[1]});
    else if(shares&&e[1]===mine)out.push({e,out:false,k:e[0]});else if(shares&&e[0]===mine&&!o.g&&g==="entry")out.push({e,out:true,k:e[1]})}
  return out;
}
// what the buttons over the map light up: the features, and the ways between them
/* the same for reading: {k, out, s: sign, t: words, d: only when you do it}. The four ways to write an entry are told as one,
   and so are the shared bills that wait for your share */
function told(k){
  const l=[],lone=!["write","shared"].includes(N[k].g),names=a=>a.length>1?a.slice(0,-1).join(", ")+" or "+a[a.length-1]:a[0];
  const WAY={plus:"the + button",agent:"the agent",sms:"a pasted SMS",due:"what repeats every month"},all=ways(k);
  for(const x of all){const net=lone&&!x.out&&x.e[4].net,p=net==="write"?"@write":net==="share"?"@shared":"";
    if(!p)l.push({k:x.k,out:x.out,s:x.e[2],t:x.e[3],d:x.e[4].d});
    else if(!l.some(y=>y.k===p))l.push(p==="@write"?{k:p,out:false,s:"",t:"You write it with "+names(all.filter(y=>y.e[4].net==="write").map(y=>WAY[y.k]))+"."}
      :{k:p,out:false,s:"-",d:1,t:"Your share of a project, a live room or the mess counts once you add it as an expense."})}
  return l;
}
const VIEWS=[["all","Everything","Tap anything to see what it's connected to, and what it does to the two totals."],
  ["left","Left this month","Only an <b>expense</b> and an <b>earning</b> change it. Accounts, transfers and loans don't."],
  ["net","Net worth","What's in your accounts, and loans both ways. Card dues and EMI come off."],
  ["apart","Kept apart","These have money of their own. It isn't yours until you add your share or take it."]];
const inView={left:["left","expense","earning","tuition","shop","project","live","mess","livemess","tasks"],net:["net","expense","earning","transfer","loan","claims","cash","mfs","bank","savings","card","emi","@acct"],apart:["project","live","mess","livemess","work","shop","expense","earning"]};
const wayIn=(v,e)=>v==="left"?["left"].includes(e[1])&&["expense","earning"].includes(e[0])||e[4].d&&["expense","earning"].includes(e[1])||e[0]==="tuition":
  v==="net"?e[1]==="net"&&!e[4].g||e[1]==="@acct"||e[0]==="claims":v==="apart"?!!e[4].d&&["expense","earning"].includes(e[1]):false;
return{G,N,E,W,VIEWS,inView,wayIn,part,colorOf,metalOf,ways,told};
});
