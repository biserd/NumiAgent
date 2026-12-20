<script setup lang="ts">
import {localized,original,type Language} from '../shared/locale'
function switchLanguage(event:Event){
  const choice=(event.target as HTMLSelectElement).value as Language
  const url=new URL(location.href)
  url.pathname=localized(original(url.pathname),choice)
  if(url.pathname==='/admin/growth')url.searchParams.set('lang',choice)
  try{localStorage.setItem('numiagent.language',choice)}catch{/* URL works without storage */}
  location.assign(url.href)
}
</script>
<template>
  <select class="language-picker" :aria-label="$lang==='es'?'Idioma':$lang==='pt-BR'?'Idioma':'Language'" :value="$lang" @change="switchLanguage">
    <option lang="en" value="en" :selected="$lang==='en'">English</option>
    <option lang="es" value="es" :selected="$lang==='es'">Español</option>
    <option lang="pt-BR" value="pt-BR" :selected="$lang==='pt-BR'">Português (BR)</option>
  </select>
</template>
