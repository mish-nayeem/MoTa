// Live rooms without a browser: codes, people, the split, who may do what, a project to a room and back.
"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const R=require("../lib/room.js"),PJ=require("../lib/project.js"),SV=require("../lib/splitview.js");
const tk=n=>"৳"+n.toLocaleString("en-IN");
const NOW=1798500000000;
const BBQ={id:"p1",type:"project",name:"BBQ",date:"2026-12-29",members:["Rafi","Nayeem","Sabbir","Joy"].map(name=>({name,pct:null})),
  items:[["Chicken",1200,"Rafi"],["Spices",400,"Nayeem"],["Coal",500,"Sabbir"],["Stand",700,"Joy"]].map(([label,amount,paidBy])=>({cat:"Food",label,amount,paidBy}))};
let k=0;const newId=()=>"x"+(++k);
const make=(p,o)=>{const m=R.fromProject(p,Object.assign({me:"uN",meName:"Nayeem",myName:"Nayeem Mish",now:NOW,id:"r1",today:"2026-12-29",newId},o));
  m.costs.forEach((c,i)=>c.id="c"+i);m.pays.forEach((c,i)=>c.id="y"+i);return m};
const idOf=(room,n)=>Object.entries(R.labels(room)).find(([,l])=>l===n)[0];
const pays=l=>l.map(t=>t.from+" pays "+t.to+" "+t.amount);
const join=(room,uid,name,same)=>{room.people[uid]={name,at:NOW+100+Object.keys(room.people).length};room.uids.push(uid);if(same)room.people[same].same=uid};

