import {all,one,run,fail,digest,type Env} from './core'
import {audit,controls} from './learning'
import {candidate,guideCoverage} from './coinResearch'
import {dayKey,daySeconds,monday,normal} from '../shared/learning'
import {verified} from './research'
import {asReading,guidePath,guideSchema,type Guide} from '../shared/guides'
import {blogPosts} from '../web/blogPosts'
import {published} from './publishing'
import type {Revision,Comparison} from '../shared/growth'

type Page={path:string;edition:string;title:string;description:string;anchor:string;source:string;refs:{name:string;url:string}[]}
type Check={path:string;edition:string;milestone:number;detail:string;evidence:string}
type Term={query:string;volume:number;path:string;refreshed:string}
type Copy={title:string;description:string}
type Draft={
  guide?:Guide;family?:string;period?:number[];volume?:number;asOf?:string
  revision?:Revision;before?:Copy;source?:string;refs?:Page['refs'];check?:Check
}
type Edition={id:string;path:string;kind:'refresh'|'guide';topic:string;parent:string;payload:string;state:string;published:number}
const identify=(s:Pick<Edition,'kind'|'path'|'topic'|'parent'|'payload'>)=>digest(JSON.stringify([s.kind,s.path,s.topic,s.parent,s.payload]))

async function basePage(env:Env,path:string):Promise<Page|undefined>{
  const post=blogPosts.find(p=>p.path===path)
  if(post)return {path,edition:post.article.updated??post.article.published,title:post.title,description:post.description,
    source:await digest(JSON.stringify(post)),anchor:post.sections[0].title,refs:[{name:'Current published guide',url:path}]}
  if(path.startsWith('/blog/compare-')){
    const [row]=await published(env,path)
    if(!row)return
    const c=JSON.parse(row.article) as Comparison
    const rec=await one<{fingerprint:string}>(env,"SELECT fingerprint FROM growth_calendar WHERE path=? AND state='published'",path)
    if(!rec)return
    return {path,edition:rec.fingerprint,title:row.title,description:row.description,source:await digest(row.article),
      anchor:c.keyword,refs:c.guides.flatMap(g=>g.sources)}
  }
  const row=await one<{record:string;edition:string}>(env,'SELECT record,edition FROM seo_guides WHERE path=?',path)
  if(row){
    const g=guideSchema.parse(JSON.parse(row.record))
    return {path,edition:row.edition,title:g.title,description:g.summary,source:await digest(row.record),
      anchor:g.keyword,refs:g.sources}
  }
}

export async function currentRevision(env:Env,path:string,page?:Page){
  const row=await one<Edition>(env,`SELECT * FROM seo_editions WHERE path=? AND kind='refresh' AND state='published' AND approval=id`,path)
  if(!row)return
  const data=JSON.parse(row.payload) as Draft
  const base=page??await basePage(env,path)
  if(!base||data.source!==base.source||!data.revision)return
  return {id:row.id,copy:{...data.revision,updated:dayKey(row.published)}}
}

const exercises:Record<string,[string,string]>={
  'best-numismatic-tools-and-iphone-apps':['Compare coin apps with the same piece','Choose a coin you have already identified. Use the same pair of photos in each tool. Compare the dates and mint marks returned and whether you can export a corrected record.'],
  'photograph-coins-and-banknotes':['Control glare before you scan','If the lettering disappears into a white patch, move the light to one side and photograph the same face again. Compare both images at the same magnification.'],
  'start-a-digital-coin-catalog':['Build the first row of your inventory','Choose one coin. Give both photos the same inventory number, then record only the date, country and denomination you can read. Leave the rest open for review.'],
  'compare-coin-auction-prices':['Check whether two sales belong together','Write down the mint mark, finish and grade from each lot. Exclude a lot if any of these differ. Check whether both prices include the buyer’s premium before comparing them.'],
  'build-a-roman-emperor-coin-checklist':['Test one portrait against the legend','Copy the visible letters around the portrait. Keep unreadable gaps in your transcription. Check the name against the reverse before marking an emperor as collected.'],
  'identify-roman-coins':['Read a worn Roman legend','Begin with three adjacent letters that you can see clearly. Turn the photo until they read left to right, then trace the next letters without filling in gaps from memory.'],
  'catalog-banknote-collection':['Record one note safely','Photograph the whole note, including the margins. Record the printed denomination and issuer separately from the series date. Keep the serial number out of any photo you share.']
}
function rewrite(base:Page,review:Check,prior?:Revision):Revision{
  const weakPhoto=review.detail.includes('Few confirmations')
  const lowScan=review.detail.includes('Few scan starts')
  const pairing=base.path.startsWith('/blog/compare-')
  const ref=base.path.startsWith('/reference/')
  const [heading,step]=exercises[base.path.split('/').at(-1)!]??(ref||pairing?
    ['Read both sides before choosing a match','Read the denomination and date first. Cover the portrait and use the reverse to make a second identification. If the two readings disagree, photograph the full rim and leave uncertain fields blank.']:
    ['Test one piece with the guide','Choose one coin or banknote and photograph both sides. Record the details you can verify before comparing a suggestion with your original photos.'])
  const subject=ref?base.title.split(/:| identification and /)[0]:pairing?base.title.split(' — ')[0]:base.title.split(' + ')[0]
  const alt=prior?.title===subject+' — photo checklist'
  const title=(alt?subject+' — what to check first':subject+' — photo checklist')
  const lead=weakPhoto?'Is the date hard to read? Fit the whole piece in the frame, move glare away from the legend and retake the softer side.':
    lowScan?'Have the piece in hand? Start with one photo of each side. Compare the suggested match here before saving it.':step
  const description=(ref||pairing?subject+'. ':'')+lead
  const intro=description.length<=164?description:description.slice(0,158).replace(/\s+\S*$/,'')+'…'
  return {title:title.length<=80?title:base.title,description:intro,heading,
    body:weakPhoto||lowScan?step:'Before you start, write down one detail you can already read and one you need to verify. '+(ref||pairing?'Use the two sides as separate checks.':'Use the steps in “'+base.anchor+'” to test your reading.'),
    action:weakPhoto?'Try a clearer photo':lowScan?'Identify my piece':'Check both sides',updated:''}
}

