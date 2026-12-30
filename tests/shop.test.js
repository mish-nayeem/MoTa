const{test}=require("node:test"),assert=require("node:assert/strict");
const S=require("../lib/shop.js"),A=require("../agent/core.js"),AC=require("../lib/accounts.js"),H=require("../lib/history.js");
const T="2026-12-16",sale=(id,o)=>Object.assign({id,type:"sale",date:T,name:"Cotton saree",party:"",amount:1500,cost:900,ship:0,via:"",state:"done",doneOn:T,createdAt:1},o);

test("business: today's real profit is the sale less buying, delivery and ads; goods bought aren't counted twice",()=>{
  const l=[sale("a",{repayments:[{date:T,amount:1500}]}),sale("b",{via:"Pathao",state:"sent",ship:70}),{id:"c",type:"shopcost",cat:"Ads",amount:300,date:T},{id:"d",type:"shopcost",cat:"Goods",amount:20000,date:T},sale("e",{date:"2026-12-15"})];
  const t=S.totals(l,T,T);assert.deepEqual([t.n,t.soldP,t.costP,t.shipP,t.adsP,t.profitP,t.wayP],[2,300000,180000,7000,30000,83000,53000]);
  assert.equal(S.totals(l,"2026-12-01","2026-12-31").profitP,143000);
});
test("business: a parcel that came back earns nothing and costs its delivery",()=>{
  const t=S.totals([sale("a",{via:"RedX",state:"back",ship:120}),sale("b",{via:"RedX",state:"back",ship:120,repayments:[{date:T,amount:150}]})],T,T);
  assert.deepEqual([t.n,t.back,t.soldP,t.costP,t.profitP],[0,2,15000,0,-9000]);
});
test("business: courier money, by courier: what it collected less its charge, and how many days late",()=>{
  const l=[sale("a",{via:"Pathao",ship:70,doneOn:"2026-12-08"}),sale("b",{via:"Pathao",ship:70,doneOn:"2026-12-15",repayments:[{date:T,amount:100}]}),sale("c",{via:"Pathao",state:"back",ship:120,doneOn:"2026-12-01"}),
    sale("d",{via:"RedX",ship:60,doneOn:"2026-12-15"}),sale("e",{via:"RedX",state:"sent",ship:60}),sale("f",{via:"RedX",ship:60,doneOn:"2026-12-01",paidOut:"2026-12-04"})];
  const c=S.couriers(l,T);assert.deepEqual(c.map(x=>[x.name,x.list.length,x.P,x.old,x.late]),[["Pathao",3,143000+133000-12000,8,5],["RedX",1,144000,1,0]]);
  assert.equal(S.couriers(l,T,()=>10)[0].late,0);
  // paid with a little less: the difference is the courier's charge that day
  const o=S.payout(c[0].list,260000,T,5);assert.equal(o.sets.length,3);assert.deepEqual([o.cost.cat,o.cost.amount],["Courier",40]);assert.equal(S.payout(c[0].list,270000,T,5).error,"more");
  const after=l.filter(x=>x.via!=="Pathao").concat(o.sets.map(([id,d])=>Object.assign({id},d)),[Object.assign({id:"k"},o.cost)]);
  assert.equal(S.couriers(after,T).length,1);assert.equal(S.money(after).leftP-S.money(l).leftP,260000);
});
test("business: customers who owe, paid oldest first, and the reminder",()=>{
  const l=[sale("a",{party:"Rima",date:"2026-12-10"}),sale("b",{party:"rima ",amount:800,cost:500,name:"Hijab",date:"2026-12-12"}),sale("c",{party:"Joy",repayments:[{date:T,amount:1000}]}),sale("d",{party:"Mim",via:"Pathao"})];
  const o=S.owing(l);assert.deepEqual(o.map(x=>[x.name,x.P,x.list.length]),[["Rima",230000,2],["Joy",50000,1]]);
  assert.deepEqual(S.receive(o[0].list,170000,T,1).map(([id,d])=>[id,d.repayments[0].amount]),[["a",1500],["b",200]]);
  assert.match(S.remind(o[1],T),/^Assalamu alaikum Joy\. Cotton saree \(16 December\) er ৳500 ekhono baki ache\.\n/);assert.match(S.remind(o[0],T),/৳2,300[\s\S]*Cotton saree, 10 December: ৳1,500\nHijab, 12 December: ৳800/);
});
test("business: its money is its own; Owner took is an earning of yours, and nothing else touches your totals",()=>{
  const l=[{id:"bk",type:"account",kind:"bank",name:"Bank",opening:1000},{id:"s",type:"shopcost",cat:"Start",amount:5000,date:"2026-12-01"},{id:"g",type:"shopcost",cat:"Goods",amount:9000,date:"2026-12-02"},
    {id:"p",type:"macro",shop:"put",amount:6000,date:"2026-12-02",accountId:"bk",desc:"Put into the business"},sale("a",{repayments:[{date:T,amount:1500}],ship:50}),sale("b",{via:"Pathao",ship:70,paidOut:T})];
  assert.deepEqual(S.money(l),{tookP:0,putP:600000,leftP:500000-900000+600000+145000+143000});
  const m=l.concat({id:"t",type:"earning",shop:"took",amount:2000,date:T,accountId:"bk",desc:"From my business"});assert.equal(S.money(m).leftP,S.money(l).leftP-200000);
  const t=A.monthTotals(m,"2026-12");assert.deepEqual([t.earnP,t.spentP],[200000,600000]);assert.equal(AC.summarize(m,T).rows[0].balP,-300000);
  assert.deepEqual(H.buildRows(m).map(r=>r.key).sort(),["p","t"],"the personal statement has no sale in it");
});
test("business: things sold lately come back with their latest price",()=>{
  const l=[sale("a",{createdAt:1}),sale("b",{name:"cotton saree",amount:1600,createdAt:5}),sale("c",{name:"Hijab",createdAt:3})];
  assert.deepEqual(S.usual(l).map(x=>[x.name,x.amount]),[["cotton saree",1600],["Hijab",1500]]);assert.deepEqual(S.viaOf([sale("x",{via:"Sundarban"})]),["Pathao","Steadfast","RedX","Sundarban"]);
});
test("business: what Other was for comes back as a choice, the most used first",()=>{
  const c=(id,cat,desc)=>({id,type:"shopcost",cat,desc,amount:10,date:T});
  assert.deepEqual(S.others([c("a","Other","Shop rent"),c("b","Other","Tailor"),c("c","Other"," tailor "),c("d","Ads","Eid boost"),c("e","Other",""),c("f","Other","a very long note about something that happened once")]),["Tailor","Shop rent"]);
});

