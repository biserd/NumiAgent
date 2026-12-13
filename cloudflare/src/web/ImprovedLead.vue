<script setup lang="ts">
import GuideStudy from './GuideStudy.vue'
import type {Revision} from '../shared/growth'
defineProps<{revision:Revision}>()
</script>
<template>
  <section class="first-check">
    <h2>{{revision.heading}}</h2>
    <p>{{revision.body}}</p>
    <a href="/scan" class="button primary">{{revision.action}}</a>
    <GuideStudy v-if="revision.research" :guide="revision.research" references/>
  </section>
</template>
<style scoped>
.first-check{max-width:65ch;padding:1.2rem 0 1.6rem;border-bottom:1px solid currentColor;margin-bottom:1.6rem}
</style>
