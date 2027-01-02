// The way on a map: lib/tuition-map.js, and the schedule with the map's times. Google is a pretend one here
const test=require("node:test"),assert=require("node:assert");const G=require("../lib/tuition-map.js"),P=require("../lib/tuition-plan.js"),B=require("../lib/backup.js");
const HERE={pin:{lat:23.78,lng:90.4}},HOME={pin:{lat:23.8069,lng:90.3687}},NOW=Date.parse("2027-01-02T10:00:00Z");
const ok=(min,usual,km,via)=>({ok:true,status:200,json:async()=>({routes:[{duration:min*60+"s",staticDuration:usual*60+"s",distanceMeters:km*1000,description:via}]})}),no=(status,error)=>({ok:false,status,json:async()=>({error})});
const make=(answer,o)=>{const sent=[],s=G.make(Object.assign({now:()=>s.t,key:()=>"KEY",fetch:async(url,q)=>{sent.push({url,headers:q.headers,body:JSON.parse(q.body),credentials:q.credentials});return typeof answer==="function"?answer(sent.length):answer}},o));s.t=NOW;s.sent=sent;return s};

test("map: what's pasted for a home is read: the two numbers, in Bangla too, and the long links of Google Maps",()=>{
  const at={lat:23.8069,lng:90.3687};
  for(const t of["23.8069, 90.3687","23.8069 90.3687","(23.8069, 90.3687)"," ২৩.৮০৬৯, ৯০.৩৬৮৭ ","https://maps.google.com/?q=23.8069,90.3687","https://www.google.com/maps/search/?api=1&query=23.8069%2C90.3687","https://www.google.com/maps/search/23.8069,+90.3687"])assert.deepEqual(G.readPin(t),at,t);
  // the pin itself, not the middle of what the screen showed
  assert.deepEqual(G.readPin("https://www.google.com/maps/place/Mirpur+10/@23.80,90.36,17z/data=!4m6!3m5!1s0x0:0x0!8m2!3d23.8069!4d90.3687!16s"),at);
  assert.equal(G.readPin(""),null);assert.equal(G.readPin("https://maps.app.goo.gl/AbC123"),"short","only Google can open it");
  for(const t of["Mirpur 10","20 min","23.8","95.1, 90.3","https://example.com/@23.80,90.36","23, 90"])assert.equal(G.readPin(t),false,t);
  assert.deepEqual([G.pinText(at),G.pinText(null),G.isPin({lat:"1",lng:2}),G.isPin(at)],["23.8069, 90.3687","",false,true]);
});
test("map: only two places, how and when go to Google, with the user's own key; never a name",async()=>{
  const s=make(ok(27.4,18,6.23,"Mirpur Rd")),r=await s.road(HERE,G.where({name:"Anika",phone:"017",amount:5000,place:"Mirpur 10",pin:HOME.pin}),{mode:"DRIVE"});
  assert.deepEqual([r.min,r.usual,r.km,r.via,r.at],[28,18,6.2,"Mirpur Rd",NOW]);
  const q=s.sent[0];assert.equal(q.url,"https://routes.googleapis.com/directions/v2:computeRoutes");assert.equal(q.headers["X-Goog-Api-Key"],"KEY");assert.equal(q.credentials,"omit");
  assert.deepEqual(q.body,{origin:{location:{latLng:{latitude:23.78,longitude:90.4}}},destination:{location:{latLng:{latitude:23.8069,longitude:90.3687}}},travelMode:"DRIVE",languageCode:"en",regionCode:"BD",units:"METRIC",routingPreference:"TRAFFIC_AWARE_OPTIMAL"});
  // only the area is known: it's asked by its name. On foot there's no traffic. A later hour is asked as that hour, one that's over as now
  await s.road(HERE,G.where({name:"Mim",place:"Kazipara"}),{mode:"WALK",at:NOW+36e5});assert.deepEqual([s.sent[1].body.destination,s.sent[1].body.routingPreference,s.sent[1].body.departureTime],[{address:"Kazipara"},undefined,undefined]);
  await s.road(HERE,HOME,{mode:"TWO_WHEELER",at:NOW+36e5});assert.equal(s.sent[2].body.departureTime,"2027-01-02T11:00:00.000Z");await s.road(HERE,HOME,{mode:"TWO_WHEELER",at:NOW-36e5});assert.equal(s.sent[3].body.departureTime,undefined);
  assert.doesNotMatch(JSON.stringify(s.sent),/Anika|Mim|017|5000/);assert.equal(G.where({name:"Joya"}),null);
  assert.equal(G.link(HOME,"TWO_WHEELER"),"https://www.google.com/maps/dir/?api=1&destination=23.8069%2C90.3687&travelmode=two-wheeler");assert.match(G.link({area:"Mirpur 10 & 11"},"DRIVE"),/destination=Mirpur%2010%20%26%2011&travelmode=driving$/);
});
test("map: the same road isn't asked twice within three minutes, and two at once are one",async()=>{
  const s=make(ok(20,18,5));await Promise.all([s.road(HERE,HOME,{}),s.road(HERE,HOME,{})]);assert.equal(s.sent.length,1);s.t+=2*60e3;await s.road(HERE,HOME,{});assert.equal(s.sent.length,1);s.t+=2*60e3;await s.road(HERE,HOME,{});assert.equal(s.sent.length,2);
});
test("map: what went wrong is said in words, and nothing is asked without a key",async()=>{
  const code=async a=>{try{await make(a).road(HERE,HOME,{});return""}catch(e){assert.equal(e.message,G.SAY[e.code]);return e.code}};
  assert.equal(await code(no(400,{message:"API key not valid. Please pass a valid API key.",status:"INVALID_ARGUMENT"})),"key");assert.equal(await code(no(403,{message:"Routes API has not been used in project 1 before or it is disabled."})),"denied");
  assert.equal(await code(no(429,{status:"RESOURCE_EXHAUSTED"})),"quota");assert.equal(await code(no(400,{message:"Address not found"})),"noroad");assert.equal(await code({ok:true,status:200,json:async()=>({})}),"noroad");assert.equal(await code(no(503,{})),"other");
  assert.equal(await code(()=>{throw new TypeError("Failed to fetch")}),"offline");
  const s=make(ok(1,1,1),{key:()=>""});await assert.rejects(s.road(HERE,HOME,{}),e=>e.code==="nokey");assert.equal(s.sent.length,0);
  // where the phone is: refused, not known, and known
  const geo=(f)=>make(ok(1,1,1),{geo:{getCurrentPosition:f}}).here();await assert.rejects(geo((a,b)=>b({code:1})),e=>e.code==="blocked");await assert.rejects(geo((a,b)=>b({code:2})),e=>e.code==="nogps");await assert.rejects(make(ok(1,1,1)).here(),e=>e.code==="nogps");
  assert.deepEqual(await geo(a=>a({coords:{latitude:23.7800001,longitude:90.4,accuracy:12.4}})),{pin:{lat:23.78,lng:90.4},near:12});
});
test("map: when to leave, how late, if the traffic is heavy, and being there already",()=>{
  const r={min:28,usual:18};assert.deepEqual(G.forClass(r,17*60,16*60),{there:16*60+28,leave:16*60+32,late:0});assert.equal(G.forClass(r,17*60,16*60+45).late,13);assert.deepEqual(G.forClass(r,null,600),{there:628,leave:null,late:0});
  assert.deepEqual([G.heavy(r),G.heavy({min:20,usual:18}),G.heavy({min:62,usual:55}),G.heavy({min:7,usual:3})],[true,false,false,true]);
  assert.ok(Math.abs(G.apart(HERE.pin,HOME.pin)-4360)<60,String(G.apart(HERE.pin,HOME.pin)));assert.ok(G.apart(HOME.pin,{lat:23.8075,lng:90.3687})<G.AT);
});
test("map: a day and its order use the map's times while they're there, and nothing of them is written",()=>{
  const S=(id,name,t,x)=>Object.assign({id,type:"student",name,amount:5000,date:"2026-10-01",days:[6],slots:[{d:6,t,m:60}]},x),l=[S("a","Anika","17:00",{ways:[{to:"home",min:25},{to:"b",min:20}]}),S("b","Mim","18:25")],D="2027-01-02";
  const roads=(a,b)=>[a,b].sort().join()==="a,b"?{min:34,km:6.2,live:true}:null;
  let d=P.day(l,D);assert.deepEqual([d.timed[1].clash,d.timed[1].way.min,d.timed[0].leave],["",20,16*60+35]);
  d=P.day(l,D,roads);assert.deepEqual([d.timed[1].clash,d.timed[1].short,d.timed[1].way.live,d.timed[0].leave],["tight",9,true,16*60+35],"what the map didn't say is what's written");
  const r=P.arrange(l,d.timed.map(x=>({s:x.s,m:x.m,own:x.a})),{roads});assert.deepEqual(r.list.map(x=>[x.s.id,P.hhmm(x.a)]),[["a","17:00"],["b","18:35"]]);assert.deepEqual(P.arrange(l,d.timed.map(x=>({s:x.s,m:x.m,own:x.a})),{}).list.map(x=>P.hhmm(x.a)),["17:00","18:25"]);
  assert.deepEqual(l[0].ways,[{to:"home",min:25},{to:"b",min:20}]);
  // the point of a home is in the backup; Google's times have nowhere to be
  const b=B.parseBackup(JSON.stringify(B.makeBackup([Object.assign({createdAt:1,classes:[],pin:HOME.pin},l[0])])),{uid:"u"});assert.deepEqual(b.entries[0].pin,HOME.pin);
});