test("codes: six letters or numbers, never 0, O, 1 or I; read from what someone types or a whole link",()=>{
  for(let i=0;i<300;i++)assert.match(R.newCode(),/^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(R.ABC.length,32);
  assert.equal(R.newCode(()=>[0,31,32,63,8,14]),"A9A9JQ");
  assert.equal(R.readCode(" k7p 4qx "),"K7P4QX");assert.equal(R.readCode("K7P-4QX"),"K7P4QX");
  assert.equal(R.readCode("https://mish-nayeem.github.io/MoTa/?join=K7P4QX"),"K7P4QX");
  assert.equal(R.readCode("Join BBQ: https://x.y/MoTa/?emulators&join=k7p4qx thanks"),"K7P4QX");
  for(const bad of["","K7P4Q","K7P4QXX","K7P4Q0","KIP4QX","hello there","https://x.y/?join=K7P4QXAA"])assert.equal(R.readCode(bad),"",bad);
  assert.equal(R.showCode("K7P4QX"),"K7P 4QX");
  assert.equal(R.inviteLink("https://mish-nayeem.github.io/MoTa/?x=1#y","K7P4QX"),"https://mish-nayeem.github.io/MoTa/?join=K7P4QX");
});

test("BBQ: the same bill as a project and as a room gives the same answer",()=>{
  const c=PJ.calc(BBQ);
  assert.equal(c.total,2800);assert.deepEqual(c.rows.map(r=>r.share),[700,700,700,700]);
  const want=["Nayeem pays Rafi 300","Sabbir pays Rafi 200"];
  assert.deepEqual(pays(PJ.settle(c.rows)),want);
  const m=make(BBQ),p=R.asProject(m.room,m.costs,m.pays);
  assert.deepEqual(PJ.calc(p).rows.map(r=>[r.name,r.share,r.paid,r.bal]),c.rows.map(r=>[r.name,r.share,r.paid,r.bal]));
  assert.deepEqual(pays(R.toPay(p)),want);
  assert.equal(m.room.from,"p1");assert.deepEqual(m.room.uids,["uN"]);assert.equal(m.room.people.uN.name,"Nayeem");
  assert.equal(SV.splitText(p,PJ.calc(p),R.toPay(p),tk),["BBQ · split bill","Total: ৳2,800 (4 costs), ৳700 each","","Rafi: share ৳700, paid ৳1,200 → gets back ৳500",
    "Nayeem: share ৳700, paid ৳400 → owes ৳300","Sabbir: share ৳700, paid ৳500 → owes ৳200","Joy: share ৳700, paid ৳700 → even","","To settle:","Nayeem → Rafi: ৳300","Sabbir → Rafi: ৳200"].join("\n"));
  // and back to an ordinary project: nothing lost
  const back=R.toManual(m.room,m.costs,m.pays);
  assert.deepEqual(back.items,BBQ.items);assert.deepEqual(back.members,BBQ.members);assert.equal(back.name,"BBQ");
});

test("a room keeps everything a project had: percentages, several payers, someone outside the split, payments, costs for a few",()=>{
  const p={id:"p2",name:"Shoot",date:"2026-12-01",members:[{name:"Nayeem",pct:10},{name:"Noman",pct:25},{name:"Jinan",pct:null}],
    items:[{cat:"Transport",label:"Uber",amount:870,paidBy:"Nayeem"},{cat:"Food",label:"Lunch",amount:900.5,paidBy:"Noman 500, Nayeem"},{cat:"Food",label:"Cola",amount:70,paidBy:"Akbar"},
      {cat:"Food",label:"Tea",amount:100,paidBy:"Jinan",for:["Noman","Jinan"]},{cat:"Food",label:"Nobody wrote who paid",amount:30,paidBy:""}],
    payments:[{from:"Noman",to:"Nayeem",amount:120,date:"2026-12-02",createdAt:5}]};
  const m=make(p),q=R.asProject(m.room,m.costs,m.pays),a=PJ.calc(p),b=PJ.calc(q),v=c=>c.rows.map(r=>[r.name,r.member,r.shareP,r.paidP,r.balP]).sort();
  assert.equal(m.msg,"");assert.deepEqual(v(b),v(a));assert.deepEqual(q.others,["Akbar"]);
  assert.equal(b.rows.reduce((s,r)=>s+r.shareP,0),b.totalP);
  assert.deepEqual(PJ.calc(R.toManual(m.room,m.costs,m.pays)).rows.map(r=>r.balP).sort(),a.rows.map(r=>r.balP).sort());
  // the owner isn't one of the people sharing it
  const o=make(p,{meName:""});assert.equal(o.room.people.uN.out,true);assert.deepEqual(v(PJ.calc(R.asProject(o.room,o.costs,o.pays))),v(a));
  // nobody written yet: the owner shares
  const e=make({id:"p3",name:"New",members:[],items:[]},{meName:""});assert.equal(e.room.people.uN.out,undefined);assert.equal(R.asProject(e.room,[],[]).members[0].name,"Nayeem Mish");
  assert.match(make(Object.assign({},p,{items:Array(500).fill(p.items[0])})).msg,/too many costs/);
});

test("two people with one name, and names that look like amounts, are never mixed up",()=>{
  const room={id:"r",name:"R",type:"party",ownerUid:"a1",uids:["a1","b2","c500"],status:"open",date:"",createdAt:1,
    people:{a1:{name:"Rahim",at:1},b2:{name:"rahim",at:2},c500:{name:"Rahim99",at:3},n_1:{name:"Khan, Joy",at:4},n_2:{name:"Mina 5 taka",at:5}}};
  assert.deepEqual(Object.values(R.labels(room)),["Rahim","rahim (2)","Rahim (99)","Khan Joy","Mina 5 taka."]);
  const c=PJ.calc(R.asProject(room,[{id:"1",cat:"x",what:"y",amount:500,paidBy:{b2:200,c500:300},createdAt:1},{id:"2",cat:"x",what:"z",amount:500,paidBy:{n_2:500},createdAt:2}],[]));
  assert.deepEqual(c.rows.map(r=>[r.name,r.paid,r.share]),[["Rahim",0,200],["rahim (2)",200,200],["Rahim (99)",300,200],["Khan Joy",0,200],["Mina 5 taka.",500,200]]);
  assert.deepEqual(R.paidIds(room,"Rahim (99) 300, rahim (2)",500).ids,{c500:300,b2:200});
  assert.match(R.paidIds(room,"Akbar",500).msg,/isn't in this room/);assert.match(R.paidIds(room,"",500).msg,/Pick who paid/);
  assert.match(R.paidIds(room,"Rahim 200",500).msg,/Add who paid the other/);
});

test("a name linked to someone who joined is that person everywhere: one share, their costs and payments together",()=>{
  const m=make(BBQ),joy=idOf(m.room,"Joy"),rafi=idOf(m.room,"Rafi");
  assert.equal(R.guessLink(m.room,"Joy Das"),joy);assert.equal(R.guessLink(m.room,"Tania"),"");
  join(m.room,"uJ","Joy Das",joy);join(m.room,"uR","Rafi",rafi);
  const p=R.asProject(m.room,m.costs,[]);
  assert.equal(p.members.length,4);assert.deepEqual(pays(R.toPay(p)),["Nayeem pays Rafi 300","Sabbir pays Rafi 200"]);
  assert.equal(PJ.calc(p).rows.find(r=>r.name==="Joy Das").paid,700);
  assert.equal(R.guessLink(m.room,"Joy"),"","already linked");
  // someone new who isn't one of the names shares the costs from before too
  join(m.room,"uT","Tania");
  assert.equal(PJ.calc(R.asProject(m.room,m.costs,[])).rows.find(r=>r.name==="Tania").share,560);
});

test("a cost for only some people; someone who left shares what was bought before, not after",()=>{
  const m=make(BBQ),[rafi,sab,joy]=["Rafi","Sabbir","Joy"].map(n=>idOf(m.room,n));
  const costs=[...m.costs,{id:"d",cat:"Food",what:"Ice cream",amount:100,paidBy:{[rafi]:100},forWho:[joy,sab],createdAt:NOW+1}];
  let c=PJ.calc(R.asProject(m.room,costs,[]));
  assert.deepEqual(c.rows.map(r=>[r.name,r.share]),[["Rafi",700],["Nayeem",700],["Sabbir",750],["Joy",750]]);assert.equal(c.some,true);
  assert.deepEqual(c.cats[0].items.map(i=>i.i),[0,1,2,3,4],"every cost keeps its place");
  m.room.people[sab].leftAt=NOW+50;
  costs.push({id:"e",cat:"Food",what:"Tea",amount:90,paidBy:{uN:90},createdAt:NOW+99});
  c=PJ.calc(R.asProject(m.room,costs,[]));
  assert.deepEqual(c.rows.map(r=>[r.name,r.share]),[["Rafi",730],["Nayeem",730],["Sabbir",750],["Joy",780]]);
  assert.equal(c.rows.reduce((s,r)=>s+r.balP,0),0);
  // everyone picked by hand is the same as everyone
  assert.equal(R.asProject(m.room,[{id:"f",cat:"x",what:"y",amount:10,paidBy:{uN:10},forWho:[rafi,sab,joy,"uN"],createdAt:1}],[]).items[0].for,undefined);
  // odd amounts still add up to the poisha
  for(const a of[100,0.07,33.33,999.99]){const x=PJ.calc(R.asProject(m.room,[{id:"g",cat:"x",what:"y",amount:a,paidBy:{uN:a},forWho:[rafi,joy,"uN"],createdAt:1}],[]));
    assert.equal(x.rows.reduce((s,r)=>s+r.shareP,0),Math.round(a*100))}
});

test("settling: the payer says I paid, the receiver says Got it, and only then it counts; for a name the other side does it alone",()=>{
  const m=make(BBQ),rafi=idOf(m.room,"Rafi"),sab=idOf(m.room,"Sabbir"),joy=idOf(m.room,"Joy"),S=(me,f,t)=>R.payStep(m.room,me,f,t);
  join(m.room,"uR","Rafi",rafi);
  assert.equal(S("uN","uN","uR"),"paid");assert.equal(S("uR","uN","uR"),"wait");
  assert.equal(S("uR",sab,"uR"),"alone");assert.equal(S("uN",sab,"uR"),"");assert.equal(S("uN","uN",joy),"alone");assert.equal(S("uN",sab,joy),"mark");
  assert.equal(R.newPayStatus(m.room,"uN","uN","uR"),"sent");assert.equal(R.newPayStatus(m.room,"uR",sab,"uR"),"done");assert.equal(R.newPayStatus(m.room,"uR","uN","uR"),"");
  const pay={id:"y",from:"uN",to:"uR",amount:300,status:"sent",createdBy:"uN",createdAt:NOW};
  let p=R.asProject(m.room,m.costs,[pay]);
  assert.equal(PJ.calc(p).rows.find(r=>r.name==="Nayeem").bal,-300,"not settled yet");
  assert.deepEqual(pays(R.toPay(p)),["Sabbir pays Rafi 200"],"but not asked for twice");
  assert.equal(R.canConfirm(m.room,"uR",pay),true);assert.equal(R.canConfirm(m.room,"uN",pay),false);
  assert.equal(R.canCancel(m.room,"uN",pay),true);
  pay.status="done";p=R.asProject(m.room,m.costs,[pay]);assert.equal(PJ.calc(p).rows.find(r=>r.name==="Nayeem").bal,0);
  assert.equal(R.canCancel(m.room,"uN",pay),false,"only the one who got it can take a confirmed payment back");assert.equal(R.canCancel(m.room,"uR",pay),true);
  assert.equal(R.canEditCost(m.room,"uR",{createdBy:"uN"}),false);assert.equal(R.canEditCost(m.room,"uN",{createdBy:"uR"}),true);
  m.room.status="closed";for(const f of[S("uN","uN","uR"),R.canEditCost(m.room,"uN",{createdBy:"uN"}),R.canConfirm(m.room,"uR",{...pay,status:"sent"})])assert.ok(!f);
});

test("the log in words",()=>{
  const m=make(BBQ),t=(kind,before,after)=>R.logText(m.room,{who:"uN",kind,before,after},tk);
  assert.equal(t("cost_add",null,{what:"Coal",amount:500,paid:"Sabbir"}),"added “Coal” ৳500, paid by Sabbir");
  assert.equal(t("cost_edit",{what:"Coal",amount:500,paid:"Sabbir"},{what:"Coal",amount:550,paid:"Sabbir"}),"changed “Coal”: ৳500 → ৳550");
  assert.equal(t("cost_edit",{what:"Coal",amount:500,paid:"Sabbir"},{what:"Coal",amount:500,paid:"Joy",for:"Joy"}),"changed “Coal”: paid by Sabbir → Joy, for everyone → Joy");
  assert.equal(t("cost_del",{what:"Coal",amount:500}),"deleted “Coal” ৳500");
  assert.equal(t("pay_done",null,{from:"uN",to:idOf(m.room,"Rafi"),amount:300,own:true}),"marked Nayeem → Rafi ৳300 as paid");
  assert.equal(t("join",null,{name:"Joy Das",link:"Joy"}),"let Joy Das in as Joy");
});
