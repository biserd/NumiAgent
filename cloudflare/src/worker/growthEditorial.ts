import {all,one,run,digest,type Env} from './core'
import {guideSchema,guidePath,type Guide} from '../shared/guides'
import {dayKey,daySeconds} from '../shared/learning'
import {audit} from './learning'
import {searchCatalog} from './referenceCatalog'
import {connections,reserve,settle} from './growthSources'

export interface Article {path:string;record:string;edition:string;approved_on:string}
export interface Draft {id:string;kind:string;path:string;payload:string;edition:string;state:string;due:number}
export function pack(g:Guide,path:string){
  const url='https://numiagent.com'+path
  const frames=[['Start with the date or issuer',g.summary],['Show the front',g.front],['Turn it over',g.back],['Compare the details',g.check]]
  return {title:g.title,link:url,sources:g.sources,rights:g.image??'Supply a licensed photograph before rendering',
    video:frames.map(([shot,voice],i)=>({shot,voice,seconds:Math.ceil(voice.split(/\s+/).length/2.4),order:i+1})),
    carousel:frames.map(([heading,text])=>({heading,text})),
    pinterest:{title:g.title,description:g.summary,url},
    facebook:g.summary+' '+g.check+' '+url,
    x:g.keyword+' · '+g.summary.split('. ')[0].slice(0,170)+'… '+url,
    community:'I work on NumiAgent. Which detail would you check first on a '+g.keyword+'? Here is the reference we used. '+url,
    newsletter:g.summary+'\n\n'+g.check+'\n'+url,
    quiz:{question:'What would you verify before identifying this piece?',answer:g.check}}
}
export async function editorial(env:Env,time:number){
  const guides=await all<Article>(env,`SELECT path,record,edition,approved_on FROM growth_guides g
    WHERE NOT EXISTS(SELECT 1 FROM engine_drafts d WHERE d.kind='media' AND d.path=g.path AND g.edition=d.edition)
    ORDER BY path LIMIT 10`)
  for(const row of guides){
    const g=guideSchema.parse(JSON.parse(row.record))
    if(guidePath(g)!==row.path)continue
    const packet=JSON.stringify(pack(g,row.path))
    const id=await digest(row.edition+row.path+packet)
    await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO engine_versions(path,version,record) VALUES(?,?,?)').bind(row.path,row.edition,row.record),
      env.DB.prepare(`INSERT OR IGNORE INTO engine_drafts(id,kind,path,edition,payload,created) VALUES(?,'media',?,?,?,?)`)
        .bind(id,row.path,row.edition,packet,time)])
  }
  const opportunities=await all<{topic:string;target:string;hypothesis:string;evidence:string;inputs:string}>(env,
    `SELECT topic,target,hypothesis,evidence,inputs FROM engine_ideas i WHERE NOT EXISTS
    (SELECT 1 FROM engine_drafts WHERE kind='brief' AND path=i.topic AND created>?)
    ORDER BY score DESC LIMIT 4`,time-30*daySeconds)
  for(const idea of opportunities){
    let catalog:unknown[]=[]
    if(env.REFERENCE_CATALOG){
      const q=idea.topic.replace(/\b(what|is|this|i|have|my|the|identify|identifying|an|a|value|worth)\b/gi,'').trim()
      if(q.length>2)catalog=(await searchCatalog(env,{q,limit:4,page:0})).entries
    }
    const refs=await all<{record:string}>(env,'SELECT record FROM growth_guides WHERE path=?',idea.target)
    const g=refs.length?guideSchema.parse(JSON.parse(refs[0].record)):undefined
    const payload=JSON.stringify({...idea,inputs:JSON.parse(idea.inputs),catalog,existing:g??null,
      review:'Verify search intent, issuer, type, sources, image rights and competing pages. Submit factual edits through editorial/guides.json.',
      proposedTitle:g?.title??'How to check “'+idea.topic+'” from both sides',
      draft:g?[g.summary,g.front,g.back,g.check]:['Photograph both sides under even light. Keep the date and denomination in focus.',
        'Compare visible details with a documented reference. If a detail is obscured, leave it open.'],
      nextStep:idea.target,channel:'Search',approval:'Research brief only'})
    const id=await digest(idea.topic+dayKey(time)+payload)
    await run(env,`INSERT OR IGNORE INTO engine_drafts(id,kind,path,edition,payload,created) VALUES(?,'brief',?,?,?,?)`,
      id,idea.topic,dayKey(time),payload,time)
  }
  return guides.length+' media kits and '+opportunities.length+' research briefs'
}
export async function checkHealth(env:Env,time:number) {
  const list=await all<Article>(env,`SELECT g.* FROM growth_guides g LEFT JOIN
    (SELECT path,max(day) checked FROM engine_health GROUP BY path) h ON h.path=g.path
    ORDER BY checked,path LIMIT 40`)
  const today=dayKey(time)
  for(const row of list){
    const issues:string[]=[]
    const result=guideSchema.safeParse(JSON.parse(row.record))
    if(!result.success||guidePath(result.data)!==row.path)issues.push('Review schema or canonical path')
    if(result.success&&result.data.image&&!await env.PHOTOS.head('editorial/'+result.data.image.digest+'.png'))issues.push('Missing image')
    const age=Math.floor((time-Date.parse(row.approved_on)/1000)/daySeconds)
    if([7,14,30,60,90].includes(age)){
      const windows=await all<{path:string;imps:number;hits:number;pos:number}>(env,`SELECT path,sum(impressions) imps,sum(clicks) hits,
        avg(position) pos FROM engine_search WHERE source='Google' AND path=? AND day>=? GROUP BY path`,row.path,dayKey(time-14*daySeconds))
      if(windows[0]?.imps>=100&&windows[0].hits/windows[0].imps<.02)issues.push('Low CTR. Check intent and title.')
      if(windows[0]?.pos>=4&&windows[0]?.pos<=20)issues.push('Review internal linking and missing details')
    }
    await run(env,'INSERT OR REPLACE INTO engine_health VALUES(?,?,?)',today,row.path,JSON.stringify(issues))
  }
  // Rotate through reported public search pages only. No collector URLs or secrets are fetched.
  const metrics=await all<{path:string;recent:number;earlier:number;before:number;after:number}>(env,
    `SELECT path,sum(CASE WHEN day>=? THEN clicks ELSE 0 END) recent,
    sum(CASE WHEN day<? THEN clicks ELSE 0 END) earlier,
    count(DISTINCT CASE WHEN day<? THEN day END) before,count(DISTINCT CASE WHEN day>=? THEN day END) after
    FROM engine_search WHERE source='Google' AND day>=? AND day<? GROUP BY path`,
    dayKey(time-10*daySeconds),dayKey(time-10*daySeconds),dayKey(time-10*daySeconds),dayKey(time-10*daySeconds),
    dayKey(time-17*daySeconds),dayKey(time-3*daySeconds))
  for(const m of metrics.filter(m=>m.before===7&&m.after===7&&m.earlier>=20&&m.recent<m.earlier*.7).slice(0,10)){
    await run(env,`INSERT INTO engine_health VALUES(?,?,?)
      ON CONFLICT(day,path) DO UPDATE SET issues=json_insert(issues,'$[#]',json_extract(excluded.issues,'$[0]'))`,
      today,m.path,JSON.stringify(['Review two complete weeks of reported search rows. Clicks fell from '+m.earlier+' to '+m.recent+'. Check coverage and seasonality.']))
  }
  return list.length+' guide checks'
}
export async function distribute(env:Env,time:number){
  if(!connections(env).social||env.APP_MODE!=='production')return 'Distribution disabled'
  const url=new URL(env.GROWTH_SOCIAL_WEBHOOK!)
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid endpoint')
  const item=await one<Draft>(env,`SELECT d.* FROM engine_drafts d JOIN growth_guides g ON g.path=d.path AND g.edition=d.edition
    WHERE d.state='scheduled' AND d.due<=? AND d.kind='media' ORDER BY d.due LIMIT 1`,time)
  if(!item||!await reserve(env,'social',item.id,1,'posts',time))return 'No due approved post or exhausted quota'
  const lock=await run(env,"UPDATE engine_drafts SET state='sending' WHERE id=? AND state='scheduled'",item.id)
  if(!lock.meta.changes)return 'Skipped'
  let ok=false
  try{
    const p=JSON.parse(item.payload)
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':item.id,
      Authorization:'Bearer '+env.GROWTH_SOCIAL_TOKEN},redirect:'error',signal:AbortSignal.timeout(12000),
      body:JSON.stringify({channel:'owned-facebook',text:p.facebook})})
    ok=res.ok
  }finally{
    await settle(env,item.id,null,ok?'done':'review')
    await env.DB.batch([env.DB.prepare('UPDATE engine_drafts SET state=? WHERE id=?').bind(ok?'sent':'review',item.id),
      audit(env,ok?'delivery':'uncertain',item.id,{channel:'owned-facebook'})])
  }
  return ok?'Submitted to approved channel':'Review delivery'
}
