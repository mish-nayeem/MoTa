// Unit tests for lib/history.js: statement rows, period/type filters, totals and grouping.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const H=require("../lib/history.js");

const E=[
  {id:"e1",type:"earning",date:"2026-11-30",amount:45000,desc:"Salary",party:"Office",createdAt:1},
  {id:"e2",type:"earning",date:"2026-12-05",amount:5000.5,desc:"",party:"",projectId:"p1",createdAt:2},
  {id:"m1",type:"micro",date:"2026-12-05",amount:360,expr:"20+300+40",desc:"Food + Fare",createdAt:3},
  {id:"m2",type:"micro",date:"2026-12-05",amount:0.1,expr:"0.1",desc:"Tip",createdAt:4},
  {id:"m3",type:"micro",date:"2026-12-05",amount:0.2,expr:"0.2",desc:"Tip",createdAt:5},
  {id:"x1",type:"macro",date:"2026-12-01",amount:20000,desc:"Rent",createdAt:6},
  {id:"l1",type:"loanOut",date:"2026-10-10",amount:3000,party:"Rahim",desc:"Phone",returnDate:"2027-01-15",settled:false,createdAt:7,
    repayments:[{date:"2026-11-20",amount:1000,createdAt:8},{date:"2026-12-02",amount:500,createdAt:9}]},
  {id:"l2",type:"loanIn",date:"2026-12-03",amount:10000,party:"Karim",desc:"",returnDate:"",settled:true,createdAt:10},
  {id:"p1",type:"project",date:"2026-12-04",name:"Sunday shoot",members:[{name:"Nayeem"},{name:"Noman"}],
    items:[{cat:"Food",label:"Lunch",amount:1270,paidBy:"Nayeem"},{cat:"Transport",label:"Uber",amount:870.4,paidBy:"Noman"}],createdAt:11},
  {id:"u1",type:"unknown",date:"2026-12-01",amount:1}
];

