import {z} from 'zod'
import {router,body,all,run,one,limit,sameOrigin,fail,token,uid,digest,now,isLocal,type Env} from './core'
import {requireChallenge} from './challenge'
import {connections,reserve,settle} from './growthSources'
import {daySeconds,monday} from '../shared/learning'
import {guideSchema} from '../shared/guides'
import type {Article} from './growthEditorial'
export const bulletin=router()
const interests=z.enum(['coins','banknotes','both'])
const proof=z.string().regex(/^[0-9a-f]{64}$/)
const preference=z.object({proof,action:z.enum(['confirm','unsubscribe','preferences']),interest:interests.optional()}).strict()
const signup=z.object({email:z.email().max(250),interest:interests,consent:z.literal(true),challenge:z.string().max(2048).optional()}).strict()
export const enabled=(env:Env)=>isLocal(env)||(env.APP_MODE==='production'&&connections(env).mail&&!!env.EMAIL_FROM)
const key=(env:Env,id:string)=>digest((env.GROWTH_MAIL_SECRET??'local')+':weekly:'+id)
const cap=(env:Env)=>env.APP_MODE==='production'?10:4
bulletin.post('/join',async c=>{
  sameOrigin(c)
  const env=c.env
  if(!enabled(env))return fail(503,'Weekly signup is paused.')
  const value=await body(c,signup)
  await limit(env,'weekly-ip',await digest(c.req.header('CF-Connecting-IP')??'local'),cap(env),3600)
  await requireChallenge(c,'weekly',value.challenge)
  const email=value.email.trim().toLowerCase()
  const id=uid(),code=token(),manage=await key(env,id),time=now()
  const generic={message:'Check your inbox if confirmation is needed.'}
  if(!isLocal(env)&&!await reserve(env,'mail',id,1,'emails',time))return fail(503,'Signup is paused.')
  const inserted=await run(env,`INSERT INTO weekly_readers(id,email,interest,consent,requested,proof,manage)
    VALUES(?,?,?,'weekly-v1',?,?,?) ON CONFLICT(email) DO UPDATE SET id=excluded.id,interest=excluded.interest,
    requested=excluded.requested,proof=excluded.proof,manage=excluded.manage,suppressed=NULL,confirmed=NULL,last_sent=NULL
    WHERE (weekly_readers.confirmed IS NULL OR weekly_readers.suppressed='unsubscribe') AND
    coalesce(weekly_readers.suppressed,'') IN ('','unsubscribe') AND weekly_readers.requested<?`,
    id,email,value.interest,time,await digest(code),await digest(manage),time-daySeconds)
  if(!inserted.meta.changes)return c.json(generic,202)
  const link=env.APP_ORIGIN+'/weekly#confirm='+code
  const remove=env.APP_ORIGIN+'/weekly#manage='+manage
  if(isLocal(env))return c.json({...generic,link,remove},202)
  try{
    await env.EMAIL!.send({from:env.EMAIL_FROM!,to:email,subject:'Confirm NumiAgent Weekly',
      text:'Confirm your request for the welcome series and weekly collecting tips within 24 hours.\n'+link+'\n\nCancel this request\n'+remove})
    await settle(env,id,1)
  }catch{
    await settle(env,id,null,'failed')
    await run(env,'DELETE FROM weekly_readers WHERE id=? AND confirmed IS NULL',id)
    return fail(503,'Confirmation could not be sent.')
  }
  return c.json(generic,202)
})
bulletin.post('/manage',async c=>{
  sameOrigin(c)
  const v=await body(c,preference)
  const hash=await digest(v.proof)
  const result=v.action==='confirm'?
    await run(c.env,`UPDATE weekly_readers SET confirmed=?,proof=NULL WHERE proof=? AND suppressed IS NULL AND requested>?`,now(),hash,now()-daySeconds):
    v.action==='preferences'&&v.interest?
      await run(c.env,"UPDATE weekly_readers SET interest=? WHERE manage=? AND confirmed IS NOT NULL AND suppressed IS NULL",v.interest,hash):
      v.action==='unsubscribe'?await run(c.env,`UPDATE weekly_readers SET suppressed='unsubscribe',proof=NULL,manage=NULL
        WHERE manage=? AND suppressed IS NULL`,hash):null
  if(!result?.meta.changes)return fail(400,'This link is invalid or has expired.')
  return c.json({ok:true})
})
// The mail provider adapter must authenticate and normalize its bounce or complaint event.
bulletin.post('/events',async c=>{
  if(!c.env.GROWTH_MAIL_EVENTS||c.req.header('Authorization')!=='Bearer '+c.env.GROWTH_MAIL_EVENTS)return fail(403,'Unauthorized')
  const v=await body(c,z.object({email:z.email(),reason:z.enum(['bounce','complaint'])}).strict())
  await run(c.env,'UPDATE weekly_readers SET suppressed=?,proof=NULL,manage=NULL WHERE email=?',v.reason,v.email.toLowerCase())
  return c.body(null,204)
})
export const welcome=[
  [0,'Start with one piece','Take one sharp photo of each side. Try a free identification at https://numiagent.com/scan'],
  [3,'Keep your records private','Start a collection on your device without an account. https://numiagent.com/coin-collection-app-iphone'],
  [7,'Compare the details','Check the design and inscriptions against a documented reference. https://numiagent.com/reference'],
  [14,'Build your checklist','Choose a series and mark what you already own. https://numiagent.com/tools/checklist']
] as const
export async function createIssue(env:Env,time:number){
  const week=monday(time)
  const articles=await all<Article>(env,'SELECT * FROM growth_guides ORDER BY path')
  if(!articles.length)return 'No approved references'
  const a=articles[Math.floor(time/(7*daySeconds))%articles.length]
  const g=guideSchema.parse(JSON.parse(a.record))
  const data=JSON.stringify({title:g.title,interest:g.category==='banknotes'?'banknotes':'coins',sources:g.sources,
    text:[g.summary,'What would you check on the other side?',g.back,g.check,'https://numiagent.com'+a.path].join('\n\n'),week})
  await run(env,"INSERT OR IGNORE INTO engine_drafts(id,kind,path,edition,payload,created) VALUES(?,'newsletter',?,?,?,?)",
    await digest(week+data),a.path,a.edition,data,time)
  return 'Issue awaiting approval'
}
export async function sendDue(env:Env,time:number){
  if(!enabled(env)||isLocal(env))return 'Marketing disabled'
  const issue=await one<{payload:string;id:string}>(env,`SELECT d.* FROM engine_drafts d JOIN growth_guides g ON g.path=d.path AND g.edition=d.edition
    WHERE d.kind='newsletter' AND d.state='approved' AND d.created>? ORDER BY d.created DESC LIMIT 1`,time-7*daySeconds)
  const readers=await all<{id:string;confirmed:number;email:string;interest:string}>(env,`SELECT id,confirmed,email,interest FROM weekly_readers
    WHERE suppressed IS NULL AND confirmed IS NOT NULL AND (last_sent IS NULL OR last_sent<?)
    AND (confirmed>? OR (? IS NOT NULL AND (last_sent IS NULL OR last_sent<?)))
    ORDER BY coalesce(last_sent,0),confirmed LIMIT 20`,time-2*daySeconds,time-17*daySeconds,issue?.id??null,time-7*daySeconds)
  let sent=0
  for(const r of readers){
    const age=Math.floor((time-r.confirmed)/daySeconds)
    const intro=age<17?[...welcome].reverse().find(([d])=>age>=d):null
    const draft=issue?JSON.parse(issue.payload):null
    if(!intro&&(!draft||r.interest!=='both'&&draft.interest!==r.interest))continue
    const campaign=intro?'welcome-'+intro[0]:'issue-'+issue!.id
    const id=await digest(r.id+campaign)
    if(!await reserve(env,'mail',id,1,'emails',time))continue
    const claim=await run(env,`INSERT OR IGNORE INTO weekly_deliveries SELECT id,?,?,'sending' FROM weekly_readers
      WHERE id=? AND suppressed IS NULL AND confirmed IS NOT NULL AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)`,campaign,time,r.id)
    if(!claim.meta.changes)continue
    const manage=env.APP_ORIGIN+'/weekly#manage='+await key(env,r.id)
    let state='sent'
    try{
      await env.EMAIL!.send({from:env.EMAIL_FROM!,to:r.email,subject:'NumiAgent Weekly · '+(intro?intro[1]:draft.title),
        text:(intro?intro[2]:draft.text)+'\n\nChange preferences or unsubscribe\n'+manage})
      sent++
    }catch{state='review'}
    await env.DB.batch([env.DB.prepare('UPDATE weekly_deliveries SET state=? WHERE reader=? AND campaign=?').bind(state,r.id,campaign),
      env.DB.prepare('UPDATE weekly_readers SET last_sent=? WHERE id=?').bind(time,r.id)])
    await settle(env,id,1,state)
  }
  return sent+' sent'
}
