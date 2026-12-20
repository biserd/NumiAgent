import {all,one,run,type Env} from './core'
import {baseline,dayKey,daySeconds,decide,protocol,variants,score,normal,safeQuery,classify,safePage,type Count} from '../shared/learning'
import {guideCoverage,candidate} from './coinResearch'
import opportunities from '../../editorial/keywords.json' with {type:'json'}

export interface Control {mode:number;paused:number;exploration:number}
export const controls=(env:Env)=>one<Control>(env,'SELECT * FROM engine_control WHERE id=1')
export const audit=(env:Env,action:string,subject:string,evidence:unknown,actor='engine')=>
  env.DB.prepare('INSERT INTO engine_audit(actor,action,subject,evidence) VALUES(?,?,?,?)')
    .bind(actor,action,subject,JSON.stringify(evidence))
type Idea={topic:string;target:string;cluster:string;score:number;hypothesis:string;inputs:string;evidence:string}
type Trial={id:string;cluster:string;topic:string;candidate:string;baseline:string;starts:number;ends:number;state:string;protocol:string}
type Signal={key:string;value:string;evidence:string}
type Obs={query:string;path:string;position:number|null;impressions:number;clicks:number;volume:number|null;source:string}
export async function discover(env:Env,time:number) {
  const since=dayKey(time-28*daySeconds)
  const results=await all<Obs>(env,`SELECT source,query,path,avg(position) position,sum(impressions) impressions,
    sum(clicks) clicks,max(volume) volume FROM engine_search WHERE day>=? GROUP BY source,query,path
    ORDER BY impressions DESC LIMIT 200`,since)
  const fresh=new Map((await all<{query:string;volume:number}>(env,`SELECT query,volume FROM engine_search
    WHERE source='DataForSEO' AND day>=? AND volume IS NOT NULL ORDER BY day`,since)).map(r=>[r.query,r.volume]))
  const history=await all<{cluster:string;wins:number;losses:number}>(env,`SELECT cluster,
    sum(state='live' OR state='won') wins,sum(state IN ('lost','reverted')) losses FROM engine_tests GROUP BY cluster`)
  const ranked=await all<{snapshot:string;domain:string}>(env,`SELECT snapshot,domain FROM growth_research
    WHERE state='done' AND capability='domains/keywords' AND week>=? ORDER BY week DESC LIMIT 20`,since)
  const pages=await all<{path:string;keyword:string}>(env,`SELECT path,json_extract(record,'$.keyword') keyword FROM seo_guides`)
  const occupied=guideCoverage(pages)
  const choices=new Map<string,Idea>()
  function add(topic:string,volume:number,position:number|null,difficulty:number,source:string,path='',clicks=0,impressions=0){
    topic=normal(topic)
    if(!safeQuery(topic))return
    if(fresh.has(topic)&&!impressions){volume=fresh.get(topic)!;source='DataForSEO US volume · '+source}
    const cluster=classify(topic)
    const past=history.find(h=>h.cluster===cluster)
    const covered=occupied.get(topic)??occupied.get(candidate(topic)?.path??'')
    const target=covered||(safePage(path)?path:'')||
      ({Identification:'/scan',Spanish:'/es/identificar',Collection:'/coin-collection-app-iphone',Banknotes:'/banknote-inventory-app'} as Record<string,string>)[cluster]||'/reference'
    const ctr=impressions?clicks/impressions:null
    const low=ctr!==null&&impressions>=100&&ctr<0.02
    const inputs={demand:Math.max(volume,impressions),difficulty,position,gap:low?.98:covered?.6:.9,
      relevance:cluster==='Value'?.75:1,conversion:target.includes('scan')?.95:.75,
      confidence:impressions>=100?.95:volume>0?.75:.4,cost:target==='/reference'?1.5:1,
      wins:past?.wins??0,losses:past?.losses??0,clicks,impressions,ctr}
    const hypothesis=low?'Test a clearer title on the existing page to improve organic CTR.':
      position&&position>=4&&position<=20?'Improve links from the most relevant guide to lift visibility.':
      target==='/scan'?'A clearer invitation to identify a coin will increase confirmed results.':
      target==='/reference'?'Check catalog coverage and existing pages before proposing a new guide.':
      'Check reader intent and make the next identification step easier to find.'
    const value=score(inputs)
    if((choices.get(topic)?.score??-1)<value)choices.set(topic,{topic,target,cluster,score:value,hypothesis,inputs:JSON.stringify(inputs),evidence:source})
  }
  for(const seed of opportunities.opportunities) add(seed.keyword,seed.monthlySearches,null,50,'DataForSEO · '+opportunities.checked,seed.url)
  for(const r of ranked) for(const item of JSON.parse(r.snapshot) as Signal[]){
    const k=JSON.parse(item.value)
    // Competitor position is evidence of demand, never our position.
    add(item.key,k.region_queries_count??0,null,k.difficulty??50,'Serpstat · '+r.domain+' #'+k.position)
  }
  const expanded=await all<{query:string;volume:number;path:string|null}>(env,
    "SELECT query,volume,path FROM seo_terms WHERE refreshed>=? ORDER BY volume DESC LIMIT 100",since)
  for(const t of expanded)add(t.query,t.volume,null,50,'DataForSEO related searches · US',t.path??'')
  for(const r of results)add(r.query,r.volume??0,r.position,50,r.source,r.path,r.clicks,r.impressions)
  const ideas=[...choices.values()].sort((a,b)=>b.score-a.score).slice(0,100)
  for(let i=0;i<ideas.length;i+=25)await env.DB.batch(ideas.slice(i,i+25).map(v=>env.DB.prepare(`INSERT INTO engine_ideas
    (topic,cluster,target,score,hypothesis,inputs,refreshed,evidence) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(topic) DO UPDATE SET score=excluded.score,cluster=excluded.cluster,target=excluded.target,
    hypothesis=excluded.hypothesis,inputs=excluded.inputs,refreshed=excluded.refreshed,evidence=excluded.evidence`)
    .bind(v.topic,v.cluster,v.target,v.score,v.hypothesis,v.inputs,dayKey(time),v.evidence)))
  return ideas.length
}
export async function plan(env:Env,time:number,exploration:number) {
  const tests=await all<Trial>(env,"SELECT * FROM engine_tests WHERE surface='guide' ORDER BY starts DESC LIMIT 40")
  if(tests.some(t=>t.state==='running'))return 'Already testing'
  const active=tests.find(t=>t.state==='live')
  const options=variants.filter(v=>v!==active?.candidate&&!tests.some(t=>t.candidate===v&&(
    ['lost','reverted'].includes(t.state)||t.ends>time-60*daySeconds)))
  if(!options.length)return 'No untried copy. Keep the stable version.'
  const ideas=await all<Idea>(env,`SELECT * FROM engine_ideas WHERE (target IN('/scan','/reference') OR target LIKE '/reference/us-coins/%')
    AND cluster IN ('Identification','US coins') AND refreshed>=?
    ORDER BY target='/scan' DESC,score DESC LIMIT 12`,dayKey(time-daySeconds*7))
  if(!ideas.length)return 'Waiting for research'
  const seed=Math.floor(time/daySeconds)
  const explore=seed*37%100<exploration
  const idea=ideas[explore?seed%ideas.length:0]
  const candidate=options[explore?seed%options.length:0]
  const id=crypto.randomUUID()
  const spec={...protocol,hypothesis:'Changing the guide button to “'+candidate+'” increases confirmed suggestions per consenting tab.',
    source:idea.evidence,score:idea.score,inputs:JSON.parse(idea.inputs),explore}
  await env.DB.batch([env.DB.prepare(`INSERT INTO engine_tests
    (id,cluster,topic,surface,baseline,candidate,protocol,starts,ends,state)
    SELECT ?,?,?,'guide',?,?,?,?,?,'running' WHERE EXISTS(SELECT 1 FROM engine_control WHERE paused=0 AND mode=3)`)
    .bind(id,idea.cluster,idea.topic,active?.candidate??baseline,candidate,JSON.stringify(spec),time,time+protocol.days*daySeconds),
    audit(env,'plan',id,spec)])
  return candidate
}
export async function evaluate(env:Env,time:number){
  const test=await one<Trial>(env,"SELECT * FROM engine_tests WHERE state='running' AND ends<=?",time-1800)
  if(!test)return 'No mature test'
  const rows=await all<Count&{arm:string}>(env,`SELECT arm,sum(visits) visits,sum(confirms) confirms,sum(errors) errors
    FROM engine_counts WHERE test=? GROUP BY arm`,test.id)
  const arm=(k:string)=>rows.find(r=>r.arm===k)??{visits:0,confirms:0,errors:0}
  const result=decide(arm('A'),arm('B'),JSON.parse(test.protocol))
  const next=result.verdict==='won'?'live':result.verdict
  const update=env.DB.prepare("UPDATE engine_tests SET state=?,decision=?,decided=? WHERE id=? AND state='running'")
    .bind(next,JSON.stringify(result),time,test.id)
  const statements=[update,audit(env,next,test.id,result)]
  if(next==='live')statements.unshift(env.DB.prepare("UPDATE engine_tests SET state='won' WHERE surface='guide' AND state='live' AND id<>?").bind(test.id))
  await env.DB.batch(statements)
  return result.verdict
}
export async function report(env:Env,week:string,time:number) {
  const prior=dayKey(time-7*daySeconds)
  const metrics=await all<{metric:string;n:number;days:number}>(env,
    'SELECT metric,sum(count) n,count(*) days FROM growth_daily WHERE day>=? AND day<? GROUP BY metric',prior,dayKey(time))
  const actions=await all<{action:string;subject:string;evidence:string}>(env,
    'SELECT action,subject,evidence FROM engine_audit WHERE at>=? AND at<=? ORDER BY id DESC LIMIT 30',time-7*daySeconds,time)
  const evidence=await all<Trial&{decision:string}>(env,'SELECT * FROM engine_tests WHERE (decided BETWEEN ? AND ?) OR (state=? AND starts<=?)',time-7*daySeconds,time,'running',time)
  const top=await all<Idea>(env,'SELECT * FROM engine_ideas ORDER BY score DESC LIMIT 5')
  const failed=await all(env,"SELECT id,state FROM engine_jobs WHERE state='dead' AND due BETWEEN ? AND ?",time-7*daySeconds,time)
  const learned=evidence.filter(t=>t.decision).map(t=>t.candidate+' — '+t.state+'. '+JSON.parse(t.decision).why)
  for(const t of evidence.filter(t=>t.state==='running')){
    const visits=await one<{n:number}>(env,'SELECT sum(visits) n FROM engine_counts WHERE test=?',t.id)
    learned.push('Testing “'+t.candidate+'” · '+(visits?.n??0)+' visits so far. First evaluation '+dayKey(t.ends+1800)+'.')
  }
  const changed=actions.filter(a=>['live','reverted','publish','delivery','release'].includes(a.action)).map(a=>a.action+' · '+a.subject)
  const pending=await one<{n:number}>(env,"SELECT (SELECT count(*) FROM engine_drafts WHERE state='draft' AND kind!='newsletter')+(SELECT count(*) FROM growth_calendar WHERE state='draft')+(SELECT count(*) FROM seo_editions WHERE state='draft') n")
  const next=top.map(t=>t.topic+' — '+t.hypothesis)
  const alerts=await all<{path:string;issues:string}>(env,"SELECT path,issues FROM engine_health WHERE day=? AND issues<>'[]' LIMIT 3",dayKey(time))
  for(const row of alerts)next.unshift(row.path+' — '+JSON.parse(row.issues).join(' '))
  const discovery=await one<{n:number;gaps:number}>(env,"SELECT count(*) n,sum(intent='gap') gaps FROM seo_terms WHERE discovered>=?",prior)
  if(discovery?.n)learned.push(discovery.n+' new search phrases this week · '+(discovery.gaps??0)+' dated queries without a matching page at discovery.')
  const queue=await one<{n:number}>(env,"SELECT count(*) n FROM seo_editions WHERE state='draft'")
  if(queue?.n)next.unshift(env.GROWTH_AUTOPUBLISH==='web-v2'?queue.n+' editions awaiting automatic validation.':'Review '+queue.n+' proposed pages or revisions in the SEO desk.')
  const coverage=await all<{week:string;total:number}>(env,"SELECT week,total FROM aso_snapshots WHERE app='6835208218' AND market='us' AND kind='keywords_for_app' ORDER BY week DESC LIMIT 2")
  const [current,previous]=coverage
  if(current)learned.push('US App Store coverage for '+current.week+' · '+current.total+' ranking terms'+(previous?' compared with '+previous.total+' on '+previous.week:' (first observation)')+'.')
  const release=await one<{guides:number;articles:number;holds:number}>(env,`SELECT
    (SELECT count(*) FROM seo_editions WHERE state='published' AND published>=?) guides,
    (SELECT count(*) FROM growth_calendar WHERE kind='article' AND state='published' AND released>=?) articles,
    (SELECT count(*) FROM engine_jobs WHERE kind='cloud-research' AND state='held' AND due>=?) holds`,
    time-7*daySeconds,time-7*daySeconds,time-7*daySeconds)
  if(release)learned.push('Web releases in the last seven days · '+release.guides+' guides or updates, '+release.articles+' articles and '+release.holds+' research holds.')
  const apple=await one<{reports:string}>(env,'SELECT reports FROM aso_receipts')
  if(apple&&apple.reports!=='connected')next.unshift('Apple analytics · '+apple.reports+'. Avoid conclusions about conversion until reporting is available.')
  const findings=await all<{path:string;milestone:number;detail:string}>(env,`SELECT path,milestone,detail FROM growth_revisits
    WHERE status='review' AND observed>=? ORDER BY observed DESC LIMIT 5`,prior)
  next.unshift(...findings.map(f=>f.path+' · day '+f.milestone+' · '+f.detail))
  const body={period:[prior,dayKey(time-86400)],learned:learned.length?learned:['No completed experiment this week. Keep collecting evidence.'],
    improved:changed.length?changed:['No verified improvement to report.'],next:next.length?next:['Check research connections.'],
    pending:pending?.n,metrics,failed,actions,experiments:evidence}
  await run(env,'INSERT OR REPLACE INTO engine_reports VALUES(?,?,?)',week,time,JSON.stringify(body))
  return body
}
