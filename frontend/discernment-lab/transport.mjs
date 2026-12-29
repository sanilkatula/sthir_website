// Supabase Auth owns password handling and refresh-token rotation. Lab data is
// accessed through the private assessment function, never via public writes.
export function createTransport(window,{createClient}={}) {
  const storageKey='sthir-discernment-lab-auth-v1',preferenceKey='sthir-discernment-lab-remember';
  let ready,client,base,key,remember=false,claimedToken=null;
  const store=name=>{try{return window[name];}catch{return null;}};
  const storage={
    getItem(name){try{return store('localStorage')?.getItem(name)||store('sessionStorage')?.getItem(name)||null;}catch{return null;}},
    setItem(name,value){const target=store(remember?'localStorage':'sessionStorage');if(!target)throw new Error('Your browser prevented sign-in storage. Open the Lab directly in a new tab and try again.');target.setItem(name,value);store(remember?'sessionStorage':'localStorage')?.removeItem(name);},
    removeItem(name){store('localStorage')?.removeItem(name);store('sessionStorage')?.removeItem(name);}
  };
  async function initialise(){if(!ready)ready=(async()=>{
    const response=await window.fetch(new URL('../config.json',window.location.href),{cache:'no-store'});
    const config=await response.json();if(!response.ok||!config.supabaseUrl||!config.supabaseAnonKey)throw new Error('Sign-in is temporarily unavailable. Please try again later.');
    base=config.supabaseUrl.replace(/\/+$/,'')+'/functions/v1/discernment-lab';key=config.supabaseAnonKey;
    try{remember=!!store('localStorage')?.getItem(storageKey)||store('localStorage')?.getItem(preferenceKey)==='true';}catch{remember=false;}
    const factory=createClient||window.supabase?.createClient;
    if(!factory)throw new Error('Sign-in could not load. Please refresh the page.');
    client=factory(config.supabaseUrl,key,{auth:{storageKey,storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    await client.auth.initialize();
    client.auth.onAuthStateChange?.(()=>{window.setTimeout(()=>window.dispatchEvent(new window.Event('sthir-lab-auth-change')),0);});
  })().catch(error=>{ready=null;throw error;});return ready;}
  async function raw(path,{method='GET',body,keepalive=false}={},token){
    const controller=new window.AbortController(),timer=window.setTimeout(()=>controller.abort(),20000);
    try{
      const response=await window.fetch(base+path,{method,cache:'no-store',credentials:'omit',signal:controller.signal,keepalive:keepalive||method==='PUT',headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw Object.assign(new Error(response.status===404||!data?'Saved progress is temporarily unavailable. Please try again later.':data.error||'Please try again.'),{status:response.status===404?503:response.status});
      return data;
    }finally{window.clearTimeout(timer);}
  }
  async function token(){const {data,error}=await client.auth.getSession();if(error)throw Object.assign(new Error('Please sign in again.'),{status:401});return data.session?.access_token||null;}
  async function claim(access){if(access&&access!==claimedToken){await raw('/session',{method:'POST',body:{remember}},access);claimedToken=access;}}
  const signedOut=()=>({user:null,journey:{},attempts:[],revision:0,profiles:{}});
  return async function request(path,settings={}){
    await initialise();
    if(['/auth/login','/auth/register'].includes(path)){
      const response=await raw(path,settings);remember=!!settings.body.remember;try{store('localStorage')?.setItem(preferenceKey,String(remember));}catch{}if(response.confirmationRequired)return response;
      const target=store(remember?'localStorage':'sessionStorage');
      if(!target)throw new Error('Your browser prevented sign-in storage. Open the Lab directly in a new tab and try again.');
      const probe=storageKey+'-check';try{target.setItem(probe,'1');target.removeItem(probe);}catch{throw new Error('Your browser prevented sign-in storage. Open the Lab directly in a new tab and try again.');}
      const {error}=await client.auth.setSession(response.session);if(error)throw new Error('Your sign-in session could not be retained. Please try again in a direct tab.');
      claimedToken=null;await claim(await token());return {ok:true,account:response.account};
    }
    let access;try{access=await token();}catch(error){if(path!=='/auth/logout')throw error;access=null;}
    if(path==='/auth/logout'){
      await raw(path,settings,access);
      await client.auth.signOut({scope:'local'});storage.removeItem(storageKey);claimedToken=null;return {ok:true};
    }
    if(!access){if(path==='/journey'&&(!settings.method||settings.method==='GET'))return signedOut();throw Object.assign(new Error('Please sign in again. Your unsaved answers are still on this page.'),{status:401});}
    try{await claim(access);}catch(error){if(error.status===401&&path==='/journey'&&(!settings.method||settings.method==='GET'))return signedOut();throw error;}
    return raw(path,settings,access);
  };
}
