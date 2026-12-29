import {publicAnswerStream} from './stream.mjs';
import {helpInstruction} from './knowledge.mjs';
const origins=['https://sthir.education','https://www.sthir.education','http://localhost:3000','http://127.0.0.1:3000'];
export function createSiteHelpService({apiKey,model='openai/gpt-oss-120b',takeAttempt,fetchImpl=fetch}) {
  function reply(request,data,status=200){const origin=request.headers.get('origin');return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff',...(origins.includes(origin)?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'}});}
  return async function handle(request,payload) {
    if(!origins.includes(request.headers.get('origin')))return reply(request,{error:'This origin is not allowed.'},403);
    if(request.method!=='POST')return reply(request,{error:'Use POST.'},405);
    if(payload.stream!==undefined&&typeof payload.stream!=='boolean')return reply(request,{error:'Invalid streaming preference.'},400);
    const messages=payload.messages;
    if(!Array.isArray(messages)||messages.length<1||messages.length>9||messages.at(-1)?.role!=='user'||messages.some(item=>!item||!['user','assistant'].includes(item.role)||typeof item.content!=='string'||!item.content.trim()||item.content.length>1600)||messages.reduce((sum,item)=>sum+item.content.length,0)>9000)return reply(request,{error:'Please keep your question shorter and try again.'},400);
    if(!apiKey)return reply(request,{error:'AI help is unavailable. You can still book a call or contact us.'},503);
    try {
      const network=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('site-help:'+network));
      const bucket=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
      if(!await takeAttempt(bucket))return reply(request,{error:'You’ve reached the chat limit for now. Please try again in 15 minutes, or use Book a call or Contact us.'},429);
      const upstream=new AbortController();
      const response=await fetchImpl('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',signal:AbortSignal.any([request.signal,upstream.signal,AbortSignal.timeout(25000)]),headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
        body:JSON.stringify({model,stream:payload.stream===true,temperature:0.2,max_completion_tokens:1200,...(model.startsWith('openai/gpt-oss-')?{reasoning_effort:'low',include_reasoning:false}:{}),messages:[{role:'system',content:helpInstruction},...messages.map(({role,content})=>({role,content}))]})
      });
      if(!response.ok)return reply(request,{error:'AI help is busy right now. Please try again, or use Book a call or Contact us.'},503);
      if(payload.stream===true){
        if(!response.body)return reply(request,{error:'No answer came through. Please try again.'},503);
        const headers=new Headers(reply(request,{}).headers);
        headers.set('Content-Type','text/event-stream; charset=utf-8');
        headers.set('Cache-Control','no-store, no-transform');headers.set('X-Accel-Buffering','no');
        return new Response(publicAnswerStream(response.body,()=>upstream.abort()),{headers});
      }
      const data=await response.json(),content=data?.choices?.[0]?.message?.content;
      if(typeof content!=='string'||!content.trim())return reply(request,{error:'No answer came through. Please try again, or contact us.'},503);
      return reply(request,{content:content.trim().slice(0,1600)});
    } catch {return reply(request,{error:'AI help could not connect. Please try again, or use Book a call or Contact us.'},503);}
  };
}
