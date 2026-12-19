import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * ATIVOS DE FORA DO NOSSO MOTOR para a pesquisa do MTM Charts (19/12, Ricardo: «permite a abertura
 * de todos os ativos de TradingView disponíveis mesmo se fora do nosso motor e VPS»).
 *
 * GET ?q=AAPL → { simbolos: [{ symbol, nome, classe, bolsa }] }
 *   · Yahoo (acções, ETF, índices, forex, futuros, cripto) → `YF:<ticker>`; as velas vêm do Yahoo
 *     pelo próprio ticker (lib/mercado/referencias.ts).
 *   · Binance spot (todos os pares) → o par tal como está (SOLUSDT…), velas da Binance.
 * Só análise: sem conta, sem preço do nosso motor. Dados públicos, cache na CDN 5 min.
 */
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; MTM/1.0)' }

let paresBinance: { em: number; lista: string[] } | null = null
async function listaBinance(): Promise<string[]> {
  if (paresBinance && Date.now() - paresBinance.em < 6 * 3600_000) return paresBinance.lista
  for (const base of ['https://data-api.binance.vision', 'https://api.binance.com']) {
    try {
      const r = await fetch(`${base}/api/v3/ticker/price`, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
      if (!r.ok) continue
      const d = (await r.json()) as Array<{ symbol: string }>
      const lista = d.map((x) => x.symbol).filter((x) => /^[A-Z0-9]{2,16}USDT$/.test(x)) // só os USDT: são os que lib/mercado sabe desenhar
      paresBinance = { em: Date.now(), lista }
      return lista
    } catch { /* próxima */ }
  }
  return paresBinance?.lista ?? []
}

const CLASSE_YAHOO: Record<string, string> = {
  EQUITY: 'acao', ETF: 'etf', INDEX: 'indice', CURRENCY: 'forex', FUTURE: 'commodity', CRYPTOCURRENCY: 'cripto', MUTUALFUND: 'etf',
}

async function procurarYahoo(q: string) {
  for (const host of ['query2', 'query1']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=25&newsCount=0&listsCount=0`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(4000) })
      if (!r.ok) continue
      const d = (await r.json()) as { quotes?: Array<{ symbol?: string; shortname?: string; longname?: string; quoteType?: string; exchDisp?: string }> }
      return (d.quotes ?? [])
        .filter((x) => x.symbol && CLASSE_YAHOO[x.quoteType ?? ''])
        .map((x) => ({ symbol: `YF:${x.symbol!.toUpperCase()}`, nome: x.longname || x.shortname || x.symbol!, classe: CLASSE_YAHOO[x.quoteType!], bolsa: x.exchDisp ?? 'Yahoo' }))
    } catch { /* próximo */ }
  }
  return []
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim().toUpperCase().slice(0, 30)
  if (!q || !/^[A-Z0-9 .^=:-]+$/.test(q)) return NextResponse.json({ simbolos: [] })
  const semPrefixo = q.replace(/^YF:/, '')
  const [yahoo, binance] = await Promise.all([procurarYahoo(semPrefixo), listaBinance().catch(() => [])])
  const pares = binance.filter((s) => s.startsWith(semPrefixo.replace(/[^A-Z0-9]/g, ''))).slice(0, 15)
    .map((s) => ({ symbol: s, nome: s, classe: 'cripto', bolsa: 'Binance' }))
  const vistos = new Set<string>()
  const simbolos = [...pares, ...yahoo].filter((x) => (vistos.has(x.symbol) ? false : (vistos.add(x.symbol), true))).slice(0, 40)
  return NextResponse.json({ simbolos }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } })
}
