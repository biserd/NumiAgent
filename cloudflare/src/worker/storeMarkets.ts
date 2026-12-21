// A market is a storefront/language pair. Never infer one storefront from another.
export const markets={
  us:{locale:'en-US',location:2840,language:'en',name:'NumiAgent: Coin Scanner',subtitle:'Private Coins & Banknotes'},
  es:{locale:'es-ES',location:2724,language:'es',name:'NumiAgent: Escáner de monedas',subtitle:'Monedas y billetes'},
  mx:{locale:'es-MX',location:2484,language:'es',name:'NumiAgent: Escáner de monedas',subtitle:'Monedas y billetes'},
  br:{locale:'pt-BR',location:2076,language:'pt',name:'NumiAgent: Leitor de moedas',subtitle:'Moedas e cédulas'}
} as const
export type Market=keyof typeof markets
export const marketCodes=Object.keys(markets) as Market[]
// A controlled vocabulary is a filter, never a source of keyword proposals.
// Keep accents in output even when the observed search omits them.
const vocabulary={
  en:'us old euro world ancient roman greek foreign canadian canada private offline coin coins banknotes banknote bank note paper money dollar bill collector collecting collection catalog inventory identifier identification penny quarter sets checklist scanner scan scanning id app numismatics album book by picture identify of',
  es:'de del el la las los y mi mis un una por con sin para en a app foto cámara escáner escanear escanea identificar identifica identificador identificación reconocer reconocimiento colección colecciones coleccionista coleccionismo coleccionar inventario catálogo álbum numismática numismático numismáticos antiguas antiguos antigua romanas romana griegas internacionales extranjeras mundo mundial raras viejas moneda monedas billete billetes papel lista series serie conexión privada valor faciales euros euro pesetas peseta céntimos conmemorativas españolas españa pesos peso centavos mexicanas mexicanos méxico 1 2 5 10 20 50',
  pt:'de da do das dos a o as os e com sem para em minha por app foto câmera scanner escanear digitalizar leitor identificar identifica identificador identificação reconhecer reconhecimento coleção coleções colecionador colecionismo colecionar inventário catálogo álbum numismática numismático antigas antiga antigos romanas estrangeiras mundo raras moeda moedas cédula cédulas nota notas papel dinheiro lista séries série internet offline privada valor reais real centavos brasileiras brasil comemorativas cruzeiros 1 2 5 10 20 50'
}
const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'')
const dictionaries=Object.fromEntries(Object.entries(vocabulary).map(([lang,words])=>[lang,new Map(words.split(' ').map(w=>[fold(w),w]))]))
const subject={
  en:/\b(?:coins?|banknotes?|bank note|paper money|numismatics|penny|quarter|dollar bill)\b/,
  es:/\b(?:monedas?|billetes?|numismatica|pesetas?|euros?|pesos|centavos)\b/,
  pt:/\b(?:moedas?|cedulas?|numismatica|papel moeda|dinheiro antigo)\b/
}
const ignored=new Set('us by of app id de del el la las los y mi mis un una por con sin para en a da do das dos o as os e com sem em minha'.split(' '))
export function nativeWords(market:Market,query:string){
  const {language}=markets[market]
  const q=fold(query)
  if(!subject[language].test(q))return []
  const dict=dictionaries[language]
  const parts=q.split(' ')
  if(!parts.every(word=>dict.has(word)))return []
  return parts.filter(w=>!ignored.has(w)&&!/^\d+$/.test(w)).map(w=>dict.get(w)!)
}
export function storeIntent(s:string){
  const q=fold(s)
  if(/bank ?note|paper money|currency collection|dollar bill|billete|cedula|papel moeda|dinheiro/.test(q))return 'Banknotes'
  if(/coin sets?|checklist|album|coin book|\b(lista|series?|conmemorativas|comemorativas)\b/.test(q))return 'Sets'
  if(/ancient|roman|world|euro|canad|foreign|old coins|antigu|antig|griega|extranj|estrang|mundo|peseta|pesos|reais/.test(q))return 'World'
  if(/collection|collecting|collector|invent|catalog|numismat|colec/.test(q))return 'Collection'
  return 'Scan'
}
