/* One day as a PDF: what was spent, earned, lent, borrowed and paid back that day, on A4.
   dayData() gathers the day and pdfFrom() writes the file (both pure, tested in Node); drawDay() draws the pages on a
   canvas in the browser, so Bangla is shaped right and the page looks the same on every phone. Nothing leaves the device. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("../agent/core.js"),require("./history.js"));else root.MoTaDayPdf=factory(root.MoTaAgent,root.MoTaHistory)})(this,function(core,HI){
"use strict";
const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const SECTIONS=[["spent","Spending"],["earned","Earnings"],["loans","Loans"],["transfers","Moved between accounts"],["projects","Shared costs"]];
const pad=n=>String(n).padStart(2,"0");
const daysIn=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate();

/* the day. Entries of an account kept apart are listed but not added up, the same as on Home. Loans come with their
   repayments, each on its own day; transfers and shared project costs are listed for the record and never count as spent */
function dayData({entries,date,isApart=()=>false,accountName=()=>""}){
  const day=date||"",byId={},sec={};SECTIONS.forEach(([k])=>sec[k]=[]);
  for(const e of entries||[])if(e&&e.id)byId[e.id]=e;
  const d={date:day,spentP:0,microP:0,macroP:0,earnedP:0,loansInP:0,loansOutP:0,apartP:0,count:0};
  const join=(...a)=>a.filter(Boolean).join(" · ");
  const near=(entries||[]).filter(e=>e&&(e.date===day||(e.repayments||[]).some(r=>r&&r.date===day)));
  const rows=HI.sortRows(HI.filterRows(HI.buildRows(near),{from:day,to:day}),"asc");
  for(const r of rows){
    const e=byId[r.id]||{},apart=!!isApart(e),acct=e.accountId?accountName(e.accountId)||"":"";
    const row={id:r.id,title:r.title,p:r.poisha,dir:r.dir,apart};
    if(r.kind==="micro"||r.kind==="macro"){
      sec.spent.push(Object.assign(row,{note:join(core.spendCat(e),acct,r.sub)}));
      if(apart)d.apartP+=r.poisha;else{d.spentP+=r.poisha;d[r.kind+"P"]+=r.poisha}
    }else if(r.kind==="earning"){sec.earned.push(Object.assign(row,{note:join(r.sub,acct)}));if(!apart)d.earnedP+=r.poisha}
    else if(r.kind==="project")continue;
    else{sec.loans.push(Object.assign(row,{note:join({loanOut:"You gave",loanIn:"You took",repayIn:"Paid back to you",repayOut:"You paid back"}[r.kind],r.sub,r.status&&r.status!=="Open"?r.status:"")}));
      d[r.dir==="in"?"loansInP":"loansOutP"]+=r.poisha}
  }
  for(const e of entries||[]){
    if(!e)continue;
    if(e.type==="transfer"&&e.date===day)sec.transfers.push({id:e.id,title:(accountName(e.from)||"Account")+" to "+(accountName(e.to)||"account"),p:core.entryPoisha(e),dir:null,apart:false,note:e.desc||""});
    if(e.type==="project")for(const it of e.items||[])if(it&&(it.date||e.date)===day)sec.projects.push({id:e.id,title:it.label||it.cat||"Cost",p:core.entryPoisha(it),dir:null,apart:false,note:e.name||""});
  }
  d.sections=SECTIONS.map(([key,title])=>({key,title,rows:sec[key],totalP:sec[key].reduce((s,r)=>s+(r.apart?0:key==="loans"&&r.dir==="out"?-r.p:r.p),0)})).filter(s=>s.rows.length);
  d.count=d.sections.reduce((n,s)=>n+s.rows.length,0);
  return d;
}
/* the month around it: spent on each day, and where the month stood at the end of this one */
function monthAround({entries,date,isApart=()=>false}){
  const m=date.slice(0,7),n=daysIn(m),days=Array(n).fill(0);let earnedP=0,spentP=0,upToP=0;
  for(const e of entries||[]){
    if(!e||(e.date||"").slice(0,7)!==m||isApart(e))continue;
    const p=core.entryPoisha(e);
    if(e.type==="earning"){if(e.date<=date)earnedP+=p}
    else if(e.type==="micro"||e.type==="macro"){days[+e.date.slice(8,10)-1]+=p;spentP+=p;if(e.date<=date)upToP+=p}
  }
  return{month:m,n,days,spentP,upToP,earnedP};
}

/* ---------- the file: a PDF with one picture per page and, over it, the same words as invisible text, so the PDF can
   be searched and copied from. Letters outside Latin-1 (Bangla) stay in the picture only ---------- */
