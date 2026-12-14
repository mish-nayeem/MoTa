/* MoTa projects: split a project's costs between its people and work out who pays whom.
   A project has members [{name, pct}] (pct null = shares what's left equally; no pct at all = equal split)
   and items [{cat, label, amount, paidBy}]. Someone who paid but isn't a member gets it all back.
   Money is worked out in whole poisha so the shares always add up to the total. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MoTaProject=factory();
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  const P=n=>Math.round((+n||0)*100);
  const hasPct=m=>m.pct!=null&&m.pct!=="";

  function calc(p){
    const items=(p&&p.items)||[],members=(p&&p.members)||[];
    const totalP=items.reduce((s,it)=>s+P(it.amount),0);
    const cats=[];
    items.forEach((it,i)=>{let c=cats.find(c=>c.name===it.cat);if(!c){c={name:it.cat,items:[],total:0,totalP:0};cats.push(c)}
      c.items.push(Object.assign({i},it));c.totalP+=P(it.amount);c.total=c.totalP/100});
    const fixed=members.filter(hasPct),rest=members.filter(m=>!hasPct(m));
    const mode=fixed.length?"percent":"equal";
    const fixedPct=fixed.reduce((s,m)=>s+(+m.pct),0);
    const restPct=rest.length?(100-fixedPct)/rest.length:0;
    const pctOk=mode==="equal"||(rest.length?fixedPct<=100+1e-9:Math.abs(fixedPct-100)<0.01);
    const people={},order=[];
    const add=(name,pct,member)=>{const k=name.trim().toLowerCase();if(!k)return null;
      if(!people[k]){people[k]={name:name.trim(),pct,paidP:0,member};order.push(k)}return people[k]};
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
    rows.forEach(r=>{r.balP=r.paidP-r.shareP;r.paid=r.paidP/100;r.share=r.shareP/100;r.bal=r.balP/100});
    return{total:totalP/100,totalP,cats,rows,mode,pctOk,fixedPct,count:items.length};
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

  /* Read the "People sharing the cost" box: "Nayeem 10, Noman 25, Jinan" → members, plus a plain-words preview. */
  function parseMembers(text){
    return String(text||"").split(",").map(s=>s.trim()).filter(Boolean).map(s=>{
      const m=s.match(/^(.*?)\s*(\d+(?:\.\d+)?)\s*%?$/);return m&&m[1]?{name:m[1].trim(),pct:+m[2]}:{name:s,pct:null}});
  }
  function describeSplit(members){
    if(!members.length)return{ok:true,text:"No one yet. Add names to split the cost."};
    const c=calc({members,items:[]});
    const r1=x=>Math.round(x*10)/10;
    if(!c.pctOk)return{ok:false,text:`The percentages add up to ${r1(c.fixedPct)}%. Make them 100%, or leave someone without a number to take the rest.`};
    const parts=c.rows.map(r=>`${r.name} ${r1(r.pct)}%`).join(" · ");
    return{ok:true,text:(c.mode==="equal"?"Split equally: ":"Split: ")+parts};
  }

  return{calc,settle,parseMembers,describeSplit};
});
