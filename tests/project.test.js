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
