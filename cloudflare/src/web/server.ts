import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PublicSite from './PublicSite.vue'

export function render(path:string,appStoreAvailable:boolean,growth?:import('../shared/growth').GrowthPage) {
  return renderToString(createSSRApp(PublicSite,{path,appStoreAvailable,growth}))
}
