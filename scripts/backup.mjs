import {createReadStream} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {fileType,validate} from '../server/validate.mjs'
import {validName} from '../server/storage.mjs'
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export function ensure(ok,message){if(!ok)throw new Error(message)}
export async function staticFiles(){
  const manifest=JSON.parse(await readFile(new URL('./static-files.json',import.meta.url),'utf8'))
  for(const [file,digest] of Object.entries(manifest)){
    ensure(/^\/(?:images\/|films\/)?[a-z0-9.-]+$/.test(file),'Invalid static path')
    ensure(hash(await readFile(new URL('../public'+file,import.meta.url)))===digest,'Bundled file missing or changed: '+file)
  }
  return manifest
}
const isDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
export async function readBackup(path,onFile){
  const manifest=await staticFiles()
  const checks=createHash('sha256')
  let end,record,active,parts=[],byteCount=0,pausedAt
  const reviews=[],files=[],keys=new Set(),ids=new Set(),objects=new Set()
  async function finish(){
    if(!active)return
    const bytes=Buffer.concat(parts)
    ensure(active.size===bytes.length&&hash(bytes)===active.sha256,'A file is incomplete or damaged.')
    ensure(fileType(bytes)===active.name.split('.').at(-1),'The uploaded file format does not match its name.')
    if(onFile)await onFile(active,bytes)
    files.push(active)
    active=null;parts=[];byteCount=0
  }
  const lineReader=createInterface({input:createReadStream(path),crlfDelay:Infinity})
  for await(const line of lineReader){
    ensure(!end,'Unexpected data after the closing record.')
    let row
    try{row=JSON.parse(line)}catch{throw Error('Invalid backup. Download a complete .ndjson file from the original dashboard.')}
    ensure(row?.type,'Invalid backup record.')
    if(row.type!=='end')checks.update(hash(line+'\n'))
    if(row.type!=='chunk')await finish()
    if(!record){
      ensure(row.type==='store'&&row.format==='julz-1'&&isDate(row.paused_at),'Expected a Julz backup made while changes were paused.')
      record=row.record;pausedAt=row.paused_at
      ensure(record&&Number.isSafeInteger(record.revision)&&record.revision>0&&isDate(record.updated_at),'Invalid revision or date.')
      ensure(isDeepStrictEqual(validate(record.content),record.content),'Unexpected content. Check the source version before import.')
    }else if(row.type==='review'){
      const r=row.row
      ensure(r&&uuid.test(r.id)&&/^[a-f0-9]{64}$/.test(r.duplicate_key)&&!ids.has(r.id)&&!keys.has(r.duplicate_key)&&
        typeof r.author==='string'&&r.author.length>0&&r.author.length<=48&&Number.isInteger(r.rating)&&r.rating>0&&r.rating<=5&&
        typeof r.comment==='string'&&r.comment.length>0&&r.comment.length<=800&&['published','pending','hidden'].includes(r.status)&&isDate(r.created_at),'Invalid or duplicate review.')
      keys.add(r.duplicate_key);ids.add(r.id);reviews.push(r)
    }else if(row.type==='file'){
      ensure(validName(row.name)&&!objects.has(row.name)&&Number.isSafeInteger(row.size)&&row.size>0&&row.size<=15728640,'Invalid or duplicate media file.')
      objects.add(row.name);active=row
    }else if(row.type==='chunk'){
      ensure(active&&typeof row.data==='string'&&row.data.length<=262144,'Unexpected media chunk.')
      const bytes=Buffer.from(row.data,'base64')
      byteCount+=bytes.length
      ensure(byteCount<=active.size,'Unexpected media length.')
      parts.push(bytes)
    }else if(row.type==='end')end=row
    else throw Error('Unexpected backup record.')
  }
  ensure(record&&end&&end.files===files.length&&end.reviews===reviews.length&&end.checksum===checks.digest('hex'),'Backup incomplete or changed. Do not switch hosts.')
  const c=record.content
  for(const ref of [c.shop.image,c.shop.flyer,...[...c.products,...c.banners,...c.services].map(item=>item.image),...[...c.services,...c.banners].map(x=>x.film).filter(Boolean)]){
    ensure(ref.startsWith('/media/')?objects.has(ref.slice(7)):Object.hasOwn(manifest,ref),'Referenced file missing: '+ref)
  }
  return {record,reviews,files,pausedAt,checksum:end.checksum,staticCount:Object.keys(manifest).length}
}
