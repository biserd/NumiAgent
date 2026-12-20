export type Guide={title:string;url:string;description:string}
const tokens=(s:string):string[]=>s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)??[]

export function searchGuides(guides:Guide[],topic:string){
  if(typeof topic!=='string'||topic.trim().length<2||topic.length>100)throw Error('Provide a topic of 2 to 100 characters.')
  const terms=[...new Set(tokens(topic))]
  return guides.map(guide=>{
    const title=tokens(guide.title),text=tokens(guide.description)
    // Prefer coverage of multiple terms to repeating a single generic word.
    const score=terms.reduce((n,t)=>n+(title.includes(t)?3:text.includes(t)?2:0),0)
    return {guide,score}
  }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,5)
}
