<script setup lang="ts">
import {ref,computed,onMounted} from 'vue'
import SeoDesk from './SeoDesk.vue'
import PublicationCalendar from './PublicationCalendar.vue'
type Row=Record<string,string|number>
interface Data {
  autoWeb:boolean;webReleases:Row[];halted:Row[];storeSync:Row[];storeDestinations:Row[];storeMetrics:Row[];storePlan:Row[];pageTests:Row[];priorities:Row[]
  storeTerms:Row[];storePeers:Row[];storeOverlap:Row[]
  seo:Row[];related:Row[];calendar:Row[];revisit:Row[];messages:Row[]
  mode:string;policy:{mode:number;paused:number;exploration:number}
  inventory:Row[];leads:Row[];ideas:Row[];reports:Row[];daily:Row[];costs:Row[];jobs:Row[];log:Row[];sources:Row[]
  counts:Row[];tests:Row[];drafts:Row[];history:Row[];competition:Row[];warnings:Row[];channels:Row[];delivery:Row[]
  sourcesConfigured:Record<string,boolean>;limits:Record<string,number[]>;welcome:string[][]
}
const data=ref<Data>()
const pages=['Overview','Opportunities','SEO desk','App Store','Calendar','Content','Experiments','Learning','Automation']
const page=ref('Overview'),message=ref(''),busy=ref(false)
const preview=ref(''),draft=ref<Row>(),reviewed=ref<string[]>([]),due=ref('')
const plan=ref(3),explore=ref(20),modes=['Observe','Recommend','Assisted','Autonomous']
const when=(n:string|number)=>n?new Date(Number(n)*1000).toLocaleString():'—'
const report=computed(()=>data.value?.reports.length?JSON.parse(String(data.value.reports[0].body)):null)
const totals=(m:string)=>data.value?.daily.some(r=>r.metric===m)?
  data.value.daily.filter(r=>r.metric===m).reduce((n,r)=>n+Number(r.count),0):null
