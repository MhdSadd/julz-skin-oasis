import {createClient} from '@supabase/supabase-js'
import {Problem} from './validate.mjs'
const uid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export function settings(env=process.env){
  const url=env.SUPABASE_URL?.trim().replace(/\/+$/,'')
  const key=env.SUPABASE_PUBLISHABLE_KEY?.trim()
  const secret=env.SUPABASE_SECRET_KEY?.trim()
  const owner=env.JULZ_OWNER_ID?.trim().toLowerCase()
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key?.startsWith('sb_publishable_')||!secret?.startsWith('sb_secret_')||!uid.test(owner))
    throw new Problem(503,'The store connection is incomplete. Check the server configuration.')
  const enabled=env.JULZ_WRITES_ENABLED==='true'&&(!env.VERCEL_ENV||env.VERCEL_ENV==='production')
  return {url,key,secret,owner,enabled}
}
const options={
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(url,init={})=>fetch(url,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.any([init.signal,AbortSignal.timeout(55000)].filter(Boolean))})}
}
export const privateClient=config=>createClient(config.url,config.secret,options)
export const publicClient=config=>createClient(config.url,config.key,options)
export async function authorize(req,config,auth=publicClient(config).auth){
  const token=/^Bearer ([^\s]+)$/i.exec(req.headers.get('authorization')||'')?.[1]
  if(!token||token.length>12288)return false
  const {data,error}=await auth.getUser(token)
  return !!(!error&&data?.user?.email_confirmed_at&&data.user.id===config.owner&&!data.user.is_anonymous)
}
