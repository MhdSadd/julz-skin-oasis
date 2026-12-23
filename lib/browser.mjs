// The client is initialised only when the owner opens /admin/. The browser receives a publishable key only.
let opening
export function browser(){
  if(!opening)opening=(async()=>{
    const r=await fetch('/api/auth-config',{cache:'no-store'})
    if(!r.ok)throw Error('Owner sign-in is not configured. Check the server settings.')
    const {url,key}=await r.json()
    const {createClient}=await import('@supabase/supabase-js')
    // A reset email can open in a second tab. Only the temporary PKCE verifier needs to cross tabs.
    const area=k=>k.endsWith('-code-verifier')?localStorage:sessionStorage
    const storage={getItem:k=>area(k).getItem(k),setItem:(k,v)=>area(k).setItem(k,v),removeItem:k=>area(k).removeItem(k)}
    return createClient(url,key,{auth:{storage,flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
  })().catch(e=>{opening=undefined;throw e})
  return opening
}
export async function ownerHeaders(headers){
  const sb=await browser()
  const {data,error}=await sb.auth.getSession()
  if(error||!data.session)throw Object.assign(Error('Your session ended. Sign in again.'),{status:403})
  return {...headers,authorization:'Bearer '+data.session.access_token}
}
const photoLimit=5242880,filmLimit=15728640,longestSide=2400
const fail=message=>{throw Error(message)}
const encode=(canvas,type,quality)=>new Promise(done=>canvas.toBlob(done,type,quality))

// Photos are redrawn as WebP: this strips location data and camera details, and keeps big phone photos small.
export async function preparePhoto(file){
  if(!file.type.startsWith('image/')||file.size>40*1048576)fail('Choose a photo (JPG, PNG, WebP or HEIC) up to 40 MB.')
  let bitmap
  try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}
  catch{fail('This photo could not be opened. Save it as a JPG or PNG and try again.')}
  const scale=Math.min(1,longestSide/Math.max(bitmap.width,bitmap.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  const context=canvas.getContext('2d')
  context.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  for(const quality of [.86,.74,.6]){
    const blob=await encode(canvas,'image/webp',quality)
    if(blob?.type!=='image/webp')break
    if(blob.size<=photoLimit)return new File([blob],'photo.webp',{type:'image/webp'})
  }
  // Browsers that cannot write WebP get a JPEG on a white background.
  context.globalCompositeOperation='destination-over'
  context.fillStyle='#fff'
  context.fillRect(0,0,canvas.width,canvas.height)
  for(const quality of [.86,.72]){
    const blob=await encode(canvas,'image/jpeg',quality)
    if(blob&&blob.size<=photoLimit)return new File([blob],'photo.jpg',{type:'image/jpeg'})
  }
  fail('This photo is too large. Choose a smaller one.')
}

export async function prepareFilm(file){
  const mp4=file.type==='video/mp4'||!file.type&&/\.mp4$/i.test(file.name)
  if(!mp4||file.size>filmLimit)fail('Choose an MP4 up to 15 MB.')
  const video=document.createElement('video'),url=URL.createObjectURL(file)
  try{
    const ok=await new Promise(done=>{
      const timer=setTimeout(()=>done(false),15000)
      video.onloadedmetadata=()=>{clearTimeout(timer);done(video.videoWidth>0&&Number.isFinite(video.duration))}
      video.onerror=()=>{clearTimeout(timer);done(false)}
      video.preload='metadata';video.muted=true;video.src=url
    })
    if(!ok)fail('This video cannot play in web browsers. Export it as an MP4 (H.264) and try again.')
  }finally{video.removeAttribute('src');URL.revokeObjectURL(url)}
  return file.type?file:new File([file],file.name,{type:'video/mp4'})
}

const uploaded=new Set()
const post=(request,payload)=>request('/api/upload',{method:'POST',headers:{'x-julz-edit':'1','Content-Type':'application/json'},body:JSON.stringify(payload)})
const discard=(request,name)=>post(request,{action:'discard',name}).catch(()=>{})

export async function uploadMedia(file,request){
  const sb=await browser()
  const details={type:file.type,size:file.size}
  const {name,token}=await post(request,{...details,action:'start'})
  try{
    for(let attempt=0;;attempt++){
      const {error}=await sb.storage.from('julz-media').uploadToSignedUrl(name,token,file,{contentType:file.type,upsert:false})
      // A retry after a lost response finds the first attempt already stored; the server check below confirms it.
      if(!error||attempt&&/exist|duplicate/i.test(error.message))break
      if(attempt===2)fail('The upload did not finish. Check your connection and try again.')
      await new Promise(done=>setTimeout(done,1500*(attempt+1)))
    }
    const result=await post(request,{...details,action:'finish',name})
    uploaded.add('/media/'+name)
    return result
  }catch(e){
    discard(request,name)
    throw e
  }
}

// Removes this session's uploads that none of the given content uses. The server refuses anything the saved store still uses.
export function discardUnused(request,...contents){
  const used=JSON.stringify(contents)
  for(const path of uploaded){
    if(used.includes('"'+path+'"'))continue
    uploaded.delete(path)
    discard(request,path.slice(7))
  }
}
