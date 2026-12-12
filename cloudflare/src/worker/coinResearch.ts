import {guidePath,guideSchema} from '../shared/guides'
import {normal} from '../shared/learning'

// Source cards checked against the Mint's illustrated histories and mint-mark timeline.
// Bound a claim to the documented design period. Do not infer a mintage, specific
// facility, alloy, error, price or actual issue from a search phrase.
type Series={name:string;slug:string;denomination:string;years:[number,number];face:string;reverse:string;test:string}
const series:Series[]=[
  {name:'Washington quarter',slug:'quarter',denomination:'Quarter',years:[1935,1998],
   face:'Start with Washington’s profile. Find the date at the base of the portrait and read the final two digits from a second photograph taken in softer light.',
   reverse:'Look for an eagle with its wings outstretched. Find the arrows beneath its feet and the curved branches below. A drummer or a state scene calls for a different identification.',
   test:'Check the date under Washington against the eagle side. A double date ending in 1976 belongs with the Bicentennial design. State quarters began in 1999.'},
  {name:'Lincoln wheat cent',slug:'penny',denomination:'Cent',years:[1910,1958],
   face:'Find Lincoln’s profile, then move toward the date in the open field in front of him. Keep the edge in view so a rim shadow cannot hide the final digit.',
   reverse:'Follow each side of ONE CENT upward. Look for two separate wheat ears framing the words. If you see a building with columns, look again at the date.',
   test:'Check the last digit especially carefully near the change from wheat ears in 1958 to the Lincoln Memorial in 1959. Compare the reverse before using color as a clue.'},
  {name:'Lincoln Memorial cent',slug:'penny',denomination:'Cent',years:[1959,2008],
   face:'Look for Lincoln facing right and read the date in front of his portrait. Photograph the area below the numerals before deciding whether a small letter is visible.',
   reverse:'Start with the steps and the row of columns on the Lincoln Memorial. Use the roofline to orient the coin. Compare the full outline before interpreting a line inside the building.',
   test:'The Memorial design spans 1959 through 2008. A scene from Lincoln’s life points to a different reverse. Keep the denomination and date visible when comparing photographs.'},
  {name:'Jefferson nickel',slug:'nickel',denomination:'Nickel',years:[1939,2003],
   face:'Locate the date along the rim beside Jefferson. Start with the complete legend and then enlarge just the date. Check that the last numeral is separate from the rim.',
   reverse:'Trace the dome and portico of Monticello. Check the inscription below the building and look for FIVE CENTS before interpreting the small details of the steps.',
   test:'Compare the building with the original Jefferson design. The 2004 and 2005 Westward Journey reverses break the run of this design, and Monticello returned in a new rendering in 2006.'},
  {name:'Roosevelt dime',slug:'dime',denomination:'Dime',years:[1946,2025],
   face:'Check the portrait against Roosevelt’s profile and read the date near the lower edge. On a small coin, a second photo focused on the numerals can settle a doubtful reading.',
   reverse:'Orient the torch vertically. Look for a branch on each side and read ONE DIME along the rim. Do not use the portrait alone to identify a worn example.',
   test:'Compare the date to the first Roosevelt dime in 1946. An earlier reading needs a second look at the portrait, especially if the torch is difficult to make out.'},
  {name:'Kennedy half dollar',slug:'half-dollar',denomination:'Half dollar',years:[1964,2025],
   face:'Read the date below Kennedy’s portrait, keeping both ends of the date visible. Check for a second group of digits before recording a single year.',
   reverse:'Look for the eagle and shield in the center and confirm HALF DOLLAR at the rim. A building in the middle calls for a check against Independence Hall on the Bicentennial design.',
   test:'Kennedy appeared on the half dollar in 1964. If the portrait is Franklin and the other side shows a bell, check whether the final digit has been misread.'}
]
const mint='https://www.usmint.gov/learn/'
// An editor may have used a more specific slug, such as 1944-wheat-penny.
// Match by date and denomination as well as by the literal title and path.
export function guideCoverage(rows:{path:string;keyword:string}[]){
  const index=new Map<string,string>()
  for(const {keyword,path} of rows){
    index.set(normal(keyword),path)
    index.set(path,path)
    if(!path.startsWith('/reference/us-coins/'))continue
    for(const phrase of [keyword,path.split('/').at(-1)!.replaceAll('-',' ')]){
      const coin=candidate(phrase)
      if(coin)index.set(coin.path,path)
    }
  }
  return index
}

