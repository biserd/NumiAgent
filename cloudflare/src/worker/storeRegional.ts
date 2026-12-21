import {z} from 'zod'
import {all,one,run,type Env} from './core'
import {dayKey,monday} from '../shared/learning'
import {controls} from './learning'
import {keywordAuth,KeywordFailure,reserve,settle} from './growthSources'
import {markets,nativeWords,storeIntent,type Market} from './storeMarkets'

// Apple Labs only supports US English. These are independent search probes,
// based on local catalog and storefront language, never estimates of demand.
export const probes={
  es:['identificar monedas','colección de monedas','numismática','monedas antiguas','colección de pesetas',
      'monedas conmemorativas de 2 euros','catálogo de monedas','colección de billetes'],
  mx:['identificar monedas','monedas mexicanas','numismática','monedas antiguas','monedas de 20 pesos',
      'colección de centavos','álbum de monedas','billetes mexicanos'],
  br:['identificar moedas','coleção de moedas brasileiras','numismática','moedas antigas','moedas de 1 real',
      'moedas comemorativas','catálogo de moedas','coleção de cédulas']
} satisfies Record<Exclude<Market,'us'>,string[]>
type Region=keyof typeof probes
const regions=Object.keys(probes) as Region[]
const localPeers={es:['6829004251','6812968780','687740467'],mx:['6795180725','6838805250','6783875598'],br:['6833163279','6761312456','6737556879']}
const own='6835208218'
const base='https://api.dataforseo.com/v3/'
const endpoint='app_data/apple/app_searches/'
const headers=(env:Env)=>({Authorization:keywordAuth(env.GROWTH_DATAFORSEO_BASIC!),'Content-Type':'application/json'})
const tariff=z.array(z.object({cost_type:z.literal('per_request'),cost:z.number().nonnegative()})).length(1)
const accepted=z.object({status_code:z.literal(20000),cost:z.number().nonnegative(),tasks:z.array(z.object({
  id:z.string().regex(/^[a-f0-9-]{36}$/i),status_code:z.literal(20100),
  data:z.object({keyword:z.string(),location_code:z.number(),language_code:z.string()})
}))})
const completed=z.object({keyword:z.string(),location_code:z.number(),language_code:z.string(),
  items:z.array(z.object({type:z.string(),app_id:z.string().optional(),rank_absolute:z.number().int().positive().optional()})).max(100).nullable()})

async function active(env:Env){
  if(env.APP_MODE!=='production'||!env.GROWTH_DATAFORSEO_BASIC)return false
  const policy=await controls(env)
  return policy&&!policy.paused&&policy.mode>=2
}

