import {createClient} from 'jsr:@supabase/supabase-js@2';
import {createSiteHelpService} from '../_shared/site-help/service.mjs';
// Uses the existing server-side Groq secret; no key is sent to the browser.
const helpService=createSiteHelpService({
  apiKey:Deno.env.get('GROQ_API_KEY')?.trim()||'',
  model:Deno.env.get('GROQ_MODEL')?.trim()||'openai/gpt-oss-120b',
  async takeAttempt(bucket: string){
    const admin=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await admin.rpc('site_help_take_attempt',{p_bucket:bucket});
    if(error)throw new Error('Rate limit unavailable');
    return data===true;
  }
});

const corsHeaderValues = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

function corsHeaders(request: Request) {
  return {
    ...corsHeaderValues,
    'Access-Control-Allow-Origin': request.headers.get('origin') || '*',
    Vary: 'Origin'
  };
}

function jsonResponse(request: Request, payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders(request)
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders(request)
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse(request, { error: 'Use POST.' }, 405);
  }

  try {
    const reader=request.body?.getReader();
    const chunks: Uint8Array[]=[];let size=0;
    if(reader)while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>64000){await reader.cancel();return jsonResponse(request,{error:'Request is too large.'},413);}chunks.push(value);}
    const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
    let payload;try{payload=JSON.parse(new TextDecoder().decode(bytes));}catch{return jsonResponse(request,{error:'Use a valid JSON object.'},400);}
    if(payload?.mode==='site-help')return helpService(request,payload);
    // Preserve the deployed reflection tools' existing request contract and settings.
    const userPrompt = typeof payload?.userPrompt === 'string' ? payload.userPrompt.trim() : '';
    const systemInstruction = typeof payload?.systemInstruction === 'string' ? payload.systemInstruction.trim() : '';
    const chosenModel = Deno.env.get('GROQ_MODEL')?.trim() || 'llama-3.1-8b-instant';
    const groqApiKey = Deno.env.get('GROQ_API_KEY')?.trim();
    if (!groqApiKey) return jsonResponse(request, {error:'Missing GROQ_API_KEY secret in Supabase Edge Functions.'}, 500);
    if (!userPrompt || !systemInstruction) return jsonResponse(request, {error:'Both userPrompt and systemInstruction are required.'}, 400);
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method:'POST',
      headers:{Authorization:`Bearer ${groqApiKey}`,'Content-Type':'application/json'},
      body:JSON.stringify({model:chosenModel,messages:[{role:'system',content:systemInstruction},{role:'user',content:userPrompt}],max_completion_tokens:1024,stream:false,temperature:1,top_p:1})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) return jsonResponse(request, {error:data?.error?.message || 'Groq request failed.'}, response.status);
    return jsonResponse(request, {content:data?.choices?.[0]?.message?.content || 'Here is a reflection prompt for you.'});
  } catch {
    return jsonResponse(request, {error:'Unable to reach Groq right now. Please try again.'}, 502);
  }
});
