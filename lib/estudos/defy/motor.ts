/**
 * DEFY — o estudo calculado no gráfico do WebTrader (Lightweight), como o TrendShot e o Premium.
 *
 * Até 09/12 a Defy só desenhava as ideias que chegavam pelo webhook, e o webhook só existe nos
 * símbolos com alerta no TradingView (ouro, prata e alguns pares). O Ricardo pediu a Defy em TODOS
 * os activos: este motor faz no browser o que o Pine faz (docs/pine/defy.pine), com os valores por
 * omissão do Pine:
 *
 *   · bandas de previsão causais: ALMA(hlc3, 89, 0.75, 6) ± EMA5(stdev(hlc3, 89)) × 1.382/2/2.618;
 *   · vela válida (Strict + Soft), fractais 2-2 com rompimento, níveis-chave (pivots 10 agrupados);
 *   · 15 confluências de cada lado; ideia = vela válida + rompimento do fractal + ≥3 confluências +
 *     toque na banda interior; filtro «+5 and Above» (pontuação = confluências + vela dourada);
 *   · gestão «Candle Close» + «Standard»: entrada no fecho, WARNING no extremo da vela de sinal,
 *     SL 1 ATR(14) para lá do WARNING, TP1/TP2/TP3 a 1R/2R/3R;
 *   · seguimento como o Pine: um sinal novo substitui o anterior; o SL conta antes dos TPs na mesma
 *     vela (sem ticks não se sabe a ordem, e assim não se promete lucro).
 *
 * Fica de fora o que é só desenho (nuvem, setas de momento, projecção tracejada, etiquetas de volume).
 * Puro: sem DOM, sem rede.
 */
import { atr as atrPine, ema, highest, lowest, rsi as rsiPine, sma, stdev } from '../comum/ta'
import type { Vela } from '../comum/velas'

const BAND_LEN = 89
const M1 = 1.382
const M2 = 2.0
const M3 = 2.618
const FAST = 8
const SLOW = 21
const ARROW_TUN = 5
const MA1 = 34
const MA2 = 55
const PIV = 10
const FILTRO_MIN = 5
const R = [1, 2, 3] as const

export interface SinalDefy {
  i: number
  t: number
  direcao: 'buy' | 'sell'
  entrada: number
  warning: number
  sl: number
  tps: [number, number, number]
  pontuacao: number
  estrelas: number
  king: boolean
}

export interface ResultadoDefy {
  basis: number[]
  up1: number[]
  lo1: number[]
  sinais: SinalDefy[]
  /** O último sinal e o que o preço lhe fez depois. */
  ultima: { sinal: SinalDefy; slTocado: boolean; tpTocado: [boolean, boolean, boolean] } | null
}

/** ta.alma — pesos gaussianos, o índice 0 é a vela mais antiga da janela. */
function alma(src: number[], len: number, offset: number, sigma: number): number[] {
  const out = new Array<number>(src.length).fill(Number.NaN)
  const m = offset * (len - 1)
  const s = len / sigma
  const w: number[] = []
  let norm = 0
  for (let k = 0; k < len; k++) { const x = Math.exp(-((k - m) ** 2) / (2 * s * s)); w.push(x); norm += x }
  for (let i = len - 1; i < src.length; i++) {
    let soma = 0
    for (let k = 0; k < len; k++) soma += src[i - (len - 1) + k] * w[k]
    out[i] = soma / norm
  }
  return out
}

/** ta.pivothigh/pivotlow(src, n, n): no índice i devolve o pivot de i − n (ou NaN). */
function pivots(src: number[], n: number, alto: boolean): number[] {
  const out = new Array<number>(src.length).fill(Number.NaN)
  for (let i = 2 * n; i < src.length; i++) {
    const c = src[i - n]
    let ok = true
    for (let k = 1; k <= n && ok; k++) {
      const a = src[i - n - k], b = src[i - n + k]
      if (alto ? !(c > a && c >= b) : !(c < a && c <= b)) ok = false
    }
    if (ok) out[i] = c
  }
  return out
}

/** ta.supertrend(3, 10) — só a direcção (−1 sobe, 1 desce), como no Pine. */
function supertrendDir(h: number[], l: number[], c: number[], factor: number, len: number): number[] {
  const a = atrPine(h, l, c, len)
  const dir = new Array<number>(c.length).fill(1)
  let up = Number.NaN, dn = Number.NaN, st = Number.NaN
  for (let i = 0; i < c.length; i++) {
    const src = (h[i] + l[i]) / 2
    let upper = src + factor * a[i], lower = src - factor * a[i]
    const pu = Number.isNaN(up) ? 0 : up, pl = Number.isNaN(dn) ? 0 : dn
    if (i > 0) {
      lower = lower > pl || c[i - 1] < pl ? lower : pl
      upper = upper < pu || c[i - 1] > pu ? upper : pu
    }
    let d: number
    if (i === 0 || Number.isNaN(a[i - 1])) d = 1
    else if (st === pu) d = c[i] > upper ? -1 : 1
    else d = c[i] < lower ? 1 : -1
    dir[i] = d
    st = d === -1 ? lower : upper
    up = upper; dn = lower
  }
  return dir
}

