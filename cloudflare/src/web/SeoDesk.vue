<script setup lang="ts">
import {computed,ref} from 'vue'
import type {Guide} from '../shared/guides'
import GuideStudy from './GuideStudy.vue'
import type {Revision} from '../shared/growth'
type Row=Record<string,string|number>
type Packet={guide?:Guide;period?:number[];asOf?:string;volume?:number;before?:{title:string;description:string};revision?:Revision;refs?:Guide['sources'];check?:{detail:string;evidence:string;milestone:number}}
const props=defineProps<{rows:Row[];terms:Row[];busy:boolean;active:boolean}>()
const emit=defineEmits<{decide:[command:unknown]}>()
const selected=ref(''),packet=ref<Packet>(),checked=ref(false),message=ref('')
const drafts=computed(()=>props.rows.filter(r=>r.state==='draft'))
const briefs=computed(()=>props.rows.filter(r=>r.state==='research'))
const live=computed(()=>props.rows.filter(r=>r.state==='published'))
const activeRow=computed(()=>props.rows.find(r=>r.id===selected.value))
async function open(row:Row){
  packet.value=undefined;checked.value=false;message.value='';selected.value=String(row.id)
  try{
    const response=await fetch('/api/v1/engine/seo/'+row.id,{cache:'no-store'})
    if(!response.ok)throw Error()
    const data=await response.json() as {id:string;packet:Packet}
    if(data.id===selected.value)packet.value=data.packet
  }catch{message.value='Refresh the workspace to check this edition.'}
}
function decide(decision:string){
  if(!packet.value||!activeRow.value||decision==='publish'&&(!checked.value||!props.active))return
  emit('decide',{action:'seo',decision,id:selected.value})
  checked.value=false;selected.value=''
}
</script>
<template>
  <div class="desk">
    <template v-if="!activeRow">
      <h2>Ready for review · {{drafts.length}}</h2>
      <p>Check the evidence before publishing. A new guide gets a permanent address. A revision keeps the existing one.</p>
      <button class="row" v-for="d of drafts" :key="d.id" @click="open(d)">
        <small>{{d.kind==='guide'?'New guide':'Revision'}}</small><b>{{d.topic}}</b><span>Review →</span>
      </button>
      <p v-if="!drafts.length">No drafts need approval. Discovery runs weekly and performance checks run daily.</p>
      <details v-if="briefs.length"><summary>Awaiting research · {{briefs.length}}</summary>
        <p>These topics need a sourced article, a photograph and related guides before review.</p>
        <p v-for="b of briefs" :key="b.id">{{b.topic}}</p>
      </details>
      <details v-if="live.length"><summary>Published editions · {{live.length}}</summary>
        <button class="row" v-for="d of live" :key="d.id" @click="open(d)">{{d.topic}} · {{d.kind}} →</button>
      </details>
      <details><summary>Related searches · {{terms.length}}</summary>
        <p>US monthly search estimates. Multiple queries can point to one guide. Topics without verified coverage stay in research.</p>
        <div class="list"><div class="term" v-for="t of terms" :key="t.query"><b>{{t.query}}</b> · {{Number(t.volume).toLocaleString()}}<br>{{t.reason}} <small>{{t.refreshed}}</small></div></div>
      </details>
    </template>
    <template v-else>
      <button @click="selected=''">← All editions</button>
      <p v-if="!packet">{{message||'Opening preview…'}}</p>
      <article v-else>
        <p class="path">{{activeRow.path}}</p>
        <template v-if="packet.guide">
          <p>US query “{{activeRow.topic}}” · {{packet.volume?.toLocaleString()}} searches per month · {{packet.asOf}}</p>
          <h2>{{packet.guide.title}}</h2><p>{{packet.guide.summary}}</p>
          <GuideStudy v-if="packet.guide.study" :guide="packet.guide" preview/>
          <template v-else>
            <h3>Obverse</h3><p>{{packet.guide.front}}</p>
            <h3>Reverse</h3><p>{{packet.guide.back}}</p>
            <h3>What to verify</h3><p>{{packet.guide.check}}</p>
          </template>
        </template>
        <template v-if="packet.revision&&packet.before&&packet.check">
          <h3>Why this change · Day {{packet.check.milestone}}</h3>
          <p>{{packet.check.detail}}</p>
          <details><summary>Measurement window and counts</summary><pre>{{JSON.stringify(JSON.parse(packet.check.evidence),null,2)}}</pre></details>
          <h3>Current</h3><b>{{packet.before.title}}</b><p>{{packet.before.description}}</p>
          <h3>Proposed opening</h3><h2>{{packet.revision.title}}</h2><p>{{packet.revision.description}}</p>
          <b>{{packet.revision.heading}}</b><p>{{packet.revision.body}}</p>
          <p>Scanner link · {{packet.revision.action}}</p>
          <GuideStudy v-if="packet.revision.research" :guide="packet.revision.research" preview references/>
          <p>The original guide follows this opening.</p>
        </template>
        <h3>Verify against the sources</h3>
        <p v-for="(s,i) of packet.guide?.sources??packet.refs" :key="s.url"><span v-if="packet.guide?.study">{{i+1}}. </span><a :href="s.url" target="_blank" rel="noopener noreferrer">{{s.name}} ↗</a></p>
        <template v-if="activeRow.state==='draft'">
          <label><input type="checkbox" v-model="checked"> I verified the facts, sources and search intent for this edition. I also checked the image rights and related pages.</label>
          <p v-if="!active">Publication requires active Autonomous mode.</p>
          <div class="buttons"><button class="primary" :disabled="!checked||busy||!active" @click="decide('publish')">Approve and publish</button>
            <button :disabled="busy" @click="decide('reject')">Reject draft</button></div>
        </template>
        <details v-else><summary>Publication controls</summary>
          <a :href="String(activeRow.path)">View page</a>
          <button :disabled="busy" @click="decide('withdraw')">{{activeRow.kind==='guide'?'Unpublish guide':'Restore original opening'}}</button>
        </details>
      </article>
    </template>
  </div>
</template>
<style scoped>
.desk{max-width:52rem;line-height:1.55;overflow-wrap:anywhere}
.desk h2{font:normal 1.85rem Georgia,serif}.desk h3{font-size:1.05rem;margin-top:1.4rem}
article{margin:1rem 0;padding:clamp(12px,3vw,30px);border:1px solid #88988b66;border-radius:12px;background:#fffefa}
button{cursor:pointer;color:inherit;background:transparent;border:1px solid #829188;border-radius:.55rem;font:inherit;padding:.65rem .95rem}
.primary{background:#174939;color:white}button:disabled{opacity:.52;cursor:default}
.buttons,.row{display:flex;gap:.8rem;flex-wrap:wrap;align-items:center}
button.row{width:100%;border:0;border-bottom:1px solid #809b9260;text-align:left;padding:1rem 0;border-radius:0}
.row b{flex:1 1 13rem}.row span,.desk a{color:#175847}
label{display:block;margin:1.25rem 0}input[type=checkbox]{width:18px;height:18px;vertical-align:middle}
details{margin-top:1.25rem}summary{font-weight:600;cursor:pointer}.list{max-height:50vh;overflow:auto}
.term{border-bottom:1px solid #8a968655;padding:.65rem 0}pre{white-space:pre-wrap}.path{font-size:.85rem}
@media(prefers-color-scheme:dark){.desk{background:#192f28;color:#f6f0df;padding:1rem;border-radius:.75rem}article{background:#19382d}.row span,.desk a{color:#a7dfc5}}
</style>
