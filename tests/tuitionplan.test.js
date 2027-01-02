// The Tuition schedule: lib/tuition-plan.js, and what lib/tuition.js counts from it
const test=require("node:test"),assert=require("node:assert");const T=require("../lib/tuition.js"),P=require("../lib/tuition-plan.js");
const MON="2027-01-04",TODAY="2027-01-02";   // a Monday; today is a Saturday
const S=(id,name,x)=>Object.assign({id,type:"student",name,amount:5000,date:"2026-10-01",days:[1],classes:[]},x),slot=(t,m,d)=>({d:d==null?1:d,t,m:m||60});
const A=x=>S("a","Anika",Object.assign({slots:[slot("17:00",90)],ways:[{to:"home",min:25},{to:"b",min:20}]},x)),B=x=>S("b","Mim",Object.assign({slots:[slot("18:30")],ways:[{to:"c",min:10}]},x)),C=x=>S("c","Rafi",Object.assign({slots:[slot("20:30")],ways:[{to:"home",km:2.5}]},x));
const at=l=>l.map(x=>x.s.name+" "+P.hhmm(x.a));

test("schedule: a day in order, the way to each class, and what clashes: an overlap, or too little time to get there",()=>{
  const d=P.day([C(),B(),A()],MON);assert.deepEqual(at(d.timed),["Anika 17:00","Mim 18:30","Rafi 20:30"]);
  assert.deepEqual(d.timed.map(x=>[x.way&&x.way.min,x.clash,x.short]),[[25,"",0],[20,"tight",20],[10,"",0]]);
  assert.equal(P.clock(d.timed[0].leave),"4:35 PM");assert.deepEqual([d.travel,P.clock(d.back),d.timed[1].prev.s.id],[70,"9:45 PM","a"],"2.5 km home is about 15 minutes");
  const o=P.day([A(),B({slots:[slot("18:00")]})],MON).timed[1];assert.deepEqual([o.clash,o.short],["over",30]);
  // a long class that's still going on counts, not only the one just before
  const l=P.day([A({slots:[slot("16:00",240)]}),B({slots:[slot("16:30",30)]}),C({slots:[slot("19:00")]})],MON).timed;assert.deepEqual([l[2].prev.s.id,l[2].clash],["a","over"]);
  assert.deepEqual(P.day([A(),C()],MON).unknown,1,"nobody said how far Anika is from Rafi");
});
test("schedule: one day can be different from the week, and the month's plan and today follow it",()=>{
  const a=A(),off=Object.assign({},a,P.setOnce(a,MON,{off:true},TODAY)),later=Object.assign({},a,P.setOnce(a,MON,{t:"19:00",m:60},TODAY)),extra=Object.assign({},a,P.setOnce(a,"2027-01-05",{t:"16:00"},TODAY));
  assert.deepEqual([T.planOn(a,MON),T.planOn(off,MON),T.planOn(later,MON)],[{t:"17:00",m:90,once:false},null,{t:"19:00",m:60,once:true}]);
  assert.deepEqual(T.planOn(extra,"2027-01-05"),{t:"16:00",m:90,once:true});assert.equal(T.planOn(off,1).t,"17:00","the week stays as it is");
  assert.deepEqual([a,off,extra].map(s=>T.month(s,"2027-01",[],TODAY).plan),[4,3,5]);
  assert.deepEqual(T.summary([off],[],MON).today,[]);assert.deepEqual(T.summary([extra],[],"2027-01-05").today.map(r=>r.s.id),["a"]);
  assert.deepEqual([T.planOn(a,"2026-09-28"),T.planOn(Object.assign({},a,{till:"2027-01-03"}),MON)],[null,null],"not before the first day or after the last");
  assert.deepEqual(P.setOnce(Object.assign({},off,{once:off.once.concat({on:"2026-10-05",off:true})}),MON,null,TODAY).once,[],"put back, and what's long over is let go");
});
test("schedule: the week's days and times together, and taken out again",()=>{
  const a=S("a","Anika",{days:[3]}),x=Object.assign({},a,P.setWeek(a,[6,1],"17:00",90));assert.deepEqual([x.days,x.slots],[[1,3,6],[{d:6,t:"17:00",m:90},{d:1,t:"17:00",m:90}]]);
  const y=Object.assign({},x,P.setWeek(x,[1],"18:00"));assert.deepEqual(y.slots[1],{d:1,t:"18:00",m:90},"as long as before");assert.equal(T.planOn(y,3).t,"","a day without a time");
  assert.deepEqual(P.dropWeek(y,[1]),{days:[3,6],slots:[{d:6,t:"17:00",m:90}]});
  const w=P.week([x],TODAY);assert.deepEqual(w.map(d=>d.d),["2027-01-02","2027-01-03","2027-01-04","2027-01-05","2027-01-06","2027-01-07","2027-01-08"]);assert.deepEqual(w.map(d=>d.n),[1,0,1,0,1,0,0]);
  assert.deepEqual(P.week([x]).map(d=>d.d),T.WEEK);
});
test("schedule: a way is kept once, whichever way round it's said; kilometres alone are about",()=>{
  const l=[S("a","Anika"),S("b","Mim")],r=P.setWay(l,"b","a",{min:20});assert.deepEqual([r.s.id,r.ways],["a",[{to:"b",min:20}]]);l[0].ways=r.ways;
  assert.deepEqual([P.way(l,"a","b").min,P.way(l,"b","a").min,P.way(l,"a","home"),P.way(l,"a","a")],[20,20,null,null]);
  assert.deepEqual(P.setWay(l,"a","b",{km:3}).ways,[{to:"b",km:3}]);l[0].ways=[{to:"b",km:3}];assert.deepEqual(P.way(l,"b","a"),{min:20,km:3,about:true});
  assert.deepEqual(P.setWay(l,"b","a",null).ways,[]);assert.deepEqual(P.setWay(l,"home","b",{min:30.4}),{s:l[1],ways:[{to:"home",min:30}]});assert.equal(P.setWay(l,"x","home",{min:5}),null);
  assert.deepEqual(["20","20 min","1 h 10 min","3 km","২০ মিনিট","2.5km","1.5 h",""," "].map(P.readWay),[{min:20},{min:20},{min:70},{km:3},{min:20},{km:2.5},{min:90},null,null]);assert.deepEqual(["far","0","900 min","-5","3 kg"].map(P.readWay),[false,false,false,false,false]);
});
test("schedule: a day put in order: set times move as little as they have to, and a free day takes the shortest way",()=>{
  const l=[A(),B(),C()],it=d=>P.day(l,d).timed.map(x=>({s:x.s,m:x.m,own:x.a}));
  const r=P.arrange(l,it(MON));assert.deepEqual(at(r.list),["Anika 17:00","Mim 18:50","Rafi 20:30"]);assert.deepEqual(r.list.map(x=>x.moved),[false,true,false]);assert.equal(r.travel,70);
  assert.deepEqual([P.clock(r.leave),P.clock(r.home),r.unknown,r.late],["4:35 PM","9:45 PM",[],false]);
  // three homes, none with a time: a and b are close, c is far from both
  const X=[S("a","A",{ways:[{to:"home",min:30},{to:"b",min:5},{to:"c",min:40}]}),S("b","B",{ways:[{to:"home",min:10},{to:"c",min:35}]}),S("c","C",{ways:[{to:"home",min:5}]})],f=P.arrange(X,X.map(s=>({s,m:60,own:null})),{from:16*60});
  assert.deepEqual([f.travel,f.list[1].s.id,P.hhmm(f.list[0].a)],[60,"a","16:00"]);
  const all=[["a","b","c"],["a","c","b"],["b","a","c"],["b","c","a"],["c","a","b"],["c","b","a"]].map(o=>["home",...o,"home"]).map(w=>w.slice(1).reduce((n,x,i)=>n+P.way(X,w[i],x).min,0));assert.equal(Math.min(...all),60,"no order is shorter");
  // a way nobody told is a quarter of an hour, and it's said; what goes on too long is said too
  const u=P.arrange([S("a","A"),S("b","B")],[{s:S("a","A"),m:60,own:null},{s:S("b","B"),m:60,own:null}],{from:17*60,until:19*60});assert.deepEqual([at(u.list),u.unknown.length,u.late],[["A 17:00","B 18:15"],1,true]);
  assert.deepEqual(P.arrange(l,it(MON),{from:15*60,fresh:true}).list[0].a,900);
});
test("schedule: where another class fits without touching the others",()=>{
  const l=[A(),B({days:[],slots:[]}),C()];   // 5:00 to 6:30, and 8:30 to 9:30
  assert.deepEqual(P.free(l,l[1],MON,60,18*60+30).map(P.hhmm),["15:30","19:00","19:15"],"20 minutes from Anika's, 10 to Rafi's");
  assert.deepEqual(P.free(l,l[1],MON,60,18*60+30,{after:17*60+10}).map(P.hhmm),["19:00","19:15"],"today, a time that has passed isn't free");
  for(const a of P.free(l,l[1],MON,60,18*60+30,{n:40})){const d=P.day([l[0],Object.assign({},l[1],P.setOnce(l[1],MON,{t:P.hhmm(a),m:60},TODAY)),l[2]],MON);assert.equal(d.clashes.length,0,P.hhmm(a))}
});
