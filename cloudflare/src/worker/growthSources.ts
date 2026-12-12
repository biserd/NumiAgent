import {SignJWT,importPKCS8} from 'jose'
import {z} from 'zod'
import {all,one,run,type Env} from './core'
import {dayKey,monday,safePage,safeQuery,normal} from '../shared/learning'

const quotas=z.record(z.string(),z.tuple([z.number().int().nonnegative(),z.number().int().nonnegative(),z.number().int().nonnegative()]))
export function limits(env:Env) {
  const free:[number,number,number]=[4,28,124]
  const weekly=Number(env.RESEARCH_WEEKLY_CREDITS??0)
  const config=quotas.parse(JSON.parse(env.GROWTH_LIMITS||'{}'))
  const caps:Record<string,number[]>={google:free,bing:free,apple:free,firecrawl:[weekly,weekly,weekly*5],...config}
  caps.firecrawl=caps.firecrawl.map((n,i)=>Math.min(n,weekly*(i===2?5:1)))
  return caps
}
export async function reserve(env:Env,provider:string,id:string,units:number,unit:string,time:number){
  const cap=limits(env)[provider]
  if(!cap||!Number.isSafeInteger(units)||units<1)return false
  const day=dayKey(time)
  const windows=[day,monday(time),day.slice(0,8)+'01']
  const clause=windows.map(()=>`(SELECT coalesce(sum(max(units,coalesce(actual,0))),0) FROM engine_spend WHERE provider=? AND day>=?)+?<=?`).join(' AND ')
  const check=await run(env,`INSERT OR IGNORE INTO engine_spend SELECT ?,?,?,?,?,?,?
    WHERE EXISTS(SELECT 1 FROM engine_control WHERE paused=0) AND ${clause}
    AND NOT EXISTS(SELECT 1 FROM engine_spend WHERE provider=? AND state='overrun' AND day>=?)`,
    id,provider,day,units,null,unit,'reserved',...windows.flatMap((w,i)=>[provider,w,units,cap[i]]),provider,windows[2])
  return !!check.meta.changes
}
export async function settle(env:Env,id:string,actual:number|null,state='done'){
  await run(env,`UPDATE engine_spend SET actual=?,state=CASE WHEN ?>units THEN 'overrun' ELSE ? END WHERE id=?`,actual,actual,state,id)
}
export function connections(env:Env) {
  return {firecrawl:!!env.FIRECRAWL_API_KEY,searchConsole:!!env.GROWTH_GOOGLE_OAUTH,
    ga4:!!(env.GROWTH_GOOGLE_OAUTH&&env.GROWTH_GA_PROPERTY),apple:!!env.GROWTH_APPLE,
    bing:!!env.GROWTH_BING_KEY,dataforseo:!!env.GROWTH_DATAFORSEO_BASIC,
    campaignLinks:!!env.GROWTH_APPLE_PROVIDER,mail:!!(env.GROWTH_WEEKLY==='approved'&&env.GROWTH_MAIL_SECRET&&env.GROWTH_MAIL_EVENTS&&env.EMAIL),
    social:!!(env.GROWTH_SOCIAL_WEBHOOK&&env.GROWTH_SOCIAL_TOKEN)}
}
async function get(url:string,init:RequestInit={}){
  const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error('Reporting provider unavailable')
  return r.json<unknown>()
}
const num=z.coerce.number().finite().nonnegative()
const gRow=z.object({keys:z.array(z.string()).optional(),clicks:num,impressions:num,position:num})
const gData=z.object({rows:z.array(gRow).default([])})
const count=(env:Env,day:string,metric:string,n:number)=>env.DB.prepare(`INSERT INTO growth_daily VALUES(?,?,?)
  ON CONFLICT(day,metric) DO UPDATE SET count=excluded.count`).bind(day,metric,n)
const search=(env:Env,source:string,day:string,q:string,path:string,clicks:number|null,imp:number|null,pos:number|null,volume:number|null,country:string)=>
  env.DB.prepare('INSERT OR REPLACE INTO engine_search VALUES(?,?,?,?,?,?,?,?,?)').bind(source,day,q,path,clicks,imp,pos,volume,country)
