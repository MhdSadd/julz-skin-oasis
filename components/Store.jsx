'use client'
import {useEffect,useLayoutEffect,useState,useRef,useMemo,createContext,useContext} from 'react'
import Cal,{getCalApi} from '@calcom/embed-react'
import {Search,Heart,Menu,ShoppingBag,MapPin,Phone,Clock3,Plus,Minus,Trash2,MessageCircle,Copy,Play,Pause,Maximize2,ChevronLeft,ChevronRight,Volume2,VolumeX,CalendarDays} from 'lucide-react'
import {Logo,Modal,IconButton,Select,ThemeToggle,useStored,request} from './UI'
import {Reviews} from './Reviews'
import {defaultStore,toStorefront,serviceTarget,categoriesOf,linkFor,formatPrice,tel,wa,sms,calPath,searchProducts} from '../lib/store.mjs'

const Context=createContext(null)
const useShop=()=>useContext(Context)
const defaults=toStorefront(defaultStore)
const shopLink='/shop/'
const all='all'

export default function Store({catalogue=false}){
  const [data,setData]=useState({content:{...defaults,products:[]}})
  const [error,setError]=useState(false)
  const [panel,show]=useState(null)
  const [detail,setDetail]=useState('')
  const [query,setQuery]=useState('')
  const [saved,save]=useStored('julz.saved.v1',[])
  const [bag,setBag]=useStored('julz.bag.v1',{})
  const [requestedCategory,setCat]=useState('all')
  const [ready,setReady]=useState(false)
  const {products,categories,shop,services}=data.content
  const category=categories.some(c=>c.id===requestedCategory)?requestedCategory:'all'
  const service=services.find(s=>s.id===panel||'film:'+s.id===panel)
  const banner=panel?.startsWith('film:banner:')&&data.content.banners[Number(panel.slice(12))]
  const bannerFilm=banner?.film&&{id:serviceTarget(banner.target),title:banner.title.replace('\n',' '),film:banner.film,image:banner.image,button:banner.button,href:banner.target==='all'?'#masks':linkFor(banner.target)}
  const product=products.find(p=>p.id===detail)
  const bagProducts=products.filter(p=>Number.isSafeInteger(bag[p.id])&&bag[p.id]>0)
  const count=bagProducts.reduce((n,p)=>n+bag[p.id],0)
  const favourites=products.filter(p=>saved.includes(p.id))
  function toggle(id){save(saved.includes(id)?saved.filter(i=>i!==id):[...saved,id])}
  function update(id,qty){
    const copy={...bag}
    if(qty<1)delete copy[id]
    else copy[id]=Math.min(99999,qty)
    setBag(copy)
  }
  function add(p,qty=1){
    if(p.inStock===false||error)return
    update(p.id,(bag[p.id]||0)+qty)
    setDetail('')
    show('bag')
  }
  function close(){setDetail('');show(null)}
  function categoryName(id){return categories.find(c=>c.id===id)?.name||(categories.length>2?'All products':'Sheet masks')}
  useEffect(()=>{
    let active=true
    function browse(){
      const params=new URLSearchParams(location.search)
      setCat(params.get('category')||'all')
    }
    let serial=0
    async function refresh(){
      const stamp=++serial
      try{
        const result=await request('/api/store')
        if(!active||stamp!==serial)return
        setError(false)
        setData(old=>old.revision===result.revision&&old.paused===result.paused?old:result)
        document.title=(/^\/reviews?\/?$/.test(location.pathname)?'Leave a review | ':catalogue?'Shop | ':'')+result.content.shop.name
      }catch{if(active)setError(true)}finally{if(active)setReady(true)}
    }
    browse()
    refresh()
    const onFocus=()=>{if(!document.hidden)refresh()}
    const timer=setInterval(onFocus,45000)
    window.addEventListener('focus',onFocus)
    window.addEventListener('popstate',browse)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',onFocus);window.removeEventListener('popstate',browse)}
  },[catalogue])
  // Keep a shared section link in place while images and the catalogue settle. Stop as soon as the visitor scrolls.
  useLayoutEffect(()=>{
    const invited=/^\/reviews?\/?$/.test(location.pathname)
    const id=invited?'reviews':/^#(services|masks|reviews|visit)$/.test(location.hash)?location.hash.slice(1):null
    if(!id)return
    const land=()=>document.getElementById(id)?.scrollIntoView({behavior:'instant',block:'start'})
    land()
    if(invited)document.getElementById('voices-title')?.focus({preventScroll:true})
    let held=true
    const release=()=>{held=false;watch.disconnect()}
    const watch=new ResizeObserver(()=>{if(held)land()})
    watch.observe(document.body)
    const timer=setTimeout(release,6000)
    const onKey=e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))release()}
    addEventListener('wheel',release,{passive:true,once:true})
    addEventListener('touchmove',release,{passive:true,once:true})
    addEventListener('keydown',onKey)
    return ()=>{release();clearTimeout(timer);removeEventListener('wheel',release);removeEventListener('touchmove',release);removeEventListener('keydown',onKey)}
  },[])
  function filter(id){setCat(id);history.pushState(null,'',linkFor(id))}
  const value={...data.content,catalogue,panel,category,filter,categoryName,bag,saved,favourites,count,bagProducts,toggle,add,update,show,open:setDetail,close,query,setQuery,ready,error}
  return <Context.Provider value={value}>
    <a className="skip" href="#main">Skip to content</a>
    {shop.notice&&<div className="notice">{shop.notice}</div>}
    <Header/>
    <main id="main">
      {error&&<div className="status">We couldn’t refresh the catalogue. <button className="underline" onClick={()=>location.reload()}>Try again</button></div>}
      {catalogue?<Catalogue/>:<><Hero/><Services/><Featured/></>}
      <Reviews showReviews={shop.showReviews!==false} autoPublish={shop.autoPublishReviews!==false} paused={data.paused}/>
      <Visit/>
    </main>
    <Footer/>
    {product?<Details key={product.id} p={product} back={panel?()=>setDetail(''):undefined}/>:bannerFilm?<Film item={bannerFilm}/>:(
      service?(panel.startsWith('film:')&&service.film?<Film item={service}/>:<ServicePanel key={service.id} item={service}/>):panel==='flyer'?<Flyer/>:panel==='search'?<SearchPanel/>:panel==='bag'?<BagPanel/>:panel==='saved'?<SavedPanel/>:panel==='menu'?<MenuPanel/>:null
    )}
  </Context.Provider>
}

