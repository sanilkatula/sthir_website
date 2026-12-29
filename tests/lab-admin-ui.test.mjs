import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const html=await readFile(new URL('../frontend/admin/discernment-lab/index.html',import.meta.url),'utf8');
const script=await readFile(new URL('../frontend/admin/discernment-lab/analytics.js',import.meta.url),'utf8');
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const summary={participants:1,completedAttempts:1,inProgress:0,completionRate:100,choiceQuality:11,actionPlanning:6,dimensions:[],cases:[]};
const row={participantId:'participant',attemptId:'attempt',email:'learner@example.com',caseName:'Builder case',status:'completed',choiceQuality:11,actionPlanning:6,completedAt:'2026-12-26T00:00:00Z'};
async function setup(t,api){
 const dom=new JSDOM(html,{url:'https://sthir.education/admin/discernment-lab/',runScripts:'outside-only'}),w=dom.window;
 w.HTMLElement.prototype.scrollIntoView=function(){};let auth;
 w.SthirAdmin={escapeHtml:value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),formatDateTime:value=>value,ensureAdmin:async()=>({me:{email:'admin@example.com'}}),labApi:api,onAuthStateChange:async cb=>{auth=cb;cb({});},signOut:async()=>auth(null)};
 w.eval(script);await pause();t.after(()=>w.close());return {w,d:w.document,auth:session=>auth(session)};
}
test('admin analytics renders, filters, opens readable responses safely, and removes private data on sign-out',async t=>{
 const calls=[];const p=await setup(t,async path=>{calls.push(path);return path.startsWith('/analytics')?{summary,total:1,attempts:[row]}:{...row,brief:'A scenario',rubricVersion:'student-v1',result:{choiceQuality:11,actionPlanning:6},sections:[{title:'Reflection',answers:[{label:'Personal next step',answer:'<img src=x onerror=alert(1)>'}]}]};});
 assert.equal(p.d.getElementById('analytics-content').hidden,false);assert.match(p.d.getElementById('lab-responses').textContent,/learner@example.com/);
 p.d.getElementById('search-input').value='a&b@example.com';p.d.getElementById('status-filter').value='completed';p.d.getElementById('lab-filters').requestSubmit();await pause();assert.match(calls.at(-1),/status=completed&search=a%26b%40example.com/);
 p.d.querySelector('[data-response]').click();await pause();assert.equal(p.d.getElementById('response-detail').hidden,false);assert.equal(p.d.querySelector('#response-detail img'),null);assert.match(p.d.querySelector('#response-detail dd').textContent,/<img/);assert.equal(p.d.activeElement.id,'response-title');
 p.d.getElementById('close-response').click();assert.equal(p.d.getElementById('response-detail').hidden,true);
 p.d.getElementById('sign-out').click();await pause();assert.equal(p.d.getElementById('analytics-content').hidden,true);assert.equal(p.d.getElementById('lab-responses').textContent,'');
});
test('late responses cannot repopulate the admin page after logout, and errors do not show false zero totals',async t=>{
 let resolve;const p=await setup(t,()=>new Promise(r=>{resolve=r;}));p.auth(null);resolve({summary,total:1,attempts:[row]});await pause();assert.equal(p.d.getElementById('analytics-content').hidden,true);assert.equal(p.d.getElementById('lab-responses').textContent,'');
 p.w.SthirAdmin.labApi=async()=>{throw Object.assign(new Error('Admin access is required.'),{status:403});};p.auth({});await pause();assert.equal(p.d.getElementById('analytics-content').hidden,true);assert.match(p.d.getElementById('page-note').textContent,/admin account/);
});
