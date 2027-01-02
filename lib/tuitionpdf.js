/* The classes of a student as a PDF, to send to the student or the guardian: every date that was taught, in order and on a
   calendar, and the fee for them. Drawn on this device with the paper and pen of lib/daypdf.js, shown first, then saved or
   shared. sheet() is pure and tested in Node. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./daypdf.js"),require("./tuition.js"));else root.MoTaTuitionPdf=factory(root.MoTaDayPdf,root.MoTaTuition)})(this,function(DP,T){
"use strict";
const{paper,PW,PH,MX,INK,MUT}=DP,DAY=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const wday=d=>new Date(d+"T00:00:00Z").getUTCDay(),long=d=>+d.slice(8)+" "+T.MONTH[+d.slice(5,7)-1]+" "+d.slice(0,4);
// what goes on the paper: the classes with their number, day and date, and the months they're in
function sheet(o){
  const l=o.classes.slice().sort(),n=l.length,months=[...new Set(l.map(d=>d.slice(0,7)))];
  return{n,classes:l.map((d,i)=>({n:i+1,d,day:DAY[wday(d)],date:long(d)})),from:l[0],to:l[n-1],span:n>1?long(l[0])+" to "+long(l[n-1]):long(l[0]),
    months:months.map(m=>({m,name:T.MONTH[+m.slice(5,7)-1]+" "+m.slice(0,4),lead:T.WEEK.indexOf(wday(m+"-01")),n:new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).getUTCDate(),on:l.filter(d=>d.slice(0,7)===m).map(d=>+d.slice(8))})),
    classesText:o.per&&(o.count||o.per>=n)?n+" of "+o.per:String(n),state:o.free?"free":!o.full?"open":!o.leftP?"paid":"due"};
}
function draw(d,o){
  const S=paper(),{pages,put,money,hair,bar}=S,W=PW-2*MX;let x=S.page(),y;
  put("MoTa",MX,146,{s:32,w:640,sp:-.035});put("Tuition classes",PW-MX,146,{s:24,col:MUT,al:"right"});
  put(o.name,MX-3,290,{mine:true,s:74,w:370,sp:-.036,max:W});
  put(d.span,MX,344,{s:26,col:MUT,max:W});if(o.who){const w=put("Taught by",MX,384,{s:22,col:MUT});put(o.who,MX+w+10,384,{mine:true,s:22,col:MUT,max:W-w-10})}
  y=440;hair(y);const col=W/3,cells=[["Classes",null],["Fee",o.feeP],[d.state==="paid"?"Received":"Left to pay",d.state==="paid"?o.gotP:o.leftP]];if(d.state==="free")cells.length=1;
  cells.forEach(([l,v],i)=>{const px=MX+i*col+(i?34:0);if(i){x.fillStyle=DP.HAIR;x.fillRect(MX+i*col,y+34,1.2,106)}
    put(l,px,y+58,{s:23,col:MUT});if(v==null)return put(d.classesText,px-1,y+122,{s:54,w:350,sp:-.03});
    let z=54;while((Math.abs(v)/100).toLocaleString("en-IN").length*z*.56+z*.35>col-50&&z>26)z-=2;money(v,px-1,y+122,{s:z,w:i===2&&d.state!=="paid"?520:350})});
  y+=178;hair(y);y+=70;
  const next=()=>{x=S.page();y=130;put("MoTa",MX,y,{s:24,w:640,sp:-.03});put(o.name,PW-MX,y,{mine:true,s:21,col:MUT,al:"right",max:W-140});y+=70},need=h=>{if(y+h>PH-150)next()};
  // the dates, in two columns, read down the left one first
  put("Dates",MX,y,{s:29,w:520,sp:-.012});y+=26;const gap=56,cw=(W-gap)/2,rh=50;let at=0;
  while(at<d.n){if(y+rh>PH-150)next();const fit=Math.floor((PH-150-y)/rh),left=d.n-at,rows=Math.min(fit,Math.ceil(left/2)),part=d.classes.slice(at,at+rows*2);
    part.forEach((c,i)=>{const k=i<rows?0:1,px=MX+k*(cw+gap),py=y+(i-k*rows)*rh;hair(py,px,px+cw);put(c.n,px,py+33,{s:20,col:MUT});put(c.date,px+46,py+34,{s:24});put(c.day,px+cw,py+33,{s:21,col:MUT,al:"right"})});
    y+=rows*rh;at+=part.length}
  y+=58;
  // and on a calendar: three months side by side
  const mg=54,mw=(W-2*mg)/3,cs=mw/7,mh=86+6*cs;
  d.months.forEach((m,i)=>{const k=i%3;if(!k)need(mh);const px=MX+k*(mw+mg);
    put(m.name,px,y+4,{s:23,w:520});T.WEEK.forEach((w,j)=>put(T.DAY[w].slice(0,2),px+(j+.5)*cs,y+40,{s:16,col:MUT,al:"center"}));
    for(let n=1;n<=m.n;n++){const q=m.lead+n-1,cx=px+(q%7+.5)*cs,cy=y+40+(Math.floor(q/7)+.75)*cs,on=m.on.includes(n);if(on){x.fillStyle=INK;bar(cx-cs*.44,cy-cs*.44,cs*.88,cs*.88,cs*.44)}put(n,cx,cy+6.5,{s:18,w:on?560:400,col:on?"#FDFCFA":MUT,al:"center"})}
    if(k===2||i===d.months.length-1)y+=mh+22});
  S.foot(o.made);return pages;
}
async function make(o){
  const d=sheet(o),short=t=>+t.slice(8)+" "+T.MONTH[+t.slice(5,7)-1].slice(0,3);
  await DP.fonts([o.name,o.who,"৳0123456789,. Dates"].join(" "));
  return o.pdfFile(draw(d,o),"MoTa, "+o.name+", "+d.n+" classes",("MoTa "+o.name+" "+d.n+" classes "+short(d.to)).replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").replace(/\s+/g," ").trim());
}
return{sheet,make};
});
