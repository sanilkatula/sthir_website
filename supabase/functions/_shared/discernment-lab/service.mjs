import {attemptRows,summarize,responseDetail} from './analytics.mjs';
import {validateRun,scoreRun,problem} from './model.mjs';
const empty=()=>({user:null,journey:{},attempts:[],revision:0,profiles:{}});
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
async function readBody(request,limit){
 if(Number(request.headers.get('content-length')||0)>limit)throw problem(413,'Request is too large.');
 const reader=request.body?.getReader();if(!reader)throw problem(400,'A JSON object is required.');let size=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw problem(413,'Request is too large.');}chunks.push(value);}
 let data;try{const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}data=JSON.parse(new TextDecoder().decode(bytes));}catch{throw problem(400,'A valid JSON object is required.');}
 if(!plain(data))throw problem(400,'A JSON object is required.');return data;
}
function dbError(error){if(!error)return;const match=/^PT(\d{3})$/.exec(error.code||'');throw problem(match?Number(match[1]):503,match?error.message:'Saved progress is temporarily unavailable. Please retry.');}
const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(byte=>byte.toString(16).padStart(2,'0')).join('');
export function createLabService({admin,authClient,origins=['https://sthir.education','https://www.sthir.education'],now=()=>Date.now()}){
 function json(request,data,status=200){const origin=request.headers.get('origin');return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Vary':'Origin, Authorization','X-Content-Type-Options':'nosniff',...(origins.includes(origin)?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'}});}
 async function userFrom(request,required=true){
  const token=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if(!token){if(required)throw problem(401,'Please sign in again. Your unsaved answers are still on this page.');return null;}
  const {data,error}=await admin.auth.getUser(token);
  if(error||!data?.user){if(required)throw problem(401,'Please sign in again.');return null;}
  // Decode only after Supabase has verified the access token and identified its user.
  let claims;try{const part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');claims=JSON.parse(atob(part));}catch{throw problem(401,'Please sign in again.');}
  if(claims.sub!==data.user.id||!/^[a-f0-9-]{36}$/i.test(claims.session_id||''))throw problem(401,'Please sign in again.');
  return {user:data.user,sessionId:claims.session_id};
 }
 async function activeSession(identity){const {data,error}=await admin.from('lab_sessions').select('session_id,account_id,expires_at,revoked_at').eq('session_id',identity.sessionId).eq('account_id',identity.user.id).maybeSingle();dbError(error);if(!data||data.revoked_at||Date.parse(data.expires_at)<=now())throw problem(401,'Your Lab session ended. Please sign in again.');return data;}
 function snapshot(identity,row,session){const journey=row?.journey||{},attempts=row?.attempts||[],runs=[...attempts,...(journey.pre?.completed?[journey.pre]:[])];return {user:{id:identity.user.id,email:identity.user.email},journey,attempts,revision:row?.revision||0,sessionExpiresAt:Date.parse(session.expires_at),profiles:Object.fromEntries(runs.map(run=>[run.attemptId,scoreRun(run)]))};}
 return async function handle(request){
  try{
   const origin=request.headers.get('origin');
   if(request.method==='OPTIONS'){if(!origins.includes(origin))return json(request,{error:'This origin is not allowed.'},403);return json(request,{ok:true});}
   if(!['GET','POST','PUT'].includes(request.method))throw problem(405,'Method not allowed.');
   if(request.method!=='GET'){
    if(!origins.includes(origin))throw problem(403,'This origin is not allowed.');
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw problem(415,'Use application/json.');
   }
   const path=new URL(request.url).pathname.replace(/^.*\/discernment-lab(?=\/|$)/,'').replace(/\/$/,'')||'/';
   if(path.startsWith('/admin/')){
    const identity=await userFrom(request);
    const {data:profile,error:profileError}=await admin.from('users').select('is_admin').eq('id',identity.user.id).maybeSingle();dbError(profileError);
    if(profile?.is_admin!==true)throw problem(403,'Admin access is required.');
    if(request.method!=='GET')throw problem(405,'Method not allowed.');
    if(path==='/admin/analytics'){
     const query=new URL(request.url).searchParams,status=query.get('status')||'all',search=(query.get('search')||'').trim().toLowerCase(),offset=Number(query.get('offset')||0);
     if(!['all','completed','in-progress'].includes(status)||search.length>254||!Number.isSafeInteger(offset)||offset<0)throw problem(400,'Invalid analytics filters.');
     const rows=[];
     for(let start=0;;start+=250){
      const {data,error}=await admin.from('lab_admin_progress').select('participant_id,email,journey,attempts,updated_at').order('participant_id').range(start,start+249);dbError(error);
      rows.push(...data);if(data.length<250)break;
     }
     const attempts=attemptRows(rows),filtered=attempts.filter(row=>(status==='all'||row.status===status)&&(!search||[row.email,row.caseName,row.participantId].join(' ').toLowerCase().includes(search)));
     return json(request,{summary:summarize(attempts),total:filtered.length,offset,limit:50,attempts:filtered.slice(offset,offset+50).map(({result,...row})=>({...row,choiceQuality:result?.choiceQuality??null,actionPlanning:result?.actionPlanning??null}))});
    }
    const match=/^\/admin\/responses\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/i.exec(path);
    if(match){
     const {data,error}=await admin.from('lab_admin_progress').select('participant_id,email,journey,attempts,updated_at').eq('participant_id',match[1]).maybeSingle();dbError(error);
     const run=[data?.journey?.pre,...(data?.attempts||[])].find(run=>run?.attemptId===match[2]);
     if(!run)throw problem(404,'Response not found.');
     return json(request,{participantId:data.participant_id,email:data.email,updatedAt:data.updated_at,...responseDetail(run)});
    }
    throw problem(404,'Not found.');
   }
   if(request.method==='POST'&&['/auth/login','/auth/register'].includes(path)){
    const value=await readBody(request,2048),register=path.endsWith('/register');
    if(typeof value.email!=='string'||typeof value.password!=='string'||value.remember!==undefined&&typeof value.remember!=='boolean')throw problem(400,'Enter an email and password.');
    const email=value.email.trim().toLowerCase(),password=value.password;
    const network=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
    const {data:allowed,error:rateError}=await admin.rpc('lab_take_auth_attempt',{p_email_bucket:'email:'+await fingerprint(email),p_network_bucket:'network:'+await fingerprint(network)});dbError(rateError);
    if(!allowed)throw problem(429,'Too many attempts. Please try again in 15 minutes.');
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw problem(register?400:401,register?'Enter a valid email address, up to 254 characters.':'Email or password is incorrect.');
    if([...password].length<(register?15:1)||[...password].length>128)throw problem(register?400:401,register?'Use a password of 15–128 characters.':'Email or password is incorrect.');
    const auth=authClient();const result=register?await auth.auth.signUp({email,password,options:{emailRedirectTo:origin+'/discernment-lab/'}}):await auth.auth.signInWithPassword({email,password});
    if(result.error){if(register&&result.error.code==='user_already_exists')throw problem(409,'An account with this email already exists. Please sign in.');if(result.error.status===429)throw problem(429,'Too many attempts. Please try again later.');throw problem(register?400:401,register?'We couldn’t create the account. Please try signing in, or contact Sthir.':'Email or password is incorrect.');}
    if(register&&result.data.user?.identities?.length===0)throw problem(409,'An account with this email already exists. Please sign in.');
    return json(request,{ok:true,account:result.data.user.id,session:result.data.session,confirmationRequired:!result.data.session});
   }
   if(request.method==='GET'&&path==='/journey'){
    const identity=await userFrom(request,false);if(!identity)return json(request,empty());
    let session;try{session=await activeSession(identity);}catch(error){if(error.status===401)return json(request,empty());throw error;}
    const {data,error}=await admin.from('lab_assessment_progress').select('journey,attempts,revision').eq('participant_id',identity.user.id).maybeSingle();dbError(error);return json(request,snapshot(identity,data,session));
   }
   if(request.method==='POST'&&path==='/session'){
    const identity=await userFrom(request),value=await readBody(request,2048);if(typeof value.remember!=='boolean')throw problem(400,'Invalid session preference.');
    const expires=new Date(now()+(value.remember?30*24*60*60*1000:12*60*60*1000)).toISOString();
    const {error}=await admin.from('lab_sessions').upsert({session_id:identity.sessionId,account_id:identity.user.id,expires_at:expires},{onConflict:'session_id',ignoreDuplicates:true});dbError(error);
    const session=await activeSession(identity);return json(request,{ok:true,sessionExpiresAt:Date.parse(session.expires_at)});
   }
   if(request.method==='POST'&&path==='/auth/logout'){
    const identity=await userFrom(request,false);await readBody(request,2048);
    if(identity){const {error}=await admin.from('lab_sessions').update({revoked_at:new Date(now()).toISOString()}).eq('session_id',identity.sessionId).eq('account_id',identity.user.id);dbError(error);}
    return json(request,{ok:true});
   }
   if(request.method==='PUT'&&path==='/journey'){
    const identity=await userFrom(request),session=await activeSession(identity),value=await readBody(request,32768);
    if(plain(value.journey)&&('post' in value.journey||'follow' in value.journey))throw problem(403,'This survey is closed.');
    if(value.account!==identity.user.id)throw problem(403,'This progress belongs to a different account.');
    if(!Number.isSafeInteger(value.revision)||value.revision<0||!plain(value.journey)||Object.keys(value.journey).some(key=>key!=='pre')||!value.journey.pre||value.retake!==undefined&&typeof value.retake!=='boolean')throw problem(400,'Invalid journey request.');
    const run=validateRun(value.journey.pre);
    const {data,error}=await admin.rpc('lab_save_progress',{p_account:identity.user.id,p_session:identity.sessionId,p_revision:value.revision,p_pre:run,p_retake:!!value.retake});dbError(error);
    return json(request,snapshot(identity,data,session));
   }
   throw problem(404,'Not found.');
  }catch(error){return json(request,{error:error.status?error.message:'The assessment service is temporarily unavailable. Please retry.'},error.status||503);}
 };
}
