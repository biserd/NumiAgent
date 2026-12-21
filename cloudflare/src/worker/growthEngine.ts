import {researchRegional} from './storeRegional'
import {refreshStore} from './storeResearch'
import {all,run,one,type Env} from './core'
import {dayKey,daySeconds,monday} from '../shared/learning'
import {controls,discover,plan,evaluate,report,audit} from './learning'
import {collect,connections,reserve,settle,KeywordFailure} from './growthSources'
import {research} from './growthResearch'
import {planCalendar,releaseCalendar} from './publishing'
import {expandKeywords} from './keywordExpansion'
import {processResearch} from './research'
import {draftSEO} from './seoEditions'
import {revisit} from './revisits'
import {sendDue} from './weekly'
import {checkHealth,editorial,distribute} from './growthEditorial'

const levels:Record<string,number>={aso:2,'aso-native':2,'expand-keywords':2,'seo-drafts':2,'seo-coverage':2,calendar:2,release:3,discover:1,editorial:2,issue:2,test:3,evaluate:3,deliver:3,distribute:3,links:3}
export function schedule(time:number,env:Env,mode:number,forceResearch=false){
  const day=dayKey(time),week=monday(time),weekday=new Date(time*1000).getUTCDay()
  const sources=connections(env)
  const tasks=[['health',day],['evaluate',day],['discover',day],['test',day]]
  if(sources.searchConsole)tasks.unshift(['google',day])
  if(sources.bing)tasks.unshift(['bing',day])
  if(sources.apple)tasks.unshift(['apple',day])
  tasks.push(['revisit',day],['seo-coverage',day],['calendar',day],['release',String(Math.floor(time/3600))])
  if(sources.mail)tasks.push(['deliver',String(Math.floor(time/3600))])
  if(sources.social)tasks.push(['distribute',String(Math.floor(time/3600))])
  if(forceResearch||weekday===1&&new Date(time*1000).getUTCHours()>=7){
    if(sources.firecrawl&&Number(env.RESEARCH_WEEKLY_CREDITS)>0)tasks.unshift(['firecrawl',week])
  }
  if(sources.dataforseo&&env.APP_MODE==='production'&&(weekday!==1||forceResearch||new Date(time*1000).getUTCHours()>=7))
    tasks.splice(tasks.findIndex(([k])=>k==='health'),0,['expand-keywords',week],['dataforseo',week],['aso-native',week],['aso',week])
  if(weekday===2||weekday===6)tasks.push(['editorial',day])
  if(weekday===3)tasks.push(['links',day])
  if(weekday===5||weekday===6)tasks.push(['review',week])
  tasks.push(['report',day])
  if(day.endsWith('-01'))tasks.push(['monthly',day])
  // Refresh the current weekly report after each daily cycle.
  return tasks.map(([kind,period])=>[kind,kind==='report'?day:period]).filter(([kind])=>(levels[kind]??0)<=mode)
}
async function measuredResearch(env:Env,time:number){
  const request:typeof fetch=async(input,init)=>{
    const [q]=JSON.parse(String(init?.body)).alexandria
    const id=[monday(time),q.provider,q.capability,q.options.domain??q.options.app_id].join(':')
    if(!await reserve(env,'firecrawl',id,q.provider==='serpstat'?1:5,'credits',time))throw Error('Research cap')
    const r=await fetch(input,init)
    const billed=await r.clone().json<{data?:{creditsCost:number}}>().catch(()=>null)
    const actual=billed?.data?.creditsCost
    await settle(env,id,actual??null,actual===undefined?'failed':'done')
    return r
  }
  await research(env,new Date(time*1000),request,true)
  const failure=await one(env,`SELECT query FROM growth_research WHERE week=? AND state<>'done' LIMIT 1`,monday(time))
  if(failure)throw Error('Review Firecrawl reservations')
  return 'Weekly public snapshots refreshed'
}
async function perform(env:Env,kind:string,time:number,exploration:number){
  switch(kind){
    case 'aso-native':return researchRegional(env,time)
    case 'aso':return refreshStore(env,time)
    case 'google':case 'apple':case 'bing':case 'dataforseo':return collect(env,kind,time)
    case 'expand-keywords':{
      const summary=await expandKeywords(env,time)
      await discover(env,time)
      return summary+' · '+await draftSEO(env,time)
    }
    case 'seo-drafts':case 'seo-coverage':return draftSEO(env,time)
    case 'remaining-volumes':return collect(env,'dataforseo',time)
    case 'firecrawl':return measuredResearch(env,time)
    case 'calendar':return planCalendar(env,time)
    case 'release':return releaseCalendar(env,time)
    case 'revisit':return revisit(env,time)
    case 'discover':return await discover(env,time)+' ranked topics'
    case 'evaluate':return evaluate(env,time)
    case 'test':return plan(env,time,exploration)
    case 'editorial':return editorial(env,time)
    case 'health':return checkHealth(env,time)
    case 'deliver':return sendDue(env,time)
    case 'distribute':return distribute(env,time)
    case 'links':{
      // Promote verified targets only. Related pages use this score when denominations match.
      await run(env,`INSERT INTO engine_link_scores(path,weight)
        SELECT target,max(score) FROM engine_ideas WHERE target IN (SELECT path FROM growth_guides) AND refreshed>=?
        GROUP BY target ON CONFLICT(path) DO UPDATE SET weight=excluded.weight`,dayKey(time-7*daySeconds))
      return 'Reordered related guides by verified destination and priority'
    }
    case 'monthly':case 'review':case 'report':{
      const week=kind==='monthly'?dayKey(time).slice(0,7):monday(time)
      const result=await report(env,week,time)
      return result.learned.join(' ')
    }
    default:throw Error('Invalid job kind')
  }
}
// One catch-up pass for the other language. A previous language reservation
// always blocks another paid submission, including when its charge is unknown.
export async function pendingVolumes(env:Env,time:number){
  if(env.APP_MODE!=='production'||!env.GROWTH_DATAFORSEO_BASIC)return false
  const week=monday(time)
  return !!await one(env,`SELECT 1 FROM engine_jobs WHERE id=? AND state='dead'
    AND NOT EXISTS(SELECT 1 FROM engine_jobs WHERE id=?)
    AND (SELECT count(*) FROM engine_spend WHERE id IN (?,?))=1`,
    'dataforseo:'+week,'remaining-volumes:'+week,'dataforseo:'+week+':en','dataforseo:'+week+':es')
}
export async function tick(env:Env,time:number,force=false,bootstrap=false){
  const policy=await controls(env)
  if(!policy||policy.paused)return 'paused'
  // Conserve the existing provider budgets. Manual bootstrap never triggers external calls.
  const tasks=bootstrap?[['discover',dayKey(time)],['test',dayKey(time)],['editorial',dayKey(time)],['health',dayKey(time)],['calendar',dayKey(time)],['revisit',dayKey(time)],['seo-coverage',dayKey(time)],['review',monday(time)]]:
    schedule(time,env,policy.mode,force)
  if(!bootstrap&&await pendingVolumes(env,time))tasks.unshift(['remaining-volumes',monday(time)])
  await env.DB.batch([
    env.DB.prepare('DELETE FROM growth_views WHERE day<?').bind(dayKey(time-180*daySeconds)),
    env.DB.prepare('DELETE FROM weekly_messages WHERE updated<?').bind(time-180*daySeconds),
    env.DB.prepare('DELETE FROM engine_receipts WHERE expires<=?').bind(time),
    env.DB.prepare('DELETE FROM engine_jobs WHERE finished<? AND state=?').bind(time-90*daySeconds,'done'),
    env.DB.prepare('DELETE FROM engine_health WHERE day<?').bind(dayKey(time-90*daySeconds)),
    env.DB.prepare('DELETE FROM engine_search WHERE day<?').bind(dayKey(time-180*daySeconds)),
    env.DB.prepare('DELETE FROM engine_channels WHERE day<?').bind(dayKey(time-180*daySeconds)),
    env.DB.prepare("DELETE FROM weekly_readers WHERE confirmed IS NULL AND suppressed IS NULL AND requested<?").bind(time-2*daySeconds),
    env.DB.prepare("UPDATE engine_jobs SET state='dead',detail='Lease expired' WHERE state='running' AND lease<? AND attempts>=3").bind(time),
    ...tasks.filter(([k])=>(levels[k]??0)<=policy.mode).map(([k,d])=>env.DB.prepare('INSERT OR IGNORE INTO engine_jobs(id,kind,due) VALUES(?,?,?)').bind(k+':'+d,k,time))
  ])
  const jobs=await all<{id:string;kind:string;attempts:number;due:number}>(env,`SELECT id,kind,attempts,due FROM engine_jobs WHERE
    ((state='pending' AND due<=?) OR (state='running' AND lease<?)) AND attempts<3 ORDER BY due,rowid LIMIT 12`,time,time)
  for(const j of jobs){
    if(bootstrap&&!tasks.some(([k,d])=>j.id===k+':'+d))continue
    const gate=await controls(env)
    if(!gate||gate.paused)break
    if((levels[j.kind]??0)>gate.mode||time>j.due+daySeconds){
      await run(env,"UPDATE engine_jobs SET state='skipped',finished=? WHERE id=? AND state='pending'",time,j.id)
      continue
    }
    const claim=await run(env,`UPDATE engine_jobs SET attempts=attempts+1,lease=?,state='running'
      WHERE id=? AND attempts=? AND (state='pending' OR (state='running' AND lease<?))`,time+900,j.id,j.attempts,time)
    if(!claim.meta.changes)continue
    try{
      const detail=await perform(env,j.kind,time,gate.exploration)
      await run(env,"UPDATE engine_jobs SET detail=?,finished=?,state='done' WHERE id=? AND attempts=?",detail,time,j.id,j.attempts+1)
    }catch(e){
      // A paid call with an uncertain outcome requires reconciliation. Never charge it twice.
      const retry=j.attempts<2&&!['aso-native','aso','apple','bing','google','dataforseo','remaining-volumes','expand-keywords','firecrawl','deliver','distribute'].includes(j.kind)
      await env.DB.batch([env.DB.prepare('UPDATE engine_jobs SET state=?,due=?,detail=? WHERE id=? AND attempts=?')
        .bind(retry?'pending':'dead',time+3600*2**j.attempts,e instanceof KeywordFailure?e.message:'Failed. Check bindings, budgets and source schema.',j.id,j.attempts+1),
        audit(env,'job failure',j.id,{retry})])
    }
  }
  if(bootstrap)await processResearch(env,time)
  return 'processed'
}
