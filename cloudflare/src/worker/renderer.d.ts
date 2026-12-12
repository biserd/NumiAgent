declare module '*dist-server/render.js' {
  export function render(path:string,appStoreAvailable:boolean,growth?:import('../shared/growth').GrowthPage):Promise<string>
}
