import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PublicSite from './PublicSite.vue'
import { localize } from './localization'
import type { Language,Dictionary } from '../shared/locale'

export function render(path:string,appStoreAvailable:boolean,growth?:import('../shared/growth').GrowthPage,lang:Language='en',base:Dictionary={},extra?:Dictionary) {
  return renderToString(localize(createSSRApp(PublicSite,{path,appStoreAvailable,growth}),lang,base,extra))
}
