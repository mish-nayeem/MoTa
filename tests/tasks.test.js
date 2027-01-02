const{test}=require("node:test"),assert=require("node:assert/strict");
const T=require("../lib/tasks.js");
const TODAY="2026-12-30";   // a Wednesday
const r=(t,today=TODAY)=>{const x=T.read(t,today);return[x.name,x.date,x.time,x.every,x.cost]};

test("tasks: a typed line gives its day, time, money and how often; the rest is the task",()=>{
  for(const[t,want]of[
    ["kal bikal 5 tay bazar korte hobe 500 taka",["Bazar korte hobe","2026-12-31","17:00","",500]],
    ["Call Rahim tomorrow at 5:30 pm",["Call Rahim","2026-12-31","17:30","",null]],
    ["কাল সকাল ১০টায় ডাক্তার",["ডাক্তার","2026-12-31","10:00","",null]],
    ["পরশু বিকেল ৪টায় মিটিং",["মিটিং","2027-01-01","16:00","",null]],
    ["Friday doctor",["Doctor","2027-01-01","","",null]],["shukrobar e doctor dekhabo",["Doctor dekhabo","2027-01-01","","",null]],
    ["15 Jan rent dite hobe ৳8,000",["Rent dite hobe","2027-01-15","","",8000]],["Jan 15 visa",["Visa","2027-01-15","","",null]],["28/12/2026 form",["Form","2026-12-28","","",null]],
    ["15 Jan er moddhe visa",["Visa","2027-01-15","","",null]],["pay rent by friday",["Pay rent","2027-01-01","","",null]],["5 tarikh e wifi bill",["Wifi bill","2027-01-05","","",null]],["31 tarikhe hisab",["Hisab","2026-12-31","","",null]],
    ["protidin hata",["Hata",TODAY,"","day",null]],["proti shukrobar bazar",["Bazar","2027-01-01","","week",null]],["every month house rent 12k tk",["House rent",TODAY,"","month",12000]],
    ["raat 9 ta osudh",["Osudh",TODAY,"21:00","",null]],["raat 12 tay birthday call",["Birthday call",TODAY,"00:00","",null]],["7 tay namaz",["Namaz",TODAY,"19:00","",null]],
    ["Buy 2 kg chal",["Buy 2 kg chal","","","",null]],["mone koriye dio kal bill",["Bill","2026-12-31","","",null]],["remind me to call Abbu tonight",["Call Abbu",TODAY,"","",null]],
    ["bikale hatbo",["Bikale hatbo","","","",null]],["Kalo jama kinbo",["Kalo jama kinbo","","","",null]],["sat rong",["Sat rong","","","",null]],["5 ta dim",["5 ta dim","","","",null]],["31/2 x",["31/2 x","","","",null]]])
    assert.deepEqual(r(t),want,t);
  assert.equal(T.read("wednesday gym",TODAY).date,TODAY);assert.equal(T.read("next wednesday gym",TODAY).date,"2027-01-06");
  assert.deepEqual(T.read("kal bazar, poroshu doctor",TODAY).dates.sort(),["2026-12-31","2027-01-01"]);assert.equal(r("")[0],"");
});
test("tasks: ticking a repeating one moves it on, never one day at a time for every day missed",()=>{
  const d=(every,date,today,day)=>T.nextDate({every,date,day},today);
  assert.equal(d("day","2026-12-30",TODAY),"2026-12-31");assert.equal(d("day","2026-12-20",TODAY),"2026-12-31");assert.equal(d("day","2027-01-02",TODAY),"2027-01-03");
  assert.equal(d("week","2026-12-25",TODAY),"2027-01-01");assert.equal(d("week","2026-11-06",TODAY),"2027-01-01");
  assert.equal(d("month","2027-01-31","2027-01-31",31),"2027-02-28");assert.equal(d("month","2027-02-28","2027-02-28",31),"2027-03-31");assert.equal(d("month","2026-09-05",TODAY,5),"2027-01-05");
  const t={type:"task",name:"Gym",date:TODAY,state:"doing",every:"day",did:["2026-12-29"],steps:[{t:"a",ok:true},{t:"b"}]},p=T.finish(t,TODAY);
  assert.deepEqual(p,{date:"2026-12-31",state:"todo",did:["2026-12-29",TODAY],steps:[{t:"a"},{t:"b"}]});assert.ok(T.doneOn(Object.assign({},t,p),TODAY));
  assert.deepEqual(T.finish({name:"x",state:"todo"},TODAY),{state:"done",doneOn:TODAY});
});
test("tasks: in groups by when, starred first, and today's count with what's late",()=>{
  const l=[{id:1,date:"2026-12-29",state:"todo",cost:100},{id:2,date:TODAY,time:"18:00",state:"todo"},{id:3,date:TODAY,time:"09:00",state:"doing"},{id:4,date:TODAY,state:"todo",star:true,cost:50.5},{id:5,date:"2026-12-31",state:"todo"},
    {id:6,date:"2027-01-06",state:"todo",cost:70},{id:7,date:"2027-02-01",state:"todo"},{id:8,date:"",state:"todo",cost:20},{id:9,date:TODAY,state:"done",doneOn:TODAY,cost:999},{id:10,date:"2026-12-31",state:"todo",every:"day",did:[TODAY]}];
  assert.deepEqual(T.groups(l.filter(T.isOpen),TODAY).map(g=>[g.k,g.list.map(t=>t.id)]),[["late",[1]],["today",[4,3,2]],["tomorrow",[5,10]],["week",[6]],["later",[7]],["none",[8]]]);
  const s=T.summary(l,TODAY);assert.deepEqual([s.open,s.todo,s.doing,s.done,s.late,s.today,s.did,s.all,s.costP,s.laterP],[9,8,1,1,1,3,2,6,17050,7000]);
  assert.deepEqual(T.people([{party:"Rafi",state:"todo"},{party:"rafi ",state:"todo"},{party:"Ali",state:"doing"},{party:"Gone",state:"done"}]),["Ali","Rafi"]);
});
test("tasks: days and times in words",()=>{
  const d=x=>T.dayText(x,TODAY);assert.deepEqual([d(TODAY),d("2026-12-31"),d("2026-12-29"),d("2027-01-04"),d("2027-01-06"),d("2026-12-01"),d("")],["Today","Tomorrow","Yesterday","Monday","6 Jan 2027","1 Dec",""]);
  assert.deepEqual(["00:05","12:00","17:30","9:00",""].map(T.clock),["12:05 AM","12:00 PM","5:30 PM","",""]);assert.equal(T.whenText({date:"2026-12-31",time:"17:00"},TODAY),"Tomorrow, 5:00 PM");
});
test("tasks: only what's filled in is kept, in the shape the rules take",()=>{
  const c=T.clean({name:" Rent ",date:"2027-01-31",time:"9:00",every:"month",party:" ",cost:"8000.555",steps:[],desc:"",createdAt:5,junk:1,state:"done"});
  assert.deepEqual(c,{type:"task",name:"Rent",date:"2027-01-31",state:"todo",createdAt:5,every:"month",day:31,cost:8000.56});
  // a month's own day stays the 31st after February, until its date is changed
  assert.equal(T.clean({name:"a",date:"2027-02-28",was:"2027-02-28",day:31,every:"month"}).day,31);assert.equal(T.clean({name:"a",date:"2027-02-10",was:"2027-02-28",day:31,every:"month"}).day,10);
  assert.deepEqual(T.clean({name:"a",time:"10:00",every:"day",state:"done",doneOn:TODAY,createdAt:1}),{type:"task",name:"a",date:"",state:"done",createdAt:1,doneOn:TODAY});
  assert.deepEqual(T.stepsOf("- Chal\n2) Dal\n\n  Tel ",[{t:"Dal",ok:true},{t:"Gone",ok:true}]),[{t:"Chal"},{t:"Dal",ok:true},{t:"Tel"}]);assert.equal(T.stepsOf("x\n".repeat(50)).length,T.MAX_STEPS);
});
test("tasks: the message for someone, and the phone's own calendar",()=>{
  const t={name:"Bazar",date:"2026-12-31",time:"17:00",party:"Rafi",steps:[{t:"Chal"}],desc:"Taka ami dibo"};
  assert.equal(T.ask(t,TODAY),"Rafi, ei kaj ta ektu kore dio: Bazar (kalke, 5:00 PM).\n- Chal\nTaka ami dibo\nHoye gele amake janio. Dhonnobad!");
  const u=x=>Object.fromEntries(new URL(T.calendar(x,TODAY)).searchParams);assert.equal(new URL(T.calendar(t,TODAY)).host,"calendar.google.com");
  assert.equal(u(t).dates,"20261231T170000/20261231T180000");assert.equal(u(t).text,"Bazar");assert.equal(u({name:"a",date:"2026-12-31",every:"week"}).dates,"20261231/20270101");assert.equal(u({name:"a",every:"week"}).recur,"RRULE:FREQ=WEEKLY");
  assert.equal(u({name:"a",date:TODAY,time:"23:30"}).dates,"20261230T233000/20261230T235900");
});
test("tasks: in a live room, whoever does it moves it, its writer and the owner change it",()=>{
  const room={id:"r",name:"Office",status:"open",ownerUid:"o",uids:["o","a","b"]},live=id=>room.uids.includes(id),may=(me,x,r=room)=>{const m=T.roomMay(r,me,x,live);return(m.edit?"e":"")+(m.move?"m":"")};
  const x={createdBy:"a",who:"b"};assert.deepEqual(["o","a","b","z"].map(m=>may(m,x)),["em","em","m",""]);assert.equal(may("b",{createdBy:"a",who:"o"}),"");assert.equal(may("b",{createdBy:"a",who:""}),"m");assert.equal(may("b",{createdBy:"a",who:"n_1"}),"m");
  assert.equal(may("o",x,Object.assign({},room,{status:"closed"})),"");
  const f=T.fromRoom({id:"t",what:"Design",who:"b",date:TODAY,state:"doing",createdBy:"a",createdAt:1},room,"a",id=>"N"+id);assert.deepEqual([f.name,f.party,f.mine,f.roomName,f.state],["Design","Nb",false,"Office","doing"]);assert.equal(T.fromRoom({who:"a"},room,"a",String).party,"");
});