export async function researchRegional(env:Env,time:number,http:typeof fetch=fetch){
  if(!await active(env))return 'Disabled'
  const week=monday(time)
  const id='aso-native-search:'+week
  if(await one(env,'SELECT 1 FROM engine_spend WHERE id=?',id))return pollRegional(env,time,http)
  const opts={headers:headers(env),redirect:'manual' as const}
  const rate=await http(base+'appendix/user_data',{...opts,signal:AbortSignal.timeout(15000)})
  if(!rate.ok)throw new KeywordFailure('Cannot verify App Data rates')
  const account=await rate.json<{status_code:number;tasks?:{status_code:number;result?:{price?:{app_data?:{app_searches?:{
    task_post?:{priority_normal?:unknown};task_get?:{advanced?:{priority_normal?:unknown}}
  }}}}[]}[]}>()
  const prices=account.tasks?.[0]?.result?.[0]?.price?.app_data?.app_searches
  const post=tariff.safeParse(prices?.task_post?.priority_normal),get=tariff.safeParse(prices?.task_get?.advanced?.priority_normal)
  if(account.status_code!==20000||account.tasks?.[0]?.status_code!==20000||!post.success||post.data[0].cost>.0012||
     !get.success||get.data[0].cost!==0)throw new KeywordFailure('App Data pricing changed. Research paused.')
  const entries=regions.flatMap(m=>probes[m].map(keyword=>({m,keyword})))
  if(entries.length>24||entries.some(({m,keyword})=>!nativeWords(m,keyword).length))throw new KeywordFailure('Check regional terms')
  const payload=entries.map(({m,keyword})=>({keyword,language_code:markets[m].language,location_code:markets[m].location,priority:1,depth:100}))
  const cap=1200*entries.length
  if(!await active(env)||!await reserve(env,'dataforseo',id,cap,'USD micros',time))return 'Reserved or budget limited'
  let charged=false
  try{
    const r=await http(base+endpoint+'task_post',{...opts,method:'POST',body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)})
    if(!r.ok)throw Error()
    const receipt=accepted.parse(await r.json())
    const units=Math.ceil(receipt.cost*1e6-1e-8)
    await settle(env,id,units)
    charged=true
    if(units>cap||receipt.tasks.length!==entries.length||new Set(receipt.tasks.map(t=>t.id)).size!==entries.length)throw Error()
    const batch=entries.map(({m,keyword})=>{
      const task=receipt.tasks.find(t=>t.data.keyword===keyword&&t.data.location_code===markets[m].location&&t.data.language_code===markets[m].language)
      if(!task)throw Error()
      return env.DB.prepare("INSERT INTO aso_snapshots VALUES(?,?,?,'native_pending',?,0,?)")
        .bind(week,m,keyword,dayKey(time),JSON.stringify([task.id]))
    })
    await env.DB.batch(batch)
    return batch.length+' native searches queued. Results are collected separately.'
  }catch{
    if(!charged)await settle(env,id,null,'failed')
    throw new KeywordFailure('Regional task receipt needs review. No automatic repeat charge.')
  }
}

// One lookup per pending task per cycle. Only store positions of known apps.
// Never model a missing position as a rank or as zero search volume.
export async function pollRegional(env:Env,time:number,http:typeof fetch=fetch){
  if(!await active(env))return 'Disabled'
  const week=monday(time)
  const jobs=await all<{market:Region;app:string;id:string;total:number}>(env,`SELECT market,app,items->>0 id,total FROM aso_snapshots
    WHERE week=? AND kind='native_pending' AND total<8 ORDER BY total,market,app LIMIT 24`,week)
  let count=0
  for(const {market,app:keyword,id,total} of jobs){
    if(!Object.hasOwn(probes,market)||!probes[market].includes(keyword)||!/^[-a-f0-9]{36}$/i.test(id))continue
    const claim=await run(env,"UPDATE aso_snapshots SET total=total+1 WHERE week=? AND market=? AND app=? AND kind='native_pending' AND total=?",week,market,keyword,total)
    if(!claim.meta.changes)continue
    const r=await http(base+endpoint+'task_get/advanced/'+id,{headers:headers(env),redirect:'manual',signal:AbortSignal.timeout(10000)}).catch(()=>null)
    if(!r?.ok)continue
    const response=await r.json<{cost:number;status_code:number;tasks?:{id:string;status_code:number;result?:unknown[]}[]}>().catch(()=>null)
    const t=response?.tasks?.[0]
    if(response?.cost!==0||response.status_code!==20000||t?.id!==id||t.status_code!==20000)continue
    const result=completed.safeParse(t.result?.[0])
    if(!result.success||result.data.keyword!==keyword||result.data.location_code!==markets[market].location||
       result.data.language_code!==markets[market].language)continue
    const ids=new Set([own,'1634551626','1329237590','1551180145','6448227169',...localPeers[market]])
    const rows=(result.data.items??[]).flatMap(item=>{
      if(item.type!=='app_store_search_organic'||!item.app_id||!ids.delete(item.app_id)||!item.rank_absolute)return []
      return [{app:item.app_id,term:keyword,rank:item.rank_absolute,volume:null,intent:storeIntent(keyword)}]
    })
    await run(env,"UPDATE aso_snapshots SET kind='native_rank',items=?,total=?,sampled=? WHERE week=? AND market=? AND app=? AND kind='native_pending'",
      JSON.stringify(rows),rows.length,dayKey(time),week,market,keyword)
    count++
  }
  return count+' of '+jobs.length+' pending search results verified.'
}
