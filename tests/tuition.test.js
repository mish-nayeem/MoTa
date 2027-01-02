const{test}=require("node:test"),assert=require("node:assert/strict");
const T=require("../lib/tuition.js");
const TODAY="2026-12-16",S=x=>Object.assign({id:"s1",type:"student",name:"Rafi",amount:3000,date:"2026-10-05",days:[6,1,3],classes:[]},x);
const fee=(m,amount,x)=>Object.assign({id:"e"+m+amount,type:"earning",amount,date:m+"-28",studentId:"s1",forMonth:m},x);

test("tuition: a month knows its class days, the classes taught and what's paid",()=>{
  const s=S({classes:["2026-12-02","2026-12-05","2026-12-08"]}),x=T.month(s,"2026-12",[fee("2026-12",1000)],TODAY);
  assert.equal(T.daysText(s),"Sat, Mon, Wed");
  assert.equal(x.plan,13);assert.equal(x.taught,3);
  assert.deepEqual([x.feeP,x.gotP,x.leftP,x.state],[300000,100000,200000,"part"]);
  assert.equal(x.days[7].took&&!x.days[7].plan,true,"a class on another day counts too");
  assert.equal(x.days[16].later,true);
  assert.equal(T.month(s,"2026-12",[fee("2026-12",3000)],TODAY).state,"paid");
  assert.equal(T.month(s,"2026-12",[fee("2026-12",3000,{studentId:"s2"})],TODAY).state,"due","someone else's fee");
  assert.equal(T.month(s,"2026-09",[],TODAY).state,"","before the first day");
  assert.equal(T.month(s,"2026-10",[],TODAY).plan,12,"class days count from the first day on");
});
test("tuition: a new fee leaves the months before it alone",()=>{
  const s=S(),up=Object.assign({},s,T.newFee(s,3500,"2026-12"));
  assert.deepEqual(up.was,[{until:"2026-11",amount:3000}]);
  assert.deepEqual(["2026-10","2026-11","2026-12","2027-01"].map(m=>T.feeP(up,m)),[300000,300000,350000,350000]);
  assert.deepEqual(T.late(up,[fee("2026-10",3000),fee("2026-11",3000)],TODAY),[]);
  const again=Object.assign({},up,T.newFee(up,4000,"2026-12"));   // changed twice in one month: only the last one counts
  assert.deepEqual([again.amount,again.was],[4000,[{until:"2026-11",amount:3000}]]);
  assert.deepEqual(T.newFee(S({date:"2026-12-01"}),3500,"2026-12").was,[],"a student of this month has no months before");
  assert.deepEqual(T.newFee(s,3000,"2026-12").was,[],"the same fee");
});
test("tuition: late months, a month without a fee, and someone who stopped",()=>{
  assert.deepEqual(T.late(S(),[fee("2026-10",3000)],TODAY).map(x=>x.m),["2026-11"]);
  assert.deepEqual(T.late(S({skip:["2026-11"]}),[fee("2026-10",3000)],TODAY),[]);
  assert.equal(T.month(S({skip:["2026-12"]}),"2026-12",[],TODAY).state,"free");
  const gone=S({till:"2026-11-20"});
  assert.equal(T.month(gone,"2026-12",[],TODAY).state,"");
  assert.deepEqual(T.late(gone,[],TODAY).map(x=>x.m),["2026-10","2026-11"]);
  assert.equal(T.month(gone,"2026-11",[],TODAY).plan,8);
});
test("tuition: everyone together, who has a class today, and nobody owed is forgotten",()=>{
  const list=[S({days:[3],date:"2026-12-01"}),S({id:"s2",name:"Ayesha",amount:5000,days:[0],date:"2026-12-01"}),S({id:"s3",name:"Joy",till:"2026-11-30"}),S({id:"s4",name:"Mim",date:"2026-10-01",till:"2026-10-31"})];
  const x=T.summary(list,[fee("2026-12",3000),fee("2026-10",3000,{studentId:"s4"})],TODAY);
  assert.deepEqual([x.feeP,x.gotP,x.leftP,x.lateP],[800000,300000,500000,600000]);
  assert.deepEqual(x.today.map(r=>r.s.name),["Rafi"]);
  assert.deepEqual(x.open.map(r=>r.s.name),["Ayesha","Rafi","Joy"]);
  assert.deepEqual(x.over.map(r=>r.s.name),["Mim"]);
});
test("tuition: a tap adds a class and a second tap takes it off",()=>{
  const a=T.toggle(S({classes:["2026-12-05"]}),"2026-12-02");assert.deepEqual(a,["2026-12-02","2026-12-05"]);
  assert.deepEqual(T.toggle(S({classes:a}),"2026-12-05"),["2026-12-02"]);
});
test("tuition: the reminder says the months, the money left and the classes",()=>{
  const s=S({classes:["2026-11-02","2026-11-04"]}),l=T.late(s,[fee("2026-10",3000)],TODAY);
  assert.equal(T.remind(s,l,TODAY),"Assalamu alaikum. Rafi er November masher tuition fee ৳3,000 ekhono baki ache. November e 2 ta class hoyeche. Shubidha moto diye dile khub upokar hoy. Dhonnobad!");
  assert.match(T.remind(s,T.late(s,[fee("2026-10",1000)],TODAY),TODAY),/October ar November masher tuition fee er ৳1,000 peyechi, baki ৳5,000\./);
});
// ---------- the fee after a number of classes ----------
const days=(m,a,b)=>Array.from({length:b-a+1},(_,i)=>m+"-"+String(a+i).padStart(2,"0"));
const R=x=>S(Object.assign({name:"Anika",amount:5000,date:"2026-11-10",days:[],rounds:[{from:"",per:16}]},x)),sizes=l=>l.map(x=>x.taught+"/"+x.per+(x.full?"":"+"));
test("tuition by classes: the count goes on over the months until it's full, the fee is due then, and it starts again",()=>{
  const a=R({classes:days("2026-11",20,30)});   // 11 in November
  assert.deepEqual(sizes(T.rounds(a,[],TODAY)),["11/16+"]);
  assert.deepEqual([T.late(a,[],TODAY),T.owed(a,[],TODAY),T.month(a,"2026-11",[],TODAY).leftP],[[],[],0],"November isn't late: the fee is by classes");
  const b=R({classes:days("2026-11",20,30).concat(days("2026-12",1,5))}),[x,o]=T.rounds(b,[],TODAY);
  assert.deepEqual([x.taught,x.full,x.from,x.to,x.feeP,x.leftP,x.state,o.taught,o.state],[16,true,"2026-11-20","2026-12-05",500000,500000,"due",0,"open"]);
  assert.deepEqual(T.owed(b,[],TODAY).map(y=>y.n),[1]);assert.deepEqual(T.late(b,[],TODAY),[],"done this month: to collect, not late yet");
  assert.deepEqual(T.late(b,[],"2027-01-02").map(y=>y.leftP),[500000],"a month later it is");
  const paid=T.rounds(b,[fee("2026-12",5000)],TODAY);assert.deepEqual([paid[0].state,paid[0].paidOn,paid[1].gotP],["paid","2026-12-28",0]);
  const part=T.rounds(b,[fee("2026-12",2000)],TODAY)[0];assert.deepEqual([part.state,part.gotP,part.leftP],["part",200000,300000]);
  // the 17th class is the next count's first; taking one off opens the round again
  assert.deepEqual(sizes(T.rounds(R({classes:b.classes.concat("2026-12-07")}),[],TODAY)),["16/16","1/16+"]);
  assert.deepEqual(sizes(T.rounds(R({classes:T.toggle(b,"2026-11-25")}),[],TODAY)),["15/16+"]);
  assert.deepEqual(T.rounds(S(),[],TODAY),[],"a monthly student has none");
});
test("tuition by classes: a fee paid early waits for its round; more than one fills the next; a new fee leaves the done ones alone",()=>{
  const a=R({classes:days("2026-11",20,30)}),early=[fee("2026-11",5000)];
  assert.deepEqual(T.rounds(a,early,TODAY).map(x=>[x.state,x.gotP]),[["open",500000]]);
  const b=R({classes:days("2026-11",15,30).concat(days("2026-12",1,16))});assert.deepEqual(T.rounds(b,early,TODAY).map(x=>x.state),["paid","due","open"]);
  assert.deepEqual(T.rounds(b,[fee("2026-11",7000)],TODAY).map(x=>[x.gotP,x.leftP]),[[500000,0],[200000,300000],[0,500000]]);
  const up=Object.assign({},b,T.newFee(b,6000,"2026-12"));assert.deepEqual(T.rounds(up,[],TODAY).map(x=>x.feeP),[500000,600000,600000]);
});
test("tuition by classes: turned on, changed and turned off again without touching what's done",()=>{
  // on: the months before stay monthly; it starts after the last month that's paid
  const s=S({classes:days("2026-11",1,4).concat(days("2026-12",1,10))}),paid=[fee("2026-10",3000),fee("2026-11",3000)];
  assert.equal(T.countFrom(s,paid,TODAY),"2026-12-01");assert.equal(T.countFrom(s,[],TODAY),"2026-10-05");assert.equal(T.countFrom(s,paid.concat(fee("2026-12",3000)),TODAY),"2026-12-01");
  const on=Object.assign({},s,{rounds:T.setPer(s,16,"2026-12-01",TODAY)});assert.deepEqual(on.rounds,[{from:"2026-12-01",per:16}]);
  assert.deepEqual(sizes(T.rounds(on,paid,TODAY)),["10/16+"]);assert.deepEqual(T.late(on,[paid[0]],TODAY).map(x=>x.m),["2026-11"],"November is still a month's fee");
  assert.equal(T.month(on,"2026-11",paid,TODAY).state,"paid");assert.equal(T.month(on,"2026-12",paid,TODAY).state,"count");
  // changed while counting: the same count, with the new number
  const twelve=Object.assign({},on,{rounds:T.setPer(on,12,"",TODAY)});assert.deepEqual(twelve.rounds,[{from:"2026-12-01",per:12}]);
  // changed after one is done: that one keeps its 16
  const b=R({classes:days("2026-11",15,30).concat(days("2026-12",1,3))}),c=Object.assign({},b,{rounds:T.setPer(b,12,"",TODAY)});
  assert.deepEqual(c.rounds,[{from:"",per:16},{from:"2026-12-01",per:12}]);assert.deepEqual(sizes(T.rounds(c,[],TODAY)),["16/16","3/12+"]);
  // changed on the day the last class was given: the next count has the new number at once
  const e=R({classes:days("2026-12",1,16)}),f=Object.assign({},e,{rounds:T.setPer(e,12,"",TODAY)});assert.deepEqual(sizes(T.rounds(f,[],TODAY)),["16/16","0/12+"]);
  // off: every month again, and a round that ended this month keeps its fee
  assert.deepEqual(T.setPer(on,0,"",TODAY),[],"nothing was done: as if it had never been on");
  const off=Object.assign({},b,{rounds:T.setPer(b,0,"",TODAY)});assert.deepEqual(off.rounds,[{from:"",per:16},{from:"2026-12-01",per:0}]);
  assert.deepEqual([T.late(off,[],TODAY).map(x=>x.leftP),T.month(off,"2026-12",[],TODAY).state,T.lastPer(off)],[[500000],"due",0]);
  const d=R({classes:days("2026-12",1,16)});assert.deepEqual(T.setPer(d,0,"",TODAY).pop(),{from:"2027-01-01",per:0});assert.equal(T.setPer(b,16,"",TODAY),b.rounds);
});
test("tuition by classes: everyone together, and the reminder",()=>{
  const list=[R({classes:days("2026-12",1,16)}),S({id:"s2",name:"Joy",date:"2026-12-01",days:[3]}),R({id:"s3",name:"Mim",classes:["2026-12-02"]})],x=T.summary(list,[fee("2026-12",3000,{studentId:"s2"})],TODAY);
  assert.deepEqual([x.feeP,x.gotP,x.leftP,x.lateP],[800000,300000,500000,0]);assert.deepEqual(x.rows.map(r=>r.s.name),["Anika","Joy","Mim"]);
  assert.deepEqual([x.due.map(r=>r.s.name),x.any.map(r=>r.s.name),x.today.map(r=>r.s.name)],[["Anika"],["Mim"],["Anika","Joy"]]);
  const a=list[0];assert.equal(T.remind(a,T.owed(a,[],TODAY),TODAY),"Assalamu alaikum. Anika er 16 ta class shesh hoyeche, 1 December theke 16 December porjonto. Tuition fee ৳5,000 ekhono baki ache. Shubidha moto diye dile khub upokar hoy. Dhonnobad!");
  assert.match(T.remind(a,T.owed(a,[fee("2026-12",2000)],TODAY),TODAY),/Tuition fee er ৳2,000 peyechi, baki ৳3,000\./);
});
test("tuition PDF: every class with its number, day and date, the months it's in, and what's left to pay",()=>{
  const{sheet}=require("../lib/tuitionpdf.js"),l=days("2026-11",27,30).concat(days("2026-12",1,12)),d=sheet({classes:l.slice().reverse(),per:16,count:true,full:true,feeP:500000,gotP:0,leftP:500000});
  assert.deepEqual([d.n,d.classesText,d.span,d.state],[16,"16 of 16","27 November 2026 to 12 December 2026","due"]);
  assert.deepEqual([d.classes[0],d.classes[15]],[{n:1,d:"2026-11-27",day:"Friday",date:"27 November 2026"},{n:16,d:"2026-12-12",day:"Saturday",date:"12 December 2026"}]);
  assert.deepEqual(d.months.map(m=>[m.name,m.lead,m.n,m.on.length]),[["November 2026",1,30,4],["December 2026",3,31,12]],"a week starts on Saturday");
  assert.deepEqual([sheet({classes:["2026-12-02"],per:13,full:true,leftP:0}).classesText,sheet({classes:["2026-12-02","2026-12-03"],per:0,full:true,leftP:0}).classesText],["1 of 13","2"]);
  assert.equal(sheet({classes:["2026-12-02"],per:16,count:true,full:false,leftP:5}).state,"open");
});
