<script setup lang="ts">
import ImprovedLead from './ImprovedLead.vue'
import type {Revision} from '../shared/growth'
import { computed } from 'vue'
import { developerLinks, pageBreadcrumbs, type SitePage } from './sitePages'
import { blogDate, blogPosts } from './blogPosts'
import GuideFigureView from './GuideFigure.vue'
import SiteNav from './SiteNav.vue'
import ContactForm from './ContactForm.vue'
import LaunchActions from './LaunchActions.vue'
import { iosLandingPath } from './launch'
const props=defineProps<{page:SitePage;revision?:Revision;path:string;appStoreAvailable:boolean;posts?:{path:string;title:string;description:string;date:string}[]}>()
const breadcrumbs=computed(()=>pageBreadcrumbs(props.path,props.page))
</script>
<template>
  <div class="public-page">
    <SiteNav/>
    <main class="information">
      <div class="information-header wrap">
        <nav v-if="breadcrumbs.length" class="article-breadcrumbs" :aria-label="$t('Breadcrumb')">
          <template v-for="(entry,index) in breadcrumbs" :key="entry.href">
            <span v-if="index" aria-hidden="true">/</span>
            <span v-if="index===breadcrumbs.length-1" aria-current="page">{{$t(entry.label)}}</span>
            <a v-else :href="$local(entry.href)">{{$t(entry.label)}}</a>
          </template>
        </nav>
        <nav v-if="path==='/developers' || path.startsWith('/developers/')" class="developer-nav" :aria-label="$t('Developer documentation')">
          <a v-for="link in developerLinks" :key="link.href" :href="$local(link.href)" :aria-current="path===link.href?'page':undefined">{{$t(link.label)}}</a>
        </nav>
        <h1>{{$t(page.title)}}</h1>
        <p>{{$t(page.description)}}</p>
        <p class="article-meta" v-if="page.article">
          {{$t(page.article.topic)}} · <time :datetime="page.article.published">{{blogDate(page.article.published,$lang)}}</time>
          <template v-if="page.article.updated"> {{ $t("· Updated") }} <time :datetime="page.article.updated">{{blogDate(page.article.updated,$lang)}}</time></template>
        </p>
        <small v-if="page.effective">{{ $t("Effective") }} {{$t(page.effective)}}</small>
        <LaunchActions v-if="page.launchActions && !page.article" :available="appStoreAvailable"/>
      </div>
      <div class="information-content wrap">
        <div v-if="path===iosLandingPath" class="launch-gallery">
          <figure><img src="/launch-media/iphone-identification.jpg" :alt="$t('iPhone capture tab showing a nickel photo and a Jefferson nickel identification suggestion')" width="660" height="1434"><figcaption>{{ $t("Review a photo identification on iPhone.") }}</figcaption></figure>
          <figure><img src="/launch-media/iphone-collection.jpg" :alt="$t('Searchable iPhone collection with coins and a banknote')" width="660" height="1434"><figcaption>{{ $t("Find a saved coin or banknote.") }}</figcaption></figure>
          <figure><img src="/launch-media/ipad-collection.jpg" :alt="$t('iPad layout showing the collection beside an open coin record')" width="774" height="1032"><figcaption>{{ $t("Open the collection and a specimen side by side on iPad.") }}</figcaption></figure>
        </div>
        <template v-if="path==='/blog'">
          <div class="post-grid">
            <article v-for="post in posts" :key="post.path">
              <p class="article-meta">{{ $t("Side-by-side comparison ·") }} {{blogDate(post.date,$lang)}}</p>
              <h2><a :href="$local(post.path)">{{$t(post.title)}}</a></h2>
              <p>{{$t(post.description)}}</p>
            </article>
            <article v-for="post in blogPosts" :key="post.path">
              <p class="article-meta">{{$t(post.article.topic)}}</p>
              <h2><a :href="$local(post.path)">{{$t(post.title)}}</a></h2>
              <p>{{$t(post.description)}}</p>
            </article>
          </div>
          <a class="feed-link" :href="$local('/blog/rss.xml')">{{ $t("Subscribe via RSS") }}</a>
        </template>
        <ImprovedLead v-if="revision" :revision="revision"/>
        <section v-for="section in page.sections" :key="section.title" :id="section.id">
          <h2>{{$t(section.title)}}</h2>
          <p v-for="(paragraph,index) in section.paragraphs" :key="index">
            <template v-if="typeof paragraph==='string'">{{$t(paragraph)}}</template>
            <template v-else>{{$t(paragraph.before)}}<a :href="$local(paragraph.link.href)">{{$t(paragraph.link.label)}}</a>{{$t(paragraph.after)}}</template>
          </p>
          <GuideFigureView v-if="section.figure" :figure="section.figure"/>
          <pre v-if="section.code" class="docs-code" tabindex="0"><code>{{section.code}}</code></pre>
          <div v-if="section.links?.length" class="information-links">
            <a v-for="link in section.links" :key="link.href" :href="$local(link.href)" :download="link.href.startsWith('/downloads/') || undefined"
              :data-marketing-event="link.href.startsWith('/downloads/') ? 'inventory_download' : link.href.startsWith('/app') ? 'web_catalog_click' : undefined">{{$t(link.label)}} <span aria-hidden="true">↗</span></a>
          </div>
        </section>
        <LaunchActions v-if="page.launchActions" :available="appStoreAvailable"/>
        <aside v-if="page.article" class="related-guides" aria-labelledby="related-guides-title">
          <h2 id="related-guides-title">{{ $t("Related collector guides") }}</h2>
          <ul>
            <li v-for="post in blogPosts.filter(guide=>page.article?.related.includes(guide.path))" :key="post.path">
              <a :href="$local(post.path)">{{$t(post.guideLabel)}}</a>
            </li>
          </ul>
        </aside>
        <ContactForm v-if="path==='/contact'"/>
      </div>
    </main>
    <SiteNav footer :path="path" :app-store-available="appStoreAvailable"/>
  </div>
</template>
