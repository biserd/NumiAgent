import {Hold,requiredPages} from './researchAngles'
export {Hold} from './researchAngles'
import {researchSource} from '../shared/guides'
import {one,type Env} from './core'
import {keywordAuth,reserve,settle} from './growthSources'

// These are discovery starting points, never evidence until retrieved and read.
const seeds:[string,string[]][]=[
  ["nickel|jefferson",[
    'https://www.ngccoin.com/coin-grading-guide/grading-jefferson-five-cents/',
    'https://www.ngccoin.com/news/article/6752/learn-grading-full-steps-nickels/',
    'https://www.ngccoin.com/news/article/1019/Wartime-silver-nickels/',
    'https://coinweek.com/coin-collecting-strategies-building-ultimate-20th-century-type-set-part-2-nickels-dimes/',
    'https://www.ngccoin.com/coin-explorer/united-states/nickels/jefferson-five-cents-1938-date/819418/1940-rev-of-40-5c-pf/'
  ]],
  ["dime|roosevelt",[
    'https://www.ngccoin.com/coin-explorer/united-states/dimes/roosevelt-dimes-1946-date/',
    'https://www.ngccoin.com/coin-grading-guide/grading-roosevelt-dimes/',
    'https://www.ngccoin.com/coin-explorer/united-states/dimes/roosevelt-dimes-1946-date/78651/1965-10c-ms/',
    'https://coinweek.com/coin-collecting-strategies-building-ultimate-20th-century-type-set-part-2-nickels-dimes/',
    'https://www.money.org/roosevelt-dimes-2/'
  ]],
  ["kennedy|half dollar",[
    'https://www.ngccoin.com/coin-explorer/united-states/half-dollars/kennedy-half-dollars-1964-date/',
    'https://www.ngccoin.com/coin-explorer/united-states/half-dollars/kennedy-half-dollars-1964-date/16757/1990-p-50c-ms/',
    'https://www.ngccoin.com/coin-grading-guide/grading-kennedy-half-dollars/',
    'https://coinweek.com/1998-p-kennedy-half-dollar-a-collectors-guide/',
    'https://www.ngccoin.com/price-guide/united-states/half-dollars/'
  ]],
  ["1943|1944",[
    'https://www.usmint.gov/news/press-releases/19990308-special-1943-copper-penny',
    'https://coinweek.com/1944-lincoln-cent-a-collectors-guide/',
    'https://www.money.org/money-museum/virtual-exhibits-1943-1944cents/',
    'https://coinweek.com/collecting-1943-lincoln-steel-cents/',
    'https://www.ngccoin.com/news/article/11417/collecting-1944-cents/',
    'https://coinweek.com/1943-lincoln-steel-cent-history-value/',
    'https://www.ngccoin.com/coin-explorer/united-states/cents/lincoln-cents-wheat-reverse-1909-1958/818997/1943-1c-ms/?des=ms'
  ]],
  ["eisenhower",[
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/dollar-coins',
    'https://www.ngccoin.com/coin-grading-guide/grading-ike-dollars/',
    'https://coinweek.com/eisenhower-dollar-1971-1978-a-collectors-guide/',
    'https://coinweek.com/1972-eisenhower-dollar-a-collectors-guide/',
    'https://www.usmint.gov/learn/history/historical-documents/1970-coinage-law',
    'https://coinweek.com/1978-d-eisenhower-dollar-a-collectors-guide/',
    'https://www.ngccoin.com/news/article/812/1972-Eisenhower-Ike-Dollar-Types/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/eisenhower-dollars-1971-1978/'
  ]],
  ["2009",[
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/penny/lincoln-bicentennial-one-cent-coins',
    'https://coinweek.com/2009-lincoln-cent-presidency-a-collectors-guide/',
    'https://coinweek.com/lincoln-bicentennial-cent-2009-a-collectors-guide/',
    'https://coinweek.com/2009-lincoln-bicentennial-cent-professional-life-a-collectors-guide/',
    'https://www.ngccoin.com/coin-explorer/united-states/cents/lincoln-cents-bicentennial-and-shield-reverse-2009-date/',
    'https://www.usmint.gov/news/press-releases/20091112-mint-releases-fourth-lincoln-bicentennial-one-cent-coin',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/penny/lincoln-bicentennial-one-cent-coins/formative-years-in-indiana'
  ]],
  ["nickel|jefferson",[
    'https://coinweek.com/jefferson-nickel-five-cent-1938-2003-history-value/',
    'https://www.ngccoin.com/coin-explorer/united-states/nickels/jefferson-five-cents-1938-date/',
    'https://www.pcgs.com/coinfacts/category/nickels/jefferson-nickel/type-1-original-design-vintage/678',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/nickel',
    'https://www.pcgs.com/coinfacts/coin/a/4007',
    'https://coinweek.com/1940-jefferson-nickel-a-collectors-guide/',
    'https://www.pcgs.com/coinfacts/coin/details/4008',
    'https://www.ngccoin.com/coin-explorer/united-states/nickels/jefferson-five-cents-1938-date/14009/1940-s-5c-ms/'
  ]],
  ["dime|roosevelt",[
    'https://coinweek.com/roosevelt-dime-1965-present/',
    'https://coinweek.com/roosevelt-dime-1946-1964/',
    'https://www.pcgs.com/coinfacts/category/roosevelt-dime-1946-date/98',
    'https://www.pcgs.com/news/why-is-roosevelt-on-the-dime/',
    'https://www.pcgs.com/coinfacts/coin/1965-10c/5130/63',
    'https://www.pcgs.com/coinfacts/category/half-dimes/roosevelt-dime/type-1-silver-1946-1964/704',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/dime'
  ]],
  ["penn|cent|lincoln",[
    'https://www.pcgs.com/coinfacts/coin/2741',
    'https://coinweek.com/lincoln-wheat-cent-1909-1958/',
    'https://coinweek.com/understanding-lincoln-wheat-cents-issues-worth-1-or-less/'
  ]],
  ["anthony|sacagawea",[
    'https://coinweek.com/2000-d-sacagawea-dollar-a-collectors-guide/',
    'https://coinweek.com/the-incredible-2000-sacagawea-dollars/',
    'https://coinweek.com/looking-back-on-the-sacagawea-dollar-20-years-later/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/sacagawea-dollars-2000-date/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/anthony-dollars-1979-1999/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/anthony-dollars-1979-1999/19572/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/anthony-dollars-1979-1999/818526/1979-p-wide-rim-1-ms/?des=ms',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/sacagawea-dollars-2000-date/20407/2001-p-1-ms/',
    'https://www.govinfo.gov/content/pkg/PLAW-110publ82/html/PLAW-110publ82.htm',
    'https://www.govinfo.gov/content/pkg/PLAW-105publ124/html/PLAW-105publ124.htm',
    'https://www.pcgs.com/news/looking-back-on-the-sacagawea-dollar',
    'https://www.pcgs.com/news/the-1999-susan-b-anthony-dollars',
    'https://www.usmint.gov/news/press-releases/20000411-antique-patina-of-the-golden-dollar',
    'https://www.pcgs.com/news/Looking-Back-At-Susan-B-Anthony-Dollars',
    'https://www.pcgs.com/coinfacts/category/dollars/sacagawea-dollar-2000-date/748',
    'https://www.pcgs.com/news/susie-b-turns-45',
    'https://www.pcgs.com/news/1999-susan-b-anthony-dollars-marked',
    'https://www.usmint.gov/news/inside-the-mint/the-history-of-women-on-coins',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/susan-b-anthony-dollar',
    'https://www.usmint.gov/content/usmint/us/en/learn/coins-and-medals/circulating-coins/sacagawea-golden-dollar.html',
    'https://www.usmint.gov/learn/coins-and-medals/collectible-coins/native-american-dollar-coins',
    'https://www.usmint.gov/learn/coins-and-medals/collectible-coins/native-american-dollar-coins/2009-three-sisters-agriculture',
    'https://www.usmint.gov/news/press-releases/19990520-mint-to-strike-susan-b-anthony-dollar-coins',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/coin-specifications',
    'https://www.pcgs.com/coinfacts/coin/1979-p-wide-rim/99571',
    'https://www.pcgs.com/news/1979-near-date-susan-b-anthony-dollars',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/anthony-dollars-1979-1999/19571/1979-p-1-ms/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/sacagawea-dollars-2000-date/20403/2000-p-1-ms/?des=ms-pl',
    'https://coinweek.com/susan-b-anthony-dollar-1979-1999/',
    'https://coinweek.com/1979-p-susan-b-anthony-dollar-a-collectors-guide/',
    'https://coinweek.com/sacagawea-dollar-2000-present-a-collectors-guide/',
    'https://www.usmint.gov/news/inside-the-mint/one-hundred-years-of-silver-dollar-coinage-1878-1978'
  ]],
  ["morgan|peace",[
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/morgan-dollars-1878-1921/17299/1921-d-1-ms/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/morgan-dollars-1878-1921/77346/1921-morgan-1-ms/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/morgan-dollars-1878-1921/77663/1921-s-1-ms/?des=ms',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/peace-dollars-1921-1935/77440/1922-1-ms/',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/peace-dollars-1921-1935/17356/',
    'https://coinweek.com/peace-dollar-1922-1935-a-collectors-guide/',
    'https://coinweek.com/jeff-garrett-collecting-1921-morgan-and-peace-dollars/',
    'https://www.govinfo.gov/content/pkg/PLAW-116publ286/html/PLAW-116publ286.htm',
    'https://www.pcgs.com/coinfacts/category/dollars/peace-dollar/type-1-high-relief/856',
    'https://www.pcgs.com/news/collecting-the-1921-peace-dollars',
    'https://www.pcgs.com/news/1921-a-year-of-numismatic-change',
    'https://www.pcgs.com/news/peace-dollars-part-2-the-numbers',
    'https://www.pcgs.com/news/peace-dollars-part-1-art-vs-commerce',
    'https://www.pcgs.com/news/the-1921-high-relief-peace-dollar',
    'https://www.pcgs.com/news/top-dollars-celebrating-classic-united-states',
    'https://www.usmint.gov/news/inside-the-mint/celebrating-the-iconic-morgan-and-peace-silver-dollars',
    'https://www.usmint.gov/news/inside-the-mint/one-hundred-years-of-silver-dollar-coinage-1878-1978',
    'https://www.usmint.gov/learn/coins-and-medals/collectible-coins/morgan-peace-dollar-anniversary-coins',
    'https://www.pcgs.com/coinfacts/coin/1921-morgan/7296',
    'https://www.pcgs.com/coinfacts/coin/1921-d-1/7298',
    'https://www.pcgs.com/coinfacts/coin/details/7356',
    'https://www.ngccoin.com/coin-explorer/united-states/dollars/peace-dollars-1921-1935/17356/',
    'https://www.pcgs.com/coinfacts/coin/-/7357',
    'https://www.usmint.gov/news/press-releases/2025-morgan-and-peace-uncirculated-silver-dollars-available-on-july-10',
    'https://www.pcgs.com/coinfacts/coin/1921-s-1/7300/62',
    'https://coinweek.com/1921-peace-dollar-a-collectors-guide/',
    'https://coinweek.com/morgan-dollar-1878-1921-a-collectors-guide/',
    'https://coinweek.com/1921-morgan-dollar-a-collectors-guide/'
  ]],
  ["quarter",[
    'https://coinweek.com/the-great-silver-coin-swindle/',
    'https://www.money.org/money-museum/virtual-exhibits-hom-case28/',
    'https://www.money.org/washington-quarters/',
    'https://coinweek.com/bullion-shark-collecting-classic-modern-and-silver-american-quarters/',
    'https://www.ngccoin.com/price-guide/series-detail.aspx?mvdetailid=7',
    'https://coinweek.com/the-date-freeze-with-mintages-for-1964-and-1965-dated-coins/',
    'https://coinweek.com/1965-washington-quarter-a-collectors-guide/',
    'https://coinweek.com/washington-quarter-silver-1932-1964-coinweek/',
    'https://www.ngccoin.com/coin-explorer/united-states/quarters/washington-quarters-1932-1998/15878/1965-25c-ms/?des=ms',
    'https://www.ngccoin.com/coin-explorer/united-states/quarters/washington-quarters-1932-1998/15877/1964-d-25c-ms/?des=ms',
    'https://coinweek.com/1964-washington-quarter-proof-a-collectors-guide/',
    'https://coinweek.com/washington-quarter-clad-1965-1998-history-and-value/',
    'https://coinweek.com/coin-rarities-related-topics-condition-rarity-silver-washington-quarters/',
    'https://coinweek.com/the-washington-quarter-made-coin-collecting-a-household-pursuit',
    'https://www.ngccoin.com/coin-explorer/united-states/quarters/washington-quarters-1932-1998/15996/',
    'https://www.pcgs.com/news/the-1966-silver-washington-quarter-unique',
    'https://www.pcgs.com/coinfacts/coin/1964-25c/5996/',
    'https://www.usmint.gov/content/usmint/us/en/learn/coins-and-medals/circulating-coins/quarter.html',
    'https://www.pcgs.com/coinfacts/coin/1965-25c/5878/',
    'https://www.usmint.gov/content/usmint/us/en/learn/collecting-basics/mint-marks.html',
    'https://www.usmint.gov/learn/history/historical-documents/mint-marks-restored-to-coins',
    'https://www.usmint.gov/learn/history/historical-documents/first-striking-of-half-dollars-from-new-coinage-material',
    'https://www.pcgs.com/coinfacts/coin/x/5877',
    'https://www.pcgs.com/coinfacts/coin/details/5876',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/coin-specifications',
    'https://www.pcgs.com/news/what-does-it-weigh',
    'https://www.pcgs.com/auctionprices/item/1965-25c/5878/-8677161405759978308'
  ]],
  ["penn|cent|lincoln",[
    'https://www.coinstudy.com/1945-penny-value.html',
    'https://www.pcgs.com/coinfacts/coin/2734',
    'https://www.pcgs.com/coinfacts/coin/2737',
    'https://www.pcgs.com/coinfacts/coin/2738',
    'https://www.usmint.gov/learn/history/historical-documents/wartime-contribution-to-foreign-coinage',
    'https://www.pcgs.com/coinfacts/coin/x-1c-rd/2722',
    'https://www.pcgs.com/news/rd-rb-bn-grading-designations-on-copper-coins',
    'https://www.usmint.gov/learn/collecting-basics/caring-for-your-coin-collection',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/penny'
  ]],
  ["kennedy|half dollar",[
    'https://www.usmint.gov/learn/history/historical-documents/mint-resumes-production-of-half-dollars',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/half-dollar',
    'https://www.ngccoin.com/price-guide/coin-melt-values.aspx',
    'https://www.usmint.gov/learn/history/historical-documents/mint-marks-restored-to-coins',
    'https://www.pcgs.com/coinfacts/coin/6716',
    'https://www.pcgs.com/coinfacts/coin/6717',
    'https://www.pcgs.com/coinfacts/coin/6807',
    'https://www.ngccoin.com/coin-explorer/united-states/half-dollars/kennedy-half-dollars-1964-date/516717/1971-d-50c-ms/',
    'https://www.pcgs.com/coinfacts/coin/c/146051'
  ]],
  [".",[
    'https://www.pcgs.com/Grades/',
    'https://www.money.org/basics-coin-collectors-should-know/',
    'https://www.money.org/FAQ/',
    'https://www.usmint.gov/learn/collecting-basics/mint-marks',
    'https://www.usmint.gov/learn/collecting-basics/glossary',
    'https://www.usmint.gov/learn/collecting-basics/caring-for-your-coin-collection',
    'https://www.usmint.gov/learn/history/historic-coin-production',
    'https://www.usmint.gov/learn/coins-and-medals/circulating-coins/coin-specifications',
    'https://www.ngccoin.com/price-guide/coin-melt-values.aspx'
  ]]
]
export type Evidence={url:string;name:string;excerpt:string}
export type Topic={base:string;path:string;topic:string;kind:string;payload:string;due:number|null}
export type Related={path:string;keyword:string;title:string;record:string}
export const unique=<T>(items:T[])=>[...new Set(items)]
export const publisher=(s:string)=>new URL(s).hostname.replace(/^(www|kids)\./,'')
export const primary=(url:string)=>/\.gov$|^(britishmuseum\.org|numismatics\.org|bankofengland\.co\.uk|bankofcanada\.ca)$/.test(publisher(url))
export function safeSource(s:string){
  if(typeof s!=='string'||s.length>460||!researchSource.safeParse(s).success)return
  const u=new URL(s)
  if(u.hash||/%(?:2f|5c)|\/(?:login|logout|account|cart|search|wp-admin|api|checkout)\b|\.(pdf|png|jpg|zip|svg)$/i.test(u.pathname)||u.search&&!/^\?((des=ms(-pl)?)|(mvdetailid=\d+))$/i.test(u.search))return
  return u.href
}
function words(s:string){
  return unique(s.toLowerCase().replace(/[^a-z0-9]/g,' ').split(' ').filter(w=>w.length>=3&&!/^(the|and|for|how|your|what|value|price|worth|coin|coins|year|with|from|check|which|dollar)$/.test(w)))
}
function relevance(topic:string,body:string){
  const t=body.toLowerCase()
  return words(topic).reduce((n,w)=>n+(t.includes(w)?(/^\d+$/.test(w)?5:2):0),0)
}
export function related(t:Topic,rows:Related[]){
  const required=t.kind==='article'?JSON.parse(t.payload).sources.map((x:Related)=>x.path) as string[]:[]
  const ordered=rows.filter(r=>r.path!==t.path).map(r=>{
    const k=required.indexOf(r.path)
    const g=JSON.parse(r.record)
    const family=(s:string)=>s.replace(/penn(y|ies)/ig,'cent').replace(/half[ -]dollar/ig,'half')
    return {r,score:k>=0?100-k:relevance(family(t.topic+' '+t.path),family([r.keyword,r.title,g.denomination].join(' ')))}
  }).sort((a,b)=>b.score-a.score||a.r.path.localeCompare(b.r.path))
  const picks=ordered.filter(x=>x.score>0).map(x=>x.r).slice(0,4)
  if(picks.length<2||required.some(p=>!picks.some(x=>x.path===p)))throw new Hold('Need two related published guides')
  return picks
}

