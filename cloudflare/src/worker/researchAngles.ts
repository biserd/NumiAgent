import type {Evidence,Topic} from './researchSources'
export class Hold extends Error{}

// An angle is a question, not article copy. Each source cue must occur on a
// freshly retrieved page. No answers are supplied by the search provider.
const pages={
  statute:'https://uscode.house.gov/us/usc/t31/s5112/',
  issue:'https://coinweek.com/1965-washington-quarter-a-collectors-guide/',
  silver:'https://www.ngccoin.com/price-guide/series-detail.aspx?mvdetailid=7',
  clad:'https://coinweek.com/washington-quarter-clad-1965-1998-history-and-value/',
  sets:'https://coinweek.com/bullion-shark-collecting-classic-modern-and-silver-american-quarters/',
  bullion:'https://coinweek.com/coin-rarities-related-topics-condition-rarity-silver-washington-quarters/',
  freeze:'https://coinweek.com/the-date-freeze-with-mintages-for-1964-and-1965-dated-coins/',
  series:'https://coinweek.com/washington-quarter-silver-1932-1964-coinweek/',
  laminate:'https://coinweek.com/the-great-silver-coin-swindle/',
  proof:'https://coinweek.com/the-washington-quarter-made-coin-collecting-a-household-pursuit',
  museum:'https://www.money.org/money-museum/virtual-exhibits-hom-case28/',
}
type Cue=[keyof typeof pages,string]
type Part={key:string;question:string;cues:Cue[]}
const quarter:Record<string,Cue>={
  standard:['statute','weighs 5.67 grams'],
  layers:['statute','outer layers are an alloy of 75 percent copper and 25 percent nickel. The inner layer is copper'],
  contrast:['issue','5.67 grams instead of the silver standard of 6.25 grams'],
  issue:['issue','silver coins were dated 1964, while the clad coins were dated 1965'],
  weight:['silver','90% Silver Weight: 6.2500g'],
  melt:['silver','numismatic value may be higher than its melt value'],
  release:['clad','August 23, 1965, with the first coins entering circulation in November'],
  overlap:['clad','produce silver and clad coins simultaneously'],
  continued:['sets','continued striking the coin in early 1965'],
  content:['bullion','0.1808 Troy ounces of silver'],
  freeze:['freeze','coins were struck in 1965 bearing the 1964 date'],
  previous:['series','1932 to 1964 are struck in silver'],
  change:['series','copper-nickel sandwich metal'],
  core:['laminate','two copper-nickel outer layers clad upon a pure copper core'],
  collector:['proof','1992-S 90% Silver Proof Washington Quarter'],
  museum:['museum','silver quarters may be found in circulation']
}

function question(key:string,question:string,...cues:string[]):Part{
  return {key,question,cues:cues.map(k=>quarter[k])}
}
const transition=[
  question('date','Is an ordinary 1965 Washington quarter silver? Answer up front. Sort two loose coins by their dates. Leave the actual weighing instructions for later.','issue','standard','contrast','weight','layers'),
  question('edge','Why do clad faces look silvery? Explain the layers in plain language. Show how to look at the edge under neutral light. Separate a visible copper band from an inconclusive photograph.','layers','core','change'),
  question('scale','What should the scale show? Walk through a comparison using both nominal weights. Show how to weigh bare coins individually. No invented readings or numerical tolerances.','contrast','standard','weight'),
  question('timeline','Why might a quarter struck in 1965 still say 1964? Use the date freeze to solve a collector’s puzzle about the year on a family coin envelope.','freeze','continued','issue'),
  question('release','When did people actually receive the new quarters? Distinguish first production from first circulation and explain why people could find both kinds in their change.','release','overlap','previous'),
  question('silver','How much of the weight is silver? Distinguish gross mass in grams from fine silver content in troy ounces and metal value from collector value. Give no prices or conversions.','weight','content','melt','previous'),
  question('proof','When does the date shortcut fail? Contrast coins intended for everyday use with silver Proof coins for collectors. Give one documented later example. Do not generalize to all proofs.','collector','museum','change'),
  question('record','What would you write on the envelope? Give a worked inventory entry for a 1965 piece consistent with the normal specification, then a contrasting example of a conflicting reading left unresolved. No new measurements.','issue','contrast','core')
]

