import { z } from 'zod'
import type { Env } from './core'

const segment=z.string().trim().min(1).max(250)
const number=z.number().finite().nonnegative()
const keywords=z.object({keyword:segment,position:number,url:z.url({protocol:/^https$/}),region_queries_count:number.nullable(),difficulty:number.nullish()})
const pages=z.object({url:z.url({protocol:/^https$/}),keywords:number,traffic:number})
const purchase=z.object({name:segment,price_formatted:segment,subscription_period:segment.nullish(),currency:segment.nullish()})
const themes={
  accuracy:/accura|wrong|incorrect|misident|mismatch/i,
  price:/cost|price|expensive|charg|refund/i,
  trial:/trial|cancel|subscription|renew/i,
  scanning:/photo|camera|focus|light|scann/i,
  inventory:/collection|export|catalog|backup/i,
  valuation:/value|sold|auction|worth/i
}
type Signal={key:string;value:string;score:number;action:string;evidence:string}
type Job={domain:string;provider:string;capability:string;options:Record<string,unknown>;credits:number}
export const jobs:Job[]=[
  ...['coinoscope.com','numista.com'].flatMap(domain=>
    ['domains/keywords','domains/top-pages'].map(capability=>({domain,provider:'serpstat',capability,
      options:{domain,se:'g_us',size:10},credits:1}))),
  ...[['coinoscope.com','1329237590'],['apps.apple.com/us/app/id1634551626','1634551626']].flatMap(([domain,app_id])=>
    ['apps/app','apps/reviews'].map(capability=>({domain,provider:'apps-apple-com',capability,
      options:{app_id,country:'us'},credits:5})))
]
// Keep only a public price or page, a rank, or a count by theme. No review text or authors.
export function signals(job:Job,input:unknown):Signal[] {
  const rows=()=>z.object({result:z.object({data:z.array(z.unknown()).max(10)})}).parse(input).result.data
  const store='https://apps.apple.com/us/app/id'+job.options.app_id
  switch(job.capability){
    case 'domains/keywords':
      return rows().map(row=>{
        const k=keywords.parse(row)
        const score=Math.round(10*Math.log10(1+(k.region_queries_count??0))+(k.position<=10?10:0)
          +(/identif|coin|banknote|moneda/i.test(k.keyword)?10:0)-(k.difficulty??50)/5)
        return {key:k.keyword.toLowerCase(),value:JSON.stringify(k),score,
          action:'Check search intent and existing coverage for “'+k.keyword+'”',evidence:k.url}
      })
    case 'domains/top-pages':
      return rows().map(row=>{
        const p=pages.parse(row)
        return {key:p.url,value:JSON.stringify(p),score:Math.round(7*Math.log10(1+p.traffic)),
          action:'Compare top page with our free tools and guides',evidence:p.url}
      })
    case 'apps/app': {
      const app=z.object({name:segment,app_id:z.string(),in_app_purchases:z.array(purchase),price:z.object({
        formatted:segment.nullish(),currency:segment.nullish(),amount:number.nullish()}).nullish()}).parse(input)
      if(app.app_id!==job.options.app_id) throw Error('Unexpected listing')
      app.in_app_purchases.sort((a,b)=>a.name.localeCompare(b.name))
      return [{key:app.app_id,value:JSON.stringify(app),score:22,action:'Review public plans and renewal language for '+app.name,evidence:store}]
    }
    case 'apps/reviews': {
      const data=z.object({app_id:z.string(),reviews:z.array(z.object({title:z.string().nullish(),body:z.string(),rating:number})).max(10)}).parse(input)
      if(data.app_id!==job.options.app_id) throw Error('Unexpected reviews')
      return Object.entries(themes).map(([key,re])=>{
        const mentions=data.reviews.filter(r=>re.test((r.title??'')+' '+r.body))
        const low=mentions.filter(r=>r.rating<=2).length
        return {key,value:JSON.stringify({sample:data.reviews.length,mentions:mentions.length,low}),score:mentions.length*2+low*7,
          action:'Investigate '+key+' friction in our own usability tests',evidence:store}
      })
    }
    default: throw Error('Unsupported capability')
  }
}
export function changes(before:Signal[],after:Signal[]){
  const old=new Map(before.map(s=>[s.key,s.value]))
  const current=new Set(after.map(s=>s.key))
  return {updated:after.filter(s=>old.get(s.key)!==s.value),removed:before.filter(s=>!current.has(s.key)).map(s=>s.key)}
}
const envelope=z.object({success:z.literal(true),data:z.object({creditsCost:number.int(),alexandria:z.array(
  z.object({provider:z.string(),capability:z.string(),data:z.unknown(),error:z.nullish(z.unknown())})
).length(1)})})

