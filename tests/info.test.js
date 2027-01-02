// The "i" on every page, form and add-on (lib/info.js): each one has its text, the text is short plain English, and a button it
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
const app=read("index.html"),CODE=["lib/room-ui.js","lib/room-types-ui.js","lib/photo-ui.js","lib/tuition-ui.js","lib/tuition-plan-ui.js","lib/tuition-map-ui.js","lib/claims-ui.js","lib/shop-ui.js","lib/shop.js","lib/tasks-ui.js","lib/task-row.js","lib/room-tasks.js","agent/core.js","agent/memory-ui.js"].map(read).join("\n")+app;
const all=h=>[h.lead,h.note,...h.steps.flat(),...h.manage.flat()];

const INFO=new Function("return "+/const INFO=(\{[^}]*\})/.exec(app)[1])();   // the pages and tools; the add-ons are in FEATS
const FEATS=[.../const FEATS=\[([\s\S]*?)\]\];/.exec(app)[1].matchAll(/^\s*\["(\w+)","/gm)].map(m=>m[1]);
test("every page, tool and add-on has an i with its text, and there is no text without one",()=>{
  const keys=[...Object.keys(INFO),...FEATS];assert.ok(FEATS.length>=15);
  assert.deepEqual(Object.keys(HOW).sort(),keys.slice().sort());assert.equal(new Set(keys).size,keys.length);
  for(const k of keys){const h=HOW[k];
    assert.ok(h.steps.length>=2&&h.steps.length<=5,k);assert.ok(h.manage.length>=1&&h.manage.length<=5,k);assert.ok(h.lead&&h.note,k);
    for(const x of [...h.steps,...h.manage])assert.ok(x.length===2&&x[0]&&x[1],k);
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
  assert.ok(names.size>60);
  for(const n of names)assert.ok(CODE.includes(n),"no button called "+n);
});
