declare module '*dist-server/render.js' {
  export function render(path:string,appStoreAvailable:boolean,growth?:import('../shared/growth').GrowthPage,lang?:import('../shared/locale').Language,base?:import('../shared/locale').Dictionary,extra?:import('../shared/locale').Dictionary):Promise<string>
}
