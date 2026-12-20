import {languages,localized,translator,type Dictionary,type Language} from '../shared/locale'
import bundled from '../shared/translations.json'
import {pageDictionary} from './translatePages'
import { render } from '../../dist-server/render.js'
import { discoveryLinks, isReaderPage } from './agentDiscovery'
import { readPublicPage, wantsMarkdown } from './reader'
import { brand, canonicalOrigin, landingSeo, pageBreadcrumbs, sitePages } from '../web/sitePages'
import { appStoreUrl, iosLandingPath, launchEmailPath } from '../web/launch'
import type { Env } from './core'
import type { GrowthPage } from '../shared/growth'

const googleMeasurementId='G-X6DV07YFCJ'

export async function publicPage(request:Request,url:URL,env:Env,growth?:GrowthPage,lang:Language='en') {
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
  const dynamic=growth&&(growth.guide||growth.comparison||growth.revision||growth.posts||path==='/reference')
  const pending=new Set<string>()
  const extra=dynamic?await pageDictionary(env,path,pending):{}
  if(lang!=='en'&&growth&&pending.size){
    // A newly published English edition can arrive before its localized teaser.
    growth={...growth,links:growth.links.filter(l=>!pending.has(l.path)),
      posts:growth.posts?.filter(p=>!pending.has(p.path))}
  }
  if(!extra&&lang!=='en')return new Response(null,{status:302,headers:{Location:url.href,'Cache-Control':'no-store','X-Robots-Tag':'noindex'}})
  const base=bundled as unknown as Dictionary
  const t=translator(lang,base,extra??{})
  const title=t(growth?.posts?page!.seoTitle! : growth ? growth.title+(growth.title.includes(brand)?'':' | '+brand) : page ? page.seoTitle ?? (page.title.includes(brand) ? page.title : page.title+' | '+brand) : launchEmail ? 'NumiAgent launch email' : landingSeo.title)
  const description=t(growth?.description ?? page?.description ?? (launchEmail ? 'Manage your NumiAgent launch notification.' : landingSeo.description))
  const scanner=path==='/scan'||path==='/es/identificar'||path.startsWith('/tools/')||path==='/weekly'
  const analytics=!scanner && !launchEmail && env.APP_MODE==='production' && url.origin===canonicalOrigin
  const appStoreAvailable=env.APP_STORE_AVAILABLE==='true'
  const canonical=canonicalOrigin+localized(path,lang)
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
  for(const item of schema){
    if(item.inLanguage)item.inLanguage=lang
    for(const field of ['name','headline','articleSection'])if(typeof item[field]==='string')item[field]=t(item[field])
    if(item.author)(item.author as {url:string}).url=canonicalOrigin+localized('/about',lang)
  }
  const crumbs=growth?.staticPost?pageBreadcrumbs(path,page):growth?.crumbs ?? pageBreadcrumbs(path,page)
  if (crumbs.length) schema.push({
    '@type':'BreadcrumbList',
    itemListElement:crumbs.map(({href,label},index)=>({'@type':'ListItem',position:index+1,name:t(label),item:canonicalOrigin+localized(href,lang)}))
  })
  const structured=JSON.stringify({'@context':'https://schema.org','@graph':schema}).replace(/</g,'\\u003c')
  const reader=!launchEmail && isReaderPage(path)
  const links=reader?discoveryLinks(env.APP_ORIGIN)+', <'+canonical+'>; rel="canonical"':''
  const fragment=render(path,appStoreAvailable,growth,lang,base,extra??{})
  if(reader && wantsMarkdown(request.headers.get('Accept'))){
    const body=await readPublicPage(await fragment,canonical)
    return new Response(request.method==='HEAD'?null:body,{headers:{
      'Content-Type':'text/markdown; charset=utf-8','Content-Language':lang,'Cache-Control':'public, max-age=60',
      'Vary':'Accept','Link':links,'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox"
    }})
  }
  const [shell,markup]=await Promise.all([env.ASSETS.fetch(new URL('/',env.APP_ORIGIN)),fragment])
  if (!shell.ok) throw new Error('Public HTML shell is unavailable')
  const output=new HTMLRewriter()
    .on('html',{element(el){el.setAttribute('lang',lang)}})
    .on('title',{element(element){element.setInnerContent(title)}})
    .on('meta[name="description"]',{element(element){element.setAttribute('content',description)}})
    .on('link[rel="canonical"]',{element(element){element.setAttribute('href',canonical)}})
    .on('head',{element(element){
      if(reader){
        element.append('<meta name="agent:endpoint" content="'+env.APP_ORIGIN+'/.well-known/search?lang='+lang+'&amp;q={query}">'+
          '<meta name="agent:method" content="GET">'+
          '<meta name="agent:instructions" content="Search public collector guide summaries with short topic keywords. Do not send private details.">'+
          '<link rel="ard" href="/.well-known/ard.json" type="application/json">',{html:true})
      }
      if(extra&&!launchEmail&&path!=='/weekly')for(const language of [...languages,'x-default'] as const){
        const href=localized(path,language==='x-default'?'en':language)
        element.append('<link rel="alternate" hreflang="'+language+'" href="'+canonicalOrigin+href+'">',{html:true})
      }
      const metadata:Record<string,string>={
        'og:site_name':brand,'og:type':article||growth?.guide||growth?.comparison?'article':'website','og:title':title,'og:description':description,
        'og:url':canonical,'og:image':image,'og:image:alt':photo ? photo.alt : path==='/' || growth ? 'NumiAgent collection and identification screens on iPhone and iPad' : page?.image?.alt ?? (collectionImage ?
          'Two worn coins and an illustrated banknote in an archival tray' : 'Illustration of a Roman bronze coin')
      }
      metadata['og:image:alt']=t(metadata['og:image:alt'])
      metadata['og:locale']=lang==='pt-BR'?'pt_BR':lang==='es'?'es_ES':'en_US'
      if(extra&&lang!=='en'&&Object.keys(extra).length)element.append('<script id="page-translations" type="application/json">'+JSON.stringify(extra).replace(/</g,'\\u003c')+'</script>',{html:true})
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
  if(reader){
    headers.append('Vary','Accept')
    headers.set('Link',links+', <'+canonical+'>; rel="alternate"; type="text/markdown"')
  }
  headers.set('Content-Language',lang)
  headers.delete('ETag')
  headers.delete('Last-Modified')
  headers.set('Cache-Control',launchEmail?'no-store':'public, max-age=60')
  if (launchEmail) headers.set('X-Robots-Tag','noindex, nofollow')
  return new Response(request.method==='HEAD' ? null : output.body,{headers})
}

function escapeAttribute(value:string) {
  return value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
