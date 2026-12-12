import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {validateEdition,guideSchema,guidePath} from '../src/shared/guides.ts'
import {offerTerms} from '../src/shared/growth.ts'
import {jobs,research,signals,changes} from '../src/worker/growthResearch.ts'
const json=name=>JSON.parse(readFileSync('editorial/'+name+'.json'))
const records=json('guides')
test('Editorial review covers every record, attribution, rights and distinct search intent',()=>{
  const guides=validateEdition(records)
  assert.equal(guides.length,30)
  const keywords=json('keywords').opportunities
  for(const g of guides){
    assert.ok(keywords.some(k=>k.url===guidePath(g)&&k.monthlySearches>0&&k.keyword===g.keyword))
    if(g.image) assert.equal(createHash('sha256').update(readFileSync('editorial/'+g.image.digest+'.png')).digest('hex'),g.image.digest)
  }
  const approval=json('approval')
  if(approval) assert.equal(approval.edition,createHash('sha256').update(JSON.stringify(guides)).digest('hex'))
  const g=records[0]
  for(const change of [{slug:'../collection'},{summary:g.summary+' Sold for $550.'},{sources:[]},
      {sources:[g.sources[0],{name:'Bad link',url:'https://www.usmint.gov.evil.invalid/info'}]},
      {image:{digest:'private'}},{notes:'mine'},{check:g.front}])
    assert.equal(guideSchema.safeParse({...g,...change}).success,false)
  assert.throws(()=>validateEdition([...records,g]))
  for(const category of ['world-coins','ancient-coins','banknotes'])assert.ok(guideSchema.safeParse({...g,category}).success)
})
test('Paid offer requires a confirmed outcome, terms, billing routes and eligibility',()=>{
  const example={price:'€4',interval:'month',trial:'one week',eligible:true,active:false,
    checkout:'/billing/start',manage:'/billing/manage',benefit:'Track new lots'}
  for(const offer of [undefined,{...example,active:true},{...example,price:''},{...example,checkout:'https://fake.example/payment'}])
    assert.equal(offerTerms(offer,true,'en'),undefined)
  assert.equal(offerTerms(example,false,'en'),undefined)
  assert.match(offerTerms(example,true,'en'),/one week, then €4 \/ month.*automatically until canceled/)
  assert.match(offerTerms({...example,eligible:false},true,'en'),/^No free trial/)
  assert.match(offerTerms({...example,eligible:false},true,'es'),/Sin prueba gratuita.*automática/)
})
function memory(){
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('migrations/0017_growth.sql','utf8'))
  return {db,DB:{prepare(sql){return {bind(...args){
    const s=db.prepare(sql)
    return {run:()=>({meta:s.run(...args)}),first:()=>s.get(...args)}
  }}},batch:statements=>statements.map(s=>s.run())}}
}
test('Concurrent weekly jobs reserve credits once, normalize, diff and deduplicate',async()=>{
  const {db,DB}=memory()
  const env={DB,APP_MODE:'test',FIRECRAWL_API_KEY:'fixture',RESEARCH_WEEKLY_CREDITS:'2'}
  const when=new Date('2026-12-07T06:31:00Z')
  let calls=0,volume=75
  const http=async (url,init)=>{
    assert.equal(url,'https://api.firecrawl.dev/v2/scrape')
    const [req]=JSON.parse(init.body).alexandria
    calls++
    const row={url:'https://example.com/page',keyword:'coin identification',position:4,region_queries_count:volume,keywords:12,traffic:100}
    return Response.json({success:true,data:{creditsCost:1,alexandria:[{...req,data:{result:{data:[row]}}}]}})
  }
  await Promise.all([research(env,when,http),research(env,when,http)])
  await research(env,new Date('2026-12-13'),http)
  assert.equal(calls,2)
  assert.equal(db.prepare("SELECT count(*) n FROM growth_research WHERE state='done'").get().n,2)
  volume=130
  await research(env,new Date('2026-12-14'),http)
  assert.equal(calls,4)
  assert.equal(db.prepare('SELECT count(*) n FROM growth_backlog').get().n,2)
  const delta=db.prepare("SELECT delta FROM growth_research WHERE week='2026-12-14' AND capability='domains/keywords'").get().delta
  assert.deepEqual(JSON.parse(delta).updated,['coin identification'])
  assert.deepEqual(changes([{key:'lost'}],[]).removed,['lost'])
})
test('A drift in credit prices pauses further lookups, outages do not release reservations',async()=>{
  const {db,DB}=memory()
  const env={DB,APP_MODE:'test',FIRECRAWL_API_KEY:'fixture',RESEARCH_WEEKLY_CREDITS:'24'}
  let count=0
  const when=new Date('2026-12-07')
  for(let i=0;i<2;i++)await research(env,when,async()=>{
    count++
    return Response.json({success:true,data:{creditsCost:3,alexandria:[{provider:'serpstat',capability:'domains/keywords',data:{}}]}})
  })
  assert.equal(count,1)
  assert.equal(db.prepare('SELECT state FROM growth_research').get().state,'overrun')
  await research(env,new Date('2026-12-14'),async()=>{throw Error()})
  assert.equal(db.prepare("SELECT sum(reserved) n FROM growth_research WHERE state='failed'").get().n,1)
})
test('No raw review or author survives aggregation',()=>{
  const job=jobs.find(j=>j.capability==='apps/reviews')
  const result=signals(job,{app_id:job.options.app_id,reviews:[{body:'wrong result PRIVATE',user_name:'PRIVATE',rating:1}]})
  assert.ok(!JSON.stringify(result).includes('PRIVATE'))
  assert.ok(result.some(row=>row.key==='accuracy'&&row.score>0))
})
