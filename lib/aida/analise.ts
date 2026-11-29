/**
 * ANÁLISE TÉCNICA, LEITURA DE PREÇO E DCA NO CHAT (pedido do Ricardo, 29/11/2026).
 *
 * Quando um membro pede à AIDA uma leitura técnica, um preço ou um plano de DCA, ela responde com
 * números reais de velas públicas (lib/sinais/grafico-velas, a mesma fonte dos gráficos) e uma
 * explicação educativa. Nunca dá recomendações de compra ou venda, nunca mostra saldos nem
 * desempenho, e acaba sempre com o aviso de conteúdo educativo.
 */
import { velasDoSinal, type SinalGrafico } from '@/lib/sinais/grafico-velas'
import type { VelaRef } from '@/lib/mercado/referencias'
import { chamarIAGratis } from '@/lib/ia/chamar'

export const AVISO_ANALISE = '⚠️ Conteúdo educativo. Não é consultoria financeira nem recomendação de compra ou venda.'

const SIMBOLOS: Array<{ re: RegExp; ticker: string; nome: string }> = [
  { re: /\b(ouro|xau|xauusd|gold)\b/i, ticker: 'OANDA:XAUUSD', nome: 'XAUUSD (ouro)' },
  { re: /\b(btc|bitcoin|btcusd|btcusdt)\b/i, ticker: 'BINANCE:BTCUSDT', nome: 'BTC/USDT' },
  { re: /\b(eth|ethereum|ethusdt)\b/i, ticker: 'BINANCE:ETHUSDT', nome: 'ETH/USDT' },
  { re: /\b(eurusd|eur\/usd)\b/i, ticker: 'OANDA:EURUSD', nome: 'EUR/USD' },
]

/** O que o membro pede, se for coisa desta área. Puro. */
export function pedidoDeAnalise(texto: string | null | undefined): { tipo: 'tecnica' | 'preco' | 'dca'; simbolo: { ticker: string; nome: string } | null } | null {
  const t = String(texto ?? '')
  const simbolo = SIMBOLOS.find((s) => s.re.test(t)) ?? null
  if (/\bdca\b|dollar cost|custo médio|investir (todos os )?meses/i.test(t)) return { tipo: 'dca', simbolo }
  if (/análise técnica|analise tecnica|leitura técnica|leitura tecnica|\brsi\b|tendência|tendencia|suporte|resistência|resistencia/i.test(t)) return { tipo: 'tecnica', simbolo }
  if (/\bpreço\b|\bpreco\b|quanto está|quanto esta|cotação|cotacao/i.test(t)) return { tipo: 'preco', simbolo }
  return null
}

/** Média exponencial. Puro. */
export function ema(valores: number[], periodo: number): number | null {
  if (valores.length < periodo) return null
  const k = 2 / (periodo + 1)
  let e = valores.slice(0, periodo).reduce((s, v) => s + v, 0) / periodo
  for (let i = periodo; i < valores.length; i++) e = valores[i] * k + e * (1 - k)
  return e
}

/** RSI de Wilder (14). Puro. */
export function rsi(valores: number[], periodo = 14): number | null {
  if (valores.length < periodo + 1) return null
  let ganho = 0
  let perda = 0
  for (let i = 1; i <= periodo; i++) {
    const d = valores[i] - valores[i - 1]
    if (d >= 0) ganho += d
    else perda -= d
  }
  let mg = ganho / periodo
  let mp = perda / periodo
  for (let i = periodo + 1; i < valores.length; i++) {
    const d = valores[i] - valores[i - 1]
    mg = (mg * (periodo - 1) + Math.max(d, 0)) / periodo
    mp = (mp * (periodo - 1) + Math.max(-d, 0)) / periodo
  }
  if (mp === 0) return 100
  return 100 - 100 / (1 + mg / mp)
}

