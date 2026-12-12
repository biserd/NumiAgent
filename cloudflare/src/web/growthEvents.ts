import type {WebEvent} from '../shared/growth'
function send(event:WebEvent) {
  try {
    if((navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl ||
       localStorage.getItem('numiagent.analytics')!=='allow') return
    const key='numiagent.growth.'+event
    const entry='numiagent.growth.article'
    if(/^\/(blog|reference\/us-coins)\/[a-z0-9-]+$/.test(location.pathname)&&!sessionStorage.getItem(entry))
      sessionStorage.setItem(entry,location.pathname)
    const article=sessionStorage.getItem(entry)??undefined
    if(sessionStorage.getItem(key)) return
    sessionStorage.setItem(key,'1')
    const ref='numiagent.growth.channel'
    const channel=sessionStorage.getItem(ref)??(new URLSearchParams(location.search).get('via')==='card'?'card':
      location.pathname.startsWith('/reference')?'guide':location.pathname.startsWith('/tools')?'tools':
      location.pathname.startsWith('/es')?'spanish':location.pathname==='/scan'?'scanner':'web')
    sessionStorage.setItem(ref,channel)
    void fetch('/api/v1/growth/events',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event,channel,...(article?{article}:{})}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{})
  } catch { /* Analytics is always optional. */ }
}
export function measure(event:WebEvent='visit'){
  if(event==='scan_confirm'||event==='scan_error')void outcome(event==='scan_confirm'?'confirm':'error')
  send('visit')
  if(document.referrer){
    try{
      const host=new URL(document.referrer).hostname
      if(/^(www\.)?(google\.(com|es|co\.uk|ca|com\.mx)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) send('organic_visit')
    }catch{ /* Non-HTTP referrer. */ }
  }
  if(event!=='visit') send(event)
}

const trialKey='numiagent.guide-test'
function eligible(){
  return !(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl &&
    localStorage.getItem('numiagent.analytics')==='allow'
}
async function post(data:unknown) {
  return fetch('/api/v1/engine/experiment',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data),referrerPolicy:'no-referrer',keepalive:true})
}
export async function assignment(path:string){
  try{
    if(!eligible())return
    const old=sessionStorage.getItem(trialKey)
    if(old){
      const value=JSON.parse(old)
      if(value.until>Date.now()/1000)return value.text as string
      return
    }
    sessionStorage.setItem(trialKey,'{}')
    const r=await post({type:'assign',path})
    if(r.status!==200||!eligible())return
    const arm=await r.json() as {text:string;receipt?:string;until?:number}
    if(arm.receipt)sessionStorage.setItem(trialKey,JSON.stringify(arm))
    else sessionStorage.removeItem(trialKey)
    return arm.text
  }catch{return}
}
async function outcome(value:string) {
  try{
    if(!eligible())return
    const data=JSON.parse(sessionStorage.getItem(trialKey)??'{}')
    if(!data.receipt||data.until<Date.now()/1000)return
    const receipt=data.receipt
    delete data.receipt
    sessionStorage.setItem(trialKey,JSON.stringify(data))
    await post({type:'outcome',receipt,outcome:value})
  }catch{ /* Optional measurement has no effect on identification. */ }
}
