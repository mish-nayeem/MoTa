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
