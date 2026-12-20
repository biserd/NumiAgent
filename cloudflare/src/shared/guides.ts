import { z } from 'zod'

export const researchSource = z.url({protocol:/^https$/}).refine(value=>{
  const u = new URL(value)
  return !u.username && !u.password && !u.port && u.pathname.length>1 &&
    (['www.usmint.gov','kids.usmint.gov','www.pcgs.com','www.moneyfactory.gov','www.bep.gov',
     'www.uscurrency.gov','www.britishmuseum.org','numismatics.org','www.bankofengland.co.uk','www.bankofcanada.ca','coinweek.com','www.money.org'].includes(u.hostname)
     ||u.hostname==='uscode.house.gov'&&u.pathname==='/us/usc/t31/s5112/'
     ||u.hostname==='www.govinfo.gov'&&/^\/content\/pkg\/PLAW-\d+publ\d+\/html\/PLAW-\d+publ\d+\.htm$/.test(u.pathname)
     ||u.hostname==='www.ngccoin.com'&&/^\/(?:price-guide|coin-explorer|coin-grading-guide|news\/article\/\d+)\//.test(u.pathname)
     ||u.hostname==='www.coinstudy.com'&&/^\/\d{4}-penny-value\.html$/.test(u.pathname))
},'Use a reviewed, specific reference URL')
const prose = (min:number,max=550)=>z.string().trim().min(min).max(max).refine(t=>
  !/[<>$€£]|\b(?:rare(?:st)?|valuable|scarce|sold for|worth|mintage|guaranteed|auction price|million dollars|mint error confirmed|placeholder|todo)\b/i.test(t),
  'Market, rarity and transaction claims require a separate evidence workflow')
// Market commentary lives only in separately sourced editorial sections.
// Short fields may be reused by the comparison and newsletter templates.
const plain=(max:number)=>z.string().trim().min(1).max(max).regex(/^[^<>\u0000-\u001F]+$/)
const triple=z.tuple([plain(95),plain(95),plain(95)])
export const researchPlate=z.object({
  format:z.enum(['jpg','png']),width:z.number().int().min(300).max(6000),height:z.number().int().min(200).max(6000),
  digest:z.string().regex(/^[a-f0-9]{64}$/),alt:prose(20,155),caption:plain(260).min(30),
  source:z.url().regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^?#]+$/),credit:plain(145).min(4),
  license:z.enum(['CC BY-SA 4.0','CC BY-SA 3.0','CC BY 4.0','Public domain (US)','CC0','Attribution'])
}).strict()
export type Plate=z.infer<typeof researchPlate>
const links=z.array(z.object({
  path:z.string().regex(/^\/reference\/(us-coins|world-coins|ancient-coins|banknotes)\/[a-z0-9-]+$/),
  label:plain(100).min(8),section:z.number().int().positive()
}).strict()).min(2).max(5)
const study=z.object({
  photo:researchPlate.optional(),links:links.optional(),
  checked:z.iso.date(),
  sections:z.array(z.object({
    heading:plain(105),
    refs:z.array(z.number().int().positive()).min(1).max(8),
    paragraphs:z.array(plain(750)).min(1).max(6),
    table:z.object({columns:triple,rows:z.array(triple).min(1).max(12)}).strict().optional()
  }).strict()).min(2).max(12)
}).strict()
const baseGuide = z.object({
  category:z.enum(['us-coins','world-coins','ancient-coins','banknotes']),
  slug:z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title:prose(16,76), keyword:prose(3,80), issuer:prose(2,100), denomination:prose(2,90), period:prose(3,90),
  summary:prose(80,270),front:prose(85),back:prose(85),check:prose(85),
  sources:z.array(z.object({name:z.string().min(4).max(160),url:researchSource}).strict()).min(2).max(16)
    .refine(a=>new Set(a.map(s=>s.url)).size===a.length),
  study:study.optional(),
  image:z.object({digest:z.string().regex(/^[a-f0-9]{64}$/),alt:prose(10,140),credit:prose(4,160),
    source:z.url({protocol:/^https$/}).regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/),
    license:z.enum(['Public domain (US)','CC0','CC BY 4.0'])}).strict().optional()
}).strict()
export const guideSchema=baseGuide.refine(r=>new Set([r.front,r.back,r.check,r.summary]).size===4)
  .refine(g=>{
    if(!g.study)return g.sources.length<=8
    const ids=new Set(g.study.sections.flatMap(s=>s.refs))
    return ids.size===g.sources.length&&g.sources.every((_,i)=>ids.has(i+1))&&
      g.study.sections.every(s=>new Set(s.refs).size===s.refs.length)&&
      new Set(g.study.sections.map(s=>s.heading)).size===g.study.sections.length
  },'Use unique section headings and valid source numbers for every reference')
