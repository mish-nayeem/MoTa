/* MoTa SMS reader: turns a pasted bKash, Nagad, Rocket, Upay, bank or card SMS into plain facts
   (what happened, amount, fee, balance after, who, reference, date). It runs on the device only;
   the SMS is never sent to an AI model. Amounts are whole poisha. Unknown text returns nothing. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaSms=factory()})(this,function(){
"use strict";
const digits=s=>String(s??"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6));
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const pad=n=>String(n).padStart(2,"0");
function ok(y,m,d){
  if(!(y>=2000&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=31))return null;
  const dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCMonth()===m-1?y+"-"+pad(m)+"-"+pad(d):null;
}
const year=y=>y.length===2?2000+ +y:+y;
// Bangladesh writes dates day first: 14/12/2026, 14-12-26, 14-DEC-26, 14 Dec 2026, also 2026-12-14
function smsDate(t){
  let m=t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);if(m)return ok(+m[1],+m[2],+m[3]);
  m=t.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/);if(m)return ok(year(m[3]),+m[2],+m[1]);
  m=t.match(/\b(\d{1,2})[\s-]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,-]*(\d{4}|\d{2})\b/i);if(m)return ok(year(m[3]),MON[m[2].toLowerCase()],+m[1]);
  return null;
}

/* money: "Tk 1,000.00", "Tk500", "BDT 5,000.00", "৳250", "1,250.00 BDT". What a figure is comes from the
   nearest word before it: fee, balance, limit, or else the amount itself. */
