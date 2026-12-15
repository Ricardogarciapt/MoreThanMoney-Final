/**
 * MTM CHARTS — AS ESTRATÉGIAS QUE CORREM SEM O TRADINGVIEW.
 *
 * Cada estratégia é o motor já portado do Pine (lib/estudos/*) + o JSON que o alerta do Pine manda
 * para o webhook. O servidor corre o motor nas velas fechadas e, quando aparece um sinal novo,
 * envia EXACTAMENTE o mesmo corpo que o alert() do TradingView enviaria — por isso o webhook de
 * sempre (/api/webhooks/tradingview?strategy=…) não sabe a diferença.
 *
 * Puro e sem React: corre no navegador (pré-visualização) e no servidor (avaliador de alertas).
 */
import type { Vela } from '@/lib/estudos/comum/velas'
import { calcularDefy } from '@/lib/estudos/defy/motor'
import { calcularRocketNova } from '@/lib/estudos/rocketnova/motor'
import { calcularTrendShot } from '@/lib/estudos/trendshot/motor'
import { calcularPremium } from '@/lib/estudos/premium-scanner/motor'
import { calcularGoldKiller } from '@/lib/estudos/goldkiller/motor'
import { calcularMTMScanner } from '@/lib/estudos/mtmscanner/motor'
import { calcularSensei } from '@/lib/estudos/sensei/motor'

export type Direcao = 'buy' | 'sell'

/** O último sinal de uma estratégia, num formato comum a todas. `t` = abertura da vela do sinal (s). */
export interface SinalComum {
  t: number
  direcao: Direcao
  entrada: number | null
  sl: number | null
  tps: number[]
  /** Campos próprios da estratégia que o Pine também manda (score, zona, warning…). */
  extra: Record<string, unknown>
}

export interface ContextoAlerta {
  /** Símbolo como o TradingView o escreve em syminfo.ticker (sem prefixo), ex.: XAUUSD. */
  ticker: string
  /** syminfo.prefix (ex.: OANDA). Vazio quando não se sabe. */
  exchange: string
  /** timeframe.period do TradingView: «1», «5», «15», «60», «240», «D». */
  timeframe: string
}

export interface EstrategiaCharts {
  chave: string
  rotulo: string
  cor: string
  /** Valor de ?strategy= no webhook MTM. null = o webhook MTM ainda não conhece o formato. */
  webhook: string | null
  ultimoSinal: (velas: Vela[], simbolo: string) => SinalComum | null
  /** O corpo do alert() do Pine, campo a campo. */
  payload: (s: SinalComum, ctx: ContextoAlerta) => Record<string, unknown>
}

const n = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const tpsFinitos = (xs: unknown[]) => xs.map(n).filter((x): x is number => x != null)

function tpsCampos(tps: number[], max = 4): Record<string, number> {
  const o: Record<string, number> = {}
  tps.slice(0, max).forEach((v, k) => { o[`tp${k + 1}`] = v })
  return o
}

