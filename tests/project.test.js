"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const PJ=require("../lib/project.js");

const EX={members:[{name:"Nayeem",pct:10},{name:"Noman",pct:25},{name:"Jinan",pct:null}],
  items:[{cat:"Transportation",label:"Uber",amount:870,paidBy:"Nayeem"},{cat:"Transportation",label:"Sabit",amount:240,paidBy:"Noman"},
    {cat:"Transportation",label:"Rickshaw",amount:60,paidBy:"Nayeem"},{cat:"Food",label:"Breakfast",amount:370,paidBy:"Nayeem"},
    {cat:"Food",label:"Breakfast",amount:150,paidBy:"Noman"},{cat:"Food",label:"Lunch",amount:1270,paidBy:"Nayeem"},
    {cat:"Food",label:"Cold drink",amount:70,paidBy:"Akbar"}]};

test("calc: percentages, the rest shared, a payer outside the split gets it back",()=>{
  const c=PJ.calc(EX);
  assert.equal(c.total,3030);assert.equal(c.mode,"percent");assert.equal(c.pctOk,true);assert.equal(c.count,7);
  assert.deepEqual(c.cats.map(k=>[k.name,k.total]),[["Transportation",1170],["Food",1860]]);
  const by=Object.fromEntries(c.rows.map(r=>[r.name,r]));
  assert.deepEqual([by.Nayeem.pct,by.Noman.pct,by.Jinan.pct,by.Akbar.pct],[10,25,65,0]);
  assert.deepEqual([by.Nayeem.paid,by.Noman.paid,by.Jinan.paid,by.Akbar.paid],[2570,390,0,70]);
  assert.deepEqual([by.Nayeem.share,by.Noman.share,by.Jinan.share,by.Akbar.share],[303,757.5,1969.5,0]);
  assert.equal(by.Akbar.member,false);
  assert.equal(c.rows.reduce((s,r)=>s+r.balP,0),0);
});

test("calc: equal split rounds to whole poisha and still adds up to the total",()=>{
  const c=PJ.calc({members:[{name:"A",pct:null},{name:"B",pct:null},{name:"C",pct:null}],items:[{cat:"Food",label:"x",amount:100,paidBy:"A"}]});
  assert.equal(c.mode,"equal");
  assert.equal(c.rows.reduce((s,r)=>s+r.shareP,0),10000);
  assert.deepEqual(c.rows.map(r=>r.shareP).sort(),[3333,3333,3334]);
});

test("calc: percentages that don't add up are flagged; names match regardless of case",()=>{
  const c=PJ.calc({members:[{name:"A",pct:60},{name:"B",pct:30}],items:[{cat:"Rent",label:"Rent",amount:1000,paidBy:"a"}]});
  assert.equal(c.pctOk,false);assert.equal(c.fixedPct,90);
  assert.equal(c.rows.length,2);assert.equal(c.rows[0].paid,1000);
});

test("settle: fewest payments, largest debts first, everyone ends even",()=>{
  const c=PJ.calc(EX),pay=PJ.settle(c.rows);
  assert.deepEqual(pay.map(p=>[p.from,p.to,p.amount]),[["Jinan","Nayeem",1969.5],["Noman","Nayeem",297.5],["Noman","Akbar",70]]);
  const bal=Object.fromEntries(c.rows.map(r=>[r.name,r.balP]));
  pay.forEach(p=>{bal[p.from]+=p.amountP;bal[p.to]-=p.amountP});
  assert.ok(Object.values(bal).every(v=>v===0));
  assert.deepEqual(PJ.settle(PJ.calc({members:[{name:"A",pct:null}],items:[{cat:"F",label:"x",amount:50,paidBy:"A"}]}).rows),[]);
});

test("parseMembers and describeSplit explain the split in plain words",()=>{
  const m=PJ.parseMembers("Nayeem 10, Noman 25%, Jinan , ");
  assert.deepEqual(m,[{name:"Nayeem",pct:10},{name:"Noman",pct:25},{name:"Jinan",pct:null}]);
  assert.deepEqual(PJ.describeSplit(m),{ok:true,text:"Split: Nayeem 10% · Noman 25% · Jinan 65%"});
  assert.deepEqual(PJ.describeSplit(PJ.parseMembers("A, B, C")),{ok:true,text:"Split equally: A 33.3% · B 33.3% · C 33.3%"});
  assert.equal(PJ.describeSplit(PJ.parseMembers("A 70, B 50")).ok,false);
  assert.match(PJ.describeSplit([]).text,/No one yet/);
});