const MONEY=/(?:(?:tk\.?|bdt|৳)\s*:?\s*([\d,]*\d(?:\.\d+)?))|(?:\b([\d,]*\d(?:\.\d+)?)\s*(?:tk|bdt|taka)\b)/gi;
const ROLES=[["fee",/\b(fee|charge|vat|commission)\b/g],["balance",/\b(balance|bal|avl|available bal\w*)\b/g],["limit",/\b(limit|lmt)\b/g],["amount",/\b(amount|amt)\b/g]];
function moneys(t){
  const out=[];let m;MONEY.lastIndex=0;
  while((m=MONEY.exec(t))){
    const v=Math.round(parseFloat((m[1]||m[2]).replace(/,/g,""))*100);if(!Number.isFinite(v))continue;
    const before=t.slice(Math.max(0,m.index-30),m.index).toLowerCase();
    let role="amount",at=-1;
    for(const[r,re]of ROLES){re.lastIndex=0;let x;while((x=re.exec(before)))if(x.index>at){at=x.index;role=r}}
    out.push({p:v,role});
  }
  return out;
}
// what happened; the order matters ("Bill payment" before "payment", ATM before "debited")
const KINDS=[
  ["cashout",/cash\s*-?\s*out/],
  ["cashin",/cash\s*-?\s*in\b/],
  ["addmoney",/add(?:ed)?\s*money|money\s*added/],
  ["atm",/\batm\b|cash\s*withdraw/],
  ["cardpay",/payment (?:of [^.]{0,30})?(?:received )?(?:to|for|towards) (?:your )?(?:credit )?card|card (?:bill )?payment (?:of [^.]{0,30})?(?:has been )?received|thank you for (?:your )?payment/],
  ["recharge",/recharge|top\s*-?\s*up|airtime/],
  ["bill",/bill\s*pay|pay\s*bill|bill payment/],
  ["received",/received|credited|deposited|you have got|money in\b/],
  ["send",/send\s*money|\bsent\b|transferred to|fund transfer|transfer of/],
  ["payment",/payment|purchase|used for|\bspent\b|\bpos\b|merchant|\bpaid\b/],
  ["debit",/debited|withdrawn|deducted/]
];
const PROVIDERS=[["bKash",/bkash|বিকাশ/],["Nagad",/nagad|নগদ/],["Rocket",/rocket|dbbl mobile|\*322#/],["Upay",/\bupay\b|উপায়/]];
const NAME="([+\\d]{11,14}|[A-Za-z][\\w .&'/-]{0,38}?[\\w)])";
const STOP="(?=\\s*[.,(;]|\\s+(?:successful|is successful|ref|fee|on|at|balance|trx|txn|has|was|for|via|\\d)|\\s*$)";
const grab=(t,re)=>{const m=t.match(re);return m?m[1].trim():null};

function parse(text){
  const raw=digits(text).replace(/\s+/g," ").trim(),t=raw.toLowerCase();
  if(raw.length<15||raw.length>1200)return null;
  const ref=grab(raw,/\b(?:trx\s*id|txn\s*id|trxid|txnid|transaction\s*id|trans\s*id|ref(?:erence)?\s*no)\s*[:.#]?\s*([A-Z0-9]{6,})/i);
  const all=moneys(raw),amt=all.find(x=>x.role==="amount"),fee=all.find(x=>x.role==="fee"),bal=all.find(x=>x.role==="balance"),lim=all.find(x=>x.role==="limit");
  // an SMS from a bank or wallet: a money figure plus a reference, a balance or a bank word ("successful", "debited"…)
  if(!amt||amt.p<=0||!(ref||bal||lim||/successful|debited|credited|has been used|thank you for (?:your )?payment|payment (?:has been )?received/.test(t)))return null;
  let kind=(KINDS.find(([,re])=>re.test(t))||[])[0];if(!kind)return null;
  let provider=(PROVIDERS.find(([,re])=>re.test(t))||[])[0]||null;
  const isCard=/\bcard\b/.test(t)&&!provider&&kind!=="addmoney",isBank=/\ba\/c\b|\bacct?\b|account|\bbank\b/.test(t);
  // the wallets' own reference words when their name isn't in the text
  if(!provider&&!isCard&&/\btrx\s*id\b|\btrxid\b/.test(t))provider="bKash";
  if(!provider&&!isCard&&/\btxnid\b|\btxn\s*id\b/.test(t)&&/a\/c\s*:\s*01/.test(t))provider="Rocket";
  if(!provider&&!isCard&&/\btxnid\b|\btxn\s*id\b/.test(t))provider="Nagad";
  const channel=provider?"mfs":isCard?"card":isBank?"bank":["cashout","cashin","send","recharge"].includes(kind)?"mfs":null;
  if(channel==="card"&&kind==="received")kind="cardpay";
  if(channel==="card"&&["debit","send"].includes(kind))kind="payment";
  const from=grab(raw,new RegExp("(?:\\bfrom|sender\\s*:?)\\s+(?:a\\/c\\s*:?\\s*)?"+NAME+STOP,"i"));
  const to=grab(raw,new RegExp("(?:\\bto|receiver\\s*:?)\\s+(?:a\\/c\\s*:?\\s*)?"+NAME+STOP,"i"));
  const at=grab(raw,new RegExp("\\bat\\s+"+NAME+STOP,"i"));
  const last4=(raw.match(/(?:a\/c|acct?|account|card)[^\d\n]{0,25}?[x*]*\s*(\d{4})\b/i)||[])[1]||null;
  const party=kind==="received"?from:kind==="addmoney"?from:["send","payment","recharge","bill"].includes(kind)?(to&&!/^(your|you)\b/i.test(to)?to:at):null;
  return{raw,kind,provider,channel,amountP:amt.p,feeP:fee?fee.p:null,balanceP:bal?bal.p:null,limitP:lim?lim.p:null,
    party:party&&!/^(a\/c|account|card)$/i.test(party)?party:null,ref,date:smsDate(raw),last4:channel==="mfs"?null:last4,salary:/\bsalary\b|\bsal\b|বেতন/.test(t)};
}
// one paste can hold several messages: split on blank lines and where a new message starts
function split(text){
  const t=digits(text).replace(/\r/g,"");
  return t.split(/\n\s*\n|\n(?=\s*(?:cash\s*-?\s*(?:out|in)\b|send money|you have received|money received|payment\b|recharge|add money|bill pay|dear\b|your (?:a\/c|account|card)))/i)
    .map(b=>b.trim()).filter(Boolean).map(parse).filter(Boolean).slice(0,20);
}
return{parse,split,smsDate,moneys};
});
