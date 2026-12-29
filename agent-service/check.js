// What the app may send for one message; both services (Ollama on your PC, Claude on Cloudflare) check it the same way.
"use strict";
const{validateIntent,validISO}=require("../agent/core.js");

// returns what's wrong, or null when it's fine
function checkParseBody(b,extra=[]){
  if(!b||typeof b!=="object")return"bad body";
  if(!validISO(b.today))return"today must be YYYY-MM-DD";
  if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>8)return"messages must have 1 to 8 items";
  for(const m of b.messages){
    if(!m||!["user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>1000)return"bad message";
    if(Object.keys(m).some(k=>k!=="role"&&k!=="content"))return"bad message";
  }
  if(b.messages[b.messages.length-1].role!=="user")return"last message must be from the user";
  if(b.pending!=null){const v=validateIntent(b.pending);if(!v.ok)return"bad pending draft";b.pending=v.intent}
  if(Object.keys(b).some(k=>!["today","messages","pending"].includes(k)&&!extra.includes(k)))return"unexpected field";
  return null;
}
module.exports={checkParseBody};
