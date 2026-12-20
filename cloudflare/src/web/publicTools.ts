type Guide={title:string;url:string;description:string}
type Context={registerTool(tool:ReturnType<typeof guideTool>):void|Promise<unknown>}
const tokens=(input:string):string[]=>input.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)??[]

// Purely local lookup. Never inspect the DOM, read session data or transmit a query.
export function guideTool(guides:Guide[]){
  return {
    name:'find_numiagent_guides',
    description:'Find public NumiAgent collector guides by topic, such as Roman coins, banknotes or photography. Searches the bundled guide list in the current language. No collection or photo access.',
    inputSchema:{type:'object',properties:{topic:{type:'string',minLength:2,maxLength:100}},required:['topic'],additionalProperties:false},
    annotations:{readOnlyHint:true},
    async execute(input:{topic:string}){
      const topic=input?.topic
      if(typeof topic!=='string'||topic.trim().length<2||topic.length>100)throw Error('Provide a topic of 2 to 100 characters.')
      const terms=[...new Set(tokens(topic))]
      const results=guides.map(guide=>{
        const title=tokens(guide.title),text=tokens(guide.description)
        const score=terms.reduce((n,t)=>n+(title.includes(t)?3:text.includes(t)?1:0),0)
        return {guide,score}
      }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,5).map(r=>r.guide)
      return JSON.stringify({results})
    }
  }
}

export async function registerGuideSearch(getGuides:()=>Guide[]){
  try{
    const context=(document as Document & {modelContext?:Context}).modelContext ??
      (navigator as Navigator & {modelContext?:Context}).modelContext
    if(context?.registerTool)await context.registerTool(guideTool(getGuides()))
  }catch{
    // Browser policy and experimental API versions must never break the site.
  }
}
