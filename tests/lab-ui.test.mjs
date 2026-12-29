import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {labFixture} from './lab.fixture.mjs';
import {mount} from '../frontend/discernment-lab/app.mjs';
import {content as privateContent} from '../supabase/functions/_shared/discernment-lab/model.mjs';
import edgeFixture from './edge-api.fixture.cjs';
const html=await readFile(new URL('../frontend/discernment-lab/index.html',import.meta.url),'utf8');
const content=JSON.parse(await readFile(new URL('../frontend/discernment-lab/content.json',import.meta.url),'utf8'));
let f;before(async()=>{f=await labFixture();});after(async()=>{await f?.close();});beforeEach(async()=>{await f.reset();});
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
async function until(check){for(let i=0;i<400;i++){if(check())return;await pause();}assert.fail('UI did not reach the expected state');}
async function setup(t,options={}){
 const dom=new JSDOM(html,{url:'https://sthir.education/discernment-lab/#assessment',pretendToBeVisual:true});const w=dom.window;
 w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const downloads=[],controller=await mount(w,{content,request:options.request||f.transport(),saveDelay:100000,download:result=>downloads.push(result)});
 t.after(()=>{controller.destroy();w.close();});return {w,d:w.document,controller,downloads};
}
function select(p,name,value){const input=p.d.querySelector(`input[name="${name}"][value="${value}"]`);assert.ok(input,name+'='+value);input.click();}
async function starters(p,indices=[1,0,1]){p.d.querySelector('[data-action="start-questions"]')?.click();for(const index of indices)p.d.querySelector(`[data-option="${index}"]`).click();await pause();}
async function register(p){p.d.querySelector('[data-action="begin"]').click();p.d.getElementById('choose-register').click();p.d.getElementById('auth-email').value='learner@example.com';p.d.getElementById('auth-password').value='a sufficiently long password';p.d.getElementById('auth-form').requestSubmit();await until(()=>p.controller.state.run&&!p.controller.state.starting&&p.d.getElementById('stage-form'));}
function submitStage(p){p.d.getElementById('stage-form').requestSubmit();}
async function finish(p,{sources=true}={}){
 const selected=privateContent.studentCases[p.controller.state.run.caseId];
 select(p,'first.decision','0');select(p,'first.confidence','1');submitStage(p);
 if(sources)for(const id of ['records','voices','operations'])p.d.querySelector(`[data-source="${id}"]`).click();
 submitStage(p);
 selected.facts.forEach((fact,index)=>select(p,'framing.fact'+index,fact[1]));select(p,'framing.middle','0');select(p,'framing.end','0');submitStage(p);
 select(p,'update.decision','2');select(p,'update.reason','1');select(p,'update.recheck','0');select(p,'update.confidence','2');submitStage(p);
 for(const [key,value]of Object.entries({pilot:'slot',measure:'target',threshold:'quantified',owner:'personal',when:'tomorrow',review:'capacity'}))select(p,'plan.'+key,value);
 const personal=p.d.getElementById('personal');personal.value='  I will test one next step.  ';personal.dispatchEvent(new p.w.Event('input',{bubbles:true}));submitStage(p);
 await until(()=>p.controller.state.route==='results');
}

