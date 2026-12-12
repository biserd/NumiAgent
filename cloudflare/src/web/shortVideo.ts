// Local export only. No media leaves the editor's browser.
export async function exportClip(frames:string[],name:string,progress:(n:number)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=720;canvas.height=1280
  const ctx=canvas.getContext('2d')!
  const mime=['video/mp4','video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))
  if(!mime||!frames.length)throw Error('Recording unsupported')
  const stream=canvas.captureStream(24)
  try{
    const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000})
    const parts:Blob[]=[]
    recorder.ondataavailable=e=>parts.push(e.data)
    const done=new Promise<void>((resolve,reject)=>{recorder.onstop=()=>resolve();recorder.onerror=()=>reject()})
    const gold='#f2c58b',paper='#fff6df'
    const gradient=ctx.createLinearGradient(0,0,720,1280)
    gradient.addColorStop(0,'#1e5149');gradient.addColorStop(1,'#081f1c')
    function wrap(value:string){
      let lines:string[]=[]
      for(let size=56;size>=24;size-=2){
        ctx.font=size+'px Georgia, serif'
        lines=['']
        for(const word of value.replace(/\//g,'/ ').split(' ')){
          const next=(lines.at(-1)+' '+word).trim().replace(/\/ /g,'/')
          if(ctx.measureText(next).width>566)lines.push(word)
          else lines[lines.length-1]=next
        }
        if(lines.length*size*1.28<700&&lines.every(l=>ctx.measureText(l).width<=570))return {lines,step:size*1.28}
      }
      throw Error('Copy too long')
    }
    const scenes=frames.map(wrap)
    recorder.start()
    const start=performance.now()
    while(true){
      const elapsed=performance.now()-start
      if(elapsed>=30000)break
      if(document.hidden){recorder.stop();await done;throw Error('Recording interrupted')}
      const index=Math.floor(elapsed/30000*scenes.length)
      const {lines,step}=scenes[index]
      ctx.fillStyle=gradient;ctx.fillRect(0,0,720,1280)
      ctx.fillStyle=gold;ctx.font='bold 31px system-ui';ctx.fillText('NumiAgent',72,145)
      ctx.font='24px system-ui';ctx.fillText('0'+(index+1)+' / 0'+frames.length,540,145)
      ctx.fillRect(72,185,576,1)
      ctx.fillText(['LOOK CLOSER','SIDE ONE','SIDE TWO','WHAT TO CHECK','READ THE GUIDE'][index],72,284)
      ctx.fillStyle=paper;ctx.font=step/1.28+'px Georgia, serif'
      lines.forEach((s,i)=>ctx.fillText(s,72,658+(i-(lines.length-1)/2)*step))
      ctx.fillStyle=gold;ctx.fillRect(72,1080,576*elapsed/30000,5)
      ctx.font='24px system-ui';ctx.fillText('numiagent.com',72,1148)
      progress(1+Math.floor(99*elapsed/30000))
      await new Promise(resolve=>setTimeout(resolve,40))
    }
    recorder.stop();await done
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(parts,{type:mime}))
    a.download=name+(mime.startsWith('video/mp4')?'.mp4':'.webm')
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }finally{stream.getTracks().forEach(t=>t.stop())}
}
