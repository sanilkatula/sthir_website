import {test,before,after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createClient} from '@supabase/supabase-js';
import {createTransport} from '../frontend/discernment-lab/transport.mjs';
import {labFixture} from './lab.fixture.mjs';
import {freshRun} from '../supabase/functions/_shared/discernment-lab/model.mjs';
let f;before(async()=>{f=await labFixture();});after(async()=>{await f.close();});beforeEach(async()=>{await f.reset();});
const key='sthir-discernment-lab-auth-v1';
async function adapter(t){
 const dom=new JSDOM('',{url:'https://sthir.education/discernment-lab/'}),w=dom.window,clients=[],calls=[];let configFailures=0;
 const fetcher=async(input,options={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?String(input):input.url);calls.push({path:url.pathname,credentials:options.credentials,keepalive:options.keepalive});
  const headers=new Headers(options.headers);headers.set('Origin','https://sthir.education');const token=headers.get('Authorization')?.replace(/^Bearer /,'');
  if(url.pathname==='/config.json'){if(configFailures){configFailures--;throw new Error('Offline');}return Response.json({supabaseUrl:'https://project.supabase.co',supabaseAnonKey:'test-publishable-key'});}
  if(url.pathname.startsWith('/functions/v1/discernment-lab/'))return f.handle(new Request(url,{...options,headers}));
  if(url.pathname==='/auth/v1/user'){const {data,error}=await f.admin.auth.getUser(token);return Response.json(error?{message:'Invalid user'}:data.user,{status:error?401:200});}
  if(url.pathname==='/auth/v1/logout')return new Response(null,{status:204});
  throw new Error('Unexpected provider request: '+url.pathname);
 };
 w.AbortController=AbortController;w.fetch=fetcher;
 const factory=(url,publishable,settings)=>{const client=createClient(url,publishable,{...settings,global:{fetch:fetcher}});clients.push(client);return client;};
 const make=()=>createTransport(w,{createClient:factory});
 t.after(async()=>{for(const client of clients)await client.auth.stopAutoRefresh();w.close();});
 return {w,make,calls,failConfigOnce(){configFailures=1;}};
}
test('official Supabase SDK retains a standard sign-in in session storage and verifies the account',async t=>{
 const p=await adapter(t),request=p.make();assert.equal((await request('/journey')).user,null);
 const auth=await request('/auth/register',{method:'POST',body:{email:'reader@example.com',password:'a sufficiently long password',remember:false}});
 const snapshot=await request('/journey');assert.equal(snapshot.user.id,auth.account);assert.ok(p.w.sessionStorage.getItem(key));assert.equal(p.w.localStorage.getItem(key),null);
 const reload=p.make();assert.equal((await reload('/journey')).user.id,auth.account);
 const run=freshRun('builder');const saved=await request('/journey',{method:'PUT',body:{account:auth.account,revision:0,journey:{pre:run}}});assert.equal(saved.revision,1);
 assert.ok(p.calls.find(call=>call.path.endsWith('/journey')&&call.keepalive));
 assert.ok(p.calls.filter(call=>call.path.startsWith('/functions/')).every(call=>call.credentials==='omit'));
});
test('30-day opt-in uses persistent SDK storage and logout clears it and revokes private access',async t=>{
 const p=await adapter(t),request=p.make();const auth=await request('/auth/register',{method:'POST',body:{email:'remember@example.com',password:'a sufficiently long password',remember:true}});
 const stored=JSON.parse(p.w.localStorage.getItem(key));assert.equal(p.w.sessionStorage.getItem(key),null);assert.ok(stored.access_token);
 await request('/auth/logout',{method:'POST',body:{}});assert.equal(p.w.localStorage.getItem(key),null);assert.equal(p.w.sessionStorage.getItem(key),null);assert.equal((await request('/journey')).user,null);
 assert.equal((await f.call('/journey',{token:stored.access_token})).data.user,null);assert.ok(auth.account);
});
test('confirmation-required registration never invents a signed-in state',async t=>{
 f.requireConfirmation(true);const p=await adapter(t),request=p.make();const auth=await request('/auth/register',{method:'POST',body:{email:'confirm@example.com',password:'a sufficiently long password',remember:false}});
 assert.equal(auth.confirmationRequired,true);assert.equal((await request('/journey')).user,null);assert.equal(p.w.localStorage.getItem(key),null);assert.equal(p.w.sessionStorage.getItem(key),null);
});
test('a temporary configuration outage can be retried without refreshing the page',async t=>{
 const p=await adapter(t),request=p.make();p.failConfigOnce();await assert.rejects(request('/journey'),/Offline/);assert.equal((await request('/journey')).user,null);
 const auth=await request('/auth/register',{method:'POST',body:{email:'retry@example.com',password:'a sufficiently long password',remember:false}});assert.equal((await request('/journey')).user.id,auth.account);
});
test('blocked browser storage gives a direct-tab recovery message and never claims a retained session',async t=>{
 const p=await adapter(t),request=p.make();await request('/journey');
 p.w.Storage.prototype.setItem=()=>{throw new Error('Blocked storage');};
 await assert.rejects(request('/auth/register',{method:'POST',body:{email:'blocked@example.com',password:'a sufficiently long password',remember:false}}),/Open the Lab directly in a new tab/);
 assert.equal((await request('/journey')).user,null);
});
