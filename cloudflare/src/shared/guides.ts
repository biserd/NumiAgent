import { z } from 'zod'

const source = z.url({protocol:/^https$/}).refine(value=>{
  const u = new URL(value)
  return !u.username && !u.password && !u.port && u.pathname.length>1 &&
    (['www.usmint.gov','kids.usmint.gov','www.pcgs.com','www.moneyfactory.gov','www.bep.gov',
     'www.uscurrency.gov','www.britishmuseum.org','numismatics.org','www.bankofengland.co.uk','www.bankofcanada.ca'].includes(u.hostname)
     ||u.hostname==='www.ngccoin.com'&&/^\/(?:price-guide|coin-explorer)\//.test(u.pathname)
     ||u.hostname==='www.coinstudy.com'&&/^\/\d{4}-penny-value\.html$/.test(u.pathname))
},'Use a reviewed, specific reference URL')
const prose = (min:number,max=550)=>z.string().trim().min(min).max(max).refine(t=>
  !/[<>$€£]|\b(?:rare(?:st)?|valuable|scarce|sold for|worth|mintage|guaranteed|auction price|million dollars|mint error confirmed|placeholder|todo)\b/i.test(t),
  'Market, rarity and transaction claims require a separate evidence workflow')
// Market commentary lives only in separately sourced editorial sections.
// Short fields may be reused by the comparison and newsletter templates.
const plain=(max:number)=>z.string().trim().min(1).max(max).regex(/^[^<>\u0000-\u001F]+$/)
const triple=z.tuple([plain(95),plain(95),plain(95)])
const study=z.object({
  checked:z.iso.date(),
  sections:z.array(z.object({
    heading:plain(105),
    refs:z.array(z.number().int().positive()).min(1).max(8),
    paragraphs:z.array(plain(750)).min(1).max(6),
    table:z.object({columns:triple,rows:z.array(triple).min(1).max(12)}).strict().optional()
  }).strict()).min(2).max(12)
}).strict()
export const guideSchema = z.object({
  category:z.enum(['us-coins','world-coins','ancient-coins','banknotes']),
  slug:z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title:prose(16,76), keyword:prose(3,80), issuer:prose(2,100), denomination:prose(2,90), period:prose(3,90),
  summary:prose(80,270),front:prose(85),back:prose(85),check:prose(85),
  sources:z.array(z.object({name:z.string().min(4).max(160),url:source}).strict()).min(2).max(16)
    .refine(a=>new Set(a.map(s=>s.url)).size===a.length),
  study:study.optional(),
  image:z.object({digest:z.string().regex(/^[a-f0-9]{64}$/),alt:prose(10,140),credit:prose(4,160),
    source:z.url({protocol:/^https$/}).regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/),
    license:z.enum(['Public domain (US)','CC0','CC BY 4.0'])}).strict().optional()
}).strict().refine(r=>new Set([r.front,r.back,r.check,r.summary]).size===4)
  .refine(g=>{
    if(!g.study)return g.sources.length<=8
    const ids=new Set(g.study.sections.flatMap(s=>s.refs))
    return ids.size===g.sources.length&&g.sources.every((_,i)=>ids.has(i+1))&&
      g.study.sections.every(s=>new Set(s.refs).size===s.refs.length)&&
      new Set(g.study.sections.map(s=>s.heading)).size===g.study.sections.length
  },'Use unique section headings and valid source numbers for every reference')
export type Guide=z.infer<typeof guideSchema>
export const guidePath=(g:Pick<Guide,'category'|'slug'>)=>'/reference/'+g.category+'/'+g.slug
export function validateEdition(value:unknown) {
  const guides=z.array(guideSchema).min(1).max(500).parse(value)
  for(const id of [guidePath,(g:Guide)=>g.keyword.toLowerCase(),(g:Guide)=>g.summary,(g:Guide)=>g.title]) {
    if(new Set(guides.map(id)).size!==guides.length) throw Error('Duplicate page, intent or text')
  }
  return guides
}
