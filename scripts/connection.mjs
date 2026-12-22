import {existsSync} from 'node:fs'
import {settings,privateClient} from '../server/project.mjs'
import {bucket} from '../server/storage.mjs'
import {ensure} from './backup.mjs'
export function check(result,step){
  ensure(!result.error,step+' failed. Check your Supabase project, credentials and setup.sql. Reference: '+(result.error?.code||result.error?.status||'connection'))
  return result.data
}
export async function connect(){
  if(existsSync('.env.local'))process.loadEnvFile('.env.local')
  const config=settings()
  console.log('Target:',new URL(config.url).hostname)
  const db=privateClient(config)
  const result=await fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key},signal:AbortSignal.timeout(15000),redirect:'error'})
  ensure(result.ok,'Check the publishable key and project URL.')
  const auth=await result.json()
  ensure(auth.external?.email===true,'Enable the Email provider in Supabase Auth.')
  ensure(auth.disable_signup===true,'Disable new user sign-ups in Supabase Auth first.')
  const {user}=check(await db.auth.admin.getUserById(config.owner),'Confirming owner')
  ensure(user?.id===config.owner&&user.email_confirmed_at&&!user.is_anonymous,'Confirm the designated owner’s email and UID first.')
  const b=check(await db.storage.getBucket(bucket),'Checking the private bucket')
  ensure(b?.public===false&&Number(b.file_size_limit)>=15728640&&['image/jpeg','image/png','image/webp','video/mp4'].every(m=>b.allowed_mime_types?.includes(m)),'Use a private julz-media bucket with the size and types in setup.sql.')
  const counts={}
  for(const name of ['julz_store','julz_reviews']){
    const res=await db.from(name).select('id',{count:'exact',head:true})
    check(res,'Checking '+name)
    ensure(Number.isInteger(res.count),'Unable to count '+name)
    counts[name]=res.count
  }
  console.log('Owner confirmed. Email sign-in enabled. Private storage verified.')
  console.log('Store records:',counts.julz_store,'Reviews:',counts.julz_reviews)
  return {db,counts,config}
}
export function failure(e){
  console.error('STOP:',e instanceof Error?e.message:'A required step failed. Keep the original site and backup.')
  process.exitCode=1
}