test('public entry advances three questions, keeps the match through auth, and starts an empty immutable case',async t=>{
 const p=await setup(t);assert.equal(p.d.querySelector('h1').textContent,'Discernment Lab');assert.match(p.d.querySelector('[data-lab-heading]').textContent,/How it works/);assert.equal(p.d.querySelector('[data-option]'),null);assert.doesNotMatch(p.d.getElementById('lab-main').textContent,/Question 1 of 3|festival|See what you’ll practise/);assert.equal(p.d.querySelector('#navbar [data-results-link]'),null);assert.match(p.d.body.textContent,/8–10 minutes/);
 assert.equal(p.d.querySelectorAll('.lab-start-guide li').length,3);assert.match(p.d.querySelector('.lab-start-guide').textContent,/Create a free account or sign in/);
 const begin=p.d.querySelector('[data-action="start-questions"]');assert.match(begin.textContent,/Begin/);assert.equal(begin.closest('.lab-start-guide'),null);begin.click();assert.match(p.d.querySelector('[data-lab-heading]').textContent,/festival/);assert.equal(p.d.querySelectorAll('[data-option]').length,6);assert.equal(p.d.querySelector('.lab-start-guide'),null);assert.equal(p.d.activeElement,p.d.querySelector('[data-lab-heading]'));assert.equal(p.controller.state.starterIndex,0);assert.deepEqual(p.controller.state.starterAnswers,[]);
 p.d.querySelector('[data-option="1"]').click();assert.equal(p.d.querySelector('.lab-start-guide'),null);p.d.querySelector('[data-action="starter-back"]').click();assert.equal(p.controller.state.starterIndex,0);
 await starters(p);assert.equal(p.controller.state.pendingCase,'builder');assert.match(p.d.querySelector('[data-action="begin"]').textContent,/Create account/);p.d.querySelector('[data-action="begin"]').click();assert.equal(p.d.getElementById('choose-register').getAttribute('aria-pressed'),'true');p.d.getElementById('close-auth').click();assert.equal(p.controller.state.pendingCase,'builder');
 p.d.getElementById('account-button').click();assert.equal(p.d.getElementById('choose-login').getAttribute('aria-pressed'),'true');p.d.getElementById('close-auth').click();
 await register(p);assert.equal(p.controller.state.run.caseId,'builder');assert.equal(p.controller.state.run.stage,1);assert.deepEqual(p.controller.state.run.opened,[]);assert.deepEqual(p.controller.state.run.first,{});
 const saved=(await f.db.query('select journey from public.lab_assessment_progress')).rows[0].journey;assert.equal(saved.pre.caseId,'builder');assert.ok(!JSON.stringify(saved).includes('starterAnswers'));
});
test('source credits, notes, live pilot budget, completion and selected-attempt downloads work together',async t=>{
 const p=await setup(t);await starters(p);await register(p);
 select(p,'first.decision','0');select(p,'first.confidence','1');submitStage(p);assert.equal(p.controller.state.run.stage,2);
 for(const id of ['records','voices','operations'])p.d.querySelector(`[data-source="${id}"]`).click();
 assert.equal(p.d.querySelectorAll('[data-source]:disabled').length,2);assert.match(p.d.getElementById('credits').textContent,/0 research/);
 p.d.querySelector('[data-source="records"]').click();p.d.querySelector('[data-source="records"]').click();assert.equal(p.controller.state.run.opened.length,3);assert.equal(p.d.getElementById('note-records').hidden,false);
 submitStage(p);assert.match(p.d.querySelector('.opened-notes').textContent,/Practice results/);
 for(const [name,value]of Object.entries({'framing.fact0':'observed','framing.fact1':'assumed','framing.fact2':'observed','framing.middle':'0','framing.end':'0'}))select(p,name,value);submitStage(p);
 for(const [key,value]of Object.entries({decision:'2',reason:'1',recheck:'0',confidence:'2'}))select(p,'update.'+key,value);submitStage(p);
 select(p,'plan.pilot','dropin');select(p,'plan.owner','personal');select(p,'plan.review','capacity');assert.match(p.d.getElementById('budget').textContent,/140.*20 minutes over/);
 submitStage(p);assert.equal(p.controller.state.run.completed,undefined,'all six final answers are required');
 for(const [key,value]of Object.entries({pilot:'slot',measure:'target',threshold:'quantified',owner:'personal',when:'tomorrow',review:'capacity'}))select(p,'plan.'+key,value);
 assert.match(p.d.getElementById('budget').textContent,/105.*15 minutes remaining/);submitStage(p);await until(()=>p.controller.state.route==='results');
 assert.equal(p.d.querySelectorAll('.dimension').length,6);assert.match(p.d.querySelector('.totals').textContent,/11.*11.*6.*6/);assert.equal(p.d.querySelectorAll('.result-observations li').length,5);
 assert.equal(p.d.querySelector('#navbar [data-results-link]'),null);
 assert.equal(p.d.querySelector('.totals').children.length,2);assert.equal(p.d.querySelector('.totals .dimension'),null);
 p.d.querySelector('[data-action="download"]').click();assert.equal(p.downloads[0].simulation.pre.caseName,'The robot that misses a turn');assert.ok(!JSON.stringify(p.downloads[0]).includes('learner@example.com'));assert.ok(!JSON.stringify(p.downloads[0]).includes('access_token'));
});
test('aborted retakes make no archive; completed retakes preserve history and download the selected older attempt',async t=>{
 const p=await setup(t);await starters(p);await register(p);await finish(p);const old=p.controller.state.run.attemptId;
 p.w.location.hash='retake';await until(()=>p.controller.state.route==='retake');p.w.location.hash='assessment';await until(()=>p.controller.state.route==='assessment');
 assert.equal((await f.db.query('select attempts from public.lab_assessment_progress')).rows[0].attempts.length,0);
 p.w.location.hash='retake';await until(()=>p.controller.state.route==='retake');await starters(p,[0,3,3]);assert.equal(p.controller.state.pendingCase,'creative');p.d.querySelector('[data-action="begin"]').click();await until(()=>!p.controller.state.starting&&p.controller.state.run.caseId==='creative'&&p.d.getElementById('stage-form'));
 assert.equal(p.controller.state.attempts.length,1);assert.equal(p.d.querySelector('#navbar [data-results-link]'),null);
 await finish(p,{sources:false});const current=p.controller.state.run.attemptId;assert.notEqual(current,old);
 const selectBox=p.d.getElementById('result-selection');assert.equal(selectBox.options.length,2);selectBox.value=old;selectBox.dispatchEvent(new p.w.Event('change',{bubbles:true}));p.d.querySelector('[data-action="download"]').click();
 const json=JSON.stringify(p.downloads.at(-1));assert.equal(p.downloads.at(-1).simulation.pre.attemptId,old);assert.ok(!json.includes(current));
});
test('unknown/closed hashes fall back to Home and the six disposition mappings stay public',async t=>{
 const p=await setup(t);for(const hash of ['post','follow','results','retake','unknown']){p.w.location.hash=hash;await pause();assert.equal(p.w.location.hash,'#assessment');}
 p.w.location.hash='dispositions';await until(()=>p.controller.state.route==='dispositions');assert.equal(p.d.querySelectorAll('.rubric-grid article').length,6);assert.match(p.d.body.textContent,/Own with commitment/);
});
test('blocked session persistence keeps the dialog and pending match, with a direct-tab recovery link',async t=>{
 const request=async path=>path.startsWith('/auth/')?{ok:true,account:'account'}:{user:null,journey:{},attempts:[],profiles:{},revision:0};
 const p=await setup(t,{request});await starters(p);p.d.querySelector('[data-action="begin"]').click();p.d.getElementById('auth-email').value='reader@example.com';p.d.getElementById('auth-password').value='a sufficiently long password';p.d.getElementById('auth-form').requestSubmit();
 await until(()=>!p.d.getElementById('direct-portal').hidden);assert.equal(p.d.getElementById('auth-dialog').open,true);assert.equal(p.controller.state.pendingCase,'builder');assert.equal(p.controller.state.user,null);
});
test('legacy import is offered only to an empty signed-in account and requires confirmation',async t=>{
 const login=await f.login();const request=f.transport();
 // Authenticate this transport without creating a progress row.
 await request('/auth/login',{method:'POST',body:{email:'reader@example.com',password:'a sufficiently long password'}});
 const p=await setup(t,{request});const old=structuredClone(privateContent.example);old.caseId='student';old.completed=undefined;old.stage=1;old.first={};old.framing={};old.update={};old.plan={};old.personal='';
 p.w.localStorage.setItem('sthir-discernment-lab-simulation-v1',JSON.stringify({pre:old}));p.controller.render();assert.ok(p.d.querySelector('[data-action="import"]'));
 p.w.confirm=()=>false;p.d.querySelector('[data-action="import"]').click();await pause();assert.equal(p.controller.state.run,null);
 p.w.confirm=()=>true;p.d.querySelector('[data-action="import"]').click();await until(()=>p.controller.state.run&&!p.controller.state.starting&&p.d.getElementById('stage-form'));assert.equal(p.controller.state.run.caseId,'student');assert.ok(p.w.localStorage.getItem('sthir-discernment-lab-simulation-v1'));assert.ok(!p.d.querySelector('[data-action="import"]'));
});