function latin(s){
  return String(s).replace(/৳/g,"Tk ").replace(/[−–—]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/·/g,"-").replace(/[^\x20-\x7e]/g,"").replace(/\s+/g," ").trim();
}
const pdfStr=s=>"("+latin(s).replace(/[\\()]/g,"\\$&")+")";
// pages: [{jpeg:Uint8Array,w,h (pixels),words:[{t,x,y,s}] in pixels from the top left}]
function pdfFrom(pages,{title="MoTa",created="",W=595.28,H=841.89}={}){
  const enc=new TextEncoder(),parts=[],at=[];let len=0;
  const put=x=>{const b=typeof x==="string"?enc.encode(x):x;parts.push(b);len+=b.length};
  const obj=(n,head,stream)=>{at[n]=len;put(n+" 0 obj\n"+head);if(stream){put("\nstream\n");put(stream);put("\nendstream")}put("\nendobj\n")};
  put("%PDF-1.4\n");put(new Uint8Array([37,226,227,207,211,10]));
  const n=pages.length,f=x=>(+x.toFixed(2)).toString();
  obj(1,"<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>");
  obj(2,"<< /Type /Pages /Count "+n+" /Kids ["+pages.map((_,i)=>(5+i*3)+" 0 R").join(" ")+"] >>");
  obj(3,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  obj(4,"<< /Title "+pdfStr(title)+" /Creator (MoTa) /Producer (MoTa)"+(/^\d{14}$/.test(created)?" /CreationDate (D:"+created+")":"")+" >>");
  pages.forEach((p,i)=>{
    const o=5+i*3,k=W/p.w;
    const text=(p.words||[]).filter(w=>latin(w.t)).map(w=>"/F1 "+f(w.s*k)+" Tf 1 0 0 1 "+f(w.x*k)+" "+f(H-w.y*k)+" Tm "+pdfStr(w.t)+" Tj").join("\n");
    const body=enc.encode("q "+f(W)+" 0 0 "+f(H)+" 0 0 cm /Im0 Do Q\n"+(text?"BT 3 Tr\n"+text+"\nET\n":""));
    obj(o,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /XObject << /Im0 "+(o+2)+" 0 R >> /Font << /F1 3 0 R >> >> /Contents "+(o+1)+" 0 R >>");
    obj(o+1,"<< /Length "+body.length+" >>",body);
    obj(o+2,"<< /Type /XObject /Subtype /Image /Width "+p.w+" /Height "+p.h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpeg.length+" >>",p.jpeg);
  });
  const total=5+n*3,xref=len;
  put("xref\n0 "+total+"\n0000000000 65535 f \n");for(let i=1;i<total;i++)put(String(at[i]).padStart(10,"0")+" 00000 n \n");
  put("trailer\n<< /Size "+total+" /Root 1 0 R /Info 4 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  const out=new Uint8Array(len);let q=0;for(const b of parts){out.set(b,q);q+=b.length}return out;
}

/* ---------- the pages (browser only). Units are a 1240 × 1754 page (A4 at 150 dpi), drawn at 1.5 times that ---------- */
const PW=1240,PH=1754,K=1.5,MX=104,INK="#161512",MUT="#77736B",HAIR="#DEDAD2";
// the paper and the pen, for this and for a job's PDF (lib/jobpdf.js). page() starts a new page and gives its canvas
// in the app's language (lib/lang.js): what the app says, and what someone wrote, changed only when it's a word of the app
const LG=()=>typeof window!=="undefined"&&window.MoTaLang&&window.MoTaLang.t?window.MoTaLang:null;
const own=s=>{const L=LG();return L?String(s).split(" · ").map(L.either).join(" · "):String(s)};
const family=()=>'"MoTa Taka","Mona Sans",'+(LG()?'"Anek Bangla",':"")+'"Noto Sans Bengali",system-ui,sans-serif';
// the fonts, asked for with the words they have to write
const fonts=words=>document.fonts?Promise.all([330,350,370,430,520,600,640].map(w=>document.fonts.load(w+" 24px "+family(),words+(LG()?"আজকের খরচ আয় ০১২৩৪৫৬৭৮৯":"")).catch(()=>{}))):Promise.resolve();
function paper(){
  const FF=family(),L=LG();
  const pages=[];let c,x,words;
  const font=(w,s)=>x.font=w+" "+s+"px "+FF;
  const put=(t,px,py,{w=430,s=24,col=INK,al="left",max=0,sp=0,mine=false}={})=>{
    font(w,s);x.fillStyle=col;if("letterSpacing" in x)x.letterSpacing=(L?0:sp)+"em";let v=!L?String(t):mine?own(t):L.t(String(t));
    if(max)while(v.length>1&&x.measureText(v).width>max)v=v.slice(0,-2).trimEnd()+"…";
    const wd=x.measureText(v).width,lx=al==="right"?px-wd:al==="center"?px-wd/2:px;x.textAlign="left";x.fillText(v,lx,py);words.push({t:L?String(t):v,x:lx*K,y:py*K,s:s*K});return wd};
  // ৳ sits smaller, lighter and a little raised, as everywhere in MoTa
  const money=(p,px,py,{s=24,w=430,col=INK,al="left",sign=""}={})=>{
    const n0=(Math.abs(p)/100).toLocaleString("en-IN",{maximumFractionDigits:2}),n=L?L.digits(n0):n0,big=s>40,ts=s*(big?.6:.82),ls=big?-.032:-.01,g=s*(big?.07:.05);
    const set=(we,sz,l)=>{font(we,sz);if("letterSpacing" in x)x.letterSpacing=l+"em"};
    set(w,s,ls);const sw=sign?x.measureText(sign).width+s*.04:0,nw=x.measureText(n).width;set(330,ts,0);const tw=x.measureText("৳").width+g;
    let lx=al==="right"?px-sw-tw-nw:px;const full=sw+tw+nw;words.push({t:sign.replace("−","-")+"৳"+n0,x:lx*K,y:py*K,s:s*K});
    x.textAlign="left";x.fillStyle=col;if(sign){set(w,s,ls);x.fillText(sign,lx,py);lx+=sw}
    set(330,ts,0);x.globalAlpha=.7;x.fillText("৳",lx,py-(big?s*.2:0));x.globalAlpha=1;set(w,s,ls);x.fillText(n,lx+tw,py);return full};
  const hair=(py,a=MX,b=PW-MX,col=HAIR,h=1.2)=>{x.fillStyle=col;x.fillRect(a,py,b-a,h)};
  const bar=(l,t,w,h,r)=>{x.beginPath();if(x.roundRect)x.roundRect(l,t,w,h,r);else x.rect(l,t,w,h);x.fill()};
  const page=()=>{c=document.createElement("canvas");c.width=PW*K;c.height=PH*K;x=c.getContext("2d");x.scale(K,K);words=[];pages.push({c,words});
    x.fillStyle="#FDFCFA";x.fillRect(0,0,PW,PH);x.textBaseline="alphabetic";return x};
  // the line at the bottom of every page, once all of them are there
  const foot=made=>pages.forEach((p,i)=>{c=p.c;x=c.getContext("2d");words=p.words;hair(PH-108);
    put("Amounts in Bangladeshi taka. "+(made?"Made with MoTa on "+made+".":"Made with MoTa."),MX,PH-70,{s:18,col:MUT});
    put((i+1)+" / "+pages.length,PW-MX,PH-70,{s:18,col:MUT,al:"right"})});
  return{pages,page,put,money,hair,bar,foot};
}
function drawDay(d,mo,o){
  const S=paper(),L=LG(),{pages,put,money,hair,bar}=S,tint=o.tint||"#6C7D53";let x,y;const page=()=>{x=S.page()};
  const dt=new Date(d.date+"T00:00:00Z"),day=+d.date.slice(8),title=day+" "+MONTHS[+d.date.slice(5,7)-1],wk=dt.toLocaleDateString("en-GB",{weekday:"long",timeZone:"UTC"});
  page();
  // the dial, with its hand on this day and the arc at what the month had spent by then. A silver dial is written on in dark ink
  const ink=o.darkInk?["rgba(39,49,61,","#3E5C7A","#141B24","#1F2833"]:["rgba(241,239,226,","#EDEBDD","#F6F4E8","#F8F6EC"];
  const R=176,cx=PW-MX-R+6,cy=296,g=R/173,a0=-Math.PI/2,ang=k=>a0+k*2*Math.PI;
  if(o.dial){
    x.save();x.shadowColor="rgba(30,24,16,.42)";x.shadowBlur=46*K;x.shadowOffsetY=26*K;x.fillStyle="#222";x.beginPath();x.arc(cx,cy,R*.95,0,7);x.fill();x.restore();
    x.drawImage(o.dial,cx-R,cy-R,2*R,2*R);
    const mark=(k,r1,r2,w,col)=>{const t=ang(k);x.strokeStyle=col;x.lineWidth=w*g;x.beginPath();x.moveTo(cx+Math.cos(t)*r1*g,cy+Math.sin(t)*r1*g);x.lineTo(cx+Math.cos(t)*r2*g,cy+Math.sin(t)*r2*g);x.stroke()};
    for(let i=1;i<=mo.n;i++)if(i!==day)mark(i/mo.n,137,149,1.5,ink[0]+(i>day?".4)":".86)"));
    const pc=mo.earnedP>0?Math.min(1,mo.upToP/mo.earnedP):mo.upToP>0?1:0;
    if(pc>0){x.strokeStyle=ink[1];x.lineWidth=4.6*g;x.beginPath();x.arc(cx,cy,120.2*g,a0,ang(pc));x.stroke()}
    mark(day/mo.n,118,155,5,ink[2]);
    put(wk.slice(0,3),cx,cy-46,{s:19,col:ink[0]+".9)",al:"center"});
    put(String(day),cx-2,cy+30,{s:88,w:330,col:ink[3],al:"center",sp:-.04});
    put(MONTHS[+d.date.slice(5,7)-1].slice(0,3)+" "+d.date.slice(0,4),cx,cy+66,{s:19,col:ink[0]+".9)",al:"center"});
  }
  put("MoTa",MX,146,{s:32,w:640,sp:-.035});
  put(wk,MX,268,{s:27,col:MUT});
  put(title,MX-3,348,{s:80,w:370,sp:-.036,max:cx-R-MX-24});
  if(o.who)put(o.who,MX,398,{s:22,col:MUT,mine:true,max:cx-R-MX-24});
  // the day in three numbers
  y=560;hair(y);
  const col=(PW-2*MX)/3,loan=d.loansInP-d.loansOutP;
  [["Spent",d.spentP,""],["Earned",d.earnedP,d.earnedP?"+":""],[loan<0?"Loans, money out":loan>0?"Loans, money in":"Loans",loan,loan<0?"−":loan>0?"+":""]].forEach(([l,p,s],i)=>{
    const px=MX+i*col+(i?34:0);if(i){x.fillStyle=HAIR;x.fillRect(MX+i*col,y+34,1.2,106)}
    put(l,px,y+58,{s:23,col:MUT});
    let z=54;const w=()=>(Math.abs(p)/100).toLocaleString("en-IN").length*z*.56+(s?z*.7:z*.35);while(w()>col-50&&z>26)z-=2;
    money(p,px-1,y+122,{s:z,w:350,sign:s})});
  y+=178;hair(y);y+=66;
  const need=h=>{if(y+h>PH-150){page();y=130;put("MoTa",MX,y,{s:24,w:640,sp:-.03});put(title+" "+d.date.slice(0,4),PW-MX,y,{s:21,col:MUT,al:"right"});y+=70}};
  d.sections.forEach(s=>{
    need(170);put(s.title,MX,y,{s:29,w:520,sp:-.012});
    if(s.key==="loans"){if(s.totalP)money(s.totalP,PW-MX,y,{s:25,al:"right",sign:s.totalP<0?"−":"+",col:MUT})}
    else money(s.totalP,PW-MX,y,{s:25,al:"right",sign:s.key==="earned"?"+":"",col:MUT});
    y+=24;
    s.rows.forEach(r=>{const two=r.note||r.apart,h=two?82:62;need(h);hair(y);
      put(s.key==="transfers"&&L?r.title.replace(/ to (?=[^]*$)/," → "):r.title,MX,y+(two?37:40),{s:25,mine:true,max:PW-2*MX-270});
      if(two)put([r.note,r.apart?"kept apart, not in the total":""].filter(Boolean).join(" · "),MX,y+65,{s:20,col:MUT,mine:true,max:PW-2*MX-270});
      money(r.p,PW-MX,y+(two?40:41),{s:25,al:"right",sign:r.dir==="in"?"+":s.key==="loans"?"−":"",col:r.apart?MUT:INK});y+=h});
    y+=62});
  // the month's days, with this one dark
  if(y+250<PH-130){
    y=Math.max(y,PH-400);put(MONTHS[+mo.month.slice(5)-1]+", day by day",MX,y,{s:22,col:MUT});
    const cut=o.bar(mo.days),bw=(PW-2*MX)/mo.n,bt=y+34,bh=118;
    mo.days.forEach((p,i)=>{const b=cut(p),h=Math.max(3,b.h*bh),l=MX+i*bw+bw/2-3.5,on=i+1===day;x.fillStyle=on?INK:p?tint:"#CFCBC2";x.globalAlpha=on||!p?1:.72;bar(l,bt+bh-h,7,h,3);x.globalAlpha=1;
      if(b.cut){x.fillStyle="#FDFCFA";x.fillRect(l-3,bt+15,13,6)}
      if(on||((i===0||i===9||i===19||i===mo.n-1)&&Math.abs(i+1-day)>1))put(String(i+1),l+3.5,bt+bh+34,{s:18,w:on?600:430,col:on?INK:MUT,al:"center"})});
    const aw=money(mo.upToP,PW-MX,y,{s:22,al:"right"});put("Spent up to this day",PW-MX-aw-14,y,{s:22,col:MUT,al:"right"});
  }
  S.foot(o.made);
  return pages;
}
return{SECTIONS,dayData,monthAround,latin,pdfFrom,drawDay,paper,fonts,PW,PH,K,MX,INK,MUT,HAIR};
});
