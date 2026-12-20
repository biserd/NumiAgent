import {all,one,run,digest,fail,type Env} from './core'
import {guidePath,guideSchema,type Guide} from '../shared/guides'
import {daySeconds,dayKey,monday} from '../shared/learning'
import type {Comparison} from '../shared/growth'
import {verified} from './research'
import {audit,controls} from './learning'
import {connections,reserve,settle} from './growthSources'

type Kind='article'|'social'|'video'|'newsletter'
type Source={path:string;edition:string;record:string;score:number;g:Guide}
export type Slot={id:string;kind:Kind;week:string;due:number;subject:string;path:string|null;payload:string;fingerprint:string;approved:string|null;state:string}
export type Packet={title:string;article?:Comparison;body?:string;frames?:string[];sources:Comparison['guides'];interest:string;editions:string[]}
export const slots:[Kind,number,number][]=[
  ['article',0,14],['social',0,18],['video',1,17],['article',2,14],['social',2,18],
  ['video',3,17],['article',4,14],['social',4,18],['newsletter',6,15]
]
// These are editorial questions. Only reviewed guide text supplies numismatic claims.
const angles:[string,string,string,string][]=[
 ['1943-penny','1944-wheat-penny','Is that last digit a 3 or a 4?','Mask the first three digits in a copy of the photo. Trace just the final stroke, then uncover the date and compare both readings. Keep the metal field open until you can check the piece in hand.'],
 ['bicentennial-quarter','1977-quarter','Which quarter has the drummer?','Hide the date and identify the central figure from its outline. Turn the coin over, read the entire date aloud and see whether the two readings agree.'],
 ['wheat-pennies','1972-penny','Wheat ears or a building?','Start at the rim and trace the lines that run up either side of the denomination. Decide whether you see two separate stems or a row of parallel architectural details.'],
 ['1964-nickel','war-nickels','Where should you look around the dome?','Draw an imaginary line up the center of the building. Compare the area above the roof with the open field to the right. Record the location of any letter as carefully as the letter itself.'],
 ['buffalo-nickel','2005-buffalo-nickel','Two bison designs, one denomination','Start with the side opposite the bison. Write down the portrait and the date placement before trying to read a worn digit. Then check which way the animal faces.'],
 ['morgan-silver-dollar','peace-dollar','What does the eagle tell you?','Cover the portrait. Sketch the tips of the wings relative to the head, then look at the space under the bird. Check your sketch against the portrait before picking a series.'],
 ['1909-penny','indian-head-penny','Which portrait is on your cent?','Photograph the neckline and the edge of the headdress or hair. Use those shapes to make a first choice and the frame around ONE CENT to check it.'],
 ['1965-quarter','silver-quarters','Can the eagle settle the metal question?','Record the date and edge appearance in separate fields. If they point in different directions, keep both observations and verify the issue before entering a composition.'],
 ['mercury-dime','1964-dime','What stands between the branches?','Rotate the denomination until it reads horizontally. Trace the outline of the central object from base to tip. Check the headgear in the portrait as a second clue.'],
 ['ben-franklin-half-dollar','1964-kennedy-half-dollar','How do you check a worn half dollar?','Work from the largest shape on the back. If glare covers its outline, tilt the light and repeat the photograph before comparing the profiles.'],
 ['eisenhower-dollar','susan-b-anthony-dollar','Can you trust the lunar scene alone?','Take one photograph that includes a scale and another showing the full portrait. Compare the silhouette and the lettering before relying on the scene below the eagle.'],
 ['standing-liberty-quarter','1977-quarter','Is the eagle flying or perched?','Draw a line through both wing tips. Look at the position of the head relative to that line. Check whether the other side shows a full figure or only a portrait.'],
 ['bicentennial-half-dollar','bicentennial-quarter','Which denomination carries the date?','Read the value at the bottom before looking at the shared date. Trace the outline in the center and check whether it describes a building or a person.'],
 ['1982-penny','1972-penny','What can a close-up of the date resolve?','Crop each date with an equal amount of rim visible. Compare the shape and spacing of the numerals separately from any color differences.'],
 ['state-quarters','bicentennial-quarter','Which date belongs in your inventory?','Copy all visible dates in order, together with the words nearest to each. Mark which face each came from before choosing a year for the catalog.'],
 ['walking-liberty-half-dollar','ben-franklin-half-dollar','Which side shows the larger figure?','Look for the outline of a full figure or a profile, then compare the main shapes in the center of the back. Preserve the entire rim in the first photograph.'],
 ['sacagawea-dollar','susan-b-anthony-dollar','Which dollar portrait do you have?','Work from the outline of the portrait and the objects behind it. Compare the scene around the eagle before relying on the apparent color under indoor light.'],
 ['2009-pennies','wheat-pennies','How do you sort mixed Lincoln cents?','Lay the cents reverse up. Make separate groups for repeated border details and for scenes with a distinct central subject. Check dates only after the first sorting pass.']
]
const tidy=(s:string)=>s.replace(/^./,x=>x.toUpperCase())
async function sources(env:Env){
  const rows=await all<Source>(env,`SELECT path,record,edition,coalesce((SELECT max(score) FROM engine_ideas i
    WHERE i.target=growth_guides.path),0) score FROM growth_guides WHERE approved_on IS NOT NULL ORDER BY path`)
  return rows.flatMap(row=>{
    const parsed=guideSchema.safeParse(JSON.parse(row.record))
    return parsed.success&&guidePath(parsed.data)===row.path?[{...row,g:parsed.data}]:[]
  })
}
function reference(r:Source){return {path:r.path,title:r.g.title,keyword:r.g.keyword,sources:r.g.sources}}
function comparison(a:Source,b:Source,question:string,method:string):Packet{
  const keyword=a.g.keyword+' vs '+b.g.keyword
  const title=tidy(keyword)+' — how to tell them apart'
  const path='/blog/compare-'+a.g.slug+'-and-'+b.g.slug
  const description=question+' Compare the '+a.g.keyword+' and '+b.g.keyword+' using both sides. Check the visible clues before saving your identification.'
  const guides=[reference(a),reference(b)]
  const sections=[['back','Start on the reverse'],['front','Check the other side'],['check','Decide what to record']].map(([key,label])=>({
    label,left:a.g[key as 'front'|'back'|'check'],right:b.g[key as 'front'|'back'|'check']
  }))
  return {title,interest:'coins',editions:[a.edition,b.edition],sources:guides,
    article:{title,description,keyword,path,question,method,sections,guides}}
}
function companion(kind:Kind,r:Source):Packet{
  const g=r.g,link='https://numiagent.com'+r.path
  const base={title:g.title,interest:g.category==='banknotes'?'banknotes':'coins',editions:[r.edition],sources:[reference(r)]}
  if(kind==='video')return {...base,frames:[tidy(g.keyword)+' · What would you check first?',g.front,g.back,g.check,link]}
  if(kind==='social')return {...base,body:[g.title,g.back,'Which detail did you notice first?',link].join('\n\n')}
  return {...base,body:[g.title,g.summary,'Try this with the date covered',g.back,'Now turn it over',g.front,
    'Before you save the record',g.check,link,'Take the identification quiz at https://numiagent.com/tools/quiz'].join('\n\n')}
}
const hash=(s:Pick<Slot,'id'|'due'|'kind'|'payload'|'path'>)=>digest(JSON.stringify([s.id,s.due,s.kind,s.path,s.payload]))
function rankedPairs(rows:Source[]){
  const curated=angles.flatMap(([first,second,question,method])=>{
    const a=rows.find(r=>r.g.slug===first&&r.g.category==='us-coins')
    const b=rows.find(r=>r.g.slug===second&&r.g.category==='us-coins')
    return a&&b?[{packet:comparison(a,b,question,method),score:a.score+b.score,a,b}]:[]
  }).sort((a,b)=>b.score-a.score)
  // Prefer hand-written angles. Then compare relevant pairs in the same series of
  // denominations. Never turn an unverified query into a fact about either coin.
  const known=new Set(angles.map(([a,b])=>[a,b].sort().join('/')))
  const candidates=rows.filter(r=>r.g.category==='us-coins').sort((a,b)=>a.path.localeCompare(b.path))
  const additional:typeof curated=[]
  for(const [i,a] of candidates.entries()){
    for(const b of candidates.slice(i+1)){
      if(a.g.denomination!==b.g.denomination||a.g.issuer!==b.g.issuer||a.g.front===b.g.front||a.g.back===b.g.back)continue
      if(known.has([a.g.slug,b.g.slug].sort().join('/')))continue
      const first=a.g.keyword,second=b.g.keyword
      const question='Which details should you record for '+first+' and '+second+'?'
      const method='Cover the date in each photo. Write down one detail that fits the '+first+
        ' guide and one that fits the '+second+' guide. Uncover the dates and check the two readings. If both descriptions fit, keep the broader identification until you can verify the narrower one.'
      const packet=comparison(a,b,question,method)
      const title=tidy(first)+' vs '+second+' — a side-by-side photo checklist'
      packet.title=title;packet.article!.title=title
      packet.article!.description='Compare '+first+' and '+second+' with both sides in view. Use the photo checklist to record the design, read the date and check what remains uncertain.'
      additional.push({packet,score:a.score+b.score,a,b})
    }
  }
  return [...curated,...additional.sort((a,b)=>b.score-a.score)]
}
// Preserve each failed brief and its receipts. A reserve story inherits only
// the calendar slot, never source data or publication credentials.
export async function replaceStalled(env:Env,time:number){
  const stalled=await one<Slot>(env,`SELECT c.* FROM growth_calendar c JOIN engine_jobs j
    ON j.id='writer:'||c.fingerprint WHERE c.kind='article' AND c.state='review'
    AND j.state='held' AND j.attempts>=6 AND c.reviewed IS NULL AND c.approved IS NULL
    AND c.id NOT LIKE '%-reserve' AND c.due>? AND c.due<?
    AND NOT EXISTS (SELECT 1 FROM growth_calendar s WHERE s.id=c.id||'-reserve')
    ORDER BY c.due LIMIT 1`,time-7*daySeconds,time+7*daySeconds)
  if(!stalled)return
  const occupied=await all<{path:string;due:number}>(env,"SELECT path,due FROM growth_calendar WHERE kind='article'")
  const used=new Set(occupied.map(x=>x.path))
  const alternative=rankedPairs(await sources(env)).find(x=>!used.has(x.packet.article!.path))
  if(!alternative)return
  const id=stalled.id+'-reserve',due=stalled.due+60,article=alternative.packet.article!
  const path=article.path,payload=JSON.stringify(alternative.packet)
  const fingerprint=await hash({id,due,kind:'article',path,payload})
  await env.DB.batch([env.DB.prepare(`INSERT OR IGNORE INTO growth_calendar
    (id,week,due,kind,subject,path,payload,fingerprint,created,state,reason)
    SELECT ?,week,?,'article',?,?,?,?,?,'review','Research required' FROM growth_calendar
    WHERE id=? AND state='review' AND fingerprint=? AND EXISTS(SELECT 1 FROM engine_control WHERE mode=3 AND paused=0)`)
    .bind(id,due,article.keyword,path,payload,fingerprint,time,stalled.id,stalled.fingerprint),
    env.DB.prepare(`UPDATE growth_calendar SET state='blocked',reason='Research exhausted. Replacement scheduled'
      WHERE id=? AND state='review' AND EXISTS(SELECT 1 FROM growth_calendar WHERE id=?)`).bind(stalled.id,id)])
}
export async function planCalendar(env:Env,time:number){
  const rows=await sources(env)
  const pairs=rankedPairs(rows)
  const week=monday(time+7*daySeconds)
  const start=Date.parse(week+'T00:00:00Z')/1000
  const prior=await all<{id:string;subject:string;path:string;kind:Kind;week:string}>(env,
    "SELECT id,subject,path,kind,week FROM growth_calendar WHERE (kind=? AND state!='expired') OR week>=?",'article',dayKey(start-28*daySeconds))
  const occupied=new Set(prior.map(s=>s.id)),used=new Set(prior.filter(s=>s.kind==='article').map(s=>s.path))
  const sorted=rows.slice().sort((a,b)=>b.score-a.score)
  const taken=new Set<string>()
  const reserved=pairs.filter(p=>!used.has(p.packet.article!.path))
  const selections=new Map<number,typeof pairs[number]>()
  // Pick the three articles first so earlier social/video slots never take their source.
  for(const [kind,offset] of slots){
    if(kind!=='article'||occupied.has(week+'-'+kind+'-'+offset))continue
    const pair=reserved.find(p=>!taken.has(p.a.path)&&!taken.has(p.b.path))
    if(!pair)continue
    selections.set(offset,pair)
    taken.add(pair.a.path);taken.add(pair.b.path)
  }
  const inserts=[]
  for(const [kind,offset,hour] of slots){
    const id=week+'-'+kind+'-'+offset
    if(occupied.has(id))continue
    const due=start+offset*daySeconds+hour*3600
    let packet:Packet|undefined
    if(kind==='article'){
      const pair=selections.get(offset)
      if(!pair)continue
      packet=pair.packet
    }else{
      const source=sorted.find(s=>!taken.has(s.path)&&!prior.some(p=>p.kind===kind&&p.path===s.path))
      if(!source)continue
      packet=companion(kind,source);taken.add(source.path)
    }
    const payload=JSON.stringify(packet),path=packet.article?.path??packet.sources[0].path
    const fingerprint=await hash({id,kind,payload,due,path})
    inserts.push(env.DB.prepare(`INSERT OR IGNORE INTO growth_calendar
      (id,week,due,kind,subject,path,payload,fingerprint,created,state,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,week,due,kind,packet.article?.keyword??packet.sources[0].keyword,path,payload,fingerprint,time,kind==='article'?'review':'draft',kind==='article'?'Research required':null))
  }
  if(inserts.length)await env.DB.batch(inserts)
  const n=await one<{n:number}>(env,'SELECT count(*) n FROM growth_calendar WHERE week=?',week)
  return week+' · '+n?.n+'/9 calendar slots'+(n?.n===9?'':' · More distinct reviewed sources needed')
}

// Reconstruct the permitted packet on both approval and release. If an edition,
// citation, claim, copy or destination has changed, a prior approval cannot travel.
export async function validateSlot(env:Env,slot:Slot,time=slot.due){
  if(await hash(slot)!==slot.fingerprint)return false
  const sourcesNow=await sources(env)
  const first=sourcesNow.find(x=>x.path===slot.path)
  const rebuilt=slot.kind==='article'?rankedPairs(sourcesNow).find(x=>x.packet.article?.path===slot.path)?.packet:
    first?companion(slot.kind,first):null
  if(rebuilt?.article){
    const input=JSON.parse(slot.payload).article?.research
    if(!await verified(env,rebuilt.article.path,input,time,rebuilt.sources.map(s=>s.path)))return false
    rebuilt.article.research=input
  }
  return !!rebuilt&&JSON.stringify(rebuilt)===slot.payload
}
export async function decideSlot(env:Env,id:string,fingerprint:string,approve:boolean,time:number){
  const slot=await one<Slot>(env,'SELECT * FROM growth_calendar WHERE id=? AND fingerprint=?',id,fingerprint)
  if(!slot)return fail(409,'Refresh before reviewing this item.')
  if(approve&&(slot.state!=='draft'||slot.due<=time||!await validateSlot(env,slot,time)))return fail(409,'The edition or the scheduled time has changed.')
  if(!approve&&!['draft','approved','ready','published'].includes(slot.state))return fail(409,'This slot is closed.')
  const result=await env.DB.batch([env.DB.prepare(`UPDATE growth_calendar SET state=?,approved=?,reviewed=?
    WHERE id=? AND fingerprint=? AND state=?`).bind(approve?'approved':'withdrawn',approve?fingerprint:null,time,id,fingerprint,slot.state),
    audit(env,approve?'calendar approval':'calendar withdrawal',id,{fingerprint,kind:slot.kind,due:slot.due},'admin')])
  if(!result[0].meta.changes)return fail(409,'This slot has already changed.')
  return {ok:true}
}
async function postApproved(env:Env,slot:Slot,time:number){
  const url=new URL(env.GROWTH_SOCIAL_WEBHOOK!)
  if(url.protocol!=='https:'||url.username||url.password||!await reserve(env,'social',slot.id,1,'posts',time))return
  const claim=await run(env,`UPDATE growth_calendar SET state='sending' WHERE id=? AND state='ready'
    AND approved=fingerprint AND EXISTS(SELECT 1 FROM engine_control WHERE mode=3 AND paused=0)`,slot.id)
  if(!claim.meta.changes)return
  let ok=false
  try{
    const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json','Idempotency-Key':slot.id,Authorization:'Bearer '+env.GROWTH_SOCIAL_TOKEN},
      body:JSON.stringify({channel:'owned-facebook',text:JSON.parse(slot.payload).body})})
    ok=r.ok
  }finally{
    await settle(env,slot.id,null,ok?'done':'review')
    await run(env,'UPDATE growth_calendar SET state=? WHERE id=?',ok?'sent':'review',slot.id)
  }
}
export async function releaseCalendar(env:Env,time:number){
  const policy=await controls(env)
  if(!policy||policy.paused||policy.mode!==3)return 'Disabled'
  await run(env,`UPDATE growth_calendar SET state='expired',reason='No timely approval or missed release window'
    WHERE (kind!='article' OR ?=0) AND (((state='draft' OR (state='review' AND kind='article')) AND due<=?) OR (state='approved' AND due<=?))`,env.GROWTH_AUTOPUBLISH==='web-v2'?1:0,time,time-daySeconds)
  const due=await all<Slot>(env,"SELECT * FROM growth_calendar WHERE state='approved' AND due<=? ORDER BY due LIMIT 9",time)
  let released=0
  for(const s of due){
    if(s.approved!==s.fingerprint||!await validateSlot(env,s,time)){
      await run(env,"UPDATE growth_calendar SET state='blocked',reason='Source or version changed' WHERE id=? AND state='approved'",s.id)
      continue
    }
    const next=s.kind==='article'?'published':'ready'
    const change=await run(env,`UPDATE growth_calendar SET state=?,released=? WHERE id=? AND state='approved'
      AND approved=fingerprint AND EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)`,next,time,s.id)
    if(!change.meta.changes)continue
    await audit(env,next==='published'?'publish':'release',s.id,{path:s.path,fingerprint:s.fingerprint,kind:s.kind}).run()
    released++
    if(s.kind==='social'&&env.APP_MODE==='production'&&connections(env).social)await postApproved(env,s,time)
  }
  return released+' calendar releases'
}
export async function published(env:Env,path?:string){
  return all<{path:string;title:string;description:string;date:string;article:string}>(env,`SELECT c.path,c.subject,
    COALESCE(json_extract(c.payload,'$.article.research.title'),json_extract(c.payload,'$.article.title')) title,
    COALESCE(json_extract(c.payload,'$.article.research.summary'),json_extract(c.payload,'$.article.description')) description,
    date(c.released,'unixepoch') date,json_extract(c.payload,'$.article') article FROM growth_calendar c
    WHERE c.kind='article' AND c.state='published' AND c.approved=c.fingerprint
      AND NOT EXISTS (SELECT 1 FROM json_each(c.payload,'$.sources') s LEFT JOIN growth_guides g
        ON g.path=json_extract(s.value,'$.path') WHERE g.path IS NULL OR g.edition<>json_extract(c.payload,'$.editions['||s.key||']'))
    ${path?'AND c.path=?':''} ORDER BY released DESC`,...(path?[path]:[]))
}
