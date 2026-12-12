import assert from 'node:assert/strict'
import {collectorTools,draftTools} from '../src/shared/collectorTools.ts'

const base=process.argv[2]
const live=base==='https://numiagent.com'
assert.ok(live||base==='https://staging.numiagent.com')
async function get(path,expected=200,init={}){
  const res=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(30000),...init})
  assert.equal(res.status,expected,path+' '+res.status)
  return res
}
for(const path of ['/admin/growth','/api/v1/engine/center','/api/v1/engine/draft/abc']){
  const r=await get(path,403)
  assert.match(r.headers.get('cache-control'),/no-store/)
}
await get('/api/v1/engine/control',403,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}'})
assert.equal((await get('/api/v1/engine/experiment',204,{method:'POST',headers:{Origin:base,'Sec-GPC':'1'}})).status,204)
const map=await (await get('/sitemap.xml')).text()
assert.ok(!map.includes('/admin/growth')&&!map.includes('/weekly<'))
const paths=['/tools',...Object.keys(live?collectorTools:{...collectorTools,...draftTools}).map(s=>'/tools/'+s)]
for(const path of paths){
  const canon='https://numiagent.com'+path
  const html=await (await get(path)).text()
  assert.ok(html.includes('data-rendered="server"')&&html.includes('rel="canonical" href="'+canon+'"'),path)
  assert.equal(map.split('<loc>'+canon+'</loc>').length,2,path)
  if(path.startsWith('/tools/'))assert.ok(!html.includes('numiagent-ga4'))
}
if(live)for(const key of Object.keys(draftTools))assert.ok(!map.includes('/tools/'+key))
assert.match((await get('/weekly')).headers.get('x-robots-tag'),/noindex/)
console.log(base,paths.length,'tool pages, SSR and sitemap verified. Private routes, GPC and noindex checks passed.')
