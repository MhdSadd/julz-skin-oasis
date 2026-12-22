'use client'
import {useEffect,useState} from 'react'
import {Eye,EyeOff} from 'lucide-react'
import {Logo} from './UI'
import {defaultStore} from '../lib/store.mjs'
import {browser} from '../lib/browser.mjs'
import Admin from './Admin'

let exchange
async function initialSession(client){
  const url=new URL(location.href)
  const code=url.searchParams.get('code')
  if(code){
    exchange??=client.auth.exchangeCodeForSession(code)
    const {error}=await exchange
    history.replaceState({},'','/admin/')
    if(error)throw Error('The reset link expired. Please request a new link on this device.')
    return 'reset'
  }
  if(url.searchParams.has('error')||url.hash.includes('error=')){
    history.replaceState({},'','/admin/')
    throw Error('This link is no longer valid. Request a new reset email.')
  }
  const {data}=await client.auth.getSession()
  return data.session?'admin':'login'
}

export default function OwnerAccess(){
  const [page,view]=useState('loading'),[email,setEmail]=useState(''),[pw,write]=useState('')
  const [show,reveal]=useState(false),[busy,lock]=useState(false),[error,warn]=useState(''),[message,tell]=useState('')
  function go(next){write('');reveal(false);warn('');tell('');view(next)}
  useEffect(()=>{
    let alive=true,off
    browser().then(async client=>{
      if(!alive)return
      const state=await initialSession(client)
      if(!alive)return
      go(state)
      const {data}=client.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'&&alive)go('login')})
      off=()=>data.subscription.unsubscribe()
    }).catch(e=>{if(alive){view('login');warn(e.message)}})
    return ()=>{alive=false;off?.()}
  },[])
  async function logout(){
    try{
      const client=await browser()
      const {error}=await client.auth.signOut({scope:'local'})
      if(error)throw error
      go('login')
    }catch{
      // Always clear local credentials even if a remote session cannot be revoked.
      for(const key of Object.keys(sessionStorage))if(/^sb-.+-auth-token/.test(key))sessionStorage.removeItem(key)
      location.replace('/admin/')
    }
  }
  async function submit(e){
    e.preventDefault()
    if(busy)return
    lock(true);warn('');tell('')
    try{
      const client=await browser()
      if(page==='forgot'){
        const {error}=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:location.origin+'/admin/'})
        if(error)throw Error('The reset email could not be sent. Check the email settings or try later.')
        tell('If the address is registered, open the reset email in this browser.')
      }else if(page==='reset'){
        const {error}=await client.auth.updateUser({password:pw})
        if(error)throw Error('Choose a new password that meets the account requirements or request another link.')
        await logout()
        tell('Password updated. Sign in with your new password.')
      }else{
        const {error}=await client.auth.signInWithPassword({email:email.trim(),password:pw})
        if(error)throw Error(error.status===429?'Too many attempts. Wait a few minutes and try again.':'Sign-in failed. Check your email and password.')
        go('admin')
      }
    }catch(e){warn(e.message||'Please try again.')}finally{lock(false)}
  }
  if(page==='admin')return <Admin onLogout={logout}/>
  const reset=page==='reset',forgot=page==='forgot'
  return <main className="access-page">
    <div className="access-art" aria-hidden="true"></div>
    <div className="access-inner">
      <Logo shop={defaultStore.shop}/>
      {page==='loading'?<p role="status">Opening your dashboard…</p>:
      <form onSubmit={submit}>
        <h1>{reset?'New password':forgot?'Reset password':'Owner sign-in'}</h1>
        <p>{reset?'Choose a password of at least 12 characters.':forgot?'Enter the email you use to manage Julz.':'Sign in to manage your shop.'}</p>
        {!reset&&<label className="field"><span>Email address</span><input name="email" autoComplete="username" required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
        {!forgot&&<label className="field"><span>{reset?'New password':'Password'}</span><span className="pw-field"><input name="password" minLength={reset?12:1} autoComplete={reset?'new-password':'current-password'} required type={show?'text':'password'} value={pw} onChange={e=>write(e.target.value)}/><button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>reveal(v=>!v)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></label>}
        {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
        <button type="submit" className="btn wide" disabled={busy}>{busy?'Please wait…':forgot?'Send reset link':reset?'Update password':'Sign in'}</button>
        <button type="button" className="underline" disabled={busy} onClick={()=>reset?logout():go(forgot?'login':'forgot')}>{reset||forgot?'Back to sign-in':'Forgot password?'}</button>
      </form>}
      <a href="/" className="underline">Back to the store</a>
    </div>
  </main>
}
