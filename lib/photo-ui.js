/* A photo in a form and on a sheet: the picker with its small picture, and the photo itself, asked for when someone taps it.
   Used by room costs and Office claims; lib/photo.js (which makes a photo small) is loaded on the first pick or look. */
window.MoTaPhotoUI=function(M){
  "use strict";
  if(!document.getElementById("photoCss")){const s=document.createElement("style");s.id="photoCss";s.textContent=`
.pshot{display:block;width:100%;max-height:62vh;object-fit:contain;border-radius:16px;background:var(--paper)}
.pthumb{display:flex;align-items:center;gap:12px}.pthumb img{width:64px;height:64px;object-fit:cover;border-radius:12px}`;document.head.appendChild(s)}
  const code=()=>window.MoTaPhoto?Promise.resolve():M.loadScript("lib/photo.js");
  // the document a photo is kept in: its bytes and its size, and nothing from the camera
  const pack=f=>({w:f.w,h:f.h,jpg:firebase.firestore.Blob.fromUint8Array(f.bytes)}),unpack=s=>{if(!s.exists)throw new Error("gone");const d=s.data();return{bytes:d.jpg.toUint8Array(),w:d.w,h:d.h}};
  async function show(box,get,alt){
    box.innerHTML=`<p class="phelp">Opening the photo…</p>`;
    try{await code();const f=await get();box.innerHTML=`<img class="pshot" alt="${alt||"Photo of this cost"}" src="${window.MoTaPhoto.url(f.bytes)}">`}
    catch(e){box.innerHTML=`<p class="phelp">${e&&e.message==="gone"?"The photo isn't here any more.":"Couldn't open the photo. "+(navigator.onLine===false?"You're offline.":"Try again in a moment.")}</p>`}
  }
  // {html, bind, val}: val() is null, {id} for the photo that was there, or {bytes, w, h} for a new one
  function field({id,must,hint,was}){
    let v=was?was.v:id?{id}:null,wait=null,url=was?was.url:"";
    return{html:`<div class="field"><label id="phL">Photo${must?"":" (if you have one)"}</label><div id="phBox"></div><input type="file" id="phIn" accept="image/*" hidden><div class="hint" id="phHint" aria-live="polite">${hint}</div></div>`,
      bind(sh){const box=sh.querySelector("#phBox"),inp=sh.querySelector("#phIn"),h=sh.querySelector("#phHint");
        const paint=()=>{box.innerHTML=v?`<div class="pthumb">${url?`<img src="${url}" alt="The photo you added">`:""}<button type="button" class="btn ghost sm" data-ph="pick">Change</button>${must?"":`<button type="button" class="btn ghost sm" data-ph="drop">Remove</button>`}${v.id?`<span class="hint">Photo added</span>`:""}</div>`:`<button type="button" class="btn ghost" data-ph="pick">Add a photo</button>`};paint();
        box.addEventListener("click",e=>{const b=e.target.closest("[data-ph]");if(!b)return;if(b.dataset.ph==="pick")inp.click();else{v=null;url="";paint()}});
        inp.onchange=()=>{const f=inp.files[0];inp.value="";if(!f)return;h.classList.remove("bad");h.textContent="Making it small…";
          wait=code().then(()=>window.MoTaPhoto.shrink(f)).then(x=>{v=x;url=window.MoTaPhoto.url(x.bytes);h.textContent=Math.round(x.bytes.length/1024)+" KB, without the place it was taken.";paint()}).catch(()=>{h.classList.add("bad");h.textContent="This photo couldn't be read. Try another one."}).finally(()=>{wait=null})}},
      async val(){if(wait)await wait;return v},was:()=>({v,url})};   // was: the same picture in a form that's drawn again
  }
  return{field,show,pack,unpack};
};
