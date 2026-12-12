import { createApp, createSSRApp } from 'vue'
import PublicSite from './PublicSite.vue'
import { sitePages } from './sitePages'
import { launchEmailPath } from './launch'
import './style.css'

const path=location.pathname.replace(/\/$/,'') || '/'
const root=document.querySelector<HTMLElement>('#app')!
const state=document.querySelector('#public-data')
if (path==='/admin/growth') {
  import('./GrowthCenter.vue').then(({default:Center})=>createApp(Center).mount(root))
} else if (state || path==='/' || path===launchEmailPath || Object.hasOwn(sitePages,path)) {
  const mount=root.dataset.rendered==='server' ? createSSRApp : createApp
  const growth=state?.textContent?JSON.parse(state.textContent):undefined
  state?.remove()
  mount(PublicSite,{path,appStoreAvailable:root.dataset.appStoreAvailable==='true',growth}).mount(root)
} else {
  import('./App.vue').then(({default:App})=>createApp(App).mount(root))
}
