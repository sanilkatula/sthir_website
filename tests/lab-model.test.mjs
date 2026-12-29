import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {content,matchCase,scoreRun,plannedMinutes,validateRun,freshRun,resolveCase,downloadRun} from '../supabase/functions/_shared/discernment-lab/model.mjs';
import {matchCase as browserMatch,SaveQueue} from '../frontend/discernment-lab/domain.mjs';
const example=()=>structuredClone(content.example);

test('the public content preserves every option while excluding keys and the completed fixture',()=>{
 const expected=structuredClone(content);delete expected.correctByForm;delete expected.example;
 for(const group of ['studentCases','legacy'])for(const selected of Object.values(expected[group]))selected.facts=selected.facts.map(([text])=>text);
 const publicPack=JSON.parse(readFileSync(new URL('../frontend/discernment-lab/content.json',import.meta.url),'utf8'));
 assert.deepEqual(publicPack,expected);
});

test('all 216 starter combinations have exactly the specified assignment counts',()=>{
 const keys=['builder','creative','research','founder','helper',''],counts={builder:0,creative:0,research:0,founder:0,helper:0,exploring:0};
 for(const a of keys)for(const b of keys)for(const c of keys){const answers=[a,b,c],id=matchCase(answers);counts[id]++;assert.equal(browserMatch(answers),id);}
 assert.deepEqual(counts,{builder:16,creative:16,research:16,founder:16,helper:16,exploring:136});
 assert.equal(matchCase(['builder','','builder']),'builder');
});
test('the supplied full and partial fixtures match the exact scores and planned minutes',()=>{
 const full=scoreRun(validateRun(example()));assert.deepEqual(Object.values(full.profile).map(v=>v.score),[3,3,2,3,3,3]);assert.equal(full.choiceQuality,11);assert.equal(full.actionPlanning,6);assert.equal(full.minutes,105);
 const run=example();run.opened=['voices','memo'];run.plan.measure='team';run.plan.owner='group';
 const partial=scoreRun(validateRun(run));assert.deepEqual(Object.values(partial.profile).map(v=>v.score),[1,3,2,3,1,2]);assert.equal(partial.choiceQuality,9);assert.equal(partial.actionPlanning,3);assert.equal(partial.minutes,90);
});
test('all six cases use their own fact keys, support zero/three sources and permit an over-budget submission',()=>{
 for(const [id,selected] of Object.entries(content.studentCases)){
  const run=example();run.caseId=id;selected.facts.forEach((fact,index)=>run.framing['fact'+index]=fact[1]);
  for(const opened of [[],['records','voices','operations']]){
   run.opened=opened;const value=scoreRun(validateRun(run));assert.equal(value.profile['Problem framing'].score,3);assert.equal(value.profile['Evidence search'].score,opened.length);
   for(const dimension of Object.values(value.profile))assert.ok(dimension.score>=0&&dimension.score<=dimension.max);
  }
  run.plan.pilot='dropin';const value=scoreRun(validateRun(run));assert.equal(value.minutes,140);assert.equal(value.profile['Experiment design'].score,2);
 }
});
test('preference, confidence, changed decisions and optional text never change the rubric points',()=>{
 const base=scoreRun(example()).profile;
 for(let first=0;first<3;first++)for(let a=0;a<4;a++)for(let b=0;b<4;b++){
  const run=example();run.first.decision=String(first);run.first.confidence=String(a);run.update.confidence=String(b);run.plan.personal='My own next step';
  assert.deepEqual(scoreRun(run).profile,base);
 }
});
test('budget and structural validation respect evidence limits, stage requirements and case identity',()=>{
 assert.equal(plannedMinutes(),0);assert.equal(plannedMinutes({pilot:'slot'}),75);assert.equal(plannedMinutes({pilot:'slot',owner:'teammate',review:'feeling'}),105);
 for(const opened of [['records','records'],['records','voices','operations','memo'],['unknown']])assert.throws(()=>validateRun({...example(),opened}));
 assert.throws(()=>validateRun({...freshRun('builder'),stage:4}));assert.throws(()=>validateRun({...example(),caseId:'made-up'}));assert.throws(()=>validateRun({...example(),revision:2}));
 for(const caseId of ['constructor','__proto__','toString'])assert.throws(()=>validateRun({...example(),caseId}),error=>error.status===400);
 const run=example();run.plan.personal='  A small test  ';assert.equal(validateRun(run).personal,'A small test');run.plan.personal='x'.repeat(1501);assert.throws(()=>validateRun(run));
});
test('legacy cases resolve only through compatibility, and downloads contain only the selected run',()=>{
 for(const id of ['career','work','community','student',undefined])assert.ok(resolveCase(id));
 const run=example();const value=downloadRun(run);assert.equal(value.scoringVersion,'student-v1');assert.equal(value.simulation.pre.attemptId,run.attemptId);assert.equal(value.simulation.pre.profile['Evidence search'].max,3);
 assert.deepEqual(Object.keys(value),['scoringVersion','simulation']);assert.ok(!JSON.stringify(value).includes('password'));
});
test('serialized saves replay a dropped response before sending newer local edits',async()=>{
 let revision=0,server=null,fail=true;const calls=[];
 const queue=new SaveQueue({account:'one',revision:0,delay:100000,send:async body=>{
  calls.push(structuredClone(body));
  if(server&&JSON.stringify(server)===JSON.stringify(body.journey.pre))return {user:{id:'one'},revision};
  assert.equal(body.revision,revision);server=body.journey.pre;revision++;
  if(fail){fail=false;throw new Error('Response dropped');}return {user:{id:'one'},revision};
 }});
 const run=freshRun('builder');queue.enqueue(run);const initial=queue.flush();run.first.decision='1';queue.enqueue(run);await initial;
 assert.ok(queue.retrySnapshot);assert.equal(queue.pending.run.first.decision,'1');await queue.flush({retry:true});
 assert.equal(revision,2);assert.equal(server.first.decision,'1');assert.equal(calls[0].revision,calls[1].revision);assert.equal(queue.pending,null);assert.equal(queue.retrySnapshot,null);queue.destroy();
});
test('save conflicts pause automatic overwrites and preserve the local snapshot',async()=>{
 let calls=0;const queue=new SaveQueue({account:'one',revision:4,delay:1,send:async()=>{calls++;throw Object.assign(new Error('Conflict'),{status:409});}});
 queue.enqueue(freshRun('builder'));assert.equal(await queue.flush(),false);queue.enqueue(freshRun('creative'));await new Promise(resolve=>setTimeout(resolve,5));assert.equal(calls,1);assert.ok(queue.blocked);assert.ok(queue.pending);queue.destroy();
});
test('a response from a retired save queue cannot restore private UI state',async()=>{
 let finish,saved=0,status=0;
 const queue=new SaveQueue({account:'one',revision:0,delay:100000,send:()=>new Promise(resolve=>{finish=resolve;}),saved:()=>saved++,status:()=>status++});
 queue.enqueue(freshRun('builder'));const pending=queue.flush();queue.destroy();const before=status;finish({user:{id:'one'},revision:1});await pending;
 assert.equal(saved,0);assert.equal(status,before);assert.equal(queue.revision,1);
});
