import { z } from 'zod'

const source = z.url({protocol:/^https$/}).refine(value=>{
  const u = new URL(value)
  return !u.username && !u.password && !u.port && u.pathname.length>1 &&
    ['www.usmint.gov','kids.usmint.gov','www.pcgs.com','www.moneyfactory.gov','www.bep.gov',
     'www.uscurrency.gov','www.britishmuseum.org','numismatics.org','www.bankofengland.co.uk','www.bankofcanada.ca'].includes(u.hostname)
},'Use a reviewed, specific reference URL')
const prose = (min:number,max=550)=>z.string().trim().min(min).max(max).refine(t=>
  !/[<>$€£]|\b(?:rare(?:st)?|valuable|scarce|sold for|worth|mintage|guaranteed|auction price|million dollars|mint error confirmed|placeholder|todo)\b/i.test(t),
  'Market, rarity and transaction claims require a separate evidence workflow')
export const guideSchema = z.object({
  category:z.enum(['us-coins','world-coins','ancient-coins','banknotes']),
  slug:z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title:prose(16,76), keyword:prose(3,80), issuer:prose(2,100), denomination:prose(2,90), period:prose(3,90),
  summary:prose(80,270),front:prose(85),back:prose(85),check:prose(85),
  sources:z.array(z.object({name:z.string().min(4).max(160),url:source}).strict()).min(2).max(8)
    .refine(a=>new Set(a.map(s=>s.url)).size===a.length),
  image:z.object({digest:z.string().regex(/^[a-f0-9]{64}$/),alt:prose(10,140),credit:prose(4,160),
    source:z.url({protocol:/^https$/}).regex(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/),
    license:z.enum(['Public domain (US)','CC0','CC BY 4.0'])}).strict().optional()
}).strict().refine(r=>new Set([r.front,r.back,r.check,r.summary]).size===4)
export type Guide=z.infer<typeof guideSchema>
export const guidePath=(g:Pick<Guide,'category'|'slug'>)=>'/reference/'+g.category+'/'+g.slug
export function validateEdition(value:unknown) {
  const guides=z.array(guideSchema).min(1).max(500).parse(value)
  for(const id of [guidePath,(g:Guide)=>g.keyword.toLowerCase(),(g:Guide)=>g.summary,(g:Guide)=>g.title]) {
    if(new Set(guides.map(id)).size!==guides.length) throw Error('Duplicate page, intent or text')
  }
  return guides
}
