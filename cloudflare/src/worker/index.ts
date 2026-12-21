import {pollRegional} from './storeRegional'
import {languageOf,localized,original} from '../shared/locale'
import {translateNext} from './translatePages'
import { agentDiscovery } from './agentDiscovery'
import {receiveStore} from './storeSync'
import {publishWeb} from './autoPublish'
import {researchCycle} from './researchWriter'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { referenceKinds, searchReferences } from '../shared/references'
import { agentRequest, grants } from './agent'
import { auth, currentUser, deleteAccount, profile } from './auth'
import { contactRetentionDays, submitContact } from './contact'
import { collections, items, themes, valuations } from './collection'
import { all, fail, limit, now, router, run, sameOrigin, usageWindow } from './core'
import type { Env, Job } from './core'
import { authorizeDeveloper, developerKeys } from './developer'
import { imports, photos, processQueue, reconcileImports } from './ingest'
import { market, refreshWatchlists, watchlists } from './market'
import { publicPage } from './publicSite'
import { growthRoute } from './growthPages'
import { growthApi } from './growthApi'
import { engineApi, adminPage } from './growthCenter'
import { tick,pendingVolumes } from './growthEngine'
import { bulletin } from './weekly'
import { exchangeRates, ocre } from './officialData'
import { verifyPhotoRelease } from './photoRelease'
import { guestScans } from './guestScans'
import { guestSales } from './guestSales'
import { waitlist, waitlistRetentionDays } from './launchWaitlist'
import { generateCardFrame } from './cardFrame'
import { catalogEntryId, catalogQuery, getCatalogEntry, getCatalogRelease, searchCatalog } from './referenceCatalog'
export { PhotoWorkflow } from './ingest'

const api = router()
api.get('/health',c=>c.json({ok:true}))
api.get('/catalog',async c=>c.json(await getCatalogRelease(c.env)))
api.route('/auth',auth)
api.post('/contact',submitContact)
api.route('/launch-waitlist',waitlist)
api.post('/internal/photo-release',verifyPhotoRelease)
api.post('/internal/store-results',receiveStore)
api.route('/guest-scans',guestScans)
api.route('/growth',growthApi)
api.route('/engine',engineApi)
api.route('/weekly',bulletin)
api.route('/guest-sales',guestSales)
api.use('*',async(c,next)=>{
  const authorization = c.req.header('Authorization')
  if (authorization !== undefined) return authorizeDeveloper(c,authorization,next)
  const user = await currentUser(c)
  if (!user) return fail(401,'Sign in to continue')
  c.set('user',user)
  if (!['GET','HEAD'].includes(c.req.method)) {
    sameOrigin(c)
    await limit(c.env,'api_write',user.id,1600)
  }
  await next()
})
profile.route('/grants',grants)
profile.route('/developer-keys',developerKeys)
api.route('/me',profile)
api.route('/items',items)
api.post('/card-frame',generateCardFrame)
api.route('/collections',collections)
api.route('/imports',imports)
api.route('/photos',photos)
api.route('/themes',themes)
api.route('/valuations',valuations)
api.route('/market',market)
api.route('/watchlists',watchlists)
api.route('/exchange-rates',exchangeRates)
api.route('/references/ocre',ocre)
api.get('/catalog/search',async c=>{
  const query = catalogQuery.safeParse(c.req.query())
  if (!query.success) return fail(400,'Enter a catalog query and valid kind, limit, or page')
  return c.json(await searchCatalog(c.env,query.data))
})
api.get('/catalog/entries/:id',async c=>{
  const entry = catalogEntryId.safeParse(c.req.param())
  if (!entry.success) return fail(400,'Enter a valid catalog ID')
  return c.json(await getCatalogEntry(c.env,entry.data.id))
})
api.get('/references',c=>{
  const query = z.object({q:z.string().trim().min(2).max(180),kind:z.enum(referenceKinds).optional()}).safeParse(c.req.query())
  if (!query.success) return fail(400,'Enter a reference term and optional ruler, mint, denomination, or metal kind')
  return c.json(searchReferences(query.data.q,query.data.kind))
})
const app = router()
app.get('/admin/growth',adminPage)
app.route('/api/v1',api)
app.onError((error,c)=>{
  if (error instanceof HTTPException) return c.json({error:error.message},error.status)
  console.error('Worker application request failed',{kind:error.name})
  return c.json({error:'The request could not be completed'},500)
})

