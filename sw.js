/* MoTa's service worker. It does one thing: show the nightly summary (sent by notify/daily-summary.js through
   Firebase Cloud Messaging) and open MoTa when it's tapped. It has no fetch handler, so the app and its files
   always load from the network exactly as before, never from a stale copy. */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{
  let j={};try{j=e.data?e.data.json():{}}catch(x){j={}}
  const d=Object.assign({},j.notification||{},j.data||{});
  e.waitUntil(self.registration.showNotification(d.title||"MoTa",{body:d.body||"Tap to open MoTa.",tag:d.tag||"mota-daily",
    icon:"icons/icon-192.png?v=3",badge:"icons/badge-96.png?v=3",data:{url:d.url||"./"}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const url=new URL((e.notification.data&&e.notification.data.url)||"./",self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(ws=>{
    const w=ws.find(w=>w.url.startsWith(self.registration.scope)&&"focus" in w);
    return w?w.focus():self.clients.openWindow(url);
  }));
});