export function candidate(topic:string){
  const q=normal(topic)
  // Only an unambiguous US date and denomination may open a new record.
  const found=q.match(/^(?:(?:how much is (?:a |an )?|value of (?:a |an )?|us |american ))?((?:19|20)\d{2})[ -]+(?:(?:p|d|s) )?(?:(?:lincoln |jefferson |roosevelt |washington |kennedy |wheat |memorial ))?(quarter|penny|cent|nickel|dime|half[ -]dollar)s?(?: (?:value|worth|coin|mint mark|no mint mark|silver|price|worth today|value today))?\??$/)
  if(!found)return
  const year=Number(found[1]),slug=found[2].replace(' ','-').replace(/^cent$/,'penny')
  if((slug==='quarter'||slug==='half-dollar')&&[1975,1976].includes(year))return
  if(slug==='nickel'&&year>=1942&&year<=1945)return
  const s=series.find(x=>x.slug===slug&&x.years[0]<=year&&x.years[1]>=year)
  if(!s)return
  for(const qualifier of ['lincoln','jefferson','roosevelt','washington','kennedy','wheat','memorial']){
    if(q.includes(qualifier)&&!s.name.toLowerCase().includes(qualifier))return
  }
  const noMark=year>=1965&&year<=1967
  const era=noMark?'unmarked':year<1965?'early':year<1980?'return':'modern'
  const mark=noMark?'The Mint left mint marks off circulating coins dated 1965, 1966 and 1967. Record the absence rather than assigning a mint from the blank space.':
    slug==='penny'?'Check for a small letter beneath the date. Record only the letter you can see. A blank area is not evidence of a special variety.':
    year<1965?'Check the reverse for a small mint letter as well as the portrait side. If the surface is worn, leave the mint field open.':
    year<1980?'Mint marks returned in 1968 on the portrait side. Photograph the open field close to the date before calling the area blank.':
    'Look on the portrait side for a letter. The Mint began using P across the denominations other than the cent in 1980. Check the letter against the Mint’s illustrations.'
  const keyword=year+' '+slug.replace('-',' ')
  const transition=(slug==='quarter'||slug==='dime')?
    (year<1965?'This date precedes the 1965 change to clad circulating coins.':'The date falls in the clad circulation era that began in 1965. A date alone cannot establish the metal of a collector issue.'):''
  const guide=guideSchema.parse({
    category:'us-coins',slug:year+'-'+slug,title:year+' '+s.name+' identification and mint marks',keyword,
    issuer:'United States',denomination:s.denomination,period:String(year),
    summary:'Checking a '+keyword+'? Compare both sides with the '+s.name+' design. Read the date and mint area before comparing sales for the same issue and grade.',
    front:s.face+' '+mark,back:s.reverse+' '+transition,
    check:s.test+' For a price comparison, match the '+year+' date, mint, finish and condition to documented completed sales. Keep asking prices separate. Leave the estimate blank without comparable evidence.',
    sources:[{name:'U.S. Mint · '+s.denomination+' designs and history',url:mint+'coins-and-medals/circulating-coins/'+s.slug},
      {name:'U.S. Mint · Mint marks and date exceptions',url:mint+'collecting-basics/mint-marks'}]
  })
  return {guide,path:guidePath(guide),family:s.name+' / '+era,period:s.years}
}
