import {all,one,digest,run,type Env} from './core'
import {dayKey,daySeconds} from '../shared/learning'
import {readingSchema,type Reading,type Plate} from '../shared/guides'
import {controls} from './learning'

export function pictureKey(p:Plate){return p.digest+'.'+p.format}
function size(b:Uint8Array,format:string){
  if(b.length<24)return
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength)
  if(format==='png'){
    if(v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||v.getUint32(12)!==0x49484452)return
    return [v.getUint32(16),v.getUint32(20)]
  }
  if(v.getUint16(0)!==0xffd8)return
  for(let i=2;i+9<b.length;){
    if(b[i++]!==255)return
    const marker=b[i++],length=v.getUint16(i)
    if(length<2||i+length>b.length)return
    if([192,193,194].includes(marker))return [v.getUint16(i+5),v.getUint16(i+3)]
    i+=length
  }
}
export async function picture(env:Env,key:string,plate?:Plate){
  if(!/^[a-f0-9]{64}\.(jpg|png)$/.test(key))return
  const asset=await env.PHOTOS.get('editorial/'+key)
  if(!asset||asset.size>1500000)return
  const bytes=await asset.arrayBuffer()
  const b=new Uint8Array(bytes)
  const dimensions=size(b,key.split('.')[1])
  if(!dimensions||plate&&(dimensions[0]!==plate.width||dimensions[1]!==plate.height))return
  return (await digest(bytes))===key.split('.')[0]?bytes:undefined
}
export async function servePicture(env:Env,key:string,preview=false){
  const none=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
  if(!/^[a-f0-9]{64}\.(jpg|png)$/.test(key))return none()
  const rows=await all<{path:string}>(env,`SELECT path FROM research_images WHERE file=? AND (visible=1 OR ?=1) LIMIT 1`,key,preview?1:0)
  if(!rows.length)return none()
  const bytes=await picture(env,key)
  return bytes?new Response(bytes,{headers:{'Content-Type':key.endsWith('.png')?'image/png':'image/jpeg',
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...(preview?{'X-Robots-Tag':'noindex'}:{})}}):none()
}
export async function verified(env:Env,path:string,input:unknown,time:number,targets:string[]=[]):Promise<Reading|undefined>{
  const checked=readingSchema.safeParse(input)
  if(!checked.success)return
  const r=checked.data
  if(r.study.checked>dayKey(time)||r.study.checked<dayKey(time-30*daySeconds))return
  const dest=r.study.links.map(l=>l.path)
  if(dest.includes(path)||targets.some(t=>!dest.includes(t)))return
  const live=await all<{path:string}>(env,'SELECT path FROM growth_guides WHERE approved_on IS NOT NULL')
  if(dest.some(p=>!live.some(g=>g.path===p)))return
  if(!await picture(env,pictureKey(r.study.photo),r.study.photo))return
  return r
}
export async function processResearch(env:Env,time:number){
  const deadline=env.GROWTH_AUTOPUBLISH==='web-v2'?time-7*daySeconds:time
  const control=await controls(env)
  if(!control||control.paused||control.mode<2)return
  const waiting=await all<{base:string;body:string}>(env,"SELECT base,body FROM research_inbox WHERE status='submitted' ORDER BY submitted LIMIT 6")
  for(const item of waiting){
    const b=await one<{id:string;path:string;kind:string;topic:string;parent:string;payload:string;created:number}>(env,
      "SELECT * FROM seo_briefs WHERE id=? AND state='research'",item.base)
    const c=b?null:await one<{id:string;path:string;due:number;payload:string}>(env,
      "SELECT * FROM growth_calendar WHERE fingerprint=? AND kind='article' AND state='review' AND due>?",item.base,deadline)
    const packet=JSON.parse((b??c)?.payload??'{}')
    const path=b?.path??c?.path
    const reading=path&&await verified(env,path,JSON.parse(item.body),time,c?packet.sources.map((s:{path:string})=>s.path):[])
    const duplicate=reading&&await one(env,`SELECT 1 FROM research_inbox WHERE status='accepted' AND base<>?
      AND json_extract(body,'$.study.sections')=json_extract(?,'$.study.sections') LIMIT 1`,item.base,item.body)
    if(!reading||duplicate){
      await run(env,"UPDATE research_inbox SET status='held',reason='Check duplicate text, date, depth, links, image or brief' WHERE base=? AND status='submitted'",item.base)
      continue
    }
    const sql:D1PreparedStatement[]=[]
    if(b){
      if(b.kind==='guide')packet.guide={...packet.guide,...reading}
      else packet.revision={...packet.revision,research:reading}
      const payload=JSON.stringify(packet)
      const parent=b.kind==='guide'?b.id:b.parent
      const id=await digest(JSON.stringify([b.kind,b.path,b.topic,parent,payload]))
      sql.push(env.DB.prepare(`INSERT OR IGNORE INTO seo_editions(id,path,kind,topic,parent,payload,created)
        SELECT ?,path,kind,topic,?,?,created FROM seo_briefs WHERE id=? AND state='research'
        AND NOT EXISTS(SELECT 1 FROM seo_editions WHERE path=? AND state='draft')`).bind(id,parent,payload,b.id,b.path),
        env.DB.prepare("UPDATE seo_briefs SET state='used' WHERE id=? AND EXISTS(SELECT 1 FROM seo_editions WHERE id=? AND state='draft')").bind(b.id,id))
    }else if(c){
      packet.article.research=reading
      const payload=JSON.stringify(packet)
      const fingerprint=await digest(JSON.stringify([c.id,c.due,'article',c.path,payload]))
      sql.push(env.DB.prepare(`UPDATE growth_calendar SET state='draft',reason=NULL,payload=?,fingerprint=?
        WHERE id=? AND state='review' AND fingerprint=? AND due>?`).bind(payload,fingerprint,c.id,item.base,deadline))
    }
    if(sql.length){
      const results=await env.DB.batch(sql)
      if(results[0].meta.changes)await run(env,"UPDATE research_inbox SET status='accepted',reason=NULL WHERE base=?",item.base)
    }
  }
}