async function proposedRefresh(env:Env,check:Check){
  const base=await basePage(env,check.path)
  if(!base)return
  const prior=await currentRevision(env,check.path,base)
  if(check.edition!==(prior?.id??base.edition))return
  const before=prior?.copy??base
  const revision=rewrite(base,check,prior?.copy)
  if(prior&&before.title===revision.title&&before.description===revision.description)return
  return {source:base.source,refs:base.refs,check,before:{title:before.title,description:before.description},revision}
}
async function save(env:Env,time:number,kind:Edition['kind'],path:string,topic:string,parent:string,data:Draft){
  const payload=JSON.stringify(data)
  const id=await identify({kind,path,topic,parent,payload})
  const r=await run(env,`INSERT OR IGNORE INTO seo_briefs(id,path,kind,topic,parent,payload,created)
    VALUES(?,?,?,?,?,?,?)`,id,path,kind,topic,parent,payload,time)
  return Number(r.meta.changes)
}

async function coverage(env:Env){
  return guideCoverage(await all<{path:string;keyword:string}>(env,"SELECT path,json_extract(record,'$.keyword') keyword FROM seo_guides"))
}

export async function draftSEO(env:Env,time:number){
  const start=Date.parse(monday(time)+'T00:00:00Z')/1000
  const known=await coverage(env)
  // Recheck stored ideas when an editor publishes a guide under another name.
  // Preserve the original suggestion and keep automated holds distinct from editor decisions.
  const pending=await all<{path:string;id:string}>(env,"SELECT path,id FROM seo_editions WHERE kind='guide' AND state='draft'")
  for(const row of pending){
    const target=known.get(row.path)
    if(!target)continue
    await env.DB.batch([
      env.DB.prepare("UPDATE seo_editions SET state='superseded' WHERE id=? AND state='draft'").bind(row.id),
      audit(env,'duplicate guide held',row.path,{target,id:row.id})])
  }
  for(const b of await all<{id:string;path:string}>(env,"SELECT id,path FROM seo_briefs WHERE kind='guide' AND state='research'")){
    if(known.has(b.path))await run(env,"UPDATE seo_briefs SET state='covered' WHERE id=?",b.id)
  }
  const gaps=await all<{path:string}>(env,"SELECT DISTINCT path FROM seo_terms WHERE intent='gap'")
  for(const {path} of gaps){
    const target=known.get(path)
    if(!target)continue
    await env.DB.batch([
      env.DB.prepare("UPDATE engine_ideas SET target=? WHERE topic IN (SELECT query FROM seo_terms WHERE intent='gap' AND path=?)").bind(target,path),
      env.DB.prepare("UPDATE seo_terms SET intent='covered',reason='Use existing guide',path=? WHERE path=? AND intent='gap'").bind(target,path)])
  }
  const taken=await all<{path:string;family:string;created:number}>(env,
    "SELECT path,json_extract(payload,'$.family') family,created FROM seo_editions WHERE kind='guide' AND state!='superseded' UNION ALL SELECT path,json_extract(payload,'$.family'),created FROM seo_briefs WHERE kind='guide' AND state='research'")
  const families=new Set(taken.map(s=>s.family))
  const paths=new Set(taken.map(g=>g.path))
  const pool=await all<Term>(env,`SELECT query,volume,path,refreshed FROM seo_terms
    WHERE intent='gap' AND refreshed>=? ORDER BY volume DESC,query LIMIT 200`,dayKey(time-28*daySeconds))
  const weekly=taken.filter(p=>p.created>=start).length
  let added=0,updated=0
  for(const t of pool){
    if(weekly+added>=3)break
    const c=candidate(t.query)
    if(!c||c.path!==t.path||paths.has(c.path)||families.has(c.family)||known.has(c.path)||known.has(normal(c.guide.keyword)))continue
    added+=await save(env,time,'guide',c.path,t.query,'new',{guide:c.guide,family:c.family,period:c.period,volume:t.volume,asOf:t.refreshed})
    paths.add(c.path);families.add(c.family)
  }
  const reviews=await all<Check>(env,`SELECT path,edition,milestone,detail,evidence FROM growth_revisits r
    WHERE status='review' AND observed>=? AND NOT EXISTS(SELECT 1 FROM seo_briefs b WHERE b.path=r.path AND b.state='research')
      AND NOT EXISTS(SELECT 1 FROM seo_editions d WHERE d.path=r.path
      AND (d.state='draft' OR (d.kind='refresh' AND d.parent=r.edition AND json_extract(d.payload,'$.check.milestone')=r.milestone)))
    ORDER BY observed DESC,milestone DESC LIMIT 12`,dayKey(time-28*daySeconds))
  for(const check of reviews){
    const proposal=await proposedRefresh(env,check)
    if(proposal)updated+=await save(env,time,'refresh',check.path,proposal.before.title,check.edition,proposal)
    if(updated>=3)break
  }
  return added+' guide research briefs, '+updated+' revision briefs'
}