const rate=(a:string,b:string)=>totals(a)!=null&&totals(b)?(100*totals(a)!/totals(b)!).toFixed(1)+'%':'—'
const stats=computed(()=>[
  ['Search clicks',totals('search_clicks')],['Scan starts',totals('scan_start')],['Confirmed / start',rate('scan_confirm','scan_start')],
  ['First downloads',totals('downloads')],['Suggestions / start',rate('scan_result','scan_start')],
  ['Within 60s / start',rate('scan_fast','scan_start')],['App Store clicks',totals('store_click')],['Paid starts',totals('paid_starts')]
])
async function get(endpoint:string,payload?:unknown) {
  const res=await fetch('/api/v1/engine/'+endpoint,{method:payload?'POST':'GET',headers:{'Content-Type':'application/json'},
    credentials:'same-origin',cache:'no-store',body:payload?JSON.stringify(payload):undefined})
  if(!res.ok)throw Error(res.status===403?'Sign in again with your authorized account.':'Action unavailable. Check the settings and try again.')
  return res.json()
}
async function load(command?:unknown){
  busy.value=true;message.value=''
  try{
    if(command){
      await get('control',command)
      reviewed.value=[];preview.value='';draft.value=undefined
    }
    const next=await get('center') as Data
    data.value=next;plan.value=next.policy.mode;explore.value=next.policy.exploration
    if(command)message.value='Saved. Latest data loaded.'
  }catch(e){message.value=(e as Error).message}
  finally{busy.value=false}
}
async function inspect(row:Row){
  busy.value=true;preview.value='';draft.value=undefined
  try{preview.value=JSON.stringify(await get('draft/'+row.id),null,2);draft.value=row}
  catch(e){message.value=(e as Error).message}
  finally{busy.value=false}
}
const config=(pause:boolean)=>load({action:'configure',mode:plan.value,paused:pause,exploration:explore.value})
const sections=computed(()=>{
  const d=data.value!
  const tables:Record<string,[string,Row[]][]>={Overview:[['Web publication',d.webReleases],['Research and validation holds',d.halted],['Daily totals',d.daily],['Acquisition channels',d.channels],['Email delivery',d.delivery],['Resend receipts',d.messages]],
    'App Store':[['Apple sync',d.storeSync],['Custom pages',d.storeDestinations],['Apple results over 30 days',d.storeMetrics],['Next listing proposals',d.storePlan],['Screenshot experiments',d.pageTests],['Prioritized searches',d.priorities],['Keyword sample',d.storeTerms.slice(0,100)],['Weekly coverage by app',d.storePeers],['Competing apps by shared searches',d.storeOverlap]],
    Opportunities:[['Research backlog',d.competition],['Page checks',d.warnings]],Content:[['Reviewed versions',d.history]],
    Learning:[['Decision history',d.log]],Automation:[['Last 30 days of reservations',d.costs],['Recent jobs',d.jobs],['Provider history',d.sources]]}
  return tables[page.value]??[]
})
onMounted(()=>load())
</script>
<template>
<div class="center">
  <aside><a :href="$local('/')" class="word"><img src="/mark.svg" width="34" height="34" alt="">NumiAgent</a><small>{{ $t("Growth center") }}</small>
    <nav :aria-label="$t('Workspace')"><button v-for="p in pages" :key="p" :aria-current="page===p?'page':undefined" @click="page=p">{{$t(p)}}</button></nav>
    <select class="compact" :aria-label="$t('Open workspace section')" v-model="page"><option v-for="p in pages" :key="p" :value="p">{{$t(p)}}</option></select>
    <div v-if="data" class="badge">{{data.mode}} · {{$t(data.policy.paused?'Paused':modes[data.policy.mode])}}</div>
  </aside>
  <main>
    <header><LanguagePicker/><div><small>{{ $t("Private workspace · UTC") }}</small><h1>{{$t(page)}}</h1></div>
      <button :disabled="busy" @click="load()">{{ $t("Refresh") }}</button></header>
    <p role="status">{{$t(message||(!data?'Loading reports…':''))}}</p>
    <template v-if="data">
      <div v-if="data.policy.paused" class="alert">{{ $t("Automation is paused. Review the settings before resuming.") }}</div>
      <template v-if="page==='Overview'">
        <p>{{ $t("Last 30 days ·") }} {{data.inventory[0]?.guides}} {{ $t("guides ·") }} {{data.leads[0]?.subscribers}} {{ $t("active subscribers") }}</p>
        <p v-if="data.autoWeb && data.policy.mode===3 && !data.policy.paused">{{ $t("Verified guides publish automatically. Scheduled articles go live when due and validated. Check holds below.") }}</p>
        <p v-else-if="data.seo.some(r=>r.state==='draft')"><button @click="page='SEO desk'">{{ $t("Review new pages and revisions →") }}</button></p>
        <div class="focus"><small>{{ $t("This week") }}</small><h2>{{$t(report?.learned[0]??'Waiting for the first report')}}</h2>
          <p>{{$t(report?.next[0]??'The next scheduled cycle will rank topics.')}}</p>
          <button @click="page='Learning'">{{ $t("Review decisions →") }}</button></div>
        <div class="grid"><article v-for="[name,value] in stats" :key="String(name)"><span>{{$t(name)}}</span><strong>{{$t(value??'—')}}</strong></article></div>
        <p>{{ $t("Missing observations appear as dashes. Web counts cover consenting tabs. Collectors confirm their own suggestions.") }}</p>
      </template>
      <template v-if="page==='Opportunities'">
        <h2>{{ $t("Page reviews") }}</h2>
        <p>{{ $t("Checked after 7, 14, 30, 60 and 90 days. Limited data leaves the page unchanged.") }}</p>
        <details v-for="r in data.revisit" :key="String(r.path)+r.milestone+r.observed"><summary>{{ $t("Day") }} {{$t(r.milestone)}} · {{$t(r.status)}} · {{r.path}}</summary>
          <p>{{r.detail}}</p><a :href="$local(String(r.path))">{{ $t("Open page") }}</a><pre>{{JSON.stringify(JSON.parse(String(r.evidence)),null,2)}}</pre></details>
        <h2>{{ $t("Search priorities") }}</h2><p>{{ $t("Scores reflect search demand, likely effort and completed tests. Open a topic to see its inputs.") }}</p>
        <details v-for="i in data.ideas" :key="i.topic"><summary><b>{{i.score}}</b> {{i.topic}} · {{i.cluster}}</summary>
          <p>{{i.hypothesis}}</p><a :href="$local(String(i.target))">{{i.target}}</a> · {{i.evidence}}
          <pre>{{JSON.stringify(JSON.parse(String(i.inputs)),null,2)}}</pre></details>
      </template>
      <section v-if="page==='App Store'">
        <h2>{{ $t("US App Store search") }}</h2>
        <p>{{ $t("US estimates from DataForSEO. We sample up to 1,000 terms per core app and 100 per additional competitor. The table shows up to 100 terms. Volume is estimated monthly demand. Positive gains mean a better rank than last week. A blank rank means the term was outside our sample or data was unavailable.") }}</p>
        <p>{{ $t("Higher priority reflects demand, competitor rank, our recent movement and available page results. Proposals are private. Apple reviews listing changes.") }}</p>
      </section>
      <SeoDesk v-if="page==='SEO desk'" :rows="data.seo" :terms="data.related" :busy="busy" :active="data.policy.mode===3&&!data.policy.paused" @decide="load"/>
      <PublicationCalendar v-if="page==='Calendar'" :rows="data.calendar" :busy="busy" :mail="data.sourcesConfigured.mail" :social="data.sourcesConfigured.social" @decide="load"/>
      <template v-if="page==='Content'">
        <p>{{ $t("This library holds private briefs and media. Open Calendar to review scheduled articles, videos, social copy and newsletters.") }}</p>
        <div v-if="reviewed.length" class="actions"><button :disabled="busy" @click="load({action:'review',ids:reviewed,status:'approved'})">{{ $t("Approve") }} {{reviewed.length}} {{ $t("selected") }}</button>
          <button :disabled="busy" @click="load({action:'review',ids:reviewed,status:'rejected'})">{{ $t("Reject selected") }}</button></div>
        <section v-if="preview&&draft"><h2>{{draft.path}}</h2><pre>{{preview}}</pre>
          <label v-if="draft.state==='draft'"><input type="checkbox" v-model="reviewed" :value="draft.id" :disabled="reviewed.length>=20&&!reviewed.includes(String(draft.id))"> {{ $t("Include this reviewed version") }}</label>
          <div v-if="draft.state==='approved'&&draft.kind==='media'&&data.sourcesConfigured.social">
            <label>{{ $t("Owned Facebook channel · local time") }} <input type="datetime-local" v-model="due"></label>
            <button :disabled="!due||busy" @click="load({action:'schedule',id:draft.id,due:Date.parse(due)/1000})">{{ $t("Schedule this post") }}</button>
          </div>
          <button v-if="['approved','scheduled'].includes(String(draft.state))" :disabled="busy" @click="load({action:'review',ids:[draft.id],status:'rejected'})">{{ $t("Withdraw approval") }}</button>
        </section>
        <div class="scroll"><table><thead><tr><th>{{ $t("Draft") }}</th><th>{{ $t("Topic") }}</th><th>{{ $t("Status") }}</th></tr></thead><tbody>
          <tr v-for="row in data.drafts" :key="row.id"><td><button :disabled="busy" @click="inspect(row)">{{$t(row.kind)}}</button></td><td>{{row.path}}</td><td>{{$t(row.state)}}</td></tr>
        </tbody></table></div>
        <details><summary>{{ $t("Welcome sequence") }}</summary><p v-for="item in data.welcome" :key="item[0]">{{ $t("Day") }} {{$t(item[0])}} · {{item[1]}} — {{item[2]}}</p></details>
      </template>
      <template v-if="page==='Experiments'">
        <p>{{ $t("One consenting tab counts once per test. A scan failure or a first confirmation closes its 30-minute measurement window.") }}</p>
        <section v-for="t in data.tests" :key="t.id"><small>{{t.state}} · {{t.topic}}</small><h2>{{t.baseline}} → {{t.candidate}}</h2>
          <p>{{when(t.starts)}} – {{when(t.ends)}}</p>
          <p v-for="r in data.counts.filter(r=>r.test===t.id)" :key="r.arm">{{r.arm}} · {{r.visits}} {{ $t("visits ·") }} {{r.confirms}} {{ $t("confirmations ·") }} {{r.errors}} {{ $t("errors") }}</p>
          <details><summary>{{ $t("Protocol and outcome") }}</summary><pre>{{JSON.stringify(JSON.parse(String(t.protocol)),null,2)}}
{{t.decision?JSON.stringify(JSON.parse(String(t.decision)),null,2):'Awaiting evidence'}}</pre></details>
          <button v-if="['live','running'].includes(String(t.state))" :disabled="busy" @click="load({action:'revert',id:t.id})">{{ $t("Stop and restore control") }}</button>
        </section>
        <p v-if="!data.tests.length">{{ $t("No eligible experiment yet.") }}</p>
      </template>
      <template v-if="page==='Learning'">
        <section v-for="r in data.reports" :key="r.week"><small>{{ $t("Report ·") }} {{r.week}}</small>
          <template v-for="key in ['learned','improved','next']" :key="key"><h2>{{$t(key==='learned'?'What we learned':key==='improved'?'What changed':'What to check next')}}</h2>
            <p v-for="line in JSON.parse(String(r.body))[key]" :key="line">{{line}}</p></template>
          <details><summary>{{ $t("Metrics, pending reviews and evidence") }}</summary><pre>{{JSON.stringify(JSON.parse(String(r.body)),null,2)}}</pre></details>
        </section>
      </template>
      <template v-if="page==='Automation'">
        <section><h2>{{ $t("Operating policy") }}</h2>
          <div class="actions"><label>{{ $t("Level") }} <select v-model.number="plan"><option v-for="(mode,n) in modes" :key="mode" :value="n">{{$t(mode)}}</option></select></label>
            <label>{{ $t("Explore %") }} <input type="number" min="0" max="50" v-model.number="explore"></label>
            <button :disabled="busy" @click="config(Boolean(data.policy.paused))">{{ $t("Save") }}</button>
            <button :disabled="busy" @click="config(!data.policy.paused)">{{$t(data.policy.paused?'Resume':'Pause automation')}}</button></div>
          <p>{{ $t("Stopping interrupts the active trial. Earlier evidence remains in history.") }}</p>
          <button :disabled="busy||Boolean(data.policy.paused)" @click="load({action:'bootstrap'})">{{ $t("Run eligible local jobs") }}</button>
        </section>
        <h2>{{ $t("Connections") }}</h2><div class="grid"><p v-for="(active,name) in data.sourcesConfigured" :key="name">{{$t(name)}} · {{$t(active?'Configured':'Off')}}</p></div>
        <h2>{{ $t("Limits") }}</h2><p>{{ $t("Daily / weekly / monthly ceilings. Sources without a budget stay off.") }}</p>
        <p v-for="(values,key) in data.limits" :key="key">{{$t(key)}} · {{$t(values.map(v=>key==='dataforseo'?'$'+v/1000000:v).join(' / '))}}</p>
      </template>
      <section v-for="[title,rows] in sections" :key="title"><h2>{{$t(title)}}</h2>
        <p v-if="!rows.length">{{ $t("No records in this window.") }}</p>
        <div v-else class="scroll"><table><thead><tr><th v-for="key in Object.keys(rows[0])" :key="key">{{$t(key)}}</th></tr></thead>
          <tbody><tr v-for="(row,i) of rows" :key="i"><td v-for="(value,key) of row" :key="key">{{$t(value??'—')}}</td></tr></tbody></table></div>
      </section>
    </template>
  </main>
