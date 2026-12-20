import type {App} from 'vue'
import {localized,translator,type Dictionary,type Language} from '../shared/locale'
import LanguagePicker from './LanguagePicker.vue'

export function localize(app:App,lang:Language,base:Dictionary,extra?:Dictionary){
  const t=translator(lang,base,extra)
  Object.assign(app.config.globalProperties,{
    $t:t,$lang:lang,$local:(url:string)=>localized(url,lang)
  })
  app.component('LanguagePicker',LanguagePicker)
  return app
}
declare module 'vue' {
  interface ComponentCustomProperties {
    $lang: Language
    $t: ReturnType<typeof translator>
    $local: (url:string)=>string
  }
  interface GlobalComponents { LanguagePicker:typeof LanguagePicker }
}
