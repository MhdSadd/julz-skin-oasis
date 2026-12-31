import {Problem} from './validate.mjs'
const statuses=['published','pending','hidden']
const clean=s=>typeof s==='string'?s.normalize('NFC').trim():''
const minutes=new Map()
function limitSubmission(req){
  // Brief, in-memory burst limit. No address goes into the review table or admin response.
  const client=process.env.VERCEL==='1'?req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim():req.headers.get('cf-connecting-ip')
  if(!client)return
  const now=Date.now()
  const bucket=minutes.get(client)
  if(bucket&&bucket.end>now){
    if(++bucket.n>5)throw new Problem(429,'Please wait a minute before submitting another review.')
  }else{
    if(minutes.size>=1024)minutes.delete(minutes.keys().next().value)
    minutes.set(client,{end:now+60000,n:1})
  }
}
export async function submit(req,storage,input){
  limitSubmission(req)
  if(input?.website)return
  const author=clean(input?.author).replace(/\s+/g,' ')
  const comment=clean(input?.comment)
  const rating=input?.rating
  if(!author||author.length>48||!comment||comment.length>800||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(author+comment))throw new Problem(400,'Use a display name up to 48 characters and a review up to 800 characters.')
  if(!Number.isInteger(rating)||rating<1||rating>5)throw new Problem(400,'Choose a rating from 1 to 5.')
  if(input.consent!==true)throw new Problem(400,'Confirm that Julz may display your review before submitting.')
  const created_at=new Date().toISOString()
  const data=JSON.stringify([created_at.slice(0,10),author.toLowerCase(),comment.toLowerCase().replace(/\s+/g,' '),rating])
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))
  const duplicate_key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
  // Status comes from the shop setting, never from the submitted form.
  const shop=(await storage.read())?.content?.shop
  const status=shop?.autoPublishReviews===false?'pending':'published'
  await storage.submitReview({id:crypto.randomUUID(),author,rating,comment,created_at,duplicate_key,status})
}
export async function listReviews(storage,url,admin){
  const state=admin?(url.searchParams.get('status')||'pending'):'published'
  const offset=Number(url.searchParams.get('offset')||0)
  if(!statuses.includes(state)||!Number.isSafeInteger(offset)||offset<0||offset>1000000)throw new Problem(400,'Check the review filter.')
  if(!admin&&(await storage.read())?.content.shop.showReviews===false)return {reviews:[],more:false}
  const count=admin?12:10
  const rows=await storage.reviews(state,offset,count+1)
  const reviews=rows.filter(r=>r.status===state).slice(0,count).map(({id,author,rating,comment,created_at,status})=>
    admin?{id,author,rating,comment,created_at,status}:{id,author,rating,comment})
  return {reviews,more:rows.length>count}
}
export async function moderate(storage,input){
  const {id,from,to}=input||{}
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!statuses.includes(from)||!['published','hidden','delete'].includes(to)||from===to)throw new Problem(400,'Check the review and action.')
  await storage.moderate(id,from,to)
}
