export const daySeconds=86400
export const dayKey=(unix:number)=>new Date(unix*1000).toISOString().slice(0,10)
export const monday=(unix:number)=>dayKey(unix-((new Date(unix*1000).getUTCDay()+6)%7)*daySeconds)
export const baseline='Try a free scan'
export const variants=['Identify my coin','Compare both sides','Scan a coin for free']
export const protocol={
  metric:'First confirmed suggestion within 30 minutes per consenting guide tab',
  days:28, minimum:400, minimumGain:0.02, maxErrorIncrease:0.02, z:2.24,
  cost:'First-party D1 writes only', guard:'Scan errors per assigned tab',
  stop:'Fixed window plus 30 minutes. No early promotion. Restore default on harm.'
}
export interface Count {visits:number;confirms:number;errors:number}
export type Protocol=typeof protocol
export function interval(x:number,n:number,z:number) {
  if(!n)return [0,1]
  const p=x/n,v=z*z/n,center=(p+v/2)/(1+v),width=z*Math.sqrt((p*(1-p)+v/4)/n)/(1+v)
  return [center-width,center+width]
}
export function decide(a:Count,b:Count,p:Protocol=protocol) {
  for(const r of [a,b]){
    if(![r.visits,r.confirms,r.errors].every(x=>Number.isSafeInteger(x)&&x>=0)||r.confirms+r.errors>r.visits)
      throw Error('Invalid exposure counts')
  }
  if(Math.min(a.visits,b.visits)<p.minimum) return {verdict:'inconclusive',why:'Insufficient consenting visits',a,b}
  if(Math.abs(a.visits-b.visits)>3.3*Math.sqrt(a.visits+b.visits)) return {verdict:'invalid',why:'Assignment imbalance',a,b}
  const bounds=(key:'confirms'|'errors')=>{
    const x=interval(a[key],a.visits,p.z),y=interval(b[key],b.visits,p.z)
    return {gain:b[key]/b.visits-a[key]/a.visits,low:y[0]-x[1],high:y[1]-x[0]}
  }
  const primary=bounds('confirms'),guard=bounds('errors')
  const harm=guard.low>p.maxErrorIncrease||primary.high<0
  const win=primary.low>0&&primary.gain>=p.minimumGain&&guard.high<=p.maxErrorIncrease
  return {a,b,primary,guard,verdict:harm?'lost':win?'won':'inconclusive',
    why:harm?'Lower confirmations or higher error rate':win?'Gain cleared both thresholds':'Evidence or guardrail too uncertain'}
}
export function classify(q:string) {
  if(/billete|moneda|valoracion|valoración/.test(q)) return 'Spanish'
  if(/banknote|currency|paper money/.test(q))return 'Banknotes'
  if(/roman|greek|denarius|obol|ancient|byzant/.test(q))return 'Ancient'
  if(/value|worth|price|auction/.test(q))return 'Value'
  if(/collect|inventory|checklist|spreadsheet/.test(q))return 'Collection'
  if(/quarter|penn(y|ies)|cent|dime|nickel|dollar/.test(q))return 'US coins'
  return 'Identification'
}
export type Opportunity={demand:number;difficulty:number;position:number|null;gap:number;relevance:number;
  conversion:number;confidence:number;cost:number;wins:number;losses:number}
export function score(f:Opportunity) {
  const clamp=(x:number)=>Math.min(1,Math.max(0,x))
  const feasibility=f.position&&f.position>=4&&f.position<=20 ? .9 : Math.max(.1,1-clamp(f.difficulty/100))
  const history=(2+f.wins)/(4+f.wins+f.losses)
  const demand=clamp(Math.log10(1+Math.max(0,f.demand))/5)
  return Math.round(10000*demand*feasibility*clamp(f.relevance)*clamp(f.conversion)*
    clamp(f.gap)*history*clamp(f.confidence)/Math.max(1,f.cost))/100
}
export function normal(q:string) {return q.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()}
export function safeQuery(q:string) {
  return /^[\p{L}\d '?¿.-]{3,90}$/u.test(q)&&!/[0-9]{6}|\.\w{2,}|https?|password|@/i.test(q)
    && /coin|penn|dime|cent|numi|banknote|moneda|billete|moeda|cédula|cedula|quarter|nickel|roman|dollar|currency|obol|denarius|mint mark/i.test(q)
}
export function safePage(path:string){
  if(/^\/(?:es|pt-br)(?:\/|$)/.test(path)){
    path=path.replace(/^\/(?:es|pt-br)/,'')||'/'
    if(path==='/identificar')return true
  }
  return /^\/(?:$|(?:reference|scan|blog|tools|identify-coin-from-photo|coin-collection-app-iphone|banknote-inventory-app|features)(?:\/[a-z0-9-]+){0,3}$)/.test(path)
}
