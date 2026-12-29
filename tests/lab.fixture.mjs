import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createLabService} from '../supabase/functions/_shared/discernment-lab/service.mjs';
const origin='https://sthir.education';
export async function labFixture(){
 const db=await PGlite.create();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text);create table public.users(id uuid primary key references auth.users(id) on delete cascade,is_admin boolean not null default false);
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;grant execute on function auth.jwt(),auth.uid() to anon,authenticated,service_role;`);
 await db.exec(await readFile(new URL('../supabase/migrations/202612190001_discernment_lab.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/migrations/202612260001_lab_admin_analytics.sql',import.meta.url),'utf8'));
 let users=new Map(),tokens=new Map(),time=Date.now(),failWrites=false,confirmationRequired=false;
 const ident=value=>{if(!/^[a-z_]+$/.test(value))throw new Error('Invalid SQL identifier');return '"'+value+'"';};
 const from=table=>{
  let mode='select',columns='*',payload,filters=[],conflict,orderBy,page;
  const query={order(key){orderBy=key;return query;},range(start,end){page=[start,end];return query;},select(value='*'){columns=value;return query;},eq(key,value){filters.push([key,value]);return query;},maybeSingle(){query.single=true;return query;},upsert(value,options){mode='upsert';payload=value;conflict=options.onConflict;return query;},update(value){mode='update';payload=value;return query;},then(resolve,reject){return execute().then(resolve,reject);}};
  async function execute(){try{
   const values=[],parameter=value=>{values.push(value);return '$'+values.length;};
   const selection=columns==='*'?'*':columns.split(',').map(ident).join(',');let sql;
   if(mode==='upsert'){const keys=Object.keys(payload);sql=`insert into public.${ident(table)}(${keys.map(ident).join(',')}) values(${keys.map(key=>parameter(payload[key])).join(',')}) on conflict(${ident(conflict)}) do nothing returning *`;}
   else if(mode==='update'){sql=`update public.${ident(table)} set ${Object.entries(payload).map(([key,value])=>ident(key)+'='+parameter(value)).join(',')} `;}
   else sql=`select ${selection} from public.${ident(table)} `;
   if(mode!=='upsert'&&filters.length)sql+=' where '+filters.map(([key,value])=>ident(key)+'='+parameter(value)).join(' and ');
   if(mode==='select'&&orderBy)sql+=' order by '+ident(orderBy);
   if(mode==='select'&&page)sql+=' limit '+parameter(page[1]-page[0]+1)+' offset '+parameter(page[0]);
   if(mode==='update')sql+=' returning *';
   const result=await db.query(sql,values);return {data:query.single?result.rows[0]||null:result.rows,error:null};
  }catch(error){return {data:null,error:{code:error.code,message:error.message}};}}
  return query;
 };
 async function seed(email='reader@example.com',password='a sufficiently long password'){
  const user={id:randomUUID(),email,identities:[{provider:'email'}]};await db.query('insert into auth.users(id,email) values($1,$2)',[user.id,email]);await db.query('insert into public.users(id) values($1)',[user.id]);users.set(email,{user,password});return user;
 }
 function session(user){const id=randomUUID(),access=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:user.id,session_id:id,exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),role:'authenticated',aud:'authenticated'})).toString('base64url')+'.'+Buffer.alloc(32).toString('base64url');tokens.set(access,user);return {access_token:access,refresh_token:randomUUID(),user};}
 const admin={from,auth:{async getUser(token){return {data:{user:tokens.get(token)||null},error:tokens.has(token)?null:{message:'Invalid token'}};}},async rpc(name,args){try{
  if(failWrites&&name==='lab_save_progress')throw new Error('Outage');
  let result;if(name==='lab_take_auth_attempt')result=await db.query('select public.lab_take_auth_attempt($1,$2) as value',[args.p_email_bucket,args.p_network_bucket]);
  else result=await db.query('select public.lab_save_progress($1::uuid,$2::uuid,$3::integer,$4::jsonb,$5::boolean) as value',[args.p_account,args.p_session,args.p_revision,JSON.stringify(args.p_pre),args.p_retake]);
  return {data:result.rows[0].value,error:null};
 }catch(error){return {data:null,error:{code:error.code,message:error.message}};}}};
 const authClient=()=>({auth:{async signUp({email,password}){if(users.has(email))return {data:{},error:{code:'user_already_exists'}};const user=await seed(email,password);return {data:{user,session:confirmationRequired?null:session(user)},error:null};},async signInWithPassword({email,password}){const saved=users.get(email);if(!saved||saved.password!==password)return {data:{},error:{status:400}};return {data:{user:saved.user,session:session(saved.user)},error:null};}}});
 const handle=createLabService({admin,authClient,origins:[origin],now:()=>time});
 async function call(path,{method='GET',body,token,headers={}}={}){
  const response=await handle(new Request('https://project.supabase.co/functions/v1/discernment-lab'+path,{method,headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1',...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}));
  return {status:response.status,headers:response.headers,data:await response.json()};
 }
 async function login(email='reader@example.com',{remember=false,password='a sufficiently long password',register=true}={}){
  const response=await call('/auth/'+(register?'register':'login'),{method:'POST',body:{email,password,remember}});
  const token=response.data.session?.access_token;
  if(token)await call('/session',{method:'POST',body:{remember},token});
  return {...response,token,user:response.data.session?.user};
 }
 const transport=()=>{let token;return async(path,options={})=>{const result=await call(path,{...options,token});if(result.status>=400)throw Object.assign(new Error(result.data.error),{status:result.status});if(path.startsWith('/auth/')&&path!=='/auth/logout'&&result.data.session){token=result.data.session.access_token;await call('/session',{method:'POST',body:{remember:!!options.body.remember},token});}if(path==='/auth/logout')token=null;return result.data;};};
 return {db,admin,handle,call,login,seed,session,transport,advance(ms){time+=ms;},failWrites(value){failWrites=value;},requireConfirmation(value){confirmationRequired=value;},async reset(){await db.exec('reset role;truncate public.lab_assessment_progress,public.lab_sessions,public.lab_auth_limits,auth.users cascade');users.clear();tokens.clear();time=Date.now();failWrites=false;confirmationRequired=false;},close:()=>db.close()};
}
