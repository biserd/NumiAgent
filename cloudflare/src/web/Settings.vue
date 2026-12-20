<script setup lang="ts">
import {getCurrentInstance} from 'vue'
const {$local:link}=getCurrentInstance()!.appContext.config.globalProperties
import { onMounted, ref } from 'vue'
import { message, request } from './api'
import Cost from './Cost.vue'
defineProps<{email:string}>()
type Session={id:string;created:number;expires:number;current:number}
const sessions=ref<Session[]>([])
const usage=ref<{resetsAt:string;meters:{action:string;used:number;limit:number}[]}|null>(null)
const labels:Record<string,string>={upload_requests:'Upload requests',ai:'Vision requests',market:'Marketplace searches'}
const error=ref('')
const confirmation=ref('')
const externalPhotoSearch=ref<boolean|null>(null)
const savingPhotoSearch=ref(false)
const stamp=(value:number)=>new Date(value*1000).toLocaleString()
async function action(fn:()=>Promise<void>){try {error.value='';await fn()}catch(e){error.value=message(e)}}
async function load(){
  const [active,meters,preference]=await Promise.all([request<Session[]>('/me/sessions'),request<typeof usage.value>('/me/usage'),
    request<{enabled:boolean}>('/me/photo-search')])
  sessions.value=active
  usage.value=meters
  externalPhotoSearch.value=preference.enabled
}
onMounted(()=>action(load))
async function logout(){await request('/me/signout','POST');location.assign(link('/app'))}
async function revoke(s:Session){await request('/me/sessions/'+s.id,'DELETE');if(s.current)location.assign(link('/app'));else await load()}
async function remove(){await request('/me','DELETE',{confirm:confirmation.value});location.assign(link('/'))}
async function setPhotoSearch(event:Event){
  const checkbox=event.target as HTMLInputElement
  const enabled=checkbox.checked
  savingPhotoSearch.value=true
  await action(async()=>{
    externalPhotoSearch.value=(await request<{enabled:boolean}>('/me/photo-search','PUT',{enabled})).enabled
  })
  checkbox.checked=!!externalPhotoSearch.value
  savingPhotoSearch.value=false
}
</script>
<template>
  <h1>{{ $t("Settings") }}</h1><p v-if="error" class="error" role="alert">{{$t(error)}}</p>
  <section class="panel"><h2>{{ $t("Account") }}</h2><p>{{ $t("Signed in as") }} {{email}}</p><button @click="action(logout)">{{ $t("Sign out") }}</button></section>
  <section class="panel"><h2>{{ $t("Active sessions") }}</h2><ul class="record-list">
    <li v-for="s in sessions" :key="s.id"><strong>{{$t(s.current?'This session':'Other session')}}</strong><small>{{ $t("Started") }} {{stamp(s.created)}} {{ $t("· Expires") }} {{stamp(s.expires)}}</small><button @click="action(()=>revoke(s))">{{ $t("Revoke session") }}</button></li>
  </ul></section>
  <section class="panel"><h2>{{ $t("Developer access") }}</h2><p>{{ $t("Create and revoke REST API keys and manage MCP connections.") }}</p>
    <a :href="$local('/app#developer')">{{ $t("Open developer access") }}</a>
  </section>
  <section class="panel" v-if="externalPhotoSearch!==null"><h2>{{ $t("Photo identification") }}</h2>
    <label class="check"><input type="checkbox" :checked="externalPhotoSearch" :disabled="savingPhotoSearch" @change="setPhotoSearch">{{ $t("Search with external photos") }}</label>
    <p>{{ $t("When enabled, NumiAgent can send tightly cropped coin photos to Syllogeum and Google Cloud Vision to look for similar coins.") }}</p>
  </section>
  <section class="panel"><h2>{{ $t("Privacy and export") }}</h2><p>{{ $t("Download your account records. Open individual photographs in the catalog to save copies.") }}</p>
    <a :href="$local('/api/v1/me/export')" download>{{ $t("Export account JSON") }}</a> · <a :href="$local('/api/v1/items/export.csv')" download>{{ $t("Export collection CSV") }}</a>
    <details><summary>{{ $t("Delete account") }}</summary><form @submit.prevent="action(remove)">
      <p>{{ $t("Deletion revokes access immediately and schedules removal of the catalog and private photographs.") }}</p>
      <label>{{ $t("Type DELETE to confirm") }}<input v-model="confirmation" autocomplete="off"></label>
      <button :disabled="confirmation!=='DELETE'">{{ $t("Delete my account") }}</button>
    </form></details>
  </section>
  <section v-if="usage" class="panel"><h2>{{ $t("Daily usage") }}</h2>
    <ul class="record-list"><li v-for="meter in usage.meters" :key="meter.action">{{$t(labels[meter.action] || meter.action)}} · {{meter.used}} {{ $t("of") }} {{meter.limit}}</li></ul>
    <p>{{ $t("Resets") }} {{new Date(usage.resetsAt).toLocaleString()}}</p>
  </section>
  <Cost/>
</template>
