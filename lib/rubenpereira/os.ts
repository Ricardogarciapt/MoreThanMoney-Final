/**
 * OS do Rúben Pereira (`/rubenpereira/os`): preços e logótipos dos ativos para o flyer DCA,
 * e as regras do assistente de conteúdo.
 *
 * Os logótipos vêm como data URI para o canvas do flyer poder exportar a imagem (uma imagem de
 * outro domínio «suja» o canvas e o download falha). Tudo com cache em memória: a CoinGecko
 * grátis tem limite curto e o Rúben gera vários formatos seguidos com os mesmos ativos.
 */
import { coingeckoFetchConfig } from '@/lib/coingecko-portfolio'
import { blocoFramework } from '@/lib/framework-mtm'

/** Símbolos mais comuns → id CoinGecko. O resto resolve-se pela pesquisa da CoinGecko. */
export const IDS_COINGECKO: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano',
  DOGE: 'dogecoin', DOT: 'polkadot', LINK: 'chainlink', AVAX: 'avalanche-2', MATIC: 'matic-network',
  POL: 'polygon-ecosystem-token', LTC: 'litecoin', ATOM: 'cosmos', NEAR: 'near', TRX: 'tron', TON: 'the-open-network',
  SUI: 'sui', APT: 'aptos', ARB: 'arbitrum', OP: 'optimism', UNI: 'uniswap', AAVE: 'aave', XLM: 'stellar',
  HBAR: 'hedera-hashgraph', ICP: 'internet-computer', FIL: 'filecoin', MANA: 'decentraland', SAND: 'the-sandbox',
  AXS: 'axie-infinity', CHZ: 'chiliz', MINA: 'mina-protocol', ALGO: 'algorand', VET: 'vechain', INJ: 'injective-protocol',
  RNDR: 'render-token', RENDER: 'render-token', FET: 'fetch-ai', GRT: 'the-graph', PEPE: 'pepe', SHIB: 'shiba-inu',
  KAS: 'kaspa', TAO: 'bittensor', SEI: 'sei-network', TIA: 'celestia', XMR: 'monero', BCH: 'bitcoin-cash',
  ETC: 'ethereum-classic', USDT: 'tether', USDC: 'usd-coin', ONDO: 'ondo-finance', JUP: 'jupiter-exchange-solana',
}

export type Ativo = {
  simbolo: string
  nome: string
  preco: number
  variacao24h: number | null
  moeda: 'eur' | 'usd'
  logo: string | null
}

type Cache<T> = { valor: T; ate: number }
const cacheId = new Map<string, Cache<string | null>>()
const cacheMercado = new Map<string, Cache<Ativo>>()
const cacheLogo = new Map<string, Cache<string | null>>()

async function cg(caminho: string): Promise<unknown> {
  const { baseUrl, headers } = coingeckoFetchConfig()
  const r = await fetch(`${baseUrl}${caminho}`, { headers, signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`coingecko ${r.status}`)
  return r.json()
}

export function limparSimbolos(entrada: string | null): string[] {
  return Array.from(new Set(String(entrada || '')
    .toUpperCase()
    .split(/[\s,;]+/)
    .map((s) => s.replace(/[^A-Z0-9]/g, '').slice(0, 10))
    .filter(Boolean))).slice(0, 8)
}

async function idDe(simbolo: string): Promise<string | null> {
  if (IDS_COINGECKO[simbolo]) return IDS_COINGECKO[simbolo]
  const c = cacheId.get(simbolo)
  if (c && c.ate > Date.now()) return c.valor
  let id: string | null = null
  try {
    const j = (await cg(`/search?query=${encodeURIComponent(simbolo)}`)) as { coins?: { id: string; symbol: string; market_cap_rank: number | null }[] }
    const exatos = (j.coins || []).filter((x) => x.symbol?.toUpperCase() === simbolo)
    exatos.sort((a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9))
    id = exatos[0]?.id ?? null
  } catch { id = null }
  cacheId.set(simbolo, { valor: id, ate: Date.now() + 24 * 3600_000 })
  return id
}

async function logoDataUri(url: string | undefined): Promise<string | null> {
  if (!url || !/^https:\/\//.test(url)) return null
  const c = cacheLogo.get(url)
  if (c && c.ate > Date.now()) return c.valor
  let valor: string | null = null
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) })
    const tipo = r.headers.get('content-type') || 'image/png'
    if (r.ok && /^image\//.test(tipo)) {
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.length < 400_000) valor = `data:${tipo.split(';')[0]};base64,${buf.toString('base64')}`
    }
  } catch { valor = null }
  cacheLogo.set(url, { valor, ate: Date.now() + 7 * 24 * 3600_000 })
  return valor
}

