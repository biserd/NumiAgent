import {all,type Env} from './core'
import {dayKey,daySeconds} from '../shared/learning'
import {blogPosts} from '../web/blogPosts'

const milestones=[7,14,30,60,90]
type Page={path:string;edition:string;start:string}
type Day={path:string;day:string;visits?:number;starts?:number;confirms?:number;hits?:number;imps?:number;pos?:number}
const minus=(d:string,n:number)=>dayKey(Date.parse(d+'T00:00:00Z')/1000-n*daySeconds)
export function verdict(rows:Day[],end:string,age:number){
  const days=Math.min(14,age)
  const recent=rows.filter(r=>r.day>=minus(end,days)&&r.day<end)
  const prior=rows.filter(r=>r.day>=minus(end,days*2)&&r.day<minus(end,days))
  const sum=(a:Day[],k:'visits'|'starts'|'confirms'|'hits'|'imps')=>a.reduce((n,r)=>n+(r[k]??0),0)
  const views=sum(recent,'visits'),starts=sum(recent,'starts'),confirmed=sum(recent,'confirms')
  const clicks=sum(recent,'hits'),impressions=sum(recent,'imps'),previous=sum(prior,'hits')
  const coverage=(a:Day[])=>a.filter(d=>d.imps!=null).length
  const position=(a:Day[])=>sum(a,'imps')?a.reduce((n,d)=>n+(d.pos??0)*(d.imps??0),0)/sum(a,'imps'):null
  const rank=position(recent),oldRank=position(prior)
  const issues=[]
  if(impressions>=100&&clicks/impressions<.02)issues.push('Low search CTR. Compare the title and introduction to reported queries.')
  if(rank!==null&&rank>=4&&rank<=20&&impressions>=50)issues.push('Near the top results. Review incoming links from relevant guides.')
  if(age>=2*days&&coverage(prior)===days&&coverage(recent)===days){
    if(previous>=20&&clicks<previous*.7)issues.push('Clicks down over 30%. Check competing pages and seasonality.')
    if(rank!==null&&oldRank!==null&&rank-oldRank>=3&&impressions>=100)issues.push('Average position fell. Compare the same search terms before editing.')
  }
  if(views>=30&&starts/views<.05)issues.push('Few scan starts. Test a more relevant invitation.')
  if(starts>=20&&confirmed/starts<.1)issues.push('Few confirmations. Check photo guidance and recognition before changing the headline.')
  const evidence={endExclusive:end,days,reportedSearchDays:coverage(recent),impressions,clicks,rank,previous,oldRank,views,starts,confirmed}
  const limited=impressions<100&&views<30&&starts<20
  return {evidence,status:issues.length?'review':limited?'insufficient':'monitor',
    detail:issues.join(' ')||(limited?'Limited observations. Preserve the page.':'No threshold crossed. Keep monitoring.')}
}
export async function revisit(env:Env,time:number){
  const today=dayKey(time)
  const inventory=await all<Page>(env,`SELECT path,edition,approved_on start FROM seo_guides UNION ALL
    SELECT path,fingerprint,date(released,'unixepoch') FROM growth_calendar WHERE state='published'`)
  for(const p of blogPosts){
    const start=p.article.updated??p.article.published
    inventory.push({path:p.path,edition:start,start})
  }
  const live=await all<{path:string;id:string;start:string}>(env,
    "SELECT path,id,date(published,'unixepoch') start FROM seo_editions WHERE kind='refresh' AND state='published' AND approval=id")
  for(const p of inventory){
    const current=live.find(x=>x.path===p.path)
    if(current){p.edition=current.id;p.start=current.start}
  }
  const done=await all<{path:string;edition:string;milestone:number;observed:string}>(env,'SELECT path,edition,milestone,observed FROM growth_revisits')
  const seen=new Map(done.map(r=>[r.path+':'+r.edition+':'+r.milestone,r.observed]))
  const due=inventory.flatMap(p=>milestones.filter(m=>{
    const observed=seen.get(p.path+':'+p.edition+':'+m)
    // The Google importer deliberately reads three days behind today.
    const settled=minus(p.start,-m-3)
    return p.start<=minus(today,m)&&(!observed||env.GROWTH_GOOGLE_OAUTH&&today>=settled&&observed<settled)
  })
    .map(m=>({...p,m,end:minus(p.start,-m)}))).sort((a,b)=>a.end.localeCompare(b.end)).slice(0,80)
  if(!due.length)return 'No milestones due'
  const days=await all<Day>(env,`SELECT path,day,visits,starts,confirms,NULL hits,NULL imps,NULL pos FROM growth_views WHERE day>=?
    UNION ALL SELECT path,day,NULL,NULL,NULL,sum(clicks),sum(impressions),sum(position*impressions)/sum(impressions)
    FROM engine_search WHERE source='Google' AND day>=? GROUP BY path,day`,minus(today,180),minus(today,180))
  let flagged=0
  for(let i=0;i<due.length;i+=20){
    await env.DB.batch(due.slice(i,i+20).map(p=>{
      const r=verdict(days.filter(d=>d.path===p.path&&d.day>=p.start),p.end,p.m)
      if(r.status==='review')flagged++
      return env.DB.prepare('INSERT OR REPLACE INTO growth_revisits VALUES(?,?,?,?,?,?,?)')
        .bind(p.path,p.edition,p.m,today,r.status,r.detail,JSON.stringify(r.evidence))
    }))
  }
  return due.length+' checkpoints, '+flagged+' proposed improvements'
}
