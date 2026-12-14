/* MoTa projects: split a project's costs between its people and work out who pays whom.
   A project has members [{name, pct}] (pct null = shares what's left equally; no pct at all = equal split)
   and items [{cat, label, amount, paidBy}]. Someone who paid but isn't a member gets it all back.
   split:"meals" is a mess (shared flat): members are [{name, meals}], costs are shared by meals eaten
   (the meal rate), except items marked even:true (rent, gas, maid…), which everyone shares equally.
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
  function calc(p){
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
    items.forEach(it=>{const r=add(it.paidBy||"",0,false);if(r)r.paidP+=P(it.amount)});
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
      if(!people[k]){people[k]={name:String(name).trim(),pct,paidP:0,sentP:0,gotP:0,member};order.push(k)}return people[k]};
  }
  /* mess: costs shared by meals eaten, items marked even shared equally. Meal rate = meal costs ÷ all meals. */
  function mealSplit(items,members,totalP,cats){
    const people={},order=[],add=adder(people,order);
    const evenP=items.filter(it=>it.even).reduce((s,it)=>s+P(it.amount),0),mealP=totalP-evenP;
    members.forEach(m=>{const r=add(m.name,0,true);if(r)r.meals=(r.meals||0)+mealsOf(m)});
    const mem=order.map(k=>people[k]);
    items.forEach(it=>{const r=add(it.paidBy||"",0,false);if(r)r.paidP+=P(it.amount)});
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
  /* payments already made: the payer's balance goes up, the receiver's goes down */
  function withPayments(p,c){
    const add=adder(c.people,c.order);let paidOutP=0;
    for(const x of (p&&p.payments)||[]){
      const a=P(x&&x.amount),k=v=>String(v||"").trim().toLowerCase();
      if(a<=0||!k(x.from)||!k(x.to)||k(x.from)===k(x.to))continue;
      const f=add(x.from,0,false),t=add(x.to,0,false);
      f.sentP+=a;t.gotP+=a;paidOutP+=a;
    }
    const rows=c.order.map(k=>c.people[k]);
    rows.forEach(r=>{if(r.shareP==null)r.shareP=0;r.balP=r.paidP-r.shareP+r.sentP-r.gotP;
      r.paid=r.paidP/100;r.share=r.shareP/100;r.bal=r.balP/100;r.sent=r.sentP/100;r.got=r.gotP/100});
    delete c.people;delete c.order;
    return Object.assign(c,{rows,paidOutP,paidOut:paidOutP/100});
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

  return{calc,settle,parseMembers,membersText,describeSplit};
});
