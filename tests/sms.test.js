// Pasted SMS: lib/sms.js reads bKash, Nagad, Rocket, bank and card messages; agent/core.js turns them into drafts.
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("../lib/sms.js");
const A=require("../agent/core.js");

const TODAY="2026-12-14";
const pick=(r,keys)=>Object.fromEntries(keys.map(k=>[k,r[k]]));
const K=["kind","provider","channel","amountP","feeP","balanceP","party","ref","date"];

test("sms: bKash messages",()=>{
  assert.deepEqual(pick(S.parse("Cash Out Tk 1,000.00 to 01712345678 successful. Fee Tk 18.50. Balance Tk 2,345.67. TrxID 9A1B2C3D4E at 14/12/2026 10:30"),K),
    {kind:"cashout",provider:"bKash",channel:"mfs",amountP:100000,feeP:1850,balanceP:234567,party:null,ref:"9A1B2C3D4E",date:"2026-12-14"});
  assert.deepEqual(pick(S.parse("Send Money Tk 500.00 to 01812345678 successful. Ref rent. Fee Tk 5.00. Balance Tk 1,234.56. TrxID BKQ12XY99 at 14/12/2026 11:02"),K),
    {kind:"send",provider:"bKash",channel:"mfs",amountP:50000,feeP:500,balanceP:123456,party:"01812345678",ref:"BKQ12XY99",date:"2026-12-14"});
  assert.deepEqual(pick(S.parse("You have received Tk 1,500.00 from 01912345678. Ref N/A. Fee Tk 0.00. Balance Tk 2,734.56. TrxID BKR77AB12 at 14/12/2026 12:15"),K),
    {kind:"received",provider:"bKash",channel:"mfs",amountP:150000,feeP:0,balanceP:273456,party:"01912345678",ref:"BKR77AB12",date:"2026-12-14"});
  const pay=S.parse("Payment Tk 250.00 to Daraz Bangladesh (01700000000) successful. Balance Tk 2,484.56. TrxID BKP55ZZ01 at 14/12/2026 13:00");
  assert.deepEqual([pay.kind,pay.party,pay.amountP],["payment","Daraz Bangladesh",25000]);
  assert.equal(S.parse("Cash In Tk 2,000.00 from 01611111111 successful. Fee Tk 0.00. Balance Tk 4,484.56. TrxID BKC11QQ22 at 14/12/2026 14:00").kind,"cashin");
  assert.equal(S.parse("Recharge Tk 50.00 to 01712345678 successful. Balance Tk 4,434.56. TrxID BKT90PP33 at 14/12/2026 15:00").kind,"recharge");
  const add=S.parse("Add Money Tk 5,000.00 from City Bank (XXXX1234) successful. Fee Tk 0.00. Balance Tk 9,434.56. TrxID BKA12CD34 at 14/12/2026 16:00");
  assert.deepEqual([add.kind,add.party],["addmoney","City Bank"]);
});
test("sms: Nagad, Rocket, bank and card messages; Bangla digits",()=>{
  assert.deepEqual(pick(S.parse("Money Received. Amount: Tk 800.00 Sender: 01555555555 Ref: N/A TxnID: 7XYZ1234 Balance: Tk 1,800.00 14/12/2026 10:30"),K),
    {kind:"received",provider:"Nagad",channel:"mfs",amountP:80000,feeP:null,balanceP:180000,party:"01555555555",ref:"7XYZ1234",date:"2026-12-14"});
  const r=S.parse("Tk500.00 received from A/C:01700000001 Fee:Tk0, Your A/C Balance: Tk1,500.00 TxnId:123456789 Date:14-DEC-26 10:30:00 am.");
  assert.deepEqual([r.provider,r.kind,r.amountP,r.balanceP,r.date],["Rocket","received",50000,150000,"2026-12-14"]);
  const atm=S.parse("Your A/C XXXX1234 has been debited by BDT 5,000.00 on 14-Dec-2026 for ATM withdrawal. Available balance BDT 20,000.00");
  assert.deepEqual([atm.kind,atm.channel,atm.last4,atm.balanceP],["atm","bank","1234",2000000]);
  const sal=S.parse("Dear Customer, BDT 50,000.00 credited to A/C **5678 on 14-12-2026 (SALARY DEC). Avl Bal: BDT 70,000.00");
  assert.deepEqual([sal.kind,sal.salary,sal.last4,sal.balanceP],["received",true,"5678",7000000]);
  const card=S.parse("Your Card ending 4321 has been used for BDT 1,250.00 at DARAZ LIMITED on 14-Dec-26 10:30. Available limit BDT 48,750.00");
  assert.deepEqual([card.kind,card.channel,card.party,card.balanceP,card.limitP],["payment","card","DARAZ LIMITED",null,4875000]);
  assert.equal(S.parse("Thank you for your payment of BDT 5,000.00 to card ending 4321 on 14-Dec-2026.").kind,"cardpay");
  assert.equal(S.parse("Cash Out Tk ১,০০০.০০ successful. Fee Tk ১৮.৫০. Balance Tk ২,০০০.০০. TrxID 9A1B2C3D4X at ১৪/১২/২০২৬").amountP,100000);
});
test("sms: ordinary chat is not an SMS; several SMS in one paste are split",()=>{
  for(const t of["aj lunch e 250 taka khoroch","bKash e ekhon 4500 ache","Rahim ke 2000 dhar dilam","ei mashe koto khoroch holo?"])assert.equal(S.parse(t),null,t);
  const two="Cash Out Tk 1,000.00 to 01712345678 successful. Fee Tk 18.50. Balance Tk 2,345.67. TrxID 9A1B2C3D4E at 14/12/2026 10:30\n"+
    "You have received Tk 1,500.00 from 01912345678. Fee Tk 0.00. Balance Tk 3,845.67. TrxID BKR77AB12 at 14/12/2026 12:15";
  assert.deepEqual(S.split(two).map(s=>s.kind),["cashout","received"]);
  assert.deepEqual(S.split(two.replace("\n","\n\n")).map(s=>s.kind),["cashout","received"]);
  assert.deepEqual(S.split("hello"),[]);
});

