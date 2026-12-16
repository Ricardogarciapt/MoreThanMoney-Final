/**
 * MOTOR PINE MTM — ta.* e math.sum. Mesma semântica do TradingView (e de lib/estudos/comum/ta.ts):
 * na = NaN; janelas com na dão na; ema/rma semeadas com a SMA dos primeiros `length` valores;
 * o estado é por local de chamada e só conta as velas em que a chamada correu.
 */
import type { Exec } from "./runtime"
import { H, Snap, type Args, type Builtin } from "./builtins-tipos"
import { eNa, num, verdade } from "./valores"

const N = num
const hs = (ex: Exec, k: string) => ex.estadoTa(k, () => new H())
/** Põe x no histórico do local e devolve-o. */
const serie = (ex: Exec, k: string, x: number) => hs(ex, k).put(ex.bar, x)
const comp = (len: unknown) => { const n = Math.trunc(N(len)); return Number.isFinite(n) && n > 0 ? n : NaN }

function janela(h: H, len: number): number[] | null {
  if (!(len > 0) || h.n < len) return null
  const out: number[] = []
  for (let k = len - 1; k >= 0; k--) { const x = h.at(k); if (Number.isNaN(x)) return null; out.push(x) }
  return out // do mais antigo ao mais recente
}

export function smaH(h: H, len: number): number {
  const w = janela(h, len)
  if (!w) return NaN
  let s = 0
  for (const x of w) s += x
  return s / len
}

function mediaExp(ex: Exec, k: string, x: number, len: number, alpha: number): number {
  const src = serie(ex, k + ":s", x)
  const out = hs(ex, k + ":o")
  const ant = out.antes(ex.bar)
  const v = Number.isNaN(ant) ? smaH(src, len) : alpha * x + (1 - alpha) * ant
  out.put(ex.bar, v)
  return v
}
export const ema = (ex: Exec, k: string, x: number, len: number) => mediaExp(ex, k, x, len, 2 / (len + 1))
export const rma = (ex: Exec, k: string, x: number, len: number) => mediaExp(ex, k, x, len, 1 / len)
export const sma = (ex: Exec, k: string, x: number, len: number) => smaH(serie(ex, k, x), len)

export function wma(ex: Exec, k: string, x: number, len: number): number {
  const w = janela(serie(ex, k, x), len)
  if (!w) return NaN
  let s = 0, norm = 0
  w.forEach((v, i) => { const p = i + 1; s += v * p; norm += p })
  return s / norm
}

function trueRange(ex: Exec, handleNa: boolean): number {
  const v = ex.velas[ex.bar], p = ex.velas[ex.bar - 1]
  if (!p) return handleNa ? v.h - v.l : NaN
  return Math.max(v.h - v.l, Math.abs(v.h - p.c), Math.abs(v.l - p.c))
}
export const atr = (ex: Exec, k: string, len: number) => rma(ex, k, trueRange(ex, true), len)

function stdevH(h: H, len: number, biased = true): number {
  const w = janela(h, len)
  if (!w) return NaN
  const m = w.reduce((a, b) => a + b, 0) / len
  let s = 0
  for (const x of w) s += (x - m) * (x - m)
  return Math.sqrt(s / (biased ? len : len - 1))
}

function extremo(h: H, len: number, alto: boolean): number {
  const w = janela(h, len)
  if (!w) return NaN
  return alto ? Math.max(...w) : Math.min(...w)
}

function extremoBarras(h: H, len: number, alto: boolean): number {
  const w = janela(h, len)
  if (!w) return NaN
  let best = 0
  for (let i = 1; i < w.length; i++) if (alto ? w[i] >= w[best] : w[i] <= w[best]) best = i
  return -(w.length - 1 - best)
}

