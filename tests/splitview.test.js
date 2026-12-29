const test=require("node:test"),assert=require("node:assert/strict");
const PJ=require("../lib/project.js"),SV=require("../lib/splitview.js"),A=require("../agent/core.js");
const tk=n=>"৳"+n.toLocaleString("en-IN");
const rows=(...n)=>n.map(x=>typeof x==="string"?{name:x,member:true}:x);
const proj=(names,items,payments)=>({name:"Trip",members:names.map(n=>Array.isArray(n)?{name:n[0],pct:n[1]}:{name:n,pct:null}),items:items.map(([amount,paidBy])=>({cat:"Food",label:"x",amount,paidBy})),payments});

test("me: found by the name on the account, whole or a part of it, or as Me; never guessed between two",()=>{
  const f=(me,...n)=>SV.findMe(rows(...n),me,A.soundsLike);
  assert.equal(f("Mish Nayeem","Jisan","Noman","Nayeem"),2);
  assert.equal(f("mish  nayeem","Nayeem","Mish Nayeem"),1,"the whole name wins");
  assert.equal(f("Nayeem","Jisan","Nayeem Hasan"),1);
  assert.equal(f("Md. Rafi Khan","Md Sabbir","Rafi"),1,"Md is not a name to go by");
  assert.equal(f("Rafi Khan","Sabbir Khan","Joy"),-1,"a family name in common is not me");
  assert.equal(f("Mish Nayeem","Mish","Nayeem"),-1,"two who fit: nobody");
  assert.equal(f("Mish Nayeem","নোমান","নাঈম"),1,"the other script");
  assert.equal(f("Sami","Sumi","Joy"),-1,"sounding alike in the same script is someone else");
  assert.equal(f("","Me","Joy"),0);assert.equal(f("","Asha","Joy"),-1);assert.equal(f(undefined,"Asha"),-1);
  assert.equal(SV.findMe([],"Nayeem"),-1);
  assert.equal(SV.findMe([{name:"Nayeem Hasan",member:true},{name:"Nayeem",member:false}],"Mish Nayeem"),1);
});

test("a person: put in and to put in always differ by calc's balance, whatever was paid, received, carried over or moved",()=>{
  const p=proj(["Rafi","Nayeem","Joy"],[[900,"Rafi"],[90,"Nayeem"]],[{from:"Joy",to:"Rafi",amount:100}]);
  const [rafi,me,joy]=PJ.calc(p).rows.map(SV.person);
  assert.deepEqual([rafi.putP,rafi.needP,rafi.extraP],[80000,33000,47000]);
  assert.deepEqual([me.putP,me.needP,me.shortP],[9000,33000,24000]);
  assert.deepEqual([joy.putP,joy.shortP],[10000,23000]);
  const mess={split:"meals",members:[{name:"Joy",meals:10},{name:"Rafi",meals:10}],items:[{cat:"Bazar",amount:200,paidBy:"Joy"}],
    payments:[{from:"Rafi",to:"Joy",amount:500},{from:"Joy",to:"Rafi",amount:60,carry:"November"},{from:"Rafi",to:"Joy",amount:20,carriedTo:"January"}]};
  const [j,r]=PJ.calc(mess).rows.map(SV.person);
  assert.deepEqual([j.putP,j.needP,j.balP],[0,10000+32000-6000,-36000],"holding deposits: they're owed on, not spent");
  for(const x of [j,r,rafi,me,joy]){assert.equal(x.putP-x.needP,x.balP);assert.ok(x.putP>=0&&x.needP>=0)}
  assert.equal(r.needP,16000,"last month's debt is added to what has to be put in");
});

test("random bills: balances hold, grooves fit their scale, and the dial says finished only when it is",()=>{
  let s=7;const R=n=>(s=(s*48271)%2147483647)%n,N=["A","B","C","D","E","F","G","H","I","J"];
  for(let k=0;k<400;k++){
    const n=2+R(9),names=N.slice(0,n),meals=k%3===0;
    const p={name:"x",split:meals?"meals":undefined,members:names.map(x=>meals?{name:x,meals:R(30)}:{name:x,pct:null}),
      items:Array.from({length:R(8)},()=>({cat:"c",amount:(1+R(900000))/100,paidBy:R(9)?names[R(n)]:"Akbar",even:meals&&R(3)===0})),
      payments:Array.from({length:R(4)},()=>Object.assign({from:names[R(n)],to:names[R(n)],amount:(1+R(90000))/100},R(4)?{}:R(2)?{carry:"Nov"}:{carriedTo:"Jan"}))};
    const c=PJ.calc(p),v=c.rows.map(SV.person),max=SV.scaleP(v);
    for(const x of v){assert.equal(x.putP-x.needP,x.balP);assert.ok(x.putP>=0&&x.needP>=0&&x.putP<=max&&x.needP<=max);
      const m=SV.marks(x.putP,x.needP);assert.ok(m.on>=0&&m.gold>=0&&m.on+m.gold<=60);assert.equal(m.gold>0,x.balP>0);assert.equal(m.on===60&&!m.gold,x.balP===0);assert.equal(m.hand,m.on+m.gold)}
    if(c.pctOk&&!p.payments.length){const t=SV.together(v),pay=PJ.settle(c.rows);assert.equal(t.leftP,pay.reduce((a,y)=>a+y.amountP,0))}
  }
});

