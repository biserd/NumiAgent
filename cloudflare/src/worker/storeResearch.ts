import {markets,marketCodes,nativeWords,storeIntent,type Market} from './storeMarkets'
export {storeIntent} from './storeMarkets'
import {all,one,run,type Env} from './core'
import {dayKey,monday} from '../shared/learning'
import {controls} from './learning'
import {keywordAuth,KeywordFailure,reserve,settle} from './growthSources'
import {z} from 'zod'

export const apps:Record<string,string>={'6835208218':'NumiAgent','1634551626':'CoinSnap','1329237590':'Coinoscope','1551180145':'LuckyCoin','6448227169':'NoteSnap'}
const own='6835208218'
const organic='keywords_for_app'
const competitors='app_competitors'
const price=z.array(z.object({cost_type:z.string(),cost:z.number().nonnegative()}))
const receipt=z.object({cost:z.number().nonnegative(),status_code:z.literal(20000),tasks:z.array(z.object({
  status_code:z.literal(20000),result:z.array(z.object({total_count:z.number().int().nonnegative(),items:z.array(z.unknown()).max(1000).nullable()})).length(1)
})).length(1)})
const appId=z.string().regex(/^\d{5,13}$/)
const natural=z.number().int().nonnegative()
const term=z.object({keyword_data:z.object({keyword:z.string(),location_code:z.number(),language_code:z.string(),
  keyword_info:z.object({search_volume:natural.nullable()})}),ranked_serp_element:z.object({serp_item:z.object({app_id:appId,rank_absolute:natural.positive()})})})