export function calcularDefy(velas: Vela[], incluirVelaAberta = false): ResultadoDefy {
  const n = velas.length
  const o = velas.map((v) => v.o), h = velas.map((v) => v.h), l = velas.map((v) => v.l), c = velas.map((v) => v.c)
  const vol = velas.map((v) => (v.v && v.v > 0 ? v.v : 0))
  const hlc3 = velas.map((v) => (v.h + v.l + v.c) / 3)

  const basis = alma(hlc3, BAND_LEN, 0.75, 6)
  const dev = ema(stdev(hlc3, BAND_LEN), 5)
  const banda = (m: number) => basis.map((b, i) => b + dev[i] * m)
  const up1 = banda(M1), up2 = banda(M2), up3 = banda(M3)
  const lo1 = banda(-M1), lo2 = banda(-M2), lo3 = banda(-M3)

  const fast = ema(c, FAST), slow = ema(c, SLOW)
  const momAvg = ema(c.map((x, i) => (i >= ARROW_TUN ? x - c[i - ARROW_TUN] : Number.NaN)), ARROW_TUN)
  const atr = atrPine(h, l, c, 14)
  const atrL = atrPine(h, l, c, 200)
  const rsi = rsiPine(c, 14)
  const body = c.map((x, i) => Math.abs(x - o[i]))
  const rng = h.map((x, i) => x - l[i])
  const upWick = h.map((x, i) => x - Math.max(o[i], c[i]))
  const dnWick = l.map((x, i) => Math.min(o[i], c[i]) - x)
  const avgBody = sma(body, 20)
  const avgVol = sma(vol, 20)
  const ma1 = ema(c, MA1), ma2 = ema(c, MA2)
  const st = supertrendDir(h, l, c, 3, 10)

  const lowMinus = (b: number[]) => lowest(l.map((x, i) => x - b[i]), 5)
  const highMinus = (b: number[]) => highest(h.map((x, i) => x - b[i]), 5)
  const tIn1B = lowMinus(lo1), tIn2B = lowMinus(lo2), tIn3B = lowMinus(lo3)
  const tIn1S = highMinus(up1), tIn2S = highMinus(up2), tIn3S = highMinus(up3)
  const low5 = lowest(l, 5), high5 = highest(h, 5)
  const bncB1 = lowest(l.map((x, i) => x - ma1[i]), 3), bncB2 = lowest(l.map((x, i) => x - ma2[i]), 3)
  const bncS1 = highest(h.map((x, i) => x - ma1[i]), 3), bncS2 = highest(h.map((x, i) => x - ma2[i]), 3)
  const wickB = highest(dnWick.map((x, i) => x - body[i]), 3)
  const wickS = highest(upWick.map((x, i) => x - body[i]), 3)
  const rsiMin8 = lowest(rsi, 8), rsiMax8 = highest(rsi, 8)
  const hiRng5 = highest(rng, 5)
  const fH = pivots(h, 2, true), fL = pivots(l, 2, false)
  const kH = pivots(h, PIV, true), kL = pivots(l, PIV, false)

  const kPx: number[] = [], kHits: number[] = []
  let lastFH = Number.NaN, lastFL = Number.NaN, prevFH = Number.NaN, prevFL = Number.NaN
  let fhUsed = true, flUsed = true
  // barssince: o último índice em que a condição foi verdadeira
  let ultXB = -1e9, ultXS = -1e9, ultVbB = -1e9, ultVbS = -1e9, ultFvgB = -1e9, ultFvgS = -1e9

  const sinais: SinalDefy[] = []
  const fim = incluirVelaAberta ? n - 1 : n - 2
  const ok = (x: number) => !Number.isNaN(x)

  for (let i = 0; i < n; i++) {
    // fractais
    if (ok(fH[i])) { prevFH = lastFH; lastFH = fH[i]; fhUsed = false }
    if (ok(fL[i])) { prevFL = lastFL; lastFL = fL[i]; flUsed = false }
    const breakUp = !fhUsed && ok(lastFH) && c[i] > lastFH
    const breakDn = !flUsed && ok(lastFL) && c[i] < lastFL
    if (breakUp) fhUsed = true
    if (breakDn) flUsed = true

    // níveis-chave
    const tol = (ok(atrL[i]) ? atrL[i] : atr[i]) * 0.5
    for (const px of [kH[i], kL[i]]) {
      if (!ok(px) || !ok(tol)) continue
      const f = kPx.findIndex((p) => Math.abs(p - px) <= tol)
      if (f >= 0) { kPx[f] = (kPx[f] * kHits[f] + px) / (kHits[f] + 1); kHits[f]++ }
      else { kPx.push(px); kHits.push(1); if (kPx.length > 120) { kPx.shift(); kHits.shift() } }
    }
    const perto = (px: number) => kPx.some((p) => Math.abs(px - p) <= atr[i] * 0.6)

    // eventos para os barssince
    if (i > 0 && ma1[i] > ma2[i] && ma1[i - 1] <= ma2[i - 1]) ultXB = i
    if (i > 0 && ma1[i] < ma2[i] && ma1[i - 1] >= ma2[i - 1]) ultXS = i
    const hasVol = vol[i] > 0
    const spike = hasVol && avgVol[i] > 0 && vol[i] > avgVol[i] * 1.3
    if (i > 0 && spike && st[i] < 0 && st[i - 1] > 0) ultVbB = i
    if (i > 0 && spike && st[i] > 0 && st[i - 1] < 0) ultVbS = i
    if (i >= 2 && l[i] > h[i - 2]) ultFvgB = i
    if (i >= 2 && h[i] < l[i - 2]) ultFvgS = i

    if (i < 1 || i > fim || !ok(basis[i]) || !ok(dev[i]) || !ok(atr[i]) || !ok(avgBody[i])) continue

    const expOk = rng[i] > rng[i - 1] && body[i] > body[i - 1] // «Soft»
    const valida = rng[i] > 0 && body[i] / rng[i] >= 0.6 && body[i] >= avgBody[i] * 1.3 && expOk // «Strict»
    const validBull = valida && c[i] > o[i]
    const validBear = valida && c[i] < o[i]
    if (!validBull && !validBear) continue
    if (validBull && !breakUp) continue
    if (validBear && !breakDn) continue
    const golden = valida && (hasVol ? vol[i] > avgVol[i] * 1.5 && body[i] / rng[i] >= 0.6 : rng[i] >= atr[i] * 1.5)
    void hiRng5

    const momUp = momAvg[i] > momAvg[i - 1]
    const cloudUp = fast[i] >= slow[i]
    const b = (x: boolean) => (x ? 1 : 0)
    let conf: number
    if (validBull) {
      conf = b(tIn1B[i] <= 0) + b(tIn2B[i] <= 0) + b(tIn3B[i] <= 0) + b(perto(low5[i])) + b(cloudUp) + b(momUp)
        + b(c[i] > ma1[i] && c[i] > ma2[i]) + b(bncB1[i] <= 0 || bncB2[i] <= 0) + b(i - ultXB <= 10)
        + b(c[i] > o[i] && c[i - 1] < o[i - 1] && c[i] >= o[i - 1] && o[i] <= c[i - 1]) + b(wickB[i] >= 0)
        + b(i - ultVbB <= 3) + b(i - ultFvgB <= 5) + b(rsiMin8[i] <= 35) + b(ok(prevFL) && lastFL > prevFL)
      if (!(tIn1B[i] <= 0)) continue
    } else {
      conf = b(tIn1S[i] >= 0) + b(tIn2S[i] >= 0) + b(tIn3S[i] >= 0) + b(perto(high5[i])) + b(!cloudUp) + b(!momUp)
        + b(c[i] < ma1[i] && c[i] < ma2[i]) + b(bncS1[i] >= 0 || bncS2[i] >= 0) + b(i - ultXS <= 10)
        + b(c[i] < o[i] && c[i - 1] > o[i - 1] && c[i] <= o[i - 1] && o[i] >= c[i - 1]) + b(wickS[i] >= 0)
        + b(i - ultVbS <= 3) + b(i - ultFvgS <= 5) + b(rsiMax8[i] >= 65) + b(ok(prevFH) && lastFH < prevFH)
      if (!(tIn1S[i] >= 0)) continue
    }
    if (conf < 3) continue
    const pontuacao = conf + b(golden)
    if (pontuacao < FILTRO_MIN) continue

    const d = validBull ? 1 : -1
    const entrada = c[i]
    const warning = d === 1 ? l[i] : h[i]
    const sl = warning - d * atr[i]
    const risco = Math.abs(entrada - sl)
    sinais.push({
      i, t: velas[i].t, direcao: d === 1 ? 'buy' : 'sell', entrada, warning, sl,
      tps: [entrada + d * risco * R[0], entrada + d * risco * R[1], entrada + d * risco * R[2]],
      pontuacao, estrelas: pontuacao >= 10 ? 3 : pontuacao >= 8 ? 2 : pontuacao >= 6 ? 1 : 0,
      king: conf >= 10 && golden,
    })
  }

  const ultimo = sinais[sinais.length - 1]
  let ultima: ResultadoDefy['ultima'] = null
  if (ultimo) {
    const compra = ultimo.direcao === 'buy'
    let slTocado = false
    const tpTocado: [boolean, boolean, boolean] = [false, false, false]
    for (let j = ultimo.i + 1; j < n; j++) {
      const v = velas[j]
      if (compra ? v.l <= ultimo.sl : v.h >= ultimo.sl) { slTocado = true; break }
      ultimo.tps.forEach((tp, k) => { if (compra ? v.h >= tp : v.l <= tp) tpTocado[k] = true })
      if (tpTocado[2]) break
    }
    ultima = { sinal: ultimo, slTocado, tpTocado }
  }
  return { basis, up1, lo1, sinais, ultima }
}
