"use strict";
/* The nightly summary: every phone that turned it on (in MoTa: the You menu > Nightly summary) gets a short note
   at night, 10 PM unless it chose another hour, in that phone's time zone. The same phones get budget alerts and,
   once mid-month, a heads-up if money may run out before the month ends (userAlerts below). GitHub Actions runs this every hour
   (.github/workflows/daily-summary.yml) with a Firebase service account; a phone gets one summary a day, from
   the first run at or after its hour. The summary is put together here from the account's entries, the same way
   the app's Preview does (lib/summary.js). Amounts are never written to the log. */
const S=require("../lib/summary.js");

// tokens that will never work again: the phone turned notifications off or the app's data was cleared
const GONE=["messaging/registration-token-not-registered","messaging/invalid-registration-token"];

async function run({db,send,now=new Date(),log=console.log}){
  const snap=await db.collectionGroup("devices").get(),byUser=new Map();
  for(const d of snap.docs){
    const dev=d.data();if(dev.on!==true||typeof dev.token!=="string"||!dev.token)continue;
    const uid=d.ref.parent.parent.id;
    if(!byUser.has(uid))byUser.set(uid,[]);
    byUser.get(uid).push({ref:d.ref,dev,date:S.dueDate(dev,now)});
  }
  let sent=0,dropped=0,failed=0,alerts=0;
  const deliver=async(x,msg)=>{
    if(x.gone)return false;
    try{await send(x.dev.token,msg);return true}
    catch(e){
      if(GONE.includes(e&&e.code)){x.gone=true;await x.ref.delete();dropped++}
      else{failed++;log("couldn't send to one phone: "+((e&&(e.code||e.message))||e))}
      return false;
    }
  };
  for(const[uid,devs]of byUser){
    const user=db.collection("users").doc(uid),col=user.collection("entries");
    let all=null;
    // the nightly summary: phones past their hour that haven't had today's
    const due=devs.filter(x=>x.date);
    if(due.length){
      all=(await col.get()).docs.map(x=>Object.assign({id:x.id},x.data()));
      for(const x of due){
        const msg=S.daySummary(all,x.date,{apart:Array.isArray(x.dev.apart)?x.dev.apart:[],loansInLeft:x.dev.loansInLeft===true,hideAmounts:x.dev.amounts===false});
        if(await deliver(x,msg)){await x.ref.update({lastSent:x.date});sent++}
      }
    }
    try{alerts+=await userAlerts({user,col,devs,all,now,deliver})}
    catch(e){failed++;log("couldn't check one account's alerts: "+((e&&(e.code||e.message))||e))}
  }
  log(`${snap.size} phone(s) signed up: ${sent} sent, ${alerts} alert(s), ${dropped} removed (no longer registered), ${failed} failed.`);
  return{phones:snap.size,sent,alerts,dropped,failed};
}

/* Alerts between summaries, from 8 AM to 11 PM on the phone's clock: a budget that reached 80% or went over (once
   each a month), and once mid-month (from the 12th to the 25th) the day money runs out at this pace, if it's before the
   month ends. To stay inside the free plan's reads, an hour with no new entries costs two reads (this account's
   notes and one query), and a check reads only this month's entries and the budgets, repeats, accounts and loans.
   The notes (users/{uid}/notify/state) are written only by this job: the app's rules give phones no way to them. */
async function userAlerts({user,col,devs,all,now,deliver}){
  const first=devs[0].dev,L=S.localNow(first.tz,now);
  if(L.hour<8||L.hour>22)return 0;
  const ref=user.collection("notify").doc("state"),got=await ref.get(),st=(got.exists&&got.data())||{},m=L.date.slice(0,7),day=+L.date.slice(8,10);
  const newest=await col.where("createdAt",">",+st.seen||0).orderBy("createdAt","desc").limit(1).get();
  const fresh=newest.docs.length?+newest.docs[0].data().createdAt:0;
  const warnDue=day>=12&&day<=25&&st.warned!==m&&st.warnDay!==L.date;
  if(!fresh&&!warnDue)return 0;
  if(!all){
    const seen=new Map();
    for(const q of[col.where("date",">=",m+"-01"),col.where("type","in",["budget","recurring","account","loanIn","loanOut"])])
      for(const x of(await q.get()).docs)seen.set(x.id,Object.assign({id:x.id},x.data()));
    all=[...seen.values()];
  }
  const opt={apart:Array.isArray(first.apart)?first.apart:[],loansInLeft:first.loansInLeft===true};
  const told=(st.sent&&st.sent[m])||[],next={seen:Math.max(+st.seen||0,fresh),sent:{[m]:told.slice()},warned:st.warned||"",warnDay:st.warnDay||""};
  let n=0;
  const tell=async a=>{let ok=false;for(const x of devs)if(await deliver(x,x.dev.amounts===false?a.hide:a.full))ok=true;if(ok)n++;return ok};
  for(const a of S.budgetAlerts(all,L.date,told,opt))if(await tell(a))next.sent[m].push(...a.keys);
  if(warnDue){
    next.warnDay=L.date;
    const r=S.runOutAlert(all,L.date,opt);
    if(r&&await tell(r))next.warned=m;
  }
  await ref.set(next);
  return n;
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
module.exports={run,userAlerts};
