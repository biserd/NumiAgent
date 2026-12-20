import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'

export async function checkReadiness(base){
  const get=async(path,options={})=>{
    const response=await fetch(base+path,options)
    assert.equal(response.status,200,path+' returned '+response.status)
    return response
  }
  const read=async path=>(await get(path)).json()
  const catalog=await get('/.well-known/api-catalog')
  assert.match(catalog.headers.get('content-type'),/^application\/linkset\+json/)
  const {linkset}=await catalog.json()
  assert.deepEqual(linkset.map(s=>s.anchor),[base+'/api/v1',base+'/mcp'])
  for(const service of linkset)for(const rel of ['service-doc','service-desc']){
    const url=new URL(service[rel][0].href)
    assert.equal(url.origin,base)
    await get(url.pathname,{method:'HEAD'})
  }
  const directory=await read('/.well-known/ard.json')
  assert.equal(directory.entries[0].url,base+'/developers/mcp/server.json')
  assert.ok(directory.entries[0].capabilities.includes('search_catalog'))
  const search=await get('/.well-known/search?q=roman+coins')
  assert.match(search.headers.get('content-type'),/^text\/markdown/)
  assert.match(await search.text(),/\/blog\/identify-roman-coins/)
  for(const lang of ['es','pt-BR']){
    const response=await get('/.well-known/search?q=monedas+moedas&lang='+lang)
    assert.equal(response.headers.get('content-language'),lang)
    assert.ok((await response.text()).includes('/'+lang.toLowerCase()+'/blog/'))
  }
  assert.equal((await fetch(base+'/.well-known/search?q='+('a'.repeat(101)))).status,400)
  const empty=await (await get('/.well-known/search?q=neverecho123456')).text()
  assert.equal(empty,'# Search results\n\nNo results found.\n')
  const card=await read('/.well-known/mcp/server-card.json')
  assert.equal(card.transport.endpoint,base+'/mcp')
  const resource=await read('/.well-known/oauth-protected-resource/mcp')
  assert.equal(resource.resource,base+'/mcp')
  assert.deepEqual(resource.scopes_supported,card.authentication.scopes)
  assert.deepEqual(await read('/.well-known/oauth-protected-resource'),resource)
  const issuer=await read('/.well-known/oauth-authorization-server')
  assert.equal(issuer.issuer,base)
  assert.ok(issuer.code_challenge_methods_supported.includes('S256'))
  assert.equal((await fetch(base+'/mcp')).status,401)
  assert.equal((await fetch(base+'/api/v1/items',{headers:{Accept:'text/markdown'}})).status,401)
  for(const path of ['/app','/launch-email','/weekly']){
    const res=await get(path,{headers:{Accept:'text/markdown'}})
    assert.match(res.headers.get('content-type'),/^text\/html/,path)
  }
  const skills=await read('/.well-known/agent-skills/index.json')
  assert.equal(skills.skills.length,2)
  for(const skill of skills.skills){
    assert.equal(skill.type,'skill-md')
    const doc=await (await get(skill.url)).text()
    assert.ok(doc.startsWith('---\nname: '+skill.name+'\n'))
    assert.equal(skill.digest,'sha256:'+createHash('sha256').update(doc).digest('hex'))
  }
  assert.match(await (await get('/auth.md')).text(),/S256/)
  assert.match(await (await get('/llms.txt')).text(),/NumiAgent/)
  const robots=await (await get('/robots.txt')).text()
  if(base.includes('staging.'))assert.match(robots,/Disallow: \/\s*$/)
  else assert.match(robots,/Content-Signal: search=yes, ai-input=yes, ai-train=no/i)
  for(const [path,lang] of [['/','en'],['/es','es'],['/pt-br','pt-BR'],['/scan','en'],['/developers/mcp','en'],['/blog/start-a-digital-coin-catalog','en']]){
    const md=await get(path,{headers:{Accept:'text/markdown, text/html;q=0.5'}})
    assert.match(md.headers.get('content-type'),/^text\/markdown/,path)
    assert.equal(md.headers.get('content-language'),lang)
    assert.match(md.headers.get('vary'),/accept/i)
    const text=await md.text()
    assert.match(text,/^# .+/m,path+' '+text.slice(0,110))
    assert.ok(text.includes('https://numiagent.com'+path))
    assert.doesNotMatch(text,/<script|<form|<html|__VUE|public-data|page-translations|numis_session|G-X6DV07YFCJ/i)
    if(path.startsWith('/blog/'))assert.match(text,/https:\/\/numiagent.com\/downloads\/coin-inventory.xlsx/)
    if(path==='/')console.log(text.slice(0,340))
    const html=await get(path,{headers:{Accept:'text/html, text/markdown;q=0'}})
    assert.match(html.headers.get('content-type'),/^text\/html/)
    assert.match(html.headers.get('link'),/rel="api-catalog"/)
    assert.match(html.headers.get('vary'),/accept/i)
    const markup=await html.text()
    assert.ok(markup.includes('<main'))
    assert.ok(markup.includes('name="agent:endpoint"'))
  }
  const head=await get('/',{method:'HEAD',headers:{Accept:'text/markdown'}})
  assert.match(head.headers.get('content-type'),/^text\/markdown/)
  assert.equal(await head.text(),'')
  console.log('Public discovery, localized Markdown, privacy and OAuth checks passed on '+base)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await checkReadiness(new URL(process.argv[2]).origin)