test('save outages preserve answers, and explicit logout confirms before discarding unsaved work',async t=>{
 const p=await setup(t);await starters(p);await register(p);select(p,'first.decision','1');f.failWrites(true);
 await p.controller.flush();assert.equal(p.controller.state.saveStatus,'error');assert.equal(p.controller.state.run.first.decision,'1');
 p.w.confirm=()=>false;p.d.getElementById('account-button').click();await pause();await pause();assert.ok(p.controller.state.user);
 p.w.confirm=()=>true;p.d.getElementById('account-button').click();await until(()=>!p.controller.state.user);assert.equal(p.d.querySelector('#navbar [data-results-link]'),null);assert.equal(p.controller.state.run,null);
});
test('expired sessions hide private data and restore the same account’s unsaved answers after sign-in',async t=>{
 const p=await setup(t);await starters(p);await register(p);const attempt=p.controller.state.run.attemptId;f.advance(12*60*60*1000+1);
 select(p,'first.decision','1');await p.controller.flush();assert.equal(p.controller.state.user,null);assert.ok(p.controller.state.expiredDraft);assert.equal(p.controller.state.run,null);
 p.d.getElementById('account-button').click();p.d.getElementById('choose-login').click();p.d.getElementById('auth-email').value='learner@example.com';p.d.getElementById('auth-password').value='a sufficiently long password';p.d.getElementById('auth-form').requestSubmit();
 await until(()=>p.controller.state.user&&p.d.getElementById('stage-form'));assert.equal(p.controller.state.run.attemptId,attempt);assert.equal(p.controller.state.run.first.decision,'1');
});
test('two-tab conflicts preserve local input and reload only after confirmation',async t=>{
 const a=await setup(t);await starters(a);await register(a);
 const other=f.transport();await other('/auth/login',{method:'POST',body:{email:'learner@example.com',password:'a sufficiently long password'}});const b=await setup(t,{request:other});b.w.location.hash='pre';await until(()=>b.d.getElementById('stage-form'));
 select(a,'first.decision','0');await a.controller.flush();select(b,'first.decision','1');await b.controller.flush();assert.equal(b.controller.state.saveStatus,'conflict');assert.equal(b.controller.state.run.first.decision,'1');
 b.w.confirm=()=>false;b.d.getElementById('reload-progress').click();await pause();assert.equal(b.controller.state.run.first.decision,'1');
 b.w.confirm=()=>true;b.d.getElementById('reload-progress').click();await until(()=>b.controller.state.run.first.decision==='0');assert.equal(b.controller.saver.blocked,false);
});

