import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { parseAccount, parseLinkRequest, validateGamertag, type AccountProfile, type PreferencePatch, type LinkRequest } from '../lib/myPactAccount';

type Status = 'disabled'|'loading'|'signed-out'|'signed-in'|'error';
type State = {status:Status;profile:AccountProfile|null;authenticated:boolean;error:string;linkRequest?:LinkRequest|null;linkLoading?:boolean;linkError?:string};
type Value = State & {busy:boolean;signIn:()=>Promise<void>;signOut:()=>Promise<void>;refresh:()=>Promise<void>;save:(patch:PreferencePatch)=>Promise<boolean>;requestLink:(tag:string)=>Promise<boolean>};
const enabled=import.meta.env.VITE_PACT_AUTH==='1';
const initial:State={status:enabled?'loading':'disabled',profile:null,authenticated:false,error:''};
const Ctx=createContext<Value|null>(null);
let clientPromise:Promise<SupabaseClient>|undefined;
export function getMyPactClient() {
  if(!clientPromise)clientPromise=(async()=>{
    const origin=new URL(import.meta.env.VITE_PACT_SUPABASE_URL||'');
    const key=String(import.meta.env.VITE_PACT_PUBLISHABLE_KEY||'');
    if(origin.protocol!=='https:'||!key.startsWith('sb_publishable_')||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Auth configuration unavailable');
    const {createClient}=await import('@supabase/supabase-js');
    return createClient(origin.origin,key,{auth:{flowType:'pkce',detectSessionInUrl:true,autoRefreshToken:true,persistSession:true}});
  })();
  return clientPromise;
}
const returnUrl=()=>new URL(import.meta.env.BASE_URL+'?pact-auth=1',location.origin).href;

export function MyPactAuthProvider({children}:{children:ReactNode}) {
  const [state,setState]=useState<State>(initial);
  const [busy,setBusy]=useState(false);
  const generation=useRef(0), mounted=useRef(false), pending=useRef(false), sessionRef=useRef<Session|null>(null);
  async function resolveProfile(client:SupabaseClient,session:Session|null) {
    const ticket=++generation.current;
    sessionRef.current=session;
    if(!session){if(mounted.current)setState({status:'signed-out',profile:null,authenticated:false,error:''});return;}
    setState(old=>old.profile?.user_id===session.user.id?old:{status:'loading',profile:null,authenticated:true,error:''});
    try{
      const {data,error}=await client.rpc('my_pact_session');
      if(error)throw error;
      const profile=parseAccount(data,session.user.id);
      if(mounted.current&&ticket===generation.current)setState({status:'signed-in',profile,authenticated:true,error:'',linkLoading:!profile.linked});
      if(!profile.linked&&mounted.current&&ticket===generation.current){
        try {
          const {data,error}=await client.rpc('my_pact_link_request');
          if(error)throw error;
          const linkRequest=parseLinkRequest(data);
          if(mounted.current&&ticket===generation.current)setState(old=>({...old,linkRequest,linkLoading:false,linkError:''}));
        }catch{
          if(mounted.current&&ticket===generation.current)setState(old=>({...old,linkLoading:false,linkError:'Could not load your link request. Refresh account to retry.'}));
        }
      }
      return profile;
    }catch{
      if(mounted.current&&ticket===generation.current)setState({status:'error',profile:null,authenticated:true,error:'Could not load your account. Try refreshing.'});
    }
  }
  async function refresh() {
    if(!enabled)return;
    try {
      const client=await getMyPactClient();
      const {data,error}=await client.auth.getSession();
      if(error)throw error;
      await resolveProfile(client,data.session);
    }catch{
      if(mounted.current)setState(old=>({status:'error',profile:null,authenticated:old.authenticated,error:'Discord account service unavailable.'}));
    }
  }
  useEffect(()=>{
    if(!enabled)return;
    mounted.current=true;
    let stopped=false, unsubscribe=()=>{};
    const callback=new URL(location.href).searchParams.get('pact-auth')==='1';
    const failedCallback=callback&&new URL(location.href).searchParams.has('error');
    async function start(){
      try {
        const client=await getMyPactClient();
        if(stopped)return;
        const listener=client.auth.onAuthStateChange((_event,session)=>{
          // Exit the auth callback before invoking the RPC, which uses the client lock.
          if(!stopped)window.setTimeout(()=>{if(!stopped)void resolveProfile(client,session)},0);
        });
        unsubscribe=()=>listener.data.subscription.unsubscribe();
        if(callback){
          const {data,error}=await client.auth.getSession();
          if(stopped)return;
          let preferred='s4';
          if(error||failedCallback)setState({status:'error',profile:null,authenticated:!!data.session,error:'Discord sign-in did not complete. Please try again.'});
          else {const profile=await resolveProfile(client,data.session);preferred=profile?.preferences.default_season||'s4';}
          if(stopped)return;
          const url=new URL(location.href);
          for(const key of ['pact-auth','code','error','error_code','error_description'])url.searchParams.delete(key);
          history.replaceState(history.state,'',url.pathname+url.search);
          location.hash='#'+preferred+'-my-pact';
        }
      }catch{
        if(!stopped)setState({status:'error',profile:null,authenticated:false,error:'Discord account service unavailable.'});
      }
    }
    void start();
    const wake=()=>{if(!document.hidden&&sessionRef.current&&!pending.current)void refresh()};
    window.addEventListener('focus',wake);
    return()=>{stopped=true;mounted.current=false;generation.current++;unsubscribe();window.removeEventListener('focus',wake)};
  // A single client and subscription serve all site routes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  async function signIn(){
    if(!enabled||pending.current)return;
    pending.current=true;setBusy(true);
    try{
      const client=await getMyPactClient();
      const {error}=await client.auth.signInWithOAuth({provider:'discord',options:{redirectTo:returnUrl()}});
      if(error)throw error;
    }catch{setState(old=>({...old,error:'Discord sign-in unavailable. Please try again.'}));}
    finally{pending.current=false;setBusy(false);}
  }
  async function signOut(){
    if(pending.current)return;
    pending.current=true;setBusy(true);
    try {
      const client=await getMyPactClient();
      const {error}=await client.auth.signOut({scope:'local'});
      if(error)throw error;
      await resolveProfile(client,null);
    }catch{setState(old=>({...old,error:'Could not sign out. Please try again.'}));}
    finally{pending.current=false;setBusy(false);}
  }
  async function save(patch:PreferencePatch){
    if(pending.current||state.status!=='signed-in'||!state.profile)return false;
    pending.current=true;setBusy(true);const ticket=generation.current;const uid=state.profile.user_id;
    try{
      const client=await getMyPactClient();
      const {data,error}=await client.rpc('save_my_pact_preferences',{preferences:patch});
      if(error)throw error;
      const profile=parseAccount(data,uid);
      if(!mounted.current||ticket!==generation.current||sessionRef.current?.user.id!==uid)return false;
      setState(old=>({...old,status:'signed-in',profile,authenticated:true,error:''}));return true;
    }catch{
      if(mounted.current&&ticket===generation.current)setState(old=>({...old,error:'Preferences could not be saved. Please try again.'}));
      return false;
    }finally{pending.current=false;setBusy(false);}
  }
  async function requestLink(input:string){
    if(pending.current||state.status!=='signed-in'||!state.profile||state.profile.linked||state.linkLoading)return false;
    let tag:string;
    try{tag=validateGamertag(input)}catch{setState(old=>({...old,linkError:'Enter a valid gamertag.'}));return false;}
    pending.current=true;setBusy(true);
    const ticket=generation.current, uid=state.profile.user_id;
    try {
      const client=await getMyPactClient();
      const {data,error}=await client.rpc('request_my_pact_link',{p_gamertag:tag});
      if(error)throw error;
      const linkRequest=parseLinkRequest(data);
      if(!linkRequest)throw Error('Missing request');
      if(!mounted.current||ticket!==generation.current||sessionRef.current?.user.id!==uid)return false;
      setState(old=>({...old,linkRequest,linkLoading:false,linkError:''}));
      return true;
    }catch{
      if(mounted.current&&ticket===generation.current)setState(old=>({...old,linkError:'Could not submit your gamertag. Refresh your account and try again.'}));
      return false;
    }finally{pending.current=false;setBusy(false)}
  }
  return <Ctx.Provider value={{...state,busy,signIn,signOut,refresh,save,requestLink}}>{children}</Ctx.Provider>;
}
export function useMyPactAuth(){const ctx=useContext(Ctx);if(!ctx)throw Error('Missing My Pact session provider');return ctx}
