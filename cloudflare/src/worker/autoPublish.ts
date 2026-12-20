import {all,one,run,type Env} from './core'
import {audit,controls} from './learning'
import {replaceStalled,validateSlot,type Slot} from './publishing'
import {decideSEO} from './seoEditions'
import {daySeconds} from '../shared/learning'

// A dedicated web-only policy. Never re-open a withdrawal, bypass a rejection,
// send email, or turn automatic article approval into a social distribution.
export async function publishWeb(env:Env,time:number){
  if(env.GROWTH_AUTOPUBLISH!=='web-v2')return 0
  const policy=await controls(env)
  if(!policy||policy.mode!==3||policy.paused)return 0
  const slots=await all<Slot>(env,`SELECT * FROM growth_calendar c
    WHERE kind='article' AND due<=? AND (state='draft' OR
      (state='expired' AND reviewed IS NULL AND approved IS NULL AND reason='No timely approval or missed release window'))
    AND json_type(payload,'$.article.research')='object'
    AND NOT EXISTS (SELECT 1 FROM growth_calendar newer WHERE newer.kind='article' AND newer.path=c.path AND newer.id<>c.id
      AND (newer.due>=c.due OR newer.state IN ('draft','approved','published','withdrawn')))
    AND NOT EXISTS (SELECT 1 FROM engine_jobs WHERE id='publish:'||c.fingerprint AND lease>?)
    ORDER BY due LIMIT 4`,time,time)
  let count=0
  for(const slot of slots){
    try{
      if(!await validateSlot(env,slot,time)){await defer(env,slot.fingerprint,time);continue}
      const result=await run(env,`UPDATE growth_calendar SET state='published',approved=fingerprint,
        reviewed=?,released=?,reason=NULL WHERE id=? AND fingerprint=? AND kind='article' AND state=? AND due<=?
        AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)`,
        time,time,slot.id,slot.fingerprint,slot.state,time)
      if(!result.meta.changes)continue
      count++
      await audit(env,'publish',slot.path!,{kind:slot.kind,policy:'web-v2',recovered:slot.state==='expired',fingerprint:slot.fingerprint}).run()
    }catch{await defer(env,slot.fingerprint,time)}
  }
  const drafts=await all<{id:string}>(env,`SELECT id FROM seo_editions d WHERE state='draft'
    AND NOT EXISTS(SELECT 1 FROM engine_jobs WHERE id='publish:'||d.id AND lease>?)
    ORDER BY created LIMIT 4`,time)
  for(const d of drafts){
    try{await decideSEO(env,d.id,'publish',time,'engine');count++}
    catch{if(await one(env,"SELECT 1 FROM seo_editions WHERE id=? AND state='draft'",d.id))await defer(env,d.id,time)}
  }
  await replaceStalled(env,time)
  return count
}
async function defer(env:Env,key:string,time:number){
  await run(env,`INSERT INTO engine_jobs(id,kind,state,due,lease,detail,attempts)
    VALUES(?,'web-validation','held',?,?,'Source, issue, freshness, duplicate, image or edition check failed. Revalidate tomorrow.',1)
    ON CONFLICT(id) DO UPDATE SET attempts=attempts+1,lease=excluded.lease`,'publish:'+key,time,time+daySeconds)
}