</div>
</template>
<style scoped>
.center{display:grid;min-height:100vh;grid-template-columns:235px 1fr;background:#f6f3ec;color:#183b32;font:16px/1.5 system-ui}
aside{background:#12372f;color:#fffaf0;padding:32px 20px;min-width:0}.word{display:flex;gap:10px;align-items:center;color:inherit;text-decoration:none;font:26px Georgia}
small{display:block;letter-spacing:.12em;text-transform:uppercase;font-size:.72rem;font-weight:700;color:#835929}aside small,.focus small{color:#eed2a3;margin:16px 0}
nav{display:grid;gap:4px;margin:36px 0}main{min-width:0;padding:clamp(18px,4vw,68px);max-width:1400px;width:100%;margin:auto;margin-top:0}
header,.actions{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
button,input,select{font:inherit;padding:9px 15px;border:1px solid #aebdb3;background:#fffdf7;color:#163c30;border-radius:8px;min-height:44px}
button{cursor:pointer}button:disabled{opacity:.5;cursor:wait}button:hover{border-color:#93651c}nav button{text-align:left;color:inherit;background:none;border:1px solid transparent}
nav [aria-current]{color:#17362e;background:#f0dbaf}.badge,.alert{font-size:.88rem;padding:10px;background:#ffffff15;border-radius:8px}.alert{background:#f0dbaf}
h1,h2,strong{font:normal clamp(2.6rem,5vw,4.2rem)/1.1 Georgia;letter-spacing:-.03em;margin:.25em 0}h2{font-size:1.8rem;margin:16px 0}strong{font-size:2.4rem;display:block}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(165px,1fr))}
article,section,.focus,details{background:#fffefa;padding:18px;border:1px solid #e5e2d7;border-radius:12px;overflow-wrap:anywhere}
section,.focus{margin:22px 0;padding:clamp(16px,2.5vw,32px)}
.focus{background:#174939;color:#fffefa}details{margin:8px 0}summary{cursor:pointer}b{margin-right:15px}
.scroll{overflow:auto;max-height:510px}th,td{padding:12px 18px;border-bottom:1px solid #d6ddd5;max-width:420px;overflow-wrap:anywhere;min-width:106px;text-align:left}th{background:#e6ede6;position:sticky;top:0}
table{width:100%;border-collapse:collapse}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.88rem;max-height:420px;overflow:auto}
.compact{display:none}.focus p{margin:14px 0 20px}.center main>p{margin:12px 0}.center aside nav button{text-align:left}
@media(max-width:800px){.center{display:block}aside{padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}aside small,nav,.badge{display:none}.compact{display:block;max-width:100%}.word{font-size:22px}}
</style>
