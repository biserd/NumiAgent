import {languages,localized} from '../shared/locale'
import { wantsMarkdown } from './reader'
import {pendingLocales} from './translatePages'
import {servePicture} from './research'
import {currentRevision} from './seoEditions'
import {published} from './publishing'
import {sitePages} from '../web/sitePages'
import { storeLink } from './storeResearch'
import { all,one,digest,type Env } from './core'
import { guidePath,guideSchema } from '../shared/guides'
import type { GrowthPage } from '../shared/growth'
import { canonicalOrigin } from '../web/sitePages'
import { collectorTools,draftTools } from '../shared/collectorTools'
import { firstCenturyRulers } from '../shared/references'
import { enabled } from './weekly'

const publicPaths=['/scan','/reference','/tools',...Object.keys(collectorTools).map(k=>'/tools/'+k)]
const home={href:'/',label:'Home'}
const reference={href:'/reference',label:'Field guide'}
const spanish={href:'/es',label:'Inicio'}
type Link={path:string;title:string}
type Row={record:string;approved_on:string}
async function page(env:Env,path:string):Promise<GrowthPage|undefined> {
  if(sitePages[path]?.article){
    const active=await currentRevision(env,path)
    if(!active)return
    return {staticPost:true,revision:active.copy,title:active.copy.title,description:active.copy.description,language:'en',links:[],crumbs:[]}
  }
  if(path==='/blog'){
    const posts=(await published(env)).map(({article,...meta})=>meta)
    return {title:sitePages[path].title,description:sitePages[path].description,language:'en',crumbs:[home,{href:path,label:'Blog'}],links:[],posts}
  }
  if(path.startsWith('/blog/compare-')){
    const [row]=await published(env,path)
    if(!row)return
    const comparison=JSON.parse(row.article)
    return {title:row.title,description:row.description,language:'en',reviewed:row.date,comparison,
      crumbs:[home,{href:'/blog',label:'Blog'},{href:path,label:comparison.keyword}],
      links:comparison.guides.map(({path,title}:Link)=>({path,title}))}
  }
  const tools={...collectorTools,...(env.APP_MODE==='production'?{}:draftTools)}
  if(path==='/weekly')return {title:'NumiAgent Weekly',language:'en',description:'Collecting tips and a weekly identification challenge. Manage your subscription here.',links:[],crumbs:[]}
  if(path==='/tools')return {title:'Free tools for coin and banknote collectors',language:'en',crumbs:[home,{href:path,label:'Tools'}],
    description:'Identify a piece, build a checklist or export an inventory. Start without an account.',
    links:Object.entries(tools).map(([key,[title]])=>({path:'/tools/'+key,title}))}
  if(path.startsWith('/tools/')){
    const slug=path.split('/')[2]
    const [title,description]=tools[slug]
    const entries=['quiz','composition','mint-marks','checklist'].includes(slug)?
      await all<Row&{path:string}>(env,'SELECT record,path FROM growth_guides ORDER BY title LIMIT 100'):[]
    let hints=entries.map(r=>{
      const g=guideSchema.parse(JSON.parse(r.record))
      return {path:r.path,title:g.title,clue:slug==='mint-marks'?g.front:g.back,check:g.check}
    })
    if(slug==='composition')hints=hints.filter(h=>/metal|silver|clad|copper|steel|zinc/i.test(h.clue+h.check))
    if(slug==='rulers')hints=firstCenturyRulers.map(r=>({title:r.label,clue:r.aliases.join(', '),check:'Nomisma.org · CC BY',path:'https://nomisma.org/id/'+r.id}))
    return {title,description,language:'en',hints,links:hints.map(({path,title})=>({path,title})),
      crumbs:[home,{href:'/tools',label:'Tools'},{href:path,label:title}]}
  }
  if (path==='/es') return {title:'Identifica monedas y billetes con NumiAgent',language:'es',alternate:'/',
    description:'Fotografía las dos caras de una pieza. Revisa una identificación posible y guarda tu colección sin conexión en tu iPhone o iPad, sin crear una cuenta.',crumbs:[],links:[]}
  if (path==='/scan'||path==='/es/identificar') {
    const es=path!=='/scan'
    const title=es?'Identificador de monedas y billetes gratis':'Free coin and banknote scanner'
    return {title,language:es?'es':'en',alternate:es?'/scan':'/es/identificar',links:[],
      description:es?'Sube una o dos fotos de la misma pieza para ver posibles coincidencias. Sin registro.':
        'Identify one coin or banknote from a photo. Add the other side for more detail. Get possible matches without signing up.',
      crumbs:[es?spanish:home,{href:path,label:es?'Identificar':'Scanner'}]}
  }
  if(path==='/reference') {
    const links=await all<Link>(env,'SELECT path,title FROM seo_guides ORDER BY category,title')
    return {title:'Coin and banknote field guide',language:'en',crumbs:[home,reference],links,
      description:'Compare both sides of a piece, read mint marks and check the evidence before choosing a date or variety.'}
  }
  const row=await one<Row>(env,'SELECT record,approved_on FROM seo_guides WHERE path=?',path)
  if(!row) return
  const g=guideSchema.parse(JSON.parse(row.record))
  if(guidePath(g)!==path) return
  const links=await all<Link>(env,`SELECT path,title FROM seo_guides WHERE path<>?
    ORDER BY category=? DESC,json_extract(record,'$.denomination')=? DESC,
    (SELECT weight FROM engine_link_scores s,engine_control c WHERE s.path=seo_guides.path AND c.mode=3 AND c.paused=0) DESC,title LIMIT 4`,path,g.category,g.denomination)
  const inbound=await all<Link>(env,`SELECT DISTINCT rel.path,COALESCE(g.title,json_extract(a.payload,'$.article.research.title'),json_extract(a.payload,'$.article.title'),json_extract(e.payload,'$.revision.title')) title
    FROM research_links rel JOIN json_each(rel.study,'$.links') l
    LEFT JOIN seo_guides g ON g.path=rel.path
    LEFT JOIN growth_calendar a ON a.path=rel.path AND a.kind='article' AND a.state='published'
    LEFT JOIN seo_editions e ON e.path=rel.path AND e.kind='refresh' AND e.state='published'
    WHERE rel.visible=1 AND rel.path<>? AND json_extract(l.value,'$.path')=? ORDER BY rel.path LIMIT 8`,path,path)
  const related=inbound.filter(l=>l.title)
  return {title:g.title,description:g.summary,language:'en',guide:g,links:[...related,...links.filter(l=>!related.some(p=>p.path===l.path))],reviewed:row.approved_on,
    crumbs:[home,reference,{href:path,label:g.keyword}]}
}

