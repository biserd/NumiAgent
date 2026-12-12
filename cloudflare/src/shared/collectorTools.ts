export const collectorTools:Record<string,[string,string]>={
  checklist:['Coin collection checklist','Mark the issues you own, then download your missing pieces as a CSV. The checklist covers our reviewed field guides.'],
  inventory:['Coin and banknote inventory spreadsheet','Create a printable inventory and download a CSV for a spreadsheet. Entries stay in this tab until you close or reload it.'],
  'collection-value':['Collection value calculator','Add your own estimates for individual pieces. Use one currency throughout. This total stays in your browser.'],
  'sale-comparison':['Compare coin sale prices','Compare documented realized prices for the same issue and grade. Use one currency and consistent treatment of fees.'],
  quiz:['Coin identification quiz','Use a clue from a reviewed field guide to identify an issue, then check the answer against the source.'],
  'mint-marks':['US mint mark lookup','Choose a date or issue to see where to check the design and mint mark in a reviewed guide.'],
  composition:['Coin composition checks','Find reviewed notes on metal and composition. A photograph alone cannot establish composition.'],
  'banknote-identifier':['Identify a banknote from photos','Choose photos of a single note. Crop out names, serial numbers and other private details. Check the issuer and denomination before accepting a suggestion.'],
  'ancient-coin-identifier':['Identify an ancient coin','Start with both faces of one coin. Compare the portrait, visible letters and reverse design before recording an attribution.']
}
export const draftTools:Record<string,[string,string]>={
  measurements:['Coin weight and diameter search','Compare measurements with current U.S. Mint specifications. This check cannot authenticate a coin.'],
  rulers:['Roman emperor lookup','Compare visible letters with ruler names in the Nomisma reference list. Check the original attribution before recording a match.']
}
export const coinSizes:[string,number,number][]=[['Cent',2.50,19.05],['Nickel',5,21.21],['Dime',2.268,17.91],['Quarter',5.67,24.26]]
export function csvCell(s:string){
  return '"'+(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
}
export function summarize(values:number[]) {
  const sorted=values.filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b)
  const m=Math.floor(sorted.length/2)
  return {count:sorted.length,total:sorted.reduce((a,b)=>a+b,0),median:sorted.length?(sorted[m]+sorted[Math.floor((sorted.length-1)/2)])/2:null}
}
