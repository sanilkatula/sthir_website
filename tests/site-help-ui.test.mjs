import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import edgeFixture from './edge-api.fixture.cjs';
const script=await readFile(new URL('../frontend/shared/site-help.js',import.meta.url),'utf8');
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
async function setup(t,{fetchImpl,api}={}){
 const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://sthir.education/discernment-lab/#assessment',runScripts:'outside-only'}),w=dom.window;
 w.TextDecoder=TextDecoder;
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
 w.SthirRuntime={getSiteRootUrl:()=>w.location.origin,getRuntimeConfig:async()=>({supabaseAnonKey:'public-key'}),getGroqFunctionUrl:async()=>'https://project.supabase.co/functions/v1/groq-prompt',apiFetch:api||(async()=>({interest:{id:'saved'}}))};
 const calls=[];w.fetch=fetchImpl||(async(url,options)=>{calls.push(JSON.parse(options.body));return {ok:true,json:async()=>({content:'<img src=x onerror=alert(1)> Use Book a call.'})};});
 w.eval(script);t.after(()=>w.close());return {w,d:w.document,calls};
}
test('helper opens on demand, uses Groq, renders safely and offers real booking links',async t=>{
 const p=await setup(t);const dialog=p.d.querySelector('dialog');assert.equal(dialog.open,false);p.d.getElementById('sthir-help-launcher').click();assert.equal(dialog.open,true);
 const book=p.d.querySelector('[data-help-book]');assert.equal(book.href,'https://cal.com/sthireducation/');assert.equal(book.target,'_blank');
 p.d.getElementById('sthir-help-question').value='How can I book?';p.d.querySelector('[data-help-form]').requestSubmit();await pause();assert.equal(p.calls[0].mode,'site-help');assert.deepEqual(p.calls[0].messages,[{role:'user',content:'How can I book?'}]);assert.equal(p.d.querySelector('.sthir-help-log img'),null);assert.match(p.d.querySelector('.sthir-help-log').textContent,/<img/);
 p.d.querySelector('[data-help-clear]').click();assert.equal(p.d.querySelector('.sthir-help-log').textContent,'');p.d.querySelector('[data-help-close]').click();assert.equal(p.d.activeElement.id,'sthir-help-launcher');
});
test('contact submission reaches existing admin interests only after explicit send; chat is excluded',async t=>{
 const edge=edgeFixture();const p=await setup(t,{api:async(path,options)=>{const response=await edge.handler(new Request('https://test.invalid/api'+path,{method:options.method,headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)}));if(!response.ok)throw new Error('Rejected');return response.json();}});
 p.d.getElementById('sthir-help-launcher').click();p.d.querySelector('[data-help-contact]').click();assert.equal(edge.tables.interests.length,0);
 p.d.getElementById('sthir-help-name').value='Visitor';p.d.getElementById('sthir-help-email').value='visitor@example.com';p.d.getElementById('sthir-help-message').value='I would like to discuss an institutional programme.';p.d.querySelector('[data-help-contact-form]').requestSubmit();await pause();
 assert.equal(edge.tables.interests.length,1);assert.equal(edge.tables.interests[0].source_page,'site-help');assert.equal(edge.tables.interests[0].metadata.form_location,'site-help');assert.equal(edge.tables.interests[0].notes,'I would like to discuss an institutional programme.');assert.match(p.d.querySelector('[data-help-contact-status]').textContent,/has been sent/);
});
test('AI failures retain the question; unconfirmed contact requests never claim success',async t=>{
 const p=await setup(t,{fetchImpl:async()=>{throw new Error('Connection failed');},api:async()=>({})});p.d.getElementById('sthir-help-launcher').click();p.d.getElementById('sthir-help-question').value='Help me find my pathway';p.d.querySelector('[data-help-form]').requestSubmit();await pause();assert.equal(p.d.getElementById('sthir-help-question').value,'Help me find my pathway');assert.equal(p.d.querySelector('[data-help-form] button').disabled,false);
 p.d.querySelector('[data-help-contact]').click();p.d.getElementById('sthir-help-name').value='Visitor';p.d.getElementById('sthir-help-email').value='visitor@example.com';p.d.getElementById('sthir-help-message').value='Please contact me';p.d.querySelector('[data-help-contact-form]').requestSubmit();await pause();assert.match(p.d.querySelector('[data-help-contact-status]').textContent,/couldn’t confirm/);assert.equal(p.d.getElementById('sthir-help-message').value,'Please contact me');
});
test('closing the helper ignores a late AI response without recording it',async t=>{
 let resolve;const p=await setup(t,{fetchImpl:()=>new Promise(r=>{resolve=r;})});p.d.getElementById('sthir-help-launcher').click();p.d.getElementById('sthir-help-question').value='Hello';p.d.querySelector('[data-help-form]').requestSubmit();await pause();p.d.querySelector('[data-help-close]').click();resolve({ok:true,json:async()=>({content:'Late answer'})});await pause();assert.equal(p.d.querySelector('.sthir-help-log').textContent,'');
});

