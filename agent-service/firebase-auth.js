// Verifies Firebase Auth ID tokens without extra packages (RS256 against Google's published certs).
"use strict";
const crypto=require("crypto");

const CERTS_URL="https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const b64json=s=>JSON.parse(Buffer.from(s,"base64url").toString("utf8"));

function createVerifier({projectId,emulator=false,fetchCerts}){
  if(!projectId)throw new Error("FIREBASE_PROJECT_ID is required");
  let cache={keys:null,until:0};
  const loadCerts=fetchCerts||(async()=>{
    const r=await fetch(CERTS_URL);
    if(!r.ok)throw new Error("could not fetch Firebase certs: HTTP "+r.status);
    const m=/max-age=(\d+)/.exec(r.headers.get("cache-control")||"");
    return{keys:await r.json(),maxAge:m?+m[1]:3600};
  });
  async function keyFor(kid){
    if(!cache.keys||Date.now()>cache.until||!(kid in cache.keys)){
      const{keys,maxAge}=await loadCerts();
      cache={keys,until:Date.now()+(maxAge||3600)*1000};
    }
    return cache.keys[kid];
  }
  // returns {uid,email,emailVerified} or throws
  return async function verify(token){
    if(typeof token!=="string"||token.length>4096)throw new Error("missing token");
    const parts=token.split(".");
    if(parts.length!==3)throw new Error("malformed token");
    let header,payload;
    try{header=b64json(parts[0]);payload=b64json(parts[1])}catch(e){throw new Error("malformed token")}
    // the Auth emulator issues unsigned tokens; accept them only when the emulator is explicitly configured
    if(!(emulator&&header.alg==="none")){
      if(header.alg!=="RS256"||!header.kid)throw new Error("bad token algorithm");
      const key=await keyFor(header.kid);
      if(!key)throw new Error("unknown signing key");
      const ok=crypto.createVerify("RSA-SHA256").update(parts[0]+"."+parts[1]).verify(key,Buffer.from(parts[2],"base64url"));
      if(!ok)throw new Error("bad signature");
    }
    const now=Math.floor(Date.now()/1000);
    if(payload.aud!==projectId)throw new Error("token is for another project");
    if(payload.iss!=="https://securetoken.google.com/"+projectId)throw new Error("bad issuer");
    if(typeof payload.exp!=="number"||payload.exp<=now)throw new Error("token expired");
    if(typeof payload.iat!=="number"||payload.iat>now+300)throw new Error("token issued in the future");
    if(typeof payload.sub!=="string"||!payload.sub||payload.sub.length>128)throw new Error("bad subject");
    return{uid:payload.sub,email:payload.email||null,emailVerified:payload.email_verified===true};
  };
}
module.exports={createVerifier};