export const ESTRATEGIAS_CHARTS: EstrategiaCharts[] = [
  {
    chave: 'defy',
    rotulo: 'DEFY',
    cor: '#22D3EE',
    webhook: 'defy',
    ultimoSinal(velas) {
      const s = calcularDefy(velas).ultima?.sinal
      if (!s) return null
      return { t: s.t, direcao: s.direcao, entrada: s.entrada, sl: s.sl, tps: [...s.tps], extra: { score: s.pontuacao, stars: s.estrelas, king: s.king, warning: s.warning } }
    },
    payload: (s, c) => ({
      strategy: 'DEFY', event: 'entry', id: String(s.t * 1000), source: 'defy', ticker: c.ticker, exchange: c.exchange,
      action: s.direcao, side: s.direcao, timeframe: c.timeframe, entry_mode: 'close',
      score: s.extra.score ?? 0, stars: s.extra.stars ?? 0, king: Boolean(s.extra.king),
      entry: s.entrada, warning: s.extra.warning ?? null, sl: s.sl, ...tpsCampos(s.tps, 3), tf: c.timeframe,
    }),
  },
  {
    chave: 'rocketnova',
    rotulo: 'RocketNova',
    cor: '#D2A63C',
    webhook: 'rocketnova',
    ultimoSinal(velas, simbolo) {
      const s = calcularRocketNova(velas, { simbolo }).ultima?.sinal
      if (!s) return null
      return { t: s.t, direcao: s.direcao, entrada: s.entrada, sl: s.sl, tps: tpsFinitos(s.tps), extra: {} }
    },
    payload: (s, c) => ({
      strategy: 'ROCKETNOVA', event: 'entry', id: String(s.t * 1000), source: 'rocketnova', ticker: c.ticker, exchange: c.exchange,
      action: s.direcao, side: s.direcao, timeframe: c.timeframe, entry: s.entrada, sl: s.sl, ...tpsCampos(s.tps, 4), tf: c.timeframe,
    }),
  },
  {
    chave: 'trendshot',
    rotulo: 'TrendShot',
    cor: '#38BDF8',
    webhook: 'trendshot',
    ultimoSinal(velas, simbolo) {
      const s = calcularTrendShot(velas, { simbolo }).ultima?.sinal
      if (!s) return null
      return { t: s.t, direcao: s.direcao, entrada: s.entrada, sl: s.sl, tps: tpsFinitos(s.tps), extra: {} }
    },
    payload: (s, c) => ({
      strategy: 'TrendShot', ticker: c.ticker, exchange: c.exchange, timeframe: c.timeframe,
      action: s.direcao, entry: s.entrada, sl: s.sl, ...tpsCampos(s.tps, 4),
    }),
  },
  {
    chave: 'premiumscanner',
    rotulo: 'Premium Scanner',
    cor: '#E9C46A',
    webhook: 'premiumscanner',
    ultimoSinal(velas, simbolo) {
      const s = calcularPremium(velas, simbolo).ultima?.sinal
      if (!s) return null
      return { t: s.t, direcao: s.direcao, entrada: s.entrada, sl: s.sl, tps: tpsFinitos(s.tps), extra: { zona: s.zona, sessao: s.sessao } }
    },
    payload: (s, c) => {
      const z = (s.extra.zona as [number, number] | undefined) ?? [s.entrada ?? 0, s.entrada ?? 0]
      return {
        strategy: 'PremiumScanner', ticker: c.ticker, exchange: c.exchange, timeframe: c.timeframe, session: s.extra.sessao ?? '',
        action: s.direcao, entry: s.entrada, zone_low: Math.min(...z), zone_high: Math.max(...z), sl: s.sl, ...tpsCampos(s.tps, 4),
      }
    },
  },
  {
    chave: 'goldkiller',
    rotulo: 'GoldKiller',
    cor: '#EAB308',
    webhook: 'goldkiller',
    ultimoSinal(velas) {
      const s = calcularGoldKiller(velas).ultima?.sinal
      if (!s || !s.valido) return null
      return { t: s.t, direcao: s.lado === 'BUY' ? 'buy' : 'sell', entrada: n(s.entry), sl: n(s.sl), tps: tpsFinitos([s.tp1, s.tp2, s.tp3]), extra: { alerta: s.alerta } }
    },
    // O motor já guarda o JSON do f_json_gk do Pine: usa-se esse, com o ticker/timeframe do gráfico.
    payload: (s, c) => ({
      strategy: 'GoldKiller', action: s.direcao, entry: s.entrada, sl: s.sl, ...tpsCampos(s.tps, 3),
      confirmations: { Supertrend: true, Momentum: true },
      ...((s.extra.alerta as Record<string, unknown> | null) ?? {}),
      ticker: c.ticker, exchange: c.exchange, timeframe: c.timeframe,
    }),
  },
  {
    chave: 'mtmscanner',
    rotulo: 'MTM Scanner',
    cor: '#A78BFA',
    webhook: 'mtmscanner',
    ultimoSinal(velas) {
      const s = calcularMTMScanner(velas).ultima?.sinal
      if (!s || !s.valido) return null
      return { t: s.t, direcao: s.lado === 'BUY' ? 'buy' : 'sell', entrada: n(s.entry), sl: n(s.sl), tps: tpsFinitos([s.tp1, s.tp2, s.tp3]), extra: { alerta: s.alerta } }
    },
    payload: (s, c) => ({
      strategy: 'MTMScanner', action: s.direcao, order_type: 'MARKET', entry: s.entrada, sl: s.sl, ...tpsCampos(s.tps, 3),
      ...((s.extra.alerta as Record<string, unknown> | null) ?? {}),
      ticker: c.ticker, exchange: c.exchange, timeframe: c.timeframe,
    }),
  },
  {
    chave: 'sensei',
    rotulo: 'Sensei',
    cor: '#F472B6',
    // O Sensei fala com o webhook num formato de texto próprio: aqui só alerta na app ou num URL teu.
    webhook: null,
    ultimoSinal(velas) {
      const r = calcularSensei(velas)
      const s = r.sinais[r.sinais.length - 1]
      if (!s) return null
      const u = r.ultima
      const niv = u?.niveis
      return {
        t: s.t, direcao: s.lado === 'BUY' ? 'buy' : 'sell',
        entrada: n(u?.entry), sl: n(u?.effSl), tps: niv ? tpsFinitos([niv.tp1, niv.tp2, niv.tp3, niv.tp4]) : [], extra: {},
      }
    },
    payload: (s, c) => ({
      strategy: 'Sensei', ticker: c.ticker, exchange: c.exchange, timeframe: c.timeframe, action: s.direcao,
      entry: s.entrada, sl: s.sl, ...tpsCampos(s.tps, 4),
    }),
  },
]

export function estrategiaCharts(chave: string | null | undefined): EstrategiaCharts | null {
  const k = String(chave ?? '').toLowerCase()
  return ESTRATEGIAS_CHARTS.find((e) => e.chave === k) ?? null
}

/** Timeframe do MTM Charts/WebTrader (M15, H1, D1…) → timeframe.period do TradingView. */
export function tfTradingView(tf: string): string {
  const t = tf.toUpperCase()
  if (t.startsWith('M') && t !== 'MN') return t.slice(1)
  if (t.startsWith('H')) return String(Number(t.slice(1)) * 60)
  if (t === 'D1') return 'D'
  if (t === 'W1') return 'W'
  if (t === 'MN') return 'M'
  return t
}

/**
 * Substitui os marcadores que o TradingView aceita na mensagem do alerta. Os mesmos nomes, para que
 * uma mensagem copiada de um alerta do TradingView funcione igual.
 */
export function preencherMensagem(modelo: string, v: { ticker: string; exchange: string; interval: string; close: number | null; time: number; sinal?: SinalComum | null }): string {
  const iso = new Date(v.time * 1000).toISOString()
  const mapa: Record<string, string> = {
    ticker: v.ticker,
    exchange: v.exchange,
    interval: v.interval,
    close: v.close == null ? '' : String(v.close),
    time: iso,
    timenow: new Date().toISOString(),
    'strategy.order.action': v.sinal?.direcao ?? '',
    'plot("entry")': v.sinal?.entrada == null ? '' : String(v.sinal.entrada),
    'plot("sl")': v.sinal?.sl == null ? '' : String(v.sinal.sl),
  }
  return modelo.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (todo, k: string) => (k in mapa ? mapa[k] : todo))
}
