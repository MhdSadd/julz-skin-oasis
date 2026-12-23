import {Problem,fileType} from './validate.mjs'
export const bucket='julz-media'
export const types={png:'image/png',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4'}
export const limits={image:5242880,film:15728640}
// Unsaved uploads in another open dashboard tab stay safe for this long before the sweep removes them.
export const abandonAfter=24*60*60*1000
export const validName=name=>typeof name==='string'&&/^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/.test(name)
const reference=/^\/media\/([a-f0-9-]{36}\.(?:png|jpg|webp|mp4))$/
export function mediaNames(content,found=new Set()){
  if(typeof content==='string'){const name=reference.exec(content)?.[1];if(name)found.add(name)}
  else if(content&&typeof content==='object')for(const value of Object.values(content))mediaNames(value,found)
  return found
}
function checked({data,error}){
  if(error)throw new Problem(503,'The store could not complete this request. Please try again.')
  return data
}
function changed(result){
  if(!checked(result)?.length)throw new Problem(409,'This entry changed. Reload the dashboard before trying again.')
}
async function firstBytes(url,count,request){
  const response=await request(url,{headers:{range:'bytes=0-'+(count-1)},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!response.ok||!response.body)throw new Problem(400,'The upload did not finish. Choose the file again.')
  const reader=response.body.getReader(),out=new Uint8Array(count)
  let size=0
  while(size<count){
    const {value,done}=await reader.read()
    if(done)break
    const part=value.subarray(0,count-size)
    out.set(part,size);size+=part.length
  }
  await reader.cancel().catch(()=>{})
  return out.subarray(0,size)
}
export function storageFor(db,{request=fetch,now=Date.now}={}){
  const media=db.storage.from(bucket)
  async function remove(names){
    const list=[...names].filter(validName)
    for(let i=0;i<list.length;i+=100)checked(await media.remove(list.slice(i,i+100)))
    return list.length
  }
  async function inventory(){
    const rows=[]
    for(let offset=0;;offset+=1000){
      const page=checked(await media.list('',{limit:1000,offset,sortBy:{column:'name',order:'asc'}}))||[]
      rows.push(...page.filter(row=>row.id&&validName(row.name)))
      if(page.length<1000)return rows
    }
  }
  async function verify(name,ext,size){
    const {data:info,error}=await media.info(name)
    if(error||!info)throw new Problem(400,'The upload did not finish. Choose the file again.')
    const stored=info.contentType??info.metadata?.mimetype
    if((info.size??info.metadata?.size)!==size||stored&&stored!==types[ext])throw new Problem(400,'The uploaded file does not match the selected format.')
    const {signedUrl}=checked(await media.createSignedUrl(name,60))
    if(fileType(await firstBytes(signedUrl,64,request))!==ext)throw new Problem(400,'The uploaded file does not match the selected format.')
  }
  return {
    provider:'Supabase',
    async read(){
      const row=checked(await db.from('julz_store').select('revision,content,updated_at').eq('id',1).maybeSingle())
      if(!row)throw new Problem(503,'The store is being set up. Please try again soon.')
      return row
    },
    async write(entry,revision){
      changed(await db.from('julz_store').update(entry).eq('id',1).eq('revision',revision).select('id'))
    },
    async submitReview(row){
      checked(await db.from('julz_reviews').upsert(row,{onConflict:'duplicate_key',ignoreDuplicates:true}))
    },
    async reviews(status,offset,limit){
      return checked(await db.from('julz_reviews').select('id,author,rating,comment,created_at,status')
        .eq('status',status).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+limit-1))
    },
    async moderate(id,from,to){
      const table=db.from('julz_reviews')
      const op=to==='delete'?table.delete():table.update({status:to})
      changed(await op.eq('id',id).eq('status',from).select('id'))
    },
    async link(name){
      if(!validName(name))throw new Problem(404,'Media not found.')
      const {data,error}=await media.createSignedUrl(name,3600)
      if(error||!data?.signedUrl)throw new Problem(404,'Media not found.')
      return data.signedUrl
    },
    async upload({name,type,size,action}){
      if(action==='discard'){
        if(!validName(name))throw new Problem(400,'Choose the file again.')
        if(mediaNames((await this.read()).content).has(name))return {kept:true}
        await remove([name])
        return {removed:true}
      }
      const ext=Object.keys(types).find(k=>types[k]===type)
      if(!ext||!Number.isSafeInteger(size)||size<32||size>(ext==='mp4'?limits.film:limits.image))
        throw new Problem(400,'Choose a photo up to 5 MB or an MP4 up to 15 MB.')
      if(action==='start'){
        const path=crypto.randomUUID()+'.'+ext
        const {token}=checked(await media.createSignedUploadUrl(path,{upsert:false}))
        return {name:path,token}
      }
      if(action!=='finish'||!validName(name)||!name.endsWith('.'+ext))throw new Problem(400,'Choose the file again.')
      try{await verify(name,ext,size)}
      catch(e){
        await remove([name]).catch(()=>{})
        throw e
      }
      return {[ext==='mp4'?'film':'image']:'/media/'+name}
    },
    // Deletes uploads the saved store no longer points to. Replaced or removed media goes at once; unsaved uploads wait for abandonAfter.
    async tidy(before,after){
      const keep=mediaNames(after)
      const replaced=await remove([...mediaNames(before)].filter(name=>!keep.has(name)))
      const cutoff=now()-abandonAfter
      const stale=(await inventory()).filter(row=>!keep.has(row.name)&&Date.parse(row.created_at)<cutoff).map(row=>row.name)
      return {replaced,abandoned:await remove(stale)}
    }
  }
}
