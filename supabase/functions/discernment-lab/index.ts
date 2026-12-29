import {createClient} from 'jsr:@supabase/supabase-js@2';
import {createLabService} from '../_shared/discernment-lab/service.mjs';
const url=Deno.env.get('SUPABASE_URL')||'';
const anonymous=Deno.env.get('SUPABASE_ANON_KEY')||'';
const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const origins=(Deno.env.get('STHIR_LAB_ORIGINS')||'https://sthir.education,https://www.sthir.education,http://localhost:3000,http://127.0.0.1:3000').split(',').map(value=>value.trim()).filter(Boolean);
const authClient=()=>createClient(url,anonymous,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
Deno.serve(createLabService({admin,authClient,origins}));
