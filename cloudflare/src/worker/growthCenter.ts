import {planStore,type Term,type Performance} from './storePlanner'
import {storeQueries} from './storeResearch'
import {servePicture} from './research'
import {decideSEO} from './seoEditions'
import {decideSlot} from './publishing'
import { z } from 'zod'
import {currentUser} from './auth'
import {all,body,digest,fail,limit,now,one,router,run,sameOrigin,token,type WebContext} from './core'
import {dayKey,baseline} from '../shared/learning'
import {audit,controls} from './learning'
import {connections,limits} from './growthSources'
import {tick} from './growthEngine'
import {welcome} from './weekly'

export const engineApi=router()
async function admin(c:WebContext){
  if(c.req.header('Authorization'))return false
  const u=await currentUser(c)
  return !!(u&&await one(c.env,'SELECT 1 FROM engine_admin WHERE email_hash=?',await digest(u.email.trim().toLowerCase())))
}
export async function adminPage(c:WebContext) {
  if(!await admin(c))return c.html('<!doctype html><html lang="en"><title>NumiAgent · Private</title><main><h1>Private workspace</h1><p><a href="/app">Sign in with an authorized account</a>, then return to this page.</p></main></html>',403)
  return c.env.ASSETS.fetch(new URL('/',c.env.APP_ORIGIN))
}

