// The "i" on each new add-on (lib/info.js): every one has its text, the text is short plain English, and a button it
// names is a button that is really in the app, by that name.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
global.window={};
require("../lib/info.js");
const HOW=global.window.MoTaInfo.HOW;
const app=read("index.html"),CODE=["lib/room-ui.js","lib/room-types-ui.js","lib/photo-ui.js","lib/tuition-ui.js","lib/claims-ui.js","lib/shop-ui.js","lib/shop.js"].map(read).join("\n")+app;
const all=h=>[h.lead,h.note,...h.steps.flat(),...h.manage.flat()];

test("each new add-on, and nothing else, has an i with its text",()=>{
  const keys=JSON.parse(/const INFO=(\[[^\]]*\])/.exec(app)[1]);
  assert.deepEqual(Object.keys(HOW).sort(),keys.slice().sort());
  for(const k of keys){
    assert.ok(new RegExp(`\\["${k}","`).test(app),k+" is an add-on in Choose features");
    const h=HOW[k];assert.ok(h.steps.length>=3&&h.steps.length<=5,k);assert.ok(h.manage.length>=2,k);assert.ok(h.lead&&h.note,k);
  }
});
test("the text is plain, short and in English",()=>{
  for(const k in HOW)for(const x of all(HOW[k])){
    assert.ok(!/<(?!\/?b>)/.test(x),k+": only <b> in "+x);assert.equal((x.match(/<b>/g)||[]).length,(x.match(/<\/b>/g)||[]).length,x);
    assert.ok(x.length<=170,k+": too long: "+x);assert.ok(!/[\u0980-\u09ff]|\p{Extended_Pictographic}|\u2014/u.test(x),k+": "+x);
  }
});
test("every button the text names is in the app",()=>{
  const names=new Set(Object.values(HOW).flatMap(all).flatMap(x=>[...x.matchAll(/<b>(.*?)<\/b>/g)].map(m=>m[1])));
  assert.ok(names.size>25);
  for(const n of names)assert.ok(CODE.includes(n),"no button called "+n);
});