const competitor=z.object({app_id:appId,intersections:natural,avg_position:z.number().nonnegative()})
export function requestSize(app:string,kind:string,total=0){
  const limit=kind===organic&&Object.hasOwn(apps,app)?Math.max(100,Math.min(1000,Math.ceil(total/100)*100)):100
  return {limit,ceiling:12000+limit*120}
}
function checkPrice(value:unknown){
  const parsed=price.safeParse(value)
  if(!parsed.success)throw new KeywordFailure('Missing Apple Labs tariff. No search purchased.')
  const rows=parsed.data
  if(rows.length!==2||new Set(rows.map(x=>x.cost_type)).size!==2||
     rows.some(r=>r.cost_type==='per_request'?r.cost>0.012:r.cost_type!=='per_result'||r.cost>0.00012))
    throw new KeywordFailure('App Store pricing changed. Research paused.')
}
export function storeSamples(kind:string,app:string,items:unknown[],market:Market='us'){
  if(kind===competitors)return items.map(raw=>competitor.parse(raw)).filter(r=>r.app_id!==app)
    .map(r=>({id:r.app_id,common:r.intersections,average:Math.round(r.avg_position*10)/10}))
  return items.map(raw=>term.parse(raw)).flatMap(({keyword_data:d,ranked_serp_element:{serp_item:r}})=>{
    const region=markets[market]
    if(d.location_code!==region.location||d.language_code!==region.language||r.app_id!==app)
      throw new KeywordFailure('App Store result does not match requested market or app.')
    const q=d.keyword.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim()
    if(q.length>80||!nativeWords(market,q).length)return []
    return [{term:q,rank:r.rank_absolute,volume:d.keyword_info.search_volume,intent:storeIntent(q)}]
  })
}
// Include one store-specific peer alongside the same cross-market controls.
const localPeer={es:'6829004251',mx:'6795180725',br:'6833163279'}
type Task={market:Market;app:string;kind:string}
async function tasksForWeek(env:Env,prev:string,regional:boolean):Promise<Task[]>{
  if(regional){
    const regions=marketCodes.filter(m=>m!=='us')
    // Interleave stores so a tight budget cannot be exhausted on a single country.
    return [own,'1634551626','local','1329237590','6448227169'].flatMap(id=>
      regions.map(market=>({market,app:id==='local'?localPeer[market]:id,kind:organic})))
  }

  // Freeze the peer cohort against the prior completed week. Never extend
  // the current week's paid work list in response to its own results.
  const peers=await all<{id:string}>(env,`SELECT DISTINCT value->>'id' id FROM aso_snapshots,json_each(items)
    WHERE market='us' AND kind='app_competitors' AND app=? AND week=?
    ORDER BY value->>'common' DESC,id LIMIT 16`,own,prev)
  const extra=peers.map(p=>p.id).filter(id=>appId.safeParse(id).success&&!Object.hasOwn(apps,id)).slice(0,11)
  const tasks=[[own,organic],[own,competitors],...[...Object.keys(apps).filter(a=>a!==own),...extra].map(app=>[app,organic])]
  return tasks.map(([app,kind])=>({app,kind,market:'us'}))
}
export async function refreshStore(env:Env,time:number,http:typeof fetch=fetch,regional=false){
  const policy=await controls(env)
  if(env.APP_MODE!=='production'||!env.GROWTH_DATAFORSEO_BASIC||!policy||policy.paused||policy.mode<2)return 'Disabled'
  const week=monday(time)
  const prev=dayKey(time-(new Date(time*1000).getUTCDay()+6)%7*86400-7*86400)
  const tasks=await tasksForWeek(env,prev,regional)
  const prior=regional?[]:await all<{app:string;total:number}>(env,"SELECT app,total FROM aso_snapshots WHERE week=? AND market='us' AND kind='keywords_for_app'",prev)
  const cached=await all<Task>(env,'SELECT market,app,kind FROM aso_snapshots WHERE week=?',week)
  const pending=tasks.filter(({market,app,kind})=>!cached.some(r=>r.market===market&&r.app===app&&r.kind===kind))
  await run(env,"DELETE FROM aso_snapshots WHERE week<date(?,'-365 days')",week)
  if(!pending.length)return 'All App Store snapshots cached. No provider calls.'
  const headers={Authorization:keywordAuth(env.GROWTH_DATAFORSEO_BASIC),'Content-Type':'application/json'}
  const base='https://api.dataforseo.com/v3/'
  // The deployed compatibility date supports manual redirect handling.
  // Reject every non-2xx response without forwarding Authorization.
  const opts={headers,redirect:'manual' as const}
  const rates=await http(base+'appendix/user_data',{...opts,method:'GET',signal:AbortSignal.timeout(20000)}).catch(()=>null)
  if(!rates?.ok)throw new KeywordFailure('Apple Labs rate check failed. No search purchased.')
  const response=await rates.json<{status_code:number;tasks?:{status_code:number;result?:{price?:{dataforseo_labs?:Record<string,{live?:{priority_normal?:unknown}}>}}[]}[]}>().catch(()=>null)
  if(response?.status_code!==20000||response.tasks?.[0]?.status_code!==20000)throw new KeywordFailure('Unverified Apple Labs rate response. No search purchased.')
  const costs=response.tasks?.[0]?.result?.[0]?.price?.dataforseo_labs
  for(const kind of new Set(pending.map(t=>t.kind)))checkPrice(costs?.[kind]?.live?.priority_normal)
  let count=0
  const failed=new Set<Market>()
  for(const {app,kind,market} of pending){
    if(failed.has(market))continue
    const region=markets[market]
    const id=['aso',week,market,kind,app].join(':')
    const current=await controls(env)
    if(!current||current.paused||current.mode<2)break
    const {limit,ceiling}=requestSize(app,kind,prior.find(r=>r.app===app)?.total)
    if(!await reserve(env,'dataforseo',id,ceiling,'USD micros',time))continue
    let charged=false
    try{
      const r=await http(base+'dataforseo_labs/apple/'+kind+'/live',{...opts,method:'POST',signal:AbortSignal.timeout(20000),
        body:JSON.stringify([{app_id:app,limit,location_code:region.location,language_code:region.language}])})
      if(!r.ok)throw Error()
      const payload=await r.json<{tasks?:{status_code:number}[]}>()
      const result=receipt.safeParse(payload)
      if(!result.success)throw new KeywordFailure('Unexpected Apple Labs receipt '+(Number(payload?.tasks?.[0]?.status_code)||0))
      const units=Math.ceil(result.data.cost*1e6)
      await settle(env,id,units)
      charged=true
      if(units>ceiling)throw new KeywordFailure('Unexpected ASO cost. Research paused.')
      const first=result.data.tasks[0].result[0]
      if((first.items?.length??0)>limit)throw new KeywordFailure('Unexpected ASO volume')
      const rows=storeSamples(kind,app,first.items??[],market)
      await run(env,"INSERT OR IGNORE INTO aso_snapshots VALUES(?,?,?,?,?,?,?)",week,market,app,kind,dayKey(time),first.total_count,JSON.stringify(rows))
      count++
    }catch(e){
      if(!charged)await settle(env,id,null,'failed')
      if(regional&&e instanceof KeywordFailure&&!e.message.includes('Unexpected ASO cost')){
        failed.add(market)
        continue
      }
      throw new KeywordFailure(e instanceof KeywordFailure?e.message:'Check App Store research receipt. No automatic repeat charge.')
    }
  }
  if(failed.size)throw new KeywordFailure('Check Apple Labs receipts for '+[...failed].join(', ')+'. No repeat charge.')
  return count+' App Store snapshots saved. Cached or budget-limited requests skipped.'
}

