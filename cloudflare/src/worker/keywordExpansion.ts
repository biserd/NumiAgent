import {z} from 'zod'
import {all,one,type Env} from './core'
import {pricing,keywordAuth,limits,reserve,settle,KeywordFailure} from './growthSources'
import {safeQuery,normal,dayKey,monday,daySeconds} from '../shared/learning'
import {candidate,guideCoverage} from './coinResearch'

const groups=[
 ['1983 quarter value','1982 quarter','1995 penny','1960 penny','1967 dime','1971 half dollar','1963 nickel','1956 wheat penny'],
 ['wheat pennies','lincoln cent','1955 penny','1968 penny','1974 penny','1999 penny','2000 penny'],
 ['washington quarter','1966 quarter','1979 quarter','1984 quarter','1990 quarter','1998 quarter'],
 ['kennedy half dollar','jefferson nickel','roosevelt dime','1969 dime','1970 nickel','1968 half dollar']
]
const valid=(q:string)=>safeQuery(q)&&q.length<=80&&q.split(' ').length<=10&&
  !/\b(?:login|address|email|phone|password|ebay|buy|sell|near me)\b/.test(q)
const responseSchema=z.object({keyword:z.string(),search_volume:z.number().int().nonnegative().nullable()})
export async function expandKeywords(env:Env,time:number,http:typeof fetch=fetch){
  if(env.APP_MODE!=='production'||!env.GROWTH_DATAFORSEO_BASIC||!limits(env).dataforseo?.every(v=>v>=250000))return 'Discovery off'
  const week=monday(time),id='related:'+week
  if(await one(env,'SELECT 1 FROM engine_spend WHERE id=?',id))return 'Weekly receipt exists'
  const rotation=(Math.floor(Date.parse(week)/(7000*daySeconds))+1)%groups.length
  const recent=await all<{query:string}>(env,`SELECT query FROM seo_terms WHERE refreshed>=? AND intent='gap'
    ORDER BY volume DESC,query LIMIT 5`,dayKey(time-28*daySeconds))
  const guides=await all<{query:string}>(env,"SELECT json_extract(record,'$.keyword') query FROM seo_guides ORDER BY path")
  const offset=(rotation*7)%Math.max(1,guides.length)
  const keywords=[...new Set([...groups[rotation],...recent.map(r=>r.query),
    ...guides.slice(offset).concat(guides.slice(0,offset)).map(g=>g.query)].map(normal).filter(valid))].slice(0,20)
  const auth=keywordAuth(env.GROWTH_DATAFORSEO_BASIC)
  await pricing(auth,http,'keywords_for_keywords')
  if(!await reserve(env,'dataforseo',id,250000,'USD micros',time))return 'Discovery budget held'
  let actual:number|null=null
  try{
    const response=await http('https://api.dataforseo.com/v3/keywords_data/google_ads/keywords_for_keywords/live',{
      method:'POST',redirect:'manual',signal:AbortSignal.timeout(90000),
      headers:{Authorization:auth,'Content-Type':'application/json'},
      body:JSON.stringify([{keywords,location_code:2840,language_code:'en',include_adult_keywords:false}])
    })
    if(!response.ok)throw new KeywordFailure('Related searches HTTP '+response.status)
    const data=await response.json<{cost?:number;status_code:number;tasks?:{status_code:number;result:unknown[]}[]}>()
    if(typeof data.cost==='number'&&Number.isFinite(data.cost)&&data.cost>=0)actual=Math.ceil(data.cost*1e6)
    const task=data.tasks?.[0]
    if(actual===null||actual>250000||data.status_code!==20000||task?.status_code!==20000||!Array.isArray(task.result))
      throw new KeywordFailure('Unverified discovery result. Check provider receipt.')
    const ranked=new Map<string,number>()
    for(const item of task.result){
      const parsed=responseSchema.safeParse(item)
      if(!parsed.success||!parsed.data.search_volume)continue
      const q=normal(parsed.data.keyword)
      if(valid(q))ranked.set(q,Math.max(parsed.data.search_volume,ranked.get(q)??0))
    }
    // Keep a mix of specific questions and broad demand. Ad competition is not SEO difficulty.
    const rows=[...ranked].sort((a,b)=>b[1]-a[1])
    const matches=rows.filter(([q])=>candidate(q)).slice(0,100)
    const picked=new Map([...matches,...rows.slice(0,100)])
    const known=await all<{path:string;keyword:string}>(env,"SELECT path,json_extract(record,'$.keyword') keyword FROM seo_guides")
    const paths=guideCoverage(known)
    const insert=env.DB.prepare(`INSERT INTO seo_terms VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(query) DO UPDATE SET volume=excluded.volume,refreshed=excluded.refreshed,
      intent=excluded.intent,path=excluded.path,reason=excluded.reason,seed_batch=excluded.seed_batch`)
    const records=[...picked].map(([q,volume])=>{
      const proposed=candidate(q)
      const existing=paths.get(q)??(proposed&&paths.get(proposed.path))
      const path=existing??proposed?.path
      return insert.bind(q,volume,JSON.stringify(keywords),dayKey(time),dayKey(time),
        existing?'covered':proposed?'gap':'research',path??null,
        existing?'Use existing guide':proposed?'Check date and documented design':'Additional verified sources needed')
    })
    for(let i=0;i<records.length;i+=25)await env.DB.batch(records.slice(i,i+25))
    await settle(env,id,actual)
    return picked.size+' US keyword ideas · '+matches.length+' dated queries checked'
  }catch(e){
    await settle(env,id,actual,'failed')
    throw e instanceof KeywordFailure?e:new KeywordFailure('Review discovery receipt before retrying.')
  }
}