export async function growthRoute(request:Request,url:URL,env:Env,ctx:ExecutionContext,
  render:(data:GrowthPage)=>Promise<Response|undefined>) {
  const path=url.pathname.replace(/\/+$/,'')
  const plate=/^\/reference\/plates\/([a-f0-9]{64}\.(?:jpg|png))$/.exec(path)
  if(plate&&['GET','HEAD'].includes(request.method)){
    const result=await servePicture(env,plate[1])
    return request.method==='HEAD'?new Response(null,{status:result.status,headers:result.headers}):result
  }
  const image=/^\/reference\/images\/([a-f0-9]{64})\.png$/.exec(path)?.[1]
  const sitemap=path==='/sitemap.xml'
  const feed=path==='/blog/rss.xml'
  const dynamicBlog=!!sitePages[path]?.article||path==='/blog'||(/^\/blog\/compare-[a-z0-9-]+-and-[a-z0-9-]+$/.test(path)&&!Object.hasOwn(sitePages,path))
  const paths=env.APP_MODE==='production'?[...publicPaths]:[...publicPaths,...Object.keys(draftTools).map(k=>'/tools/'+k)]
  if(path==='/weekly')paths.push(path)
  if(!dynamicBlog && !feed && !paths.includes(path) && !sitemap && !image && !/^\/reference\/(us-coins|world-coins|ancient-coins|banknotes)\/[a-z0-9-]{1,80}$/.test(path)) return
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  if(path!==url.pathname) return Response.redirect(url.origin+path+url.search,308)
  // Only canonical public assets. Never cache collection data or a request-specific shell.
  const mutable=dynamicBlog||path==='/reference'||path.startsWith('/reference/')&&!image
  const cache=env.APP_MODE==='production'&&!mutable&&!feed&&!dynamicBlog&&!sitemap&&path!=='/weekly'&&!wantsMarkdown(request.headers.get('Accept'))
    ?await caches.open('numiagent-reference-i18n-v2'):undefined
  const key=new Request(url.origin+new URL(request.url).pathname)
  let response=await cache?.match(key)
  if(!response){
    if(image){
      const allowed=await one(env,'SELECT 1 FROM growth_guides WHERE image_digest=? LIMIT 1',image)
      if(!allowed) return new Response(null,{status:404})
      const object=await env.PHOTOS.get('editorial/'+image+'.png')
      if(!object) return new Response(null,{status:404})
      const bytes=await object.arrayBuffer()
      if(await digest(bytes)!==image) return new Response(null,{status:503})
      response=new Response(bytes,{headers:{'Content-Type':'image/png'}})
    }else if(feed){
      const base=await env.ASSETS.fetch(new URL(path,env.APP_ORIGIN))
      if(!base.ok)throw Error('Missing blog feed')
      const xml=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      const items=(await published(env)).map(r=>'<item><title>'+xml(r.title)+'</title><link>'+canonicalOrigin+r.path+'</link><guid>'+canonicalOrigin+r.path+
        '</guid><pubDate>'+new Date(r.date).toUTCString()+'</pubDate><description>'+xml(r.description)+'</description></item>').join('')
      response=new Response((await base.text()).replace(/(?=<item>|<\/channel>)/,()=>items),{headers:{'Content-Type':'application/rss+xml; charset=utf-8'}})
    }else if(sitemap){
      const base=await env.ASSETS.fetch(new URL(path,env.APP_ORIGIN))
      if(!base.ok) throw Error('Missing static sitemap')
      const links=await all<{path:string;approved_on:string}>(env,'SELECT path,approved_on FROM seo_guides ORDER BY path')
      for(const r of await published(env))links.push({path:r.path,approved_on:r.date})
      const edits=await all<{path:string;updated:string}>(env,"SELECT path,date(published,'unixepoch') updated FROM seo_editions WHERE kind='refresh' AND state='published' AND approval=id")
      let xml=await base.text()
      for(const edit of edits){
        const link=links.find(l=>l.path===edit.path)
        if(link)link.approved_on=edit.updated
        else if(sitePages[edit.path]?.article){
          const loc='<loc>'+canonicalOrigin+edit.path+'</loc>'
          xml=xml.replace(/<url>[\s\S]*?<\/url>/g,row=>row.includes(loc)?row.replace(/<lastmod>.*?<\/lastmod>/,'').replace(loc,loc+'<lastmod>'+edit.updated+'</lastmod>'):row)
        }
      }
      const extra=[...paths.map(p=>({path:p,approved_on:''})),...links].map(row=>{
        if(!/^\/[a-z0-9/-]+$/.test(row.path)||row.approved_on && !/^\d{4}-\d\d-\d\d$/.test(row.approved_on)) throw Error('Invalid sitemap entry')
        return '<url><loc>'+canonicalOrigin+row.path+'</loc>'+(row.approved_on?'<lastmod>'+row.approved_on+'</lastmod>':'')+'</url>'
      }).join('')
      const waiting=await pendingLocales(env)
      const sitemap=xml.replace('</urlset>',extra+'</urlset>').replace(/<url><loc>https:\/\/numiagent\.com(\/[^<]*)<\/loc>([\s\S]*?)<\/url>/g,
        (row,path,tail)=>waiting.has(path)?row:languages.map(lang=>'<url><loc>'+canonicalOrigin+localized(path,lang)+'</loc>'+tail+'</url>').join(''))
      response=new Response(sitemap,{headers:{'Content-Type':'application/xml; charset=utf-8'}})
    }else{
      const data=await page(env,path)
      if(!data&&sitePages[path]?.article)return
      if(!data) return new Response('Reference unavailable',{status:404,headers:{'X-Robots-Tag':'noindex'}})
      if(data.guide||data.comparison){
        const active=await currentRevision(env,path)
        if(active){
          data.revision=active.copy;data.title=active.copy.title;data.description=active.copy.description
        }
      }
      data.weekly=enabled(env)
      const channel=path.startsWith('/tools')?'tools':data.guide?'guide':data.language==='es'?'es':'scanner'
      data.campaign=await storeLink(env,path,channel)
      response=await render(data)
    }
    if(!response) return
    response.headers.set('Cache-Control',path==='/weekly'||mutable||sitemap||feed?'no-store':'public, max-age=60, s-maxage=300')
    if(path==='/weekly')response.headers.set('X-Robots-Tag','noindex, nofollow')
    if(cache && response.ok && request.method==='GET') ctx.waitUntil(cache.put(key,response.clone()))
  }
  return request.method==='HEAD'?new Response(null,{headers:response.headers,status:response.status}):response
}