// A researched replacement may change the writing, never the source draft’s
// identity or evidence. No public API accepts custom article text.
async function matchesSource(env:Env,s:Edition,data:Draft,c:NonNullable<ReturnType<typeof candidate>>,time:number){
  if(!data.guide?.study||!await verified(env,s.path,asReading(data.guide),time))return false
  const parsed=guideSchema.safeParse(data.guide)
  if(!parsed.success)return false
  const base=await one<Edition>(env,`SELECT * FROM seo_briefs WHERE id=? AND path=? AND topic=?
    AND kind='guide' AND state='used'`,s.parent,s.path,s.topic)
  if(!base||await identify(base)!==base.id)return false
  const original=JSON.parse(base.payload) as Draft
  const g=parsed.data
  return guidePath(g)===s.path&&
    g.keyword===c.guide.keyword&&g.period===c.guide.period&&g.denomination===c.guide.denomination&&
    g.issuer===c.guide.issuer&&!g.image&&JSON.stringify({...data,guide:original.guide})===base.payload
}

export async function decideSEO(env:Env,id:string,action:'publish'|'reject'|'withdraw',time:number,actor:'admin'|'engine'='admin'){
  const s=await one<Edition>(env,'SELECT * FROM seo_editions WHERE id=?',id)
  if(!s||await identify(s)!==id)return fail(409,'Refresh and review the current version.')
  const data=JSON.parse(s.payload) as Draft
  const statements:D1PreparedStatement[]=[]
  if(action==='publish'){
    const gate=await controls(env)
    if(!gate||gate.paused||gate.mode!==3||s.state!=='draft')return fail(409,'Publication unavailable.')
    if(s.kind==='guide'){
      const c=candidate(s.topic),known=await coverage(env)
      if(!c||c.path!==s.path||!await matchesSource(env,s,data,c,time)||c.family!==data.family||
        known.has(s.path)||known.has(normal(c.guide.keyword)))
        return fail(409,'A source or the existing coverage has changed.')
    }else{
      const check=await one<Check>(env,`SELECT path,edition,milestone,detail,evidence FROM growth_revisits
        WHERE status='review' AND path=? AND edition=? AND milestone=?`,s.path,s.parent,data.check?.milestone??0)
      const source=check&&await proposedRefresh(env,check)
      if(!source||!await verified(env,s.path,data.revision?.research,time)||
         JSON.stringify({...source,revision:{...source.revision,research:data.revision?.research}})!==s.payload)return fail(409,'The source page or the performance evidence changed.')
      statements.push(env.DB.prepare(`UPDATE seo_editions SET state='superseded' WHERE id=? AND state='published'
        AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3) AND EXISTS(SELECT 1 FROM seo_editions WHERE id=? AND state='draft')`).bind(s.parent,id))
    }
    statements.push(env.DB.prepare(`UPDATE seo_editions SET state='published',approval=id,reviewed=?,published=?
      WHERE id=? AND state='draft' AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)`).bind(time,time,id))
  }else{
    const target=action==='withdraw'?'published':'draft'
    if(s.state!==target)return fail(409,'This edition has already changed.')
    statements.push(env.DB.prepare('UPDATE seo_editions SET state=?,reviewed=? WHERE id=? AND state=?')
      .bind(action==='withdraw'?'withdrawn':'rejected',time,id,target))
  }
  statements.push(audit(env,action==='publish'?'publish':'seo '+action,s.path,{id,kind:s.kind},actor))
  const results=await env.DB.batch(statements)
  if(!results[results.length-2].meta.changes)return fail(409,'This edition has already changed.')
  return {ok:true}
}
