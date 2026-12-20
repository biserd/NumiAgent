<script setup lang="ts">
import { siteLinks } from './sitePages'
import { blogPosts } from './blogPosts'
import AnalyticsPreference from './AnalyticsPreference.vue'
import { appStoreUrl, iosLandingPath } from './launch'
defineProps<{footer?:boolean;landing?:boolean;path?:string;appStoreAvailable?:boolean}>()
</script>
<template>
  <footer v-if="footer" class="site-footer wrap">
    <a class="brand" :href="$local('/')"><img src="/mark.svg" alt="" width="32" height="32">Numi<span>Agent</span></a>
    <nav :aria-label="$t('Site information')">
      <a v-if="appStoreAvailable" :href="$local(appStoreUrl)" data-marketing-event="app_store_click">{{ $t("Download for iPhone and iPad") }}</a>
      <a v-for="page in siteLinks" :key="page.href" :href="$local(page.href)" :aria-current="path===page.href?'page':undefined">{{$t(page.label)}}</a>
    </nav>
    <nav class="footer-guides" :aria-label="$t('Collector guides')">
      <a :href="$local('/scan')">{{ $t("Free coin scanner") }}</a>
      <a :href="$local('/reference')">{{ $t("Field guide") }}</a>
      <LanguagePicker/>
      <a v-for="post in blogPosts" :key="post.path" :href="$local(post.path)" :aria-current="path===post.path?'page':undefined">{{$t(post.guideLabel)}}</a>
    </nav>
    <AnalyticsPreference/>
  </footer>
  <header v-else class="site-header wrap">
    <a class="brand" :href="$local('/')"><img src="/mark.svg" alt="" width="36" height="36">Numi<span>Agent</span></a>
    <nav :aria-label="$t('Main')">
      <LanguagePicker/>
      <a :href="$local(landing?'#workflow':'/#workflow')">{{ $t("How it works") }}</a>
      <a class="nav-features" :href="$local('/features')">{{ $t("Features") }}</a>
      <a class="nav-ios" :href="$local(iosLandingPath)">{{ $t("iPhone & iPad") }}</a>
      <a class="nav-blog" :href="$local('/blog')">{{ $t("Blog") }}</a>
      <a :href="$local('/about')">{{ $t("About") }}</a>
      <a :href="$local('/developers')">{{ $t("Developers") }}</a>
      <a class="header-button" :href="$local('/app')" data-marketing-event="web_catalog_click">{{ $t("Sign in") }} <span aria-hidden="true">↗</span></a>
    </nav>
  </header>
</template>
