import './style.css'
import {themeScript,themeColors} from '../lib/theme.mjs'
export const metadata={
  title: 'Julz Scents and Skin Oasis | Wholesale Sheet Masks in Jos',
  description: 'Shop wholesale sheet masks, ask for a skin consultation and learn about selling face masks with Julz Scents and Skin Oasis in Jos, Plateau State.',
  icons: {icon:'/icon.svg'},
}
export const viewport={width:'device-width',initialScale:1,themeColor:[{media:'(prefers-color-scheme: light)',color:themeColors.light},{media:'(prefers-color-scheme: dark)',color:themeColors.dark}]}
export default function Layout({children}){return <html lang="en-NG" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeScript}}/></head><body>{children}</body></html>}