/* SMS → draft → write */
function fakeDb(initial){
  const docs=new Map(Object.entries(initial||{}).map(([k,v])=>[k,JSON.parse(JSON.stringify(v))]));
  return{docs,doc:id=>({id}),async runTransaction(fn){const w=[];const tx={get:async r=>({exists:docs.has(r.id),data:()=>JSON.parse(JSON.stringify(docs.get(r.id)))}),
    set:(r,d)=>w.push(()=>docs.set(r.id,JSON.parse(JSON.stringify(d)))),update:(r,p)=>w.push(()=>Object.assign(docs.get(r.id),p)),delete:r=>w.push(()=>docs.delete(r.id))};
    const res=await fn(tx);w.forEach(f=>f());return res}};
}
const entriesOf=db=>[...db.docs].map(([id,d])=>Object.assign({id},d));
const WALLET={bk:{type:"account",kind:"mfs",name:"bKash",opening:3000},cash:{type:"account",kind:"cash",name:"Cash",opening:500},city:{type:"account",kind:"bank",name:"City Bank 1234",opening:25000}};
function draftOf(text,db,extra){
  const[s]=S.split(text),r=A.fromSms(s,{entries:entriesOf(db),today:TODAY});
  if(r.answer)return{r};
  return{r,p:A.plan(r.intent,Object.assign({entries:entriesOf(db),today:TODAY,texts:[s.raw]},r.extras,extra||{}))};
}
const CASHOUT="Cash Out Tk 1,000.00 to 01712345678 successful. Fee Tk 18.50. Balance Tk 1,981.50. TrxID 9A1B2C3D4E at 14/12/2026 10:30";

