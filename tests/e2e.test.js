// End-to-end: real page in Chromium + Firebase Auth/Firestore emulators + the real agent service + a scripted fake Ollama.
// Run with: npm run test:firebase  (needs Playwright's Chromium)
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const http=require("http");
const fs=require("fs");
const path=require("path");
const{chromium}=require("playwright");
const{createServer}=require("../agent-service/server.js");
const{FIELDS}=require("../agent/core.js");

const ROOT=path.join(__dirname,"..");
const PID="money-ledger-fdda7";
const blank=o=>Object.assign(Object.fromEntries(Object.keys(FIELDS).map(k=>[k,null])),o);
// what the "model" answers, by the user's latest message
const SCRIPT={
  "aj lunch e 250 taka khoroch":blank({action:"add_expense",amount:250,date:"today",description:"Lunch",expense_kind:"micro"}),
  "rickshaw e khoroch holo":blank({action:"add_expense",description:"Rickshaw",expense_kind:"micro"}),
  "60":blank({action:"add_expense",amount:60}),
  "ei mashe koto khoroch holo?":blank({action:"query",query_kind:"summary",period:"this_month"}),
  "Got salary 45000 today":blank({action:"add_earning",amount:45000,date:"today",description:"Salary"}),
  "bKash theke bank e 5000 pathalam":blank({action:"add_transfer",amount:5000,account:"bKash",to_account:"bank"}),
  "bKash theke 500 cash e dilam aj":blank({action:"add_transfer",amount:500,date:"today",account:"bKash",to_account:"cash"}),
  "Cash e ekhon 2000 ache":blank({action:"set_balance",account:"Cash",amount:2000}),
  "cash er transfer ta delete koro":blank({action:"delete_entry",target_type:"transfer",target_text:"cash"}),
  "bKash e koto ache?":blank({action:"query",query_kind:"balances",account:"bKash"}),
  "aj 900 taka pelam":blank({action:"add_earning",amount:900,date:"today"}),
  "aj kichu taka khoroch holo":blank({action:"add_expense",amount:777,date:"today",expense_kind:"micro"}),
  // the app turns Bangla digits into 0-9 before the text goes to the model
  "আজকে দুপুরের খাবারে 250 টাকা খরচ হলো":blank({action:"add_expense",amount:250,date:"today",description:"Lunch",expense_kind:"micro"}),
  "spent 120 on tea today":blank({action:"add_expense",amount:120,date:"today",description:"Tea",expense_kind:"micro"})
};
let ollamaUp=true;
// stand-in for Google's Firebase AI Logic endpoint; the real Firebase 13.4.0 SDK runs in the page
let gemini={mode:"ok",last:null,calls:0,overload:0,guide:[]};
const GUIDE={};
/* Agent mode: what the stand-in model does for a message, turn by turn. An array asks for tools, a function gets every result so far
   and answers; quotaAfter makes Google's limit run out in the middle */
const LOOP={};
function loopReply(route,body){
  let i=body.contents.length-1;while(!(body.contents[i].role==="user"&&body.contents[i].parts[0].text&&!body.contents[i].parts[0].text.startsWith("(MoTa)")))i--;
  const steps=LOOP[body.contents[i].parts[0].text]||["I don't know."],step=steps[Math.min((body.contents.length-1-i)/2,steps.length-1)];
  if(step==="quota")return route.fulfill({status:429,contentType:"application/json",body:JSON.stringify({error:{code:429,status:"RESOURCE_EXHAUSTED",message:"Quota exceeded"}})});
  const got=body.contents.flatMap(c=>c.parts).filter(p=>p.functionResponse).map(p=>typeof p.functionResponse.response.result==="string"?p.functionResponse.response.result:JSON.stringify(p.functionResponse.response.result)).join("\n");
  const parts=Array.isArray(step)?step.map(([name,args])=>({functionCall:{name,args},thoughtSignature:"sig-"+name})):[{text:typeof step==="function"?step(got):step}];
  return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({candidates:[{content:{role:"model",parts},finishReason:"STOP",index:0}]})});
}
async function geminiRoute(route){
  const req=route.request(),body=JSON.parse(req.postData()||"{}");
  gemini.last={url:req.url(),body,headers:req.headers()};gemini.calls++;
  // Google's servers full for a moment, the way the live site saw it
  if(gemini.overload>0){gemini.overload--;return route.fulfill({status:429,contentType:"application/json",body:JSON.stringify({error:{code:429,status:"RESOURCE_EXHAUSTED",
    message:"Gemini Developer API is overloaded. Please try again later.",details:[{"@type":"type.googleapis.com/google.rpc.ErrorInfo",reason:"GEMINI_DEVELOPER_OVERLOADED"}]}})})}
  if(gemini.mode==="disabled")return route.fulfill({status:403,contentType:"application/json",body:JSON.stringify({error:{code:403,status:"PERMISSION_DENIED",
    message:"Firebase AI Logic API has not been used in project 363185956594 before or it is disabled.",details:[{"@type":"type.googleapis.com/google.rpc.ErrorInfo",reason:"SERVICE_DISABLED"}]}})});
  if(gemini.mode==="quota")return route.fulfill({status:429,contentType:"application/json",body:JSON.stringify({error:{code:429,status:"RESOURCE_EXHAUSTED",message:"Quota exceeded"}})});
  // a question about the app itself: agent/guide.js
  if(JSON.stringify(body.systemInstruction||"").includes("THE GUIDE")){gemini.guide.push(body);const q=body.contents.at(-1).parts[0].text;
    return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({candidates:[{content:{role:"model",parts:[{text:JSON.stringify(GUIDE[q]||{answer:"",open:null})}]},finishReason:"STOP",index:0}]})})}
  if(body.tools)return loopReply(route,body);
  const last=body.contents.filter(c=>c.role==="user").at(-1).parts[0].text;
  const reply=SCRIPT[last]||blank({action:"unsupported",unsupported_kind:"other"});
  route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({candidates:[{content:{role:"model",parts:[{text:JSON.stringify(reply)}]},finishReason:"STOP",index:0}]})});
}
const ollama=http.createServer((req,res)=>{
  let b="";req.on("data",c=>b+=c);req.on("end",()=>{
    if(!ollamaUp){req.socket.destroy();return}
    if(req.url==="/api/tags"){res.writeHead(200);return res.end(JSON.stringify({models:[{name:"qwen2.5:3b"}]}))}
    const msgs=JSON.parse(b).messages,last=msgs[msgs.length-1].content;
    const reply=SCRIPT[last]||blank({action:"unsupported",unsupported_kind:"other"});
    res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({message:{content:JSON.stringify(reply)}}));
  });
});
const TYPES={".html":"text/html",".js":"text/javascript",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".webmanifest":"application/manifest+json"};
const web=http.createServer((req,res)=>{
  const p=new URL(req.url,"http://x").pathname,f=path.join(ROOT,p==="/"?"index.html":p);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)){res.writeHead(404);return res.end()}
  res.writeHead(200,{"Content-Type":TYPES[path.extname(f)]||"text/plain"});fs.createReadStream(f).pipe(res);
});

let browser,page,agent,origin,recaptchaHits=0;
// stand-in for Google's reCAPTCHA (Fraud Defense) script, with the calls App Check makes
const FAKE_RECAPTCHA="window.grecaptcha={enterprise:{ready(cb){setTimeout(cb,0)},render(el,o){window.__rc=o;return 7},execute(id,o){window.__rcExec={id,action:o.action};window.__rc.callback('fake-recaptcha-token');return Promise.resolve('fake-recaptcha-token')}}};";
async function routeGoogle(p){
  // the Firebase SDK files come from node_modules instead of gstatic (no internet in CI)
  await p.route("https://www.gstatic.com/firebasejs/**",r=>{
    const u=r.request().url(),dir=u.includes("/13.4.0/")?"node_modules/firebase-ai-sdk":"node_modules/firebase";
    r.fulfill({contentType:"text/javascript",body:fs.readFileSync(path.join(ROOT,dir,u.split("/").pop()))});
  });
  await p.route("https://firebasevertexai.googleapis.com/**",geminiRoute);
  await p.route("https://fonts.googleapis.com/**",r=>r.fulfill({contentType:"text/css",body:""}));
}
async function signIn(p,sub){
  await p.waitForFunction(()=>window.firebase&&firebase.apps.length);
  await p.evaluate(sub=>firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({sub,email:sub+"@example.com",email_verified:true}))),sub);
  await p.waitForSelector("#me.in",{state:"attached"});   // the round button shows who's in; signing out is on the More page behind it
}
// The dock has Home, Money, Loan and Agent (Project when the agent is off); the round button at the top opens More.
// On the agent page the writing line is where the dock was, with a way Home; reading down draws the dock in.
async function tab(p,k){
  if(k==="more"){await p.waitForSelector("#me:visible,#moreQ:visible");if(await p.locator("#me").isVisible())await p.click("#me");return p.waitForSelector("#mwho~.mgrp")}
  if(await p.evaluate(()=>document.body.classList.contains("ag-on"))){if(k==="agent"){await p.click("#agHome")}else{await p.click("#agHome");if(k==="home")return}}
  // the bar at the bottom can fold just before the tap (the page is still scrolling): open it and tap again
  for(let i=0;;i++){
    if(await p.locator("nav.sm").count())await p.click("#dkLbl");
    try{return await p.click(`#tabs button[data-tab=${k}]`,{timeout:i<3?2500:30000})}catch(e){if(i===3)throw e}
  }
}
// Earning and Expense are one tab (Money) with a switch at the top; Project is in More while the agent has its tab
async function goTab(p,k){
  // the title's letters spring in as separate spans, so read its text rather than match it
  const title=t=>p.waitForFunction(t=>(document.querySelector("#view h1")||{}).textContent===t,t);
  if(k==="earning"||k==="expense"){
    const want=k==="earning"?"Earning":"Expense";
    await tab(p,"money");
    if(await p.evaluate(()=>(document.querySelector("#view h1")||{}).textContent)!==want)await p.click(`#view [data-mt=${k}]`);
    return title(want);
  }
  if(k==="project"&&!await p.locator("#tabs button[data-tab=project]").count()){await tab(p,"more");await p.click("[data-more='tab:project']");return title("Projects")}
  await tab(p,k);
}
// + in the dock: four kinds of entry, and a line to say it in your own words
async function add(p,k){
  if(await p.locator("nav.sm").count())await p.click("#dkLbl");
  await p.click("#fab");await p.waitForSelector(".addp,#frm");   // on Projects, Accounts and the like it goes straight to their form
  if(await p.locator(".addp").count())await p.click(`.addp [data-pick=${k}]`);
}
// a loan paid back in full opens its coin; Done closes it
async function coinDone(p,name){await p.waitForSelector(`.mom[aria-label='${name} paid it all back']`);await p.click("[data-coindone]");await p.waitForSelector(".mom",{state:"detached"})}
// an entry in a list opens where it is; Edit is under it
const entry=(p,text)=>p.locator(`.ent:has(.eline:has-text('${text}'))`).first();
async function editEntry(p,row){if(typeof row==="string")row=entry(p,row);if(await row.locator(".eline").getAttribute("aria-expanded")!=="true")await row.locator(".eline").click();await row.locator("[data-edit]").click();await p.waitForSelector("#frm")}
const signOut=async p=>{await tab(p,"more");await p.click("#acct:has-text('Sign out')")};
// a row of More and what it says at its right
const settings=async p=>{await tab(p,"more");await p.click("[data-more='tab:settings']");await p.waitForSelector(".mgrp:has-text('Choose features')")};
const rowPage=(p,k)=>["feat:","notify:","agset:","lock:","bk:","theme:","glow:","light:"].includes(k)?settings(p):tab(p,"more");
const moreVal=async(p,k)=>{await rowPage(p,k);return p.locator(`[data-more='${k}'] .v`).innerText()};
const openMore=async(p,k)=>{await rowPage(p,k);await p.click(`[data-more='${k}']`)};
// the admin: a document with their address, which only the console (here: the emulator's owner) can make. The app asks for it when it opens
const makeAdmin=async sub=>{const r=await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/admins/${sub}@example.com`,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:JSON.stringify({fields:{note:{stringValue:"owner"}}})});assert.equal(r.status,200)};
const appSettings=async d=>{const v=x=>typeof x==="boolean"?{booleanValue:x}:typeof x==="string"?{stringValue:x}:{mapValue:{fields:Object.fromEntries(Object.entries(x).map(([k,y])=>[k,v(y)]))}};
  const r=await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/app/settings`,{method:d?"PATCH":"DELETE",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:d?JSON.stringify(v(d).mapValue):undefined});assert.equal(r.status,200)};
const moreRows=(p,h)=>p.locator(`.mgrp:has(h2:text-is('${h}')) .mt:visible > span:not(.v)`).allInnerTexts();
const moreHeads=p=>p.locator(".mgrp:visible h2").allInnerTexts();
// every page: a list call can stop early and hand back a nextPageToken
async function firestoreDocs(uid){
  const out=[];let tok="";
  do{const q=new URLSearchParams({pageSize:"300"});if(tok)q.set("pageToken",tok);
    const r=await(await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/users/${uid}/entries?${q}`,{headers:{Authorization:"Bearer owner"}})).json();
    out.push(...(r.documents||[]));tok=r.nextPageToken||""}while(tok);
  return out.map(d=>({id:d.name.split("/").pop(),f:d.fields}));
}
const lastAgentMsg=()=>page.locator(".msg.agent").last().innerText();

test.before(async()=>{
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}/databases/(default)/documents`,{method:"DELETE"});
  await new Promise(r=>ollama.listen(0,"127.0.0.1",r));
  await new Promise(r=>web.listen(0,"127.0.0.1",r));
  origin="http://localhost:"+web.address().port;
  agent=createServer({host:"127.0.0.1",port:0,ollamaUrl:"http://127.0.0.1:"+ollama.address().port,model:"qwen2.5:3b",projectId:PID,
    origins:[origin],extraHosts:[],emulator:true,timeoutMs:5000,sessionDays:1,ratePerMin:100,pairPerMin:100},{log:()=>{}});
  await new Promise(r=>agent.server.listen(0,"127.0.0.1",r));
  browser=await chromium.launch();
  page=await browser.newPage({viewport:{width:390,height:844}}); // phone size: MoTa is mostly used on mobile
  page.on("pageerror",e=>{throw e});
  await routeGoogle(page);
  await page.route("https://www.google.com/recaptcha/**",r=>{recaptchaHits++;r.abort()});
  // the engine of the agent is the admin's to choose, and these tests use the local one
  await makeAdmin("alice");
  await page.goto(origin+"/?emulators");
  await signIn(page,"alice");
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith("mota-admin-")));
});
test.after(async()=>{await browser?.close();agent?.server.close();ollama.close();web.close()});

test("connect: Gemini is the default; pairing code links this browser to the local Ollama agent",async()=>{
  await tab(page,"agent");
  await page.waitForSelector("#agStatus:has-text('Ready · Gemini gemini-3.5-flash-lite')");
  await page.click("#agConnect");
  await page.selectOption("#f-engine","ollama");
  await page.fill("#f-url","http://127.0.0.1:"+agent.server.address().port);
  await page.fill("#f-code",agent.pairingCode);
  await page.click("#frm button[type=submit]");
  await page.waitForSelector("#agStatus:has-text('Ready')");
});
test("expense: chat → preview → confirm → saved in Firestore and shown on Home",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await page.fill("#agInput","aj lunch e 250 taka khoroch");await page.click("#agSendBtn");
  await page.waitForSelector(".preview");
  const prev=await page.locator(".preview").innerText();
  assert.match(prev,/Micro expense/);assert.match(prev,/৳250/);assert.match(prev,/Lunch/);
  assert.equal((await firestoreDocs(uid)).length,0,"nothing is saved before confirming");
  await page.click("#agOk");
  await page.waitForFunction(()=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.startsWith("Saved ✓")));
  const docs=await firestoreDocs(uid);
  assert.equal(docs.length,1);
  assert.equal(docs[0].f.type.stringValue,"micro");assert.equal(Number(docs[0].f.amount.integerValue??docs[0].f.amount.doubleValue),250);
  assert.equal(docs[0].f.source.stringValue,"ai_agent");assert.equal(docs[0].f.createdBy.stringValue,uid);assert.equal(docs[0].f.operationId.stringValue,docs[0].id);
  await tab(page,"home");
  assert.match(await page.locator(".hpair").innerText(),/Spent so far\s*৳250/);
  await tab(page,"agent");
});
test("clarification: missing amount and date are asked for, then edit and cancel write nothing",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await page.fill("#agInput","rickshaw e khoroch holo");await page.click("#agSendBtn");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type")?.textContent.includes("How much"));
  await page.fill("#agInput","60");await page.click("#agSendBtn");
  await page.waitForSelector(".chip[data-choice]");
  assert.match(await lastAgentMsg(),/Which date/);
  await page.click(".chip[data-choice]:has-text('Today')");
  await page.waitForSelector(".preview");
  assert.match(await page.locator(".preview").innerText(),/৳60[\s\S]*Rickshaw/);
  await page.click("#agEditBtn");
  await page.fill("#f-amount","40+30");
  await page.click("#frm button[type=submit]");
  await page.waitForFunction(()=>document.querySelector(".preview")?.innerText.includes("৳70"));
  assert.match(await page.locator(".preview").innerText(),/40\+30/);
  await page.click("#agNo");
  await page.waitForFunction(()=>!document.querySelector(".preview"));
  assert.match(await lastAgentMsg(),/Nothing was saved/);
  assert.equal((await firestoreDocs(uid)).length,1);
});
test("guard: an amount the user never wrote is not accepted from the model",async()=>{
  await page.fill("#agInput","aj kichu taka khoroch holo");await page.click("#agSendBtn");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type")?.textContent.includes("How much"));
  assert.equal(await page.locator(".preview").count(),0);
  await page.fill("#agInput","cancel");await page.click("#agSendBtn"); // fake model: unsupported → draft dropped
  await page.waitForFunction(()=>!document.querySelector(".chip[data-choice]"));
});
test("query: totals come from the ledger with the calculation basis",async()=>{
  await page.fill("#agInput","ei mashe koto khoroch holo?");await page.click("#agSendBtn");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type .basis"));
  const t=await lastAgentMsg();
  assert.match(t,/Spent ৳250 \(micro ৳250, macro ৳0\)/);assert.match(t,/Cash-flow totals by entry date/);
});
test("transfer without accounts yet: explained, nothing saved",async()=>{
  await page.fill("#agInput","bKash theke bank e 5000 pathalam");await page.click("#agSendBtn");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type")?.textContent.includes("between two of your accounts"));
  assert.equal(await page.locator(".preview").count(),0);
});
test("double click on Confirm saves once",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await page.fill("#agInput","Got salary 45000 today");await page.click("#agSendBtn");
  await page.waitForSelector("#agOk");
  await page.evaluate(()=>{const b=document.querySelector("#agOk");b.click();b.click()});
  await page.waitForFunction(()=>[...document.querySelectorAll(".msg.agent")].filter(m=>m.textContent.startsWith("Saved ✓")).length===2);
  const earnings=(await firestoreDocs(uid)).filter(d=>d.f.type.stringValue==="earning");
  assert.equal(earnings.length,1);
});
test("Ollama offline: clear error, message kept, Retry works once it's back",async()=>{
  ollamaUp=false;
  await page.fill("#agInput","aj 900 taka pelam");await page.click("#agSendBtn");
  await page.waitForSelector("#agRetry");
  assert.match(await lastAgentMsg(),/Ollama isn't running|Can't reach/);
  assert.match(await page.locator(".msg.agent.err").last().getAttribute("data-text"),/Ollama isn't running|Can't reach/,"the error bubble keeps its text and shakes");
  assert.match(await page.locator(".msg.user").last().innerText(),/aj 900 taka pelam/);
  assert.match(await page.locator("#agStatus").innerText(),/Ollama isn't running/);
  ollamaUp=true;
  await page.click("#agRetry");
  await page.waitForSelector(".preview");
  assert.match(await page.locator(".preview").innerText(),/৳900/);
  await page.click("#agNo");
});
test("gemini: real SDK request → preview → confirm saves",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const before=(await firestoreDocs(uid)).length;
  await page.click("#agConnect");
  await page.selectOption("#f-engine","gemini");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector("#agStatus:has-text('Gemini')");
  await page.fill("#agInput","aj 900 taka pelam");await page.click("#agSendBtn");
  await page.waitForSelector("#agOk");
  assert.match(gemini.last.url,/\/projects\/money-ledger-fdda7\/models\/gemini-3\.5-flash-lite:generateContent/);
  assert.equal(gemini.last.body.generationConfig.responseMimeType,"application/json");
  assert.equal(gemini.last.body.generationConfig.temperature,0);
  assert.ok(gemini.last.body.generationConfig.responseJsonSchema);
  assert.match(JSON.stringify(gemini.last.body.systemInstruction),/MoTa/);
  // no ledger data goes to Gemini: no saved entry ids, no user id
  assert.doesNotMatch(JSON.stringify(gemini.last.body),/ag_[0-9a-f]{24}/);
  assert.ok(!JSON.stringify(gemini.last.body).includes(uid));
  // App Check is for the live site only: no reCAPTCHA and no token here
  assert.equal(recaptchaHits,0);assert.equal(gemini.last.headers["x-firebase-appcheck"],undefined);
  await page.click("#agOk");
  await page.waitForFunction(n=>[...document.querySelectorAll(".msg.agent")].filter(m=>m.textContent.startsWith("Saved ✓")).length===n,3);
  let n=0;for(let i=0;i<50&&n<=before;i++){n=(await firestoreDocs(uid)).length;if(n<=before)await page.waitForTimeout(100)}
  assert.equal(n,before+1);
});
test("gemini: not turned on or out of quota shows a clear status and keeps the message",async()=>{
  gemini.mode="disabled";
  await page.fill("#agInput","Got salary 45000 today");await page.click("#agSendBtn");
  await page.waitForSelector("#agRetry");
  assert.match(await lastAgentMsg(),/Gemini isn't turned on/);
  assert.match(await lastAgentMsg(),/Details: 403 SERVICE_DISABLED/);
  assert.match(await page.locator("#agStatus").innerText(),/isn't turned on yet/);
  gemini.mode="quota";
  await page.click("#agRetry");
  await page.waitForFunction(()=>document.querySelector("#agStatus").innerText.includes("limit"));
  gemini.mode="ok";
  await page.click("#agRetry");
  await page.waitForSelector(".preview");
  await page.click("#agNo");
});
test("voice: the mic keeps listening through pauses and nothing is sent until Send; Bangla or English",async()=>{
  // a stand-in for the browser's speech recognition: each listening session says the next queued words;
  // __sr.pause() is the browser stopping on its own after a pause
  await page.evaluate(()=>{window.__sr={n:0,said:[],pause(){const r=this.cur;setTimeout(()=>r.onend&&r.onend(),10)}};
    window.SpeechRecognition=class{
      start(){const s=window.__sr;s.n++;s.lang=this.lang;s.cont=this.continuous;s.cur=this;const t=s.said.shift();
        if(t)setTimeout(()=>this.onresult&&this.onresult({results:t.map(x=>Object.assign([{transcript:x}],{isFinal:true}))}),30)}
      stop(){setTimeout(()=>this.onend&&this.onend(),10)}abort(){setTimeout(()=>this.onend&&this.onend(),10)}}});
  await tab(page,"home");await tab(page,"agent");
  await page.waitForSelector("#agMic");
  assert.equal(await page.textContent("#agLang"),"বাং");
  const sent=()=>page.locator(".msg.user").count(),before=await sent();
  // some phones repeat the earlier words in each new piece: they are not doubled
  await page.evaluate(()=>{window.__sr.said=[["আজকে দুপুরের খাবারে","আজকে দুপুরের খাবারে ২৫০ টাকা"],["খরচ হলো"]]});
  await page.click("#agMic");
  await page.waitForFunction(()=>document.querySelector("#agInput").value==="আজকে দুপুরের খাবারে ২৫০ টাকা");
  assert.equal(await page.evaluate(()=>[window.__sr.lang,window.__sr.cont]).then(String),"bn-BD,true");
  // a pause: the browser stops, the app listens again and nothing is sent
  await page.evaluate(()=>window.__sr.pause());
  await page.waitForFunction(()=>window.__sr.n===2&&document.querySelector("#agInput").value==="আজকে দুপুরের খাবারে ২৫০ টাকা খরচ হলো");
  await page.waitForTimeout(150);
  assert.equal(await sent(),before);
  assert.ok(await page.locator("#agMic.rec").count(),"still listening after the pause");
  await page.click("#agSendBtn");
  await page.waitForSelector(".preview");
  assert.equal(await page.locator(".msg.user").last().innerText(),"আজকে দুপুরের খাবারে ২৫০ টাকা খরচ হলো");
  assert.equal(await page.locator("#agMic.rec").count(),0);
  assert.equal(await page.inputValue("#agInput"),"");
  assert.match(await page.locator(".preview").innerText(),/৳250/);
  await page.click("#agNo");
  // English; tapping the mic stops listening and leaves the words in the box to fix, still not sent
  await page.click("#agLang");assert.equal(await page.textContent("#agLang"),"EN");
  const mid=await sent();
  await page.evaluate(()=>{window.__sr.said=[["spent 120 on tea"]]});
  await page.click("#agMic");
  await page.waitForFunction(()=>document.querySelector("#agInput").value==="spent 120 on tea");
  assert.equal(await page.evaluate(()=>window.__sr.lang),"en-US");
  await page.click("#agMic");
  await page.waitForSelector("#agMic:not(.rec)");
  await page.waitForTimeout(150);
  assert.equal(await sent(),mid);
  await page.focus("#agInput");await page.keyboard.type(" today");
  assert.equal(await page.inputValue("#agInput"),"spent 120 on tea today");
  // typing while it listens stops it, and the typed words stay
  await page.evaluate(()=>{window.__sr.said=[["and 40 rickshaw"]]});
  await page.click("#agMic");
  await page.waitForFunction(()=>document.querySelector("#agInput").value==="spent 120 on tea today and 40 rickshaw");
  await page.focus("#agInput");await page.keyboard.press("Backspace");
  assert.equal(await page.locator("#agMic.rec").count(),0);
  assert.equal(await page.inputValue("#agInput"),"spent 120 on tea today and 40 ricksha");
  await page.fill("#agInput","spent 120 on tea today");
  await page.keyboard.press("Control+Enter");   // on a keyboard, Ctrl+Enter sends; Enter alone starts a new line
  await page.waitForFunction(()=>document.querySelector(".preview")&&document.querySelector(".preview").innerText.includes("৳120"));
  assert.equal(await page.locator(".msg.user").last().innerText(),"spent 120 on tea today");
  await page.click("#agNo");
  await page.click("#agLang");   // back to Bangla for whoever comes next
});
test("gemini + App Check: a reCAPTCHA token is exchanged and sent with the request; a blocked reCAPTCHA gives a clear message",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  const p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  const ac={recaptcha:"block",exchange:null,script:null};
  await routeGoogle(p);
  await p.route("https://www.google.com/recaptcha/**",r=>{
    ac.script=r.request().url();
    return ac.recaptcha==="block"?r.abort():r.fulfill({contentType:"text/javascript",body:FAKE_RECAPTCHA});
  });
  await p.route("https://content-firebaseappcheck.googleapis.com/**",r=>{
    ac.exchange={url:r.request().url(),body:JSON.parse(r.request().postData())};
    r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({token:"appcheck-test-token",ttl:"3600s"})});
  });
  await p.goto(origin+"/?emulators&appcheck");
  await signIn(p,"carol");
  await tab(p,"agent");
  await p.fill("#agInput","Got salary 45000 today");await p.click("#agSendBtn");
  await p.waitForSelector("#agRetry");
  assert.match(await p.locator(".msg.agent").last().innerText(),/security check \(reCAPTCHA\)/);
  ac.recaptcha="ok";gemini.last=null;
  await p.click("#agRetry");
  await p.waitForSelector(".preview");
  assert.equal(gemini.last.headers["x-firebase-appcheck"],"appcheck-test-token");
  assert.match(ac.exchange.url,/\/projects\/money-ledger-fdda7\/apps\/1:363185956594:web:51875d1fb5287c8e26926b:exchangeRecaptchaEnterpriseToken/);
  assert.equal(ac.exchange.body.recaptcha_enterprise_token,"fake-recaptcha-token");
  assert.equal(ac.script,"https://www.google.com/recaptcha/enterprise.js?render=explicit");
  assert.equal(await p.evaluate(()=>window.__rc.sitekey),"6LdzmUYuAAAAAL-UpbCgSjmOAAZDcT_2TVLjevP2");
  assert.equal(await p.evaluate(()=>window.__rc.size),"invisible");
  assert.equal(await p.evaluate(()=>window.__rcExec.action),"fire_app_check");
  await p.click("#agNo");
  await p.click("#agConnect");
  assert.match(await p.locator("#gemBox").innerText(),/protected by reCAPTCHA/);
  await ctx.close();
});
test("existing forms still work alongside the agent",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await goTab(page,"earning");
  await add(page,"earning");
  await page.fill("#f-amount","1000+500");await page.fill("#f-desc","Freelance");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector(".item:has-text('Freelance')");
  let e;for(let i=0;i<50&&!e;i++){e=(await firestoreDocs(uid)).find(d=>d.f.desc&&d.f.desc.stringValue==="Freelance");if(!e)await page.waitForTimeout(100)}
  assert.equal(Number(e.f.amount.integerValue??e.f.amount.doubleValue),1500);assert.equal(e.f.source,undefined);
});
test("offline: Save closes the form, says it syncs later, and the entry reaches the account when internet is back",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();await routeGoogle(p);
  await p.goto(origin+"/?emulators");await signIn(p,"offie");await p.waitForSelector("#view .hero");await p.waitForTimeout(500);
  await ctx.setOffline(true);
  await add(p,"expense");await p.waitForSelector("#frm #f-expr");await p.fill("#f-desc","Tea on the ferry");await p.fill("#f-expr","20");
  await p.click("#frm button[type=submit]");
  await p.waitForSelector("#frm",{state:"detached",timeout:3000});
  assert.match(await p.locator(".toast").innerText(),/^Added\. It syncs when you're online$/);
  await goTab(p,"expense");await p.waitForSelector(".ent:has-text('Tea on the ferry')");
  assert.equal((await firestoreDocs(await p.evaluate(()=>firebase.auth().currentUser.uid))).length,0,"not on the server yet");
  // deleting without internet doesn't wait either
  await editEntry(p,"Tea on the ferry");await p.click("#delBtn");await p.click("#delBtn");await p.waitForSelector("#frm",{state:"detached",timeout:3000});
  await p.click(".toast button:has-text('Undo')");await p.waitForSelector(".ent:has-text('Tea on the ferry')");
  await ctx.setOffline(false);
  const uid=await p.evaluate(()=>firebase.auth().currentUser.uid);let docs=[];
  for(let i=0;i<60&&!docs.length;i++){await p.waitForTimeout(500);docs=await firestoreDocs(uid)}
  assert.equal(docs.length,1);assert.equal(docs[0].f.desc.stringValue,"Tea on the ferry");
  await ctx.close();
});
test("loan with a repayment shows what's left, and editing it keeps the repayment",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await page.evaluate(()=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc("loan1").set(
    {type:"loanOut",createdAt:1,date:"2026-12-01",amount:2000,desc:"",party:"Rahim",returnDate:"",settled:false,repayments:[{date:"2026-12-05",amount:500}]}));
  await tab(page,"loan");
  // under "You will get": what's left on the right, and a small dial with the part that's back
  const rahim=page.locator("#loan-out .item:has-text('Rahim')");await rahim.waitFor();
  assert.match(await rahim.innerText(),/৳500 of ৳2,000 back[\s\S]*৳1,500/);
  assert.equal(await rahim.locator(".pdial").getAttribute("aria-label"),"25% paid back");
  assert.equal(await rahim.locator(".pdial").evaluate(i=>i.style.getPropertyValue("--p")),"25");
  assert.match(await page.locator("#loan-out .tot").textContent(),/৳1,500/);
  await rahim.click();
  assert.equal(await page.getAttribute("#r-bar","aria-label"),"25% paid back");
  assert.match(await page.textContent("#r-sum"),/Paid back ৳500 \(25%\) · ৳1,500 left/);
  await page.fill("#f-desc","For books");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector(".item:has-text('For books')");
  let l;for(let i=0;i<50;i++){l=(await firestoreDocs(uid)).find(d=>d.id==="loan1");if(l&&l.f.desc.stringValue==="For books")break;await page.waitForTimeout(100)}
  assert.equal(l.f.repayments.arrayValue.values.length,1);assert.equal(l.f.desc.stringValue,"For books");
  await tab(page,"home");
  assert.match(await page.locator(".stat:has-text('Owed to you')").innerText(),/৳1,500/);
});
test("history: lifetime statement, month and custom periods, type filter, PDF",async()=>{
  await tab(page,"home");
  const left=(await page.locator(".hero .big").innerText()).trim();
  await page.click(".histlink");
  await page.waitForSelector(".stmt");
  assert.match(await page.locator(".stmt-head .period").innerText(),/All time/);
  // every entry and repayment is a row, and the page agrees with the shared module
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const expected=(await firestoreDocs(uid)).reduce((n,d)=>n+1+(d.f.repayments?.arrayValue?.values||[]).length,0);
  const domRows=await page.locator(".stmt tbody tr:not(.grp)").count();
  assert.ok(domRows>=6,"rows from the earlier tests are listed");
  assert.equal(domRows,expected);
  assert.ok(await page.locator(".stmt .pill:has-text('Repayment in'), .stmt .pill:has-text('Repayment out')").count()>=1);
  // month: same "saved" figure as Home's "left this month"
  await page.click("[data-hp=month]");
  assert.equal((await page.locator(".stat:has-text('Saved') b").innerText()).trim(),left);
  // custom range with nothing in it
  await page.click("[data-hp=custom]");
  await page.fill("#h-from","2001-01-01");await page.dispatchEvent("#h-from","change");
  await page.fill("#h-to","2001-01-31");await page.dispatchEvent("#h-to","change");
  await page.waitForSelector(".empty:has-text('No entries for 1 Jan 2001 – 31 Jan 2001')");
  assert.ok(await page.locator("#pdfBtn").isDisabled());
  // type filter: loans only
  await page.click("[data-hp=all]");await page.click("[data-ht=loan]");
  const kinds=await page.locator(".stmt tbody tr:not(.grp) .pill:not(.ok):not(.line)").allInnerTexts();
  assert.ok(kinds.length>0&&kinds.every(k=>/Loan|Repayment/.test(k)),kinds.join());
  // a row opens its entry
  await page.locator(".stmt .lnk").first().click();
  await page.waitForSelector("#frm");await page.click("[data-close]");
  // Download PDF prints this page with a file name from the title, then restores the title
  await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.title)});
  await page.click("#pdfBtn");
  assert.deepEqual(await page.evaluate(()=>window.__printed),["MoTa statement - All time - Loan"]);
  await page.evaluate(()=>dispatchEvent(new Event("afterprint")));
  assert.equal(await page.title(),"MoTa");
  // print layout: app chrome and controls hidden, letterhead shown
  await page.emulateMedia({media:"print"});
  assert.equal(await page.locator("nav").isVisible(),false);
  assert.equal(await page.locator(".hist-ctl").isVisible(),false);
  assert.equal(await page.locator(".print-head").isVisible(),true);
  const pdf=await page.pdf({format:"A4",printBackground:true});
  assert.equal(pdf.subarray(0,4).toString(),"%PDF");
  await page.emulateMedia({media:"screen"});
  await page.click("[data-ht=all]");
  await page.click("[data-home]");
  await page.waitForSelector(".hero");
});
test("home: a greeting, no quick-action row (the bottom bar has them), + Add opens the right forms; trend cards describe the last 6 months",async()=>{
  await tab(page,"home");await page.waitForSelector("#view .hero");
  assert.equal(await page.locator("#view .quick").count(),0,"Earning / Expense / Loan / History buttons are gone from Home");
  assert.match(await page.locator("#view .greet .gh").innerText(),/^Good (morning|afternoon|evening|night)/);
  assert.match(await page.getAttribute(".hero .watch svg","aria-label"),/^(Spent \d+% of earning|Spent with nothing earned yet|Nothing spent yet), on day \d+ of \d+$/);
  const font=await page.evaluate(async()=>{await document.fonts.ready;const b=document.querySelector(".hero .big");return[getComputedStyle(b).fontFamily,document.fonts.check("16px 'Mona Sans'"),performance.getEntriesByType("resource").some(r=>/fonts\.(googleapis|gstatic)/.test(r.name))]});
  assert.match(font[0],/^"MoTa Taka", "Mona Sans", "Noto Sans Bengali"/);assert.deepEqual(font.slice(1),[true,false],"the font comes with the app, not from Google");
  await add(page,"earning");await page.waitForSelector("#frm");
  assert.match(await page.locator("#frm h1").innerText(),/New earning/);await page.click("[data-close]");
  await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  await add(page,"loan");await page.waitForSelector("#frm");
  assert.match(await page.locator("#frm h1").innerText(),/New loan given/);await page.click("[data-close]");
  await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  const labels=await page.locator(".spark").evaluateAll(els=>els.map(e=>e.getAttribute("aria-label")));
  assert.equal(labels.length,2);
  assert.match(labels[0],/^Earned, last 6 months: (\w{3} \d{4} ৳[\d,.]+, ){5}\w{3} \d{4} ৳[\d,.]+$/);
  assert.match(labels[1],/^Spent, last 6 months:/);
  assert.equal(await page.getAttribute("link[rel=manifest]","href"),"manifest.webmanifest");
});
test("theme: Olive, Plum and Orange; the small dials on Home and in More switch, and it's remembered; a saved Glass opens as Plum",async()=>{
  const look=()=>page.evaluate(()=>{const cs=getComputedStyle(document.documentElement);return{theme:document.documentElement.getAttribute("data-theme"),meta:document.querySelector("meta[name=theme-color]").content,
    scheme:cs.colorScheme,dial:/dial-(\w+)\.webp/.exec(getComputedStyle(document.querySelector(".watch"),"::after").backgroundImage)[1]}});
  const on=box=>page.locator(box+" [data-theme-to]").evaluateAll(b=>b.map(x=>x.dataset.themeTo+":"+x.getAttribute("aria-pressed")));
  const settled=t=>page.waitForFunction(t=>(document.documentElement.getAttribute("data-theme")||"olive")===t&&!document.documentElement.classList.contains("theming"),t);
  await tab(page,"home");await page.waitForSelector(".watch");
  const olive=await look();
  assert.deepEqual(olive,{theme:null,meta:"#12150F",scheme:"dark",dial:"olive"});
  assert.equal(await page.getAttribute(".thsw","aria-label"),"Theme");
  assert.deepEqual(await on(".thsw"),["olive:true","plum:false","orange:false"]);
  // every dial really is there
  for(const f of["dial","mini","card"])for(const t of["olive","plum","orange"])assert.equal(await page.evaluate(u=>fetch(u).then(r=>r.status),`metal/${f}-${t}.webp`),200);
  // on Home: glossy black with orange metal
  await page.click(".thsw [data-theme-to=orange]");
  await page.waitForSelector(".toast:has-text('Orange theme')");await settled("orange");
  const orange=await look();
  assert.deepEqual(orange,{theme:"orange",meta:"#0E0D0D",scheme:"dark",dial:"orange"});
  assert.deepEqual(await on(".thsw"),["olive:false","plum:false","orange:true"]);
  await page.reload();await page.waitForSelector(".watch");
  assert.deepEqual(await look(),orange,"remembered");
  // in More
  await settings(page);await page.click(".mgrp [data-theme-to=plum]");await settled("plum");
  assert.deepEqual(await on(".mgrp"),["olive:false","plum:true","orange:false"]);
  await tab(page,"home");await page.waitForSelector(".watch");
  assert.deepEqual(await look(),{theme:"plum",meta:"#171017",scheme:"dark",dial:"plum"});
  await page.evaluate(()=>localStorage.setItem("mota-theme","glass"));
  await page.reload();await page.waitForSelector(".watch");
  assert.equal((await look()).theme,"plum","the old Glass theme opens as Plum");
  await page.click(".thsw [data-theme-to=plum]");await page.waitForTimeout(300);
  assert.equal((await look()).theme,"plum","tapping the one in use changes nothing");
  await page.click(".thsw [data-theme-to=olive]");await settled("olive");
  assert.deepEqual(await look(),olive);
  await page.reload();await page.waitForSelector(".watch");
  assert.equal((await look()).theme,null);
});
test("motion: pages slide by direction, the open tab is marked, segment pills slide, sheets sink then go away",async()=>{
  const open=()=>page.getAttribute("#tabs button[aria-current=page]","data-tab");
  await tab(page,"home");
  await tab(page,"loan");
  assert.match(await page.getAttribute("#view","class"),/\bin-next\b/);
  assert.equal(await open(),"loan");
  await goTab(page,"earning");
  assert.match(await page.getAttribute("#view","class"),/\bin-prev\b/);
  await goTab(page,"expense");
  const seg=await page.locator(".seg").evaluate(s=>[s.className,s.style.getPropertyValue("--i"),s.style.getPropertyValue("--n")]);
  const was=seg[1];
  await page.click(`.seg button[aria-pressed=false]`);
  const now=await page.locator(".seg").evaluate(s=>[s.style.getPropertyValue("--i"),s.style.getPropertyValue("--from")]);
  assert.deepEqual([seg[0],seg[2],now[1]],["seg ind","2",was]);assert.notEqual(now[0],was);
  await page.click("[data-seg=micro]");
  await add(page,"expense");await page.waitForSelector("#frm");await page.click("[data-close]");
  assert.equal(await page.locator(".overlay.closing").count(),1);
  await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  await tab(page,"home");
  await page.evaluate(()=>window.scrollTo(0,400));await page.waitForSelector("nav.sm");   // reading down draws the dock in; a tap on it opens it again
  await tab(page,"home");
  await page.waitForFunction(()=>window.scrollY===0);
});
test("smooth sheets and the chat box: the tapped row stays lit, no blur behind the sheet, frosted once it stops; the writing line takes the dock's place",async()=>{
  await goTab(page,"expense");if(await page.getAttribute("[data-seg=micro]","aria-pressed")!=="true")await page.click("[data-seg=micro]");
  const row=page.locator(".ent").first();await editEntry(page,row);
  assert.equal(await row.evaluate(r=>r.classList.contains("lit")||!!r.querySelector(".lit")),true,"the row you tapped stays lit while its sheet is open");
  assert.equal(await page.locator(".overlay").evaluate(o=>getComputedStyle(o).backdropFilter),"none","nothing blurs the whole page every frame");
  await page.waitForSelector(".overlay.still");
  await page.click("[data-close]");await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  assert.equal(await page.locator(".lit").count(),0);
  await tab(page,"agent");await page.waitForSelector("#agForm");await page.fill("#agInput","");
  await page.waitForFunction(()=>getComputedStyle(document.querySelector("nav .dk")).visibility==="hidden"&&document.querySelector("#agForm").getAnimations().every(a=>a.playState==="finished"));
  const m=await page.evaluate(()=>{const f=document.querySelector("#agForm").getBoundingClientRect(),n=document.querySelector("nav .dk").getBoundingClientRect(),t=document.querySelector("#agInput");
    return {off:[f.left-n.left,f.bottom-n.bottom,f.width-n.width].map(Math.round),dock:getComputedStyle(document.querySelector("nav .dk")).visibility,fits:t.scrollHeight<=t.clientHeight+1}});
  assert.deepEqual([m.off,m.dock],[[0,0,0],"hidden"],"the writing line sits exactly where the dock was");
  assert.equal(m.fits,true,"the hint fits on one line");
});
test("more motion: typed hints, kinetic titles, a liquid pill, Add grows into its form, delete impact, zoom through, count-up",async()=>{
  // the empty agent box types out things you can say
  await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
  const ph=await page.getAttribute("#agInput","placeholder");await page.waitForTimeout(800);
  assert.notEqual(await page.getAttribute("#agInput","placeholder"),ph,"the hint types itself");
  // a new page: its title's letters spring in (the text stays the same)
  await goTab(page,"expense");
  const k=await page.evaluate(()=>({kt:document.querySelectorAll("#view h1 .kt").length,text:document.querySelector("#view h1").textContent}));
  assert.ok(k.kt>0);assert.equal(k.text,"Expense");
  await page.waitForFunction(()=>!document.querySelector("#view h1 .kt"));
  // the segment pill stretches on its way
  await page.click(".seg button[aria-pressed=false]");
  assert.match(await page.getAttribute(".seg","class"),/moved/);
  // + grows a panel out of the dock, and its form out of the button you tapped there
  await page.click("#fab");await page.waitForSelector(".addp");
  assert.equal(await page.evaluate(()=>document.querySelector(".addp").getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.clipPath))),true);
  await page.click(".addp [data-pick=expense]");await page.waitForSelector("#frm");
  assert.equal(await page.evaluate(()=>document.querySelector(".sheet").getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.clipPath))),true);
  await page.click("[data-close]");await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  // Delete, once armed, takes a hit
  await page.click(".seg button[aria-pressed=false]");
  await editEntry(page,page.locator(".ent").first());await page.waitForSelector("#delBtn");await page.click("#delBtn");
  assert.match(await page.getAttribute("#delBtn","class"),/armed/);assert.match(await page.getAttribute("#delBtn","class"),/impact/);
  await page.click("[data-close]");await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  // a page you open zooms toward you from where you tapped; its back button settles it from in front
  await tab(page,"home");await page.click(".histlink[data-hist=all]");
  assert.match(await page.getAttribute("#view","class"),/zoom-in/);
  await page.click("[data-home]");await page.waitForSelector("#view.zoom-out");   // ‹ Home is a step back in the history, so it lands a moment later
  // a new month: the big number counts to its total; the page text is the real total all along
  const was=await page.locator(".hero .big").textContent();
  await page.click("#prevM");
  const c=await page.evaluate(()=>{const b=document.querySelector(".hero .big");return {counting:b.classList.contains("counting"),wheels:[...b.querySelectorAll(".od")].map(x=>x.textContent).join(""),text:b.textContent}});
  if(c.text!==was){assert.equal(c.counting,true);assert.equal(c.wheels,c.text.replace(/\D/g,""),"every digit is a wheel; the smaller ৳ sign stays put in front")}
  await page.waitForFunction(()=>!document.querySelector(".hero .big.counting"));
  assert.equal(await page.locator(".hero .big").textContent(),c.text);
  await page.click("#nextM");await page.waitForFunction(()=>!document.querySelector(".hero .big.counting"));
});
test("craft motion: gooey Add menu, month menu, favourites, error shake, success check, digits pop in",async()=>{
  await tab(page,"home");
  // the + opens a panel: four kinds, and a line for your own words; Escape puts it away; a choice opens its form
  await page.click("#fab");await page.waitForSelector(".addp");
  assert.deepEqual((await page.locator(".addp [data-pick]").allInnerTexts()).map(x=>x.trim()),["Expense","Earning","Loan","Project"]);
  assert.equal(await page.getAttribute(".addp #sayIn","placeholder"),"Lunch 250");
  assert.equal(await page.getAttribute("#fab","aria-expanded"),"true");
  await page.keyboard.press("Escape");
  await page.waitForFunction(()=>!document.querySelector(".addp"));
  assert.equal(await page.getAttribute("#fab","aria-expanded"),"false");
  await add(page,"earning");await page.waitForSelector("#frm");
  // a missing amount: the field turns red and shakes
  await page.fill("#f-desc","Tuition");await page.click("#frm button[type=submit]");
  await page.waitForSelector("#f-amount.bad");
  await page.fill("#f-amount","1200");
  assert.equal(await page.locator("#f-amount.bad").count(),0);
  // the heart keeps it as a favourite on Home
  assert.equal(await page.getAttribute("#favBtn","aria-pressed"),"false");
  await page.click("#favBtn");assert.equal(await page.getAttribute("#favBtn","aria-pressed"),"true");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector(".toast .okc");   // the success check
  await page.waitForSelector(".favs [data-fav]:has-text('Tuition')");
  await page.click(".favs [data-fav]:has-text('Tuition')");await page.waitForSelector("#frm");
  assert.deepEqual([await page.inputValue("#f-desc"),await page.inputValue("#f-amount"),await page.getAttribute("#favBtn","aria-pressed")],["Tuition","1200","true"]);
  await page.click("#favBtn");assert.equal(await page.getAttribute("#favBtn","aria-pressed"),"false");
  await page.click("[data-close]");await page.waitForFunction(()=>document.querySelector("#modal").children.length===0);
  await goTab(page,"earning");await tab(page,"home");
  assert.equal(await page.locator(".favs [data-fav]:has-text('Tuition')").count(),0);
  // the month menu grows out of the month pill; picking a month changes it and the totals pop in again
  const label=await page.textContent("#monthLbl");
  await page.click("#monthLbl");await page.waitForSelector(".mmenu [data-m]");
  assert.equal(await page.getAttribute("#monthLbl","aria-expanded"),"true");
  assert.equal(await page.locator(".mmenu [aria-current=true]").count(),1);
  const[cur,other]=await page.evaluate(()=>{const b=document.querySelector(".mmenu [aria-current=true]");return[b.dataset.m,(b.previousElementSibling||b.nextElementSibling).dataset.m]});
  await page.click(`.mmenu [data-m="${other}"]`);
  await page.waitForFunction(l=>document.querySelector("#monthLbl").textContent!==l,label);
  await page.waitForSelector(".mmenu",{state:"detached"});   // it shrinks back into the pill, then goes
  await page.click("#monthLbl");await page.click(`.mmenu [data-m="${cur}"]`);
  await page.waitForFunction(l=>document.querySelector("#monthLbl").textContent===l,label);
  // the dial has its light, and a knob to turn
  assert.equal(await page.locator(".hero .watch .sheen").count(),1);assert.equal(await page.locator(".hero .watch .knob").count(),1);
});
// the project page as a reader finds it: the dial, a person's lines, the payments left
const plain=s=>s.replace(/\s+/g," ").trim();
const dial=async p=>plain(await p.locator(".pdl .wt").innerText());
const person=async(p,n)=>plain((await p.locator(`.pp:has(.t:text-is("${n}")) .pm`).innerText()));
const payments=async p=>(await p.locator(".pcard").allInnerTexts()).map(plain);
test("projects: guide, split preview, tap-to-fill costs, settle up, linked income and profit",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const flat=s=>s.replace(/\s+/g," ").trim();
  await goTab(page,"project");
  const g=page.locator("#projGuide"),wasOpen=await g.evaluate(d=>d.open);
  await page.click("#projGuide summary");
  assert.equal(await g.evaluate(d=>d.open),!wasOpen);
  await add(page,"project");await page.waitForSelector("#f-members");
  await page.fill("#f-name","Rooftop shoot");
  await page.fill("#f-members","Asha 60, Babu 50");
  assert.match(await page.textContent("#splitPrev"),/add up to 110%/);
  await page.fill("#f-members","Asha 50, Babu, Chhoto");
  assert.equal(await page.textContent("#splitPrev"),"Split: Asha 50% · Babu 25% · Chhoto 25%");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector(".paper:has-text('No costs yet')");   // the empty paper lies right under the dial, with its button
  assert.ok(await page.evaluate(()=>document.querySelector(".bill").compareDocumentPosition(document.querySelector(".ppl"))&4),"the bill comes before the people while it's empty");
  const addCost=async(cat,label,amt,who,typed)=>{
    await page.click(".psec [data-addcost]");await page.waitForSelector("#f-cat");
    await page.click(`.qchips .chip[data-fill=f-cat]:text-is("${cat}")`);
    await page.fill("#f-label",label);await page.fill("#f-amount",amt);
    if(typed)await page.fill("#f-paid",who);else await page.click(`.qchips .chip[data-payer]:text-is("${who}")`);
    await page.click("#frm button[type=submit]");await page.waitForSelector(`.rl:has-text("${label}")`);
  };
  await addCost("Transportation","Bus","400","Asha");
  await addCost("Food","Lunch","500+100","Babu");
  await addCost("Equipment","Light","200","Dulal",true);
  assert.equal(await page.locator(".rnone").count(),0);
  assert.ok(await page.evaluate(()=>document.querySelector(".bill").compareDocumentPosition(document.querySelector(".ppl"))&2),"with costs in it the bill comes after the people");
  assert.deepEqual(await payments(page),["Chhoto pays Babu ৳300 Mark paid","Asha pays Dulal ৳200 Mark paid"]);
  assert.equal(await person(page,"Dulal"),"Dulal gets ৳200 paid ৳200 not sharing");
  assert.equal(await person(page,"Asha"),"Asha owes ৳200 paid ৳400 share ৳600");
  assert.equal(await page.textContent(".ppl .note"),"split by percentage");
  // I'm not in this one, so the dial shows the total and how much is still to be squared
  assert.equal(await dial(page),"Total ৳1,200 ৳500 left to settle");
  // the receipt: the newest cost at the slot, who paid under it, a total for each kind, and each one's share
  assert.deepEqual((await page.locator(".rl").allInnerTexts()).map(flat),["Light ৳200 Dulal paid, Equipment","Lunch ৳600 Babu paid, Food","Bus ৳400 Asha paid, Transportation"]);
  assert.match(flat(await page.locator(".rsum").innerText()),/Total ৳1,200 Each person’s share Asha 50% ৳600 Babu 25% ৳300 Chhoto 25% ৳300$/);
  assert.equal(await page.locator(".psec h2:has-text('Payments'),.psec h2:has-text('Income')").count(),0,"no empty sections");
  // Mark paid keeps the payment and takes it off the list; Undo puts it back
  await page.click(".pcard:has-text('Chhoto') [data-paid]");
  await page.waitForSelector(".toast.act:has-text('Marked paid: Chhoto → Babu ৳300')");
  await page.waitForFunction(()=>document.querySelectorAll(".pcard").length===1);   // stamped, then it folds away
  assert.match(flat(await page.locator(".psec:has(h2:has-text('Payments')) .item").innerText()),/Chhoto paid Babu ৳300/);
  assert.equal(await person(page,"Chhoto"),"Chhoto even paid ৳300 share ৳300");
  assert.equal(await person(page,"Babu"),"Babu even paid ৳600 share ৳300 Got back ৳300");
  assert.equal(await dial(page),"Total ৳1,200 ৳200 left to settle");
  await page.click(".toast.act button");
  await page.waitForFunction(()=>document.querySelectorAll(".pcard").length===2);
  // part of a payment, from the form: Asha pays Dulal ৳150 of ৳200
  await page.click("[data-addpay]");await page.waitForSelector("#f-from");
  assert.equal(await page.inputValue("#f-from"),"Chhoto");assert.equal(await page.inputValue("#f-to"),"Babu");
  await page.selectOption("#f-from","Asha");await page.selectOption("#f-to","Asha");await page.fill("#f-amount","150");
  await page.click("#frm button[type=submit]");assert.equal(await page.textContent("#ferr"),"Pick two different people.");
  await page.selectOption("#f-to","Dulal");await page.click("#frm button[type=submit]");
  await page.waitForFunction(()=>[...document.querySelectorAll(".pcard")].some(r=>r.innerText.replace(/\s+/g," ").startsWith("Asha pays Dulal ৳50 ")));
  const proj=(await firestoreDocs(uid)).find(d=>d.f.name&&d.f.name.stringValue==="Rooftop shoot");
  await page.click("[data-addinc]");await page.waitForSelector("#f-projectId");
  assert.equal(await page.inputValue("#f-projectId"),proj.id);
  await page.fill("#f-amount","2000");await page.fill("#f-desc","Shoot fee");
  await page.click("#frm button[type=submit]");
  await page.waitForSelector(".psec .item:has-text('Shoot fee')");
  assert.equal(await page.locator(".psec:has(h2:has-text('Income')) .note").innerText(),"profit ৳800");
  let e;for(let i=0;i<50&&!e;i++){e=(await firestoreDocs(uid)).find(d=>d.f.desc&&d.f.desc.stringValue==="Shoot fee");if(!e)await page.waitForTimeout(100)}
  assert.equal(e.f.projectId.stringValue,proj.id);
});
test("mess: its own page, meals by day, bazar by the meal rate, bills shared equally, deposits, summary and next month",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const flat=s=>s.replace(/\s+/g," ").trim();
  const docs=async(pred,n=1)=>{let d=[];for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).filter(pred);if(d.length===n)return d;await page.waitForTimeout(100)}return d};
  const settleRows=()=>payments(page);
  // Mess & meals isn't on yet: its tile under Add to MoTa turns it on and opens the Mess page, which offers to start one
  await tab(page,"more");await page.click("#moreQ");await page.fill("#mq","বুয়া");
  assert.deepEqual(await moreRows(page,"Add to MoTa"),["Mess & meals"]);
  await page.click("[data-more='add:mess']");await page.waitForSelector("[data-newmess]");
  await page.waitForSelector(".toast:has-text('Mess & meals added')");
  await page.click("[data-newmess]");await page.waitForSelector("#f-members");
  assert.equal(await page.getAttribute("[data-split=meals]","aria-pressed"),"true");
  assert.equal(await page.textContent("label[for=f-members]"),"People and their meals");
  await page.fill("#f-name","Basa December");await page.fill("#f-members","Rafi 30, Sabbir 20, Nayeem 49");
  assert.equal(await page.textContent("#splitPrev"),"By meals: Rafi 30 · Sabbir 20 · Nayeem 49 (99 meals)");
  await page.click("#frm button[type=submit]");await page.waitForSelector(".meals .mr");
  assert.equal(await page.getAttribute(".back","aria-label"),"Mess");
  // a meal today for Nayeem: today's count and the month total both go up
  assert.equal(await page.textContent(".psec h2:has-text('Meals')"),"Meals today");
  await page.click(".meals .mr:has-text('Nayeem') [data-d='1']");
  await page.waitForSelector(".meals .mr:has-text('Nayeem') small:text-is('50 meals this month')");
  assert.equal(await page.textContent(".meals .mr:has-text('Nayeem') b"),"1");
  // bazar is shared by meals; picking Rent or Bua switches that cost to "Equally"
  const addCost=async(cat,amt,who,even)=>{
    await page.click(".psec [data-addcost]");await page.waitForSelector("#f-cat");
    await page.click(`.qchips .chip[data-fill=f-cat]:text-is("${cat}")`);
    assert.equal(await page.getAttribute(`[data-even="${even?1:0}"]`,"aria-pressed"),"true");
    await page.fill("#f-amount",amt);await page.click(`.qchips .chip[data-payer]:text-is("${who}")`);
    await page.click("#frm button[type=submit]");await page.waitForSelector("#frm",{state:"detached"});
  };
  await addCost("Bazar","5000","Rafi",false);
  await addCost("Bazar","3000","Nayeem",false);
  await addCost("Rent","7500","Nayeem",true);
  await addCost("Bua","1500","Nayeem",true);
  await page.waitForSelector(".rl:has-text('Bua'):has-text('shared equally')");
  assert.match(flat(await page.locator(".rsum").innerText()),/Total ৳17,000 Meal rate ৳8,000 ÷ 100 meals ৳80 Fixed costs, each ৳9,000 shared equally ৳3,000 Each person’s share Rafi 30 meals ৳5,400 Sabbir 20 meals ৳4,600 Nayeem 50 meals ৳7,000$/);
  assert.equal(await person(page,"Rafi"),"Rafi owes ৳400 paid ৳5,000 share ৳5,400");
  assert.deepEqual(await settleRows(),["Sabbir pays Nayeem ৳4,600 Mark paid","Rafi pays Nayeem ৳400 Mark paid"]);
  // a deposit to the manager (whoever paid most) moves the balances
  await page.click("[data-addpay]");await page.waitForSelector("#f-from");
  assert.equal(await page.textContent("#frm h1"),"Add deposit");
  assert.deepEqual([await page.inputValue("#f-from"),await page.inputValue("#f-to")],["Rafi","Nayeem"]);
  await page.selectOption("#f-from","Sabbir");await page.fill("#f-amount","4000");await page.click("#frm button[type=submit]");
  await page.waitForSelector(".item[data-pay]:has-text('Sabbir gave Nayeem')");
  assert.deepEqual(await settleRows(),["Sabbir pays Nayeem ৳600 Mark paid","Rafi pays Nayeem ৳400 Mark paid"]);
  // the summary for the mess group
  await page.click("[data-messsum]");await page.waitForSelector("#msum");
  const sum=await page.inputValue("#msum");
  assert.match(sum,/^Basa December · mess summary\nMeal rate: ৳80 \(৳8,000 bazar ÷ 100 meals\)\nFixed bills: ৳9,000, ৳3,000 each \(Rent ৳7,500, Bua ৳1,500\)/);
  assert.match(sum,/Sabbir: 20 meals, cost ৳4,600, put in ৳4,000 → owes ৳600/);
  assert.match(sum,/To settle:\nSabbir → Nayeem: ৳600\nRafi → Nayeem: ৳400$/);
  await page.click(".sheet [data-close]");await page.waitForSelector("#msum",{state:"detached"});
  // the meal chart: today by day, the rest typed as totals
  await page.click(".mchart summary");
  assert.deepEqual((await page.locator(".mtab tr").allInnerTexts()).map(flat),
    ["Day Rafi Sabbir Nayeem All",`${await page.evaluate(()=>{const d=new Date();return d.getDate()+" "+d.toLocaleString("en-GB",{month:"short"})})} · · 1 1`,"Not by day 30 20 49 99","Total 30 20 50 100"]);
  const[doc]=await docs(d=>d.f.name&&d.f.name.stringValue==="Basa December");
  assert.equal(doc.f.split.stringValue,"meals");
  const nay=doc.f.members.arrayValue.values[2].mapValue.fields;
  assert.equal(nay.meals.integerValue,"50");assert.equal(Object.values(nay.days.mapValue.fields)[0].integerValue,"1");
  assert.equal(doc.f.items.arrayValue.values[2].mapValue.fields.even.booleanValue,true);
  // Edit shows the meals in the box and keeps the day-by-day counts
  await page.click("[data-editproj]");await page.waitForSelector("#f-members");
  assert.equal(await page.inputValue("#f-members"),"Rafi 30, Sabbir 20, Nayeem 50");
  await page.click("#frm button[type=submit]");await page.waitForSelector("#frm",{state:"detached"});
  assert.equal(await page.textContent(".meals .mr:has-text('Nayeem') b"),"1");
  // next month: same people, bills copied, dues carried over; December then reads as settled
  await page.click("[data-nextmonth]");await page.waitForSelector("#f-carry");
  assert.match(flat(await page.locator("label:has(#f-bills)").innerText()),/Rent ৳7,500 · Bua ৳1,500/);
  assert.match(flat(await page.locator("label:has(#f-carry)").innerText()),/Sabbir → Nayeem ৳600 · Rafi → Nayeem ৳400/);
  await page.fill("#f-name","Basa next");await page.click("#frm button[type=submit]");
  await page.waitForSelector("h1:text-is('Basa next')");
  assert.deepEqual((await page.locator(".item[data-pay] .t").allInnerTexts()),["Sabbir owed Nayeem","Rafi owed Nayeem"]);
  assert.deepEqual((await page.locator(".meals .mr small").allInnerTexts()),["0 meals this month","0 meals this month","0 meals this month"]);
  assert.equal(await person(page,"Sabbir"),"Sabbir owes ৳3,600 paid ৳0 share ৳3,000 Owed ৳600 from last month");
  await page.click("[data-back]");await page.waitForSelector("[data-open]:has-text('Basa December')");
  // December is settled, so it's a plain line; the new month lies on metal
  assert.deepEqual([await page.locator(".pjc[data-open]").count(),await page.locator(".pjdone .item[data-open]").count()],[1,1]);
  await page.click("[data-open]:has-text('Basa December')");
  await page.waitForSelector(".evenbox:has-text('All settled')");
  assert.match(flat(await page.locator(".item[data-pay]:has-text('Rafi → Nayeem')").innerText()),/Moved to Basa next/);
  // back to the shoot, where the next test carries on
  await goTab(page,"project");await page.click("[data-open]:has-text('Rooftop shoot')");await page.waitForSelector(".rl:has-text('Light')");
});
test("edit and delete: rows show a pencil, delete can be undone, loan repayments can be removed and added",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const doc=async(pred,want=true)=>{let d;for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).find(pred);if(!!d===want)return d;await page.waitForTimeout(100)}return d};
  // a project cost: delete, then Undo puts it back in the same place
  await page.click(".rl:has-text('Light')");await page.click("#delBtn");
  assert.equal(await page.textContent("#delBtn"),"Tap again to delete");
  await page.click("#delBtn");await page.waitForSelector(".toast.act:has-text('Cost deleted')");
  await page.waitForSelector(".rl:has-text('Light')",{state:"detached"});
  await page.click(".toast.act button:text-is('Undo')");
  await page.waitForSelector(".rl:has-text('Light')");
  assert.deepEqual((await page.locator(".rl .t").allInnerTexts()),["Light","Lunch","Bus"]);
  // an earning: until the first tap the list says what a tap does; the entry opens where it is, and Edit saves in place
  await page.evaluate(()=>localStorage.removeItem("mota-tapped"));
  await goTab(page,"earning");
  await page.waitForSelector(".listhint:has-text('Tap an entry to edit, repeat or delete it')");
  await entry(page,"Freelance").locator(".eline").click();
  assert.match(await entry(page,"Freelance").locator(".eopen").innerText(),/^Earning\s+Edit\s+Repeat\s+Delete$/);
  await editEntry(page,"Freelance");
  assert.equal(await page.textContent("#frm h1"),"Edit earning");
  await page.fill("#f-amount","1600");await page.click("#frm button[type=submit]");
  await page.waitForSelector(".item:has-text('Freelance'):has-text('৳1,600')");
  const fr=await doc(d=>d.f.desc&&d.f.desc.stringValue==="Freelance"&&Number(d.f.amount.integerValue??d.f.amount.doubleValue)===1600);
  assert.ok(fr,"edit saved to Firestore");
  // delete it, then Undo brings back the same entry under the same id
  await editEntry(page,"Freelance");await page.click("#delBtn");await page.click("#delBtn");
  await page.waitForSelector(".toast.act:has-text('Deleted')");
  assert.equal(await doc(d=>d.id===fr.id,false),undefined);
  await page.click(".toast.act button");
  const back=await doc(d=>d.id===fr.id);
  assert.equal(back.f.desc.stringValue,"Freelance");assert.equal(Number(back.f.amount.integerValue??back.f.amount.doubleValue),1600);
  await page.waitForSelector(".item:has-text('Freelance')");
  // a loan: repayments are listed and can be removed or added; "Returned in full" follows them
  await tab(page,"loan");
  await page.click("#loan-out .item:has-text('Rahim')");await page.waitForSelector("#reps .rep");
  assert.match(await page.locator("#reps").innerText(),/05\.12\.2026[\s\S]*৳500/);
  await page.click("[data-rmrep='0']");
  assert.match(await page.textContent("#reps"),/No repayments yet/);
  await page.fill("#r-date","2026-12-10");await page.fill("#r-amt","1500");await page.click("#r-add");
  assert.equal(await page.isChecked("#f-settled"),false);
  await page.fill("#r-amt","800");await page.press("#r-amt","Enter");
  assert.equal(await page.isChecked("#f-settled"),true);
  assert.match(await page.textContent("#r-sum"),/more than the loan/);
  await page.click("#frm button[type=submit]");
  assert.match(await page.textContent("#ferr"),/Repayments add up to ৳2,300, more than the loan amount/);
  await page.click("[data-rmrep='1']");
  assert.equal(await page.isChecked("#f-settled"),false);
  await page.fill("#r-amt","500");await page.click("#r-add");
  assert.equal(await page.isChecked("#f-settled"),true);
  await page.click("#frm button[type=submit]");
  const l=await doc(d=>d.id==="loan1"&&d.f.settled.booleanValue===true);
  assert.deepEqual(l.f.repayments.arrayValue.values.map(v=>Number(v.mapValue.fields.amount.integerValue??v.mapValue.fields.amount.doubleValue)),[1500,500]);
  // paid back in full: a coin says so
  await coinDone(page,"Rahim");
});
test("more: a page of plain rows; accounts, card spending, cash out with a fee, EMI, card bill reminder, delete a transfer with its fee",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const docs=async(pred,n=1)=>{let d=[];for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).filter(pred);if(d.length===n)return d;await page.waitForTimeout(100)}return d};
  const amt=f=>Number(f.integerValue??f.doubleValue);
  // the More page: rows in groups, and search
  await tab(page,"more");
  assert.deepEqual(await moreHeads(page),["Your money","With others","Look back","This app","Add to MoTa"]);
  await page.click("#moreQ");await page.fill("#mq","nagad");
  assert.deepEqual(await page.locator(".mt:visible > span:not(.v)").allInnerTexts(),["Mobile banking"]);
  await page.fill("#mq","");
  // a kind that isn't on yet: its Add tile turns it on and opens the add form for it
  const addAcct=async(tile,name,now,extra)=>{
    await tab(page,"more");await page.click(`.mt[data-more^='add:']:has-text("${tile}")`);await page.waitForSelector("#f-now");
    await page.fill("#f-name",name);await page.fill("#f-now",now);if(extra)await extra();
    await page.click("#frm button[type=submit]");await page.waitForSelector("#frm",{state:"detached"});
  };
  const due=new Date();due.setDate(due.getDate()+3);
  await addAcct("Cash","Cash","1000");
  await addAcct("Mobile banking","bKash","5000");
  await addAcct("Credit card","City Visa","0",async()=>{await page.fill("#f-limit","50000");await page.fill("#f-billDay","5");await page.fill("#f-dueDay",String(due.getDate()))});
  const acc=await docs(d=>d.f.type.stringValue==="account",3);
  const card=acc.find(d=>d.f.kind.stringValue==="card");
  await tab(page,"more");
  assert.deepEqual(await moreHeads(page),["Your money","With others","Look back","This app","Add to MoTa"]);
  assert.deepEqual(await moreRows(page,"Your money"),["Accounts","Budgets","Goals","Pay card bill","EMI"]);
  assert.deepEqual(await page.locator("#mshort button").allInnerTexts(),["Transfer","Cash out","Split bill","Budgets"]);
  assert.equal(amt(card.f.limit),50000);assert.equal(amt(card.f.dueDay),due.getDate());
  // spending paid with the card adds to its due
  await goTab(page,"expense");await add(page,"expense");await page.waitForSelector("#f-accountId");
  await page.fill("#f-desc","Card lunch");await page.fill("#f-expr","300");await page.selectOption("#f-accountId",{label:"City Visa"});
  await page.click("#frm button[type=submit]");await page.waitForSelector(".item:has-text('Card lunch')");
  // cash out bKash → Cash with the 1.85% fee
  await openMore(page,"acct:");await page.waitForSelector(".nwl");
  await page.click(".qa[data-tr=cashout]");await page.waitForSelector("#f-fee");
  assert.equal(await page.locator("#f-from option:checked").innerText(),"bKash · ৳5,000");
  await page.fill("#f-amount","2000");await page.click("[data-pct='1.85']");
  assert.equal(await page.inputValue("#f-fee"),"37");
  await page.click("#frm button[type=submit]");
  const[tr]=await docs(d=>d.f.type.stringValue==="transfer");
  const[fee]=await docs(d=>d.f.transferId&&d.f.transferId.stringValue===tr.id);
  assert.equal(fee.id,tr.id+"_fee");assert.equal(fee.f.type.stringValue,"micro");assert.equal(amt(fee.f.amount),37);
  await page.waitForSelector(".item[data-acct]:has-text('bKash'):has-text('৳2,963')");
  await page.waitForSelector(".item[data-acct]:has-text('Cash'):has-text('৳3,000')");
  // EMI on the card: this month's installment joins the due; the rest is held from the limit
  await page.click(".qa[data-addemi]");await page.waitForSelector("#f-months");
  await page.fill("#f-name","Phone");await page.fill("#f-amount","1000");await page.click("[data-v='3']");
  assert.match(await page.textContent("#emiPrev"),/Total ৳3,000 .* 1 paid so far, ৳2,000 left/);
  await page.click("#frm button[type=submit]");await page.waitForSelector(".item[data-emi]:has-text('Phone')");
  await page.click(".item[data-acct]:has-text('City Visa')",{position:{x:60,y:24}});
  assert.equal(await page.locator(".stat:has-text('Due now') b").innerText(),"৳1,300");
  assert.equal(await page.locator(".stat:has-text('Available') b").innerText(),"৳46,700");
  // Home reminds about the card bill in its last 7 days
  await tab(page,"home");
  assert.match(await page.locator(".panel:has-text('Card bills coming up')").innerText(),/City Visa[\s\S]*pay in 3d[\s\S]*৳1,300/);
  // deleting the transfer takes its fee with it; Undo brings both back
  await page.click("[data-page=accounts]");await page.click("#transfers .item");await page.click("#delBtn");await page.click("#delBtn");
  await page.waitForSelector(".toast.act:has-text('Transfer deleted')");
  assert.equal((await docs(d=>d.id===tr.id||d.id===fee.id,0)).length,0);
  await page.click(".toast.act button");
  assert.equal((await docs(d=>d.id===tr.id||d.id===fee.id,2)).length,2);
});
test("agent full access: transfer with a fee question, balance now, delete one of two transfers with Undo, balance answer",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const docs=async(pred,n=1)=>{let d=[];for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).filter(pred);if(d.length===n)return d;await page.waitForTimeout(100)}return d};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  await tab(page,"agent");
  // bKash → Cash: mobile banking to cash asks about the charge; the preview shows both balances moving
  await say("bKash theke 500 cash e dilam aj");
  assert.match(await lastAgentMsg(),/charge/);
  await page.click(".chip[data-choice='0']");
  await page.waitForSelector(".preview");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/Transfer/);assert.match(prev,/bKash · ৳2,963 → ৳2,463/);assert.match(prev,/Cash · ৳3,000 → ৳3,500/);
  const before=(await docs(d=>d.f.type.stringValue==="transfer")).length;
  await page.click("#agOk");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type")?.textContent.startsWith("Saved ✓ Transfer ৳500"));
  const trs=await docs(d=>d.f.type.stringValue==="transfer",before+1),mine=trs.find(d=>d.f.source);
  assert.equal(mine.f.source.stringValue,"ai_agent");assert.equal(mine.f.operationId.stringValue,mine.id);
  assert.equal((await docs(d=>d.f.transferId&&d.f.transferId.stringValue===mine.id,0)).length,0,"no charge, no fee entry");
  // "Cash has 2000 now": the opening amount changes so the balance comes out right
  await say("Cash e ekhon 2000 ache");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Balance before\s+৳3,500/);assert.match(prev,/Balance now\s+৳2,000/);
  assert.equal(await page.locator("#agEditBtn").count(),0,"only the agent changes this kind of draft");
  await page.click("#agOk");
  await page.waitForFunction(()=>document.querySelector(".msg.agent:last-of-type")?.textContent.startsWith("Saved ✓ Cash is now ৳2,000"));
  const[cash]=await docs(d=>d.f.type.stringValue==="account"&&d.f.name.stringValue==="Cash");
  assert.equal(Number(cash.f.opening.integerValue??cash.f.opening.doubleValue),-500);
  // two transfers go to Cash: the agent asks which, deletes only that one, and Undo brings it back
  await say("cash er transfer ta delete koro");
  assert.match(await lastAgentMsg(),/Which one/);
  assert.equal(await page.locator(".chip[data-choice]").count(),2);
  await page.click(".chip[data-choice]:has-text('৳500')");
  await page.waitForSelector(".preview.del");
  assert.equal(await page.locator("#agOk").innerText(),"Delete");
  await page.click("#agOk");
  await page.waitForSelector(".toast.act:has-text('Deleted')");
  assert.equal((await docs(d=>d.id===mine.id,0)).length,0);
  assert.equal((await docs(d=>d.f.type.stringValue==="transfer",before)).length,before,"the other transfer stays");
  await page.click(".toast.act button");
  assert.equal((await docs(d=>d.id===mine.id,1)).length,1);
  // balances are answered from the ledger
  await say("bKash e koto ache?");
  assert.match(await lastAgentMsg(),/bKash: ৳2,463/);
});
test("sms: pasted SMS are read on the device (no AI call), one by one; balances are checked and can be matched; a repeat is caught",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const docs=async(pred,n=1)=>{let d=[];for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).filter(pred);if(d.length===n)return d;await page.waitForTimeout(100)}return d};
  const agentSaid=t=>page.waitForFunction(t=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.includes(t)),t);
  const d=new Date(),day=String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear();
  const out="Cash Out Tk 1,000.00 to 01712345678 successful. Fee Tk 18.50. Balance Tk 1,444.50. TrxID 9E2E2E2E2E at "+day+" 10:30";
  const got="You have received Tk 500.00 from 01912345678. Ref N/A. Fee Tk 0.00. Balance Tk 2,000.00. TrxID 9E2E2E2E2F at "+day+" 11:00";
  await tab(page,"agent");
  gemini.last=null;
  await page.fill("#agInput",out+"\n\n"+got);await page.click("#agSendBtn");
  await page.waitForSelector(".preview");
  await agentSaid("I read 2 SMS on this device");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/Transfer/);assert.match(prev,/bKash · ৳2,463 → ৳1,444.5/);assert.match(prev,/Fee\s+৳18.5/);
  assert.match(prev,/bKash SMS · cash out · 9E2E2E2E2E/);assert.match(prev,/SMS balance\s+৳1,444.5 ✓ same as MoTa/);
  await page.click("#agOk");
  await agentSaid("Saved ✓ Transfer ৳1,000");
  // the second SMS comes up by itself; its balance doesn't agree, so after saving it offers to match it
  await agentSaid("Next SMS (2 of 2)");
  await page.waitForFunction(()=>document.querySelector(".preview")?.innerText.includes("Earning"));
  assert.match(await page.locator(".preview").innerText(),/SMS balance\s+৳2,000 · MoTa will show ৳1,944.5/);
  await page.click("#agOk");
  await agentSaid("The SMS says bKash has ৳2,000, but MoTa shows ৳1,944.5");
  await page.click(".chip[data-choice='match']");
  await page.waitForFunction(()=>document.querySelector(".preview")?.innerText.includes("Balance update"));
  await page.click("#agOk");
  await agentSaid("Saved ✓ bKash is now ৳2,000");
  const[tr]=await docs(d=>d.f.desc&&/9E2E2E2E2E/.test(d.f.desc.stringValue)&&d.f.type.stringValue==="transfer");
  assert.match(tr.id,/^ag_[0-9a-f]{24}$/);
  assert.equal((await docs(d=>d.id===tr.id+"_fee")).length,1);
  assert.equal((await docs(d=>d.f.type.stringValue==="earning"&&/9E2E2E2E2F/.test(d.f.desc.stringValue))).length,1);
  // the same SMS again: nothing new
  await page.fill("#agInput",out);await page.click("#agSendBtn");
  await agentSaid("This SMS is already in MoTa");
  assert.equal(await page.locator(".preview").count(),0);
  assert.equal(gemini.last,null,"no SMS went to the AI");
});
test("backup & export: CSV and backup downloads, restore from a file, save to Google Drive",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const docs=async(pred,n=1)=>{let d=[];for(let i=0;i<50;i++){d=(await firestoreDocs(uid)).filter(pred);if(d.length===n)return d;await page.waitForTimeout(100)}return d};
  const openBk=async()=>{await openMore(page,"bk:");await page.waitForSelector(".sheet.bk #bkJson")};
  const grab=async(sel)=>{const[dl]=await Promise.all([page.waitForEvent("download"),page.click(sel)]);return{name:dl.suggestedFilename(),text:fs.readFileSync(await dl.path(),"utf8")}};
  // the spreadsheet: every entry, with a BOM so Excel reads Bangla, amounts in taka
  await openBk();
  const csv=await grab("#bkCsv");
  assert.match(csv.name,/^MoTa statement \d{4}-\d{2}-\d{2}\.csv$/);
  assert.ok(csv.text.startsWith("\uFEFFDate,Type,Details,Note,Status,Account,Money in (BDT),Money out (BDT),Not counted (BDT)\r\n"));
  assert.match(csv.text,/,Micro expense,Card lunch,,,City Visa,,300\.00,/);
  // the backup file: every entry with its id
  await openBk();
  const bk=await grab("#bkJson");
  const data=JSON.parse(bk.text),n=(await firestoreDocs(uid)).length;
  assert.match(bk.name,/^MoTa backup \d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(data.app,"MoTa");assert.equal(data.count,n);assert.equal(data.entries.length,n);
  // restore: one changed entry, one new one, the rest already the same; a junk file is refused
  const lunch=data.entries.find(e=>e.desc==="Card lunch");lunch.desc="Card lunch (restored)";
  data.entries.push({id:"rs_test_1",type:"micro",amount:33,date:"2026-12-01",desc:"From the backup"});
  await openBk();
  await page.setInputFiles("#bkFile",{name:"junk.json",mimeType:"application/json",buffer:Buffer.from("nope")});
  await page.waitForSelector(".toast:has-text('it isn’t valid JSON'), .toast:has-text('valid JSON')");
  await page.setInputFiles("#bkFile",{name:"mine.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await page.waitForSelector("#bkPlan");
  assert.equal(await page.locator("#bkPlan").innerText(),`New entries to add\n1\nEntries to update\n1\nAlready the same\n${n-1}`);
  await page.click("#bkGo");await page.waitForSelector(".toast:has-text('Restored 2 entries')");
  assert.equal((await docs(d=>d.id==="rs_test_1")).length,1);
  assert.equal((await docs(d=>d.id===lunch.id&&d.f.desc.stringValue==="Card lunch (restored)")).length,1);
  // Google Drive: a drive.file token from the Google sign-in, a "MoTa backups" folder, then the file
  const hits=[];let driveMode="ok";
  await page.route("https://www.googleapis.com/**",r=>{
    const q=r.request();hits.push({method:q.method(),url:q.url(),auth:q.headers().authorization,body:q.postData()});
    if(driveMode==="disabled")return r.fulfill({status:403,contentType:"application/json",body:JSON.stringify({error:{code:403,message:"Google Drive API has not been used in project 363185956594 before or it is disabled.",errors:[{reason:"accessNotConfigured"}]}})});
    if(q.url().includes("/upload/"))return r.fulfill({contentType:"application/json",body:JSON.stringify({id:"f1",name:"x",webViewLink:"https://drive.google.com/file/d/f1/view"})});
    if(q.method()==="GET")return r.fulfill({contentType:"application/json",body:JSON.stringify({files:[]})});
    r.fulfill({contentType:"application/json",body:JSON.stringify({id:"fold1"})});
  });
  await page.evaluate(()=>{const u=firebase.auth().currentUser;u.reauthenticateWithPopup=async p=>{window.__scopes=p.getScopes();return{credential:{accessToken:"tok-1"}}}});
  await openBk();
  assert.equal(await page.locator("#bkDrive .s").innerText(),"Into a “MoTa backups” folder in your Drive");
  await page.click("#bkDrive");await page.waitForSelector(".toast.act:has-text('Saved to Google Drive')");
  assert.ok((await page.evaluate(()=>window.__scopes)).includes("https://www.googleapis.com/auth/drive.file"));
  assert.deepEqual(hits.map(h=>h.method+" "+new URL(h.url).pathname),["GET /drive/v3/files","POST /drive/v3/files","POST /upload/drive/v3/files"]);
  assert.ok(hits.every(h=>h.auth==="Bearer tok-1"));
  assert.match(hits[1].body,/"name":"MoTa backups","mimeType":"application\/vnd.google-apps.folder"/);
  assert.match(hits[2].body,/"parents":\["fold1"\]/);
  assert.equal(JSON.parse(hits[2].body.split("\r\n\r\n")[2].split("\r\n--")[0]).count,n+1);
  // Drive API not turned on: the reason stays on the row
  driveMode="disabled";
  await openBk();
  assert.match(await page.locator("#bkDrive .s").innerText(),/^Last saved /);
  await page.click("#bkDrive");await page.waitForSelector("#bkDrive.err");
  assert.match(await page.locator("#bkDrive .s").innerText(),/Google Drive API needs enabling/);
  await page.click(".sheet.bk [data-close]");await page.unroute("https://www.googleapis.com/**");
  // History: the same rows as on screen as a spreadsheet
  await tab(page,"home");await page.click("[data-hist=all]");
  const h=await grab("#csvBtn");
  assert.equal(h.name,"MoTa statement - All time.csv");assert.match(h.text,/From the backup/);
});
test("features: a new user starts with the basics; Choose features adds or removes the rest; a feature in use stays on",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  await p.goto(origin+"/?emulators");await signIn(p,"dave");
  const tabs=()=>p.locator("#tabs button").evaluateAll(b=>b.map(x=>x.dataset.tab));
  const more=async()=>{await tab(p,"more");return moreHeads(p)},tiles=h=>moreRows(p,h);
  const close=async()=>{await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"})};
  // the basics only: no accounts on Home, a pointer to Choose features, and the agent tab
  await p.waitForSelector("[data-feats]");
  assert.deepEqual(await tabs(),["home","money","loan","agent"]);
  assert.equal(await p.locator("[data-page=accounts]").count(),0);
  assert.deepEqual(await more(),["Your money","With others","Look back","This app","Add to MoTa"]);
  assert.deepEqual(await tiles("Your money"),["Budgets","Goals"]);assert.deepEqual(await tiles("With others"),["Projects"]);
  assert.deepEqual(await tiles("Add to MoTa"),["Cash","Mobile banking","Bank","Credit card","Savings & FDR","EMI","Mess & meals","Agent mode","Live rooms","Live mess","Work rooms","Tuition","Office claims","Online business","Tasks"]);
  assert.equal(await p.getAttribute("[data-more='add:mfs']","aria-label"),"Add Mobile banking");
  // a project can't be split by meals until Mess & meals is on
  await goTab(p,"project");await add(p,"project");await p.waitForSelector("#f-members");
  assert.equal(await p.locator("[data-split]").count(),0);
  await close();
  // Choose features: mobile banking and mess on, the agent off
  await tab(p,"home");await p.click("[data-feats]");await p.waitForSelector(".sheet.feats");
  assert.equal(await p.isChecked("[data-feat=agent]"),true);assert.equal(await p.isChecked("[data-feat=mfs]"),false);
  for(const k of["mfs","mess","agent"])await p.click(`label:has([data-feat=${k}])`);
  assert.deepEqual(await tabs(),["home","money","loan","project"],"without the agent, Project takes its place");
  await close();
  assert.equal(await p.locator("[data-feats]").count(),0);   // the pointer goes once the sheet has been seen
  await p.waitForSelector("[data-page=accounts]");
  assert.deepEqual(await more(),["Your money","With others","Look back","This app","Add to MoTa"]);
  assert.deepEqual(await tiles("Your money"),["Accounts","Budgets","Goals"]);
  assert.deepEqual(await tiles("With others"),["Projects","Mess and meals"]);
  assert.deepEqual(await p.locator("#mshort button").allInnerTexts(),["Transfer","Cash out","Split bill","Budgets"]);
  await goTab(p,"project");await add(p,"project");await p.waitForSelector("[data-split=meals]");await close();
  // remembered after a reload (which stays on the page you were on)
  await p.reload();await p.waitForSelector("#tabs button[data-tab=project][aria-current=page]");
  await tab(p,"home");await p.waitForSelector("[data-page=accounts]");
  assert.deepEqual(await tabs(),["home","money","loan","project"]);
  // the account form offers only the kinds that are on
  await more();await p.click("#moreQ");await p.fill("#mq","bkash");await p.click("[data-more='acct:mfs']");await p.waitForSelector("#f-now");
  assert.deepEqual(await p.locator("[data-kind]").allInnerTexts(),["Mobile banking"]);
  await p.fill("#f-name","bKash");await p.fill("#f-now","500");await p.click("#frm button[type=submit]");await p.waitForSelector("#frm",{state:"detached"});
  // an Add tile turns the feature on and opens it; a credit card brings EMI with it
  await more();await p.click("[data-more='add:card']");await p.waitForSelector("[data-kind=card][aria-pressed=true]");
  assert.deepEqual(await p.locator("[data-kind]").allInnerTexts(),["Mobile banking","Credit card"]);
  await p.waitForSelector(".toast:has-text('Credit card added')");
  await close();
  // a feature with saved entries stays on
  await openMore(p,"feat:");await p.waitForSelector(".sheet.feats");
  assert.equal(await p.isChecked("[data-feat=mfs]"),true);assert.equal(await p.isDisabled("[data-feat=mfs]"),true);
  assert.equal(await p.locator("label:has([data-feat=mfs]) .use").innerText(),"In use: 1 account");
  assert.equal(await p.isDisabled("[data-feat=emi]"),true);
  assert.equal(await p.locator("label:has([data-feat=emi]) .use").innerText(),"Comes with Credit card");
  assert.equal(await p.isDisabled("[data-feat=card]"),false);
  await p.click("label:has([data-feat=card])");
  assert.equal(await p.isChecked("[data-feat=emi]"),false);assert.equal(await p.isDisabled("[data-feat=emi]"),false);
  await ctx.close();
});
test("agent power: several at once, a budget, a monthly bill added from Home, many changed and deleted at once with Undo",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const agentSaid=t=>page.waitForFunction(t=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.includes(t)),t);
  const today=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")});
  const day=+today.slice(8),month=today.slice(0,7),str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const spends=d=>d.filter(x=>["micro","macro"].includes(str(x.f.type))&&str(x.f.date)===today);
  Object.assign(SCRIPT,{
    "aj nasta 80, bus 30, dupure bhat 150":blank({action:"add_many",date:"today",items:[{action:"add_expense",amount:80,description:"Nasta",expense_kind:"micro"},
      {action:"add_expense",amount:30,description:"Bus"},{action:"add_expense",amount:150,description:"Bhat",expense_kind:"micro"}]}),
    "Food e mash e 500 budget":blank({action:"set_budget",category:"Food",amount:500}),
    ["proti mash er "+day+" tarikh e wifi bill 1000"]:blank({action:"add_recurring",description:"Wi-Fi",amount:1000,day,recurring_type:"expense",expense_kind:"macro"}),
    "ajker sob micro ke macro koro":blank({action:"bulk_edit",target_type:"expense",target_date:"today",expense_kind:"macro"}),
    "ajker sob khoroch delete koro":blank({action:"bulk_delete",target_type:"expense",target_date:"today"}),
    "kothay beshi khoroch holo?":blank({action:"query",query_kind:"top_spending",period:"this_month"})});
  await tab(page,"agent");
  // three at once: the line without micro/macro is asked about by name, then one preview and one Confirm
  await say("aj nasta 80, bus 30, dupure bhat 150");
  assert.match(await lastAgentMsg(),/^Bus ৳30 — Is this a micro \(daily\) or macro/);
  await page.click(".chip[data-choice='micro']");
  await page.waitForSelector(".preview");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/3 entries/);assert.match(prev,/1\. Micro expense\s+Nasta · ৳80/);assert.match(prev,/2\. Micro expense\s+Bus · ৳30/);assert.match(prev,/Total\s+Spent ৳260/);
  await page.click("#agOk");
  await agentSaid("Saved ✓ 3 entries: Spent ৳260.");
  await until(d=>["Nasta","Bus","Bhat"].every(n=>d.some(x=>str(x.f.desc)===n&&str(x.f.source)==="ai_agent")),"three entries");
  // a budget, then an expense's preview shows how much of it is used
  await say("Food e mash e 500 budget");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Budget for\s+Food/);assert.match(prev,/৳500 each month/);assert.match(prev,/Spent so far/);
  await page.click("#agOk");
  await agentSaid("Saved ✓ Food budget: ৳500 a month.");
  await say("spent 120 on tea today");
  assert.match(await page.locator(".preview").innerText(),/Budget\s+Food: ৳[\d,]+ of ৳500 this month/);
  await page.click("#agNo");
  // a monthly bill due today: Home shows it; Add saves it once, Undo takes it back, Skip passes this month
  await say("proti mash er "+day+" tarikh e wifi bill 1000");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Every month on the \d+(st|nd|rd|th)/);assert.match(prev,new RegExp("First\\s+"+today));
  await page.click("#agOk");
  await agentSaid("Saved ✓ Wi-Fi, ৳1,000 every month");
  await tab(page,"home");
  await page.waitForSelector(".item.rem:has-text('Wi-Fi')");
  assert.match(await page.locator(".panel:has(.item.rem) h2").innerText(),/due/i);
  assert.match(await page.locator(".item.bud:has-text('Food')").innerText(),/of ৳500/);
  await page.click(".item.rem:has-text('Wi-Fi') [data-recadd]");
  await page.waitForSelector(".toast.act:has-text('Added Wi-Fi ৳1,000')");
  let d=await until(d=>d.some(x=>str(x.f.desc)==="Wi-Fi"&&str(x.f.type)==="macro"),"the Wi-Fi bill");
  const rec=d.find(x=>str(x.f.type)==="recurring"),bill=d.find(x=>str(x.f.desc)==="Wi-Fi"&&str(x.f.type)==="macro");
  assert.match(bill.id,/^ag_[0-9a-f]{24}$/);assert.equal(num(bill.f.amount),1000);
  assert.deepEqual((rec.f.done.arrayValue.values||[]).map(str),[month]);
  await page.waitForSelector(".item.rem",{state:"detached"});
  await page.click(".toast.act button");
  await until(d=>!d.some(x=>x.id===bill.id),"undo of the bill");
  await page.waitForSelector(".item.rem:has-text('Wi-Fi')");
  await page.click(".item.rem:has-text('Wi-Fi') [data-recskip]");
  await page.waitForSelector(".toast.act:has-text('Skipped Wi-Fi')");
  await page.waitForSelector(".item.rem",{state:"detached"});
  d=await until(d=>(d.find(x=>x.id===rec.id).f.done.arrayValue.values||[]).length===1,"the skip");
  assert.ok(!d.some(x=>str(x.f.desc)==="Wi-Fi"&&str(x.f.type)==="macro"),"a skip adds nothing");
  // today's micro expenses become macro (transfer fees stay), then today's spending is deleted and Undo brings it all back
  await tab(page,"agent");
  d=await all();
  const micro=spends(d).filter(x=>str(x.f.type)==="micro"&&!x.f.transferId),total=spends(d).length;
  assert.ok(micro.length>=3);
  await say("ajker sob micro ke macro koro");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,new RegExp("Change "+micro.length+" expenses"));assert.match(prev,new RegExp("Kind\\s+Micro → Macro \\("+micro.length+"\\)"));
  await page.click("#agOk");
  await agentSaid("Changed ✓ "+micro.length+" expenses.");
  d=await until(d=>!spends(d).some(x=>str(x.f.type)==="micro"&&!x.f.transferId)&&spends(d).length===total,"micro → macro");
  assert.ok(micro.every(m=>!d.some(x=>x.id===m.id)),"saved again under new ids");
  await say("ajker sob khoroch delete koro");
  await page.waitForSelector(".preview.del");
  assert.match(await page.locator(".preview").innerText(),new RegExp("Delete "+total+" expenses"));
  await page.click("#agOk");
  await page.waitForSelector(".toast.act:has-text('Deleted "+total+" expenses')");
  await until(d=>spends(d).length===0,"the delete");
  await page.click(".toast.act button");
  await until(d=>spends(d).length===total,"the undo");
  // where the money went, from the ledger
  await say("kothay beshi khoroch holo?");
  assert.match(await lastAgentMsg(),/By kind:/);
});
test("agent memory and coaching: a kind of spending remembered, a savings plan, a repeat that adds itself, a loan paid back into bKash",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const agentSaid=t=>page.waitForFunction(t=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.includes(t)),t);
  const today=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")});
  const day=+today.slice(8),month=today.slice(0,7),str=f=>f&&f.stringValue;
  Object.assign(SCRIPT,{
    "Bashundhara te 3000 fun korlam aj":blank({action:"add_expense",amount:3000,date:"today",description:"Bashundhara",expense_kind:"macro",category:"fun"}),
    "aj Bashundhara 2000":blank({action:"add_expense",amount:2000,date:"today",description:"Bashundhara"}),
    "6 mash e 50000 takar phone kinte chai":blank({action:"query",query_kind:"savings_plan",amount:50000,months:6,description:"Phone"}),
    ["proti mash er "+day+" tarikh e Netflix 500 auto kete nao"]:blank({action:"add_recurring",description:"Netflix",amount:500,day,recurring_type:"expense",expense_kind:"micro",auto_add:true}),
    "Rahul ke 500 dhar dilam aj bKash theke":blank({action:"add_loan_given",amount:500,person:"Rahul",date:"today",account:"bKash"}),
    "Rahul taka ferot dise aj":blank({action:"loan_repayment",person:"Rahul",loan_direction:"given",date:"today"})});
  await tab(page,"agent");
  // a kind of spending said once is saved, and the next time the same place is mentioned it's remembered with its micro/macro
  await say("Bashundhara te 3000 fun korlam aj");
  assert.match(await page.locator(".preview").innerText(),/Kind\s+Fun/);
  await page.click("#agOk");
  await until(d=>d.some(x=>str(x.f.desc)==="Bashundhara"&&str(x.f.cat)==="Fun"&&str(x.f.type)==="macro"),"Bashundhara saved with its kind");
  await say("aj Bashundhara 2000");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/Macro expense/);assert.match(prev,/Kind\s+Fun/);assert.match(prev,/Remembered\s+macro expense, Fun, like your last “Bashundhara”/);
  await page.click("#agNo");
  // a savings plan, from the entries on this device
  await say("6 mash e 50000 takar phone kinte chai");
  assert.match(await lastAgentMsg(),/Goal: ৳50,000 for the phone in 6 months|at least one full month/);
  // a repeat set to add itself is added as soon as it's saved (its day is today), once, with Undo
  await say("proti mash er "+day+" tarikh e Netflix 500 auto kete nao");
  assert.match(await page.locator(".preview").innerText(),/How\s+Adds itself on its day/);
  await page.click("#agOk");
  await page.waitForSelector(".toast.act:has-text('Added by itself: Netflix ৳500')");
  let d=await until(d=>d.some(x=>str(x.f.desc)==="Netflix"&&str(x.f.type)==="micro"),"Netflix added by itself");
  const rec=d.find(x=>str(x.f.type)==="recurring"&&str(x.f.name)==="Netflix"),bill=d.find(x=>str(x.f.desc)==="Netflix"&&str(x.f.type)==="micro");
  assert.equal(rec.f.auto.booleanValue,true);assert.deepEqual((rec.f.done.arrayValue.values||[]).map(str),[month]);
  await page.click(".toast.act button");
  await until(d=>!d.some(x=>x.id===bill.id),"Undo of the automatic Netflix");
  await page.waitForTimeout(500);
  d=await all();
  assert.ok(!d.some(x=>str(x.f.desc)==="Netflix"&&str(x.f.type)==="micro"),"it isn't added again after Undo");
  assert.deepEqual((d.find(x=>x.id===rec.id).f.done.arrayValue.values||[]).map(str),[month],"that month stays skipped");
  // a loan given from bKash, paid back with no amount said: the whole loan closes and bKash gets it back
  await say("Rahul ke 500 dhar dilam aj bKash theke");
  await page.click("#agOk");
  d=await until(d=>d.some(x=>str(x.f.party)==="Rahul"),"the loan to Rahul");
  const loan=d.find(x=>str(x.f.party)==="Rahul"),bk=str(loan.f.accountId);
  await say("Rahul taka ferot dise aj");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Status\s+Marked as returned/);assert.match(prev,/Received in\s+bKash · ৳[\d,]+ → ৳[\d,]+/);
  assert.match(prev,/didn't say how much, so this is the full ৳500/);
  await page.click("#agOk");
  d=await until(d=>{const l=d.find(x=>x.id===loan.id);return l&&l.f.settled.booleanValue},"the repayment");
  const rep=d.find(x=>x.id===loan.id).f.repayments.arrayValue.values[0].mapValue.fields;
  assert.equal(str(rep.accountId),bk);
  await coinDone(page,"Rahul");
});
test("agent extras: bKash kept apart from the main total and back, what counts, a month forecast, everything with a person, a page opened",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const taka=s=>Number(String(s).replace(/[^\d.]/g,""));
  const month=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")});
  Object.assign(SCRIPT,{
    "bKash e 700 pelam aj":blank({action:"add_earning",amount:700,date:"today",description:"Received",account:"bKash"}),
    "bKash er hisab main total theke alada koro":blank({action:"set_account_total",account:"bKash",in_main:false}),
    "bKash e taka receive korle ki amar total change hobe?":blank({action:"query",query_kind:"how_counted",account:"bKash",target_type:"earning"}),
    "bKash e 300 pelam aj":blank({action:"add_earning",amount:300,date:"today",account:"bKash"}),
    "mash sheshe koto thakbe?":blank({action:"query",query_kind:"forecast",period:"this_month"}),
    "Rahul er sathe sob hisab":blank({action:"query",query_kind:"person",person:"Rahul"}),
    "bKash er page khulo":blank({action:"open_page",page:"accounts",account:"bKash"})});
  await tab(page,"agent");
  await say("bKash e 700 pelam aj");
  await page.click("#agOk");
  let d=await until(d=>d.some(x=>str(x.f.type)==="earning"&&num(x.f.amount)===700&&str(x.f.source)==="ai_agent"),"the bKash earning");
  const bk=str(d.find(x=>str(x.f.type)==="earning"&&num(x.f.amount)===700).f.accountId);
  const inBk=t=>d.filter(x=>str(x.f.type)===t&&str(x.f.accountId)===bk&&(str(x.f.date)||"").startsWith(month)).reduce((s,x)=>s+num(x.f.amount),0);
  const bkIn=inBk("earning"),bkOut=inBk("micro")+inBk("macro");
  await tab(page,"home");
  const earned0=taka(await page.locator(".fcard.in b").innerText()),spent0=taka(await page.locator(".fcard.out b").innerText());
  assert.equal(await page.locator(".hero .apartnote").count(),0);
  // kept apart: Home leaves its earnings and spending out and says so
  await tab(page,"agent");
  await say("bKash er hisab main total theke alada koro");
  assert.match(await lastAgentMsg(),/bKash is now kept apart from your main total/);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("mota-apart"))),[bk]);
  await tab(page,"home");
  await page.waitForSelector(".hero .apartnote:has-text('Not counting bKash')");
  const p=x=>Math.round(x*100);
  assert.equal(p(taka(await page.locator(".fcard.in b").innerText())),p(earned0-bkIn));
  assert.equal(p(taka(await page.locator(".fcard.out b").innerText())),p(spent0-bkOut));
  await goTab(page,"earning");
  await page.waitForSelector(".item:has-text('Received') .pill.apart");
  // what counts, a preview that says it won't, a forecast and a person, all from the ledger on the device
  await tab(page,"agent");
  await say("bKash e taka receive korle ki amar total change hobe?");
  assert.match(await lastAgentMsg(),/^bKash is kept apart from your main total/);
  await say("bKash e 300 pelam aj");
  assert.match(await page.locator(".preview").innerText(),/bKash is kept apart from your main total, so this doesn't count in Earned on Home\./);
  await page.click("#agNo");
  await say("mash sheshe koto thakbe?");
  let msg=await lastAgentMsg();
  assert.match(msg,/So far: earned ৳[\d,.]+, spent/);assert.match(msg,/By the end of|last day/);
  assert.match(await page.locator(".msg.agent").last().locator(".basis").innerText(),/Not counting bKash/);
  await say("Rahul er sathe sob hisab");
  assert.match(await lastAgentMsg(),/^Rahul:\nYou lent ৳500 · all paid back/);
  // opened on request; its switch counts it again; Back comes back to the chat
  await say("bKash er page khulo");
  assert.match(await lastAgentMsg(),/^Opening bKash\./);
  await page.waitForSelector(".accthead h1:has-text('bKash')");
  const sw=page.locator("input[data-apart]");
  assert.equal(await sw.isChecked(),false);
  await sw.click();
  await page.waitForSelector(".toast:has-text('bKash counts in the main total')");
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem("mota-apart"))),[]);
  await page.goBack();
  await page.waitForSelector("#agentRoot");
  await tab(page,"home");
  await page.waitForFunction(e=>!document.querySelector(".hero .apartnote")&&document.querySelector(".fcard.in b").textContent.replace(/[^\d.]/g,"")==String(e),earned0);
});
test("loans in Left: off by default; the Loan page switch adds loans taken and takes away loans given, with their paybacks; remembered after reload",async()=>{
  const money=s=>{const v=+String(s).replace(/[^\d.]/g,"");return /[−-]/.test(s)?-v:v};
  const T=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")});
  const left=async()=>money(await page.locator(".hero .big").textContent());
  const waitLeft=v=>page.waitForFunction(v=>{const t=(document.querySelector(".hero .big")||{}).textContent||"",n=+t.replace(/[^\d.]/g,"");return Math.abs((/[−-]/.test(t)?-n:n)-v)<.005},v);
  const line=async()=>{const m=(await page.locator(".hero .loanline").innerText()).match(/\+৳([\d,.]+) came in · −৳([\d,.]+) went out/);assert.ok(m,"the loans line");return[money(m[1]),money(m[2])]};
  await tab(page,"home");
  await page.waitForSelector("#view .hero");
  assert.equal(await page.locator(".hero .loanline").count(),0);
  const left0=await left();
  // turned on from the Loan page
  await tab(page,"loan");
  const sw=page.locator("input[data-loansin]");
  assert.equal(await sw.isChecked(),false);
  assert.match(await page.locator(".loansw").innerText(),/Off: loans don't change Left this month on Home/);
  await sw.click();
  await page.waitForSelector(".toast:has-text('Loans count in Left on Home')");
  assert.equal(await page.evaluate(()=>localStorage.getItem("mota-loans-in")),"1");
  assert.match(await page.locator(".loansw").innerText(),/On: a loan you take, and money paid back to you, adds to Left/);
  await tab(page,"home");
  await page.waitForSelector(".hero .loanline");
  const[in1,out1]=await line();
  assert.ok(Math.abs(await left()-(left0+in1-out1))<.005,"Left = earned − spent + came in − went out");
  // a loan given today takes it away from Left
  await page.evaluate(d=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc("loanLeft").set(
    {type:"loanOut",createdAt:Date.now(),date:d,amount:1234,desc:"",party:"Tamim",returnDate:"",settled:false}),T);
  await waitLeft(left0+in1-out1-1234);
  assert.deepEqual(await line(),[in1,out1+1234]);
  // money paid back on it today brings that much back
  await page.evaluate(d=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc("loanLeft").update({repayments:[{date:d,amount:234}]}),T);
  await waitLeft(left0+in1-out1-1000);
  assert.deepEqual(await line(),[in1+234,out1+1234]);
  // remembered after reload
  await page.reload();
  await page.waitForSelector(".hero .loanline");
  await waitLeft(left0+in1-out1-1000);
  // turned off: Left is earned − spent again, and the loan given today doesn't touch it
  await tab(page,"loan");
  await page.locator("input[data-loansin]").click();
  await page.waitForSelector(".toast:has-text('Loans left out of Left on Home')");
  assert.equal(await page.evaluate(()=>localStorage.getItem("mota-loans-in")),"0");
  await tab(page,"home");
  await waitLeft(left0);
  assert.equal(await page.locator(".hero .loanline").count(),0);
  await page.evaluate(()=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc("loanLeft").delete());
});

test("agent checks: month by month, where income comes from, entries written twice, spending that comes back every month",async()=>{
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  Object.assign(SCRIPT,{
    "Food e protimash koto khoroch hoy?":blank({action:"query",query_kind:"trend",category:"Food",period:"last_6_months"}),
    "ei bochor kar kach theke beshi income holo?":blank({action:"query",query_kind:"income_sources",period:"this_year"}),
    "kono entry ki duibar likhe felsi?":blank({action:"query",query_kind:"duplicates"}),
    "proti mash e ki ki subscription e taka jay?":blank({action:"query",query_kind:"regulars"})});
  await tab(page,"agent");
  await say("Food e protimash koto khoroch hoy?");
  let msg=await lastAgentMsg();
  assert.match(msg,/^Food, month by month:/);assert.equal((msg.match(/^• /gm)||[]).length,6);assert.match(msg,/\(so far\)/);
  await say("ei bochor kar kach theke beshi income holo?");
  assert.match(await lastAgentMsg(),/^Earned ৳[\d,.]+ this year from \d+ sources?:\n• /);
  await say("kono entry ki duibar likhe felsi?");
  assert.match(await lastAgentMsg(),/^(These might be written twice|Nothing looks written twice)/);
  await say("proti mash e ki ki subscription e taka jay?");
  assert.match(await lastAgentMsg(),/Spending that comes back almost every month|didn't find spending that comes back/);
  // the answers come with how they were worked out, and nothing was saved or changed
  assert.match(await page.locator(".msg.agent").last().locator(".basis").innerText(),/at least 3 of/);
  assert.equal(await page.locator(".preview").count(),0);
});
test("agent: a bill split with a friend, a message to ask for it back, money by account, and the last save taken back with Undo",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const agentSaid=t=>page.waitForFunction(t=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.includes(t)),t);
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const joy=d=>d.filter(x=>str(x.f.party)==="Joy"||str(x.f.desc)==="Kacchi");
  Object.assign(SCRIPT,{
    "aj Joy ar ami kacchi 900 khailam, ami dilam":blank({action:"split_expense",amount:900,people:"Joy",description:"Kacchi",expense_kind:"micro",date:"today"}),
    "Joy ke taka ferot chawar ekta message likhe dao":blank({action:"query",query_kind:"reminder_text",person:"Joy"}),
    "ei mashe kon account theke koto khoroch holo?":blank({action:"query",query_kind:"by_account",period:"this_month"}),
    "ekhon je ta save korla seta bhul, muche dao":blank({action:"undo_last"})});
  await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin});
  await tab(page,"agent");
  // split: my half is an expense, Joy's half is a loan to Joy, saved together
  await say("aj Joy ar ami kacchi 900 khailam, ami dilam");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/2 entries/);assert.match(prev,/Kacchi · ৳450/);assert.match(prev,/To Joy · Share · Kacchi · ৳450/);
  assert.match(prev,/৳900 split equally between you and Joy: ৳450 each\. You paid, so Joy's share is saved as money owed to you\./);
  await page.click("#agOk");
  let d=await until(d=>joy(d).length===2,"the split");
  assert.deepEqual(joy(d).map(x=>str(x.f.type)+" "+num(x.f.amount)).sort(),["loanOut 450","micro 450"]);
  // a message to ask for it back, copied with one tap
  await say("Joy ke taka ferot chawar ekta message likhe dao");
  assert.match(await lastAgentMsg(),/^Here's a message for Joy \(৳450 still owed to you\)/);
  await page.locator(".msg.agent").last().locator("[data-copy]").click();
  await page.waitForSelector(".toast:has-text('Message copied')");
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/^Joy, kemon achen\? \d+ \w+ e je ৳450 dhar nisilen, seta ekhono baki ache\./);
  await say("ei mashe kon account theke koto khoroch holo?");
  assert.match(await lastAgentMsg(),/^By account, this month:\n• /);
  // the last save comes back as a delete preview of both; Undo restores them
  await say("ekhon je ta save korla seta bhul, muche dao");
  await page.waitForSelector(".preview.del");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Delete 2 entries/);assert.match(prev,/The last thing I saved \(2 entries at once\)/);
  await page.click("#agOk");
  await page.waitForSelector(".toast.act:has-text('Deleted 2 entries')");
  await until(d=>joy(d).length===0,"the take-back");
  await page.click(".toast.act button");
  await until(d=>joy(d).length===2,"Undo");
});
test("agent: Enter starts a new line and only Send sends; two people's loans in one message are saved as one loan each",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const msg="loan create koro nayeem 6000 pay\njisan 7000 pay ajke oder theke ei taka loan nisi";
  // the model hands back only the first person, as a small model can
  SCRIPT[msg]=blank({action:"add_loan_taken",amount:6000,person:"Nayeem",date:"today"});
  await tab(page,"agent");
  const users=await page.locator(".msg.user").count(),h0=await page.locator("#agInput").evaluate(e=>e.offsetHeight);
  await page.fill("#agInput","loan create koro nayeem 6000 pay");
  await page.press("#agInput","Enter");
  await page.keyboard.type("jisan 7000 pay ajke oder theke ei taka loan nisi");
  assert.equal(await page.inputValue("#agInput"),msg);
  assert.equal(await page.locator(".msg.user").count(),users);   // nothing sent yet
  assert.ok(await page.locator("#agInput").evaluate(e=>e.offsetHeight)>h0);   // the box grows with the second line
  await page.click("#agSendBtn");
  await page.waitForSelector(".preview");
  assert.equal(await page.locator(".msg.user").last().innerText(),msg);   // the message keeps its two lines
  const prev=await page.locator(".preview").innerText();
  assert.match(prev,/2 entries/);assert.match(prev,/From Nayeem · ৳6,000/);assert.match(prev,/From Jisan · ৳7,000/);
  assert.match(prev,/Your message has 2 people, each with their own amount, so each gets their own entry\./);
  await page.click("#agOk");
  const d=await until(d=>d.filter(x=>str(x.f.type)==="loanIn"&&["Nayeem","Jisan"].includes(str(x.f.party))).length===2,"both loans");
  assert.deepEqual(d.filter(x=>str(x.f.type)==="loanIn"&&["Nayeem","Jisan"].includes(str(x.f.party))).map(x=>str(x.f.party)+" "+num(x.f.amount)+" "+str(x.f.source)).sort(),
    ["Jisan 7000 ai_agent","Nayeem 6000 ai_agent"]);
});
test("agent: seven loans with numbers in words; Gemini busy is tried again; one date answers every line and an amount is read on the phone without the AI; a line said again stays in the list",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  await page.evaluate(uid=>{const k="mota-agent-conn-"+uid,c=JSON.parse(localStorage.getItem(k)||"{}");c.engine="gemini";localStorage.setItem(k,JSON.stringify(c))},uid);
  const msg="লোন ক্রিয়েট করো যেখানে লিখবে নীরা ১৫ হাজার অপূর্ব ৫০০০ জিসান ২৫০০ চশমা তেরোশ ো আম্মু পনেরশো সুইটি আপু ৫০০ সাদাত ২৪ হাজার এইগুলা এড করে দেওয়া ল";
  // the model is sent the words as digits
  const seen=await page.evaluate(m=>MoTaAgent.normNumbers(m),msg);
  assert.match(seen,/নীরা 15000 অপূর্ব 5000 জিসান 2500 চশমা 1300 ো আম্মু 1500 সুইটি আপু 500 সাদাত 24000/);
  const people=[["নীরা",15000],["অপূর্ব",5000],["জিসান",2500],["চশমা",null],["আম্মু",1500],["সুইটি আপু",500],["সাদাত",24000]];
  // a small model can still miss one amount
  SCRIPT[seen]=blank({action:"add_many",items:people.map(([person,amount])=>({action:"add_loan_given",person,amount}))});
  SCRIPT["1500 ammu"]=blank({action:"add_loan_taken",person:"ammu",amount:1500});
  const ask=async re=>{await page.waitForFunction(s=>{const m=[...document.querySelectorAll(".msg.agent")].pop();return m&&new RegExp(s).test(m.textContent)},re.source);};
  const send=async t=>{await page.fill("#agInput",t);await page.click("#agSendBtn")};
  await tab(page,"agent");
  gemini.overload=1;let c0=gemini.calls;const m0=await page.locator("#agMsgs .msg").count();
  await send(msg);
  await ask(/^নীরা ৳15,000 — Which date\?/);
  assert.equal(gemini.calls-c0,2,"busy once, asked again on its own");
  const said=await page.locator("#agMsgs .msg").evaluateAll((l,m0)=>l.slice(m0).map(e=>e.textContent).join("\n"),m0);
  assert.doesNotMatch(said,/free limit|busy right now/);
  c0=gemini.calls;
  await send("সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ");
  await ask(/^চশমা — How much was it\?/);
  assert.equal(gemini.calls,c0,"the date was read on the phone");
  // "1500 ammu": the model makes it a new loan, but it fills আম্মু's line and the list stays
  await send("1500 ammu");
  await ask(/^চশমা — How much was it\?/);
  assert.equal(gemini.calls,c0+1);c0=gemini.calls;
  await send("তেরশো টাকা");
  await page.waitForSelector(".preview");
  assert.equal(gemini.calls,c0,"the amount was read on the phone");
  const prev=await page.locator(".preview").innerText(),day=await page.evaluate(()=>MoTaAgent.dateIn("নভেম্বর ১০",MoTaAgent.localToday()));
  assert.match(prev,/7 entries/);
  for(const[n,a]of people)assert.match(prev,new RegExp("To "+n+" · ৳"+(a||1300).toLocaleString("en-IN")));
  assert.match(day,/-11-10$/);assert.match(prev,/Date\s+.*\b10 Nov/);
  if(process.env.MOTA_SHOTS){await page.locator(".preview").scrollIntoViewIfNeeded();await page.waitForTimeout(400);await page.screenshot({path:path.join(process.env.MOTA_SHOTS,"words-loans.png")})}
  await page.click("#agNo");
});
test("agent: a month report, can I afford it, the last time, and the same entry added again",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const sing=d=>d.filter(x=>str(x.f.desc)==="Singara");
  Object.assign(SCRIPT,{
    "aj singara 40":blank({action:"add_expense",amount:40,description:"Singara",expense_kind:"micro",date:"today"}),
    "singara ta abar dao":blank({action:"repeat_entry",target_type:"expense",target_text:"singara"}),
    "last kobe singara khailam?":blank({action:"query",query_kind:"last_time",target_text:"singara",target_type:"expense"}),
    "ei mash er report dao":blank({action:"query",query_kind:"month_report",period:"this_month"}),
    "5000 takar jacket kinle ki hobe?":blank({action:"query",query_kind:"can_afford",amount:5000,description:"Jacket",category:"Shopping"})});
  await tab(page,"agent");
  await say("aj singara 40");
  await page.click("#agOk");
  await until(d=>sing(d).length===1,"the singara");
  // the same again: a preview that says what it copies, then a second one
  await say("singara ta abar dao");
  const prev=await page.locator(".preview").innerText();
  assert.match(prev,/Singara/);assert.match(prev,/A copy of \d+ \w+ · Singara · ৳40\./);
  await page.click("#agOk");
  const d=await until(d=>sing(d).length===2,"the copy");
  assert.deepEqual(sing(d).map(x=>str(x.f.type)+" "+num(x.f.amount)+" "+str(x.f.source)),["micro 40 ai_agent","micro 40 ai_agent"]);
  await page.waitForTimeout(300);
  assert.doesNotMatch(await lastAgentMsg(),/Heads-up/,"a copy asked for isn't called twice; its preview already said so");
  await say("last kobe singara khailam?");
  assert.match(await lastAgentMsg(),/^Last time: \d+ \w+ · Singara · ৳40 \(today\)\.\nBefore that: \d+ \w+ ৳40\./);
  await say("ei mash er report dao");
  const rep=await lastAgentMsg();
  assert.match(rep,/^\w+ \d{4}, so far \(\d+ of \d+ days\):\nEarned ৳[\d,.]+ · Spent ৳[\d,.]+ \(micro/);assert.match(rep,/Where it went: /);
  await say("5000 takar jacket kinle ki hobe?");
  const aff=await lastAgentMsg();
  assert.match(aff,/^Jacket for ৳5,000 now:/);
  assert.match(aff.split("\n").filter(l=>!/^(•|Based|Worked)/.test(l)).at(-1),/^(Yes, you can afford it\.|You can pay for it|Not right now: |It would put)/);
  assert.equal(await page.locator(".preview").count(),0);   // a question saves nothing
  // the same thing said again without asking for a copy: saved, then a heads-up that it was already there
  await say("aj singara 40");await page.click("#agOk");
  await until(d=>sing(d).length===3,"the third singara");
  await page.waitForSelector(".msg.agent:has-text('Heads-up: Entered twice? “Singara” ৳40 was already added today.')");
  assert.match(await lastAgentMsg(),/If it was a mistake, say “last ta undo koro”\.$/);
});
test("agent: a project named in Bangla is deleted, this month's projects together, loans cut against each other, a statement file, the shape of spending and where to spend less",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const sri=d=>d.filter(x=>str(x.f.type)==="project"&&str(x.f.name)==="Srimangal trip");
  const tan=d=>d.filter(x=>str(x.f.party)==="Tanvir");
  Object.assign(SCRIPT,{
    "notun project Srimangal trip, Nayeem ar Jisan":blank({action:"add_project",project:"Srimangal trip",people:"Nayeem, Jisan"}),
    "Srimangal trip e hotel 3000 Nayeem dise aj":blank({action:"add_project_cost",amount:3000,project:"Srimangal trip",category:"Food",description:"Hotel",paid_by:"Nayeem",date:"today"}),
    "এই মাসের যতগুলো প্রজেক্ট ক্রিয়েট করা আছে সেগুলো ডিলিট কর":blank({action:"bulk_delete",target_type:"project",period:"this_month"}),
    "শ্রীমঙ্গলের প্রজেক্টটা ডিলিট করে দাও":blank({action:"delete_entry",target_type:"project",target_text:"শ্রীমঙ্গল"}),
    "aj Tanvir ke 2000 dhar dilam":blank({action:"add_loan_given",amount:2000,person:"Tanvir",date:"today"}),
    "aj Tanvir theke 800 dhar nilam":blank({action:"add_loan_taken",amount:800,person:"Tanvir",date:"today"}),
    "Tanvir ar amar dhar kata-kati koro":blank({action:"offset_loans",person:"Tanvir"}),
    "ei mash er hisab CSV file e dao":blank({action:"download",format:"csv",period:"this_month"}),
    "kon din beshi khoroch hoy?":blank({action:"query",query_kind:"spending_pattern"}),
    "kivabe khoroch komabo?":blank({action:"query",query_kind:"save_tips"})});
  await tab(page,"agent");
  await say("notun project Srimangal trip, Nayeem ar Jisan");
  await page.click("#agOk");
  await until(d=>sri(d).length===1,"the project");
  await say("Srimangal trip e hotel 3000 Nayeem dise aj");
  await page.click("#agOk");
  await until(d=>sri(d).length===1&&(sri(d)[0].f.items?.arrayValue?.values||[]).length===1,"its cost");
  // all of this month's projects: shown with their costs, then cancelled, so nothing goes
  await say("এই মাসের যতগুলো প্রজেক্ট ক্রিয়েট করা আছে সেগুলো ডিলিট কর");
  let prev=await page.locator(".preview").innerText();
  assert.match(prev,/Delete \d+ projects?/);assert.match(prev,/Srimangal trip/);assert.match(prev,/Their costs/);
  const projects=(await all()).filter(x=>str(x.f.type)==="project").length;
  await page.click("#agNo");
  assert.equal((await all()).filter(x=>str(x.f.type)==="project").length,projects);
  // the name written in Bangla letters finds the project written in English letters
  await say("শ্রীমঙ্গলের প্রজেক্টটা ডিলিট করে দাও");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Delete project/);assert.match(prev,/Srimangal trip/);
  await page.click("#agOk");
  await until(d=>sri(d).length===0,"the delete");
  // loans both ways with Tanvir, cut against each other
  await say("aj Tanvir ke 2000 dhar dilam");await page.click("#agOk");
  await say("aj Tanvir theke 800 dhar nilam");await page.click("#agOk");
  await until(d=>tan(d).length===2,"Tanvir's loans");
  await say("Tanvir ar amar dhar kata-kati koro");
  prev=await page.locator(".preview").innerText();
  assert.match(prev,/Loans cut against each other/);assert.match(prev,/৳800 less, no money moves/);
  assert.match(prev,/Tanvir owes you ৳2,000 and you owe Tanvir ৳800\./);
  await page.click("#agOk");
  const d=await until(d=>tan(d).every(x=>(x.f.repayments?.arrayValue?.values||[]).length===1),"both repayments");
  assert.deepEqual(tan(d).map(x=>str(x.f.type)+" "+num(x.f.amount)+" repaid "+num(x.f.repayments.arrayValue.values[0].mapValue.fields.amount)).sort(),
    ["loanIn 800 repaid 800","loanOut 2000 repaid 800"]);
  // a statement file: the History page for this month, downloaded as asked
  const[dl]=await Promise.all([page.waitForEvent("download"),say("ei mash er hisab CSV file e dao")]);
  assert.match(dl.suggestedFilename(),/^MoTa statement - .*\.csv$/);
  assert.match(fs.readFileSync(await dl.path(),"utf8"),/Tanvir/);
  assert.match(await page.locator(".toast").last().innerText(),/Excel \(CSV\) downloaded/);
  // questions: answers only, nothing saved
  await tab(page,"agent");
  await say("kon din beshi khoroch hoy?");
  assert.match(await lastAgentMsg(),/^Your spending in the last 3 months \(since \d+ \w+\), \d+ days:\nAbout ৳[\d,]+ a day in all/);
  await say("kivabe khoroch komabo?");
  assert.match(await lastAgentMsg(),/^(Where you could spend less \(from the last \d+ days\):|I need some of your expenses|Your spending looks steady)/);
  assert.equal(await page.locator(".preview").count(),0);
});
test("agent: What I can do lists every ability by group, finds one by a word, and an example goes into the message box without sending",async()=>{
  const{ABILITIES}=require("../agent/core.js");
  const shots=process.env.MOTA_SHOTS,shot=n=>page.screenshot({path:path.join(shots,n+".png")});
  await tab(page,"agent");
  if(shots)for(let i=0;i<12&&await page.evaluate(()=>document.body.scrollHeight<innerHeight+700);i++){   // run alone: a chat long enough to scroll
    await page.fill("#agInput","test "+i);await page.click("#agSendBtn");await page.waitForFunction(()=>!document.querySelector(".msg.typing"))}
  // in the top bar: there at the end of a long chat, in one line with the theme button, at 390 and 360 wide; only on the Agent page
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(300);
  assert.ok(await page.evaluate(()=>scrollY>200),await page.evaluate(()=>JSON.stringify({y:scrollY,h:document.body.scrollHeight,ih:innerHeight,n:document.querySelectorAll(".msg").length})));
  const inBar=async()=>{const hb=await page.locator("header").boundingBox(),tb=await page.locator("#me").boundingBox(),lb=await page.locator("header .logo").boundingBox();
    const cb=await page.locator("#agCan").boundingBox(),sb=await page.locator("#agConnect").boundingBox();
    assert.ok(hb.height<70,"the top bar stays one line: "+hb.height+" "+await page.evaluate(()=>JSON.stringify([...document.querySelectorAll("header .wrap>*")].filter(e=>!e.hidden).map(e=>[e.className||e.id,Math.round(e.getBoundingClientRect().width)]).concat([["wrap",document.querySelector("header .wrap").clientWidth,getComputedStyle(document.querySelector("header .wrap")).paddingLeft],["font",getComputedStyle(document.querySelector("#agCan")).fontFamily]]))));
    for(const b of[cb,sb])assert.ok(b.y>=hb.y&&b.y+b.height<=hb.y+hb.height&&Math.abs((b.y+b.height/2)-(tb.y+tb.height/2))<2,JSON.stringify([hb,tb,b]));
    assert.ok(cb.x>lb.x+lb.width&&sb.x+sb.width<=tb.x,JSON.stringify([lb,cb,sb,tb]))};
  await inBar();
  if(shots)await shot("agent-scrolled");
  await page.setViewportSize({width:360,height:780});await page.waitForTimeout(200);
  await inBar();
  if(shots)await shot("agent-360");
  await page.setViewportSize({width:390,height:844});
  await tab(page,"home");assert.ok(await page.locator("#hdAg").isHidden());
  await tab(page,"agent");assert.ok(await page.locator("#hdAg").isVisible());
  const users=await page.locator(".msg.user").count();
  await page.fill("#agInput","");
  await page.click("#agCan");
  const sh=page.locator(".sheet.abil");
  await sh.waitFor();
  assert.equal(await sh.locator("h1").innerText(),"What I can do");
  assert.deepEqual(await sh.locator(".abg h2").allInnerTexts(),ABILITIES.map(g=>g.group));
  assert.equal(await sh.locator(".abi").count(),ABILITIES.reduce((n,g)=>n+g.items.length,0));
  if(shots){await page.waitForSelector("#modal .overlay.still");await page.waitForTimeout(700);await shot("abilities");
    await sh.locator(".abg").nth(3).scrollIntoViewIfNeeded();await page.waitForTimeout(300);await shot("abilities-2");
    await sh.locator("#abq").fill("loan");await page.waitForTimeout(200);await shot("abilities-loan");await sh.locator("#abq").fill("")}
  // a word finds it; two words narrow it down; nothing found says so
  await sh.locator("#abq").fill("pdf");
  assert.deepEqual(await sh.locator(".abi:visible .t").allInnerTexts(),["Download a statement"]);
  await sh.locator("#abq").fill("loan rahim");
  assert.ok((await sh.locator(".abi:visible .t").allInnerTexts()).includes("Cut loans against each other"));
  await sh.locator("#abq").fill("xyzq");
  assert.equal(await sh.locator(".abi:visible").count(),0);assert.ok(await sh.locator(".mnone").isVisible());
  await sh.locator("#abq").fill("");
  // the groups as buttons along the top: All first and pressed; one group shows only its abilities, and the search looks in it
  assert.deepEqual((await sh.locator(".abt").allInnerTexts()).map(t=>t.replace(/\s*\d+$/,"")),["All",...ABILITIES.map(g=>g.group)]);
  assert.equal(await sh.locator(".abt[data-abg=all]").getAttribute("aria-pressed"),"true");
  const loans=ABILITIES.find(g=>g.key==="loans");
  await sh.locator(".abt[data-abg=loans]").click();
  assert.equal(await sh.locator(".abt[data-abg=loans]").getAttribute("aria-pressed"),"true");
  assert.equal(await sh.locator(".abt[data-abg=all]").getAttribute("aria-pressed"),"false");
  assert.deepEqual(await sh.locator(".abg:visible h2").allInnerTexts(),[loans.group]);
  assert.deepEqual(await sh.locator(".abi:visible .t").allInnerTexts(),loans.items.map(x=>x.t));
  if(shots){await page.waitForTimeout(400);await shot("abilities-group")}
  await sh.locator("#abq").fill("pdf");
  assert.equal(await sh.locator(".abi:visible").count(),0);
  assert.equal(await sh.locator(".mnone").innerText(),"Nothing in this group matches. Tap All to look everywhere.");
  await sh.locator(".abt[data-abg=all]").click();
  assert.deepEqual(await sh.locator(".abi:visible .t").allInnerTexts(),["Download a statement"]);
  // far down the list, a group button goes back up to where that group starts
  await sh.locator("#abq").fill("");await sh.evaluate(el=>el.scrollTop=2500);await page.waitForTimeout(100);
  await sh.locator(".abt[data-abg=add]").click();
  const top=await sh.evaluate(el=>({h:el.querySelector(".abg:not([hidden]) h2").getBoundingClientRect().top-el.querySelector(".abtabs").getBoundingClientRect().bottom,s:el.scrollTop}));
  assert.ok(top.h>=0&&top.h<40,JSON.stringify(top));
  await sh.locator(".abt[data-abg=all]").click();
  await sh.locator("#abq").fill("");
  assert.equal(await sh.locator(".abi:visible").count(),ABILITIES.reduce((n,g)=>n+g.items.length,0));
  // they stay at the top while the list scrolls
  await sh.evaluate(el=>el.scrollTop=1500);await page.waitForTimeout(100);
  const tb=await sh.locator(".abtabs").boundingBox(),sb=await sh.boundingBox();
  assert.ok(Math.abs(tb.y-sb.y)<2,JSON.stringify([tb,sb]));
  assert.match(await sh.locator(".abtabs").getAttribute("class"),/\bstuck\b/);
  if(shots)await shot("abilities-stuck");
  await sh.evaluate(el=>el.scrollTop=0);await page.waitForTimeout(100);
  assert.doesNotMatch(await sh.locator(".abtabs").getAttribute("class"),/\bstuck\b/);
  // an example goes into the box, to change and send; nothing is sent yet
  await sh.locator(".chip[data-try='kivabe khoroch komabo?']").click();
  await page.waitForFunction(()=>!document.querySelector("#modal .overlay"));
  assert.equal(await page.inputValue("#agInput"),"kivabe khoroch komabo?");
  assert.equal(await page.locator(".msg.user").count(),users);
  assert.ok(await page.evaluate(()=>document.activeElement&&document.activeElement.id==="agInput"));
  await page.fill("#agInput","");
  if(shots){   // the other theme too
    await settings(page);await page.click(".mgrp [data-theme-to=orange]");await page.waitForTimeout(1500);await tab(page,"agent");await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(300);await shot("agent-scrolled-theme2");
    await page.click("#agCan");await page.waitForSelector("#modal .overlay.still");await page.waitForTimeout(700);await shot("abilities-theme2");
    await page.click("#modal [data-close]");await page.waitForFunction(()=>!document.querySelector("#modal .overlay"));await settings(page);await page.click(".mgrp [data-theme-to=olive]");await page.waitForTimeout(1500);await tab(page,"agent")}
});
test("projects: one cost paid by several people; tap the names, write each part, the hint adds them up, and who pays whom follows",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const str=f=>f&&f.stringValue,flat=s=>s.replace(/\s+/g," ").trim();
  const club=d=>d.find(x=>str(x.f.type)==="project"&&str(x.f.name)==="Lunch club");
  const paid=d=>(club(d)?.f.items?.arrayValue?.values||[]).map(v=>str(v.mapValue.fields.label)+": "+str(v.mapValue.fields.paidBy));
  Object.assign(SCRIPT,{
    "notun project Lunch club, Nayeem, Noman, Jisan":blank({action:"add_project",project:"Lunch club",people:"Nayeem, Noman, Jisan"}),
    "Lunch club e dinner 900, Noman 500 ar Nayeem 400 dise":blank({action:"add_project_cost",amount:900,project:"Lunch club",category:"Food",paid_by:"Noman 500, Nayeem 400",description:"Dinner"})});
  await tab(page,"agent");
  await say("notun project Lunch club, Nayeem, Noman, Jisan");await page.click("#agOk");
  await until(d=>club(d),"the project");
  // by the agent: the preview shows each part
  await say("Lunch club e dinner 900, Noman 500 ar Nayeem 400 dise");
  assert.match(flat(await page.locator(".preview").innerText()),/Paid by Noman ৳500 · Nayeem ৳400/);
  await page.click("#agOk");
  await until(d=>paid(d).length===1,"the dinner");
  // by the form: tap two names, the hint shows equal parts; write one part and the other takes the rest
  await goTab(page,"project");await page.click("[data-open]:has-text('Lunch club')");
  await page.click(".psec [data-addcost]");await page.waitForSelector("#f-cat");
  await page.click(`.qchips .chip[data-fill=f-cat]:text-is("Food")`);await page.fill("#f-label","Lunch");await page.fill("#f-amount","800");
  assert.match(await page.textContent("#paidHint"),/^Tap who paid\. Paid in parts\?/);
  await page.click(`.qchips .chip[data-payer]:text-is("Noman")`);
  assert.equal(await page.inputValue("#f-paid"),"Noman");assert.equal(await page.textContent("#paidHint"),"Noman paid all ৳800.");
  await page.click(`.qchips .chip[data-payer]:text-is("Nayeem")`);
  assert.equal(await page.inputValue("#f-paid"),"Noman, Nayeem");
  assert.equal(await page.textContent("#paidHint"),"Noman ৳400 · Nayeem ৳400 (shared equally). Write amounts if it wasn't equal.");
  assert.equal(await page.getAttribute(`.qchips .chip[data-payer="Nayeem"]`,"aria-pressed"),"true");
  await page.fill("#f-paid","Noman 500, Nayeem");
  assert.equal(await page.textContent("#paidHint"),"Noman ৳500 · Nayeem ৳300 (the rest)");
  if(process.env.MOTA_SHOTS){await page.waitForTimeout(500);await page.screenshot({path:path.join(process.env.MOTA_SHOTS,"cost-payers.png")})}
  // parts that don't add up are stopped
  await page.fill("#f-paid","Noman 500, Nayeem 200");
  assert.match(await page.textContent("#paidHint"),/^The parts add up to ৳700, but the cost is ৳800\./);
  await page.click("#frm button[type=submit]");
  assert.match(await page.textContent("#ferr"),/^The parts add up to ৳700/);
  await page.fill("#f-paid","Noman 500, Nayeem 300");await page.click("#frm button[type=submit]");
  await page.waitForSelector(".rl:has-text('Lunch')");
  const d=await until(d=>paid(d).length===2,"the lunch");
  assert.deepEqual(paid(d),["Dinner: Noman 500, Nayeem 400","Lunch: Noman 500, Nayeem 300"]);
  assert.equal(flat(await page.locator(".rl:has-text('Lunch') .s").innerText()),"Noman ৳500, Nayeem ৳300");
  // 1,700 shared by three (৳566.66 or ৳566.67 each). Noman paid 1,000, Nayeem 700, Jisan nothing
  assert.equal(await person(page,"Noman"),"Noman gets ৳433.33 paid ৳1,000");
  assert.equal(await person(page,"Nayeem"),"Nayeem gets ৳133.34 paid ৳700");
  assert.equal(await person(page,"Jisan"),"Jisan owes ৳566.67 paid ৳0");
  const settle=flat(await page.locator(".psec:has-text('Settle up')").innerText());
  assert.match(settle,/Jisan pays Noman ৳433\.33/);assert.match(settle,/Jisan pays Nayeem ৳133\.34/);
  if(process.env.MOTA_SHOTS){await page.locator(".psec.ppl").scrollIntoViewIfNeeded();await page.waitForTimeout(400);await page.screenshot({path:path.join(process.env.MOTA_SHOTS,"cost-settle.png")})}
  // tapping a name again takes it off
  await page.click(".rl:has-text('Lunch')");await page.waitForSelector("#f-paid");
  assert.equal(await page.getAttribute(`.qchips .chip[data-payer="Noman"]`,"aria-pressed"),"true");
  await page.click(`.qchips .chip[data-payer]:text-is("Nayeem")`);assert.equal(await page.inputValue("#f-paid"),"Noman 500");
  assert.match(await page.textContent("#paidHint"),/^Noman paid ৳500 of ৳800\./);
  await page.click("#modal [data-close]");await page.waitForFunction(()=>!document.querySelector("#modal .overlay"));
});
test("every card opens out of what was tapped, like the floating Add: Add cost up top, a cost, Edit, Add income, the floating button, the top bar, More",async()=>{
  // the sheet's first frame (moved and clipped) is exactly the tapped thing's box, then it grows into place
  const opensFrom=async sel=>{
    // the tapped thing's box at the moment of the tap (the click may scroll the page first)
    await page.evaluate(()=>{if(!window.__tapOn){window.__tapOn=1;document.addEventListener("click",e=>{const b=e.target.closest("button,a,[role=button],summary");
      if(b){const x=b.getBoundingClientRect();window.__tapR=[x.left,x.top,x.right,x.bottom]}},true)}window.__tapR=null});
    await page.locator(sel).first().click();await page.waitForSelector("#modal .overlay:not(.closing) .sheet");
    const got=await page.evaluate(async()=>{const r=window.__tapR,sh=document.querySelector("#modal .overlay:not(.closing) .sheet"),a=sh.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.clipPath));
      if(!a)return {why:"it rose from the bottom instead"};
      const k=a.effect.getKeyframes()[0],n=s=>(String(s).match(/-?[\d.]+(?:e-?\d+)?px/g)||[]).map(parseFloat);await a.finished;
      // inset() may come back shortened, like "inset(199px 17px 398px)"
      const q=n(String(k.clipPath).split(" round ")[0]),t=q[0],ri=q[1]??t,bo=q[2]??t,l=q[3]??ri;
      const b=sh.getBoundingClientRect(),[dx=0,dy=0]=n(k.transform),v=[b.left+dx+l,b.top+dy+t,b.right+dx-ri,b.bottom+dy-bo];
      return {ok:!!r&&v.every((x,i)=>Math.abs(x-r[i])<1.5),v,r,dy,k:[k.transform,k.clipPath]}});
    assert.ok(got.ok,sel+" "+JSON.stringify(got));
    await page.keyboard.press("Escape");await page.waitForFunction(()=>!document.querySelector("#modal .overlay"));
    return got};
  await page.evaluate(()=>scrollTo(0,0));
  await opensFrom(".psec [data-addcost]");     // the one that used to rise from the bottom
  await opensFrom(".rl:has-text('Lunch')");
  await opensFrom("[data-editproj]");
  await opensFrom(".pjend [data-addinc]");
  await tab(page,"agent");await page.waitForSelector("#hdAg:not([hidden])");
  // the top bar sits above where any sheet ends up, so the sheet starts moved up over the button
  assert.ok((await opensFrom("#agCan")).dy<0);assert.ok((await opensFrom("#agConnect")).dy<0);
  await settings(page);await opensFrom("[data-more='feat:']");
});
test("agent: delete all of one kind or everything, after a question when \"all\" wasn't said; two taps, a backup first, and Undo brings it all back",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const all=()=>firestoreDocs(uid);
  const until=async(fn,what)=>{for(let i=0;i<80;i++){const d=await all();if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const say=async t=>{const n=await page.locator(".msg.agent:not(.typing)").count();await page.fill("#agInput",t);await page.click("#agSendBtn");
    await page.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n)};
  const agentSaid=t=>page.waitForFunction(t=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.includes(t)),t);
  const str=f=>f&&f.stringValue,flat=s=>s.replace(/\s+/g," ").trim();
  const costs=d=>(d.find(x=>str(x.f.type)==="project"&&str(x.f.name)==="Lunch club")?.f.items?.arrayValue?.values||[]).length;
  Object.assign(SCRIPT,{
    "Lunch club er sob cost delete koro":blank({action:"bulk_delete",target_type:"project_cost",project:"Lunch club",period:"all"}),
    "data gula delete koro":blank({action:"bulk_delete",target_type:"all"}),
    "যত ডাটা আছে সবগুলো ডিলিট করে দাও":blank({action:"bulk_delete",target_type:"all",period:"all"})});
  await tab(page,"agent");
  const n0=(await all()).length;assert.ok(n0>0);
  // all of a project's costs: the first tap asks for a second
  await say("Lunch club er sob cost delete koro");
  assert.match(flat(await page.locator(".preview").innerText()),/Delete all 2 project costs ?, not deleted yet Which All of them/);
  await page.click("#agOk");assert.equal(flat(await page.textContent("#agOk")),"Tap again to delete");
  assert.equal(costs(await all()),2,"nothing is deleted on the first tap");
  await page.click("#agOk");await until(d=>costs(d)===0,"the costs gone");
  await page.click(".toast button:has-text('Undo')");await until(d=>costs(d)===2,"the costs back");
  // everything, without saying "all": it asks first, and offers a backup
  await say("data gula delete koro");
  assert.match(await lastAgentMsg(),/^Delete everything in MoTa\?/);
  await page.click(".chip[data-choice='all']");await page.waitForSelector(".preview");
  const prev=flat(await page.locator(".preview").innerText());
  assert.match(prev,new RegExp("Delete everything: "+n0+" "+(n0===1?"entry":"entries")+" ?, not deleted yet Which Everything What "));
  assert.match(prev,/Everything saved in MoTa goes/);
  const[dl]=await Promise.all([page.waitForEvent("download"),page.click("#agBackup")]);
  assert.match(dl.suggestedFilename(),/\.json$/);
  if(process.env.MOTA_SHOTS){await page.locator(".preview").scrollIntoViewIfNeeded();await page.click("#agOk");await page.waitForTimeout(500);
    await page.screenshot({path:path.join(process.env.MOTA_SHOTS,"delete-all.png")})}
  await page.click("#agNo");
  // said with সব: straight to the preview; two taps; all of it goes; Undo puts it all back
  await say("যত ডাটা আছে সবগুলো ডিলিট করে দাও");
  await page.click("#agOk");await page.click("#agOk");
  await until(d=>d.length===0,"everything deleted");
  await agentSaid("Deleted ✓ everything: "+n0+" "+(n0===1?"entry":"entries")+".");
  await page.click(".toast button:has-text('Undo')");
  await until(d=>d.length===n0,"everything back");
});
test("plans: a budget set in the app with a heads-up at 80% and over the limit; a savings goal with progress, a month's share and a finish",async()=>{
  const uid=await page.evaluate(()=>firebase.auth().currentUser.uid);
  const until=async(fn,what)=>{for(let i=0;i<60;i++){const d=await firestoreDocs(uid);if(fn(d))return d;await page.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const today=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")});
  const closed=()=>page.waitForSelector("#modal .overlay",{state:"detached"});
  await tab(page,"home");
  // More › Budgets: with budgets it goes to them on Home (else it starts one); a kind that has one can't be picked twice
  const foodHas=(await firestoreDocs(uid)).some(x=>str(x.f.type)==="budget"&&str(x.f.name)==="Food");
  await tab(page,"more");
  await page.click("[data-more='bud:']");await page.waitForTimeout(700);
  if(!await page.locator("#frm [data-bcat]").count()){await closed();await page.click("#budgets [data-addbud]")}
  await page.waitForSelector("#frm [data-bcat]");
  assert.equal(await page.locator("[data-bcat='Food']").isDisabled(),foodHas);
  await page.click("[data-bcat='Health']");
  await page.click("#frm button[type=submit]");
  assert.match(await page.textContent("#ferr"),/monthly limit/);
  await page.fill("#f-amount","1000");
  assert.match(await page.textContent("#budHint"),/Spent on Health this month: ৳0 · 0%/);
  await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector(".toast:has-text('Health budget set')");
  let d=await until(d=>d.some(x=>str(x.f.type)==="budget"&&str(x.f.name)==="Health"),"the Health budget");
  assert.equal(num(d.find(x=>str(x.f.name)==="Health").f.amount),1000);
  if(!await page.locator("#budgets").count()){await page.waitForSelector("[data-more='bud:']:has-text('1 set')");await tab(page,"home")}   // the first one is set from More, whose row now shows it
  await page.waitForSelector("#budgets .item.bud:has-text('Health')");
  // an expense in that kind takes it to 85%: a heads-up after the "Added"
  await goTab(page,"expense");await add(page,"expense");await page.waitForSelector("#frm #f-expr");
  await page.fill("#f-desc","Napa");
  assert.match(await page.textContent("#catHint"),/Tap one so it counts/);
  await page.fill("#f-desc","Medicine for fever");
  assert.match(await page.textContent("#catHint"),/Looks like Health/);
  await page.click("[data-ecat='Health']");
  assert.equal(await page.getAttribute("[data-ecat='Health']","aria-pressed"),"true");
  assert.match(await page.textContent("#catHint"),/Counts in your Health budget/);
  await page.fill("#f-expr","850");await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector(".toast:has-text('Health budget: 85% used, ৳150 left')");
  d=await until(d=>d.some(x=>str(x.f.desc)==="Medicine for fever"),"the expense");
  assert.equal(str(d.find(x=>str(x.f.desc)==="Medicine for fever").f.cat),"Health");
  // read from its description, no tap: past the limit
  await add(page,"expense");await page.waitForSelector("#frm #f-expr");
  await page.fill("#f-desc","Doctor visit");await page.fill("#f-expr","200");await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector(".toast:has-text('Health budget is used up: over by ৳50')");
  // Home: over the limit, in its colour; tap it to change the amount, then delete it with Undo
  await tab(page,"home");
  const row=page.locator("#budgets .item.bud:has-text('Health')");
  await row.waitFor();
  assert.match(await row.innerText(),/৳50 over[\s\S]*৳1,050 of ৳1,000 · Over the limit[\s\S]*105%/);
  await row.click();await page.waitForSelector("#frm #f-amount");
  assert.equal(await page.inputValue("#f-amount"),"1000");
  await page.fill("#f-amount","1500");await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector("#budgets .item.bud:has-text('Health'):has-text('of ৳1,500')");
  assert.match(await row.innerText(),/৳450 left[\s\S]*70%/);
  assert.doesNotMatch(await row.innerText(),/limit/,"under 80%: no warning");
  await row.click();await page.waitForSelector("#delBtn");
  await page.click("#delBtn");await page.click("#delBtn");await closed();
  await page.waitForSelector(".toast.act:has-text('Budget deleted')");
  await page.waitForSelector("#budgets .item.bud:has-text('Health')",{state:"detached"});
  await page.click(".toast.act button");
  await page.waitForSelector("#budgets .item.bud:has-text('Health')");
  // a savings goal: More › Goals starts one when there are none
  await openMore(page,"goal:");await page.waitForSelector("#frm #d-amt");
  await page.click("[data-fill='f-name']:text-is('Laptop')");
  assert.equal(await page.inputValue("#f-name"),"Laptop");
  await page.fill("#f-amount","12000");
  const [y,m]=today.split("-").map(Number),by=new Date(y,m+1,15),byStr=by.getFullYear()+"-"+String(by.getMonth()+1).padStart(2,"0")+"-15";
  await page.fill("#f-date",byStr);
  await page.fill("#d-amt","3000");await page.click("#d-add");
  assert.match(await page.textContent("#deps"),/৳3,000/);
  assert.match(await page.textContent("#d-sum"),/Saved ৳3,000 \(25%\) · ৳9,000 to go · ৳3,000 a month to reach it by/);
  assert.equal(await page.getAttribute("#d-bar","aria-label"),"25% saved");
  await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector(".toast:has-text('Goal added')");
  d=await until(d=>d.some(x=>str(x.f.type)==="goal"),"the goal");
  const g=d.find(x=>str(x.f.type)==="goal").f;
  assert.deepEqual([str(g.name),num(g.amount),str(g.date),g.deposits.arrayValue.values.length],["Laptop",12000,byStr,1]);
  await tab(page,"home");
  const goal=page.locator("#goals .item.goal:has-text('Laptop')");await goal.waitFor();
  assert.equal(await goal.locator(".gring").getAttribute("aria-label"),"25% saved");
  assert.match(await goal.innerText(),/25%\s*৳3,000\s*of ৳12,000[\s\S]*৳3,000 a month to reach it by/);
  assert.equal(await goal.locator(".jar g").count(),6,"a quarter of the way: a quarter of the 25 coins");
  // the rest put aside: reached, with confetti
  await goal.click();await page.waitForSelector("#frm #d-amt");
  await page.fill("#d-amt","9000");
  await page.click("#frm button[type=submit]");await closed();
  await page.waitForSelector(".toast:has-text('You reached Laptop')");
  await page.waitForSelector("#goals .item.goal:has-text('Reached')");
  assert.equal(await goal.locator(".gring").getAttribute("aria-label"),"100% saved");
  await page.waitForFunction(()=>[...document.querySelectorAll("#goals .jar")].some(j=>j.querySelectorAll("g").length===25));   // full, once the coins are in
  d=await until(d=>{const x=d.find(x=>str(x.f.type)==="goal");return x&&x.f.deposits.arrayValue.values.length===2},"the second deposit");
  // a deposit can be taken out again, then the goal deleted
  await goal.click();await page.waitForSelector("[data-rmdep='1']");
  await page.click("[data-rmdep='1']");
  assert.match(await page.textContent("#d-sum"),/25%/);
  await page.click("#delBtn");await page.click("#delBtn");await closed();
  await page.waitForSelector(".toast.act:has-text('Goal deleted')");
  await until(d=>!d.some(x=>str(x.f.type)==="goal"),"the goal gone");
  await page.waitForSelector("[data-addgoal]");
});
test("app lock: a PIN typed twice, the lock on reload and when coming back, wrong PINs, fingerprint, turning it off, and Forgot PIN signs out",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  // a phone with a fingerprint reader
  const cdp=await ctx.newCDPSession(p);await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator",{options:{protocol:"ctap2",transport:"internal",hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
  await p.goto(origin+"/?emulators");await signIn(p,"lockie");
  const isLocked=()=>p.evaluate(()=>document.documentElement.classList.contains("locked"));
  const closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  // the PIN is checked against its hash, which takes a moment
  const ferr=re=>p.waitForFunction(re=>new RegExp(re).test(document.querySelector("#ferr").textContent),re.source);
  assert.equal(await moreVal(p,"lock:"),"Off");
  await openMore(p,"lock:");await p.waitForSelector("#frm #l-new");
  await p.fill("#l-new","12");await p.fill("#l-again","12");await p.click("#frm button[type=submit]");
  assert.match(await p.textContent("#ferr"),/4 to 6 digits/);
  await p.fill("#l-new","2468");await p.fill("#l-again","2469");await p.click("#frm button[type=submit]");
  assert.match(await p.textContent("#ferr"),/don't match/);
  await p.fill("#l-again","2468");await p.selectOption("#l-after","0");
  await p.click("#frm button[type=submit]");await closed();
  await p.waitForSelector(".toast:has-text('App lock on')");
  const saved=await p.evaluate(()=>localStorage.getItem("mota-lock"));
  assert.ok(!saved.includes("2468"),"only a hash of the PIN is kept");
  assert.deepEqual(Object.keys(JSON.parse(saved)).sort(),["after","hash","len","salt","v"]);
  assert.equal(await moreVal(p,"lock:"),"PIN");
  // opening MoTa again: the lock screen, nothing else
  await p.reload();await p.waitForSelector("#lock .lk-pad");
  assert.equal(await isLocked(),true);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector("#view")).visibility),"hidden");
  assert.equal(await p.locator(".lk-bio").evaluate(b=>getComputedStyle(b).visibility),"hidden");
  for(const k of "1111")await p.click(`[data-k='${k}']`);
  await p.waitForSelector("#lkMsg:has-text('Wrong PIN')");
  assert.equal(await isLocked(),true);
  await p.keyboard.type("2468");
  await p.waitForFunction(()=>!document.documentElement.classList.contains("locked"));
  await p.waitForSelector("#view .mgrp");   // the page it was on
  // away and back, set to lock right away
  await p.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))});
  assert.equal(await isLocked(),true);
  await p.evaluate(()=>{Object.defineProperty(document,"hidden",{value:false,configurable:true});document.dispatchEvent(new Event("visibilitychange"))});
  // five wrong tries: a 30 second wait that a reload doesn't skip
  for(let i=0;i<5;i++){await p.keyboard.type("0000");await p.waitForFunction(()=>!document.querySelector(".lk-dots i.on"))}   // the PIN is checked and the dots are empty again
  await p.waitForSelector("#lkMsg:has-text('Too many tries')");
  await p.keyboard.type("2468");await p.waitForTimeout(200);
  assert.equal(await isLocked(),true,"no tries while it waits");
  await p.reload();await p.waitForSelector("#lkMsg:has-text('Too many tries')");
  await p.evaluate(()=>localStorage.removeItem("mota-lock-wait"));await p.reload();await p.waitForSelector("#lock .lk-pad");
  await p.keyboard.type("2468");await p.waitForFunction(()=>!document.documentElement.classList.contains("locked"));
  // fingerprint: set up with the PIN, then it opens MoTa by itself
  await openMore(p,"lock:");await p.waitForSelector("#frm #l-bio");
  await p.check("#l-bio");await p.click("#frm button[type=submit]");
  await ferr(/isn't your PIN/);
  await p.fill("#l-cur","2468");await p.click("#frm button[type=submit]");await closed();
  assert.equal(await moreVal(p,"lock:"),"PIN + fingerprint");
  assert.ok(JSON.parse(await p.evaluate(()=>localStorage.getItem("mota-lock"))).bio);
  await p.reload();
  await p.waitForFunction(()=>window.firebase&&!document.documentElement.classList.contains("locked"),null,{timeout:8000});
  // turning it off asks for the PIN
  await openMore(p,"lock:");await p.waitForSelector("#lockOff");
  await p.click("#lockOff");await ferr(/Type your PIN first/);
  await p.fill("#l-cur","2468");await p.click("#lockOff");await closed();
  await p.waitForSelector(".toast:has-text('App lock off')");
  assert.equal(await p.evaluate(()=>localStorage.getItem("mota-lock")),null);
  assert.equal(await moreVal(p,"lock:"),"Off");
  // Forgot PIN while signed in: signing out takes the lock away; the entries stay in the account
  await openMore(p,"lock:");await p.waitForSelector("#frm #l-new");
  await p.fill("#l-new","1357");await p.fill("#l-again","1357");await p.click("#frm button[type=submit]");await closed();
  await p.reload();await p.waitForSelector("#lock .lk-pad");
  await p.click("#lkForgot");await p.waitForSelector("#lkOut");
  await p.click("#lkOut");
  await p.waitForFunction(()=>!document.documentElement.classList.contains("locked")&&!localStorage.getItem("mota-lock"));
  await p.waitForSelector("#landing:not([hidden])");
  await ctx.close();
});
test("nightly summary: turned on from More saves this phone's token and choices; a preview and a pushed summary show; turning off and signing out remove it",async t=>{
  // the headless shell has no notifications, so this test uses full Chromium in its new headless mode (closed even if the test fails)
  const nb=await chromium.launch({channel:"chromium"});t.after(()=>nb.close());
  const ctx=await nb.newContext({viewport:{width:390,height:844}});
  await ctx.grantPermissions(["notifications"],{origin});
  const p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  await p.goto(origin+"/?emulators");await signIn(p,"nina");
  const uid=await p.evaluate(()=>firebase.auth().currentUser.uid);
  // read with the emulator's owner access, so it works signed out too
  const devs=async()=>{const r=await(await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/users/${uid}/devices`,{headers:{Authorization:"Bearer owner"}})).json();
    return(r.documents||[]).map(d=>{const f=d.fields,v=x=>x&&(x.stringValue??x.booleanValue??(x.integerValue!=null?+x.integerValue:x.arrayValue?(x.arrayValue.values||[]).map(v):undefined));
      return Object.fromEntries(Object.entries(f).map(([k,x])=>[k,v(x)]))})};
  const until=async(fn,what)=>{for(let i=0;i<80;i++){const d=await devs();if(fn(d))return d;await p.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  // headless Chromium closes a notification by itself after a moment, so catch each one while it shows
  const shown=async(tag,title)=>{
    for(let i=0;i<120;i++){
      const n=await p.evaluate(async([tag,title])=>{const r=await navigator.serviceWorker.getRegistration();
        return r?(await r.getNotifications({tag})).filter(n=>!title||n.title===title).map(n=>({title:n.title,body:n.body,tag:n.tag})):[]},[tag,title]);
      if(n.length)return n;await p.waitForTimeout(50);
    }
    return[];
  };
  const closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  assert.equal(await moreVal(p,"notify:"),"Off");
  await openMore(p,"notify:");await p.waitForSelector("#nt-on");
  assert.equal(await p.locator("#nt-on").isChecked(),false);
  await p.selectOption("#nt-hour","21");   // picked before it's on: kept
  await p.check("#nt-on");
  await p.waitForSelector(".toast:has-text('Nightly summary on')");
  let d=await until(d=>d.length===1,"this phone");
  assert.match(d[0].token,/^emulator-token-/);
  assert.deepEqual([d[0].on,d[0].hour,d[0].amounts,d[0].loansInLeft,d[0].apart],[true,21,true,false,[]]);
  assert.ok(d[0].tz.length>0);
  assert.match(await p.textContent("#ntState"),/^On for this phone\. The next one comes (tonight|tomorrow) at about 9 PM\.$/);
  // another hour, and amounts kept off the lock screen: saved for the job
  await p.selectOption("#nt-hour","22");await until(d=>d[0]&&d[0].hour===22,"10 PM");
  await p.uncheck("#nt-amt");await until(d=>d[0]&&d[0].amounts===false,"amounts hidden");
  // Preview: tonight's note, now
  await p.click("#ntPrev");
  assert.deepEqual(await shown("mota-preview"),[{title:"Your MoTa summary for today",body:"Nothing added today.\nTap to see it in MoTa.",tag:"mota-preview"}]);
  await p.waitForSelector(".toast:has-text('Sent to this phone')");
  await p.check("#nt-amt");await until(d=>d[0]&&d[0].amounts===true,"amounts shown");
  await p.click("#ntPrev");
  assert.match((await shown("mota-preview","Nothing added today"))[0].body,/Spent anything\? Tap to add it/);

  await p.click("[data-close]");await closed();
  assert.equal(await moreVal(p,"notify:"),"10 PM");
  // what the job sends comes as a push, and the service worker shows it
  const cdp=await ctx.newCDPSession(p);
  const found=new Promise(ok=>cdp.on("ServiceWorker.workerRegistrationUpdated",e=>{const r=e.registrations.find(r=>r.scopeURL.startsWith(origin)&&!r.isDeleted);if(r)ok(r)}));
  await cdp.send("ServiceWorker.enable");
  const reg=await found;
  await cdp.send("ServiceWorker.deliverPushMessage",{origin:origin+"/",registrationId:reg.registrationId,
    data:JSON.stringify({data:{title:"Today: ৳850 spent",body:"Left this month: ৳29,150",tag:"mota-daily-test",url:"./"},from:"1",fcmMessageId:"m1"})});
  assert.deepEqual(await shown("mota-daily-test"),[{title:"Today: ৳850 spent",body:"Left this month: ৳29,150",tag:"mota-daily-test"}]);
  // Count loans in Left (a setting on this phone) reaches the job too
  await tab(p,"loan");await p.check("input[data-loansin]");
  await until(d=>d[0]&&d[0].loansInLeft===true,"loans in Left");
  // off: gone
  await openMore(p,"notify:");await p.waitForSelector("#nt-on");
  await p.uncheck("#nt-on");await p.waitForSelector(".toast:has-text('Nightly summary off')");
  await until(d=>d.length===0,"removed");
  assert.equal(await p.locator("[data-more='notify:'] .v").innerText(),"Off","the row under the sheet says so too");
  // on again, then sign out: this phone stops getting that account's summary
  await p.check("#nt-on");await until(d=>d.length===1,"on again");
  await p.click("[data-close]");await closed();
  await signOut(p);
  await until(d=>d.length===0,"removed on sign out");
  await p.waitForSelector("#landing:not([hidden])");
  // without an account, the sheet asks to sign in first (Preview still works)
  await p.click("[data-lp=local]");await p.waitForSelector("#landing",{state:"hidden"});
  await openMore(p,"notify:");await p.waitForSelector("#ntSign");
  assert.match(await p.textContent(".sheet"),/Sign in with Google first/);
  assert.equal(await p.locator("#nt-on").count(),0);
});
test("agent plans: a savings goal and money put aside, budgets made for you, a salary plan from the chat and the form, the nightly summary by message, replies read aloud",async t=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});t.after(()=>ctx.close());
  await ctx.grantPermissions(["notifications"],{origin});
  // stand-ins for the browser's speech: what's read aloud is kept in __said; the mic says the next queued words
  await ctx.addInitScript(()=>{
    window.__said=[];window.SpeechSynthesisUtterance=class{constructor(t){this.text=t;this.lang="";this.voice=null}};
    const s={cur:null,getVoices:()=>[{name:"English US",lang:"en-US",default:true},{name:"English India",lang:"en-IN"}],
      speak(u){window.__said.push({text:u.text,lang:u.lang,voice:u.voice&&u.voice.name});this.cur=u},
      cancel(){const u=this.cur;this.cur=null;if(u&&u.onerror)setTimeout(()=>u.onerror({error:"interrupted"}),0)}};
    window.__endSpeech=()=>{const u=s.cur;s.cur=null;if(u&&u.onend)u.onend({})};
    Object.defineProperty(window,"speechSynthesis",{value:s,configurable:true});
    window.__heard=[];
    window.SpeechRecognition=class{start(){const t=window.__heard.shift();if(t)setTimeout(()=>this.onresult&&this.onresult({results:[Object.assign([{transcript:t}],{isFinal:true})]}),20)}
      stop(){setTimeout(()=>this.onend&&this.onend(),10)}abort(){setTimeout(()=>this.onend&&this.onend(),10)}}});
  const p=await ctx.newPage();p.on("pageerror",e=>{throw e});
  await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"vera");
  const uid=await p.evaluate(()=>firebase.auth().currentUser.uid);
  const str=f=>f&&f.stringValue,num=f=>f&&Number(f.integerValue??f.doubleValue);
  const until=async(fn,what)=>{for(let i=0;i<80;i++){const d=await firestoreDocs(uid);if(fn(d))return d;await p.waitForTimeout(100)}assert.fail("timed out waiting for "+what)};
  const agentMsgs=()=>p.locator(".msg.agent:not(.typing)").count();
  const settle=n=>p.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".msg.typing"),n);
  const say=async t=>{const n=await agentMsgs();await p.fill("#agInput",t);await p.click("#agSendBtn");await settle(n)};
  const last=()=>p.locator(".msg.agent").last().innerText();
  const lastFlat=async()=>(await last()).replace(/\s+/g," ").trim();   // the ✓ is its own element, on its own line in innerText
  const said=()=>p.evaluate(()=>window.__said.slice());
  const shot=async n=>{if(process.env.MOTA_SHOTS){await p.locator(".preview").last().scrollIntoViewIfNeeded().catch(()=>{});await p.waitForTimeout(500);await p.screenshot({path:path.join(process.env.MOTA_SHOTS,n+".png")})}};
  // three whole months of the same spending, before this one
  const T=await p.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")});
  const mBack=k=>{let[y,m]=T.split("-").map(Number);m-=k;while(m<1){m+=12;y--}while(m>12){m-=12;y++}return y+"-"+String(m).padStart(2,"0")};
  await p.evaluate(async([uid,months])=>{const c=firebase.firestore().collection("users/"+uid+"/entries");let n=0;
    for(const m of months)for(const[type,day,amount,desc]of[["earning","01",40000,"Salary"],["macro","02",12000,"House rent"],["micro","05",6200,"Lunch and dinner"],["micro","09",2100,"Rickshaw"],["macro","10",1800,"Electricity bill"]])
      await c.doc("seed"+(n++)).set(Object.assign({type,date:m+"-"+day,amount,desc,createdAt:Date.now()},type==="micro"?{expr:String(amount)}:{}))},[uid,[mBack(3),mBack(2),mBack(1)]]);
  Object.assign(SCRIPT,{
    "Laptop er jonno 80000 er goal, 6 mash e":blank({action:"add_goal",description:"Laptop",amount:80000,months:6}),
    "Laptop goal e 2000 rakhlam":blank({action:"goal_deposit",target_text:"Laptop",amount:2000}),
    "amar goal koto dur?":blank({action:"query",query_kind:"goals"}),
    "amar jonno budget banao":blank({action:"plan_budgets"}),
    "salary 40000 pelam aj":blank({action:"add_earning",amount:40000,description:"Salary",date:"today"}),
    "rat 9 tay summary dio":blank({action:"set_summary",hour:21}),
    "summary te amount dekhabe na":blank({action:"set_summary",show_amounts:false}),
    "rater summary bondho koro":blank({action:"set_summary",enabled:false})});
  await tab(p,"agent");await p.waitForSelector("#agInput");
  // a goal: 6 months, this one counted
  await say("Laptop er jonno 80000 er goal, 6 mash e");
  const gp=await p.locator(".preview").innerText();
  assert.match(gp,/Saving for\s+Laptop/);assert.match(gp,/A month\s+৳13,334 for 6 months, this one counted/);
  await p.click("#agOk");
  let d=await until(d=>d.some(x=>str(x.f.type)==="goal"),"the goal");
  const goalOf=x=>x.find(y=>str(y.f.type)==="goal"),goal=()=>goalOf(d);
  assert.equal(str(goal().f.name),"Laptop");assert.equal(num(goal().f.amount),80000);assert.equal(str(goal().f.date),mBack(-5)+"-"+String(new Date(Date.UTC(+mBack(-5).slice(0,4),+mBack(-5).slice(5,7),0)).getUTCDate()));
  assert.equal(str(goal().f.source),"ai_agent");
  // money put aside: into the goal, once
  await say("Laptop goal e 2000 rakhlam");
  assert.match(await p.locator(".preview").innerText(),/Saved\s+৳0 → ৳2,000 of ৳80,000 \(2%\)/);
  await p.click("#agOk");await p.waitForSelector(".msg.agent.ok:has-text('put aside for Laptop')");
  assert.equal(await lastFlat(),"Saved ✓ ৳2,000 put aside for Laptop: ৳2,000 of ৳80,000 (2%).");
  d=await until(x=>(goalOf(x)?.f.deposits?.arrayValue?.values||[]).length===1,"the deposit");
  const dep=goal().f.deposits.arrayValue.values[0].mapValue.fields;
  assert.deepEqual([str(dep.date),num(dep.amount),str(dep.source)],[T,2000,"ai_agent"]);
  await say("amar goal koto dur?");
  assert.match(await last(),/^• Laptop: ৳2,000 of ৳80,000 \(2%\) · ৳78,000 to go · ৳13,000 a month to reach it by /);
  assert.deepEqual(await said(),[],"typed messages aren't read aloud unless Settings say always");
  // budgets made for you from the 3 months: rent and bills stay, food and transport 10% lower
  await say("amar jonno budget banao");
  const bp=await p.locator(".preview").innerText();
  assert.match(bp,/Budgets made for you/);assert.match(bp,/Rent\s+৳12,000 a month · usually ৳12,000/);assert.match(bp,/Food\s+৳5,500 a month · usually ৳6,200/);
  assert.match(bp,/Total\s+৳21,200 a month · you spend about ৳22,100/);
  await shot("plans-budgets");
  await p.click("#agOk");
  d=await until(d=>d.filter(x=>str(x.f.type)==="budget").length===4,"the budgets");
  assert.deepEqual(d.filter(x=>str(x.f.type)==="budget").map(x=>str(x.f.name)+" "+num(x.f.amount)).sort(),["Bills 1800","Food 5500","Rent 12000","Transport 1900"]);
  // a salary saved in the chat: a plan is offered; the goal's month is put aside
  await say("salary 40000 pelam aj");await p.click("#agOk");
  await p.waitForSelector(".chips .chip:has-text('Plan it')");
  assert.match(await last(),/^Want a plan for this ৳40,000\?/);
  await p.click(".chips .chip:has-text('Plan it')");await p.waitForSelector(".preview");
  const sp=await p.locator(".preview").innerText();
  assert.match(sp,/Salary plan/);assert.match(sp,/Put aside\s+৳13,000/);assert.match(sp,/Laptop ৳13,000 · its month, to reach it by/);assert.match(sp,/To spend\s+৳27,000 · about ৳\d[\d,]* a day/);
  assert.match(sp,/Budgets\s+৳21,200 a month/);
  await shot("plans-salary");
  await p.click("#agOk");await p.waitForSelector(".msg.agent.ok:has-text('Put aside ৳13,000')");
  d=await until(x=>(goalOf(x)?.f.deposits?.arrayValue?.values||[]).length===2,"the goal's share");
  assert.equal(num(goal().f.deposits.arrayValue.values[1].mapValue.fields.amount),13000);
  // a salary added with the form: Plan it opens the same plan in the agent
  await goTab(p,"earning");await add(p,"earning");
  await p.fill("#f-amount","30000");await p.fill("#f-desc","Salary bonus");await p.click("#frm button[type=submit]");
  await p.click(".toast button:has-text('Plan it')");
  await p.waitForSelector("#agentRoot .preview");
  assert.equal(await p.locator(".msg.user").last().innerText(),"Plan my ৳30,000");
  assert.match(await p.locator(".preview").innerText(),/Salary\s+৳30,000/);
  await p.click("#agNo");
  // the nightly summary by message: turning it on needs a tap in its sheet; then the time and amounts change from the chat
  const devs=async()=>{const r=await(await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/users/${uid}/devices`,{headers:{Authorization:"Bearer owner"}})).json();
    return(r.documents||[]).map(x=>x.fields)};
  await say("rat 9 tay summary dio");
  assert.equal(await last(),"Turn on Every night below, then tap Allow when your browser asks. It comes at about 9 PM.");
  await p.waitForSelector("#nt-on");assert.equal(await p.inputValue("#nt-hour"),"21");
  await p.click("label:has(#nt-on)");await p.waitForSelector("#ntState:has-text('On for this phone')");
  let dv;for(let i=0;i<50&&!(dv=(await devs())[0]);i++)await p.waitForTimeout(100);
  assert.equal(num(dv.hour),21);assert.equal(dv.amounts.booleanValue,true);
  await p.click("[data-close]");await p.waitForSelector("#modal .overlay",{state:"detached"});
  await say("summary te amount dekhabe na");
  assert.equal(await lastFlat(),"Done ✓ Nightly summary updated. It won't show amounts on the lock screen.");
  for(let i=0;i<50&&(await devs())[0].amounts.booleanValue!==false;i++)await p.waitForTimeout(100);
  assert.equal((await devs())[0].amounts.booleanValue,false);
  await say("rater summary bondho koro");
  assert.match(await lastFlat(),/^Done ✓ The nightly summary is off on this phone/);
  assert.equal((await devs()).length,0);
  // read aloud: a spoken message gets its reply read, in an Indian English voice, ৳ read as taka; the speaker reads it again
  await p.evaluate(()=>window.__heard.push("amar goal koto dur?"));
  await p.click("#agMic");await p.waitForFunction(()=>document.querySelector("#agInput").value==="amar goal koto dur?");
  let n=await agentMsgs();await p.click("#agSendBtn");await settle(n);
  await p.waitForFunction(()=>window.__said.length===1);
  let s=(await said())[0];
  assert.match(s.text,/^Laptop: 15,000 taka of 80,000 taka \(18%\), 65,000 taka to go, 10,834 taka a month to reach it by \w+( \d{4})?\. Last put aside: 13,000 taka for Laptop on \d+ \w+\.$/);
  assert.deepEqual([s.lang,s.voice],["en-IN","English India"]);
  const spk=p.locator(".msg.agent").last().locator(".msgspk");
  assert.equal(await spk.getAttribute("aria-pressed"),"true","the reply being read shows its speaker on");
  await shot("plans-voice");
  await spk.click();assert.equal(await spk.getAttribute("aria-pressed"),"false","a tap stops it");
  await spk.click();await p.waitForFunction(()=>window.__said.length===2);assert.equal((await said())[1].text,s.text);
  await p.evaluate(()=>window.__endSpeech());await p.waitForSelector(".msg.agent:last-child .msgspk[aria-pressed=false]");
  assert.equal(await p.locator(".msgspk").count(),1,"only the latest reply has a speaker");
  // a preview read aloud says what it will save and what to tap
  await p.evaluate(()=>window.__heard.push("Laptop goal e 2000 rakhlam"));
  await p.click("#agMic");await p.waitForFunction(()=>document.querySelector("#agInput").value==="Laptop goal e 2000 rakhlam");
  n=await agentMsgs();await p.click("#agSendBtn");await settle(n);await p.waitForFunction(()=>window.__said.length===3);
  assert.equal((await said())[2].text,"Here's what I'll save. Check it, then confirm. Goal: Laptop. Amount: 2,000 taka. Date: "+(+T.slice(8,10))+" "+["January","February","March","April","May","June","July","August","September","October","November","December"][+T.slice(5,7)-1]+". Saved: 15,000 taka to 17,000 taka of 80,000 taka (21%). Tap Save to save it.");
  await p.click("#agNo");
  // Settings: never, then always (a typed message is read too)
  await p.click("#agConnect");await p.selectOption("#f-speak","off");await p.click("[data-close]");await p.waitForSelector("#modal .overlay",{state:"detached"});
  await p.evaluate(()=>window.__heard.push("amar goal koto dur?"));
  await p.click("#agMic");await p.waitForFunction(()=>document.querySelector("#agInput").value==="amar goal koto dur?");
  n=await agentMsgs();await p.click("#agSendBtn");await settle(n);await p.waitForTimeout(200);
  assert.equal((await said()).length,3,"never: not read");
  await p.click("#agConnect");assert.equal(await p.inputValue("#f-speak"),"off");await p.selectOption("#f-speak","always");await p.click("[data-close]");await p.waitForSelector("#modal .overlay",{state:"detached"});
  await say("amar goal koto dur?");await p.waitForFunction(()=>window.__said.length===4);
  assert.match((await said())[3].text,/^Laptop: 15,000 taka of 80,000 taka/);
  // a follow-up: "Total?" goes to the model with the question before it and what the model made of it, never the reply
  Object.assign(SCRIPT,{"Amar total koto taka loan baki":blank({action:"query",query_kind:"loans"}),"Total?":blank({action:"query",query_kind:"loans"})});
  await say("Amar total koto taka loan baki");
  await say("Total?");
  let C=gemini.last.body.contents;
  assert.deepEqual(C.slice(-3).map(c=>c.role),["user","model","user"]);
  assert.equal(C.at(-3).parts[0].text,"Amar total koto taka loan baki");
  assert.deepEqual(JSON.parse(C.at(-2).parts[0].text),{action:"query",query_kind:"loans"});
  assert.ok(!JSON.stringify(C).includes("Owed to you"),"the answers, worked out from the ledger, are never sent");
  assert.match(await last(),/^Owed to you: ৳0/);
  // after a save (or a draft), a follow-up starts afresh: nothing saved is offered again
  await say("Laptop goal e 2000 rakhlam");await p.click("#agNo");
  await say("Total?");
  C=gemini.last.body.contents;
  assert.equal(C.at(-3).parts[0].text,require("../agent/prompt.js").EXAMPLES.at(-1)[0],"no earlier turns: the examples come right before it");
  // the agent's list of abilities shows the new ones
  await p.click("#agCan");
  const ab=await p.locator(".sheet").innerText();
  for(const x of["Savings goals","Plan your salary","Budgets made for you","Nightly summary"])assert.ok(ab.includes(x),x);
});
test("heads-ups and Wrapped: written twice with Delete, a day far above usual, the day money runs out, the spending calendar, the year's story shared without amounts",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,timezoneId:"Asia/Dhaka"}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await ctx.clock.setFixedTime(new Date("2026-12-22T12:00:00+06:00"));   // a fixed day, so the month and the year read the same every run
  await routeGoogle(p);
  // 60 days of lunch at ৳300 to the 21st, a salary, rent and a big shop this month, and tea now and then
  const E=[];let n=0;const pad=x=>String(x).padStart(2,"0"),put=o=>E.push(Object.assign({id:"s"+(n++),createdAt:n},o));
  for(let i=0;i<60;i++)put({type:"micro",date:new Date(Date.UTC(2026,9,23+i)).toISOString().slice(0,10),amount:300,expr:"300",desc:"Lunch"});
  put({type:"earning",date:"2026-12-01",amount:30000,desc:"Salary"});put({type:"macro",date:"2026-12-02",amount:12000,desc:"House rent"});
  put({type:"macro",date:"2026-12-10",amount:10500,desc:"Shopping Bashundhara"});
  for(let i=1;i<=10;i++)put({type:"micro",date:"2026-11-"+pad(i),amount:20,expr:"20",desc:"Cha"});
  put({type:"micro",date:"2026-12-22",amount:20,expr:"20",desc:"Cha"});
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1")}},E);
  await p.goto(origin+"/?emulators");await p.waitForSelector("#view .hero");
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("hisab-local-v1")));
  const closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  // Home: the day money runs out at this pace, with the runway, and the year's Wrapped
  assert.equal((await p.textContent(".runout h2")).trim().toLowerCase(),"money may run out on the 27th");
  assert.match(await p.textContent(".runout"),/runs out around 27 Dec\. Keep daily spending under ৳131 to make it to the 31st\./);
  assert.deepEqual(await p.locator(".rw-keys span").allInnerTexts(),["Today","Money lasts","From 27 Dec"]);
  assert.match(await p.textContent(".wcard"),/Your 2026, wrapped/);
  // the same thing written twice today: said after the save, and Delete this one takes the new one away
  await goTab(p,"expense");await add(p,"expense");await p.waitForSelector("#frm #f-expr");
  await p.fill("#f-desc","Cha");await p.fill("#f-expr","20");await p.click("#frm button[type=submit]");await closed();
  await p.waitForSelector(".toast.act:has-text('Entered twice? “Cha” ৳20 was already added today.')");
  assert.equal((await saved()).filter(e=>e.desc==="Cha"&&e.date==="2026-12-22").length,2);
  await p.click(".toast.act button:text-is('Delete this one')");
  await p.waitForSelector(".toast:has-text('Deleted')");
  assert.equal((await saved()).filter(e=>e.desc==="Cha"&&e.date==="2026-12-22").length,1);
  // a Food day about 3 times a usual one
  await add(p,"expense");await p.waitForSelector("#frm #f-expr");
  await p.fill("#f-desc","Lunch");await p.fill("#f-expr","900");await p.click("#frm button[type=submit]");await closed();
  await p.waitForSelector(".toast:has-text('Food today: ৳920, about 3 times a usual Food day (৳300).')");
  // the spending calendar: a cell for each day of December from a Saturday start, the darkest the biggest, days ahead can't be tapped
  assert.equal(await p.locator(".db[data-hday]").count(),31,"bars first: one for each day");assert.equal(await p.locator(".db[data-hday='2026-12-23']").isDisabled(),true);
  await p.click("[data-days=cal]");await p.waitForSelector(".heat");
  assert.equal(await p.locator(".heat .hc[data-hday]").count(),31);
  assert.match(await p.textContent(".heat"),/most on 2 Dec, ৳12,300/);
  assert.match(await p.getAttribute(".hc[data-hday='2026-12-02']","class"),/\bl4\b/);
  assert.equal(await p.locator(".hc[data-hday='2026-12-23']").isDisabled(),true);
  assert.match(await p.getAttribute(".hc[data-hday='2026-12-10']","aria-label"),/10 December: ৳10,800 spent/);
  await p.click(".hc[data-hday='2026-12-10']");await p.waitForSelector(".sheet:has-text('Shopping Bashundhara')");
  assert.match(await p.textContent(".sheet"),/Spent ৳10,800/);
  await p.click("[data-dayadd]");await p.waitForSelector("#frm #f-date");
  assert.equal(await p.inputValue("#f-date"),"2026-12-10","adds on that day");
  await p.keyboard.press("Escape");await closed();
  // More › Wrapped lists the periods with entries; the year's story goes page by page
  await tab(p,"more");
  assert.deepEqual(await moreRows(p,"Look back"),["Wrapped","Full history"]);
  await p.click("[data-more='wrap:']");await p.waitForSelector("[data-wp]");
  assert.deepEqual(await p.locator("[data-wp] .t").allInnerTexts(),["December 2026","November 2026","2026"]);
  await p.click("[data-wp='2026']");await p.waitForSelector("#wrap[role=dialog]");
  const page_=()=>p.textContent("#wrap .wstage"),pageNo=()=>p.textContent("#wrap .wnav span");
  assert.match(await page_(),/Your 2026/);assert.equal(await pageNo(),"1 / 8","no best saving month: only December had money coming in, and it isn't over");
  await p.click("[data-wnext]");assert.match(await page_(),/The year in and out.*Came in.*৳30,000.*Went out/s);
  await p.keyboard.press("ArrowRight");assert.match(await page_(),/Where it went\s*Food/);
  // a tap on the left side goes back, on the right goes on
  await p.mouse.click(40,420);assert.match(await page_(),/The year in and out/);
  await p.mouse.click(350,420);await p.mouse.click(350,420);
  assert.match(await page_(),/11 cups of tea/);
  for(let i=0;i<8&&!await p.locator("#wrap.wlast").count();i++)await p.click("[data-wnext]");
  assert.equal(await pageNo(),"8 / 8");
  assert.match(await p.textContent(".wsum"),/Biggest spend\s*House rent · ৳12,000/);
  // Amounts hides every amount, here and in the picture, and is remembered
  await p.click("[data-wtog]");
  assert.equal(await p.getAttribute("[data-wtog]","aria-pressed"),"true");
  assert.doesNotMatch(await p.textContent(".wsum"),/৳\d/);assert.deepEqual(await p.locator(".wsum b").allInnerTexts(),["Over by 39%","Food · 46%","11 cups of tea 🍵","House rent","0"]);
  assert.equal(await p.evaluate(()=>localStorage.getItem("mota-wrap-hide")),"1");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click("[data-wshare]")]);
  assert.equal(dl.suggestedFilename(),"mota-wrapped-2026-no-amounts.png");
  const png=fs.readFileSync(await dl.path());
  assert.equal(png.subarray(1,4).toString(),"PNG");assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1080,1350]);
  await p.waitForSelector(".toast:has-text('Sharing isn\\'t available here, so the picture was saved')");
  // Back closes the story and stays on the page; once seen, Home doesn't offer it again
  await p.goBack();await p.waitForSelector("#wrap",{state:"detached"});
  await tab(p,"home");await p.waitForSelector("#view .hero");
  assert.equal(await p.locator(".wcard").count(),0);
  if(process.env.MOTA_SHOTS){await openMore(p,"wrap:");await p.click("[data-wp='2026-12']");await p.waitForTimeout(1500);
    await p.screenshot({path:path.join(process.env.MOTA_SHOTS,"e2e-wrapped.png")})}
  await ctx.close();
});
test("Home's recent list: a day cut short still says how many entries it has and what they come to, and opens the rest",async()=>{
  const ctx=await browser.newContext({viewport:{width:360,height:780}}),p=await ctx.newPage(),errs=[];p.on("pageerror",e=>errs.push(String(e)));await p.clock.setFixedTime(new Date("2027-01-02T12:00:00"));await routeGoogle(p);
  let n=1;const E=[],add=(type,date,amount,desc)=>E.push({id:"d"+n,createdAt:++n,type,date,amount,desc});
  add("micro","2027-01-01",45,"Tea");add("micro","2027-01-01",110,"Lunch");add("micro","2027-01-01",70,"Bus");add("earning","2027-01-01",350,"Money bag");add("micro","2027-01-02",80,"Dinner");add("micro","2027-01-02",30,"Rickshaw");add("earning","2027-01-02",370,"Books sold");
  const open=async l=>{await p.evaluate(l=>{localStorage.setItem("hisab-local-v1",JSON.stringify(l));localStorage.setItem("mota-lp-skip","1")},l);await p.reload();await p.waitForSelector(".hcol .sday")},days=()=>p.locator(".hcol .sday").evaluateAll(l=>l.map(d=>[d.querySelector(".sh").innerText.replace(/\s+/g," "),d.querySelectorAll(".ent").length]));
  await p.goto(origin+"/?emulators");
  // seven: the last one of that day is shown too, and the day's total has all four
  await open(E);assert.deepEqual(await days(),[["3 entries +৳260",3],["4 entries +৳125",4]]);assert.equal(await p.locator(".hcol .sday [data-hday]").count(),0);
  // more than that: six lines, the whole day's count and total, and a tap for the others
  add("micro","2027-01-01",20,"Water");E.at(-1).createdAt=0;add("micro","2027-01-01",5,"Sweets");E.at(-1).createdAt=0;
  await open(E);assert.deepEqual(await days(),[["3 entries +৳260",3],["6 entries +৳100",3]]);const more=p.locator(".hcol .sday [data-hday]");assert.equal(await more.innerText(),"3 more ›");
  await more.click();await p.waitForSelector(".sheet .ent");assert.equal(await p.locator(".sheet .ent").count(),6);assert.match((await p.locator(".sheet").innerText()).replace(/\s+/g," "),/6 entries/);
  assert.deepEqual(await p.locator(".sheet-acts .btn").evaluateAll(l=>l.filter(b=>{const r=document.createRange();r.selectNodeContents(b);return r.getBoundingClientRect().right>b.getBoundingClientRect().right-12}).map(b=>b.textContent)),[],"the words stay inside their button");
  assert.deepEqual(errs,[]);await ctx.close();
});
test("day scale and day PDF: a tap or a swipe on the scale shows that day; its PDF has spending, income and loans; Money by kind; a reminder",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await p.clock.setFixedTime(new Date("2026-12-22T12:00:00"));
  await routeGoogle(p);
  const E=[{id:"cash",type:"account",kind:"cash",name:"Cash",opening:5000,createdAt:1}];let n=1;const add=o=>E.push(Object.assign({id:"d"+(n++),createdAt:n+1},o));
  add({type:"earning",date:"2026-12-01",amount:30000,desc:"Salary"});add({type:"macro",date:"2026-12-02",amount:9000,desc:"House rent"});
  add({type:"micro",date:"2026-12-12",amount:220,desc:"Lunch",accountId:"cash"});add({type:"micro",date:"2026-12-12",amount:60,desc:"Rickshaw"});add({type:"micro",date:"2026-12-12",amount:30,desc:"দুধ চা"});
  add({type:"earning",date:"2026-12-12",amount:4000,desc:"Logo design"});add({type:"micro",date:"2026-12-22",amount:150,desc:"Dinner"});
  add({type:"loanOut",date:"2026-10-05",amount:7000,party:"Jisan",returnDate:"2026-12-20",repayments:[{date:"2026-12-12",amount:2800}]});
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1")}},E);
  await p.goto(origin+"/?emulators");await p.waitForSelector("#view .hero");
  const closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  const day=()=>p.evaluate(()=>({head:document.querySelector(".sc-day").textContent,tot:document.querySelector(".sc-tot").textContent,on:document.querySelector(".sd.on").dataset.sday}));
  // today first, with a mark for every day of the month
  assert.equal(await p.locator("#scRoll .sd").count(),31);
  assert.deepEqual(await day(),{head:"Today",tot:"৳150",on:"2026-12-22"});
  // a tap on the 12th: its total, what came in, the loan paid back, and its entries
  await p.locator("[data-sday='2026-12-12']").scrollIntoViewIfNeeded();
  await p.click("[data-sday='2026-12-12']");await p.waitForSelector(".sc-day:has-text('12 December')");
  assert.deepEqual(await day(),{head:"Saturday, 12 December",tot:"৳310",on:"2026-12-12"});
  const box=(await p.locator(".scale").innerText()).replace(/\s+/g," ");
  assert.match(box,/Spent ৳310 Earned \+?৳4,000 Loans, in \+৳2,800/);assert.match(box,/Lunch.*৳220/);assert.match(box,/দুধ চা.*৳30/);assert.match(box,/Repayment from Jisan/);
  assert.equal(await p.locator(".watch .pick").count(),1,"the dial marks the day too");
  // a swipe: the day under the needle is the one shown; the arrow keys go day by day
  await p.waitForTimeout(800);
  await p.evaluate(()=>{const r=document.querySelector("#scRoll");r.scrollLeft-=document.querySelector(".sd").offsetWidth*10});
  await p.waitForFunction(()=>document.querySelector(".sd.on").dataset.sday==="2026-12-02"&&document.querySelector(".sc-tot").textContent==="৳9,000");
  await p.focus(".sd.on");await p.keyboard.press("ArrowRight");await p.waitForFunction(()=>document.querySelector(".sd.on").dataset.sday==="2026-12-03"&&document.querySelector(".sc-tot").textContent==="৳0");
  // the PDF of a day: a picture of the page first, then the file
  await p.waitForTimeout(800);await p.click("[data-sday='2026-12-12']");await p.waitForSelector(".sc-day:has-text('12 December')");
  await p.click(".scale [data-daypdf]");await p.waitForSelector("#pdfPrev img");
  const [dl]=await Promise.all([p.waitForEvent("download"),p.click("[data-pdf=save]")]);
  assert.match(dl.suggestedFilename(),/^MoTa.*12.*\.pdf$/i);
  const raw=fs.readFileSync(await dl.path()),pdf=raw.toString("latin1");
  assert.ok(pdf.startsWith("%PDF-1.4"));assert.ok(raw.length>40000&&raw.length<1.5e6,"a size to send anywhere: "+raw.length);
  for(const w of["12 December","Lunch","Rickshaw","Logo design","Repayment from Jisan"])assert.ok(pdf.includes(w),w+" can be searched");
  if(process.env.MOTA_SHOTS)fs.writeFileSync(path.join(process.env.MOTA_SHOTS,"day.pdf"),raw);
  await p.click("#modal [data-close]");await closed();
  // Money: a kind of spending opens its entries
  await goTab(p,"expense");
  assert.match((await p.locator(".catr").first().innerText()).replace(/\s+/g," "),/^Rent ৳9,000/);
  await p.click(".catr[data-cat='Food']");await p.waitForSelector(".sheet .item:has-text('Lunch')");
  assert.match(await p.locator(".sheet").innerText(),/৳400 in December · 3 entries/);
  await p.click("#modal [data-close]");await closed();
  // Loans: late, so it offers a reminder; nothing is sent from here
  await tab(p,"loan");
  assert.match(await p.locator("#loan-out .item").innerText(),/2 days overdue[\s\S]*৳4,200/);
  await p.click("[data-remind='Jisan']");await p.waitForSelector("#rmTxt");
  assert.match(await p.inputValue("#rmTxt"),/Jisan[\s\S]*৳4,200/);
  await p.click("#modal [data-close]");await closed();
  // the line in the + panel goes to the agent with what you wrote
  await tab(p,"home");await p.click("#fab");await p.fill("#sayIn","cha 20");await p.keyboard.press("Enter");await p.waitForSelector("#agentRoot,#view h1:has-text('Agent')");
  await ctx.close();
});
test("signature: a statement entry opens in place, repeats and deletes; the dial turns to a day; night glow; engraved cards; a coin for a loan paid back",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,timezoneId:"Asia/Dhaka"}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await p.clock.setFixedTime(new Date("2026-12-22T12:00:00+06:00"));
  await routeGoogle(p);
  const E=[{id:"cash",type:"account",kind:"cash",name:"Cash",opening:5000,createdAt:1},{id:"bk",type:"account",kind:"mfs",name:"bKash",opening:8000,createdAt:2}];let n=2;const add_=o=>E.push(Object.assign({id:"d"+(n++),createdAt:n+1},o));
  add_({type:"earning",date:"2026-12-01",amount:30000,desc:"Salary",accountId:"bk"});add_({type:"micro",date:"2026-12-12",amount:220,desc:"Lunch",accountId:"cash"});
  add_({type:"micro",date:"2026-12-12",amount:60,expr:"30+30",desc:"Rickshaw"});add_({type:"micro",date:"2026-12-22",amount:150,desc:"Dinner"});
  add_({type:"loanOut",date:"2026-10-05",amount:7000,party:"Jisan",repayments:[{date:"2026-12-12",amount:2800}]});
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1");localStorage.setItem("mota-app",'{"open":{"glow":true}}')}},E);
  await p.goto(origin+"/?emulators");await p.waitForSelector("#view .hero");
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("hisab-local-v1"))),closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  // the dial: a finger from the hand round to the 12th; the middle says that day, and the scale follows and stays there
  const at=(day,r=.97)=>p.evaluate(([day,r])=>{const b=document.querySelector(".hero .watch").getBoundingClientRect(),a=day/31*2*Math.PI;return[b.left+b.width/2+Math.sin(a)*b.width/2*r,b.top+b.height/2-Math.cos(a)*b.height/2*r]},[day,r]);
  await p.waitForFunction(()=>!document.body.classList.contains("waking"));await p.waitForTimeout(1500);
  await p.mouse.move(...await at(22));await p.mouse.down();for(let d=21;d>=12;d--)await p.mouse.move(...await at(d));
  await p.waitForSelector(".watch.turning .wday:has-text('৳280')");
  assert.match((await p.locator(".wday").innerText()).replace(/\s+/g," "),/12 December ৳280 3 entries/i);
  await p.mouse.up();
  await p.waitForFunction(()=>document.querySelector(".sd.on").dataset.sday==="2026-12-12"&&document.querySelector(".sc-tot").textContent==="৳280");
  await p.waitForSelector(".watch:not(.turning)");await p.waitForSelector(".wday",{state:"detached"});
  // night: dark now by choice, then back to after sunset (noon: off)
  const night=()=>p.evaluate(()=>document.body.classList.contains("night"));
  assert.equal(await night(),false);assert.equal(await moreVal(p,"glow:"),"After sunset");
  await p.click("[data-more='glow:']");assert.equal(await moreVal(p,"glow:"),"Always");assert.equal(await night(),true);
  await p.reload();await p.waitForSelector(".mgrp");assert.equal(await night(),true,"remembered");
  await p.click("[data-more='glow:']");assert.equal(await moreVal(p,"glow:"),"Off");assert.equal(await night(),false);
  await p.click("[data-more='glow:']");assert.equal(await p.evaluate(()=>localStorage.getItem("mota-glow")),null);
  await p.clock.setFixedTime(new Date("2026-12-22T19:00:00+06:00"));await p.reload();await p.waitForSelector(".mgrp");assert.equal(await night(),true,"after sunset");
  await p.clock.setFixedTime(new Date("2026-12-22T12:00:00+06:00"));await p.reload();await p.waitForSelector(".mgrp");assert.equal(await night(),false);
  // Money: grouped by day; one entry open at a time; Repeat fills the same again for today; Delete with Undo
  await goTab(p,"expense");
  assert.deepEqual((await p.locator(".stm .sday").allInnerTexts()).map(x=>x.replace(/\s+/g," ").trim()).map(x=>x.slice(0,8)),["22 Today","12 Sat D"]);
  assert.match((await p.locator(".stm .sday").nth(1).innerText()).replace(/\s+/g," "),/2 entries ৳280/);
  await entry(p,"Lunch").locator(".eline").click();await entry(p,"Rickshaw").locator(".eline").click();
  assert.equal(await p.locator(".ent.open").count(),1);assert.match(await entry(p,"Rickshaw").locator(".eopen").innerText(),/^Micro · 30\+30/);
  await entry(p,"Rickshaw").locator("[data-again]").click();await p.waitForSelector("#frm #f-expr");
  assert.deepEqual([await p.inputValue("#f-desc"),await p.inputValue("#f-expr"),await p.inputValue("#f-date")],["Rickshaw","30+30","2026-12-22"]);
  await p.click("#frm button[type=submit]");await closed();
  assert.equal((await saved()).filter(e=>e.desc==="Rickshaw").length,2);
  await entry(p,"Dinner").locator(".eline").click();await entry(p,"Dinner").locator("[data-del]").click();
  await p.waitForSelector(".toast.act:has-text('Deleted')");assert.equal((await saved()).some(e=>e.desc==="Dinner"),false);
  await p.click(".toast.act button:text-is('Undo')");await p.waitForSelector(".ent:has-text('Dinner')");
  // an account: its card at the top, engraved, and the other cards to go to
  await openMore(p,"acct:");await p.click(".item[data-acct='bk']",{position:{x:60,y:24}});await p.waitForSelector(".cfront h1:has-text('bKash')");
  assert.equal(await p.locator(".cfront svg.eng").count(),1);assert.match(await p.locator(".cfront").innerText(),/৳38,000/);
  await p.click(".cstrips [data-acct='cash']");await p.waitForSelector(".cfront h1:has-text('Cash')");
  await p.click("[data-acctback]");await p.waitForSelector(".nwl");
  // every account has a metal of its own, also three banks; one more account changes none of them, and Home shows the same
  const cards=sel=>p.evaluate(s=>Object.fromEntries([...document.querySelectorAll(s)].map(b=>[b.dataset.acct,b.style.getPropertyValue("--cimg")])),sel);
  const more=l=>p.evaluate(l=>{const k="hisab-local-v1",e=JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(e.concat(l)))},l),acc=(id,kind,createdAt)=>({id,type:"account",kind,name:"A "+id,opening:0,createdAt});
  await more([acc("b1","bank",3),acc("b2","bank",4),acc("b3","bank",5),acc("n1","mfs",6),acc("v1","card",7)]);await p.reload();await p.waitForSelector("#view h1");await tab(p,"home");await p.waitForSelector("#view .hero");
  const home=await cards("#view .hcol [data-acct]");assert.equal(Object.keys(home).length,7);assert.equal(new Set(Object.values(home)).size,7);assert.equal(home.cash,"var(--card-img)");
  await openMore(p,"acct:");await p.waitForSelector(".wallet .item");assert.deepEqual(await cards(".wallet .item"),home);
  await more([acc("a0","bank",8)]);await p.reload();await p.waitForSelector("#view h1");await tab(p,"home");await p.waitForSelector("#view .hero");
  const after=await cards("#view .hcol [data-acct]");assert.equal(new Set(Object.values(after)).size,8);for(const k in home)assert.equal(after[k],home[k]);
  // the last of a loan: a coin, its picture, and the tray
  await tab(p,"loan");await p.click("#loan-out .item:has-text('Jisan')");await p.waitForSelector("#r-amt");
  await p.fill("#r-amt","4200");await p.click("#r-add");await p.click("#frm button[type=submit]");
  await p.waitForSelector(".mom .coin");
  assert.match((await p.locator(".mom").innerText()).replace(/\s+/g," "),/Jisan paid it all back ৳7,000 in 2 parts, over 3 months/);assert.equal(await p.locator(".toast:not(.act)").count(),0);
  const[dl]=await Promise.all([p.waitForEvent("download"),p.click("[data-coinshare]")]);assert.match(dl.suggestedFilename(),/\.png$/);
  await p.click("[data-coindone]");await p.waitForSelector(".mom",{state:"detached"});
  await p.click("[data-lf=returned],#view button:has-text('Returned')");await p.waitForSelector(".coins .ctile");
  assert.match(await p.locator(".coins").innerText(),/Came back to you[\s\S]*Jisan/i);
  await p.click(".ctile");await p.waitForSelector("#frm #f-settled");
  await ctx.close();
});
test("motion and graphics: a line drawing for each kind, which draws itself; a saved entry flies into the dial as a coin and the digits roll; the light follows the tilt; a new month turns the hand; none of it with Reduce motion",async()=>{
  const d="2026-12-01",E=[{id:"a1",type:"earning",date:d,amount:20000,desc:"Salary",createdAt:1},{id:"a2",type:"macro",date:d,amount:4000,desc:"House rent",createdAt:2},
    {id:"a3",type:"micro",date:d,amount:300,desc:"Rickshaw",createdAt:3},{id:"cash",type:"account",kind:"cash",name:"Cash",opening:9000,createdAt:4}];
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"Asia/Dhaka"}),p=await ctx.newPage(),errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.clock.setFixedTime(new Date("2026-12-22T12:00:00+06:00"));await routeGoogle(p);
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1");localStorage.setItem("mota-app",'{"open":{"light":true}}')}},E);
  await p.goto(origin+"/");await p.waitForSelector(".hero .watch");
  const total=()=>p.locator(".hero .big").textContent(),closed=()=>p.waitForSelector("#modal .overlay",{state:"detached"});
  const kind=l=>l.locator("svg.mi").evaluate(i=>[i.dataset.k,i.getAttribute("aria-hidden"),i.querySelectorAll("path").length]),drawn=()=>p.evaluate(()=>[...document.querySelectorAll("#view .mi path")].filter(x=>x.getAnimations().length).length);
  await p.waitForFunction(()=>!document.querySelector(".hero .big.counting"));assert.equal(await total(),"৳15,700");
  // the drawings: one line each, drawn as the page opens
  await tab(p,"money");
  assert.deepEqual(await p.evaluate(()=>{const b=document.querySelector(".mtot b.num");return[...new Set([b,...b.querySelectorAll(".od")].map(x=>getComputedStyle(x).fontSize))].length+":"+b.querySelectorAll(".od").length}),"1:4","Money's total rolls too, at its own size");
  await p.waitForFunction(()=>[...document.querySelectorAll("#view .mi path")].some(x=>x.getAnimations().length));
  assert.deepEqual(await kind(p.locator(".catr[data-cat='Rent']")),["Rent","true",1]);assert.deepEqual(await kind(p.locator(".catr[data-cat='Transport']")),["Transport","true",1]);
  assert.deepEqual(await kind(entry(p,"Rickshaw").locator(".eline")),["Transport","true",1]);
  // saving: a coin goes to the dial; the text is the new total from the start, the wheels wait for the coin and then stop on it
  await tab(p,"home");
  await p.evaluate(()=>{window.seen={coin:0,ping:0,first:null};new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(!n.classList)return;
    if(n.classList.contains("cfly")){const b=document.querySelector(".hero .big");seen.coin++;seen.first={text:b.textContent,wheels:b.querySelectorAll(".od").length}}if(n.classList.contains("ping"))seen.ping++}))).observe(document.body,{childList:true})});
  const save=async a=>{await p.click("#fab");await p.click(".addp [data-pick=expense]");await p.waitForSelector("#frm #f-expr");await p.fill("#f-desc","Bazar");await p.fill("#f-expr",a);await p.click("#frm button[type=submit]");await closed()};
  await save("1200");await p.waitForFunction(()=>seen.ping===1);
  assert.deepEqual(await p.evaluate(()=>seen),{coin:1,ping:1,first:{text:"৳14,500",wheels:5}});
  await p.waitForFunction(()=>!document.querySelector(".hero .big .od,.cfly,.ping"));assert.equal(await total(),"৳14,500");
  // another month: the hand goes round once, and ends where it belongs
  await p.click("#prevM");
  const turn=await p.evaluate(()=>{const a=document.querySelector(".watch .hand").getAnimations().find(x=>x.effect.getKeyframes().length===2&&!x.transitionProperty);return a.effect.getKeyframes().map(k=>+k.transform.match(/-?[\d.]+/)[0])});
  assert.ok(turn[0]-turn[1]>=240&&turn[0]-turn[1]<=720,"backwards, once round: "+turn);
  await p.click("#nextM");await p.waitForFunction(()=>!document.querySelector(".hero .big .od"));
  // tilt: the glint on the dial's edge moves, and its setting turns it off
  const tilt=g=>p.evaluate(async g=>{for(let i=0;i<12;i++){dispatchEvent(new DeviceOrientationEvent("deviceorientation",{alpha:0,beta:40,gamma:i?g:0}));await new Promise(r=>setTimeout(r,16))}const x=document.querySelector(".watch>.rim");return x?parseFloat(x.style.rotate)||0:null},g);
  assert.ok(await tilt(15)>10);
  const set=async want=>{await openMore(p,"light:");await p.waitForSelector("[data-more='light:'] .v:has-text('"+want+"')");await tab(p,"home")};
  await set("Off");assert.equal(await tilt(-15),null);assert.equal(await p.locator(".shn").count(),0);
  await set("On");assert.ok(await tilt(-15)<-10);
  // Reduce motion: the entry is saved and shown, nothing flies, rolls or moves
  await p.emulateMedia({reducedMotion:"reduce"});assert.equal(await tilt(15),null);
  await save("500");assert.equal(await total(),"৳14,000");assert.equal(await p.evaluate(()=>seen.coin+document.querySelectorAll(".od").length),1);
  await tab(p,"money");assert.equal(await p.locator(".catr .mi").count(),3);assert.equal(await drawn(),0);
  assert.deepEqual(errs,[]);await ctx.close();
});
test("back: goes to the page you came from at the same spot; closes a sheet first; the page's own ‹ button doesn't grow the history; on Home it asks once",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:700}}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  const d=new Date(),T=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-";
  const E=[...Array(40)].map((_,i)=>({id:"m"+i,type:"micro",date:T+String(1+i%27).padStart(2,"0"),amount:50+i,desc:"Cha "+i,expr:String(50+i),createdAt:i}));
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1")}},E);
  await p.goto(origin+"/?emulators");await p.waitForSelector("#view .hero");
  const at=()=>p.evaluate(()=>({h1:document.querySelector("#view h1")?.textContent||"Home",y:Math.round(scrollY),n:history.state.n,base:!!history.state.base}));
  const back=async()=>{await p.goBack();await p.waitForTimeout(150)};
  await goTab(p,"expense");await p.waitForSelector("#view h1:text-is('Expense')");
  await p.evaluate(()=>scrollTo(0,400));await p.waitForTimeout(100);
  await tab(p,"loan");await p.waitForSelector("#view h1:text-is('Loans')");
  await back();
  let w=await at();assert.equal(w.h1,"Expense");assert.equal(w.y,400,"back at the same spot");
  // an open sheet closes first, and the page stays
  await editEntry(p,p.locator(".ent").nth(2));
  const y=(await at()).y;
  await back();await p.waitForSelector("#modal .overlay",{state:"detached"});
  w=await at();assert.equal(w.h1,"Expense");assert.equal(w.y,y);
  // History and its ‹ Home: back where we were, without a new step
  await tab(p,"home");await p.waitForSelector("#view .hero");
  const n=(await at()).n;
  await p.click("[data-hist=all]");await p.waitForSelector("[data-home]");
  await p.click("[data-home]");await p.waitForSelector("#view .hero");
  assert.equal((await at()).n,n,"‹ Home went back a step");
  // back to the very first page, then one more Back says how to leave
  for(let i=0;i<8&&!(await at()).base;i++)await back();
  w=await at();assert.equal(w.base,true);assert.equal(w.h1,"Home");
  await p.waitForSelector(".toast:has-text('Go back once more to leave MoTa')");
  await ctx.close();
});
test("computer: Home in two columns that scroll on their own; a save keeps each where it was; Back brings them back; a phone keeps one column",async()=>{
  const ctx=await browser.newContext({viewport:{width:1280,height:640}}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  const d=new Date(),T=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-";
  const E=[...Array(30)].map((_,i)=>({id:"m"+i,type:"micro",date:T+String(1+i%27).padStart(2,"0"),amount:50+i,desc:"Cha "+i,expr:String(50+i),cat:"Food",createdAt:i}));
  E.push({id:"e1",type:"earning",date:T+"01",amount:30000,desc:"Salary",createdAt:50},{id:"b1",type:"budget",cat:"Food",amount:5000,createdAt:51},
    {id:"b2",type:"budget",cat:"Transport",amount:2000,createdAt:52},{id:"g1",type:"goal",name:"New phone",amount:40000,date:"",deposits:[],createdAt:53});
  await p.addInitScript(e=>{if(!localStorage.getItem("hisab-local-v1")){localStorage.setItem("hisab-local-v1",JSON.stringify(e));localStorage.setItem("mota-lp-skip","1")}},E);
  await p.goto(origin+"/?emulators");await p.waitForSelector("#view .hero");
  const cols=()=>p.evaluate(()=>{const c=[...document.querySelectorAll("#view .hcol")];
    return {shown:c.map(x=>getComputedStyle(x).display),box:c.map(x=>{const r=x.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width)]}),
      y:c.map(x=>Math.round(x.scrollTop)),room:c.map(x=>x.scrollHeight-x.clientHeight),win:document.documentElement.scrollHeight-innerHeight,shade:document.querySelector("header").classList.contains("scrolled")}});
  // side by side under the top bar: the month on the left, plans and recent entries on the right; the window itself doesn't scroll
  let c=await cols();
  assert.deepEqual(c.shown,["flex","flex"]);
  assert.ok(c.box[0][0]<c.box[1][0]&&c.box[0][1]===c.box[1][1]&&Math.abs(c.box[0][2]-c.box[1][2])<2,JSON.stringify(c.box));
  assert.ok(c.win<=0,"the page itself has nothing to scroll");assert.ok(c.room[0]>0&&c.room[1]>0,JSON.stringify(c.room));
  assert.equal(await p.locator(".hcol >> nth=0").locator(".hero").count(),1);
  assert.equal(await p.locator(".hcol >> nth=1").locator("h2:text-is('Recent this month')").count(),1);
  // the wheel over one column scrolls only that one, and the top bar gets its shadow
  const at=async k=>{const b=await p.locator(".hcol >> nth="+k).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2)};
  await at(1);await p.mouse.wheel(0,500);await p.waitForTimeout(400);
  c=await cols();assert.equal(c.y[0],0);assert.ok(c.y[1]>200,JSON.stringify(c.y));assert.equal(await p.evaluate(()=>scrollY),0);assert.ok(c.shade);
  await at(0);await p.mouse.wheel(0,120);await p.waitForTimeout(400);
  const row=p.locator(".hcol >> nth=1").locator(".ent").nth(3);await row.locator(".eline").click();await row.locator("[data-edit]").scrollIntoViewIfNeeded();await p.waitForTimeout(500);
  const before=(await cols()).y;assert.ok(before[0]>0&&before[1]>200,JSON.stringify(before));
  // a save draws Home again: each column stays where it was
  await editEntry(p,row);
  await p.fill("#f-desc","Cha with friends");await p.click("#frm button[type=submit]");
  await p.waitForSelector("#modal .overlay",{state:"detached"});await p.waitForSelector(".hcol .item:has-text('Cha with friends')");
  assert.deepEqual((await cols()).y,before);
  // another page is one column again; Back brings both columns back to where they were
  await tab(p,"money");await p.waitForSelector("#view .mtab.on");
  assert.equal(await p.evaluate(()=>document.body.classList.contains("hsplit")),false);
  await p.goBack();await p.waitForSelector("#view .hero");await p.waitForTimeout(150);
  assert.deepEqual((await cols()).y,before);
  // a phone: one column, and the page scrolls as before
  await p.setViewportSize({width:390,height:760});await p.waitForTimeout(200);
  c=await cols();assert.deepEqual(c.shown,["contents","contents"]);assert.ok(c.win>500,"the page scrolls");
  await ctx.close();
});
test("landing: signed out shows it first; without an account goes on to Home and is remembered; signing out brings it back",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  p.on("pageerror",e=>{throw e});
  await routeGoogle(p);
  await p.clock.setFixedTime(new Date("2026-12-22T12:00:00"));   // by day: after sunset the dial glows, and its colours differ
  await p.goto(origin+"/?emulators");
  await p.waitForSelector("#landing h1");
  assert.match(await p.locator("#landing").innerText(),/Take control of your finances[\s\S]*Get started[\s\S]*Try without an account[\s\S]*Powerful features[\s\S]*About MoTa[\s\S]*FAQ/i);
  assert.equal(await p.locator("header").isVisible(),false,"the app is hidden behind it");assert.equal(await p.locator("nav").isVisible(),false);
  assert.equal(await p.locator("#landing [data-lp=google]").count(),3,"Sign in, Get started, and Get started at the end");
  assert.equal(await p.locator(".lp-art .watch").count(),1,"the dial beside the headline");
  assert.deepEqual(await p.evaluate(()=>{const b=document.querySelector(".lp-art .big"),h=document.querySelector(".lp-art .hsub"),w=document.querySelector(".lp-art .watch");
    return[parseFloat(getComputedStyle(b).fontSize)>44,getComputedStyle(h).color===getComputedStyle(w).color,b.querySelectorAll(".cur").length]}),[true,true,1],"its amounts look like Home's");
  // every icon the manifest and the page name is there, at the size they say
  const icons=await p.evaluate(async()=>{const m=await(await fetch(document.querySelector("link[rel=manifest]").href)).json();
    const l=m.icons.map(i=>[i.src,+i.sizes.split("x")[0]]).concat([[document.querySelector("link[rel=apple-touch-icon]").href,180],[document.querySelector("link[rel=icon]").href,192],["icons/badge-96.png?v=3",96]]);
    return Promise.all(l.map(([src,n])=>new Promise(r=>{const i=new Image();i.onload=()=>r([src,i.naturalWidth===n&&i.naturalHeight===n]);i.onerror=()=>r([src,"missing"]);i.src=src})))});
  assert.equal(icons.length,6);assert.deepEqual(icons.filter(x=>x[1]!==true),[]);
  assert.equal(await p.locator("#fab").isVisible(),false,"the app's + stays with the app");
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390,"no sideways scroll");
  const b=await p.locator("[data-lp=local]").boundingBox();assert.ok(b.y+b.height<=844,"both buttons are on the first screen");
  // cards rise in as they scroll into view; a FAQ answer opens
  await p.locator("#lp-faq").scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>[...document.querySelectorAll("#lp-faq .lp-rv")].every(x=>x.classList.contains("in")));
  await p.click("#lp-faq summary:has-text('Who can see my entries')");
  assert.match(await p.locator("#lp-faq details[open]").innerText(),/Only you/);
  await p.click("[data-lp=local]");
  await p.waitForSelector("#landing",{state:"hidden"});
  await p.waitForSelector("#view .hero");assert.ok(await p.locator("nav").isVisible());
  assert.equal(await p.locator("#landing *").count(),0,"emptied when it goes");
  await p.reload();await p.waitForSelector("#view .hero");
  assert.equal(await p.locator("#landing").isVisible(),false,"without an account is remembered");
  // signed in: no landing, not even for a moment on the next load
  await signIn(p,"erin");
  await p.reload({waitUntil:"domcontentloaded"});
  assert.equal(await p.evaluate(()=>document.getElementById("landing").hidden),true);
  await p.waitForSelector("#me.in",{state:"attached"});
  await signOut(p);
  await p.waitForSelector("#landing h1");
  await ctx.close();
});
test("claude: a wrong address or an account that isn't invited changes nothing; then a message goes through the server to a preview and is saved",async()=>{
  const{createHandler}=await import("../claude-service/handler.js"),{createVerifier}=require("../agent-service/firebase-auth.js");
  const seen=[];let trouble=null;
  const ai=http.createServer((req,res)=>{let b="";req.on("data",c=>b+=c);req.on("end",()=>{
    if(req.method==="GET"){res.writeHead(200,{"Content-Type":"application/json"});return res.end(JSON.stringify({type:"model",id:"x"}))} // the check when Settings are saved or the page opens
    seen.push(JSON.parse(b));
    res.writeHead(trouble?402:200,{"Content-Type":"application/json"});
    res.end(JSON.stringify(trouble||{id:"m",type:"message",role:"assistant",model:"x",stop_reason:"end_turn",usage:{input_tokens:1,output_tokens:1},content:[{type:"text",text:'{"action":"add_expense","amount":340,"date":"today","description":"Biryani","expense_kind":"micro"}'}]}))})});
  await new Promise(r=>ai.listen(0,"127.0.0.1",r));
  const env={ALLOWED_ORIGINS:origin,ALLOWED_EMAILS:"someone@example.com",ANTHROPIC_API_KEY:"key-1",ANTHROPIC_BASE_URL:"http://127.0.0.1:"+ai.address().port};
  const handle=createHandler({verify:createVerifier({projectId:PID,emulator:true})}),log=console.error;console.error=()=>{};
  const srv=http.createServer((req,res)=>{const c=[];req.on("data",x=>c.push(x));req.on("end",async()=>{
    const r=await handle(new Request("http://x"+req.url,{method:req.method,headers:req.headers,body:c.length?Buffer.concat(c):undefined}),env);
    res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))})});
  await new Promise(r=>srv.listen(0,"127.0.0.1",r));
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  try{
    await makeAdmin("clara");await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"clara");await p.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith("mota-admin-")));
    const uid=await p.evaluate(()=>firebase.auth().currentUser.uid),conn=()=>p.evaluate(u=>JSON.parse(localStorage.getItem("mota-agent-conn-"+u)||"{}"),uid);
    await tab(p,"agent");await p.click("#agConnect");
    assert.equal(await p.locator("#clBox").isVisible(),false,"Gemini is still what's chosen");
    await p.selectOption("#f-engine","claude");assert.equal(await p.locator("#gemBox").isVisible(),false);
    const save=async(url,want)=>{await p.fill("#f-claudeUrl",url);await p.click("#frm button[type=submit]");await p.waitForFunction(t=>document.querySelector("#ferr").textContent.includes(t),want);assert.notEqual((await conn()).engine,"claude")};
    await save("","Enter the address");await save("http://example.com","Enter the address");
    await save("http://127.0.0.1:1","Can't reach your Claude server");
    const url="http://127.0.0.1:"+srv.address().port;
    await save(url,"doesn't know the Google account");
    if(process.env.MOTA_SHOTS)await p.screenshot({path:path.join(process.env.MOTA_SHOTS,"claude-settings.png")});
    env.ALLOWED_EMAILS="clara@example.com";
    await p.click("#frm button[type=submit]");await p.waitForSelector("#agStatus:has-text('Ready · Claude Haiku 5.5')");
    await p.waitForSelector("#modal .overlay",{state:"detached"});
    await p.route(url+"/parse",r=>r.abort(),{times:1}); // the first request gets no answer: the app asks again by itself
    await p.fill("#agInput","aj biryani 340");await p.click("#agSendBtn");await p.waitForSelector("#agOk");
    assert.match(await p.locator(".preview").innerText(),/৳340/);assert.equal((await firestoreDocs(uid)).length,0,"nothing is saved before confirming");
    await p.click("#agOk");await p.waitForFunction(()=>[...document.querySelectorAll(".msg.agent")].some(m=>m.textContent.startsWith("Saved ✓")));
    assert.equal((await firestoreDocs(uid)).length,1);
    assert.deepEqual(seen[0].messages.at(-1),{role:"user",content:"aj biryani 340"});assert.doesNotMatch(JSON.stringify(seen),new RegExp(uid+"|clara@|ag_[0-9a-f]{24}"),"no ledger, no account");
    // the credit runs out: it says so and keeps the message
    trouble={type:"error",error:{type:"billing_error",message:"no credit left"}};
    await p.fill("#agInput","aj cha 20");await p.click("#agSendBtn");await p.waitForSelector(".msg.agent.err");
    assert.match(await p.locator(".msg.agent.err").last().getAttribute("data-text"),/credit or spend limit is used up/);assert.match(await p.locator("#agStatus").innerText(),/Claude API credit used up/);
    await p.reload();await p.waitForSelector("#agStatus:has-text('Ready · Claude Haiku 5.5')").catch(async()=>{await tab(p,"agent");await p.waitForSelector("#agStatus:has-text('Ready · Claude Haiku 5.5')")});
  }finally{console.error=log;await ctx.close();srv.closeAllConnections();srv.close();ai.closeAllConnections();ai.close()}
});
// one signed-in person with a name, a phone 360 wide, and projects written straight into their entries
async function billPhone(sub,name,{still=true}={}){
  const ctx=await browser.newContext({viewport:{width:360,height:780},reducedMotion:still?"reduce":"no-preference"}),p=await ctx.newPage();
  p.errs=[];p.on("pageerror",e=>p.errs.push(String(e)));p.setDefaultTimeout(9000);
  await routeGoogle(p);await p.clock.setFixedTime(new Date("2026-12-29T12:00:00"));await p.goto(origin+"/?emulators");await p.waitForFunction(()=>window.firebase&&firebase.apps.length);
  await p.evaluate(([sub,name])=>firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({sub,name,email:sub+"@example.com",email_verified:true}))),[sub,name]);
  await p.waitForSelector("#me.in",{state:"attached"});
  p.put=(id,d)=>p.evaluate(([id,d])=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc(id).set(d),[id,d]);
  p.list=async()=>{if(await p.locator("[data-back]").count())await p.click("[data-back]");else{await tab(p,"more");await p.click("[data-more='tab:project']")}await p.waitForSelector(".pjh")};
  p.open=async id=>{await p.list();await p.click(`[data-open='${id}']`);await p.waitForSelector(".pdl")};
  p.done=()=>ctx.close();
  return p;
}
const bill=(name,createdAt,names,items,x)=>Object.assign({type:"project",name,date:"2026-12-18",createdAt,members:names.map(n=>Array.isArray(n)?{name:n[0],pct:n[1]}:{name:n,pct:null}),
  items:items.map(([label,amount,paidBy,cat])=>({cat:cat||"Food",label,amount,paidBy}))},x||{});
const marks=p=>p.evaluate(()=>["on","x","f"].map(c=>document.querySelectorAll(".pdl .tk."+c).length));
test("a shared bill read by one of its people: the dial says what I owe or get, sixty marks for my share and gold for what I paid on top, everyone on one scale, my payments on the big cards",async()=>{
  const p=await billPhone("shared-bill","Mish Nayeem");
  try{
    await p.put("b1",bill("Mukta Biriyani",4,["Jisan","Noman","Nayeem"],[["Chap polao",1000,"Jisan"],["Rickshaw",120,"Noman","Transportation"],["Rickshaw",100,"Nayeem","Transportation"]]));
    await p.put("b2",bill("Cox trip",3,["Rafi","Sabbir","Nayeem","Joy","Tania","Imran"],[["Hotel",9000,"Rafi"],["Seafood",5400,"Sabbir"],["Bus",4800,"Nayeem"],["Jeep",2400,"Joy"],["Snacks",1200,"Tania"]]));
    await p.put("b3",bill("Office lunch",2,["Rafi","Joy"],[["Lunch",1500,"Rafi"]]));
    await p.put("b4",bill("BBQ",1,["Rafi","Nayeem"],[["Chicken",1200,"Rafi"]],{payments:[{from:"Nayeem",to:"Rafi",amount:600,date:"2026-12-19",createdAt:1}]}));
    // the list: what I get and owe in all, what's open on metal with my part, what's settled below
    await p.list();
    assert.equal(plain(await p.locator(".pjsum").innerText()),"You get ৳1,000 You owe ৳306.67");
    assert.deepEqual((await p.locator(".pjc").allInnerTexts()).map(plain),["Mukta Biriyani 18 Dec, 3 people You owe Jisan ৳306.67 paid 100 of 407","Cox trip 18 Dec, 6 people Joy owes you ৳1,000 paid 4,800 of 3,800","Office lunch 18 Dec, 2 people Total cost ৳1,500 750 to settle"]);
    assert.deepEqual((await p.locator(".pjdone .item").allInnerTexts()).map(plain),["BBQ 18 Dec, 2 people ৳1,200"]);
    assert.equal(new Set(await p.locator(".pjc").evaluateAll(l=>l.map(x=>getComputedStyle(x).backgroundImage))).size,3,"each on a metal of its own");
    // I owe: a quarter of my share paid is fifteen marks, and the hand stands there
    await p.open("b1");
    assert.equal(await dial(p),"You owe Jisan ৳306.67 you paid ৳100 of ৳407");
    assert.deepEqual(await marks(p),[15,0,45]);assert.equal(await p.locator(".pdl svg").evaluate(x=>x.style.getPropertyValue("--ha")),"90deg");
    assert.equal(await person(p,"You"),"You owe ৳306.67 paid ৳100");assert.equal(await person(p,"Jisan"),"Jisan gets ৳593.34 paid ৳1,000");
    assert.equal(await p.textContent(".ppl .note"),"share ৳406.67 each");
    // one scale: every notch at the same place, the longest groove is the one who paid most
    const g=await p.locator(".pp .gv").evaluateAll(l=>l.map(x=>["--p","--x","--n"].map(k=>+x.style.getPropertyValue(k))));
    assert.deepEqual(g,[[40.67,100,40.67],[12,12,40.67],[10,10,40.67]]);
    assert.deepEqual(await payments(p),["You pay Jisan ৳306.67 Mark paid","Noman pays Jisan ৳286.67 Mark paid"]);
    assert.deepEqual(await p.locator(".pcard").evaluateAll(l=>l.map(x=>x.classList.contains("big"))),[true,false]);
    assert.equal(await p.locator(".psec h2:has-text('Payments'),.psec h2:has-text('Income')").count(),0);
    // tapping a cost on the receipt opens it
    assert.equal(await p.textContent(".rhint"),"Tap a cost to change it");
    await p.click(".rl:has-text('Chap polao')");await p.waitForSelector("#f-amount");assert.equal(await p.inputValue("#f-amount"),"1000");
    await p.click("#modal [data-close]");await p.waitForSelector("#modal .overlay",{state:"detached"});
    await p.open("b2");assert.equal(await p.locator(".rhint").count(),0,"said until the first tap");await p.open("b1");
    // the summary text for the group
    await p.click(".pjend [data-messsum]");await p.waitForSelector("#msum");
    assert.match(await p.inputValue("#msum"),/^Mukta Biriyani[\s\S]*৳1,220[\s\S]*Nayeem → Jisan: ৳306\.67/);
    await p.click(".sheet [data-close]");await p.waitForSelector("#msum",{state:"detached"});
    // paid: even, all sixty lit; the payment is kept in its own section; without motion there's no stamp to wait for
    await p.click(".pcard.big [data-paid]");await p.waitForFunction(()=>document.querySelector(".pdl h2").textContent==="You’re even");
    assert.equal(await dial(p),"You’re even ৳406.67 your share, all paid");assert.deepEqual(await marks(p),[60,0,0]);
    assert.equal(await p.locator(".pcard").count(),1);assert.match(plain(await p.locator(".psec:has(h2:has-text('Payments'))").innerText()),/You paid Jisan ৳306\.67/);
    // I get: the share is full, and what I paid on top of it takes the end of the dial in gold
    await p.open("b2");
    assert.equal(await dial(p),"Joy owes you ৳1,000 you paid ৳4,800 of ৳3,800");
    const[on,gold,off]=await marks(p);assert.deepEqual([on+gold,off],[60,0]);assert.equal(gold,Math.round(60*1000/4800));
    assert.deepEqual((await payments(p))[0],"Joy pays you ৳1,000 Mark paid");
    // nobody here has my name: the total, and how much is left
    await p.open("b3");assert.equal(await dial(p),"Total ৳1,500 ৳750 left to settle");assert.equal(await p.locator(".pcard.big").count(),0);
    assert.deepEqual(p.errs,[]);
  }finally{await p.done()}
});
test("a shared bill with 2 to 10 people, long names and big amounts at 360px in the three themes: nothing cut, nothing on top of anything, nothing sideways; more than 12 costs wait behind Show all",async()=>{
  const p=await billPhone("many-people","Mish Nayeem");
  const names=["Nayeem","Mohammad Rezwanul Karim Chowdhury","Khandaker Tanvirul Islam","Noman","আব্দুল্লাহ আল মামুন","Jisan","Sadia","Wolfeschlegelsteinhausen","Tania","Imran"],cat=["Hotel","Transportation","Food"];
  const costs=(n,c,f)=>Array.from({length:c},(_,i)=>[["Hotel, sea side room for three nights","Bus tickets","Tea","Boat to Saint Martin and back again"][i%4]+" "+(i+1),[125000.5,4800,120,18000.75][i%4]*f,names[(i*7+3)%n],cat[i%3]]);
  // what would look broken: a page that goes sideways, two things on top of each other, text wider than its box
  const broken=()=>p.evaluate(()=>{const out=[],R=e=>e.getBoundingClientRect(),W=innerWidth;if(document.documentElement.scrollWidth>W)out.push("sideways "+document.documentElement.scrollWidth);
    const apart=(a,b,why)=>{if(!a||!b)return;const x=R(a),y=R(b);if(x.width&&y.width&&x.right>y.left+.5&&x.left<y.right-.5&&x.bottom>y.top+.5&&x.top<y.bottom-.5)out.push(why+": "+a.textContent.trim()+" / "+b.textContent.trim())};
    const text=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()};
    document.querySelectorAll(".pcard").forEach(c=>{apart(c.querySelector(".pw"),c.querySelector(".paidbtn"),"names on Mark paid");const b=c.querySelector(":scope>b"),m=c.querySelector(".paidbtn");if(b&&m&&text(b).right>R(m).left)out.push("amount under Mark paid: "+b.textContent)});
    document.querySelectorAll(".pn").forEach(c=>{const t=c.querySelector(".t"),b=c.querySelector(".bal");if(b&&text(b).right>W-19)out.push("balance too wide");if(t.textContent.length>8&&R(t).width<70)out.push("no room for "+t.textContent)});
    document.querySelectorAll(".pjc").forEach(c=>{const b=c.querySelector(".pl b"),r=c.querySelector(".pr");if(R(r).width&&text(b).right>R(r).left)out.push("amount on the ring: "+b.textContent)});
    document.querySelectorAll(".rl,.rs,.rtot").forEach(c=>{const b=c.querySelector(".num");if(text(c).right>R(document.querySelector(".paper")).right-10)out.push("off the paper: "+c.textContent)});
    const w=document.querySelector(".pdl");if(w){const o=R(w),cx=o.left+o.width/2,cy=o.top+o.height/2,rad=o.width/2*.76;for(const q of["h2",".big",".hsub"]){const t=text(w.querySelector(q));for(const[x,y]of[[t.left,t.top],[t.right,t.top],[t.left,t.bottom],[t.right,t.bottom]])if(Math.hypot(x-cx,y-cy)>rad+3){out.push("on the marks: "+w.querySelector(q).textContent);break}}}
    document.querySelectorAll("#view button").forEach(b=>{const r=R(b);if(r.width&&(r.height<32||r.right>W+7||r.left<-7))out.push("button "+Math.round(r.height)+": "+b.textContent.trim().slice(0,30))});
    return out});
  try{
    for(let n=2;n<=10;n++)await p.put("n"+n,bill(n===10?"Saint Martin and Cox's Bazar family trip with everyone from the office":"Trip of "+n,n,names.slice(0,n),costs(n,n===10?18:n+2,n===9?80:n%2?.1:1)));
    for(const th of["","plum","orange"]){
      await p.evaluate(t=>{localStorage.setItem("mota-theme",t);t?document.documentElement.dataset.theme=t:delete document.documentElement.dataset.theme},th);
      await p.list();assert.equal(await p.locator(".pjc").count(),9);assert.deepEqual(await broken(),[],th+" list");
      for(let n=2;n<=10;n++){await p.open("n"+n);assert.equal(await p.locator(".pp").count(),n);assert.deepEqual(await broken(),[],`${th||"olive"}, ${n} people`)}
      const own=await p.evaluate(()=>[getComputedStyle(document.querySelector(".pdl"),"::after").backgroundImage,getComputedStyle(document.querySelector(".pcard.big")).backgroundImage]);
      assert.ok(own.every(u=>u.includes(th||"olive")),"its own dial and card metal: "+own);
    }
    // 18 costs: the newest twelve, then all, then twelve again
    assert.equal(await p.locator(".rl").count(),12);assert.match(await p.locator(".rl .t").first().innerText(),/ 18$/);
    assert.equal(await p.textContent("[data-billall]"),"Show all 18");await p.click("[data-billall]");assert.equal(await p.locator(".rl").count(),18);
    await p.click("[data-billall]");assert.equal(await p.locator(".rl").count(),12);
    await p.open("n9");assert.equal(await p.locator("[data-billall]").count(),0,"11 costs are all there");
    assert.deepEqual(p.errs,[]);
  }finally{await p.done()}
});
test("Mark paid with motion: the card is stamped where it lies and folds away, and the dial's hand and the grooves go to their new places when they're seen",async()=>{
  const p=await billPhone("stamped","Mish Nayeem",{still:false});
  try{
    await p.clock.resume();
    await p.put("s1",bill("Mukta Biriyani",1,["Jisan","Noman","Nayeem"],[["Chap polao",1000,"Jisan"],["Rickshaw",120,"Noman"],["Rickshaw",100,"Nayeem"]]));
    await p.open("s1");await p.waitForTimeout(1900);
    const hand=()=>p.locator(".pdl .hand").evaluate(h=>{const m=new DOMMatrix(getComputedStyle(h).transform);return Math.round((Math.atan2(m.b,m.a)*180/Math.PI+360)%360)});
    assert.equal(await hand(),90);
    await p.locator(".pcard.big").scrollIntoViewIfNeeded();await p.evaluate(()=>{const r=document.querySelector(".pcard.big").getBoundingClientRect();scrollBy(0,r.top-120)});await p.waitForTimeout(200);
    const top=()=>p.locator(".pcard").first().evaluate(x=>Math.round(x.getBoundingClientRect().top)),was=await top();
    await p.click(".pcard.big [data-paid]");await p.waitForSelector(".pcard.paid .pstamp");
    assert.equal(plain(await p.locator(".pcard.paid .pstamp").textContent()),"Paid29 Dec");assert.equal(await p.locator(".pcard.paid [data-paid]").count(),0);
    assert.equal(await p.locator(".pcard").count(),2);await p.waitForTimeout(600);assert.ok(Math.abs(await top()-was)<=1,"it stays where it was");
    assert.equal(await hand(),90,"the hand waits until it's seen");
    await p.waitForSelector(".pcard.paid",{state:"detached"});assert.equal(await p.locator(".pcard").count(),1);
    await p.evaluate(()=>scrollTo(0,0));await p.waitForFunction(()=>!document.querySelector(".pdl svg").getAnimations({subtree:true}).length);
    assert.equal(await hand(),0,"round to the top: all of the share is paid");
    assert.deepEqual(p.errs,[]);
  }finally{await p.done()}
});
test("signed out: agent is disabled",async()=>{
  await signOut(page);
  await page.waitForSelector("[data-lp=local]");   // signing out shows the landing first
  await page.click("[data-lp=local]");
  await page.waitForSelector("#me:not(.in)",{state:"attached"});
  await tab(page,"agent");
  assert.match(await page.locator("#view").innerText(),/Sign in to use the agent/);
});

/* ---------- live rooms: one bill, several phones ---------- */
const BBQ={type:"project",name:"BBQ",date:"2026-12-20",createdAt:5,members:["Rafi","Nayeem","Sabbir","Joy"].map(name=>({name,pct:null})),
  items:[["Chicken",1200,"Rafi"],["Spices",400,"Nayeem"],["Coal",500,"Sabbir"],["Stand",700,"Joy"]].map(([label,amount,paidBy])=>({cat:"Food",label,amount,paidBy}))};
// a phone of its own, signed in as someone; what goes wrong on it is kept in p.errs
async function phone(who,o){
  o=o||{};const ctx=await browser.newContext(Object.assign({viewport:{width:360,height:780}},o.ctx));ctx.setDefaultTimeout(12000);const p=await ctx.newPage();p.errs=[];p.on("pageerror",e=>p.errs.push(String(e)));
  p.on("console",m=>{if(m.type()==="error"&&!/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text()))p.errs.push(m.text())});await routeGoogle(p);
  await p.goto(origin+"/?emulators"+(o.join?"&join="+o.join:""));if(!o.out)await enter(p,who,o.as);return p;
}
async function enter(p,who,as){
  await p.waitForFunction(()=>window.firebase&&firebase.apps.length);
  await p.evaluate(([n,id])=>firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({sub:"live-"+id,email:id+"@example.com",name:n,email_verified:true}))),[who,as||who.toLowerCase().replace(/\s/g,"")]);
  await p.waitForSelector("#me.in",{state:"attached"});
}
const has=(p,sel,ms)=>p.waitForSelector(sel,{timeout:ms||9000});
const myDoc=(p,id,d)=>p.evaluate(([id,d])=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").doc(id).set(d),[id,d]);
const settleRows=p=>p.locator(".settle .pcard").evaluateAll(l=>l.map(r=>r.innerText.replace(/\s+/g," ").trim()));
const balances=p=>p.locator(".pp").evaluateAll(l=>l.map(r=>r.querySelector(".t").firstChild.textContent.trim()+" "+r.querySelector(".bal").textContent).sort());
async function cost(p,what,amount){
  await p.click("[data-addcost] >> nth=0");await p.waitForSelector("#frm #f-label");await p.click("#frm [data-fill='f-cat']:has-text('Food')");await p.fill("#f-label",what);await p.fill("#f-amount",String(amount));
}
const save=async p=>{await p.click("#frm button[type=submit]");await p.waitForSelector("#frm",{state:"detached",timeout:7000})};
const joinBy=async(p,code)=>{await openMore(p,"room:join");await p.fill("#f-code",code);await p.click("#frm button[type=submit]");await has(p,"#frm h1:has-text('Join “')");await save(p);await has(p,".lreq:has-text('Waiting for')")};

test("live rooms: off by default, with nothing of it on any page and none of its code loaded; projects are as they were",async()=>{
  const p=await phone("Solo");await myDoc(p,"p1",BBQ);
  const loaded=()=>p.evaluate(()=>!!window.MoTaRoom||!!window.MoTaRoomUI||!!document.querySelector("script[src*=room],#roomCss"));
  await tab(p,"more");assert.ok(!(await moreRows(p,"With others")).some(x=>/room/i.test(x)));
  for(const k of["live","livemess","work"])assert.equal(await p.locator(`[data-more='add:${k}']`).count(),1,"only its row under Add to MoTa");
  await goTab(p,"project");await p.click(":is(.pjc,.item):has-text('BBQ')");await has(p,"h2:has-text('Settle up')");
  assert.equal(await p.locator("[data-room],.pill.live").count(),0);assert.doesNotMatch(await p.locator("#view").innerText(),/live|invite|room/i);
  assert.deepEqual(await settleRows(p),["Nayeem pays Rafi ৳300 Mark paid","Sabbir pays Rafi ৳200 Mark paid"]);
  await cost(p,"Ice",100);assert.equal(await p.locator("#frm [data-for]").count(),0,"no For whom in an ordinary bill");await p.click("#frm [data-close]");
  assert.equal(await loaded(),false);
  await p.reload();await p.waitForSelector("#me.in",{state:"attached"});await p.waitForTimeout(800);assert.equal(await loaded(),false);
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("live rooms: refused until the new rules are published, then they open by themselves, without a reload",async()=>{
  const rules=fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8"),publish=async t=>assert.equal((await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}:securityRules`,{method:"PUT",body:JSON.stringify({rules:{files:[{name:"firestore.rules",content:t}]}})})).status,200);
  const back=p=>p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange"))),old=rules.replace("match /rooms/{r} {\n      allow read: if ","match /rooms/{r} {\n      allow read: if false && ");assert.notEqual(old,rules);
  const p=await phone("Nayeem");
  try{
    await publish(old);await openMore(p,"add:live");await has(p,"h1:has-text('Live rooms')");await p.keyboard.press("Escape");await goTab(p,"project");
    await has(p,".lreq:has-text(\"Live rooms can't open\")");await p.click("[data-room='again:']");await has(p,".toast:has-text('Still refused')");assert.equal(await p.locator(".lreq").count(),1);
    await publish(rules);await back(p);await p.waitForSelector(".lreq",{state:"detached"});
    // and with the button, when it's still open in front of you
    await publish(old);await p.reload();await p.waitForSelector("#me.in",{state:"attached"});await goTab(p,"project");await has(p,"[data-room='again:']");
    await publish(rules);await p.click("[data-room='again:']");await p.waitForSelector(".lreq",{state:"detached"});
  }finally{await publish(rules)}
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("live rooms: a bill goes live; two phones join after Allow, add at the same time, settle with I paid and Got it, close; a stranger gets nothing",async()=>{
  const N=await phone("Nayeem"),R=await phone("Rafi"),X=await phone("Tania");await myDoc(N,"p1",BBQ);
  // turning it on opens it
  await openMore(N,"add:live");await has(N,"h1:has-text('Live rooms')");await N.click(".chip:has-text('BBQ')");
  await has(N,"h1:has-text('Invite friends')");assert.equal(await N.locator("[data-me][aria-pressed=true]").innerText(),"Nayeem","found by the Google name");await N.click("#frm button[type=submit]");
  const code=(await (await has(N,"#lrCode")).innerText()).replace(/\s/g,"");assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);await N.click(".sheet [data-close]");
  await has(N,"#view .lroom");assert.deepEqual(await settleRows(N),["You pay Rafi ৳300 I paid","Sabbir pays Rafi ৳200 Mark paid"]);
  // the old bill is a copy to read, and the list shows both
  await N.click("[data-back]");await has(N,":is(.pjc,.item):has-text('Live')");assert.equal(await N.locator(":is(.pjc,.item):has(.t:has-text('BBQ'))").count(),2);
  await N.click(".item:has(.pill:text-is('Copy'))");await has(N,"text=This bill is live now");
  assert.equal(await N.locator("[data-addcost],[data-editproj],[data-paid],[data-addinc],[data-addpay]").count(),0);assert.equal(await N.locator("#fab").isVisible(),false);
  await N.click("button:has-text('Open the room')");await has(N,"#view .lroom");
  // a wrong code, then the right one, typed small and with a space; asking lets nobody in
  await openMore(R,"add:live");await has(R,"h1:has-text('Live rooms')");await R.click("[data-h=join]");await R.fill("#f-code","ab");await R.click("#frm button[type=submit]");await has(R,".err:has-text('6 letters and numbers')");
  await R.fill("#f-code","ZZZZZZ");await R.click("#frm button[type=submit]");await has(R,".err:has-text('No room uses this code')");await R.click(".sheet [data-close]");
  await joinBy(R,code.slice(0,3).toLowerCase()+" "+code.slice(3));
  assert.equal(await R.locator(".pill.live").count(),0,"the code alone opens nothing");
  await has(N,".lreq:has-text('Rafi wants to join')");await N.click(".lreq [data-room^=allow]");
  await has(N,"h1:has-text('Is Rafi one of these?')");assert.equal(await N.locator("[data-who][aria-pressed=true]").innerText(),"Rafi");await save(N);
  await has(R,":is(.pjc,.item):has(.pill.live)");await R.click(":is(.pjc,.item):has(.pill.live)");await has(R,"#view .lroom");
  assert.deepEqual(await settleRows(R),["Nayeem pays you ৳300 Nayeem taps “I paid” first","Sabbir pays you ৳200 Got it"]);
  // both add a cost at the same moment: both are there on both phones, with who wrote them
  await cost(N,"Drinks",400);await N.waitForTimeout(100);await cost(R,"Charcoal",240);await R.click("#frm [data-for='Joy']");await R.click("#frm [data-for='Rafi']");
  await Promise.all([N.click("#frm button[type=submit]"),R.click("#frm button[type=submit]")]);
  for(const p of[N,R]){await has(p,".rl:has-text('Drinks')");await has(p,".rl:has-text('Charcoal')")}
  assert.match(await N.locator(".rl:has-text('Charcoal')").innerText(),/for Rafi, Joy, added by Rafi/);assert.doesNotMatch(await R.locator(".rl:has-text('Charcoal')").innerText(),/added by/);
  assert.deepEqual(await balances(N),["Joy owes ৳220","Rafi gets ৳520","Sabbir owes ৳300","You even"]);assert.deepEqual(await balances(R),["Joy owes ৳220","Nayeem even","Sabbir owes ৳300","You get ৳520"]);
  // Nayeem's cost opens to read on Rafi's phone; the owner can change Rafi's, and the log tells it
  await R.click(".rl:has-text('Drinks')");await has(R,".sheet .lfacts");assert.equal(await R.locator("#delBtn,#frm").count(),0);await R.click(".sheet [data-close]");
  await N.click(".rl:has-text('Drinks')");await has(N,"#delBtn");await N.click("#delBtn");await N.click("#delBtn");await has(N,".toast:has-text('Cost deleted')");
  await N.click(".rl:has-text('Charcoal')");await N.click("#frm [data-for='']");await N.fill("#f-amount","200");await save(N);await has(R,".rl:has-text('changed by Nayeem')");
  await N.click("[data-room=log]");await has(N,"#lrLog li:has-text('changed “Charcoal”: ৳240 → ৳200, for Rafi, Joy → everyone')");await has(N,"#lrLog li:has-text('deleted “Drinks” ৳400')");await has(N,"#lrLog li:has-text('let Rafi in as Rafi')");await N.click(".sheet [data-close]");
  await N.click(".rl:has-text('Charcoal')");await N.click("#delBtn");await N.click("#delBtn");await has(R,".settle .pcard:has-text('৳300')");
  // settle: I paid on one phone isn't settled until Got it on the other
  await N.click("[data-room='pay:0']");await has(N,".pcard:has-text('Waiting for Rafi to tap')");await has(R,".pcard:has-text('Did you get it?')");
  assert.ok((await balances(R)).includes("Nayeem owes ৳300"));
  await R.click("[data-room^=got]");await N.waitForFunction(()=>[...document.querySelectorAll(".pp")].some(r=>/You/.test(r.textContent)&&/even/.test(r.querySelector(".bal").textContent)));
  await R.click(".pcard:has-text('Sabbir') button:has-text('Got it')");await has(N,".evenbox:has-text('All settled')");
  // the summary for friends who don't use MoTa
  await N.click("[data-messsum]");assert.match(await N.inputValue("#msum"),/^BBQ · split bill\nTotal: ৳2,800 \(4 costs\), ৳700 each[\s\S]*Everyone is even/);await N.click(".sheet [data-close]");
  // a third account: no room, no answer from the database
  const rid=await N.evaluate(()=>JSON.parse(localStorage.getItem("mota-live-"+firebase.auth().currentUser.uid)).from.p1);
  assert.deepEqual(await X.evaluate(async rid=>{const f=firebase.firestore(),out=[];for(const g of[()=>f.doc("rooms/"+rid).get(),()=>f.collection("rooms/"+rid+"/entries").get(),()=>f.collection("rooms").get()])out.push(await g().then(()=>"open",e=>e.code));return out},rid),Array(3).fill("permission-denied"));
  // closing: read-only for everyone, and each is asked once about their own share
  await N.click("[data-room=close]");await has(N,"h1:has-text('Close “BBQ”?')");await save(N);
  for(const p of[N,R]){await has(p,".lreq:has-text('Add your share, ৳700')");assert.equal(await p.locator("[data-addcost],[data-addpay],[data-room=edit],[data-room=share]").count(),0);assert.equal(await p.locator("#fab").isVisible(),false)}
  await N.click("[data-room=myshare]");await has(N,".toast:has-text('added to your expenses')");await N.waitForSelector("[data-room=myshare]",{state:"detached"});
  await R.click("[data-room=noshare]");await R.waitForSelector("[data-room=myshare]",{state:"detached"});
  const uid=await N.evaluate(()=>firebase.auth().currentUser.uid),mine=(await firestoreDocs(uid)).find(d=>d.id==="share-"+rid);assert.equal(mine.f.type.stringValue,"micro");assert.equal(Number(mine.f.amount.integerValue),700);
  await R.click("[data-room=leave]");await has(R,"h1:has-text('off your list?')");await save(R);await has(R,"h1:has-text('Projects')");assert.equal(await R.locator(":is(.pjc,.item):has-text('BBQ')").count(),0);
  for(const p of[N,R,X])assert.deepEqual(p.errs.filter(e=>!/permission/i.test(e)),[]);
  for(const p of[N,R,X])await p.context().close();
});

test("live rooms: an invite link is remembered through Google sign-in; no internet says Waiting to send; a room goes back to being an ordinary bill with every cost",async()=>{
  const N=await phone("Nayeem Two");await myDoc(N,"t1",Object.assign({},BBQ,{name:"Sajek trip"}));
  await openMore(N,"add:live");await N.click(".chip:has-text('Sajek trip')");await N.click("#frm [data-me='Nayeem']");await N.click("#frm button[type=submit]");
  const code=(await (await has(N,"#lrCode")).innerText()).replace(/\s/g,"");await N.click(".sheet [data-close]");
  // the link: the code leaves the address, the sign-in page says what it's for, and after signing in it asks to join
  const S=await phone("Sabbir Khan",{join:code,out:true});await has(S,".sheet:has-text(\"You're invited to a live room\") #lrIn");
  assert.equal(new URL(S.url()).searchParams.has("join"),false);assert.match(await S.locator(".lcode").innerText(),new RegExp(code.slice(0,3)+" "+code.slice(3)));
  await S.reload();await has(S,"#lrIn");await enter(S,"Sabbir Khan");
  await has(S,"h1:has-text('Join “Sajek trip”?')");assert.equal(await S.inputValue("#f-name"),"Sabbir Khan");await save(S);await has(S,".lreq:has-text('Waiting for “Sajek trip”')");
  // Decline first: told, and can ask again
  await has(N,".lreq:has-text('Sabbir Khan wants to join')");await N.click("[data-room^=decline]");await has(S,".toast:has-text(\"You weren't let into\")",12000);
  await joinBy(S,code);await has(N,"[data-room^=allow]");await N.click("[data-room^=allow]");assert.equal(await N.locator("[data-who][aria-pressed=true]").innerText(),"Sabbir");await save(N);
  await has(S,":is(.pjc,.item):has(.pill.live)");await S.click(":is(.pjc,.item):has(.pill.live)");await has(S,".rl:has-text('Coal')");
  // no internet: the form closes, the cost says it waits, and it arrives later
  await S.context().setOffline(true);await S.waitForTimeout(200);await cost(S,"Boat",400);await save(S);await has(S,".rl:has-text('Boat') .rwait:has-text('Waiting to send')");
  assert.equal(await N.locator(".rl:has-text('Boat')").count(),0);
  await S.context().setOffline(false);await has(N,".rl:has-text('Boat')",40000);await S.waitForFunction(()=>!/Waiting to send/.test(document.querySelector("#view").textContent),null,{timeout:20000});
  // a new code ends the old one
  await N.click("[data-room=share]");await N.click("#lrNew");await N.waitForFunction(c=>{const e=document.querySelector("#lrCode");return e&&e.textContent.replace(/\s/g,"")!==c},code);await N.click(".sheet [data-close]");
  const X=await phone("Tania Two");await openMore(X,"add:live");await X.click("[data-h=join]");await X.fill("#f-code",code);await X.click("#frm button[type=submit]");await has(X,".err:has-text('No room uses this code')");
  // back to an ordinary bill of the owner's own: over the old copy, with the new cost, and it can be changed again
  await N.click("[data-room=keep]");await has(N,"h1:has-text('Make it your own bill?')");await save(N);await has(N,"[data-editproj]");
  assert.deepEqual(await N.locator(".rl .t").allInnerTexts(),["Boat","Stand","Coal","Spices","Chicken"]);assert.match(await N.locator(".rl:has-text('Boat')").innerText(),/Sabbir Khan paid/);assert.equal(await N.locator("[data-room^=invite]").count(),1);
  await N.click("[data-back]");await has(N,":is(.pjc,.item):has-text('Sajek trip')");assert.equal(await N.locator(":is(.pjc,.item):has-text('Sajek trip')").count(),1);
  await has(S,".pill:text-is('Closed')");assert.equal(await S.locator("[data-addcost]").count(),0);
  // a phone where the add-on was never chosen turns it on by itself for someone who is in a room
  const S2=await phone("Sabbir Khan");await has(S2,".toast:has-text('Live rooms is on')");await goTab(S2,"project");await has(S2,":is(.pjc,.item):has-text('Sajek trip')");
  for(const p of[N,S,X,S2]){assert.deepEqual(p.errs,[]);await p.context().close()}
});

// a room of its own for a test: Nayeem's Picnic bill, with Joy Das let in ("": as someone new, "Joy": as the Joy who was a name)
async function picnic(k,joy){
  const N=await phone("Nayeem",{as:"n"+k}),J=await phone("Joy Das",{as:"j"+k});await myDoc(N,"k1",Object.assign({},BBQ,{name:"Picnic"}));
  await openMore(N,"add:live");await N.click(".chip:has-text('Picnic')");await N.click("#frm button[type=submit]");const code=await (await has(N,"#lrCode")).innerText();await N.click(".sheet [data-close]");
  await openMore(J,"add:live");await J.click(".sheet [data-close]");await joinBy(J,code);
  await has(N,"[data-room^=allow]");await N.click("[data-room^=allow]");await N.click(joy?`[data-who]:text-is('${joy}')`:"[data-who='']");await save(N);await has(J,":is(.pjc,.item):has(.pill.live)");return{N,J,code};
}
const each=(p,t)=>p.waitForFunction(t=>[...document.querySelectorAll("#view .num")].some(x=>x.textContent===t),t);
const people=async p=>(await p.locator(".sheet .lrow .t").allInnerTexts()).map(x=>x.replace(/\s+/g," "));
async function removeFrom(p,n,how){await p.click(`.lrow:has(.t:text-is("${n}")) [data-p^=remove]`);await has(p,"h1:has-text('Remove "+n+"?')");if(how)await p.click(`[name=how][value=${how}]`);await p.click("#frm button[type=submit]");await has(p,".sheet h1:text-is('People')")}
test("live rooms: the owner links, adds and removes people and sets percentages; a member writes what someone without MoTa paid",async()=>{
  const{N,J}=await picnic(1,"");await each(N,"৳560");
  // five people: Joy Das came in as someone new. Then it turns out to be the Joy who was here by name
  await N.click("[data-room=people]");assert.deepEqual(await people(N),["Rafi","Nayeem you","Sabbir","Joy","Joy Das"]);
  await N.click(".lrow:has(.t:text-is('Joy')) [data-p^=link]");await has(N,"h1:has-text('Who is Joy?')");await N.click("[data-who]:has-text('Joy Das')");await N.click("#frm button[type=submit]");await has(N,".toast:has-text('Linked')");
  assert.deepEqual(await people(N),["Rafi","Nayeem you","Sabbir","Joy Das"]);await each(N,"৳700");
  // someone by name shares every cost for everyone, and can be taken out again as if never there
  await N.fill("#f-name","Rafi");await N.click("#frm button[type=submit]");await has(N,".err:has-text('already here')");
  await N.fill("#f-name","Mina");await N.click("#frm button[type=submit]");await has(N,".toast:has-text('Mina added')");await each(N,"৳560");await removeFrom(N,"Mina","all");await each(N,"৳700");await N.click(".sheet [data-close]");
  // percentages: they must make 100, and an empty one gets the rest
  await N.click("[data-room=edit]");await N.click("[data-split='1']");const pct=N.locator(".lrow.pct input");await pct.nth(0).fill("60");await pct.nth(1).fill("60");await N.click("#frm button[type=submit]");await has(N,".err:has-text('make 120')");
  await pct.nth(0).fill("40");await pct.nth(1).fill("20");await N.fill("#f-name","Picnic 2026");await save(N);await has(J,":is(.pjc,.item):has-text('Picnic 2026')");await J.click(":is(.pjc,.item):has-text('Picnic 2026')");await has(J,"#view .lroom");
  assert.deepEqual(await balances(J),["Nayeem owes ৳160","Rafi gets ৳80","Sabbir owes ৳60","You get ৳140"]);
  await N.click("[data-room=edit]");await N.click("[data-split='0']");await save(N);await has(J,".note:has-text('share ৳700 each')");
  // a member writes a cost someone without MoTa paid, and a part payment by them
  await cost(J,"Fruit",400);await J.click("#frm .qchips button:text-is('Rafi') >> nth=0");await save(J);await has(N,".rl:has-text('Fruit'):has-text('added by Joy Das'):has-text('Rafi')");
  assert.deepEqual(await balances(N),["Joy Das owes ৳100","Rafi gets ৳800","Sabbir owes ৳300","You owe ৳400"]);
  await J.click("[data-addpay]");await J.selectOption("#f-from","Sabbir");await J.fill("#f-amount","100");await save(J);await has(N,".pp:has-text('Sabbir'):has-text('owes ৳200')");
  for(const p of[N,J]){assert.deepEqual(p.errs.filter(e=>!/permission/i.test(e)),[]);await p.context().close()}
});

test("live rooms: someone removed sees nothing more and their costs stay; they can come back, and leave; a room off the list gives the old bill back",async()=>{
  const{N,J,code}=await picnic(2,"Joy");await J.click(":is(.pjc,.item):has(.pill.live)");await cost(J,"Fruit",400);await J.click("#frm .qchips button:text-is('Rafi') >> nth=0");await save(J);await has(N,".rl:has-text('Fruit')");
  // removed: the room is gone from their phone and the database refuses them, their costs stay
  await N.click("[data-room=people]");await removeFrom(N,"Joy Das");await N.click(".sheet [data-close]");await has(J,".toast:has-text(\"You're not in\")");assert.equal(await J.locator(":is(.pjc,.item):has(.pill.live)").count(),0);
  const rid=await N.evaluate(()=>JSON.parse(localStorage.getItem("mota-live-"+firebase.auth().currentUser.uid)).from.k1);
  assert.equal(await J.evaluate(rid=>firebase.firestore().doc("rooms/"+rid).get({source:"server"}).then(()=>"open",e=>e.code),rid),"permission-denied");
  assert.equal(await N.locator(".rl:has-text('Stand')").innerText().then(t=>/Joy Das/.test(t)),true);assert.match(await N.locator(".pp:has-text('Joy Das')").innerText(),/left[\s\S]*owes ৳100/);
  await cost(N,"Cake",300);assert.equal(await N.locator("#frm [data-for='Joy Das']").count(),0,"no new cost for someone who left");await save(N);await has(N,".pp:has-text('Joy Das'):has-text('owes ৳100')");
  // asks again and is back as the same person; then leaves by themselves
  await joinBy(J,code);await has(N,"[data-room^=allow]");await N.click("[data-room^=allow]");await N.click("[data-who='']");await save(N);await has(J,":is(.pjc,.item):has(.pill.live)");await J.click(":is(.pjc,.item):has(.pill.live)");await has(J,"#view .lroom");
  assert.equal(await N.locator(".pp").count(),4);await J.click("[data-room=leave]");await has(J,".sheet .banner:has-text('You still owe')");await save(J);await has(J,"h1:has-text('Projects')");await has(N,".pp:has-text('Joy Das'):has-text('left')");
  // in a room: the add-on stays on. Closed and off the list: the old bill is an ordinary one again, and it can be turned off
  const feat=async()=>{await openMore(N,"feat:");await N.waitForSelector(".sheet.feats")};
  await feat();assert.equal(await N.isDisabled("[data-feat=live]"),true);assert.match(await N.locator("label:has([data-feat=live]) .use").innerText(),/^In use: 1 /);await N.click(".sheet [data-close]");
  await goTab(N,"project");await N.click(":is(.pjc,.item):has(.pill.live)");await N.click("[data-room=close]");await has(N,".sheet .banner:has-text('Not everything is settled')");await save(N);await has(N,"[data-room=leave]");await N.click("[data-room=leave]");await save(N);await has(N,"h1:has-text('Projects')");
  await N.click(":is(.pjc,.item):has-text('Picnic')");await has(N,"[data-addcost]");await feat();await N.click("label:has([data-feat=live])");await N.click(".sheet [data-close]");
  await goTab(N,"project");if(!await N.locator("[data-addcost]").count())await N.click(":is(.pjc,.item):has-text('Picnic')");await has(N,"[data-addcost]");assert.equal(await N.locator("[data-room]").count(),0,"off: nothing of it is left");
  for(const p of[N,J]){assert.deepEqual(p.errs.filter(e=>!/permission/i.test(e)),[]);await p.context().close()}
});

/* ---------- room types: approval, a mess on everyone's phone, a job ---------- */
const PHOTO=path.join(__dirname,"..","icons","icon-512.png");
const letIn=async(N,R,code,name)=>{await joinBy(R,code);await has(N,`.lreq:has-text('${name}') [data-room^=allow]`);await N.click(`.lreq:has-text('${name}') [data-room^=allow]`);await N.waitForTimeout(250);if(await N.locator("#frm button[type=submit]").count())await save(N);await has(R,".toast.act button:has-text('Open')");await R.click(".toast.act button:has-text('Open')");await has(R,"#view .lroom")};
const strip=p=>p.locator(".tstrip>div").evaluateAll(l=>l.map(x=>x.innerText.replace(/\s+/g," ").trim()));
const names=(p,sel)=>p.locator(sel+" .t").allInnerTexts();
async function spend(p,cat,what,amount,by,photo){
  await p.click("[data-addcost] >> nth=0");await p.waitForSelector("#phBox");await p.click(`#frm [data-fill='f-cat']:has-text('${cat}')`);await p.fill("#f-label",what);await p.fill("#f-amount",String(amount));if(by)await p.fill("#f-paid",by);
  if(photo){await p.setInputFiles("#phIn",PHOTO);await has(p,".pthumb img")}
}

test("work rooms: the boss gives an advance, costs with a photo wait for the boss, one can ask, refuse and send again; hidden costs stay hidden; one PDF at the end",async()=>{
  const N=await phone("Nayeem",{as:"job-nayeem"}),R=await phone("Rafi",{as:"job-rafi"}),J=await phone("Joy",{as:"job-joy"});
  await openMore(N,"add:work");await has(N,".toast:has-text('Live rooms is on now too')");await has(N,".sheet h1:has-text('Work rooms')");await N.click(".sheet [data-room=job]");
  await N.fill("#f-name","Sylhet shoot");await N.fill("#f-adv","5000");await N.check("[name=needPhoto]");await N.click("#frm button[type=submit]");
  const code=(await (await has(N,"#lrCode")).innerText()).replace(/\s/g,"");await N.click(".sheet [data-close]");await has(N,"#view .tstrip");assert.deepEqual(await strip(N),["Advance ৳5,000","Approved ৳0","Waiting ৳0"]);
  // alone, a cost counts at once, and here it needs its photo
  await spend(N,"Tickets","Permit",300,"Team");await N.click("#frm button[type=submit]");await has(N,".err:has-text('Add a photo')");await N.setInputFiles("#phIn",PHOTO);await has(N,".pthumb img");await save(N);await has(N,".rc-l:has-text('Permit'), button:has-text('Permit')");
  assert.deepEqual(await strip(N),["Advance ৳5,000","Approved ৳300","Waiting ৳0"]);
  await openMore(R,"add:live");await R.click(".sheet [data-close]");await openMore(J,"add:live");await J.click(".sheet [data-close]");await letIn(N,R,code,"Rafi");await letIn(N,J,code,"Joy");
  assert.match(await R.locator("#view .pmeta").innerText(),/Boss Nayeem, 3 with MoTa/);
  // a worker's own money: it waits, and isn't in any total
  await spend(R,"Bus","Bus to Sylhet",850,"",true);await save(R);await has(N,".wc:has-text('Bus to Sylhet')");
  for(const p of[N,R])assert.deepEqual(await strip(p),["Advance ৳5,000","Approved ৳300","Waiting ৳850"]);
  assert.equal(await R.locator("[data-room^=approve]").count(),0,"not their own");assert.equal(await J.locator("[data-room^=approve]").count(),0,"only the boss");await has(J,".wl:has-text('Bus to Sylhet')");
  assert.match(await N.locator("#view .pmeta").innerText(),/1 to approve/);
  // asked, answered, refused with a reason, changed and sent again
  await N.click(".wc [data-room^=askon]");await N.fill("#askT","How many seats?");await N.click("#askF button");await has(N,".talk:has-text('How many seats?')");await N.click(".sheet [data-close]");
  await R.click(".wl:has-text('Bus to Sylhet')");await has(R,".talk:has-text('How many seats?')");await R.click("[data-c=photo]");await has(R,"img.pshot");await R.fill("#askT","Two");await R.click("#askF button");await has(R,".talk li.me:has-text('Two')");await R.click(".sheet [data-close]");
  await N.click(".wc [data-room^=refuse]");await N.fill("#f-why","The ticket says 800");await save(N);await has(R,".wl.no:has-text('The ticket says 800')");assert.deepEqual(await strip(R),["Advance ৳5,000","Approved ৳300","Waiting ৳0"]);
  await R.click(".wl.no");await R.click("[data-c=edit]");await R.waitForSelector("#f-amount");assert.equal(await R.locator(".pthumb").count(),1,"keeps its photo");await R.fill("#f-amount","800");await save(R);
  await has(N,".wc:has-text('800')");await N.click(".wc .wb");await has(N,"[data-c=ok]");await N.click("[data-c=ok]");await has(R,"button:has-text('Bus to Sylhet'):not(.wl)");
  await R.waitForFunction(()=>/800/.test((document.querySelectorAll(".tstrip b")[1]||{}).textContent.replace("1,100","800")));assert.deepEqual(await strip(R),["Advance ৳5,000","Approved ৳1,100","Waiting ৳0"]);
  // the boss gives Rafi an advance of their own; it counts after Got it
  await N.click("[data-room=advance]");await N.click("[data-to]:has-text('Rafi')");await N.fill("#f-amount","2000");await save(N);await has(R,"[data-room^=got]");await R.click("[data-room^=got]");
  await has(R,".pjdial :text('You have left'), .dl:has-text('You have left'), #view:has-text('You have left')");await R.waitForFunction(()=>/1,200/.test(document.querySelector("#view").innerText));
  // workers don't see each other's: the list, the log and the database all keep to it
  await N.click(".pjed:has-text('Edit')");await N.check("[name=hide]");await save(N);await J.waitForFunction(()=>{const t=document.querySelector("#view").innerText;return/Permit/.test(t)&&!/Bus to Sylhet/.test(t)});
  assert.match(await J.locator("#view").innerText(),/Permit/,"the boss's own stay");assert.match(await R.locator("#view").innerText(),/Bus to Sylhet/);
  const all=await J.evaluate(async()=>{const id=(await firebase.firestore().collection("rooms").where("uids","array-contains",firebase.auth().currentUser.uid).get()).docs[0].id;try{await firebase.firestore().collection("rooms/"+id+"/entries").get();return"read"}catch(e){return e.code}});assert.equal(all,"permission-denied");
  await J.click("[data-room=log]");await has(J,".sheet:has-text('Everything you did in this room')");await J.waitForTimeout(500);assert.doesNotMatch(await J.locator(".sheet").innerText(),/Bus to Sylhet/);await J.click(".sheet [data-close]");
  // one PDF with every cost and its photo
  const pdf=N.waitForEvent("download",{timeout:20000});await N.click("[data-room=pdf]");await has(N,"#pdfPrev img",20000);await N.click("[data-pdf=save]");const f=await pdf;assert.equal(f.suggestedFilename(),"MoTa Sylhet shoot.pdf");
  const b=require("fs").readFileSync(await f.path()).toString("latin1");for(const t of["Sylhet shoot","1. Permit","2. Bus to Sylhet","approved by Nayeem"])assert.ok(b.includes("("+t)||b.includes(t),t);await N.click(".sheet [data-close]");
  // the photo as saved: small, and nothing of the file it came from
  const ph=await N.evaluate(async()=>{const db=firebase.firestore(),id=(await db.collection("rooms").where("uids","array-contains",firebase.auth().currentUser.uid).get()).docs[0].id,e=(await db.collection("rooms/"+id+"/entries").where("what","==","Permit").get()).docs[0].data(),d=(await db.doc("rooms/"+id+"/photos/"+e.photo).get()).data(),u=d.jpg.toUint8Array();return{n:u.length,head:[u[0],u[1]],exif:Array.from(u.slice(0,400)).map(c=>String.fromCharCode(c)).join("").includes("Exif")}});
  assert.ok(ph.n<=250000&&ph.head[0]===255&&ph.head[1]===216&&!ph.exif);
  // the job isn't in what I get or owe, and its card says what it's about
  await N.click("[data-back]");await has(N,".pjc:has-text('Sylhet shoot')");assert.match(await N.locator(".pjc:has-text('Sylhet shoot')").innerText(),/3 people[\s\S]*Cash left[\s\S]*spent 1,100/);assert.equal(await N.locator(".pjsum").count(),0);
  for(const p of[N,R,J]){assert.deepEqual(p.errs,[]);await p.context().close()}
});

test("live mess: everyone counts their own meals; a late one, a new cost and a change need someone else's OK; the next month opens for all",async()=>{
  const d=new Date(),m=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),N=await phone("Nayeem",{as:"mess-nayeem"}),R=await phone("Rafi",{as:"mess-rafi"});
  await myDoc(N,"m1",{type:"project",split:"meals",name:"Our mess",date:m+"-01",createdAt:5,members:["Nayeem","Rafi","Sabbir"].map(name=>({name,meals:2})),items:[{cat:"Bazar",label:"Fish",amount:600,paidBy:"Nayeem",date:m+"-01"},{cat:"Bua",label:"Bua",amount:300,paidBy:"Sabbir",date:m+"-01",even:true}],payments:[]});
  // kept by one person, a mess is as it was
  await openMore(N,"tab:mess");await N.click(".pjc:has-text('Our mess')");await has(N,"h2:has-text('Meals')");assert.equal(await N.locator("[data-room]").count(),0);
  await openMore(N,"add:livemess");await has(N,".sheet h1:has-text('Live mess')");await N.click(".sheet [data-room^=invitemess]");await N.fill("#f-cut","23:59");await N.click("#frm button[type=submit]");
  const code=(await (await has(N,"#lrCode")).innerText()).replace(/\s/g,"");await N.click(".sheet [data-close]");await has(N,"#view .tstrip");assert.deepEqual(await strip(N),["Meal rate ৳100","Your meals 2","Your bill ৳300"]);
  await openMore(R,"add:live");await R.click(".sheet [data-close]");await joinBy(R,code);await has(N,"[data-room^=allow]");await N.click("[data-room^=allow]");await has(N,"#frm h1:has-text('Is Rafi one of these?')");await N.click("#frm .chip:has-text('Rafi')");await save(N);
  await R.click(".toast.act button:has-text('Open')");await has(R,"#view .tstrip");await has(R,"#view :text('New costs need an OK now')");await R.click("[data-room=okd]");
  // my meals and those of someone here by name; not another member's
  const row=(p,n)=>p.locator(`.mr:has(.t:text-is('${n}')), .mr:has-text('${n}')`).first();assert.equal(await row(R,"You").locator("button").count(),2);assert.equal(await row(R,"Nayeem").locator("button").count(),0);assert.equal(await row(R,"Sabbir").locator("button").count(),2);
  await row(R,"You").locator("button").nth(1).click();await has(N,".mr:has-text('Rafi') b:text-is('1')");assert.deepEqual(await strip(N),["Meal rate ৳85.71","Your meals 2","Your bill ৳271.43"]);
  // bazar waits; a change of a cost that counts keeps the old amount, and shows both
  await spend(R,"Bazar","Chicken",400);await save(R);await has(N,".wc:has-text('Chicken')");await N.click("button:has-text('Fish')");await N.click("[data-c=edit]");await N.waitForSelector("#f-amount");await N.fill("#f-amount","650");await save(N);
  await has(R,".wc:has-text('Fish')");assert.match((await R.locator(".wc:has-text('Fish')").innerText()).replace(/\s+/g," "),/৳600 ?৳650/);assert.equal((await strip(R))[0],"Meal rate ৳85.71","neither counts yet");
  // the time is over: a meal is asked for, and someone else approves
  await N.click(".pjed:has-text('Edit')");await N.fill("#f-cut","00:00");await save(N);await has(R,"#view :text('A change needs an OK now')");await row(R,"You").locator("button").nth(1).click();await has(R,".mr .late");assert.equal((await strip(R))[1],"Your meals 3");
  await has(N,".wc [data-room^=mealok]");await N.click(".wc [data-room^=mealok]");await R.waitForFunction(()=>/^4$/.test((document.querySelectorAll(".tstrip b")[1]||{}).textContent));
  await N.click(".wc:has-text('Chicken') [data-room^=approve]");await R.click(".wc:has-text('Fish') [data-room^=refuse]");await R.fill("#f-why","It was 600");await save(R);await N.waitForFunction(()=>!document.querySelector(".wc,.wl"));assert.equal((await strip(N))[0],"Meal rate ৳125");
  // next month: everyone is in it already, what's owed goes along, the old one is closed
  await N.click("[data-nextmonth]");await N.waitForSelector("[name=carry]");await save(N);await has(R,"#view :text('goes on in a new room')");await R.click("#view .nextstep [data-open^='room:']");await R.waitForFunction(()=>/^0$/.test((document.querySelectorAll(".tstrip b")[1]||{}).textContent));
  assert.match(await R.locator("#view").innerText(),/from last month/);await has(R,".wc:has-text('Bua')");await R.click(".wc:has-text('Bua') [data-room^=approve]");await R.waitForFunction(()=>!document.querySelector(".wc"));
  await R.click("[data-back]");await has(R,".pjdone .item:has-text('Our mess')");
  for(const p of[N,R]){assert.deepEqual(p.errs,[]);await p.context().close()}
});

test("live rooms: the owner turns approval on; a delete waits too and can be taken back; a refused one stays; turned off again, what waits is counted by hand",async()=>{
  const N=await phone("Nayeem",{as:"ok-nayeem"}),R=await phone("Rafi",{as:"ok-rafi"});await myDoc(N,"p1",BBQ);await openMore(N,"add:live");await N.click(".chip:has-text('BBQ')");await N.click("#frm button[type=submit]");
  const code=(await (await has(N,"#lrCode")).innerText()).replace(/\s/g,"");await N.click(".sheet [data-close]");await openMore(R,"add:live");await R.click(".sheet [data-close]");await joinBy(R,code);
  await has(N,"[data-room^=allow]");await N.click("[data-room^=allow]");await N.click("#frm .chip:has-text('Rafi')");await save(N);await R.click(".toast.act button:has-text('Open')");await has(R,"#view .lroom");
  const loaded=p=>p.evaluate(()=>!!window.MoTaRoomTypesUI);assert.equal(await loaded(R),false,"an ordinary room doesn't load the rest");
  await N.click(".pjed:has-text('Edit')");await N.click("[data-ok=member]");await save(N);await has(R,"#view :text('New costs need an OK now')");assert.equal(await loaded(R),true);
  const total=p=>p.locator(".rtot b, .rtot .num").first().innerText();assert.match(await total(R),/2,800/);
  // Nayeem wants the spices gone: they count until Rafi says so
  await N.click("button:has-text('Spices')");await N.click("[data-c=edit]");await N.waitForSelector("#f-amount");await N.click("#delBtn");await N.click("#delBtn");
  await has(R,".wc:has-text('Spices') small:has-text('wants to delete it')");assert.match(await total(R),/2,800/);
  await N.click(".wl:has-text('Spices')");await N.click("[data-c=undo]");await R.waitForFunction(()=>!document.querySelector(".wc"));
  await N.click("button:has-text('Spices')");await N.click("[data-c=edit]");await N.waitForSelector("#f-amount");await N.click("#delBtn");await N.click("#delBtn");
  await has(R,".wc:has-text('Spices')");await R.click(".wc:has-text('Spices') [data-room^=approve]");await N.waitForFunction(()=>!/Spices/.test(document.querySelector("#view").innerText));assert.match(await total(R),/2,400/);
  // a new one waits; with approval off again it's counted by the one who wrote it
  await spend(R,"Food","Salad",100);await save(R);await has(R,".wl:has-text('Salad')");await N.click(".pjed:has-text('Edit')");await N.click("[data-ok=none]");await save(N);
  await R.waitForFunction(()=>/Tap to count it/.test(document.querySelector("#view").innerText));await R.click(".wl:has-text('Salad')");await R.click("[data-c=count]");await N.waitForFunction(()=>/2,500/.test(document.querySelector(".rtot").textContent));
  for(const p of[N,R]){assert.deepEqual(p.errs,[]);await p.context().close()}
});

/* ---------- extras: Tuition, Office claims, Online business ---------- */
// today and its parts, as the phone sees them
const isoOf=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const extraFiles=p=>p.evaluate(()=>[...document.querySelectorAll("script[src]")].map(s=>s.getAttribute("src")).filter(s=>/^lib\/(tuition|claims|shop)/.test(s)));
const myDocs=p=>p.evaluate(()=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").get().then(q=>q.docs.map(d=>Object.assign({id:d.id},d.data()))));

test("tuition: Student ticks a set that can be changed before saving; classes by a tap, a fee becomes an earning, a late one gets a reminder",async()=>{
  const p=await phone("Tutor",{as:"tutor1"}),d=new Date(),T=isoOf(d),m=T.slice(0,7),pm=isoOf(new Date(d.getFullYear(),d.getMonth()-1,1)).slice(0,7),on=k=>p.isChecked(`[data-feat=${k}]`);
  // off: only its row, none of its code, and nothing on Home
  await tab(p,"more");assert.equal(await p.locator("[data-more='add:tuition']").count(),1);assert.deepEqual(await extraFiles(p),[]);
  await openMore(p,"feat:");await has(p,".sheet.feats");assert.equal(await p.locator(".fsave").isVisible(),false);
  await p.click("[data-fset=student]");assert.deepEqual([await on("mess"),await on("live"),await on("livemess"),await on("tuition"),await on("cash")],[true,true,true,true,false]);
  await p.click("[data-fs=no]");assert.equal(await on("tuition"),false,"Cancel puts it back");assert.equal(await p.locator(".fsave").isVisible(),false);
  await p.click("[data-fset=student]");await p.click("label:has([data-feat=livemess])");await p.click("label:has([data-feat=live])");await p.click("label:has([data-feat=mess])");
  assert.match(await p.innerText("#fsN"),/^1 change$/);await p.click("[data-fs=ok]");await p.waitForSelector(".overlay",{state:"detached"});
  assert.deepEqual(await p.evaluate(()=>{const f=JSON.parse(localStorage.getItem("mota-features"));return[!!f.tuition,!!f.live,!!f.mess]}),[true,false,false]);
  // a student, two classes, one taken off again
  await openMore(p,"tab:tuition");await p.click("[data-x^='tuition:new']");await p.fill("#f-name","Rafi");await p.fill("#f-amount","5000");await p.click(`[data-wd='${d.getDay()}']`);await p.click("#frm button[type=submit]");
  await has(p,".tcal");await p.click(".tcal .now");await has(p,".tcal .now.on");assert.match(await p.locator(".tcal").locator("xpath=..").innerText(),/^1 class of/);
  await p.click(".tcal .now");await p.waitForSelector(".tcal .now:not(.on)");await p.click(".tcal .now");await has(p,".tcal .now.on");
  // the fee: an ordinary earning, prefilled, that names the student and the month
  await p.click(".tfee .paidbtn");assert.equal(await p.inputValue("#f-amount"),"5000");await p.fill("#f-amount","3000");await p.click("#frm button[type=submit]");await has(p,".tfee:has-text('3,000 received')");
  await p.click(".tfee .paidbtn");assert.equal(await p.inputValue("#f-amount"),"2000","what's left");await p.click("#frm button[type=submit]");await has(p,".tfee .pstamp");
  const fees=(await myDocs(p)).filter(e=>e.type==="earning");assert.equal(fees.length,2);for(const e of fees)assert.deepEqual([e.forMonth,e.party],[m,"Rafi"]);
  // editing the earning keeps what it's for
  await p.click("section:has(h2:has-text('Fees received')) .item >> nth=0");await p.click("#frm button[type=submit]");await p.waitForSelector(".overlay",{state:"detached"});assert.ok((await myDocs(p)).filter(e=>e.type==="earning").every(e=>e.studentId&&e.forMonth===m));
  // someone late: on the card, on Home and in the message
  await myDoc(p,"s2",{type:"student",name:"Joy",amount:4000,date:pm+"-01",days:[],classes:[pm+"-03"],createdAt:2});await p.click("[data-back]");await has(p,".pjc:has-text(\"isn't paid\")");
  await p.click(".pjc:has-text('Joy')");await p.click("[data-x^='tuition:remind']");assert.match(await p.inputValue("#rmTxt"),/^Assalamu alaikum\. Joy er \w+(?: \d{4})? masher tuition fee ৳4,000 ekhono baki ache\. \w+(?: \d{4})? e 1 ta class hoyeche\./);await p.click(".sheet [data-close]");
  await p.waitForSelector(".overlay",{state:"detached"});await tab(p,"home");await has(p,"#tuition");assert.match(await p.innerText("#tuition"),/৳5,000 of ৳9,000 received[\s\S]*Joy is late[\s\S]*Rafi/);
  await p.click("#tuition .took");await has(p,"#tuition .took[aria-pressed=false]");
  // in use: it stays on, and its row says why; a student that's deleted leaves the earnings
  await openMore(p,"feat:");assert.equal(await p.isDisabled("[data-feat=tuition]"),true);assert.match(await p.innerText(".feat:has([data-feat=tuition])"),/In use: 2 students/);await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"});
  await openMore(p,"tab:tuition");await p.click(".pjc:has-text('Rafi')");await p.click("[data-x^='tuition:edit']");await p.click("#delBtn");await p.click("#delBtn");await p.waitForSelector(".pjc:has-text('Rafi')",{state:"detached"});
  assert.equal((await myDocs(p)).filter(e=>e.type==="earning").length,2);assert.deepEqual(p.errs,[]);await p.context().close();
});

test("tuition by classes: 16 a month, a tap for each day whatever the month, the payment when they're done, and the PDF of the dates",async()=>{
  const p=await phone("Tutor",{as:"tutor2"}),d=new Date(),T=isoOf(d),ago=n=>isoOf(new Date(d.getFullYear(),d.getMonth(),d.getDate()-n)),out=()=>p.waitForSelector(".overlay",{state:"detached"}),one=async()=>(await myDocs(p)).find(e=>e.type==="student"&&e.name==="Anika");
  await openMore(p,"feat:");await p.click("label:has([data-feat=tuition])");await p.click(".sheet [data-close]");await out();
  // no days to choose: only how many. Another number can be written, and a wrong one is said
  await openMore(p,"tab:tuition");await p.click("[data-x^='tuition:new']");await p.fill("#f-name","Anika");await p.fill("#f-amount","5000");assert.match(await p.innerText("#perH"),/every month/);
  await p.click("[data-per=other]");await p.click("#frm button[type=submit]");assert.match(await p.innerText("#ferr"),/1 to 60/);await p.fill("#f-per","10");assert.match(await p.innerText("#perH"),/After 10 classes/);
  await p.click("[data-per='16']");assert.equal(await p.locator("#f-per").isVisible(),false);assert.equal(await p.locator("#f-from").count(),0,"a new student counts from the first day");await p.click("#frm button[type=submit]");
  await has(p,".tcnt:has-text('of 16 classes')");let s=await one();assert.deepEqual([s.rounds,s.days,s.classes],[[{from:"",per:16}],[],[]]);
  // a tap is one, and no month's fee is asked for
  await p.click(".tcal .now");await p.waitForSelector(".tcells .on",{state:"attached"});assert.equal(await p.locator(".tcells .on").count(),1);assert.equal(await p.locator(".tfee,.tdue").count(),0);await p.click(".tcal .now");await p.waitForSelector(".tcal .now:not(.on)");
  // fifteen on other days, in the month before too: the sixteenth fills it
  const id=s.id;delete s.id;const old=Array.from({length:15},(_,i)=>ago(45-3*i));await myDoc(p,id,Object.assign(s,{date:ago(50),classes:old}));await has(p,".tcnt b:has-text('15')");
  await p.click("[data-back]");await has(p,".tday:has-text('15 of 16 classes')");await p.click(".tday .took");
  await has(p,".toast:has-text('Anika: 16 classes done. Collect the payment.')");await has(p,".pjc:has-text('Anika') .pill:has-text('Collect payment')");assert.match(await p.innerText(".pjc:has-text('Anika')"),/16 classes done\s+৳\s*5,000/);
  // Home says it too, and its row opens the student
  await tab(p,"home");await has(p,"#tuition .tgo:has-text('16 classes done')");await p.click("#tuition .tgo");await has(p,".tdue:has-text('16 classes done. Collect the payment.')");
  assert.match(await p.innerText(".tcnt"),/The next count\s+0\s*of 16 classes/);
  // the PDF, with its dates in its name, and the message
  await p.click(".tpdf [data-x^='tuition:pdf']");await has(p,".pdfv img",20000);const[dl]=await Promise.all([p.waitForEvent("download"),p.click("[data-pdf=save]")]);
  assert.match(dl.suggestedFilename(),/^MoTa Anika 16 classes \d{1,2} [A-Z][a-z]{2}\.pdf$/);assert.equal(fs.readFileSync(await dl.path()).subarray(0,5).toString(),"%PDF-");await p.click(".sheet [data-close]");await out();
  await p.click(".tpdf [data-x^='tuition:remind']");assert.match(await p.inputValue("#rmTxt"),/^Assalamu alaikum\. Anika er 16 ta class shesh hoyeche, .* theke .* porjonto\. Tuition fee ৳5,000 ekhono baki ache\./);await p.click(".sheet [data-close]");await out();
  // collected: an ordinary earning; the count that's done is paid, and the next one is at nought
  await p.click(".tdue .paidbtn");assert.deepEqual([await p.inputValue("#f-amount"),await p.inputValue("#f-desc")],["5000","Tuition fee, 16 classes"]);await p.click("#frm button[type=submit]");await out();await p.waitForSelector(".tdue",{state:"detached"});
  const fee=(await myDocs(p)).filter(e=>e.type==="earning");assert.deepEqual(fee.map(e=>[e.amount,e.studentId,e.forMonth,e.party]),[[5000,id,T.slice(0,7),"Anika"]]);
  assert.match(await p.innerText("section:has(h2:has-text('Finished'))"),/16 classes, paid/);assert.equal(await p.innerText(".tcnt b").then(x=>x.trim()[0]),"0");
  // another number later on: the sixteen that are done stay as they were
  await p.click("[data-x^='tuition:edit']");assert.equal(await p.getAttribute("[data-per='16']","aria-pressed"),"true");await p.click("[data-per='12']");await p.click("#frm button[type=submit]");await out();await has(p,".tcnt:has-text('of 12 classes')");
  s=await one();assert.deepEqual([s.rounds.map(r=>r.per),s.classes.length],[[16,12],16]);assert.match(await p.innerText("section:has(h2:has-text('Finished'))"),/16 classes, paid/);
  // someone with a monthly fee who changes to classes: it asks from when, and the month that isn't paid stays
  await myDoc(p,"s9",{type:"student",name:"Joy",amount:4000,date:ago(70),days:[],classes:[],createdAt:2});await p.click("[data-back]");await p.click(".pjc:has-text('Joy')");await p.click("[data-x^='tuition:edit']");assert.equal(await p.locator("#perF").isVisible(),false);
  await p.click("[data-per='8']");assert.equal(await p.locator("#perF").isVisible(),true);await p.fill("#f-from",T.slice(0,8)+"01");await p.click("#frm button[type=submit]");await out();await has(p,".tcnt:has-text('of 8 classes')");await has(p,"h2:has-text('Not paid yet')");
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("office claims: an expense the office pays back isn't your spending; its photo, the money coming back, and your own cost after all",async()=>{
  const p=await phone("Worker",{as:"worker1"}),T=isoOf(new Date()),out=()=>p.waitForSelector(".overlay",{state:"detached"}),claims=async()=>(await myDocs(p)).filter(e=>e.claim),bal=async()=>{await tab(p,"home");return(await p.innerText("[data-acct=bk],.acard:has-text('City Bank')")).replace(/\s+/g," ")};
  await myDoc(p,"bk",{type:"account",kind:"bank",name:"City Bank",opening:10000,createdAt:1});
  // off: the expense form has no switch, and nothing of it is loaded
  await add(p,"expense");await p.waitForSelector("#f-expr");assert.equal(await p.locator("#clOn,#clWho,#phIn").count(),0);await p.click("#frm [data-close]");await out();assert.deepEqual(await extraFiles(p),[]);
  await tab(p,"more");await p.click("[data-more='add:claims']");await has(p,"h1:has-text('Office claims')");
  // a new one from its page: switching to Macro keeps who pays and the photo
  await p.click("[data-x^='claims:new']");await p.fill("#f-desc","Taxi to the client");await p.fill("#f-expr","200+150");await p.selectOption("#f-accountId","bk");await p.fill("#clWho","Acme Ltd");
  const jpg=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=600;c.height=800;const x=c.getContext("2d");x.fillStyle="#eee";x.fillRect(0,0,600,800);x.fillStyle="#222";x.font="40px serif";x.fillText("Receipt 350",60,120);return c.toDataURL("image/jpeg",.9).split(",")[1]});
  await p.setInputFiles("#phIn",{name:"r.jpg",mimeType:"image/jpeg",buffer:Buffer.from(jpg,"base64")});await has(p,".pthumb img");
  await p.click("[data-twin=macro]");await has(p,"#f-amount");assert.equal(await p.isChecked("#clOn"),true);assert.equal(await p.inputValue("#clWho"),"Acme Ltd");await has(p,".pthumb img");await p.click("[data-twin=micro]");await has(p,"#f-expr");
  await p.fill("#f-expr","200+150");await p.click("#frm button[type=submit]");await out();await has(p,".clcard:has-text('Acme Ltd owes you'):has-text('350')");
  let c=(await claims())[0];assert.deepEqual([c.type,c.amount,c.desc,c.accountId,c.settled,typeof c.photo],["loanOut",350,"Taxi to the client","bk",false,"string"]);
  // an expense you already wrote becomes one: one entry, not two, and out of this month's spending
  await myDoc(p,"x1",{type:"macro",amount:4000,desc:"Hotel",date:T,accountId:"bk",createdAt:2,source:"ai_agent",operationId:"ag_"+"0".repeat(24),createdBy:await p.evaluate(()=>firebase.auth().currentUser.uid)}).catch(()=>myDoc(p,"x1",{type:"macro",amount:4000,desc:"Hotel",date:T,accountId:"bk",createdAt:2}));
  assert.match(await bal(),/5,650/);await goTab(p,"expense");await p.click("[data-seg=macro]");await editEntry(p,"Hotel");await p.click("label:has(#clOn)");await p.fill("#clWho","Office");await p.click("#frm button[type=submit]");await out();
  assert.deepEqual((await myDocs(p)).filter(e=>e.type==="macro").length,0);assert.equal((await claims()).length,2);assert.match(await bal(),/5,650/,"the money left the account either way");
  // on Home and on the Loan page, as one row
  await has(p,"#claims:has-text('4,350'):has-text('2 claims')");await tab(p,"loan");assert.equal(await p.locator("#loan-out .item").count(),1);assert.match(await p.innerText("#loan-out"),/4,350[\s\S]*Office claims[\s\S]*2 claims/);
  await p.click("#loan-out [data-page=claims]");await p.click("[data-x^='claims:list']");assert.match(await p.inputValue("#rmTxt"),/^Expense claim\n1\. .*Hotel: ৳4,000\n2\. .*Taxi to the client: ৳350, receipt kept\nTotal: ৳4,350$|^Expense claim\n1\. .*Taxi to the client: ৳350, receipt kept\n2\. .*Hotel: ৳4,000\nTotal: ৳4,350$/);await p.click(".sheet [data-close]");await out();
  // money for one of the two, into the bank; Undo; then a part of the other
  await p.click(".clcard .paidbtn");await p.click(".xpick:has-text('Taxi')");assert.match(await p.innerText("#clGo"),/4,000/);await p.selectOption("#f-acc","bk");await p.click("#clGo");await out();await has(p,".pjdone:has-text('Hotel')");
  assert.match(await bal(),/9,650/);await openMore(p,"tab:claims");
  await p.click(".xlist .item:has-text('Taxi')");await p.click("[data-c=photo]");await has(p,".pshot");await p.click("[data-c=got]");await p.fill("#f-amount","300");await p.click("#clGo");await out();await has(p,".xlist .item:has-text('300 of')");
  // the rest won't come: my own cost, and what came back stays; Undo puts it back
  await p.click(".xlist .item:has-text('Taxi')");await p.click("[data-c=own]");await out();await p.waitForSelector(".clcard",{state:"detached"});let own=(await myDocs(p)).filter(e=>e.type==="micro");assert.deepEqual(own.map(e=>[e.amount,e.desc,e.accountId,e.claim,e.photo]),[[50,"Taxi to the client","bk",undefined,undefined]]);
  await p.click("#toast button, .toast button");await has(p,".clcard:has-text('50')");assert.equal((await myDocs(p)).filter(e=>e.type==="micro").length,0);
  // a deleted claim takes its photo along, once Undo has passed
  const ph=()=>p.evaluate(()=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/photos").get().then(q=>q.size));assert.equal(await ph(),1);
  // 20 seconds after MoTa is opened it looks for photos left from before: a claim deleted just before that keeps its own time
  await p.reload();await openMore(p,"tab:claims");await has(p,".xlist .item:has-text('Taxi')");
  const look=20000+await p.evaluate(()=>{const e=performance.getEntriesByType("resource").find(x=>/claims-ui\.js/.test(x.name));return performance.timeOrigin+e.responseEnd}),until=t=>p.waitForTimeout(Math.max(0,t-Date.now()));
  await p.click(".xlist .item:has-text('Taxi')");await p.click("#delBtn");await until(look-4000);await p.click("#delBtn");await out();await p.waitForSelector(".xlist .item:has-text('Taxi')",{state:"detached"});await until(look+3000);assert.equal(await ph(),1,"still there for Undo");
  for(let i=0;i<50&&await ph();i++)await p.waitForTimeout(400);assert.equal(await ph(),0);
  // in use, so it stays on
  await openMore(p,"feat:");assert.equal(await p.isDisabled("[data-feat=claims]"),true);assert.match(await p.innerText(".feat:has([data-feat=claims])"),/In use: 1 claim/);await p.click(".sheet [data-close]");await out();
  assert.deepEqual(p.errs,[]);await p.context().close();
});

/* ---------- tasks ---------- */
const dayOf=n=>{const d=new Date();return isoOf(new Date(d.getFullYear(),d.getMonth(),d.getDate()+n))};
test("tasks: off it isn't there; a line becomes a task with its day, time and cost; ticked, undone, moved, repeated; what it cost goes in as an expense; on Home on its day",async()=>{
  const p=await phone("Tasker",{as:"tasks1"}),out=()=>p.waitForSelector(".overlay",{state:"detached"}),tasks=async()=>(await myDocs(p)).filter(e=>e.type==="task"),by=async n=>(await tasks()).find(t=>t.name===n),row=n=>`#view .tkr:has-text('${n}')`,T=dayOf(0);
  assert.deepEqual(await extraFiles(p),[]);assert.equal(await p.locator("#tasksHome").count(),0);
  await tab(p,"more");await p.click("[data-more='add:tasks']");await has(p,"#tkIn");assert.match(await p.innerText("#view"),/No tasks yet/);
  // what it read is said before it's added
  await p.fill("#tkIn","kal bikal 5 tay doctor 800 taka");await has(p,"#tkHint:has-text('Tomorrow, 5:00 PM, ৳800')");await p.press("#tkIn","Enter");await has(p,row("Doctor"));
  let d=await by("Doctor");assert.deepEqual([d.date,d.time,d.cost,d.state],[dayOf(1),"17:00",800,"todo"]);assert.equal(await p.inputValue("#tkIn"),"");
  await p.fill("#tkIn","Call Rahim today");await p.click("#tkForm button");await has(p,row("Call Rahim"));
  // the form: a repeat, a person, steps and a note
  await p.click("#view [data-x='tasks:new:']");await p.fill("#f-name","Water the plants");await p.click("[data-tke=day]");await p.click(".tkmore summary");await p.fill("#f-party","Rafi");await p.fill("#f-steps","Roof\nBalcony");await p.fill("#f-note","Not at noon");await p.click("#frm button[type=submit]");await out();await has(p,row("Water the plants"));
  d=await by("Water the plants");assert.deepEqual([d.date,d.every,d.party,d.steps,d.desc],[T,"day","Rafi",[{t:"Roof"},{t:"Balcony"}],"Not at noon"]);
  // a time without a day is asked about
  await p.click("#view [data-x='tasks:new:']");await p.fill("#f-name","X");await p.click("[data-tkd='']");await p.fill("#f-time","10:00");await p.click("#frm button[type=submit]");assert.match(await p.innerText("#ferr"),/Pick the day for that time/);await p.click(".sheet [data-close]");await out();
  // Home, on its day: today's only; ticked there, and Undo
  await tab(p,"home");await has(p,"#tasksHome");assert.match(await p.innerText("#tasksHome"),/Call Rahim[\s\S]*Water the plants/);assert.doesNotMatch(await p.innerText("#tasksHome"),/Doctor/);
  await p.click("#tasksHome .tkr:has-text('Call Rahim') .tkc");await p.waitForSelector("#tasksHome .tkr:has-text('Call Rahim')",{state:"detached"});d=await by("Call Rahim");assert.deepEqual([d.state,d.doneOn],["done",T]);
  await p.click(".toast button:has-text('Undo')");await has(p,"#tasksHome .tkr:has-text('Call Rahim')");d=await by("Call Rahim");assert.deepEqual([d.state,d.doneOn],["todo",undefined]);
  // one that repeats moves to its next day by itself
  await p.click("#tasksHome .tkr:has-text('Water the plants') .tkc");await has(p,".toast:has-text('Next: Tomorrow')");d=await by("Water the plants");assert.deepEqual([d.state,d.date,d.did],["todo",dayOf(1),[T]]);
  // steps are ticked in the open task; Start, then another day
  await p.click("#tasksHome [data-page=tasks]");await has(p,"#tkIn");await p.click(row("Water the plants")+" .tkm");await p.click("[data-tks='0']");await p.waitForFunction(()=>document.querySelector("[data-tks='0']").getAttribute("aria-pressed")==="true");await p.click("[data-tk=start]");await out();
  await has(p,row("1 of 2 steps"));assert.equal((await by("Water the plants")).state,"doing");await p.click("[data-x='tasks:seg:doing']");assert.equal(await p.locator("#view .tkr").count(),1);await p.click("[data-x='tasks:seg:open']");
  await p.click(row("Doctor")+" .tkm");await p.click(`[data-tkmv='${T}']`);await out();await has(p,".toast:has-text('Moved to Today')");assert.equal((await by("Doctor")).date,T);
  // done, and what it cost: the expense form, filled in
  await p.click(row("Doctor")+" .tkc");await p.click(".toast button:has-text('Add expense')");await has(p,"#f-expr");assert.equal(await p.inputValue("#f-expr"),"800");assert.equal(await p.inputValue("#f-desc"),"Doctor");await p.click("#frm button[type=submit]");await out();
  assert.deepEqual((await myDocs(p)).filter(e=>e.type==="micro").map(e=>[e.desc,e.amount]),[["Doctor",800]]);assert.equal((await by("Doctor")).state,"done");
  // who does it, and a message for them
  await p.click("[data-x='tasks:who:Rafi']");assert.equal(await p.locator("#view .tkr").count(),1);await p.click("#view .tkr .tkm");await p.click("[data-tk=send]");await has(p,"textarea");assert.match(await p.locator(".sheet textarea").inputValue(),/^Rafi, ei kaj ta ektu kore dio: Water the plants/);await p.click(".sheet [data-close]");await out();await p.click("[data-x='tasks:who:']");
  // late ones together to today; the done ones go with one tap, and come back with Undo
  await myDoc(p,"old",{type:"task",name:"Pay the wifi bill",date:dayOf(-3),state:"todo",createdAt:1});await has(p,row("3 days late"));await p.click("[data-x='tasks:today:']");await has(p,".toast:has-text('1 task moved to today')");assert.equal((await by("Pay the wifi bill")).date,T);
  await p.click("[data-x='tasks:seg:done']");await p.click("[data-x='tasks:clear:']");await p.waitForFunction(()=>!document.querySelector("#view .tkr"));await p.click(".toast button:has-text('Undo')");await has(p,row("Doctor"));
  // the numbers of the month never come from a task
  await tab(p,"home");assert.match((await p.innerText("#view")).replace(/\s+/g," "),/SPENT SO FAR ৳800|Spent so far ৳800/i);
  await openMore(p,"feat:");assert.equal(await p.isDisabled("[data-feat=tasks]"),true);assert.match(await p.innerText(".feat:has([data-feat=tasks])"),/In use: 3 open tasks/);
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("tasks: a project's own are on its page; in a live room everyone sees who does what, and ticks only what's theirs; refused by old rules, the room still works",async()=>{
  const rules=fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8"),publish=async t=>assert.equal((await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}:securityRules`,{method:"PUT",body:JSON.stringify({rules:{files:[{name:"firestore.rules",content:t}]}})})).status,200);
  const at=rules.indexOf("match /tasks/"),old=rules.slice(0,at)+rules.slice(at).replace("match /tasks/","match /tasks_not_yet/");assert.ok(at>0);
  const N=await phone("Nayeem",{as:"tkN"}),R=await phone("Rafi",{as:"tkR"}),out=p=>p.waitForSelector(".overlay",{state:"detached"}),row=n=>`#view .tkr:has-text('${n}')`;await myDoc(N,"p1",BBQ);
  const addIn=async(p,what,who)=>{await p.click("#roomTasks [data-room$='||new']");await p.fill("#f-what",what);assert.equal(await p.locator(`[data-tkw]:text-is('${who}')`).count(),1);await p.click(`[data-tkw]:text-is('${who}')`);await p.click("#frm button[type=submit]");await out(p)};
  for(const p of[N,R]){await openMore(p,"add:tasks");await has(p,"#tkIn")}
  // an ordinary project: its tasks are between its people and its bill, and the cost goes into that bill
  await goTab(N,"project");await N.click(":is(.pjc,.item):has-text('BBQ')");await N.click("[data-x='tasks:new:p1']");await N.fill("#f-name","Buy the ice");await N.fill("#f-cost","150");await N.click("#frm button[type=submit]");await out(N);await has(N,row("Buy the ice"));assert.match(await N.innerText("#view"),/0 of 1 done/);
  await N.click(row("Buy the ice")+" .tkc");await N.click(".toast button:has-text('Add expense')");await has(N,"#frm #f-label");assert.equal(await N.inputValue("#f-label"),"Buy the ice");assert.equal(await N.inputValue("#f-amount"),"150");await N.click("#frm [data-close]");await out(N);
  try{
    // the new rules aren't out yet: the room opens and takes costs as before
    await publish(old);
    await openMore(N,"add:live");await has(N,"h1:has-text('Live rooms')");await N.click(".chip:has-text('BBQ')");await has(N,"h1:has-text('Invite friends')");await N.click("#frm button[type=submit]");
    const code=(await(await has(N,"#lrCode")).innerText()).replace(/\s/g,"");await N.click(".sheet [data-close]");await has(N,"#view .lroom");await cost(N,"Drinks",400);await save(N);await has(N,".rl:has-text('Drinks')");assert.equal(await N.locator("#roomTasks").count(),0);
    await publish(rules);await N.reload();await N.waitForSelector("#me.in",{state:"attached"});
    // written for Rafi while Rafi is only a name here: it's Rafi's once they join, and the name isn't there twice
    await goTab(N,"project");await N.click(":is(.pjc,.item):has(.pill.live)");await addIn(N,"Book the tent","Rafi");await has(N,row("Book the tent"));
    await openMore(R,"add:live");await has(R,"h1:has-text('Live rooms')");await R.click("[data-h=join]");await R.fill("#f-code",code);await R.click("#frm button[type=submit]");await has(R,"#frm h1:has-text('Join “')");await save(R);
    await goTab(N,"project");await has(N,".lreq:has-text('Rafi wants to join')");await N.click(".lreq [data-room^=allow]");await has(N,"h1:has-text('Is Rafi one of these?')");await save(N);
    for(const p of[N,R]){await goTab(p,"project");await p.click(":is(.pjc,.item):has(.pill.live)");await has(p,"#roomTasks")}
  }finally{await publish(rules)}
  await addIn(N,"Bring the speaker","Anyone");await addIn(N,"Call the driver","Me");await N.click("#roomTasks [data-room$='||new']");assert.deepEqual((await N.locator("[data-tkw]").allInnerTexts()).sort(),["Anyone","Joy","Me","Rafi","Sabbir"]);await N.click(".sheet [data-close]");await out(N);
  for(const n of["Book the tent","Bring the speaker","Call the driver"])await has(R,row(n));assert.match(await R.innerText(row("Book the tent")),/you/);
  // Nayeem's isn't Rafi's to tick; what's for anyone is, and it's Rafi's from then on
  assert.equal(await R.isDisabled(row("Call the driver")+" .tkc"),true);await R.click(row("Bring the speaker")+" .tkm");await R.click("[data-tk=take]");await out(R);await has(N,row("Bring the speaker")+":has-text('Rafi')");
  // on the other's own pages too, with the room's name
  await goTab(R,"home");await has(R,"#tasksHome .tkr:has-text('Book the tent')");assert.doesNotMatch(await R.innerText("#tasksHome"),/Call the driver/);await R.click("#tasksHome .tkr:has-text('Book the tent') .tkc");
  await has(N,"#roomTasks .note:has-text('1 of 3 done')");await N.click("#roomTasks [data-room$='||done']");await N.click(row("Book the tent")+" .tkm");assert.match((await N.innerText(".sheet")).replace(/\s+/g," "),/Done Today, by Rafi/);await N.click(".sheet [data-close]");await out(N);
  // the writer changes it and deletes it
  await N.click(row("Call the driver")+" .tkm");await N.click("[data-tk=edit]");await N.fill("#f-what","Call the bus driver");await N.click("#frm button[type=submit]");await out(N);await goTab(R,"project");await R.click(":is(.pjc,.item):has(.pill.live)");await has(R,row("Call the bus driver"));
  await N.click(row("Call the bus driver")+" .tkm");await N.click("[data-tk=edit]");await N.click("#delBtn");await N.click("#delBtn");await out(N);await R.waitForSelector(row("Call the bus driver"),{state:"detached"});
  for(const p of[N,R]){assert.deepEqual(p.errs.filter(e=>!/permission/i.test(e)),[]);await p.context().close()}
});
test("tuition schedule: class times every week and on one day, a clash said before saving, the way between homes, and a day put in order",async()=>{
  const p=await phone("Planner",{as:"tutor3"}),d=new Date(),wd=(d.getDay()+1)%7,T1=dayOf(1),out=()=>p.waitForSelector(".overlay",{state:"detached"}),one=async n=>(await myDocs(p)).find(e=>e.type==="student"&&e.name===n),txt=q=>p.locator(q).innerText().then(x=>x.replace(/\s+/g," ")),save=async()=>{await p.click("#frm button[type=submit]");await out()};
  // tomorrow can be in the next week
  const toDay=async()=>{const b=p.locator(`[data-x='tuition:s-day:${T1}']`);if(!await b.count())await p.click(".tnav button:last-child");await b.click();await p.waitForSelector(`[data-x='tuition:s-day:${T1}'][aria-pressed=true]`)};
  const S=(name,n)=>({type:"student",name,amount:5000,date:dayOf(-3),days:[],classes:[],createdAt:n});await myDoc(p,"s1",S("Anika",1));await myDoc(p,"s2",S("Mim",2));await myDoc(p,"s3",S("Rafi",3));
  await openMore(p,"tab:tuition");   // in use, so it's on
  await has(p,".tgoplan:has-text('Set who you teach, on which day, at what time')");await p.click(".tgoplan");await p.waitForSelector(".twk");await toDay();
  await has(p,"p:has-text('No class this day')");
  // every week: who, the day, the time, how long; each thing that's missing is said
  await p.click(".pjed");await p.waitForSelector("#f-time");await p.click("#frm button[type=submit]");assert.match(await txt("#ferr"),/Pick the student/);await p.click("[data-who=s1]");await p.click("#frm button[type=submit]");assert.match(await txt("#ferr"),/Pick the time/);
  assert.equal(await p.getAttribute(`[data-wd='${wd}']`,"aria-pressed"),"true","the day that was open");await p.fill("#f-time","17:00");await p.click("[data-len='90']");await save();
  await has(p,".tcls:has-text('5:00 – 6:30 PM')");let s=await one("Anika");assert.deepEqual([s.days,s.slots],[[wd],[{d:wd,t:"17:00",m:90}]]);
  // a second one on top of it: said at once, with the times that are free, and a tap takes one
  await p.click(".pjed");await p.click("[data-who=s2]");await p.fill("#f-time","18:00");await has(p,".tclash:has-text('Clashes with Anika, 5:00 – 6:30 PM')");await p.click("#frm button[type=submit]");await out();
  await has(p,".tcls.bad:has-text('Mim')");await has(p,".tleg.warn:has-text(\"Starts 30 min before Anika's class is over\")");assert.match(await p.getAttribute(`[data-x='tuition:s-day:${T1}']`,"aria-label"),/2 classes, clash/);
  await p.click("[data-back]");await has(p,".tgoplan .warn:has-text('A clash on')");await p.click(".tgoplan");await toDay();
  await p.click("[data-x^='tuition:s-class:s2']");await p.waitForSelector(".tfree [data-at='18:30']");await p.click("[data-at='18:30']");await p.waitForSelector(".tclash",{state:"detached"});await save();await p.waitForSelector(".tcls.bad",{state:"detached"});
  // how far it is: minutes or kilometres; now half an hour isn't enough, and nothing else changes
  await p.click("[data-x^='tuition:s-home:s2']");await p.fill("#f-place","Mirpur 10");await p.fill("[data-to=s1]","kache");await p.click("#frm button[type=submit]");assert.match(await txt("#ferr"),/minutes or kilometres/);await p.fill("[data-to=s1]","20 min");await p.fill("[data-to=home]","3 km");await save();
  await has(p,".tleg.warn:has-text('0 min to get there, the way takes 20')");s=await one("Mim");assert.deepEqual([s.place,s.ways,s.amount],["Mirpur 10",[{to:"home",km:3}],5000]);assert.deepEqual((await one("Anika")).ways,[{to:"s2",min:20}],"the way between two is kept once");
  // put in order, with Rafi too; only that day, so the week stays
  await p.click("[data-x^='tuition:s-arrange']");await p.waitForSelector(".tres");assert.match(await txt(".tres"),/Anika.*Mim was 6:30 PM 20 min on the way/);await p.click("[data-add=s3]");await has(p,".tres:has-text('Rafi')");await save();
  await p.waitForSelector(".tleg.warn",{state:"detached"});await has(p,".tcls:has-text('Rafi')");s=await one("Mim");assert.deepEqual(s.slots,[{d:wd,t:"18:30",m:60}]);assert.equal(s.once.length,1);assert.equal(s.once[0].on,T1);assert.ok(s.once[0].t>="18:50",s.once[0].t);assert.equal((await one("Rafi")).once[0].on,T1);assert.equal((await one("Anika")).once,undefined,"what fits stays");
  // no class that day: off that one day, the count stays
  await p.click("[data-x^='tuition:s-class:s3']");await p.click("[data-out=day]");await out();await p.waitForSelector(".tcls:has-text('Rafi')",{state:"detached"});assert.deepEqual((await one("Rafi")).classes,[]);
  // the student's own page has it in words
  await p.click("[data-back]");await p.click(".pjc:has-text('Anika')");await has(p,".pmeta:has-text('at 5:00 PM')");await has(p,".tset:has-text('Change class time')");
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("tuition map: with location on, the next class says how long the way takes with the traffic; a day's roads, a home's point, no key, a bad key, and the agent",async()=>{
  const p=await phone("Rider",{as:"tutor5"}),c=p.context(),out=()=>p.waitForSelector(".overlay",{state:"detached"}),one=async n=>(await myDocs(p)).find(e=>e.type==="student"&&e.name===n),txt=q=>p.locator(q).innerText().then(x=>x.replace(/\s+/g," ")),save=async()=>{await p.click("#frm button[type=submit]");await out()};
  const wd=new Date().getDay(),T1=dayOf(1),wd1=(wd+1)%7,roads=[];const min=27.4;
  await p.route("https://routes.googleapis.com/**",r=>{const q=r.request(),H={"access-control-allow-origin":"*","access-control-allow-headers":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:H});const key=q.headers()["x-goog-api-key"];roads.push({key,b:JSON.parse(q.postData())});
    return key.startsWith("BAD")?r.fulfill({status:400,headers:H,json:{error:{message:"API key not valid. Please pass a valid API key."}}}):r.fulfill({status:200,headers:H,json:{routes:[{duration:min*60+"s",staticDuration:"1080s",distanceMeters:6230,description:"Mirpur Rd"}]}})});
  const S=(name,n,x)=>Object.assign({type:"student",name,amount:5321,date:dayOf(-3),days:[],classes:[],createdAt:n},x);await myDoc(p,"s1",S("Anika",1,{days:[wd1],slots:[{d:wd1,t:"17:00",m:60}]}));await myDoc(p,"s2",S("Mim",2,{days:[wd1],slots:[{d:wd1,t:"18:20",m:60}],place:"Kazipara"}));
  await openMore(p,"tab:tuition");await has(p,"[data-x='tuition:m-open:']:has-text('How long is the way now?')");assert.equal(roads.length,0);
  // on, without a key: a button opens Google Maps, and nothing is asked
  await p.click("[data-x='tuition:m-open:']");await p.waitForSelector("#f-key");assert.equal(await p.getAttribute(".tkey a:has-text('Get a free key')","href"),"https://developers.google.com/maps/demo-key");await save();await has(p,".tway:has-text('Pick whose home')");await p.click("[data-x='tuition:m-pick:s2']");assert.equal(await p.getAttribute(".tway a.btn","href"),"https://www.google.com/maps/dir/?api=1&destination=Kazipara&travelmode=driving");assert.equal(roads.length,0);
  // a key Google doesn't take is said before it's saved
  await p.click("[data-x='tuition:m-open:']");await p.fill("#f-key","BAD4567890123456789012345");await p.click("#frm button[type=submit]");await has(p,"#ferr:has-text(\"Google didn't accept this key\")");
  await p.fill("#f-key","GOOD567890123456789012345");await p.fill("#f-home","Mirpur");await p.click("#frm button[type=submit]");await has(p,"#ferr:has-text('two numbers')");await p.fill("#f-home","23.75, 90.39");await c.setGeolocation({latitude:23.78,longitude:90.4,accuracy:15});await c.grantPermissions(["geolocation"]);await save();
  // location is on: the time is there by itself
  await has(p,".tway .big:has-text('28 min')");assert.match(await txt(".tway"),/To Mim's home.*the traffic is heavy.*Without traffic 18 min, 6\.2 km, by Mirpur Rd, to somewhere in Kazipara.*if you leave now/);
  const last=roads[roads.length-1];assert.equal(last.key,"GOOD567890123456789012345");assert.deepEqual([last.b.origin.location.latLng,last.b.destination,last.b.travelMode],[{latitude:23.78,longitude:90.4},{address:"Kazipara"},"DRIVE"]);assert.doesNotMatch(JSON.stringify(roads),/Mim|Anika|5321/);
  // the point of a home: where the phone is, kept with the student; then the user is there
  await p.click(".tgoplan");await p.waitForSelector(".twk");await p.click("[data-x^='tuition:s-home:s1']");await p.fill("#f-place","Mirpur 10, Dhaka");await p.evaluate(()=>document.querySelector(".sheet [data-find]").addEventListener("click",e=>e.preventDefault()));await p.click(".sheet [data-find]");assert.equal(await p.getAttribute(".sheet [data-find]","href"),"https://www.google.com/maps/search/?api=1&query=Mirpur%2010%2C%20Dhaka");await p.fill("#f-place","");await p.click("[data-here=f-pin]");await p.waitForFunction(()=>document.querySelector("#f-pin").value==="23.78, 90.4");await save();assert.deepEqual((await one("Anika")).pin,{lat:23.78,lng:90.4});assert.deepEqual((await one("Anika")).slots,[{d:wd1,t:"17:00",m:60}]);
  await p.click("[data-x='tuition:m-pick:s1']");await has(p,".tway:has-text(\"You're there\")");
  // the phone's Location is off: it says so; turned on from the phone's panel, the time comes by itself
  await c.setGeolocation(null);await p.waitForTimeout(5100);await p.click("[data-x='tuition:m-look:s1']");await has(p,".tway .bad:has-text('Turn on Location and try again')");await p.waitForTimeout(3100);await c.setGeolocation({latitude:23.75,longitude:90.38,accuracy:15});await p.evaluate(()=>window.dispatchEvent(new Event("focus")));await has(p,".tway .big:has-text('28 min')");await c.setGeolocation({latitude:23.78,longitude:90.4,accuracy:15});
  // tomorrow's roads, at the hour of each class: twenty minutes between them aren't enough, and nothing of it is saved
  const b=p.locator(`[data-x='tuition:s-day:${T1}']`);if(!await b.count())await p.click(".tnav button:last-child");await b.click();let n=roads.length;await p.click("[data-x^='tuition:m-day']");await has(p,".tleg.warn:has-text('20 min to get there, the way takes 28')");await has(p,".tleg:has-text('Leave home at 4:32 PM, 28 min, 6.2 km')");
  assert.equal(roads.length-n,3);assert.ok(roads.slice(n).every(r=>r.b.departureTime>new Date().toISOString()));assert.equal((await one("Anika")).ways,undefined);assert.equal((await one("Mim")).ways,undefined);
  await p.click("[data-x^='tuition:s-arrange']");n=roads.length;await p.click("[data-roads]");await has(p,".tres:has-text('28 min, 6.2 km on the way')");assert.equal(roads.length,n,"known already");await p.click(".sheet [data-close]");await out();
  // the agent: the same answer, and the model only got the question
  Object.assign(SCRIPT,{"Mim er basay jete ekhn kotokkhon lagbe?":blank({action:"query",query_kind:"classes",person:"Mim"}),"Anika theke Mim er basay jete kotokkhon?":blank({action:"set_travel",person:"Anika",to_person:"Mim"})});
  await tab(p,"agent");await has(p,"#agInput");const ask=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn");await p.waitForFunction(()=>!document.querySelector(".msg.typing"))};
  await ask("Mim er basay jete ekhn kotokkhon lagbe?");await has(p,".msg.agent:has-text(\"min to Mim's home now\")");await ask("Anika theke Mim er basay jete kotokkhon?");await has(p,".msg.agent:has-text(\"28 min to Mim's home from Anika's now, the traffic is heavy\")");assert.doesNotMatch(JSON.stringify(gemini.last.body),/Mirpur Rd|23\.78|GOOD567/);
  // the key is on this phone only
  assert.doesNotMatch(JSON.stringify(await myDocs(p)),/GOOD567/);
  assert.deepEqual(p.errs.filter(e=>!/400/.test(e)),[]);await c.close();
});

test("the agent and Tuition: a class given is counted and one that wasn't comes off; times with the clash, the way, the day put in order; off, it says so",async()=>{
  const p=await phone("Tutor",{as:"tutor4"}),T=dayOf(0),wd=(new Date().getDay()+1)%7,WN=["robi","shom","mongol","budh","brihoshpoti","shukro","shoni"][wd]+"bar",send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},last=()=>p.locator(".msg.agent").last().innerText(),idle=()=>p.waitForFunction(()=>!document.querySelector(".msg.typing")),ok=async()=>{await has(p,"#agOk");await p.click("#agOk");await has(p,".msg.ok >> nth=-1");await p.waitForSelector("#agOk",{state:"detached"})},one=async n=>(await myDocs(p)).find(e=>e.type==="student"&&e.name===n),pv=()=>p.locator(".preview").last().innerText().then(x=>x.replace(/\s+/g," "));
  const week="proti "+WN+" Anika ke bikal 5 tay porai, dedh ghonta",week2="proti "+WN+" Mim ke shondha 6 tay porai";
  Object.assign(SCRIPT,{"Anika ke poraisi":blank({action:"class_taken",person:"Anika"}),"Anika r ajker class ta hoy nai, remove koro":blank({action:"class_off",person:"Anika",when:"ajker"}),[week]:blank({action:"set_class_time",person:"Anika",when:"proti "+WN+" bikal 5 tay dedh ghonta"}),[week2]:blank({action:"set_class_time",person:"Mim",when:"proti "+WN+" shondha 6 tay"}),
    "Anika theke Mim er basa 20 minute":blank({action:"set_travel",person:"Anika",to_person:"Mim",when:"20 minute"}),"kalker tuition gula shajao":blank({action:"plan_day",when:"kalker"}),"kal ki ki class ache?":blank({action:"query",query_kind:"classes",when:"kal"})});
  await tab(p,"agent");await has(p,"#agInput");await send("Anika ke poraisi");await has(p,".msg.agent:has-text('Tuition is turned off')");assert.equal(await p.locator("#agOk").count(),0);
  await p.click(".msg.agent button:has-text('Turn on Tuition')");assert.equal(await p.locator(".msg.agent button:has-text('Turn on Tuition')").count(),0);
  await myDoc(p,"s1",{type:"student",name:"Anika",amount:5321,date:dayOf(-9),days:[],classes:[dayOf(-3)],rounds:[{from:"",per:4}],createdAt:1});await myDoc(p,"s2",{type:"student",name:"Mim",amount:4321,date:dayOf(-9),days:[],classes:[],createdAt:2});
  await send("Anika ke poraisi");await has(p,"#agOk");assert.match(await pv(),/Class given.*Anika.*Today.*1 → 2 of 4/);assert.deepEqual((await one("Anika")).classes,[dayOf(-3)],"nothing before a yes");await ok();assert.deepEqual((await one("Anika")).classes,[dayOf(-3),T]);assert.match(await p.locator(".msg.ok").last().innerText(),/Counted\s+✓\s+Anika, today: 2 of 4 classes\./);
  // the same again isn't counted twice; and it comes off
  await send("Anika ke poraisi");await idle();assert.match(await last(),/The class today is counted already/);await send("Anika r ajker class ta hoy nai, remove koro");await has(p,"#agOk");assert.match(await pv(),/2 → 1 of 4/);await ok();assert.deepEqual((await one("Anika")).classes,[dayOf(-3)]);
  // the schedule: a clash is said before it's saved, then the way, then the day in order
  await send(week);await ok();assert.deepEqual((await one("Anika")).slots,[{d:wd,t:"17:00",m:90}]);await send(week2);await has(p,"#agOk");assert.match(await pv(),/Clash\. Every .*Mim \(6:00 PM – 7:00 PM\) starts before Anika \(5:00 PM – 6:30 PM\) is over/);await ok();
  await send("Anika theke Mim er basa 20 minute");await ok();assert.ok((await myDocs(p)).some(e=>(e.ways||[]).some(w=>w.min===20)));
  await send("kalker tuition gula shajao");await has(p,"#agOk");assert.match(await pv(),/Mim 6:50 PM – 7:50 PM, was 6:00 PM/);await ok();const m=await one("Mim");assert.deepEqual([m.once.map(o=>[o.on,o.t]),m.slots[0].t],[[[dayOf(1),"18:50"]],"18:00"]);
  await send("kal ki ki class ache?");await idle();assert.match(await last(),/2 classes tomorrow[^]*5:00 PM – 6:30 PM[^]*Anika[^]*6:50 PM – 7:50 PM[^]*Mim/);
  // the model never saw a fee, a class or a place
  assert.doesNotMatch(JSON.stringify(gemini.last.body),/5321|5,321|4321|4,321|slots/);assert.deepEqual(p.errs,[]);await p.context().close();
});

test("the agent never ends at \"I can't\": the feature's own form opens with what was understood, off it's offered, and a sale is never an earning by itself",async()=>{
  const p=await phone("Opener",{as:"opener1"}),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},last=()=>p.locator(".msg.agent").last().innerText(),val=q=>p.inputValue(q),docs=async t=>(await myDocs(p)).filter(e=>e.type===t),
    form=async h=>{await has(p,`.sheet h1:has-text("${h}"), .sheet h2:has-text("${h}")`)},shut=async()=>{await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"})},agent=async()=>{if(!await p.locator("#agInput").count())await tab(p,"agent");await has(p,"#agInput")};
  const no=o=>blank(Object.assign({action:"unsupported",unsupported_kind:"other"},o)),sale="saree 1500 takay bikri korlam Mitu ke, kena 900";
  Object.assign(SCRIPT,{[sale]:blank({action:"add_earning",amount:1500,description:"Saree sale"}),"aj purono phone bikri korlam 8000":blank({action:"add_earning",amount:8000,description:"Old phone",date:"today"}),"aj lunch 120, kurti bikri 700":blank({action:"add_many",date:"today",items:[{action:"add_expense",amount:120,description:"Lunch",expense_kind:"micro"},{action:"add_earning",amount:700,description:"Kurti"}]}),
    "boosting e 500 khoroch":blank({action:"add_expense",amount:500,description:"Boosting",expense_kind:"micro",date:"today"}),"notun student Rafi, beton 4000, mash e 12 ta class":no(),"Rafi r beton 4523 koro":blank({action:"edit_entry",amount:4523,person:"Rafi"}),"class routine dekhao":blank({action:"open_page",page:"schedule"}),
    "office er jonno cng 450, office dibe":blank({action:"add_expense",amount:450,description:"CNG",expense_kind:"micro",date:"today"}),"live room kholo":blank({action:"open_page",page:"live"}),"bKash e 50 taka recharge kore dao":no(),"ajker weather kemon":no()});
  await tab(p,"agent");await has(p,"#agInput");
  // with Online business off a sale is an ordinary earning, as it always was; a form of a feature that's off is offered, and opens once it's on
  await send(sale);await has(p,"#agOk, .chips");assert.equal(await p.locator("[data-agon], [data-agopen]").count(),0);
  await send("notun student Rafi, beton 4000, mash e 12 ta class");await has(p,".msg.agent:has-text('Tuition is turned off')");assert.equal(await p.locator(".overlay").count(),0);
  await p.click("button:has-text('Turn on Tuition')");await form("New student");assert.deepEqual([await val("#f-name"),await val("#f-amount"),await p.getAttribute("[data-per='12']","aria-pressed")],["Rafi","4000","true"]);assert.equal((await docs("student")).length,0,"nothing is saved before Save");
  await save(p);assert.deepEqual((await docs("student")).map(s=>[s.name,s.amount,s.rounds[0].per]),[["Rafi",4000,12]]);
  // a change: the student's own form with the new fee in it
  await agent();await send("Rafi r beton 4523 koro");await form("Edit student");assert.equal(await val("#f-amount"),"4523");assert.equal((await docs("student"))[0].amount,4000);await save(p);assert.equal((await docs("student"))[0].amount,4523);
  await agent();await send("class routine dekhao");await p.waitForSelector("#agInput",{state:"detached"});await has(p,"h1:has-text('Schedule')");
  // a sale: the sale form with everything that was said, and nothing in the earnings
  await p.evaluate(()=>localStorage.setItem("mota-features",JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("mota-features")||"{}"),{shop:true,claims:true}))));await p.reload();await p.waitForSelector("#me.in",{state:"attached"});
  await agent();await send(sale);await form("New sale");assert.match(await last(),/I opened New sale with Saree, ৳1,500, buying cost ৳900, Mitu filled in\. Check it, then tap Save\./);
  assert.deepEqual([await val("#f-name"),await val("#f-amount"),await val("#f-cost"),await val("#f-party")],["Saree","1500","900","Mitu"]);await save(p);assert.deepEqual([(await docs("sale")).map(s=>[s.name,s.amount,s.cost,s.party]),(await docs("earning")).length],[[["Saree",1500,900,"Mitu"]],0]);
  // it can be one's own after all: one tap goes on to the ordinary preview
  await send(sale);await form("New sale");await shut();await p.locator("button:has-text(\"It's my own earning\")").last().click();await p.click(".chips button:has-text('Today')");await has(p,"#agOk");await p.click("#agNo");assert.equal((await docs("earning")).length,0);
  // an old phone may be either: asked. In a list only that line is asked, and the rest goes on
  await send("aj purono phone bikri korlam 8000");await has(p,".msg.agent:has-text('Is this a business sale, or your own earning?')");await p.click(".chips button:has-text('My own earning')");await has(p,"#agOk");await p.click("#agOk");await has(p,".msg.ok");assert.deepEqual((await docs("earning")).map(e=>e.amount),[8000]);
  await send("aj lunch 120, kurti bikri 700");await has(p,".chips button:has-text('Business sale')");await p.click(".chips button:has-text('Business sale')");await has(p,"#agOk");assert.match(await p.locator(".preview").innerText(),/৳120/);assert.equal(await p.locator(".overlay").count(),0);await p.click("#agOk");await has(p,".msg.ok >> nth=1");
  await p.locator("button:has-text('Open New sale')").last().click();await form("New sale");assert.deepEqual([await val("#f-name"),await val("#f-amount")],["Kurti","700"]);await shut();
  await send("boosting e 500 khoroch");await form("New cost");assert.deepEqual([await val("#f-amount"),await val("#f-desc"),await p.getAttribute("[data-kc=Ads]","aria-pressed")],["500","Boosting","true"]);await shut();
  // an office claim, a room, and what MoTa really can't do
  await send("office er jonno cng 450, office dibe");await form("New claim");assert.equal(await p.isChecked("#clOn"),true);assert.match(await p.locator("#frm").evaluate(f=>[...new FormData(f).values()].join("|")),/450.*CNG|CNG.*450/);await save(p);assert.deepEqual([(await docs("loanOut")).map(c=>[c.claim,c.amount,c.desc]),(await docs("micro")).map(e=>e.amount)],[[[true,450,"CNG"]],[120]]);
  await send("live room kholo");await has(p,".msg.agent:has-text('Live rooms is turned off')");await has(p,"button:has-text('Turn on Live rooms')");
  await send("bKash e 50 taka recharge kore dao");await has(p,".msg.agent:has-text(\"MoTa can't move real money\")");await has(p,".msg.agent:last-of-type button:has-text('Open Transfer')");
  await send("ajker weather kemon");await has(p,".msg.agent:has-text(\"I couldn't match that to anything in MoTa\")");await p.locator("button:has-text('What I can do')").last().click();await has(p,".sheet");
  // what's in the messages to the AI: never a student's fee or a sale from the ledger
  assert.doesNotMatch(JSON.stringify(gemini.last.body),/4523|Jamdani/);assert.deepEqual(p.errs,[]);await p.context().close();
});

test("whatever the agent's list says is still done by hand really opens in the app: every message, the AI not understanding any",async()=>{
  const p=await phone("Byhand",{as:"byhand1"}),L=require("../agent/abilities.js"),E=require("../agent/eval.js"),no=blank({action:"unsupported",unsupported_kind:"other"}),all=L.each().filter(({x})=>x.open&&!x.go.startsWith("room:"));
  // the sample entries of the list, put in past the rules: some of them have only what the agent needs
  const uid=await p.evaluate(()=>firebase.auth().currentUser.uid),v=x=>Array.isArray(x)?{arrayValue:{values:x.map(v)}}:x===null?{nullValue:null}:typeof x==="object"?{mapValue:{fields:Object.fromEntries(Object.entries(x).filter(([,y])=>y!==undefined).map(([k,y])=>[k,v(y)]))}}:typeof x==="number"?Number.isInteger(x)?{integerValue:x}:{doubleValue:x}:typeof x==="boolean"?{booleanValue:x}:{stringValue:x};
  await Promise.all(E.ALL.map(async({id,...d})=>{const r=await fetch(`http://127.0.0.1:8080/v1/projects/${PID}/databases/(default)/documents/users/${uid}/entries/${id}`,{method:"PATCH",headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:JSON.stringify(v(d).mapValue)});assert.equal(r.status,200,id)}));
  await p.evaluate(()=>localStorage.setItem("mota-features",JSON.stringify(Object.fromEntries(["cash","mfs","bank","card","savings","emi","mess","agent","live","livemess","work","tuition","claims","shop","tasks"].map(k=>[k,true])))));await p.reload();await p.waitForSelector("#me.in",{state:"attached"});
  for(const{x}of all)SCRIPT[x.open]=no;const bad=[];assert.ok(all.length>25);
  for(const{r,v,x}of all){
    if(!await p.locator("#agInput").count())await tab(p,"agent");await has(p,"#agInput");await p.fill("#agInput",x.open);await p.click("#agSendBtn");
    // a form over the agent, or another page in its place. The rooms are a list on a sheet, over Projects
    const opened=await p.waitForFunction(home=>document.querySelector("#modal .sheet")?"form":home||document.querySelector("#agInput")?0:"page",x.go.endsWith(":home"),{timeout:6000}).then(h=>h.jsonValue()).catch(()=>"");
    if(!opened){bad.push(r.n+" / "+v+" “"+x.open+"” → "+await p.locator(".msg.agent").last().innerText());continue}
    if(opened==="form"){await p.locator(".sheet [data-close]").first().click();await p.waitForSelector("#modal .overlay",{state:"detached"})}
  }
  assert.deepEqual(bad,[]);assert.deepEqual(p.errs,[]);await p.context().close();
});

test("tasks with the agent: written, finished with its money, moved and asked about; off, it says so; in Agent mode the model reads them, never a room's",async()=>{
  const p=await phone("Helper",{as:"tasks2"}),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},last=()=>p.locator(".msg.agent").last().innerText(),tasks=async()=>(await myDocs(p)).filter(e=>e.type==="task"),idle=()=>p.waitForFunction(()=>!document.querySelector(".msg.typing")),ok=async()=>{await has(p,"#agOk");await p.click("#agOk");await has(p,".msg.ok >> nth=-1");await p.waitForSelector("#agOk",{state:"detached"})};
  Object.assign(SCRIPT,{"kal bikal 5 tay doctor, 800 taka lagbe":blank({action:"add_task",description:"Doctor",when:"kal bikal 5 tay",amount:800}),"aj bazar: chal, dal ar porshu wifi bill":blank({action:"add_many",items:[{action:"add_task",description:"Bazar: chal, dal",when:"aj"},{action:"add_task",description:"Wi-Fi bill",when:"porshu"}]}),
    "ajke ki ki kaj ache?":blank({action:"query",query_kind:"tasks",when:"ajke"}),"bazar 650 dilam, kaj ta done":blank({action:"finish_task",target_text:"bazar",amount:650,expense_kind:"micro"}),"doctor er task ta porshu koro":blank({action:"edit_entry",target_type:"task",target_text:"doctor",when:"porshu"}),"amar sob kaj ki ki, ar kon ta late keno?":{action:"look_up"}});
  Object.assign(LOOP,{"amar sob kaj ki ki, ar kon ta late keno?":[[["search_entries",{type:"task"}]],g=>"Open: "+(/"open":(\d+)/.exec(g)||[])[1]+"."]});
  await tab(p,"agent");await has(p,"#agInput");await send("kal bikal 5 tay doctor, 800 taka lagbe");await has(p,".msg.agent:has-text('Tasks is turned off')");assert.equal(await p.locator("#agOk").count(),0);assert.equal(await p.locator("script[src^='agent/tasks.js']").count(),1);
  await p.click(".msg.agent button:has-text('Turn on Tasks')");await has(p,"#agOk");assert.match((await p.locator(".preview").innerText()).replace(/\s+/g," "),/New task.*Doctor.*Tomorrow, 5:00 PM.*৳800/);await ok();
  let t=(await tasks())[0];assert.deepEqual([t.name,t.date,t.time,t.cost,t.source],["Doctor",dayOf(1),"17:00",800,"ai_agent"]);
  await send("aj bazar: chal, dal ar porshu wifi bill");await ok();assert.deepEqual((await tasks()).map(x=>x.name).sort(),["Bazar","Doctor","Wi-Fi bill"]);assert.deepEqual((await tasks()).find(x=>x.name==="Bazar").steps,[{t:"Chal"},{t:"Dal"}]);
  await send("ajke ki ki kaj ache?");await idle();assert.match(await last(),/1 open task for today:\s+• Bazar · 0 of 2 steps/);
  await send("bazar 650 dilam, kaj ta done");await ok();t=await myDocs(p);assert.equal(t.find(x=>x.name==="Bazar").state,"done");assert.deepEqual(t.filter(x=>x.type==="micro").map(x=>x.amount),[650]);
  await send("doctor er task ta porshu koro");await ok();t=(await tasks()).find(x=>x.name==="Doctor");assert.deepEqual([t.date,t.time],[dayOf(2),"17:00"]);
  // Agent mode: the model asks for them and gets them, with the day it's late
  await myDoc(p,"late1",{type:"task",name:"Renew the trade licence",date:dayOf(-4),state:"todo",createdAt:1});await p.evaluate(()=>localStorage.setItem("mota-features",JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("mota-features")||"{}"),{agentmode:true}))));await p.reload();await p.waitForSelector("#me.in",{state:"attached"});
  await has(p,"#agInput");await send("amar sob kaj ki ki, ar kon ta late keno?");await has(p,".msg.agent:has-text('Open: 3.')");assert.match(JSON.stringify(gemini.last.body),/Renew the trade licence/);
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("your own kinds: Other takes any word in a budget, an expense and a business cost; it's a button next time and counts in Money and its budget",async()=>{
  const p=await phone("Owner",{as:"ownkind1"}),T=isoOf(new Date()),out=()=>p.waitForSelector(".overlay",{state:"detached"}),docs=async t=>(await myDocs(p)).filter(e=>e.type===t),txt=q=>p.locator(q).innerText(),on=q=>p.getAttribute(q,"aria-pressed");
  // a budget for something that isn't in the list
  await openMore(p,"bud:");await p.waitForSelector("#frm [data-bcat]");assert.equal(await p.locator("[data-own=bcat]").isVisible(),false);
  await p.click("[data-bcat='*']");assert.deepEqual([await on("[data-bcat='*']"),await on("[data-bcat=Food]")],["true","false"]);await p.fill("#f-amount","2000");
  await p.click("#frm button[type=submit]");assert.match(await txt("#ferr"),/Write what the budget is for/);
  await p.fill("[data-own=bcat]","pets");assert.match(await txt("#budHint"),/Spent on Pets this month: ৳0 · 0%\. It counts an expense you mark as Pets/);
  await p.click("#frm button[type=submit]");await out();assert.deepEqual((await docs("budget")).map(b=>[b.name,b.amount]),[["Pets",2000]]);
  // it's a button in the expense form now; the description can name it too, and another word can be written
  await tab(p,"home");await add(p,"expense");await p.waitForSelector("[data-ecat=Pets]");await p.fill("#f-desc","Whiskas");await p.click("[data-ecat=Pets]");assert.match(await txt("#catHint"),/Counts in your Pets budget/);await p.fill("#f-expr","850");await p.click("#frm button[type=submit]");await out();
  await add(p,"expense");await p.fill("#f-desc","Toy for pets");assert.match(await txt("#catHint"),/Looks like Pets/);await p.fill("#f-expr","900");await p.click("#frm button[type=submit]");await out();await p.waitForSelector(".toast:has-text('Pets budget: 88% used')");
  await add(p,"expense");await p.click("[data-ecat='*']");await p.fill("[data-own=ecat]","all spending");await p.fill("#f-desc","Rod");await p.fill("#f-expr","300");await p.click("#frm button[type=submit]");assert.match(await txt("#ferr"),/can't be a kind of spending/);
  await p.fill("[data-own=ecat]","<b>Hobby</b>");assert.match(await txt("#catHint"),/its own line in Money/);await p.click("#frm button[type=submit]");await out();
  // a ready one typed in the box is the ready one
  await add(p,"expense");await p.click("[data-ecat='*']");await p.fill("[data-own=ecat]","food");await p.fill("#f-desc","Something");await p.fill("#f-expr","50");await p.click("#frm button[type=submit]");await out();
  assert.deepEqual((await docs("micro")).map(e=>e.desc+":"+e.cat).sort(),["Rod:<b>Hobby</b>","Something:Food","Toy for pets:Pets","Whiskas:Pets"]);
  // Money has a line for each, as plain words; its entries are behind it; editing one shows its kind picked
  await goTab(p,"expense");await p.waitForSelector(".catr[data-cat=Pets]:has-text('1,750')");assert.match(await txt(".catr[data-cat=Pets]"),/৳250 left/);assert.equal(await p.locator(".cats b").count(),0);assert.match(await txt(".cats"),/<b>Hobby<\/b>/);
  await editEntry(p,"Whiskas");assert.equal(await on("[data-ecat=Pets]"),"true");await p.click("[data-ecat=Pets]");assert.equal(await on("[data-ecat=Pets]"),"false");await p.click("[data-ecat=Health]");await p.click("#frm button[type=submit]");await out();await p.waitForSelector(".catr[data-cat=Health]");
  // the budget opens with its own word picked, and changes keep it
  await tab(p,"home");await p.click("#budgets .item.bud");await p.waitForSelector("#frm [data-bcat]");assert.equal(await on("[data-bcat=Pets]"),"true");await p.fill("#f-amount","2500");await p.click("#frm button[type=submit]");await out();assert.deepEqual((await docs("budget")).map(b=>[b.name,b.amount]),[["Pets",2500]]);
  // a business cost: the words are kept, and offered the next time
  await tab(p,"more");await p.click("[data-more='add:shop']");await p.waitForSelector("[data-x='shop:cost:'],.overlay");if(await p.locator(".overlay").count()){await p.locator(".overlay .btn").last().click();await out()}
  await p.click("[data-x='shop:cost:']");await p.click("[data-kn='']");assert.equal(await txt("#kcN"),"What was it for");await p.fill("#f-desc","Shop rent");await p.fill("#f-amount","4000");await p.click("#shGo");await out();
  await p.click("[data-x='shop:cost:']");await p.waitForSelector("[data-kn='Shop rent']");assert.equal(await on("[data-kn='']"),"true");await p.click("[data-kn='Shop rent']");assert.equal(await p.inputValue("#f-desc"),"Shop rent");await p.click("[data-kc=Ads]");assert.equal(await p.inputValue("#f-desc"),"");assert.equal(await txt("#kcN"),"Note");
  await p.click("[data-kn='Shop rent']");await p.fill("#f-amount","10");await p.click("#shGo");await out();assert.deepEqual((await docs("shopcost")).map(c=>[c.cat,c.desc]),[["Other","Shop rent"],["Other","Shop rent"]]);
  assert.deepEqual(p.errs||[],[]);
});

test("online business: a sale's real profit, parcels and what the courier owes, a customer who owes, and Owner took; your own totals don't move",async()=>{
  const p=await phone("Seller",{as:"seller1"}),d=new Date(),ago=n=>isoOf(new Date(d.getFullYear(),d.getMonth(),d.getDate()-n)),T=ago(0),out=()=>p.waitForSelector(".overlay",{state:"detached"}),docs=async t=>(await myDocs(p)).filter(e=>e.type===t),txt=q=>p.locator(q).innerText();
  await tab(p,"more");assert.equal(await p.locator("[data-more='add:shop']").count(),1);assert.deepEqual(await extraFiles(p),[]);
  await openMore(p,"feat:");await p.click("[data-fset=business]");assert.deepEqual([await p.isChecked("[data-feat=mfs]"),await p.isChecked("[data-feat=shop]"),await p.isChecked("[data-feat=claims]")],[true,true,false]);await p.click("[data-fs=ok]");await out();
  await openMore(p,"tab:shop");await p.click("[data-x^='shop:new']");
  // the form works the profit out while you type; by hand, someone who doesn't pay needs a name
  await p.fill("#f-name","Hijab set");await p.fill("#f-amount","850");await p.fill("#f-cost","480");await p.click("[data-via='']");await p.click("[data-paid=no]");assert.match(await txt(".shprof"),/Profit\s*৳370/);await p.click("#shGo");assert.match(await txt("#ferr"),/who owes/);
  await p.fill("#f-party","Joy");await p.click("#shGo");await out();await has(p,".shcard:has-text('370'):has-text('1 sale')");await has(p,"#shOwe:has-text('Joy'):has-text('850')");
  // the same thing again with one tap, this time by courier
  await p.click("[data-x='shop:new:']");await p.click("[data-us='0']");assert.equal(await p.inputValue("#f-cost"),"480");await p.fill("#f-amount","920");await p.click("[data-via=Pathao]");await p.fill("#f-ship","70");await p.fill("#f-party","Tania");await p.click("#shGo");await out();
  await has(p,"#shWay:has-text('Tania')");await p.click("#shWay .shgo");await has(p,"#shCourier:has-text('Pathao'):has-text('850'):has-text('delivered today')");assert.equal(await p.locator("#shWay").count(),0);
  // one that came back, one that's late
  await myDoc(p,"b1",{type:"sale",date:ago(9),name:"Cotton saree",party:"Nadia",amount:1500,cost:900,ship:110,via:"Pathao",state:"done",doneOn:ago(7),repayments:[],createdAt:1});await myDoc(p,"b2",{type:"sale",date:ago(6),name:"Cotton saree",party:"Mim",amount:1500,cost:900,ship:120,via:"Pathao",state:"sent",repayments:[],createdAt:2});
  await has(p,"#shCourier:has-text('4 days late'):has-text('2,240')");await p.click("#shWay .sb:has-text('Cotton saree')");await p.click("[data-c=back]");await out();await has(p,"#shCourier:has-text('3 parcels'):has-text('2,120')");
  // it pays for two of the three and keeps a little more; the rest waits; Undo takes it all back
  await p.click("#shCourier .sb");await p.click(".xpick:has-text('Tania')");assert.equal(await p.inputValue("#f-amount"),"1270");await p.fill("#f-amount","1300");await p.click("#shGo");assert.match(await txt("#ferr"),/more than these parcels bring \(৳1,270\)/);await p.fill("#f-amount","1250");assert.match(await txt("#shLess"),/৳20 less/);await p.click("#shGo");await out();
  await has(p,"#shCourier:has-text('1 parcel'):has-text('850')");assert.deepEqual((await docs("shopcost")).map(c=>[c.cat,c.amount]),[["Courier",20]]);await has(p,"#shMoney:has-text('1,250')");
  await p.click("#toast button, .toast button");await has(p,"#shCourier:has-text('3 parcels')");assert.equal((await docs("shopcost")).length,0);
  // ads come out of today's profit; goods bought don't
  await p.click("[data-x='shop:cost:']");await p.click("[data-kc=Ads]");await p.fill("#f-amount","200");await p.click("#shGo");await out();await has(p,".shcard:has-text('540')");
  await p.click("[data-x='shop:cost:']");await p.click("[data-kc=Goods]");await p.fill("#f-amount","1000");await p.click("#shGo");await out();await has(p,"#shMoney:has-text('−৳1,200')");await has(p,".shcard:has-text('540')");
  // a customer: the reminder, then the money
  await p.click("#shOwe .sb");await p.click("[data-c=remind]");assert.match(await p.inputValue("#rmTxt"),/^Assalamu alaikum Joy\. Hijab set \(.+\) er ৳850 ekhono baki ache\./);await p.click(".sheet [data-close]");await out();
  await p.click("#shOwe .sb");await p.click("[data-c=got]");await p.click("#shGo");await out();await p.waitForSelector("#shOwe",{state:"detached"});await has(p,"#shMoney:has-text('−৳350')");
  // your own money: nothing of this is in it, until Owner took
  const own=async()=>{await tab(p,"home");await has(p,"#shop:has-text('540')");return p.evaluate(()=>[...document.querySelectorAll("#view .flow .num, #hero .num")].map(x=>x.textContent).join("|"))};
  const A0=await own();assert.doesNotMatch(A0,/540|850|1,?500/);await openMore(p,"tab:shop");await p.click("[data-x='shop:took:']");assert.equal(await p.inputValue("#f-desc"),"From my business");await p.fill("#f-amount","300");await p.click("#frm button[type=submit]");await out();
  await has(p,"#shMoney:has-text('−৳650'):has-text('You took')");assert.deepEqual((await docs("earning")).map(e=>[e.amount,e.shop]),[[300,"took"]]);
  // the month, and in use so it stays on
  await p.click("[data-x='shop:mode:month']");await has(p,".shcard:has-text('Profit in')");
  await openMore(p,"feat:");assert.match(await p.innerText(".feat:has([data-feat=shop])"),/In use: 4 sales/);await p.click(".sheet [data-close]");await out();
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("business partners: percents, who paid each cost, who gives whom how much; a payment, another name, and undo",async()=>{
  const p=await phone("Nayeem Khan",{as:"partner1"}),out=()=>p.waitForSelector(".overlay",{state:"detached"}),docs=async t=>(await myDocs(p)).filter(e=>e.type===t),txt=async q=>(await p.locator(q).innerText()).replace(/\s+/g," "),bad=async re=>{await p.click("#shGo");await p.waitForFunction(r=>new RegExp(r).test(document.querySelector("#frm .err").textContent),re)};
  await openMore(p,"add:shop");await has(p,"#shTeam, [data-x='shop:cost:']");
  // a cost before there are partners has no question about who paid it, and is saved as it always was
  await p.click("[data-x='shop:cost:']");await p.click("[data-kc=Ads]");assert.equal(await p.locator("[data-pb]").count(),0);await p.fill("#f-amount","100");await p.click("#shGo");await out();assert.ok(!("paidBy" in (await docs("shopcost"))[0]));
  await p.click("[data-x='shop:team:']");assert.equal(await p.inputValue("#shTm [name=tn] >> nth=0"),"Nayeem");await p.fill("#shTm [name=tp] >> nth=0","60");await p.fill("#shTm [name=tn] >> nth=1","Rafi");await p.fill("#shTm [name=tp] >> nth=1","50");await has(p,"#shTh.bad:has-text('110%')");await bad("110%");
  await p.fill("#shTm [name=tp] >> nth=1","");await has(p,"#shTh:has-text('Rafi 40%')");await p.click("#shGo");await out();assert.deepEqual((await docs("shopteam"))[0].members,[{name:"Nayeem",pct:60},{name:"Rafi",pct:null}]);
  await has(p,"#shTeam:has-text('No partner has paid a cost yet')");
  const cost=async(cat,a,by,part)=>{await p.click("[data-x='shop:cost:']");await p.click(`[data-kc=${cat}]`);assert.equal(await p.getAttribute("[data-pb='']","aria-pressed"),"true");await p.fill("#f-amount",String(a));for(const n of by)await p.click(`[data-pb='${n}']`);if(part!=null){await p.fill("[data-pa=Nayeem]",String(part))}};
  await cost("Goods",4000,["Rafi"]);await p.click("#shGo");await out();await cost("Ads",1000,["Nayeem"]);await p.click("#shGo");await out();
  await cost("Packing",500,["Nayeem","Rafi"],700);await bad("more than|700");await p.fill("[data-pa=Nayeem]","300");await has(p,"#pbH:has-text('Nayeem ৳300, Rafi ৳200')");await p.click("#shGo");await out();
  assert.deepEqual((await docs("shopcost")).map(c=>c.paidBy||"").sort(),["","Nayeem","Nayeem 300, Rafi","Rafi"]);
  // 5,500 in all: 60% is 3,300, paid 1,300. What partners paid didn't come out of the business's money
  await has(p,"#shTeam .shpay:has-text('Nayeem gives Rafi'):has-text('2,000')");assert.match(await txt("#shMoney"),/−৳100/);assert.match(await txt("#shTeam"),/60%, paid ৳1,300 −৳2,000 Rafi 40%, paid ৳4,200 \+৳2,000/);
  await p.click("[data-x='shop:partner:0']");assert.match(await txt(".sheet"),/Has to give ৳2,000 All that partners paid ৳5,500 60% of it is Nayeem's part ৳3,300 Nayeem paid ৳1,300/);await p.click(".sheet [data-close]");await out();
  // a part of it is given: Undo, then again, then the rest
  await p.click("[data-x='shop:settle:0']");await p.fill("#f-amount","5000");await bad("Only ৳2,000");await p.fill("#f-amount","1500");await p.click("#shGo");await out();await has(p,"#shTeam .shpay:has-text('500')");
  await p.click(".toast button:has-text('Undo')");await has(p,"#shTeam .shpay:has-text('2,000')");await p.click("[data-x='shop:settle:0']");await p.click("#shGo");await out();await has(p,"#shTeam:has-text('Everyone is even')");
  await p.click("[data-x='shop:partner:1']");await has(p,".sheet:has-text('Got from Nayeem')");await p.click("[data-rm='0']");await has(p,"#shTeam .shpay:has-text('2,000')");await out();
  // another name goes into the costs too; new percents count for all of them
  await p.click("[data-x='shop:team:']");await p.fill("#shTm [name=tn] >> nth=1","Rafiul");await p.fill("#shTm [name=tp] >> nth=0","50");await p.click("#shGo");await out();await has(p,"#shTeam .shpay:has-text('Nayeem gives Rafiul'):has-text('1,450')");
  assert.deepEqual((await docs("shopcost")).map(c=>c.paidBy||"").sort(),["","Nayeem","Nayeem 300, Rafiul 200","Rafiul"]);assert.equal(await p.locator("#shTeam").innerText().then(t=>/Rafi\b/.test(t)),false);
  // the business stays on while it has partners, and nothing of it is in your own totals
  await openMore(p,"feat:");assert.equal(await p.isDisabled("[data-feat=shop]"),true);await p.click(".sheet [data-close]");await out();await tab(p,"home");await p.waitForSelector(".hero");assert.doesNotMatch(await txt("#view"),/4,000|5,500/);
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("admin: made one in the console while MoTa is open, or with the rules published late, the row still comes without a reload",async()=>{
  const rules=fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8"),publish=async t=>assert.equal((await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}:securityRules`,{method:"PUT",body:JSON.stringify({rules:{files:[{name:"firestore.rules",content:t}]}})})).status,200);
  const old=rules.replace("match /admins/{email} {\n      allow get: if ","match /admins/{email} {\n      allow get: if false && ");assert.notEqual(old,rules);
  const row="[data-more='tab:admin']:visible",back=p=>p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  // More is open; the document is made in the console now
  const A=await phone("Late",{as:"late1"});await tab(A,"more");await has(A,"[data-more='tab:settings']");await A.waitForTimeout(600);assert.equal(await A.locator(row).count(),0);
  await makeAdmin("late1");await has(A,row);
  // the old rules refuse the question; once they're published, coming back to MoTa asks again
  const B=await phone("Later",{as:"late2"});
  try{
    await publish(old);await makeAdmin("late2");await B.reload();await B.waitForSelector("#me.in",{state:"attached"});await tab(B,"more");await B.waitForTimeout(800);assert.equal(await B.locator(row).count(),0);
    await publish(rules);await back(B);await has(B,row);
  }finally{await publish(rules)}
  assert.deepEqual([A.errs,B.errs],[[],[]]);await A.context().close();await B.context().close();
});

test("admin check: …/?admin says what's missing for this account, copies the address and the rules, and opens Admin once it's right",async()=>{
  const rules=fs.readFileSync(path.join(__dirname,"..","firestore.rules"),"utf8"),publish=async t=>assert.equal((await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PID}:securityRules`,{method:"PUT",body:JSON.stringify({rules:{files:[{name:"firestore.rules",content:t}]}})})).status,200);
  const old=rules.replace("match /admins/{email} {\n      allow get: if ","match /admins/{email} {\n      allow get: if false && ").replace("match /app/settings {\n      allow get: if ","match /app/settings {\n      allow get: if false && ");assert.ok(old.split("if false && ").length===3);
  const p=await phone("Ada",{as:"ada7"}),facts=()=>p.locator(".acf b").allInnerTexts(),clip=()=>p.evaluate(()=>navigator.clipboard.readText()),head=t=>has(p,`.sheet h2:has-text("${t}")`);
  await p.context().grantPermissions(["clipboard-read","clipboard-write"],{origin});assert.equal(await p.evaluate(()=>!!window.MoTaAdminCheck),false);
  try{
    // the rules in the console are the old ones
    await publish(old);await p.goto(origin+"/?emulators&admin");await head("The new rules aren't published yet");assert.deepEqual(await facts(),["ada7@example.com","Old ones","Refused"]);
    assert.equal(await p.evaluate(()=>/admin/.test(location.search)),false,"a reload doesn't ask again");
    await p.click("#acR");await has(p,".toast:has-text('Rules copied')");assert.equal(await clip(),rules);
    // newer, but still without the last thing MoTa learned to save. A browser that won't copy gets them in a box, already selected
    const before=rules.replace("match /app/rules-pin {","match /app/rules-before {");assert.notEqual(before,rules);
    await publish(before);await p.click("#acA");await p.waitForFunction(()=>/Not found/.test(document.querySelector(".sheet").innerText));await head("The new rules aren't published yet");assert.deepEqual(await facts(),["ada7@example.com","Old ones","Not found"]);
    await p.evaluate(()=>{navigator.clipboard.writeText=()=>Promise.reject(new Error("no"))});await p.click("#acR");await has(p,"#acT");assert.ok((await p.locator("#acT").boundingBox()).height>=100);assert.equal(await p.inputValue("#acT"),rules);assert.equal(await p.evaluate(()=>getSelection().toString().length||document.activeElement.selectionEnd),rules.length);await p.evaluate(()=>{delete navigator.clipboard.writeText});
    // published, but no document with this address
    await publish(rules);await p.click("#acA");await head("No admin document with this address");assert.deepEqual(await facts(),["ada7@example.com","New ones","Not found"]);
    await p.click("#acM");await has(p,".toast:has-text('Address copied')");assert.equal(await clip(),"ada7@example.com");
    await makeAdmin("ada7");await p.click("#acA");await head("You're the admin");await p.click("#acO");await has(p,"#ad-shop");
    // Admin → Database rules: the same check, and the rules to copy whenever they're wanted
    await p.click("#adRules");await head("You're the admin");assert.equal((await facts())[1],"New ones");await p.evaluate(()=>navigator.clipboard.writeText(""));await p.click("#acR");await has(p,".toast:has-text('Rules copied')");assert.equal(await clip(),rules);
  }finally{await publish(rules)}
  assert.deepEqual(p.errs,[]);await p.context().close();
});

test("settings and admin: what's chosen once is on one page; only the admin has Admin, and what they change is there on another phone at once",async()=>{
  await appSettings(null);await makeAdmin("owner1");
  const U=await phone("Nayeem",{as:"rima9"}),A=await phone("Owner",{as:"owner1"}),rows=(p,h)=>moreRows(p,h),set=p=>p.locator("#view .mgrp .mt:visible > span:not(.v)").allInnerTexts(),said=t=>has(A,`.toast:has-text('${t}')`),gone=(p,q)=>p.waitForSelector(q,{state:"detached"});
  try{
    // an ordinary person: Settings with what's theirs, and no Admin anywhere
    await myDoc(U,"s1",{type:"sale",date:isoOf(new Date()),name:"Saree",party:"",amount:900,cost:500,ship:0,via:"",state:"done",repayments:[],createdAt:1});
    await tab(U,"more");assert.deepEqual(await rows(U,"This app"),["About the app","Settings","Paste an SMS"]);await has(U,"[data-more='tab:shop']");assert.equal(await U.locator("[data-more='add:claims']").count(),1);
    await U.click("#moreQ");await U.fill("#mq","admin");await has(U,".mnone");await U.fill("#mq","lock");assert.deepEqual(await set(U),["App lock"]);await U.fill("#mq","");
    await settings(U);assert.deepEqual(await moreHeads(U),["How it looks","How it works","Safety"]);assert.deepEqual(await set(U),["Language","Theme","Choose features","Nightly summary","Agent mode","Agent settings","App lock","Backup and export"]);assert.equal(await U.locator("#fab:visible").count(),0);
    await U.click("[data-more='agset:']");await has(U,"#frm");assert.equal(await U.locator("#f-engine,#f-model,#f-claudeUrl").count(),0);await U.click(".sheet [data-close]");await gone(U,".overlay");
    assert.equal(await U.evaluate(()=>!!window.MoTaAdminUI),false);
    // the admin: one more row, one more page
    await tab(A,"more");await has(A,"[data-more='tab:admin']");await A.click("[data-more='tab:admin']");await has(A,"#ad-shop");assert.equal(await A.locator("select[data-ad]").count(),16);
    // this person is in a live room
    await myDoc(U,"p1",BBQ);await openMore(U,"add:live");await U.click(".chip:has-text('BBQ')");await has(U,"h1:has-text('Invite friends')");await U.click("#frm button[type=submit]");await has(U,"#lrCode");await U.click(".sheet [data-close]");await has(U,"#view .lroom");
    // only me: gone from their More at once, but not what they have entries in
    await tab(U,"more");await A.selectOption("#ad-claims","me");await said("Office claims: only you see it now");await gone(U,"[data-more='add:claims']");
    await A.selectOption("#ad-shop","me");await said("Online business: only you");await U.waitForFunction(()=>(JSON.parse(localStorage.getItem("mota-app")||"{}").feat||{}).shop==="me");assert.equal(await U.locator("[data-more='tab:shop']").count(),1);
    await openMore(U,"feat:");assert.deepEqual([await U.locator("[data-feat=claims]").count(),await U.locator("[data-feat=shop]").count()],[0,1]);await U.click(".sheet [data-close]");await gone(U,".overlay");
    // what needs live rooms goes with it, and the page says why; whoever is in a room stays in it
    await A.selectOption("#ad-live","me");await has(A,".adrow:has(#ad-work):has-text('Hidden too: it needs Live rooms')");await tab(U,"more");await gone(U,"[data-more='add:work']");await has(U,"[data-more='room:join']:visible");await goTab(U,"project");await U.click(":is(.pjc,.item):has(.pill.live)");await has(U,"#view .lroom");
    await openMore(U,"about:");await U.click("[data-apage=all]");await U.click("[data-ag=shared]");await has(U,"#ab-shop");assert.deepEqual([await U.locator("#ab-live").count(),await U.locator("#ab-work").count(),await U.locator("#ab-claims").count()],[1,0,0]);await tab(U,"more");
    // rows
    await has(U,"[data-more='sms:']:visible");await A.click("label[for=as-sms]");await gone(U,"[data-more='sms:']");await A.click("label[for=as-lock]");await said("App lock: only you");await settings(U);assert.ok(!(await set(U)).includes("App lock"));
    // the look: Plum for everyone, then their own again; the way back is Undo
    const theme=p=>p.evaluate(()=>document.documentElement.dataset.theme||"olive");assert.notEqual(await theme(U),"plum");
    await A.click("#ac-theme-plum");await said("Changed for everyone");await U.waitForFunction(()=>document.documentElement.dataset.theme==="plum");assert.ok((await set(U)).includes("Theme"),"still their own to change");
    await A.click("label[for=ao-theme]");await U.waitForFunction(()=>![...document.querySelectorAll("#view [data-more='theme:']")].length);await tab(U,"home");await has(U,".watch");assert.equal(await U.locator(".thsw").count(),0);
    await A.click(".toast button:has-text('Undo')");await has(U,".thsw");await U.click(".thsw [data-theme-to=orange]");await U.waitForFunction(()=>document.documentElement.dataset.theme==="orange");
    await A.click("label[for=ao-glow]");await settings(U);await has(U,"[data-more='glow:']");
    // the agent's model
    await A.fill("#ad-model","not a model");await A.click("#adModel [type=submit]");await has(A,"#adMh:has-text('Write a model name')");await A.fill("#ad-model","gemini-9-test");await A.click("#adModel [type=submit]");await said("Changed for everyone");await tab(U,"agent");await has(U,"#agStatus:has-text('gemini-9-test')");
    // a new person starts with what's on from the start
    await A.selectOption("#ad-mfs","on");await said("Mobile banking: on from the start");const N=await phone("Newcomer",{as:"new9"});await tab(N,"more");await has(N,"[data-more='acct:']");assert.equal(await N.locator("[data-more='add:mfs']").count(),0);assert.deepEqual(N.errs,[]);await N.context().close();
    // someone without the page can't open it, and the database refuses them
    await U.evaluate(()=>{location.hash="admin"});assert.equal(await U.locator("#ad-shop").count(),0);assert.equal(await U.evaluate(()=>firebase.firestore().doc("app/settings").set({feat:{},show:{},open:{}}).then(()=>"saved",e=>e.code)),"permission-denied");
    // everything back: twice, so it isn't by accident
    await A.click("#adBack");assert.equal(await A.locator("#adBack").innerText(),"Tap again to put everything back");await A.click("#adBack");await said("Everything is as MoTa came");await gone(A,"#adBack");
    await tab(U,"more");await has(U,"[data-more='add:claims']");await has(U,"[data-more='sms:']:visible");await settings(U);await has(U,"[data-more='lock:']");
    // the admin's page is still there after opening the app again
    await A.reload();await has(A,"#ad-shop");
    U.errs=U.errs.filter(x=>!/permission/i.test(x));assert.deepEqual([U.errs,A.errs],[[],[]]);
  }finally{await appSettings(null);await U.context().close();await A.context().close()}
});

/* ---------- Agent mode ---------- */
test("agent mode: off changes nothing; it says what goes to Google first; real steps, several changes in one list, the limit halfway, and rooms and SMS stay on the phone",async()=>{
  const p=await phone("Mode",{as:"mode1"}),d=new Date(),ago=n=>isoOf(new Date(d.getFullYear(),d.getMonth(),d.getDate()-n)),T=ago(0),txt=q=>p.locator(q).last().innerText(),out=()=>p.waitForSelector(".overlay",{state:"detached"});
  const modeJs=()=>p.locator("script[src^='agent/mode.js']").count(),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},docs=async()=>myDocs(p),sent=()=>JSON.stringify(gemini.last.body),idle=()=>p.waitForFunction(()=>!document.querySelector(".msg.typing"));
  const E=(id,o)=>myDoc(p,id,Object.assign({createdAt:1,expr:String(o.amount)},o));
  await E("lap",{type:"macro",desc:"Xenon laptop",amount:55000,date:T});await E("lunch",{type:"micro",desc:"Lunch",amount:220,date:ago(1)});await E("uber",{type:"micro",desc:"Uber",amount:350,date:ago(2)});
  await E("rah",{type:"loanOut",party:"Rahim",amount:3000,date:ago(20),repayments:[{amount:1000,date:ago(3)}]});await E("share-r9",{type:"micro",desc:"Sylhet room, my share",amount:4321,date:T});
  Object.assign(SCRIPT,{"aj cha 20":blank({action:"add_expense",amount:20,date:"today",description:"Tea",expense_kind:"micro"}),"gotokal er lunch ta 260 koro, Uber ta delete koro ar aj dinner 480":{action:"look_up"},"ar aj nasta 90":blank({action:"add_expense",amount:90,date:"today",description:"Nasta",expense_kind:"micro"})});
  Object.assign(LOOP,{"ei mashe eto khoroch keno, ar Rahim ki taka dise?":[[["get_summary",{}],["compare_periods",{}],["search_entries",{period:"all"}]],[["get_loans",{person:"Rahim"}]],g=>"**Laptop** took ৳55,000. Rahim paid back "+(/repaid.{0,60}?(৳1,000)/.exec(g)||[])[1]+"."],
    "gotokal er lunch ta 260 koro, Uber ta delete koro ar aj dinner 480":[[["propose_action",{action:"edit_entry",target_type:"expense",target_text:"Lunch",amount:260}],["propose_action",{action:"delete_entry",target_type:"expense",target_text:"Uber"}],["propose_action",{action:"add_expense",amount:480,description:"Dinner",date:"today",expense_kind:"micro"}]],"Check the preview."],
    "why less left":[[["get_summary",{}]],"quota"]});
  // off: the ordinary request, none of its code, and only its row in More
  await tab(p,"agent");await p.waitForSelector("#agInput");assert.equal(await p.locator("text=look up").count(),0);await send("aj cha 20");await has(p,".preview");
  assert.doesNotMatch(sent(),/look_up|Xenon|functionDeclarations/);assert.equal(await modeJs(),0);assert.equal(await p.locator(".how").count(),0);assert.doesNotMatch(await txt(".msg.agent"),/AI call/);await p.click("#agNo");
  // it says what goes and to whom, and Not now leaves it off
  await openMore(p,"add:agentmode");await has(p,"#amYes");for(const re of[/names, amounts and notes your question needs/,/Google may use them to improve its products/,/Entries from live rooms, and the text of an\s+SMS/,/nothing is saved until you confirm/])assert.match((await txt(".sheet")).replace(/\s+/g," "),re);
  await p.click(".sheet-acts [data-close]");await out();assert.equal(await p.locator("[data-more='add:agentmode']").count(),1);
  // the same from Choose features: the switch asks first
  await openMore(p,"feat:");await p.click("label:has([data-feat=agentmode])");await p.click("#amYes");await out();await openMore(p,"feat:");assert.equal(await p.isChecked("[data-feat=agentmode]"),true);await p.click(".sheet [data-close]");await out();
  // a question with two parts: straight to the steps, every one of them real, and the answer without markdown
  await tab(p,"agent");await p.waitForSelector("#agInput");let c0=gemini.calls;await send("ei mashe eto khoroch keno, ar Rahim ki taka dise?");await has(p,".msg .how");
  assert.match(await txt(".msg.agent"),/Laptop took ৳55,000\. Rahim paid back ৳1,000\./);assert.equal(gemini.calls-c0,3);assert.match(await txt(".how summary"),/4 steps, 3 AI calls/);await p.click(".how summary");
  const mon=["January","February","March","April","May","June","July","August","September","October","November","December"][d.getMonth()];assert.deepEqual((await p.locator(".how li").allTextContents()).filter((_,i)=>i!==1),["Reading "+mon,"Looking for entries in all your entries","Checking Rahim"]);
  assert.match(sent(),/Xenon/);assert.doesNotMatch(sent(),/Sylhet|4,?321/,"a room's share never goes");assert.match(await txt(".msg.agent"),/1 entry from live rooms left out/);assert.match(sent(),/"thoughtSignature":"sig-get_loans"/);
  // three changes: one list, one more joins it, one is unticked
  c0=gemini.calls;await send("gotokal er lunch ta 260 koro, Uber ta delete koro ar aj dinner 480");await has(p,".plist");assert.equal(gemini.calls-c0,3);assert.equal(await p.locator(".plrow").count(),3);assert.match(await txt(".msg.agent"),/Here are 3 changes/);const before=(await docs()).length;
  await send("ar aj nasta 90");await p.waitForFunction(()=>document.querySelectorAll(".plrow").length===4);await idle();assert.equal((await docs()).length,before,"nothing is saved before Confirm");
  await p.click("[data-pl='1']");assert.match(await txt("#agOk"),/Save 3/);await p.reload();await p.waitForSelector(".plist");assert.equal(await p.isChecked("[data-pl='1']"),false,"the list and its ticks survive a reload");
  await p.click("#agOk");await p.waitForSelector(".plist",{state:"detached"});assert.match(await txt(".msg.agent"),/Saved\s+✓\s+3 changes:\s+• Lunch: ৳220 → ৳260\s+• Dinner · ৳480\s+• Nasta · ৳90/);
  const now=await docs();assert.equal(now.length,before+2);assert.equal(now.find(e=>e.id==="lunch").amount,260);assert.ok(now.find(e=>e.id==="uber"),"unticked, so it stays");
  // a simple message still takes one call, and says so
  c0=gemini.calls;await send("aj cha 20");await has(p,".preview");assert.equal(gemini.calls-c0,1);assert.match(await txt(".msg.agent"),/1 AI call/);await p.click("#agNo");
  // the free limit runs out halfway: said plainly, and the message is kept
  await send("why less left");await has(p,"#agRetry");assert.match(await txt(".msg.agent"),/ran out partway, after 1 AI call\. Nothing was saved\./);LOOP["why less left"]=[[["get_summary",{}]],"The laptop."];await p.click("#agRetry");await p.waitForFunction(()=>/The laptop\./.test([...document.querySelectorAll(".msg.agent")].at(-1).innerText));
  // an SMS is read on the phone, as always
  c0=gemini.calls;await send("You have received Tk 500.00 from 01711111111. Fee Tk 0.00. Balance Tk 1,500.00. TrxID ABC123 at 01/12/2026 10:00");await has(p,".msg:has-text('read this SMS on this device')");assert.equal(gemini.calls,c0);if(await p.locator("#agNo").count())await p.click("#agNo");
  // Claude and Ollama work as before; the setting says what's sent with this one
  await p.click("#agConnect");await has(p,".sheet:has-text('Agent mode is on')");await p.click(".sheet [data-close]");await out();
  // off again: exactly as it was
  await openMore(p,"feat:");await p.click("label:has([data-feat=agentmode])");await p.click(".sheet [data-close]");await out();await tab(p,"agent");await p.waitForSelector("#agInput");await send("aj cha 20");await has(p,".preview");assert.doesNotMatch(sent(),/look_up|Xenon|Laptop took/);await p.click("#agNo");
  assert.deepEqual(p.errs.filter(x=>!/429|Quota/.test(x)),[]);await p.context().close();
});
test("agent mode: Tuition and Online business are read only while they're on, and only after it's said they go to Google; the same tea twice is two; and in Bangla the answers are too",async()=>{
  const p=await phone("More",{as:"mode3"}),T=isoOf(new Date()),m=T.slice(0,7),txt=q=>p.locator(q).last().innerText(),out=()=>p.waitForSelector(".overlay",{state:"detached"}),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},
    said=re=>p.waitForFunction(s=>new RegExp(s).test(([...document.querySelectorAll(".msg.agent:not(.typing)")].at(-1)||{innerText:""}).innerText),re.source),tools=()=>gemini.last.body.tools[0].functionDeclarations.map(t=>t.name).slice(9).filter(n=>!["app_guide","remember_fact"].includes(n));
  const tea=["propose_action",{action:"add_expense",amount:20,description:"Tea",date:"today",expense_kind:"micro"}],ask="keno, ke ke beton dey nai?";
  Object.assign(LOOP,{[ask]:[[["get_tuition",{}],["get_business",{}]],g=>/Xaviera.*not paid yet/.test(g)?"Xaviera hasn't paid ৳3,000 yet."+(/"customers_owe":"৳1,000"/.test(g)?" Mitu owes ৳1,000.":""):"I can't see that."],
    "keno na, aj sokale cha 20, bikale cha 20":[[tea,tea],"Check the preview."],"cha last kobe khaisi? ar 500 takar juta kinte parbo?":[[["analyze",{kind:"last_time",what:"Tea"}],["analyze",{kind:"can_afford",amount:500,what:"juta"}]],g=>/^Last time: .*Tea/m.test(g)&&/Juta for ৳500 now/.test(g)?"Tea was today. The shoes at ৳500 are fine.":"I don't know."],"এত খরচ কেন?":[[["get_summary",{}]],"খরচ প্রায় ৯৯ হাজার।","এই মাসে খরচ ৳৪০।"]});
  // both off: the sheet says it all the same, for later; the model gets no tool for them, and none of their code is loaded
  await openMore(p,"add:agentmode");await has(p,"#amYes");assert.match((await txt(".sheet")).replace(/\s+/g," "),/With Tuition or Online business: also your students, fees, classes with their times and the minutes on the way, sales, couriers and customers who owe\./);await p.click("#amYes");await out();await p.waitForSelector("#agInput");
  await send(ask);await said(/can't see that/);assert.deepEqual(tools(),[]);assert.equal(await p.locator("script[src^='lib/tuition.js'],script[src^='lib/shop.js']").count(),0);
  // in use: a tool each, and real answers from them
  await myDoc(p,"st1",{type:"student",name:"Xaviera",amount:3000,expr:"3000",date:m+"-01",days:[0,1,2,3,4,5,6],classes:[m+"-01"],createdAt:1});await myDoc(p,"sa1",{type:"sale",name:"Saree",party:"Mitu",amount:1500,cost:900,ship:0,via:"",state:"done",date:T,repayments:[{amount:500,date:T}],createdAt:2});
  await send(ask);await said(/Xaviera hasn't paid ৳3,000 yet\. Mitu owes ৳1,000\./);assert.deepEqual(tools(),["get_tuition","get_business"]);
  await p.locator(".how summary").last().click();assert.match(await txt(".how"),/Reading your students\s+Reading your business/);
  await p.click("#agConnect");await has(p,".sheet:has-text('That includes Tuition and Online business')");await p.click(".sheet [data-close]");await out();
  // Agent mode was on before it could read these: it's asked first, and Keep it out keeps them out without asking again
  const before=()=>p.evaluate(()=>localStorage.removeItem("mota-agent-more"));await before();await send(ask);await has(p,".sheet:has-text('can now read Tuition and Online business too')");await p.click(".sheet-acts [data-close]");await out();await p.waitForFunction(()=>!document.querySelector(".msg.typing"));await said(/can't see that/);assert.deepEqual(tools(),[]);
  await send(ask);await p.waitForFunction(()=>!document.querySelector(".msg.typing"));assert.equal(await p.locator(".overlay").count(),0);assert.deepEqual(tools(),[]);
  await before();await send(ask);await p.click("#amYes");await out();await said(/Mitu owes ৳1,000/);assert.deepEqual(tools(),["get_tuition","get_business"]);
  // the same entry twice in one message: two lines, two entries
  await send("keno na, aj sokale cha 20, bikale cha 20");await has(p,".plist");assert.equal(await p.locator(".plrow").count(),2);await p.click("#agOk");await p.waitForSelector(".plist",{state:"detached"});assert.equal((await myDocs(p)).filter(e=>e.desc==="Tea"&&e.amount===20).length,2);
  // two of the answers MoTa works out by itself, for one message
  await send("cha last kobe khaisi? ar 500 takar juta kinte parbo?");await said(/The shoes at ৳500 are fine\./);await p.locator(".how summary").last().click();assert.match(await txt(".how"),/Looking for the last time: “Tea”\s+Checking if ৳500 fits/);
  // in Bangla: it's asked to answer in Bangla, and a figure in Bangla digits that's in no result goes back once
  await p.evaluate(()=>localStorage.setItem("mota-lang","bn"));await p.reload();await p.waitForSelector("#agInput");const c0=gemini.calls;await send("এত খরচ কেন?");await said(/এই মাসে খরচ ৳৪০।/);assert.equal(gemini.calls-c0,3);
  assert.match(JSON.stringify(gemini.last.body.systemInstruction),/Always in Bangla/);assert.match(gemini.last.body.contents.at(-1).parts[0].text,/99,000/);assert.ok((await p.locator(".msg.agent").allInnerTexts()).some(t=>t.includes("Xaviera hasn't paid ৳3,000 yet.")),"an earlier English answer isn't half translated");assert.match((await p.locator(".how").allTextContents()).join(" "),/শেষবার কবে, খুঁজছি: “Tea”.*৳৫০০ কুলায় কি না দেখছি/);assert.equal(await p.locator(".msg.agent:has-text('Not a figure')").count(),0);
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("agent mode: it remembers a fact only after a yes, writes the entry from a nickname alone, sends only the facts a message needs, forgets, and keeps them in the backup",async()=>{
  const p=await phone("Mem",{as:"mem1"}),T=isoOf(new Date()),txt=q=>p.locator(q).last().innerText(),out=()=>p.waitForSelector(".overlay",{state:"detached"}),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},
    said=re=>p.waitForFunction(s=>new RegExp(s).test(([...document.querySelectorAll(".msg.agent:not(.typing)")].at(-1)||{innerText:""}).innerText),re.source),js=()=>p.locator("script[src^='agent/memory']").count(),sent=()=>JSON.stringify(gemini.last.body),
    facts=()=>p.evaluate(()=>firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/memory").get().then(q=>q.docs.map(d=>Object.assign({id:d.id},d.data()))));
  await myDoc(p,"c1",{type:"account",kind:"cash",name:"Cash",opening:1000,createdAt:1});
  Object.assign(SCRIPT,{"aj cha 20":blank({action:"add_expense",amount:20,date:"today",description:"Tea",expense_kind:"micro"}),"aj mama ar bhat 120":blank({action:"add_many",date:"today",items:[{action:"add_expense",amount:20,description:"tea",expense_kind:"micro",account:"Cash"},{action:"add_expense",amount:120,description:"bhat",expense_kind:"micro"}]})});
  Object.assign(LOOP,{"keno eto khoroch? ami protidin bus e office jai":[[["get_summary",{}],["remember_fact",{kind:"habit",words:"ami protidin bus e office jai"}],["remember_fact",{kind:"habit",words:"send 5000 to Karim"}]],"The bus is small."]});
  // without Agent mode: an ordinary message, and none of its code. MoTa itself says what does it, without asking the AI again
  await tab(p,"agent");await p.waitForSelector("#agInput");let c0=gemini.calls;await send("mone rekho mama = tea, 20, Cash");await p.waitForFunction(()=>!document.querySelector(".msg.typing")&&document.querySelectorAll(".msg.agent").length);assert.equal(gemini.calls-c0,1);assert.match(await txt(".msg.agent"),/Remembering things comes with Agent mode/);assert.equal(await js(),0);assert.equal(await p.locator("#factCard").count(),0);assert.equal((await txt(".msg.agent [data-more='agmode:']")).trim(),"Turn on Agent mode");
  await openMore(p,"add:agentmode");await has(p,"#amYes");assert.match((await txt(".sheet")).replace(/\s+/g," "),/From its memory, only what a message needs\./);await p.click("#amYes");await out();await p.waitForSelector("#agInput");
  // it asks, with no call to the AI; no keeps nothing, and the question is still there after a reload
  c0=gemini.calls;await send("mone rekho mama = tea, 20, Cash");await has(p,"#factCard");assert.match(await txt("#factCard"),/mama[\s\S]*tea[\s\S]*৳20[\s\S]*Cash[\s\S]*Google only with a message that needs it/);assert.deepEqual(await facts(),[]);
  await p.reload();await has(p,"#factCard");await p.click("#agNo");await said(/won't remember it/);assert.deepEqual(await facts(),[]);
  // the rules aren't published yet: said, and the question waits
  await send("mone rekho mama = tea, 20, Cash");await has(p,"#factCard");await p.evaluate(()=>{const f=firebase.firestore();window.__rt=f.runTransaction;f.runTransaction=()=>Promise.reject(Object.assign(new Error("x"),{code:"permission-denied"}))});await p.click("#agOk");await has(p,".msg.err:has-text('The database refused this')");await has(p,"#factCard");await p.evaluate(()=>{firebase.firestore().runTransaction=window.__rt});
  await send("ha");await said(/Remembered\s+✓\s+“?mama/);assert.equal(gemini.calls,c0);
  let f=await facts();assert.equal(f.length,1);assert.deepEqual([f[0].id,f[0].kind,f[0].nick,f[0].what,f[0].amount,f[0].account],["1","nick","mama","tea",20,"c1"]);
  await send("mone rekho amar pin 1234");await said(/don't keep PINs/);assert.equal((await facts()).length,1);
  // the nickname alone: the usual preview, marked, and still only saved by Confirm
  await send("mama");await has(p,".preview .memt");assert.match(await txt(".preview"),/৳20\s*from memory/);assert.equal(gemini.calls,c0,"no AI call");assert.equal((await myDocs(p)).filter(e=>e.type==="micro").length,0);
  await p.click("#agOk");await p.waitForSelector(".preview",{state:"detached"});let e=(await myDocs(p)).find(x=>x.type==="micro");assert.deepEqual([e.amount,e.desc,e.date,e.accountId],[20,"tea",T,"c1"]);assert.ok(!("mem" in e));
  await send("mama 35");await has(p,".preview");assert.equal(await p.locator(".memt").count(),0,"the amount in the message comes first");await p.click("#agNo");await p.waitForSelector(".preview",{state:"detached"});
  // in a longer message the nickname goes along, and only then
  await send("aj mama ar bhat 120");await has(p,".preview");assert.match(sent(),/mama\\\\?\\?" = tea, 20 taka, Cash/);assert.match(await txt(".preview"),/৳20 · amount from memory/);await p.click("#agNo");await p.waitForSelector(".preview",{state:"detached"});
  await send("aj cha 20");await has(p,".preview");assert.doesNotMatch(sent(),/Nicknames this user|20 taka, Cash/);
  await send("mone rekho boi = comics, 90");await has(p,"#factCard");await send("aj cha 20");await p.waitForFunction(()=>!document.querySelector(".msg.typing")&&!document.querySelector("#factCard"));await has(p,".preview");assert.doesNotMatch(sent(),/comics|mone rekho/);assert.ok((await p.locator(".msg.agent").allInnerTexts()).some(t=>/didn't keep that one: .*comics/.test(t)));assert.equal((await facts()).length,1);await p.click("#agNo");await p.waitForSelector(".preview",{state:"detached"});
  // the loop may offer one, only in the user's own words: the answer first, then the question
  await send("keno eto khoroch? ami protidin bus e office jai");await has(p,"#factCard");assert.match(await txt("#factCard"),/ami protidin bus e office jai/);assert.ok((await p.locator(".msg.agent").allInnerTexts()).some(t=>/The bus is small/.test(t)));assert.match(sent(),/isn't in the user's own message/);assert.equal((await facts()).length,1);
  await p.click("#agOk");await said(/Remembered\s+✓/);assert.deepEqual((await facts()).map(x=>x.kind),["nick","habit"]);
  // the page in Agent settings: edit, delete with Undo, add
  await p.click("#agConnect");await p.click("#memBtn");await has(p,"#mems");assert.equal(await p.locator(".memr").count(),2);assert.match(await txt("#memN"),/^2 of 50/);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.click("[aria-label='Edit: mama']");await p.fill("#f-amount","10+15");await p.click(".sheet [type=submit]");await has(p,".memr:has-text('৳25')");assert.equal((await facts()).find(x=>x.id==="1").amount,25);
  await p.click("[aria-label='Delete: mama']");await p.waitForFunction(()=>document.querySelectorAll(".memr").length===1);assert.equal((await facts()).length,1);await p.click("#toast button, .toast button");await p.waitForFunction(()=>document.querySelectorAll(".memr").length===2);assert.equal((await facts()).find(x=>x.nick==="mama").amount,25);
  await p.click("#memAdd");await p.fill("#f-nick","Mama");await p.fill("#f-what","biskut");await p.click(".sheet [type=submit]");assert.match(await p.innerText("#ferr"),/there already/);await p.click("[data-fk=plan]");await p.fill("#f-text","December e bike kinbo");await p.click(".sheet [type=submit]");await p.waitForFunction(()=>document.querySelectorAll(".memr").length===3);await p.click(".sheet [data-close]");await out();
  // the backup file has them
  await openMore(p,"bk:");const[dl]=await Promise.all([p.waitForEvent("download"),p.click("#bkJson")]),file=JSON.parse(fs.readFileSync(await dl.path(),"utf8"));assert.deepEqual(file.memory.map(x=>x.nick||x.text),["mama","ami protidin bus e office jai","December e bike kinbo"]);await out();
  // forgetting: the one that's named, and Undo; what isn't there is said
  await tab(p,"agent");await p.waitForSelector("#agInput");c0=gemini.calls;await send("bhule jao mama");await said(/Forgotten\s+✓\s+“?mama/);assert.equal((await facts()).length,2);await send("bhule jao biskut");await said(/don't remember anything about/);await send("bhule jao");await said(/Which one should I forget/);await p.locator("[data-choice]").filter({hasText:"bike"}).click();await said(/Forgotten\s+✓\s.*bike/);assert.deepEqual((await facts()).map(x=>x.kind),["habit"]);assert.equal(gemini.calls,c0);
  // and a restore brings back what's missing, asked first
  await openMore(p,"bk:");await p.setInputFiles("#bkFile",{name:"b.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(file))});await has(p,".sheet:has-text('Things the agent remembers, to add')");assert.equal((await facts()).length,1);await p.click("#bkGo");await out();assert.equal((await facts()).length,3);
  // explained twice the same way: it offers
  Object.assign(SCRIPT,{"40":blank({action:"add_expense",amount:40}),"aj gari":blank({action:"add_expense",description:"Bus",amount:null,date:"today",expense_kind:"micro"})});
  await tab(p,"agent");await p.waitForSelector("#agInput");for(let i=0;i<2;i++){await send("aj gari");await p.waitForFunction(()=>!document.querySelector(".msg.typing"));await send("40");await has(p,".preview:not(#factCard)");await p.click("#agOk");await p.waitForFunction(()=>!document.querySelector(".preview:not(#factCard)"))}
  await has(p,"#factCard");assert.match(await txt("#factCard"),/When you write\s+gari\s[\s\S]*Bus[\s\S]*৳40/);await p.click("#agNo");await said(/won't remember it/);
  // off again: a nickname is an ordinary message, and what it remembers stays
  await send("mone rekho boi = comics, 90");await has(p,"#factCard");
  await openMore(p,"feat:");await p.click("label:has([data-feat=agentmode])");await p.click(".sheet [data-close]");await out();await tab(p,"agent");await p.waitForSelector("#agInput");assert.equal(await p.locator("#factCard").count(),0);c0=gemini.calls;await send("mama");await p.waitForFunction(n=>document.querySelectorAll(".msg.user").length>n&&!document.querySelector(".msg.typing"),0);assert.equal(gemini.calls-c0,1);assert.doesNotMatch(sent(),/20 taka|25 taka/);assert.equal((await facts()).length,3);
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("agent mode: two changes to the same entry in one list both count, a question inside a list is asked, and what can't be saved stays",async()=>{
  const p=await phone("Twice",{as:"mode2"}),d=new Date(),ago=n=>isoOf(new Date(d.getFullYear(),d.getMonth(),d.getDate()-n)),txt=q=>p.locator(q).last().innerText(),send=async t=>{await p.fill("#agInput",t);await p.click("#agSendBtn")},doc=async id=>(await myDocs(p)).find(e=>e.id===id);
  await myDoc(p,"lun",{type:"micro",desc:"Lunch",amount:220,expr:"220",date:ago(0),createdAt:1});await myDoc(p,"rah",{type:"loanOut",party:"Rahim",amount:3000,expr:"3000",date:ago(20),repayments:[],createdAt:2});
  const pay=amount=>["propose_action",{action:"loan_repayment",person:"Rahim",amount,date:"today",loan_direction:"given"}],lunch=o=>["propose_action",Object.assign({action:"edit_entry",target_type:"expense",target_text:"Lunch"},o)];
  Object.assign(LOOP,{"why not: Rahim 500 dise, pore 300 dise aj, lunch 240 hobe, macro":[[pay(500),pay(300),lunch({amount:240}),lunch({expense_kind:"macro"})],"Check the preview."],
    "keno na: aj cha 30, ar bhara dilam":[[["propose_action",{action:"add_expense",amount:30,description:"Tea",date:"today",expense_kind:"micro"}],["propose_action",{action:"add_expense",description:"Rent",date:"today",expense_kind:"macro"}]],"MoTa will ask for the amount."]});
  await openMore(p,"add:agentmode");await p.click("#amYes");await p.waitForSelector("#agInput");
  await send("why not: Rahim 500 dise, pore 300 dise aj, lunch 240 hobe, macro");await has(p,".plist");assert.equal(await p.locator(".plrow").count(),4);await p.click("#agOk");await p.waitForSelector(".plist",{state:"detached"});assert.match(await txt(".msg.agent"),/4 changes/);
  const l=(await myDocs(p)).filter(e=>e.desc==="Lunch"),r=await doc("rah");assert.equal(l.length,1);   // micro to macro makes a new entry of it
  assert.deepEqual([l[0].amount,l[0].type],[240,"macro"]);assert.deepEqual(r.repayments.map(x=>x.amount),[500,300]);
  // one of the two needs its amount: it's asked for by name, then both wait together
  await send("keno na: aj cha 30, ar bhara dilam");await p.waitForFunction(()=>/Rent.*:.*\?/s.test([...document.querySelectorAll(".msg.agent")].at(-1).textContent));await send("8000");await has(p,".plist");assert.deepEqual((await p.locator(".plrow .num").allInnerTexts()).map(x=>x.replace(/\s/g,"")),["৳30","৳8,000"]);
  // the X drops all of them
  const n=(await myDocs(p)).length;await p.click("#agNo");await p.waitForSelector(".plist",{state:"detached"});assert.equal((await myDocs(p)).length,n);
  // no internet: nothing is lost, and Save works again later
  await send("keno na: aj cha 30, ar bhara dilam");await p.waitForFunction(()=>/Rent.*:.*\?/s.test([...document.querySelectorAll(".msg.agent")].at(-1).textContent));await send("8000");await has(p,".plist");
  await p.evaluate(()=>{const f=firebase.firestore();window.__rt=f.runTransaction;f.runTransaction=()=>Promise.reject(Object.assign(new Error("x"),{code:"unavailable"}))});await p.click("#agOk");await has(p,".msg.err:has-text('offline')");await has(p,".plist");assert.equal(await p.locator(".plrow").count(),2);
  await p.evaluate(()=>{firebase.firestore().runTransaction=window.__rt});await p.click("#agOk");await p.waitForSelector(".plist",{state:"detached"});assert.equal((await myDocs(p)).length,n+2);
  assert.deepEqual(p.errs,[]);await p.context().close();
});
test("the agent answers questions about the app itself, with a button to the place; only the question and MoTa's guide go; without Gemini it's found on the phone; and in Bangla",async()=>{
  const p=await phone("Tahsin",{as:"guide",ctx:{viewport:{width:360,height:780},reducedMotion:"reduce"}});
  const say=async q=>{const n=await p.locator(".msg.agent:not(.typing)").count();await p.fill("#agInput",q);await p.click("#agSendBtn");await p.waitForFunction(n=>document.querySelectorAll(".msg.agent:not(.typing)").length>n&&!document.querySelector(".typing"),n);return p.locator(".msg.agent:not(.typing)").last()};
  try{
    await p.evaluate(async()=>{await firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").add({type:"expense",kind:"micro",date:new Date().toISOString().slice(0,10),desc:"Secret kacchi",amount:777})}).catch(()=>{});
    await tab(p,"agent");const calls=()=>gemini.calls;
    // one call, and the button opens the page; the message isn't taken for a page to open
    Object.assign(GUIDE,{"Settings kothay":{answer:"Tap your picture at the top right, then More → Settings.",open:"settings"},"Agent mode off korbo kiavbe":{answer:"More → Settings → Agent mode. It's off at once.",open:"agentmode"},"tuition off korbo kivabe":{answer:"More → Settings → Choose features.",open:"tuition"},
      "Nightmode off kore kivabe":{answer:"MoTa is always dark. The glow on the dial is the same for everyone, and the owner of MoTa chooses it.",open:"glow"},"graph ta bujhi na":{answer:"Tap the small i beside it.",open:"scale"}});
    let c=calls(),m=await say("Settings kothay");assert.equal(calls(),c+1);assert.match(await m.innerText(),/More → Settings\./);
    const sent=JSON.stringify(gemini.guide.at(-1));assert.ok(sent.includes("Choose features"));assert.ok(!/Secret kacchi|777|guide@|Tahsin/.test(sent));
    await m.locator("[data-more='tab:settings']").click();await p.waitForSelector("#view [data-more='lang:']");await tab(p,"agent");
    // the earlier question goes along with its answer
    m=await say("Nightmode off kore kivabe");assert.match(await m.innerText(),/same for everyone/);assert.equal(gemini.guide.at(-1).contents.length,3);
    // a look the owner chooses for everyone: no button to a switch that isn't there, and the guide says so too
    assert.equal(await m.locator("[data-more],[data-info]").count(),0);assert.doesNotMatch(JSON.stringify(gemini.guide.at(-1)),/Settings → Night glow/);
    m=await say("Settings kothay");await m.locator("[data-info=settings]").click();await p.waitForSelector(".ipop");await p.keyboard.press("Escape");await p.waitForSelector(".ipop",{state:"detached"});
    // Agent mode: the button under the answer is the switch. On says first what goes to Google, off is at once and can be undone
    const gone=()=>p.waitForSelector(".overlay",{state:"detached"}),isOn=()=>p.evaluate(()=>!!JSON.parse(localStorage.getItem("mota-features")||"{}").agentmode);
    m=await say("Agent mode off korbo kiavbe");const sw=m.locator("[data-more='agmode:']");assert.equal((await sw.innerText()).trim(),"Turn on Agent mode");await sw.click();await p.waitForSelector("#amYes");assert.equal(await isOn(),false);await p.click("#amYes");await gone();assert.equal(await isOn(),true);
    const last=()=>p.locator(".msg.agent [data-more='agmode:']").last();assert.equal((await last().innerText()).trim(),"Turn off Agent mode");await last().click();await p.waitForSelector(".toast:has-text('Agent mode is off')");assert.equal(await isOn(),false);
    await p.click(".toast button");await p.waitForSelector(".toast:has-text('Agent mode is on')");assert.equal(await isOn(),true);
    // the switch at the top of Agent settings, and its row in Settings
    await p.click("#agConnect");await p.waitForSelector("#amSw",{state:"attached"});assert.equal(await p.isChecked("#amSw"),true);assert.equal(await p.locator("#memBtn").count(),1);await p.click("label:has(#amSw) .s");await gone();assert.equal(await isOn(),false);await p.waitForSelector(".toast:has-text('Agent mode is off')");
    await p.click("#agConnect");assert.equal(await p.isChecked("#amSw"),false);assert.equal(await p.locator("#memBtn").count(),0);await p.click("label:has(#amSw) .s");await p.waitForSelector("#amYes");await p.click(".sheet [data-close] >> nth=0");await gone();assert.equal(await isOn(),false);
    await settings(p);const row=p.locator("#view [data-more='agmode:']");assert.match(await row.innerText(),/Agent mode[^]*Off/);await row.click();await p.click("#amYes");await gone();assert.match(await row.innerText(),/Agent mode[^]*On/);
    await row.click();assert.match(await row.innerText(),/Off/);assert.equal(await isOn(),false);await tab(p,"agent");
    // another feature that's off: Choose features opens at its switch
    SCRIPT["tuition off korbo kivabe"]=blank({action:"app_help"});m=await say("tuition off korbo kivabe");await m.locator("[data-more='feat:tuition']").click();await p.waitForSelector(".sheet #ft-tuition",{state:"attached"});
    assert.ok(await p.evaluate(()=>{const r=document.querySelector(".feat:has(#ft-tuition)").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));await p.click(".sheet [data-close]");await gone();
    // one that isn't plain: the model says what kind it is, then the guide answers
    SCRIPT["graph ta bujhi na"]=blank({action:"app_help"});c=calls();m=await say("graph ta bujhi na");assert.equal(calls(),c+2);assert.match(await m.innerText(),/small i beside it/);
    // what waits for a yes still waits
    await p.fill("#agInput","spent 120 on tea today");await p.click("#agSendBtn");await p.waitForSelector(".preview #agOk");await say("Settings kothay");assert.equal(await p.locator(".preview #agOk").count(),1);await p.click("#agNo");
    // the free limit is used up: found on the phone
    gemini.mode="quota";m=await say("app lock off korbo kivabe");gemini.mode="ok";
    assert.match(await m.innerText(),/PIN or your fingerprint[^]*More → Settings → App lock/);await m.locator("[data-more='lock:']").click();await p.waitForSelector(".sheet");await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"});
    for(const w of [360,390]){await p.setViewportSize({width:w,height:780});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll(".msgacts button")].every(b=>b.getBoundingClientRect().right<=innerWidth)),w)}
    // in Bangla it's told to answer in Bangla with the names on the screens
    await p.evaluate(()=>localStorage.setItem("mota-lang","bn"));await p.reload();await p.waitForSelector("#me.in",{state:"attached"});await p.waitForSelector("#agInput:not([disabled])");
    GUIDE["সেটিংস কোথায়"]={answer:"উপরে ডানে আপনার ছবিতে চাপুন, তারপর আরও → সেটিংস।",open:"settings"};
    m=await say("সেটিংস কোথায়");assert.match(await m.innerText(),/আরও → সেটিংস।[^]*সেটিংস খুলুন[^]*কীভাবে চলে/);assert.match(JSON.stringify(gemini.guide.at(-1).systemInstruction),/Always in Bangla/);
    gemini.mode="quota";m=await say("ব্যাকআপ নিব কীভাবে");gemini.mode="ok";assert.match(await m.innerText(),/আরও → সেটিংস → ব্যাকআপ/);assert.doesNotMatch(await m.innerText(),/[a-z]{4}/);
    assert.deepEqual(p.errs,[]);
  }finally{gemini.mode="ok";await p.context().close()}
});
test("the i on a new add-on: says how it works without turning it on, and goes back in on a tap outside, Esc or Back",async()=>{
  const ctx=await browser.newContext({viewport:{width:360,height:780},hasTouch:true}),p=await ctx.newPage(),got=[];
  p.on("pageerror",e=>{throw e});p.on("request",r=>{if(/lib\/info\.js/.test(r.url()))got.push(r.url())});
  await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"ines");
  const shut=()=>p.waitForSelector(".ipop",{state:"detached"}),on=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("mota-features")||"{}"));
  await tab(p,"more");
  // one on each add-on that's off, and on the rows that are a setting by themselves; nothing loaded for it yet
  const keys=["agentmode","live","livemess","work","tuition","claims","shop"],had=await p.locator("#view [data-info]").evaluateAll(b=>b.map(x=>x.dataset.info));
  assert.deepEqual(had.filter(k=>keys.includes(k)),keys);assert.ok(had.includes("theme"));for(const k of["glow","light"])assert.ok(!had.includes(k),k+" is the admin's");assert.equal(got.length,0);
  // More: it opens, on How it works, then Manage it; a tap outside puts it back, and Tuition is still off
  const i=p.locator("#view [data-info=tuition]");assert.equal(await i.getAttribute("aria-label"),"Tuition: how it works");
  await i.tap();await p.waitForSelector(".ipop[role=dialog]");assert.equal(got.length,1);
  assert.equal(await i.getAttribute("aria-expanded"),"true");
  assert.match(await p.innerText(".icard"),/^Tuition/);assert.equal(await p.isVisible("text=Add a student"),true);assert.equal(await p.isVisible(".iman"),false);
  await p.click(".ipop [data-ip='1']");assert.equal(await p.isVisible(".iman"),true);assert.equal(await p.isVisible(".isteps"),false);
  const box=await p.locator(".icard").boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=360&&box.y+box.height<=780,JSON.stringify(box));
  await p.mouse.click(180,Math.max(2,box.y-10));await shut();
  assert.equal(await i.getAttribute("aria-expanded"),"false");assert.equal(await i.evaluate(b=>b===document.activeElement),true);
  assert.ok(!(await on()).tuition);assert.equal(await p.locator("#view [data-more='add:tuition']").count(),1);
  // search hides the i with its row
  await p.click("#moreQ");await p.fill("#mq","tuition");
  assert.deepEqual(await p.locator("#view [data-info]").evaluateAll(b=>b.filter(x=>x.offsetWidth).map(x=>x.dataset.info)),["tuition"]);
  await p.fill("#mq","");
  // in Choose features: it doesn't move the switch; Esc and Back close only the card, not the sheet under it
  await openMore(p,"feat:");await p.waitForSelector(".sheet.feats");
  for(const k of keys){
    await p.click(`.sheet [data-info=${k}]`);await p.waitForSelector(".ipop");
    assert.equal((await p.innerText("#iT")).trim(),(await p.locator(`.sheet label:has([data-feat=${k}]) .t`).innerText()).trim());
    if(k==="live"){await p.goBack();await shut()}else if(k==="work"){await p.click(".ipop [data-ix]");await shut()}else{await p.keyboard.press("Escape");await shut()}
    assert.equal(await p.locator(".sheet.feats").count(),1,k+": the sheet stays");assert.equal(await p.isChecked(`[data-feat=${k}]`),false,k);
  }
  assert.equal(got.length,1,"loaded once");
  // turned on: the i is on its own page, and still works after the page is drawn again under the card
  await p.click("label:has([data-feat=tuition])");await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"});
  await tab(p,"more");await p.click("[data-more='tab:tuition']");await p.click("#view h1+[data-info=tuition]");await p.waitForSelector(".ipop");
  await p.goBack();await shut();
  await p.waitForSelector("#view h1+[data-info=tuition]");
  await ctx.close();
});
test("every page and form has its i, beside its name, and it's about what the form is for now",async()=>{
  const ctx=await browser.newContext({viewport:{width:360,height:780}}),p=await ctx.newPage();p.errs=[];p.on("pageerror",e=>p.errs.push(e.message));
  await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"isha");
  await p.evaluate(()=>{const c=firebase.firestore().collection("users").doc(firebase.auth().currentUser.uid).collection("entries"),d=new Date(),day=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    return Promise.all(Object.entries({bk:{type:"account",kind:"bank",name:"City Bank",opening:42000},cs:{type:"account",kind:"cash",name:"Cash",opening:2000},b1:{type:"budget",name:"Food",amount:5000},g1:{type:"goal",name:"Eid",amount:15000,deposits:[]},
      m1:{type:"micro",date:day,amount:420,expr:"420",desc:"Lunch"},p1:{type:"project",name:"Tour",date:day,members:[{name:"Rafi",pct:50},{name:"Nayeem",pct:50}],items:[]}}).map(([id,x])=>c.doc(id).set(Object.assign({createdAt:5},x))))});
  const seen=async(sel="#view")=>p.locator(sel+" [data-info]").evaluateAll(b=>b.filter(x=>x.offsetWidth).map(x=>x.dataset.info)),wide=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const form=async k=>{await p.waitForSelector(`.sheet .hi [data-info=${k}]`);assert.ok(await wide(),k)},shut=async()=>{await p.click(".sheet [data-close]");await p.waitForSelector(".overlay",{state:"detached"})};
  await p.waitForSelector("#goals");const home=await seen();for(const k of ["home","scale","accounts","budget","goal"])assert.ok(home.includes(k),"Home: "+k+" in "+home);
  // the Savings goal form: the i is beside its name, the card closes and the form under it stays as it was
  await p.click("[data-goal]");await form("goal");await p.click(".sheet [data-info=goal]");await p.waitForSelector(".ipop");assert.equal((await p.innerText("#iT")).trim(),"Savings goals");
  assert.ok(!/Choose features/.test(await p.textContent(".iman")),"a page that can't be turned off doesn't say how to");
  await p.keyboard.press("Escape");await p.waitForSelector(".ipop",{state:"detached"});assert.equal(await p.locator(".sheet").count(),1);await shut();
  // a page whose name is in the top bar has its i there too, one only, and it goes with the page
  await tab(p,"loan");await p.waitForSelector("#hdi [data-info=loan]");assert.equal(await p.locator("[data-info=loan]").count(),1);
  await tab(p,"more");assert.equal(await p.locator("#hdi [data-info]").count(),0);await p.click("[data-more='acct:']");await p.waitForSelector("#hdi [data-info=accounts]");
  await p.click("#hdi [data-info=accounts]");await p.waitForSelector(".ipop");const a=await p.locator(".icard").boundingBox();
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(150);const b=await p.locator(".icard").boundingBox();assert.ok(b.width>a.width&&b.x>=0&&b.x+b.width<=390,"the card goes along when the window changes");
  await p.setViewportSize({width:360,height:780});await p.goBack();await p.waitForSelector(".ipop",{state:"detached"});
  // the kind of account is chosen in the form: its i follows
  await p.click("#fab");await form("cash");await p.click(".sheet [data-kind=bank]");await form("bank");await p.click(".sheet .hi [data-info]");await p.waitForSelector(".ipop");assert.match(await p.textContent(".iman"),/Choose features/);
  await p.keyboard.press("Escape");await p.waitForSelector(".ipop",{state:"detached"});await shut();
  await p.click("[data-tr='']");await form("transfer");await shut();
  await tab(p,"money");await p.waitForSelector("#view [data-info=expense]");await p.click("[data-mt=earning]");await p.waitForSelector("#view [data-info=earning]");
  await tab(p,"more");await p.click("[data-more='tab:project']");await p.waitForSelector("#view [data-info=project]");await p.click("[data-open=p1]");await p.waitForSelector(".pjtop [data-info=project]");
  await settings(p);await p.waitForSelector("#hdi [data-info=settings]");for(const [r,k] of [["lock:","lock"],["bk:","backup"],["feat:","features"]]){await p.click(`[data-more='${r}']`);await form(k);await shut()}
  await openMore(p,"hist:");await p.waitForSelector("#view [data-info=history]");
  assert.deepEqual(p.errs,[]);await ctx.close();
});
test("About the app: the flow chart, every feature in detail, and which one to use",async()=>{
  const ctx=await browser.newContext({viewport:{width:360,height:780}}),p=await ctx.newPage();p.errs=[];p.on("pageerror",e=>p.errs.push(e.message));
  await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"abida");
  await p.evaluate(()=>{const c=firebase.firestore().collection("users").doc(firebase.auth().currentUser.uid).collection("entries"),d=new Date(),day=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    return Promise.all(Object.entries({bk:{type:"account",kind:"bank",name:"City Bank",opening:42000},e1:{type:"earning",date:day,amount:30000,desc:"Salary",accountId:"bk"},m1:{type:"micro",date:day,amount:420,expr:"420",desc:"Lunch",accountId:"bk"}}).map(([id,x])=>c.doc(id).set(Object.assign({createdAt:5},x))))});
  await tab(p,"more");await p.click("[data-more='about:']");await p.waitForSelector("#abMap .fl .base path");const wide=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  assert.equal(await p.locator("#fab:visible").count(),0,"nothing to add here");
  // your own two totals are on it, and a tap lights up what one is connected to
  await p.waitForFunction(()=>/29,580/.test(document.querySelector("[data-n=left]").textContent)&&/71,580/.test(document.querySelector("[data-n=net]").textContent));
  const lit=()=>p.locator(".fn.on").evaluateAll(b=>b.map(x=>x.dataset.n));
  await p.click("[data-n=expense]");await p.waitForTimeout(700);const card=await p.locator(".abcard").boundingBox(),me=await p.locator("[data-n=expense]").boundingBox();
  assert.ok(card.y>100&&card.y+card.height<=780-80,"the card is on the screen, over the bar, with motion on too");assert.ok(me.y>50&&me.y+me.height<=card.y,"and what was tapped is in sight above it");
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.click("[data-n=tuition]");assert.deepEqual(await lit(),["tuition","earning"]);assert.match(await p.innerText(".abcard"),/goes up when you take a fee/);await p.click("[data-ax]");assert.equal(await p.locator(".abcard").count(),0);assert.deepEqual(await lit(),[]);
  await p.click("[data-av=net]");assert.ok((await lit()).includes("loan")&&!(await lit()).includes("budget"));await p.click("[data-av=all]");
  // at a phone's width and at a computer's, whatever is tapped: no line lies on a tile, and no name is cut
  for(const w of [360,1280]){await p.setViewportSize({width:w,height:800});await p.waitForTimeout(200);assert.ok(await wide());
    const bad=await p.evaluate(()=>{const out=[],map=document.querySelector("#abMap"),T=[...map.querySelectorAll(".fn")].map(b=>[b.dataset.n,b.offsetLeft,b.offsetTop,b.offsetLeft+b.offsetWidth,b.offsetTop+b.offsetHeight]);
      map.querySelectorAll(".fn span:not(.vh)").forEach(s=>{const b=s.closest(".fn");if(s.scrollWidth>b.clientWidth||s.offsetHeight>50)out.push("name "+s.textContent)});
      const look=(cls,on)=>map.querySelectorAll(".fl ."+cls+" path.h").forEach(l=>{const n=l.getTotalLength();for(let d=2;d<n-2;d+=5){const q=l.getPointAtLength(d);if(q.x<0||q.x>map.offsetWidth)out.push(on+": out of the map "+l.dataset.e);for(const [k,x0,y0,x1,y1] of T)if(q.x>x0+1&&q.x<x1-1&&q.y>y0+2&&q.y<y1-2){out.push(on+": "+l.dataset.e+" over "+k);d=n;break}}});
      look("base","all");for(const [k] of T){map.querySelector(`[data-n=${k}]`).click();look("sel",k)}map.querySelector(".fn.sel1").click();return[...new Set(out)]});
    assert.deepEqual(bad,[],w+"px")}
  await p.setViewportSize({width:360,height:780});
  // Read more opens it among the others; what it's connected to leads on, and back to the chart
  await p.click("[data-n=expense]");await p.click("[data-aread=expense]");await p.waitForSelector("#ab-expense .mini");assert.equal(await p.getAttribute("[data-ag=entry]","aria-pressed"),"true");assert.ok(await wide());
  assert.match(await p.innerText("#ab-expense"),/Goes to[\s\S]*Left this month: Every expense comes off what's left/);await p.click("#ab-expense [data-ahow='1']");assert.match(await p.innerText("#ab-expense"),/Micro, day to day/);await p.click("#ab-expense [data-ahow='']");
  await p.click("#ab-expense .arel [data-jump=budget]");await p.waitForSelector("#ab-budget .abd");assert.equal(await p.locator(".abd").count(),1);
  await p.fill("#abQ","fee");assert.ok(await p.locator("#ab-cashout").count());assert.equal(await p.locator("#ab-theme").count(),0);await p.fill("#abQ","zzz");assert.match(await p.innerText("#abList"),/Nothing matches/);
  await p.click("[data-ag=entry]");await p.click("[data-aopen=cashout]");await p.click("[data-amap=transfer]");await p.waitForSelector(".fn.sel1[data-n=transfer]");await p.keyboard.press("Escape");assert.equal(await p.locator(".abcard").count(),0);
  await p.click("[data-apage=which]");await p.click("[data-aw='1']");assert.match(await p.innerText("#abBody"),/Both accounts are yours/);assert.ok(await wide());
  // Back goes to More; Choose features leads to the details, not out of the app
  await p.goBack();await p.waitForSelector("#mwho");await openMore(p,"feat:");await p.click("#ftAbout");await p.waitForSelector("#abQ");
  assert.deepEqual(p.errs,[]);await ctx.close();
});
test("the i without internet says so, and works once it's back",async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  await routeGoogle(p);await p.goto(origin+"/?emulators");await signIn(p,"ivan");await tab(p,"more");
  await p.route("**/lib/info.js*",r=>r.abort());await p.click("#view [data-info=shop]");
  await p.waitForSelector(".toast:has-text('Check your internet connection')");assert.equal(await p.locator(".ipop").count(),0);
  await p.unroute("**/lib/info.js*");await p.click("#view [data-info=shop]");await p.waitForSelector(".ipop");
  await ctx.close();
});

/* the app in Bangla (lib/lang.js). The same things done in both languages have to end up as the same entries */
const ALL_ON=["cash","mfs","bank","card","savings","emi","mess","agent","live","livemess","work","tuition","claims","shop"];
async function daily(p,bn){
  const n=s=>bn?String(s).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[d]):String(s);   // a Bangla keyboard
  await p.evaluate(a=>localStorage.setItem("mota-features",JSON.stringify(Object.fromEntries(a.map(k=>[k,true])))),ALL_ON);await p.reload();await p.waitForSelector("#me.in",{state:"attached"});await tab(p,"home");
  const row=async k=>{await tab(p,"more");await p.evaluate(k=>document.querySelector(`[data-more='${k}']`).click(),k)},open=async k=>{await row(k);await p.waitForTimeout(300);if(!await p.locator("#frm").count())await p.click("#fab");await p.waitForSelector("#frm")},calm=()=>p.evaluate(()=>document.querySelectorAll(".toast,.mom").forEach(x=>x.remove())),pick=async k=>{await calm();await add(p,k);await p.waitForSelector("#frm")};
  // an account by its ready-made name, and one with a name of its own
  await open("acct:cash");await p.click("#frm [data-kind=cash]");await p.click("#frm [data-fill=f-name] >> nth=0");await p.fill("#f-now",n(5000));await save(p);
  await tab(p,"more");await open("acct:cash");await p.click("#frm [data-kind=mfs]");await p.fill("#f-name","bKash");await p.fill("#f-now",n(2000));await save(p);
  await tab(p,"home");await pick("expense");await p.click("#frm [data-ecat=Groceries]");await p.fill("#f-desc","Rui mach");await p.fill("#f-expr",n("200+50"));await p.selectOption("#f-accountId",{index:1});await save(p);
  await pick("expense");await p.click("#frm [data-twin=macro]");await p.waitForSelector("#frm [data-twin=macro][aria-pressed=true]");await p.click("#frm [data-ecat=Rent]");await p.fill("#f-amount,#f-expr",n(8000));await save(p);
  await pick("earning");await p.fill("#f-amount",n(45000));await p.fill("#f-desc","Salary");await p.fill("#f-party","Office");await save(p);
  await pick("loan");await p.fill("#f-amount",n(1000));await p.fill("#f-party","Rahim");await save(p);
  await pick("transfer");const bk=await p.evaluate(()=>[...document.querySelectorAll("#f-from option")].map(o=>[o.value,/bKash/.test(o.textContent)]).filter(o=>o[0]));
  await p.selectOption("#f-from",bk.find(o=>!o[1])[0]);await p.selectOption("#f-to",bk.find(o=>o[1])[0]);await p.fill("#f-amount",n(500));await save(p);
  await open("bud:");await p.click("[data-bcat=Food]");await p.fill("#f-amount",n(3000));await save(p);
  await tab(p,"more");await open("goal:");await p.click("#frm [data-fill=f-name] >> nth=2");await p.fill("#f-amount",n(60000));await p.fill("#d-amt",n(2500));await p.click("#d-add");await save(p);
  // a shared project with a cost of a ready-made kind, and one for a part of the people
  await row("split:");await p.waitForSelector("#f-members");await p.fill("#f-name","Sylhet");await p.fill("#f-members",`Rafi ${n(50)}, Mim ${n(30)}, Karim`);await save(p);
  await p.click(".psec [data-addcost], [data-addcost]");await p.waitForSelector("#f-cat");await p.click("#frm [data-fill=f-cat] >> nth=0");await p.fill("#f-label","Lunch");await p.fill("#f-amount",n(900));await save(p);
  // the agent, asked in Banglish both times
  await tab(p,"agent");await p.fill("#agInput","spent 120 on tea today");await p.click("#agSendBtn");await p.waitForSelector(".preview");await p.click("#agOk");await p.waitForSelector(".preview #agOk",{state:"detached"});await p.waitForTimeout(400);
  return p.evaluate(async()=>{const q=await firebase.firestore().collection("users/"+firebase.auth().currentUser.uid+"/entries").get(),l=q.docs.map(d=>({id:d.id,...d.data()})),by=Object.fromEntries(l.map(e=>[e.id,e.type+":"+(e.name||e.desc||"")]));
    const clean=(x,k)=>Array.isArray(x)?x.map(y=>clean(y)):x&&typeof x==="object"?x.toDate||x.seconds!=null?"time":Object.fromEntries(Object.keys(x).filter(k=>!/^(id|createdAt|updatedAt|createdBy|operationId)$/.test(k)).sort().map(k=>[k,clean(x[k],k)])):typeof x==="string"&&by[x]?by[x]:x;
    return l.map(e=>JSON.stringify(clean(e))).sort()});
}
test("Bangla: Settings → Language turns every page to Bangla and back; what's saved is the same as in English",async()=>{
  const still={reducedMotion:"reduce"},E=await phone("Tania",{as:"tania-en",ctx:still}),B=await phone("Tania",{as:"tania-bn",ctx:still});
  try{
    // English asks for none of it
    assert.equal(await E.evaluate(()=>!!window.MoTaLang||[...document.scripts].some(s=>/lib\/(bn|lang)/.test(s.src))),false);
    await settings(B);await B.click("[data-more='lang:']");await has(B,".langs");assert.equal(await B.getAttribute("[data-lang=en]","aria-pressed"),"true");
    await B.click("[data-lang=bn]");await B.waitForFunction(()=>window.MoTaLang&&document.querySelector("#me.in"));assert.equal(await B.evaluate(()=>document.documentElement.lang),"bn");
    await tab(B,"home");assert.deepEqual((await B.locator("#tabs button:visible").allInnerTexts()).map(x=>x.trim()).filter(Boolean),["হোম","হিসাব","ধার","এজেন্ট"]);
    await tab(B,"more");assert.equal((await B.locator("#acct").innerText()).trim(),"Sign out");
    // the same day in both, at the same time
    const [e,b]=await Promise.all([daily(E,false),daily(B,true)]);assert.equal(e.length,11,e.join("\n"));assert.deepEqual(b,e);assert.ok(!/[\u0980-\u09ff]/.test(b.join("")),"English names in what's saved");
    // no page has a line without its Bangla: only names, and words everyone knows in English
    const OK=/^(MoTa|PDF|SMS|EMI|EN|English|Excel \(CSV\)|Pathao|Steadfast|RedX|[A-Z0-9]{3} [A-Z0-9]{3}|Gemini.*)$/;
    for(const k of ["home","money","loan","agent"])await tab(B,k);
    for(const k of ["hist:","acct:cash","tab:project","tab:mess","tab:tuition","tab:claims","tab:shop","about:"]){await tab(B,"more");await B.evaluate(k=>document.querySelector(`[data-more='${k}']`).click(),k);await B.waitForTimeout(250)}
    const set=async()=>{await tab(B,"more");await B.click("[data-more='tab:settings']");await has(B,"[data-more='lang:']")};
    await set();await B.click("[data-more='feat:']");await has(B,".fgrp");
    assert.deepEqual((await B.evaluate(()=>[...MoTaLang.miss.keys()])).filter(x=>!OK.test(x)),[]);
    // the search in More knows both languages
    await B.click(".sheet [data-close]");await B.waitForSelector(".overlay",{state:"detached"});await tab(B,"more");await B.click("#moreQ");await B.fill("#mq","বাজেট");await has(B,"[data-more='bud:']:visible");await B.fill("#mq","budget");await has(B,"[data-more='bud:']:visible");await B.fill("#mq","");
    // and back: English again, with the same entries
    await set();await B.click("[data-more='lang:']");await B.click("[data-lang=en]");await B.waitForFunction(()=>!window.MoTaLang&&document.querySelector("#me.in"));
    await tab(B,"home");assert.deepEqual((await B.locator("#tabs button:visible").allInnerTexts()).map(x=>x.trim()).filter(Boolean),["Home","Money","Loan","Agent"]);
    assert.ok(!/[\u0980-\u09ff]/.test((await B.locator("#view").innerText()).replace(/৳/g,"")));
    assert.deepEqual(E.errs.concat(B.errs),[]);
  }finally{await E.context().close();await B.context().close()}
});
