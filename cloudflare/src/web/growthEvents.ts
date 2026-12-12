import type {WebEvent} from '../shared/growth'
function send(event:WebEvent) {
  try {
    if((navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl ||
       localStorage.getItem('numiagent.analytics')!=='allow') return
    const key='numiagent.growth.'+event
    if(sessionStorage.getItem(key)) return
    sessionStorage.setItem(key,'1')
    void fetch('/api/v1/growth/events',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({event}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{})
  } catch { /* Analytics is always optional. */ }
}
export function measure(event:WebEvent='visit'){
  send('visit')
  if(document.referrer){
    try{
      const host=new URL(document.referrer).hostname
      if(/^(www\.)?(google\.(com|es|co\.uk|ca|com\.mx)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) send('organic_visit')
    }catch{ /* Non-HTTP referrer. */ }
  }
  if(event!=='visit') send(event)
}
