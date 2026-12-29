/* MoTa projects: split a project's costs between its people and work out who pays whom.
   A project has members [{name, pct}] (pct null = shares what's left equally; no pct at all = equal split)
   and items [{cat, label, amount, paidBy}]. Someone who paid but isn't a member gets it all back.
   paidBy is one name, or several with their parts: "Noman 500, Nayeem 300" (see payersOf).
   split:"meals" is a mess (shared flat): members are [{name, meals}], costs are shared by meals eaten
   (the meal rate), except items marked even:true (rent, gas, maid…), which everyone shares equally.
   A cost can be for only some of the people: for ["Joy", "Rafi"] (members' names) shares it equally between them.
   Without it, everyone shares the cost, as always.
   payments [{from, to, amount, date}] are settle-up payments already made; they move the balances.
   Money is worked out in whole poisha so the shares always add up to the total. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MoTaProject=factory();
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  const P=n=>Math.round((+n||0)*100);
  const hasPct=m=>m.pct!=null&&m.pct!=="";

  const mealsOf=m=>+m.meals>0?+m.meals:0;
  const tkS=p=>"৳"+(p/100).toLocaleString("en-IN",{maximumFractionDigits:2});

  /* Who paid one cost. "Noman" paid all of it; "Noman 500, Nayeem 300" paid those parts; a name without an
     amount takes what's left ("Noman 500, Nayeem"), shared equally when there are more of them; the same name
     twice adds up. strict (the forms and the agent): the parts must add up to the cost, else ok is false and
     msg says what's wrong. Not strict (saved costs): an old single name that ends in a number stays whole.
     Returns {ok, list:[{name, P, rest}], totP, msg} with P in poisha. */
  function payersOf(paidBy,amount,opt){
    const strict=!!(opt&&opt.strict),totP=P(amount);
    const raw=String(paidBy||"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6)).replace(/\s+/g," ").trim();
    if(!raw)return{ok:true,list:[],totP};
    const parts=[];
    for(const s of raw.split(",").map(x=>x.trim()).filter(Boolean)){
      const m=s.match(/^(.*?)\s*৳?\s*(\d+(?:\.\d+)?)\s*(?:tk|taka|টাকা)?$/i),num=!!(m&&m[1].trim());
      const name=(num?m[1]:s).trim(),p=num?P(m[2]):null,k=name.toLowerCase(),x=parts.find(y=>y.k===k);
      if(x)x.P=x.P==null&&p==null?null:(x.P||0)+(p||0);else parts.push({k,name,P:p});
    }
    const out=(ok,msg)=>({ok,list:parts.map(x=>({name:x.name,P:x.P,rest:!!x.rest})),totP,msg});
    if(parts.length===1){const x=parts[0];
      if(x.P==null||x.P===totP){x.P=totP;return out(true)}
      if(!strict){parts[0]={name:raw,P:totP};return out(true)}
      return out(false,x.P>totP?`${x.name} paid ${tkS(x.P)}, more than the ${tkS(totP)} cost.`:`${x.name} paid ${tkS(x.P)} of ${tkS(totP)}. Add who paid the other ${tkS(totP-x.P)}, after a comma.`)}
    const rest=parts.filter(x=>x.P==null),fixedP=parts.reduce((s,x)=>s+(x.P||0),0),left=Math.max(0,totP-fixedP);
    const each=rest.length?Math.floor(left/rest.length):0;
    rest.forEach((x,i)=>{x.P=each+(i<left-each*rest.length?1:0);x.rest=true});
    if(fixedP>totP)return out(false,`The parts add up to ${tkS(fixedP)}, more than the ${tkS(totP)} cost.`);
    if(!rest.length&&fixedP<totP)return out(false,`The parts add up to ${tkS(fixedP)}, but the cost is ${tkS(totP)}. Add the other ${tkS(totP-fixedP)} to someone, or leave one name without an amount to take the rest.`);
    return out(true);
  }
  // credit each payer of each cost
  const creditPayers=(items,add)=>items.forEach(it=>payersOf(it.paidBy,it.amount).list.forEach(x=>{const r=add(x.name,0,false);if(r)r.paidP+=x.P}));
  const keyOf=v=>String(v||"").trim().toLowerCase();
  // who shares one cost, as a sorted list of member numbers; null means everyone (the usual case)
  function onlyFor(p,it){
    const mem=(p&&p.members)||[];if(!it||!Array.isArray(it.for)||p.split==="meals")return null;
    const want=new Set(it.for.map(keyOf)),who=mem.map((m,i)=>want.has(keyOf(m.name))?i:-1).filter(i=>i>=0);
    return who.length&&who.length<mem.length?who:null;
  }
  function calc(p){
    const items=(p&&p.items)||[],some=items.map(it=>onlyFor(p,it));
    return some.some(Boolean)?calcSome(p,items,some):calcAll(p);
  }
  /* Some costs are for a few people only: each such group is a small equal split of its own, worked out by calcAll,
     and the poisha of every group are added to the split everyone shares. */
  function calcSome(p,items,some){
    const c=calcAll(Object.assign({},p,{items:items.filter((_,i)=>!some[i])})),whole=calcAll({members:[],items});
    const groups=new Map();some.forEach((who,i)=>{if(who){const k=who.join();if(!groups.has(k))groups.set(k,{who,items:[]});groups.get(k).items.push(items[i])}});
    for(const g of groups.values())for(const r of calcAll({members:g.who.map(i=>({name:p.members[i].name})),items:g.items}).rows){
      let x=c.rows.find(y=>keyOf(y.name)===keyOf(r.name));
      if(!x){x={name:r.name,pct:0,paidP:0,sentP:0,gotP:0,carryP:0,movedP:0,shareP:0,member:false};c.rows.push(x)}
      x.paidP+=r.paidP;x.shareP+=r.shareP;
    }
    c.rows.forEach(r=>{r.pct=whole.totalP?r.shareP/whole.totalP*100:0;balance(r)});
    return Object.assign(c,{total:whole.total,totalP:whole.totalP,cats:whole.cats,count:whole.count,some:true});
  }
  function calcAll(p){
    const items=(p&&p.items)||[],members=(p&&p.members)||[],byMeals=!!p&&p.split==="meals";
    const totalP=items.reduce((s,it)=>s+P(it.amount),0);
    const cats=[];
    items.forEach((it,i)=>{let c=cats.find(c=>c.name===it.cat);if(!c){c={name:it.cat,items:[],total:0,totalP:0};cats.push(c)}
      c.items.push(Object.assign({i},it));c.totalP+=P(it.amount);c.total=c.totalP/100});
    if(byMeals)return withPayments(p,mealSplit(items,members,totalP,cats));
    const fixed=members.filter(hasPct),rest=members.filter(m=>!hasPct(m));
    const mode=fixed.length?"percent":"equal";
    const fixedPct=fixed.reduce((s,m)=>s+(+m.pct),0);
    const restPct=rest.length?(100-fixedPct)/rest.length:0;
    const pctOk=mode==="equal"||(rest.length?fixedPct<=100+1e-9:Math.abs(fixedPct-100)<0.01);
    const people={},order=[];
    const add=adder(people,order);
    members.forEach(m=>add(m.name,mode==="equal"?100/members.length:(hasPct(m)?+m.pct:restPct),true));
    creditPayers(items,add);
    const rows=order.map(k=>people[k]);
    // shares in poisha; when the percentages add up, nudge the rounding so shares sum exactly to the total
    rows.forEach(r=>{r.shareP=Math.round(totalP*r.pct/100)});
    const pctSum=rows.reduce((s,r)=>s+r.pct,0);
    if(pctOk&&rows.length&&Math.abs(pctSum-100)<0.01){
      let diff=totalP-rows.reduce((s,r)=>s+r.shareP,0);
      const byShare=rows.filter(r=>r.member).sort((a,b)=>b.shareP-a.shareP);
      for(let i=0;diff!==0&&byShare.length;i=(i+1)%byShare.length){const d=diff>0?1:-1;byShare[i].shareP+=d;diff-=d}
    }
    return withPayments(p,{total:totalP/100,totalP,cats,rows,mode,pctOk,fixedPct,count:items.length,people,order});
  }
  // people by lower-case name, in the order they first appear
  function adder(people,order){
    return(name,pct,member)=>{const k=String(name||"").trim().toLowerCase();if(!k)return null;
      if(!people[k]){people[k]={name:String(name).trim(),pct,paidP:0,sentP:0,gotP:0,carryP:0,movedP:0,member};order.push(k)}return people[k]};
  }
  /* mess: costs shared by meals eaten, items marked even shared equally. Meal rate = meal costs ÷ all meals. */
  function mealSplit(items,members,totalP,cats){
    const people={},order=[],add=adder(people,order);
    const evenP=items.filter(it=>it.even).reduce((s,it)=>s+P(it.amount),0),mealP=totalP-evenP;
    members.forEach(m=>{const r=add(m.name,0,true);if(r)r.meals=(r.meals||0)+mealsOf(m)});
    const mem=order.map(k=>people[k]);
    creditPayers(items,add);
    const rows=order.map(k=>people[k]);
    const totalMeals=mem.reduce((s,r)=>s+r.meals,0);
    // meal costs with nobody's meals written yet can't be shared out
    const pctOk=!mem.length||!mealP||totalMeals>0;
    rows.forEach(r=>{r.shareP=r.member&&pctOk?Math.round((totalMeals?mealP*r.meals/totalMeals:0)+evenP/mem.length):0});
    if(pctOk&&mem.length){
      let diff=totalP-mem.reduce((s,r)=>s+r.shareP,0);
      const byShare=mem.slice().sort((a,b)=>b.shareP-a.shareP);
      for(let i=0;diff!==0;i=(i+1)%byShare.length){const d=diff>0?1:-1;byShare[i].shareP+=d;diff-=d}
    }
    rows.forEach(r=>{r.pct=totalP?r.shareP/totalP*100:r.member?100/mem.length:0});
    return{total:totalP/100,totalP,cats,rows,mode:"meals",pctOk,fixedPct:0,count:items.length,people,order,
      totalMeals,mealP,evenP,mealRate:totalMeals?mealP/totalMeals/100:0,evenEach:mem.length?evenP/mem.length/100:0};
  }
  /* payments already made: the payer's balance goes up, the receiver's goes down.
     A mess month can also start with last month's dues (carry: the one owed "pays" the one who owes), and a
     finished month marks its dues as moved to the next one (carriedTo). Those move balances the same way but
     are kept apart from real payments. */
  function withPayments(p,c){
    const add=adder(c.people,c.order);let paidOutP=0;
    for(const x of (p&&p.payments)||[]){
      const a=P(x&&x.amount),k=v=>String(v||"").trim().toLowerCase();
      if(a<=0||!k(x.from)||!k(x.to)||k(x.from)===k(x.to))continue;
      const f=add(x.from,0,false),t=add(x.to,0,false);
      if(x.carry){f.carryP+=a;t.carryP-=a}else if(x.carriedTo){f.movedP+=a;t.movedP-=a}else{f.sentP+=a;t.gotP+=a;paidOutP+=a}
    }
    const rows=c.order.map(k=>c.people[k]);
    rows.forEach(r=>{if(r.shareP==null)r.shareP=0;balance(r)});
    delete c.people;delete c.order;
    return Object.assign(c,{rows,paidOutP,paidOut:paidOutP/100});
  }

  function balance(r){
    r.balP=r.paidP-r.shareP+r.sentP-r.gotP+r.carryP+r.movedP;
    r.paid=r.paidP/100;r.share=r.shareP/100;r.bal=r.balP/100;r.sent=r.sentP/100;r.got=r.gotP/100;r.carry=r.carryP/100;r.moved=r.movedP/100;
  }

  /* The fewest payments that make everyone even: the person who owes most pays the person owed most, and so on. */
  function settle(rows){
    const owe=rows.filter(r=>r.balP<0).map(r=>({name:r.name,left:-r.balP})).sort((a,b)=>b.left-a.left);
    const get=rows.filter(r=>r.balP>0).map(r=>({name:r.name,left:r.balP})).sort((a,b)=>b.left-a.left);
    const out=[];let i=0,j=0;
    while(i<owe.length&&j<get.length){
      const a=Math.min(owe[i].left,get[j].left);
      if(a>0)out.push({from:owe[i].name,to:get[j].name,amountP:a,amount:a/100});
      owe[i].left-=a;get[j].left-=a;
      if(owe[i].left===0)i++;if(get[j].left===0)j++;
    }
    return out;
  }

  /* Read the "People sharing the cost" box: "Nayeem 10, Noman 25, Jinan" → members, plus a plain-words preview.
     For a mess the number is meals eaten: "Rafi 30, Sabbir 26.5" (no number = no meals yet). */
  function parseMembers(text,split){
    return String(text||"").split(",").map(s=>s.trim()).filter(Boolean).map(s=>{
      const m=s.match(/^(.*?)\s*(\d+(?:\.\d+)?)\s*%?$/),name=m&&m[1]?m[1].trim():s;
      return split==="meals"?{name,meals:m&&m[1]?+m[2]:0}:m&&m[1]?{name,pct:+m[2]}:{name,pct:null}});
  }
  // the members box text for a saved project
  function membersText(p){
    return((p&&p.members)||[]).map(m=>p.split==="meals"?m.name+(+m.meals?" "+m.meals:""):m.name+(hasPct(m)?" "+m.pct:"")).join(", ");
  }
  function describeSplit(members,split){
    if(!members.length)return{ok:true,text:"No one yet. Add names to split the cost."};
    if(split==="meals"){
      const n=members.reduce((s,m)=>s+mealsOf(m),0);
      if(!n)return{ok:true,text:"By meals: "+members.map(m=>m.name).join(" · ")+". Write each person's meals after their name, like “Rafi 30”, to work out the meal rate."};
      return{ok:true,text:"By meals: "+members.map(m=>m.name+" "+mealsOf(m)).join(" · ")+" ("+n+" meals)"};
    }
    const c=calc({members,items:[]});
    const r1=x=>Math.round(x*10)/10;
    if(!c.pctOk)return{ok:false,text:`The percentages add up to ${r1(c.fixedPct)}%. Make them 100%, or leave someone without a number to take the rest.`};
    const parts=c.rows.map(r=>`${r.name} ${r1(r.pct)}%`).join(" · ");
    return{ok:true,text:(c.mode==="equal"?"Split equally: ":"Split: ")+parts};
  }

  /* ---------- mess helpers ---------- */
  const r2=x=>Math.round(x*100)/100;
  /* Meals by day: members[].days = {"YYYY-MM-DD": n}, members[].meals is the month total. Meals typed straight
     into the total (in Edit) and not logged on a day show as "not by day". */
  function mealDays(p){
    const mem=(p&&p.members)||[],dates=new Set();
    mem.forEach(m=>Object.keys(m.days||{}).forEach(d=>{if(+m.days[d])dates.add(d)}));
    const rows=[...dates].sort().reverse().map(date=>{const counts=mem.map(m=>+(m.days||{})[date]||0);return{date,counts,total:r2(counts.reduce((a,b)=>a+b,0))}});
    const logged=mem.map(m=>r2(Object.values(m.days||{}).reduce((s,n)=>s+(+n||0),0)));
    const other=mem.map((m,i)=>r2(mealsOf(m)-logged[i]));
    return{rows,logged,other,hasOther:other.some(x=>x!==0),totals:mem.map(mealsOf)};
  }
  // one meal more or less for member i on a day; the month total follows. Returns new members.
  function stepMeal(members,i,date,d){
    const out=(members||[]).map(m=>Object.assign({},m,m.days?{days:Object.assign({},m.days)}:{}));
    const m=out[i];if(!m||!date)return out;
    const days=m.days||{},cur=+days[date]||0,next=Math.max(0,r2(cur+d)),delta=r2(next-cur);
    if(!delta)return out;
    if(next)days[date]=next;else delete days[date];
    m.days=days;m.meals=Math.max(0,r2(mealsOf(m)+delta));
    return out;
  }
  // after Edit: people keep their day-by-day meals (matched by name)
  function mergeMembers(old,next){
    const byName={};(old||[]).forEach(m=>{if(m&&m.days)byName[String(m.name).trim().toLowerCase()]=m.days});
    return next.map(m=>{const d=byName[m.name.trim().toLowerCase()];return d?Object.assign({},m,{days:Object.assign({},d)}):m});
  }
  const MONTH_NAMES=["January","February","March","April","May","June","July","August","September","October","November","December"];
  function nextMonthStart(date){
    const m=/^(\d{4})-(\d{2})/.exec(date||"");if(!m)return "";
    const y=+m[1],mo=+m[2];return mo===12?(y+1)+"-01-01":y+"-"+String(mo+1).padStart(2,"0")+"-01";
  }
  // "Basa December 2026" -> "Basa January 2027"; a name without a month gets one
  function nextName(name,date){
    const full=MONTH_NAMES[+date.slice(5,7)-1],y=date.slice(0,4),n=String(name||"Mess").trim();
    const re=new RegExp("\\b("+MONTH_NAMES.join("|")+"|"+MONTH_NAMES.map(x=>x.slice(0,3)).join("|")+")\\b","i");
    if(!re.test(n))return n+" "+full;
    return n.replace(re,full).replace(/\b20\d\d\b/,y);
  }
  /* Start the next month of a mess: same people with no meals yet, the fixed bills copied, and what is still owed
     carried over. Returns the new month, and the payments that mark the old month's dues as moved. */
  function startNextMonth(p,{name,date,copyBills=true,carry=true,now=Date.now(),today=""}={}){
    date=date||nextMonthStart(p.date)||today;name=name||nextName(p.name,date);
    const c=calc(p),owed=carry&&c.pctOk?settle(c.rows):[];
    const bills=copyBills?(p.items||[]).filter(it=>it&&it.even).map(it=>({cat:it.cat,label:it.label,amount:it.amount,paidBy:it.paidBy||"",even:true})):[];
    const next={type:"project",split:"meals",name,date,createdAt:now,members:(p.members||[]).map(m=>({name:m.name,meals:0})),items:bills,
      // the one who is owed "pays" the one who owes: their balances start where the old month ended
      payments:owed.map((t,k)=>({from:t.to,to:t.from,amount:t.amount,date,createdAt:now+k,carry:p.name}))};
    const moved=owed.map((t,k)=>({from:t.from,to:t.to,amount:t.amount,date:today||date,createdAt:now+k,carriedTo:name}));
    return{next,moved,owed,bills};
  }
  /* plain text for the mess group: meal rate, bills, each person, and who pays whom */
  function messSummary(p,tk){
    const c=calc(p),pay=c.pctOk?settle(c.rows):[],L=[p.name+" · mess summary"];
    if(c.mealP)L.push("Meal rate: "+(c.totalMeals?tk(r2(c.mealRate))+" ("+tk(c.mealP/100)+" bazar ÷ "+c.totalMeals+" meals)":"no meals written yet"));
    if(c.evenP){const by={};(p.items||[]).filter(it=>it.even).forEach(it=>{by[it.cat]=(by[it.cat]||0)+P(it.amount)});
      L.push("Fixed bills: "+tk(c.evenP/100)+", "+tk(r2(c.evenEach))+" each ("+Object.keys(by).map(k=>k+" "+tk(by[k]/100)).join(", ")+")")}
    L.push("");
    c.rows.forEach(r=>{const put=(r.paidP+r.sentP-r.gotP)/100;
      L.push(r.name+": "+(r.member?r.meals+" meals, ":"")+"cost "+tk(r.share)+", put in "+tk(put)+
        (r.carryP?", last month "+(r.carryP<0?"owed "+tk(-r.carry):"was owed "+tk(r.carry)):"")+
        (r.movedP?", "+tk(Math.abs(r.moved))+" moved to next month":"")+" → "+(r.balP===0?"even":r.balP>0?"gets back "+tk(r.bal):"owes "+tk(-r.bal)))});
    L.push("");
    if(!c.pctOk)L.push("Write everyone's meals to work out who pays whom.");
    else if(pay.length){L.push("To settle:");pay.forEach(t=>L.push(t.from+" → "+t.to+": "+tk(t.amount)))}
    else L.push("Everyone is even.");
    return L.join("\n");
  }

  /* the same for a trip, party or shared bill: the total, each person, and who pays whom */
  function splitSummary(p,tk){
    const c=calc(p),pay=c.pctOk?settle(c.rows):[],n=((p&&p.members)||[]).length,L=[p.name+" · split bill"];
    L.push("Total: "+tk(c.total)+" ("+c.count+(c.count===1?" cost":" costs")+")"+(c.mode==="equal"&&n&&!c.some?", "+tk(r2(c.total/n))+" each":""),"");
    c.rows.forEach(r=>{const put=(r.paidP+r.sentP-r.gotP)/100;
      L.push(r.name+": "+(r.member?"share "+tk(r.share)+", ":"")+"paid "+tk(put)+" → "+(r.balP===0?"even":r.balP>0?"gets back "+tk(r.bal):"owes "+tk(-r.bal)))});
    L.push("");
    if(!n)L.push("Add the people sharing this to work out who pays whom.");
    else if(!c.pctOk)L.push("The percentages don't add up to 100% yet, so who pays whom can't be worked out.");
    else if(pay.length){L.push("To settle:");pay.forEach(t=>L.push(t.from+" → "+t.to+": "+tk(t.amount)))}
    else L.push("Everyone is even.");
    return L.join("\n");
  }

  return{calc,settle,onlyFor,splitSummary,payersOf,parseMembers,membersText,describeSplit,mealDays,stepMeal,mergeMembers,nextMonthStart,nextName,startNextMonth,messSummary};
});