export function studyQuestions(t:Topic){
  const topic=t.topic.toLowerCase()
  if(t.kind!=='article')return
  const pair=topic.split(' vs ').map(s=>s.trim()).sort()
  if(pair.length===2&&pair[0]==='1965 quarter'&&pair[1]==='silver quarters')return transition
}

export function requiredPages(t:Topic){
  return studyQuestions(t)?Object.values(pages):[]
}

// The measurements belong to the retrieved records. The writer and a review
// suggestion must never be able to change them, even to plausible values.
export function readStandards(docs:Evidence[]){
  const value=(key:keyof typeof pages,pattern:RegExp)=>{
    const item=docs.find(d=>d.url.replace(/\/$/,'')===pages[key].replace(/\/$/,''))
    const result=item?.excerpt.match(pattern)?.slice(1)
    if(!result?.length)throw new Hold('Missing specification in '+key)
    return result
  }
  const [oldYear,newYear]=value('issue',/silver coins were dated (\d{4}), while the clad coins were dated (\d{4})/i)
  const [clad]=value('statute',/quarter dollar coin [^.]{0,60}[\d.]+ inch in diameter and weighs ([\d.]+) grams/i)
  const [fine,weight]=value('silver',/Composition:\s*(\d+)% Silver Weight:\s*([\d.]+)g/i)
  const [checkClad,checkSilver]=value('issue',/weighing ([\d.]+) grams instead of the silver standard of ([\d.]+) grams/i)
  if(![clad,weight,checkClad,checkSilver].every(n=>Number(n)>0&&Number(n)<100)||
    Number(checkClad)!==Number(clad)||Number(checkSilver)!==Number(weight)||Number(weight)<=Number(clad))
    throw new Hold('Weight sources disagree. Leave the measurements for review')
  const [copper,nickel]=value('statute',/outer layers are an alloy of (\d+) percent copper and (\d+) percent nickel/i)
  const [ounce]=value('bullion',/about ([\d.]+) Troy ounces of silver/i)
  const [production,circulation]=value('clad',/began on ([A-Z][a-z]+ \d+, \d{4}), with the first coins entering circulation in ([A-Z][a-z]+)/)
  const [special]=value('proof',/(\d{4}-S) 90% Silver Proof Washington Quarter/)
  return {oldYear,newYear,clad,silver:String(Number(weight)),fine,copper,nickel,ounce,production,circulation,special}
}

export function assignment(t:Topic,docs:Evidence[]){
  const study=studyQuestions(t)
  if(!study)return
  const parts=study.map(({key,question,cues})=>{
    const refs:number[]=[],evidence:string[]=[]
    for(const [path,fragment] of cues){
      const index=docs.findIndex(d=>d.url.replace(/\/$/,'')===pages[path].replace(/\/$/,'')&&
        d.excerpt.toLowerCase().includes(fragment.toLowerCase()))
      if(index<0)throw new Hold('Could not verify '+key+' against the current source text. Check '+path)
      refs.push(index+1)
      evidence.push(fragment)
    }
    return {key,question,refs:[...new Set(refs)],evidence}
  })
  const standards=readStandards(docs)
  return {
    standards,parts,
    table:{columns:['Ordinary issue','Standard weight','Construction'],rows:[
      [standards.oldYear+' Washington quarter',standards.silver+' g',standards.fine+'% silver'],
      [standards.newYear+' Washington quarter',standards.clad+' g','Copper core with copper-nickel faces']
    ]}
  }
}