test("the dial: a quarter paid, a little extra, one taka short, nothing yet, not sharing",()=>{
  assert.deepEqual(SV.marks(10000,40667),{on:15,gold:0,hand:15});
  assert.deepEqual(SV.marks(480000,380000),{on:47,gold:13,hand:60});
  assert.deepEqual(SV.marks(379900,380000),{on:59,gold:0,hand:59});
  assert.deepEqual(SV.marks(380100,380000),{on:59,gold:1,hand:60});
  assert.deepEqual(SV.marks(100,380000),{on:1,gold:0,hand:1});
  assert.deepEqual(SV.marks(0,380000),{on:0,gold:0,hand:0});
  assert.deepEqual(SV.marks(380000,380000),{on:60,gold:0,hand:60});
  assert.deepEqual(SV.marks(7000,0),{on:0,gold:60,hand:60});
  assert.deepEqual(SV.marks(100,400,24),{on:6,gold:0,hand:6});
});

test("the words: who I owe, who owes me, two names, many people, nobody",()=>{
  const t=(from,to)=>({from,to,amount:1});
  assert.equal(SV.mine([t("Nayeem","Jisan"),t("Noman","Jisan")],"nayeem").text,"You owe Jisan");
  assert.deepEqual(SV.mine([t("Tania","Nayeem")],"Nayeem"),{word:"get",text:"Tania owes you"});
  assert.equal(SV.mine([t("Tania","Nayeem"),t("Joy","Nayeem")],"Nayeem").text,"Tania and Joy owe you");
  assert.equal(SV.mine([t("Nayeem","Mohammad Rezwanul"),t("Nayeem","Khandaker Tanvir")],"Nayeem").text,"You owe 2 people");
  assert.equal(SV.mine([t("a","Me"),t("b","Me"),t("c","Me")],"Me").text,"3 people owe you");
  assert.equal(SV.mine([t("Mohammad Rezwanul Karim Chowdhury","Nayeem")],"Nayeem").text,"Mohammad Rezwanul owes you","a long name by its first words");
  assert.equal(SV.brief("Wolfeschlegelsteinhausen"),"Wolfeschlegelsteinh…");assert.equal(SV.brief("আব্দুল্লাহ আল মামুন"),"আব্দুল্লাহ আল মামুন");
  assert.deepEqual(SV.mine([t("Tania","Joy")],"Nayeem"),{word:"",text:""});
});

test("settled: spent, shared, and nobody owes; an empty or a one-person project isn't",()=>{
  const s=p=>{const c=PJ.calc(p);return SV.settled(c,PJ.settle(c.rows))};
  assert.equal(s(proj(["A","B"],[[10,"A"],[10,"B"]])),true);assert.equal(s(proj(["A","B"],[[10,"A"]])),false);
  assert.equal(s(proj(["A","B"],[])),false);assert.equal(s(proj(["A"],[[10,"A"]])),false);assert.equal(s(proj([["A",30],["B",30]],[[10,"A"]])),false);
});

test("the summary to share: total, each person, who pays whom",()=>{
  const p=proj(["Jisan","Noman","Nayeem"],[[1000,"Jisan"],[120,"Noman"],[100,"Nayeem"]]);p.name="Mukta Biriyani";
  const go=p=>{const c=PJ.calc(p);return SV.splitText(p,c,c.pctOk?PJ.settle(c.rows):[],tk)};
  assert.equal(go(p),"Mukta Biriyani · split bill\nTotal: ৳1,220 (3 costs), ৳406.67 each\n\nJisan: share ৳406.66, paid ৳1,000 → gets back ৳593.34\nNoman: share ৳406.67, paid ৳120 → owes ৳286.67\nNayeem: share ৳406.67, paid ৳100 → owes ৳306.67\n\nTo settle:\nNayeem → Jisan: ৳306.67\nNoman → Jisan: ৳286.67");
  assert.match(go(proj(["A","B"],[[10,"A"],[10,"B"]])),/Everyone is even\.$/);
  assert.match(go(proj([["A",30],["B",30]],[[10,"A"]])),/don't add up to 100%/);
  assert.match(go(proj([],[[10,"A"]])),/Add the people sharing this/);
});
