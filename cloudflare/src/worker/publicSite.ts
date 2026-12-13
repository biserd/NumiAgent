import { render } from '../../dist-server/render.js'
import { brand, canonicalOrigin, landingSeo, pageBreadcrumbs, sitePages } from '../web/sitePages'
import { appStoreUrl, iosLandingPath, launchEmailPath } from '../web/launch'
import type { Env } from './core'
import type { GrowthPage } from '../shared/growth'

const googleMeasurementId='G-X6DV07YFCJ'

export async function publicPage(request:Request,url:URL,env:Env,growth?:GrowthPage) {
  const path=url.pathname.replace(/\/+$/,'') || '/'
  const page=Object.hasOwn(sitePages,path) ? sitePages[path] : undefined
  const launchEmail=path===launchEmailPath
  if (!growth && !page && path!=='/' && !launchEmail) return
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  if (url.pathname!==path) {
    const destination=new URL(url)
    destination.pathname=path
    return Response.redirect(destination,308)
  }
  const title=growth?.posts?page!.seoTitle! : growth ? growth.title+(growth.title.includes(brand)?'':' | '+brand) : page ? page.seoTitle ?? (page.title.includes(brand) ? page.title : page.title+' | '+brand) : launchEmail ? 'NumiAgent launch email' : landingSeo.title
  const description=growth?.description ?? page?.description ?? (launchEmail ? 'Manage your NumiAgent launch notification.' : landingSeo.description)
  const scanner=path==='/scan'||path==='/es/identificar'||path.startsWith('/tools/')||path==='/weekly'
  const analytics=!scanner && !launchEmail && env.APP_MODE==='production' && url.origin===canonicalOrigin
  const appStoreAvailable=env.APP_STORE_AVAILABLE==='true'
  const canonical=canonicalOrigin+path
  const article=growth?.staticPost&&page?.article?{...page.article,updated:growth.revision!.updated}:page?.article
  const collectionImage=path==='/' || path==='/features' || path==='/about' || path==='/privacy'
  const reading=growth?.revision?.research??growth?.comparison?.research
  const plate=reading?.study.photo??growth?.guide?.study?.photo
  const photo=plate??growth?.guide?.image
  const image=plate?canonicalOrigin+'/reference/plates/'+plate.digest+'.'+plate.format:photo ? canonicalOrigin+'/reference/images/'+photo.digest+'.png' : path==='/' || (growth&&!growth.staticPost) ? canonicalOrigin+'/launch-media/iphone-ipad.jpg' :
    page?.image ? canonicalOrigin+page.image.path : collectionImage ? url.origin+'/collection-hero.jpg' : canonicalOrigin+'/roman-bronze.jpg'
  const schema:Record<string,unknown>[]=article ? [{
    '@type':'BlogPosting',headline:growth?.revision?.title??page!.title,description,url:canonical,mainEntityOfPage:canonical,
    datePublished:article.published,dateModified:article.updated ?? article.published,
    image:[image],inLanguage:'en',articleSection:article.topic,
    author:{'@type':'Organization',name:brand,url:canonicalOrigin+'/about'},
    publisher:{'@type':'Organization',name:brand,url:canonicalOrigin+'/'}
  }] : [{
    '@type':path==='/' ? 'WebSite' : path==='/blog' ? 'CollectionPage' : 'WebPage',
    name:page?.title ?? brand,description,url:canonical,inLanguage:'en'
  }]
  if (path===iosLandingPath && appStoreAvailable) schema.push({
    '@type':'MobileApplication',name:'NumiAgent: Coin Scanner',alternateName:brand,operatingSystem:'iOS 17 or later, iPadOS 17 or later',
    applicationCategory:'Reference',url:canonical,downloadUrl:appStoreUrl,
    offers:{'@type':'Offer',price:'0',priceCurrency:'USD'}
  })
  if(growth?.comparison) schema[0]={
    '@type':'BlogPosting',headline:growth.title,description,url:canonical,inLanguage:'en',mainEntityOfPage:canonical,
    datePublished:growth.reviewed,dateModified:growth.revision?.updated??growth.reviewed,author:{'@type':'Organization',name:brand,url:canonicalOrigin+'/about'},
    publisher:{'@type':'Organization',name:brand,url:canonicalOrigin+'/'},
    ...(plate?{image:[image]}:{}),citation:[...new Set([...growth.comparison.guides.flatMap(g=>g.sources.map(s=>s.url)),...(reading?.sources.map(s=>s.url)??[])])]
  }
  else if(growth&&!growth.posts&&!growth.staticPost) schema[0]={
    '@type':growth.guide?'Article':path==='/reference'?'CollectionPage':'WebPage',
    name:growth.title,description,url:canonical,inLanguage:growth.language,
    ...(growth.guide?{headline:growth.title,dateModified:growth.reviewed,mainEntityOfPage:canonical,
      author:{'@type':'Organization',name:brand,url:canonicalOrigin+'/about'},
      citation:growth.guide.sources.map(s=>s.url),...(photo?{image:[image]}:{})}:{})
  }
  if(growth?.revision)schema[0].dateModified=growth.revision.updated
  const crumbs=growth?.staticPost?pageBreadcrumbs(path,page):growth?.crumbs ?? pageBreadcrumbs(path,page)
  if (crumbs.length) schema.push({
    '@type':'BreadcrumbList',
    itemListElement:crumbs.map(({href,label},index)=>({'@type':'ListItem',position:index+1,name:label,item:canonicalOrigin+href}))
  })
  const structured=JSON.stringify({'@context':'https://schema.org','@graph':schema}).replace(/</g,'\\u003c')
  const [shell,markup]=await Promise.all([env.ASSETS.fetch(new URL('/',env.APP_ORIGIN)),render(path,appStoreAvailable,growth)])
  if (!shell.ok) throw new Error('Public HTML shell is unavailable')
  const output=new HTMLRewriter()
    .on('html',{element(el){el.setAttribute('lang',growth?.language??'en')}})
    .on('title',{element(element){element.setInnerContent(title)}})
    .on('meta[name="description"]',{element(element){element.setAttribute('content',description)}})
    .on('link[rel="canonical"]',{element(element){element.setAttribute('href',canonical)}})
    .on('head',{element(element){
      const alternate=path==='/'?'/es':growth?.alternate
      if(alternate){
        const es=growth?.language==='es'
        for(const [lang,href] of [['en',es?alternate:path],['es',es?path:alternate],['x-default',es?alternate:path]])
          element.append('<link rel="alternate" hreflang="'+lang+'" href="'+canonicalOrigin+href+'">',{html:true})
      }
      const metadata:Record<string,string>={
        'og:site_name':brand,'og:type':article||growth?.guide||growth?.comparison?'article':'website','og:title':title,'og:description':description,
        'og:url':canonical,'og:image':image,'og:image:alt':photo ? photo.alt : path==='/' || growth ? 'NumiAgent collection and identification screens on iPhone and iPad' : page?.image?.alt ?? (collectionImage ?
          'Two worn coins and an illustrated banknote in an archival tray' : 'Illustration of a Roman bronze coin')
      }
      if(article) {
        metadata['article:published_time']=new Date(article.published).toISOString()
        if(article.updated) metadata['article:modified_time']=new Date(article.updated).toISOString()
      }
      for(const [property,content] of Object.entries(metadata)) {
        element.append('<meta property="'+property+'" content="'+escapeAttribute(content)+'">',{html:true})
      }
      element.append('<script type="application/ld+json">'+structured+'</script>',{html:true})
      if (analytics) element.append('<meta name="numiagent-ga4" content="'+googleMeasurementId+'">',{html:true})
      if (launchEmail) element.append('<meta name="robots" content="noindex, nofollow">',{html:true})
    }})
    .on('#app',{element(element){
      element.setAttribute('data-rendered','server')
      if(growth) element.after('<script id="public-data" type="application/json">'+JSON.stringify(growth).replace(/</g,'\\u003c')+'</script>',{html:true})
      if (appStoreAvailable) element.setAttribute('data-app-store-available','true')
      element.setInnerContent(markup,{html:true})
    }})
    .transform(shell)
  const headers=new Headers(output.headers)
  const csp=headers.get('Content-Security-Policy')
  if (analytics && csp) {
    headers.set('Content-Security-Policy',csp
      .replace(/(^|;)\s*script-src [^;]+/,'$& https://www.googletagmanager.com')
      .replace(/(^|;)\s*connect-src [^;]+/,'$& https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com')
      .replace(/(^|;)\s*img-src [^;]+/,'$& https://*.google-analytics.com https://www.googletagmanager.com'))
  }
  headers.delete('ETag')
  headers.delete('Last-Modified')
  headers.set('Cache-Control',launchEmail?'no-store':'public, max-age=60')
  if (launchEmail) headers.set('X-Robots-Tag','noindex, nofollow')
  return new Response(request.method==='HEAD' ? null : output.body,{headers})
}

function escapeAttribute(value:string) {
  return value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
