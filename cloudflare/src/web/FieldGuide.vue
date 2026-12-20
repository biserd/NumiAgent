<script setup lang="ts">
import type { GrowthPage } from '../shared/growth'
import { categories } from '../shared/guideLabels'
import { appStoreUrl } from './launch'
import FreeScan from './FreeScan.vue'
import ImprovedLead from './ImprovedLead.vue'
import GuideStudy from './GuideStudy.vue'
import Weekly from './Weekly.vue'
import CollectorTools from './CollectorTools.vue'
import AnalyticsPreference from './AnalyticsPreference.vue'
import SiteNav from './SiteNav.vue'
import { measure } from './growthEvents'
import { onMounted,ref } from 'vue'
import { assignment } from './growthEvents'
const {page,path,available}=defineProps<{page:GrowthPage;path:string;available:boolean}>()
const es=page.language==='es'
const scan=path==='/scan'||path==='/es/identificar'||path.endsWith('-identifier')
const g=page.guide
const article=page.comparison
const labels=g?categories[g.category]:null
const button=ref('Try a free scan')
onMounted(async()=>{
  if(path!=='/weekly')measure()
  if(g?.category==='us-coins')button.value=await assignment(path)??button.value
})
</script>
<template>
  <div class="public-page">
    <header class="guide-nav wrap">
      <a class="brand" :href="$local(es?'/es':'/')"><img src="/mark.svg" width="36" height="36" alt="">Numi<span>Agent</span></a>
      <a v-if="!es && path!=='/reference'" :href="$local('/reference')">{{ $t("Field guide") }}</a>
      <LanguagePicker/>
      <a v-if="!scan" class="button gold" :href="$local(es?'/es/identificar':'/scan')">{{$t(es?'Identificar gratis':button)}}</a>
    </header>
    <main class="information">
      <div class="wrap guide">
        <nav v-if="page.crumbs.length" :aria-label="$t(es?'Ruta':'Breadcrumb')">
          <template v-for="(c,i) of page.crumbs" :key="c.href">
            <span v-if="i" aria-hidden="true"> / </span>
            <a v-if="i+1<page.crumbs.length" :href="$local(c.href)">{{$t(c.label)}}</a><span v-else aria-current="page">{{$t(c.label)}}</span>
          </template>
        </nav>
        <div class="intro" :class="{illustrated:g?.image||path==='/es'}">
          <div>
            <p v-if="g && labels" class="eyebrow">{{$t(labels[0])}} · {{$t(g.denomination)}} · {{$t(g.period)}}</p>
            <h1>{{$t(page.title)}}</h1>
            <p>{{$t(page.description)}}</p>
            <a v-if="path==='/es' && available" class="button primary" :href="$local(page.campaign||appStoreUrl)" @click="measure('store_click')">{{ $t("Descargar en el App Store") }}</a>
          </div>
          <figure v-if="g?.image">
            <img :src="'/reference/images/'+g.image.digest+'.png'" width="500" height="500" :alt="$t(g.image.alt)">
            <figcaption><a :href="$local(g.image.source)">{{g.image.credit}}</a> · {{g.image.license}}</figcaption>
          </figure>
          <img v-else-if="path==='/es'" src="/launch-media/iphone-ipad.jpg" width="1100" height="880" :alt="$t('Galería y ficha de NumiAgent en el iPhone y el iPad')">
        </div>
        <ImprovedLead v-if="page.revision" :revision="page.revision"/>
        <FreeScan v-if="scan" :es="es" :available="available" :campaign="page.campaign"/>
        <Weekly v-else-if="path==='/weekly'" :available="page.weekly"/>
        <CollectorTools v-else-if="path.startsWith('/tools/')" :page="page" :path="path"/>
        <article v-else-if="article">
          <p class="eyebrow">{{ $t("Reviewed") }} {{$t(page.reviewed)}}</p>
          <GuideStudy v-if="article.research" :guide="article.research" references/>
          <section v-for="part of article.sections" :key="part.label">
            <h2>{{$t(part.label)}}</h2>
            <div class="compare">
              <div v-for="(ref,i) in article.guides" :key="ref.path">
                <h3><a :href="$local(ref.path)">{{$t(ref.keyword)}}</a></h3>
                <p>{{$t(i===0?part.left:part.right)}}</p>
              </div>
            </div>
          </section>
          <section><h2>{{ $t("Try it on your coin") }}</h2><p>{{$t(article.method)}}</p>
            <a class="button primary" :href="$local('/scan')">{{ $t("Check my coin from photos") }}</a></section>
          <section><h2>{{ $t("Sources for each identification") }}</h2>
            <div class="compare"><div v-for="ref in article.guides" :key="ref.path"><h3>{{$t(ref.keyword)}}</h3>
              <p v-for="s of ref.sources" :key="s.url"><a :href="$local(s.url)">{{s.name}}</a></p></div></div></section>
        </article>
        <template v-else-if="g && labels">
          <div class="read">
            <GuideStudy v-if="g.study" :guide="g"/>
            <template v-else>
              <section v-for="(para,i) in [g.front,g.back,g.check]" :key="i">
                <h2>{{$t(labels[i+1])}}</h2><p>{{$t(para)}}</p>
              </section>
            </template>
            <section>
              <h2>{{ $t("Compare your") }} {{$t(g.category==='banknotes'?'note':'coin')}}</h2>
              <p>{{ $t("Check the suggestion against the design above. If a detail is unclear, keep it open for review.") }}</p>
              <a class="button primary" :href="$local('/scan')">{{ $t("Identify from photos") }}</a>
              <a v-if="available" :href="$local(page.campaign||appStoreUrl)" data-marketing-event="app_store_click">{{ $t("Save a collection on iPhone or iPad") }}</a>
            </section>
            <section><h2>{{ $t("Sources") }}</h2><p v-for="(s,i) of g.sources" :key="s.url"><span v-if="g.study">{{i+1}}. </span><a :href="$local(s.url)">{{s.name}}</a></p><small>{{ $t("Reviewed") }} {{$t(page.revision?.updated??page.reviewed)}}</small></section>
          </div>
        </template>
        <div v-else-if="es" class="read">
          <section><h2>{{ $t("De la foto a tu colección") }}</h2><p>{{ $t("Elige una o dos fotos en cualquier orden. Comprueba la fecha, el país y la denominación antes de guardar la ficha. Si faltan detalles, puedes corregirla más tarde.") }}</p></section>
          <section><h2>{{ $t("Tú eliges qué compartir") }}</h2><p>{{ $t("La aplicación para iPhone y iPad permite identificar piezas sin conexión. La herramienta web envía solo las fotos que elijas para la búsqueda. Puedes crear una tarjeta para pedir una segunda opinión.") }}</p></section>
          <a :href="$local('/es/identificar')" class="button primary">{{ $t("Probar con mis fotos") }}</a>
        </div>
        <p v-if="!es&&!scan&&path!=='/tools'"><a :href="$local('/tools')">{{ $t("Free collector tools") }}</a><span v-if="page.weekly&&path!=='/weekly'"> · <a :href="$local('/weekly')">{{ $t("Join NumiAgent Weekly") }}</a></span></p>
        <section v-if="page.links.length&&!path.startsWith('/tools/')"><h2>{{$t(g?'Compare related issues':path==='/tools'?'Choose a tool':'Browse the field guide')}}</h2>
          <div class="links"><a v-for="link of page.links" :key="link.path" :href="$local(link.path)">{{$t(link.title)}}</a></div>
        </section>
        <section v-else-if="path==='/reference'"><h2>{{ $t("Start with the details you can read") }}</h2>
          <p>{{ $t("Photograph both sides under soft light. Read the denomination, then the date. Keep the same piece in frame and leave unclear marks unresolved.") }}</p>
          <p><a :href="$local('/identify-coin-from-photo')">{{ $t("Photo identification guide") }}</a> · <a :href="$local('/blog/identify-roman-coins')">{{ $t("Roman coins") }}</a> · <a :href="$local('/blog/catalog-banknote-collection')">{{ $t("Banknotes") }}</a></p>
        </section>
      </div>
    </main>
    <SiteNav v-if="!es&&!scan" footer :path="path" :app-store-available="available"/>
    <footer v-else class="guide-nav wrap">
      <a :href="$local('/privacy')">{{$t(es?'Privacidad (inglés)':'Privacy')}}</a>
      <a :href="$local('/terms')">{{$t(es?'Condiciones (inglés)':'Terms')}}</a>
      <a :href="$local('/contact')">{{$t(es?'Contacto':'Contact')}}</a>
      <AnalyticsPreference :spanish="es" :first-party-only="scan"/>
    </footer>
  </div>
