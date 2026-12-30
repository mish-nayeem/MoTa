/* A photo made small on the phone before it goes anywhere: a JPEG of about 150 KB, 1600 pixels on its longer side at most.
   It is drawn again on a canvas, so nothing the camera wrote into the file (place, phone, time) comes along.
   Loaded only when somebody picks or opens a photo. */
window.MoTaPhoto=(function(){
  "use strict";
  const AIM=150*1024,MAX=250*1000,SIDES=[1600,1280,1024,800],Q=[.8,.7,.6,.5];
  async function read(file){
    if(window.createImageBitmap)try{return await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){}
    const url=URL.createObjectURL(file);
    try{const im=new Image();im.src=url;await im.decode();return im}finally{setTimeout(()=>URL.revokeObjectURL(url),5000)}
  }
  const jpeg=(c,q)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error("photo")),"image/jpeg",q));
  // → {bytes, w, h}; throws when the file isn't a picture this phone can open
  async function shrink(file){
    const im=await read(file),W=im.naturalWidth||im.width,H=im.naturalHeight||im.height;if(!W||!H)throw new Error("photo");
    let best=null;
    for(const side of SIDES){const k=Math.min(1,side/Math.max(W,H)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(W*k));c.height=Math.max(1,Math.round(H*k));
      const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality="high";x.drawImage(im,0,0,c.width,c.height);
      for(const q of Q){const b=await jpeg(c,q);if(!best||b.size<best.b.size)best={b,w:c.width,h:c.height};if(b.size<=AIM)break}
      c.width=c.height=0;if(best.b.size<=AIM)break}
    if(im.close)im.close();if(best.b.size>MAX)throw new Error("big");
    return{bytes:new Uint8Array(await best.b.arrayBuffer()),w:best.w,h:best.h};
  }
  const url=bytes=>URL.createObjectURL(new Blob([bytes],{type:"image/jpeg"}));
  return{shrink,url,AIM,MAX};
})();