function NavLinks(){
  const {show,catalogue,close,services}=useShop()
  const offered=id=>services.some(s=>s.id===id)
  return <>
    <a href={shopLink} aria-current={catalogue?'page':undefined} onClick={close}>Shop masks</a>
    {offered('wholesale')&&<button onClick={()=>show('wholesale')}>Wholesale</button>}
    {services.some(s=>s.id!=='wholesale')&&<a href={catalogue?'/#services':'#services'} onClick={close}>Services</a>}
    {offered('community')&&<button onClick={()=>show('community')}>Community</button>}
    <a href="#reviews" onClick={close}>Reviews</a>
    <a href="#visit" onClick={close}>Our store</a>
  </>
}
function Header(){
  const {shop,show,count,favourites}=useShop()
  return <header className="main-header">
    <div className="wrap navline">
      <div className="tools small-tools"><IconButton label="Menu" onClick={()=>show('menu')}><Menu/></IconButton><IconButton label="Search products" onClick={()=>show('search')}><Search/></IconButton></div>
      <Logo shop={shop}/>
      <nav aria-label="Main" className="main-links"><NavLinks/></nav>
      <div className="tools">
        <IconButton className="big-search" label="Search products" onClick={()=>show('search')}><Search/></IconButton>
        <ThemeToggle/>
        <IconButton label="Wishlist" onClick={()=>show('saved')}><Heart/>{favourites.length>0&&<span className="badge">{favourites.length}</span>}</IconButton>
        <IconButton label={'Shopping bag, '+count+' items'} onClick={()=>show('bag')}><ShoppingBag/><span className="badge">{count}</span></IconButton>
      </div>
    </div>
  </header>
}
function MenuPanel(){
  const {shop,close}=useShop()
  return <Modal label="Menu" onClose={close} styleName="menu-panel">
    <nav className="mobile-links"><NavLinks mobile/></nav>
    <a className="call-menu" href={tel(shop.phone)}><Phone size={18}/>{shop.phone}</a>
  </Modal>
}
function Hero(){
  const {banners,show,services}=useShop()
  const [slide,choose]=useState(0)
  const [held,setHeld]=useState({hover:false,focus:false,touch:false,away:false})
  const [still,setStill]=useState(false)
  const start=useRef(null)
  const count=banners.length
  const idx=slide%count
  const b=banners[idx]
  const action=serviceTarget(b.target)
  const video=b.film||services.find(s=>s.id===(action||'wholesale'))?.film
  const heroRef=useRef()
  const autoplay=count>1&&!still
  const running=autoplay&&!held.hover&&!held.focus&&!held.touch&&!held.away
  const go=step=>choose(s=>(s%count+step+count)%count)
  const hold=(key,value)=>setHeld(h=>h[key]===value?h:{...h,[key]:value})
  useEffect(()=>{
    const node=heroRef.current
    const reduce=matchMedia('(prefers-reduced-motion: reduce)')
    const motion=()=>setStill(reduce.matches)
    let inView=true
    const away=()=>hold('away',document.hidden||!inView)
    const watch=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;away()})
    let last=-1e9,sum=0,spent=false
    const wheel=e=>{
      if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return
      e.preventDefault()
      if(e.timeStamp-last>250){sum=0;spent=false}
      last=e.timeStamp
      if(spent)return
      sum+=e.deltaX
      if(Math.abs(sum)<60)return
      spent=true
      go(sum>0?1:-1)
    }
    motion();watch.observe(node)
    reduce.addEventListener('change',motion);document.addEventListener('visibilitychange',away);node.addEventListener('wheel',wheel,{passive:false})
    return ()=>{watch.disconnect();reduce.removeEventListener('change',motion);document.removeEventListener('visibilitychange',away);node.removeEventListener('wheel',wheel)}
  },[count])
  useEffect(()=>{
    const node=heroRef.current
    const reduce=matchMedia('(prefers-reduced-motion: reduce)')
    let frame
    const paint=()=>{
      frame=undefined
      const rect=node.getBoundingClientRect()
      if(rect.bottom>0)node.style.setProperty('--lift',(reduce.matches?0:Math.max(0,-rect.top)*.135)+'px')
    }
    function move(){if(!frame)frame=requestAnimationFrame(paint)}
    window.addEventListener('scroll',move,{passive:true});reduce.addEventListener('change',move);move()
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',move);reduce.removeEventListener('change',move)}
  },[])
  return <section ref={heroRef} aria-label="At Julz" aria-roledescription="carousel" className={'hero '+(b.image==='/images/community.webp'?'hero-community':b.image==='/images/skin.webp'?'hero-skin':'')+(autoplay?' autoplay':'')+(running?' running':'')}
    onPointerEnter={e=>{if(e.pointerType==='mouse')hold('hover',true)}}
    onPointerLeave={()=>hold('hover',false)}
    onFocus={e=>hold('focus',e.target.matches(':focus-visible'))}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))hold('focus',false)}}
    onKeyDown={e=>{if(count>1&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();go(e.key==='ArrowRight'?1:-1)}}}
    onTouchStart={e=>{hold('touch',true);start.current=[e.touches[0].clientX,e.touches[0].clientY]}}
    onTouchCancel={()=>{hold('touch',false);start.current=null}}
    onTouchEnd={e=>{if(e.touches.length===0)hold('touch',false);if(!start.current)return;const diff=e.changedTouches[0].clientX-start.current[0];if(Math.abs(diff)>60&&Math.abs(e.changedTouches[0].clientY-start.current[1])<45)go(diff<0?1:-1);start.current=null}}>
    <div key={b.image} className="hero-media"><img src={b.image} fetchPriority="high" alt="" draggable="false"/></div>
    <div className="wrap hero-inside">
      <div className="hero-copy" key={idx} aria-live={running?'off':'polite'}>
        <h1 className={b.title.length>27?'long':''}>{b.title}</h1>
        <p>{b.copy}</p>
        {action?<button className="btn hero-button" onClick={()=>show(action)}>{b.button}</button>:<a className="btn hero-button" href={b.target==='all'?'#masks':linkFor(b.target)}>{b.button}</a>}
      </div>
    </div>
    {video&&<button className="seal" aria-label={b.film?'Watch the film':action==='community'?'Watch the seller guide':action?'Watch the service film':'Watch the sheet mask film'} onClick={()=>show(b.film?'film:banner:'+idx:'film:'+(action||'wholesale'))}>
      <svg viewBox="0 0 112 112" aria-hidden="true">
        <defs><path id="film-ring" d="M 56 56 m -42 0 a 42 42 0 1 1 84 0 a 42 42 0 1 1 -84 0"/></defs>
        <text><textPath href="#film-ring" textLength="262">PLAY FILM • JULZ SCENTS AND SKIN OASIS • </textPath></text>
      </svg>
      <span><Play size={23} fill="currentColor"/></span>
    </button>}
    {count>1&&<div className="carousel-controls">
      <button className="carousel-arrow" aria-label="Previous banner" onClick={()=>go(-1)}><ChevronLeft size={18}/></button>
      <div className="dots" role="group" aria-label="Choose a banner">
        {banners.map((banner,i)=><button key={i} aria-current={i===idx?'true':undefined} aria-label={'Show '+banner.title.replace('\n',' ')} onClick={()=>choose(i)}
          onAnimationEnd={e=>{if(e.animationName==='dot-fill')go(1)}}><span/></button>)}
      </div>
      <button className="carousel-arrow" aria-label="Next banner" onClick={()=>go(1)}><ChevronRight size={18}/></button>
    </div>}
  </section>
}

