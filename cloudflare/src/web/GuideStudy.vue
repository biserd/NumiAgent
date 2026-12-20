<script setup lang="ts">
import type {Guide} from '../shared/guides'
defineProps<{guide:Pick<Guide,'study'|'front'|'back'|'check'|'sources'>;preview?:boolean;references?:boolean}>()
const licenses:Record<string,string>={
  'CC BY-SA 4.0':'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC BY-SA 3.0':'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY 4.0':'https://creativecommons.org/licenses/by/4.0/',
  'CC0':'https://creativecommons.org/publicdomain/zero/1.0/'
}
</script>
<template>
  <div v-if="guide.study" class="study">
    <small>{{ $t("Sources checked") }} <time :datetime="guide.study.checked">{{$t(guide.study.checked)}}</time></small>
    <figure v-if="guide.study.photo">
      <img :src="(preview?'/api/v1/engine/plate/':'/reference/plates/')+guide.study.photo.digest+'.'+guide.study.photo.format"
        :width="guide.study.photo.width" :height="guide.study.photo.height" :alt="$t(guide.study.photo.alt)" decoding="async" fetchpriority="high">
      <figcaption>{{$t(guide.study.photo.caption)}} <a :href="$local(guide.study.photo.source)" target="_blank" rel="noopener noreferrer">{{guide.study.photo.credit}}</a> ·
        <a v-if="licenses[guide.study.photo.license]" :href="$local(licenses[guide.study.photo.license])" target="_blank" rel="noopener noreferrer">{{guide.study.photo.license}}</a>
        <span v-else>{{guide.study.photo.license}}</span>
      </figcaption>
    </figure>
    <section v-for="(part,index) of guide.study.sections" :key="part.heading">
      <component :is="preview?'h3':'h2'">{{$t(part.heading)}}</component>
      <p v-for="(paragraph,i) of part.paragraphs" :key="i">{{$t(paragraph)}}</p>
      <table v-if="part.table" :aria-label="$t(part.heading)">
        <thead><tr><th v-for="(title,i) of part.table.columns" :key="i" scope="col">{{$t(title)}}</th></tr></thead>
        <tbody>
          <tr v-for="(row,i) of part.table.rows" :key="i">
            <th scope="row">{{$t(row[0])}}</th><td>{{$t(row[1])}}</td><td>{{$t(row[2])}}</td>
          </tr>
        </tbody>
      </table>
      <p v-for="link of guide.study.links?.filter(l=>l.section===index+1)" :key="link.path">
        <a :href="$local(link.path)" :target="preview?'_blank':undefined" rel="noopener">{{$t(link.label)}}</a>
      </p>
      <div class="citations">{{ $t("Sources") }}
        <a v-for="n of part.refs" :key="n" :href="$local(guide.sources[n-1].url)" target="_blank" rel="noopener noreferrer"
          :title="guide.sources[n-1].name" :aria-label="n+' · '+guide.sources[n-1].name">{{$t(n)}}</a>
      </div>
    </section>
    <section>
      <component :is="preview?'h3':'h2'">{{ $t("What to photograph and record") }}</component>
      <p><strong>{{ $t("Portrait side") }}</strong> · {{$t(guide.front)}}</p>
      <p><strong>{{ $t("Reverse") }}</strong> · {{$t(guide.back)}}</p>
      <p><strong>{{ $t("Collection notes") }}</strong> · {{$t(guide.check)}}</p>
      <p><a :href="$local('/blog/compare-coin-auction-prices')" :target="preview?'_blank':undefined" rel="noopener">{{ $t("How to compare auction records") }}</a> ·
        <a :href="$local('/tools/sale-comparison')" :target="preview?'_blank':undefined" rel="noopener">{{ $t("Compare sale prices") }}</a></p>
    </section>
    <ol v-if="references" :aria-label="$t('References')"><li v-for="s of guide.sources" :key="s.url"><a :href="$local(s.url)" target="_blank" rel="noopener noreferrer">{{s.name}}</a></li></ol>
  </div>
</template>
<style scoped>
figure{margin:1.5rem 0}figure img{display:block;margin:auto;max-width:100%;height:auto;max-height:26rem;object-fit:contain}figcaption{font-size:.91em;margin-top:.7rem}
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
