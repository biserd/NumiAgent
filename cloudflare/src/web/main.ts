import { createApp, createSSRApp } from 'vue'
import PublicSite from './PublicSite.vue'
import { sitePages } from './sitePages'
import { registerGuideSearch } from './publicTools'
import { launchEmailPath } from './launch'
import { languageOf, original, languages, localized, translator, type Language, type Dictionary } from '../shared/locale'
import { localize } from './localization'
import './style.css'

async function start(){
  const raw=location.pathname.replace(/\/$/,'') || '/'
  const path=original(raw)
  const root=document.querySelector<HTMLElement>('#app')!
  const state=document.querySelector('#public-data')
  const strings=document.querySelector('#page-translations')
  let lang=languageOf(raw)
  if(path==='/admin/growth'||(path==='/app'&&location.hash.startsWith('#signin=')&&lang==='en')){
    try{
      const saved=(new URLSearchParams(location.search).get('lang')||localStorage.getItem('numiagent.language')) as Language
      if(languages.includes(saved))lang=saved
    }catch{/* use route */}
  }
  document.documentElement.lang=lang
  const base=lang==='en'?{}:(await import('../shared/translations.json')).default as unknown as Dictionary
  const extra=strings?.textContent?JSON.parse(strings.textContent):undefined
  strings?.remove()
  if(path==='/admin/growth'){
    const {default:Center}=await import('./GrowthCenter.vue')
    localize(createApp(Center),lang,base).mount(root)
  }else if(state||path==='/'||path===launchEmailPath||Object.hasOwn(sitePages,path)){
    const mount=root.dataset.rendered==='server'?createSSRApp:createApp
    const growth=state?.textContent?JSON.parse(state.textContent):undefined
    state?.remove()
    localize(mount(PublicSite,{path,appStoreAvailable:root.dataset.appStoreAvailable==='true',growth}),lang,base,extra).mount(root)
    if(path!==launchEmailPath && path!=='/weekly')void registerGuideSearch(()=>{
      const t=translator(lang,base,extra)
      return Object.entries(sitePages).filter(([,page])=>page.article).map(([href,page])=>({
        title:t(page.title),description:t(page.description),url:location.origin+localized(href,lang)
      }))
    })
  }else{
    if(path==='/app'){
      try{localStorage.setItem('numiagent.language',lang)}catch{/* URL remains authoritative */}
      document.title=lang==='es'?'Tu colección · NumiAgent':lang==='pt-BR'?'Sua coleção · NumiAgent':document.title
    }
    const {default:App}=await import('./App.vue')
    localize(createApp(App),lang,base).mount(root)
  }
}
void start()
