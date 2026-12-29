import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {labFixture} from './lab.fixture.mjs';
import {content,freshRun} from '../supabase/functions/_shared/discernment-lab/model.mjs';
let f;before(async()=>{f=await labFixture();});after(async()=>{await f?.close();});beforeEach(async()=>{await f.reset();});
const requestBody=(user,run,revision=0,retake=false)=>({account:user.id,revision,journey:{pre:run},...(retake?{retake:true}:{})});

test('managed sign-in normalizes email and private journey reads are isolated by account',async()=>{
 const a=await f.login('  A@EXAMPLE.COM '),b=await f.login('b@example.com');assert.equal(a.status,200);assert.equal(a.user.email,'a@example.com');
 const run=freshRun('builder');const save=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,run)});assert.equal(save.status,200);assert.equal(save.data.revision,1);
 const own=await f.call('/journey',{token:a.token}),other=await f.call('/journey',{token:b.token});assert.equal(own.data.journey.pre.caseId,'builder');assert.deepEqual(other.data.journey,{});
 assert.equal(own.headers.get('cache-control'),'private, no-store, max-age=0');assert.ok(!JSON.stringify(own.data).includes('refresh_token'));
 assert.equal((await f.call('/journey',{method:'PUT',token:b.token,body:requestBody(a.user,run)})).status,403);
});
test('registration validates password/email bounds, handles duplicate accounts and generic failed login',async()=>{
 assert.equal((await f.login('reader@example.com',{password:'short'})).status,400);
 assert.equal((await f.login('reader@example.com',{password:'x'.repeat(129)})).status,400);
 assert.equal((await f.login('x'.repeat(250)+'@example.com')).status,400);
 assert.equal((await f.login()).status,200);assert.equal((await f.login()).status,409);
 const unknown=await f.login('unknown@example.com',{register:false}),wrong=await f.login('reader@example.com',{register:false,password:'wrong'});assert.equal(unknown.status,401);assert.equal(wrong.status,401);assert.equal(unknown.data.error,wrong.data.error);
});
test('auth attempts enforce per-email and per-network 15-minute limits',async()=>{
 for(let i=0;i<12;i++)assert.equal((await f.login('rate@example.com',{password:'x'})).status,400);
 assert.equal((await f.login('rate@example.com',{password:'x'})).status,429);
 await f.db.exec('truncate public.lab_auth_limits');
 for(let i=0;i<50;i++)assert.equal((await f.login('reader'+i+'@example.com',{password:'x'})).status,400);
 assert.equal((await f.login('another@example.com',{password:'x'})).status,429);
 await f.db.exec("update public.lab_auth_limits set expires_at=now()-interval '1 minute'");assert.equal((await f.login('another@example.com',{password:'x'})).status,400);
});
test('server sessions expire at 12 hours or 30 days and logout cannot be reversed with the same token',async()=>{
 const a=await f.login('standard@example.com'),b=await f.login('remember@example.com',{remember:true});f.advance(12*60*60*1000+1);
 assert.equal((await f.call('/journey',{token:a.token})).data.user,null);assert.equal((await f.call('/journey',{token:b.token})).data.user.id,b.user.id);
 assert.equal((await f.call('/session',{method:'POST',token:a.token,body:{remember:true}})).status,401);
 await f.call('/auth/logout',{method:'POST',token:b.token,body:{}});assert.equal((await f.call('/journey',{token:b.token})).data.user,null);assert.equal((await f.call('/session',{method:'POST',token:b.token,body:{remember:true}})).status,401);
 const c=await f.login('fresh@example.com',{remember:true});f.advance(30*24*60*60*1000+1);assert.equal((await f.call('/journey',{token:c.token})).data.user,null);
});
test('CAS revisions prevent lost updates, replay dropped responses and keep completed attempts immutable',async()=>{
 const a=await f.login(),first=freshRun('builder');const save=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,first)});assert.equal(save.data.revision,1);
 const same=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,first)});assert.equal(same.data.revision,1);
 first.first.decision='0';assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,first,0)})).status,409);
 assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,{...first,caseId:'creative'},1)})).status,403);
 const done=structuredClone(content.example);done.attemptId=first.attemptId;const finish=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,done,1)});assert.equal(finish.status,200);assert.equal(finish.data.profiles[done.attemptId].choiceQuality,11);
 done.plan.measure='team';assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,done,2)})).status,403);
});
test('retakes atomically archive once and leave earlier results available during the new attempt',async()=>{
 const a=await f.login(),done=structuredClone(content.example);let response=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,done)});assert.equal(response.data.revision,1);
 assert.equal((await f.call('/journey',{token:a.token})).data.attempts.length,0,'opening Retake makes no write');
 const next=freshRun('creative');response=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,next,1,true)});assert.equal(response.status,200);assert.equal(response.data.revision,2);assert.equal(response.data.attempts.length,1);assert.ok(response.data.profiles[done.attemptId]);
 const replay=await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,next,1,true)});assert.equal(replay.data.attempts.length,1);assert.equal(replay.data.revision,2);
 assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,freshRun('helper'),2,true)})).status,400);
});
test('closed surveys, malformed/oversized requests and untrusted origins cannot change saved progress',async()=>{
 const a=await f.login(),run=freshRun('builder');await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,run)});
 for(const key of ['post','follow']){const response=await f.call('/journey',{method:'PUT',token:a.token,body:{account:a.user.id,revision:1,journey:{pre:run,[key]:{}}}});assert.equal(response.status,403);assert.equal(response.data.error,'This survey is closed.');}
 assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:{account:a.user.id,revision:1,journey:{pre:{}}}})).status,400);
 assert.equal((await f.call('/auth/login',{method:'POST',body:{email:'a@example.com',password:'x'.repeat(2100)}})).status,413);
 assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:'x'.repeat(32769)})).status,413);
 assert.equal((await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,run,1),headers:{Origin:'https://other.example'}})).status,403);
 assert.equal((await f.call('/journey',{token:a.token})).data.revision,1);
});
test('RLS denies anonymous reads and direct writes, and exposes only the active student’s row',async()=>{
 const a=await f.login(),b=await f.login('b@example.com');await f.call('/journey',{method:'PUT',token:a.token,body:requestBody(a.user,freshRun('builder'))});await f.call('/journey',{method:'PUT',token:b.token,body:requestBody(b.user,freshRun('creative'))});
 const sessionId=JSON.parse(Buffer.from(a.token.split('.')[1],'base64url').toString()).session_id;
 await f.db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:a.user.id,session_id:sessionId})]);await f.db.exec('set role authenticated');
 const rows=await f.db.query('select participant_id from public.lab_assessment_progress');assert.deepEqual(rows.rows.map(row=>row.participant_id),[a.user.id]);
 await assert.rejects(f.db.query('delete from public.lab_assessment_progress'));await assert.rejects(f.db.query('select * from public.lab_sessions'));await assert.rejects(f.db.query('select public.lab_save_progress($1,$2,0,$3,false)',[a.user.id,sessionId,'{}']));
 await f.db.exec('reset role');await f.call('/auth/logout',{method:'POST',token:a.token,body:{}});await f.db.exec('set role authenticated');assert.equal((await f.db.query('select * from public.lab_assessment_progress')).rows.length,0);await f.db.exec('reset role');
 await f.db.exec('set role anon');await assert.rejects(f.db.query('select * from public.lab_assessment_progress'));await f.db.exec('reset role');
});
