<script setup lang="ts">
import type { GuideFigure } from './sitePages'
defineProps<{figure:GuideFigure}>()
</script>
<template>
  <figure class="guide-figure">
    <div v-if="figure.display==='lighting'" class="photo-comparison">
      <div v-for="sample in ['Direct glare','Missed focus','Clear detail']" :key="sample">
        <div class="legend-crop" :class="{'with-glare':sample==='Direct glare','soft-focus':sample==='Missed focus'}">
          <img :src="figure.src" :alt="$t('Detail of the CAESAR inscription')" width="800" height="388" loading="lazy">
        </div>
        <strong>{{$t(sample)}}</strong>
      </div>
    </div>
    <div v-else class="guide-image">
      <img :src="figure.src" :width="figure.width" :height="figure.height" :alt="$t(figure.alt)" loading="lazy" decoding="async">
      <template v-if="figure.display==='roman'">
        <span aria-hidden="true" class="legend-marker">1</span><span aria-hidden="true" class="implements-marker">2</span>
      </template>
    </div>
    <figcaption>{{$t(figure.caption)}}</figcaption>
  </figure>
</template>
<style scoped>
.guide-figure{max-width:760px;margin:1.2rem 0}
.guide-image{position:relative}.guide-image img{display:block;max-width:100%;width:auto;height:auto;max-height:40rem;object-fit:contain;border-radius:6px}
.guide-image:has(.legend-marker){width:fit-content}
.guide-image span{position:absolute;background:#153f35;color:white;border:2px solid white;border-radius:50%;width:1.7em;height:1.7em;display:grid;place-items:center;font-weight:700}
.legend-marker{left:24%;top:87%}.implements-marker{left:70%;top:7%}
figcaption{color:var(--muted);font-size:.9rem;margin-top:.5rem;max-width:76ch}
.photo-comparison{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.legend-crop{position:relative;overflow:hidden;aspect-ratio:1.58;background:#fff}
.legend-crop img{position:absolute;width:330%;max-width:none;height:auto;left:-39%;top:-103%}
.with-glare::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 52% 57%,white 5%,#fffffff2 20%,transparent 68%)}
.soft-focus img{filter:blur(2.6px)}
.photo-comparison strong{display:block;font-size:.85rem;margin-top:.3rem}
</style>