test("every entry and every repayment becomes one row with the right direction",()=>{
  const rows=H.buildRows(E);
  assert.equal(rows.length,11); // 9 known entries + 2 repayments; unknown types are ignored
  const by=k=>rows.find(r=>r.key===k);
  assert.deepEqual([by("e1").kind,by("e1").dir,by("e1").poisha],["earning","in",4500000]);
  assert.equal(by("e1").sub,"From Office");
  assert.equal(by("e2").title,"Earning");assert.equal(by("e2").sub,"Project: Sunday shoot");assert.equal(by("e2").poisha,500050);
  assert.equal(by("m1").sub,"20+300+40");assert.equal(by("m2").sub,"");
  assert.deepEqual([by("x1").kind,by("x1").dir],["macro","out"]);
  assert.deepEqual([by("l1").dir,by("l1").title,by("l1").status],["out","Loan to Rahim","৳1,500 left"]);
  assert.match(by("l1").sub,/Phone · Return by 15 Jan 2027/);
  assert.deepEqual([by("l1#0").kind,by("l1#0").dir,by("l1#0").date,by("l1#0").poisha,by("l1#0").id],["repayIn","in","2026-11-20",100000,"l1"]);
  assert.deepEqual([by("l2").dir,by("l2").title,by("l2").status],["in","Loan from Karim","Returned"]);
  assert.deepEqual([by("p1").dir,by("p1").poisha],[null,214040]);
  assert.equal(by("p1").sub,"2 costs · Split: Nayeem, Noman");
});
test("totals are exact in poisha and match the Home definitions",()=>{
  const t=H.totals(H.buildRows(E));
  assert.equal(t.earned,4500000+500050);
  assert.equal(t.micro,36000+10+20); // 0.1 + 0.2 stays exactly 30 poisha
  assert.equal(t.macro,2000000);
  assert.equal(t.spent,t.micro+t.macro);
  assert.equal(t.saved,t.earned-t.spent);
  assert.deepEqual([t.loanGiven,t.loanTaken,t.repaidIn,t.repaidOut,t.project],[300000,1000000,150000,0,214040]);
  // money in/out: earnings + loans taken + repayments in / expenses + loans given; shared project costs are in neither
  assert.equal(t.in,t.earned+t.loanTaken+t.repaidIn);
  assert.equal(t.out,t.spent+t.loanGiven+t.repaidOut);
  assert.equal(t.count,11);
});
test("period and type filters",()=>{
  const rows=H.buildRows(E);
  const dec=H.periodRange({period:"month",month:"2026-12"});
  assert.deepEqual(dec,{from:"2026-12-01",to:"2026-12-31",label:"December 2026"});
  const inDec=H.filterRows(rows,dec);
  assert.ok(inDec.every(r=>r.date.startsWith("2026-12")));
  assert.equal(inDec.length,8); // the loan given on Oct 10 and its Nov 20 repayment are out, its Dec 2 repayment is in
  assert.ok(inDec.some(r=>r.key==="l1#1"));assert.ok(!inDec.some(r=>r.key==="l1"));
  assert.deepEqual(H.filterRows(rows,{type:"loan"}).map(r=>r.key).sort(),["l1","l1#0","l1#1","l2"]);
  assert.deepEqual(H.filterRows(rows,{type:"expense"}).map(r=>r.key).sort(),["m1","m2","m3","x1"]);
  assert.deepEqual(H.filterRows(rows,{type:"project"}).map(r=>r.key),["p1"]);
  // custom range is inclusive and accepts reversed bounds
  const custom=H.periodRange({period:"custom",from:"2026-12-05",to:"2026-11-30"});
  assert.equal(custom.from,"2026-11-30");assert.equal(custom.label,"30 Nov 2026 – 5 Dec 2026");
  assert.deepEqual(H.filterRows(rows,custom).map(r=>r.key).sort(),["e1","e2","l1#1","l2","m1","m2","m3","p1","x1"]);
  assert.equal(H.periodRange({period:"all"}).label,"All time");
  assert.equal(H.periodRange({period:"custom",from:"2026-01-01"}).label,"From 1 Jan 2026");
  assert.equal(H.lastDayOfMonth("2028-02"),"2028-02-29");
});
test("sorting and month groups; undated rows go last and only show for all time",()=>{
  const rows=H.buildRows([...E,{id:"nd",type:"macro",date:"",amount:5,createdAt:99}]);
  const desc=H.sortRows(rows);
  assert.equal(desc[0].date,"2026-12-05");assert.equal(desc.at(-1).key,"nd");
  // same day: the later-written entry first
  assert.deepEqual(desc.filter(r=>r.date==="2026-12-05").map(r=>r.key),["m3","m2","m1","e2"]);
  const asc=H.sortRows(rows,"asc");
  assert.equal(asc[0].key,"l1");assert.equal(asc.at(-1).key,"nd");
  const groups=H.groupByMonth(desc);
  assert.deepEqual(groups.map(g=>g.month),["2026-12","2026-11","2026-10",""]);
  const dec=groups[0];
  assert.equal(dec.in,500050+1000000+50000);assert.equal(dec.out,36030+2000000);
  assert.equal(H.monthLabel(""),"No date");
  assert.ok(!H.filterRows(rows,H.periodRange({period:"month",month:"2026-12"})).some(r=>r.key==="nd"));
  // groups add up to the totals
  const t=H.totals(rows);
  assert.equal(groups.reduce((s,g)=>s+g.in,0),t.in);assert.equal(groups.reduce((s,g)=>s+g.out,0),t.out);
});
test("bad or empty input never throws",()=>{
  assert.deepEqual(H.buildRows(null),[]);
  assert.deepEqual(H.buildRows([null,1,"x",{type:"earning"}]).map(r=>[r.poisha,r.date]),[[0,""]]);
  assert.equal(H.fmtDate("2026-02-30"),"—");
  assert.equal(H.totals([]).saved,0);
});
