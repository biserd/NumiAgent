import {example,bytes} from './research-fixture.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {decide,score,protocol,dayKey,monday,normal,safePage,safeQuery} from '../src/shared/learning.ts'
import {csvCell,summarize} from '../src/shared/collectorTools.ts'
registerHooks({resolve(specifier,context,next){
  if(specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context)
  return next(specifier,context)
}})
function memory(){
  const db=new DatabaseSync(':memory:')
  for(const name of ['0017_growth','0018_growth_engine','0019_publishing','0020_seo','0021_research','0022_storefront','0023_aso_results','0024_locale'])db.exec(readFileSync('migrations/'+name+'.sql','utf8'))
  const prepare=(sql,params=[])=>{
    const s=db.prepare(sql)
    return {bind:(...args)=>prepare(sql,args),run:()=>({meta:s.run(...params)}),first:()=>s.get(...params)??null,all:()=>({results:s.all(...params)})}
  }
  return {db,env:{PHOTOS:{get:async()=>({size:bytes.length,arrayBuffer:async()=>new Uint8Array(bytes).buffer})},DB:{prepare,batch:rows=>rows.map(r=>r.run())},APP_MODE:'test',APP_ORIGIN:'http://localhost:8000'}}
}
test('App Store snapshots use verified rates, deduplicate, and stop at shared limits',async()=>{
  const {refreshStore,storeQueries,storeLink,storeIntent,storeSamples}=await import('../src/worker/storeResearch.ts')
  const {db,env}=memory()
  const start=Date.parse('2026-12-14T10:00:00Z')/1000
  db.exec('UPDATE engine_control SET mode=3,paused=0')
  Object.assign(env,{GROWTH_DATAFORSEO_BASIC:'demo:key',GROWTH_LIMITS:JSON.stringify({dataforseo:[2000000,2000000,10000000]})})
  const rates={live:{priority_normal:[{cost_type:'per_request',cost:.012},{cost_type:'per_result',cost:.00012}]}}
  let calls=0
  const http=async(url,opts)=>{
    assert.equal(opts.redirect,'manual')
    if(url.endsWith('user_data'))return Response.json({status_code:20000,tasks:[{status_code:20000,result:[{price:{dataforseo_labs:{keywords_for_app:rates,app_competitors:rates}}}]}]})
    const [{app_id,location_code,limit}]=JSON.parse(opts.body)
    assert.equal(location_code,2840)
    assert.equal(limit,100)
    calls++
    const items=url.includes('app_competitors')?[{app_id:'1634551626',intersections:4,avg_position:4.5}]:[
      {keyword_data:{keyword:'coin collection',language_code:'en',location_code,keyword_info:{search_volume:119}},
       ranked_serp_element:{serp_item:{app_id,rank_absolute:app_id==='6835208218'?21:5}}}]
    return Response.json({status_code:20000,cost:.01212,tasks:[{status_code:20000,result:[{total_count:8,items}]}]})
  }
  assert.equal(await refreshStore(env,start,http),'Disabled')
  env.APP_MODE='production'
  rates.live.priority_normal[0].cost=.02
  await assert.rejects(refreshStore(env,start,http),/pricing changed/)
  assert.equal(calls,0)
  rates.live.priority_normal[0].cost=.012
  await assert.rejects(refreshStore(env,start,async()=>new Response(null,{status:302})),/No search purchased/)
  await refreshStore(env,start,http)
  assert.match(await refreshStore(env,start,async()=>assert.fail('Cache must skip price lookup')),/cached/)
  assert.equal(calls,6)
  const rows=Object.values(storeQueries).map(sql=>db.prepare(sql).all())
  assert.deepEqual(rows.map(x=>x.length),[1,5,0,1])
  assert.equal(rows[0][0].rank,21)
  assert.equal(rows[0][0].competitor,5)
  assert.equal(rows[0][0].gain,null)
  env.GROWTH_LIMITS=JSON.stringify({dataforseo:[2000000,2000000,150000]})
  await refreshStore(env,start+604800,http)
  assert.equal(calls,6)
  assert.equal(storeIntent('banknote'),'Banknotes')
  assert.throws(()=>storeSamples('keywords_for_app','6835208218',[{}]))
  const page='ab12ab12-9876-4321-aabb-000000000001'
  db.prepare("INSERT INTO aso_destinations VALUES('Banknotes',?,0)").run(page)
  assert.equal(await storeLink(env,'/banknotes','notes'),undefined)
  db.exec('UPDATE aso_destinations SET enabled=1')
  assert.equal(new URL(await storeLink(env,'/banknotes','notes')).searchParams.get('ppid'),page)
  assert.equal(await storeLink(env,'/quarter','coin'),undefined)
  db.close()
})

test('End-to-end fixed-window replay runs real planning, decisions, re-ranking, reporting and rollback rules',async()=>{
  const {discover,plan,evaluate,report}=await import('../src/worker/learning.ts')
  const {reserve,parseDownloads}=await import('../src/worker/growthSources.ts')
  for(const outcome of ['lost','won','inconclusive']){
    const {db,env}=memory()
    const start=Date.parse('2026-12-12T09:00:00Z')/1000
    const topic='identify this coin'
    db.prepare("INSERT INTO engine_search VALUES('DataForSEO',?,?,?,NULL,NULL,NULL,1300,'us')").run(dayKey(start),topic,'')
    await discover(env,start)
    const priority=()=>db.prepare('SELECT score FROM engine_ideas WHERE topic=?').get(topic).score
    const initial=priority()
    await plan(env,start,0)
    const trial=db.prepare("SELECT * FROM engine_tests WHERE state='running'").get()
    assert.equal(trial.topic,topic)
    const record=db.prepare('INSERT INTO engine_counts VALUES(?,?,?,?,?,?)')
    record.run(trial.id,'A',dayKey(start),1000,100,2)
    record.run(trial.id,'B',dayKey(start),1000,outcome==='lost'?30:outcome==='won'?220:102,2)
    assert.equal(await evaluate(env,trial.ends),'No mature test')
    const end=trial.ends+1801
    assert.equal(await evaluate(env,end),outcome)
    assert.equal(await evaluate(env,end),'No mature test')
    await discover(env,end)
    const next=priority()
    assert.equal(Math.sign(next-initial),outcome==='won'?1:outcome==='lost'?-1:0)
    const suggestion=await plan(env,end,0)
    assert.notEqual(suggestion,trial.candidate)
    const summary=await report(env,monday(end),end)
    assert.match(summary.learned[0],/Identify my coin/)
    console.log('SIMULATED outcomes only',outcome,initial,next,suggestion)
    env.GROWTH_LIMITS='{"mail":[2,2,3]}'
    assert.ok(await reserve(env,'mail','one',1,'emails',start))
    assert.equal(await reserve(env,'mail','one',1,'emails',start),false)
    assert.equal(await reserve(env,'mail','two',2,'emails',start),false)
    assert.equal(await reserve(env,'dataforseo','off',1,'USD micros',start),false)
    db.close()
  }
  assert.equal(parseDownloads('Date\tApp Apple Identifier\tDownload Type\tCounts\n2026-12-01\t6835208218\tFirst-time Download\t2\n2026-12-01\t6835208218\tRedownload\t11').get('2026-12-01'),2)
})

