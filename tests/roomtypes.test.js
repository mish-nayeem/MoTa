// Mess and work rooms without a browser: who approves what, meals and their closing time, months, and a job's advance.
"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../lib/room.js"),T=require("../lib/room-types.js"),PJ=require("../lib/project.js");
const tk=n=>"৳"+n.toLocaleString("en-IN"),NOW=Date.UTC(2026,11,12,6,0),TODAY="2026-12-12";   // noon in Dhaka
let k=0;const newId=()=>"x"+(++k);
const MESS={id:"m",type:"project",split:"meals",name:"Basa December 2026",date:"2026-12-01",members:[{name:"Rafi",meals:30,days:{"2026-12-01":2,"2026-12-02":3}},{name:"Sabbir",meals:26},{name:"Nayeem",meals:4,days:{"2026-12-02":4}}],
  items:[{cat:"Bazar",label:"Fish",amount:3000,paidBy:"Rafi"},{cat:"Rent",label:"Rent",amount:9000,paidBy:"Nayeem",even:true}],payments:[{from:"Sabbir",to:"Nayeem",amount:2000,date:"2026-12-03",createdAt:5},{from:"Rafi",to:"Sabbir",amount:150,date:"2026-12-01",createdAt:4,carry:"Basa November"}]};
const mess=(p,o)=>{const m=T.fromMess(p||MESS,Object.assign({me:"uN",meName:"Nayeem",myName:"Nayeem",now:NOW,id:"r1",today:TODAY,newId,tz:360},o));if(m.msg)return m;m.room.id="r1";m.costs.forEach((c,i)=>c.id="c"+i);m.pays.forEach((c,i)=>c.id="y"+i);return m};
const rows=p=>PJ.calc(p).rows.map(r=>[r.name,r.share,r.paid,r.bal]),idOf=(room,n)=>Object.keys(room.people).find(id=>room.people[id].name===n);
const join=(room,uid,name,x)=>{room.people[uid]=Object.assign({name,at:NOW+100+room.uids.length},x);room.uids.push(uid)};

