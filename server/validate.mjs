import {bundled, categories, serviceIds, defaultStore, serviceTarget, calPath} from '../lib/store.mjs'
export class Problem extends Error {
  constructor(status,message) {super(message);this.status=status}
}
const invalid=message=>{throw new Problem(400,message)}
const films=new Set(defaultStore.services.map(s=>s.film).filter(Boolean))
function check(value,expected,label='entry') {
  if (!value || typeof value!=='object' || Array.isArray(value)) invalid('Check the '+label+'.')
  const data={}
  for (const [k,limit] of Object.entries(expected)) {
    let v=value[k]
    if(limit==='bool') {
      if(typeof v!=='boolean') invalid('Check '+k+'.')
    } else {
      if (typeof v!=='string'||v.length>Math.abs(limit)||limit>0&&!v.trim()) invalid('Please check '+k+' (up to '+Math.abs(limit)+' characters).')
      v=v.trim()
    }
    data[k]=v
  }
  for(const picture of [data.image,data.flyer])if(picture && !bundled.has(picture)&&!/^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(picture)) invalid('Choose a photo from your device.')
  return data
}
function link(url,domains,label) {
  if(!url)return
  try {
    const u=new URL(url)
    if(u.protocol==='https:'&&domains.includes(u.hostname)&&!u.username&&!u.password)return
  } catch {}
  invalid('Enter a valid '+label+' link beginning with https://.')
}
export function validate(data) {
  if(!data||!Array.isArray(data.products)||data.products.length>500||!Array.isArray(data.categories)||!data.categories.length||data.categories.length>100||!Array.isArray(data.services)||data.services.length>50||!Array.isArray(data.banners)||data.banners.length!==3) invalid('Check your catalogue. You can save up to 500 products.')
  const shop=check(data.shop,{name:80,wordmark:12,tagline:36,notice:-140,categoryTitle:50,featuredTitle:50,title:80,story:550,area:180,hours:180,phone:26,whatsapp:-26,tiktok:-250,facebook:-250,instagram:-250,directions:-640,image:90,flyer:90,showFlyer:'bool',showReviews:'bool',motto:-90,showSamples:'bool'})
  for(const n of [shop.phone,shop.whatsapp].filter(Boolean)){
    if(!/^\+?[\d() -]+$/.test(n)||n.replace(/\D/g,'').length<8||n.replace(/\D/g,'').length>15)invalid('Enter a valid phone number, including the country code.')
  }
  link(shop.directions,['maps.app.goo.gl','www.google.com','maps.google.com','google.com','goo.gl'],'Google Maps')
  link(shop.instagram,['instagram.com','www.instagram.com'],'Instagram')
  link(shop.tiktok,['tiktok.com','www.tiktok.com'],'TikTok')
  link(shop.facebook,['facebook.com','www.facebook.com','fb.com'],'Facebook')
  // Optional so backups from before these settings still validate unchanged.
  if(data.shop.autoPublishReviews!==undefined){
    if(typeof data.shop.autoPublishReviews!=='boolean')invalid('Check autoPublishReviews.')
    shop.autoPublishReviews=data.shop.autoPublishReviews
  }
  if(data.shop.booking!==undefined){
    const v=data.shop.booking
    if(typeof v!=='string'||v.length>250)invalid('Please check the booking link (up to 250 characters).')
    if(v.trim()){
      if(!calPath(v.trim()))invalid('Enter your Cal.com booking link, like https://cal.com/your-name/consultation.')
      shop.booking=v.trim()
    }
  }
  const catNames=new Set(),catIds=new Set(),serviceNames=new Set(),serviceKeys=new Set()
  const cats=data.categories.map(c=>{
    const row=check(c,{id:48,name:40})
    const name=row.name.replace(/\s+/g,' ').toLowerCase()
    if((!categories.includes(row.id)&&!/^cat-[a-f0-9-]{36}$/.test(row.id))||catNames.has(name)||catIds.has(row.id))invalid('Each category needs a unique name and identifier.')
    catNames.add(name);catIds.add(row.id)
    return row
  })
  const services=data.services.map(item=>{
    const row=check(item,{id:48,title:52,copy:340,button:40,image:90,film:-90,visible:'bool'})
    const name=row.title.replace(/\s+/g,' ').toLowerCase()
    if((!serviceIds.includes(row.id)&&!/^srv-[a-f0-9-]{36}$/.test(row.id))||serviceKeys.has(row.id)||serviceNames.has(name))invalid('Each service needs a unique title and identifier.')
    serviceKeys.add(row.id);serviceNames.add(name)
    if(row.film&&row.film!==defaultStore.services.find(s=>s.id===row.id)?.film&&!/^\/media\/[a-f0-9-]{36}\.mp4$/.test(row.film))invalid('Choose an MP4 video.')
    return row
  })
  const banners=data.banners.map(b=>{
    const row=check(b,{title:48,copy:150,button:30,image:90,target:60,visible:'bool'})
    if(row.target!=='all'&&!catIds.has(row.target)&&!services.some(s=>s.id===serviceTarget(row.target)&&s.visible))invalid('A banner links to an unavailable category or service. Change its destination in Homepage first.')
    if(row.title.split('\n').length>2)invalid('Use up to two lines for the heading.')
    // Stored banners without a video have no film key, so older backups still validate unchanged.
    if(b.film!==undefined&&typeof b.film!=='string')invalid('Choose an MP4 video.')
    if(b.film){
      if(!films.has(b.film)&&!/^\/media\/[a-f0-9-]{36}\.mp4$/.test(b.film))invalid('Choose an MP4 video.')
      row.film=b.film
    }
    return row
  })
  if(!banners.some(b=>b.visible))invalid('Keep at least one banner visible.')
  const ids=new Set()
  const products=data.products.map(p=>{
    // Backups from before multiple categories keep their single category field unchanged.
    const single=p?.categories===undefined
    const row=check(p,{id:48,name:100,size:-40,...(single?{category:48}:{}),description:-850,image:90,featured:'bool',sample:'bool',published:'bool'})
    if(!single){
      const list=p.categories
      if(!Array.isArray(list)||!list.length||list.length>catIds.size||new Set(list).size!==list.length)invalid('Choose at least one category for each product.')
      row.categories=[...list]
    }
    if(!(single?[row.category]:row.categories).every(id=>catIds.has(id))||!/^[a-z0-9-]+$/.test(row.id)||ids.has(row.id))invalid('Check the product category and identifier.')
    if(p.inStock!==null&&typeof p.inStock!=='boolean')invalid('Select a stock status.')
    row.inStock=p.inStock
    ids.add(row.id)
    if(p.price!==null&&(!Number.isFinite(p.price)||p.price<=0||p.price>1e10))invalid('Enter a positive price or leave the price blank.')
    return {...row,price:p.price===null?null:Math.round(p.price*100)/100}
  })
  return {shop,categories:cats,banners,products,services}
}
export function fileType(bytes) {
  if(bytes.length<32)return
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg'
  if(bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10')return 'png'
  const start =String.fromCharCode(...bytes.slice(0,12))
  if(start.slice(4,8)==='ftyp'&&/^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)$/.test(start.slice(8)))return 'mp4'
  if(start.startsWith('RIFF')&&start.endsWith('WEBP'))return 'webp'
}
