'use client'
import {useEffect,useRef, useState} from 'react'
import {X,ChevronDown} from 'lucide-react'
export function Logo({shop,light=false}){
  return <a className="logo" href="/" aria-label={shop.name+' home'}>{shop.wordmark.toLowerCase()==="julz"?<img src={light?"/wordmark-light.svg":"/wordmark.svg"} width="105" height="57" alt="Julz"/>:<strong>{shop.wordmark}</strong>}<span>{shop.tagline}</span></a>
}
export function IconButton({label,children,className='',...rest}) {
  return <button type="button" className={'icon-button '+className} {...rest} title={label} aria-label={label}>{children}</button>
}
export function Modal({label,onClose,children,styleName='',back}){
  const ref=useRef()
  useEffect(()=>{
    const d=ref.current
    const original=document.body.style.overflow
    d.showModal()
    document.body.style.overflow='hidden'
    d.querySelector('[data-focus]')?.focus()
    return ()=>{document.body.style.overflow=original;d.close()}
  },[])
  return <dialog ref={ref} className={'dialog '+styleName} aria-label={label} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose()}}>
    <div className="dialog-inner">
      <div className="dialog-head">{back?<button type="button" className="underline" onClick={back}>Back</button>:<h2>{label}</h2>}<IconButton className="xclose" onClick={onClose} label="Close"><X/></IconButton></div>
      {children}
    </div>
  </dialog>
}
export function Select({children,...props}){
  return <span className="select"><select {...props}>{children}</select><ChevronDown aria-hidden size={16}/></span>
}
export function useStored(key,initial) {
  const [val,set]=useState(initial)
  useEffect(()=>{const read=()=>{try{const value=JSON.parse(localStorage.getItem(key));if(value&&typeof value==='object'&&Array.isArray(value)===Array.isArray(initial))set(value)}catch{}};read();window.addEventListener('storage',read);return()=>window.removeEventListener('storage',read)},[key])
  const update=v=>{set(v);try{localStorage.setItem(key,JSON.stringify(v))}catch{}}
  return [val,update]
}
export async function request(url,options={}) {
  if(url==='/api/upload'||url.startsWith('/api/admin')){
    const {ownerHeaders}=await import('../lib/browser.mjs')
    options={...options,headers:await ownerHeaders(options.headers),redirect:'error'}
  }
  const r=await fetch(url,{cache:'no-store',...options})
  const payload=await r.json().catch(()=>({error:'Refresh this page and try again.'}))
  if(!r.ok||payload.error)throw Object.assign(new Error(payload.error||'Please try again.'),{status:r.status})
  return payload
}
