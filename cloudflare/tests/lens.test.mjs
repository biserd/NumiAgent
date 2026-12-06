import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFile } from 'node:fs/promises'
import jpeg from 'jpeg-js'
import { lens, lensEnabled, lensImage, lensMatches, lensPreview } from '../src/worker/lens.ts'
import { router } from '../src/worker/core.ts'

test('Lens stays disabled outside staging and without API credentials',async()=>{
  for(const APP_MODE of ['production','local','test']){
    const env={APP_MODE,DATAFORSEO_BASIC:'configured'}
    assert.equal(lensEnabled(env),false)
    const result=await lensImage.request('/'+'0'.repeat(64)+'.jpg',{},env)
    assert.equal(result.status,404)
  }
  assert.equal(lensEnabled({APP_MODE:'staging'}),false)
})

test('Visual search only shares whitelisted reference paths and deduplicates lots',()=>{
  const images=[
    {url:'https://cngcoins.com.evil.invalid/Coin.aspx?CoinID=12'},
    {url:'https://user@cngcoins.com/Coin.aspx?CoinID=12'},
    {url:'https://www.cngcoins.com/Coin.aspx?CoinID=218614&utm_source=test'},
    {url:'https://www.cngcoins.com/Coin.aspx?CoinID=218614'},
    {url:'https://www.cngcoins.com/Coin.aspx?NEXT=1'},
    {url:'https://en.numista.com/catalogue/index.html'},
    {url:'https://www.baldwin.co.uk/product/replica-denarius/'},
    {url:'https://numismatics.org/ocre/id/ric.1(2).tib.30',alt:'<b>Tiberius</b>'},
  ]
  const links=lensMatches([{items:[{type:'organic',url:'https://numista.com/123'}, {type:'images',items:images}]}])
  assert.deepEqual(links,[
    {url:'https://www.cngcoins.com/Coin.aspx?CoinID=218614',label:'cngcoins.com'},
    {url:'https://numismatics.org/ocre/id/ric.1(2).tib.30',label:'Tiberius'}
  ])
})

test('Lens preview keeps both faces and strips metadata without retaining the source JPEG',()=>{
  const make=(red,blue)=>jpeg.encode({width:2,height:2,data:Buffer.from([red,10,blue,255,red,10,blue,255,red,10,blue,255,red,10,blue,255])},95).data
  const red=make(240,2),blue=make(2,240)
  const note=Buffer.from('PRIVATE CAMERA METADATA')
  const withMetadata=Buffer.concat([red.subarray(0,2),Buffer.from([255,225,0,note.length+2]),note,red.subarray(2)])
  const preview=lensPreview([withMetadata,blue])
  assert.equal(Buffer.from(preview).includes(note),false)
  const decoded=jpeg.decode(preview)
  assert.equal(decoded.width,4)
  assert.equal(decoded.height,2)
  assert.ok(decoded.data[0]>decoded.data[2])
  assert.ok(decoded.data[8]<decoded.data[10])
})

test('Consented staging search isolates users and revokes the image URL when results arrive',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const migration of ['0001_initial.sql','0016_staging_lens.sql']){
    db.exec(await readFile(new URL('../migrations/'+migration,import.meta.url),'utf8'))
  }
  db.exec("ALTER TABLE users ADD COLUMN external_photo_search INTEGER NOT NULL DEFAULT 0")
  const item=crypto.randomUUID(),search=crypto.randomUUID()
  db.prepare("INSERT INTO users (id,email,created,external_photo_search) VALUES (?,?,0,1)").run('collector','owner@example.test')
  db.prepare("INSERT INTO users (id,email,created,external_photo_search) VALUES (?,?,0,1)").run('other','other@example.test')
  db.prepare("INSERT INTO items (id,user_id,type,title,created,updated) VALUES (?,?,'coin','Fixture',0,0)").run(item,'collector')
  db.exec("INSERT INTO imports (id,user_id,label,analyze,created) VALUES ('batch','collector','Fixture',0,0)")
  db.exec("INSERT INTO photos (id,user_id,batch_id,mime,bytes,sha,state,created,updated) VALUES ('front','collector','batch','image/jpeg',4,'hash','manual',0,0)")
  db.prepare("INSERT INTO item_photos (user_id,item_id,photo_id,side) VALUES ('collector',?,'front','obverse')").run(item)
  const jpg=jpeg.encode({width:4,height:4,data:Buffer.alloc(64,140)},90).data
  const env={APP_MODE:'staging',APP_ORIGIN:'https://staging.example.test',DATAFORSEO_BASIC:'fixture',
    DB:{prepare:sql=>({bind:(...values)=>({first:async()=>db.prepare(sql).get(...values)??null,
      all:async()=>({results:db.prepare(sql).all(...values)}),
      run:async()=>({meta:{changes:db.prepare(sql).run(...values).changes}})})})},
    PHOTOS:{get:async key=>key==='collector/front' ? {
      size:jpg.length,arrayBuffer:async()=>Uint8Array.from(jpg).buffer
    }:null}}
  let imageRoute,checks=0,submissions=0
  const data=(status_code,result)=>Response.json({status_code:20000,tasks:[
    {id:'12062245-3331-0066-0000-000000000001',status_code,result}]})
  t.mock.method(globalThis,'fetch',async (target,options)=>{
    assert.equal(options.headers.Authorization,'Basic fixture')
    if(target.endsWith('/task_post')){
      submissions++
      assert.equal(options.method,'POST')
      const [submitted]=JSON.parse(options.body)
      assert.deepEqual(Object.keys(submitted).sort(),['depth','image_url','language_code','location_code','priority'])
      imageRoute=new URL(submitted.image_url).pathname.replace('/api/v1/lens-image','')
      const image=await lensImage.request(imageRoute,{},env)
      assert.equal(image.status,200)
      assert.equal(image.headers.get('cache-control'),'no-store')
      assert.equal(jpeg.decode(Buffer.from(await image.arrayBuffer())).width,4)
      return data(20100,null)
    }
    assert.match(target,/\/task_get\/advanced\//)
    return ++checks===1?data(40602,null):data(20000,[{items:[{type:'images',items:[{url:'https://www.baldwin.co.uk/product/confirmed-example/'}]}]}])
  })
  const app=router()
  app.use('*',async(c,next)=>{c.set('user',{id:c.req.header('x-fixture-user')??'collector',email:'fixture@example.test',session:'fixture'});await next()})
  app.route('/lens',lens)
  const post=(value)=>app.request('/lens/'+item,{method:'POST',body:JSON.stringify(value)},env)
  assert.equal((await post({requestId:search})).status,400)
  assert.equal((await post({requestId:search,consent:true})).status,202)
  assert.equal((await post({requestId:search,consent:true})).status,202)
  assert.equal(submissions,1)
  const url='/lens/'+item+'/'+search
  assert.equal((await app.request(url,{headers:{'x-fixture-user':'other'}},env)).status,404)
  assert.equal((await app.request(url,{},env)).status,202)
  const complete=await app.request(url,{},env)
  assert.deepEqual(await complete.json(),{status:'complete',matches:[{url:'https://www.baldwin.co.uk/product/confirmed-example/',label:'baldwin.co.uk'}]})
  assert.equal((await lensImage.request(imageRoute,{},env)).status,404)
  assert.equal((await app.request(url,{},env)).status,200)
  assert.equal(checks,2)
})

