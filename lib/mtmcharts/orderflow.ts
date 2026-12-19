/**
 * ORDERFLOW E PREVISÕES do MTM Charts (19/12, Ricardo: «o nosso algo gratuito, calculado por nós e
 * pelo nosso VPS, ativável nas configurações»).
 *
 *  · Orderflow: a VPS (services/funded-motor/orderflow.ts) agrega por minuto compra/venda e os
 *    níveis de preço — real na cripto (negócios da Binance), aproximado por ticks na corretora. Aqui
 *    junta-se esses minutos nas velas do timeframe do gráfico: delta, CVD, perfil de volume (POC e
 *    área de valor de 70 %) e footprint.
 *  · Previsões: contas nossas sobre as velas, desenhadas à direita da última vela. São cenários
 *    estatísticos, NÃO sinais: um cone de volatilidade (±1σ e ±2σ a crescer com √n) e o canal de
 *    regressão linear prolongado. Sem números de acerto inventados — nada aqui promete direção.
 *
 * Contas puras (testáveis) + um pequeno armazém que pergunta à VPS de 3 em 3 s por símbolo.
 */

import type { Vela } from "@/lib/estudos/comum/velas"

export interface BaldeOF { t: number; c: number; v: number; n: number; p?: Array<[number, number, number]> }
export interface DadosOF { s: string; fonte: "real" | "ticks"; passo: number | null; baldes: BaldeOF[] }

export interface VelaOF { c: number; v: number; niveis: Map<number, [number, number]> }

/** Liga/desliga cada peça (Definições › Orderflow e previsões). */
export interface OpcoesOF {
  delta: boolean; cvd: boolean; perfil: boolean; footprint: boolean
  cone: boolean; regressao: boolean
  /** perfil das velas visíveis ou do dia (UTC) */
  perfilModo: "visivel" | "dia"
  /** velas para a frente nas previsões */
  horizonte: number
}

const URL_OF = (() => {
  const v = process.env.NEXT_PUBLIC_FUNDED_WS_URL
  const base = v && v !== "0" && v !== "off" ? v : "wss://stream.morethanmoney.pt/precos"
  return base.replace(/^ws/, "http").replace(/\/precos\/?$/, "/precos/orderflow")
})()

// ── Armazém: um poll por símbolo, partilhado por todos os gráficos que o vejam ──
interface Entrada { dados: DadosOF | null; ouvintes: Set<() => void>; timer: ReturnType<typeof setTimeout> | null; erro: boolean }
const armazem = new Map<string, Entrada>()
const POLL_MS = 3000

async function puxar(sym: string, e: Entrada) {
  const ultimo = e.dados?.baldes[e.dados.baldes.length - 1]?.t ?? 0
  try {
    const r = await fetch(`${URL_OF}?s=${encodeURIComponent(sym)}${ultimo ? `&desde=${ultimo}` : ""}`, { cache: "no-store" })
    const j = await r.json() as { ok: boolean } & DadosOF
    if (!j?.ok) throw new Error("sem dados")
    if (!e.dados || !ultimo || e.dados.fonte !== j.fonte || e.dados.passo !== j.passo) {
      e.dados = { s: j.s, fonte: j.fonte, passo: j.passo, baldes: j.baldes }
    } else {
      // Os minutos novos substituem o último (que ainda estava a crescer) e juntam-se ao fim.
      const antigos = e.dados.baldes.filter((b) => b.t < (j.baldes[0]?.t ?? Infinity))
      e.dados = { ...e.dados, baldes: [...antigos, ...j.baldes].slice(-400) }
    }
    e.erro = false
  } catch {
    e.erro = true
  }
  e.ouvintes.forEach((f) => f())
  if (e.ouvintes.size) e.timer = setTimeout(() => puxar(sym, e), document.visibilityState === "hidden" ? POLL_MS * 5 : POLL_MS)
  else e.timer = null
}

/** Segue o orderflow de um símbolo; devolve a função para deixar de seguir. */
export function seguirOrderflow(sym: string, ouvinte: () => void): () => void {
  let e = armazem.get(sym)
  if (!e) { e = { dados: null, ouvintes: new Set(), timer: null, erro: false }; armazem.set(sym, e) }
  e.ouvintes.add(ouvinte)
  if (!e.timer) puxar(sym, e)
  else if (e.dados) ouvinte()
  return () => {
    const x = armazem.get(sym)
    if (!x) return
    x.ouvintes.delete(ouvinte)
    if (!x.ouvintes.size && x.timer) { clearTimeout(x.timer); x.timer = null }
  }
}

export const lerOrderflow = (sym: string): DadosOF | null => armazem.get(sym)?.dados ?? null
export const erroOrderflow = (sym: string): boolean => armazem.get(sym)?.erro ?? false

// ── Contas ──

/** Junta os minutos da VPS nas velas do gráfico (cada minuto vai para a vela que o contém). */
export function agregarPorVela(dados: DadosOF | null, velas: Vela[]): Map<number, VelaOF> {
  const out = new Map<number, VelaOF>()
  if (!dados?.baldes.length || !velas.length) return out
  const tempos = velas.map((v) => v.t)
  let i = 0
  for (const b of dados.baldes) {
    // a vela que contém este minuto: a última com t <= b.t
    if (b.t < tempos[0]) continue
    while (i + 1 < tempos.length && tempos[i + 1] <= b.t) i++
    while (i > 0 && tempos[i] > b.t) i--
    const t = tempos[i]
    let x = out.get(t)
    if (!x) { x = { c: 0, v: 0, niveis: new Map() }; out.set(t, x) }
    x.c += b.c; x.v += b.v
    for (const [k, c, v] of b.p ?? []) {
      const y = x.niveis.get(k)
      if (y) { y[0] += c; y[1] += v } else x.niveis.set(k, [c, v])
    }
  }
  return out
}