async function google(env:Env,day:string){
  const cfg=z.object({client_id:z.string(),client_secret:z.string(),refresh_token:z.string(),site:z.enum(['sc-domain:numiagent.com','https://numiagent.com/'])}).parse(JSON.parse(env.GROWTH_GOOGLE_OAUTH!))
  const {access_token}=z.object({access_token:z.string()}).parse(await get('https://oauth2.googleapis.com/token',{method:'POST',
    body:new URLSearchParams({client_id:cfg.client_id,client_secret:cfg.client_secret,refresh_token:cfg.refresh_token,grant_type:'refresh_token'})}))
  const post=(url:string,payload:unknown)=>get(url,{method:'POST',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const analytics='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(cfg.site)+'/searchAnalytics/query'
  const total=gData.parse(await post(analytics,{startDate:day,endDate:day})).rows[0]
  if(total)await env.DB.batch([count(env,day,'search_clicks',total.clicks),count(env,day,'search_impressions',total.impressions)])
  const detail=gData.parse(await post(analytics,{startDate:day,endDate:day,dimensions:['page','query','country'],rowLimit:250}))
  const sql=[]
  for(const row of detail.rows){
    const [page,q,country]=row.keys??[]
    if(!page||!q||!safeQuery(q)||row.impressions<5||!/^https:\/\/numiagent\.com\//.test(page))continue
    const path=new URL(page).pathname
    if(safePage(path))sql.push(search(env,'Google',day,normal(q),path,row.clicks,row.impressions,row.position,null,country))
  }
  for(let i=0;i<sql.length;i+=30)await env.DB.batch(sql.slice(i,i+30))
  if(env.GROWTH_GA_PROPERTY&&/^\d+$/.test(env.GROWTH_GA_PROPERTY)){
    const report=await post('https://analyticsdata.googleapis.com/v1beta/properties/'+env.GROWTH_GA_PROPERTY+':runReport',
      {dateRanges:[{startDate:day,endDate:day}],metrics:[{name:'sessions'}],
        dimensionFilter:{filter:{fieldName:'sessionDefaultChannelGroup',stringFilter:{value:'Organic Search',matchType:'EXACT'}}}})
    const n=z.object({rows:z.array(z.object({metricValues:z.array(z.object({value:num}))})).optional()}).parse(report).rows?.[0]?.metricValues[0]?.value
    if(n!==undefined)await count(env,day,'ga_organic_sessions',n).run()
  }
}
async function bing(env:Env,day:string){
  const data=await get('https://www.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=https%3A%2F%2Fnumiagent.com%2F&apikey='+encodeURIComponent(env.GROWTH_BING_KEY!))
  const rows=z.object({d:z.array(z.object({Query:z.string(),Clicks:num,Impressions:num,AvgImpressionPosition:num}))}).parse(data).d
  const commands=rows.filter(r=>r.Impressions>=5&&safeQuery(r.Query)).slice(0,40)
    .map(r=>search(env,'Bing snapshot',day,normal(r.Query),'',r.Clicks,r.Impressions,r.AvgImpressionPosition,null,'all'))
  if(commands.length)await env.DB.batch(commands)
}
export function parseDownloads(tsv:string) {
  const [head,...lines]=tsv.trim().split(/\r?\n/)
  const keys=head.replace(/^\uFEFF/,'').split('\t')
  const columns=['Date','App Apple Identifier','Download Type','Counts'].map(k=>keys.indexOf(k))
  if(columns.some(c=>c<0))throw Error('Review Apple column contract')
  const days=new Map<string,number>()
  for(const line of lines){
    const fields=line.split('\t')
    const [day,app,type,n]=columns.map(c=>fields[c])
    if(app!=='6835208218'||!/^\d{4}-\d\d-\d\d$/.test(day)||!/^first.time download$/i.test(type))continue
    days.set(day,(days.get(day)??0)+num.int().parse(n))
  }
  return days
}
async function apple(env:Env,time:number){
  const cfg=z.object({keyId:z.string(),issuer:z.string(),privateKey:z.string(),reportId:z.string().regex(/^[a-zA-Z0-9_-]+$/)}).parse(JSON.parse(env.GROWTH_APPLE!))
  const jwt=await new SignJWT({}).setProtectedHeader({kid:cfg.keyId,alg:'ES256',typ:'JWT'}).setIssuer(cfg.issuer)
    .setAudience('appstoreconnect-v1').setIssuedAt().setExpirationTime('10m').sign(await importPKCS8(cfg.privateKey,'ES256'))
  const list=async(path:string)=>z.object({data:z.array(z.object({id:z.string(),attributes:z.record(z.string(),z.unknown())})),
    links:z.object({next:z.string().nullish()}).optional()}).parse(await get('https://api.appstoreconnect.apple.com/v1/'+path,{headers:{Authorization:'Bearer '+jwt}}))
  for(let offset=1;offset<=3;offset++){
    const date=dayKey(time-offset*86400)
    const instances=await list('analyticsReports/'+cfg.reportId+'/instances?filter[granularity]=DAILY&filter[processingDate]='+date)
    if(instances.links?.next)throw Error('Incomplete instance')
    for(const i of instances.data){
      if(await one(env,"SELECT id FROM engine_audit WHERE action='apple-import' AND subject=?",i.id))continue
      const segments=await list('analyticsReportInstances/'+encodeURIComponent(i.id)+'/segments')
      if(segments.links?.next||!segments.data.length||segments.data.length>8)throw Error('Incomplete segments')
      const totals=new Map<string,number>()
      for(const {attributes} of segments.data){
        const url=new URL(String(attributes.url))
        if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('Invalid segment location')
        // Signed location from Apple. Never forward App Store credentials to segment storage.
        const file=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)})
        if(!file.ok||!file.body||Number(attributes.sizeInBytes)>8000000)throw Error('Segment unavailable')
        const text=await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).text()
        for(const [d,n] of parseDownloads(text))totals.set(d,n+(totals.get(d)??0)+n)
      }
      await env.DB.batch([...Array.from(totals,([d,n])=>count(env,d,'downloads',n)),
        env.DB.prepare("INSERT INTO engine_audit(actor,action,subject,evidence) VALUES('engine','apple-import',?,'{}')").bind(i.id)])
    }
  }
}
export async function collect(env:Env,provider:string,time:number){
  const day=dayKey(time),id=provider+':'+day
  const paid=provider==='dataforseo'
  const units=paid?limits(env).dataforseo?.[0]:1
  if(!units||!await reserve(env,provider,id,units,paid?'USD micros':'syncs',time))return 'Cached or budget unavailable'
  let actual:number|null=null
  try{
    if(provider==='google')await google(env,dayKey(time-3*86400))
    if(provider==='apple')await apple(env,time)
    if(provider==='bing')await bing(env,day)
    if(paid){
      const keywords=await all<{topic:string}>(env,'SELECT topic FROM engine_ideas ORDER BY score DESC LIMIT 20')
      if(!keywords.length){await settle(env,id,0,'empty');return 'Waiting for topics'}
      const response=await get('https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live/',{
        method:'POST',headers:{Authorization:'Basic '+env.GROWTH_DATAFORSEO_BASIC,'Content-Type':'application/json'},
        body:JSON.stringify([{keywords:keywords.map(x=>x.topic),location_code:2840,language_code:'en'}])})
      const result=z.object({cost:num,tasks:z.array(z.object({result:z.array(z.object({keyword:z.string(),search_volume:num.nullable()}))}))}).parse(response)
      actual=Math.ceil(result.cost*1e6)
      const rows=result.tasks[0].result.filter(r=>safeQuery(r.keyword)).map(r=>search(env,'DataForSEO',day,normal(r.keyword),'',null,null,null,r.search_volume,'us'))
      if(rows.length)await env.DB.batch(rows)
    }
    await settle(env,id,actual??1)
    return 'Synced '+provider
  }catch{await settle(env,id,actual,'failed');throw Error('Source failed')}
}
