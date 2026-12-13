// Deliberately synthetic paragraphs for local checks only. Never part of a production bundle.
import {readFileSync} from 'node:fs'
const guides=JSON.parse(readFileSync('editorial/guides.json','utf8'))
const g=guides.find(x=>x.slug==='1943-penny')
export const photoFile='editorial/'+g.image.digest+'.png'
export const bytes=readFileSync(photoFile)
export function example(time,paths=['/reference/us-coins/1943-penny','/reference/us-coins/1965-quarter']){
  const {front,back,check}=g
  const sources=[...new Map(guides.flatMap(t=>t.sources).map(s=>[s.url,s])).values()]
  const add=(name,url)=>({name,url})
  const refs=[add('Mint','https://www.usmint.gov/learn/collecting-basics/mint-marks'),add('NGC values','https://www.ngccoin.com/price-guide/coin-melt-values.aspx'),add('PCGS','https://www.pcgs.com/coinfacts/coin/5877')]
  for(const s of sources)if(!refs.some(r=>r.url===s.url))refs.push(s)
  const sections=Array.from({length:6},(_,i)=>({
    heading:'Fixture section '+i,refs:i<5?[i*2+1,i*2+2]:[1],
    paragraphs:[Array.from({length:125},(_,j)=>'w'+(i*150+j)).join(' ')],
    ...(i===0?{table:{columns:['Issue','Metal','Date'],rows:[['A','test','one'],['B','test','two']]}}:{})
  }))
  return {title:'1983 Washington quarter research fixture',summary:g.summary,front,back,check,sources:refs.slice(0,10),
    study:{checked:new Date(time*1000).toISOString().slice(0,10),sections,
      links:paths.map((path,i)=>({path,section:i+1,label:'Test guide '+i})),
      photo:{...g.image,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),format:'png',caption:'Image used by the isolated research validation fixture.'}}}
}