function Reveal({children,delay=0,className=''}){
  const ref=useRef()
  useEffect(()=>{
    const node=ref.current
    if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const io=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return
      io.disconnect()
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        node.animate([{opacity:0,transform:'translateY(24px)'},{opacity:1,transform:'none'}],{duration:700,delay,easing:'cubic-bezier(.16,.72,.25,1)',fill:'backwards'})
    },{threshold:0})
    io.observe(node)
    return ()=>io.disconnect()
  },[delay])
  return <div ref={ref} className={className}>{children}</div>
}

// Each browser exposes this differently; one with none of these shows the sound button anyway.
function hasAudio(video){
  if('mozHasAudio' in video)return video.mozHasAudio
  if('audioTracks' in video)return video.audioTracks.length>0
  if('webkitAudioDecodedByteCount' in video)return video.webkitAudioDecodedByteCount>0
  return true
}
function InlineFilm({item}){
  const ref=useRef(null)
  const {show,panel}=useShop()
  const [playing,setPlaying]=useState(false),[bad,setBad]=useState(false),[sound,setSound]=useState(false),[audible,setAudible]=useState(false)
  const pause=useRef(false)
  useEffect(()=>{
    const video=ref.current
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    if(!video||!('IntersectionObserver' in window))return
    let visible=false
    function sync(){
      if(visible&&!document.hidden&&!panel&&!pause.current&&!reduced.matches&&!navigator.connection?.saveData)video.play().catch(()=>{})
      else video.pause()
    }
    const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()},{threshold:.2})
    io.observe(video)
    reduced.addEventListener('change',sync);document.addEventListener('visibilitychange',sync)
    return ()=>{io.disconnect();reduced.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);video.pause()}
  },[panel])
  function toggle(){
    const el=ref.current
    if(playing){pause.current=true;el.pause()}
    else{pause.current=false;el.play().catch(()=>setBad(true))}
  }
  function listen(){
    const el=ref.current
    el.muted=!el.muted
    if(!el.muted&&el.paused){pause.current=false;el.play().catch(()=>{el.muted=true})}
  }
  return <div className="service-photo loop">
    {bad?<img src={item.image} alt=""/>:<><video ref={ref} src={item.film} poster={item.image} loop muted playsInline preload="none" aria-label={item.title+' film'} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onVolumeChange={e=>setSound(!e.currentTarget.muted)} onTimeUpdate={e=>{if(!audible&&hasAudio(e.currentTarget))setAudible(true)}} onError={()=>setBad(true)}/>
    <IconButton className="film-toggle" label={playing?'Pause video':'Play video'} onClick={toggle}>{playing?<Pause size={17}/>:<Play size={17}/>}</IconButton>
    {audible&&<IconButton className="film-toggle film-sound" label={sound?'Mute video':'Turn sound on'} onClick={listen}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</IconButton>}</>}
    <button className="open-frame" aria-label="Open wholesale video" onClick={()=>show('film:wholesale')}><Maximize2 size={17}/></button>
  </div>
}

