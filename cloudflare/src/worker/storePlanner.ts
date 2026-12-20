// Only map recognized collector intents into metadata. Provider text is never
// copied wholesale into listing copy, even for a very popular query.
const glossary:Record<string,string[]>={
  collection:['collection','colección','coleção'],collector:['collector','coleccionista','colecionador'],
  collecting:['collecting','coleccionismo','colecionismo'],catalog:['catalog','catálogo','catálogo'],
  inventory:['inventory','inventario','inventário'],identifier:['identifier','identificador','identificador'],
  identification:['identification','identificación','identificação'],euro:['euro','euro','euro'],
  ancient:['ancient','antiguas','antigas'],roman:['roman','romanas','romanas'],
  world:['world','mundo','mundo'],sets:['sets','series','séries'],checklist:['checklist','lista','lista'],
  offline:['offline','sin conexión','offline'],private:['private','privada','privada'],
  numismatics:['numismatics','numismática','numismática'],penny:['penny','centavo','centavo'],
  quarter:['quarter','dólar','dólar'],scan:['scan','escanear','digitalizar'],
  'paper money':['paper money','papel moneda','papel moeda'],banknote:['banknote','billete','cédula']
}
const concepts:Record<string,[string,string]>={
  Scan:['Identify a coin from either side','First image test with a real possible match versus the camera screen'],
  Collection:['Find a piece in your private collection','Show a search result versus a full collection grid'],
  Banknotes:['Record both sides of a banknote','Show the paired record versus the capture step'],
  World:['Compare a worn inscription','Show a close-up versus the full comparison record'],
  Sets:['See which coins are missing','Show a checklist gap versus the completed set']
}
export type Term={keyword:string;page:string;rank:number|null;gain:number|null;volume:number|null;competitor:number|null}
export type Performance={intent:string;views:number|null;downloads:number|null;impressions:number|null}
export function planStore(rows:Term[],data:Performance[]){
  const candidates=rows.filter(r=>Object.hasOwn(concepts,r.page)&&
    r.keyword.split(' ').every(w=>/^(us|old|euro|world|ancient|roman|greek|foreign|canadian|canada|private|offline|coins?|banknotes?|bank|note|paper|money|dollar|bill|collector|collecting|collection|catalog|inventory|identifier|identification|penny|quarter|sets|checklist|scanner|scan|scanning|id|app|numismatics|album|book|by|picture|identify|of)$/.test(w))&&
    /\b(?:coin|coins|banknotes?|bank note|paper money|numismatics|penny|quarter|dollar bill)\b/.test(r.keyword))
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
  const phrases=[...new Set(scored.flatMap(r=>Object.keys(glossary).filter(k=>(' '+r.keyword+' ').includes(' '+k+' '))).concat(['offline','private','numismatics','ancient','roman','inventory','checklist','world','paper money']))]
  const editions=[['en-US','NumiAgent: Coin Scanner','Private Coins & Banknotes',0],['es-ES','NumiAgent: Escáner de monedas','Monedas y billetes',1],
    ['es-MX','NumiAgent: Escáner de monedas','Monedas y billetes',1],['pt-BR','NumiAgent: Leitor de moedas','Moedas e cédulas',2]] as const
  const metadata=editions.map(([locale,name,subtitle,i])=>{
    const used=new Set((name+' '+subtitle).toLowerCase().split(/[^\p{L}]+/u).map(s=>s.replace(/s$/,'')))
    const tokens:string[]=[]
    for(const key of phrases){
      const word=glossary[key][i]
      if(word.split(' ').some(w=>used.has(w.replace(/s$/,'')))||new TextEncoder().encode([...tokens,word].join(',')).length>100)continue
      tokens.push(word);used.add(word.replace(/s$/,''))
    }
    return {locale,name,subtitle,keywords:tokens.join(','),basis:i?'Translation hypothesis':'US sample'}
  })
  const pages=Object.entries(concepts).map(([intent,[headline,experiment]])=>{
    const best=scored.filter(r=>r.page===intent)
    return {intent,headline,searches:best.slice(0,3).map(x=>x.keyword).join(', ')||'No sample',experiment,priority:best[0]?.priority??0}
  }).sort((a,b)=>b.priority-a.priority)
  return {metadata,pages,targets:scored.slice(0,50)}
}