test('Replayed guide CTA outcomes on the real identify-this-coin opportunity have conservative decisions',()=>{
  const data=JSON.parse(readFileSync('editorial/keywords.json','utf8')).opportunities
  const seed=data.find(x=>x.keyword==='1977 quarter')
  assert.ok(seed.monthlySearches>0)
  const input={demand:seed.monthlySearches,difficulty:50,position:10,relevance:1,gap:.8,conversion:.9,confidence:.8,cost:1,wins:0,losses:0}
  const bench={visits:1000,confirms:100,errors:2}
  const rows=[['inconclusive',{visits:50,confirms:45,errors:0}],['invalid',{...bench,visits:2600}],
    ['inconclusive',{...bench,confirms:112}],['won',{...bench,confirms:205}],
    ['lost',{...bench,confirms:18}],['lost',{...bench,confirms:300,errors:100}]]
  for(const [expected,row] of rows)assert.equal(decide(bench,row,protocol).verdict,expected)
  assert.throws(()=>decide(bench,{...bench,confirms:9999}))
  assert.ok(score({...input,wins:1})>score(input)&&score(input)>score({...input,losses:1}))
  assert.equal(score({...input,cost:0}),score(input))
  assert.equal(normal('  Coin   Search '),'coin search')
  assert.equal(dayKey(0),'1970-01-01')
  assert.equal(monday(Date.parse('2026-12-13')/1000),'2026-12-07')
  for(const q of ['coin@example.com','https://coin.test','coin 1234567'])assert.equal(safeQuery(q),false)
  assert.equal(safePage('/app'),false)
  assert.equal(safePage(seed.url),true)
})
test('D1 receipt aggregation permits only one outcome and one active test per surface',()=>{
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('migrations/0018_growth_engine.sql','utf8'))
  const add=db.prepare("INSERT INTO engine_tests VALUES(?,'US','1977 quarter','guide','A','B','{}',0,1,'running',NULL,NULL)")
  add.run('first')
  assert.throws(()=>add.run('second'))
  db.exec("INSERT INTO engine_receipts VALUES('hash','first','B','2026-12-10',123,NULL)")
  const done=db.prepare("UPDATE engine_receipts SET outcome=? WHERE hash='hash' AND outcome IS NULL")
  done.run('confirm');done.run('error')
  db.exec('DELETE FROM engine_receipts')
  const r=db.prepare('SELECT * FROM engine_counts').get()
  assert.deepEqual([r.visits,r.confirms,r.errors],[1,1,0])
  db.close()
})
test('Collector calculator, spreadsheet and median leave private data in the tab',()=>{
  assert.equal(csvCell('=HYPERLINK(1)'),'"\'=HYPERLINK(1)"')
  assert.equal(csvCell('a"b'),'"a""b"')
  assert.deepEqual(summarize([]),{count:0,total:0,median:null})
  assert.deepEqual(summarize([1,33,4,8]),{count:4,total:46,median:6})
})

const baseTime=Date.parse('2026-12-12T09:00:00Z')/1000
const day=86400
async function complete(db,env,time){
  const {processResearch}=await import('../src/worker/research.ts')
  for(const r of db.prepare("SELECT id AS base,NULL AS refs FROM seo_briefs WHERE state='research' UNION ALL SELECT fingerprint,json_extract(payload,'$.sources') FROM growth_calendar WHERE state='review' AND kind='article'").all()){
    const input=example(time,r.refs?JSON.parse(r.refs).map(s=>s.path):undefined)
    input.study.sections[0].heading+=' '+r.base.slice(0,10)
    db.prepare("INSERT OR IGNORE INTO research_inbox(base,body) VALUES(?,?)").run(r.base,JSON.stringify(input))
  }
  await processResearch(env,time)
}
test('Research and discovery share the same monthly dollar ceiling including uncertain charges',async()=>{
  const {env,db}=memory()
  const {reserve,settle}=await import('../src/worker/growthSources.ts')
  env.GROWTH_LIMITS=JSON.stringify({dataforseo:[9000000,9000000,99000000],'research-ai':[1e9,1e9,1e9]})
  const t=Date.UTC(2026,11,13)/1000
  db.prepare("INSERT INTO engine_spend VALUES('prior','dataforseo','2026-12-01',9970000,2,'USD micros','done')").run()
  assert.equal(await reserve(env,'research-ai','run',30000,'USD micros',t),true)
  await settle(env,'run',null,'failed')
  for(const p of ['dataforseo','research-ai'])assert.equal(await reserve(env,p,'next'+p,1,'USD micros',t),false)
  assert.equal(await reserve(env,'research-ai','january',30000,'USD micros',t+day*25),true)
  await settle(env,'january',40000)
  assert.equal(await reserve(env,'dataforseo','block',1,'USD micros',t+day*25),false)
})

test('Cloud writer reads real page bodies from permitted domains and never follows an external redirect',async()=>{
  const {safeSource,extract,collectEvidence}=await import('../src/worker/researchSources.ts')
  for(const u of ['http://www.usmint.gov/path','https://www.usmint.gov.other.org/coin','https://www.pcgs.com/account/login',
    'https://someone@coinweek.com/test','https://www.pcgs.com/path?target=elsewhere'])assert.equal(safeSource(u),undefined)
  assert.equal(extract('<title>Access Denied</title>','https://www.pcgs.com/Grades/','nickel'),undefined)
  const {env}=memory()
  const t={base:'a',kind:'article',path:'/comparison',topic:'morgan vs peace',payload:'{}'}
  const urls=[]
  await assert.rejects(collectEvidence(env,t,[],baseTime,async(u,o)=>{
    urls.push(u)
    assert.equal(o.redirect,'manual')
    return Response.redirect('https://unrelated.example.net/test')
  }),/Need 10/)
  assert.ok(urls.length>=10&&!urls.some(x=>x.includes('unrelated')))
})
test('Research keeps primary specifications and rejects script placeholders, form blobs and reader comments',async()=>{
  const {extract}=await import('../src/worker/researchSources.ts')
  const {docsByFigure,figures,completion}=await import('../src/worker/researchWriter.ts')
  const url='https://www.ngccoin.com/coin-explorer/quarters/1965'
  const page='<title>1965 quarter</title><main><article><p>Weight: 5.67g</p><p>Diameter: 24.3mm</p>'+
    '<input type="hidden" value="'+('A'.repeat(4000))+'"><p>'+('A copper layer is visible at the edge of this quarter. '.repeat(6))+
    '</p><div id="comments">This quarter was struck on silver in 2009.</div></article></main>'
  const row=extract(page,url,'1965 quarter')
  assert.ok(row.excerpt.includes('5.67g')&&row.excerpt.includes('24.3mm'))
  assert.ok(!/2009|AAAA/.test(row.excerpt))
  assert.equal(extract(page.replace('5.67g','{{::$ctrl.coin.CoinSpecification.WeightGrams}}g'),url,'quarter'),undefined)
  assert.equal(completion({choices:[{message:{content:'article',reasoning_content:'ignore'}}]}),'article')
  assert.equal(completion({response:'article'}),'article')
  assert.equal(completion({choices:[{message:{reasoning_content:'ignore'}}]}),undefined)
  const index=docsByFigure([row,{...row,excerpt:'1964 1964 5.67 g'}])
  assert.deepEqual(index['5.67'],[1,2])
  assert.deepEqual(index['1964'],[2])
  assert.ok(!index['1965'])
  assert.deepEqual(figures('6.2500g and 6.25 g, 90 percent, 90%, 1965, 6.2 g'),['6.25','90%','1965','6.2'])
})