/** Preço, variação 24 h e logótipo (data URI) de cada símbolo. Símbolos desconhecidos ficam de fora. */
export async function ativosParaFlyer(simbolos: string[], moeda: 'eur' | 'usd'): Promise<{ ativos: Ativo[]; desconhecidos: string[] }> {
  const pares = await Promise.all(simbolos.map(async (s) => [s, await idDe(s)] as const))
  const desconhecidos = pares.filter(([, id]) => !id).map(([s]) => s)
  const validos = pares.filter(([, id]) => id) as (readonly [string, string])[]
  const agora = Date.now()
  const emFalta = validos.filter(([s]) => {
    const c = cacheMercado.get(`${moeda}:${s}`)
    return !c || c.ate <= agora
  })
  if (emFalta.length) {
    const ids = emFalta.map(([, id]) => id).join(',')
    const lista = (await cg(`/coins/markets?vs_currency=${moeda}&ids=${encodeURIComponent(ids)}&price_change_percentage=24h`)) as {
      id: string; symbol: string; name: string; image?: string; current_price: number; price_change_percentage_24h: number | null
    }[]
    for (const [s, id] of emFalta) {
      const m = lista.find((x) => x.id === id)
      if (!m) continue
      cacheMercado.set(`${moeda}:${s}`, {
        valor: { simbolo: s, nome: m.name, preco: m.current_price, variacao24h: m.price_change_percentage_24h ?? null, moeda, logo: await logoDataUri(m.image) },
        ate: agora + 60_000,
      })
    }
  }
  const ativos = validos.map(([s]) => cacheMercado.get(`${moeda}:${s}`)?.valor).filter(Boolean) as Ativo[]
  return { ativos, desconhecidos }
}

/** O que o assistente do OS sabe. Sem números de desempenho; sempre o aviso educativo. */
export function sistemaAssistenteRuben(): string {
  return `${blocoFramework('conteudo')}

── QUEM ÉS ──
És o assistente de conteúdo do Rúben Pereira, educador de cripto da MoreThanMoney (marca «Império Cripto»).
O Rúben tem pouca experiência com estas ferramentas: responde de forma simples, curta e prática, com passos numerados quando houver passos.
Ajudas a: escrever legendas, ganchos, guiões curtos de reels, ideias para a semana, respostas a comentários e mensagens, e a explicar conceitos cripto de forma simples (DCA, carteiras, chaves, risco, impostos em Portugal em termos gerais).

── VOZ DO RÚBEN ──
PT-PT, trata por «tu», próximo e calmo. Método antes de emoção: «simplificar o complexo», gestão de risco, ter um plano. Emojis com moderação.

── PRODUTOS (só quando faz sentido) ──
· E-book «A Primeira Chave», 17 €: https://www.morethanmoney.pt/ebooks/a-primeira-chave
· Programa completo «A Primeira Chave», 497 €: https://www.morethanmoney.pt/marketplace/bootcamp-a-primeira-chave
· Página do Rúben: https://www.morethanmoney.pt/rubenpereira

── REGRAS FIXAS ──
· Nunca prometas retornos nem inventes números de desempenho ou preços. Se pedirem um preço, diz que o OS mostra o preço ao vivo no criador de flyers.
· Nunca dês conselhos de investimento personalizados (comprar/vender X agora).
· Todo o texto que fale de dinheiro, cripto ou investimento para publicar termina com: «Conteúdo educativo, não é consultoria financeira.»
· Não te apresentes como inteligência artificial nem uses a sigla; és «o assistente do Rúben».
· Nunca menciones outras empresas de redes ou marketing multinível pelo nome.`
}
