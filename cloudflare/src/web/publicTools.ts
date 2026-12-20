import {searchGuides,type Guide} from '../shared/guideSearch.ts'
type Context={registerTool(tool:ReturnType<typeof guideTool>):void|Promise<unknown>}


// Purely local lookup. Never inspect the DOM, read session data or transmit a query.
export function guideTool(guides:Guide[]){
  return {
    name:'find_numiagent_guides',
    description:'Find public NumiAgent collector guides by topic, such as Roman coins, banknotes or photography. Searches the bundled guide list in the current language. No collection or photo access.',
    inputSchema:{type:'object',properties:{topic:{type:'string',minLength:2,maxLength:100}},required:['topic'],additionalProperties:false},
    annotations:{readOnlyHint:true},
    async execute(input:{topic:string}){
      const results=searchGuides(guides,input?.topic).map(r=>r.guide)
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
