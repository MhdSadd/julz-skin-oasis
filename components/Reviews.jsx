'use client'
import {useEffect,useState,useRef} from 'react'
import {Star,Check,RefreshCw,Eye,EyeOff,Trash2,ChevronLeft,ChevronRight} from 'lucide-react'
import {Modal,IconButton,request} from './UI'

const ratings=['Poor','Fair','Good','Very good','Excellent']
export function Stars({value}){
  return <span className="stars" role="img" aria-label={value+' out of 5 stars'}>{ratings.map((s,i)=><Star aria-hidden key={s} size={20} fill={i<value?'currentColor':'none'}/>)}</span>
}
function ReviewForm({onClose,autoPublish,showReviews}){
  const [rating,rate]=useState(0),[hover,preview]=useState(0)
  const [name,write]=useState(''),[comment,say]=useState(''),[consent,agree]=useState(false)
  const [busy,lock]=useState(false),[error,warn]=useState(''),[done,complete]=useState(false)
  async function submit(e){
    e.preventDefault()
    if(busy)return
    if(!rating)return warn('Choose a star rating.')
    if(!name.trim()||!comment.trim())return warn('Add a display name and a short review.')
    const data={rating,author:name.trim(),comment:comment.trim(),consent,website:e.currentTarget.elements.website.value}
    warn('');lock(true)
    try{
      await request('/api/reviews',{method:'POST',headers:{'Content-Type':'application/json','x-julz-review':'1'},body:JSON.stringify(data)})
      complete(true)
    }catch(e){warn(e.message)}finally{lock(false)}
  }
  return <Modal label={done?'Review received':'Write a review'} styleName="review-form" onClose={()=>{if(!busy)onClose()}}>
    {done?<div className="thanks" role="status">
      <span><Check size={28}/></span>
      <h3>Thank you, {name.trim()}.</h3><p>{autoPublish?(showReviews?'Your review is now on the website.':'Your review has been published.'):'Your review is with Julz. It will only appear on the website if the shop approves it.'}</p>
      <button className="btn" onClick={onClose}>Done</button>
    </div>:<form className="panel-body" onSubmit={submit}>
      <fieldset><legend>How was your experience?</legend>
        <div className="rating-picker" onMouseLeave={()=>preview(0)}>
          {ratings.map((title,i)=><label key={title} onMouseEnter={()=>preview(i+1)} className={i<(hover||rating)?'lit':''}>
            <input type="radio" name="rating" value={i+1} required checked={rating===i+1} onChange={()=>rate(i+1)} aria-label={(i+1)+(i?' stars':' star')+' · '+title}/>
            <Star size={32} aria-hidden fill={i<(hover||rating)?'currentColor':'none'}/>
          </label>)}
          <span aria-live="polite">{ratings[(hover||rating)-1]}</span>
        </div>
      </fieldset>
      <label className="review-field">Display name<input data-focus name="name" required value={name} maxLength={48} autoComplete="off" placeholder="First name or nickname" onChange={e=>write(e.target.value)}/></label>
      <label className="review-field">Your review<textarea name="comment" required value={comment} rows={5} maxLength={800} placeholder="Tell us about your masks, consultation or time with Julz." onChange={e=>say(e.target.value)}/><small>{comment.length} / 800</small></label>
      <label hidden aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
      <p>Leave out phone numbers, order details and any private information.</p>
      <label className="check"><input type="checkbox" required checked={consent} onChange={e=>agree(e.target.checked)}/>Julz may publish my display name, rating and review{autoPublish?'':' after approval'}.</label>
      {error&&<p role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="btn wide">{busy?'Submitting…':'Submit review'}</button>
    </form>}
  </Modal>
}

export function Reviews({showReviews,autoPublish,paused}){
  const [open,start]=useState(false)
  const [rows,set]=useState([]),[index,choose]=useState(0),[more,nextPage]=useState(false),[busy,setBusy]=useState(false)
  const [retry,setRetry]=useState(0),[error,warn]=useState(false)
  const requestId=useRef(0)
  async function load(append=false){
    const id=++requestId.current
    const offset=append?rows.length:0
    setBusy(true)
    try{
      const r=await request('/api/reviews?offset='+offset)
      if(id!==requestId.current)return
      const items=append?[...rows,...r.reviews.filter(v=>!rows.some(row=>row.id===v.id))]:r.reviews
      set(items);nextPage(r.more);warn(false)
      choose(old=>append?Math.max(0,Math.min(offset,items.length-1)):old>=items.length?0:old)
    }catch{if(id===requestId.current){warn(true);if(!append){set([]);choose(0);nextPage(false)}}}
    finally{if(id===requestId.current)setBusy(false)}
  }
  useEffect(()=>{
    if(!showReviews){set([]);choose(0);nextPage(false);return}
    load()
    const refresh=()=>{if(!document.hidden)load()}
    window.addEventListener('focus',refresh)
    const timer=setInterval(refresh,60000)
    return ()=>{requestId.current++;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[showReviews,retry])
  const row=showReviews?rows[index]:null
  return <section className={'voices '+(row?'with-reviews':'')} id="reviews" aria-labelledby="voices-title">
    <div className="wrap">
      <div className="voices-prompt">
        <h2 id="voices-title" tabIndex={-1}>{row?'Customer reviews':'How was your visit?'}</h2>
        <p>Share your experience with Julz, from your first sheet mask to your latest wholesale order.</p>
        {paused?<p>New reviews are temporarily paused. Please check back soon.</p>:<button className="btn" onClick={()=>start(true)}>Write a review</button>}
      </div>
      {row?<div className="reader">
        <div key={row.id} aria-live="polite">
          <Stars value={row.rating}/>
          <blockquote className={row.comment.length>200?'long':''}>“{row.comment}”</blockquote>
          <p className="author">{row.author}</p>
        </div>
        {(rows.length>1||more)&&<div className="review-nav">
          <IconButton label="Previous review" disabled={index===0||busy} onClick={()=>choose(i=>i-1)}><ChevronLeft size={18}/></IconButton>
          <span>{index+1} of {rows.length}{more?'+':''}</span>
          <IconButton label="Next review" disabled={busy||(!more&&index===rows.length-1)} onClick={()=>index+1<rows.length?choose(index+1):load(true)}><ChevronRight size={18}/></IconButton>
        </div>}
      </div>:<div className="voices-art" aria-hidden><img src="/wordmark.svg" alt=""/></div>}
      {showReviews&&error&&<button className="underline" onClick={()=>setRetry(r=>r+1)}>Reload reviews</button>}
    </div>
    {open&&<ReviewForm autoPublish={autoPublish} showReviews={showReviews} onClose={()=>{start(false);if(autoPublish&&showReviews)load()}}/>}
  </section>
}

function ReviewInvite(){
  const [url,setUrl]=useState(''),[copied,setCopied]=useState(false)
  const box=useRef()
  useEffect(()=>setUrl(location.origin+'/review/'),[])
  async function copy(){
    try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),2000)}
    catch{box.current?.focus();box.current?.select()}
  }
  return <div className="review-invite">
    <div><strong>Review request link</strong><p>Send this to customers. It opens the review section on the website.</p></div>
    <div className="review-invite-row">
      <input ref={box} readOnly value={url} aria-label="Review request link" onFocus={e=>e.target.select()}/>
      <button type="button" className="outline" onClick={copy} disabled={!url}>{copied?'Copied':'Copy link'}</button>
    </div>
  </div>
}
export function ReviewDesk({draft,save,disabled,tell}){
  const auto=draft.shop.autoPublishReviews!==false
  const [status,filter]=useState(auto?'published':'pending'),[offset,page]=useState(0)
  const [data,read]=useState(null),[version,reload]=useState(0),[busy,loading]=useState(false),[error,warn]=useState('')
  const visible=draft.shop.showReviews!==false
  const locked=busy||disabled
  useEffect(()=>{
    let keep=true
    warn('');loading(true);read(null)
    request('/api/admin/reviews?status='+status+'&offset='+offset).then(result=>{
      if(!keep)return
      if(!result.reviews.length&&offset>0)page(Math.max(0,offset-12))
      else read(result)
    }).catch(e=>{if(keep)warn(e.message)}).finally(()=>{if(keep)loading(false)})
    return ()=>{keep=false}
  },[status,offset,version])
  async function moderate(row,to){
    if(locked||to==='delete'&&!confirm('Permanently delete this review? You cannot undo this action.'))return
    loading(true);warn('')
    try{
      await request('/api/admin/reviews',{method:'PATCH',headers:{'Content-Type':'application/json','x-julz-edit':'1'},body:JSON.stringify({id:row.id,from:row.status,to})})
      tell(to==='delete'?'Review deleted':to==='published'?(visible?'Review published':'Approved. Display is turned off.'):'Review hidden')
      reload(n=>n+1)
    }catch(e){warn(e.message);loading(false)}
  }
  function toggle(){
    save({...draft,shop:{...draft.shop,showReviews:!visible}},visible?'Published reviews hidden':'Published reviews visible')
  }
  function toggleAuto(){
    save({...draft,shop:{...draft.shop,autoPublishReviews:!auto}},auto?'New reviews will wait for approval':'New reviews will publish as they arrive')
  }
  return <section className="review-desk">
    <ReviewInvite/>
    <div className="review-visibility">
      <div><strong>Auto-publish reviews</strong><p>{auto?'New reviews appear on the website as soon as they are submitted. Hide any review you do not want shown.':'New reviews wait in Pending until you publish them.'}</p></div>
      <button type="button" className="switch" aria-label="Auto-publish reviews" role="switch" aria-checked={auto} onClick={toggleAuto} disabled={locked}><span/></button>
    </div>
    <div className="review-visibility">
      <div><strong>Show published reviews</strong><p>{visible?(auto?'Published reviews appear on the site.':'Only reviews you publish appear on the site.'):'All reviews are hidden. Customers can still submit new reviews.'}</p></div>
      <button type="button" className="switch" aria-label="Show published reviews" role="switch" aria-checked={visible} onClick={toggle} disabled={locked}><span/></button>
    </div>
    <div className="review-filters">
      {['pending','published','hidden'].map(s=><button key={s} disabled={locked} onClick={()=>{filter(s);page(0)}} aria-pressed={s===status}>{s[0].toUpperCase()+s.slice(1)}</button>)}
      <IconButton label="Refresh reviews" disabled={locked} onClick={()=>reload(n=>n+1)}><RefreshCw size={17}/></IconButton>
    </div>
    {error&&<p role="alert" className="alert">{error}</p>}
    {!data&&busy&&<p role="status">Loading reviews…</p>}
    {data&&(!data.reviews.length?<div className="empty review-empty">
      <Star/><h3>No {status} reviews</h3><p>{status==='pending'?(auto?'Reviews waiting from before auto-publish will appear here.':'New reviews will appear here for your approval.'):status==='published'?(auto?'New reviews appear here as soon as customers submit them.':'Publish a customer review from the Pending or Hidden tab.'):'Reviews you hide will stay here until you publish or delete them.'}</p><a href="/review/" className="underline" target="_blank" rel="noreferrer">View customer form</a>
    </div>:<>
      {data.reviews.map(row=><article key={row.id} className="review-entry">
        <div className="review-byline"><strong>{row.author}</strong><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Lagos'})}</time></div>
        <Stars value={row.rating}/><p>{row.comment}</p>
        <div className="review-actions">
          {status!=='published'&&<button className="btn" disabled={locked} onClick={()=>moderate(row,'published')}><Eye size={16}/>Publish</button>}
          {status!=='hidden'&&<button className="outline" disabled={locked} onClick={()=>moderate(row,'hidden')}><EyeOff size={16}/>Hide</button>}
          <IconButton label={'Delete review by '+row.author} disabled={locked} onClick={()=>moderate(row,'delete')}><Trash2 size={18}/></IconButton>
        </div>
      </article>)}
      {(offset>0||data.more)&&<div className="review-pages"><button className="outline" disabled={!offset||locked} onClick={()=>page(n=>n-12)}>Previous</button><button className="outline" disabled={!data.more||locked} onClick={()=>page(n=>n+12)}>Next</button></div>}
    </>)}
  </section>
}
