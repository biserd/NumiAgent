import {z} from 'zod'
import {boundedBody,fail,now,run,type Env} from './core'

export async function sendWeekly(env:Env,reader:string,email:string,campaign:string,id:string,subject:string,text:string,manage:string,time:number,http:typeof fetch=fetch){
  if(!env.RESEND_API_KEY||!env.WEEKLY_POSTAL_ADDRESS?.trim()||env.APP_MODE!=='production'||env.APP_ORIGIN!=='https://numiagent.com')throw Error('Missing sender settings')
  const url=env.APP_ORIGIN+'/api/v1/weekly/unsubscribe/'+manage
  const response=await http('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'weekly/'+id},
    body:JSON.stringify({from:'NumiAgent Weekly <hello@numiagent.com>',to:[email],subject,
      text:text+'\n\nManage preferences or unsubscribe\n'+env.APP_ORIGIN+'/weekly#manage='+manage+'\n\n'+env.WEEKLY_POSTAL_ADDRESS.trim(),
      headers:{'List-Unsubscribe':'<'+url+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})
  })
  if(!response.ok)throw Error('Provider unavailable')
  const {id:message}=z.object({id:z.uuid()}).parse(await response.json())
  await run(env,"INSERT INTO weekly_messages VALUES(?,?,?,'accepted',?)",message,reader,campaign,time)
}

const bytes=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const reasons={'email.bounced':'bounce','email.complained':'complaint','email.suppressed':'suppressed'} as const
export async function receiveResend(env:Env,req:Request,time=now()){
  const secret=env.RESEND_WEBHOOK_SECRET
  const stamp=req.headers.get('svix-timestamp'),id=req.headers.get('svix-id'),sig=req.headers.get('svix-signature')
  if(!secret?.startsWith('whsec_')||!stamp||!/^\d{10}$/.test(stamp)||Math.abs(time-Number(stamp))>300||!id||!sig)
    return fail(403,'Invalid signature')
  const raw=await boundedBody(req,128*1024)
  const prefix=new TextEncoder().encode(id+'.'+stamp+'.')
  const payload=new Uint8Array(prefix.length+raw.length)
  payload.set(prefix);payload.set(raw,prefix.length)
  const key=await crypto.subtle.importKey('raw',bytes(secret.slice(6)),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  let valid=false
  for(const part of sig.split(' ').slice(0,5)){
    if(!/^v1,[A-Za-z0-9+/]{43}=$/.test(part))continue
    if(await crypto.subtle.verify('HMAC',key,bytes(part.slice(3)),payload)){valid=true;break}
  }
  if(!valid)return fail(403,'Invalid signature')
  // Team-wide endpoint. Only previously accepted NumiAgent Weekly IDs can update our records.
  const event=z.object({type:z.enum(['email.bounced','email.complained','email.suppressed']),data:z.object({email_id:z.uuid()})})
    .safeParse(JSON.parse(new TextDecoder().decode(raw)))
  if(!event.success)return
  const message=event.data.data.email_id,reason=reasons[event.data.type]
  await env.DB.batch([
    env.DB.prepare("UPDATE weekly_readers SET suppressed=?,proof=NULL,manage=NULL WHERE id=(SELECT reader FROM weekly_messages WHERE message=?) AND (suppressed IS NULL OR suppressed='unsubscribe')").bind(reason,message),
    env.DB.prepare("UPDATE weekly_messages SET status=?,updated=? WHERE message=? AND status='accepted'").bind(reason,time,message)
  ])
}
