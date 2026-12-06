import jpeg from 'jpeg-js'
import { z } from 'zod'
import { all, body, boundedBody, digest, fail, limit, now, one, router, run, token } from './core.ts'
import type { Env } from './core.ts'
import { id } from '../shared/domain.ts'
import { sourceLink } from './visualSearch.ts'

const root='https://api.dataforseo.com/v3/serp/google/search_by_image'
const lifetime=600
const allowedSources=[
  ['numismatics.org', /\/(?:ocre|crro)\/id\/|\/collection\//],
  ['wildwinds.com', /^\/coins\//],
  ['cngcoins.com', /^\/(?:Coin|Lot)\.aspx$/i],
  ['numista.com', /^\/(?:catalogue\/pieces)?\d+\.?(?:html)?\/?$/],
  ['bankofcanadamuseum.ca', /^\/collection\/artefact\/view\//],
  ['britishmuseum.org', /^\/collection\/object\//],
  ['collections.rom.on.ca', /^\/objects\//],
  ['baldwin.co.uk', /^\/product\//],
  ['rarecoinsmelbourne.com.au', /^\/product\//],
  ['millerancients.com', /^\/product\//]
] as const
const task = z.object({
  id:z.string().regex(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i),status_code:z.number(),
  result:z.array(z.object({items:z.array(z.object({
    type:z.string(),url:z.string().nullish(),title:z.string().nullish(),
    items:z.array(z.object({url:z.string().nullish(),alt:z.string().nullish()})).optional()
  })).nullish()})).nullish()
})
const response=z.object({status_code:z.literal(20000),tasks:z.tuple([task])})
type Match={url:string;label:string}
type Search={id:string;user_id:string;item_id:string;image_ticket:string;photo_ids:string;expires:number;provider_id:string|null;result:string|null}
type Photo={id:string;mime:string}
const ownedPhotos = `
  SELECT p.id,p.mime FROM item_photos ip JOIN photos p ON p.id=ip.photo_id AND p.user_id=ip.user_id
    WHERE ip.user_id=? AND ip.item_id=? AND p.state<>'uploading'
    ORDER BY CASE ip.side WHEN 'obverse' THEN 0 WHEN 'reverse' THEN 1 ELSE 2 END,p.id
`
export const lensEnabled=(env:Env)=>env.APP_MODE==='staging' && !!env.DATAFORSEO_BASIC?.trim()
export async function lensAllowed(env:Env,user:string) {
  if (!lensEnabled(env)) return false
  const row=await one<{external_photo_search:number}>(env,'SELECT external_photo_search FROM users WHERE id=? AND deleting=0',user)
  return row?.external_photo_search===1
}

export function lensMatches(result:z.infer<typeof task>['result']):Match[] {
  const matches=new Map<string,Match>()
  for (const entry of result?.[0]?.items ?? []) {
    if (entry.type!=='images') continue
    for (const image of entry.items?.slice(0,15) ?? []) {
      const source=sourceLink(image.url)
      if (!source) continue
      const url=new URL(source)
      if (!allowedSources.some(([host,route])=>
        (url.hostname===host || url.hostname.endsWith('.'+host)) && route.test(url.pathname)
      )) continue
      for(const key of [...url.searchParams.keys()]){
        if(!/^(CoinID|LOT_ID)$/i.test(key))url.searchParams.delete(key)
      }
      if(url.hostname.endsWith('cngcoins.com') && ![...url.searchParams.values()].some(value=>/^\d+$/.test(value)))continue
      url.hash=''
      if(matches.has(url.href) || /replica|reproduction|counterfeit/i.test(url.pathname+' '+(image.alt??'')))continue
      const label=image.alt?.replace(/<[^>]*>/g,'').trim().slice(0,140) || url.hostname.replace(/^www\./,'')
      matches.set(url.href,{url:url.href,label})
      if(matches.size===5)return [...matches.values()]
    }
  }
  return [...matches.values()]
}

async function dataForSeo(env:Env,path:string,method:'GET'|'POST',data?:unknown) {
  const http=await fetch(root+path,{method,redirect:'error',signal:AbortSignal.timeout(12000),
    headers:{Authorization:'Basic '+env.DATAFORSEO_BASIC?.trim(),'Content-Type':'application/json'},
    body:data===undefined?undefined:JSON.stringify(data)})
  if(!http.ok)throw new Error('Lens request was rejected')
  return response.parse(JSON.parse(new TextDecoder().decode(await boundedBody(http,768*1024)))).tasks[0]
}

export const lens = router()
lens.post('/:itemId',async c=>{
  const env=c.env,user=c.get('user').id
  if(!await lensAllowed(env,user))return fail(404,'Visual fallback is unavailable')
  const parsedItem=id.safeParse(c.req.param('itemId'))
  if(!parsedItem.success)return fail(404,'Coin not found')
  const item=parsedItem.data
  const {requestId}=await body(c,z.object({requestId:z.uuid(),consent:z.literal(true)}).strict())
  const specimen=await one<{type:string}>(env,'SELECT type FROM items WHERE id=? AND user_id=?',item,user)
  if(!specimen || specimen.type!=='coin')return fail(404,'Coin not found')
  const previous=await one<Search>(env,'SELECT * FROM lens_searches WHERE id=?',requestId)
  if(previous){
    if(previous.user_id!==user || previous.item_id!==item || previous.expires<=now())return fail(404,'Visual fallback expired')
    return c.json({id:requestId,status:'pending'},202)
  }
  const photos=[...new Map((await all<Photo>(env,ownedPhotos,user,item)).map(photo=>[photo.id,photo])).values()].slice(0,2)
  if(!photos.length || photos.some(photo=>photo.mime!=='image/jpeg'))return fail(400,'Attach one or two JPEG photos to try visual reference search.')
  await limit(env,'lens_create',user,8)
  await limit(env,'lens_create','global',60)
  const ticket=token()
  const created=await run(env,`INSERT OR IGNORE INTO lens_searches
    (id,user_id,item_id,image_ticket,photo_ids,expires) VALUES(?,?,?,?,?,?)`,
    requestId,user,item,await digest(ticket),JSON.stringify(photos.map(photo=>photo.id)),now()+lifetime)
  if(!created.meta.changes)return fail(409,'This visual reference search is already starting.')
  try{
    const imageUrl=new URL('/api/v1/lens-image/'+ticket+'.jpg',env.APP_ORIGIN).href
    const job=await dataForSeo(env,'/task_post','POST',[{image_url:imageUrl,location_code:2840,language_code:'en',depth:20,priority:2}])
    if(job.status_code!==20100)throw new Error('Lens job was not accepted')
    await run(env,'UPDATE lens_searches SET provider_id=? WHERE id=? AND user_id=?',job.id,requestId,user)
  } catch {
    await run(env,'DELETE FROM lens_searches WHERE id=? AND user_id=?',requestId,user)
    return fail(503,'Visual reference search could not start. Try again in a moment.')
  }
  return c.json({id:requestId,status:'pending'},202)
})

lens.get('/:itemId/:searchId',async c=>{
  const env=c.env,user=c.get('user').id
  if(!await lensAllowed(env,user))return fail(404,'Visual fallback is unavailable')
  const search=await one<Search>(env,`SELECT * FROM lens_searches
    WHERE id=? AND item_id=? AND user_id=? AND expires>?`,c.req.param('searchId'),c.req.param('itemId'),user,now())
  if(!search)return fail(404,'Visual fallback expired')
  if(search.result)return c.json({status:'complete',matches:JSON.parse(search.result) as Match[]})
  if(!search.provider_id)return c.json({status:'pending'},202)
  await limit(env,'lens_poll',user,100)
  try{
    const job=await dataForSeo(env,'/task_get/advanced/'+search.provider_id,'GET')
    if(job.status_code===40601 || job.status_code===40602)return c.json({status:'pending'},202)
    if(job.status_code!==20000)return fail(503,'Visual reference search did not finish.')
    const matches=lensMatches(job.result)
    await run(env,"UPDATE lens_searches SET result=?, image_ticket=id, photo_ids='[]' WHERE id=? AND user_id=?",
      JSON.stringify(matches),search.id,user)
    return c.json({status:'complete',matches})
  } catch { return fail(503,'Visual reference search did not finish. You can retry the result check.') }
})

type Pixels={width:number;height:number;data:Uint8Array}
function previewFrame(image:Uint8Array):Pixels {
  const frame=jpeg.decode(image,{useTArray:true,maxResolutionInMP:14,maxMemoryUsageInMB:72})
  const scale=Math.min(1,700/Math.max(frame.width,frame.height))
  const width=Math.max(1,Math.round(frame.width*scale))
  const height=Math.max(1,Math.round(frame.height*scale))
  const data=new Uint8Array(width*height*4)
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const from=(Math.floor(y*frame.height/height)*frame.width+Math.floor(x*frame.width/width))*4
      data.set(frame.data.subarray(from,from+4),(y*width+x)*4)
    }
  }
  return {width,height,data}
}

export function lensPreview(photos:Uint8Array[]) {
  const frames=photos.map(previewFrame)
  const width=frames.reduce((total,frame)=>total+frame.width,0)
  const height=Math.max(...frames.map(frame=>frame.height))
  const data=new Uint8Array(width*height*4).fill(255)
  let left=0
  for(const frame of frames){
    const top=Math.floor((height-frame.height)/2)
    const stride=frame.width*4
    for(let y=0;y<frame.height;y++){
      const from=y*stride
      data.set(frame.data.subarray(from,from+stride),((top+y)*width+left)*4)
    }
    left+=frame.width
  }
  return jpeg.encode({data,width,height},88).data
}

export const lensImage = router()
lensImage.get('/:ticket',async c=>{
  const env=c.env,secret=/^([a-f0-9]{64})\.jpg$/.exec(c.req.param('ticket'))?.[1]
  if(!lensEnabled(env) || !secret)return fail(404,'Image unavailable')
  const search=await one<Search>(env,'SELECT * FROM lens_searches WHERE image_ticket=? AND expires>? AND result IS NULL',
    await digest(secret),now())
  if(!search || !await lensAllowed(env,search.user_id))return fail(404,'Image unavailable')
  await limit(env,'lens_image',search.id,12)
  const ids=JSON.parse(search.photo_ids) as string[]
  const linked=new Set((await all<Photo>(env,ownedPhotos,search.user_id,search.item_id)).map(p=>p.id))
  if(!ids.length || ids.some(photoId=>!linked.has(photoId)))return fail(404,'Image unavailable')
  try{
    const photos=await Promise.all(ids.map(async photoId=>{
      const object=await env.PHOTOS.get(search.user_id+'/'+photoId)
      if(!object || object.size>6*1024*1024)throw new Error('Image unavailable')
      return new Uint8Array(await object.arrayBuffer())
    }))
    const jpg=lensPreview(photos)
    return c.body(new Uint8Array(jpg),200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'})
  }catch{return fail(404,'Image unavailable')}
})

