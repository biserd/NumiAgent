<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import GuideStudy from './GuideStudy.vue'
import type {Comparison} from '../shared/growth'
import {exportClip} from './shortVideo'
type Row=Record<string,string|number>
type Packet={title:string;article?:Comparison;frames?:string[];body?:string;sources:Comparison['guides'];interest:string}
const props=defineProps<{rows:Row[];busy:boolean;social:boolean;mail:boolean}>()
const emit=defineEmits<{decide:[command:unknown]}>()
const weeks=computed(()=>[...new Set(props.rows.map(r=>String(r.week)))])
const week=ref(weeks.value[0]),checked=ref(false),selected=ref(''),packet=ref<Packet>(),error=ref(''),progress=ref(0)
const list=computed(()=>props.rows.filter(r=>r.week===week.value).sort((a,b)=>Number(a.due)-Number(b.due)))
const stamp=(row:Row)=>new Date(Number(row.due)*1000).toISOString().slice(5,16).replace('T',' · ')
watch(week,()=>{selected.value='';packet.value=undefined})
async function inspect(row:Row){
  selected.value=String(row.id);checked.value=false;packet.value=undefined;error.value=''
  try{
    const res=await fetch('/api/v1/engine/calendar/'+encodeURIComponent(row.id),{cache:'no-store'})
    if(!res.ok)throw Error()
    const item=await res.json() as {fingerprint:string;packet:Packet}
    if(item.fingerprint!==row.fingerprint)throw Error()
    if(selected.value===row.id)packet.value=item.packet
  }catch{error.value='Refresh and reopen this edition.'}
}
function decide(row:Row,approve:boolean){
  if(!packet.value||selected.value!==row.id||approve&&!checked.value)return
  emit('decide',{action:'calendar',id:row.id,fingerprint:row.fingerprint,approve})
  checked.value=false
}
async function video(row:Row){
  try{await exportClip(packet.value!.frames!,String(row.id),n=>progress.value=n)}
  catch{error.value='Keep this tab open in a browser with video recording enabled.'}
  finally{progress.value=0}
}
</script>
<template>
  <p v-if="!weeks.length">{{ $t("The next planning cycle will assemble the first week from reviewed references.") }}</p>
  <template v-else>
    <div class="date"><label>{{ $t("Week of") }} <select v-model="week" :disabled="!!progress"><option v-for="w in weeks" :key="w">{{w}}</option></select></label>
      <span>{{list.length}} {{ $t("of 9 prepared ·") }} {{$t(list.filter(r=>r.state==='draft').length)}} {{ $t("awaiting review") }}</span></div>
    <p>{{ $t("Times are UTC. Approve each edition before its scheduled time. Articles go live on the next hourly check. Unapproved items expire.") }}</p>
    <p v-if="list.length<9">{{ $t("More distinct, reviewed source material is needed to fill this week.") }}</p>
    <article v-for="row in list" :key="row.id">
      <button class="slot" :disabled="busy||!!progress" :aria-expanded="row.id===selected" @click="row.id===selected?selected='':inspect(row)">
        <span>{{stamp(row)}} · {{$t(row.kind)}}</span><b>{{row.subject}}</b><span>{{$t(row.state)}} {{row.id===selected?'−':'+'}}</span>
      </button>
      <div v-if="row.id===selected" class="proof">
        <p v-if="error" role="alert">{{$t(error)}}</p>
        <template v-if="packet">
          <h2>{{packet.article?.research?.title ?? packet.title}}</h2>
          <template v-if="packet.article">
            <p>{{packet.article.research?.summary ?? packet.article.description}}</p>
            <GuideStudy v-if="packet.article.research" :guide="packet.article.research" preview references/>
            <p v-else>{{ $t("Research brief only. Approval opens when the full article, citations, internal links and photograph pass the checks.") }}</p>
            <h3>{{packet.article.question}}</h3><p>{{packet.article.method}}</p>
            <div v-for="s in packet.article.sections" :key="s.label">
              <h3>{{s.label}}</h3><div class="pair"><div v-for="(text,i) in [s.left,s.right]" :key="i"><b>{{packet.sources[i].keyword}}</b><p>{{text}}</p></div></div>
            </div>
            <p>{{row.path}}</p>
          </template>
          <p v-else-if="packet.body" class="copy">{{packet.body}}</p>
          <template v-if="packet.frames"><ol><li v-for="f in packet.frames" :key="f">{{f}}</li></ol>
            <button :disabled="!!progress" @click="video(row)">{{$t(progress?'Recording '+progress+'%':'Export vertical video')}}</button>
            <p>{{ $t("Keep this tab visible for 30 seconds. Share the file manually after approval.") }}</p></template>
          <p v-if="row.kind==='newsletter'">{{ $t("For confirmed") }} {{packet.interest}} {{ $t("and mixed-interest readers after the welcome series.") }} {{$t(mail?'Approval authorizes delivery through Resend.':'Mail is off.')}}</p>
          <p v-if="row.kind==='social'">{{$t(social?'Approval schedules this post to the connected channel.':'Ready for manual posting after approval. No social account is connected.')}}</p>
          <h3>{{ $t("Check the sources") }}</h3>
          <div v-for="g in packet.sources" :key="g.path"><a :href="$local(g.path)" target="_blank" rel="noopener">{{g.title}}</a>
            <ul><li v-for="s in g.sources" :key="s.url"><a :href="$local(s.url)" target="_blank" rel="noopener noreferrer">{{s.name}} ↗</a></li></ul></div>
          <p v-if="row.reason">{{row.reason}}</p>
          <template v-if="row.state==='draft'&&(!packet.article||packet.article.research)">
            <label><input type="checkbox" v-model="checked"> {{ $t("I checked this copy, its claims and sources.") }}<span v-if="packet.article"> {{ $t("I verified the photo, rights and related pages.") }}</span></label>
            <button class="approve" :disabled="busy||!checked" @click="decide(row,true)">{{ $t("Approve") }} {{$t(row.kind)}} {{ $t("for") }} {{stamp(row)}} {{ $t("UTC") }}</button>
          </template>
          <button v-if="['approved','published','ready'].includes(String(row.state))" :disabled="busy" @click="decide(row,false)">{{$t(row.state==='published'?'Unpublish article':'Withdraw approval')}}</button>
        </template>
      </div>
    </article>
  </template>
</template>
<style scoped>
.date,.slot{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;justify-content:space-between}
article{border-bottom:1px solid #86998855;overflow-wrap:anywhere}
.slot{background:transparent;color:inherit;text-align:left;width:100%;padding:1.1rem .4rem;border:none}
.slot b{flex:1 1 190px}.slot span{font-size:.88rem;text-transform:capitalize}
.slot[aria-expanded=true],.slot:hover{color:#123a2f;background:#dfefe4}
.proof{padding:1rem;max-width:72ch;line-height:1.6}.copy{white-space:pre-wrap}
.pair{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr))}
.approve{display:block;background:#144236;color:white;margin:.75rem 0}
button,select{padding:.65rem .85rem;border-radius:8px;font:inherit;cursor:pointer}
li{margin-bottom:.5rem}button:disabled{cursor:default;opacity:.6}
</style>
