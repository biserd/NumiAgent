<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { trackMarketing } from './launch'
import { measure } from './growthEvents'
const {spanish,firstPartyOnly}=defineProps<{spanish?:boolean;firstPartyOnly?:boolean}>()

const storageKey='numiagent.analytics'
type Choice='allow'|'decline'
type AnalyticsWindow={dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;[key: `ga-disable-${string}`]:boolean|undefined}
const measurementId=ref('')
const open=ref(false)

function start(id:string) {
  measure()
  if (firstPartyOnly) return
  const target=window as unknown as AnalyticsWindow
  target[`ga-disable-${id}`]=false
  if (target.gtag) {
    target.gtag('consent','update',{analytics_storage:'granted'})
    return
  }
  const dataLayer=target.dataLayer ??= []
  target.gtag=function(){ dataLayer.push(arguments) }
  target.gtag('consent','default',{
    analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'
  })
  target.gtag('js',new Date())
  target.gtag('config',id,{
    page_location:location.origin+location.pathname,
    page_referrer:document.referrer ? new URL(document.referrer).origin : '',
    allow_google_signals:false,allow_ad_personalization_signals:false
  })
  const script=document.createElement('script')
  script.async=true
  script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id)
  document.head.appendChild(script)
}

function choose(choice:Choice) {
  try { localStorage.setItem(storageKey,choice) } catch { /* A blocked storage API still allows a choice for this page. */ }
  open.value=false
  if (choice==='allow') start(measurementId.value)
  else {
    try {sessionStorage.removeItem('numiagent.guide-test');sessionStorage.removeItem('numiagent.growth.article');sessionStorage.removeItem('numiagent.growth.channel')} catch { /* Storage disabled */ }
    const target=window as unknown as AnalyticsWindow
    target[`ga-disable-${measurementId.value}`]=true
    target.gtag?.('consent','update',{analytics_storage:'denied'})
    for(const cookie of document.cookie.split(';')) {
      const name=cookie.split('=')[0]?.trim()
      if (name==='_ga' || name?.startsWith('_ga_')) {
        document.cookie=name+'=; Max-Age=0; Path=/; Secure'
        document.cookie=name+'=; Max-Age=0; Path=/; Domain='+location.hostname+'; Secure'
      }
    }
  }
}

function trackLink(event:MouseEvent) {
  if (event.type==='auxclick' && event.button!==1) return
  const link=event.target instanceof Element ? event.target.closest('a[data-marketing-event]') : null
  const name=link?.getAttribute('data-marketing-event')
  if(name==='app_store_click') measure('store_click')
  if (name==='inventory_download' || name==='app_store_click' || name==='web_catalog_click') trackMarketing(name)
}

onMounted(()=>{
  const id=document.querySelector<HTMLMetaElement>('meta[name="numiagent-ga4"]')?.content
  if (!firstPartyOnly && (!id || !/^G-[A-Z0-9]+$/.test(id))) return
  measurementId.value=id??'local'
  document.addEventListener('click',trackLink)
  document.addEventListener('auxclick',trackLink)
  let saved:string|null=null
  try { saved=localStorage.getItem(storageKey) } catch { /* Without storage ask again on the next page. */ }
  if (saved==='allow') start(measurementId.value)
  else open.value=!firstPartyOnly && saved!=='decline'
})
onUnmounted(()=>{
  document.removeEventListener('click',trackLink)
  document.removeEventListener('auxclick',trackLink)
})
</script>

<template>
  <button v-if="measurementId" type="button" class="analytics-preferences" :aria-expanded="open"
    @click="open=!open">{{$t(spanish?'Preferencias de análisis':'Analytics preferences')}}</button>
  <section v-if="open" class="analytics-choice" :aria-label="$t('Website analytics')">
    <p>{{$t(spanish?'¿Permites contar visitas y acciones con Google Analytics en las páginas públicas y medir el uso del escáner sin enviar fotos ni datos de las piezas a análisis?':'Allow Google Analytics on public marketing pages and anonymous NumiAgent usage counts, including scan outcomes? Analytics excludes photos and item details.')}}</p>
    <div class="analytics-actions">
      <button type="button" @click="choose('decline')">{{$t(spanish?'Rechazar':'Decline')}}</button>
      <button type="button" class="primary" @click="choose('allow')">{{$t(spanish?'Permitir análisis':'Allow analytics')}}</button>
    </div>
  </section>
</template>

<style scoped>
.analytics-preferences { padding:0; border:0; background:none; color:inherit; text-decoration:underline; min-height:2rem }
.analytics-choice { position:fixed; z-index:20; bottom:1rem; right:1rem; width:min(22rem,calc(100vw - 2rem));
  padding:1rem; background:#f9f5e9; color:#191713; border:1px solid #c6bda9; border-radius:.75rem;
  box-shadow:0 6px 24px #19171326 }
.analytics-choice p { margin:0 0 .75rem }
.analytics-actions { display:flex; flex-wrap:wrap; gap:.5rem }
</style>
