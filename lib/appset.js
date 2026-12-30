/* MoTa's settings for everyone: one document (app/settings) that only the admin can change (firestore.rules), read by every
   signed-in phone. Here is what may be in it and what it means; the app and its tests share this. Browser global MoTaAppSet.
     feat:  {shop:"me"}      an add-on: "on" there from the start, "add" people can add it (the usual), "me" only the admin
     show:  {lock:false}     a row people see or don't
     theme, glow, light      how it looks; open:{glow:true} lets people change that one for themselves
     model: "gemini-…"       the Gemini model the agent uses
   An empty document, or none at all (the rules aren't published yet), means: everything as MoTa came. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaAppSet=factory()})(typeof self!=="undefined"?self:this,function(){
"use strict";
const FEATS=["cash","mfs","bank","card","savings","emi","mess","agent","agentmode","live","livemess","work","tuition","claims","shop"];
const STATES=["on","add","me"],START={agent:"on"};
// what people see when nothing is written: everything but the page that isn't made yet
const SHOW={about:true,lock:true,notify:true,sms:true,wrapped:true,tasks:false};
const LOOKS={theme:["olive","plum","orange"],glow:["auto","on","off"],light:["on","off"]},OPEN={theme:true,glow:false,light:false};
const MODEL=/^[a-z0-9][a-z0-9.\-]{1,60}$/i,isObj=x=>!!x&&typeof x==="object"&&!Array.isArray(x);

// only what may be there. Agent mode never starts by itself: it sends entries to Google, so a person says yes first
function clean(raw){
  const r=isObj(raw)?raw:{},out={feat:{},show:{},open:{}};
  if(isObj(r.feat))for(const k of FEATS){const v=r.feat[k];if(STATES.includes(v)&&v!==(START[k]||"add")&&!(k==="agentmode"&&v==="on"))out.feat[k]=v}
  if(isObj(r.show))for(const k in SHOW)if(typeof r.show[k]==="boolean"&&r.show[k]!==SHOW[k])out.show[k]=r.show[k];
  if(isObj(r.open))for(const k in OPEN)if(typeof r.open[k]==="boolean"&&r.open[k]!==OPEN[k])out.open[k]=r.open[k];
  for(const k in LOOKS)if(LOOKS[k].includes(r[k]))out[k]=r[k];
  if(typeof r.model==="string"&&MODEL.test(r.model))out.model=r.model;
  return out;
}
const state=(s,k)=>(s.feat&&s.feat[k])||START[k]||"add";
// may this person have it? The admin always; the rest unless it, or something it can't work without, is only the admin's
const offered=(s,k,admin,needs)=>!!admin||(state(s,k)!=="me"&&((needs&&needs[k])||[]).every(n=>offered(s,n,false,needs)));
const starts=(s,k)=>state(s,k)==="on";
const shown=(s,k,admin)=>!!admin||(s.show&&k in s.show?s.show[k]:SHOW[k]!==false);
const open=(s,k)=>s.open&&k in s.open?s.open[k]:OPEN[k];
/* how it looks on this phone. Where people may choose, their own choice comes first and the admin's is what it starts with;
   where they may not, the admin's comes first, and until one is written the phone keeps what it had */
const look=(s,k,mine,first)=>{const a=s[k],m=LOOKS[k].includes(mine)?mine:null;return(open(s,k)?m||a:a||m)||first};
const isEmpty=s=>!["feat","show","open"].some(k=>Object.keys(s[k]||{}).length)&&!["theme","glow","light","model"].some(k=>s[k]);
return{FEATS,STATES,SHOW,LOOKS,OPEN,MODEL,clean,state,offered,starts,shown,open,look,isEmpty};
});
