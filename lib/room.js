/* MoTa live rooms: a split bill shared with friends, without any screen or database in it (the screens are in lib/room-ui.js).
   Loaded only when the Live rooms add-on is on.

   A room keeps people by id, never by name, because two friends can have the same name:
     room    {name, type:"party"|"mess"|"work" (what the last two add is in lib/room-types.js), ownerUid, uids:[who can open it], people:{id:person}, status:"open"|"closed", code, codeUntil,
              date, createdAt, from? (the project it was made from), back? (it went back to that project), closedAt?}
     person  {name, at, photo?, pct?, out? (paid but doesn't share), leftAt?, same? (this name turned out to be that member)}
             the id is the Google uid of someone who uses MoTa, or n_… for a name only
     cost    {cat, what, amount, paidBy:{id:amount}, forWho?:[id], date, createdBy, createdAt, updatedAt?, updatedBy?, log, gone?}
     payment {from, to, amount, status:"sent"|"done", date, createdBy, createdAt, doneAt?, updatedBy?, log, gone?}
     log     {who, kind, on, before?, after?, when}
   asProject turns all of that into an ordinary MoTa project, so the split is worked out by lib/project.js and the project
   page can show it. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory(require("./project.js"));
  else root.MoTaRoom=factory(root.MoTaProject);
})(typeof self!=="undefined"?self:this,function(PJ){
  "use strict";
  const P=n=>Math.round((+n||0)*100),low=s=>String(s||"").trim().toLowerCase();
  const MAX_PEOPLE=40,MAX_FIRST=480;   // a room and its first costs are saved in one go: Firestore takes 500 writes at once

  /* ---------- invite codes: 6 letters and numbers, without the ones that look alike (0 and O, 1 and I) ---------- */
  const ABC="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",CODE_DAYS=7;
  function newCode(rand){
    const r=rand||(n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return a});
    return Array.from(r(6),b=>ABC[b%32]).join("");
  }
  // what someone typed or pasted: "k7p 4qx", "K7P-4QX" or the whole invite link. "" when it can't be a code
  function readCode(text){
    const t=String(text||"").trim(),m=/[?&#]join=([a-z0-9]{6})(?![a-z0-9])/i.exec(t),c=(m?m[1]:t.replace(/[\s-]+/g,"")).toUpperCase();
    return c.length===6&&[...c].every(x=>ABC.includes(x))?c:"";
  }
  const showCode=c=>String(c||"").slice(0,3)+" "+String(c||"").slice(3);
  const inviteLink=(base,code)=>String(base).split(/[?#]/)[0]+"?join="+code;

  /* ---------- people ---------- */
  const cleanName=n=>String(n||"").replace(/[\s,]+/g," ").trim().slice(0,60).trim();
  /* A name as the split can read it. "Noman 500, Nayeem 300" is how a cost says who paid what, so a name must not have a
     comma or end like an amount: "Rahim99" becomes "Rahim (99)" */
  const safeName=n=>{const t=cleanName(n)||"Someone";
    return /[\d০-৯]$/.test(t)?t.replace(/\s*([\d০-৯.]+)$/," ($1)").trim():/[\d০-৯]\s*(tk|taka|টাকা)$/i.test(t)?t+".":t};
  // the person an id stands for now (a name that was linked to a member is that member)
  function realId(room,id){
    const pp=room.people||{};let x=id;for(let i=0;i<5&&pp[x]&&pp[x].same;i++)x=pp[x].same;return x;
  }
  // everyone in the room, the first to come first; linked names are left out (they're shown as the member they are)
  const everyone=room=>Object.keys(room.people||{}).filter(id=>!room.people[id].same)
    .sort((a,b)=>(room.people[a].at||0)-(room.people[b].at||0)||(a<b?-1:1)).map(id=>Object.assign({id},room.people[id]));
  // id → the name to show, each different from the others ("Rahim", "Rahim (2)")
  function labels(room){
    const out={},used=new Set();
    for(const p of everyone(room)){const b=safeName(p.name);let t=b;for(let n=2;used.has(low(t));n++)t=b+" ("+n+")";used.add(low(t));out[p.id]=t}
    return out;
  }
  const isLive=(room,id)=>(room.uids||[]).includes(id);   // uses MoTa and is in the room now
  const isGone=p=>!!p.leftAt;
  const nameIn=(room,id)=>{const r=realId(room,id);return labels(room)[r]||"Someone"};

  /* ---------- a room as a project ---------- */
  // meals: a mess's meals by person, {id:{days:{date:n}, other?}}
  function asProject(room,costs,pays,pid,meals){
    const L=labels(room),ppl=everyone(room),share=ppl.filter(p=>!p.out),byPct=share.some(p=>p.pct!=null&&p.pct!=="");
    const left=share.filter(isGone),lab=id=>L[realId(room,id)];
    const byTime=(a,b)=>(a.createdAt||0)-(b.createdAt||0)||(a.id<b.id?-1:1),off=c=>c.state==="wait"||c.state==="no",there=(costs||[]).filter(c=>c&&!c.gone).sort(byTime);
    const mess=room.type==="mess",work=room.type==="work";
    const asItem=c=>{
      const paid={};for(const id of Object.keys(c.paidBy||{})){const n=lab(id);if(n)paid[n]=(paid[n]||0)+P(c.paidBy[id])}
      const names=Object.keys(paid),it={id:c.id,cat:c.cat||"Other",label:c.what||c.cat||"Cost",amount:+c.amount,
        paidBy:names.length===1&&paid[names[0]]===P(c.amount)?names[0]:names.map(n=>n+" "+paid[n]/100).join(", "),
        date:c.date||"",createdAt:c.createdAt,by:c.createdBy,edited:c.updatedBy||null,wait:c.wait||false};
      if(c.even)it.even=true;if(c.photo)it.photo=c.photo;if(c.state)it.state=c.state;if(c.next)it.next=c.next;if(c.okBy)it.okBy=c.okBy;
      let who=null;
      if(Array.isArray(c.forWho)&&c.forWho.length){who=[...new Set(c.forWho.map(lab).filter(Boolean))].filter(n=>share.some(p=>L[p.id]===n));it.some=who.length>0}
      // someone who left still shares what was bought while they were here, and nothing after. With percentages their part
      // stays until the owner changes it, because the rest wouldn't add up to 100
      else if(left.length&&!byPct)who=share.filter(p=>!isGone(p)||(p.leftAt>(c.createdAt||0))).map(p=>L[p.id]);
      if(!mess&&!work&&who&&who.length&&who.length<share.length)it.for=who;else delete it.some;
      return it};
    // what waits for someone's ok, or was refused, isn't in the bill: it's shown on its own
    const items=there.filter(c=>!off(c)).map(asItem),waiting=there.filter(off).map(asItem);
    const all=(pays||[]).filter(x=>x&&!x.gone&&realId(room,x.from)!==realId(room,x.to)&&lab(x.from)&&lab(x.to)).slice().sort(byTime)
      .map(x=>({id:x.id,from:lab(x.from),to:lab(x.to),amount:+x.amount,date:x.date||"",createdAt:x.createdAt,by:x.createdBy,fromId:realId(room,x.from),toId:realId(room,x.to),status:x.status,wait:x.wait||false,...(x.carry?{carry:x.carry}:{})}));
    const p={id:pid||room.id,room:room.id,type:"project",name:room.name,date:room.date||"",createdAt:room.createdAt,
      members:share.map(p=>({name:L[p.id],pct:p.pct==null||p.pct===""?null:+p.pct})),
      others:ppl.filter(p=>p.out).map(p=>L[p.id]),
      items,waiting,payments:all.filter(x=>x.status==="done"),sent:all.filter(x=>x.status==="sent"),
      ids:Object.fromEntries(Object.entries(L).map(([id,n])=>[n,id]))};
    if(work)p.work=true;
    if(mess){p.split="meals";
      const eaten={};for(const id of Object.keys(meals||{})){const n=lab(id),m=meals[id],to=n&&(eaten[n]=eaten[n]||{days:{},other:0});if(to){to.other+=+m.other||0;for(const d of Object.keys(m.days||{}))to.days[d]=(to.days[d]||0)+(+m.days[d]||0)}}
      p.members=p.members.map(m=>{const e=eaten[m.name]||{days:{},other:0};return{name:m.name,meals:Math.round((e.other+Object.values(e.days).reduce((a,b)=>a+b,0))*100)/100,days:e.days}});
      // a month that ended, with what was still owed taken along to the next one
      if(room.nextName){const c=PJ.calc(p);if(c.pctOk)PJ.settle(c.rows).forEach((t,i)=>p.payments.push({from:t.from,to:t.to,amount:t.amount,date:"",createdAt:(room.closedAt||0)+i,carriedTo:room.nextName}))}
    }
    return p;
  }
  /* What is still to pay. A payment waiting for "Got it" isn't settled yet, but it isn't asked for a second time either */
  function toPay(p){
    const c=PJ.calc(Object.assign({},p,{payments:[...p.payments,...(p.sent||[])]}));
    return c.pctOk?PJ.settle(c.rows):[];
  }

  /* ---------- who may do what (firestore.rules check the same things) ---------- */
  /* One line of "who pays whom", for the person looking at it (me: their id):
     "paid" they tap I paid, and the other side confirms · "alone" they settle it alone, the other side is a name only
     "mark" both are names only, so anyone may · "wait" the other one pays first · "" nothing to do */
  function payStep(room,me,from,to){
    const f=isLive(room,from),t=isLive(room,to);
    if(room.status!=="open"||!isLive(room,me))return"";
    if(from===me)return t?"paid":"alone";
    if(to===me)return f?"wait":"alone";
    return!f&&!t?"mark":"";
  }
  const newPayStatus=(room,me,from,to)=>{const s=payStep(room,me,from,to);return s==="paid"?"sent":s==="alone"||s==="mark"?"done":""};
  const canEditCost=(room,me,c)=>room.status==="open"&&isLive(room,me)&&(c.createdBy===me||room.ownerUid===me);
  const canConfirm=(room,me,x)=>room.status==="open"&&isLive(room,me)&&x.status==="sent"&&(x.to===me||x.from===me&&!isLive(room,x.to));
  function canCancel(room,me,x){
    if(room.status!=="open"||!isLive(room,me))return false;
    if(x.status==="sent")return x.from===me||x.to===me;
    return isLive(room,x.to)?x.to===me:x.createdBy===me||room.ownerUid===me;
  }

  /* ---------- who paid, as typed in the form, to ids ---------- */
  function paidIds(room,text,amount){
    const r=PJ.payersOf(text,amount,{strict:true});if(!r.ok)return{msg:r.msg};
    if(!r.list.length)return{msg:"Pick who paid."};
    const L=labels(room),out={};
    for(const x of r.list){const id=Object.keys(L).find(k=>low(L[k])===low(x.name));
      if(!id)return{msg:"“"+x.name+"” isn't in this room. Pick a name below, or ask the owner to add them."};
      out[id]=(P(out[id])+x.P)/100}
    return{ids:out};
  }

  /* ---------- an ordinary project → a new room ----------
     me: the owner's uid; meName: the member of the project that is the owner ("" when they aren't sharing it); myName: their own name */
  function fromProject(p,o){
    const{me,meName,myName,photo,now,id,today}=o,people={},byKey={};let n=0;
    const add=(name,x)=>{const k=low(name);if(!k)return null;if(byKey[k])return byKey[k];
      const mine=!!meName&&k===low(meName),pid=mine?me:"n_"+(o.newId?o.newId():now.toString(36)+n.toString(36));
      people[pid]=Object.assign({name:cleanName(name),at:now+n++},x);if(mine&&photo)people[pid].photo=photo;return byKey[k]=pid};
    for(const m of (p&&p.members)||[])add(m.name,m.pct!=null&&m.pct!==""?{pct:+m.pct}:{});
    if(!people[me]){people[me]={name:cleanName(myName)||"Owner",at:now-1};if(photo)people[me].photo=photo;if(((p&&p.members)||[]).length)people[me].out=true}
    const who=name=>byKey[low(name)]||add(name,{out:true});   // someone who paid without sharing
    const src=((p&&p.items)||[]).filter(it=>it&&P(it.amount)>0),costs=src.map((it,i)=>{
      const paidBy={};for(const x of PJ.payersOf(it.paidBy,it.amount).list){const w=who(x.name);if(w&&x.P>0)paidBy[w]=(P(paidBy[w])+x.P)/100}
      const c={cat:cleanName(it.cat)||"Other",what:String(it.label||it.cat||"Cost").trim().slice(0,200),amount:P(it.amount)/100,paidBy,
        date:it.date||p.date||today,createdBy:me,createdAt:now-src.length+i};
      if(it.even&&p.split==="meals")c.even=true;
      const only=PJ.onlyFor(p,it);if(only)c.forWho=only.map(k=>byKey[low(p.members[k].name)]);
      return c});
    const pays=((p&&p.payments)||[]).filter(x=>x&&P(x.amount)>0&&low(x.from)&&low(x.to)&&low(x.from)!==low(x.to)).map((x,i)=>
      ({from:who(x.from),to:who(x.to),amount:P(x.amount)/100,status:"done",date:x.date||today,createdBy:me,createdAt:x.createdAt||now+i,doneAt:now,...(x.carry?{carry:x.carry}:{})}));
    const room={id,name:String((p&&p.name)||"Room").trim().slice(0,80),type:"party",ownerUid:me,uids:[me],people,status:"open",date:(p&&p.date)||today,createdAt:now};
    if(p&&p.id)room.from=p.id;
    const size=Object.keys(people).length;
    return{room,costs,pays,msg:size>MAX_PEOPLE?"A room can have "+MAX_PEOPLE+" people, and this bill has "+size+".":costs.length+pays.length>MAX_FIRST?"This bill has too many costs to go live ("+(costs.length+pays.length)+", and "+MAX_FIRST+" is the most).":""};
  }
  // a name-only person who is probably the one asking to join: the same name, or the same first name
  function guessLink(room,name){
    const free=everyone(room).filter(p=>/^n_/.test(p.id)&&!isGone(p)),k=low(cleanName(name)),first=k.split(" ")[0];
    const m=free.filter(p=>low(p.name)===k),f=m.length?m:free.filter(p=>low(p.name).split(" ")[0]===first);
    return f.length===1?f[0].id:"";
  }

  /* ---------- a room → an ordinary project, with every cost and every payment that was confirmed ---------- */
  function toManual(room,costs,pays,meals){
    const p=asProject(room,costs,pays,null,meals);
    const mess=p.split==="meals",m={type:"project",name:p.name,date:p.date,createdAt:p.createdAt||0,members:p.members.map(m=>mess?{name:m.name,meals:m.meals,days:m.days}:{name:m.name,pct:m.pct}),
      items:p.items.map(it=>{const x={cat:it.cat,label:it.label,amount:it.amount,paidBy:it.paidBy};if(it.for)x.for=it.for;if(it.even)x.even=true;return x}),
      payments:p.payments.map(x=>({from:x.from,to:x.to,amount:x.amount,date:x.date,createdAt:x.createdAt,...(x.carry?{carry:x.carry}:{})}))};
    if(mess)m.split="meals";return m;
  }

  /* ---------- the log, in words ---------- */
  function logText(room,l,tk){
    const N=id=>nameIn(room,id),b=l.before||{},a=l.after||{},w=x=>"“"+(x.what||"a cost")+"” "+tk(+x.amount||0);
    const ch=()=>{const out=[];if((a.what||"")!==(b.what||""))out.push("“"+b.what+"” is now “"+a.what+"”");
      if(P(a.amount)!==P(b.amount))out.push(tk(+b.amount||0)+" → "+tk(+a.amount||0));
      if((a.paid||"")!==(b.paid||""))out.push("paid by "+(b.paid||"nobody")+" → "+(a.paid||"nobody"));
      if((a.for||"")!==(b.for||""))out.push("for "+(b.for||"everyone")+" → "+(a.for||"everyone"));return out.join(", ")||"details"};
    switch(l.kind){
      case"start":return"opened the room"+(a.costs?" with "+a.costs+(a.costs===1?" cost":" costs"):"");
      case"cost_add":return"added "+w(a)+(a.paid?", paid by "+a.paid:"")+(a.for?", for "+a.for:"");
      case"cost_edit":return"changed “"+(b.what||a.what||"a cost")+"”: "+ch();
      case"cost_del":return"deleted "+w(b);
      case"cost_back":return"put back "+w(a);
      case"cost_ask":return a.gone?"asked to delete "+w(b):"asked to change “"+(b.what||"a cost")+"”: "+ch();
      case"cost_undo":return"took back their change to “"+(b.what||"a cost")+"”";
      case"cost_ok":return"approved "+(a.gone?"deleting ":a.was!=null&&P(a.was)!==P(a.amount)?"“"+(a.what||"a cost")+"” "+tk(+a.was||0)+" → "+tk(+a.amount||0):"")+(a.gone||a.was==null||P(a.was)===P(a.amount)?w(a):"");
      case"cost_no":return(a.new?"refused ":"refused the change to ")+w(a)+(a.why?": “"+a.why+"”":"");
      case"cost_talk":return"wrote about “"+(a.what||"a cost")+"”"+(a.text?": “"+a.text+"”":"");
      case"meal_ok":return"approved "+N(l.on)+"’s meals"+(a.day?" on "+a.day:"")+(b.n!=null?": "+b.n+" → "+a.n:"");
      case"pay_sent":return"paid "+N(a.to)+" "+tk(+a.amount||0)+", waiting for “Got it”";
      case"pay_done":return a.own?"marked "+N(a.from)+" → "+N(a.to)+" "+tk(+a.amount||0)+" as paid":"got "+tk(+a.amount||0)+" from "+N(a.from);
      case"pay_no":return"took back the payment "+N(b.from)+" → "+N(b.to)+" "+tk(+b.amount||0);
      case"join":return"let "+(a.name||"someone")+" in"+(a.link?" as "+a.link:"");
      case"name_add":return"added "+(a.name||"someone")+" by name";
      case"link":return"linked "+(b.name||"a name")+" to "+(a.name||"a member");
      case"remove":return"removed "+(b.name||"someone");
      case"left":return"left the room";
      case"code":return"made a new invite code";
      case"edit":return"changed "+(a.what||"the room");
      case"close":return a.back?"closed the room and kept it as their own project":"closed the room";
      default:return"changed something";
    }
  }

  return{ABC,CODE_DAYS,MAX_PEOPLE,newCode,readCode,showCode,inviteLink,cleanName,safeName,realId,everyone,labels,isLive,isGone,nameIn,asProject,toPay,
    payStep,newPayStatus,canEditCost,canConfirm,canCancel,paidIds,fromProject,guessLink,toManual,logText};
});