/** Leitura técnica em texto com números reais. Puro. */
export function leituraTecnica(velas: VelaRef[], nome: string): string {
  const fechos = velas.map((v) => v.c)
  const ultimo = fechos[fechos.length - 1]
  const e20 = ema(fechos, 20)
  const e50 = ema(fechos, 50)
  const r = rsi(fechos, 14)
  const janela = velas.slice(-20)
  const maximo = Math.max(...janela.map((v) => v.h))
  const minimo = Math.min(...janela.map((v) => v.l))
  let tendencia = 'lateral'
  if (e20 != null && e50 != null) {
    if (ultimo > e50 && e20 > e50) tendencia = 'de alta'
    else if (ultimo < e50 && e20 < e50) tendencia = 'de baixa'
  }
  const estadoRsi = r == null ? 'sem dados suficientes' : r >= 70 ? 'sobrecomprado (acima de 70)' : r <= 30 ? 'sobrevendido (abaixo de 30)' : 'zona neutra'
  const f = (n: number | null) => (n == null ? 'n.d.' : n.toFixed(2))
  return [
    `Ativo: ${nome}. Último fecho: ${f(ultimo)}.`,
    `Médias: EMA20 ${f(e20)}, EMA50 ${f(e50)}. Tendência ${tendencia}.`,
    `RSI(14): ${f(r)}, ${estadoRsi}.`,
    `Últimas 20 velas: máximo ${f(maximo)}, mínimo ${f(minimo)}.`,
  ].join('\n')
}

/** Texto educativo sobre DCA, sem valores pessoais. Puro. */
export function explicacaoDca(): string {
  return 'DCA (dollar cost averaging) é investir um valor fixo em intervalos regulares, independentemente do preço. Ajuda a suavizar o efeito da volatilidade no preço médio de compra, mas não garante lucro nem protege de perdas. Antes de definir um plano, convém ver o horizonte, o risco que aceitas e quanto podes investir sem prejuízo do teu dia a dia.'
}

/**
 * Resposta da AIDA ao pedido de análise. Devolve null se o pedido não for desta área.
 * Nunca lança: se não houver dados de mercado, diz isso e pergunta o ativo.
 */
export async function respostaDeAnalise(texto: string, nome: string): Promise<string | null> {
  const pedido = pedidoDeAnalise(texto)
  if (!pedido) return null
  try {
    if (pedido.tipo === 'dca') {
      const o = await chamarIAGratis({
        sistema: 'És a AIDA, assistente educativa da comunidade MoreThanMoney. Português de Portugal, tratamento «tu». Explica DCA em 2 frases, sem recomendar nada nem prometer lucro.',
        mensagens: [{ role: 'user', content: `${nome} pergunta sobre DCA: «${texto.slice(0, 400)}». Responde em 2 frases.` }],
        maxTokens: 160,
        temperatura: 0.5,
        tarefa: 'aida-analise-dca',
        preferencia: 'rapido',
      }).catch(() => null)
      return `${o?.texto?.trim() || explicacaoDca()}\n\n${AVISO_ANALISE}`
    }

    const simbolo = pedido.simbolo ?? SIMBOLOS[0]
    const timeframe = /\b(diári|diari|diário|daily|dia)\b/i.test(texto) ? 'D' : '60'
    const sig: SinalGrafico = { ticker: simbolo.ticker, timeframe, direcao: 'buy', neutro: true, entry: null, sl: null, tps: [], emSeg: Math.floor(Date.now() / 1000) }
    const velas = await velasDoSinal(sig)
    if (!velas.length) return `Não consegui ler o gráfico de ${simbolo.nome} agora. Tenta daqui a pouco, ou diz-me outro ativo.\n\n${AVISO_ANALISE}`

    const leitura = leituraTecnica(velas, simbolo.nome)
    const o = await chamarIAGratis({
      sistema: 'És a AIDA, assistente educativa da comunidade MoreThanMoney. Português de Portugal, tratamento «tu». Explicas a leitura técnica com os números dados, em 2 a 3 frases. Não dás recomendação de compra ou venda, não preves preços e não prometes lucros.',
      mensagens: [{ role: 'user', content: `${nome} pediu uma leitura técnica.\n${leitura}\nExplica o que estes números mostram, sem recomendar nada.` }],
      maxTokens: 220,
      temperatura: 0.4,
      tarefa: 'aida-analise-tecnica',
      preferencia: 'rapido',
    }).catch(() => null)
    return `📊 ${leitura}\n\n${o?.texto?.trim() ?? ''}\n\n${AVISO_ANALISE}`.trim()
  } catch {
    return `Não consegui fazer a leitura agora. Tenta daqui a pouco.\n\n${AVISO_ANALISE}`
  }
}
