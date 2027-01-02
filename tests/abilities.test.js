// The one list of what the agent can do (agent/abilities.js): nothing the app has is missing from it, every line has a message and a
// test, and every message in it does what the list says. Run with: npm test
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const L=require("../agent/abilities.js"),A=require("../agent/core.js"),E=require("../agent/eval.js"),K=require("../agent/guide.js"),M=require("../agent/mode.js"),MEM=require("../agent/memory.js"),BK=require("../lib/backup.js"),{B}=require("./guidebook.js");
const app=read("index.html"),rules=read("firestore.rules"),npm=JSON.parse(read("package.json")).scripts.test;

/* ---------- what there is, read from the app itself ---------- */
const FEATS=new Function("return "+/const FEATS=(\[[^]*?\]\]);/.exec(app)[1])().map(f=>f[0]);
const MINE=rules.slice(0,rules.indexOf("match /admins/")),uniq=l=>[...new Set(l)];
// every kind of record: what a backup holds, and every type the database takes
const KINDS=uniq(BK.TYPES.concat([...MINE.matchAll(/d\.type (?:==|!=) '(\w+)'/g)].map(m=>m[1]),[...MINE.matchAll(/d\.type in \[([^\]]*)\]/g)].flatMap(m=>m[1].match(/\w+/g))));
// every list kept inside a record (a loan's repayments, a student's classes), and the map point
const PARTS=uniq([...MINE.matchAll(/d\.(\w+) is (?:list|map)/g)].map(m=>m[1]));
// every place of its own in the database, but the records
const PLACES=uniq([...rules.matchAll(/match ((?:\/[\w{}]+)+) \{/g)].map(m=>m[1].split("/").filter(x=>x&&x[0]!=="{")).map(l=>l.join("/")).filter(x=>!["databases/documents","users/entries"].includes(x)).map(x=>x.split("/")[x.startsWith("users/")?1:0]));
// what's wrong with a list. Used on the real one, and below on broken ones
function wrong(rows,has={}){
  const X=Object.assign({FEATS,KINDS,PARTS,PLACES},has),out=[],all=k=>rows.flatMap(r=>r[k]||[]),miss=(what,list,k)=>list.filter(x=>!all(k).includes(x)).forEach(x=>out.push(what+" missing: "+x));
  miss("feature",X.FEATS,"feat");miss("record",X.KINDS,"kind");miss("part of a record",X.PARTS,"part");miss("place",X.PLACES,"col");
  const acts=rows.flatMap(r=>L.VERBS.flatMap(v=>r[v]||[])).map(x=>x.act);
  A.ACTIONS.filter(a=>!["query","cancel","unsupported"].includes(a)).concat(A.QUERY_KINDS).filter(a=>!acts.includes(a)).forEach(a=>out.push("action or question missing: "+a));
  for(const r of rows)for(const v of L.VERBS){const c=r[v],at=r.n+" / "+v;
    if(!c||!c.length){out.push(at+": nothing written");continue}
    for(const x of c){
      if("no" in x){if(!/^.{20,}[.]$/.test(x.no||""))out.push(at+": no reason");continue}
      if(!(x.say||[]).length||x.say.some(t=>!t||!t.trim()))out.push(at+": no message");
      else if(x.act!=="sms"&&(x.say.length!==3||!/[\u0980-\u09ff]/.test(x.say[1])||/[\u0980-\u09ff]/.test(x.say[0]+x.say[2])))out.push(at+": not in Banglish, Bangla and English");
      const[f,name]=(x.test||"").split(/: (.*)/s);
      if(!x.out&&!x.topic&&!(f&&fs.existsSync(path.join(__dirname,f))&&npm.includes("tests/"+f)&&read("tests/"+f).includes('test("'+name+'"')))out.push(at+": no test");
    }}
  return out;
}

test("nothing is missing from the list: every feature, every kind of record, every action and question, each with a message and a test",()=>{
  assert.ok(FEATS.length>=16&&KINDS.length>=17&&PARTS.length>=15&&PLACES.length>=12,[FEATS.length,KINDS.length,PARTS.length,PLACES.length].join());
  assert.deepEqual(wrong(L.ROWS),[]);
  // and nothing is listed that the app doesn't have
  for(const[k,l]of[["feat",FEATS],["kind",KINDS],["part",PARTS],["col",PLACES]])for(const r of L.ROWS)for(const x of r[k]||[])assert.ok(l.includes(x),r.n+" lists "+x);
  assert.equal(new Set(L.ROWS.map(r=>r.n)).size,L.ROWS.length);
});
test("the check above does fail when something is missing",()=>{
  const copy=(n,f)=>L.ROWS.map(r=>r.n===n?f(Object.assign({},r)):r),has=(l,re)=>assert.ok(l.some(x=>re.test(x)),JSON.stringify(l));
  has(wrong(L.ROWS,{FEATS:FEATS.concat("gold")}),/^feature missing: gold/);has(wrong(L.ROWS,{KINDS:KINDS.concat("will")}),/^record missing: will/);
  has(wrong(L.ROWS.filter(r=>r.n!=="Budgets")),/^record missing: budget$/);has(wrong(L.ROWS.filter(r=>r.n!=="Budgets")),/^action or question missing: set_budget$/);
  has(wrong(copy("Budgets",r=>{delete r.change;return r})),/^Budgets \/ change: nothing written/);
  has(wrong(copy("Budgets",r=>{r.ask=[Object.assign({},r.ask[0],{say:[]})];return r})),/^Budgets \/ ask: no message/);
  has(wrong(copy("Budgets",r=>{r.ask=[Object.assign({},r.ask[0],{out:null})];return r})),/^Budgets \/ ask: no test/);
  has(wrong(copy("Agent mode",r=>{r.ask=[Object.assign({},r.ask[0],{test:"mode.test.js: no such test"})];return r})),/^Agent mode \/ ask: no test/);
  has(wrong(copy("Sales",r=>{r.add=[{no:""}];return r})),/^Sales \/ add: no reason/);
});
test("every message in the list, in all three languages, does what the list says on the phone",()=>{
  const bad=[];
  for(const{r,v,x}of L.each()){if(!x.out)continue;
    x.say.forEach((t,k)=>{
      const i=A.blankIntent(L.intentOf(x,k)),o=A.plan(i,{entries:E.ALL,today:E.TODAY,now:"12:00",texts:[t]}),at=r.n+" / "+v+" “"+t+"”",no=m=>bad.push(at+": "+m);
      // it isn't taken for a question about the app, or for something to remember, before the model sees it
      if(A.isAppQuestion(t))no("goes to the guide");if(MEM.read(t))no("goes to the memory");if(M.surely(t))no("goes to Agent mode");
      if(x.out==="notify")return o.apply&&o.apply.notify?0:no("no setting: "+o.text);
      if(x.out instanceof RegExp)return o.kind==="answer"&&x.out.test(o.text)?0:no(o.kind+" "+(o.text||o.question));
      if(o.kind!=="preview"||o.draft.type!==x.out)return no(o.kind+" "+(o.draft?o.draft.type:o.question||o.text));
      // what's shown to confirm has the amount that was said, and is the thing that was named
      const s=A.describeDraft(o.draft).map(y=>y.join(" ")).join("\n"),low=z=>z.toLowerCase();
      if(i.amount&&!s.includes(A.fmtTk(i.amount*100/(x.act==="split_expense"?2:1))))no("the amount isn't in the preview: "+s);
      const key=o.draft.targetId,e=E.ALL.find(y=>y.id===key);if(i.target_text&&!low(s+(e?JSON.stringify(e):"")).includes(low(i.target_text)))no("another entry: "+s);
    })}
  assert.deepEqual(bad,[]);
});
test("every feature can be explained: the question finds it in the guide, in all three languages",()=>{
  const bad=[];for(const{r,x}of L.each())if(x.topic)for(const t of x.say){const f=K.find(t,B);if(!f.slice(0,2).includes(x.topic))bad.push(r.n+" “"+t+"” → "+(f.slice(0,3).join(", ")||"nothing")+", not "+x.topic)}
  assert.deepEqual(bad,[]);
});
test("the words for the memory are read on the phone",()=>{
  const r=L.ROWS.find(x=>x.n==="What the agent remembers"),want={ask:"list",add:"save",change:"save",delete:"forget"};
  for(const v in want)for(const x of r[v])for(const t of x.say)assert.equal((MEM.read(t)||{}).do,want[v],t);
});
test("ABILITIES.md is this list",()=>assert.equal(read("ABILITIES.md"),L.table(),"run: node agent/abilities.js"));
test("the eval asks the model every message of the list that isn't known on the phone",()=>{
  const l=E.listed();assert.ok(l.length>400,String(l.length));assert.ok(l.every(c=>A.ACTIONS.includes(c.want.action)&&c.text));assert.ok(l.some(c=>c.want.action==="query"&&A.QUERY_KINDS.includes(c.want.query_kind)));
});
