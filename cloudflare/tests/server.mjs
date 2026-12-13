import {example,photoFile} from './research-fixture.mjs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const wrangler = resolve('node_modules/wrangler/bin/wrangler.js')
export async function localServer(port) {
  const storage = await mkdtemp(join(tmpdir(),'numis-worker-'))
  const url = 'http://127.0.0.1:'+port
  const vars = join(storage,'test.vars')
  await writeFile(vars,'APP_MODE=test\nAPP_ORIGIN='+url+'\n')
  const env = {...process.env,WRANGLER_SEND_METRICS:'false',NODE_NO_WARNINGS:'1',WRANGLER_LOG_PATH:join(storage,'wrangler.log')}
  const init = spawn(process.execPath,[wrangler,'d1','migrations','apply','DB','--local','--persist-to',storage],{env,stdio:'inherit'})
  const [code] = await once(init,'exit')
  if (code!==0) throw new Error('D1 local migration failed')
  for (const args of [['scripts/editorial.mjs','--fixtures'],[wrangler,'d1','execute','DB','--local','--persist-to',storage,'--file','.wrangler/editorial/fixture.sql']]){
    const child=spawn(process.execPath,args,{env,stdio:'inherit'})
    if((await once(child,'exit'))[0]!==0) throw new Error('Local growth fixture setup failed')
  }
  const catalog = join(storage,'catalog.sql')
  const testSeo="INSERT INTO seo_terms VALUES('1983 quarter value',120,'[]',date('now'),date('now'),'gap','/reference/us-coins/1983-quarter','Local test fixture');"
    +" INSERT INTO growth_revisits VALUES('/blog/photograph-coins-and-banknotes','2026-11-29',7,date('now'),'review','Few scan starts. Test a more relevant invitation.','{}'); "
  const admin = spawn(process.execPath,[wrangler,'d1','execute','DB','--local','--persist-to',storage,
    '--command',testSeo+"INSERT INTO engine_admin VALUES('"+(await import('node:crypto')).createHash('sha256').update('editor@example.test').digest('hex')+"')"],{env,stdio:'inherit'})
  if((await once(admin,'exit'))[0]!==0) throw Error('Local growth admin setup failed')
  await writeFile(catalog,(await readFile('reference-catalog/schema.sql','utf8'))+'\n'+await readFile('tests/reference-catalog.sql','utf8'))
  const seed = spawn(process.execPath,[wrangler,'d1','execute','REFERENCE_CATALOG','--local','--persist-to',storage,'--file',catalog],{env,stdio:'inherit'})
  const [seedCode] = await once(seed,'exit')
  if (seedCode!==0) throw new Error('D1 reference catalog setup failed')
  const local=async args=>{
    const child=spawn(process.execPath,[wrangler,...args,'--local','--persist-to',storage],{env,stdio:'inherit'})
    if((await once(child,'exit'))[0]!==0)throw Error('Research fixture setup failed')
  }
  await local(['r2','object','put','numisgraph-local/'+photoFile,'--file',photoFile])
  async function research(panel,packet){
    const submissions=panel.seo.filter(d=>d.state==='research').map(r=>[r.id,undefined])
    submissions.push([panel.calendar.find(r=>r.kind==='article').fingerprint,packet.sources.map(s=>s.path)])
    const fixture=(id,paths)=>{
      const input=example(Date.now()/1000,paths)
      input.study.sections[0].heading+=' '+id.slice(0,10)
      return input
    }
    const script=join(storage,'research.sql')
    await writeFile(script,submissions.map(([id,paths])=>"INSERT INTO research_inbox(base,body) VALUES('"+id+"','"+JSON.stringify(fixture(id,paths)).replaceAll("'","''")+"');").join('\n'))
    await local(['d1','execute','DB','--file',script])
  }
  const worker=spawn(process.execPath,[wrangler,'dev','--ip','127.0.0.1','--port',String(port),'--inspector-port',String(port+1000),'--persist-to',storage,'--env-file',vars],{env,stdio:['ignore','pipe','pipe']})
  function close() {
    if (worker.exitCode!==null) return
    if (process.platform==='win32') spawn('taskkill.exe',['/PID',String(worker.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})
    else worker.kill('SIGINT')
  }
  let logs=''
  for (const stream of [worker.stdout,worker.stderr]) stream.on('data',chunk=>{logs=(logs+chunk.toString()).slice(-24000)})
  const deadline=Date.now()+65000
  while(Date.now()<deadline) {
    if(worker.exitCode!==null) throw new Error(logs)
    try { if ((await fetch(url+'/api/v1/health',{signal:AbortSignal.timeout(3000)})).ok) return {url,research,logs:()=>logs,close} }
    catch {}
    await new Promise(resolve=>setTimeout(resolve,400))
  }
  close()
  throw new Error('Worker startup timed out. '+logs)
}