function Services(){
  const {services,shop,show}=useShop()
  if(!services.length)return null
  return <section className="wrap section service-area" id="services">
    <div className="section-head"><h2>{shop.categoryTitle}</h2>{shop.showFlyer&&<button className="underline" onClick={()=>show('flyer')}>View flyer</button>}</div>
    <div className="services">{services.map((s,i)=><Reveal key={s.id} className="service" delay={(i%3)*80}>
      {s.id==='wholesale'&&s.film?<InlineFilm item={s} key={s.film}/>:<button className="service-photo" aria-label={s.film?'Watch '+s.title:s.title} onClick={()=>show(s.film?'film:'+s.id:s.id)}>
        <img src={s.image} alt="" loading="lazy"/>
        {s.film&&<span className="watch"><Play size={15} fill="currentColor"/>{s.id==='community'&&s.film==='/films/lesson.mp4'?'Watch seller guide':'Watch film'}</span>}
      </button>}
      <h3><button onClick={()=>show(s.id)}>{s.title}</button></h3><p>{s.copy}</p>
      <button className="underline" onClick={()=>show(s.id)}>{s.button}</button>
    </Reveal>)}</div>
  </section>
}
function Film({item}){
  const {show,close}=useShop()
  const [fail,setFail]=useState(false)
  const ref=useRef(null)
  const lesson=item.film==='/films/lesson.mp4'
  useEffect(()=>{
    const video=ref.current
    if(!video)return
    // The shopper asked for this film, so try sound first. Browsers that block it still play muted with the volume control.
    video.muted=false
    video.play().catch(()=>{video.muted=true;video.play().catch(()=>{})})
  },[item.film])
  return <Modal label={lesson?'Choosing a mask for your customer':item.title} onClose={close} styleName="cinema">
    {fail?<p role="alert">Video playback is unavailable. <a className="underline" href={item.film} download>Download the video</a></p>:
      <video ref={ref} key={item.film} preload="metadata" controls playsInline loop={item.film==='/films/wholesale.mp4'} src={item.film} poster={lesson?'/images/lesson.webp':item.image} onError={()=>setFail(true)} aria-label={item.title+' film'}/>}
    {lesson&&<details><summary>Read the guide</summary><p>Ask what the customer wants from a mask and what their routine looks like. Check the label together for ingredients they avoid. Point out the directions and timing on the pack.</p></details>}
    <div className="film-bar">{item.id?<button className="btn" onClick={()=>show(item.id)}>{item.button}</button>:<a className="btn" href={item.href} onClick={close}>{item.button}</a>}<a href={shopLink} className="underline">Shop masks</a></div>
  </Modal>
}

