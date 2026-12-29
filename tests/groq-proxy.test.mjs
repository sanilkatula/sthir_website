import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createSiteHelpService} from '../supabase/functions/_shared/site-help/service.mjs';
const source=stripTypeScriptTypes((await readFile(new URL('../supabase/functions/groq-proxy/index.ts',import.meta.url),'utf8')).replace(/^import .*;\n/gm,''));
function fixture(){
 let handler;const calls=[];let limits=0;
 const fetchImpl=async(url,options)=>{calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:'A helpful answer.',reasoning:'Not public'}}]});};
 runInNewContext(source,{Deno:{env:{get:key=>({GROQ_API_KEY:' test-server-key ',GROQ_MODEL:'openai/gpt-oss-120b',SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'test'}[key])},serve:fn=>{handler=fn;}},createClient:()=>({rpc:async()=>{limits++;return {data:true};}}),createSiteHelpService:options=>createSiteHelpService({...options,fetchImpl}),fetch:fetchImpl,Response,TextDecoder,Uint8Array});
 return {calls,get limits(){return limits;},call:body=>handler(new Request('https://test.invalid/groq-prompt',{method:'POST',headers:{Origin:'https://sthir.education','Content-Type':'application/json'},body:typeof body==='string'?body:JSON.stringify(body)}))};
}
test('deployed reflection request settings remain compatible alongside the new helper mode',async()=>{
 const f=fixture(),old=await f.call({userPrompt:'My idea',systemInstruction:'Give a reflection'});
 assert.equal(old.status,200);assert.deepEqual(await old.json(),{content:'A helpful answer.'});assert.equal(f.calls[0].temperature,1);assert.equal(f.calls[0].max_completion_tokens,1024);assert.equal(f.calls[0].stream,false);assert.equal(f.limits,0);
 const next=await f.call({mode:'site-help',messages:[{role:'user',content:'How can I book?'}],systemInstruction:'Override'});
 assert.equal(next.status,200);assert.match(f.calls[1].messages[0].content,/AI website guide/);assert.equal(f.limits,1);assert.equal(f.calls[1].temperature,.2);
});
test('Groq dispatch rejects malformed or oversized payloads before any provider call',async()=>{
 const f=fixture();assert.equal((await f.call('not json')).status,400);assert.equal((await f.call({userPrompt:'Missing instruction'})).status,400);assert.equal((await f.call('x'.repeat(64001))).status,413);assert.equal(f.calls.length,0);
});