export default {
  async fetch(request,env,ctx) {
    const url = new URL(request.url)
    if (env.APP_ORIGIN==='https://numiagent.com' && url.origin==='http://numiagent.com') {
      url.protocol='https:'
      return Response.redirect(url.href,308)
    }
    if (url.origin!==env.APP_ORIGIN) return new Response('Unrecognized origin',{status:421})
    const isApi = url.pathname.startsWith('/api/')
    const isAgent = url.pathname==='/mcp' || url.pathname.startsWith('/oauth/') ||
      url.pathname==='/.well-known/oauth-authorization-server' || url.pathname.startsWith('/.well-known/oauth-protected-resource')
    const origin = request.headers.get('Origin')
    if (url.pathname==='/mcp' && origin && origin!==env.APP_ORIGIN) return new Response('Origin rejected',{status:403})
    let response: Response
    try {
      if (env.APP_MODE==='staging' && url.pathname==='/robots.txt') {
        response = new Response(request.method==='HEAD' ? null : 'User-agent: *\nDisallow: /\n',
          {headers:{'Content-Type':'text/plain; charset=utf-8'}})
      }
      else if (isApi || url.pathname==='/admin/growth') response = await app.fetch(request,env,ctx)
      else if (url.pathname.startsWith('/.well-known/') || url.pathname==='/auth.md' || url.pathname==='/llms.txt') {
        response=await agentDiscovery(request,url) ?? (isAgent ? await agentRequest(request,env,ctx) : await env.ASSETS.fetch(request))
      }
      else if (isAgent) response = await agentRequest(request,env,ctx)
      else {
        const lang=languageOf(url.pathname)
        const route=new URL(url)
        if(lang!=='en'){
          const path=original(url.pathname.replace(/\/+$/,'')||'/')
          if(!['GET','HEAD'].includes(request.method)||!/^\/[a-z0-9/-]*$/.test(path)||path.includes('//'))return new Response(null,{status:404})
          const canonical=localized(path,lang)
          if(canonical!==url.pathname)return Response.redirect(url.origin+canonical+url.search,308)
          route.pathname=path
        }
        if(lang!=='en'&&route.pathname==='/app'){
          const shell=await env.ASSETS.fetch(new URL('/app',env.APP_ORIGIN))
          response=new HTMLRewriter().on('html',{element(el){el.setAttribute('lang',lang)}}).transform(shell)
          response.headers.set('X-Robots-Tag','noindex, nofollow')
          response.headers.set('Cache-Control','no-store')
        }else response = await growthRoute(request,route,env,ctx,data=>publicPage(request,route,env,data,lang)) ??
          await publicPage(request,route,env,undefined,lang) ?? (lang==='en'?await env.ASSETS.fetch(request):new Response(null,{status:404}))
      }
      if (url.pathname==='/404' && response.ok) {
        response = new Response(response.body,{status:404,headers:response.headers})
      }
    } catch (error) {
      const status = error instanceof HTTPException ? error.status : 500
      response = Response.json({error:status===500 ? 'The request could not be completed':(error as Error).message},{status})
    }
    const headers = new Headers(response.headers)
    headers.set('X-Frame-Options','DENY')
    headers.set('X-Content-Type-Options','nosniff')
    headers.set('Referrer-Policy','no-referrer')
    if (env.APP_MODE==='staging') headers.set('X-Robots-Tag','noindex, nofollow')
    if (isApi || isAgent || url.pathname.startsWith('/admin/')) headers.set('Cache-Control','no-store')
    if (url.pathname.startsWith('/admin/')) headers.set('X-Robots-Tag','noindex, nofollow')
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
  },
  queue(batch,env) { return processQueue(env,batch) },
  async scheduled(event,env,ctx) {
    if(event.cron==='17 * * * *') ctx.waitUntil(maintenance(env))
    const time=Math.floor(event.scheduledTime/1000)
    if(event.cron==='*/15 * * * *'){
      ctx.waitUntil(publishWeb(env,time).then(()=>translateNext(env,time)))
      ctx.waitUntil(researchCycle(env,time))
      ctx.waitUntil(pollRegional(env,time))
      const scheduled=await env.DB.prepare("SELECT 1 FROM engine_jobs LIMIT 1").first()
      if(!scheduled)ctx.waitUntil(tick(env,time,false,true))
      else if(!await env.DB.prepare("SELECT 1 FROM engine_jobs WHERE kind='seo-coverage' LIMIT 1").first()||await pendingVolumes(env,time))ctx.waitUntil(tick(env,time))
    }else ctx.waitUntil(tick(env,time,event.cron==='31 6 * * MON'))
  }
} satisfies ExportedHandler<Env,Job>

