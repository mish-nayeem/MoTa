/* MoTa live rooms, the types: a mess and a job, next to the ordinary party of lib/room.js. No screen or database in it
   (the screens are in lib/room-types-ui.js). Loaded only when Live mess or Work rooms is on, or a room needs it.

   One room, three starting points. The type only sets how it begins, and the owner can change that:
     party  split as the bill says · nobody approves · ends when settled
     mess   bazar by meals, bills equally · any one other member approves · ends each month, then the next one starts
     work   nobody shares: costs count against the advance · the boss (the owner) approves · ends when the job is done

   What it adds to a room (lib/room.js has the rest; firestore.rules check all of it):
     room    approve "none"|"member"|"boss" · cut: until when a day's meals are free, in minutes after midnight · tz: minutes
             ahead of UTC · hide: workers don't see each other's costs · needPhoto · prev, next: the months before and after ·
             nextName: set when what was still owed went along to the next month
     people  in a job everyone but the boss is out:true, and "team" stands for all of them together
     cost    even: shared equally, not by meals · photo: its id · state "wait"|"no"|"ok" (none: it counts) · okBy ·
             next: what someone wants it to become, or {gone:true}, with nextBy and nextAt · talk [{who, text, at, no?}]
     meals   by person id: {days:{date:n}, other?, day, by, at} · late: {pid, day, n, was, by, at}, a change that came too late */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("./project.js"),require("./room.js"));
  else root.MoTaRoomTypes=factory(root.MoTaProject,root.MoTaRoom);
})(typeof self!=="undefined"?self:this,function(PJ,RO){
  "use strict";
  const CUT=1320,TEAM="team",MAX_TALK=40,low=s=>String(s||"").trim().toLowerCase(),r2=x=>Math.round(x*100)/100;
  const START={party:{},mess:{approve:"member",cut:CUT},work:{approve:"boss"}};
  // a room lib/room.js can do all by itself
  const plain=r=>(r.type||"party")==="party"&&(r.approve||"none")==="none";

  /* ---------- approval ---------- */
  // while only one person in the room uses MoTa there is nobody to ask, so costs count at once
  const needsOk=r=>(r.approve||"none")!=="none"&&(r.uids||[]).length>1;
  const counts=c=>c.state!=="wait"&&c.state!=="no";
  // nobody approves what they wrote themselves. With "boss" it's the owner's job, and what the owner wrote, any other member's
  const mayOk=(r,me,by)=>r.status==="open"&&needsOk(r)&&RO.isLive(r,me)&&me!==by&&(r.approve==="member"||r.ownerUid===me||r.ownerUid===by);
  // what waits on a cost: "new", "edit", "del" or ""
  const waitsOn=c=>c.gone?"":c.state==="wait"?"new":c.next?(c.next.gone?"del":"edit"):"";
  const askedBy=c=>c.next?c.nextBy:c.createdBy;
  /* How someone may change a cost: "now" it's written at once · "ask" the old one counts until someone else approves · "" not.
     What isn't counted yet is only its writer's to change */
  function changeHow(r,me,c){
    if(r.status!=="open"||!RO.isLive(r,me)||c.gone)return"";const mine=c.createdBy===me,own=r.ownerUid===me;
    if(!needsOk(r))return mine||own?"now":"";
    return!counts(c)?(mine?"now":""):(mine||own)&&(!c.next||c.nextBy===me)?"ask":"";
  }
  // everything that waits: {k:"new"|"edit"|"del"|"meal"|"no", c or l, mine: it waits for me}. "no": mine, and refused
  function waits(r,costs,lates,me){
    const on=r.status==="open",out=[];if(!on)return out;
    for(const c of costs||[]){const k=waitsOn(c);if(k)out.push({k,c,mine:mayOk(r,me,askedBy(c)),at:c.next?c.nextAt:c.updatedAt||c.createdAt});
      else if(c.state==="no"&&!c.gone&&c.createdBy===me)out.push({k:"no",c,mine:false,at:c.updatedAt||c.createdAt})}
    for(const l of lates||[])out.push({k:"meal",l,mine:mayOk(r,me,l.by),at:l.at});
    return out.sort((a,b)=>b.mine-a.mine||(a.at||0)-(b.at||0));
  }
  const forMe=(r,costs,lates,me)=>waits(r,costs,lates,me).filter(x=>x.mine).length;

  /* ---------- a mess: meals ---------- */
  const lateId=(pid,day)=>pid+"_"+day;
  // the moment a day's meals close, wherever the phone is
  const closesAt=(r,day)=>Date.UTC(+day.slice(0,4),+day.slice(5,7)-1,+day.slice(8,10))+((r.cut==null?CUT:r.cut)-(r.tz||0))*6e4;
  // your own meals, and those of someone who is here by name only. "free" · "ask" it's late, someone else has to approve · ""
  function mealHow(r,me,pid,day,now){
    if(r.status!=="open"||r.type!=="mess"||!RO.isLive(r,me))return"";const theirs=pid===me||!RO.isLive(r,pid),own=r.ownerUid===me;
    if(!needsOk(r))return theirs||own?"free":"";
    return theirs?(now<closesAt(r,day)?"free":"ask"):own?"ask":"";
  }
  // "10:00 PM" for 1320; 24 hours is the end of the day
  const clock=m=>m>=1440?"midnight":((Math.floor(m/60)+11)%12+1)+":"+String(m%60).padStart(2,"0")+(m<720?" AM":" PM");
  const toMin=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(t||"");return m?+m[1]*60+ +m[2]:null};
  const toTime=m=>m>=1440?"23:59":String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");

  // a mess month kept on one phone → a room, with everyone's meals day by day
  function fromMess(p,o){
    if((p.payments||[]).some(x=>x&&x.carriedTo))return{msg:"This month has ended. Invite the mess to the month after it."};
    const m=RO.fromProject(p,o),meals={};if(m.msg)return m;Object.assign(m.room,{type:"mess",tz:o.tz||0},START.mess);
    const id=n=>Object.keys(m.room.people).find(k=>low(m.room.people[k].name)===low(RO.cleanName(n)));
    for(const x of p.members||[]){const days={};let sum=0;for(const d of Object.keys(x.days||{}))if(+x.days[d]>0){days[d]=+x.days[d];sum+=days[d]}
      const total=+x.meals>0?+x.meals:0,other=r2(total-sum),keys=Object.keys(days).sort(),k=id(x.name);if(!total||!k)continue;
      meals[k]=other<0||keys.some(d=>days[d]>50)?{days:{},other:total,day:o.today}:Object.assign({days,day:keys[keys.length-1]||o.today},other?{other}:{});
      Object.assign(meals[k],{by:o.me,at:o.now})}
    return Object.assign(m,{meals});
  }
  /* The next month of a mess: the same people with no meals yet, the fixed bills copied (they wait for someone's ok like any
     cost), and what is still owed taken along. set: what the month that ends gets */
  function nextMonth(room,costs,pays,meals,o){
    const p=RO.asProject(room,costs,pays,null,meals),r=PJ.startNextMonth(p,{name:o.name,date:o.date,copyBills:o.copyBills,carry:o.carry,now:o.now,today:o.today});
    const id=n=>p.ids[n],people={},uids=room.uids.slice();
    for(const x of RO.everyone(room))if(!x.leftAt||r.owed.some(t=>id(t.from)===x.id||id(t.to)===x.id)){const y=people[x.id]=Object.assign({},x);delete y.id;delete y.pct;if(y.leftAt)y.out=true}
    const next={name:r.next.name.slice(0,80),type:"mess",ownerUid:room.ownerUid,uids,people,status:"open",date:r.next.date,createdAt:o.now,approve:room.approve||"none",cut:room.cut==null?CUT:room.cut,tz:room.tz||0,prev:room.id};
    const ask=needsOk(next),items=r.next.items.map((it,i)=>Object.assign({cat:it.cat,what:it.label||it.cat,amount:it.amount,paidBy:it.paidBy?RO.paidIds(room,it.paidBy,it.amount).ids||{}:{},even:true,date:next.date,createdBy:o.me,createdAt:o.now+i},ask?{state:"wait"}:{}));
    for(const c of items)for(const k of Object.keys(c.paidBy))if(!people[k])c.paidBy={};
    return{room:next,costs:items,pays:r.next.payments.map(x=>({from:id(x.from),to:id(x.to),amount:x.amount,status:"done",date:next.date,createdBy:o.me,createdAt:x.createdAt,doneAt:o.now,carry:x.carry.slice(0,80)})),
      owed:r.owed,bills:r.bills,set:Object.assign({status:"closed",closedAt:o.now},r.owed.length?{nextName:next.name}:{})};
  }

  /* ---------- a job: the advance and what was spent from it ---------- */
  function newJob(o){
    const people={[o.me]:{name:RO.cleanName(o.myName)||"Boss",at:o.now},[TEAM]:{name:"Team",at:o.now+1,out:true}};if(o.photo)people[o.me].photo=o.photo;
    const room=Object.assign({name:String(o.name).trim().slice(0,80),type:"work",ownerUid:o.me,uids:[o.me],people,status:"open",date:o.date||o.today,createdAt:o.now},START.work,o.hide?{hide:true}:{},o.needPhoto?{needPhoto:true}:{});
    return{room,costs:[],pays:o.advance>0?[{from:o.me,to:TEAM,amount:r2(o.advance),status:"done",date:o.today,createdBy:o.me,createdAt:o.now,doneAt:o.now}]:[]};
  }
  /* The job in four figures, all of them the split engine's own: the boss is the only one who shares the costs, so what their
     row still has is the cash the workers hold (below zero: what the boss owes them). waitP isn't in any total */
  function jobSum(p){
    const c=PJ.calc(p),boss=c.rows.find(r=>r.member)||{sentP:0,gotP:0,balP:0},waitP=(p.waiting||[]).filter(x=>x.state==="wait").reduce((s,x)=>s+Math.round(x.amount*100),0);
    const none=(p.others||[]).filter(n=>!c.rows.some(r=>low(r.name)===low(n))).map(name=>({name,gotP:0,sentP:0,paidP:0,balP:0}));   // in the job, with no money yet
    return{boss:boss.name,advanceP:boss.sentP,backP:boss.gotP,spentP:c.totalP,waitP,leftP:boss.balP,rows:[...c.rows.filter(r=>!r.member),...none].map(r=>({name:r.name,gotP:r.gotP,backP:r.sentP,spentP:r.paidP,leftP:-r.balP,
      waitP:(p.waiting||[]).filter(x=>x.state==="wait"&&low(x.paidBy)===low(r.name)).reduce((s,x)=>s+Math.round(x.amount*100),0)}))};
  }
  // where workers' costs are hidden from each other, who this person can see
  const seesAll=(r,me)=>!r.hide||r.ownerUid===me;

  return{CUT,TEAM,MAX_TALK,START,plain,needsOk,counts,mayOk,waitsOn,askedBy,changeHow,waits,forMe,lateId,closesAt,mealHow,clock,toMin,toTime,fromMess,nextMonth,newJob,jobSum,seesAll};
});
