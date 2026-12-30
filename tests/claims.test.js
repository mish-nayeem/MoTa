const{test}=require("node:test"),assert=require("node:assert/strict");
const C=require("../lib/claims.js"),AC=require("../lib/accounts.js"),A=require("../agent/core.js"),H=require("../lib/history.js");
const TODAY="2026-12-16",bank={id:"bk",type:"account",kind:"bank",name:"City Bank",opening:10000};
const taxi={type:"micro",date:"2026-12-05",amount:350,expr:"200+150",desc:"Taxi to client",cat:"Transport",accountId:"bk",createdAt:5};
const bal=l=>AC.summarize([bank,...l],TODAY).rows[0].balP/100;

test("claims: an expense the office pays back isn't my spending, but it left the account and is owed to me",()=>{
  const c=Object.assign({id:"c1"},C.toClaim(taxi,"","ph1"));
  assert.deepEqual([c.type,c.claim,c.party,c.cat,c.photo,c.settled],["loanOut",true,"Office","Transport","ph1",false]);
  assert.equal(A.monthTotals([c],"2026-12").spentP,0);assert.equal(bal([c]),9650);assert.equal(C.left(c),35000);
  const row=H.buildRows([c])[0];assert.equal(row.title,"Taxi to client");assert.match(row.sub,/Office pays it back/);assert.equal(row.dir,"out");
});
test("claims: money comes back in parts, into an account; then it's done",()=>{
  let c=Object.assign({id:"c1"},C.toClaim(taxi,"Acme Ltd"));
  c=Object.assign({id:"c1"},C.receive(c,{amount:200,date:"2026-12-10",accountId:"bk",now:9}));assert.equal(c.settled,false);assert.equal(C.left(c),15000);assert.equal(bal([c]),9850);
  c=Object.assign({id:"c1"},C.receive(c,{amount:150,date:"2026-12-12",now:10}));assert.equal(c.settled,true);assert.equal(bal([c]),9850,"no account named, no balance changed");
  assert.equal(A.monthTotals([c],"2026-12").earnP,0,"it isn't an earning either");
});
test("claims: my own cost after all, whole or what the office didn't pay",()=>{
  const c=Object.assign({id:"c1"},C.toClaim(taxi,"","ph1")),a=C.toOwn(c);
  assert.deepEqual(a.own,taxi);assert.equal(a.claim,null);
  const part=C.toOwn(Object.assign({id:"c1"},C.receive(c,{amount:300,date:"2026-12-10",accountId:"bk",now:9})));
  assert.deepEqual([part.own.type,part.own.amount,part.own.expr,part.own.claim,part.own.repayments],["micro",50,"50",undefined,undefined]);
  assert.deepEqual([part.claim.amount,part.claim.settled,part.claim.photo],[300,true,"ph1"]);
  assert.equal(bal([Object.assign({id:"x"},part.own),Object.assign({id:"c1"},part.claim)]),9950);
  assert.equal(C.toOwn(Object.assign({id:"c2"},C.toClaim({type:"macro",date:"2026-12-05",amount:4000,desc:"Hotel"}))).own.type,"macro");
});
test("claims: changing one keeps its photo choice and what came back",()=>{
  const c=Object.assign({id:"c1"},C.receive(C.toClaim(taxi,"","ph1"),{amount:350,date:"2026-12-10",now:9})),d=C.toClaim({type:"micro",date:"2026-12-05",amount:400,expr:"400",desc:"Taxi"},"Office","",c);
  assert.equal(d.photo,undefined);assert.equal(d.repayments.length,1);assert.equal(d.settled,false,"it's more than what came back now");assert.equal(d.id,undefined);
});
test("claims: the total still to come, how long the oldest waits, and the list for the office",()=>{
  const l=[Object.assign({id:"a"},C.toClaim(taxi,"","ph1")),Object.assign({id:"b"},C.toClaim({type:"macro",date:"2026-12-01",amount:4000,desc:"Hotel"})),
    Object.assign({id:"c"},C.receive(C.toClaim({type:"macro",date:"2026-11-20",amount:900,desc:"Bus"}),{amount:900,date:"2026-12-02",now:1})),{id:"d",type:"loanOut",amount:500,party:"Rahim",date:"2026-12-01"}];
  const s=C.summary(l,TODAY);assert.deepEqual(s.open.map(x=>x.id),["b","a"]);assert.deepEqual(s.done.map(x=>x.id),["c"]);assert.deepEqual([s.leftP,s.gotP,s.days],[435000,90000,15]);
  assert.equal(C.listText(s.open),"Expense claim\n1. 1 Dec, Hotel: ৳4,000\n2. 5 Dec, Taxi to client: ৳350, receipt kept\nTotal: ৳4,350");
});