test("sms → transfer: cash out with its fee, the SMS balance agrees, pasting it again saves nothing",async()=>{
  const db=fakeDb(WALLET);
  const{r,p}=draftOf(CASHOUT,db);
  assert.equal(p.kind,"preview");assert.equal(p.draft.type,"transfer");assert.equal(p.draft.fee,1850);
  assert.deepEqual(A.describeDraft(p.draft).find(x=>x[0]==="SMS balance"),["SMS balance","৳1,981.5 ✓ same as MoTa"]);
  assert.equal(A.smsFollowUp(p.draft),null);
  assert.match(r.opId,/^ag_[0-9a-f]{24}$/);
  const op=A.draftToOp(p.draft,{uid:"u1",opId:r.opId,now:1});
  assert.equal((await A.commitOp(op,db)).status,"saved");
  assert.equal(db.docs.get(r.opId+"_fee").amount,18.5);
  const again=draftOf(CASHOUT,db);
  assert.match(again.r.answer,/already in MoTa/);
  assert.equal(A.smsOpId(S.parse(CASHOUT)),r.opId,"same SMS, same id");
});
test("sms → expense: send money includes its fee; a different balance offers to match it",async()=>{
  const db=fakeDb(WALLET);
  const txt="Send Money Tk 500.00 to 01812345678 successful. Fee Tk 5.00. Balance Tk 2,000.00. TrxID BKQ12XY99 at 14/12/2026 11:02";
  let{p}=draftOf(txt,db);
  assert.equal(p.field,"expense_kind","what kind of spending isn't in the SMS");
  ({p}=draftOf(txt,db));p=A.plan(Object.assign({},p.intent,{expense_kind:"micro"}),Object.assign({entries:entriesOf(db),today:TODAY,texts:[txt]},A.fromSms(S.parse(txt),{entries:entriesOf(db)}).extras));
  assert.equal(p.draft.amount,50500);assert.equal(p.draft.expr,"500+5");assert.equal(p.draft.accountId,"bk");
  const f=A.smsFollowUp(p.draft);
  assert.equal(f.field,"sms_balance");assert.equal(f.balanceP,200000);assert.match(f.question,/SMS says bKash has ৳2,000, but MoTa shows ৳2,495/);
});
test("sms → no accounts yet: income unlinked and offer to add the wallet; cash out keeps only the charge",async()=>{
  const db=fakeDb();
  let{p}=draftOf("Money Received. Amount: Tk 800.00 Sender: 01555555555 Ref: N/A TxnID: 7XYZ1234 Balance: Tk 1,800.00 14/12/2026 10:30",db);
  assert.equal(p.draft.type,"earning");assert.equal(p.draft.accountId,undefined);assert.equal(p.draft.warnings.length,1);
  assert.deepEqual(pick(A.smsFollowUp(p.draft),["field","name","kind","balanceP"]),{field:"sms_account",name:"Nagad",kind:"mfs",balanceP:180000});
  ({p}=draftOf(CASHOUT,db));
  assert.deepEqual([p.draft.type,p.draft.amount],["micro",1850]);assert.match(p.draft.warnings[0],/move your own money/);
  const{r}=draftOf("Cash In Tk 2,000.00 from 01611111111 successful. Fee Tk 0.00. Balance Tk 4,484.56. TrxID BKC11QQ22 at 14/12/2026 14:00",db);
  assert.match(r.answer,/nothing to add/);
});
test("sms → bank: the account is found by its last 4 digits; salary is an earning",()=>{
  const db=fakeDb(Object.assign({}, WALLET,{brac:{type:"account",kind:"bank",name:"BRAC 5678",opening:20000}}));
  const{p}=draftOf("Dear Customer, BDT 50,000.00 credited to A/C **5678 on 14-12-2026 (SALARY DEC). Avl Bal: BDT 70,000.00",db);
  assert.equal(p.draft.type,"earning");assert.equal(p.draft.accountId,"brac");assert.match(p.draft.desc,/^Salary/);
  assert.equal(A.smsFollowUp(p.draft),null,"20,000 + 50,000 = 70,000, as the SMS says");
});