export type Ponto = { time: number; value: number }

/** Delta por vela (compra − venda) e o CVD (delta acumulado desde a primeira vela com dados). */
export function deltaECvd(porVela: Map<number, VelaOF>, velas: Vela[]): { delta: Ponto[]; cvd: Ponto[] } {
  const delta: Ponto[] = [], cvd: Ponto[] = []
  let soma = 0
  for (const v of velas) {
    const x = porVela.get(v.t)
    if (!x) continue
    const d = x.c - x.v
    soma += d
    delta.push({ time: v.t, value: d })
    cvd.push({ time: v.t, value: soma })
  }
  return { delta, cvd }
}

export interface Perfil { niveis: Array<{ preco: number; c: number; v: number }>; poc: number; vah: number; val: number; max: number }

/** Perfil de volume das velas dadas, com o POC e a área de valor de 70 % (como no TradingView). */
export function perfilVolume(porVela: Map<number, VelaOF>, tempos: number[], passo: number): Perfil | null {
  const soma = new Map<number, [number, number]>()
  for (const t of tempos) {
    const x = porVela.get(t)
    if (!x) continue
    for (const [k, [c, v]] of x.niveis) {
      const y = soma.get(k)
      if (y) { y[0] += c; y[1] += v } else soma.set(k, [c, v])
    }
  }
  if (!soma.size) return null
  const ks = [...soma.keys()].sort((a, b) => a - b)
  const tot = (k: number) => { const y = soma.get(k); return y ? y[0] + y[1] : 0 }
  let iPoc = 0
  for (let i = 1; i < ks.length; i++) if (tot(ks[i]) > tot(ks[iPoc])) iPoc = i
  const total = ks.reduce((s, k) => s + tot(k), 0)
  let lo = iPoc, hi = iPoc, dentro = tot(ks[iPoc])
  while (dentro < total * 0.7 && (lo > 0 || hi < ks.length - 1)) {
    const baixo = lo > 0 ? tot(ks[lo - 1]) : -1
    const cima = hi < ks.length - 1 ? tot(ks[hi + 1]) : -1
    if (cima >= baixo) { hi++; dentro += cima } else { lo--; dentro += baixo }
  }
  return {
    niveis: ks.map((k) => ({ preco: k * passo, c: soma.get(k)![0], v: soma.get(k)![1] })),
    poc: ks[iPoc] * passo, vah: ks[hi] * passo, val: ks[lo] * passo,
    max: Math.max(...ks.map(tot)),
  }
}

export interface Projecao {
  /** índice da vela (0 = a última) e os níveis em cada passo para a frente */
  passos: Array<{ k: number; meio: number; s1a: number; s1b: number; s2a: number; s2b: number }>
}

/**
 * Cone de volatilidade: desvio-padrão dos retornos logarítmicos das últimas `n` velas, aberto à
 * frente com √k. O centro é o fecho atual (sem deriva): o cone diz «até onde o preço costuma ir»,
 * não «para onde vai».
 */
export function coneVolatilidade(velas: Vela[], horizonte: number, n = 100): Projecao | null {
  if (velas.length < 20) return null
  const xs = velas.slice(-Math.min(n, velas.length - 1) - 1)
  const r: number[] = []
  for (let i = 1; i < xs.length; i++) if (xs[i - 1].c > 0 && xs[i].c > 0) r.push(Math.log(xs[i].c / xs[i - 1].c))
  if (r.length < 10) return null
  const m = r.reduce((a, b) => a + b, 0) / r.length
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1))
  const c = velas[velas.length - 1].c
  const passos = []
  for (let k = 0; k <= horizonte; k++) {
    const s = sd * Math.sqrt(k)
    passos.push({ k, meio: c, s1a: c * Math.exp(s), s1b: c * Math.exp(-s), s2a: c * Math.exp(2 * s), s2b: c * Math.exp(-2 * s) })
  }
  return { passos }
}

/**
 * Canal de regressão linear das últimas `n` velas (como a ferramenta do TradingView), prolongado
 * `horizonte` velas para a frente. Bandas = ±1 e ±2 desvios dos resíduos. k < 0 = dentro das velas.
 */
export function regressaoProjetada(velas: Vela[], horizonte: number, n = 100): Projecao | null {
  const xs = velas.slice(-n)
  if (xs.length < 20) return null
  const N = xs.length
  let sx = 0, sy = 0, sxy = 0, sxx = 0
  xs.forEach((v, i) => { sx += i; sy += v.c; sxy += i * v.c; sxx += i * i })
  const b = (N * sxy - sx * sy) / (N * sxx - sx * sx)
  const a = (sy - b * sx) / N
  const sd = Math.sqrt(xs.reduce((s, v, i) => s + (v.c - (a + b * i)) ** 2, 0) / N)
  const passos = []
  for (let k = -(N - 1); k <= horizonte; k++) {
    const y = a + b * (N - 1 + k)
    passos.push({ k, meio: y, s1a: y + sd, s1b: y - sd, s2a: y + 2 * sd, s2b: y - 2 * sd })
  }
  return { passos }
}

/** Formata volume com k/M (1 234 → 1,2k), para o footprint e o perfil. */
export function fmtVol(x: number): string {
  const a = Math.abs(x)
  if (a >= 1e6) return (x / 1e6).toFixed(1).replace(".", ",") + "M"
  if (a >= 1e3) return (x / 1e3).toFixed(1).replace(".", ",") + "k"
  if (a >= 100 || Number.isInteger(x)) return x.toFixed(0)
  if (a >= 1) return x.toFixed(1).replace(".", ",")
  return x.toFixed(3).replace(".", ",")
}
