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
  for(const name of ['0017_growth','0018_growth_engine'])db.exec(readFileSync('migrations/'+name+'.sql','utf8'))
  const prepare=(sql,params=[])=>{
    const s=db.prepare(sql)
    return {bind:(...args)=>prepare(sql,args),run:()=>({meta:s.run(...params)}),first:()=>s.get(...params)??null,all:()=>({results:s.all(...params)})}
  }
  return {db,env:{DB:{prepare,batch:rows=>rows.map(r=>r.run())},APP_MODE:'test',APP_ORIGIN:'http://localhost:8000'}}
}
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
