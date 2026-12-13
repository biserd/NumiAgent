// Stage researched text and licensed photographs only. No approval or publishing command.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,realpathSync} from 'node:fs'
import {basename,resolve,sep} from 'node:path'
import {readingSchema} from '../src/shared/guides.ts'
const [mode,stage,file]=process.argv.slice(2)
if(!['queue','check','submit'].includes(mode)||!['production','staging'].includes(stage))throw Error('Use queue, check or submit and name staging or production.')
const conf='.wrangler/'+stage+'.json'
const root=realpathSync('.wrangler')+sep
function local(name){
  if(!name||name!==basename(name))throw Error('Use a filename in .wrangler')
  const f=realpathSync(resolve(root,name))
  if(!f.startsWith(root))throw Error('Untrusted path')
  return f
}
const config=mode==='check'?null:JSON.parse(readFileSync(conf,'utf8'))
const target='numisgraph-'+stage
if(config&&(config.name!==target||config.vars.APP_MODE!==stage||config.vars.APP_ORIGIN!=='https://'+(stage==='production'?'':'staging.')+'numiagent.com'||config.r2_buckets.find(b=>b.binding==='PHOTOS')?.bucket_name!==target||config.d1_databases.find(b=>b.binding==='DB')?.database_name!==target))throw Error('Check the target bindings')
const wr=(...args)=>execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--remote','--config',conf],{encoding:'utf8',windowsHide:true,maxBuffer:4e6})
const sql=query=>JSON.parse(wr('d1','execute','DB','--json','--command',query))[0]
const queue=()=>sql(`SELECT b.id AS base,b.kind,b.path,b.topic,NULL AS due,NULL AS required,i.status,i.reason FROM seo_briefs b
  LEFT JOIN research_inbox i ON b.id=i.base WHERE b.state='research'
  UNION ALL SELECT c.fingerprint,c.kind,c.path,c.subject,c.due,json_extract(c.payload,'$.sources'),i.status,i.reason
  FROM growth_calendar c LEFT JOIN research_inbox i ON i.base=c.fingerprint WHERE c.state='review' AND c.kind='article' AND c.due>unixepoch()
  ORDER BY due ASC NULLS LAST LIMIT 60`).results.map(x=>({...x,required:JSON.parse(x.required||'[]').map(s=>s.path)}))
if(mode==='queue'){
  console.log(JSON.stringify(queue(),null,2))
}else{
  const inputs=JSON.parse(readFileSync(local(file),'utf8'))
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>6||new Set(inputs.map(i=>i.base)).size!==inputs.length)throw Error('Use one to six distinct briefs')
  const tasks=config?queue():[]
  const plot=config?new Set(sql('SELECT path FROM growth_guides WHERE approved_on IS NOT NULL').results.map(g=>g.path)):null
  const clean=inputs.map(({base,file,reading})=>{
    if(!/^[a-f0-9]{64}$/.test(base))throw Error('Brief id required')
    const task=tasks.find(t=>t.base===base)
    if(config&&(!task||task.status&&task.status!=='held'))throw Error('Recheck queue before submitting')
    const r=readingSchema.parse(reading)
    const age=Date.parse(new Date().toISOString().slice(0,10))-Date.parse(r.study.checked)
    if(age<0||age>30*86400000)throw Error('Check sources again')
    const links=r.study.links.map(l=>l.path)
    if(plot&&(links.includes(task.path)||links.some(p=>!plot.has(p))||task.required.some(p=>!links.includes(p))))throw Error('Check live internal links')
    const src=local(file),bytes=readFileSync(src),photo=r.study.photo
    if(bytes.length>1500000||createHash('sha256').update(bytes).digest('hex')!==photo.digest||
      (photo.format==='png'?bytes.readUInt32BE(0)!==0x89504e47:bytes.readUInt16BE(0)!==0xffd8))throw Error('Check original photo hash, type and size')
    return {base,src,photo,body:JSON.stringify(r)}
  })
  const quote=s=>"'"+s.replaceAll("'","''")+"'"
  for(const {base,src,photo,body} of clean){
    if(mode==='submit'){
      wr('r2','object','put',target+'/editorial/'+photo.digest+'.'+photo.format,'--file',src,'--content-type',photo.format==='png'?'image/png':'image/jpeg')
      const result=sql(`INSERT INTO research_inbox(base,body) VALUES(${quote(base)},${quote(body)})
        ON CONFLICT(base) DO UPDATE SET status='submitted',reason=NULL,body=excluded.body,submitted=unixepoch() WHERE status='held'`)
      if(!result.success||result.meta.changes!==1)throw Error('Check receipt before retrying')
    }
    console.log(base.slice(0,12),mode==='submit'?'submitted for Worker validation':'passed local checks')
  }
}