const sampleHint='WhatsApp opens with a sample message. Edit it or write your own — keep it short and straight to the point.'
function useDraft(sample){
  const [custom,setCustom]=useState(null)
  return {
    text:custom?custom.text:sample,
    edited:!!custom,
    stale:!!custom&&custom.from!==sample,
    edit:text=>setCustom(c=>({text,from:c?c.from:sample})),
    reset:()=>setCustom(null),
  }
}
function MessageDraft({draft,limit,label}){
  const box=useRef(null),[copied,setCopied]=useState('')
  useEffect(()=>setCopied(''),[draft.text])
  async function copy(){
    try{await navigator.clipboard.writeText(draft.text);setCopied('Copied')}
    catch{box.current.focus();box.current.select();setCopied('Selected — copy it from your keyboard')}
  }
  const max=Math.max(limit,draft.text.length)
  return <div className="message-draft">
    <label htmlFor="message-draft"><strong>{label}</strong></label>
    <small id="message-draft-note">This is only a sample. Edit it or write your own — keep it short and straight to the point.</small>
    <textarea id="message-draft" ref={box} aria-describedby="message-draft-note" rows={Math.min(6,Math.max(3,draft.text.split('\n').length))} maxLength={max} value={draft.text} onChange={e=>draft.edit(e.target.value)}/>
    <div className="draft-foot">
      <span aria-live="polite">{copied||draft.text.length+' / '+max}</span>
      {draft.edited&&<button className="underline" onClick={draft.reset}>{draft.stale?'Your choices changed — use the new sample':'Use the sample again'}</button>}
      <button className="underline" onClick={copy} disabled={!draft.text.trim()}><Copy size={15}/>Copy</button>
    </div>
  </div>
}
function ServicePanel({item}){
  const {shop,close,show}=useShop()
  const [qty,change]=useState(''),[variant,select]=useState('Assorted sheet masks')
  const wholesale=item.id==='wholesale',learn=item.id==='community'
  const [bought,setBought]=useState(false)
  const message='Hello '+shop.wordmark+'! '+(wholesale?
    'Please send me your wholesale price list, minimum order and available varieties. I’m interested in '+(qty?qty+' × ':'')+variant.charAt(0).toLowerCase()+variant.slice(1)+'.':
    learn?(bought?'I’ve bought sheet masks from you. How do I join your learning community?':'I’d like to buy sheet masks and join your learning community. What are the next steps?'):
    item.id==='consultation'?'I’d like a skin consultation. Please let me know your available times, location and fee.':
    'I’m interested in '+item.title+'. Please share the price, availability and how to get started.')
  const draft=useDraft(message),blank=!draft.text.trim()
  const consult=item.id==='consultation',booking=consult&&calPath(shop.booking)&&shop.booking
  const [picking,pick]=useState(false)
  return <Modal label={item.title} onClose={close} styleName={'service-panel'+(picking?' booking':'')} back={picking?()=>pick(false):undefined}>
    {picking?<CalBooker link={booking}/>:<div className="panel-body">
      <img className={'panel-shot '+item.id} src={item.id==='wholesale'?'/images/assortment.webp':item.image} alt=""/>
      <p>{item.copy}</p>
      {wholesale?<><label>What would you like to stock?<Select value={variant} onChange={e=>select(e.target.value)}><option>Assorted sheet masks</option><option>Men’s sheet masks</option><option>One variety of sheet mask</option></Select></label>
        <label>Number of masks (optional)<input min={1} type="text" inputMode="numeric" placeholder="Enter a quantity" value={qty} onChange={e=>change(e.target.value.replace(/\D/g,'').replace(/^0+/,'').slice(0,7))}/></label></>:
        learn?<label>Have you bought masks from Julz?<Select value={bought?'yes':'no'} onChange={e=>setBought(e.target.value==='yes')}><option value="yes">Yes, I’ve made a purchase</option><option value="no">I’d like to buy first</option></Select></label>:consult?<p>{booking?'Pick a time that suits you online, or message the shop to ask about the fee and available times.':'Contact the shop to confirm the consultation fee and available times before visiting.'}</p>:null}
      {learn&&bought&&<p>Share your purchase details directly with Julz to request access.</p>}
      {learn&&!bought&&<a className="underline browse" href={shopLink}>Explore sheet masks</a>}
      {booking&&<><button className="btn wide" onClick={()=>pick(true)}><CalendarDays size={18}/>Pick a time online</button><p className="or-message">or send a message</p></>}
      <MessageDraft draft={draft} limit={500} label={consult?'Consultation request':'Enquiry'}/>
      <a className={(booking?'outline':'btn')+' wide'} aria-disabled={blank||undefined} target={shop.whatsapp?'_blank':undefined} rel="noreferrer" href={shop.whatsapp?wa(shop.whatsapp,draft.text):sms(shop.phone,draft.text)}><MessageCircle size={18}/>{shop.whatsapp?(consult?'Request on WhatsApp':'Open WhatsApp'):'Open text message'}</a>
      <a className="call-menu" href={tel(shop.phone)}><Phone size={17}/>Call {shop.phone}</a>
      {item.film&&<button className="underline browse" onClick={()=>show('film:'+item.id)}>{learn?'Watch the seller guide':'Watch the film'}</button>}
    </div>}
  </Modal>
}
const calBrand={light:{'cal-brand':'#103d2c'},dark:{'cal-brand':'#2f6b4f'}}
function CalBooker({link}){
  const [theme]=useState(()=>document.documentElement.dataset.theme==='dark'?'dark':'light')
  const [status,setStatus]=useState('loading')
  const config=useMemo(()=>({layout:'month_view',theme}),[theme])
  useEffect(()=>{
    let cal,live=true
    const handlers={
      linkReady:()=>setStatus(s=>s==='booked'?s:'ready'),
      linkFailed:()=>setStatus('failed'),
      bookingSuccessfulV2:()=>setStatus('booked'),
    }
    // Ad blockers can stop Cal.com's script, and then no event ever arrives.
    const slow=setTimeout(()=>setStatus(s=>s==='loading'?'failed':s),15000)
    getCalApi({namespace:'consultation'}).then(api=>{
      if(!live)return
      cal=api
      api('ui',{theme,cssVarsPerTheme:calBrand,layout:'month_view'})
      for(const [action,callback] of Object.entries(handlers))api('on',{action,callback})
    })
    return ()=>{
      live=false;clearTimeout(slow)
      if(cal)for(const [action,callback] of Object.entries(handlers))cal('off',{action,callback})
    }
  },[theme])
  return <div className="booker">
    <p className="booker-note" role="status">{status==='booked'?'You’re booked. Check your email for the confirmation from Cal.com.':status==='failed'?'The calendar didn’t load here.':'Choose a day and time for your consultation.'}</p>
    {status==='loading'&&<p className="wait">Loading the calendar…</p>}
    <Cal namespace="consultation" calLink={calPath(link)} config={config} className="cal-frame"/>
    <a className={status==='failed'?'btn wide':'underline browse'} href={link} target="_blank" rel="noreferrer">{status==='failed'?'Open the calendar on Cal.com':'Open on Cal.com instead'}</a>
  </div>
}

