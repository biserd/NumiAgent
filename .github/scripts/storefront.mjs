import { createPrivateKey, sign } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const app = '6835208218'
const origin = 'https://api.appstoreconnect.apple.com'
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY } = process.env

function signedToken(key) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const header = encode({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })
  const body = encode({ iss: ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' })
  const signingInput = header + '.' + body
  const signature = sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'ieee-p1363' })
  return signingInput + '.' + signature.toString('base64url')
}

const key=createPrivateKey(ASC_PRIVATE_KEY)
async function api(path,method='GET',body) {
  if (!/^\/v1\/[a-zA-Z]/.test(path)) throw Error('Unexpected API target')
  const r=await fetch(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+signedToken(key),'Content-Type':'application/json'},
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
const builds=await list('builds?limit=3&sort=-uploadedDate')
console.log('Recent builds',builds.map(b=>b.attributes.version+' '+b.attributes.processingState).join(', '))
