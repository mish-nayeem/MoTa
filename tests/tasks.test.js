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

/* ---------- the agent ---------- */
const A=require("../agent/core.js"),DAY0="2027-01-02";   // a Saturday
const ENT=[{id:"a",type:"task",name:"Pay the wifi bill",date:"2026-12-31",state:"todo",cost:800,createdAt:1},{id:"b",type:"task",name:"Bazar",date:DAY0,time:"17:30",state:"todo",steps:[{t:"Rice",ok:true},{t:"Oil"}],createdAt:2},
  {id:"c",type:"task",name:"Doctor",date:"2027-01-03",state:"todo",party:"Rafi",projectId:"p",createdAt:3},{id:"w",type:"task",name:"Morning walk",date:DAY0,state:"todo",every:"day",did:["2027-01-01"],createdAt:4},
  {id:"z",type:"task",name:"Send the invoice",date:"2027-01-01",state:"done",doneOn:DAY0,createdAt:5},{id:"p",type:"project",name:"Cox trip",date:DAY0,members:[],items:[],createdAt:6},{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:5000,createdAt:7}];
const say=(text,o,x)=>A.plan(A.blankIntent(o),Object.assign({entries:ENT,today:DAY0,texts:[].concat(text),confirmedDates:[]},x)),op=d=>A.draftToOp(d,{uid:"u",opId:"op1",now:9});
const R=d=>Object.fromEntries(A.describeDraft(d));
test("agent: a task is made from the user's own words for the day, the time and the money",()=>{
  let r=say("kal bikal 5 tay doctor dekhate hobe, 800 taka lagbe",{action:"add_task",description:"Doctor",when:"kal bikal 5 tay",amount:800});
  assert.equal(r.kind,"preview");assert.deepEqual(r.draft.task,{type:"task",name:"Doctor",date:"2027-01-03",state:"todo",time:"17:00",cost:800});
  assert.deepEqual(op(r.draft).steps[0].data,{type:"task",name:"Doctor",date:"2027-01-03",state:"todo",time:"17:00",cost:800,createdAt:9,source:"ai_agent",operationId:"op1",createdBy:"u"});
  assert.equal(A.doneText(r.draft),"Saved ✓ Task: Doctor, Tomorrow, 5:00 PM.");assert.equal(R(r.draft).When,"Tomorrow, 5:00 PM");
  // a day the model made up is not taken, and neither is a 5 from "5 tay" as money
  r=say("doctor dekhate hobe",{action:"add_task",description:"Doctor",when:"2027-02-01"});assert.equal(r.draft.task.date,"");
  r=say("kal 5 tay doctor",{action:"add_task",description:"Doctor",when:"kal 5 tay",amount:5});assert.equal(r.draft.task.cost,undefined);
  // the model said the day its own way: the message itself is read
  r=say("kal 5 tay doctor",{action:"add_task",description:"Doctor",when:"tomorrow at 5 PM"});assert.equal(r.draft.task.date+r.draft.task.time,"2027-01-0317:00");
  r=say("আগামীকাল সকাল ১০টায় ব্যাংকে যেতে হবে",{action:"add_task",description:"ব্যাংকে যাওয়া"});assert.equal(r.draft.task.date+r.draft.task.time,"2027-01-0310:00");
  r=say("proti shukrobar bazar: chal, dal ar tel",{action:"add_task",description:"Bazar: chal, dal ar tel",when:"proti shukrobar"});assert.equal(r.draft.task.every+r.draft.task.date,"week2027-01-08");assert.deepEqual(r.draft.task.steps,[{t:"Chal"},{t:"Dal"},{t:"Tel"}]);
  r=say("Cox trip er hotel Rafi book korbe",{action:"add_task",description:"Book the hotel",person:"Rafi",project:"Cox trip"});assert.equal(r.draft.task.party+r.draft.task.projectId,"Rafip");assert.equal(R(r.draft).Project,"Cox trip");
  assert.equal(say("ekta task add koro",{action:"add_task"}).kind,"ask");assert.match(say("bazar aj",{action:"add_task",description:"bazar",when:"aj"}).draft.warnings[0],/already have this task/);
});
test("agent: several tasks in one message, each on its own day, next to money",()=>{
  const r=say("shukrobar bazar, 10 tarikh wifi bill ar aj lunch 120",{action:"add_many",items:[{action:"add_task",description:"Bazar",when:"shukrobar"},{action:"add_task",description:"Wi-Fi bill",when:"10 tarikh"},{action:"add_expense",amount:120,description:"Lunch",expense_kind:"micro",date:"today"}]});
  assert.equal(r.draft.type,"batch");assert.deepEqual(r.draft.items.slice(0,2).map(x=>x.task.date),["2027-01-08","2027-01-10"]);assert.equal(R(r.draft).Total,"Spent ৳120");
  assert.deepEqual(op(r.draft).steps.map(s=>s.data.type),["task","task","micro"]);
  // one with no day of its own doesn't borrow another's
  const q=say("kal doctor, ar bike ta thik korte hobe",{action:"add_many",items:[{action:"add_task",description:"Doctor",when:"kal"},{action:"add_task",description:"Fix the bike"}]});assert.deepEqual(q.draft.items.map(x=>x.task.date),["2027-01-03",""]);
  assert.ok(!("Total" in R(q.draft)));
});
test("agent: done, and the money with it when it's said",()=>{
  let r=say("bazar er kaj ta hoye gese",{action:"finish_task",target_text:"bazar"});assert.deepEqual(op(r.draft).steps,[{do:"update",id:"b",set:{state:"done",doneOn:DAY0},expect:r.draft.expect}]);assert.equal(A.doneText(r.draft),"Done ✓ Bazar.");
  r=say("aj hata shesh",{action:"finish_task",target_text:"walk",when:"aj"});assert.deepEqual(r.draft.set,{date:"2027-01-03",state:"todo",did:["2027-01-01",DAY0]});assert.match(A.doneText(r.draft),/Next: Tomorrow/);
  r=say("wifi er kaj ta done",{action:"finish_task",target_text:"wifi"});assert.match(A.doneText(r.draft),/may have cost ৳800: say “Pay the wifi bill 800”/);
  r=say("wifi bill 800 dilam bkash theke, kaj ta done",{action:"finish_task",target_text:"wifi bill",amount:800,account:"bKash",expense_kind:"macro"});
  assert.equal(r.draft.type,"batch");const s=op(r.draft).steps;assert.deepEqual([s[0].data.type,s[0].data.amount,s[0].data.accountId,s[1].id,s[1].set.state],["macro",800,"bk","a","done"]);
  assert.equal(say("wifi bill 800 dilam, kaj ta done",{action:"finish_task",target_text:"wifi bill",amount:800}).field,"expense_kind");
  r=say("ajker sob kaj done",{action:"finish_task",when:"ajker"});assert.deepEqual(r.draft.items.map(x=>x.targetId),["b","w"]);
  assert.equal(say("kaj ta done",{action:"finish_task"}).field,"target");assert.match(say("gym er kaj done",{action:"finish_task",target_text:"gym"}).text,/couldn't find an open task/);
});
test("agent: another day, another name, all of them at once, and deleting",()=>{
  let r=say("bazar er task ta porshu sokal 11 tay koro",{action:"edit_entry",target_type:"task",target_text:"bazar",when:"porshu sokal 11 tay"});assert.deepEqual(r.draft.set,{date:"2027-01-04",time:"11:00"});assert.match(R(r.draft).When,/^Today, 5:30 PM → Monday, 11:00 AM$/);
  assert.deepEqual(A.validateDraft(r.draft,{entries:ENT}),[]);
  // a new time alone leaves it on its day, and the day it's on now isn't taken for the new one
  r=say("doctor er task ta bikal 5 tay koro",{action:"edit_entry",target_type:"task",target_text:"doctor",when:"bikal 5 tay"});assert.deepEqual(r.draft.set,{time:"17:00"});
  r=say("kalker doctor ta porshu koro",{action:"edit_entry",target_type:"task",target_text:"doctor"});assert.deepEqual(r.draft.set,{date:"2027-01-04"});
  r=say("invoice er kaj ta abar kal korte hobe",{action:"edit_entry",target_type:"task",target_text:"invoice",when:"kal"});assert.deepEqual([r.draft.set,r.draft.unset],[{date:"2027-01-03",state:"todo"},["doneOn"]]);
  r=say("ajker sob kaj kalke niye jao",{action:"bulk_edit",target_type:"task",when:"kalke"});assert.deepEqual(r.draft.ops.map(o=>[o.id,o.set.date]),[["b","2027-01-03"],["w","2027-01-03"]]);
  r=say("late gula aj korbo",{action:"bulk_edit",target_type:"task",when:"aj"});assert.deepEqual(r.draft.ops.map(o=>[o.id,o.set.date]),[["a",DAY0]]);
  r=say("doctor er task delete koro",{action:"delete_entry",target_type:"task",target_text:"doctor"});assert.equal(op(r.draft).steps[0].id,"c");
  r=say("sob task delete koro",{action:"bulk_delete",target_type:"task",period:"all"});assert.equal(r.draft.count,5);assert.equal(R(r.draft).Type,"Delete all 5 tasks");
});
test("agent: what's left, for a day, a person or a project, and what was done",()=>{
  const ask=(t,o)=>say(t,Object.assign({action:"query",query_kind:"tasks"},o)).text;
  let s=ask("ajke ki ki kaj ache?",{when:"ajke"});assert.match(s,/^3 open tasks for today:\nLate:\n• Pay the wifi bill · 31 Dec 2026 · ৳800\nToday:\n• Bazar · 5:30 PM · 1 of 2 steps\n• Morning walk\n/);
  assert.match(ask("ki ki kaj baki?",{period:"all"}),/^4 open tasks:/);assert.match(ask("Rafi er ki kaj baki",{person:"Rafi"}),/^1 open task for Rafi:\n• Doctor · Rafi$/m);assert.match(ask("Cox trip er kaj",{project:"Cox trip"}),/in Cox trip:/);
  assert.match(ask("aj ki ki korlam",{when:"aj"}),/^1 task done today:\n• Send the invoice$/);assert.match(ask("kon kaj gula late?",{}),/^1 open task late:/);assert.match(ask("porshu ki kaj",{when:"porshu"}),/^No open tasks for Monday\.$/);
  assert.match(A.plan(A.blankIntent({action:"query",query_kind:"tasks"}),{entries:[],today:DAY0,texts:["ki kaj"]}).text,/no tasks yet/);
  assert.deepEqual(A.plan(A.blankIntent({action:"open_page",page:"tasks"}),{entries:[],today:DAY0,texts:["tasks khulo"]}).nav,{tab:"tasks"});
});
test("agent: saved once, kept whole, and it stops when the task changed meanwhile",async()=>{
  const docs={b:Object.assign({},ENT[1])},ref=id=>({id,get:async()=>snap(id)}),snap=id=>({exists:!!docs[id],data:()=>docs[id],ref:ref(id)}),db={doc:ref,runTransaction:async f=>f({get:async r=>snap(r.id),set:(r,d)=>{docs[r.id]=d},update:(r,d)=>Object.assign(docs[r.id],d),delete:r=>{delete docs[r.id]}})};
  const r=say("bazar er kaj done",{action:"finish_task",target_text:"bazar"}),o=op(r.draft);assert.equal((await A.commitOp(o,db)).status,"saved");assert.equal(docs.b.state,"done");assert.equal((await A.commitOp(o,db)).status,"duplicate");
  docs.b=Object.assign({},ENT[1],{date:"2027-01-09"});await assert.rejects(A.commitOp(o,db),/changed since the preview/);
});
test("agent: with Tasks turned off it says so, and the money in the same message still goes in",()=>{
  const off={tasksOff:"Tasks is turned off."};
  for(const o of[{action:"add_task",description:"Doctor"},{action:"finish_task",target_text:"bazar"},{action:"query",query_kind:"tasks"}]){const r=say("kaj",o,off);assert.deepEqual([r.kind,r.text,r.off],["answer","Tasks is turned off.","tasks"])}
  const r=say("kal doctor ar aj lunch 120",{action:"add_many",items:[{action:"add_task",description:"Doctor",when:"kal"},{action:"add_expense",amount:120,description:"Lunch",expense_kind:"micro",date:"today"}]},off);
  assert.equal(r.draft.type,"micro");assert.match(r.draft.warnings[0],/^Left out — Doctor: Tasks is turned off/);
});
