/* What a shared bill's page shows, read from the rows lib/project.js works out: which of the people is you, what each one
   has put in out of what they have to, the marks on the dial, the grooves, and the words. It decides nothing about money:
   every figure is one of calc()'s, or two of them added up, in whole poisha. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MoTaSplitView=factory();
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  const key=s=>String(s||"").normalize("NFC").replace(/\s+/g," ").trim().toLowerCase();
  // what stands in front of many names here and says nothing about who it is
  const FRONT=new Set(["md","mohammad","mohammed","muhammad","mohd","mst","mr","mrs","ms","dr","engr","মোঃ","মো","মোহাম্মদ","মোছাঃ","ডা"]);
  const words=s=>{const w=key(s).replace(/[.,()]/g," ").split(/\s+/).filter(Boolean),x=w.filter(t=>!FRONT.has(t));return x.length?x:w};
  const ME=new Set(["me","you","myself","ami","আমি"]);
  const isBn=s=>/[\u0980-\u09FF]/.test(s);
  /* Which row is the person using the app: the name on their account written in full, then "Me", then one name inside the
     other ("Nayeem" for "Mish Nayeem"), then the same name in the other script (sounds: the agent's own test for that).
     Two people who fit equally well are nobody: a wrong "you owe" is worse than none. -1 when nobody fits. */
  function findMe(rows,myName,sounds){
    const names=(rows||[]).map(r=>r.name),one=f=>{const hit=names.map((n,i)=>f(n)?i:-1).filter(i=>i>=0);
      if(hit.length<2)return hit.length?hit[0]:null;const m=hit.filter(i=>rows[i].member);return m.length===1?m[0]:-1};
    const my=key(myName),mw=my?words(myName):[],inside=(a,b)=>a.length>0&&a.every(t=>b.includes(t));
    const tests=[n=>!!my&&key(n)===my,n=>ME.has(key(n)),n=>{const w=words(n);return inside(w,mw)||inside(mw,w)},
      n=>!!sounds&&!!my&&isBn(n)!==isBn(my)&&words(n).every(t=>mw.some(m=>sounds(t,m)))];
    for(const t of tests){const i=one(t);if(i!=null)return i}
    return -1;
  }
  /* One person: putP is what they've put in (their costs, what they paid back or gave, less what came back to them) and needP
     what they have to: their share, and anything they still owed from last month. balP is calc's, and always putP - needP. */
  function person(r){
    const up=x=>Math.max(0,x);let putP=r.paidP+r.sentP+up(r.carryP)-r.gotP+r.movedP,needP=r.shareP+up(-r.carryP);
    if(putP<0){needP-=putP;putP=0}   // holding other people's money: it's theirs to pass on
    return{name:r.name,member:!!r.member,shareP:r.shareP,balP:r.balP,putP,needP,extraP:up(putP-needP),shortP:up(needP-putP)};
  }
  /* The dial's n marks: on = the part of what I have to put in that I have, gold = what I've put in on top of it. With gold the
     whole round is what I put in. The hand stands on the last mark that's lit. A mark is only missing, or gold, for a reason:
     a few taka short never looks finished, and never looks like nothing. */
  function marks(putP,needP,n=60){
    const mid=(x,lo,hi)=>Math.min(hi,Math.max(lo,Math.round(x)));
    if(putP>needP){const gold=needP>0?mid(n*(putP-needP)/putP,1,n-1):n;return{on:n-gold,gold,hand:n}}
    const on=putP===needP?n:putP>0?mid(n*putP/needP,1,n-1):0;return{on,gold:0,hand:on};
  }
  // everyone together, for someone who isn't in it: how much of the bill has been covered by the people who have to
  function together(people){const needP=people.reduce((s,x)=>s+x.needP,0),leftP=people.reduce((s,x)=>s+x.shortP,0);return{putP:needP-leftP,needP,leftP}}
  // the end of the grooves: the same for all of them, so two bars can be compared by eye
  const scaleP=people=>Math.max(1,...people.map(x=>Math.max(x.putP,x.needP)));
  // a long name by its first words, where there's one line for it; the cards below have it in full
  function brief(name,max=20){const n=String(name).trim();if([...n].length<=max)return n;
    let out="";for(const w of n.split(/\s+/)){if([...(out+" "+w).trim()].length>max)break;out=(out+" "+w).trim()}return out||[...n].slice(0,max-1).join("")+"…"}
  // "Jisan", "Jisan and Noman", "3 people" (or "2 people" when two names are too long for the line)
  function andNames(names,max=22){const t=names.join(" and ");return names.length===1?brief(names[0]):names.length===2&&t.length<=max?t:names.length+" people"}
  /* What's between me and the others, from the settle-up list: {word, names, n}. word: "owe" | "get" | "" (nothing) */
  function mine(pay,me,max){
    const k=key(me),out=pay.filter(t=>key(t.from)===k),inn=pay.filter(t=>key(t.to)===k),l=out.length?out.map(t=>t.to):inn.map(t=>t.from);
    if(!l.length)return{word:"",text:""};const who=andNames(l,max);
    return out.length?{word:"owe",text:"You owe "+who}:{word:"get",text:who+(l.length===1?" owes you":" owe you")};
  }
  // done: something was spent, more than one person is in it, and nobody owes anybody
  const settled=(c,pay)=>c.pctOk&&c.count>0&&c.rows.length>1&&!pay.length;
  /* plain text for a trip's or dinner's group (a mess has its own, messSummary) */
  function splitText(p,c,pay,tk){
    const n=((p&&p.members)||[]).length,L=[p.name+" · split bill"];
    L.push("Total: "+tk(c.total)+" ("+c.count+(c.count===1?" cost":" costs")+")"+(c.mode==="equal"&&n&&!c.some?", "+tk(Math.round(c.totalP/n)/100)+" each":""),"");
    c.rows.forEach(r=>L.push(r.name+": "+(r.member?"share "+tk(r.share)+", ":"")+"paid "+tk((r.paidP+r.sentP-r.gotP)/100)+" → "+(r.balP===0?"even":r.balP>0?"gets back "+tk(r.bal):"owes "+tk(-r.bal))));
    if(c.rows.length)L.push("");
    if(!n)L.push("Add the people sharing this to work out who pays whom.");
    else if(!c.pctOk)L.push("The percentages don't add up to 100% yet, so who pays whom can't be worked out.");
    else if(pay.length){L.push("To settle:");pay.forEach(t=>L.push(t.from+" → "+t.to+": "+tk(t.amount)))}
    else L.push("Everyone is even.");
    return L.join("\n");
  }
  return{findMe,brief,person,marks,together,scaleP,andNames,mine,settled,splitText};
});
