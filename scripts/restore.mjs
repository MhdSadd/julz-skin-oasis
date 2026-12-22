import {isDeepStrictEqual} from 'node:util'
import {ensure,hash,readBackup} from './backup.mjs'
import {check} from './connection.mjs'
import {bucket,types} from '../server/storage.mjs'

const date=value=>new Date(value).toISOString()
async function inventory(media){
  const result=new Set()
  for(;;){
    const rows=check(await media.list('',{limit:100,offset:result.size,sortBy:{column:'name',order:'asc'}}),'Listing uploaded media')
    for(const file of rows){
      ensure(file.id&&!result.has(file.name),'Unexpected folder or repeated item in the destination bucket.')
      result.add(file.name)
    }
    if(rows.length<100)return result
  }
}
async function verifyFile(media,file){
  const contents=check(await media.download(file.name),'Reading back '+file.name)
  ensure(contents.size===file.size&&hash(new Uint8Array(await contents.arrayBuffer()))===file.sha256,'Media mismatch. Nothing was overwritten: '+file.name)
}
async function verifyRecords(db,backup){
  const row=check(await db.from('julz_store').select('revision,content,updated_at').eq('id',1).single(),'Reading the imported catalogue')
  ensure(row.revision===backup.record.revision&&date(row.updated_at)===date(backup.record.updated_at)&&isDeepStrictEqual(row.content,backup.record.content),'The destination catalogue differs. Do not switch hosts.')
  const expected=new Map(backup.reviews.map(r=>[r.id,r]))
  let offset=0
  for(;;){
    const query=await db.from('julz_reviews').select('id,author,rating,comment,status,created_at,duplicate_key',{count:'exact'}).order('id').range(offset,offset+99)
    const rows=check(query,'Verifying reviews')
    ensure(query.count===backup.reviews.length,'Review count mismatch.')
    for(const review of rows){
      ensure(isDeepStrictEqual({...review,created_at:date(review.created_at)},expected.get(review.id)),'Review details or moderation state differ.')
      expected.delete(review.id)
    }
    offset+=rows.length
    if(offset>=query.count||!rows.length)break
  }
  ensure(!expected.size,'Some reviews were not returned.')
}
export async function move(mode,path,backup,{db,counts}){
  ensure(mode==='apply'||mode==='verify','Choose apply or verify.')
  const media=db.storage.from(bucket)
  const existing=await inventory(media)
  const wanted=new Map(backup.files.map(f=>[f.name,f]))
  for(const name of existing)ensure(wanted.has(name),'Destination includes media outside this backup. Use a fresh project.')
  const hasData=!!(counts.julz_store||counts.julz_reviews)
  if(hasData||mode==='verify'){
    // A repeated import is verification only, even if the destination has been edited.
    await verifyRecords(db,backup)
    ensure(existing.size===wanted.size,'Some uploaded files are missing in Supabase.')
    for(const file of backup.files)await verifyFile(media,file)
    return
  }
  // Validate already-uploaded files before resuming an interrupted copy.
  for(const name of existing)await verifyFile(media,wanted.get(name))
  const again=await readBackup(path,async(file,bytes)=>{
    ensure(wanted.get(file.name)?.sha256===file.sha256,'Backup changed during import.')
    if(!existing.has(file.name)){
      check(await media.upload(file.name,bytes,{contentType:types[file.name.split('.').at(-1)],upsert:false}),'Uploading '+file.name)
      await verifyFile(media,file)
    }
  })
  ensure(again.checksum===backup.checksum,'Backup changed during import. No database writes were attempted.')
  const listed=await inventory(media)
  ensure(listed.size===wanted.size&&[...listed].every(name=>wanted.has(name)),'Destination media inventory differs.')
  check(await db.rpc('julz_restore',{p_store:backup.record,p_reviews:backup.reviews}),'Restoring the database')
  await verifyRecords(db,backup)
}