export type Guide=z.infer<typeof guideSchema>
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
// Editorial evidence never comes from a search volume, a collector upload or a word count alone.
export const readingSchema=baseGuide.pick({title:true,summary:true,front:true,back:true,check:true,sources:true,study:true})
  .extend({study:study.extend({photo:researchPlate,links})}).strict().refine(r=>{
    const {sections,checked,links}=r.study
    if(sections.length<6||r.sources.length<10||!sections.some(s=>s.table&&s.table.rows.length>=2))return false
    if(new Set(links.map(l=>l.path)).size!==links.length||new Set(links.map(l=>l.section)).size<2||links.some(l=>l.section>sections.length))return false
    const urls=r.sources.map(s=>new URL(s.url))
    const domains=new Set(urls.map(u=>u.hostname.replace(/^(www|kids)\./,'')))
    if(domains.size<3||!urls.some(u=>/\.gov$/.test(u.hostname)||['www.britishmuseum.org','numismatics.org','www.bankofengland.co.uk','www.bankofcanada.ca'].includes(u.hostname)))return false
    const canonical=urls.map(u=>u.origin+u.pathname.toLowerCase().replace(/\/+$/,''))
    if(new Set(canonical).size!==urls.length||!checked)return false
    const refs=new Set(sections.flatMap(s=>s.refs))
    if(refs.size!==urls.length||[...refs].some(i=>!urls[i-1])||new Set(sections.map(s=>norm(s.heading))).size!==sections.length)return false
    const paragraphs=sections.flatMap(s=>s.paragraphs).concat([r.front,r.back,r.check]).map(norm)
    const words=paragraphs.join(' ').split(' ')
    if(words.length<700||new Set(words).size<175||new Set(paragraphs).size!==paragraphs.length)return false
    for(const part of sections){
      if(norm(part.paragraphs.join(' ')).split(' ').length<60||new Set(part.refs).size!==part.refs.length)return false
      const text=part.paragraphs.join(' ')+' '+(part.table?.rows.flat().join(' ')??'')
      if(/\b(?:todo|placeholder|guaranteed profit|buy now)\b/i.test(text))return false
      if(/[$£€¢]|\bsold for\b/.test(text)&&!part.refs.some(i=>/auctionprices|price-guide|coin-explorer|coinfacts|penny-value/.test(urls[i-1].pathname)))return false
      if(/\blot\s*#?\s*\d/i.test(text)&&(!part.refs.some(i=>urls[i-1].pathname.includes('/auctionprices/'))||!/(?:19|20)\d{2}/.test(text)))return false
    }
    return true
  },'Research requires six distinct sections, a table, 700 substantive words, ten citations, three publishers, a primary source, two contextual links and a credited image')
export type Reading=z.infer<typeof readingSchema>
export const asReading=({title,summary,front,back,check,sources,study}:Guide)=>({title,summary,front,back,check,sources,study})
export const guidePath=(g:Pick<Guide,'category'|'slug'>)=>'/reference/'+g.category+'/'+g.slug
export function validateEdition(value:unknown) {
  const guides=z.array(guideSchema).min(1).max(500).parse(value)
  for(const id of [guidePath,(g:Guide)=>g.keyword.toLowerCase(),(g:Guide)=>g.summary,(g:Guide)=>g.title]) {
    if(new Set(guides.map(id)).size!==guides.length) throw Error('Duplicate page, intent or text')
  }
  return guides
}
