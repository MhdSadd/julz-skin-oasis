import {Problem,fileType} from './validate.mjs'
export const bucket='julz-media'
export const types={png:'image/png',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4'}
export const validName=name=>typeof name==='string'&&/^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/.test(name)
function checked({data,error}){
  if(error)throw new Problem(503,'The store could not complete this request. Please try again.')
  return data
}
function changed(result){
  if(!checked(result)?.length)throw new Problem(409,'This entry changed. Reload the dashboard before trying again.')
}
export function storageFor(db){
  const media=db.storage.from(bucket)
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
      const ext=Object.keys(types).find(k=>types[k]===type)
      if(!ext||!Number.isSafeInteger(size)||size<32||size>(ext==='mp4'?15728640:5242880))
        throw new Problem(400,'Choose a photo up to 5 MB or an MP4 up to 15 MB.')
      if(action==='start'){
        const path=crypto.randomUUID()+'.'+ext
        const {token}=checked(await media.createSignedUploadUrl(path,{upsert:false}))
        return {name:path,token}
      }
      if(action!=='finish'||!validName(name)||!name.endsWith('.'+ext))throw new Problem(400,'Choose the file again.')
      const file=checked(await media.download(name))
      if(file.size!==size||fileType(new Uint8Array(await file.slice(0,64).arrayBuffer()))!==ext)
        throw new Problem(400,'The uploaded file does not match the selected format.')
      return {[ext==='mp4'?'film':'image']:'/media/'+name}
    }
  }
}
