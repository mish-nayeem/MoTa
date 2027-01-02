/* MoTa Tuition: the way on a map. How long it takes to a student's home right now, with the traffic, from Google's Routes service.
   Only what's needed for a road goes there: two places, how the user travels, and when. No name, number or money. The key is the
   user's own and stays on the phone (lib/tuition-map-ui.js). Google doesn't let its times be kept, so nothing from here is saved:
   it's shown, and forgotten when the page closes. The screens, the agent and the tests (Node) use it; browser global MoTaTuitionMap */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.MoTaTuitionMap=factory()})(typeof self!=="undefined"?self:this,function(){
"use strict";
const URL_="https://routes.googleapis.com/directions/v2:computeRoutes",MASK="routes.duration,routes.staticDuration,routes.distanceMeters,routes.description";
// how the user goes: Google's word, what the screen says, and the word in a Google Maps link
const MODES=[["DRIVE","Car or CNG","driving"],["TWO_WHEELER","Motorbike","two-wheeler"],["WALK","Walking","walking"]];
const mode=m=>MODES.find(x=>x[0]===m)||MODES[0];
const FRESH=3*60e3;   // a time with the traffic is as good as new this long

/* ---------- a point on the map ---------- */
const r5=n=>Math.round(n*1e5)/1e5,point=(a,b)=>{a=+a;b=+b;return Math.abs(a)<=90&&Math.abs(b)<=180&&(a||b)?{lat:r5(a),lng:r5(b)}:false};
const isPin=p=>!!p&&typeof p.lat==="number"&&typeof p.lng==="number"&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
const pinText=p=>isPin(p)?p.lat+", "+p.lng:"";
/* what's pasted for a home: the two numbers Google Maps shows for a pin, or a long link of it. null: nothing. "short": a share link,
   which only Google can open. false: it can't be read */
function readPin(text){
  let s=String(text||"").replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-0x09E6)).trim();if(!s)return null;
  const two=/^\(?\s*(-?\d{1,2}\.\d+)\s*°?\s*[,\s]\s*(-?\d{1,3}\.\d+)\s*°?\s*\)?$/.exec(s);if(two)return point(two[1],two[2]);
  if(!/(?:^|[\s/.])(?:google\.[a-z.]+|goo\.gl|g\.co)\//i.test(s))return false;
  try{s=decodeURIComponent(s)}catch(e){}
  const N="(-?\\d{1,2}\\.\\d+)[,\\s+]+(-?\\d{1,3}\\.\\d+)";
  for(const r of[/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,new RegExp("[?&](?:q|query|destination|daddr|ll)=(?:loc:)?"+N),new RegExp("/maps/(?:search|place|dir/[^/]*)/"+N),new RegExp("@"+N)]){const m=r.exec(s);if(m)return point(m[1],m[2])}
  return/goo\.gl|g\.co/i.test(s)?"short":false;
}
// where a student lives, as far as it's known: the point, or the name of the area (about: it's somewhere in there)
const where=s=>!s?null:isPin(s.pin)?{pin:s.pin}:s.place?{area:s.place,about:true}:null;
const waypoint=w=>w.pin?{location:{latLng:{latitude:w.pin.lat,longitude:w.pin.lng}}}:{address:w.area};
// the same way in Google Maps: free, without a key, and with its own traffic
const link=(w,m)=>"https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(w.pin?w.pin.lat+","+w.pin.lng:w.area)+"&travelmode="+mode(m)[2];

/* ---------- asking ---------- */
const SAY={key:"Google didn't accept this key. Check that it's copied whole.",denied:"This key isn't allowed to look at roads. Routes API has to be on for it.",quota:"The key's free limit is used up for now. Try again later.",
  noroad:"Google couldn't find that place, or a road to it. Write the area with the city, or add the exact spot.",offline:"Couldn't reach Google Maps. Check your internet connection.",timeout:"Google Maps took too long. Try again.",other:"Google Maps couldn't answer right now. Try again.",
  blocked:"Location is off for MoTa. Allow it in your phone's settings for this site.",nogps:"Your phone couldn't tell where you are. Turn on Location and try again.",nokey:"Add a Google Maps key first."};
class MapError extends Error{constructor(code){super(SAY[code]||SAY.other);this.code=code}}
function body(from,to,o){
  const b={origin:waypoint(from),destination:waypoint(to),travelMode:mode(o.mode)[0],languageCode:"en",regionCode:"BD",units:"METRIC"};
  // on foot there's no traffic to ask about. A time that's already here, or over, is "now"
  if(b.travelMode!=="WALK"){b.routingPreference="TRAFFIC_AWARE_OPTIMAL";if(o.at&&o.at>o.now+60e3)b.departureTime=new Date(o.at).toISOString()}
  return b;
}
const secs=x=>+String(x||"").replace(/s$/,"")||0;
function read(json){
  const r=json&&json.routes&&json.routes[0];if(!r)return null;const s=secs(r.duration),u=secs(r.staticDuration)||s;
  return{min:Math.max(1,Math.ceil(s/60)),usual:Math.max(1,Math.round(u/60)),km:Math.round((+r.distanceMeters||0)/100)/10,via:String(r.description||"").trim().slice(0,60)};
}
function why(status,json){
  const e=json&&json.error||{},t=JSON.stringify(e);
  if(/API_KEY_INVALID|API key not valid|API key expired/i.test(t))return"key";if(status===429||e.status==="RESOURCE_EXHAUSTED")return"quota";
  if(status===401||status===403)return"denied";if(status===400||status===404)return"noroad";return"other";
}
/* env: {fetch, geo, now, key()}. here(): where the phone is. road(from, to, {mode, at}): {min, usual, km, via, at} */
function make(env){
  const now=env.now||Date.now,mem=new Map(),flying=new Map();
  async function road(from,to,o){
    o=Object.assign({now:now()},o);const key=env.key();if(!key)throw new MapError("nokey");
    const b=JSON.stringify(body(from,to,o)),old=mem.get(b);if(old&&now()-old.at<FRESH)return old;if(flying.has(b))return flying.get(b);
    const p=(async()=>{
      const c=new AbortController(),t=setTimeout(()=>c.abort(),15e3);let res,json=null;
      try{res=await env.fetch(URL_,{method:"POST",headers:{"Content-Type":"application/json","X-Goog-Api-Key":key,"X-Goog-FieldMask":MASK},body:b,signal:c.signal,credentials:"omit"});json=await res.json().catch(()=>null)}
      catch(e){throw new MapError(c.signal.aborted?"timeout":"offline")}finally{clearTimeout(t)}
      if(!res.ok)throw new MapError(why(res.status,json));const r=read(json);if(!r)throw new MapError("noroad");
      r.at=now();if(mem.size>200)mem.clear();mem.set(b,r);return r})();
    flying.set(b,p);try{return await p}finally{flying.delete(b)}
  }
  const here=()=>new Promise((ok,no)=>{if(!env.geo)return no(new MapError("nogps"));
    env.geo.getCurrentPosition(p=>ok({pin:{lat:r5(p.coords.latitude),lng:r5(p.coords.longitude)},near:Math.round(p.coords.accuracy||0)}),e=>no(new MapError(e&&e.code===1?"blocked":"nogps")),{enableHighAccuracy:true,timeout:15e3,maximumAge:5e3})});
  return{road,here};
}

/* ---------- what it means for a class ---------- */
/* r: a road. start: the minute the class starts at, or null. nowM: the minute it is now. Leaving now, when they'd be there, and the
   last minute to leave; late: how many minutes after the start */
function forClass(r,start,nowM){
  const there=nowM+r.min;if(start==null)return{there,leave:null,late:0};
  return{there,leave:start-r.min,late:Math.max(0,there-start)};
}
// two points, in metres as the crow flies. Nearer than AT is being there: a phone isn't surer than that
const AT=150,rad=x=>x*Math.PI/180,apart=(a,b)=>{const u=Math.sin(rad(b.lat-a.lat)/2),v=Math.sin(rad(b.lng-a.lng)/2);return Math.round(12742e3*Math.asin(Math.sqrt(u*u+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*v*v)))};
// more than usual: worth saying
const heavy=r=>r.min-r.usual>=Math.max(4,r.usual*.2);
return{MODES,mode,SAY,MapError,FRESH,isPin,pinText,readPin,where,link,body,read,why,make,forClass,heavy,apart,AT};
});
