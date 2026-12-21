import { createPrivateKey, sign, createHash } from 'node:crypto'
import {appleMetrics} from './store-metrics.mjs'
import {readFileSync} from 'node:fs'

const app = '6835208218'
const origin = 'https://api.appstoreconnect.apple.com'
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY } = process.env

function signedToken(key,kid=ASC_KEY_ID,issuer=ASC_ISSUER_ID) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const header = encode({ alg: 'ES256', kid, typ: 'JWT' })
  const body = encode({ iss: issuer, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' })
  const signingInput = header + '.' + body
  const signature = sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'ieee-p1363' })
  return signingInput + '.' + signature.toString('base64url')
}

const key=createPrivateKey(ASC_PRIVATE_KEY)
async function api(path,method='GET',body,report=false) {
  if (!/^\/v1\/[a-zA-Z]/.test(path)) throw Error('Unexpected API target')
  const r=await fetch(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+(report&&process.env.REPORT_PRIVATE_KEY?signedToken(createPrivateKey(process.env.REPORT_PRIVATE_KEY),process.env.REPORT_KEY_ID,process.env.REPORT_ISSUER_ID):signedToken(key)),'Content-Type':'application/json'},
    body:body&&JSON.stringify(body)})
  if(r.status===204)return
  const json=await r.json()
  if(!r.ok)throw Error([method,path.split('?')[0],r.status,json.errors?.map(x=>x.code+' '+(x.source?.pointer||'')+' '+x.title).join(', ')].join(' '))
  return json.data
}
const list=(kind)=>api('/v1/apps/'+app+'/'+kind)
const versions=await list('appStoreVersions?filter[platform]=IOS&limit=10')
const pages=await list('appCustomProductPages?limit=70')
for (const v of versions){
  console.log('iOS',v.attributes.versionString,v.attributes.appStoreState||v.attributes.appVersionState,v.attributes.releaseType)
  const locales=await api('/v1/appStoreVersions/'+v.id+'/appStoreVersionLocalizations')
  console.log('Store locales',locales.map(l=>l.attributes.locale).join(','))
}
console.log('Custom pages',pages.length)
for(const page of pages)console.log(page.attributes.name,page.attributes.visible)
const builds=await api('/v1/builds?filter[app]='+app+'&limit=3&sort=-uploadedDate')
console.log('Recent builds',builds.map(b=>b.attributes.version+' '+b.attributes.processingState).join(', '))

const specs=JSON.parse(readFileSync('storefront/pages.json','utf8'))
const relationship=(type,id)=>({data:{type,id}})
const create=(type,attributes,relationships)=>api('/v1/'+type,'POST',{data:{type,attributes,relationships}})
const change=(type,id,attributes,relationships)=>api('/v1/'+type+'/'+id,'PATCH',{data:{type,id,attributes,relationships}})
const appRel={app:relationship('apps',app)}
const published=versions.find(v=>['READY_FOR_SALE','READY_FOR_DISTRIBUTION'].includes(v.attributes.appStoreState))
let target=versions.find(v=>v.attributes.versionString==='1.0.1')
async function inspect(page){
  const revisions=await api('/v1/appCustomProductPages/'+page.id+'/appCustomProductPageVersions')
  // A pending localization does not replace the public page until approval.
  const v=(process.env.OPERATION==='sync'&&revisions.find(r=>r.attributes.state==='APPROVED'))||revisions[0]
  if(!v){console.log('No version',page.attributes.name);return}
  const locales=await api('/v1/appCustomProductPageVersions/'+v.id+'/appCustomProductPageLocalizations')
  console.log('Page status',page.attributes.name,v.attributes.state,locales.map(l=>l.attributes.locale).join(','),page.attributes.url)
  return {v,locales}
}
if(process.env.OPERATION==='prepare'){
  if(published?.attributes.versionString!=='1.0')throw Error('Verify live version')
  if(!target){
    if(versions.some(v=>v!==published))throw Error('Check existing version')
    try{target=await create('appStoreVersions',{platform:'IOS',versionString:'1.0.1',releaseType:'MANUAL'},appRel)
      console.log('Created 1.0.1 draft')}catch(e){console.error(e.message);process.exitCode=1}
  }
  for(const [,name,,] of specs){
    let p=pages.find(x=>x.attributes.name===name)
    if(!p){
      p=await create('appCustomProductPages',{name},{...appRel,appStoreVersionTemplate:relationship('appStoreVersions',published.id)})
      pages.push(p)
    }
    await inspect(p)
  }
}
if(process.env.OPERATION==='status')for(const p of pages)await inspect(p)
if(['sync','research'].includes(process.env.OPERATION)){
  if(!published)throw Error('No public iOS version')
  const research=process.env.OPERATION==='research'
  const states=[]
  if(!research)for(const [intent,name] of specs){
    const page=pages.find(p=>p.attributes.name===name)
    if(!page)continue
    const result=await inspect(page)
    if(!result)continue
    const url=new URL(page.attributes.url)
    const ppid=url.searchParams.get('ppid')
    if(url.origin!=='https://apps.apple.com'||!url.pathname.endsWith('/id'+app)||!ppid)throw Error('Unexpected Apple product page')
    const status=result.v.attributes.state,visible=page.attributes.visible===true
    let verified=false
    if(status==='APPROVED'&&visible){
      const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)})
      verified=r.ok&&/NumiAgent/i.test(await r.text())
    }
    states.push({intent,ppid,status,visible,verified})
  }
  const {reports,results}=research?{}:await appleMetrics(path=>api('/v1/'+path,'GET',undefined,true),specs)
  const data=JSON.stringify(research?{operation:"native-research"}:{version:published.attributes.versionString,reports,pages:states,results})
  const audience='https://numiagent.com/aso/'+createHash('sha256').update(data).digest('hex')
  const oidc=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
  oidc.searchParams.set('audience',audience)
  const token=await fetch(oidc,{redirect:'error',headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}})
  if(!token.ok)throw Error('GitHub attestation unavailable')
  const {value}=await token.json()
  const response=await fetch('https://numiagent.com/api/v1/internal/store-results',{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+value},body:data,signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error('Store sync unavailable '+response.status)
  if(research)console.log('Native research',(await response.json()).summary)
  else console.log('Synchronized',states.length,'pages with',results.length,'daily totals. Reports:',reports)
}