function pivo(h: H, esq: number, dir: number, alto: boolean): number {
  if (h.n < esq + dir + 1) return NaN
  const c = h.at(dir)
  if (Number.isNaN(c)) return NaN
  for (let k = 1; k <= esq; k++) { const a = h.at(dir + k); if (Number.isNaN(a) || (alto ? !(c > a) : !(c < a))) return NaN }
  for (let k = 1; k <= dir; k++) { const b = h.at(dir - k); if (Number.isNaN(b) || (alto ? !(c >= b) : !(c <= b))) return NaN }
  return c
}

const vela = (ex: Exec) => ex.velas[ex.bar]

/** Duas assinaturas: (src, length) ou (length) com high/low por omissão. */
const srcOuLen = (pos: unknown[]) => (pos.length === 1 ? ["length"] : ["source", "length"])

export const TA: Record<string, Builtin> = {
  "ta.sma": { params: ["source", "length"], f: (a, ex, k) => sma(ex, k, N(a.source), comp(a.length)) },
  "ta.ema": { params: ["source", "length"], f: (a, ex, k) => ema(ex, k, N(a.source), comp(a.length)) },
  "ta.rma": { params: ["source", "length"], f: (a, ex, k) => rma(ex, k, N(a.source), comp(a.length)) },
  "ta.wma": { params: ["source", "length"], f: (a, ex, k) => wma(ex, k, N(a.source), comp(a.length)) },
  "ta.hma": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.source)
      const meio = wma(ex, k + "a", x, Math.floor(len / 2)), cheio = wma(ex, k + "b", x, len)
      return wma(ex, k + "c", 2 * meio - cheio, Math.floor(Math.sqrt(len)))
    },
  },
  "ta.vwma": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), v = vela(ex).v ?? 0
      return sma(ex, k + "a", N(a.source) * v, len) / sma(ex, k + "b", v, len)
    },
  },
  "ta.swma": {
    params: ["source"],
    f: (a, ex, k) => {
      const w = janela(serie(ex, k, N(a.source)), 4)
      return w ? (w[0] + 2 * w[1] + 2 * w[2] + w[3]) / 6 : NaN
    },
  },
  "ta.alma": {
    params: ["series", "length", "offset", "sigma", "floor"],
    f: (a, ex, k) => {
      const len = comp(a.length), w = janela(serie(ex, k, N(a.series)), len)
      if (!w) return NaN
      const off = N(a.offset), sig = N(a.sigma)
      const m = verdade(a.floor) ? Math.floor(off * (len - 1)) : off * (len - 1)
      const s = len / sig
      let soma = 0, norm = 0
      for (let i = 0; i < len; i++) { const p = Math.exp(-((i - m) ** 2) / (2 * s * s)); norm += p; soma += w[i] * p }
      return soma / norm
    },
  },
  "ta.linreg": {
    params: ["source", "length", "offset"],
    f: (a, ex, k) => {
      const len = comp(a.length), w = janela(serie(ex, k, N(a.source)), len)
      if (!w) return NaN
      let sx = 0, sy = 0, sxy = 0, sxx = 0
      w.forEach((y, i) => { sx += i; sy += y; sxy += i * y; sxx += i * i })
      const slope = (len * sxy - sx * sy) / (len * sxx - sx * sx)
      const inter = sy / len - (slope * sx) / len
      return inter + slope * (len - 1 - N(a.offset ?? 0))
    },
  },
  "ta.tr": { params: ["handle_na"], f: (a, ex) => trueRange(ex, verdade(a.handle_na)) },
  "ta.atr": { params: ["length"], f: (a, ex, k) => atr(ex, k, comp(a.length)) },
  "ta.rsi": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const x = N(a.source), h = serie(ex, k + "x", x), ant = h.at(1)
      const len = comp(a.length)
      const up = rma(ex, k + "u", Math.max(x - ant, 0), len), dn = rma(ex, k + "d", Math.max(ant - x, 0), len)
      if (Number.isNaN(up) || Number.isNaN(dn)) return NaN
      if (dn === 0) return 100
      if (up === 0) return 0
      return 100 - 100 / (1 + up / dn)
    },
  },
  "ta.stdev": { params: ["source", "length", "biased"], f: (a, ex, k) => stdevH(serie(ex, k, N(a.source)), comp(a.length), a.biased === undefined ? true : verdade(a.biased)) },
  "ta.variance": { params: ["source", "length", "biased"], f: (a, ex, k) => stdevH(serie(ex, k, N(a.source)), comp(a.length), a.biased === undefined ? true : verdade(a.biased)) ** 2 },
  "ta.dev": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), w = janela(serie(ex, k, N(a.source)), len)
      if (!w) return NaN
      const m = w.reduce((x, y) => x + y, 0) / len
      return w.reduce((s, x) => s + Math.abs(x - m), 0) / len
    },
  },
  "ta.highest": { params: srcOuLen, f: (a, ex, k) => extremo(serie(ex, k, a.source === undefined ? vela(ex).h : N(a.source)), comp(a.length), true) },
  "ta.lowest": { params: srcOuLen, f: (a, ex, k) => extremo(serie(ex, k, a.source === undefined ? vela(ex).l : N(a.source)), comp(a.length), false) },
  "ta.highestbars": { params: srcOuLen, f: (a, ex, k) => extremoBarras(serie(ex, k, a.source === undefined ? vela(ex).h : N(a.source)), comp(a.length), true) },
  "ta.lowestbars": { params: srcOuLen, f: (a, ex, k) => extremoBarras(serie(ex, k, a.source === undefined ? vela(ex).l : N(a.source)), comp(a.length), false) },
  "ta.range": {
    params: ["source", "length"],
    f: (a, ex, k) => { const h = serie(ex, k, N(a.source)); const len = comp(a.length); return extremo(h, len, true) - extremo(h, len, false) },
  },
  "ta.median": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const w = janela(serie(ex, k, N(a.source)), comp(a.length))
      if (!w) return NaN
      const s = [...w].sort((x, y) => x - y), m = s.length >> 1
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
    },
  },
  "ta.percentrank": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), h = serie(ex, k, N(a.source))
      if (h.n < len + 1) return NaN
      const x = h.at(0)
      let c = 0
      for (let i = 1; i <= len; i++) if (h.at(i) <= x) c++
      return (100 * c) / len
    },
  },
  "ta.correlation": {
    params: ["source1", "source2", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length)
      const x = janela(serie(ex, k + "a", N(a.source1)), len), y = janela(serie(ex, k + "b", N(a.source2)), len)
      if (!x || !y) return NaN
      const mx = x.reduce((p, q) => p + q, 0) / len, my = y.reduce((p, q) => p + q, 0) / len
      let sxy = 0, sxx = 0, syy = 0
      for (let i = 0; i < len; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
      return sxy / Math.sqrt(sxx * syy)
    },
  },
  "ta.change": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = a.length === undefined ? 1 : comp(a.length)
      if (typeof a.source === "boolean") {
        const h = serie(ex, k, a.source ? 1 : 0)
        const p = h.at(len)
        return Number.isNaN(p) ? false : h.at(0) !== p
      }
      const h = serie(ex, k, N(a.source))
      return h.at(0) - h.at(len)
    },
  },
  "ta.mom": { params: ["source", "length"], f: (a, ex, k) => { const h = serie(ex, k, N(a.source)); return h.at(0) - h.at(comp(a.length)) } },
  "ta.roc": {
    params: ["source", "length"],
    f: (a, ex, k) => { const h = serie(ex, k, N(a.source)); const p = h.at(comp(a.length)); return (100 * (h.at(0) - p)) / p },
  },
  "ta.rising": {
    params: ["source", "length"],
    f: (a, ex, k) => { const h = serie(ex, k, N(a.source)); const len = comp(a.length); for (let i = 1; i <= len; i++) if (!(h.at(0) > h.at(i))) return false; return true },
  },
  "ta.falling": {
    params: ["source", "length"],
    f: (a, ex, k) => { const h = serie(ex, k, N(a.source)); const len = comp(a.length); for (let i = 1; i <= len; i++) if (!(h.at(0) < h.at(i))) return false; return true },
  },
  "ta.crossover": {
    params: ["source1", "source2"],
    f: (a, ex, k) => { const x = serie(ex, k + "a", N(a.source1)), y = serie(ex, k + "b", N(a.source2)); return x.at(0) > y.at(0) && x.at(1) <= y.at(1) },
  },
  "ta.crossunder": {
    params: ["source1", "source2"],
    f: (a, ex, k) => { const x = serie(ex, k + "a", N(a.source1)), y = serie(ex, k + "b", N(a.source2)); return x.at(0) < y.at(0) && x.at(1) >= y.at(1) },
  },
  "ta.cross": {
    params: ["source1", "source2"],
    f: (a, ex, k) => {
      const x = serie(ex, k + "a", N(a.source1)), y = serie(ex, k + "b", N(a.source2))
      return (x.at(0) > y.at(0) && x.at(1) <= y.at(1)) || (x.at(0) < y.at(0) && x.at(1) >= y.at(1))
    },
  },
  "ta.barssince": {
    params: ["condition"],
    f: (a, ex, k) => {
      const s = ex.estadoTa(k, () => new Snap({ ultimo: -1, chamadas: 0 })).em(ex.bar)
      s.chamadas++
      if (verdade(a.condition)) s.ultimo = s.chamadas
      return s.ultimo < 0 ? NaN : s.chamadas - s.ultimo
    },
  },
  "ta.valuewhen": {
    params: ["condition", "source", "occurrence"],
    f: (a, ex, k) => {
      const st = ex.estadoTa(k, () => ({ vals: [] as number[], b: -1, pend: false }))
      // desfaz a chamada anterior desta mesma vela
      if (st.b === ex.bar && st.pend) st.vals.pop()
      st.b = ex.bar
      st.pend = verdade(a.condition)
      if (st.pend) st.vals.push(N(a.source))
      const occ = Math.trunc(N(a.occurrence ?? 0))
      const i = st.vals.length - 1 - occ
      return i >= 0 ? st.vals[i] : NaN
    },
  },
  "ta.pivothigh": {
    params: (pos) => (pos.length === 2 ? ["leftbars", "rightbars"] : ["source", "leftbars", "rightbars"]),
    f: (a, ex, k) => pivo(serie(ex, k, a.source === undefined ? vela(ex).h : N(a.source)), comp(a.leftbars), Math.trunc(N(a.rightbars)), true),
  },
  "ta.pivotlow": {
    params: (pos) => (pos.length === 2 ? ["leftbars", "rightbars"] : ["source", "leftbars", "rightbars"]),
    f: (a, ex, k) => pivo(serie(ex, k, a.source === undefined ? vela(ex).l : N(a.source)), comp(a.leftbars), Math.trunc(N(a.rightbars)), false),
  },
  "ta.cum": {
    params: ["source"],
    f: (a, ex, k) => {
      const h = hs(ex, k)
      const ant = h.antes(ex.bar)
      const x = N(a.source)
      const v = (Number.isNaN(ant) ? 0 : ant) + (Number.isNaN(x) ? 0 : x)
      h.put(ex.bar, v)
      return v
    },
  },
  "ta.max": { params: ["source"], f: (a, ex, k) => acum(ex, k, N(a.source), Math.max) },
  "ta.min": { params: ["source"], f: (a, ex, k) => acum(ex, k, N(a.source), Math.min) },
  "ta.stoch": {
    params: ["source", "high", "low", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length)
      const hh = extremo(serie(ex, k + "h", N(a.high)), len, true), ll = extremo(serie(ex, k + "l", N(a.low)), len, false)
      return (100 * (N(a.source) - ll)) / (hh - ll)
    },
  },
  "ta.cci": {
    params: ["source", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.source), w = janela(serie(ex, k, x), len)
      if (!w) return NaN
      const m = w.reduce((p, q) => p + q, 0) / len
      const d = w.reduce((s, v) => s + Math.abs(v - m), 0) / len
      return (x - m) / (0.015 * d)
    },
  },
  "ta.wpr": {
    params: ["length"],
    f: (a, ex, k) => {
      const len = comp(a.length), v = vela(ex)
      const hh = extremo(serie(ex, k + "h", v.h), len, true), ll = extremo(serie(ex, k + "l", v.l), len, false)
      return (100 * (v.c - hh)) / (hh - ll)
    },
  },
  "ta.mfi": {
    params: ["series", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.series), vol = vela(ex).v ?? 0
      const h = serie(ex, k + "x", x), ch = h.at(0) - h.at(1)
      const up = soma(ex, k + "u", vol * (ch <= 0 ? 0 : x), len), dn = soma(ex, k + "d", vol * (ch >= 0 ? 0 : x), len)
      return 100 - 100 / (1 + up / dn)
    },
  },
  "ta.cmo": {
    params: ["series", "length"],
    f: (a, ex, k) => {
      const len = comp(a.length), h = serie(ex, k + "x", N(a.series)), m = h.at(0) - h.at(1)
      const s1 = soma(ex, k + "u", m >= 0 ? m : 0, len), s2 = soma(ex, k + "d", m >= 0 ? 0 : -m, len)
      return (100 * (s1 - s2)) / (s1 + s2)
    },
  },
  "ta.tsi": {
    params: ["source", "short_length", "long_length"],
    f: (a, ex, k) => {
      const h = serie(ex, k + "x", N(a.source)), pc = h.at(0) - h.at(1)
      const s = comp(a.short_length), l = comp(a.long_length)
      const num_ = ema(ex, k + "b", ema(ex, k + "a", pc, l), s)
      const den = ema(ex, k + "d", ema(ex, k + "c", Math.abs(pc), l), s)
      return num_ / den
    },
  },
  "ta.macd": {
    params: ["source", "fastlen", "slowlen", "siglen"],
    f: (a, ex, k) => {
      const x = N(a.source)
      const m = ema(ex, k + "f", x, comp(a.fastlen)) - ema(ex, k + "s", x, comp(a.slowlen))
      const sig = ema(ex, k + "g", m, comp(a.siglen))
      return ex.emTuplo([m, sig, m - sig])
    },
  },
  "ta.bb": {
    params: ["series", "length", "mult"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.series)
      const mid = sma(ex, k + "m", x, len), d = N(a.mult) * stdevH(serie(ex, k + "d", x), len)
      return ex.emTuplo([mid, mid + d, mid - d])
    },
  },
  "ta.bbw": {
    params: ["series", "length", "mult"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.series)
      const mid = sma(ex, k + "m", x, len), d = N(a.mult) * stdevH(serie(ex, k + "d", x), len)
      return ((mid + d - (mid - d)) / mid) * 100
    },
  },
  "ta.kc": {
    params: ["series", "length", "mult", "useTrueRange"],
    f: (a, ex, k) => {
      const len = comp(a.length), x = N(a.series), v = vela(ex)
      const usarTr = a.useTrueRange === undefined ? true : verdade(a.useTrueRange)
      const mid = ema(ex, k + "m", x, len)
      const r = ema(ex, k + "r", usarTr ? trueRange(ex, false) : v.h - v.l, len)
      const d = N(a.mult) * r
      return ex.emTuplo([mid, mid + d, mid - d])
    },
  },
  "ta.dmi": {
    params: ["diLength", "adxSmoothing"],
    f: (a, ex, k) => {
      const v = vela(ex), len = comp(a.diLength), sm = comp(a.adxSmoothing)
      const hh = serie(ex, k + "h", v.h), ll = serie(ex, k + "l", v.l)
      const up = hh.at(0) - hh.at(1), down = -(ll.at(0) - ll.at(1))
      const plusDM = Number.isNaN(up) ? NaN : up > down && up > 0 ? up : 0
      const minusDM = Number.isNaN(down) ? NaN : down > up && down > 0 ? down : 0
      const trur = rma(ex, k + "t", trueRange(ex, false), len)
      const plus = fixnan(ex, k + "p", (100 * rma(ex, k + "pp", plusDM, len)) / trur)
      const minus = fixnan(ex, k + "n", (100 * rma(ex, k + "nn", minusDM, len)) / trur)
      const s = plus + minus
      const adx = 100 * rma(ex, k + "a", Math.abs(plus - minus) / (s === 0 ? 1 : s), sm)
      return ex.emTuplo([plus, minus, adx])
    },
  },
  "ta.supertrend": {
    params: ["factor", "atrPeriod"],
    f: (a, ex, k) => {
      const v = vela(ex), p = ex.velas[ex.bar - 1]
      const fator = N(a.factor)
      const at = atr(ex, k + "a", comp(a.atrPeriod))
      const atAnt = hs(ex, k + "a:o").antes(ex.bar)
      const s = ex.estadoTa(k, () => new Snap({ up: NaN, dn: NaN, st: NaN })).em(ex.bar)
      const src = (v.h + v.l) / 2
      let upper = src + fator * at, lower = src - fator * at
      const pu = Number.isNaN(s.up) ? 0 : s.up, pl = Number.isNaN(s.dn) ? 0 : s.dn
      if (p) {
        lower = lower > pl || p.c < pl ? lower : pl
        upper = upper < pu || p.c > pu ? upper : pu
      }
      let d: number
      if (!p || Number.isNaN(atAnt)) d = 1
      else if (s.st === pu) d = v.c > upper ? -1 : 1
      else d = v.c < lower ? 1 : -1
      s.st = d === -1 ? lower : upper
      s.up = upper; s.dn = lower
      return ex.emTuplo([s.st, d])
    },
  },
  "ta.sar": {
    params: ["start", "inc", "max"],
    f: (a, ex, k) => {
      const v = vela(ex), p1 = ex.velas[ex.bar - 1], p2 = ex.velas[ex.bar - 2]
      const ini = N(a.start), inc = N(a.inc), mx = N(a.max)
      const s = ex.estadoTa(k, () => new Snap({ r: NaN, mm: NaN, ac: NaN, abaixo: false as boolean | null, n: 0 })).em(ex.bar)
      s.n++
      if (s.n === 1 || !p1) return NaN
      let primeira = false
      if (s.n === 2) {
        if (v.c > p1.c) { s.abaixo = true; s.mm = v.h; s.r = p1.l } else { s.abaixo = false; s.mm = v.l; s.r = p1.h }
        primeira = true
        s.ac = ini
      }
      s.r = s.r + s.ac * (s.mm - s.r)
      if (s.abaixo) {
        if (s.r > v.l) { primeira = true; s.abaixo = false; s.r = Math.max(v.h, s.mm); s.mm = v.l; s.ac = ini }
      } else if (s.r < v.h) { primeira = true; s.abaixo = true; s.r = Math.min(v.l, s.mm); s.mm = v.h; s.ac = ini }
      if (!primeira) {
        if (s.abaixo) { if (v.h > s.mm) { s.mm = v.h; s.ac = Math.min(s.ac + inc, mx) } }
        else if (v.l < s.mm) { s.mm = v.l; s.ac = Math.min(s.ac + inc, mx) }
      }
      if (s.abaixo) { s.r = Math.min(s.r, p1.l); if (p2 && s.n > 2) s.r = Math.min(s.r, p2.l) }
      else { s.r = Math.max(s.r, p1.h); if (p2 && s.n > 2) s.r = Math.max(s.r, p2.h) }
      return s.r
    },
  },
  "ta.vwap": {
    params: ["source", "anchor", "stdev_mult"],
    f: (a, ex, k) => {
      const v = vela(ex), x = N(a.source ?? (v.h + v.l + v.c) / 3), vol = v.v ?? 0
      const novoDia = ex.bar === 0 || Math.floor(ex.velas[ex.bar - 1].t / 86400) !== Math.floor(v.t / 86400)
      const reset = a.anchor === undefined ? novoDia : verdade(a.anchor)
      const s = ex.estadoTa(k, () => new Snap({ pv: 0, vv: 0, p2v: 0 })).em(ex.bar)
      if (reset) { s.pv = 0; s.vv = 0; s.p2v = 0 }
      s.pv += x * vol; s.vv += vol; s.p2v += x * x * vol
      const vw = s.pv / s.vv
      if (a.stdev_mult === undefined) return vw
      const dp = Math.sqrt(Math.max(s.p2v / s.vv - vw * vw, 0)) * N(a.stdev_mult)
      return ex.emTuplo([vw, vw + dp, vw - dp])
    },
  },
  "math.sum": { params: ["source", "length"], f: (a, ex, k) => soma(ex, k, N(a.source), comp(a.length)) },
  fixnan: { params: ["source"], f: (a, ex, k) => fixnan(ex, k, a.source) },
}