function Flyer(){
  const {close,shop}=useShop()
  return <Modal label="Julz services" styleName="flyer" onClose={close}>
    <a aria-label="Open the full-size services flyer" href={shop.flyer} target="_blank" rel="noreferrer"><img src={shop.flyer} alt={shop.name+' services flyer'}/></a>
  </Modal>
}
function SampleNote({items}){
  const count=items.filter(p=>p.sample).length
  if(!count)return null
  return <p className="sample-note">{count===items.length?'Sample collection. Prices and availability are illustrative.':'Products marked “Sample” show illustrative prices and availability.'}</p>
}
function Featured(){
  const {shop,products,ready}=useShop()
  const items=products.filter(p=>p.featured)
  return <section className="wrap section featured" id="masks">
    <div className="section-head"><h2>{shop.featuredTitle}</h2><a className="underline" href={shopLink}>View all</a></div>
    <SampleNote items={items}/>
    {!ready?<p>Loading masks…</p>:items.length?<ProductGrid items={items}/>:<a className="btn" href={shopLink}>Explore the catalogue</a>}
  </section>
}
function ProductGrid({items}){
  const {show,shop,services}=useShop()
  return <div className={'grid4 '+(items.length<=2?'compact':'')}>
    {items.map((p,i)=><Reveal key={p.id} delay={(i%3)*65}><ProductCard p={p}/></Reveal>)}
    {items.length<=2&&services.some(s=>s.id==='wholesale')&&<Reveal className="quote-box">
      <div><div className="quote-art"><img src="/images/sheet-masks.webp" alt="" loading="lazy"/></div>
      <h3>Buying in bulk?</h3><p>Ask {shop.wordmark} which masks are available for the quantity you need.</p>
      <button className="btn" onClick={()=>show('wholesale')}>Request a quote</button></div>
    </Reveal>}
  </div>
}
function Wish({p}){
  const {saved,toggle}=useShop()
  const active=saved.includes(p.id)
  return <IconButton className={'wish'+(active?' on':'')} aria-pressed={active} label={active?'Remove '+p.name+' from wishlist':'Save '+p.name+' to wishlist'} onClick={()=>toggle(p.id)}><Heart fill={active?'currentColor':'none'} size={20}/></IconButton>
}
function ProductCard({p}){
  const {open,add,error}=useShop()
  return <article className="product-card">
    <div className="product-shot">
      <button aria-label={'View '+p.name} onClick={()=>open(p.id)}><img src={p.image} loading="lazy" alt={p.name}/></button>
      <Wish p={p}/>
      {p.inStock===false&&<div className="out">Out of stock</div>}
    </div>
    <div className="card-info"><button className="titles" onClick={()=>open(p.id)}><strong>{p.name}</strong><span>{[p.size,p.sample?'Sample':''].filter(Boolean).join(' · ')}</span><b>{formatPrice(p.price)}</b></button>
    {p.inStock!==false&&<IconButton className="quick" disabled={error} label={'Add '+p.name+' to bag'} onClick={()=>add(p)}><Plus size={20}/></IconButton>}</div>
  </article>
}
function Catalogue(){
  const {category,categories,categoryName,products,filter,ready,shop,error}=useShop()
  const [sort,sortBy]=useState('featured'),[inStock,only]=useState(false),[query,q]=useState('')
  const items=searchProducts(products,query,categories).filter(p=>(category===all||categoriesOf(p).includes(category))&&(!inStock||p.inStock))
  if(sort==='featured')items.sort((a,b)=>Number(b.featured)-Number(a.featured))
  if(sort==='low'||sort==='high')items.sort((a,b)=>a.price==null&&b.price==null?0:a.price==null?1:b.price==null?-1:(a.price-b.price)*(sort==='low'?1:-1))
  if(sort==='name')items.sort((a,b)=>a.name.localeCompare(b.name))
  return <section className="wrap catalogue">
    <nav className="breadcrumb"><a href="/">Home</a><span>/</span>{categoryName(category)}</nav>
    <h1>{categoryName(category)}</h1>
    <div className="filters">{[{id:all,name:categories.length>2?'All products':'All masks'},...categories].map(c=><button key={c.id} aria-pressed={category===c.id} onClick={()=>filter(c.id)}>{c.name}</button>)}</div>
    {!products.some(p=>p.inStock===true)&&products.some(p=>p.inStock===null)&&<p className="availability">Contact the shop to confirm prices and stock for your quantity.</p>}
    <div className="catalogue-bar">
      <label className="inline-search"><Search size={19}/><input type="search" placeholder="Search products" aria-label="Search the catalogue" value={query} onChange={e=>q(e.target.value)}/></label>
      {(inStock||products.some(p=>p.inStock!==null))&&<label className="check"><input type="checkbox" checked={inStock} onChange={e=>only(e.target.checked)}/>In stock only</label>}
      <Select aria-label="Sort products" value={sort} onChange={e=>sortBy(e.target.value)}><option value="featured">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option><option value="name">Name, A to Z</option></Select>
    </div>
    {!ready?<p className="wait">Loading the collection…</p>:items.length?<><div className="result-meta"><p>{items.length} {items.length===1?'product':'products'}</p><SampleNote items={items}/></div><ProductGrid items={items}/></>:!error&&<div className="empty"><h2>{!products.length?'Our catalogue is being updated':'No products found'}</h2>{products.length?<button className="btn" onClick={()=>{q('');only(false);filter(all)}}>Clear filters</button>:<a className="btn" href={tel(shop.phone)}>Call the store</a>}</div>}
  </section>
}
function Visit(){
  const {shop:s}=useShop()
  return <section className="visit" id="visit">
    <div className="visit-image"><img src={s.image} loading="lazy" alt={s.name}/></div>
    <div className="visit-copy"><h2>{s.title}</h2><p>{s.story}</p>
      <ul><li><MapPin/>{s.area}</li><li><Clock3/>{s.hours}</li><li><Phone/><a href={tel(s.phone)}>{s.phone}</a></li></ul>
      <div className="visit-actions">{s.directions&&<a className="btn" href={s.directions} target="_blank" rel="noreferrer">Get directions</a>}<a className="underline" href={s.whatsapp?wa(s.whatsapp,'Hello, I have a question about the shop.'):tel(s.phone)}>{s.whatsapp?'Chat on WhatsApp':'Call the store'}</a></div>
      {s.whatsapp&&<p className="wa-hint">{sampleHint}</p>}
    </div>
  </section>
}
function Footer(){
  const {shop:s,categories,show}=useShop()
  return <footer><div className="wrap">
    <div className="footer-main">
      <div><Logo shop={s} light/>{s.motto&&<p className="tag">{s.motto}</p>}</div>
      <div><h3>Shop</h3><a href={shopLink}>Shop all</a>{categories.map(c=><a key={c.id} href={linkFor(c.id)}>{c.name}</a>)}</div>
      <div><h3>Explore</h3><button onClick={()=>show('search')}>Search</button><button onClick={()=>show('saved')}>Wishlist</button><button onClick={()=>show('bag')}>Shopping bag</button><a href="#reviews">Reviews</a><a href="#visit">Our store</a>{s.showFlyer&&<button onClick={()=>show('flyer')}>Service flyer</button>}</div>
      <div><h3>Get in touch</h3><a href={tel(s.phone)}>{s.phone}</a><span>{s.area}</span>{s.whatsapp&&<a href={wa(s.whatsapp,'Hi Julz!')}>WhatsApp</a>}{s.tiktok&&<a target="_blank" rel="noreferrer" href={s.tiktok}>TikTok</a>}{s.facebook&&<a href={s.facebook} target="_blank" rel="noreferrer">Facebook</a>}{s.instagram&&<a href={s.instagram} target="_blank" rel="noreferrer">Instagram</a>}</div>
    </div>
    <div className="foot-base">© {new Date().getFullYear()} {s.name}</div>
  </div></footer>
}

