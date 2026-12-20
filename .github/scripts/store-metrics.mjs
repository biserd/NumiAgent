import {gunzipSync} from 'node:zlib'
// Only daily app/page totals leave this ephemeral runner. Never log a segment,
// URL, campaign token, device or territory. Ignore redownloads and other apps.
export function fold(tsv,kind,specs,totals){
  const [header,...lines]=tsv.trimEnd().split(/\r?\n/)
  const columns=header.replace(/^\uFEFF/,'').split('\t')
  const indices=['Date','App Apple Identifier',kind==='downloads'?'Download Type':'Event','Counts'].map(k=>columns.indexOf(k))
  if(indices.includes(-1))throw Error('Unknown format')
  const pageTitle=columns.indexOf('Page Title')
  for(const line of lines){
    const cells=line.split('\t')
    const [day,app,event,n]=indices.map(i=>cells[i])
    if(app!=='6835208218'||!/^\d{4}-\d\d-\d\d$/.test(day)||!/^\d+$/.test(n))continue
    const metric=kind==='downloads'?(/^first.time download$/i.test(event)?'downloads':null):
      /^impression$/i.test(event)?'impressions':/^page view$/i.test(event)?'views':null
    if(!metric)continue
    const page=specs.find(([,name])=>name===cells[pageTitle])?.[0]
    for(const key of page?['All',page]:['All']){
      const id=[day,key,metric].join('|')
      totals.set(id,(totals.get(id)??0)+Number(n))
    }
  }
}
export async function appleMetrics(get,specs){
  try{
    const requests=await get('apps/6835208218/analyticsReportRequests')
    const active=requests.find(r=>r.attributes.accessType==='ONGOING'&&!r.attributes.stoppedDueToInactivity)
    if(!active)return {reports:'no request',results:[]}
    const reports=await get('analyticsReportRequests/'+active.id+'/reports?limit=100')
    const totals=new Map()
    for(const [kind,name] of [['downloads','App Downloads Standard'],['discovery','App Store Discovery and Engagement Standard']]){
      const report=reports.find(r=>r.attributes.name===name)
      if(!report)continue
      const instances=await get('analyticsReports/'+report.id+'/instances?filter[granularity]=DAILY&limit=100')
      const selected=instances.sort((a,b)=>b.attributes.processingDate.localeCompare(a.attributes.processingDate)).slice(0,7)
      for(const i of selected){
        const segments=await get('analyticsReportInstances/'+i.id+'/segments?limit=100')
        if(!segments.length||segments.length>10)throw Error('Unexpected segment count')
        for(const s of segments){
          const u=new URL(s.attributes.url)
          if(u.protocol!=='https:'||u.username||u.password||u.port||!(s.attributes.sizeInBytes<=8000000))throw Error('Invalid segment')
          const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(30000)})
          if(!r.ok)throw Error('Unavailable segment')
          fold(gunzipSync(await r.arrayBuffer(),{maxOutputLength:64000000}).toString('utf8'),kind,specs,totals)
        }
      }
    }
    const results=[]
    for(const [key,n] of totals){
      const [day,intent,metric]=key.split('|')
      if(Date.parse(day)<Date.now()-9*86400000)continue
      results.push({day,intent,metric,n})
    }
    return {reports:results.length?'connected':'pending',results}
  }catch(e){
    return {reports:/\b403\b/.test(e.message)?'permission required':'unavailable',results:[]}
  }
}
