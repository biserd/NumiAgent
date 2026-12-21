import {refreshStore} from './storeResearch'
import {createRemoteJWKSet,jwtVerify} from 'jose'
import {z} from 'zod'
import {body,digest,fail,now,type WebContext,type Env} from './core'
import {dayKey,daySeconds} from '../shared/learning'
const keys=createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'))
const page=z.enum(['Scan','Collection','World','Banknotes','Sets'])
const payload=z.object({
  version:z.string().regex(/^\d+(\.\d+){0,2}$/),
  reports:z.enum(['connected','permission required','no request','pending','unavailable']),
  pages:z.array(z.object({intent:page,ppid:z.uuid(),status:z.string().regex(/^[A-Z_]{2,50}$/),visible:z.boolean(),verified:z.boolean()}).strict()).max(5),
  results:z.array(z.object({day:z.iso.date(),intent:z.union([page,z.literal('All')]),metric:z.enum(['impressions','views','downloads']),n:z.number().int().min(0).max(1e9)}).strict()).max(180)
}).strict()
export function trustedWorkflow(p:Record<string,unknown>){
  return p.repository_id==='1121219233'&&p.repository==='biserd/NumiAgent'&&p.ref==='refs/heads/main'&&
    p.environment==='app-store'&&p.workflow_ref==='biserd/NumiAgent/.github/workflows/storefront.yml@refs/heads/main'&&
    (p.event_name==='schedule'||p.event_name==='workflow_dispatch')
}
export async function receiveStore(c:WebContext){
  if(c.env.APP_MODE!=='production')return fail(403,'Production only')
  const bearer=c.req.header('Authorization')?.match(/^Bearer (\S{10,16000})$/)?.[1]
  if(!bearer)return fail(403,'Workflow required')
  const data=await body(c,z.union([payload,z.object({operation:z.literal('native-research')}).strict()]))
  const proof=await jwtVerify(bearer,keys,{issuer:'https://token.actions.githubusercontent.com',
    audience:'https://numiagent.com/aso/'+await digest(JSON.stringify(data)),algorithms:['RS256'],maxTokenAge:300}).catch(()=>null)
  if(!proof?.payload.iat||!trustedWorkflow(proof.payload))return fail(403,'Workflow required')
  const at=proof.payload.iat
  if(at>now()+30)return fail(400,'Invalid timestamp')
  if('operation' in data){
    if(proof.payload.event_name!=='workflow_dispatch')return fail(403,'Manual dispatch required')
    return c.json({ok:true,summary:await refreshStore(c.env,now(),fetch,true)})
  }
  if(new Set(data.pages.map(p=>p.intent)).size!==data.pages.length||
    data.results.some(r=>r.day>dayKey(at)||r.day<dayKey(at-40*daySeconds)))return fail(400,'Invalid report')
  await syncStore(c.env,data,at)
  return c.json({ok:true})
}
export async function syncStore(env:Env,data:z.infer<typeof payload>,at:number){
  const batch=[env.DB.prepare(`INSERT INTO aso_receipts VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    received=excluded.received,reports=excluded.reports,version=excluded.version,details=excluded.details
    WHERE excluded.received>received`).bind(at,data.reports,data.version,JSON.stringify(data.pages))]
  const guard='(SELECT received FROM aso_receipts WHERE id=1)=?'
  // A complete snapshot replaces the active set. Never accept a new destination
  // from the network. Only pre-registered page UUIDs can receive traffic.
  batch.push(env.DB.prepare('UPDATE aso_destinations SET enabled=0 WHERE '+guard).bind(at))
  for(const p of data.pages)if(p.visible&&p.verified&&p.status==='APPROVED')
    batch.push(env.DB.prepare("UPDATE aso_destinations SET enabled=1 WHERE intent=? AND page_id=? AND "+guard).bind(p.intent,p.ppid,at))
  for(const r of data.results){
    batch.push(env.DB.prepare('INSERT OR REPLACE INTO aso_results SELECT ?,?,?,? WHERE '+guard).bind(r.day,r.intent,r.metric,r.n,at))
    if(r.intent==='All')batch.push(env.DB.prepare('INSERT OR REPLACE INTO growth_daily SELECT ?,?,? WHERE '+guard)
      .bind(r.day,r.metric==='downloads'?'downloads':'store_'+r.metric,r.n,at))
  }
  batch.push(env.DB.prepare("DELETE FROM aso_results WHERE day<date('now','-365 days')"))
  await env.DB.batch(batch)
}
