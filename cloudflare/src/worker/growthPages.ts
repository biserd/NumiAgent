import { all,one,digest,type Env } from './core'
import { guidePath,guideSchema } from '../shared/guides'
import type { GrowthPage } from '../shared/growth'
import { canonicalOrigin } from '../web/sitePages'

const paths=['/scan','/es','/es/identificar','/reference']
const home={href:'/',label:'Home'}
const reference={href:'/reference',label:'Field guide'}
const spanish={href:'/es',label:'Inicio'}
type Link={path:string;title:string}
type Row={record:string;approved_on:string}
async function page(env:Env,path:string):Promise<GrowthPage|undefined> {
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
    const links=await all<Link>(env,'SELECT path,title FROM growth_guides ORDER BY category,title')
    return {title:'Coin and banknote field guide',language:'en',crumbs:[home,reference],links,
      description:'Compare both sides of a piece, read mint marks and check the evidence before choosing a date or variety.'}
  }
  const row=await one<Row>(env,'SELECT record,approved_on FROM growth_guides WHERE path=?',path)
  if(!row) return
  const g=guideSchema.parse(JSON.parse(row.record))
  if(guidePath(g)!==path) return
  const links=await all<Link>(env,`SELECT path,title FROM growth_guides WHERE path<>?
    ORDER BY category=? DESC,json_extract(record,'$.denomination')=? DESC,title LIMIT 4`,path,g.category,g.denomination)
  return {title:g.title,description:g.summary,language:'en',guide:g,links,reviewed:row.approved_on,
    crumbs:[home,reference,{href:path,label:g.keyword}]}
}

export async function growthRoute(request:Request,url:URL,env:Env,ctx:ExecutionContext,
  render:(data:GrowthPage)=>Promise<Response|undefined>) {
  const path=url.pathname.replace(/\/+$/,'')
  const image=/^\/reference\/images\/([a-f0-9]{64})\.png$/.exec(path)?.[1]
  const sitemap=path==='/sitemap.xml'
  if(!paths.includes(path) && !sitemap && !image && !/^\/reference\/(us-coins|world-coins|ancient-coins|banknotes)\/[a-z0-9-]{1,80}$/.test(path)) return
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
  if(path!==url.pathname) return Response.redirect(url.origin+path+url.search,308)
  // Only canonical public assets. Never cache collection data or a request-specific shell.
  const cache=env.APP_MODE==='production'?await caches.open('numiagent-reference-v1'):undefined
  const key=new Request(url.origin+path)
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
    }else if(sitemap){
      const base=await env.ASSETS.fetch(new URL(path,env.APP_ORIGIN))
      if(!base.ok) throw Error('Missing static sitemap')
      const links=await all<{path:string;approved_on:string}>(env,'SELECT path,approved_on FROM growth_guides ORDER BY path')
      const extra=[...paths.map(p=>({path:p,approved_on:''})),...links].map(row=>{
        if(!/^\/[a-z0-9/-]+$/.test(row.path)||row.approved_on && !/^\d{4}-\d\d-\d\d$/.test(row.approved_on)) throw Error('Invalid sitemap entry')
        return '<url><loc>'+canonicalOrigin+row.path+'</loc>'+(row.approved_on?'<lastmod>'+row.approved_on+'</lastmod>':'')+'</url>'
      }).join('')
      response=new Response((await base.text()).replace('</urlset>',extra+'</urlset>'),{headers:{'Content-Type':'application/xml; charset=utf-8'}})
    }else{
      const data=await page(env,path)
      if(!data) return new Response('Reference unavailable',{status:404,headers:{'X-Robots-Tag':'noindex'}})
      response=await render(data)
    }
    if(!response) return
    response.headers.set('Cache-Control','public, max-age=60, s-maxage=300')
    if(cache && response.ok && request.method==='GET') ctx.waitUntil(cache.put(key,response.clone()))
  }
  return request.method==='HEAD'?new Response(null,{headers:response.headers,status:response.status}):response
}