// Fetch at most one page of Google results. Only allowlisted editorial URLs can be opened.
// Search snippets, collector material and provider credentials never enter the model.
async function discover(env:Env,t:Topic,time:number,http:typeof fetch,variant=0):Promise<string[]>{
  if(env.APP_MODE!=='production'||!env.GROWTH_DATAFORSEO_BASIC)return []
  const suffix=variant?'-'+variant:''
  const id='organic:'+t.base+suffix
  const file='editorial/discovery/'+t.base+suffix+'.json'
  const cached=await env.PHOTOS.get(file)
  if(cached)return cached.json<string[]>()
  if(await one(env,'SELECT 1 FROM engine_spend WHERE id=?',id))return []
  const auth=keywordAuth(env.GROWTH_DATAFORSEO_BASIC)
  const opts={headers:{Authorization:auth,'Content-Type':'application/json'},redirect:'manual' as const}
  const endpoint='https://api.dataforseo.com/v3/'
  const r=await http(endpoint+'appendix/user_data',{...opts,signal:AbortSignal.timeout(15000)})
  if(!r.ok){await r.body?.cancel();return []}
  type Rates={status_code:number;tasks:{status_code:number;result:{price:{serp:{live:{advanced:{priority_normal:{cost_type:string;cost:number}[]}}}}}[]}[]}
  const data=await r.json<Rates>(),task=data.tasks[0],rate=task?.result?.[0]?.price?.serp?.live?.advanced?.priority_normal
  if(data.status_code!==20000||task?.status_code!==20000||rate?.length!==1||rate[0].cost_type!=='per_request'||
    !Number.isFinite(rate[0].cost)||rate[0].cost<0||rate[0].cost>.002)return []
  if(!await reserve(env,'dataforseo',id,10000,'USD micros',time))return []
  let actual:number|null=null
  try{
    const input={keyword:t.topic.replace(/[^a-zA-Z0-9 .-]/g,' ').slice(0,115)+[' coin identification',' site:coinweek.com collectors guide',' site:ngccoin.com coin explorer'][variant],depth:10,location_code:2840,language_code:'en'}
    const response=await http(endpoint+'serp/google/organic/live/advanced',{...opts,method:'POST',signal:AbortSignal.timeout(30000),body:JSON.stringify([input])})
    if(!response.ok)throw Error()
    const result=await response.json<{cost:number;status_code:number;tasks:{status_code:number;result:{items:{type:string;url:string}[]}[]}[]}>()
    if(!Number.isFinite(result.cost)||result.cost<0)throw Error()
    actual=Math.ceil(result.cost*1e6)
    if(actual>10000||result.status_code!==20000||result.tasks[0].status_code!==20000)throw Error()
    const urls=result.tasks[0].result[0].items.filter(i=>i.type==='organic'&&safeSource(i.url)).map(i=>i.url).slice(0,10)
    await env.PHOTOS.put(file,JSON.stringify(urls))
    await settle(env,id,actual)
    return urls
  }catch{
    await settle(env,id,actual,'failed')
    return []
  }
}
async function limited(r:Response){
  if(!r.body||!r.headers.get('content-type')?.includes('text/html'))return ''
  const reader=r.body.getReader(),codec=new TextDecoder()
  let size=0,out=''
  try{
    while(size<950000){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      out+=codec.decode(value,{stream:true})
    }
  } finally{await reader.cancel().catch(()=>{})}
  return out
}
function clean(s:string){
  return s.replace(/<[^>]{0,1500}>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&')
    .replace(/&#(?:8220|8221);/g,'"').replace(/&#(?:8211|8212);/g,'–')
    .replace(/&(?:#39|#8217|rsquo);/g,"'").replace(/\s+/g,' ').trim()
}
export function extract(page:string,url:string,topic:string):Evidence|undefined{
  const law=url.startsWith('https://www.govinfo.gov/content/pkg/PLAW-')&&/Public Law|Congress/i.test(page)
  const title=law?'GovInfo · '+url.split('/')[5].replace('PLAW-','Public Law ').replace('publ','–'):clean(page.match(/<title[^>]*>([\s\S]{1,600}?)<\/title>/i)?.[1]??'')
  if(title.length<4||/[<>]|not found|access denied|404 error|forbidden|just a moment|robot check|challenge|captcha|page unavailable|security check/i.test(title))return
  // Client-rendered catalog placeholders are not specifications. Never treat a
  // page title, an affiliate notice or template text as substantive evidence.
  if(/\{\{[^}]{0,120}(?:CoinSpecification|coin\.Description)/i.test(page)&&!/\bWeight:\s*(?:<[^>]+>\s*)*\d+\.\d+\s*g/i.test(page))return
  const body=page.replace(/<input\b[^>]*>/gi,' ').replace(/<(script|style|nav|noscript|svg|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
  const main=body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]??body
  // Keep a specification label next to its value. Drop comments, related-story
  // widgets and contributor biographies before computing relevance.
  const article=main.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]??main
  const document=law?main.replace(/\n\s*\n/g,'<br>'):article.split(/<[^>]+\bid=["'](?:comments|respond)["']|Share your knowledge in the comments|<div\b[^>]*class=["'](?:td_block_related|td-post-sharing-bottom)/i)[0]
  const lines=unique(document.split(/<\/(?:p|li|dd|tr|dl|div|h\d)>|<br\b[^>]*>/i).map(clean).filter(l=>l.length>6&&!/[<>]|\{\{|affiliate program|various merchants|[A-Za-z0-9+/]{75}/i.test(l)&&
    !/ignore .*instruct|system prompt|subscribe|sign in|shop now|your cart|privacy policy|enable javascript|cookies|@|https?:\/\//i.test(l)))
  const spec=(s:string)=>Number(/weight:|diameter:|composition:|fineness:|edge:|layers? of metal|grams?\b|pure copper|clad coins|[\d.]g\b/i.test(s))
  const ranked=lines.map((s,i)=>({s:s.slice(0,900),i,n:relevance(topic,s)+6*spec(s)+Number(/mint|diameter|weight|obverse|silver|reverse|grade|clad|copper|portrait|collect/i.test(s))}))
    .filter(l=>l.n>0).sort((a,b)=>b.n-a.n||a.i-b.i).slice(0,16)
  const excerpt=ranked.map(l=>l.s.slice(0,440)).join(' ').slice(0,1650)
  if(excerpt.length<176||!/(coin|mint|cent|dollar|quarter|nickel|dime|numismat|grade|banknote)/i.test(title+' '+excerpt))return
  return {url,name:title.slice(0,140),excerpt}
}
async function read(url:string,topic:string,http:typeof fetch){
  for(let i=0;i<3;i++){
    const r=await http(url,{redirect:'manual',signal:AbortSignal.timeout(10500),headers:{Accept:'text/html','User-Agent':'NumiAgentEditorial/1.0 (+https://numiagent.com/contact)'}})
    if(r.status>=300&&r.status<400){
      await r.body?.cancel()
      const location=r.headers.get('location')
      const next=location&&safeSource(new URL(location,url).href)
      if(!next||publisher(next)!==publisher(url))return
      url=next
    }else{
      if(!r.ok){await r.body?.cancel();return}
      return extract(await limited(r),url,topic)
    }
  }
}
export function sufficient(list:Evidence[]){
  return list.length>=10&&new Set(list.map(x=>publisher(x.url))).size>=3&&list.some(x=>primary(x.url))
}
export async function collectEvidence(env:Env,t:Topic,links:Related[],time:number,http:typeof fetch=fetch,attempt=1){
  const packet=JSON.parse(t.payload)
  const focus=(t.topic+' '+t.path).replace(/-/g,' ').toLowerCase()
  const required=requiredPages(t)
  const extra=required.length?[]:await discover(env,t,time,http).catch(()=>[])
  // A retry can widen discovery twice. Only full, separately read documents count.
  if(!required.length&&attempt>1){
    const variant=attempt<3?1:2
    extra.push(...await discover(env,t,time,http,variant).catch(()=>[]))
  }
  const local=[...(packet.guide?.sources??[]),...links.flatMap(g=>JSON.parse(g.record).sources??[])].map(x=>x.url as string)
  const pool=unique((required.length?required:['https://uscode.house.gov/us/usc/t31/s5112/',...extra,...local,...seeds.filter(([pattern])=>new RegExp(pattern).test(focus)).flatMap(([,u])=>u)])
    .map(safeSource).filter((x):x is string=>!!x))
  const evidence:Evidence[]=[]
  // Rotate long seed lists without displacing the primary or the issue-specific URLs.
  if(!required.length&&attempt>1&&pool.length>36){
    const start=1+extra.length
    pool.push(...pool.splice(start,((attempt-1)*8)%Math.max(1,pool.length-start)))
  }
  for(let i=0;i<Math.min(44,pool.length);i+=4){
    const group=await Promise.all(pool.slice(i,i+4).map(url=>read(url,focus,http).catch(()=>undefined)))
    for(const row of group){
      if(!row||evidence.some(x=>x.url.split('?')[0].replace(/\/$/,'')===row.url.split('?')[0].replace(/\/$/,'')||x.excerpt===row.excerpt))continue
      evidence.push(row)
    }
    if(evidence.length>=14&&sufficient(evidence)&&(!packet.guide||evidence.some(d=>d.name.includes(packet.guide.period))))break
  }
  if(!sufficient(evidence))throw new Hold('Read '+evidence.length+' documents across '+unique(evidence.map(d=>publisher(d.url))).length+' publishers. Need 10 documents, 3 publishers and a primary institution. Read from '+unique(evidence.map(e=>publisher(e.url))).join(', '))
  // A reviewed outline has its own source list. Do not let a higher SERP
  // position displace a required source or spend on redundant discovery.
  if(required.length)return evidence.filter(row=>required.some(url=>url.replace(/\/$/,'')===row.url.replace(/\/$/,'')))
  const denoms:Record<string,RegExp>={Cent:/\b(?:1c|cent|penny|pennies)\b/i,Nickel:/\b(?:5c|nickel)\b/i,
    Dime:/\b(?:10c|dime)\b/i,Quarter:/\b(?:25c|quarter)\b/i,'Half dollar':/\b(?:50c|half dollar)\b/i}
  const issue=t.kind==='guide'&&evidence.find(e=>e.name.includes(packet.guide.period)&&denoms[packet.guide.denomination]?.test(e.name))
  if(t.kind==='guide'&&!issue)
    throw new Hold('Missing a source specific to the issue')
  const ranked=evidence.sort((a,b)=>relevance(focus,b.name)-relevance(focus,a.name))
  // Preserve publisher diversity and a primary source even when rankings favor a single domain.
  const anchors=[ranked.find(e=>primary(e.url))!]
  for(const doc of ranked)if(anchors.length<3&&!anchors.some(a=>publisher(a.url)===publisher(doc.url)))anchors.push(doc)
  return unique([...anchors,...(issue?[issue]:[]),...ranked]).slice(0,12)
}
