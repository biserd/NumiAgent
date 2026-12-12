import {blogPosts} from '../web/blogPosts'
import { z } from 'zod'
import { boundedBody, digest, fail, isLocal, limit, router, run, sameOrigin, type WebContext } from './core'
import { guestStages,webEvents } from '../shared/growth'
import { identifyImageEvidence,photoImage } from './ingest'

export const growthApi=router()
const event=z.union([
  z.object({event:z.enum(webEvents),article:z.string().max(145).regex(/^\/(blog|reference\/us-coins)\/[a-z0-9-]+$/).optional(),channel:z.enum(['card','guide','tools','spanish','scanner','web']).optional()}).strict(),
  z.object({event:z.literal('guest_visit'),stage:z.enum(guestStages)}).strict()
])
const quotaKey=(c:WebContext)=>digest(new Date().toISOString().slice(0,10)+':'+(c.req.header('CF-Connecting-IP')??'local'))

growthApi.post('/events',async c=>{
  sameOrigin(c)
  if(c.req.header('Sec-GPC')==='1') return c.body(null,204)
  const bytes=await boundedBody(c.req.raw,256)
  let input
  try{input=JSON.parse(new TextDecoder().decode(bytes))}catch{return fail(400,'Invalid event')}
  const parsed=event.safeParse(input)
  if(!parsed.success) return fail(400,'Invalid event')
  await limit(c.env,'growth_events',await quotaKey(c),80,3600)
  const metric=parsed.data.event==='guest_visit'?'ios_'+parsed.data.stage:parsed.data.event
  if('article' in parsed.data&&parsed.data.article&&['visit','scan_start','scan_confirm'].includes(metric)){
    const path=parsed.data.article
    const column=metric==='visit'?'visits':metric==='scan_start'?'starts':'confirms'
    await run(c.env,`INSERT INTO growth_views(day,path,${column}) SELECT date('now'),?,1 WHERE
      ?=1 OR EXISTS(SELECT 1 FROM growth_guides WHERE path=?) OR EXISTS(SELECT 1 FROM growth_calendar WHERE path=? AND state='published')
      ON CONFLICT(day,path) DO UPDATE SET ${column}=${column}+1`,path,Number(blogPosts.some(p=>p.path===path)),path,path)
  }
  if('channel' in parsed.data&&parsed.data.channel)await run(c.env,`INSERT INTO engine_channels VALUES(date('now'),?,?,1)
    ON CONFLICT(day,channel,metric) DO UPDATE SET count=count+1`,parsed.data.channel,metric)
  await run(c.env,`INSERT INTO growth_daily(day,metric,count) VALUES(date('now'),?,1)
    ON CONFLICT(day,metric) DO UPDATE SET count=count+1`,metric)
  return c.body(null,204)
})

// No writes of web scan inputs, results, account or job data. The existing model budget
// also counts any extra transcription passes. Charge attempts before calling inference.
const jpeg=z.base64().max(1400000).min(80)
const photos=z.object({photos:z.array(jpeg).min(1).max(2)}).strict()
growthApi.post('/identify',async c=>{
  sameOrigin(c)
  if(c.req.header('Content-Type')!=='application/json') return fail(415,'Expected JSON')
  const key=await quotaKey(c)
  await limit(c.env,'public_attempt',key,15,3600)
  const bytes=await boundedBody(c.req.raw,2800100)
  let input
  try{input=JSON.parse(new TextDecoder().decode(bytes))}catch{return fail(400,'Invalid photos')}
  const parsed=photos.safeParse(input)
  if(!parsed.success) return fail(400,'Expected one or two photos')
  const images=parsed.data.photos.map(data=>{
    const b=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))
    if(b[0]!==255||b[1]!==216||b[2]!==255||b.at(-2)!==255||b.at(-1)!==217) return fail(415,'Expected JPEG')
    return photoImage(b,'image/jpeg')
  })
  await limit(c.env,'public_scan',key,Number(c.env.PUBLIC_SCAN_PER_DAY??3))
  await limit(c.env,'public_total','global',Number(c.env.PUBLIC_SCAN_GLOBAL??60))
  const candidates=isLocal(c.env)&&c.env.APP_MODE==='test'
    ? [{type:'coin',title:'Synthetic test coin',issuer:'Example',denomination:'Test',year:'1964',confidence:.92}]
    : await identifyImageEvidence(c.env,'public:'+key,images)
  return c.json({matches:candidates.filter(x=>x.confidence>=.55).slice(0,3)
    .map(({type,title,issuer,denomination,year})=>({type,title,issuer,denomination,year}))})
})
