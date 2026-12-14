"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const B=require("../lib/backup.js");
const H=require("../lib/history.js");

const ents=[
  {id:"e1",type:"earning",amount:45000,date:"2026-12-01",desc:"Salary",accountId:"city",createdAt:1},
  {id:"ag_0123456789abcdef01234567",type:"micro",amount:250,date:"2026-12-14",desc:"Lunch",source:"ai_agent",operationId:"ag_0123456789abcdef01234567",createdBy:"old-uid"},
  {id:"p1",type:"project",name:"Trip",members:[{name:"Me",share:1}],items:[{amount:900,desc:"Bus"}],split:"meals",payments:[{from:"Rafi",to:"Me",amount:300,date:"2026-12-10"}]},
  {id:"a1",type:"account",kind:"cash",name:"Cash",opening:500}
];

test("backup: every entry with its id and only known fields; the file name carries the date",()=>{
  const b=B.makeBackup([...ents,{id:"x",type:"micro",amount:5,junk:true},{id:"bad/id",type:"micro",amount:1}],Date.UTC(2026,11,14,8));
  assert.equal(b.app,"MoTa");assert.equal(b.version,1);assert.equal(b.exportedAt,"2026-12-14T08:00:00.000Z");
  assert.equal(b.count,5);assert.equal(b.entries.length,5);
  assert.deepEqual(b.entries.find(e=>e.id==="x"),{id:"x",type:"micro",amount:5});
  assert.deepEqual(b.entries.find(e=>e.id==="p1"),ents[2]);
  assert.equal(B.fileName("backup","2026-12-14","json"),"MoTa backup 2026-12-14.json");
});

test("restore: a backup round-trips; agent entries are re-stamped for the account they go into",()=>{
  const text=JSON.stringify(B.makeBackup(ents,0));
  const r=B.parseBackup(text,{uid:"new-uid"});
  assert.equal(r.ok,true);assert.equal(r.skipped,0);assert.equal(r.entries.length,4);
  assert.equal(r.entries[1].createdBy,"new-uid");
  assert.deepEqual(r.entries[0],ents[0]);
  // with a byte-order mark, as some editors save it; a bare list is fine too
  assert.equal(B.parseBackup("﻿"+text).ok,true);
  assert.equal(B.parseBackup(JSON.stringify(ents)).entries.length,4);
});