// Measure actual observed rank changes only. A missing rank means unobserved
// in this bounded sample. Do not convert it to position 101.
export const storeQueries={
  storeTerms:`WITH recent AS (SELECT market,max(week) w FROM aso_snapshots WHERE kind='keywords_for_app' GROUP BY market),
    rows AS (SELECT s.market,week,w,app,j.value->>'term' term,j.value->>'intent' intent,j.value->>'volume' volume,j.value->>'rank' rank
      FROM aso_snapshots s JOIN recent USING(market),json_each(s.items) j WHERE kind='keywords_for_app' AND week>=date(w,'-7 days')),
    current AS (SELECT market,week,term,intent,max(volume) demand,min(CASE WHEN app='6835208218' THEN rank END) ours,
      min(CASE WHEN app!='6835208218' THEN rank END) peer FROM rows WHERE week=w GROUP BY market,week,term,intent),
    ranked AS (SELECT c.market,c.week,c.intent page,c.term keyword,c.demand volume,c.ours rank,p.rank-c.ours gain,c.peer competitor,
      CASE WHEN c.ours IS NULL THEN 'Investigate' WHEN c.ours>10 THEN 'Improve' ELSE 'Protect' END action,
      row_number() OVER(PARTITION BY c.market ORDER BY c.ours IS NULL,c.demand DESC,c.term) position
    FROM current c LEFT JOIN rows p ON p.market=c.market AND p.term=c.term AND p.app='6835208218' AND p.week=date(c.week,'-7 days'))
    SELECT market,week,page,keyword,volume,rank,gain,competitor,action FROM ranked WHERE position<=1000 ORDER BY position,market`,
  storePeers:`SELECT market,sampled,CASE app WHEN '6835208218' THEN 'NumiAgent' WHEN '1634551626' THEN 'CoinSnap'
      WHEN '1329237590' THEN 'Coinoscope' WHEN '1551180145' THEN 'LuckyCoin' WHEN '6448227169' THEN 'NoteSnap' ELSE app END appName,
      total ranked,json_array_length(items) relevant FROM aso_snapshots WHERE kind='keywords_for_app'
      ORDER BY week DESC,total DESC LIMIT 64`,
  storeOverlap:`SELECT j.value->>'id' appleID,j.value->>'common' sharedTerms,j.value->>'average' meanRank
    FROM aso_snapshots,json_each(items) j WHERE kind='app_competitors' AND market='us' AND app='6835208218'
    AND week=(SELECT max(week) FROM aso_snapshots WHERE kind='app_competitors' AND app='6835208218')
    ORDER BY sharedTerms DESC,meanRank ASC LIMIT 15`
}
export function destination(path:string){
  if(/banknote|paper-money/.test(path))return 'Banknotes'
  if(/checklist|coin-sets/.test(path))return 'Sets'
  if(/ancient|world-coin|roman/.test(path))return 'World'
  if(/collection|inventory|spreadsheet|catalog/.test(path))return 'Collection'
  return 'Scan'
}
export async function storeLink(env:Env,path:string,channel:string){
  const page=await one<{page_id:string}>(env,'SELECT page_id FROM aso_destinations WHERE enabled=1 AND intent=?',destination(path))
  const link=new URL('https://apps.apple.com/app/id6835208218')
  if(page&&/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(page.page_id))link.searchParams.set('ppid',page.page_id)
  if(env.GROWTH_APPLE_PROVIDER&&/^\d+$/.test(env.GROWTH_APPLE_PROVIDER)){
    link.searchParams.set('pt',env.GROWTH_APPLE_PROVIDER)
    link.searchParams.set('ct',channel)
    link.searchParams.set('mt','8')
  }
  return link.search?link.href:undefined
}
