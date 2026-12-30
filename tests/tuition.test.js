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
