/**
 * THINKERBELL — estatística pura (sem IO). Fórmulas do artigo «One-Person Hedge Fund on Claude»
 * e de Bailey & López de Prado (2014) para o Sharpe deflacionado.
 *
 * Tudo em R por trade (ou retorno por período). SR é o Sharpe POR PERÍODO, não anualizado.
 */

/** Função de distribuição normal padrão (aproximação de Abramowitz–Stegun 7.1.26 para erf). */
export function normCdf(x: number): number {
  const z = x / Math.SQRT2
  const s = z < 0 ? -1 : 1
  const t = 1 / (1 + 0.3275911 * Math.abs(z))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z)
  return 0.5 * (1 + s * y)
}

/** Inversa da normal padrão (Acklam). p em (0,1). */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError(`normInv: p fora de (0,1): ${p}`)
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239]
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1]
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416]
  const pl = 0.02425
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  const q = p - 0.5
  const r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

export interface Momentos {
  n: number
  media: number
  desvio: number
  sharpe: number
  assimetria: number
  curtose: number
}

/** Média, desvio (amostral), Sharpe por período, assimetria e curtose (não em excesso). */
export function momentos(xs: number[]): Momentos {
  const n = xs.length
  if (n < 2) return { n, media: 0, desvio: 0, sharpe: 0, assimetria: 0, curtose: 3 }
  const media = xs.reduce((s, x) => s + x, 0) / n
  const v = xs.reduce((s, x) => s + (x - media) ** 2, 0) / (n - 1)
  const desvio = Math.sqrt(v)
  const m2 = xs.reduce((s, x) => s + (x - media) ** 2, 0) / n
  const m3 = xs.reduce((s, x) => s + (x - media) ** 3, 0) / n
  const m4 = xs.reduce((s, x) => s + (x - media) ** 4, 0) / n
  const sd0 = Math.sqrt(m2)
  const assimetria = sd0 > 0 ? m3 / sd0 ** 3 : 0
  const curtose = sd0 > 0 ? m4 / sd0 ** 4 : 3
  return { n, media, desvio, sharpe: desvio > 0 ? media / desvio : 0, assimetria, curtose }
}

/** t-estatística da média: t = √n · média / desvio. Só passa t > 3 (portão do artigo). */
export function tStat(xs: number[]): number {
  const m = momentos(xs)
  return m.desvio > 0 ? Math.sqrt(m.n) * (m.media / m.desvio) : 0
}

const GAMMA_EULER = 0.5772156649

/**
 * Sharpe esperado do melhor de N tentativas sem edge (Bailey & López de Prado).
 * varSharpes = variância entre os Sharpes das N tentativas (por período).
 */
export function sharpeDeTroco(N: number, varSharpes: number): number {
  if (N <= 1) return 0
  return Math.sqrt(varSharpes) * ((1 - GAMMA_EULER) * normInv(1 - 1 / N) + GAMMA_EULER * normInv(1 - 1 / (N * Math.E)))
}

/**
 * Sharpe DEFLACIONADO: probabilidade de o verdadeiro Sharpe ser maior que o Sharpe de troco
 * de N tentativas. Portão do artigo: ≥ 0,95. `N` tem de contar TODAS as hipóteses testadas.
 */
export function sharpeDeflacionado(xs: number[], N: number, varSharpesTentativas: number): { dsr: number; sr0: number; sr: number } {
  const m = momentos(xs)
  const sr0 = sharpeDeTroco(N, varSharpesTentativas)
  const T = m.n
  const denom = Math.sqrt(1 - m.assimetria * m.sharpe + ((m.curtose - 1) / 4) * m.sharpe ** 2)
  if (!(T > 1) || !(denom > 0)) return { dsr: 0, sr0, sr: m.sharpe }
  const z = ((m.sharpe - sr0) * Math.sqrt(T - 1)) / denom
  return { dsr: normCdf(z), sr0, sr: m.sharpe }
}