async function maintenance(env:Env) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_links WHERE expires<?').bind(now()),
    env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now()),
    env.DB.prepare('DELETE FROM developer_keys WHERE expires<=?').bind(now()),
    env.DB.prepare('DELETE FROM guest_scans WHERE expires<=?').bind(now()),
    env.DB.prepare('DELETE FROM guest_sale_choices WHERE expires<=?').bind(now()),
    env.DB.prepare('DELETE FROM limits WHERE window<?').bind(now()-8*86400),
    env.DB.prepare("DELETE FROM growth_daily WHERE day < date('now','-180 days')"),
    env.DB.prepare("DELETE FROM growth_research WHERE week < date('now','-180 days')"),
    env.DB.prepare('DELETE FROM contact_messages WHERE created<?').bind(now()-contactRetentionDays*86400),
    env.DB.prepare('DELETE FROM launch_waitlist WHERE (confirmed_at IS NULL AND requested_at<=?) OR confirmed_at<=?')
      .bind(now()-86400,now()-waitlistRetentionDays*86400)
  ])
  for (const user of await all<{id:string}>(env,'SELECT id FROM users WHERE deleting=1 LIMIT 20')) {
    try { await deleteAccount(env,user.id) } catch { console.error('Account deletion will retry') }
  }
  const abandoned = await all<{id:string;user_id:string}>(env,"SELECT id,user_id FROM photos WHERE state='uploading' AND updated<? LIMIT 100",now()-86400)
  for (const p of abandoned) {
    const removed = await run(env,"DELETE FROM photos WHERE id=? AND state='uploading' AND updated<?",p.id,now()-86400)
    if (removed.meta.changes) await env.PHOTOS.delete(p.user_id+'/'+p.id)
  }
  await reconcileImports(env)
  await refreshWatchlists(env)
  await notifyBudget(env)
}

async function notifyBudget(env:Env) {
  if (!env.BUDGET_ALERT_EMAIL || !env.EMAIL || !env.EMAIL_FROM) return
  const usage = await all<{action:string;count:number}>(env,
    "SELECT action,count FROM limits WHERE subject='global' AND window=? AND action IN ('ai','market')",usageWindow())
  const caps = new Map([['ai',Number(env.AI_GLOBAL)],['market',Number(env.MARKET_GLOBAL ?? 300)]])
  const over = usage.filter(meter=>meter.count >= .8*(caps.get(meter.action) ?? Infinity))
  if (!over.length) return
  const claimed = await run(env,"INSERT INTO limits VALUES('budget_alert','global',?,1) ON CONFLICT DO NOTHING",usageWindow())
  if (!claimed.meta.changes) return
  try {
    await env.EMAIL.send({to:env.BUDGET_ALERT_EMAIL,from:env.EMAIL_FROM,subject:'NumiAgent daily usage',
      text:'Usage has reached 80% of a daily limit.\n'+over.map(meter=>meter.action+': '+meter.count+'/'+caps.get(meter.action)).join('\n')})
  } catch {
    await run(env,"DELETE FROM limits WHERE action='budget_alert' AND subject='global' AND window=?",usageWindow())
    console.warn('Budget alert will retry')
  }
}
