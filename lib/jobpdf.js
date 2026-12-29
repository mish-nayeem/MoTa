/* A job as a PDF: the advance, what each person spent, every approved cost and its photo, on A4. Drawn on this device with
   the paper and pen of lib/daypdf.js, shown first, then saved or shared. rows() is pure and tested in Node. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./daypdf.js"));else root.MoTaJobPdf=factory(root.MoTaDayPdf)})(this,function(DP){
"use strict";
const{paper,PW,PH,K,MX,INK,MUT,HAIR}=DP,P=n=>Math.round((+n||0)*100),MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const day=(iso,y)=>/^\d{4}-\d\d-\d\d$/.test(iso||"")?+iso.slice(8)+" "+MON[+iso.slice(5,7)-1]+(y?" "+iso.slice(0,4):""):"";
/* what goes on the paper. Costs are numbered, and a photo carries the number of its cost. photos: {cost id: {bytes,w,h}} */
function rows({p,sum,photos,by}){
  let n=0;const costs=p.items.map(it=>({n:++n,id:it.id,title:it.label,note:[it.cat!==it.label?it.cat:"",it.paidBy?"paid by "+it.paidBy:"",day(it.date),it.okBy?"approved by "+by(it.okBy):""].filter(Boolean).join(" · "),p:P(it.amount)}));
  const pays=(p.payments||[]).map(t=>({title:t.from+" → "+t.to,note:day(t.date),p:P(t.amount)}));
  return{costs,pays,people:sum.rows.filter(r=>r.gotP||r.spentP),shots:costs.filter(c=>photos[c.id]).map(c=>Object.assign({n:c.n,title:c.title,p:c.p},photos[c.id])),
    totalP:costs.reduce((s,c)=>s+c.p,0)};
}
async function pictures(shots){
  return(await Promise.all(shots.map(async s=>{const url=URL.createObjectURL(new Blob([s.bytes],{type:"image/jpeg"}));
    try{const im=new Image();im.src=url;await im.decode();return Object.assign({},s,{im})}catch(e){return null}finally{setTimeout(()=>URL.revokeObjectURL(url),5000)}}))).filter(Boolean);
}
function draw(d,o){
  const S=paper(),{pages,put,money,hair,bar}=S,W=PW-2*MX,{p,sum}=o;let x=S.page(),y;
  put("MoTa",MX,146,{s:32,w:640,sp:-.035});put("Job",PW-MX,146,{s:24,col:MUT,al:"right"});
  put(p.name,MX-3,290,{s:74,w:370,sp:-.036,max:W});
  put([day(p.date,true),"boss "+o.boss,p.state==="closed"?"closed":""].filter(Boolean).join(" · "),MX,344,{s:24,col:MUT,max:W});
  y=420;hair(y);const col=W/3,left=sum.leftP;
  [["Advance",sum.advanceP-sum.backP],["Approved costs",sum.spentP],[left<0?"Owed to the team":"Cash left",Math.abs(left)]].forEach(([l,v],i)=>{const px=MX+i*col+(i?34:0);if(i){x.fillStyle=HAIR;x.fillRect(MX+i*col,y+34,1.2,106)}
    put(l,px,y+58,{s:23,col:MUT});let z=54;while((Math.abs(v)/100).toLocaleString("en-IN").length*z*.56+z*.35>col-50&&z>26)z-=2;money(v,px-1,y+122,{s:z,w:350})});
  y+=178;hair(y);y+=66;
  const next=()=>{x=S.page();y=130;put("MoTa",MX,y,{s:24,w:640,sp:-.03});put(p.name,PW-MX,y,{s:21,col:MUT,al:"right",max:W-140});y+=70},need=h=>{if(y+h>PH-150)next()};
  if(sum.waitP){put("Still waiting for approval and not counted:",MX,y-12,{s:21,col:MUT});money(sum.waitP,MX+424,y-12,{s:21,col:MUT});y+=46}
  if(d.people.length){
    need(200);put("Each person",MX,y,{s:29,w:520,sp:-.012});const c=[PW-MX-400,PW-MX-200,PW-MX];["Got","Spent","Left"].forEach((t,i)=>put(t,c[i],y,{s:21,col:MUT,al:"right"}));y+=24;
    d.people.forEach(r=>{need(62);hair(y);put(r.name,MX,y+40,{s:25,max:W-620});money(r.gotP-r.backP,c[0],y+41,{s:25,al:"right"});money(r.spentP,c[1],y+41,{s:25,al:"right"});money(r.leftP,c[2],y+41,{s:25,al:"right",sign:r.leftP<0?"−":""});y+=62});y+=62}
  const list=(title,l,total)=>{if(!l.length)return;need(170);put(title,MX,y,{s:29,w:520,sp:-.012});if(total!=null)money(total,PW-MX,y,{s:25,al:"right",col:MUT});y+=24;
    l.forEach(r=>{need(82);hair(y);const l=r.n?MX+50:MX;if(r.n)put(r.n,MX,y+37,{s:21,col:MUT});put(r.title,l,y+37,{s:25,max:PW-MX-250-l});if(r.note)put(r.note,l,y+65,{s:20,col:MUT,max:PW-MX-230-l});money(r.p,PW-MX,y+40,{s:25,al:"right"});y+=82});y+=62};
  list("Costs",d.costs,d.totalP);list("Advances and payments",d.pays);
  // the photos, two by two, each whole and under the number of its cost
  if(d.shots.length){
    const gap=36,w=(W-gap)/2,h=560;if(y+h+100>PH-150)next();put("Photos",MX,y,{s:29,w:520,sp:-.012});y+=34;
    d.shots.forEach((s,i)=>{if(i%2===0&&y+h+76>PH-150)next();const l=MX+(i%2)*(w+gap),k=Math.min(w/s.im.naturalWidth,h/s.im.naturalHeight),iw=s.im.naturalWidth*k,ih=s.im.naturalHeight*k;
      x.fillStyle="#F1EEE8";bar(l,y,w,h,14);x.save();x.beginPath();if(x.roundRect)x.roundRect(l,y,w,h,14);else x.rect(l,y,w,h);x.clip();x.drawImage(s.im,l+(w-iw)/2,y+(h-ih)/2,iw,ih);x.restore();
      const mw=money(s.p,l+w,y+h+36,{s:21,al:"right",col:INK});put(s.n+". "+s.title,l,y+h+36,{s:21,max:w-mw-20});if(i%2===1||i===d.shots.length-1)y+=h+80})}
  if(o.missing){need(60);put(o.missing+(o.missing===1?" photo":" photos")+" couldn't be opened while this was made.",MX,y+10,{s:21,col:MUT})}
  S.foot(o.made);return pages;
}
// → opens the sheet that shows the pages, once load() has brought {photos, missing}. M: the app's own helpers
function open(o){
  const{p,M}=o,title=p.name+", job";
  M.openPdf(p.name,async()=>{
    Object.assign(o,await o.load());const d=rows(o);d.shots=await pictures(d.shots);
    const words=[p.name,o.boss,...d.costs.map(c=>c.title+c.note),...d.pays.map(c=>c.title),...d.people.map(r=>r.name)].join(" ")+"৳0123456789,. →";
    if(document.fonts)await Promise.all([330,350,370,430,520,640].map(w=>document.fonts.load(w+' 24px "MoTa Taka","Mona Sans","Noto Sans Bengali"',words).catch(()=>{})));
    return M.pdfFile(draw(d,Object.assign({made:M.stamp()},o)),"MoTa, "+title,"MoTa "+(p.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").trim()||"job"));
  });
}
return{rows,open};
});