test('the minimal Lab header keeps dispositions and account access, with focus below the header',async t=>{
 const p=await setup(t);
 assert.equal(p.d.querySelectorAll('h1').length,1);assert.ok(p.d.querySelector('footer.site-footer-home .site-footer-form'));
 assert.deepEqual([...p.d.querySelectorAll('#navbar .reference-nav-links a')].map(a=>a.textContent),['Dispositions']);
 assert.equal(p.d.querySelector('.lab-tools'),null);assert.equal(p.d.querySelector('#navbar #account-button').textContent,'Sign in');
 assert.equal(p.d.getElementById('site-nav-toggle'),null);assert.equal(p.d.getElementById('mobile-nav'),null);
 p.d.querySelector('[data-action="start-questions"]').click();p.d.querySelector('[data-option="1"]').click();assert.equal(p.d.activeElement,p.d.querySelector('[data-lab-heading]'));
 const header=p.d.getElementById('navbar'),heading=p.d.querySelector('[data-lab-heading]');
 header.getBoundingClientRect=()=>({height:64});heading.getBoundingClientRect=()=>({top:400});
 let scroll;p.w.scrollTo=options=>{scroll=options;};p.d.getElementById('skip-to-lab').click();assert.equal(scroll.top,312);assert.equal(p.w.location.hash,'#assessment');
 p.w.innerWidth=375;p.w.dispatchEvent(new p.w.Event('resize'));
 assert.equal(p.d.body.style.getPropertyValue('--lab-header-height'),'64px');
 p.d.querySelector('#navbar [data-nav="dispositions"]').click();await until(()=>p.controller.state.route==='dispositions');
 assert.equal(p.d.querySelector('#navbar [data-nav="dispositions"]').getAttribute('aria-current'),'page');
 p.d.querySelector('.lab-back-link').click();await until(()=>p.controller.state.route==='assessment');assert.equal(p.controller.state.starterIndex,1);
});

test('the Lab footer uses the existing interest handler and keeps the student exercise independent',async t=>{
 const dom=new JSDOM(html,{url:'https://sthir.education/discernment-lab/',runScripts:'outside-only'}),w=dom.window,edge=edgeFixture();
 t.after(()=>w.close());
 w.SthirRuntime={async apiFetch(route,options){const response=await edge.handler(new Request('https://test.invalid/api'+route,{method:options.method,headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)}));if(!response.ok)throw new Error('Interest rejected');return response.json();}};
 w.eval(await readFile(new URL('../frontend/shared/interest-forms.js',import.meta.url),'utf8'));
 const form=w.document.querySelector('footer#contact form');form.querySelector('input').value='lab-reader@example.com';form.requestSubmit();
 await until(()=>edge.tables.interests.length===1);await pause();
 assert.equal(edge.tables.interests[0].metadata.form_location,'footer');assert.equal(edge.tables.interests[0].source_page,'discernment-lab');
 assert.match(w.document.querySelector('.site-footer-note').textContent,/stay in touch/);assert.equal(w.document.getElementById('auth-email').value,'');
});
