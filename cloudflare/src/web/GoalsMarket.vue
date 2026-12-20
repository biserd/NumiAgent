<script setup lang="ts">
import {getCurrentInstance as vueInstance} from 'vue'
const translate=vueInstance()!.appContext.config.globalProperties.$t
import { onMounted, ref } from 'vue'
import { message, request } from './api'
const props=defineProps<{mode:'Themes'|'Marketplace';initialQuery:string}>()
const emit=defineEmits<{search:[query:string]}>()
type Rule = {label:string;ruler:string;issuer:string;type?:string;reference:string;metal:string;year:string;denomination:string;source?:string;aliases:string[];series?:string;dateFrom?:number;dateTo?:number}
type Slot=Rule & {slotKey:string;query:string;owned:{id:string;title:string}[]}
type GapCheck={paused:boolean;checkedAt?:string;status?:string;lots?:{title:string;url:string;label:string;closesAt?:string}[]}
type Theme={id:string;name:string;owned:number;slots:Slot[];missing:Slot[];percent:number;emailNewLots?:boolean;auctionChecksAvailable?:boolean;auctionChecks?:Record<string,GapCheck>;
  priorities:{label:string;reason:string}[];missingReferences:number}
type Listing={url:string;title:string;description?:string;state:string;closesAt?:string;verifiedAt?:string;price?:{kind:string;amount:number;currency:string;premium?:number}}
const shells=ref<{id:string;name:string}[]>([])
const active=ref<Theme|null>(null)
const goal=ref('')
const name=ref('')
const editing=ref(false)
const rules=ref<Rule[]>([])
const blank=()=>({label:'',ruler:'',issuer:'',reference:'',metal:'',year:'',denomination:'',aliases:[]})
const query=ref(props.initialQuery)
const seen=ref<{query:string;status:string;retrievedAt:string;results:Listing[];coverage:{domains:string[];status:string;provider:string}[]}|null>(null)
const watches=ref<{id:string;query:string;alert:number;checked:number|null;slotKey?:string;themeId?:string;theme?:string;state?:string}[]>([])
const emailAvailable=ref(false)
const gapWatch=(slot:Slot)=>watches.value.find(w=>w.themeId===active.value?.id && w.slotKey===slot.slotKey)
const checkFor=(slot:Slot)=>active.value?.auctionChecks?.[slot.slotKey]
async function toggleChecklistEmail() {
  const list=active.value
  if(!list)return
  await request('/watchlists/themes/'+list.id+'/email','PUT',{enabled:!list.emailNewLots})
  await open(list.id)
}
async function saveGap(slot:Slot,email?:boolean) {
  await request('/watchlists/gap','POST',{themeId:active.value?.id,slotKey:slot.slotKey,alert:email})
  if(active.value) await open(active.value.id)
  note.value='Auction watch saved.'
}
async function unwatch(id:string) {
  await request('/watchlists/'+id,'DELETE')
  if(active.value) await open(active.value.id);else await loadWatches()
}
const alert=ref(false)
const error=ref('')
const note=ref('')
const busy=ref(false)
const ruleFields=[['label','Slot label'],['ruler','Ruler'],['issuer','Issuer'],['reference','Catalog reference'],['metal','Metal'],['denomination','Denomination'],['year','Exact year text'],['series','Series']] as const
async function action(fn:()=>Promise<void>){
  error.value='';note.value='';busy.value=true
  try{await fn()}catch(e){error.value=message(e)}
  finally{busy.value=false}
}
async function load(){shells.value=await request('/themes')}
async function open(id:string){active.value=await request('/themes/'+id);editing.value=false;await loadWatches()}
async function preview(){
  const value=await request<{name:string;slots:Rule[];status:string}>('/themes/preview','POST',{goal:goal.value})
  active.value=null;name.value=value.name;rules.value=value.slots.length ? value.slots:[blank()];editing.value=true
  if(value.status==='manual_required') note.value='Add the matching rules for this goal.'
  if(value.status==='suggested') note.value='AI drafted these rules. Check the names, dates, and coverage against your references before saving.'
}
function create(){
  active.value=null;name.value='';rules.value=[blank()];editing.value=true
}
function edit(){
  if(!active.value)return
  name.value=active.value.name;rules.value=active.value.slots.map(({owned:_owned,...rule})=>({...rule}));editing.value=true
}
async function save(){
  const payload={name:name.value,slots:rules.value.map(rule=>({...rule,source:rule.source || undefined,type:rule.type || undefined,
    dateFrom:typeof rule.dateFrom==='number'?rule.dateFrom:undefined,dateTo:typeof rule.dateTo==='number'?rule.dateTo:undefined}))}
  const id=active.value?.id
  if(id) {await request('/themes/'+id,'PUT',payload);await open(id)}
  else {const created=await request<{id:string}>('/themes','POST',payload);await open(created.id)}
  await load()
}
async function remove(){
  if(!active.value || !confirm(translate('Delete this theme?')))return
  await request('/themes/'+active.value.id,'DELETE')
  active.value=null;await load()
}
async function search(){
  seen.value=await request('/market/search?q='+encodeURIComponent(query.value))
}
async function loadWatches(){watches.value=await request('/watchlists')}
async function watch(){
  await request('/watchlists','POST',{query:query.value,alert:alert.value})
  note.value='Search saved.';await loadWatches()
}
onMounted(()=>action(async()=>{
  if(props.mode==='Themes') await load()
  else {await loadWatches();if(query.value) await search()}
  emailAvailable.value=(await request<{emailAlerts:boolean}>('/market/capabilities')).emailAlerts
}))
</script>
<template>
  <template v-if="mode==='Themes'">
    <div class="section-heading"><div><h1>{{ $t("Collection themes") }}</h1><p>{{ $t("Choose the pieces you’re collecting and track the gaps.") }}</p></div><button @click="create">{{ $t("Create manually") }}</button></div>
    <p v-if="error" class="error" role="alert">{{$t(error)}}</p><p v-if="note" role="status">{{note}}</p>
    <form class="panel inline" @submit.prevent="action(preview)">
      <label>{{ $t("Describe your goal") }}<input required maxlength="400" v-model="goal" :placeholder="$t('A silver coin from each first-century Roman emperor')"></label>
      <button class="primary" :disabled="busy">{{ $t("Preview checklist") }}</button>
    </form>
    <p>{{ $t("Try first-century Roman emperors or Bank of Canada 1935 banknotes for sourced templates. Other requests can use Workers AI to draft rules for review.") }}</p>
    <div class="actions"><button v-for="theme in shells" :key="theme.id" @click="action(()=>open(theme.id))">{{theme.name}}</button></div>
    <form v-if="editing" class="panel" @submit.prevent="action(save)">
      <h2>{{ $t("Checklist rules") }}</h2><label>{{ $t("Theme name") }}<input v-model="name" required maxlength="100"></label>
      <fieldset v-for="(rule,index) in rules" :key="index"><legend>{{ $t("Slot") }} {{index+1}}</legend>
        <div class="form-grid"><label v-for="[key,label] in ruleFields" :key="key">{{$t(label)}}<input v-model="rule[key]" :required="key==='label'"></label>
          <label>{{ $t("Type") }}<select v-model="rule.type"><option :value="undefined">{{ $t("Any") }}</option><option value="coin">{{ $t("Coin") }}</option><option value="banknote">{{ $t("Banknote") }}</option></select></label>
          <label>{{ $t("Start year (negative for BCE)") }}<input v-model.number="rule.dateFrom" type="number" min="-9999" max="9999"></label>
          <label>{{ $t("End year (negative for BCE)") }}<input v-model.number="rule.dateTo" type="number" min="-9999" max="9999"></label>
          <label>{{ $t("Source URL") }}<input v-model="rule.source" type="url"></label></div>
        <button type="button" @click="rules.splice(index,1)" :disabled="rules.length<2">{{ $t("Remove slot") }}</button>
      </fieldset>
      <div class="actions"><button type="button" @click="rules.push(blank())" :disabled="rules.length>=100">{{ $t("Add a slot") }}</button><button class="primary" :disabled="busy">{{ $t("Save theme") }}</button><button type="button" @click="editing=false">{{ $t("Cancel editing") }}</button></div>
    </form>
    <section v-else-if="active" class="panel">
      <div class="section-heading"><div><h2>{{active.name}}</h2><p>{{active.owned}} {{ $t("of") }} {{active.slots.length}} {{ $t("slots filled ·") }} {{active.percent}}%</p></div><div class="actions"><button @click="edit">{{ $t("Edit theme") }}</button><button @click="action(remove)">{{ $t("Delete theme") }}</button></div></div>
      <progress :value="active.owned" :max="active.slots.length" :aria-label="$t('Theme progress')"></progress>
      <p>{{ $t("Missing items are checked for auction lots automatically. Checks pause when you fill a slot.") }}</p>
      <button v-if="emailAvailable || active.emailNewLots" :disabled="busy" @click="action(toggleChecklistEmail)">{{active.emailNewLots?'Turn off checklist emails':'Email me new lots for this checklist'}}</button>
      <p v-if="active.missingReferences">{{active.missingReferences}} {{ $t("matching specimens need a catalog reference.") }}</p>
      <section v-if="active.priorities.length">
        <h3>{{ $t("Start with these gaps") }}</h3>
        <ul class="record-list"><li v-for="(entry,index) in active.priorities" :key="index"><strong>{{entry.label}}</strong><small>{{$t(entry.reason)}}</small></li></ul>
      </section>
      <ul class="record-list">
        <li v-for="(slot,index) in [...active.missing,...active.slots.filter(s=>s.owned.length)]" :key="index">
          <strong>{{slot.label}}</strong>
          <span>{{slot.owned.length ? slot.owned.map(item=>item.title).join(', ') :'Missing'}}</span>
          <small v-if="slot.owned.length>1">{{slot.owned.length}} {{ $t("specimens match this slot") }}</small>
          <a v-if="slot.source" :href="$local(slot.source)" target="_blank" rel="noopener noreferrer">{{ $t("Reference ↗") }}</a>
          <div v-if="!slot.owned.length" class="actions">
            <button :disabled="busy" @click="emit('search',slot.query)">{{ $t("Search auctions") }}</button>
            <button v-if="checkFor(slot)?.paused" :disabled="busy" @click="action(()=>saveGap(slot,!!active?.emailNewLots))">{{ $t("Resume auction checks") }}</button>
            <button v-else-if="gapWatch(slot)" :disabled="busy" @click="action(()=>unwatch(gapWatch(slot)!.id))">{{ $t("Pause this watch") }}</button>
          </div>
          <template v-if="!slot.owned.length">
            <small v-if="checkFor(slot)?.paused">{{ $t("Auction checks paused") }}</small>
            <small v-else-if="active.auctionChecksAvailable===false || checkFor(slot)?.status==='unavailable'">{{ $t("Auction source unavailable. We’ll check again.") }}</small>
            <small v-else-if="!checkFor(slot)?.checkedAt">{{ $t("Waiting for the first automatic check") }}</small>
            <template v-else><small>{{ $t("Checked") }} {{new Date(checkFor(slot)!.checkedAt!).toLocaleString()}}</small>
              <small v-if="!checkFor(slot)?.lots?.length">{{ $t("No matching lots found") }}</small>
              <a v-for="lot in checkFor(slot)?.lots" :key="lot.url" :href="$local(lot.url)" target="_blank" rel="noreferrer">{{lot.title}} · {{lot.label}}</a>
            </template>
          </template>
        </li>
      </ul>
    </section>
  </template>
  <template v-else>
    <h1>{{ $t("Marketplace") }}</h1><p>{{ $t("Search approved sources for a type, ruler, or catalog reference.") }}</p>
    <p v-if="error" class="error" role="alert">{{$t(error)}}</p><p v-if="note" role="status">{{note}}</p>
    <section class="panel">
      <form class="inline" @submit.prevent="action(search)"><label>{{ $t("Auction search") }}<input v-model.trim="query" type="search" required minlength="2" maxlength="180" :placeholder="$t('e.g. Trajan silver denarius')"></label><button class="primary" :disabled="busy">{{$t(busy?'Searching…':'Search auctions')}}</button></form>
      <div class="actions"><button :disabled="query.length<2 || busy" @click="action(watch)">{{ $t("Save search") }}</button><label class="check"><input v-model="alert" type="checkbox">{{ $t("Email me when an approved feed reports a new active lot") }}</label></div>
    </section>
    <section v-if="seen" class="panel">
      <h2>{{ $t("Search results") }}</h2>
      <p v-if="seen.status==='unavailable'" role="status">{{ $t("Marketplace coverage is unavailable.") }}</p>
      <div class="actions"><a :href="$local('https://www.ebay.com/sch/i.html?LH_Auction=1&amp;_nkw='+encodeURIComponent(seen.query))" target="_blank" rel="noreferrer">{{ $t("Search eBay auctions ↗") }}</a>
        <a :href="$local('https://www.biddr.com/search?s='+encodeURIComponent(seen.query))" target="_blank" rel="noreferrer">{{ $t("Search biddr ↗") }}</a></div>
      <p v-if="seen.status==='insufficient_verified_coverage'" role="status">{{ $t("No active lots verified by the queried sources. Check any discovery links with the seller.") }}</p>
      <p>{{ $t("Retrieved") }} {{new Date(seen.retrievedAt).toLocaleString()}}</p>
      <small v-for="provider in seen.coverage" :key="provider.provider">{{provider.provider}} · {{$t(provider.status)}} · {{$t(provider.domains.join(', '))}}<br></small>
      <ul class="record-list"><li v-for="entry in seen.results" :key="entry.url">
        <a :href="$local(entry.url)" target="_blank" rel="noopener noreferrer">{{entry.title}} ↗</a><span>{{$t(entry.state==='unknown'?'Status unverified':entry.state)}}</span>
        <small v-if="entry.closesAt">{{ $t("Closes") }} {{new Date(entry.closesAt).toLocaleString()}}</small>
        <small v-if="entry.verifiedAt">{{ $t("Verified") }} {{new Date(entry.verifiedAt).toLocaleString()}}</small>
        <small v-if="entry.price">{{$t(entry.price.kind.replace('_',' '))}} · {{entry.price.currency}} {{entry.price.amount}}{{$t(entry.price.premium==null?'':' + '+entry.price.premium+'% premium')}}</small>
        <p v-if="entry.description">{{entry.description}}</p>
      </li></ul>
    </section>
    <section class="panel"><h2>{{ $t("Saved searches") }}</h2>
      <p v-if="!watches.length">{{ $t("No saved searches yet.") }}</p>
      <ul class="record-list"><li v-for="w in watches" :key="w.id"><strong>{{w.query}}</strong>
        <small v-if="w.theme">{{w.theme}} · {{$t(w.state==='filled'?'Paused · slot filled':w.state==='rule_changed'?'Paused · checklist rule changed':'Still missing')}}</small>
        <small>{{$t(w.alert?'Email alerts enabled':'Search only')}}{{w.checked?' · Last check '+new Date(w.checked*1000).toLocaleString():''}}</small>
        <div class="actions"><button @click="query=w.query;action(search)">{{ $t("Run search") }}</button><button @click="action(async()=>{await request('/watchlists/'+w.id,'DELETE');await loadWatches()})">{{ $t("Remove search") }}</button></div>
      </li></ul>
    </section>
  </template>
</template>
