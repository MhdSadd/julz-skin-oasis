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
export async function uploadMedia(file,request){
  const sb=await browser()
  const post=payload=>request('/api/upload',{method:'POST',headers:{'x-julz-edit':'1','Content-Type':'application/json'},body:JSON.stringify({type:file.type,size:file.size,...payload})})
  const {name,token}=await post({action:'start'})
  const {error}=await sb.storage.from('julz-media').uploadToSignedUrl(name,token,file,{contentType:file.type,upsert:false})
  if(error)throw Error('The upload did not finish. Check your connection and try again.')
  return post({action:'finish',name})
}
