<script setup lang="ts">
import { computed, ref } from 'vue'
import SiteNav from './SiteNav.vue'
import LaunchActions from './LaunchActions.vue'
import LaunchDemo from './LaunchDemo.vue'
import LaunchWaitlist from './LaunchWaitlist.vue'
import { banknoteAppPath, photoIdPath, toolsGuidePath } from './collectorPages'
defineProps<{appStoreAvailable:boolean}>()
const selected = ref(0)
const steps = [
  {label:'Capture',problem:'Too many photos to sort?',benefit:'Keep both sides together and pick up unfinished pieces when you reopen the app.',
    title:'Get the tray out of your camera roll.',description:'Start scanning on iPhone or iPad without signing in. Photograph or import both sides of a coin or banknote and save it to a searchable collection on your device.'},
  {label:'Identify',problem:'Stuck on an unfamiliar piece?',benefit:'Review on-device suggestions or choose photos for an online search.',
    title:'Find a starting point for a mystery piece.',description:'Review likely or possible matches and correct the details before you save. If the piece needs more research, choose exactly which photos to send for an online search.'},
  {label:'Value',problem:'Unsure what it’s worth?',benefit:'Compare actual sales and keep the link to each auction lot.',
    title:'See what buyers actually paid.',description:'In your web account, record comparable auction sales with dates, currencies, and buyer’s premiums. See a range when the evidence supports it.'},
  {label:'Complete',problem:'What’s still missing?',benefit:'See the gaps in a set and save searches for the pieces you want next.',
    title:'Know what to look for next.',description:'Use the web account to start with a sourced checklist or build your own. Match it against the pieces in your online collection and see which ones you still need.'}
]
const step = computed(()=>steps[selected.value])
</script>
<template>
  <div class="public-page">
    <SiteNav landing/>
    <main>
      <section class="hero wrap">
        <div class="hero-copy"><h1>{{ $t("Your collection.") }}<br><em>{{ $t("Yours to keep.") }}</em></h1>
          <p v-if="appStoreAvailable" class="hero-description">{{ $t("NumiAgent is a private coin and banknote scanner for iPhone and iPad. Photograph both sides, review the identification and keep a searchable collection offline. Start without an account.") }}</p>
          <p v-else class="hero-description">{{ $t("Scan both sides of your coins and banknotes. Review matches and build a searchable collection on your iPhone or iPad, even offline and without an email.") }}</p>
          <LaunchActions :available="appStoreAvailable" home/>
        </div>
        <figure class="hero-art native-hero"><img src="/launch-media/iphone-ipad.jpg" :alt="$t('NumiAgent on iPhone and iPad showing a coin photo and the searchable collection')" width="1100" height="880" fetchpriority="high">
          <figcaption>{{ $t("NumiAgent on iPhone and iPad · demo collection") }}</figcaption>
        </figure>
      </section>
      <section class="workflow" id="workflow"><div class="wrap">
        <h2>{{ $t("From the tray to your next find.") }}</h2>
        <div class="step-tabs" :aria-label="$t('Preview the workflow')"><button v-for="(s,index) in steps" :key="s.label" :aria-pressed="selected===index" @click="selected=index">{{ $t(s.label) }}</button></div>
        <div class="step-preview collection-workflow"><div><h3>{{ $t(step.title) }}</h3><p>{{ $t(step.description) }}</p></div>
          <img src="/collector-desk.jpg" :alt="$t('Collector holding a worn coin by its edge at a cataloging desk')" width="960" height="640" loading="lazy">
        </div>
      </div></section>
      <LaunchDemo class="wrap"/>
      <LaunchWaitlist v-if="!appStoreAvailable"/>
      <section class="features wrap" id="features" :aria-label="$t('Common collecting problems')">
        <article v-for="item in steps" :key="item.label"><h3>{{$t(item.problem)}}</h3><p>{{$t(item.benefit)}}</p></article>
      </section>
      <nav class="wrap launch-guides" :aria-label="$t('Start collecting')">
        <a :href="$local(photoIdPath)">{{ $t("Identify a coin from a photo") }}</a>
        <a :href="$local(banknoteAppPath)">{{ $t("Organize a banknote collection") }}</a>
        <a :href="$local(toolsGuidePath)">{{ $t("Compare numismatic tools and iPhone apps") }}</a>
      </nav>
      <section class="collection-privacy wrap" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">{{ $t("You decide what leaves your device.") }}</h2>
        <div>
          <p>{{ $t("Guest scans and drafts stay on your device. Online identification sends only the photos you select. Keep a copy with an encrypted backup, or export a spreadsheet and choose whether it includes private fields.") }}</p>
          <p>{{ $t("Prefer to work in a browser? Open a separate web collection with email sign-in. Your guest records stay on your device when you sign in.") }}</p>
          <a class="text-link" :href="$local('/privacy')">{{ $t("Read how we handle your photos and records ↗") }}</a>
        </div>
      </section>
    </main>
    <SiteNav footer path="/" :app-store-available="appStoreAvailable"/>
  </div>
</template>