test('helper is included once on all nine public pages and stays out of admin screens',async()=>{
 const pages=['index.html','about/index.html','pathways/index.html','pathways/saturdays/index.html','pathways/see-and-be-seen/index.html','blog/index.html','blog/post.html','contact/index.html','discernment-lab/index.html'];
 for(const page of pages){const html=await readFile(new URL('../frontend/'+page,import.meta.url),'utf8');const dom=new JSDOM(html,{url:'https://sthir.education/'+page});try{
  assert.equal(dom.window.document.querySelectorAll('script[src*="shared/site-help.js"]').length,1,page);assert.equal(dom.window.document.querySelectorAll('link[href*="shared/site-help.css"]').length,1,page);
  assert.equal(new URL(dom.window.document.querySelector('script[src*="shared/site-help.js"]').src).pathname,'/shared/site-help.js',page);
 }finally{dom.window.close();}}
 const admin=await readFile(new URL('../frontend/admin/index.html',import.meta.url),'utf8');assert.ok(!admin.includes('site-help.js'));
});

test('the reply becomes visible while streaming, then enters history only after a done event',async t=>{
 let streamController;const calls=[],encoder=new TextEncoder();
 const p=await setup(t,{fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return new Response(new ReadableStream({start(controller){streamController=controller;}}),{headers:{'Content-Type':'text/event-stream'}});}});
 p.d.getElementById('sthir-help-launcher').click();p.d.getElementById('sthir-help-question').value='How do I book?';p.d.querySelector('[data-help-form]').requestSubmit();await pause();assert.equal(calls[0].stream,true);
 streamController.enqueue(encoder.encode('data: {"delta":"Use **Book"}\n\n'));await pause();assert.match(p.d.querySelector('.sthir-help-message--assistant').textContent,/Use \*\*Book/);assert.equal(p.d.querySelector('[data-help-form] button').disabled,true);
 streamController.enqueue(encoder.encode('data: {"delta":" a call**."}\n\ndata: {"done":true}\n\n'));streamController.close();await pause();assert.equal(p.d.querySelector('.sthir-help-message--assistant b').textContent,'Book a call');assert.equal(p.d.querySelector('[data-help-form] button').disabled,false);
 p.d.getElementById('sthir-help-question').value='Thanks';p.d.querySelector('[data-help-form]').requestSubmit();await pause();assert.equal(calls[1].messages[1].content,'Use **Book a call**.');p.d.querySelector('[data-help-close]').click();await pause();
});
test('interrupted streaming retains the question, labels partial text, and excludes it from follow-up context',async t=>{
 let streamController;const calls=[],encoder=new TextEncoder();const p=await setup(t,{fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return new Response(new ReadableStream({start(controller){streamController=controller;}}),{headers:{'Content-Type':'text/event-stream'}});}});
 p.d.getElementById('sthir-help-launcher').click();p.d.getElementById('sthir-help-question').value='How do I start?';p.d.querySelector('[data-help-form]').requestSubmit();await pause();
 streamController.enqueue(encoder.encode('data: {"delta":"A partial reply"}\n\n'));streamController.close();await pause();assert.match(p.d.querySelector('.sthir-help-message--assistant strong').textContent,/interrupted/);assert.equal(p.d.getElementById('sthir-help-question').value,'How do I start?');assert.equal(p.d.querySelector('[data-help-form] button').disabled,false);
 p.d.querySelector('[data-help-form]').requestSubmit();await pause();assert.equal(calls[1].messages.length,1);p.d.querySelector('[data-help-close]').click();await pause();
});
