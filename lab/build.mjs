import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const pack=JSON.parse(await readFile(new URL('supabase/functions/_shared/discernment-lab/content.json',root),'utf8'));
const publicPack=structuredClone(pack);delete publicPack.correctByForm;delete publicPack.example;
for(const group of ['studentCases','legacy'])for(const selected of Object.values(publicPack[group]))selected.facts=selected.facts.map(fact=>fact[0]);
await writeFile(new URL('frontend/discernment-lab/content.json',root),JSON.stringify(publicPack)+'\n');
await mkdir(new URL('frontend/discernment-lab/vendor/',root),{recursive:true});
await copyFile(new URL('node_modules/@supabase/supabase-js/dist/umd/supabase.js',root),new URL('frontend/discernment-lab/vendor/supabase.js',root));
console.log('Built public Lab content and the official Supabase client. Answer keys remain server-side.');

const config=JSON.parse(await readFile(new URL('frontend/config.json',root),'utf8'));
const origin=new URL(config.supabaseUrl).origin;
let html=await readFile(new URL('frontend/discernment-lab/index.html',root),'utf8');
html=html.replace(/  <meta http-equiv="Content-Security-Policy"[^>]*>\n/g,'');
html=html.replace('  <meta name="referrer"',`  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self' ${origin}; object-src 'none'; base-uri 'self'; form-action 'self'">\n  <meta name="referrer"`);
await writeFile(new URL('frontend/discernment-lab/index.html',root),html);