function Qty({value,onChange,name}){
  const [field,write]=useState(String(value))
  useEffect(()=>write(String(value)),[value])
  function enter(e){
    const n=e.target.value.replace(/\D/g,'').slice(0,5)
    write(n)
    if(Number(n)>0)onChange(Number(n))
  }
  return <div className="qty"><IconButton label={'Decrease quantity of '+name} disabled={value<=1} onClick={()=>onChange(value-1)}><Minus size={15}/></IconButton><input aria-label={'Quantity of '+name} inputMode="numeric" maxLength={5} value={field} onFocus={e=>e.target.select()} onBlur={()=>write(String(value))} onChange={enter}/><IconButton label={'Increase quantity of '+name} disabled={value>=99999} onClick={()=>onChange(value+1)}><Plus size={15}/></IconButton></div>
}
function Details({p,back}){
  const {categoryName,shop,add,close,error}=useShop()
  const [qty,amount]=useState(1)
  return <Modal label="Product details" onClose={close} styleName="detail-dialog" back={back}>
    <div className="detail-content">
      <img src={p.image} alt={p.name}/>
      <div className="details">
        <p className="eyeline detail-categories">{categoriesOf(p).map(id=><a key={id} href={linkFor(id)}>{categoryName(id)}</a>)}</p>
        <h2>{p.name}</h2>
        <div className="detail-price">{formatPrice(p.price)} {p.size&&<span>{p.size}</span>}</div>
        <p>{p.description}</p>
        {p.sample&&<p className="sample-note">Sample product. Confirm price and availability with the store.</p>}
        <div className="stock-line"><strong>{p.inStock===null?'Check availability':p.inStock?'In stock':'Out of stock'}</strong>{p.inStock!==false&&<Qty name={p.name} value={qty} onChange={amount}/>}</div>
        <div className="detail-actions">{p.inStock!==false?<button className="btn" disabled={error} onClick={()=>add(p,qty)}>Add to bag</button>:<a className="btn" href={shop.whatsapp?wa(shop.whatsapp,'Hello, when will '+p.name+' be back in stock?'):tel(shop.phone)}>Ask about restocking</a>}<Wish p={p}/></div>
        {p.inStock===false&&shop.whatsapp&&<p className="wa-hint">{sampleHint}</p>}
      </div>
    </div>
  </Modal>
}
function Result({p,children}){
  const {open}=useShop()
  return <div className="result-line"><button className="result-item" onClick={()=>open(p.id)}><img src={p.image} alt=""/><span><strong>{p.name}</strong><small>{[p.size,p.sample?'Sample':''].filter(Boolean).join(' · ')}</small><b>{p.inStock===false?'Out of stock':formatPrice(p.price)}</b></span></button>{children}</div>
}
function SearchPanel(){
  const {categories,products,close,setQuery,query,ready}=useShop()
  const results=searchProducts(products,query,categories)
  return <Modal label="Search" onClose={close}>
    <div className="panel-body">
      <label className="inline-search large"><Search size={21}/><input type="search" data-focus placeholder="Search products and categories" aria-label="Search products and categories" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {!query&&<div className="suggest">{categories.map(c=><button key={c.id} onClick={()=>setQuery(c.name)}>{c.name}</button>)}</div>}
      <p className="eyeline">{query?results.length+' results':'Explore the collection'}</p>
      {!ready?<p>Loading…</p>:results.length?results.map(p=><Result key={p.id} p={p}><Wish p={p}/></Result>):<div className="empty"><p>No matching products.</p>{query&&<button className="underline" onClick={()=>setQuery('')}>Clear search</button>}</div>}
    </div>
  </Modal>
}
function SavedPanel(){
  const {favourites,close}=useShop()
  return <Modal label="Wishlist" onClose={close}>
    {favourites.length?<div className="panel-body">
      {favourites.map(p=><Result key={p.id} p={p}><Wish p={p}/></Result>)}
      <a className="btn wide" href={shopLink}>Continue shopping</a>
    </div>:<div className="empty"><Heart/><h3>Your wishlist is empty</h3><p>Tap the heart on a product to save it here.</p><a className="btn" href={shopLink}>Explore the collection</a></div>}
  </Modal>
}
function BagPanel(){
  const {bag,bagProducts:items,count,close,shop,update,error}=useShop()
  const available=items.filter(p=>p.inStock!==false)
  const total=available.some(p=>p.price===null)?null:available.reduce((sum,p)=>sum+p.price*bag[p.id],0)
  const sample=items.some(p=>p.sample)
  const message='Hello '+shop.wordmark+'! Please confirm the price and availability of:\n'+available.map(p=>bag[p.id]+' × '+p.name+(p.size?' ('+p.size+')':'')).join('\n')
  const draft=useDraft(message),blank=!draft.text.trim()
  return <Modal label={'Shopping bag ('+count+')'} onClose={close} styleName="bag-panel">
    {items.length?<><div className="panel-body">
      {items.map(p=><div key={p.id} className="bag-item">
        <Result p={p}><IconButton label={'Remove '+p.name} onClick={()=>update(p.id,0)}><Trash2 size={18}/></IconButton></Result>
        {p.inStock!==false&&<Qty value={bag[p.id]} name={p.name} onChange={v=>update(p.id,v)}/>}
      </div>)}
      {items.length!==available.length&&<p className="sample-note">Out-of-stock items are excluded from the estimate and enquiry.</p>}
      <button className="underline continue" onClick={close}>Continue shopping</button>
    </div>
    <div className="bag-base">
      {available.length>0&&<><div className="subtotal"><span>{sample?'Sample subtotal':'Estimated subtotal'}</span><strong>{formatPrice(total)}</strong></div>
      <p>{sample?'Sample prices only. ':''}{shop.whatsapp?'Confirm availability and prices with the shop before ordering.':'Check your list, then open a text message or call to confirm prices and availability.'}</p>
      <MessageDraft draft={draft} limit={1500} label="Your enquiry"/>
      {!error&&<a className="btn wide" aria-disabled={blank||undefined} target={shop.whatsapp?'_blank':undefined} rel="noreferrer" href={shop.whatsapp?wa(shop.whatsapp,draft.text):sms(shop.phone,draft.text)}><MessageCircle size={18}/>{shop.whatsapp?'Enquire on WhatsApp':'Open text message'}</a>}</>}
      <a className="underline" href={tel(shop.phone)}>Call {shop.phone}</a>
    </div></>:<div className="empty"><ShoppingBag/><h3>Your bag is empty</h3><p>Keep the products you’d like to ask about together.</p><a href={shopLink} className="btn">Shop all products</a></div>}
  </Modal>
}
