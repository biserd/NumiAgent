import { createHash } from 'node:crypto'
import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { validateEdition,guidePath } from '../src/shared/guides.ts'
const read=async file=>JSON.parse(await readFile('editorial/'+file+'.json','utf8'))
const guides=validateEdition(await read('guides'))
const hash=input=>createHash('sha256').update(input).digest('hex')
const edition=hash(JSON.stringify(guides))
const approval=await read('approval')
const today=new Date().toISOString().slice(0,10)
const approved=approval?.edition===edition && /^[a-z0-9][a-z0-9 ._@-]{1,79}$/i.test(approval?.editor)
  && /^\d{4}-\d\d-\d\d$/.test(approval?.date) && approval.date<=today && new Date(approval.date).toISOString().startsWith(approval.date)
if(approval && !approved) throw Error('Approval stale or invalid. Return to draft and request a new review.')
console.log(guides.length, 'guides', edition, approved?'approved':'draft')
const out='.wrangler/editorial'
await mkdir(out,{recursive:true})
const sql=s=>"'"+s.replaceAll("'","''")+"'"
const rows=['DELETE FROM growth_guides;']
const review=['# NumiAgent editorial review','Edition `'+edition+'`','Check both sides, dates, source support and image rights. Social copy needs its own review.']
const social=[]
const images=new Set()
for(const g of guides) {
  const path=guidePath(g)
  const url='https://numiagent.com'+path
  review.push('## '+g.title,g.issuer+' · '+g.denomination+' · '+g.period,g.summary,g.front,g.back,g.check,
    g.sources.map(s=>'['+s.name+']('+s.url+')').join(' · '))
  if(g.image){
    const file='editorial/'+g.image.digest+'.png'
    const bytes=await readFile(file)
    if(hash(bytes)!==g.image.digest || bytes.length>1500000 || bytes.readUInt32BE()!==0x89504e47) throw Error('Invalid image '+file)
    review.push('Image ['+g.image.credit+']('+g.image.source+') · '+g.image.license)
    images.add(g.image.digest)
  }
  social.push({path,edition,state:'needs separate human approval',post:g.summary+' '+url,
    video:[['Show both sides',g.summary],['Zoom in on the front',g.front],['Turn the piece over',g.back],['Show what to verify',g.check]],
    sources:g.sources})
  rows.push('INSERT INTO growth_guides(path,category,title,record,image_digest,edition,approved_by,approved_on) VALUES('+
    [path,g.category,g.title,JSON.stringify(g),g.image?.digest??'',edition,approved?approval.editor:'TEST ONLY',approved?approval.date:today].map(sql).join(',')+');')
}
await writeFile(out+'/review.md',review.join('\n\n')+'\n')
await writeFile(out+'/social-drafts.json',JSON.stringify(social,null,2))
if(process.argv.includes('--fixtures')) await writeFile(out+'/fixture.sql',rows.join('\n'))
if(process.argv.includes('--publish')){
  if(!approved) throw Error('Editorial approval required')
  const config=JSON.parse(await readFile('wrangler.deploy.json','utf8'))
  if(!['staging','production'].includes(config.vars.APP_MODE)||config.name!=='numisgraph-'+config.vars.APP_MODE) throw Error('Invalid deploy target')
  function wrangler(...args){
    const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config','wrangler.deploy.json','--remote'],{stdio:'inherit'})
    if(result.status!==0) throw Error('Publishing stopped')
  }
  for(const digest of images) wrangler('r2','object','put',config.name+'/editorial/'+digest+'.png','--file','editorial/'+digest+'.png','--content-type','image/png')
  await writeFile(out+'/publish.sql',rows.join('\n'))
  wrangler('d1','execute','DB','--file',out+'/publish.sql','--yes')
}