const MESS={split:"meals",members:[{name:"Rafi",meals:30},{name:"Sabbir",meals:20},{name:"Nayeem",meals:50}],
  items:[{cat:"Bazar",label:"Bazar",amount:5000,paidBy:"Rafi"},{cat:"Bazar",label:"Bazar",amount:3000,paidBy:"Nayeem"},
    {cat:"Rent",label:"Rent",amount:9000,paidBy:"Nayeem",even:true}]};
test("mess: bazar is shared by meals (the meal rate), rent equally",()=>{
  const c=PJ.calc(MESS);
  assert.equal(c.mode,"meals");assert.equal(c.pctOk,true);
  assert.deepEqual([c.total,c.totalMeals,c.mealRate,c.evenEach],[17000,100,80,3000]);
  assert.deepEqual(c.rows.map(r=>[r.name,r.meals,r.share,r.paid,r.bal]),
    [["Rafi",30,5400,5000,-400],["Sabbir",20,4600,0,-4600],["Nayeem",50,7000,12000,5000]]);
  // shares always add up to the total, to the poisha
  const odd=PJ.calc({split:"meals",members:[{name:"A",meals:1},{name:"B",meals:1},{name:"C",meals:1}],items:[{amount:100,paidBy:"A"},{amount:0.01,paidBy:"B",even:true}]});
  assert.equal(odd.rows.reduce((s,r)=>s+r.shareP,0),odd.totalP);
});
test("mess: no meals written yet can't share the bazar; fixed costs still split",()=>{
  const none=PJ.calc({split:"meals",members:[{name:"A",meals:0},{name:"B"}],items:[{amount:300,paidBy:"A"}]});
  assert.equal(none.pctOk,false);assert.deepEqual(none.rows.map(r=>r.share),[0,0]);
  const fixed=PJ.calc({split:"meals",members:[{name:"A"},{name:"B"}],items:[{amount:300,paidBy:"A",even:true}]});
  assert.equal(fixed.pctOk,true);assert.deepEqual(fixed.rows.map(r=>r.bal),[150,-150]);
});
test("payments already made move the balances, and settle up only lists what's left",()=>{
  const c=PJ.calc(Object.assign({},MESS,{payments:[{from:"Sabbir",to:"Nayeem",amount:1000,date:"2026-12-10"},{from:"x",to:"x",amount:5},{from:"Rafi",to:"Nayeem",amount:0}]}));
  assert.deepEqual(c.rows.map(r=>[r.name,r.sent,r.got,r.bal]),[["Rafi",0,0,-400],["Sabbir",1000,0,-3600],["Nayeem",0,1000,4000]]);
  assert.equal(c.paidOut,1000);
  assert.deepEqual(PJ.settle(c.rows).map(t=>[t.from,t.to,t.amount]),[["Sabbir","Nayeem",3600],["Rafi","Nayeem",400]]);
  // paying everything that settle up asks for leaves everyone even
  const pays=PJ.settle(c.rows).map(t=>({from:t.from,to:t.to,amount:t.amount}));
  const done=PJ.calc(Object.assign({},MESS,{payments:[{from:"Sabbir",to:"Nayeem",amount:1000},...pays]}));
  assert.ok(done.rows.every(r=>r.balP===0));assert.deepEqual(PJ.settle(done.rows),[]);
  // works the same for an equal or % split
  const eq=PJ.calc({members:[{name:"A",pct:null},{name:"B",pct:null}],items:[{amount:100,paidBy:"A"}],payments:[{from:"b",to:"A",amount:50}]});
  assert.deepEqual(eq.rows.map(r=>r.bal),[0,0]);
});
test("mess: the members box reads meals, and the preview explains them",()=>{
  assert.deepEqual(PJ.parseMembers("Rafi 30, Sabbir 26.5, Nayeem","meals"),[{name:"Rafi",meals:30},{name:"Sabbir",meals:26.5},{name:"Nayeem",meals:0}]);
  assert.equal(PJ.membersText(MESS),"Rafi 30, Sabbir 20, Nayeem 50");
  assert.equal(PJ.membersText({members:[{name:"A",pct:10},{name:"B",pct:null}]}),"A 10, B");
  assert.equal(PJ.describeSplit(PJ.parseMembers("Rafi 30, Sabbir 26.5","meals"),"meals").text,"By meals: Rafi 30 · Sabbir 26.5 (56.5 meals)");
  assert.match(PJ.describeSplit(PJ.parseMembers("Rafi, Sabbir","meals"),"meals").text,/^By meals: Rafi · Sabbir\. Write each person's meals/);
});

test("mess by day: + and − change that day and the month total; Edit keeps the days",()=>{
  let m=[{name:"Rafi",meals:30},{name:"Sabbir",meals:0}];
  m=PJ.stepMeal(m,1,"2026-12-14",1);m=PJ.stepMeal(m,1,"2026-12-14",1);m=PJ.stepMeal(m,0,"2026-12-13",1);
  m=PJ.stepMeal(m,1,"2026-12-13",-1);   // nothing logged that day: no change
  assert.deepEqual(m,[{name:"Rafi",meals:31,days:{"2026-12-13":1}},{name:"Sabbir",meals:2,days:{"2026-12-14":2}}]);
  assert.deepEqual(PJ.stepMeal(m,1,"2026-12-14",-2)[1],{name:"Sabbir",meals:0,days:{}});
  assert.equal(PJ.stepMeal(m,0,"2026-12-13",0.5)[0].meals,31.5);
  const d=PJ.mealDays({members:m});
  assert.deepEqual(d.rows,[{date:"2026-12-14",counts:[0,2],total:2},{date:"2026-12-13",counts:[1,0],total:1}]);
  // Rafi's first 30 were typed as a total, not by day
  assert.deepEqual([d.logged,d.other,d.hasOther,d.totals],[[1,2],[30,0],true,[31,2]]);
  const merged=PJ.mergeMembers(m,PJ.parseMembers("rafi 40, Nayeem","meals"));
  assert.deepEqual(merged,[{name:"rafi",meals:40,days:{"2026-12-13":1}},{name:"Nayeem",meals:0}]);
});
test("next month: same people at 0 meals, fixed bills copied, dues carried over and the old month settled",()=>{
  assert.equal(PJ.nextMonthStart("2026-12-05"),"2027-01-01");assert.equal(PJ.nextMonthStart("2026-05-31"),"2026-06-01");
  assert.equal(PJ.nextName("Basa December 2026","2027-01-01"),"Basa January 2027");
  assert.equal(PJ.nextName("Basa dec","2027-01-01"),"Basa January");
  assert.equal(PJ.nextName("Green House","2027-01-01"),"Green House January");
  const p=Object.assign({name:"Basa December",date:"2026-12-01"},MESS,{payments:[{from:"Sabbir",to:"Nayeem",amount:1000}]});
  const r=PJ.startNextMonth(p,{now:1,today:"2026-12-31"});
  assert.deepEqual(r.next.members,[{name:"Rafi",meals:0},{name:"Sabbir",meals:0},{name:"Nayeem",meals:0}]);
  assert.deepEqual([r.next.name,r.next.date,r.next.split],["Basa January","2027-01-01","meals"]);
  assert.deepEqual(r.next.items,[{cat:"Rent",label:"Rent",amount:9000,paidBy:"Nayeem",even:true}]);
  assert.deepEqual(r.owed.map(t=>[t.from,t.to,t.amount]),[["Sabbir","Nayeem",3600],["Rafi","Nayeem",400]]);
  // the new month starts where the old one ended (plus January's rent); the old one is now even
  const n=PJ.calc(Object.assign({},r.next,{items:[]}));
  assert.deepEqual(n.rows.map(x=>[x.name,x.bal,x.carry,x.sent,x.got]),[["Rafi",-400,-400,0,0],["Sabbir",-3600,-3600,0,0],["Nayeem",4000,4000,0,0]]);
  const old=PJ.calc(Object.assign({},p,{payments:[...p.payments,...r.moved]}));
  assert.ok(old.rows.every(x=>x.balP===0));assert.deepEqual(PJ.settle(old.rows),[]);
  assert.equal(old.paidOut,1000);   // moved dues aren't payments
  assert.deepEqual(old.rows.map(x=>x.moved),[400,3600,-4000]);
  // unticked: nothing copied or carried
  const bare=PJ.startNextMonth(p,{copyBills:false,carry:false,name:"Jan",date:"2027-01-02"});
  assert.deepEqual([bare.next.items,bare.next.payments,bare.moved,bare.next.name,bare.next.date],[[],[],[],"Jan","2027-01-02"]);
});
test("mess summary: meal rate, bills, each person, and who pays whom",()=>{
  const tk=n=>"৳"+(Math.round(n*100)/100).toLocaleString("en-IN");
  const p=Object.assign({name:"Basa December"},MESS,{payments:[{from:"Sabbir",to:"Nayeem",amount:1000}]});
  assert.equal(PJ.messSummary(p,tk),["Basa December · mess summary","Meal rate: ৳80 (৳8,000 bazar ÷ 100 meals)","Fixed bills: ৳9,000, ৳3,000 each (Rent ৳9,000)","",
    "Rafi: 30 meals, cost ৳5,400, put in ৳5,000 → owes ৳400","Sabbir: 20 meals, cost ৳4,600, put in ৳1,000 → owes ৳3,600","Nayeem: 50 meals, cost ৳7,000, put in ৳11,000 → gets back ৳4,000","",
    "To settle:","Sabbir → Nayeem: ৳3,600","Rafi → Nayeem: ৳400"].join("\n"));
  const next=PJ.startNextMonth(p,{now:1}).next;
  assert.match(PJ.messSummary(next,tk),/Rafi: 0 meals, cost ৳3,000, put in ৳0, last month owed ৳400 → owes ৳3,400/);
});

test("one cost paid by several people: each part is credited, a name without an amount takes the rest, wrong totals are caught",()=>{
  const L=(pb,a,o)=>{const r=PJ.payersOf(pb,a,o);return[r.ok,r.list.map(x=>x.name+" "+x.P/100+(x.rest?" rest":"")).join(", "),r.msg||""]};
  assert.deepEqual(L("Noman 500, Nayeem 300",800,{strict:true}),[true,"Noman 500, Nayeem 300",""]);
  assert.deepEqual(L("Noman 500, Nayeem",800,{strict:true}),[true,"Noman 500, Nayeem 300 rest",""]);
  assert.deepEqual(L("Noman, Nayeem, jisan",800,{strict:true}),[true,"Noman 266.67 rest, Nayeem 266.67 rest, jisan 266.66 rest",""]);
  assert.deepEqual(L("নোমান ৫০০, Nayeem ৩০০ টাকা",800,{strict:true}),[true,"নোমান 500, Nayeem 300",""]);
  assert.deepEqual(L("Noman 500 tk, noman 300",800,{strict:true}),[true,"Noman 800",""]);
  assert.deepEqual(L("Noman",800,{strict:true}),[true,"Noman 800",""]);
  assert.deepEqual(L("",800,{strict:true}),[true,"",""]);
  assert.deepEqual(L("Noman 500",800,{strict:true}),[false,"Noman 500","Noman paid ৳500 of ৳800. Add who paid the other ৳300, after a comma."]);
  assert.deepEqual(L("Noman 900",800,{strict:true})[2],"Noman paid ৳900, more than the ৳800 cost.");
  assert.deepEqual(L("Noman 500, Nayeem 200",800,{strict:true})[2],"The parts add up to ৳700, but the cost is ৳800. Add the other ৳100 to someone, or leave one name without an amount to take the rest.");
  assert.deepEqual(L("Noman 500, Nayeem 400",800,{strict:true})[2],"The parts add up to ৳900, more than the ৳800 cost.");
  assert.deepEqual(L("Room 3",800),[true,"Room 3 800",""]);   // a saved name that ends in a number stays one name
  // who pays whom: Lunch 800 shared by three, Noman paid 500 and Nayeem 300
  const p={members:PJ.parseMembers("Nayeem, Noman, Jisan"),items:[{cat:"Food",label:"Lunch",amount:900,paidBy:"Noman 500, Nayeem 400"}]};
  const c=PJ.calc(p);
  assert.deepEqual(c.rows.map(r=>[r.name,r.share,r.paid,r.bal]),[["Nayeem",300,400,100],["Noman",300,500,200],["Jisan",300,0,-300]]);
  assert.deepEqual(PJ.settle(c.rows).map(t=>t.from+" → "+t.to+" "+t.amount),["Jisan → Noman 200","Jisan → Nayeem 100"]);
  // a mess: bazar paid by two, shared by meals
  const m={split:"meals",members:[{name:"Rafi",meals:10},{name:"Sabbir",meals:10}],items:[{cat:"Bazar",label:"Bazar",amount:1000,paidBy:"Rafi 700, Sabbir 300"}]};
  assert.deepEqual(PJ.calc(m).rows.map(r=>[r.name,r.paid,r.bal]),[["Rafi",700,200],["Sabbir",300,-200]]);
});
