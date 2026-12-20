<script setup lang="ts">
import { appStoreUrl } from './launch'
defineProps<{available:boolean;home?:boolean}>()
</script>

<template>
  <div class="hero-actions">
    <a v-if="available" class="button gold" :href="$local(appStoreUrl)" data-marketing-event="app_store_click">{{ $t("Download on the App Store") }}</a>
    <a v-else class="button gold" :href="$local(home?'#launch':'/#launch')">{{ $t("Notify me at launch") }}</a>
    <a :href="$local('/scan')" class="text-link">{{ $t("Try a free scan") }} <span aria-hidden="true">↗</span></a>
    <a v-if="home" :href="$local('/app')" class="text-link" data-marketing-event="web_catalog_click">{{ $t("Open web catalog") }}</a>
  </div>
</template>
