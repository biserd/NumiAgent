<template>
  <section class="launch-demo" aria-labelledby="launch-demo-title">
    <div>
      <h2 id="launch-demo-title">{{ $t("Two photos. One coin record.") }}</h2>
      <p>{{ $t("See both sides of a U.S. nickel become one record you can open and edit.") }}</p>
      <p><a :href="$local('/coin-collection-app-iphone')" class="text-link">{{ $t("See the iPhone and iPad screens ↗") }}</a></p>
    </div>
    <figure>
      <video controls playsinline preload="none" width="1280" height="720" poster="/launch-media/scan-demo-poster.jpg" :aria-label="$t('A two-sided coin import and saved record in the NumiAgent web catalog')">
        <source src="/launch-media/two-photos-one-record.mp4" type="video/mp4">
        <track src="/launch-media/scan-demo.vtt" kind="captions" srclang="en" label="English">
        <track src="/launch-media/scan-demo.es.vtt" kind="captions" srclang="es" label="Español" :default="$lang==='es'">
        <track src="/launch-media/scan-demo.pt-br.vtt" kind="captions" srclang="pt-BR" label="Português (Brasil)" :default="$lang==='pt-BR'">
        <a :href="$local('/launch-media/two-photos-one-record.mp4')">{{ $t("Download the video") }}</a>
      </video>
      <figcaption>{{ $t("Real NumiAgent web catalog with a sample coin.") }}</figcaption>
    </figure>
  </section>
</template>
