<script setup lang="ts">
import { computed,ref } from 'vue'
import { appStoreUrl } from './launch'
import { measure } from './growthEvents'
import { offerTerms,type Offer } from '../shared/growth'

const {es,available,offer,campaign}=defineProps<{es:boolean;available:boolean;offer?:Offer;campaign?:string}>()
import {getCurrentInstance} from 'vue'
import {localized} from '../shared/locale'
const {$lang,$t:translate}=getCurrentInstance()!.appContext.config.globalProperties
const t=(en:string,spanish:string)=>$lang==='es'?spanish:translate(en)
const photos=ref<string[]>([])
type Match={title:string;issuer:string;denomination:string;year:string;type:string}
const matches=ref<Match[]>([])
const chosen=ref<Match>()
const busy=ref(false),notice=ref(''),card=ref(''),dismissed=ref(false)
const terms=computed(()=>dismissed.value?undefined:offerTerms(offer,!!chosen.value,es?'es':'en'))
const file=ref<HTMLInputElement>()
const started=()=>performance.now()
const retry=t('Try a sharper photo in even light.','Prueba con una foto más nítida y luz uniforme.')
async function prepare(input:File){
  if(input.size>15*1024*1024||!/^image\/(jpeg|png|webp|heic|heif)$/.test(input.type)) throw Error()
  const image=await createImageBitmap(input)
  try{
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1350/Math.max(image.width,image.height))
    canvas.width=Math.round(image.width*scale)
    canvas.height=Math.round(image.height*scale)
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    for(const quality of [.86,.72,.55]){
      const data=canvas.toDataURL('image/jpeg',quality)
      if(data.startsWith('data:image/jpeg;') && data.length<=1400000) return data
    }
    throw Error()
  } finally { image.close() }
}
function clearResult(){
  matches.value=[]
  chosen.value=undefined
  card.value=''
  notice.value=''
}
async function pick(event:Event){
  const field=event.target as HTMLInputElement
  const files=Array.from(field.files??[])
  field.value=''
  if(!files.length||busy.value) return
  clearResult()
  if(files.length+photos.value.length>2){notice.value=t('Choose up to two photos of one piece.','Elige hasta dos fotos de una pieza.');return}
  busy.value=true
  try{
    const next:string[]=[]
    for(const item of files) next.push(await prepare(item))
    photos.value.push(...next)
  }catch{notice.value=t('Use a readable JPG, PNG or WebP under 15 MB.','Usa una imagen JPG, PNG o WebP de menos de 15 MB.')}
  finally{busy.value=false}
}
async function identify(){
  if(!photos.value.length||busy.value) return
  clearResult()
  busy.value=true
  measure('scan_start')
  try{
    const res=await fetch('/api/v1/growth/identify',{method:'POST',credentials:'omit',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(55000),
      body:JSON.stringify({photos:photos.value.map(uri=>uri.split(',')[1])})})
    if(res.status===429){
      notice.value=t('Free scan limit reached. Try again tomorrow or use offline scanning in the app.',
        'Se alcanzó el límite. Vuelve mañana o escanea sin conexión en la app.')
      measure('scan_error')
      return
    }
    if(!res.ok) throw Error()
    matches.value=(await res.json() as {matches:Match[]}).matches
    if(!matches.value.length){
      notice.value=t('Needs review. ','Necesita revisión. ')+retry
      measure('scan_empty')
    }else{
      measure('scan_result')
      if(started()<=60000) measure('scan_fast')
    }
  }catch{notice.value=t('Scan unavailable. Your selection is still here. Try again.','Búsqueda no disponible. Tus fotos siguen aquí. Vuelve a intentarlo.');measure('scan_error')}
  finally{busy.value=false}
}
async function confirmMatch(match:Match){
  chosen.value=match
  measure('scan_confirm')
  // Generate from a narrow vocabulary. Never draw uploaded pixels, serials, OCR or free text.
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=660
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#142c28'
  ctx.fillRect(0,0,1080,660)
  ctx.strokeStyle='#dabb7d'
  ctx.lineWidth=3
  ctx.strokeRect(28,28,1024,604)
  ctx.fillStyle='#dabb7d'
  ctx.font='32px Georgia'
  ctx.fillText('NumiAgent   /   '+t('SECOND OPINION','SEGUNDA OPINIÓN'),80,117)
  const kind=match.type==='coin'?t('Coin','Moneda'):t('Banknote','Billete')
  const year=/^\d{4}$/.test(match.year)?match.year:''
  const denomination=/^(?:one |five |ten |twenty |half |quarter |\d{1,3} )?(?:quarter|penny|dime|nickel|dollars?|cents?|euros?|pesos?|denarius|obol|francs?|pounds?)$/i.test(match.denomination)?match.denomination:''
  ctx.fillStyle='#fff4dc'
  ctx.font='88px Georgia'
  ctx.fillText([denomination||kind,year].filter(Boolean).join(' · '),76,298,920)
  ctx.font='42px Georgia'
  ctx.fillText(t('Tentative ID. Do you agree?','Identificación provisional. ¿Coincides?'),80,412,905)
  ctx.fillStyle='#dabb7d'
  ctx.font='30px sans-serif'
  ctx.fillText('numiagent.com'+localized('/scan',$lang)+'?via=card',80,560)
  try{
    const qr=await import('qrcode')
    const code=document.createElement('canvas')
    await qr.default.toCanvas(code,'https://numiagent.com'+(es?'/es/identificar':'/scan')+'?via=card',{width:196,margin:4})
    ctx.drawImage(code,811,396)
  }catch{ /* Retain the readable link if the optional QR chunk is unavailable. */ }
  if(chosen.value!==match||!photos.value.length)return
  card.value=canvas.toDataURL('image/png')
  if(terms.value) measure('offer_view')
}
</script>
<template>
  <div class="scanner">
    <section class="panel">
      <input ref="file" hidden type="file" accept="image/*" multiple @change="pick" :disabled="busy">
      <div v-if="photos.length" class="previews">
        <figure v-for="(uri,i) in photos" :key="i">
          <img :src="uri" :alt="$t(t('Selected photo ','Foto elegida ')+(i+1))">
          <button :disabled="busy" @click="photos.splice(i,1);clearResult()">{{t('Remove','Quitar')}} {{i+1}}</button>
        </figure>
      </div>
      <button v-if="photos.length<2" :class="{primary:!photos.length}" :disabled="busy" @click="file?.click()">
        {{photos.length?t('Add the other side','Añadir la otra cara'):t('Choose photos','Elegir fotos')}}
      </button>
      <p>{{t('Use one piece per scan. Crop out people, labels and personal details. Up to three free scans a day while capacity lasts.',
        'Una pieza por búsqueda. Recorta personas, etiquetas y datos personales. Hasta tres búsquedas gratuitas al día según disponibilidad.')}}</p>
      <p v-if="photos.length">{{t('Identify sends the photos shown to NumiAgent and Cloudflare Workers AI. This tool does not save photos or results.',
        'Al identificar, se envían las fotos mostradas a NumiAgent y Cloudflare Workers AI. Esta herramienta no guarda fotos ni resultados.')}}</p>
      <button v-if="photos.length&&!matches.length" class="primary" :disabled="busy" @click="identify">{{t('Identify','Identificar')}}</button>
      <div role="status">{{busy?t('Working…','Procesando…'):notice}}</div>
      <section v-if="matches.length" aria-live="polite">
        <h2>{{t('Possible matches','Posibles coincidencias')}}</h2>
        <p>{{t('Check the details against your piece. A suggestion cannot verify authenticity or price.','Compara los datos con tu pieza. Una sugerencia no verifica la autenticidad ni el precio.')}}</p>
        <div v-for="(m,i) in matches" :key="i" class="match">
          <strong>{{m.title}}</strong>
          <p>{{[m.issuer,m.denomination,m.year].filter(Boolean).join(' · ')}}</p>
          <button @click="confirmMatch(m)">{{t('Looks right · Preview card','Coincide · Ver tarjeta')}}</button>
        </div>
      </section>
      <template v-if="card">
        <img :src="card" :alt="$t(t('Provisional identification card','Tarjeta provisional'))">
        <p>{{t('The card excludes photos, serial numbers and collection details.','Sin fotos, números de serie ni datos de tu colección.')}}</p>
        <a :href="$local(card)" download="NumiAgent.png" class="button primary" @click="measure('card_download')">{{t('Download card','Descargar tarjeta')}}</a>
      </template>
      <section v-if="terms && offer">
        <h2>{{offer.benefit}}</h2><p>{{terms}}</p>
        <p>{{t('Scanning stays free.','Escanear sigue siendo gratis.')}}</p>
        <a :href="$local(offer.checkout)" class="button primary" @click="measure('checkout_start')">{{offer.benefit}}</a>
        <a :href="$local(offer.manage)">{{t('Manage or cancel','Gestionar o cancelar')}}</a>
        <button @click="dismissed=true;measure('offer_dismiss')">{{t('Continue free','Seguir gratis')}}</button>
      </section>
      <button v-if="photos.length" :disabled="busy" @click="clearResult();photos=[]">{{t('Clear photos and results','Borrar fotos y resultados')}}</button>
    </section>
    <aside>
      <h2>{{t('Keep your photos offline','Guarda tus fotos sin conexión')}}</h2>
      <p>{{t('Scan on your iPhone or iPad and keep both sides together in a private collection. No email needed.',
        'Escanea en tu iPhone o iPad y guarda ambas caras en una colección privada. No necesitas correo electrónico.')}}</p>
      <a v-if="available" :href="$local(campaign||appStoreUrl)" class="button" @click="measure('store_click')">{{t('Download on the App Store','Descargar en el App Store')}}</a>
      <a :href="$local(es?'/es':'/identify-coin-from-photo')">{{t('Tips for clearer photos','Cómo funciona')}}</a>
    </aside>
  </div>
</template>
<style scoped>
.scanner{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:36px;align-items:start;overflow-wrap:anywhere}
.scanner input[hidden]{display:none}
.scanner h2{font-size:2.2rem}
.scanner p{color:var(--muted)}
.scanner button,.scanner a{margin:10px 12px 4px 0}
.scanner aside a{display:flex}
.scanner section>*+*,.scanner aside>*+*{margin-top:12px}
.match{border-top:1px solid var(--line);padding:16px 0}
.previews{display:flex;gap:12px}
.previews figure{flex:1}
.previews img{height:180px;object-fit:contain;width:100%}
@media(max-width:720px){.scanner{grid-template-columns:minmax(0,1fr)}}
</style>
