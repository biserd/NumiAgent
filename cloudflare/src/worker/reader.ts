// Require an explicit Markdown preference. Wildcards and browser ties stay HTML.
export function wantsMarkdown(accept:string|null) {
  let md=0,html=0
  for(const range of (accept??'').toLowerCase().split(',')){
    const [type,...parameters]=range.split(';').map(x=>x.trim())
    const weight=parameters.find(p=>/^q\s*=/.test(p))?.split('=')[1]?.trim()??'1'
    if(!/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(weight))continue
    if(type==='text/markdown')md=Math.max(md,Number(weight))
    if(type==='text/html'||type==='application/xhtml+xml')html=Math.max(html,Number(weight))
  }
  return md>html
}

// The input is only the public Vue SSR fragment, never a complete response,
// serialized hydration state, user notes, or an arbitrary URL supplied by a bot.
export async function readPublicPage(markup:string,canonical:string) {
  let main=false,hidden=0,pre=false,buffer='',output=''
  const ignored=new Set(['script','style','button','form','textarea','select','svg','template','noscript'])
  const blocks=new Set(['p','section','article','aside','figure','figcaption','div','nav','dl','dt','dd','ul','ol','table','blockquote'])
  const line=()=>{ if(output&&!output.endsWith('\n'))output+='\n' }
  const paragraph=()=>{line();if(output&&!output.endsWith('\n\n'))output+='\n'}
  const rewrite=new HTMLRewriter().on('*',{
    element(el){
      const tag=el.tagName
      if(tag==='main'){main=true;el.onEndTag(()=>{main=false});return}
      if(!main||hidden)return
      if(ignored.has(tag)||el.hasAttribute('hidden')||el.getAttribute('aria-hidden')==='true'){
        if(!['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'].includes(tag)){
          hidden++;el.onEndTag(()=>{hidden--})
        }
        return
      }
      if(/^h[1-6]$/.test(tag)){
        paragraph();output+='#'.repeat(Number(tag[1]))+' ';el.onEndTag(paragraph)
      }else if(blocks.has(tag)){
        paragraph();el.onEndTag(paragraph)
      }else if(tag==='li'||tag==='tr'){
        line();output+='- ';el.onEndTag(line)
      }else if(tag==='td'||tag==='th'){
        el.onEndTag(()=>{output+=' | '})
      }else if(tag==='br')output+=' '
      else if(tag==='pre'){
        paragraph();pre=true;output+='~~~\n'
        el.onEndTag(()=>{line();output+='~~~';pre=false;paragraph()})
      }else if(tag==='code'&&!pre){
        output+='`';el.onEndTag(()=>{output+='`'})
      }else if(tag==='a'||tag==='img'){
        const raw=el.getAttribute(tag==='a'?'href':'src')
        if(!raw)return
        let url:URL
        try{url=new URL(raw.replaceAll('&amp;','&'),canonical)}catch{return}
        if(!url||!['https:','http:'].includes(url.protocol)||url.username||url.password)return
        const link=url.href.replaceAll('(','%28').replaceAll(')','%29')
        if(tag==='img'){
          const alt=el.getAttribute('alt')
          if(alt)output+='!['+plain(alt)+']('+link+')\n'
        }else{
          if(output.endsWith(')'))output+=' '
          output+='['
          el.onEndTag(()=>{output=output.trimEnd()+']('+link+')'})
        }
      }
    }
  }).onDocument({
    text(chunk){
      if(!main||hidden)return
      buffer+=chunk.text
      if(!chunk.lastInTextNode)return
      output+=pre?decode(buffer):plain(buffer).replace(/\s+/g,' ')
      buffer=''
    }
  })
  await rewrite.transform(new Response(markup, {headers:{'Content-Type':'text/html;charset=utf-8'}})).arrayBuffer()
  return output.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim()+'\n\n<'+canonical+'>\n'
}

// Vue escapes these characters in SSR text. Decode once, after joining chunks.
function decode(s:string){
  return s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&')
}
function plain(s:string){
  return decode(s).replace(/[\\[\]`*_<>]/g,c=>'\\'+c)
}