function soma(ex: Exec, k: string, x: number, len: number): number {
  const w = janela(serie(ex, k, x), len)
  return w ? w.reduce((p, q) => p + q, 0) : NaN
}

function acum(ex: Exec, k: string, x: number, f: (a: number, b: number) => number): number {
  const h = hs(ex, k)
  const ant = h.antes(ex.bar)
  const v = Number.isNaN(ant) ? x : Number.isNaN(x) ? ant : f(ant, x)
  h.put(ex.bar, v)
  return v
}

function fixnan(ex: Exec, k: string, x: unknown): number {
  const h = hs(ex, k)
  const ant = h.antes(ex.bar)
  const v = eNa(x) ? ant : N(x)
  h.put(ex.bar, v)
  return v
}

/** Variáveis-série do espaço ta.* (ta.tr, ta.obv, ta.vwap…), com histórico. */
export function variavelTa(nome: string, ex: Exec, n: number): number | undefined {
  const i = ex.bar - n
  if (i < 0) return NaN
  const cache = ex.estadoTa(`__var:${nome}`, () => [] as number[])
  const calc = (j: number): number => {
    const v = ex.velas[j], p = ex.velas[j - 1]
    switch (nome) {
      case "ta.tr": return p ? Math.max(v.h - v.l, Math.abs(v.h - p.c), Math.abs(v.l - p.c)) : NaN
      case "ta.obv": { const ant = j > 0 ? cache[j - 1] : 0; return !p ? 0 : ant + Math.sign(v.c - p.c) * (v.v ?? 0) }
      case "ta.accdist": {
        const ant = j > 0 ? cache[j - 1] : 0
        const mf = v.h === v.l ? 0 : ((v.c - v.l - (v.h - v.c)) / (v.h - v.l)) * (v.v ?? 0)
        return ant + mf
      }
      case "ta.pvt": { const ant = j > 0 ? cache[j - 1] : 0; return !p ? 0 : ant + ((v.c - p.c) / p.c) * (v.v ?? 0) }
      case "ta.vwap": {
        let pv = 0, vv = 0
        const dia = Math.floor(v.t / 86400)
        for (let q = j; q >= 0 && Math.floor(ex.velas[q].t / 86400) === dia; q--) {
          const w = ex.velas[q]
          pv += ((w.h + w.l + w.c) / 3) * (w.v ?? 0); vv += w.v ?? 0
        }
        return pv / vv
      }
      case "ta.iii": return ((2 * v.c - v.h - v.l) / ((v.h - v.l) * (v.v ?? 0)))
      case "ta.wvad": return ((v.c - v.o) / (v.h - v.l)) * (v.v ?? 0)
    }
    return NaN
  }
  if (!["ta.tr", "ta.obv", "ta.accdist", "ta.pvt", "ta.vwap", "ta.iii", "ta.wvad"].includes(nome)) return undefined
  for (let j = cache.length; j <= ex.bar; j++) cache[j] = calc(j)
  return cache[i]
}

export type { Args }
