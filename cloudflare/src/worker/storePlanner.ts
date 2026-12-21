import {marketCodes,markets,nativeWords,type Market} from './storeMarkets'
import {monday} from '../shared/learning'

const concepts:Record<string,[string,string]>={
  Scan:['Identify a coin from either side','First image test with a real possible match versus the camera screen'],
  Collection:['Find a piece in your private collection','Show a search result versus a full collection grid'],
  Banknotes:['Record both sides of a banknote','Show the paired record versus the capture step'],
  World:['Compare a worn inscription','Show a close-up versus the full comparison record'],
  Sets:['See which coins are missing','Show a checklist gap versus the completed set']
}
export type Term={market:Market;week:string;keyword:string;page:string;rank:number|null;gain:number|null;volume:number|null;competitor:number|null}
export type Performance={intent:string;views:number|null;downloads:number|null;impressions:number|null}
// Only rank observed searches for this storefront. Missing, stale or foreign
// evidence never fills a listing, even if another market uses the same language.
function planMarket(market:Market,rows:Term[],data:Performance[],at:number){
  const {locale,name,subtitle}=markets[market]
  const week=monday(at)
  const candidates=rows.filter(r=>r.market===market&&r.week===week&&
    (r.rank!=null||r.competitor!=null)&&Object.hasOwn(concepts,r.page)&&nativeWords(market,r.keyword).length)
  const scored=candidates.map(r=>{
    const peer=r.competitor==null?0:1/Math.sqrt(r.competitor)
    const lift=r.rank==null?1:r.rank<=10?0.5:r.rank<=30?1.5:1.1
    const trend=r.gain==null?1:Math.max(.75,Math.min(1.25,1+r.gain/80))
    const observed=data.find(p=>p.intent===r.page)
    const qualified=observed&&observed.views!=null&&observed.views>=100&&observed.downloads!=null
    const feedback=qualified?1+Math.min(.25,observed.downloads!/observed.views!):1
    const priority=Math.round(Math.log2(2+(r.volume??0))*(1+peer)*lift*trend*feedback*10)
    return {...r,priority,signal:qualified?'Page data':'Search only'}
  }).sort((a,b)=>b.priority-a.priority||a.keyword.localeCompare(b.keyword))
  const stem=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/s$/,'')
  const used=new Set((name+' '+subtitle).toLowerCase().split(/[^\p{L}]+/u).map(stem))
  const tokens:string[]=[]
  for(const row of scored){
    for(const word of nativeWords(market,row.keyword)){
      if(used.has(stem(word))||new TextEncoder().encode([...tokens,word].join(',')).length>100)continue
      tokens.push(word)
      used.add(stem(word))
    }
  }
  const metadata={locale,name,subtitle,keywords:tokens.join(','),week,
    basis:tokens.length?'Local App Store sample':'Hold for native research'}
  const pages=Object.entries(concepts).map(([intent,[headline,experiment]])=>{
    const best=scored.filter(r=>r.page===intent)
    return {locale,intent,headline,searches:best.slice(0,3).map(x=>x.keyword).join(', ')||'No sample',experiment,priority:best[0]?.priority??0}
  }).sort((a,b)=>b.priority-a.priority)
  return {metadata,pages,targets:scored.slice(0,25)}
}

export function planStore(rows:Term[],data:Performance[],at=Math.floor(Date.now()/1000)){
  // Apple reports page totals across territories. Never count them as a
  // region's conversions. Keep the original directional signal on US only.
  const plans=marketCodes.map(m=>planMarket(m,rows,m==='us'?data:[],at))
  return {metadata:plans.map(p=>p.metadata),pages:plans.flatMap(p=>p.pages),
    targets:plans.flatMap(p=>p.targets)}
}
