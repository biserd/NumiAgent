import type { Guide,Reading } from './guides.ts'

export interface Comparison {
  research?:Reading
  title:string
  description:string
  keyword:string
  path:string
  question:string
  method:string
  sections:{label:string;left:string;right:string}[]
  guides:{title:string;keyword:string;path:string;sources:Guide['sources']}[]
}
export type Revision={title:string;description:string;heading:string;body:string;action:string;updated:string;research?:Reading}
export interface GrowthPage {
  revision?:Revision
  staticPost?:boolean
  posts?:{path:string;title:string;description:string;date:string}[]
  comparison?:Comparison
  hints?:{title:string;path:string;clue:string;check:string}[]
  campaign?:string
  weekly?:boolean
  title:string
  description:string
  language:'en'|'es'
  crumbs:{href:string;label:string}[]
  links:{path:string;title:string}[]
  guide?:Guide
  reviewed?:string
  alternate?:string
}
export const webEvents=['visit','organic_visit','scan_start','scan_result','scan_empty','scan_error',
  'scan_fast','scan_confirm','card_download','store_click','offer_view','offer_dismiss','checkout_start'] as const
export type WebEvent=typeof webEvents[number]
export const guestStages=['welcome','scan','match','fast_match'] as const
// These are daily totals from the stores. The browser cannot report a purchase or download.
export const storeMetrics=['search_clicks','search_impressions','downloads','trials','paid_starts','trial_to_paid',
  'renewals','cancellations','trial_cohort','cohort_converted'] as const
export interface Offer {
  benefit:string
  price:string
  interval:string
  trial:string|null
  eligible:boolean
  checkout:string
  manage:string
  active:boolean
}
export function offerTerms(offer:Offer|undefined,confirmed:boolean,language:'en'|'es') {
  if (!confirmed || !offer || offer.active || !offer.price.trim() || !offer.interval.trim() ||
    !offer.benefit.trim() || ![offer.checkout,offer.manage].every(path=>/^\/billing\/[a-z0-9-]+$/.test(path))) return
  const trial=offer.eligible && offer.trial?.trim()
  const rate=offer.price+' / '+offer.interval
  return language==='es'
    ? (trial?'Prueba gratuita de '+trial+', luego ':'Sin prueba gratuita. ')+rate+'. Renovación automática hasta que canceles.'
    : (trial?'Free for '+trial+', then ':'No free trial. ')+rate+'. Renews automatically until canceled.'
}
