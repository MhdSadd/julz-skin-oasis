import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../server/api.mjs'
import {defaultStore} from '../lib/store.mjs'
import {storageFor} from '../server/storage.mjs'
import {hash,readBackup,staticFiles} from '../scripts/backup.mjs'
import {move} from '../scripts/restore.mjs'
import {validate} from '../server/validate.mjs'
const uid=crypto.randomUUID()
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_test',JULZ_OWNER_ID:uid,JULZ_WRITES_ENABLED:'true'}
const auth={getUser:async token=>({data:{user:{id:token==='other'?crypto.randomUUID():uid,email_confirmed_at:token==='unverified'?null:'2026-12-01',is_anonymous:token==='anonymous'}},error:token==='expired'?{}:null})}
const store=()=>({provider:'Supabase',read:async()=>({content:structuredClone(defaultStore),revision:1}),reviews:async()=>[]})
const host='https://test.example'
const call=(path,{token,storage=store(),runtime=env,headers={},method='GET',payload}={})=>serve(new Request(host+path,{
  method,headers:{origin:host,'Content-Type':'application/json','x-julz-edit':'1','x-julz-review':'1',...(token?{authorization:'Bearer '+token}:{}),...headers},body:payload&&JSON.stringify(payload)
}),runtime,{storage,auth})
test('public config contains only the project URL and publishable key',async()=>{
  const result=await call('/api/auth-config')
  assert.deepEqual(await result.json(),{url:env.SUPABASE_URL,key:env.SUPABASE_PUBLISHABLE_KEY})
  assert.equal((await call('/api/auth-config',{runtime:{...env,SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_SECRET_KEY}})).status,503)
  assert.equal((await call('/api/admin',{runtime:{},token:'owner'})).status,503)
})
test('only the confirmed Supabase owner can read or change store data',async()=>{
  for(const token of [null,'expired','other','unverified','anonymous']){
    for(const path of ['/api/admin','/api/admin/reviews','/api/upload']){
      const r=await call(path,{token,method:path==='/api/upload'?'POST':'GET',headers:{'oai-authenticated-user-id':'unused'}})
      assert.equal(r.status,403)
    }
  }
  const r=await call('/api/admin/',{token:'owner'})
  assert.equal(r.status,200)
  assert.equal((await r.json()).provider,'Supabase')
  assert.match(r.headers.get('cache-control'),/no-store/)
})
test('unpublished products stay private, even with a session',async()=>{
  const storage=store(),entry=await storage.read()
  entry.content.products[0].published=false
  storage.read=async()=>entry
  assert.equal((await (await call('/api/store',{storage,token:'owner'})).json()).content.products.length,1)
  assert.equal((await (await call('/api/admin',{storage,token:'owner'})).json()).content.products.length,2)
})
test('admin writes check origin, revision, read-only mode and Vercel preview mode',async()=>{
  const storage=store()
  let wrote
  storage.write=async(row,rev)=>{wrote=[row.revision,rev]}
  const options={token:'owner',method:'PUT',storage,payload:{revision:1,content:defaultStore}}
  assert.equal((await call('/api/admin',{...options,headers:{origin:'https://elsewhere.example'}})).status,403)
  for(const runtime of [{...env,JULZ_WRITES_ENABLED:'false'},{...env,VERCEL_ENV:'preview'}]){
    assert.equal((await call('/api/admin',{...options,runtime})).status,503)
    assert.equal((await call('/api/reviews',{method:'POST',runtime})).status,503)
  }
  assert.equal(wrote,undefined)
  assert.equal((await call('/api/admin',options)).status,200)
  assert.deepEqual(wrote,[2,1])
})
test('no self-publication, consent enforced and moderation needs owner access',async()=>{
  const storage=store()
  let saved
  storage.submitReview=async row=>{saved=row}
  const payload={author:'Test',rating:4,comment:'Example',status:'published',consent:true}
  const post={storage,method:'POST',payload}
  assert.equal((await call('/api/reviews',{...post,payload:{...payload,consent:false}})).status,400)
  assert.equal((await call('/api/reviews',post)).status,202)
  assert.ok(!('status' in saved))
  storage.reviews=async()=>[{...saved,status:'pending'}]
  assert.deepEqual((await (await call('/api/reviews',{storage})).json()).reviews,[])
  assert.equal((await call('/api/admin/reviews',{method:'PATCH',token:'other'})).status,403)
  storage.reviews=async()=>[{...saved,status:'published'}]
  const visible=await (await call('/api/reviews',{storage})).json()
  assert.deepEqual(visible.reviews,[{id:saved.id,author:'Test',rating:4,comment:'Example'}])
  storage.read=async()=>({content:{shop:{showReviews:false}}})
  assert.deepEqual((await (await call('/api/reviews',{storage})).json()).reviews,[])
})
test('media upload tickets and final validation need the right type and size',async()=>{
  const bytes=await readFile(new URL('../public/images/film.webp',import.meta.url))
  const storage=storageFor({storage:{from:()=>({createSignedUploadUrl:async()=>({data:{token:'signed'}}),download:async()=>({data:new Blob([bytes])})})}})
  const start={action:'start',type:'image/webp',size:bytes.length}
  const info=await storage.upload(start)
  assert.match(info.name,/\.webp$/)
  await storage.upload({...start,action:'finish',name:info.name})
  await assert.rejects(()=>storage.upload({...start,action:'finish',name:info.name,size:44}))
  await assert.rejects(()=>storage.upload({...start,size:5242881}))
  await assert.rejects(()=>storage.upload({...start,type:'image/svg+xml'}))
  await assert.rejects(()=>storage.upload({...start,type:'video/mp4',size:15728641}))
  await assert.rejects(()=>storage.link('../secret'))
})
test('the storefront has no dashboard links and the owner page uses password sign-in',async()=>{
  const page=await readFile(new URL('../components/Store.jsx',import.meta.url),'utf8')
  const login=await readFile(new URL('../components/OwnerAccess.jsx',import.meta.url),'utf8')
  assert.doesNotMatch(page,/\/admin|owner dashboard/i)
  assert.match(login,/signInWithPassword/)
  assert.match(login,/resetPasswordForEmail/)
  assert.doesNotMatch(login,/signin-with-chatgpt/i)
})
test('new categories, services and links survive validation',()=>{
  const c=structuredClone(defaultStore)
  const id='cat-'+crypto.randomUUID()
  c.categories.push({id,name:'New category'})
  c.products[0].category=id
  c.services.push({...c.services[0],id:'srv-'+crypto.randomUUID(),title:'New service',film:''})
  c.banners[0].target='service:'+c.services.at(-1).id
  assert.deepEqual(validate(c),c)
  c.services.at(-1).visible=false
  assert.throws(()=>validate(c))
})
test('the offline reader checks every packaged asset, closing record, checksum and media references',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'julz-check-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const file=join(dir,'transfer.ndjson')
  const now=new Date().toISOString()
  const initial={type:'store',format:'julz-1',record:{revision:1,content:structuredClone(defaultStore),updated_at:now},paused_at:now}
  async function fixture(){
    const line=JSON.stringify(initial)+'\n'
    const record=JSON.stringify({type:'end',files:0,reviews:0,checksum:hash(hash(line))})
    await writeFile(file,line+record+'\n')
    return line
  }
  const line=await fixture()
  assert.equal((await readBackup(file)).staticCount,Object.keys(await staticFiles()).length)
  await writeFile(file,line)
  await assert.rejects(()=>readBackup(file))
  initial.record.content.products[0].image='/media/'+crypto.randomUUID()+'.webp'
  await fixture()
  await assert.rejects(()=>readBackup(file),/missing/)
})
test('the importer refuses a different destination without overwriting data',async()=>{
  const db={storage:{from:()=>({list:async()=>({data:[{id:'other',name:'unrelated'}]})})}}
  await assert.rejects(()=>move('apply','',{files:[]},{db,counts:{julz_store:1}}),/outside this backup/)
})
