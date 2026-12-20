import {languages,localized,translator,type Dictionary} from '../shared/locale'
import bundled from '../shared/translations.json'
import {sitePages} from '../web/sitePages'
import {searchGuides} from '../shared/guideSearch'

// Restrict retrieval to shipped editorial content. No external requests, D1,
// generated answers, accounts, or request-specific state enter these results.
export function guideSearch(request:Request,url:URL){
  const q=url.searchParams.get('q')?.trim()??''
  const language=url.searchParams.get('lang')??'en'
  const lang=languages.find(l=>l.toLowerCase()===language.toLowerCase())
  const headers={
    'Cache-Control':'no-store','Content-Type':'text/markdown; charset=utf-8',
    'X-Robots-Tag':'noindex, follow','Access-Control-Allow-Origin':'*',
    'Content-Security-Policy':"default-src 'none'; sandbox"
  }
  if(!lang||q.length>100||q.length<2){
    return new Response(request.method==='HEAD'?null:'Use ?q=roman+coins with a public topic of 2 to 100 characters. Optional lang values are en, es and pt-BR.\n',{headers,status:400})
  }
  const t=translator(lang,bundled as unknown as Dictionary)
  const guides=Object.entries(sitePages).filter(([,p])=>p.article).map(([path,p])=>({
    title:t(p.title),description:t(p.description),url:url.origin+localized(path,lang)
  }))
  const results=searchGuides(guides,q)
  const heading={en:'Search results',es:'Resultados de búsqueda','pt-BR':'Resultados da pesquisa'}[lang]
  const text='# '+heading+'\n\n'+(results.length?results.map(({guide,score})=>
    '## ['+guide.title+']('+guide.url+')\n\n'+guide.description+'\n\nScore: '+score
  ).join('\n\n'):{en:'No results found.',es:'No se encontraron resultados.','pt-BR':'Nenhum resultado encontrado.'}[lang])+'\n'
  return new Response(request.method==='HEAD'?null:text,{headers:{...headers,'Content-Language':lang}})
}