test("restore: broken files are refused with a reason; bad entries are skipped and counted",()=>{
  assert.match(B.parseBackup("not json").error,/isn't valid JSON/);
  assert.match(B.parseBackup('{"hello":1}').error,/isn't a MoTa backup/);
  assert.match(B.parseBackup('{"app":"MoTa","version":2,"entries":[]}').error,/newer MoTa/);
  assert.match(B.parseBackup('{"app":"MoTa","version":1,"entries":[]}').error,/no entries/);
  assert.match(B.parseBackup(JSON.stringify({app:"MoTa",entries:Array(B.MAX_ENTRIES+1).fill(ents[0])})).error,/more than/);
  const r=B.parseBackup(JSON.stringify({app:"MoTa",version:1,entries:[ents[0],
    {id:"x1",type:"micro",amount:0},{id:"x2",type:"bogus",amount:5},{id:"../x",type:"micro",amount:5},{type:"micro",amount:5},
    {id:"x3",type:"micro",amount:"5"},{id:"x4",type:"micro",amount:5,date:"14/12/2026"},null,"str",{id:"e1",type:"earning",amount:46000}]}));
  assert.equal(r.ok,true);assert.equal(r.skipped,8);
  // the same id twice: the later one wins
  assert.deepEqual(r.entries,[{id:"e1",type:"earning",amount:46000}]);
  assert.match(B.parseBackup(JSON.stringify({app:"MoTa",entries:[{id:"x1",type:"micro",amount:0}]})).error,/None of the entries/);
});

test("restore plan: new ids are added, changed ones updated, identical ones skipped, a type change is refused",()=>{
  const cur=[ents[0],Object.assign({},ents[3],{opening:900}),{id:"zz",type:"micro",amount:5},{id:"p1",type:"earning",amount:5}];
  const inc=B.parseBackup(JSON.stringify(B.makeBackup([Object.assign({},ents[0]),ents[3],ents[1],ents[2]],0))).entries;
  const p=B.planRestore(cur,inc);
  assert.deepEqual(p.add.map(e=>e.id),["ag_0123456789abcdef01234567"]);
  assert.deepEqual(p.update.map(e=>e.id),["a1"]);
  assert.equal(p.same,1);assert.equal(p.clash,1);
  // key order doesn't make an entry look changed
  assert.equal(B.stable({b:1,a:[{y:2,x:1}]}),B.stable({a:[{x:1,y:2}],b:1}));
});

test("drive: multipart body and error reasons",()=>{
  const body=B.driveMultipart({name:"MoTa backup.json",parents:["f1"]},'{"a":1}',"bnd");
  assert.equal(body,'--bnd\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"MoTa backup.json","parents":["f1"]}\r\n--bnd\r\nContent-Type: application/json\r\n\r\n{"a":1}\r\n--bnd--');
  assert.equal(B.driveProblem(403,{error:{code:403,message:"Google Drive API has not been used in project 1 before or it is disabled.",errors:[{reason:"accessNotConfigured"}]}}),"disabled");
  assert.equal(B.driveProblem(403,{error:{details:[{reason:"SERVICE_DISABLED"}]}}),"disabled");
  assert.equal(B.driveProblem(403,{error:{message:"Request had insufficient authentication scopes.",details:[{reason:"ACCESS_TOKEN_SCOPE_INSUFFICIENT"}]}}),"scope");
  assert.equal(B.driveProblem(401,{}),"auth");
  assert.equal(B.driveProblem(403,{error:{errors:[{reason:"storageQuotaExceeded"}]}}),"full");
  assert.equal(B.driveProblem(429,null),"busy");
  assert.equal(B.driveProblem(500,{}),"other");
});

test("csv: headers, taka amounts, account names, quotes and no formulas",()=>{
  const rows=H.sortRows(H.buildRows([
    {id:"a",type:"micro",amount:250,date:"2026-12-14",desc:"=HYPERLINK(\"x\")",accountId:"c"},
    {id:"b",type:"earning",amount:45000.5,date:"2026-12-01",desc:"Salary, Dec"},
    {id:"l",type:"loanOut",amount:1000,date:"2026-11-01",party:"Rafi",desc:"line1\nline2",repayments:[{amount:400,date:"2026-11-20"}]},
    {id:"p",type:"project",name:"Trip",items:[{amount:100}]},
    {id:"m",type:"micro",amount:20,date:"2026-12-02",desc:"-5 discount"},
    {id:"n",type:"micro",amount:30,date:"2026-12-03",desc:"আজকের বাজার"}]),"desc");
  const csv=H.toCSV(rows,{accountName:id=>id==="c"?"Cash":""});
  assert.ok(csv.startsWith("﻿Date,Type,Details,Note,Status,Account,Money in (BDT),Money out (BDT),Not counted (BDT)\r\n"));
  const lines=csv.slice(1).trim().split("\r\n");
  assert.equal(lines[1],`2026-12-14,Micro expense,"'=HYPERLINK(""x"")",,,Cash,,250.00,`);
  assert.equal(lines[4],`2026-12-01,Earning,"Salary, Dec",,,,45000.50,,`);
  assert.ok(lines.includes(`2026-12-02,Micro expense,'-5 discount,,,,,20.00,`));
  assert.ok(lines.includes(`2026-12-03,Micro expense,আজকের বাজার,,,,,30.00,`));
  // a note with a line break stays in one cell
  assert.ok(csv.includes(`\r\n2026-11-01,Loan given,Loan to Rafi,"line1\nline2",৳600 left,,,1000.00,\r\n`));
  assert.ok(csv.includes(`\r\n2026-11-20,Repayment in,Repayment from Rafi,"Loan: line1\nline2",,,400.00,,\r\n`));
  assert.ok(lines.includes(`,Project,Trip,1 cost,,,,,100.00`));
  assert.equal(H.csvCell(5),"5");assert.equal(H.csvCell(null),"");assert.equal(H.csvCell("@x"),"'@x");
});
