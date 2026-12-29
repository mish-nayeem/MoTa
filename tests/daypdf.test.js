// Unit tests for the one-day PDF: what goes on it, the month around it, and the file itself.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const D=require("../lib/daypdf.js");

const DAY="2026-12-29";
const E=[
  {id:"cash",type:"account",kind:"cash",name:"Cash",opening:1000},{id:"apart",type:"account",kind:"bank",name:"Office",opening:0,apart:true},
  {id:"a",type:"micro",date:DAY,amount:220,desc:"Lunch",expr:"150+70",accountId:"cash",createdAt:1},
  {id:"b",type:"micro",date:DAY,amount:30.5,desc:"দুধ চা",createdAt:2},
  {id:"c",type:"macro",date:DAY,amount:1800,desc:"Electricity bill",createdAt:3},
  {id:"d",type:"micro",date:DAY,amount:999,desc:"Office lunch",accountId:"apart",createdAt:4},
  {id:"e",type:"earning",date:DAY,amount:6000,desc:"Logo design",party:"Karim Traders",createdAt:5},
  {id:"f",type:"loanOut",date:DAY,amount:500,party:"Rahim",desc:"Bus",createdAt:6},
  {id:"g",type:"loanOut",date:"2026-10-05",amount:7000,party:"Jisan",repayments:[{date:DAY,amount:2800},{date:"2026-12-01",amount:100}],createdAt:7},
  {id:"h",type:"transfer",date:DAY,amount:300,from:"cash",to:"apart",createdAt:8},
  {id:"p",type:"project",date:DAY,name:"Sunday shoot",members:[{name:"Nayeem"}],items:[{cat:"Transport",label:"Car",amount:3000}],createdAt:9},
  {id:"x",type:"micro",date:"2026-12-28",amount:1560,desc:"Bazar",createdAt:10},{id:"y",type:"micro",date:"2026-12-31",amount:40,desc:"Cha",createdAt:11},
  {id:"z",type:"micro",date:"2026-11-29",amount:777,desc:"Last month",createdAt:12},{id:"w",type:"earning",date:"2026-12-01",amount:32000,desc:"Salary",createdAt:13}];
const isApart=e=>e.accountId==="apart",accountName=id=>(E.find(x=>x.id===id)||{}).name||"";
const titles=(d,k)=>((d.sections.find(s=>s.key===k)||{}).rows||[]).map(r=>r.title);

test("the day: spending, earnings, loans with repayments, transfers and shared costs, each once",()=>{
  const d=D.dayData({entries:E,date:DAY,isApart,accountName});
  assert.equal(d.spentP,220_00+30_50+1800_00);assert.equal(d.microP,250_50);assert.equal(d.macroP,1800_00);
  assert.equal(d.earnedP,6000_00);assert.equal(d.loansInP,2800_00);assert.equal(d.loansOutP,500_00);
  assert.equal(d.apartP,999_00,"an account kept apart is listed, not added up");
  assert.deepEqual(titles(d,"spent"),["Lunch","দুধ চা","Electricity bill","Office lunch"]);
  assert.deepEqual(d.sections.map(s=>s.key),["spent","earned","loans","transfers","projects"]);
  assert.deepEqual(d.sections.map(s=>s.totalP),[2050_50,6000_00,2300_00,300_00,3000_00]);
  assert.match(d.sections[0].rows[0].note,/^Food · Cash · 150\+70$/);
  assert.equal(d.sections[2].rows.length,2,"the loan given today and the repayment, not the old loan or the other repayment");
  assert.match(d.sections[3].rows[0].title,/^Cash to Office$/);
  assert.equal(d.count,9);
});
test("a day with nothing on it has no sections",()=>{
  const d=D.dayData({entries:E,date:"2026-12-15",isApart,accountName});
  assert.equal(d.count,0);assert.deepEqual(d.sections,[]);assert.equal(d.spentP+d.earnedP+d.loansInP+d.loansOutP,0);
});
test("the month around it: each day's spending and the total up to that day",()=>{
  const m=D.monthAround({entries:E,date:DAY,isApart});
  assert.equal(m.month,"2026-12");assert.equal(m.n,31);assert.equal(m.days.length,31);
  assert.equal(m.days[27],1560_00);assert.equal(m.days[28],2050_50);assert.equal(m.days[30],40_00);
  assert.equal(m.upToP,1560_00+2050_50,"not the 31st, not November");assert.equal(m.spentP,m.upToP+40_00);assert.equal(m.earnedP,38000_00);
  assert.equal(D.monthAround({entries:[],date:"2028-02-10"}).n,29);
});
test("words that can be searched: taka signs and dashes made plain, Bangla left to the picture",()=>{
  assert.equal(D.latin("−৳2,300 · Lunch – “Star”"),'-Tk 2,300 - Lunch - "Star"');
  assert.equal(D.latin("দুধ চা"),"");
});
test("the file: a well-formed PDF whose table points at every object",()=>{
  const jpeg=new Uint8Array([255,216,255,217]),page=t=>({jpeg,w:1860,h:2631,words:[{t,x:100,y:200,s:40},{t:"চা",x:1,y:1,s:9}]});
  const b=Buffer.from(D.pdfFrom([page("Lunch (150+70)"),page("Page two")],{title:"MoTa 29 December 2026",created:"20261229182400"}));
  const s=b.toString("latin1");
  assert.ok(s.startsWith("%PDF-1.4"));assert.ok(s.trimEnd().endsWith("%%EOF"));
  const x=+/startxref\s+(\d+)\s+%%EOF\s*$/.exec(s)[1];assert.equal(s.slice(x,x+4),"xref");
  const lines=s.slice(x).split("\n"),n=+lines[1].split(" ")[1];assert.equal(n,4+2*3+1);
  for(let i=1;i<n;i++){const l=lines[2+i];assert.match(l,/^\d{10} 00000 n $/,"each line of the table is 20 bytes with its line end");const at=+l.slice(0,10);assert.ok(s.startsWith(i+" 0 obj",at),"object "+i)}
  assert.match(s,/\/Count 2/);assert.match(s,/\/Title \(MoTa 29 December 2026\)/);assert.match(s,/\(Lunch \\\(150\+70\\\)\) Tj/);
  assert.equal((s.match(/ Tj/g)||[]).length,2,"no empty text for Bangla");
  // every stream is as long as it says
  for(const m of s.matchAll(/\/Length (\d+) >>\nstream\n/g))assert.equal(s.slice(m.index+m[0].length+ +m[1],m.index+m[0].length+ +m[1]+10),"\nendstream");
});