</template>
<style scoped>
.guide-nav{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding-block:18px}
.guide-nav .brand{margin-right:auto}
.guide{max-width:990px;display:grid;grid-template-columns:minmax(0,1fr);gap:32px}
.guide nav{color:#68593f;font-size:.94rem}
.compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:12px 36px}
.compare h3{font-size:1.2rem}.compare h3:first-letter{text-transform:uppercase}
.intro{max-width:800px}
.illustrated{max-width:none;display:grid;grid-template-columns:1.5fr 1fr;align-items:center;gap:36px}
.guide img{width:100%;height:auto;object-fit:contain;border-radius:8px}
figcaption{font-size:.78rem;margin-top:12px;color:var(--muted)}
h1{font-size:clamp(3rem,6vw,5.2rem);letter-spacing:-.035em;line-height:1.02;margin:12px 0 20px;text-wrap:balance}
h2{font-size:clamp(2rem,4vw,2.75rem);margin-bottom:12px}
.guide p{max-width:64ch;font-size:1.1rem}
.guide .eyebrow{font-size:.8rem;text-transform:uppercase;color:#78541e}
.read{max-width:720px}
section{border-top:1px solid #c9b991;padding:24px 0}
.links{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:0 26px}
.links a{padding:14px 0;line-height:1.45;color:#604619}
.guide .button{margin:14px 16px 0 0}
small{display:block;margin-top:14px;color:var(--muted)}
@media(max-width:700px){.illustrated{grid-template-columns:1fr}.illustrated figure{max-width:240px;margin:auto}.guide-nav{font-size:.9rem;gap:12px}.guide-nav .brand{font-size:1.4rem}}
</style>
