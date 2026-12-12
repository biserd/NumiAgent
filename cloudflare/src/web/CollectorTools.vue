<script setup lang="ts">
import {computed,ref} from 'vue'
import {coinSizes,csvCell,summarize} from '../shared/collectorTools'
import type {GrowthPage} from '../shared/growth'
const {page,path}=defineProps<{page:GrowthPage;path:string}>()
const slug=path.split('/').pop()
const owned=ref<string[]>([]),query=ref(''),issue=ref(''),amount=ref(''),currency=ref('USD')
const rows=ref<{issue:string;amount:number|null}[]>([])
const clue=ref(0),show=ref(false),weight=ref(''),diameter=ref('')
const details=computed(()=>page.hints??[])
const missing=computed(()=>page.links.filter(l=>!owned.value.includes(l.path)))
const filtered=computed(()=>details.value.filter(d=>d.title.toLowerCase().includes(query.value.toLowerCase())))
const stats=computed(()=>summarize(rows.value.flatMap(r=>r.amount===null?[]:[r.amount])))
const sale=slug==='sale-comparison'
const csv=computed(()=>{
  const matrix=slug==='checklist'?[['Missing issue','Guide'],...missing.value.map(l=>[l.title,'https://numiagent.com'+l.path])]:
    [[sale?'Sale reference':'Piece','Amount','Currency'],...rows.value.map(r=>[r.issue,r.amount===null?'':r.amount.toFixed(2),currency.value])]
  return 'data:text/csv;charset=utf-8,'+encodeURIComponent(matrix.map(row=>row.map(csvCell).join(',')).join('\r\n'))
})
function add(){
  if(!issue.value.trim()||amount.value&&(!Number.isFinite(Number(amount.value))||Number(amount.value)<0))return
  rows.value.push({issue:issue.value.trim(),amount:amount.value===''?null:Number(amount.value)})
  issue.value='';amount.value=''
}
</script>
<template>
<div class="work">
  <template v-if="slug==='checklist'">
    <b aria-live="polite">{{owned.length}} collected · {{missing.length}} missing</b>
    <label v-for="item in page.links" :key="item.path"><input type="checkbox" :value="item.path" v-model="owned"> {{item.title}}</label>
    <a class="button primary" download="NumiAgent-missing.csv" :href="csv">Download missing issues</a>
  </template>
  <template v-else-if="slug==='quiz'&&details.length">
    <h2>Which issue does this describe?</h2>
    <p>{{details[clue].clue}}</p>
    <button v-if="!show" class="button primary" @click="show=true">Reveal answer</button>
    <template v-else><a :href="details[clue].path">{{details[clue].title}}</a>
      <button @click="show=false;clue=(clue+1)%details.length">Next question</button></template>
  </template>
  <template v-else-if="['mint-marks','composition','rulers'].includes(slug||'')">
    <label>Filter the references <input type="search" v-model="query"></label>
    <p v-if="!filtered.length">No matching reference. Try a shorter name or a date.</p>
    <details v-for="d in filtered" :key="d.path"><summary>{{d.title}}</summary><p>{{d.clue}} {{d.check}}</p><a :href="d.path">Review source</a></details>
  </template>
  <template v-else-if="slug==='measurements'">
    <label>Weight in grams <input type="number" min="0" step=".001" v-model="weight"></label>
    <label>Diameter in mm <input type="number" min="0" step=".01" v-model="diameter"></label>
    <p>Showing entries within 0.2 g and 0.5 mm of any measurements you enter.</p>
    <p v-for="[name,w,d] in coinSizes.filter(r=>(!weight||Math.abs(r[1]-Number(weight))<=.2)&&(!diameter||Math.abs(r[2]-Number(diameter))<=.5))" :key="name">{{name}} · {{w}} g · {{d}} mm</p>
    <a href="https://www.usmint.gov/learn/coins-and-medals/circulating-coins/coin-specifications">U.S. Mint specifications</a>
  </template>
  <template v-else>
    <form @submit.prevent="add">
      <label>{{sale?'Auction and lot reference':'Piece or issue'}} <input v-model="issue" required maxlength="120"></label>
      <label>{{sale?'Realized price':'Estimated value'}} <input type="number" v-model="amount" step=".01" min="0" max="1000000000" :required="slug!=='inventory'"></label>
      <label>Currency <select v-model="currency" :disabled="rows.length>0"><option v-for="c in ['USD','EUR','GBP','CAD','AUD','JPY','HKD']" :key="c">{{c}}</option></select></label>
      <button class="button primary">{{sale?'Add documented sale':'Add piece'}}</button>
    </form>
    <p v-for="(r,i) in rows" :key="i">{{r.issue}} · {{r.amount??'—'}} <button @click="rows.splice(i,1)">Remove</button></p>
    <b v-if="stats.count" aria-live="polite">{{sale?'Median sale':'Total'}} · {{currency}} {{(sale?stats.median:stats.total)?.toFixed(2)}} across {{stats.count}} entries</b>
    <p v-if="sale">Based solely on the sales you entered. Verify each source and exclude asking prices.</p>
    <a download="NumiAgent.csv" :href="csv">{{rows.length?'Export CSV':'Download blank CSV'}}</a>
  </template>
  <p>Entries stay in this tab. Reloading clears them.</p>
</div>
</template>
<style scoped>.work,form{display:grid;gap:14px;max-width:680px;justify-items:start}label,summary,button{cursor:pointer;padding:9px 0}input,select,button{padding:10px;border:1px solid #68786a;border-radius:7px;font:inherit;max-width:100%}label{max-width:100%}input[type=checkbox]{width:20px;height:20px;vertical-align:middle}summary{font-weight:bold}details{border-bottom:1px solid #c9c7ba;width:100%}.work{overflow-wrap:anywhere}</style>
