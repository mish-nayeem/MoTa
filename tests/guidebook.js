// What the guide answers from, built from the real app in Node: index.html's own lists, lib/info.js and lib/about.js.
// Used by guide.test.js and abilities.test.js.
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
global.window={};
require("../lib/info.js");
const HOW=global.window.MoTaInfo.HOW,ABOUT=require("../lib/about.js"),A=require("../agent/core.js"),P=require("../agent/prompt.js"),K=require("../agent/guide.js"),L=require("../lib/lang.js"),BN=require("../lib/bn.js"),HELP=require("../lib/bn-help.js");
const app=read("index.html"),say=(()=>{const x=L.make(BN);x.add(HELP);return x.t})();
// the lists of the real app, with nothing that draws how a row stands now
const KW=new Function("return "+/const FEAT_KW=(\{[^]*?\});/.exec(app)[1])(),INFO=new Function("return "+/const INFO=(\{[^}]*\})/.exec(app)[1])(),FEATS=new Function("return "+/const FEATS=(\[[^]*?\]\]);/.exec(app)[1])();
// (every other name in them, like how a row stands now, is a stand-in)
const list=(n,SETTINGS)=>new Function("env","with(env)return ("+new RegExp("const "+n+"=(\\(\\)=>\\[[^]*?\\]\\]\\]\\]);").exec(app)[1]+")()")(new Proxy({FEAT_KW:KW,SETTINGS,LANG:null},{has:(o,k)=>typeof k==="string",get:(o,k)=>k in o?o[k]:k===Symbol.unscopables?undefined:()=>""}));
const SET=list("SETTINGS"),MORE=list("MORE",()=>SET),TOP=new Function("return "+/const MORE_TOP=(\[[^]*?\]\]);/.exec(app)[1])();
const sets=SET.flatMap(([,l])=>l),rows=[...sets.map(t=>[t[1],t[2],t[3],true]),...MORE.flatMap(([,l])=>l).filter(t=>!sets.some(x=>x[2]===t[2])&&!["tab:admin"].includes(t[2])).map(t=>[t[1],t[2],t[3],false]),...TOP.slice(0,3).map(t=>[t[1],t[2],"",false])];
const make=(gone,more)=>K.book(Object.assign({HOW,N:ABOUT.N,W:ABOUT.W,names:Object.assign(Object.fromEntries(FEATS.map(f=>[f[0],f[1]])),INFO),rows,feats:FEATS,gone:gone||(()=>false),abilities:A.ABILITIES},more)),B=make(),on=()=>true;
module.exports={HOW,ABOUT,A,P,K,L,BN,HELP,app,say,KW,INFO,FEATS,SET,MORE,TOP,sets,rows,make,B,on,read};
