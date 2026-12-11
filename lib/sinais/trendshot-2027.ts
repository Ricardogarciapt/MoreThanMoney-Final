/**
 * MTM AUTO TRENDSHOT 2027 — variante de TESTE do Trendshot (pedido do Ricardo, 11/12/2026).
 *
 * Nasceu da análise dos 176 trades de índices da mestre 77430739 (27/10–11/12): 46 stops a 100 pontos
 * fixos custaram −460 $ a 0,1 lote e comeram os 130 ganhos (+457 $); as compras contra a tendência
 * (US500/US30 buy) perderam, as vendas a favor ganharam. A 2027 recebe OS MESMOS alertas e muda:
 *
 *   1. só índices (NAS100, US30, US500…) — ouro e forex ficam de fora;
 *   2. filtro de tendência: só entra a favor da EMA 200 do H4 (compra acima, venda abaixo);
 *   3. stop pela volatilidade: 1,5 × ATR(14) do M15, entre 30 e 100 pontos (nunca maior do que hoje);
 *   4. alvos em R: TP1 0,5R (fecha 50 %), TP2 1R (fecha 30 %), TP final 2R — com BE a 0,5R e trailing
 *      a partir de 1R (está em `sinais_config` do provider, ver `CONFIG_2027`).
 *
 * Corre numa conta MTM Funded própria («Mestre · MTM Auto Trendshot 2027»), com o provider DESLIGADO
 * para os clientes (não aparece nas apps nem espelha) — por isso o alvo do webhook tem
 * `ignoraProviderAtivo`. A sessão da noite fica só em observação (não se filtra).
 *
 * Puro: sem base, sem rede. Testes em __tests__/trendshot-2027.check.ts.
 */

export const ESTRATEGIA_TRENDSHOT_2027 = 'MTM Auto Trendshot 2027'
export const SLUG_TRENDSHOT_2027 = 'mtm-auto-trendshot-2027'

export interface Vela { h: number; l: number; c: number }

/** Os índices em que a 2027 opera. O resto do Trendshot não lhe chega. */
export function eIndiceTrendshot2027(simbolo: string): boolean {
  return /^(NAS100|US30|US500|US100|SPX500|DJ30|USTEC|GER40|DE40|UK100|JP225)/i.test(simbolo.trim())
}

/** EMA clássica (semente = média simples das primeiras `n`). Null sem velas suficientes. */
export function ema(fechos: number[], n: number): number | null {
  if (fechos.length < n || n <= 0) return null
  const k = 2 / (n + 1)
  let e = fechos.slice(0, n).reduce((a, b) => a + b, 0) / n
  for (let i = n; i < fechos.length; i++) e = fechos[i] * k + e * (1 - k)
  return e
}

/** ATR de Wilder. Null sem velas suficientes. */
export function atr(velas: Vela[], n = 14): number | null {
  if (velas.length < n + 1) return null
  const trs: number[] = []
  for (let i = 1; i < velas.length; i++) {
    const v = velas[i]
    const pc = velas[i - 1].c
    trs.push(Math.max(v.h - v.l, Math.abs(v.h - pc), Math.abs(v.l - pc)))
  }
  let a = trs.slice(0, n).reduce((x, y) => x + y, 0) / n
  for (let i = n; i < trs.length; i++) a = (a * (n - 1) + trs[i]) / n
  return a
}

export const STOP_MIN_PONTOS = 30
export const STOP_MAX_PONTOS = 100
export const MULT_ATR = 1.5
export const PERIODO_EMA_TENDENCIA = 200

/** Gestão da 2027 (vai para `mtmauto_providers.sinais_config`). */
export const CONFIG_2027 = {
  saidasFracaoDoRisco: [{ r: 0.5, pct: 50 }, { r: 1, pct: 30 }],
  beFracaoDoRisco: 0.5,
  beOffsetFracaoDoRisco: 0.05,
  trailingInicioFracaoDoRisco: 1,
  trailingFracaoDoRisco: 0.5,
  lotePor1000: 0.01,
} as const

export type DecisaoTrendshot2027 =
  | { abre: true; sl: number; tps: [number, number, number]; stopPontos: number; ema200: number; atr: number }
  | { abre: false; motivo: string }

/**
 * Decide se a 2027 abre e com que níveis. `velasH4` dão a tendência (precisam de ≥ 200), `velasM15`
 * dão o ATR. Sem velas não se abre: é uma conta de teste, um palpite estragava a medição.
 */
export function decidirTrendshot2027(p: {
  simbolo: string
  direcao: 'buy' | 'sell'
  entrada: number
  velasH4: Vela[]
  velasM15: Vela[]
}): DecisaoTrendshot2027 {
  if (!eIndiceTrendshot2027(p.simbolo)) return { abre: false, motivo: `${p.simbolo} não é índice (a 2027 só opera índices)` }
  const e = ema(p.velasH4.map((v) => v.c), PERIODO_EMA_TENDENCIA)
  if (e == null) return { abre: false, motivo: `sem velas H4 para a EMA ${PERIODO_EMA_TENDENCIA} (${p.velasH4.length})` }
  const aFavor = p.direcao === 'buy' ? p.entrada > e : p.entrada < e
  if (!aFavor) {
    return { abre: false, motivo: `contra a tendência H4: ${p.direcao} com preço ${p.entrada} ${p.direcao === 'buy' ? 'abaixo' : 'acima'} da EMA200 ${e.toFixed(2)}` }
  }
  const a = atr(p.velasM15, 14)
  if (a == null) return { abre: false, motivo: `sem velas M15 para o ATR (${p.velasM15.length})` }
  const stop = Math.min(STOP_MAX_PONTOS, Math.max(STOP_MIN_PONTOS, MULT_ATR * a))
  const k = p.direcao === 'buy' ? 1 : -1
  const r = (x: number) => Number(x.toFixed(2))
  return {
    abre: true,
    sl: r(p.entrada - k * stop),
    tps: [r(p.entrada + k * stop * 0.5), r(p.entrada + k * stop), r(p.entrada + k * stop * 2)],
    stopPontos: r(stop),
    ema200: r(e),
    atr: r(a),
  }
}
