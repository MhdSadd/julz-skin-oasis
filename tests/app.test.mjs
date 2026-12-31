import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {serve} from '../server/api.mjs'
import {defaultStore,withDefaults,searchProducts,calPath,pageSlice} from '../lib/store.mjs'
import {storageFor} from '../server/storage.mjs'
import {hash,readBackup,staticFiles} from '../scripts/backup.mjs'
import {move} from '../scripts/restore.mjs'
import {validate} from '../server/validate.mjs'
const uid=crypto.randomUUID()
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_test',JULZ_OWNER_ID:uid,JULZ_WRITES_ENABLED:'true'}
const auth={getUser:async token=>({data:{user:{id:token==='other'?crypto.randomUUID():uid,email_confirmed_at:token==='unverified'?null:'2026-12-01',is_anonymous:token==='anonymous'}},error:token==='expired'?{}:null})}
const store=()=>({provider:'Supabase',read:async()=>({content:structuredClone(defaultStore),revision:1}),reviews:async()=>[],tidy:async()=>{}})
const day=24*60*60*1000
function bucketDouble(objects,{bytes=new Uint8Array(64),saved=structuredClone(defaultStore)}={}){
  const removed=[]
  const media={
    createSignedUploadUrl:async()=>({data:{token:'signed'}}),
    createSignedUrl:async()=>({data:{signedUrl:'https://example.supabase.co/signed'}}),
    info:async name=>objects.has(name)?{data:{size:objects.get(name).size,contentType:objects.get(name).type}}:{error:{status:404}},
    list:async(_,{offset})=>({data:offset?[]:[...objects].map(([name,o])=>({id:name,name,created_at:o.created_at}))}),
    remove:async names=>{for(const n of names){removed.push(n);objects.delete(n)}return {data:names.map(name=>({name}))}}
  }
  const db={storage:{from:()=>media},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{revision:1,content:saved}})})})})}
  const request=async()=>new Response(bytes)
  return {db,removed,request}
}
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
  const payload={author:'Test',rating:4,comment:'Example',status:'hidden',consent:true}
  const post={storage,method:'POST',payload}
  assert.equal((await call('/api/reviews',{...post,payload:{...payload,consent:false}})).status,400)
  assert.equal((await call('/api/reviews',post)).status,202)
  assert.equal(saved.status,'published','reviews publish on submission by default')
  storage.reviews=async()=>[{...saved,status:'pending'}]
  assert.deepEqual((await (await call('/api/reviews',{storage})).json()).reviews,[])
  assert.equal((await call('/api/admin/reviews',{method:'PATCH',token:'other'})).status,403)
  storage.reviews=async()=>[{...saved,status:'published'}]
  const visible=await (await call('/api/reviews',{storage})).json()
  assert.deepEqual(visible.reviews,[{id:saved.id,author:'Test',rating:4,comment:'Example'}])
  storage.read=async()=>({content:{shop:{showReviews:false}}})
  assert.deepEqual((await (await call('/api/reviews',{storage})).json()).reviews,[])
  storage.read=async()=>({content:{shop:{autoPublishReviews:false}}})
  assert.equal((await call('/api/reviews',post)).status,202)
  assert.equal(saved.status,'pending','turning auto-publish off holds new reviews for approval')
})
test('media upload tickets and final validation need the right type and size',async()=>{
  const bytes=await readFile(new URL('../public/images/film.webp',import.meta.url))
  const objects=new Map()
  const {db,removed,request}=bucketDouble(objects,{bytes})
  const storage=storageFor(db,{request})
  const start={action:'start',type:'image/webp',size:bytes.length}
  const info=await storage.upload(start)
  assert.match(info.name,/\.webp$/)
  objects.set(info.name,{size:bytes.length,type:'image/webp'})
  assert.deepEqual(await storage.upload({...start,action:'finish',name:info.name}),{image:'/media/'+info.name})
  await assert.rejects(()=>storage.upload({...start,action:'finish',name:info.name,size:44}))
  assert.deepEqual(removed,[info.name],'a rejected upload is deleted from the bucket')
  const fake=crypto.randomUUID()+'.mp4'
  objects.set(fake,{size:bytes.length,type:'video/mp4'})
  await assert.rejects(()=>storage.upload({action:'finish',type:'video/mp4',size:bytes.length,name:fake}),/does not match/)
  assert.ok(!objects.has(fake),'a file whose contents do not match its type is deleted')
  await assert.rejects(()=>storage.upload({...start,size:5242881}))
  await assert.rejects(()=>storage.upload({...start,type:'image/svg+xml'}))
  await assert.rejects(()=>storage.upload({...start,type:'video/mp4',size:15728641}))
  await assert.rejects(()=>storage.link('../secret'))
})
test('replaced, deleted and abandoned media are removed from the bucket, and saved media is kept',async()=>{
  const name=()=>crypto.randomUUID()+'.webp'
  const [kept,replaced,deleted,fresh,abandoned]=[name(),name(),name(),name(),name()]
  const now=Date.parse('2026-12-23T12:00:00Z'),old=new Date(now-2*day).toISOString()
  const objects=new Map([kept,replaced,deleted,abandoned].map(n=>[n,{created_at:old}]))
  objects.set(fresh,{created_at:new Date(now-60000).toISOString()})
  const before=structuredClone(defaultStore)
  before.products[0].image='/media/'+replaced
  before.products[1].image='/media/'+kept
  before.services[0].film='/media/'+deleted.replace('.webp','.mp4')
  before.banners[0].image='/media/'+deleted
  const after=structuredClone(before)
  after.products[0].image='/media/'+name()
  after.banners[0].image='/images/skin.webp'
  after.services[0].film=''
  const {db,removed}=bucketDouble(objects)
  const result=await storageFor(db,{now:()=>now}).tidy(before,after)
  assert.deepEqual(result,{replaced:3,abandoned:1})
  assert.deepEqual(new Set(removed),new Set([replaced,deleted,deleted.replace('.webp','.mp4'),abandoned]))
  assert.ok(objects.has(kept)&&objects.has(fresh),'saved media and recent unsaved uploads stay')
})
test('an unsaved upload can be discarded, but media the saved store uses cannot',async()=>{
  const used=crypto.randomUUID()+'.webp',unsaved=crypto.randomUUID()+'.webp'
  const saved=structuredClone(defaultStore)
  saved.shop.image='/media/'+used
  const objects=new Map([[used,{}],[unsaved,{}]])
  const {db}=bucketDouble(objects,{saved})
  const storage=storageFor(db)
  assert.deepEqual(await storage.upload({action:'discard',name:used}),{kept:true})
  assert.deepEqual(await storage.upload({action:'discard',name:unsaved}),{removed:true})
  assert.deepEqual([...objects.keys()],[used])
  await assert.rejects(()=>storage.upload({action:'discard',name:'../julz_store'}))
})
test('saving cleans up media after the write, and a cleanup failure does not fail the save',async()=>{
  const storage=store()
  const calls=[]
  storage.write=async()=>{calls.push('write')}
  storage.tidy=async(before,after)=>{calls.push('tidy');assert.ok(before.products&&after.products);throw Error('bucket offline')}
  const options={token:'owner',method:'PUT',storage,payload:{revision:1,content:defaultStore}}
  const warn=console.warn;console.warn=()=>{}
  try{assert.equal((await call('/api/admin',options)).status,200)}finally{console.warn=warn}
  assert.deepEqual(calls,['write','tidy'])
  calls.length=0
  assert.equal((await call('/api/admin',{...options,payload:{revision:0,content:defaultStore}})).status,409)
  assert.deepEqual(calls,[],'a stale revision neither writes nor deletes anything')
})
test('a product can be listed in several categories, and older single-category records still load',()=>{
  const c=structuredClone(defaultStore)
  c.products[0].categories=['wholesale','men']
  assert.deepEqual(validate(c).products[0].categories,['wholesale','men'])
  for(const bad of [[],['wholesale','wholesale'],['missing'],'wholesale',[42]]){
    c.products[0].categories=bad
    assert.throws(()=>validate(c),undefined,JSON.stringify(bad))
  }
  const legacy=structuredClone(defaultStore)
  for(const p of legacy.products){p.category=p.categories[0];delete p.categories}
  assert.deepEqual(validate(legacy),legacy,'backups in the old format validate unchanged')
  const loaded=withDefaults(legacy).products
  assert.deepEqual(loaded.map(p=>p.categories),[['wholesale'],['men']])
  assert.ok(loaded.every(p=>!('category' in p)))
  assert.deepEqual(searchProducts(withDefaults(c).products.slice(1),'for men',defaultStore.categories).map(p=>p.id),['sadoer'])
})
test('a banner can have its own play button video',()=>{
  const c=structuredClone(defaultStore)
  assert.deepEqual(validate(c),c,'banners saved before this field still validate unchanged')
  const film='/media/'+crypto.randomUUID()+'.mp4'
  c.banners[0].film=film
  assert.equal(validate(c).banners[0].film,film)
  c.banners[0].film=''
  assert.ok(!('film' in validate(c).banners[0]),'removing the video leaves no empty field behind')
  for(const bad of ['/media/'+crypto.randomUUID()+'.webp','https://elsewhere.example/a.mp4',42]){
    c.banners[0].film=bad
    assert.throws(()=>validate(c),/MP4/)
  }
})
test('the shop can add an optional Cal.com consultation link',()=>{
  const c=structuredClone(defaultStore)
  assert.ok(!('booking' in validate(c).shop),'shops saved before this field still validate unchanged')
  for(const [url,path] of [['https://cal.com/julz/consultation','julz/consultation'],['https://www.cal.com/julz/','julz'],['https://cal.com/team/julz/skin-check','team/julz/skin-check']]){
    c.shop.booking=' '+url+' '
    assert.equal(validate(c).shop.booking,url)
    assert.equal(calPath(url),path)
  }
  c.shop.booking=''
  assert.ok(!('booking' in validate(c).shop),'clearing the link leaves no empty field behind')
  for(const bad of ['http://cal.com/julz','https://cal.com/','https://calendly.com/julz/30min','https://cal.com.evil.example/julz','https://user:pw@cal.com/julz','https://cal.com/julz?x=1','https://cal.com/a/b/c/d','javascript:alert(1)',42,'https://cal.com/'+'a'.repeat(250)]){
    c.shop.booking=bad
    assert.throws(()=>validate(c),/booking link/,String(bad))
  }
})
test('auto-publish stays optional so older shop backups still validate',()=>{
  const c=structuredClone(defaultStore)
  assert.equal(validate(c).shop.autoPublishReviews,true)
  delete c.shop.autoPublishReviews
  assert.ok(!('autoPublishReviews' in validate(c).shop),'shops saved before this setting still validate unchanged')
  assert.equal(withDefaults(c).shop.autoPublishReviews,true)
  c.shop.autoPublishReviews=false
  assert.equal(validate(c).shop.autoPublishReviews,false)
  c.shop.autoPublishReviews='yes'
  assert.throws(()=>validate(c),/autoPublishReviews/)
})
test('the admin product list pages in groups of 25',()=>{
  const items=Array.from({length:60},(_,i)=>i)
  assert.deepEqual(pageSlice(items,0).rows,items.slice(0,25))
  assert.deepEqual(pageSlice(items,1),{rows:items.slice(25,50),page:1,pages:3,start:26,end:50})
  assert.equal(pageSlice(items,9).page,2,'a page past the end stays on the last page')
  assert.equal(pageSlice(items.slice(0,10),0).pages,1)
})
test('uploaded media can be cached by the browser, and shop data stays uncached',async()=>{
  const storage=store()
  storage.link=async()=>'https://example.supabase.co/signed'
  const media=await call('/media/'+crypto.randomUUID()+'.webp',{storage})
  assert.equal(media.status,307)
  assert.match(media.headers.get('cache-control'),/private, max-age=1800/)
  assert.match((await call('/api/store',{storage})).headers.get('cache-control'),/no-store/)
})
test('a review request link opens the storefront review section',async()=>{
  const page=await readFile(new URL('../app/review/page.js',import.meta.url),'utf8')
  const store=await readFile(new URL('../components/Store.jsx',import.meta.url),'utf8')
  const desk=await readFile(new URL('../components/Reviews.jsx',import.meta.url),'utf8')
  assert.match(page,/<Store\/>/)
  assert.match(store,/\/reviews\?/)
  assert.match(desk,/location\.origin\+'\/review\/'/)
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
  c.products[0].categories=[id]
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
