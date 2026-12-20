import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {guidePath,validateEdition} from '../src/shared/guides.ts'
const base=process.argv[2]
assert.ok(['https://numiagent.com','https://staging.numiagent.com'].includes(base))
const live=base==='https://numiagent.com'
async function get(path) {
  const response=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(20000)})
  assert.equal(response.status,200,path+' '+response.status)
  assert.equal((response.headers.get('x-robots-tag')??'').includes('noindex'),!live)
  return response
}
const guides=validateEdition(JSON.parse(await readFile('editorial/guides.json','utf8')))
const sitemap=await (await get('/sitemap.xml')).text()
const paths=['/reference','/es','/pt-br','/pt-br/identificar','/es/identificar','/scan',...guides.map(guidePath)]
for(const path of paths){
  const canonical='https://numiagent.com'+path
  assert.equal(sitemap.split('<loc>'+canonical+'</loc>').length,2,path)
  const page=await (await get(path)).text()
  assert.ok(page.includes('rel="canonical" href="'+canonical+'"'),path)
  if(path!=='/es'&&path!=='/pt-br')assert.ok(page.includes('id="public-data"'),path)
  assert.ok(page.includes('id="app" data-rendered="server"'),path)
  const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph']
  const guide=guides.find(g=>guidePath(g)===path)
  if(guide){
    assert.equal(schema[0].headline,guide.title)
    assert.equal(schema[1]['@type'],'BreadcrumbList')
    assert.equal(schema[0].citation.length,guide.sources.length)
    if(guide.image){
      const image=await get('/reference/images/'+guide.image.digest+'.png')
      assert.equal(createHash('sha256').update(new Uint8Array(await image.arrayBuffer())).digest('hex'),guide.image.digest)
    }
  }
  if(path==='/scan'||path.endsWith('/identificar')) assert.ok(!page.includes('numiagent-ga4'))
}
console.log(base,paths.length,'canonical pages, sitemap, crawler rules, structured data and R2 hashes passed')
if(process.argv.includes('--scan')){
  const data=await readFile('../ios/NumiAgent/Assets.xcassets/DemoNickel.imageset/jefferson-nickel.jpg')
  const response=await fetch(base+'/api/v1/growth/identify',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},
    body:JSON.stringify({photos:[data.toString('base64')]}),signal:AbortSignal.timeout(65000)})
  const result=await response.json()
  console.log('Public demo scan',response.status,result)
  assert.equal(response.status,200)
  assert.match(JSON.stringify(result.matches),/nickel|five cents|5 cents|jefferson/i)
}
