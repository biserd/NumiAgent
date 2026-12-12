import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {storeMetrics,guestStages,webEvents} from '../src/shared/growth.ts'
import {z} from 'zod'

const out='.wrangler/growth'
await mkdir(out,{recursive:true})
const args=process.argv.slice(2)
const remote=args.includes('--remote')
const empty=args.includes('--empty')
if(!remote&&!empty) throw Error('Use --remote with the selected deployment config, or --empty for an unpopulated preview')
if(remote&&empty)throw Error('Select only one environment')
const target=remote?JSON.parse(await readFile('wrangler.deploy.json','utf8')).name:'Preview'
if(remote&&!['numisgraph-production','numisgraph-staging'].includes(target)) throw Error('Unexpected target')
const execute=(...opts)=>JSON.parse(execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB',
  '--remote','--config','wrangler.deploy.json','--json',...opts],{encoding:'utf8',maxBuffer:5000000}))[0].results
const query=sql=>remote?execute('--command',sql):[]
const days=Array.from({length:30},(_,i)=>new Date(Date.now()-(29-i)*86400000).toISOString().slice(0,10))
const row=z.object({day:z.iso.date(),metric:z.enum(storeMetrics),count:z.number().int().nonnegative().max(1e9)}).strict()
const imports=args.includes('--metrics')?z.array(row).max(360).parse(JSON.parse(await readFile(args[args.indexOf('--metrics')+1],'utf8'))):[]
if(imports.some(r=>!days.includes(r.day))||new Set(imports.map(r=>r.day+r.metric)).size!==imports.length) throw Error('Use one total per metric per UTC day in this window')
if(imports.length&&remote){
  const sql=imports.map(r=>"INSERT INTO growth_daily(day,metric,count) VALUES('"+r.day+"','"+r.metric+"',"+r.count+") ON CONFLICT(day,metric) DO UPDATE SET count=excluded.count;").join('\n')
  await writeFile(out+'/totals.sql',sql)
  execute('--file',out+'/totals.sql','--yes')
}
const data=remote?query("SELECT day,metric,count FROM growth_daily WHERE day>=date('now','-29 days') AND day<=date('now')"):imports
const backlog=query("SELECT week,domain,opportunity,score,evidence FROM growth_backlog WHERE status='open' ORDER BY score DESC,week DESC LIMIT 20")
const research=query("SELECT week,domain,capability,state,reserved,billed,delta FROM growth_research WHERE week>=date('now','-29 days') ORDER BY week DESC")
const labels=[...webEvents,...guestStages.map(s=>'ios_'+s),...storeMetrics]
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const total=key=>data.filter(r=>r.metric===key).reduce((n,r)=>n+r.count,0)
const sum=key=>data.some(r=>r.metric===key)?total(key):null
function rate(n,d){return n==null||!d?'—':(100*n/d).toFixed(1)+'%'}
const paired=(first,second)=>{
  const joined=days.filter(day=>[first,second].every(k=>data.some(r=>r.day===day&&r.metric===k)))
  const count=k=>data.filter(r=>joined.includes(r.day)&&r.metric===k).reduce((n,r)=>n+r.count,0)
  return rate(count(first),count(second))+' · '+joined.length+' days'
}
const ios=guestStages.reduce((n,key)=>n+total('ios_'+key),0)
const cards=[
  ['Organic search clicks',sum('search_clicks')],['Search CTR',paired('search_clicks','search_impressions')],
  ['Web scan starts',sum('scan_start')],['Suggestion / start',rate(sum('scan_result'),sum('scan_start'))],
  ['Confirmed / start',rate(sum('scan_confirm'),sum('scan_start'))],['Suggestion within 60s / start',rate(sum('scan_fast'),sum('scan_start'))],
  ['App Store clicks',sum('store_click')],['First downloads',sum('downloads')],
  ['Guest visit reports',ios||null],['iOS suggestion / report',rate(total('ios_match')+total('ios_fast_match'),ios)],
  ['Trials started',sum('trials')],['First paid starts',sum('paid_starts')],['Mature trial conversion',paired('cohort_converted','trial_cohort')],
  ['Renewals',sum('renewals')],['Cancellations',sum('cancellations')]
]
const table=(cols,rows)=>'<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(values=>'<tr>'+values.map(v=>'<td>'+esc(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const grid=days.map(day=>[day,...labels.map(k=>data.find(r=>r.day===day&&r.metric===k)?.count)])
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NumiAgent · Growth</title>'+
'<style>body{color:#1a332c;background:#f4f1e8;font:16px/1.5 system-ui;margin:4vw}h1,h2,strong{font:normal clamp(2rem,4vw,3.8rem) Georgia}h2{font-size:2rem}main{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(215px,1fr))}section{background:#fffdf7;padding:20px;border-top:3px solid #9d7435}strong{display:block;font-size:2rem}.scroll{overflow:auto}td,th{padding:8px 15px;border-bottom:1px solid #c6c6b6;text-align:left;min-width:100px}th{background:#17352c;color:white}td:first-child{position:sticky;left:0;background:#fffdf7}p{max-width:85ch}</style>'+
'<body><header>NUMIAGENT    /    '+esc(target)+'    /    UTC</header><h1>Organic growth · 30 days</h1><p>'+days[0]+' through '+days.at(-1)+' inclusive. Today is partial. Dashes mean no observations or no eligible denominator. See daily coverage below.</p><main>'+
cards.map(([label,value])=>'<section>'+label+'<strong>'+esc(value??'—')+'</strong></section>').join('')+
'</main><p>Opt-in browser counts are per tab session. A confirmed suggestion is a user decision, not an expert attribution. The 60-second clock starts at scanner navigation. iOS summaries are voluntary and grouped by receipt date. Search Console and App Store totals must be imported separately. Store clicks do not measure installs.</p>'+
'<h2>Research priorities</h2>'+table(['Week','Source','Action','Score','Evidence'],backlog.map(Object.values))+
'<h2>Daily counts</h2>'+table(['Day',...labels],grid.reverse())+
'<h2>Provider use and changes</h2>'+table(['Week','Domain','Capability','State','Reserved','Billed','Changes'],research.map(Object.values))+'</body></html>'
await writeFile(out+'/30-days.html',html)
console.log('Wrote '+out+'/30-days.html for '+target+' with '+data.length+' daily totals and '+backlog.length+' priorities')
