<script setup lang="ts">
import Landing from './Landing.vue'
import PublicPage from './PublicPage.vue'
import LaunchEmail from './LaunchEmail.vue'
import { launchEmailPath } from './launch'
import { sitePages } from './sitePages'

import FieldGuide from './FieldGuide.vue'
import type { GrowthPage } from '../shared/growth'
defineProps<{path:string;appStoreAvailable:boolean;growth?:GrowthPage}>()
</script>

<template>
  <PublicPage v-if="growth?.staticPost&&growth.revision" :path="path" :page="{...sitePages[path],title:growth.title,description:growth.description,article:{...sitePages[path].article!,updated:growth.revision.updated}}" :revision="growth.revision" :app-store-available="appStoreAvailable"/>
  <PublicPage v-else-if="growth?.posts" :path="path" :page="sitePages[path]" :app-store-available="appStoreAvailable" :posts="growth.posts"/>
  <FieldGuide v-else-if="growth" :page="growth" :path="path" :available="appStoreAvailable"/>
  <Landing v-else-if="path==='/'" :app-store-available="appStoreAvailable"/>
  <LaunchEmail v-else-if="path===launchEmailPath" :app-store-available="appStoreAvailable"/>
  <PublicPage v-else :path="path" :page="sitePages[path]" :app-store-available="appStoreAvailable"/>
</template>
