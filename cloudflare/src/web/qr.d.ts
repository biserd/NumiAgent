declare module 'qrcode' {
  const qr:{toCanvas:(canvas:HTMLCanvasElement,value:string,options:{width:number;margin:number})=>Promise<void>}
  export default qr
}
