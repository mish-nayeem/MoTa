// The agent and Tuition: agent/tuition.js through agent/core.js, the way the app uses it
const test=require("node:test"),assert=require("node:assert");const A=require("../agent/core.js"),U=require("../agent/tuition.js"),T=require("../lib/tuition.js"),P=require("../lib/tuition-plan.js"),M=require("../agent/mode.js");
const TODAY="2027-01-02";   // a Saturday
const day=n=>new Date(Date.parse(TODAY+"T00:00:00Z")+n*864e5).toISOString().slice(0,10);
const S=(id,name,x)=>Object.assign({id,type:"student",name,amount:5000,date:"2026-10-01",days:[],classes:[],createdAt:1},x);
const anika=x=>S("a","Anika",Object.assign({rounds:[{from:"",per:4}],classes:[day(-9),day(-6)]},x)),mim=x=>S("b","Mim",Object.assign({days:[6,1],slots:[{d:6,t:"18:00",m:60},{d:1,t:"18:00",m:60}]},x)),rafi=x=>S("c","Rafi",Object.assign({days:[6],slots:[{d:6,t:"19:30",m:60}]},x));
const say=(text,intent,entries,more)=>A.plan(A.blankIntent(intent),Object.assign({entries:entries||[anika(),mim(),rafi()],today:TODAY,texts:[text]},more));
const R=d=>Object.fromEntries(A.describeDraft(d)),set=r=>{assert.equal(r.kind,"preview",r.text||r.question);return Object.assign({},...r.draft.steps.map(s=>s.set))};
const op=d=>A.draftToOp(d,{uid:"u",opId:"op1",now:9});
const save=(entries,r)=>U.after(entries,r.draft.steps);

