// Sends the sample Bangla, Banglish and English messages to Claude and checks what it understood. This uses real API credit:
// a few cents a run on the lowest-cost model, more on the larger ones.
// Usage: ANTHROPIC_API_KEY=... npm run eval -- [model] [effort]
import Anthropic from "@anthropic-ai/sdk";
import sample from "../agent-service/eval.js";
import prompt from "../agent/prompt.js";
import{readIntent}from"./handler.js";

const model=process.argv[2]||prompt.CLAUDE_MODELS[0][0],effort=process.argv[3]||"medium",today=new Date().toISOString().slice(0,10);
const client=new Anthropic(),use={input_tokens:0,cache_creation_input_tokens:0,cache_read_input_tokens:0,output_tokens:0};
const create=client.beta.messages.create.bind(client.beta.messages);
client.beta.messages.create=async p=>{const r=await create(p);for(const k in use)use[k]+=r.usage[k]||0;return r};
let pass=0,time=0;
async function one([msg,want]){
  const t=Date.now();let bad;
  try{bad=sample.wrong(want,await readIntent(client,{today,messages:[{role:"user",content:msg}]},model,effort))}catch(e){bad=[e.message]}
  const s=(Date.now()-t)/1000;time+=s;if(!bad.length)pass++;
  console.log((bad.length?"FAIL ":"ok   ")+s.toFixed(1)+"s  "+msg+(bad.length?"\n       "+bad.join("; "):""));
}
console.log("Model "+model+", effort "+effort+"\n");
const todo=sample.CASES.slice();
await one(todo.shift()); // the first one fills the cache for the rest
await Promise.all([...Array(5)].map(async()=>{while(todo.length)await one(todo.shift())}));
console.log("\n"+pass+"/"+sample.CASES.length+" passed, "+(time/sample.CASES.length).toFixed(1)+"s each on average\n"+JSON.stringify(use));
process.exitCode=pass===sample.CASES.length?0:1;
