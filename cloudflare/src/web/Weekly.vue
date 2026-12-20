<script setup lang="ts">
import {onMounted,ref,onUnmounted} from 'vue'
import {mountChallenge} from './challenge'
import {request,message} from './api'
const {available}=defineProps<{available?:boolean}>()
const interest=ref('both'),email=ref(''),status=ref(''),busy=ref(false),code=ref(''),action=ref('')
const proof=ref(''),consent=ref(false),root=ref<HTMLElement>(),ready=ref(false)
let widget:Awaited<ReturnType<typeof mountChallenge>>=null
onMounted(async()=>{
  const link=location.hash.match(/^#(manage|confirm)=([a-f0-9]{64})$/)
  if(link){action.value=link[1];proof.value=link[2];history.replaceState(null,'',location.pathname);return}
  if(!available){action.value='done';status.value='New subscriptions are currently closed.';return}
  try{
    const cfg=await request<{local:boolean;turnstile:string}>('/auth/config')
    if(cfg.local)ready.value=true
    else if(root.value)widget=await mountChallenge(root.value,cfg.turnstile,'weekly',v=>{code.value=v;ready.value=!!v})
  }catch(e){status.value=message(e)}
})
onUnmounted(()=>widget?.remove())
async function apply(event:string){
  busy.value=true
  try{
    if(event==='join')await request('/weekly/join','POST',{email:email.value,interest:interest.value,challenge:code.value,consent:consent.value})
    else await request('/weekly/manage','POST',{action:event,proof:proof.value,interest:interest.value})
    status.value=event==='join'?'Check your inbox for confirmation.':event==='unsubscribe'?'You’re unsubscribed.':event==='confirm'?'You’re subscribed.':'Preferences saved.'
    if(event!=='preferences')action.value='done'
  }catch(e){status.value=message(e);widget?.reset()}
  finally{busy.value=false}
}
</script>
<template>
<form @submit.prevent="apply(action==='manage'?'preferences':action||'join')">
  <template v-if="!action">
    <label>{{ $t("Email") }} <input type="email" required v-model="email" autocomplete="email"></label>
    <label><input type="checkbox" required v-model="consent"> {{ $t("Send me four welcome emails over two weeks, then one email a week. I can unsubscribe at any time.") }}</label>
    <p>{{ $t("Confirm by email to join. Resend handles delivery. Our shared email system also routes delivery and bounce details, including addresses and subject lines, to aitracker.run. Your collection stays separate.") }}</p>
    <div ref="root"></div>
  </template>
  <label v-if="!action||action==='manage'">{{ $t("Interests") }}
    <select v-model="interest"><option value="both">{{ $t("Coins and banknotes") }}</option><option value="coins">{{ $t("Coins") }}</option><option value="banknotes">{{ $t("Banknotes") }}</option></select>
  </label>
  <button v-if="action!=='done'" type="submit" class="button primary" :disabled="busy||(!action&&!ready)">
    {{$t(action==='manage'?'Update preferences':action==='confirm'?'Confirm subscription':'Send confirmation email')}}
  </button>
  <button v-if="action==='manage'" type="button" :disabled="busy" @click="apply('unsubscribe')">{{ $t("Unsubscribe") }}</button>
  <p role="status">{{$t(status)}}</p>
</form>
</template>
<style scoped>form{display:grid;gap:20px;max-width:530px}select,input,button{padding:12px;font:inherit;max-width:100%}</style>