test("agent: a class that was given is counted, on the day the user said, and never twice",()=>{
  let r=say("Anika ke poraisi",{action:"class_taken",person:"Anika"});assert.deepEqual(set(r).classes,[day(-9),day(-6),TODAY]);assert.equal(R(r.draft).Count,"2 → 3 of 4");assert.equal(R(r.draft).Type,"Class given");
  assert.equal(A.doneText(r.draft),"Counted ✓ Anika, today: 3 of 4 classes.");
  const o=op(r.draft);assert.deepEqual([o.docId,o.steps[0].do,o.steps[0].expect.classes],["a","update",[day(-9),day(-6)]]);
  // in Bangla, yesterday, and the last Monday, which was five days ago
  assert.deepEqual(set(say("গতকাল আনিকাকে পড়াইছি",{action:"class_taken",person:"আনিকাকে",when:"গতকাল"})).classes,[day(-9),day(-6),day(-1)]);
  assert.deepEqual(set(say("kalke Anika ke poraisilam",{action:"class_taken",person:"Anika",when:"kalke"})).classes.pop(),day(-1),"kal is yesterday: it has been given");
  assert.deepEqual(set(say("shombar Anika ke poraisi",{action:"class_taken",person:"Anika",when:"shombar"})).classes,[day(-9),day(-6),day(-5)]);
  // a day the model made up doesn't count: the message says none, so it's today
  assert.deepEqual(set(say("Anika ke poraisi",{action:"class_taken",person:"Anika",when:"gotokal",date:"yesterday"})).classes.pop(),TODAY);
  // the last one of four
  r=say("1 ar 2 tarikh e Anika ke poraisi",{action:"class_taken",person:"Anika",when:"1 ar 2 tarikh e"});assert.equal(R(r.draft).Count,"2 → 4 of 4");assert.match(R(r.draft).Payment,/5,000 to collect: 4 classes done/);assert.match(A.doneText(r.draft),/4 classes are done: collect ৳5,000\. The PDF/);
  // already there, before the first day, not come yet, and only a number
  assert.match(say("Anika ke poraisi",{action:"class_taken",person:"Anika"},[anika({classes:[TODAY]})]).text,/1 of 4\. The class today is counted already/);
  assert.match(say("Anika ke poraisi",{action:"class_taken",person:"Anika"},[anika({date:day(3),classes:[]})]).text,/first day is Tuesday/);
  assert.match(say("Anika ke 5 ta class koraisi",{action:"class_taken",person:"Anika"}).text,/Which days were they/);
  assert.match(say("Sumi ke poraisi",{action:"class_taken",person:"Sumi"}).text,/no student called “Sumi”.*Anika, Mim, Rafi/);
});
test("agent: nobody named: the one who had a class today, a question when there are more, or all of them",()=>{
  let r=say("ajke class nisi",{action:"class_taken"});assert.equal(r.kind,"ask");assert.deepEqual(r.choices.map(c=>c.label),["Mim","Rafi","All of them"]);
  r=say("ajke class nisi",{action:"class_taken",person:r.choices[2].value});assert.deepEqual(r.draft.steps.map(s=>s.id),["b","c"]);assert.equal(A.doneText(r.draft),"Counted ✓ Mim, today: 1 in January.\nCounted ✓ Rafi, today: 1 in January.");
  assert.deepEqual(say("ajke sob class nisi",{action:"class_taken"}).draft.steps.map(s=>s.id),["b","c"]);
  assert.equal(say("ajke class nisi",{action:"class_taken"},[anika(),mim()]).draft.steps[0].id,"b");
  assert.deepEqual(say("class nisi",{action:"class_taken"},[anika(),S("d","Joya")]).choices.map(c=>c.label),["Anika","Joya"],"nothing planned: whoever it was");
  assert.match(say("class nisi",{action:"class_taken"},[]).text,/no students yet/);assert.equal(say("class nisi",{action:"class_taken"},[],{tuitionOff:"Tuition is turned off."}).off,"tuition");
});
test("agent: a class that didn't happen comes off the count; one that won't is no class that day, and the week stays",()=>{
  // tapped by hand, then it turned out there was none
  let r=say("Anika r ajker class ta hoy nai, remove koro",{action:"class_off",person:"Anika",when:"ajker"},[anika({classes:[day(-6),TODAY]})]);assert.deepEqual(set(r),{classes:[day(-6)]});assert.equal(R(r.draft).Count,"2 → 1 of 4");assert.equal(A.doneText(r.draft),"Done ✓ Anika: the class today is taken off, 1 of 4 classes.");
  r=say("gotokal Anika r class hoy nai",{action:"class_off",person:"Anika",when:"gotokal"},[anika({classes:[day(-6),day(-1)]})]);assert.deepEqual(set(r).classes,[day(-6)]);
  r=say("kal Anika r class hoy nai",{action:"class_off",person:"Anika",when:"kal"},[anika({classes:[day(-6),day(-1)]})]);assert.deepEqual(set(r).classes,[day(-6)],"kal, and it didn't happen: yesterday");
  // no day said: the last one that's written
  r=say("Anika r class ta remove koro",{action:"class_off",person:"Anika"});assert.deepEqual(set(r).classes,[day(-9)]);assert.match(R(r.draft)["Taken off"],/27 Dec/);
  // from the user's own screenshot: nothing named, one class today
  r=say("আমি কাকে আজকে পড়াবো না ক্লাসটা ক্যান্সেল করো",{action:"class_off",when:"আজকে"},[anika(),mim()]);assert.deepEqual(set(r),{once:[{on:TODAY,off:true}]});assert.equal(R(r.draft).Type,"Class cancelled");assert.equal(R(r.draft)["No class"],"Today");
  const l=save([anika(),mim()],r);assert.equal(T.planOn(l[1],TODAY),null);assert.equal(T.planOn(l[1],day(7)).t,"18:00");
  r=say("আনিকা কি আজকে টিউশন ক্লাসটা নেবো না ক্যানসেল করো",{action:"class_off",person:"আনিকা",when:"আজকে"});assert.equal(r.kind,"answer");assert.match(r.text,/Anika: 2 of 4 classes\. No class is written or planned today, so there's nothing to take off/);
  // tomorrow won't happen; Monday's is meant, not last Monday
  r=say("shombar Mim ke porabo na",{action:"class_off",person:"Mim",when:"shombar"});assert.deepEqual(set(r).once,[{on:day(2),off:true}]);assert.match(A.doneText(r.draft),/no class on Monday/);
  // it was given and the day is today: off the count, and off the day
  r=say("ajke Mim er class hoy nai",{action:"class_off",person:"Mim",when:"ajke"},[mim({classes:[TODAY]})]);assert.deepEqual(set(r),{classes:[],once:[{on:TODAY,off:true}]});
});
test("agent: class days and times: every week or one day, with the clash and the times that are free",()=>{
  let r=say("Anika ke shoni shom budh bikal 5 tay porai, dedh ghonta",{action:"set_class_time",person:"Anika",when:"shoni shom budh bikal 5 tay porai, dedh ghonta"});
  assert.deepEqual(set(r),{days:[1,3,6],slots:[6,1,3].map(d=>({d,t:"17:00",m:90}))});assert.equal(R(r.draft).Day,"Every Saturday, Monday and Wednesday");assert.equal(R(r.draft).Time,"5:00 PM – 6:30 PM");
  assert.match(r.draft.warnings[0],/Clash\. Every Saturday: Mim \(6:00 PM – 7:00 PM\) starts before Anika \(5:00 PM – 6:30 PM\) is over/);assert.match(r.draft.warnings.find(x=>/^Free/.test(x)),/^Free then: 4:00 PM, 4:15 PM, 4:30 PM\.$/);
  // one weekday: every week or only this time?
  r=say("Mim er class shombar 7 tay",{action:"set_class_time",person:"Mim",when:"shombar 7 tay"});assert.deepEqual(r.choices.map(c=>c.label),["Every Monday","Only Monday"]);
  assert.deepEqual(set(say("Mim er class shombar 7 tay",{action:"set_class_time",person:"Mim",when:"shombar 7 tay"},null,{scope:"once"})),{once:[{on:day(2),t:"19:00",m:60}]});
  assert.deepEqual(set(say("Mim er class shombar 7 tay",{action:"set_class_time",person:"Mim",when:"shombar 7 tay"},null,{scope:"week"})).slots,[{d:6,t:"18:00",m:60},{d:1,t:"19:00",m:60}]);
  // a date is one day; "proti" is every week; a time alone is for the days there are
  assert.deepEqual(set(say("kal Anika ke 7 tay porabo",{action:"set_class_time",person:"Anika",when:"kal 7 tay"})),{once:[{on:day(1),t:"19:00",m:60}]});
  assert.deepEqual(set(say("proti shombar Anika r class 5 ta theke 6:30",{action:"set_class_time",person:"Anika",when:"proti shombar 5 ta theke 6:30"})).slots,[{d:1,t:"17:00",m:90}]);
  r=say("Mim er class ekhon theke 5 tay",{action:"set_class_time",person:"Mim",when:"5 tay"});assert.deepEqual(r.draft.steps[0].set.slots.map(x=>x.t),["17:00","17:00"]);assert.ok(!r.draft.warnings.some(x=>/You also wrote/.test(x)),"a time isn't an amount");
  // moved to another day, this time or for good
  const mv={action:"set_class_time",person:"Mim",when:"shombar er class mongolbar e 4 tay"},tx="Mim er shombar er class mongolbar e niye jao 4 tay";
  assert.equal(say(tx,mv).kind,"ask");assert.deepEqual(set(say(tx,mv,null,{scope:"once"})).once,[{on:day(2),off:true},{on:day(3),t:"16:00",m:60}]);assert.deepEqual(set(say(tx,mv,null,{scope:"week"})),{days:[2,6],slots:[{d:6,t:"18:00",m:60},{d:2,t:"16:00",m:60}]});
  // the same said without "move": the day before "class" gives way to the one after it. Two days with a class each stay two
  const mv1=(tx,when,more)=>say(tx,{action:"set_class_time",person:"Mim",when},null,more);
  r=mv1("Mim er ajker class kal 4 tay nibo","ajker class kal 4 tay");assert.deepEqual(set(r).once,[{on:TODAY,off:true},{on:day(1),t:"16:00",m:60}]);assert.equal(R(r.draft).Day,"Today → Tomorrow");
  assert.deepEqual(set(mv1("মিমের আজকের ক্লাস কালকে ৪ টায় নিবো","আজকের ক্লাস কালকে ৪ টায়")).once,[{on:TODAY,off:true},{on:day(1),t:"16:00",m:60}]);
  assert.deepEqual(set(mv1("Mim er ajker class mongolbar 4 tay","ajker class mongolbar 4 tay")).once,[{on:TODAY,off:true},{on:day(3),t:"16:00",m:60}],"today's class: this time only, no question");
  assert.deepEqual(mv1("Mim er shombar er class mongolbar 4 tay nibo","shombar er class mongolbar 4 tay").choices.map(c=>c.value),["week","once"]);
  assert.deepEqual(set(mv1("Mim er class aj ar kal 4 tay","aj ar kal 4 tay")).once,[{on:TODAY,t:"16:00",m:60},{on:day(1),t:"16:00",m:60}]);
  assert.deepEqual(set(mv1("Mim er ajker class rat 9 tay","ajker class rat 9 tay")).once,[{on:TODAY,t:"21:00",m:60}]);
  // a free time offered for today is still to come
  r=say("ajke Mim 7 tay porbe",{action:"set_class_time",person:"Mim",when:"ajke 7 tay"},null,{now:"18:40"});assert.match(r.draft.warnings.join(" "),/Free then: 8:30 PM, 8:45 PM, 9:00 PM\./);
  assert.match(say("rat 8 tay Anika ke shonibar porai",{action:"set_class_time",person:"Anika",when:"rat 8 tay shonibar"}).draft.warnings.join(" "),/^Clash/);
  assert.ok(say("Anika ke robi shom 9 tay porai",{action:"set_class_time",person:"Anika",when:"robi shom 9 tay"}).draft.warnings.some(x=>/I took it as 9:00 PM/.test(x)));
  assert.match(say("Anika r class time set koro",{action:"set_class_time",person:"Anika"}).question,/Which days and what time for Anika/);
});
test("agent: how far the homes are, in minutes or kilometres; a new distance can show a clash",()=>{
  let r=say("Mim theke Rafi r basa 40 minute",{action:"set_travel",person:"Mim",to_person:"Rafi",when:"40 minute"});assert.deepEqual([r.draft.steps[0].id,r.draft.steps[0].set],["b",{ways:[{to:"c",min:40}]}]);
  assert.match(r.draft.warnings[0],/Clash\. Every Saturday: Only 30 min between Mim and Rafi, and the way takes 40\./);assert.match(A.doneText(r.draft),/Mim to Rafi is 40 min\. Now it clashes/);
  assert.deepEqual(set(say("amar basa theke Rafi 3 km",{action:"set_travel",person:"Rafi",when:"3 km"})).ways,[{to:"home",km:3}]);assert.equal(R(say("amar basa theke Rafi 3 km",{action:"set_travel",person:"Rafi",when:"3 km"}).draft)["The way"],"3 km, about 20 min");
  assert.deepEqual(set(say("amar basa theke Rafi 3 km",{action:"set_travel",person:"amar basa",to_person:"Rafi",when:"3 km"})).ways,[{to:"home",km:3}]);
  assert.deepEqual(set(say("Anika r basa Mirpur 10 e",{action:"set_travel",person:"Anika",description:"Mirpur 10"})),{place:"Mirpur 10"});
  assert.equal(say("Anika r basa kothay",{action:"set_travel",person:"Anika",description:"Mirpur 10"}).kind,"ask","an area the user never said isn't kept");
  // two in one message, kept with the same student: neither is lost
  r=say("Anika theke Mim 20 minute ar Anika theke Rafi 15 minute",{action:"add_many",items:[{action:"set_travel",person:"Anika",to_person:"Mim",when:"20 minute"},{action:"set_travel",person:"Anika",to_person:"Rafi",when:"15 minute"}]});
  assert.equal(r.draft.type,"batch");const st=op(r.draft).steps;assert.deepEqual(st[1].set.ways,[{to:"b",min:20},{to:"c",min:15}]);assert.deepEqual(st[1].expect.ways,[{to:"b",min:20}]);assert.match(A.doneText(r.draft),/Anika to Mim is 20 min.*\n.*Anika to Rafi is 15 min/);
  const e=A.validateDraft({type:"tuition",steps:[{id:"a",set:{amount:1}}]},{entries:[anika()]});assert.equal(e.length,1,"never the fee");
});
test("agent: a day put in order: the way in between, when to leave, what isn't known, and who to teach on a free day",()=>{
  const l=[anika({ways:[{to:"home",min:25},{to:"b",min:20}]}),mim({ways:[{to:"c",min:40}]}),rafi()];
  let r=say("ajker tuition gula time moto shajao",{action:"plan_day",when:"ajker"},l);assert.deepEqual(r.draft.steps.map(s=>[s.id,s.set.once]),[["c",[{on:TODAY,t:"19:40",m:60}]]]);assert.equal(R(r.draft).Rafi,"7:40 PM – 8:40 PM, was 7:30 PM");assert.equal(r.draft.steps.length,1,"Mim's stays");
  // three named, with the hours
  r=say("kal Anika, Mim ar Rafi ke porabo 4 ta theke rat 9 tar moddhe, time ta thik koro",{action:"plan_day",person:"Anika, Mim, Rafi",when:"kal 4 ta theke rat 9 tar moddhe"},l);
  const got=save(l,r),D=P.day(got,day(1));assert.deepEqual(D.timed.map(x=>x.s.name+" "+P.hhmm(x.a)),["Anika 16:00","Mim 17:20","Rafi 19:00"]);assert.equal(D.clashes.length,0);assert.equal(R(r.draft)["Leave home"],"3:35 PM");assert.ok(!r.draft.warnings.length,r.draft.warnings.join());
  r=say("kal Anika, Mim ar Rafi ke porabo 4 ta theke 6 tar moddhe",{action:"plan_day",person:"Anika, Mim, Rafi",when:"kal 4 ta theke 6 tar moddhe"},l);assert.match(r.draft.warnings.join(" "),/It ends at 8:00 PM, after the 6:00 PM you said/);
  // a way nobody told is said, with the words to tell it
  r=say("kal Anika ar Rafi ke porabo, shajao",{action:"plan_day",person:"Anika, Rafi",when:"kal"},l);assert.equal(r.draft.warnings.length,1);assert.match(r.draft.warnings[0],/I don't know how far .* Say “.* theke .* er basa 20 minute”/);
  // late in the day, nothing is put in the past
  r=say("ajker tuition shajao",{action:"plan_day",when:"ajker"},l,{now:"18:20"});assert.ok(r.draft.steps.every(s=>s.set.once[0].t>="18:30"),JSON.stringify(r.draft.steps));
  assert.match(say("kal shajao",{action:"plan_day",when:"kal"}).text,/No class is planned tomorrow\. Say who you'll teach/);assert.match(say("shajao",{action:"plan_day",when:"ajke"},[mim()]).text,/One class today: Mim 6:00 PM/);
});
test("agent: questions about the classes: a day, a student, the count, the fee and the clashes",()=>{
  const l=[anika({classes:[day(-9),day(-6),day(-4),day(-3)]}),mim({ways:[{to:"home",min:25},{to:"c",min:40}],place:"Banani"}),rafi()],q=(text,i,x)=>say(text,Object.assign({action:"query",query_kind:"classes"},i),l,x).text;
  const a=q("ajke kar kar class ache?",{when:"ajke"});assert.match(a,/^2 classes today:\n• 6:00 PM – 7:00 PM · Mim · 25 min from home\n• 7:30 PM – 8:30 PM · Rafi · clash\nLeave home at 5:35 PM\.\nClash: Only 30 min between Mim and Rafi, and the way takes 40\./);
  assert.match(q("Anika r koyta class hoise?",{person:"Anika"}),/^Anika: 0 of 4 classes\nTo collect: ৳5,000 for 4 classes \(24 Dec 2026 to 30 Dec 2026\)/);
  assert.match(q("Mim er next class kobe?",{person:"Mim"}),/Next class: Today, 6:00 PM\nEvery week: Sat 6:00 PM, Mon 6:00 PM\nLives in Banani/);
  assert.match(q("kar beton baki?",{}),/^To collect:\n• Anika · ৳5,000/);assert.match(q("ei shoptah e kono clash ache?",{period:"this_week"}),/^One clash in the next 7 days:\n• Today: Only 30 min/);
  assert.match(q("kal kono clash ache?",{when:"kal"}),/^No clash tomorrow\./);assert.match(q("kal kar class?",{when:"kal"}),/^No class is planned tomorrow\.$/);assert.match(q("shoptaher routine bolo",{}),/The next 7 days:\nToday\n.*Mim[\s\S]*Monday\n.*Mim/);
  assert.match(q("kar koyta class holo?",{}),/^Classes now:\n• Anika: 0 of 4 classes\n• Mim: 0 in January/);
});
test("agent: a fee a student pays goes to the classes that are done, or to the month",()=>{
  const l=[anika({classes:[day(-9),day(-6),day(-4),day(-3)]}),mim()],e=(text,i)=>say(text,Object.assign({action:"add_earning",date:"today"},i),l).draft;
  let d=e("Anika aj beton 5000 dilo",{person:"Anika",amount:5000});assert.equal(R(d)["Fee for"],"Anika, 4 classes, 24 Dec 2026 to 30 Dec 2026");const x=op(d).data;assert.deepEqual([x.type,x.studentId,x.forMonth,x.party],["earning","a","2026-12","Anika"]);
  assert.equal(T.owed(l[0],l.concat(x),TODAY).length,0,"and it isn't owed any more");
  d=e("aj Mim tuition fee 3000 dilo",{person:"Mim",amount:3000});assert.equal(op(d).data.studentId,"b");assert.match(d.warnings.join(),/2,000 of Mim/);
  assert.equal(op(e("aj Anika 300 dilo cha er",{person:"Anika",amount:300})).data.studentId,undefined,"money that isn't a fee stays plain");assert.equal(op(e("aj Karim 5000 dilo",{person:"Karim",amount:5000})).data.studentId,undefined);
});
test("agent mode: the timetable of a day, and a student's times, home and ways",()=>{
  const l=[anika(),mim({ways:[{to:"home",min:25},{to:"c",min:40}],place:"Banani",slots:[{d:6,t:"18:00",m:60}]}),rafi()],ctx={entries:l,today:TODAY,texts:["x"],seen:new Set(),dates:new Set(),addons:{tuition:T,plan:P}};
  const t=M.runTool("get_tuition",{day:TODAY},ctx).result;assert.deepEqual(t.classes.map(c=>[c.student,c.from,c.way_there,c.clash]),[["Mim","6:00 PM","25 min from home",undefined],["Rafi","7:30 PM","40 min from Mim","only 30 min to get there"]]);assert.equal(t.leave_home_at,"5:35 PM");
  const m=M.runTool("get_tuition",{student:"Mim"},ctx).result;assert.deepEqual([m.class_times,m.way_from],[["Saturday 6:00 PM, 1 h"],["home: 25 min","Rafi: 40 min"]]);assert.ok(!/Banani/.test(JSON.stringify([m,t])),"where a student lives stays on the phone");
  assert.deepEqual(M.runTool("get_tuition",{},ctx).result.clashes_next_7_days,[TODAY+": Mim and Rafi"]);
  assert.ok(M.toolsFor({tuition:T,plan:P,shop:{}},{},{}).length<=13,"no room for more than 13");
});
test("agent: how long the way takes is a question for the map: to whom, from where, which day; and what's written when there's none",()=>{
  const l=[anika({ways:[{to:"home",min:25},{to:"b",min:20}],place:"Mirpur 10"}),mim(),rafi()],ask=(text,person,more)=>say(text,Object.assign({action:"query",query_kind:"classes",person},more),l),road=r=>{assert.ok(r.apply&&r.apply.road,r.text);const{id,from,d}=r.apply.road;return[id,from,d]};
  let r=ask("Anika r basay jete ekhn kotokkhon lagbe?","Anika");assert.deepEqual(road(r),["a","",""]);assert.equal(r.text,"You wrote 25 min from home to Anika's.");
  assert.deepEqual(road(ask("আনিকার বাসায় যেতে কতক্ষণ লাগবে?","Anika")),["a","",""]);assert.deepEqual(road(ask("rastay jam kemon?",null)),["","",""]);assert.deepEqual(road(ask("ajke kokhon ber hobo?",null)),["","",""]);
  assert.deepEqual(road(ask("Anika theke Mim er basay jete koto somoy lage?","Anika, Mim")),["b","a",""]);assert.deepEqual(road(ask("Mim er basa theke Anika r basa jete kotokhon lage?","Anika, Mim")),["a","b",""]);assert.deepEqual(road(ask("how long to get to Mim from Anika","Mim, Anika")),["b","a",""]);
  assert.deepEqual(road(ask("kal Mim er basay jete kotokkhon lagbe?","Mim",{when:"kal"})),["b","",day(1)]);
  for(const[t,p]of[["kal kar kar class ache?",null],["Anika r koyta class hoise?","Anika"],["kono clash ache?",null],["Anika ke koto taka baki?","Anika"]])assert.equal(ask(t,p).apply,undefined,t);
  // read as something else by the model: put right only when it's plainly this
  const w=(a,t)=>U.wayIntent(A.blankIntent(a),t);assert.equal(w({action:"set_travel",person:"Anika"},"Anika r basay jete kotokkhon lagbe?").query_kind,"classes");assert.equal(w({action:"unsupported"},"rastay jam kemon?").query_kind,"classes");
  assert.equal(w({action:"set_travel",person:"Anika",when:"20 minute"},"Anika r basa jete 20 minute lage").action,"set_travel");assert.equal(w({action:"unsupported"},"ajke abohawa kemon?").action,"unsupported");
});
test("agent: the map's answer in words",()=>{
  const s=anika({place:"Mirpur 10"}),W={id:"a",from:"",d:"",written:"You wrote 25 min from home to Anika's."},x=o=>Object.assign({s,w:{pin:{}},from:"here",mode:"DRIVE",heavy:true,r:{min:28,usual:18,km:6.2,via:"Mirpur Rd"},x:{a:17*60},c:{there:16*60+28,leave:16*60+32,late:0}},o),t=(o,w)=>U.roadText(x(o),Object.assign({},W,w),TODAY).text;
  assert.equal(t(),"28 min to Anika's home now, the traffic is heavy.\nWithout traffic it's 18 min. 6.2 km, by Mirpur Rd.\nThe class is at 5:00 PM. Leave by 4:32 PM.");
  assert.match(t({c:{there:17*60+13,leave:16*60+32,late:13}}),/Leave now: you'd be 13 min late\.$/);assert.match(t({x:null,c:{there:16*60+28,leave:null,late:0},heavy:false}),/^28 min to Anika's home now, with the traffic\.[^]*You'd be there by 4:28 PM\.$/);
  assert.match(t({w:{area:"Mirpur 10",about:true}}),/I only know the area, Mirpur 10, so this is about\./);assert.match(t({from:"Mim",x:null,c:{there:0,leave:null,late:0}},{from:"b"}),/^28 min to Anika's home from Mim's now/);
  assert.match(t({d:day(1),at:16*60+30,from:"home",c:{there:0,leave:16*60+32,late:0}}),/^About 28 min to Anika's home from your home tomorrow around 4:30 PM, the traffic is heavy\.[^]*The class is at 5:00 PM\. Leave by 4:32 PM\.$/);
  assert.equal(t({r:{here:true}}),"You're at Anika's home already.");
  const off=U.roadText({code:"off",s},W,TODAY);assert.match(off.text,/^You wrote 25 min from home to Anika's\. For the time with the traffic, turn on the map/);assert.equal(off.go.act,"tab:tuition");
  assert.match(U.roadText({code:"noplace",s},Object.assign({},W,{written:""}),TODAY).text,/^I don't know where Anika lives\./);assert.match(U.roadText({code:"none"},W,TODAY).text,/No class is left today/);assert.match(U.roadText({code:"quota",s,text:"The key's free limit is used up for now. Try again later."},W,TODAY).text,/^You wrote 25 min.*free limit/);
});
test("agent mode: the way now goes to the model as minutes: no place, no road's name, no point",async()=>{
  const asked=[],l=[anika({place:"Mirpur 10",pin:{lat:23.8069,lng:90.3687},ways:[{to:"home",min:25}]}),mim()],road=async(id,o)=>{asked.push(id);return{s:l[0],w:{pin:l[0].pin},x:{a:17*60},from:"here",mode:"DRIVE",heavy:true,r:{min:28,usual:18,km:6.2,via:"Mirpur Rd"},c:{there:16*60+28,leave:16*60+32,late:0}}};
  const ctx=a=>({entries:l,today:TODAY,texts:["x"],seen:new Set(),dates:new Set(),addons:Object.assign({tuition:T,plan:P},a)});
  let r=await M.runTool("get_tuition",{student:"Anika",way_now:true},ctx({road}));assert.deepEqual(asked,["a"]);assert.deepEqual([r.result.minutes_now,r.result.minutes_without_traffic,r.result.leave_by],[28,18,"4:32 PM"]);assert.equal(r.step,"Looking at the road to Anika's home");assert.doesNotMatch(JSON.stringify(r),/Mirpur|23\.8|90\.3/);
  r=await M.runTool("get_tuition",{student:"Anika",way_now:true},ctx({}));assert.match(r.result.error,/map isn't on/);assert.equal(r.result.written_by_the_user,"25 min from home");
  assert.doesNotMatch(JSON.stringify(M.runTool("get_tuition",{student:"Anika"},ctx({road})).result),/Mirpur|23\.8|90\.3/);assert.equal(asked.length,1,"only when it's asked");
  // through the whole loop: the answer waits for the map
  let n=0;const out=await M.run({ask:async q=>{n++;return n===1?{calls:[{name:"get_tuition",args:{student:"Anika",way_now:true}}],turn:{}}:{text:"Ekhn "+/"minutes_now":(\d+)/.exec(JSON.stringify(q.turns))[1]+" minute lagbe."}},text:"Anika r basay jete kotokkhon?",entries:l,today:TODAY,texts:["Anika r basay jete kotokkhon?"],addons:{tuition:T,plan:P,road}});
  assert.equal(out.text,"Ekhn 28 minute lagbe.");assert.deepEqual(out.steps,["Looking at the road to Anika's home"]);
});
