export const themeKey='julz.theme'
export const themeColors={light:'#fafbf7',dark:'#0f1a15'}

// Runs in <head> before the first paint. The owner dashboard has no dark styles, so it stays light.
export const themeScript=`(function(){try{if(/^\\/admin/.test(location.pathname))return;var t=localStorage.getItem("${themeKey}");if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}})()`

const dark=()=>matchMedia('(prefers-color-scheme: dark)')

export function systemTheme(){return dark().matches?'dark':'light'}

export function storedTheme(){
  try{const t=localStorage.getItem(themeKey);return t==='dark'||t==='light'?t:null}catch{return null}
}

export function applyTheme(theme){
  document.documentElement.dataset.theme=theme
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.content=themeColors[theme]})
}

// Saving only a choice that differs from the system keeps following the system once the user matches it again.
export function chooseTheme(theme){
  try{theme===systemTheme()?localStorage.removeItem(themeKey):localStorage.setItem(themeKey,theme)}catch{}
  applyTheme(theme)
}

export function watchSystemTheme(){
  const media=dark()
  const follow=()=>{if(!storedTheme())applyTheme(systemTheme())}
  const sync=e=>{if(e.key===themeKey||e.key===null)applyTheme(storedTheme()||systemTheme())}
  media.addEventListener('change',follow);window.addEventListener('storage',sync)
  return ()=>{media.removeEventListener('change',follow);window.removeEventListener('storage',sync)}
}
