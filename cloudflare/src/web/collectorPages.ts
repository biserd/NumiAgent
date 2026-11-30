import type { SitePage } from './sitePages'
import { iosLandingPath } from './launch'

export const photoIdPath = '/identify-coin-from-photo'
export const banknoteAppPath = '/banknote-inventory-app'
export const toolsGuidePath = '/blog/best-numismatic-tools-and-iphone-apps'

const ios = {href:iosLandingPath,label:'See the iPhone and iPad app'}
const photoGuide = {href:'/blog/photograph-coins-and-banknotes',label:'How to photograph coins and banknotes'}
const tools = {href:toolsGuidePath,label:'Compare numismatic tools and iPhone apps'}
const breadcrumbParent = {href:'/features',label:'Features'}
const lastModified = '2026-11-22'

export const collectorPages:Record<string,SitePage> = {
  [iosLandingPath]:{
    label:'iPhone & iPad',title:'Coin collection app for iPhone and iPad',
    seoTitle:'Coin Collection App for iPhone & iPad | NumiAgent',
    description:'Scan both sides of a coin or banknote and save one searchable record. Start a private collection on iPhone or iPad, even offline and without an account.',
    breadcrumbParent,lastModified,
    launchActions:true,
    image:{path:'/launch-media/iphone-collection.jpg',alt:'The NumiAgent iPhone collection list with two coins and a banknote'},
    sections:[
      {title:'Catalog the tray while it’s in front of you',paragraphs:[
        'Start scanning without an email. Take photos or add them from your library in either order. Each piece can have two sides under one record. Your photos and unfinished pieces are saved on the device so you can pick them up later.',
        'When the app has a useful suggestion, it fills in details for you to review. Correct a year or denomination before saving or keep a provisional record to research later.'
      ],links:[{href:photoIdPath,label:'Identify a coin from a photo'},photoGuide]},
      {title:'Find the record when you need it',paragraphs:[
        'Search the collection by the details you entered. Keep an unfamiliar piece alongside the ones you know, and pull up both images when you want to check a date, legend, or variety. The iPad layout puts the collection and the specimen side by side.'
      ],links:[{href:banknoteAppPath,label:'Organize a banknote collection'},{href:'/blog/start-a-digital-coin-catalog',label:'Set up a digital coin inventory'}]},
      {title:'Keep a backup you control',paragraphs:[
        'Export an encrypted backup and save the recovery key separately. If you want a spreadsheet, export a CSV and choose whether to include private fields. You can open a separate web account with email sign-in. Your on-device records stay on the device when you sign in.'
      ],links:[{href:'/privacy',label:'How NumiAgent handles your data'},tools]}
    ]
  },
  [photoIdPath]:{
    label:'Coin photo identification',title:'Identify a coin from a photo',
    seoTitle:'Identify a Coin From a Photo | NumiAgent',
    description:'Identify an unfamiliar coin from two photos. Review possible matches, check the date and mint mark, and save both sides in your private coin catalog.',
    breadcrumbParent,lastModified,
    launchActions:true,
    image:{path:'/launch-media/iphone-identification.jpg',alt:'The NumiAgent iPhone photo identification screen'},
    sections:[
      {title:'Give the app two clear views',paragraphs:[
        'Put the coin on a plain surface and use soft light from one side. Photograph the full edge and design on both faces. If the date, mint mark, or inscription is faint, take a close-up you can compare with the full image. Add the two main photos to the same piece in NumiAgent.'
      ],links:[photoGuide]},
      {title:'Check the details that distinguish look-alikes',paragraphs:[
        'On-device recognition reads visible clues and can suggest a match or a group of possible matches. Check the denomination, issuer, year, mint mark and inscriptions against the actual piece. Some ancient coins need the portrait, reverse design, weight and diameter to distinguish related types.',
        'If the suggestion is broad, keep what you can verify and leave the precise variety open. You can tap Search online and choose to send the piece’s photos for a second opinion.'
      ],links:[{href:'/blog/identify-roman-coins',label:'Identify a Roman coin from its legend and mint mark'},{href:'/api/v1/catalog',label:'See the reference catalog coverage'}]},
      {title:'Save the evidence with the identification',paragraphs:[
        'Keep both photos, the attribution you settled on, and the source that supports it under one searchable record. When you compare prices later, use sold lots for the same type and condition.'
      ],links:[ios,{href:'/blog/compare-coin-auction-prices',label:'Compare realized auction prices'},tools]}
    ]
  },
  [banknoteAppPath]:{
    label:'Banknote inventory',title:'Banknote identifier app for iPhone and iPad',
    seoTitle:'Banknote Identifier App & Paper Money Inventory | NumiAgent',
    description:'Identify and catalog paper money from a photo. See which details NumiAgent read from an 1896 silver certificate, then try your own note on iPhone or iPad.',
    breadcrumbParent,lastModified:'2026-11-29',
    launchActions:true,
    image:{path:'/collector-guides/1896-five-dollars.jpg',alt:'Face of the 1896 United States five-dollar silver certificate'},
    sections:[
      {title:'What the scanner read on a five-dollar silver certificate',paragraphs:[
        'We sent the face of this historical note through NumiAgent’s optional online search. It returned United States as the issuer and 5 Silver Dollars as the denomination. The series, year and signatures came back blank.',
        'The source identifies the note as the 1896 series. A collector can enter that date after checking the reference. A blank series is a useful reminder to check before distinguishing similar issues.'
      ],figure:{src:'/collector-guides/banknote-result.jpg',width:846,height:229,alt:'NumiAgent record showing United States, 5 Silver Dollars and a blank Year or period field',caption:'The actual identification fields in a demonstration web collection. The reference supplies the series date separately.'},links:[{href:'https://commons.wikimedia.org/wiki/File:5_Silver_US_Dollars_1896.jpg',label:'Inspect the public-domain note'},{href:'/blog/catalog-banknote-collection',label:'Catalog a banknote collection'}]},
      {title:'The note used in the scan',figure:{src:'/collector-guides/1896-five-dollars.jpg',width:640,height:277,alt:'Face of the Series of 1896 United States five-dollar silver certificate',caption:'The public-domain source photograph used for the identification above.'},paragraphs:[]},
      {title:'Give each note one searchable record',paragraphs:[
        'Photograph both sides with all four corners visible. Save the issuer, denomination and date or series with the images. Add a catalog reference when you have one. Keep similar notes as separate records so each physical note retains its own photos and history.'
      ],links:[{href:'/blog/catalog-banknote-collection',label:'How to catalog a paper money collection'},photoGuide]},
      {title:'Read the note and check the issue',paragraphs:[
        'NumiAgent can use visible wording to suggest an issuer, denomination, or date. Match the actual series, design and signatures against a reference when two issues look similar. If a series is unclear, save the fields you can verify and come back to it.'
      ],links:[{href:'/features#identification',label:'How photo identification works'}]},
      {title:'Bring a copy of the inventory with you',paragraphs:[
        'Keep the guest collection on your iPhone or iPad. Use an encrypted backup to preserve both photos and drafts, or export a CSV for a spreadsheet. You choose whether to include private fields. If you collect coins as well, both types can live in the same collection.'
      ],links:[ios,{href:'/privacy',label:'Read the privacy policy'},tools]}
    ]
  }
}