const schema=z.discriminatedUnion('type',[
  z.object({type:z.literal('assign'),path:z.string().regex(/^\/reference\/us-coins\/[a-z0-9-]{1,80}$/)}).strict(),
  z.object({type:z.literal('outcome'),receipt:z.string().regex(/^[a-f0-9]{64}$/),outcome:z.enum(['confirm','error'])}).strict()
])
engineApi.post('/experiment',async c=>{
  sameOrigin(c)
  if(c.req.header('Sec-GPC')==='1')return c.body(null,204)
  const input=await body(c,schema)
  const env=c.env
  const time=now()
  const policy=await controls(env)
  if(policy?.paused||policy?.mode!==3)return c.body(null,204)
  await limit(env,'growth_test',await digest(dayKey(time)+(c.req.header('CF-Connecting-IP')??'local')),24,3600)
  if(input.type==='outcome'){
    await run(env,'UPDATE engine_receipts SET outcome=? WHERE hash=? AND outcome IS NULL AND expires>?',input.outcome,await digest(input.receipt),time)
    return c.body(null,204)
  }
  if(!await one(env,'SELECT 1 FROM growth_guides WHERE path=?',input.path))return fail(400,'Unknown guide')
  const test=await one<{id:string;baseline:string;candidate:string;state:string}>(env,`SELECT * FROM engine_tests
    WHERE surface='guide' AND (state='live' OR (state='running' AND starts<=? AND ends>?))
    ORDER BY state='running' DESC LIMIT 1`,time,time)
  if(!test||test.state==='live')return c.json({text:test?.candidate??baseline})
  const arm=crypto.getRandomValues(new Uint8Array(1))[0]<128?'A':'B'
  const receipt=token()
  await run(env,'INSERT INTO engine_receipts(hash,test,arm,day,expires) VALUES(?,?,?,?,?)',
    await digest(receipt),test.id,arm,dayKey(time),time+1800)
  return c.json({text:arm==='A'?test.baseline:test.candidate,receipt,until:time+1800})
})
engineApi.use('*',async(c,next)=>{
  if(!await admin(c))return fail(403,'Administrative access required')
  if(c.req.method!=='GET'){
    sameOrigin(c)
    await limit(c.env,'growth_admin','writes',120,3600)
  }
  await next()
})
engineApi.get('/plate/:file',c=>servePicture(c.env,c.req.param('file'),true))
engineApi.get('/center',async c=>{
  const env=c.env
  const queries={
    ...storeQueries,
    storeSync:"SELECT datetime(received,'unixepoch') lastUTC,version,reports FROM aso_receipts",
    storeDestinations:`SELECT intent,enabled,(SELECT j.value->>'status' FROM aso_receipts,json_each(details) j
      WHERE j.value->>'intent'=intent) status FROM aso_destinations`,
    storeMetrics:`SELECT intent,sum(CASE WHEN metric='impressions' THEN n END) impressions,
      sum(CASE WHEN metric='views' THEN n END) views,sum(CASE WHEN metric='downloads' THEN n END) downloads
      FROM aso_results WHERE day>=date('now','-30 days') GROUP BY intent`,
    webReleases:`SELECT kind,state,count(*) n FROM (SELECT kind,state FROM seo_editions WHERE state!='superseded'
      UNION ALL SELECT kind,state FROM growth_calendar WHERE kind='article') GROUP BY kind,state`,
    halted:`SELECT detail,attempts,datetime(lease,'unixepoch') nextUTC FROM engine_jobs
      WHERE state IN ('deferred','held') AND kind IN ('cloud-research','web-validation') ORDER BY due DESC LIMIT 15`,
    seo:"SELECT * FROM (SELECT id,kind,path,topic,state,created,published FROM seo_editions WHERE state IN ('draft','published') UNION ALL SELECT id,kind,path,topic,state,created,NULL FROM seo_briefs WHERE state='research') ORDER BY state='draft' DESC,created DESC LIMIT 150",
    related:"SELECT query,volume,intent,path,reason,refreshed FROM seo_terms ORDER BY refreshed DESC,volume DESC LIMIT 200",
    calendar:"SELECT id,slot.week,kind,due,subject,path,state,fingerprint,reason,released FROM growth_calendar slot WHERE week>=date('now','-21 days') OR state='published' ORDER BY due DESC LIMIT 120",
    revisit:"SELECT path,milestone,status,detail,observed,evidence FROM growth_revisits ORDER BY status='review' DESC,observed DESC LIMIT 100",
    messages:"SELECT status,count(*) n FROM weekly_messages GROUP BY status",
    daily:"SELECT day,metric,count FROM growth_daily WHERE day>=date('now','-29 days') ORDER BY day DESC",
    ideas:'SELECT * FROM engine_ideas ORDER BY score DESC LIMIT 60',
    tests:'SELECT * FROM engine_tests ORDER BY starts DESC LIMIT 30',
    counts:'SELECT test,arm,sum(visits) visits,sum(confirms) confirms,sum(errors) errors FROM engine_counts GROUP BY test,arm',
    reports:'SELECT * FROM engine_reports ORDER BY created DESC LIMIT 8',
    jobs:'SELECT id,kind,detail,state,attempts,finished FROM engine_jobs ORDER BY rowid DESC LIMIT 45',
    log:'SELECT * FROM engine_audit ORDER BY id DESC LIMIT 35',
    drafts:"SELECT id,kind,path,created,state,due FROM engine_drafts WHERE kind!='newsletter' ORDER BY created DESC LIMIT 100",
    costs:"SELECT provider,unit,state,sum(units) reserved,sum(actual) actual FROM engine_spend WHERE day>=date('now','-29 days') GROUP BY provider,unit,state",
    warnings:"SELECT * FROM engine_health WHERE issues<>'[]' AND day>=date('now','-6 days') ORDER BY day DESC LIMIT 25",
    sources:'SELECT week,domain,capability,state,billed FROM growth_research ORDER BY week DESC LIMIT 20',
    channels:"SELECT channel,metric,sum(count) n FROM engine_channels WHERE day>=date('now','-29 days') GROUP BY channel,metric",
    leads:"SELECT COUNT(*) subscribers FROM weekly_readers WHERE consent='weekly-v2' AND confirmed IS NOT NULL AND suppressed IS NULL",
    delivery:'SELECT campaign,state,count(*) n FROM weekly_deliveries GROUP BY campaign,state LIMIT 30',
    inventory:'SELECT count(*) guides FROM seo_guides',
    history:'SELECT path,version,created FROM engine_versions ORDER BY created DESC LIMIT 50',
    competition:"SELECT domain,opportunity,score FROM growth_backlog WHERE status='open' ORDER BY score DESC LIMIT 15"
  }
  const data=await env.DB.batch(Object.values(queries).map(sql=>env.DB.prepare(sql)))
  const results=Object.fromEntries(Object.keys(queries).map((key,i)=>[key,data[i].results]))
  const plan=planStore(results.storeTerms as Term[],results.storeMetrics as Performance[])
  return c.json({policy:await controls(env),autoWeb:env.GROWTH_AUTOPUBLISH==='web-v2',storePlan:plan.metadata,pageTests:plan.pages,priorities:plan.targets,sourcesConfigured:connections(env),limits:limits(env),mode:env.APP_MODE,welcome,
    ...results})
})
engineApi.get('/draft/:id',async c=>{
  const draft=await one<{payload:string}>(c.env,'SELECT payload FROM engine_drafts WHERE id=?',c.req.param('id'))
  if(!draft)return fail(404,'Draft unavailable')
  return c.json(JSON.parse(draft.payload))
})
engineApi.get('/seo/:id',async c=>{
  const row=await one<{id:string;payload:string}>(c.env,'SELECT id,payload FROM seo_editions WHERE id=?',c.req.param('id'))
  if(!row)return fail(404,'Edition unavailable')
  return c.json({id:row.id,packet:JSON.parse(row.payload)})
})
engineApi.get('/calendar/:id',async c=>{
  const slot=await one<{payload:string;fingerprint:string}>(c.env,'SELECT payload,fingerprint FROM growth_calendar WHERE id=?',c.req.param('id'))
  if(!slot)return fail(404,'Slot unavailable')
  return c.json({packet:JSON.parse(slot.payload),fingerprint:slot.fingerprint})
})
const command=z.discriminatedUnion('action',[
  z.object({action:z.literal('seo'),id:z.string().regex(/^[a-f0-9]{64}$/),decision:z.enum(['publish','reject','withdraw'])}).strict(),
  z.object({action:z.literal('calendar'),id:z.string().min(1).max(80),fingerprint:z.string().regex(/^[a-f0-9]{64}$/),approve:z.boolean()}).strict(),
  z.object({action:z.literal('configure'),mode:z.number().int().min(0).max(3),paused:z.boolean(),exploration:z.number().int().min(0).max(50)}).strict(),
  z.object({action:z.literal('bootstrap')}).strict(),
  z.object({action:z.literal('revert'),id:z.uuid()}).strict(),
  z.object({action:z.literal('review'),ids:z.array(z.string().regex(/^[a-f0-9]{64}$/)).min(1).max(20),status:z.enum(['approved','rejected'])}).strict(),
  z.object({action:z.literal('schedule'),id:z.string().regex(/^[a-f0-9]{64}$/),due:z.number().int()}).strict()
])
engineApi.post('/control',async c=>{
  const v=await body(c,command)
  const env=c.env,time=now()
  if(v.action==='seo')return c.json(await decideSEO(env,v.id,v.decision,time))
  if(v.action==='calendar')return c.json(await decideSlot(env,v.id,v.fingerprint,v.approve,time))
  if(v.action==='bootstrap')return c.json({result:await tick(env,time,false,true)})
  const operations=[]
  if(v.action==='configure'){
    operations.push(env.DB.prepare('UPDATE engine_control SET mode=?,paused=?,exploration=? WHERE id=1').bind(v.mode,Number(v.paused),v.exploration))
    if(v.paused||v.mode<3)operations.push(env.DB.prepare("UPDATE engine_tests SET state='interrupted',decided=? WHERE state='running'").bind(time))
  }
  if(v.action==='revert'){
    const active=await one(env,"SELECT id FROM engine_tests WHERE id=? AND state IN ('running','live')",v.id)
    if(!active)return fail(409,'No active test')
    operations.push(env.DB.prepare("UPDATE engine_tests SET state='reverted',decided=? WHERE id=?").bind(time,v.id),
      env.DB.prepare("UPDATE engine_tests SET state='interrupted',decided=? WHERE state='running'").bind(time))
  }
  if(v.action==='review'){
    if(v.status==='approved'&&await one(env,`SELECT id FROM engine_drafts WHERE kind='newsletter' AND id IN (${v.ids.map(()=>'?').join(',')})`,...v.ids))
      return fail(409,'Review the dated newsletter in Calendar')
    for(const id of v.ids)operations.push(env.DB.prepare(`UPDATE engine_drafts SET state=?,reviewed=?
      WHERE id=? AND state IN ('draft','approved','scheduled')`).bind(v.status,time,id))
  }
  if(v.action==='schedule'){
    if(!connections(env).social||v.due<time||v.due>time+30*86400)return fail(409,'Scheduling is unavailable')
    if(!await one(env,"SELECT id FROM engine_drafts WHERE id=? AND kind='media' AND state='approved'",v.id))return fail(409,'Approve this exact draft first')
    operations.push(env.DB.prepare("UPDATE engine_drafts SET state='scheduled',due=? WHERE id=? AND state='approved'").bind(v.due,v.id))
  }
  await env.DB.batch([...operations,audit(env,v.action==='revert'?'reverted':v.action,'id' in v?v.id:'policy',v,'admin')])
  return c.json({ok:true})
})
