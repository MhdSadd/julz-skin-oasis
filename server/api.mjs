import {submit,listReviews,moderate} from './reviews.mjs'
import {settings,authorize,privateClient} from './project.mjs'
import {storageFor} from './storage.mjs'
import {defaultStore,toStorefront,withDefaults} from '../lib/store.mjs'
import {Problem,validate} from './validate.mjs'
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
async function readBody(req,max){
  const tooBig=()=>{throw new Problem(413,max===8192?'This request is too long.':'The store record is too large.')}
  if(Number(req.headers.get('content-length'))>max)tooBig()
  if(!req.body)throw new Problem(400,'No data was received.')
  const reader=req.body.getReader(),chunks=[]
  let size=0
  for(;;){
    const {value,done}=await reader.read()
    if(done) break
    if((size+=value.length)>max){await reader.cancel();tooBig()}
    chunks.push(value)
  }
  const out=new Uint8Array(size)
  let offset=0
  for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length}
  return out
}
async function smallInput(req){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new Problem(415,'Use the form on the website.')
  const bytes=await readBody(req,8192)
  try{return JSON.parse(new TextDecoder().decode(bytes))}catch{throw new Problem(400,'Check the submitted details.')}
}
export async function serve(req,env=process.env,services={}){
  try{
    const config=settings(env)
    const path=new URL(req.url).pathname.replace(/\/$/,'')
    if(path==='/api/auth-config'&&req.method==='GET')return json({url:config.url,key:config.key})
    const protectedRoute=path.startsWith('/api/admin')||path==='/api/upload'
    const owner=protectedRoute&&await authorize(req,config,services.auth)
    if(protectedRoute&&!owner)return json({error:'Sign in with the authorised owner account.'},403)
    const store=services.storage||storageFor(privateClient(config))
    return await api(req,store,owner,config.enabled)
  }catch(e){
    return json({error:e instanceof Problem?e.message:'The store is temporarily unavailable.'},503)
  }
}
async function api(req,storage,owner,enabled){
  try {
    const url=new URL(req.url)
    const path=url.pathname.replace(/\/$/,'')
    const read=req.method==='GET'
    if(path.startsWith('/media/')&&(read||req.method==='HEAD')){
      const name=path.slice(7)
      const url=await storage.link(name)
      // The file name is unique to this upload, but the signed link inside the redirect expires after an hour.
      return new Response(null,{status:307,headers:{location:url,'Cache-Control':'private, max-age=1800'}})
    }
    if(!read&&!enabled)throw new Problem(503,'Changes are paused during setup. Please try again later.')
    if(path==='/api/store' && read){
      const data=await storage.read()
      return json({content:toStorefront(withDefaults(data?.content??defaultStore)),paused:!enabled,revision:data?.revision||0})
    }
    const origin=req.headers.get('origin')
    const crossSite=!!(origin&&origin!==url.origin&&origin!=='https://'+url.host)||req.headers.get('sec-fetch-site')==='cross-site'
    if(path==='/api/reviews'){
      if(read)return json(await listReviews(storage,url,false))
      if(req.method!=='POST')throw new Problem(405,'This action is unavailable.')
      if(crossSite||req.headers.get('x-julz-review')!=='1')throw new Problem(403,'Open the review form on the shop website.')
      await submit(req,storage,await smallInput(req))
      return json({received:true},202)
    }
    if(!owner)throw new Problem(403,'Only the shop owner can manage this store.')
    if(read&&path==='/api/admin'){
      const result=await storage.read()
      return json({revision:0,...result,content:withDefaults(result?.content??defaultStore),readOnly:!enabled,provider:storage.provider})
    }
    if(read&&path==='/api/admin/reviews')return json(await listReviews(storage,url,true))
    if(req.headers.get('x-julz-edit')!=='1'||crossSite){
      throw new Problem(403,'Open the dashboard directly to save changes.')
    }
    if(path==='/api/admin/reviews'&&req.method==='PATCH'){
      await moderate(storage,await smallInput(req))
      return json({saved:true})
    }
    if(path==='/api/upload'&&req.method==='POST'){
      return json(await storage.upload(await smallInput(req)),201)
    }
    if(path==='/api/admin'&&req.method==='PUT'){
      let parsed
      const raw=await readBody(req,1600000)
      try {parsed=JSON.parse(new TextDecoder().decode(raw))}catch{throw new Problem(400,'Please check your changes.')}
      const {content,revision}=parsed||{}
      if(!Number.isSafeInteger(revision)||revision<0)throw new Problem(400,'Reload the dashboard before saving.')
      const entry={content:validate(content),revision:revision+1,updated_at:new Date().toISOString()}
      const before=await storage.read()
      if(before.revision!==revision)throw new Problem(409,'This entry changed. Reload the dashboard before trying again.')
      await storage.write(entry,revision)
      try{await storage.tidy(before.content,entry.content)}
      catch{console.warn('Media cleanup is incomplete. The next save will retry it.')}
      return json({...entry,provider:storage.provider})
    }
    return json({error:'Not found.'},404)
  }catch(e){
    if(e instanceof Problem)return json({error:e.message},e.status)
    return json({error:'The store could not be reached. Please try again.'},503)
  }
}
