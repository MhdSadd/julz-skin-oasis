export default {
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
  devIndicators: false,
  images: {unoptimized:true},
  experimental: {cpus:2},
  async redirects(){
    return [{source:'/reviews',destination:'/review/',permanent:false},{source:'/reviews/',destination:'/review/',permanent:false}]
  },
  async headers(){
    return [
      {source:'/:path*',headers:[
        {key:'X-Content-Type-Options',value:'nosniff'},
        {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
        {key:'Content-Security-Policy',value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"},
      ]},
      {source:'/admin/:path*',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'Referrer-Policy',value:'no-referrer'}]},
      {source:'/:folder(images|films)/:path*',headers:[{key:'Cache-Control',value:'public, max-age=86400, stale-while-revalidate=604800'}]},
      {source:'/:file(icon.svg|wordmark.svg|wordmark-light.svg)',headers:[{key:'Cache-Control',value:'public, max-age=86400, stale-while-revalidate=604800'}]}
    ]
  }
}
