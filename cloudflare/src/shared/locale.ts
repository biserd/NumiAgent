export const languages=['en','es','pt-BR'] as const
export type Language=typeof languages[number]
export type Dictionary=Record<string,[string,string]>
export const languageOf=(path:string):Language=>/^\/pt-br(?:\/|$)/.test(path)?'pt-BR':/^\/es(?:\/|$)/.test(path)?'es':'en'
export function original(path:string){
  const base=path.replace(/^\/(?:es|pt-br)(?=\/|$)/,'')||'/'
  return base==='/identificar' && path!==base?'/scan':base
}
export function localized(href:string,lang:Language){
  if(!href||lang==='en'||!/^\/(?!\/)/.test(href)||languageOf(href)!=='en')return href
  const path=href.split(/[?#]/,1)[0]
  if(/^\/(?:api|oauth|assets|admin|downloads|launch-media|mcp)(?:\/|$)/.test(path)||path.includes('.'))return href
  return '/'+lang.toLowerCase()+(path==='/'?'':path==='/scan'?'/identificar':path)+href.slice(path.length)
}
export const keyOf=(s:string)=>s.trim().replace(/\s+/g,' ')
export function translator(lang:Language,base:Dictionary,extra:Dictionary={}){
  const index=lang==='es'?0:1
  function lookup(k:string){
    return Object.hasOwn(base,k)?base[k][index]:Object.hasOwn(extra,k)?extra[k][index]:undefined
  }
  return function t<T>(value:T):T {
    if(lang==='en'||typeof value!=='string'||!value.trim())return value
    const k=keyOf(value)
    let result=lookup(k)
    if(!result&&k.endsWith(' | NumiAgent'))result=t(k.slice(0,-12))+' | NumiAgent'
    if(!result&&/\d/.test(k)){
      // Developer limits are interpolated from the same constants as the API.
      const digits=k.match(/\d+/g)??[]
      for(const d of digits){
        const pattern=lookup(k.replace(d,'{0}'))
        if(pattern){result=pattern.replace('{0}',d);break}
      }
    }
    return result?value.replace(value.trim(),()=>result!) as T:value
  }
}
