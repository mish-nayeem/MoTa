"use strict";
/* The nightly summary: every phone that turned it on (in MoTa: the You menu > Nightly summary) gets a short note
   at night, 10 PM unless it chose another hour, in that phone's time zone. GitHub Actions runs this every hour
   (.github/workflows/daily-summary.yml) with a Firebase service account; a phone gets one summary a day, from
   the first run at or after its hour. The summary is put together here from the account's entries, the same way
   the app's Preview does (lib/summary.js). Amounts are never written to the log. */
const S=require("../lib/summary.js");

// tokens that will never work again: the phone turned notifications off or the app's data was cleared
const GONE=["messaging/registration-token-not-registered","messaging/invalid-registration-token"];

async function run({db,send,now=new Date(),log=console.log}){
  const snap=await db.collectionGroup("devices").get(),byUser=new Map();
  for(const d of snap.docs){
    const date=S.dueDate(d.data(),now);if(!date)continue;
    const uid=d.ref.parent.parent.id;
    if(!byUser.has(uid))byUser.set(uid,[]);
    byUser.get(uid).push({ref:d.ref,dev:d.data(),date});
  }
  let sent=0,dropped=0,failed=0;
  for(const[uid,devs]of byUser){
    const entries=(await db.collection("users").doc(uid).collection("entries").get()).docs.map(x=>Object.assign({id:x.id},x.data()));
    for(const{ref,dev,date}of devs){
      const msg=S.daySummary(entries,date,{apart:Array.isArray(dev.apart)?dev.apart:[],loansInLeft:dev.loansInLeft===true,hideAmounts:dev.amounts===false});
      try{await send(dev.token,msg);await ref.update({lastSent:date});sent++}
      catch(e){
        if(GONE.includes(e&&e.code)){await ref.delete();dropped++}
        else{failed++;log("couldn't send to one phone: "+((e&&(e.code||e.message))||e))}
      }
    }
  }
  log(`${snap.size} phone(s) signed up: ${sent} sent, ${dropped} removed (no longer registered), ${failed} failed.`);
  return{phones:snap.size,sent,dropped,failed};
}

if(require.main===module){
  const raw=process.env.FIREBASE_SERVICE_ACCOUNT;
  if(!raw){console.log("FIREBASE_SERVICE_ACCOUNT isn't set, so there is nothing to send. See README: Nightly summary.");process.exit(0)}
  const admin=require("firebase-admin");
  let cred;try{cred=JSON.parse(raw)}catch(e){console.error("FIREBASE_SERVICE_ACCOUNT isn't the JSON key file Firebase gave you.");process.exit(1)}
  admin.initializeApp({credential:admin.credential.cert(cred)});
  // a data message: the app's own service worker (sw.js) shows it, with MoTa's icon, and opens MoTa when it's tapped.
  // Urgent, but dropped after 3 hours if the phone stays offline: a summary from last night isn't worth much.
  const send=(token,m)=>admin.messaging().send({token,data:{title:m.title,body:m.body,tag:m.tag,url:m.url},
    webpush:{headers:{Urgency:"high",TTL:"10800"}}});
  run({db:admin.firestore(),send}).then(r=>{process.exitCode=r.failed&&!r.sent?1:0})
    .catch(e=>{console.error("The summary job failed: "+(e.code||e.message));process.exit(1)});
}
module.exports={run};
