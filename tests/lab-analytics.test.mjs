import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {labFixture} from './lab.fixture.mjs';
import {content,freshRun} from '../supabase/functions/_shared/discernment-lab/model.mjs';
let f;before(async()=>{f=await labFixture();});after(async()=>{await f?.close();});beforeEach(async()=>{await f.reset();});
const save=(session,run,revision=0,retake=false)=>f.call('/journey',{method:'PUT',token:session.token,body:{account:session.user.id,revision,journey:{pre:run},retake}});
async function admin(){const user=await f.seed('admin@example.com');await f.db.query('update public.users set is_admin=true where id=$1',[user.id]);return f.session(user).access_token;}
test('analytics requires verified Auth and server-side admin role; direct browser reads stay denied',async()=>{
 const student=await f.login();student.user.user_metadata={is_admin:true};
 for(const path of ['/admin/analytics','/admin/responses/'+student.user.id+'/'+crypto.randomUUID()]){
  assert.equal((await f.call(path)).status,401);assert.equal((await f.call(path,{token:'invalid'})).status,401);assert.equal((await f.call(path,{token:student.token})).status,403);
 }
 for(const role of ['anon','authenticated']){await f.db.exec('set role '+role);await assert.rejects(f.db.query('select * from public.lab_admin_progress'));await f.db.exec('reset role');}
 const token=await admin();const response=await f.call('/admin/analytics',{token});assert.equal(response.status,200);assert.equal(response.data.summary.participants,0);assert.equal(response.data.summary.choiceQuality,null);assert.match(response.headers.get('cache-control'),/private, no-store/);
 await f.db.query('update public.users set is_admin=false');assert.equal((await f.call('/admin/analytics',{token})).status,403);
});
test('analytics counts archived and current attempts once, filters without changing totals, and decodes private responses',async()=>{
 const a=await f.login('a@example.com'),b=await f.login('b@example.com'),token=await admin();
 const done=structuredClone(content.example);done.personal='<script>alert(1)</script>';done.plan.personal=done.personal;
 assert.equal((await save(a,done)).status,200);const next=freshRun('creative');assert.equal((await save(a,next,1,true)).status,200);assert.equal((await save(b,freshRun('helper'))).status,200);
 const result=await f.call('/admin/analytics',{token});assert.equal(result.status,200);
 assert.deepEqual([result.data.summary.participants,result.data.summary.completedParticipants,result.data.summary.completedAttempts,result.data.summary.inProgress,result.data.summary.completionRate],[2,1,1,2,50]);
 assert.equal(result.data.summary.choiceQuality,11);assert.equal(result.data.summary.actionPlanning,6);assert.equal(result.data.total,3);
 assert.ok(!JSON.stringify(result.data).includes('<script>'));assert.ok(!JSON.stringify(result.data).includes('access_token'));
 const filtered=await f.call('/admin/analytics?status=completed&search=a%40example.com',{token});assert.equal(filtered.data.total,1);assert.deepEqual(filtered.data.summary,result.data.summary);
 const detail=await f.call('/admin/responses/'+a.user.id+'/'+done.attemptId,{token});assert.equal(detail.status,200);assert.equal(detail.data.sections.length,5);assert.equal(detail.data.sections[4].answers.at(-1).answer,done.personal);assert.equal(detail.data.sections[0].answers[0].answer,content.studentCases[done.caseId].choices[done.first.decision]);
 assert.equal((await f.call('/admin/responses/'+b.user.id+'/'+done.attemptId,{token})).status,404);
 assert.equal((await f.call('/admin/analytics?offset=-1',{token})).status,400);assert.equal((await f.call('/admin/analytics?status=invalid',{token})).status,400);
 assert.equal((await f.call('/admin/analytics',{method:'PUT',token,body:{}})).status,405);
});
test('analytics scans past database page boundaries and returns only 50 attempt summaries per page',async()=>{
 const token=await admin(),run=freshRun('builder');
 await f.db.exec(`insert into auth.users(id,email) select gen_random_uuid(),'participant-'||n||'@example.com' from generate_series(1,251) n`);
 await f.db.query("insert into public.lab_assessment_progress(participant_id,journey) select id,jsonb_build_object('pre',$1::jsonb || jsonb_build_object('attemptId',gen_random_uuid())) from auth.users where email like 'participant-%'",[JSON.stringify(run)]);
 const first=await f.call('/admin/analytics',{token}),last=await f.call('/admin/analytics?offset=250',{token});
 assert.equal(first.status,200);assert.equal(first.data.summary.participants,251);assert.equal(first.data.attempts.length,50);assert.equal(last.data.attempts.length,1);assert.equal(last.data.total,251);
});
