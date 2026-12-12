import {z} from 'zod'
import {router,boundedBody,body,all,run,one,limit,sameOrigin,fail,token,uid,digest,now,isLocal,type Env} from './core'
import {requireChallenge} from './challenge'
import {connections,reserve,settle} from './growthSources'
import {daySeconds} from '../shared/learning'
import {validateSlot,type Slot,type Packet} from './publishing'
import {sendWeekly,receiveResend} from './resend'
export const bulletin=router()
const interests=z.enum(['coins','banknotes','both'])
const proof=z.string().regex(/^[0-9a-f]{64}$/)
const preference=z.object({proof,action:z.enum(['confirm','unsubscribe','preferences']),interest:interests.optional()}).strict()
const signup=z.object({email:z.email().max(250),interest:interests,consent:z.literal(true),challenge:z.string().max(2048).optional()}).strict()
export const enabled=(env:Env)=>isLocal(env)||(env.APP_MODE==='production'&&connections(env).mail)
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
  const inserted=await run(env,`INSERT INTO weekly_readers(id,email,interest,consent,requested,proof,manage)
    VALUES(?,?,?,'weekly-v2',?,?,?) ON CONFLICT(email) DO UPDATE SET consent=excluded.consent,id=excluded.id,interest=excluded.interest,
    requested=excluded.requested,proof=excluded.proof,manage=excluded.manage,suppressed=NULL,confirmed=NULL,last_sent=NULL
    WHERE (weekly_readers.consent<>'weekly-v2' OR weekly_readers.confirmed IS NULL OR weekly_readers.suppressed='unsubscribe') AND
    coalesce(weekly_readers.suppressed,'') IN ('','unsubscribe') AND weekly_readers.requested<?`,
    id,email,value.interest,time,await digest(code),await digest(manage),time-daySeconds)
  if(!inserted.meta.changes)return c.json(generic,202)
  const link=env.APP_ORIGIN+'/weekly#confirm='+code
  const remove=env.APP_ORIGIN+'/weekly#manage='+manage
  if(isLocal(env))return c.json({...generic,link,remove},202)
  if(!await reserve(env,'mail',id,1,'emails',time)){
    await run(env,'DELETE FROM weekly_readers WHERE id=? AND confirmed IS NULL',id)
    return fail(503,'Signup is paused.')
  }
  try{
    await sendWeekly(env,id,email,'confirm',id,'Confirm NumiAgent Weekly',
      'Confirm your request for four welcome emails and weekly collecting tips within 24 hours.\n'+link+'\n\nIf you did not request this, ignore this message.',manage,time)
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
    await run(c.env,`UPDATE weekly_readers SET confirmed=?,proof=NULL WHERE proof=? AND consent='weekly-v2' AND suppressed IS NULL AND requested>?`,now(),hash,now()-daySeconds):
    v.action==='preferences'&&v.interest?
      await run(c.env,"UPDATE weekly_readers SET interest=? WHERE manage=? AND confirmed IS NOT NULL AND suppressed IS NULL",v.interest,hash):
      v.action==='unsubscribe'?await run(c.env,`UPDATE weekly_readers SET suppressed='unsubscribe',proof=NULL,manage=NULL
        WHERE manage=? AND suppressed IS NULL`,hash):null
  if(!result?.meta.changes)return fail(400,'This link is invalid or has expired.')
  return c.json({ok:true})
})
bulletin.post('/resend',async c=>{
  await receiveResend(c.env,c.req.raw)
  return c.body(null,204)
})
bulletin.post('/unsubscribe/:token',async c=>{
  const value=proof.safeParse(c.req.param('token'))
  if(!value.success||new TextDecoder().decode(await boundedBody(c.req.raw,256))!=='List-Unsubscribe=One-Click')return fail(400,'Invalid unsubscribe request')
  await run(c.env,"UPDATE weekly_readers SET suppressed='unsubscribe',manage=NULL,proof=NULL WHERE manage=? AND suppressed IS NULL",await digest(value.data))
  return c.body(null,204)
})
export const welcome=[
  [0,'Start with one piece','Take one sharp photo of each side. Try a free identification at https://numiagent.com/scan'],
  [3,'Keep your records private','Start a collection on your device without an account. https://numiagent.com/coin-collection-app-iphone'],
  [7,'Compare the details','Check the design and inscriptions against a documented reference. https://numiagent.com/reference'],
  [14,'Build your checklist','Choose a series and mark what you already own. https://numiagent.com/tools/checklist']
] as const
export async function sendDue(env:Env,time:number,http:typeof fetch=fetch){
  if(!enabled(env)||isLocal(env))return 'Marketing disabled'
  const issue=await one<Slot>(env,`SELECT * FROM growth_calendar WHERE kind='newsletter' AND state='ready'
    AND approved=fingerprint AND released>? ORDER BY released DESC LIMIT 1`,time-7*daySeconds)
  const draft:Packet|null=issue&&await validateSlot(env,issue)?JSON.parse(issue.payload):null
  // Compute eligibility before LIMIT. Already served readers must never starve a later page.
  const readers=await all<{id:string;email:string;campaign:string}>(env,`WITH eligible AS (
    SELECT id,email,CASE
      WHEN confirmed>? THEN 'welcome-0' WHEN confirmed>? THEN 'welcome-3'
      WHEN confirmed>? THEN 'welcome-7' WHEN confirmed>? THEN 'welcome-14'
      WHEN (last_sent IS NULL OR last_sent<=?) AND (interest='both' OR interest=?) THEN ? END campaign
    FROM weekly_readers WHERE consent='weekly-v2' AND suppressed IS NULL AND confirmed IS NOT NULL
      AND confirmed<=? AND (last_sent IS NULL OR last_sent<=?))
    SELECT * FROM eligible e WHERE campaign IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM weekly_deliveries d WHERE d.reader=e.id AND d.campaign=e.campaign)
    ORDER BY id LIMIT 20`,...[3,7,14,17,7].map(n=>time-n*daySeconds),draft?.interest??null,draft?'issue-'+issue!.id:null,time,time-2*daySeconds)
  let sent=0
  for(const r of readers){
    const campaign=r.campaign
    const intro=welcome.find(([day])=>campaign==='welcome-'+day)
    if(!intro&&(!draft?.body||!issue))continue
    const id=await digest(r.id+campaign)
    if(!await reserve(env,'mail',id,1,'emails',time))continue
    const claim=await run(env,`INSERT OR IGNORE INTO weekly_deliveries SELECT id,?,?,'sending' FROM weekly_readers
      WHERE id=? AND consent='weekly-v2' AND suppressed IS NULL AND confirmed IS NOT NULL
      AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)
      AND (?=1 OR ((interest='both' OR interest=?) AND EXISTS(
        SELECT 1 FROM growth_calendar WHERE id=? AND state='ready' AND approved=fingerprint AND fingerprint=?)))`,
      campaign,time,r.id,intro?1:0,draft?.interest??null,issue?.id??null,issue?.fingerprint??null)
    if(!claim.meta.changes)continue
    let state='sent'
    try{
      await sendWeekly(env,r.id,r.email,campaign,id,'NumiAgent Weekly · '+(intro?intro[1]:draft!.title),
        intro?intro[2]:draft!.body!,await key(env,r.id),time,http)
      sent++
    }catch{state='review'}
    await env.DB.batch([env.DB.prepare('UPDATE weekly_deliveries SET state=? WHERE reader=? AND campaign=?').bind(state,r.id,campaign),
      env.DB.prepare('UPDATE weekly_readers SET last_sent=? WHERE id=?').bind(time,r.id)])
    await settle(env,id,1,state)
  }
  return sent+' submitted'
}