const TEAM=(o)=>Object.assign({id:"t",type:"shopteam",date:T,createdAt:1,members:[{name:"Nayeem",pct:60},{name:"Rafi",pct:40}],payments:[]},o),cost=(id,cat,amount,paidBy)=>Object.assign({id,type:"shopcost",cat,amount,date:T,desc:"",createdAt:1},paidBy?{paidBy}:{});
test("business partners: what each paid against their percent, and who gives whom how much",()=>{
  assert.equal(S.partners([cost("a","Ads",100,"Rafi")]),null,"no partners, nothing to say");
  const l=[TEAM(),cost("a","Ads",1000,"Nayeem"),cost("b","Goods",4000,"Rafi"),cost("c","Packing",500,"Nayeem 300, Rafi"),cost("d","Other",700),cost("e","Start",9000)],p=S.partners(l);
  assert.equal(p.totalP,550000);assert.deepEqual(p.rows.map(r=>[r.name,r.paidP,r.shareP,r.balP]),[["Nayeem",130000,330000,-200000],["Rafi",420000,220000,200000]]);
  assert.deepEqual(p.due,[{from:"Nayeem",to:"Rafi",amountP:200000,amount:2000}]);
  // a part of it given, then all of it
  const paid=a=>S.partners([TEAM({payments:[{from:"Nayeem",to:"Rafi",amount:a,date:T}]}),...l.slice(1)]).due;assert.deepEqual(paid(1500).map(d=>d.amountP),[50000]);assert.deepEqual(paid(2000),[]);
  // three partners, thirds: not one poisha lost
  const q=S.partners([TEAM({members:[{name:"A",pct:null},{name:"B",pct:null},{name:"C",pct:null}]}),cost("a","Ads",100,"A")]);assert.equal(q.rows.reduce((t,r)=>t+r.shareP,0),10000);assert.equal(q.rows.reduce((t,r)=>t+r.balP,0),0);
  // somebody who isn't a partner any more gets back all they paid
  const x=S.partners([TEAM(),cost("a","Ads",1000,"Joy")]);assert.deepEqual(x.due.map(d=>[d.from,d.to,d.amountP]),[["Nayeem","Joy",60000],["Rafi","Joy",40000]]);
});
test("business partners: a cost from a partner's pocket comes out of the profit, not out of the business's money",()=>{
  const base=[sale("a",{repayments:[{date:T,amount:1500}]}),TEAM()],own=[...base,cost("k","Ads",300)],his=[...base,cost("k","Ads",300,"Rafi")];
  assert.equal(S.totals(own,T,T).profitP,S.totals(his,T,T).profitP);assert.equal(S.money(base).leftP-S.money(own).leftP,30000);assert.equal(S.money(his).leftP,S.money(base).leftP);
  const none=A.monthTotals([],"2026-12"),with_=A.monthTotals(his.slice(1),"2026-12");assert.deepEqual([with_.earnedP,with_.spentP,with_.leftP],[none.earnedP,none.spentP,none.leftP]);
});
test("business partners: the form's rows are checked, and a new name follows into the costs and payments",()=>{
  const t=(...r)=>S.readTeam(r.map(([name,pct])=>({name,pct})));
  assert.deepEqual(t(["Nayeem","60"],[" Rafi  Khan ",""]).members,[{name:"Nayeem",pct:60},{name:"Rafi Khan",pct:null}]);assert.match(t(["Nayeem","60"],["Rafi",""]).text,/Nayeem 60% . Rafi 40%/);assert.deepEqual(t(["A","৩০"],["B","70%"],["",""]).members.map(m=>m.pct),[30,70]);
  for(const [l,re] of [[[["A","60"],["B","50"]],/110%/],[[["A","60"],["B","30"]],/90%/],[[["A","60"]],/at least two/],[[["A","50"],["a","50"]],/twice/],[[["A, B","50"],["C","50"]],/comma/],[[["Rafi 2","50"],["C","50"]],/number/],[[["A","half"],["C","50"]],/like 40/],[[["","50"],["C","50"]],/Write a name/]])assert.match(t(...l).error,re);
  const l=[TEAM({payments:[{from:"Nayeem",to:"Rafi",amount:5,date:T}]}),cost("a","Ads",1000,"Rafi"),cost("b","Ads",500,"Nayeem 300, Rafi"),cost("c","Ads",9,"Nayeem"),cost("d","Ads",9)],m=[{name:"Nayeem",pct:60},{name:"Rafiul",pct:40}];
  const r=S.renamed(l,m,{rafi:"Rafiul"});assert.deepEqual(r.map(([id])=>id),["a","b","t"]);assert.deepEqual([r[0][1].paidBy,r[1][1].paidBy],["Rafiul","Nayeem 300, Rafiul 200"]);assert.deepEqual([r[2][1].members,r[2][1].payments[0].to],[m,"Rafiul"]);
  const after=S.partners(l.map(e=>{const x=r.find(([id])=>id===e.id);return x?Object.assign({id:e.id},x[1]):e}));assert.deepEqual(after.due.map(d=>[d.from,d.to,d.amountP]),S.partners(l).due.map(d=>[d.from,"Rafiul",d.amountP]));assert.deepEqual(S.renamed(l,m,{}),[]);
});
test("business partners: a backup keeps them, and who paid each cost",()=>{
  const B=require("../lib/backup.js"),l=[TEAM({payments:[{from:"Nayeem",to:"Rafi",amount:5,date:T,createdAt:2}]}),cost("a","Ads",500,"Nayeem 300, Rafi"),cost("b","Goods",40)];
  const r=B.parseBackup(JSON.stringify(B.makeBackup(l)));assert.equal(r.ok,true);assert.equal(r.skipped,0);assert.deepEqual(r.entries,l);
});