test('Focused research requires the right passage on the right page and cannot approve itself',async()=>{
  const {assignment,studyQuestions,requiredPages}=await import('../src/worker/researchAngles.ts')
  const {write}=await import('../src/worker/researchWriter.ts')
  const {env,db}=memory()
  const task={base:'quarter-test',kind:'article',topic:'1965 quarter vs silver quarters',payload:'{}'}
  const plan=studyQuestions(task)
  assert.equal(plan.length,8)
  assert.deepEqual(requiredPages({...task,topic:'silver quarters vs nickel'}),[])
  const urls=requiredPages(task)
  const evidence=plan.flatMap(s=>s.cues.map(([,fragment])=>fragment)).join(' ')+
    ' quarter dollar coin that is 0.955 inch in diameter and weighs 5.67 grams. Composition: 90% Silver Weight: 6.2500g.'+
    ' weighing 5.67 grams instead of the silver standard of 6.25 grams. about 0.1808 Troy ounces of silver.'+
    ' began on August 23, 1965, with the first coins entering circulation in November.'
  const docs=urls.map(url=>({url,name:'Test catalog entry',excerpt:evidence})).reverse()
  assert.equal(docs.length,11)
  assert.throws(()=>assignment(task,docs.filter(r=>!r.url.includes('house.gov'))),/verify/)
  assert.throws(()=>assignment(task,docs.map(r=>r.url.includes('house.gov')?{...r,excerpt:'Former figure withdrawn'}:r)),/verify/)
  const brief=assignment(task,docs)
  assert.equal(brief.standards.silver,'6.25')
  assert.equal(brief.standards.clad,'5.67')
  assert.equal(brief.standards.special,'1992-S')
  assert.equal(brief.table.rows.length,2)
  assert.deepEqual(brief.parts.map(x=>x.refs.length),[3,3,3,3,2,3,3,2])
  assert.throws(()=>assignment(task,docs.map(d=>({...d,excerpt:d.excerpt.replace('weighing 5.67','weighing 7.67')}))),/disagree/)
  env.APP_MODE='production'
  env.GROWTH_LIMITS=JSON.stringify({dataforseo:[2e6,2e6,1e7]})
  const f=example(baseTime)
  const {title,summary,front,back,check}=f
  const notes=Object.fromEntries(Object.entries({title,summary,front,back,check}).map(([k,v])=>[k,v.replace(/\b\d{4}\b/g,'1965')]))
  const sample={}
  for(const {key} of plan){
    const paragraph=i=>Array.from({length:56},(_,j)=>key.slice(0,3)+i+'w'+String.fromCharCode(65+j%26)+String.fromCharCode(65+Math.floor(j/26))).join(' ')
    notes[key]={heading:'Fixture '+key,first:paragraph('a')}
    sample[key]=paragraph('b')
  }
  const {chapters,assemble}=await import('../src/worker/researchWriter.ts')
  const links=f.study.links.map(l=>({path:l.path,keyword:l.label,title:l.label}))
  // Technical procedures remain tied to verified material, even if the model supplies another answer.
  notes.record.procedure=sample.record
  const draft=assemble(chapters({...sample,record:'Substitute an unsupported finding. '.repeat(4)},brief,notes),docs,f.study.photo,links,baseTime)
  assert.equal(draft.study.sections.length,8)
  assert.equal(draft.sources.length,11)
  assert.equal(draft.study.sections[7].paragraphs[1],sample.record)
  assert.equal(draft.study.sections[0].table.rows.length,2)
  assert.throws(()=>chapters({...sample,scale:sample.scale+' It weighs 6.8 grams.'},brief,notes),/Revise the scale/)
  assert.throws(()=>chapters({...sample,edge:sample.edge+' The stripe proves it.'},brief,notes),/Revise the edge/)
  env.PHOTOS.get=async()=>null
  await assert.rejects(write(env,task,docs,f.study.photo,links,baseTime,1,''),/Missing editorial/)
  env.PHOTOS.get=async()=>({size:2,text:async()=>'{}'})
  await assert.rejects(write(env,task,docs,f.study.photo,links,baseTime,1,''),/notes changed/)
  assert.equal(db.prepare('SELECT count(*) n FROM engine_spend').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM growth_calendar').get().n,0)
})

test('The writer blocks unsupported figures, duplicate sources and thin articles before editorial intake',async()=>{
  const {assemble}=await import('../src/worker/researchWriter.ts')
  const f=example(baseTime)
  const {study,sources,...meta}=f
  const refs=sources.map(s=>({...s,excerpt:'1983 1943 1944'}))
  const related=study.links.map(l=>({path:l.path,title:l.label,keyword:l.label}))
  const body={...meta,sections:study.sections,table:study.sections[0].table}
  const render=()=>assemble(body,refs,study.photo,related,baseTime)
  assert.equal(render().study.links.length,2)
  body.front='Use the portrait to orient the coin.'
  assert.match(render().front,/full rim/)
  const part=body.sections[2]
  const original=part.paragraphs[0]
  part.paragraphs=[original+' The reverse changed in 1879.']
  assert.throws(render,/1879 from section 3/)
  part.paragraphs=[original+' Place the quarter on the scale, zero it and then read the display.']
  assert.throws(render,/empty scale/)
  part.paragraphs=[original+' The diameter was 6.25 mm.']
  refs.forEach(doc=>{doc.excerpt+=' Weight 6.2500g'})
  assert.throws(render,/measurement 6.25 mm/)
  part.paragraphs=[original+' The specimen weighed 6.25 grams.']
  assert.equal(render().study.links.length,2)
  part.paragraphs=[original+' This type sold for $800.']
  assert.throws(render,/price assertions/)
  part.paragraphs=[original+' Look for the Philadelphia mint mark.']
  assert.throws(render,/editor/)
  part.paragraphs=['A short note about the obverse.']
  assert.throws(render,/Previous counts/)
  part.paragraphs=[original]
  const extra={...part,heading:'Unsupported section',paragraphs:[original+' Issued in 1801.']}
  body.sections.push(extra)
  assert.equal(render().study.sections.length,6)
  body.sections.pop()
  part.refs=[1,2]
  assert.throws(render,/ten different/)
})

test('A scheduled research job can fill a private calendar slot once, with no authority to publish',async()=>{
  const {planCalendar,published}=await import('../src/worker/publishing.ts')
  const {researchCycle}=await import('../src/worker/researchWriter.ts')
  const {db,env}=seeded()
  await planCalendar(env,baseTime)
  const active=db.prepare("SELECT * FROM growth_calendar WHERE kind='article' ORDER BY due").all()
  const slot=active.find(s=>s.subject.includes('anthony'))??active[0]
  db.prepare("UPDATE growth_calendar SET state='withdrawn' WHERE id<>?").run(slot.id)
  const f=example(baseTime)
  const original=env.PHOTOS.get
  env.PHOTOS.get=async k=>k.includes('library')?{size:500,json:async()=>[{...f.study.photo,match:slot.subject.split(' ')[0]+'|fixture'}]}:original(k)
  env.APP_MODE='production'
  env.GROWTH_LIMITS=JSON.stringify({dataforseo:[2e6,2e6,1e7]})
  let calls=0,reads=0
  const http=async()=>{
    const i=++reads
    const content='<title>Mint reference '+i+'</title><main><p>Reference '+i+' '+'1943 1944 1983 '+('The mint and denomination appear next to the portrait in this catalogue example. '.repeat(4))+'</p></main>'
    return new Response(content,{headers:{'content-type':'text/html'}})
  }
  env.AI={run:async(_,input)=>{
    calls++
    assert.ok(input.max_tokens<=7600)
    const {title,summary,front,back,check}=f
    const steps=action=>({action,reason:'Keep this in focus.',record:'Record the details.'})
    const sections=f.study.sections.map(s=>{
      const words=s.paragraphs[0].split(' ')
      const parts=Object.fromEntries(['answer','specificEvidence','contrast','howToInspect','example','limits'].map((k,i)=>[k,words.slice(i*20,i*20+20).join(' ')]))
      return {heading:s.heading,refs:s.refs,...parts}
    })
    return {choices:[{message:{content:JSON.stringify({title,summary,front:steps(front),back:steps(back),check:steps(check),sections,table:f.study.sections[0].table})}}],usage:{prompt_tokens:3000,completion_tokens:2000}}
  }}
  db.exec('UPDATE engine_control SET paused=1')
  await researchCycle(env,baseTime,http)
  assert.equal(reads,0)
  db.exec('UPDATE engine_control SET paused=0')
  db.prepare("INSERT INTO engine_spend VALUES('other','research-ai',?,300000,NULL,'USD micros','reserved')").run(dayKey(baseTime))
  await researchCycle(env,baseTime,http)
  const blocked=db.prepare("SELECT * FROM engine_jobs WHERE kind='cloud-research'").get()
  assert.equal(blocked.attempts,0)
  assert.equal(blocked.lease,Date.parse('2026-12-13T00:00:00Z')/1000)
  assert.equal(calls,0)
  await Promise.all([researchCycle(env,blocked.lease,http),researchCycle(env,blocked.lease,http)])
  const jobs=db.prepare("SELECT detail FROM engine_jobs WHERE kind='cloud-research'").all()
  assert.equal(calls,1,JSON.stringify(jobs))
  const after=db.prepare('SELECT * FROM growth_calendar WHERE id=?').get(slot.id)
  assert.equal(after.state,'draft',JSON.stringify(jobs))
  assert.equal(after.approved,null)
  assert.notEqual(after.fingerprint,slot.fingerprint)
  assert.deepEqual(await published(env),[])
  await researchCycle(env,blocked.lease+3600,http)
  assert.equal(calls,1)
  assert.equal(db.prepare("SELECT count(*) n FROM research_inbox WHERE status='accepted'").get().n,1)
})
test('A new date needs an issue-specific page. The site cannot charge twice for discovering it',async()=>{
  const {collectEvidence}=await import('../src/worker/researchSources.ts')
  const {env,db}=seeded()
  const {candidate}=await import('../src/worker/coinResearch.ts')
  const c=candidate('1983 quarter')
  const t={topic:'1983 quarter',base:'e'.repeat(64),kind:'guide',path:c.path,payload:JSON.stringify({guide:c.guide})}
  let request=0,hits=0
  env.APP_MODE='production'
  env.GROWTH_DATAFORSEO_BASIC='test:fixture'
  env.GROWTH_LIMITS=JSON.stringify({dataforseo:[2e6,2e6,1e7]})
  let cached
  env.PHOTOS={get:async()=>cached&&{json:async()=>JSON.parse(cached)},put:async(_,body)=>{cached=body}}
  const http=async(url,opts)=>{
    if(url.includes('api.dataforseo.com')){
      if(url.endsWith('user_data')){
        const price={serp:{live:{advanced:{priority_normal:[{cost_type:'per_request',cost:.002}]}}}}
        return Response.json({status_code:20000,tasks:[{status_code:20000,result:[{price}]}]})
      }
      request++
      assert.equal(JSON.parse(opts.body)[0].depth,10)
      return Response.json({cost:.002,status_code:20000,tasks:[{status_code:20000,result:[{items:[
        {type:'organic',url:'https://www.pcgs.com/coinfacts/coin/fixture'},
        {type:'organic',url:'https://untrusted.example.org/coinfacts/coin/test'}]}]}]})
    }
    assert.ok(!opts.headers.Authorization&&!url.includes('untrusted'))
    const issue=url.endsWith('fixture')?'1983':'1965'
    return new Response('<title>'+issue+' quarter</title><main><p>Document '+(++hits)+' '+('A Washington quarter with a copper core and a mint letter beside the date. '.repeat(4))+'</p></main>',{headers:{'content-type':'text/html'}})
  }
  for(let i=0;i<2;i++){
    const result=await collectEvidence(env,t,[],baseTime,http)
    assert.ok(result.some(s=>s.name==='1983 quarter'))
  }
  assert.equal(request,1)
  assert.equal(db.prepare("SELECT actual FROM engine_spend WHERE provider='dataforseo'").get().actual,2000)
  env.GROWTH_DATAFORSEO_BASIC=undefined
  await assert.rejects(collectEvidence(env,t,[],baseTime,http),/issue/)
})
test('Web v2 recovers expired stories once, validates new guides and respects stops and withdrawals',async()=>{
  const {env,db}=seeded()
  const {publishWeb}=await import('../src/worker/autoPublish.ts')
  const {planCalendar,releaseCalendar,published,decideSlot}=await import('../src/worker/publishing.ts')
  const {draftSEO}=await import('../src/worker/seoEditions.ts')
  const {candidate}=await import('../src/worker/coinResearch.ts')
  const q='1964 quarter price'
  db.prepare('INSERT INTO seo_terms VALUES(?,?,?,?,?,?,?,?)').run(q,100,'[]','2026-12-12','2026-12-12','gap',candidate(q).path,'Unmatched')
  db.exec('UPDATE engine_control SET mode=3,paused=0')
  await planCalendar(env,baseTime)
  await draftSEO(env,baseTime)
  await complete(db,env,baseTime)
  const late=baseTime+9*day
  await releaseCalendar(env,late)
  assert.equal(await publishWeb(env,late),0)
  env.GROWTH_AUTOPUBLISH='web-v2'
  db.exec('UPDATE engine_control SET paused=1')
  assert.equal(await publishWeb(env,late),0)
  db.exec('UPDATE engine_control SET paused=0')
  assert.equal(await publishWeb(env,late),4)
  assert.equal(await publishWeb(env,late),0)
  assert.equal(db.prepare('SELECT count(*) n FROM seo_guides').get().n,31)
  assert.equal(db.prepare("SELECT count(*) n FROM growth_calendar WHERE kind!='article' AND approved IS NOT NULL").get().n,0)
  const a=db.prepare("SELECT * FROM growth_calendar WHERE state='published'").get()
  await decideSlot(env,a.id,a.fingerprint,false,late)
  assert.equal(await publishWeb(env,late),0)
  assert.equal((await published(env)).length,2)
})
test('Web v2 blocks stale evidence, schedules a different topic for exhausted research and never releases placeholders',async()=>{
  const {env,db}=seeded()
  const {publishWeb}=await import('../src/worker/autoPublish.ts')
  const {planCalendar,published}=await import('../src/worker/publishing.ts')
  db.exec('UPDATE engine_control SET mode=3,paused=0')
  env.GROWTH_AUTOPUBLISH='web-v2'
  await planCalendar(env,baseTime)
  const slot=db.prepare("SELECT * FROM growth_calendar WHERE kind='article' ORDER BY due LIMIT 1").get()
  db.prepare("INSERT INTO engine_jobs(id,kind,state,attempts,due) VALUES(?,'cloud-research','held',6,?)").run('writer:'+slot.fingerprint,baseTime)
  await publishWeb(env,baseTime)
  await publishWeb(env,baseTime)
  const reserve=db.prepare("SELECT * FROM growth_calendar WHERE id LIKE '%-reserve'").all()
  assert.equal(reserve.length,1)
  assert.notEqual(reserve[0].path,slot.path)
  await complete(db,env,baseTime)
  assert.equal(await publishWeb(env,baseTime+32*day),0)
  assert.equal((await published(env)).length,0)
})
test('Store plans prioritize opportunities without inventing ranks, claims or brand keywords',async()=>{
  const {planStore}=await import('../src/worker/storePlanner.ts')
  const {requestSize}=await import('../src/worker/storeResearch.ts')
  assert.deepEqual(requestSize('1329237590','keywords_for_app',555),{limit:600,ceiling:84000})
  assert.equal(requestSize('1329237590','keywords_for_app',2400).limit,1000)
  assert.equal(requestSize('123456789','keywords_for_app',555).limit,100)
  const term={market:'us',week:monday(Date.now()/1000),page:'Collection',volume:472,rank:null,gain:null,competitor:2}
  const terms=['coin collection','coin grading','coinsnap coin identifier','coin values','coin shop'].map(keyword=>({...term,keyword}))
  const a=planStore(terms,[])
  assert.deepEqual(a.targets.map(r=>r.keyword),['coin collection'])
  assert.equal(a.metadata.length,4)
  assert.equal(a.pages.length,20)
  for(const row of a.metadata){
    assert.ok(Buffer.byteLength(row.keywords)<=100&&row.name.length<=30&&row.subtitle.length<=30)
    assert.doesNotMatch(row.keywords,/coinsnap|grading|values/)
  }
  assert.ok(planStore(terms,[{intent:'Collection',views:200,downloads:30}]).targets[0].priority>a.targets[0].priority)
})
test('Authenticated store sync routes only approved public pages and rejects stale snapshots',async()=>{
  const {trustedWorkflow,syncStore}=await import('../src/worker/storeSync.ts')
  const {env,db}=memory()
  const identity={repository_id:'1121219233',repository:'biserd/NumiAgent',ref:'refs/heads/main',environment:'app-store',
    workflow_ref:'biserd/NumiAgent/.github/workflows/storefront.yml@refs/heads/main',event_name:'schedule'}
  assert.ok(trustedWorkflow(identity))
  for(const key of Object.keys(identity))assert.equal(trustedWorkflow({...identity,[key]:'other'}),false)
  const ppid=crypto.randomUUID(),page={intent:'Scan',ppid,status:'APPROVED',verified:true,visible:true}
  db.prepare("INSERT INTO aso_destinations VALUES('Scan',?,0)").run(ppid)
  const check=()=>db.prepare('SELECT enabled FROM aso_destinations').get().enabled
  const send=(p,at)=>syncStore(env,{version:'1.0',reports:'pending',pages:[p],results:[]},at)
  await send(page,1);assert.equal(check(),1)
  await send({...page,status:'WAITING_FOR_REVIEW'},2);assert.equal(check(),0)
  await send(page,1);assert.equal(check(),0)
  await send({...page,verified:false},3);assert.equal(check(),0)
  await send({...page,ppid:crypto.randomUUID()},4);assert.equal(check(),0)
  await send({...page,visible:false},5);assert.equal(check(),0)
})
test('Apple aggregates contain only first downloads from this app, no customer dimensions',async()=>{
  const {fold,appleMetrics}=await import('../../.github/scripts/store-metrics.mjs')
  const totals=new Map()
  fold('Date\tApp Apple Identifier\tDownload Type\tCounts\tPage Title\n2026-12-12\t6835208218\tFirst-time download\t3\tCoin identification\n2026-12-12\t6835208218\tRedownload\t10\n2026-12-12\t12345\tFirst-time download\t501','downloads',[['Scan','Coin identification']],totals)
  assert.deepEqual([...totals.values()],[3,3])
  assert.equal((await appleMetrics(async()=>{throw Error('GET 403')},[])).reports,'permission required')
})
function seeded(){
  const {db,env}=memory()
  for(const g of JSON.parse(readFileSync('editorial/guides.json','utf8'))){
    db.prepare('INSERT INTO growth_guides VALUES(?,?,?,?,NULL,?,?,?)')
      .run('/reference/'+g.category+'/'+g.slug,g.category,g.title,JSON.stringify(g),'a'.repeat(64),'editor','2026-12-01')
  }
  return {db,env}
}
test('Calendar has nine distinct slots. Approval is edition-specific, timed, reversible and fails closed',async()=>{
  const {planCalendar,decideSlot,releaseCalendar,published}=await import('../src/worker/publishing.ts')
  const {env,db}=seeded()
  await planCalendar(env,baseTime)
  await planCalendar(env,baseTime)
  const incomplete=db.prepare("SELECT * FROM growth_calendar WHERE kind='article' LIMIT 1").get()
  assert.equal(incomplete.state,'review')
  await assert.rejects(decideSlot(env,incomplete.id,incomplete.fingerprint,true,baseTime))
  await complete(db,env,baseTime)
  const rows=db.prepare('SELECT * FROM growth_calendar ORDER BY due').all()
  assert.deepEqual(rows.map(r=>r.kind),['article','social','video','article','social','video','article','social','newsletter'])
  const [a,,,b]=rows
  await assert.rejects(decideSlot(env,a.id,'0'.repeat(64),true,baseTime))
  for(const s of [a,b])await decideSlot(env,s.id,s.fingerprint,true,baseTime)
  assert.throws(()=>db.prepare("UPDATE growth_calendar SET subject='changed'").run())
  await releaseCalendar(env,a.due-1)
  assert.deepEqual(await published(env),[])
  await releaseCalendar(env,a.due)
  const [live]=await published(env,a.path)
  const reviewed=JSON.parse(a.payload).article.research
  assert.equal(live.path,a.path)
  assert.equal(live.title,reviewed.title)
  assert.equal(live.description,reviewed.summary)
  const source=JSON.parse(b.payload).sources[0]
  db.prepare('UPDATE growth_guides SET edition=? WHERE path=?').run('b'.repeat(64),source.path)
  await releaseCalendar(env,b.due)
  assert.equal(db.prepare('SELECT state FROM growth_calendar WHERE id=?').get(b.id).state,'blocked')
  assert.equal(db.prepare('SELECT state FROM growth_calendar WHERE id=?').get(rows[1].id).state,'expired')
  await decideSlot(env,a.id,a.fingerprint,false,b.due)
  assert.deepEqual(await published(env),[])
})
test('Thirteen consecutive full weeks have no duplicate article or reversed pairing',async()=>{
  const {planCalendar,validateSlot}=await import('../src/worker/publishing.ts')
  const {env,db}=seeded()
  await (await import('../src/worker/learning.ts')).discover(env,baseTime)
  const seen=new Set()
  for(let week=0;week<13;week++){
    const t=baseTime+week*7*day
    assert.match(await planCalendar(env,t),/9\/9/)
    await complete(db,env,t)
    const rows=db.prepare("SELECT * FROM growth_calendar WHERE kind='article' AND week=?").all(monday(t+7*day))
    assert.equal(rows.length,3)
    for(const row of rows){
      const pair=JSON.parse(row.payload).sources.map(s=>s.path).sort().join('|')
      assert.ok(!seen.has(pair))
      seen.add(pair)
    }
    assert.equal(await validateSlot(env,rows[0]),true)
  }
  assert.equal(seen.size,39)
})
test('Reviews catch all five milestones without treating missing data as a failure',async()=>{
  const {revisit,verdict}=await import('../src/worker/revisits.ts')
  const {env,db}=seeded()
  assert.equal(verdict([],'2026-12-10',7).status,'insufficient')
  assert.equal(verdict([{day:'2026-12-08',imps:500,hits:1}],'2026-12-10',7).status,'review')
  const path='/reference/us-coins/1977-quarter'
  db.prepare('INSERT INTO growth_views VALUES(?,?,50,1,1)').run('2026-12-05',path)
  const start=Date.parse('2026-12-01')/1000
  for(const d of [6,7,14,30,60,90,90]){
    await revisit(env,start+day*d)
    assert.deepEqual(db.prepare('SELECT milestone FROM growth_revisits WHERE path=? ORDER BY milestone').all(path).map(x=>x.milestone),[7,14,30,60,90].filter(x=>x<=d))
  }
  assert.equal(db.prepare('SELECT status FROM growth_revisits WHERE path=? AND milestone=7').get(path).status,'review')
})
test('Two language batches, no duplicate buys, conservative $10 calendar-month ceiling even on config drift',async()=>{
  const {keywordRefresh,reserve}=await import('../src/worker/growthSources.ts')
  const {env,db}=memory()
  Object.assign(env,{APP_MODE:'production',GROWTH_DATAFORSEO_BASIC:' Basic '+btoa('example:fixture')+' ',GROWTH_LIMITS:JSON.stringify({dataforseo:[1e9,1e9,1e9]})})
  for(const [q,c] of [['1977 quarter','Coins'],['monedas antiguas','Spanish']])
    db.prepare('INSERT INTO engine_ideas VALUES(?,?,?,?,?,?,?,?)').run(q,c,'/',80,'','{}',dayKey(baseTime),'')
  let calls=0,checks=0
  const send=async(url,init)=>{
    assert.equal(init.headers.Authorization,'Basic '+btoa('example:fixture'))
    if(init.method==='GET'){
      checks++
      assert.ok(url.endsWith('/appendix/user_data'))
      return rateFixture(.09)
    }
    assert.ok(url.endsWith('/search_volume/live'))
    calls++
    const [{keywords}]=JSON.parse(init.body)
    assert.equal(keywords.length,1)
    return Response.json({cost:.09,status_code:20000,tasks:[{status_code:20000,result:keywords.map(keyword=>({keyword,search_volume:340}))}]})
  }
  for(let i=0;i<2;i++)await keywordRefresh(env,baseTime,send)
  assert.equal(calls,2)
  assert.equal(checks,1)
  assert.equal(db.prepare('SELECT sum(actual) n FROM engine_spend').get().n,180000)
  assert.equal(db.prepare('SELECT count(*) n FROM engine_search').get().n,2)
  db.exec('DELETE FROM engine_spend')
  const first=Date.parse('2026-12-01')/1000
  for(let i=0;i<5;i++)assert.equal(await reserve(env,'dataforseo','r'+i,2000000,'USD micros',first+i*day*7),true)
  assert.equal(await reserve(env,'dataforseo','extra',1,'USD micros',first+day*30),false)
  assert.equal(await reserve(env,'dataforseo','next',1,'USD micros',first+day*34),true)
})
function rateFixture(cost){
  const live={priority_normal:[{cost_type:'per_request',cost}]}
  const price={keywords_data:{google_ads:{search_volume:{live}}}}
  return Response.json({status_code:20000,tasks:[{status_code:20000,result:[{price}]}]})
}
test('Rate drift stops purchases. Catch-up never resubmits an uncertain English task',async()=>{
  const {keywordRefresh}=await import('../src/worker/growthSources.ts')
  const {pendingVolumes}=await import('../src/worker/growthEngine.ts')
  const {db,env}=memory()
  Object.assign(env,{APP_MODE:'production',GROWTH_DATAFORSEO_BASIC:btoa('example:fixture'),GROWTH_LIMITS:JSON.stringify({dataforseo:[2e6,2e6,1e7]})})
  for(const [q,c] of [['1977 quarter','Coins'],['monedas antiguas','Spanish']])
    db.prepare('INSERT INTO engine_ideas VALUES(?,?,?,?,?,?,?,?)').run(q,c,'/',80,'','{}',dayKey(baseTime),'')
  await assert.rejects(keywordRefresh(env,baseTime,async()=>rateFixture(1.01)),/rate above/)
  await assert.rejects(keywordRefresh(env,baseTime,async()=>new Response('private',{status:401})),/Rate check HTTP 401/)
  assert.equal(db.prepare('SELECT count(*) n FROM engine_spend').get().n,0)
  const languages=[]
  const send=async(url,init)=>{
    if(init.method==='GET')return rateFixture(.09)
    const [{language_code,keywords}]=JSON.parse(init.body)
    languages.push(language_code)
    if(language_code==='en')return new Response('private',{status:504})
    return Response.json({cost:.09,status_code:20000,tasks:[{status_code:20000,result:keywords.map(keyword=>({keyword,search_volume:20}))}]})
  }
  await assert.rejects(keywordRefresh(env,baseTime,send),/en request HTTP 504/)
  db.prepare("INSERT INTO engine_jobs(id,kind,state,due) VALUES(?,'dataforseo','dead',?)").run('dataforseo:'+monday(baseTime),baseTime)
  assert.equal(await pendingVolumes(env,baseTime),true)
  await keywordRefresh(env,baseTime,send)
  assert.deepEqual(languages,['en','es'])
  assert.equal(await pendingVolumes(env,baseTime),false)
  assert.equal(db.prepare('SELECT sum(units) n FROM engine_spend').get().n,500000)
})
test('Related searches create grounded drafts, consolidate mint and value queries, and respect every provider reservation',async()=>{
  const {expandKeywords}=await import('../src/worker/keywordExpansion.ts')
  const {candidate}=await import('../src/worker/coinResearch.ts')
  const {draftSEO,decideSEO}=await import('../src/worker/seoEditions.ts')
  const {db,env}=seeded()
  const stubKeywords=['1983 quarter','1983 quarter value','1983 d quarter','1977 quarter','1975 quarter','1967 dime','2028 penny','email me my coins','1963 half dollar','1911 nickel','1800 penny','1985 lincoln quarter']
  for(const bad of stubKeywords.slice(6))assert.equal(candidate(bad),undefined)
  stubKeywords.push('1964 kennedy half dollar coin','1944 s wheat penny value')
  let paid=0
  const request=async (url,init)=>{
    if(init.method==='GET'){
      const live={priority_normal:[{cost_type:'per_request',cost:.09}]}
      const price={keywords_data:{google_ads:{keywords_for_keywords:{live}}}}
      return Response.json({status_code:20000,tasks:[{status_code:20000,result:[{price}]}]})
    }
    assert.ok(url.endsWith('keywords_for_keywords/live'))
    assert.ok(JSON.parse(init.body)[0].keywords.length<=20)
    paid++
    return Response.json({cost:.09,status_code:20000,tasks:[{status_code:20000,result:stubKeywords.map(keyword=>({keyword,search_volume:100}))}]})
  }
  Object.assign(env,{GROWTH_DATAFORSEO_BASIC:btoa('example:fixture'),GROWTH_LIMITS:JSON.stringify({dataforseo:[2e6,2e6,1e7]})})
  await expandKeywords(env,baseTime,request)
  assert.equal(paid,0)
  env.APP_MODE='production'
  for(let i=0;i<2;i++){await expandKeywords(env,baseTime,request);await draftSEO(env,baseTime)}
  assert.equal(paid,1)
  assert.equal(db.prepare('SELECT count(*) n FROM seo_terms WHERE intent=?').get('covered').n,3)
  assert.equal(db.prepare('SELECT count(*) n FROM seo_editions').get().n,0)
  await complete(db,env,baseTime)
  assert.equal(db.prepare('SELECT count(*) n FROM seo_editions').get().n,2)
  const path='/reference/us-coins/1983-quarter'
  const {id}=db.prepare('SELECT id FROM seo_editions WHERE path=?').get(path)
  const visible=()=>db.prepare('SELECT record FROM seo_guides WHERE path=?').get(path)
  assert.equal(visible(),undefined)
  assert.throws(()=>db.prepare("UPDATE seo_editions SET payload='{}'").run())
  db.exec('UPDATE engine_control SET paused=1')
  await assert.rejects(decideSEO(env,id,'publish',baseTime))
  db.exec('UPDATE engine_control SET paused=0')
  await decideSEO(env,id,'publish',baseTime)
  assert.equal(JSON.parse(visible().record).sources.length,10)
  await assert.rejects(decideSEO(env,id,'publish',baseTime))
  await decideSEO(env,id,'withdraw',baseTime+1)
  assert.equal(visible(),undefined)
  db.prepare("INSERT INTO engine_spend VALUES('balance','dataforseo','2026-12-01',9750000,NULL,'USD micros','reserved')").run()
  await expandKeywords(env,baseTime+day*7,request)
  assert.equal(paid,1)
})
test('Dated aliases are folded into existing guides, including legacy drafts before approval',async()=>{
  const {draftSEO,decideSEO}=await import('../src/worker/seoEditions.ts')
  const {candidate}=await import('../src/worker/coinResearch.ts')
  const {db,env}=seeded()
  const prefix='/reference/us-coins/'
  const first='1944 s wheat penny value'
  const terms=[first,'1964 kennedy half dollar coin','1964 quarter price','1971 half dollar','1946 penny']
  for(const [i,q] of terms.entries())db.prepare('INSERT INTO seo_terms VALUES(?,?,?,?,?,?,?,?)')
    .run(q,100-i,'[]','2026-12-12','2026-12-12','gap',candidate(q).path,'Previously unmatched')
  const old=db.prepare('SELECT * FROM growth_guides WHERE path=?').get(prefix+'1944-wheat-penny')
  db.prepare('DELETE FROM growth_guides WHERE path=?').run(old.path)
  await draftSEO(env,baseTime)
  await complete(db,env,baseTime)
  const {id}=db.prepare('SELECT id FROM seo_editions WHERE topic=?').get(first)
  db.prepare('INSERT INTO growth_guides VALUES(?,?,?,?,?,?,?,?)').run(...Object.values(old))
  await assert.rejects(decideSEO(env,id,'publish',baseTime))
  for(let i=0;i<2;i++)await draftSEO(env,baseTime)
  assert.equal(db.prepare('SELECT state FROM seo_editions WHERE id=? AND reviewed IS NULL').get(id).state,'superseded')
  const covered=db.prepare("SELECT path FROM seo_terms WHERE intent='covered' ORDER BY path").all()
  assert.deepEqual(covered.map(t=>t.path),[old.path,prefix+'1964-kennedy-half-dollar'])
  await complete(db,env,baseTime)
  assert.equal(db.prepare("SELECT count(*) n FROM seo_editions WHERE state='draft'").get().n,3)
  assert.equal(db.prepare("SELECT count(*) n FROM seo_editions WHERE state='published'").get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM engine_spend').get().n,0)
})
test('Research replacements require valid citations, an untouched superseded draft and a new editorial decision',async()=>{
  const {draftSEO,decideSEO}=await import('../src/worker/seoEditions.ts')
  const {guideSchema}=await import('../src/shared/guides.ts')
  const {digest}=await import('../src/worker/core.ts')
  const {env,db}=seeded()
  const path='/reference/us-coins/1983-quarter'
  db.prepare("INSERT INTO seo_terms VALUES('1983 quarter',500,'[]','2026-12-12','2026-12-12','gap',?,'check date')").run(path)
  await draftSEO(env,baseTime)
  const old=db.prepare('SELECT * FROM seo_briefs WHERE path=?').get(path)
  const packet=JSON.parse(old.payload)
  packet.guide.study={checked:'2026-12-12',sections:[
    {heading:'Read both sides',refs:[1],paragraphs:[packet.guide.front]},
    {heading:'Check the date',refs:[2],paragraphs:[packet.guide.back],table:{columns:['Mint','Design','Denomination'],rows:[['Denver','Washington','Quarter']]}}]}
  const g=packet.guide
  assert.ok(guideSchema.safeParse(g).success)
  for(const refs of [[],[3],[2,2]]){
    const invalid=structuredClone(g)
    invalid.study.sections[1].refs=refs
    assert.equal(guideSchema.safeParse(invalid).success,false)
  }
  const invalid=structuredClone(g)
  invalid.sources[1].url='https://www.ngccoin.com.example.org/price-guide/'
  assert.equal(guideSchema.safeParse(invalid).success,false)
  const insert=async data=>{
    const body=JSON.stringify(data)
    const id=await digest(JSON.stringify(['guide',path,old.topic,old.id,body]))
    db.prepare("INSERT INTO seo_editions(id,path,kind,topic,parent,payload,created) VALUES(?,?,'guide',?,?,?,?)")
      .run(id,path,old.topic,old.id,body,baseTime)
    return id
  }
  db.prepare("UPDATE seo_briefs SET state='used' WHERE id=?").run(old.id)
  await assert.rejects(decideSEO(env,old.id,'publish',baseTime))
  const wrong=await insert({...packet,volume:900})
  await assert.rejects(decideSEO(env,wrong,'publish',baseTime))
  await decideSEO(env,wrong,'reject',baseTime)
  const thin=await insert(packet)
  await assert.rejects(decideSEO(env,thin,'publish',baseTime))
  await decideSEO(env,thin,'reject',baseTime)
  Object.assign(packet.guide,example(baseTime))
  const id=await insert(packet)
  const visible=()=>db.prepare('SELECT record FROM seo_guides WHERE path=?').get(path)
  assert.equal(visible(),undefined)
  await decideSEO(env,id,'publish',baseTime)
  assert.deepEqual(JSON.parse(visible().record),packet.guide)
  await decideSEO(env,id,'withdraw',baseTime+1)
  assert.equal(visible(),undefined)
})
test('Research holds short, unlinked, stale, invalid photo and repeated source submissions before editorial approval',async()=>{
  const {env}=seeded()
  const {verified}=await import('../src/worker/research.ts')
  const path='/reference/us-coins/1983-quarter'
  assert.ok(await verified(env,path,example(baseTime),baseTime))
  for(const breakRule of [
    r=>r.study.sections.pop(),r=>r.study.sections[0].paragraphs=['Short'],r=>r.study.links.pop(),
    r=>r.study.links[0].path=path,r=>r.study.links[0].path='/reference/us-coins/not-published',
    r=>delete r.study.photo,r=>r.study.photo.width++,r=>r.study.photo.digest='0'.repeat(64),
    r=>r.study.checked='2025-01-01',r=>r.study.sections[3].refs=[],
    r=>r.sources[0].url=r.sources[1].url+'?variant=1',r=>r.study.sections[0].paragraphs[0]+=' Sold for $100 in lot 10.',
    r=>delete r.study.sections[0].table
  ]){
    const record=example(baseTime)
    breakRule(record)
    assert.equal(await verified(env,path,record,baseTime),undefined)
  }
  env.PHOTOS.get=async()=>null
  assert.equal(await verified(env,path,example(baseTime),baseTime),undefined)
})
test('A weak page receives a concrete revision. Limited data and stale evidence cannot publish. Withdrawal restores the original.',async()=>{
  const {draftSEO,decideSEO,currentRevision}=await import('../src/worker/seoEditions.ts')
  const {revisit}=await import('../src/worker/revisits.ts')
  const {env,db}=seeded()
  const path='/reference/us-coins/1977-quarter'
  db.prepare("INSERT INTO growth_views VALUES('2026-12-04',?,70,0,0)").run(path)
  await revisit(env,baseTime);await draftSEO(env,baseTime);await complete(db,env,baseTime)
  const rows=db.prepare('SELECT * FROM seo_editions').all()
  assert.equal(rows.length,1)
  const {id,payload}=rows[0],data=JSON.parse(payload)
  assert.notEqual(data.before.description,data.revision.description)
  assert.match(data.revision.action,/Identify/)
  assert.equal(await currentRevision(env,path),undefined)
  db.prepare("UPDATE growth_revisits SET status='monitor' WHERE path=?").run(path)
  await assert.rejects(decideSEO(env,id,'publish',baseTime))
  db.prepare("UPDATE growth_revisits SET status='review' WHERE path=?").run(path)
  await decideSEO(env,id,'publish',baseTime)
  assert.equal((await currentRevision(env,path)).copy.title,data.revision.title)
  await revisit(env,baseTime+day*7)
  assert.ok(db.prepare('SELECT 1 FROM growth_revisits WHERE edition=? AND milestone=7').get(id))
  await decideSEO(env,id,'withdraw',baseTime+8*day)
  assert.equal(await currentRevision(env,path),undefined)
})
test('Resend sends once per confirmed new subscriber and campaign, filters other team IDs and verifies signed suppressions',async()=>{
  const {sendDue}=await import('../src/worker/weekly.ts')
  const {receiveResend}=await import('../src/worker/resend.ts')
  const {planCalendar,decideSlot,releaseCalendar}=await import('../src/worker/publishing.ts')
  const {db,env}=seeded()
  const signing=crypto.getRandomValues(new Uint8Array(32))
  Object.assign(env,{APP_MODE:'production',APP_ORIGIN:'https://numiagent.com',GROWTH_WEEKLY:'approved',RESEND_API_KEY:'fixture',
    GROWTH_MAIL_SECRET:'x'.repeat(40),RESEND_WEBHOOK_SECRET:'whsec_'+Buffer.from(signing).toString('base64'),WEEKLY_POSTAL_ADDRESS:'Test PO Box',
    GROWTH_LIMITS:JSON.stringify({mail:[20,100,400]})})
  const ids=[]
  const send=async(url,init)=>{
    assert.equal(url,'https://api.resend.com/emails')
    const data=JSON.parse(init.body)
    assert.deepEqual(data.to,['confirmed@example.test'])
    assert.ok(data.text.endsWith('Test PO Box'))
    assert.match(data.headers['List-Unsubscribe'],/unsubscribe\/[0-9a-f]{64}>$/)
    ids.push(crypto.randomUUID())
    return Response.json({id:ids.at(-1)})
  }
  for(const id of ['pending','suppressed','confirmed','legacy']){
    db.prepare('INSERT INTO weekly_readers(id,email,interest,consent,requested,confirmed,suppressed) VALUES(?,?,?,?,?,?,?)')
      .run(id,id+'@example.test','coins',id==='legacy'?'weekly-v1':'weekly-v2',baseTime-1,id==='pending'?null:baseTime,id==='suppressed'?'bounce':null)
  }
  for(const d of [0,0,3,7,14,14])await sendDue(env,baseTime+d*day,send)
  assert.equal(ids.length,4)
  const t=baseTime+day*15
  await planCalendar(env,t)
  const issue=db.prepare("SELECT * FROM growth_calendar WHERE kind='newsletter'").get()
  await decideSlot(env,issue.id,issue.fingerprint,true,t)
  await releaseCalendar(env,issue.due)
  await sendDue(env,issue.due,send)
  await sendDue(env,issue.due+day,send)
  assert.equal(ids.length,5)
  const key=await crypto.subtle.importKey('raw',signing,{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const request=async message=>{
    const body=JSON.stringify({type:'email.complained',data:{email_id:message}})
    const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('event.'+baseTime+'.'+body))).toString('base64')
    return new Request('https://example.test',{method:'POST',body,headers:{'svix-timestamp':String(baseTime),'svix-id':'event','svix-signature':'v1,'+sig}})
  }
  await assert.rejects(receiveResend(env,await request(ids[0]),baseTime+301))
  const wrong=await request(ids[0])
  wrong.headers.set('svix-signature','v1,'+'A'.repeat(43)+'=')
  await assert.rejects(receiveResend(env,wrong,baseTime))
  const state=()=>db.prepare("SELECT suppressed FROM weekly_readers WHERE id='confirmed'").get().suppressed
  await receiveResend(env,await request(crypto.randomUUID()),baseTime)
  assert.equal(state(),null)
  await receiveResend(env,await request(ids[0]),baseTime)
  assert.equal(state(),'complaint')
})

test('locale paths, private exclusions and exact catalog quantities',async()=>{
  const {localized,languageOf,original,translator}=await import('../src/shared/locale.ts')
  const {safePage,safeQuery}=await import('../src/shared/learning.ts')
  const {validPair,copyKeys}=await import('../src/worker/translatePages.ts')
  for(const lang of ['es','pt-BR']){
    for(const path of ['/','/app','/scan','/blog/example','/reference/us-coins/1977-quarter']){
      assert.equal(original(localized(path,lang)),path)
      assert.equal(languageOf(localized(path,lang)),lang)
    }
    for(const url of ['/api/v1/items','/mcp','/downloads/example.csv','https://example.com','//test.com','/assets/logo.png','#gallery']){
      assert.equal(localized(url,lang),url)
    }
    assert.equal(safePage(localized('/app',lang)),false)
    assert.equal(safePage(localized('/reference/us-coins/1977-quarter',lang)),true)
  }
  assert.ok(safeQuery('identificar cédulas'))
  assert.ok(validPair('Coin 1964',['Moneda 1964','Moeda 1964']))
  assert.ok(!validPair('Coin 1964',['Moneda 1964','Moeda 1965']))
  assert.ok(!validPair('Coin',['<script>','Moeda']))
  assert.deepEqual(copyKeys({credit:'Credit only',url:'https://numiagent.com',title:'Fresh test coin',description:'Fresh test coin'}),['Fresh test coin'])
  const d={Coin:['Moneda','Moeda']}
  assert.equal(translator('pt-BR',d)(' Coin '),' Moeda ')
  assert.equal(translator('es',d)('Coin'),'Moneda')
  assert.equal(translator('en',d)('Coin'),'Coin')
})
test('localized publication uses a live edition, one reservation and the shared ceiling',async()=>{
  const {translateNext,pendingLocales,pageDictionary}=await import('../src/worker/translatePages.ts')
  const {db,env}=memory()
  db.exec("UPDATE engine_control SET mode=3,paused=0")
  const path='/reference/us-coins/translations-test'
  const record={title:'Fresh test coin',front:'Sample phrase test'}
  db.prepare("INSERT INTO growth_guides VALUES(?,?,?,?,?,?,?,?)").run(path,'us-coins',record.title,JSON.stringify(record),null,'f'.repeat(64),'test','2026-11-29')
  let calls=0
  Object.assign(env,{APP_MODE:'production',GROWTH_AUTOPUBLISH:'web-v2',GROWTH_LIMITS:JSON.stringify({dataforseo:[2e6,2e6,1e7]}),
    AI:{run:async()=>{calls++;return {response:{0:'Moneda de prueba|Moeda de teste',1:'Texto de prueba|Texto de teste'},usage:{prompt_tokens:200,completion_tokens:70}}}}})
  assert.ok((await pendingLocales(env)).has(path))
  const waiting=new Set()
  await pageDictionary(env,'/reference',waiting)
  assert.ok(waiting.has(path))
  db.prepare('INSERT INTO engine_spend VALUES(?,?,?,?,?,?,?)').run('fixture','dataforseo',dayKey(baseTime),9999999,null,'USD micros','reserved')
  await translateNext(env,baseTime)
  assert.equal(calls,0)
  db.exec("DELETE FROM engine_spend")
  await translateNext(env,baseTime)
  await translateNext(env,baseTime+900)
  assert.equal(calls,1)
  assert.equal((await pendingLocales(env)).has(path),false)
  assert.equal((await pageDictionary(env,path))[record.title][1],'Moeda de teste')
  db.exec("UPDATE growth_guides SET edition=lower(hex(randomblob(32)))")
  assert.equal(await pageDictionary(env,path),null)
  db.exec("DELETE FROM growth_guides")
  assert.equal((await pageDictionary(env,path))[record.title],undefined)
})

test('Each product page has separate copy for every researched storefront',async()=>{
  const {markets}=await import('../src/worker/storeMarkets.ts')
  const specs=JSON.parse(readFileSync('../storefront/pages.json','utf8'))
  assert.equal(new Set(specs.map(([intent])=>intent)).size,5)
  for(const [,,copy] of specs){
    assert.deepEqual(Object.keys(copy).sort(),Object.values(markets).map(m=>m.locale).sort())
    assert.equal(new Set(Object.values(copy)).size,4)
    for(const text of Object.values(copy))assert.ok(text.trim().length>0&&text.length<=170)
  }
})

test('Spanish storefronts use distinct evidence, keep accents and never borrow US or stale results',async()=>{
  const {storeQueries}=await import('../src/worker/storeResearch.ts')
  const {planStore}=await import('../src/worker/storePlanner.ts')
  const {schedule}=await import('../src/worker/growthEngine.ts')
  const {db,env}=memory()
  const start=Date.parse('2026-12-21T10:00:00Z')/1000
  db.exec('UPDATE engine_control SET mode=3,paused=0')
  Object.assign(env,{APP_MODE:'production',GROWTH_DATAFORSEO_BASIC:'demo:key',GROWTH_LIMITS:JSON.stringify({dataforseo:[2000000,2000000,10000000]})})
  assert.ok(schedule(start,env,2).some(([k])=>k==='aso-native'))
  const {researchRegional,pollRegional}=await import('../src/worker/storeRegional.ts')
  const tariff=cost=>({priority_normal:[{cost_type:'per_request',cost}]})
  const rates={task_post:tariff(.0012),task_get:{advanced:tariff(0)}}
  let calls=0
  const tasks=[]
  const http=async(url,opts)=>{
    assert.equal(opts.redirect,'manual')
    if(url.endsWith('user_data'))return Response.json({status_code:20000,tasks:[{status_code:20000,result:[{price:{app_data:{app_searches:rates}}}]}]})
    if(url.endsWith('task_post')){
      calls++
      for(const data of JSON.parse(opts.body)){
        assert.equal(data.language_code,data.location_code===2076?'pt':'es')
        assert.equal(data.depth,100)
        tasks.push({id:crypto.randomUUID(),status_code:20100,data})
      }
      return Response.json({cost:.0288,status_code:20000,tasks})
    }
    const {id,data}=tasks.find(t=>url.endsWith(t.id))
    const item={type:'app_store_search_organic',app_id:'1634551626',rank_absolute:data.location_code===2484?8:2}
    const result={...data,items:[item,{...item,app_id:'123456'}]}
    if(data.keyword==='monedas mexicanas')result.location_code=2724
    return Response.json({status_code:20000,cost:0,tasks:[{id,status_code:20000,result:[result]}]})
  }
  rates.task_post=tariff(.01)
  await assert.rejects(researchRegional(env,start,http),/pricing changed/)
  assert.equal(calls,0)
  rates.task_post=tariff(.0012)
  await researchRegional(env,start,http)
  assert.equal(calls,1)
  assert.equal(tasks.length,24)
  await pollRegional(env,start,http)
  await researchRegional(env,start,http)
  assert.equal(calls,1)
  const rows=db.prepare(storeQueries.storeTerms).all()
  assert.equal(rows.length,23)
  assert.equal(rows.find(r=>r.market==='es'&&r.keyword==='numismática').competitor,2)
  assert.equal(rows.find(r=>r.market==='mx'&&r.keyword==='numismática').competitor,8)
  assert.ok(rows.every(r=>r.volume===null&&r.rank===null))
  const {metadata}=planStore(rows,[],start)
  assert.equal(metadata[0].keywords,'')
  assert.match(metadata[1].keywords,/pesetas/)
  assert.match(metadata[2].keywords,/pesos/)
  assert.match(metadata[3].keywords,/coleção/)
  assert.doesNotMatch(metadata[2].keywords,/pesetas|mexicanas/)
  assert.ok(planStore(rows,[],start+604800).metadata.every(m=>!m.keywords))
  assert.ok(planStore(rows.filter(r=>r.market==='es'),[],start).metadata.find(r=>r.locale==='es-MX').keywords==='')
  assert.equal(db.prepare("SELECT sum(units) n FROM engine_spend").get().n,28800)
  db.exec("INSERT INTO engine_spend VALUES('other','research-ai','2026-12-21',9950000,NULL,'USD micros','reserved')")
  await researchRegional(env,start+604800,http)
  assert.equal(calls,1)
  db.close()
})
