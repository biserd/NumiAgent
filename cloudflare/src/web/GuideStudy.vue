<script setup lang="ts">
import type {Guide} from '../shared/guides'
defineProps<{guide:Guide;preview?:boolean}>()
</script>
<template>
  <div v-if="guide.study" class="study">
    <small>Sources checked <time :datetime="guide.study.checked">{{guide.study.checked}}</time></small>
    <section v-for="part of guide.study.sections" :key="part.heading">
      <component :is="preview?'h3':'h2'">{{part.heading}}</component>
      <p v-for="(paragraph,i) of part.paragraphs" :key="i">{{paragraph}}</p>
      <table v-if="part.table" :aria-label="part.heading">
        <thead><tr><th v-for="(title,i) of part.table.columns" :key="i" scope="col">{{title}}</th></tr></thead>
        <tbody>
          <tr v-for="(row,i) of part.table.rows" :key="i">
            <th scope="row">{{row[0]}}</th><td>{{row[1]}}</td><td>{{row[2]}}</td>
          </tr>
        </tbody>
      </table>
      <div class="citations">Sources
        <a v-for="n of part.refs" :key="n" :href="guide.sources[n-1].url" target="_blank" rel="noopener noreferrer"
          :title="guide.sources[n-1].name" :aria-label="n+' · '+guide.sources[n-1].name">{{n}}</a>
      </div>
    </section>
    <section>
      <component :is="preview?'h3':'h2'">What to photograph and record</component>
      <p><strong>Portrait side</strong> · {{guide.front}}</p>
      <p><strong>Reverse</strong> · {{guide.back}}</p>
      <p><strong>Collection notes</strong> · {{guide.check}}</p>
      <p><a href="/blog/compare-coin-auction-prices" :target="preview?'_blank':undefined" rel="noopener">How to compare auction records</a> ·
        <a href="/tools/sale-comparison" :target="preview?'_blank':undefined" rel="noopener">Compare sale prices</a></p>
    </section>
  </div>
</template>
<style scoped>
.study{overflow-wrap:anywhere;line-height:1.62;min-width:0}
section{margin-block:1.65rem}
h3{font-size:1.2rem;line-height:1.35}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;margin-block:1rem;line-height:1.4}
th,td{text-align:left;padding:.65em .45em;border-bottom:1px solid #75857560;vertical-align:top}
thead{background:#75857517}
.citations{display:flex;align-items:center;flex-wrap:wrap;gap:.35rem;font-size:.92rem}
.citations a{display:grid;place-items:center;min-width:2rem;min-height:2rem;border:1px solid #75857575;border-radius:.35rem;font-variant-numeric:tabular-nums}
.study a{color:inherit;text-decoration:underline;text-underline-offset:.17em}
.study a:focus-visible{outline:2px solid currentColor;outline-offset:3px}
@media(max-width:520px){td,th{font-size:.92rem;padding:.6em .24em}}
</style>
