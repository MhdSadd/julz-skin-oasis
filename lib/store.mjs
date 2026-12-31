export const categories = ['wholesale','men']
export const serviceIds=['wholesale','consultation','community']
export const imageOf = file => '/images/'+file+'.webp'
export const defaultStore = {
  shop: {
    name:'Julz Scents and Skin Oasis', wordmark:'Julz', tagline:'Scents and Skin Oasis',
    notice:'', categoryTitle:'Our services', featuredTitle:'Shop sheet masks',
    title:'Visit us in Jos', story:'Come by to see the masks on our shelves. If you’re buying in bulk, call ahead with the quantities you need so we can check stock and pricing.',
    area:'Jos, Plateau State, Nigeria',
    hours:'Monday to Saturday. Call ahead for opening times.',
    phone:'0812 604 5494', whatsapp:'', instagram:'',
    tiktok:'https://www.tiktok.com/@julzscentsandskinoasis',facebook:'https://www.facebook.com/Julzscentsandskinoasis',
    directions:'https://www.google.com/maps/search/?api=1&query=Julz+Scents+and+Skin+Oasis+Jos&query_place_id=ChIJiRK_BSh1UxARH1UJy-Gr8tg',
    image:imageOf('store'),flyer:imageOf('services'),showFlyer:true,showReviews:true,autoPublishReviews:true,motto:'Be seen. Be scented. Be stunning.', showSamples:false
  },
  banners:[
    {title:'Sheet masks\nat wholesale.',copy:'Stock your shelves with sheet masks from Jos and learn how to choose the right ones for your customers.',button:'Shop sheet masks',target:'all',image:imageOf('sheet-masks'),visible:true},
    {title:'Which mask\nsuits you?',copy:'Talk to Julz about your skin, your routine and what to look for on a sheet mask label.',button:'Ask for a consultation',target:'consultation',image:imageOf('skin'),visible:true},
    {title:'Learn to sell\nsheet masks.',copy:'Buy sheet masks from Julz to join our learning community for face mask sellers.',button:'Explore the community',target:'community',image:imageOf('community'),visible:true}
  ],
  services:[
    {id:'wholesale',title:'Wholesale sheet masks',copy:'Starting a face mask business or restocking your shop? Ask us for today’s varieties, minimum quantities and wholesale prices.',button:'Request a quote',image:imageOf('film'),film:'/films/wholesale.mp4'},
    {id:'consultation',title:'Skin consultations',copy:'Bring your questions about your skin and the products you already use. We’ll help you choose a mask for your routine.',button:'Ask about a consultation',image:imageOf('skincare'),film:''},
    {id:'community',title:'Our learning community',copy:'Learn about mask ingredients and which masks to recommend to customers. Access is for people who buy sheet masks from Julz.',button:'How to join',image:imageOf('community'),film:'/films/lesson.mp4'}
  ].map(s=>({...s,visible:true})),
  categories:categories.map((id,i)=>({id,name:['Wholesale','For men'][i]})),
  products:[
    {id:'assortment',name:'Wholesale sheet masks',categories:['wholesale'],size:'Choice of varieties',image:imageOf('assortment'),description:'Tell us how many face masks you need. We’ll confirm which varieties are on our shelves, the minimum order and the price for your quantity. Packaging shown here is illustrative.'},
    {id:'sadoer',name:'SADOER Men’s Oil Control Mask',categories:['men'],size:'25 ml per sheet mask',image:imageOf('jos-shop'),description:'The black and purple SADOER Designed for Men facial mask, photographed at our Jos shop. Each sachet contains one 25 ml sheet mask. Ask us about current stock and pricing for your quantity.'}
  ].map(p=>({...p,price:null,inStock:null,sample:false,published:true,featured:true}))
}
// Products saved before multiple categories have a single category field.
export const categoriesOf=p=>Array.isArray(p.categories)?p.categories:p.category?[p.category]:[]
export function withDefaults(data) {
  const products=data.products.map(({category,...p})=>({...p,categories:categoriesOf({...p,category})}))
  return {...data,shop:{showReviews:true,autoPublishReviews:true,...data.shop},services:data.services.map(s=>({visible:true,...s})),products}
}
export function serviceTarget(target) {
  return target.startsWith('service:')?target.slice(8):['consultation','community'].includes(target)?target:null
}
export function toStorefront(data) {
  const {shop,products,banners,categories,services}=data
  return {shop,categories,services:services.filter(s=>s.visible!==false),products:products.filter(p=>p.published&&(!p.sample||shop.showSamples)),banners:banners.filter(b=>b.visible)}
}
export const formatPrice=n=>n==null?'Price on request':'₦'+n.toLocaleString('en-NG',{maximumFractionDigits:2})
export const linkFor=id=>id&&id!=='all'?'/shop/?category='+encodeURIComponent(id):'/shop/'
const number=n=>n.replace(/\D/g,'').replace(/^0/,'234')
export const tel=n=>'tel:+'+number(n)
export const wa=(n,message)=>'https://wa.me/'+number(n)+'?text='+encodeURIComponent(message)
export const sms=(n,message)=>'sms:+'+number(n)+'?body='+encodeURIComponent(message)
export function calPath(url) {
  try {
    const u=new URL(url),path=u.pathname.replace(/^\/+|\/+$/g,'')
    if(u.protocol==='https:'&&['cal.com','www.cal.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.search&&!u.hash&&/^[\w.-]+(\/[\w.-]+){0,2}$/.test(path))return path
  } catch {}
  return null
}
export const bundled=new Set([defaultStore.shop.image, ...['services','products','banners'].flatMap(k=>defaultStore[k].map(r=>r.image)),imageOf('services')])
export const productPageSize=25
export function pageSlice(items,page,size=productPageSize){
  const pages=Math.max(1,Math.ceil(items.length/size))
  const current=Math.min(Math.max(0,Number(page)||0),pages-1)
  const start=current*size
  return {rows:items.slice(start,start+size),page:current,pages,start:items.length?start+1:0,end:Math.min(items.length,start+size)}
}
export function searchProducts(items,query,cats) {
  const words=query.trim().toLowerCase().replace(/face[\s-]?mask(s?)\b/g,'mask').replace(/\bmasks\b/g,'mask').split(/\s+/)
  return items.filter(p=>{
    const text=[p.name,p.size,p.description,...categoriesOf(p).map(id=>cats.find(c=>c.id===id)?.name)].join(' ').toLowerCase()
    return words.every(w=>text.includes(w))
  })
}