export async function research(env:Pick<Env,'DB'|'FIRECRAWL_API_KEY'|'RESEARCH_WEEKLY_CREDITS'|'APP_MODE'>,date:Date,http:typeof fetch=fetch,rotate=false) {
  const budget=Number(env.RESEARCH_WEEKLY_CREDITS??0)
  if(!env.FIRECRAWL_API_KEY||!Number.isSafeInteger(budget)||budget<1) return
  const monday=new Date(date)
  monday.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7)
  const week=monday.toISOString().slice(0,10)
  const db=env.DB
  const pool=['numista.com','pcgs.com','ngccoin.com','coinidentifier.com']
  const alternate=pool[Math.floor(monday.getTime()/604800000)%pool.length]
  const tasks=rotate?jobs.map(j=>j.domain==='numista.com'?{...j,domain:alternate,options:{...j.options,domain:alternate}}:j):jobs
  for(const job of tasks){
    const {domain,provider,capability,options,credits}=job
    const query=provider+':'+capability+':'+domain
    // One atomic reservation per UTC week and capability, including failed and concurrent invocations.
    const claim=await db.prepare(`INSERT OR IGNORE INTO growth_research(week,query,domain,capability,reserved,state)
      SELECT ?,?,?,?,?,'running' WHERE
      COALESCE((SELECT SUM(max(reserved,coalesce(billed,0))) FROM growth_research WHERE week=?),0)+?<=?
      AND NOT EXISTS(SELECT 1 FROM growth_research WHERE week=? AND state='overrun')`)
      .bind(week,query,domain,capability,credits,week,credits,budget,week).run()
    if(!claim.meta.changes) continue
    let cost:number|null=null
    try {
      const response=await http('https://api.firecrawl.dev/v2/scrape',{method:'POST',redirect:'manual',
        headers:{Authorization:'Bearer '+env.FIRECRAWL_API_KEY,'Content-Type':'application/json',
          'x-request-id':['numi',env.APP_MODE,week,tasks.indexOf(job)].join('-')},
        body:JSON.stringify({alexandria:[{provider,capability,options}],timeout:18000}),signal:AbortSignal.timeout(25000)})
      if(!response.ok) throw Error('Provider unavailable')
      const {data}=envelope.parse(await response.json())
      cost=data.creditsCost
      if(cost>credits) throw Error('Price changed')
      const result=data.alexandria[0]
      if(result.error||result.provider!==provider||result.capability!==capability) throw Error('Invalid response')
      const next=signals(job,result.data)
      const previous=await db.prepare("SELECT snapshot FROM growth_research WHERE query=? AND state='done' AND week<? ORDER BY week DESC LIMIT 1")
        .bind(query,week).first<{snapshot:string}>()
      const delta=changes(previous?JSON.parse(previous.snapshot):[],next)
      const update=db.prepare("UPDATE growth_research SET state='done',billed=?,snapshot=?,delta=? WHERE week=? AND query=?")
        .bind(cost,JSON.stringify(next),JSON.stringify({updated:delta.updated.map(s=>s.key),removed:delta.removed}),week,query)
      await db.batch([update,...delta.updated.filter(s=>s.score>0).map(s=>db.prepare(`INSERT INTO growth_backlog
        (key,domain,opportunity,score,week,evidence) VALUES(?,?,?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET score=excluded.score,week=excluded.week,evidence=excluded.evidence,opportunity=excluded.opportunity`)
        .bind(query+':'+s.key,domain,s.action,s.score,week,s.evidence))])
    }catch{
      const over=cost!==null&&cost>credits
      await db.prepare('UPDATE growth_research SET state=?,billed=? WHERE week=? AND query=?').bind(over?'overrun':'failed',cost,week,query).run()
      console.warn('Growth research stopped',{week,domain,capability,over})
      if(over||cost===null) break
    }
  }
}