test("a mess month becomes a room and comes back: the same meals, rate, shares and dues",()=>{
  const m=mess(),p=R.asProject(m.room,m.costs,m.pays,null,m.meals),a=PJ.calc(MESS),b=PJ.calc(p);
  assert.equal(b.mealRate,a.mealRate);assert.equal(b.totalMeals,60);assert.deepEqual(rows(p),rows(MESS));
  assert.deepEqual([m.room.type,m.room.approve,m.room.cut,m.room.tz],["mess","member",1320,360]);
  assert.deepEqual(m.meals[idOf(m.room,"Rafi")],{days:{"2026-12-01":2,"2026-12-02":3},other:25,day:"2026-12-02",by:"uN",at:NOW});
  assert.deepEqual(PJ.mealDays(p).rows,PJ.mealDays(MESS).rows);assert.equal(PJ.messSummary(p,tk),PJ.messSummary(MESS,tk));
  const back=R.toManual(m.room,m.costs,m.pays,m.meals);assert.equal(back.split,"meals");assert.deepEqual(rows(back),rows(MESS));assert.equal(back.payments.find(x=>x.carry).carry,"Basa November");
  assert.match(mess(Object.assign({},MESS,{payments:[{from:"Rafi",to:"Sabbir",amount:5,carriedTo:"Basa January"}]})).msg,/ended/);
});
test("approval: off while one person is alone, on for new costs with a second; never your own",()=>{
  const{room}=mess();assert.equal(T.needsOk(room),false);join(room,"uR","Rafi K");join(room,"uS","Sabbir K");assert.equal(T.needsOk(room),true);
  assert.equal(T.mayOk(room,"uR","uR"),false);assert.equal(T.mayOk(room,"uS","uR"),true);assert.equal(T.mayOk(room,"uN","uN"),false);assert.equal(T.mayOk(room,"zed","uR"),false);
  const boss=Object.assign({},room,{approve:"boss"});assert.equal(T.mayOk(boss,"uS","uR"),false);assert.equal(T.mayOk(boss,"uN","uR"),true);assert.equal(T.mayOk(boss,"uR","uN"),true,"what the boss wrote needs a worker");assert.equal(T.mayOk(boss,"uN","uN"),false);
  assert.equal(T.mayOk(Object.assign({},room,{status:"closed"}),"uS","uR"),false);
});
test("a cost that waits isn't in any total; an edit keeps the old amount until it's approved",()=>{
  const m=mess(),{room,costs}=m;join(room,"uR","Rafi K");const base=PJ.calc(R.asProject(room,costs,m.pays,null,m.meals)).total;
  const c={id:"w",cat:"Bazar",what:"Beef",amount:850,paidBy:{uR:850},date:TODAY,createdBy:"uR",createdAt:NOW,state:"wait"},p=()=>R.asProject(room,[...costs,c],m.pays,null,m.meals);
  assert.equal(PJ.calc(p()).total,base);assert.deepEqual(p().waiting.map(x=>[x.label,x.amount,x.paidBy,x.state]),[["Beef",850,"Rafi K","wait"]]);
  assert.equal(T.changeHow(room,"uR",c),"now");assert.equal(T.changeHow(room,"uN",c),"","the owner refuses it, but doesn't rewrite it");
  assert.deepEqual(T.waits(room,[...costs,c],[],"uN").map(x=>[x.k,x.mine]),[["new",true]]);assert.deepEqual(T.waits(room,[c],[],"uR").map(x=>x.mine),[false]);
  c.state="ok";assert.equal(PJ.calc(p()).total,base+850);assert.equal(T.changeHow(room,"uR",c),"ask");assert.equal(T.changeHow(room,"uN",c),"ask");
  c.next={cat:"Bazar",what:"Beef",amount:950,paidBy:{uR:950}};c.nextBy="uR";c.nextAt=NOW+5;
  assert.equal(PJ.calc(p()).total,base+850);assert.equal(T.waitsOn(c),"edit");assert.equal(T.changeHow(room,"uN",c),"","one question at a time");assert.equal(T.forMe(room,[c],[],"uN"),1);assert.equal(T.forMe(room,[c],[],"uR"),0);
  c.next={gone:true};assert.equal(T.waitsOn(c),"del");
  const no=Object.assign({},c,{state:"no",next:null});delete no.next;assert.deepEqual(T.waits(room,[no],[],"uR").map(x=>x.k),["no"]);assert.deepEqual(T.waits(room,[no],[],"uN"),[]);
  assert.equal(T.changeHow(Object.assign({},room,{approve:"none"}),"uN",c),"now");
});
test("meals: your own and a name's until the time on that day, wherever the phone is; later somebody has to approve",()=>{
  const{room}=mess();join(room,"uR","Rafi K");const at=(h,m)=>Date.UTC(2026,11,12,h-6,m),n=idOf(room,"Sabbir");
  assert.equal(T.closesAt(room,TODAY),at(22,0));
  assert.equal(T.mealHow(room,"uR","uR",TODAY,at(21,59)),"free");assert.equal(T.mealHow(room,"uR","uR",TODAY,at(22,0)),"ask");assert.equal(T.mealHow(room,"uR",n,TODAY,at(9,0)),"free");
  assert.equal(T.mealHow(room,"uR","uN",TODAY,at(9,0)),"","someone else who uses MoTa");assert.equal(T.mealHow(room,"uN","uR",TODAY,at(9,0)),"ask","the owner asks too");
  assert.equal(T.mealHow(room,"uR","uR","2026-12-13",at(23,0)),"free","tomorrow is still open");
  room.uids=["uN"];assert.equal(T.mealHow(room,"uN",n,"2026-12-01",at(23,0)),"free","alone it's as it always was");
  assert.deepEqual([1320,0,720,765,1440].map(T.clock),["10:00 PM","12:00 AM","12:00 PM","12:45 PM","midnight"]);assert.equal(T.toMin("21:30"),1290);assert.equal(T.toTime(1290),"21:30");
  // a late change waits next to the count, which stays
  const m=mess(),l={id:"uN_x",pid:"uN",day:TODAY,n:2,was:0,by:"uN",at:NOW};join(m.room,"uR","Rafi K");assert.equal(T.forMe(m.room,[],[l],"uR"),1);assert.equal(T.forMe(m.room,[],[l],"uN"),0);
});
test("the next month: the same people, bills copied and waiting, dues taken along, and the old month even",()=>{
  const m=mess();join(m.room,"uR","Tanvir");m.room.people[idOf(m.room,"Sabbir")].leftAt=NOW-5;const p=R.asProject(m.room,m.costs,m.pays,null,m.meals),owed=R.toPay(p);
  const n=T.nextMonth(m.room,m.costs,m.pays,m.meals,{me:"uN",now:NOW,today:TODAY,copyBills:true,carry:true});n.room.id="r2";
  assert.equal(n.room.name,"Basa January 2027");assert.equal(n.room.date,"2027-01-01");assert.equal(n.room.prev,"r1");assert.deepEqual(n.room.uids,["uN","uR"]);assert.equal(n.set.nextName,n.room.name);
  assert.deepEqual(n.costs.map(c=>[c.what,c.amount,c.state,c.even,Object.values(c.paidBy)]),[["Rent",9000,"wait",true,[9000]]]);
  n.pays.forEach((x,i)=>x.id="q"+i);const q=R.asProject(n.room,n.costs,n.pays,null,{}),bal=x=>Object.fromEntries(PJ.calc(x).rows.filter(r=>r.balP).map(r=>[r.name,r.bal])),old=R.asProject(Object.assign({},m.room,n.set),m.costs,m.pays,null,m.meals);
  assert.deepEqual(bal(q),bal(p),"everyone starts where the last month ended");assert.deepEqual(bal(old),{},"and that month is even");assert.equal(old.payments.filter(x=>x.carriedTo).length,owed.length);
  // someone who left and still owes comes along, without sharing the new month
  assert.ok(q.others.includes("Sabbir"));assert.ok(!q.members.some(x=>x.name==="Sabbir"));
  const c=T.nextMonth(m.room,m.costs,m.pays,m.meals,{me:"uN",now:NOW,today:TODAY,copyBills:false,carry:false});assert.equal(c.costs.length+c.pays.length,0);assert.equal(c.set.nextName,undefined);assert.ok(!Object.values(c.room.people).some(x=>x.name==="Sabbir"));
});
test("a job: costs count against the advance; what's left, what's owed, and what waits",()=>{
  const j=T.newJob({name:"Cox's Bazar shoot",me:"uB",myName:"Boss",now:NOW,today:TODAY,advance:5000}),room=Object.assign(j.room,{id:"w"});
  assert.deepEqual(j.pays.map(x=>[x.from,x.to,x.amount,x.status]),[["uB","team",5000,"done"]]);join(room,"uR","Rafi",{out:true});join(room,"uS","Sabbir",{out:true});
  const cost=(who,amount,x)=>Object.assign({id:"c"+(++k),cat:"Bus",what:"Bus",amount,paidBy:{[who]:amount},date:TODAY,createdBy:who,createdAt:NOW+k},x),adv=(to,amount)=>({id:"y"+(++k),from:"uB",to,amount,status:"done",date:TODAY,createdAt:NOW+k});
  const S=(costs,pays)=>{const p=R.asProject(room,costs,[...j.pays.map(x=>Object.assign({id:"p"},x)),...pays]);return{p,s:T.jobSum(p)}};
  const{p,s}=S([cost("team",1200),cost("uR",800),cost("uS",2600),cost("uR",400,{state:"wait"}),cost("uB",300),cost("uR",90,{state:"no"})],[adv("uR",2000),adv("uS",2000)]);
  assert.deepEqual(p.members.map(m=>m.name),["Boss"]);assert.equal(p.work,true);
  assert.deepEqual([s.advanceP,s.backP,s.spentP,s.waitP,s.leftP],[900000,0,490000,40000,440000]);
  assert.deepEqual(s.rows.map(r=>[r.name,r.gotP,r.spentP,r.waitP,r.leftP]),[["Team",500000,120000,0,380000],["Rafi",200000,80000,40000,120000],["Sabbir",200000,260000,0,-60000]]);
  assert.equal(s.rows.reduce((n,r)=>n+r.leftP,0),s.leftP);
  assert.deepEqual(R.toPay(p).map(t=>[t.from,t.to,t.amount]),PJ.settle(PJ.calc(p).rows).map(t=>[t.from,t.to,t.amount]));
  // where workers don't see each other's costs
  assert.equal(T.seesAll(room,"uR"),true);room.hide=true;assert.equal(T.seesAll(room,"uR"),false);assert.equal(T.seesAll(room,"uB"),true);
});
test("the log says what was approved, refused, asked and answered",()=>{
  const{room}=mess(),t=l=>R.logText(room,l,tk),n=idOf(room,"Rafi");
  assert.equal(t({kind:"cost_ask",before:{what:"Fish",amount:850},after:{what:"Fish",amount:950}}),"asked to change “Fish”: ৳850 → ৳950");
  assert.equal(t({kind:"cost_ask",before:{what:"Fish",amount:850},after:{gone:true}}),"asked to delete “Fish” ৳850");
  assert.equal(t({kind:"cost_ok",after:{what:"Fish",amount:850}}),"approved “Fish” ৳850");assert.equal(t({kind:"cost_ok",after:{what:"Fish",amount:950,was:850}}),"approved “Fish” ৳850 → ৳950");assert.equal(t({kind:"cost_ok",after:{what:"Fish",amount:950,gone:true}}),"approved deleting “Fish” ৳950");
  assert.equal(t({kind:"cost_no",after:{what:"Fish",amount:850,new:true,why:"No receipt"}}),"refused “Fish” ৳850: “No receipt”");assert.equal(t({kind:"cost_no",after:{what:"Fish",amount:850}}),"refused the change to “Fish” ৳850");
  assert.equal(t({kind:"cost_talk",after:{what:"Fish",text:"Which shop?"}}),"wrote about “Fish”: “Which shop?”");assert.equal(t({kind:"meal_ok",on:n,before:{n:0},after:{n:2,day:TODAY}}),"approved Rafi’s meals on 2026-12-12: 0 → 2");
});
test("the job on paper: numbered costs with who paid and approved, photos under the same numbers, only people with money",()=>{
  const j=T.newJob({name:"Shoot",me:"uB",myName:"Boss",now:NOW,today:TODAY,advance:5000}),room=Object.assign(j.room,{id:"w"});join(room,"uR","Rafi",{out:true});join(room,"uS","Sabbir",{out:true});
  const c=(id,what,cat,amount,by,x)=>Object.assign({id,cat,what,amount,paidBy:{[by]:amount},date:"2026-12-05",createdBy:"uR",createdAt:NOW+(++k)},x);
  const p=R.asProject(room,[c("a","Bus","Bus",1200,"team",{state:"ok",okBy:"uB",photo:"f1"}),c("b","Lunch","Food",350,"uR",{state:"ok",okBy:"uB"}),c("d","Taxi","Bus",99,"uR",{state:"wait",photo:"f2"})],j.pays.map(x=>Object.assign({id:"p"},x)));
  const d=require("../lib/jobpdf.js").rows({p,sum:T.jobSum(p),photos:{a:{w:3,h:4},d:{w:1,h:1}},by:id=>R.nameIn(room,id)});
  assert.deepEqual(d.costs.map(x=>[x.n,x.title,x.note,x.p]),[[1,"Bus","paid by Team · 5 Dec · approved by Boss",120000],[2,"Lunch","Food · paid by Rafi · 5 Dec · approved by Boss",35000]]);
  assert.equal(d.totalP,155000);assert.deepEqual(d.shots,[{n:1,title:"Bus",p:120000,w:3,h:4}],"what waits isn't on it");assert.deepEqual(d.people.map(x=>x.name),["Team","Rafi"]);
  assert.deepEqual(d.pays.map(x=>[x.title,x.p]),[["Boss → Team",500000]]);
});
