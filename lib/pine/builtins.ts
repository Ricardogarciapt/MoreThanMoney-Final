/**
 * MOTOR PINE MTM — o registo das funções e variáveis embutidas: declarações, inputs, math.*, str.*,
 * color.*, array.*, map.*, tempo, timeframe/syminfo/barstate e request.security. Os ta.* estão em
 * builtins-ta.ts; plots, desenhos, alertas e strategy.* em builtins-saida.ts.
 */
import type { Expr } from "./ast"
import { ErroPine } from "./lexer"
import type { Exec, VelaP } from "./runtime"
import { DESENHOS, ESTRATEGIA, SAIDA, finalizarDesenhos, substituirMarcadores, tfTexto, variavelEstrategia } from "./builtins-saida"
import { TA, variavelTa } from "./builtins-ta"
import type { Args, Builtin } from "./builtins-tipos"
import { CORES, NA, PineArray, PineMap, PineObj, cor, corHex, eCor, eNa, num, texto, verdade, type Cor } from "./valores"

export type { Builtin } from "./builtins-tipos"

const N = num
const S = (v: unknown, d = "") => (typeof v === "string" ? v : eNa(v) ? d : texto(v))
const def = (v: unknown, d: unknown) => (v === undefined ? d : v)

// ── tempo ──
function partes(ms: number, tz?: unknown) {
  const d = new Date(ms)
  const zona = typeof tz === "string" && tz ? tz : "UTC"
  if (zona === "UTC" || zona === "Etc/UTC" || zona === "GMT") return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() + 1 }
  const off = zona.match(/^(?:UTC|GMT)([+-])(\d{1,2}):?(\d{2})?$/)
  if (off) {
    const m = (off[1] === "-" ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3] ?? 0))
    return partes(ms + m * 60000, "UTC")
  }
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: zona, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short", hourCycle: "h23" })
    const p: Record<string, string> = {}
    for (const x of f.formatToParts(d)) p[x.type] = x.value
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) + 1
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, wd }
  } catch {
    return partes(ms, "UTC")
  }
}

/** Fuso da bolsa (syminfo.timezone): é o de omissão do time(sessão), hour(), timestamp()… no TradingView. */
function fusoBolsa(ex: { opts: { fuso?: string; ticker?: string } }): string {
  return ex.opts.fuso || fusoDoSimbolo(ex.opts.ticker ?? "")
}

/**
 * O fuso que o TradingView dá ao símbolo: cripto corre em UTC; forex, metais e índices (OANDA, FX,
 * PEPPERSTONE, BLACKBULL, FOREXCOM…) em America/New_York. Ex.: a sessão «0800-2100» do Trendshot é
 * 08–21 h de Nova Iorque, não de Londres (18/12: a sombra disparava às 08:05 UTC e falhava as 23:20).
 */
export function fusoDoSimbolo(ticker: string): string {
  const t = String(ticker).toUpperCase().replace(/^.*:/, "").replace(/\.P$/, "")
  if (/(USDT|USDC|BUSD|PERP)$/.test(t) || /^(BTC|ETH|SOL|XRP|JUP|BNB|ADA|DOGE|LTC|AVAX|DOT|LINK|TRX|SUI|PEPE)/.test(t)) return "Etc/UTC"
  return "America/New_York"
}

function deslocamentoZona(ms: number, tz: unknown): number {
  const p = partes(ms, tz)
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000
}

/** "15", "60", "D", "1W", "M", "30S", "" → segundos (vazio = o do gráfico). */
export function tfSegundos(tf: unknown, base: number): number {
  const s = String(tf ?? "").trim().toUpperCase()
  if (!s) return base
  const m = s.match(/^(\d*)([SDWMH]?)$/)
  if (!m) return base
  const n = m[1] ? Number(m[1]) : 1
  switch (m[2]) {
    case "S": return n
    case "D": return n * 86400
    case "W": return n * 604800
    case "M": return n * 2592000
    case "H": return n * 3600
    default: return n * 60
  }
}

/** Início (s) do período `seg` que contém `t` (s). */
export function inicioPeriodo(t: number, seg: number): number {
  if (seg >= 2592000) { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000 }
  if (seg >= 604800) { const dia = (new Date(t * 1000).getUTCDay() + 6) % 7; return Math.floor(t / 86400) * 86400 - dia * 86400 }
  return Math.floor(t / seg) * seg
}

/** "0930-1600", "0930-1600:23456", "24x7" — está o instante dentro da sessão? */
function naSessao(ms: number, sessao: unknown, tz: unknown): boolean {
  const s = S(sessao).trim()
  if (!s || s === "24x7") return true
  const p = partes(ms, tz)
  const minuto = p.h * 60 + p.mi
  return s.split(",").some((troco) => {
    const m = troco.trim().match(/^(\d{2})(\d{2})-(\d{2})(\d{2})(?::(\d+))?$/)
    if (!m) return true
    if (m[5] && !m[5].includes(String(p.wd))) return false
    const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4]
    return a <= b ? minuto >= a && minuto < b : minuto >= a || minuto < b
  })
}

// ── str.format (MessageFormat do Java, o que o Pine usa) ──
function formatar(fmt: string, args: unknown[], mintick: number): string {
  return fmt.replace(/\{(\d+)(?:,\s*(number|date|time)(?:,\s*([^}]+))?)?\}/g, (_m, i: string, tipo?: string, pad?: string) => {
    const v = args[Number(i)]
    if (!tipo) return typeof v === "number" ? formatoPadrao(v) : texto(v, undefined, mintick)
    if (tipo === "number") {
      const x = N(v)
      if (Number.isNaN(x)) return "NaN"
      if (!pad) return formatoPadrao(x)
      if (pad === "integer") return Math.round(x).toLocaleString("en-US")
      if (pad === "percent") return `${Math.round(x * 100)}%`
      if (pad === "currency") return `$${x.toFixed(2)}`
      const grupos = pad.includes(",")
      const s = texto(x, pad.replace(/,/g, ""), mintick)
      if (!grupos) return s
      const [int, dec] = s.split(".")
      return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec !== undefined ? "." + dec : "")
    }
    return new Date(N(v)).toISOString()
  })
}
const formatoPadrao = (x: number) => {
  // o {0} do Java mostra até 3 casas com separador de milhares
  const r = Math.round(x * 1000) / 1000
  const [int, dec] = String(r).split(".")
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec ? "." + dec : "")
}

// ── arrays ──
const arr = (v: unknown, nome = "array"): PineArray => {
  if (v instanceof PineArray) return v
  throw new Error(`${nome}: o array é na`)
}
const idx = (a: PineArray, i: unknown) => {
  let k = Math.trunc(N(i))
  if (k < 0) k += a.itens.length
  if (!(k >= 0 && k < a.itens.length)) throw new Error(`índice ${N(i)} fora do array (tamanho ${a.itens.length})`)
  return k
}
const nums = (a: PineArray) => a.itens.map(N).filter((x) => !Number.isNaN(x))
function percentilLinear(v: number[], p: number): number {
  if (!v.length) return NaN
  const s = [...v].sort((a, b) => a - b)
  const pos = (p / 100) * (s.length - 1)
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return s[lo] + (s[hi] - s[lo]) * (pos - lo)
}
const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN)
const desvio = (v: number[], biased = true) => {
  if (!v.length) return NaN
  const m = media(v)
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (biased ? v.length : v.length - 1))
}
const novoArray = (tipo: string) => ({ params: ["size", "initial_value"], f: (a: Args) => new PineArray(new Array(Math.max(0, Math.trunc(N(def(a.size, 0))))).fill(def(a.initial_value, tipo === "float" || tipo === "int" ? NaN : NA)), tipo) })
const ARRAY: Record<string, Builtin> = {
  "array.new": { params: ["size", "initial_value"], f: (a) => new PineArray(new Array(Math.max(0, Math.trunc(N(def(a.size, 0))))).fill(def(a.initial_value, NA))) },
  "array.from": { params: [], variadico: true, f: (a) => new PineArray([...(a.__resto ?? [])]) },
  "array.get": { params: ["id", "index"], f: (a) => { const x = arr(a.id); return x.itens[idx(x, a.index)] } },
  "array.set": { params: ["id", "index", "value"], f: (a) => { const x = arr(a.id); x.itens[idx(x, a.index)] = a.value; return NA } },
  "array.push": { params: ["id", "value"], f: (a) => { arr(a.id).itens.push(a.value); return NA } },
  "array.pop": { params: ["id"], f: (a) => { const x = arr(a.id); if (!x.itens.length) throw new Error("array.pop num array vazio"); return x.itens.pop() } },
  "array.shift": { params: ["id"], f: (a) => { const x = arr(a.id); if (!x.itens.length) throw new Error("array.shift num array vazio"); return x.itens.shift() } },
  "array.unshift": { params: ["id", "value"], f: (a) => { arr(a.id).itens.unshift(a.value); return NA } },
  "array.insert": { params: ["id", "index", "value"], f: (a) => { arr(a.id).itens.splice(Math.trunc(N(a.index)), 0, a.value); return NA } },
  "array.remove": { params: ["id", "index"], f: (a) => { const x = arr(a.id); return x.itens.splice(idx(x, a.index), 1)[0] } },
  "array.size": { params: ["id"], f: (a) => (a.id instanceof PineArray ? a.id.itens.length : NaN) },
  "array.clear": { params: ["id"], f: (a) => { arr(a.id).itens.length = 0; return NA } },
  "array.includes": { params: ["id", "value"], f: (a, ex) => arr(a.id).itens.some((v) => ex.igual(v, a.value)) },
  "array.indexof": { params: ["id", "value"], f: (a, ex) => arr(a.id).itens.findIndex((v) => ex.igual(v, a.value)) },
  "array.lastindexof": { params: ["id", "value"], f: (a, ex) => { const it = arr(a.id).itens; for (let i = it.length - 1; i >= 0; i--) if (ex.igual(it[i], a.value)) return i; return -1 } },
  "array.slice": { params: ["id", "index_from", "index_to"], f: (a) => { const x = arr(a.id); return new PineArray(x.itens.slice(N(a.index_from), N(a.index_to)), x.tipo) } },
  "array.concat": { params: ["id1", "id2"], f: (a) => { const x = arr(a.id1); x.itens.push(...arr(a.id2).itens); return x } },
  "array.copy": { params: ["id"], f: (a) => { const x = arr(a.id); return new PineArray([...x.itens], x.tipo) } },
  "array.reverse": { params: ["id"], f: (a) => { arr(a.id).itens.reverse(); return NA } },
  "array.fill": { params: ["id", "value", "index_from", "index_to"], f: (a) => { const x = arr(a.id); x.itens.fill(a.value, N(def(a.index_from, 0)), a.index_to === undefined ? undefined : N(a.index_to)); return NA } },
  "array.sort": {
    params: ["id", "order"],
    f: (a) => {
      const x = arr(a.id), desc = a.order === "order.descending"
      x.itens.sort((p, q) => {
        if (typeof p === "string" || typeof q === "string") return (desc ? -1 : 1) * String(p).localeCompare(String(q))
        const u = N(p), v = N(q)
        if (Number.isNaN(u)) return 1
        if (Number.isNaN(v)) return -1
        return desc ? v - u : u - v
      })
      return NA
    },
  },
  "array.sort_indices": {
    params: ["id", "order"],
    f: (a) => {
      const x = arr(a.id), desc = a.order === "order.descending"
      const ids = x.itens.map((_, i) => i)
      ids.sort((i, j) => (desc ? N(x.itens[j]) - N(x.itens[i]) : N(x.itens[i]) - N(x.itens[j])))
      return new PineArray(ids, "int")
    },
  },
  "array.sum": { params: ["id"], f: (a) => { const v = nums(arr(a.id)); return v.length ? v.reduce((p, q) => p + q, 0) : NaN } },
  "array.avg": { params: ["id"], f: (a) => media(nums(arr(a.id))) },
  "array.min": { params: ["id", "nth"], f: (a) => { const v = nums(arr(a.id)).sort((p, q) => p - q); return v[Math.trunc(N(def(a.nth, 0)))] ?? NaN } },
  "array.max": { params: ["id", "nth"], f: (a) => { const v = nums(arr(a.id)).sort((p, q) => q - p); return v[Math.trunc(N(def(a.nth, 0)))] ?? NaN } },
  "array.range": { params: ["id"], f: (a) => { const v = nums(arr(a.id)); return v.length ? Math.max(...v) - Math.min(...v) : NaN } },
  "array.median": { params: ["id"], f: (a) => percentilLinear(nums(arr(a.id)), 50) },
  "array.mode": {
    params: ["id"],
    f: (a) => {
      const c = new Map<number, number>()
      for (const x of nums(arr(a.id))) c.set(x, (c.get(x) ?? 0) + 1)
      let best = NaN, n = 0
      for (const [k, v] of c) if (v > n || (v === n && k < best)) { best = k; n = v }
      return best
    },
  },
  "array.stdev": { params: ["id", "biased"], f: (a) => desvio(nums(arr(a.id)), a.biased === undefined ? true : verdade(a.biased)) },
  "array.variance": { params: ["id", "biased"], f: (a) => desvio(nums(arr(a.id)), a.biased === undefined ? true : verdade(a.biased)) ** 2 },
  "array.percentile_linear_interpolation": { params: ["id", "percentage"], f: (a) => percentilLinear(nums(arr(a.id)), N(a.percentage)) },
  "array.percentile_nearest_rank": {
    params: ["id", "percentage"],
    f: (a) => { const s = nums(arr(a.id)).sort((p, q) => p - q); if (!s.length) return NaN; const r = Math.ceil((N(a.percentage) / 100) * s.length); return s[Math.max(0, Math.min(s.length - 1, r - 1))] },
  },
  "array.percentrank": {
    params: ["id", "index"],
    f: (a) => { const x = arr(a.id); const v = N(x.itens[idx(x, a.index)]); const s = nums(x); return (100 * s.filter((y) => y <= v).length - 100) / (s.length - 1) },
  },
  "array.covariance": {
    params: ["id1", "id2", "biased"],
    f: (a) => {
      const x = nums(arr(a.id1)), y = nums(arr(a.id2)), mx = media(x), my = media(y)
      const s = x.reduce((acc, v, i) => acc + (v - mx) * (y[i] - my), 0)
      return s / (a.biased === undefined || verdade(a.biased) ? x.length : x.length - 1)
    },
  },
  "array.abs": { params: ["id"], f: (a) => { const x = arr(a.id); return new PineArray(x.itens.map((v) => Math.abs(N(v))), x.tipo) } },
  "array.standardize": { params: ["id"], f: (a) => { const v = arr(a.id).itens.map(N); const m = media(v), d = desvio(v); return new PineArray(v.map((x) => (x - m) / d)) } },
  "array.first": { params: ["id"], f: (a) => { const x = arr(a.id); if (!x.itens.length) throw new Error("array.first num array vazio"); return x.itens[0] } },
  "array.last": { params: ["id"], f: (a) => { const x = arr(a.id); if (!x.itens.length) throw new Error("array.last num array vazio"); return x.itens[x.itens.length - 1] } },
  "array.join": { params: ["id", "separator"], f: (a) => arr(a.id).itens.map((v) => texto(v)).join(S(a.separator, "")) },
  "array.every": { params: ["id"], f: (a) => arr(a.id).itens.every(verdade) },
  "array.some": { params: ["id"], f: (a) => arr(a.id).itens.some(verdade) },
  "array.binary_search": {
    params: ["id", "val"],
    f: (a) => { const v = arr(a.id).itens.map(N), x = N(a.val); let lo = 0, hi = v.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (v[m] === x) return m; if (v[m] < x) lo = m + 1; else hi = m - 1 } return -1 },
  },
  "array.binary_search_leftmost": {
    params: ["id", "val"],
    f: (a) => { const v = arr(a.id).itens.map(N), x = N(a.val); let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < x) lo = m + 1; else hi = m } return v[lo] === x ? lo : lo - 1 },
  },
  "array.binary_search_rightmost": {
    params: ["id", "val"],
    f: (a) => { const v = arr(a.id).itens.map(N), x = N(a.val); let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] <= x) lo = m + 1; else hi = m } return v[lo - 1] === x ? lo - 1 : lo },
  },
}
for (const t of ["float", "int", "bool", "string", "color", "label", "line", "box", "table", "linefill"]) ARRAY[`array.new_${t}`] = novoArray(t)

// ── map ──
const mapa = (v: unknown): PineMap => { if (v instanceof PineMap) return v; throw new Error("map: o mapa é na") }
const chaveMapa = (k: unknown) => (eCor(k) ? `${k.r},${k.g},${k.b},${k.t}` : k)
const MAP: Record<string, Builtin> = {
  "map.new": { params: [], f: () => new PineMap() },
  "map.put": { params: ["id", "key", "value"], f: (a) => { const m = mapa(a.id); const k = chaveMapa(a.key); const ant = m.m.get(k); m.m.set(k, a.value); return ant ?? NA } },
  "map.get": { params: ["id", "key"], f: (a) => mapa(a.id).m.get(chaveMapa(a.key)) ?? NA },
  "map.contains": { params: ["id", "key"], f: (a) => mapa(a.id).m.has(chaveMapa(a.key)) },
  "map.remove": { params: ["id", "key"], f: (a) => { const m = mapa(a.id); const k = chaveMapa(a.key); const v = m.m.get(k); m.m.delete(k); return v ?? NA } },
  "map.keys": { params: ["id"], f: (a) => new PineArray([...mapa(a.id).m.keys()]) },
  "map.values": { params: ["id"], f: (a) => new PineArray([...mapa(a.id).m.values()]) },
  "map.size": { params: ["id"], f: (a) => mapa(a.id).m.size },
  "map.clear": { params: ["id"], f: (a) => { mapa(a.id).m.clear(); return NA } },
  "map.copy": { params: ["id"], f: (a) => new PineMap(new Map(mapa(a.id).m)) },
  "map.put_all": { params: ["id", "id2"], f: (a) => { const m = mapa(a.id); for (const [k, v] of mapa(a.id2).m) m.m.set(k, v); return NA } },
}

// ── math ──
const um = (fn: (x: number) => number): Builtin => ({ params: ["number"], f: (a) => fn(N(a.number)) })
const MATH: Record<string, Builtin> = {
  "math.abs": um(Math.abs),
  "math.ceil": um(Math.ceil),
  "math.floor": um(Math.floor),
  "math.sqrt": um(Math.sqrt),
  "math.exp": um(Math.exp),
  "math.log": um(Math.log),
  "math.log10": um(Math.log10),
  "math.sin": um(Math.sin),
  "math.cos": um(Math.cos),
  "math.tan": um(Math.tan),
  "math.asin": um(Math.asin),
  "math.acos": um(Math.acos),
  "math.atan": um(Math.atan),
  "math.sign": um((x) => (Number.isNaN(x) ? NaN : Math.sign(x))),
  "math.todegrees": um((x) => (x * 180) / Math.PI),
  "math.toradians": um((x) => (x * Math.PI) / 180),
  "math.pow": { params: ["base", "exponent"], f: (a) => Math.pow(N(a.base), N(a.exponent)) },
  "math.round": {
    params: ["number", "precision"],
    f: (a) => {
      const x = N(a.number)
      if (a.precision === undefined) return Math.round(x)
      const f = 10 ** Math.trunc(N(a.precision))
      return Math.sign(x) * Math.round(Math.abs(x) * f) / f
    },
  },
  "math.round_to_mintick": { params: ["number"], f: (a, ex) => { const t = ex.mintick; const r = Math.round(N(a.number) / t) * t; return Number(r.toFixed(Math.max(0, Math.round(-Math.log10(t))))) } },
  "math.max": { params: [], variadico: true, f: (a) => { const v = (a.__resto ?? []).map(N); return v.some(Number.isNaN) ? NaN : Math.max(...v) } },
  "math.min": { params: [], variadico: true, f: (a) => { const v = (a.__resto ?? []).map(N); return v.some(Number.isNaN) ? NaN : Math.min(...v) } },
  "math.avg": { params: [], variadico: true, f: (a) => { const v = (a.__resto ?? []).map(N); return v.some(Number.isNaN) ? NaN : media(v) } },
  "math.random": {
    params: ["min", "max", "seed"],
    f: (a, ex, k) => {
      const st = ex.estadoTa(k, () => ({ s: a.seed === undefined ? Math.floor(Math.random() * 2 ** 31) : Math.trunc(N(a.seed)) }))
      st.s = (st.s * 1103515245 + 12345) % 2 ** 31
      const lo = N(def(a.min, 0)), hi = N(def(a.max, 1))
      return lo + (st.s / 2 ** 31) * (hi - lo)
    },
  },
}

// ── str ──
const STR: Record<string, Builtin> = {
  "str.tostring": { params: ["value", "format"], f: (a, ex) => texto(a.value, a.format, ex.mintick) },
  "str.tonumber": { params: ["string"], f: (a) => { const s = S(a.string).trim(); const n = s === "" ? NaN : Number(s); return Number.isFinite(n) ? n : NaN } },
  "str.format": { params: ["formatString"], variadico: true, f: (a, ex) => formatar(S(a.formatString), a.__resto ?? [], ex.mintick) },
  "str.length": { params: ["string"], f: (a) => S(a.string).length },
  "str.contains": { params: ["source", "str"], f: (a) => S(a.source).includes(S(a.str)) },
  "str.startswith": { params: ["source", "str"], f: (a) => S(a.source).startsWith(S(a.str)) },
  "str.endswith": { params: ["source", "str"], f: (a) => S(a.source).endsWith(S(a.str)) },
  "str.pos": { params: ["source", "str"], f: (a) => { const i = S(a.source).indexOf(S(a.str)); return i < 0 ? NaN : i } },
  "str.lower": { params: ["source"], f: (a) => S(a.source).toLowerCase() },
  "str.upper": { params: ["source"], f: (a) => S(a.source).toUpperCase() },
  "str.trim": { params: ["source"], f: (a) => S(a.source).trim() },
  "str.substring": { params: ["source", "begin_pos", "end_pos"], f: (a) => S(a.source).substring(N(a.begin_pos), a.end_pos === undefined ? undefined : N(a.end_pos)) },
  "str.split": { params: ["string", "separator"], f: (a) => new PineArray(S(a.string).split(S(a.separator)), "string") },
  "str.repeat": { params: ["source", "repeat", "separator"], f: (a) => new Array(Math.max(0, Math.trunc(N(a.repeat)))).fill(S(a.source)).join(S(a.separator, "")) },
  "str.replace_all": { params: ["source", "target", "replacement"], f: (a) => S(a.source).split(S(a.target)).join(S(a.replacement)) },
  "str.replace": {
    params: ["source", "target", "replacement", "occurrence"],
    f: (a) => {
      const s = S(a.source), t = S(a.target), occ = Math.trunc(N(def(a.occurrence, 0)))
      let i = -1
      for (let k = 0; k <= occ; k++) { i = s.indexOf(t, i + 1); if (i < 0) return s }
      return s.slice(0, i) + S(a.replacement) + s.slice(i + t.length)
    },
  },
  "str.match": { params: ["source", "regex"], f: (a) => { try { return S(a.source).match(new RegExp(S(a.regex)))?.[0] ?? "" } catch { return "" } } },
  "str.format_time": {
    params: ["time", "format", "timezone"],
    f: (a, ex) => {
      const ms = N(a.time)
      if (Number.isNaN(ms)) return ""
      const p = partes(ms, a.timezone ?? fusoBolsa(ex))
      const z = (n: number, l = 2) => String(n).padStart(l, "0")
      return S(a.format, "yyyy-MM-dd'T'HH:mm:ssZ").replace(/yyyy|yy|MM|dd|HH|mm|ss|'T'|Z/g, (m) => ({ yyyy: z(p.y, 4), yy: z(p.y % 100), MM: z(p.mo), dd: z(p.d), HH: z(p.h), mm: z(p.mi), ss: z(p.s), "'T'": "T", Z: "+0000" } as Record<string, string>)[m] ?? m)
    },
  },
}

// ── color ──
const COR: Record<string, Builtin> = {
  "color.new": { params: ["color", "transp"], f: (a) => (eCor(a.color) ? cor(a.color.r, a.color.g, a.color.b, a.transp === undefined ? a.color.t : N(a.transp)) : NA) },
  "color.rgb": { params: ["red", "green", "blue", "transp"], f: (a) => cor(N(a.red), N(a.green), N(a.blue), N(def(a.transp, 0))) },
  "color.r": { params: ["color"], f: (a) => (eCor(a.color) ? a.color.r : NaN) },
  "color.g": { params: ["color"], f: (a) => (eCor(a.color) ? a.color.g : NaN) },
  "color.b": { params: ["color"], f: (a) => (eCor(a.color) ? a.color.b : NaN) },
  "color.t": { params: ["color"], f: (a) => (eCor(a.color) ? a.color.t : NaN) },
  "color.from_gradient": {
    params: ["value", "bottom_value", "top_value", "bottom_color", "top_color"],
    f: (a) => {
      const v = N(a.value), lo = N(a.bottom_value), hi = N(a.top_value)
      const c1 = a.bottom_color as Cor, c2 = a.top_color as Cor
      if (Number.isNaN(v) || !eCor(c1) || !eCor(c2)) return NA
      const t = hi === lo ? 0 : Math.max(0, Math.min(1, (v - lo) / (hi - lo)))
      return cor(c1.r + (c2.r - c1.r) * t, c1.g + (c2.g - c1.g) * t, c1.b + (c2.b - c1.b) * t, c1.t + (c2.t - c1.t) * t)
    },
  },
}

// ── declarações e inputs ──
const P_INDICATOR = ["title", "shorttitle", "overlay", "format", "precision", "scale", "max_bars_back", "timeframe", "timeframe_gaps", "explicit_plot_zorder", "max_lines_count", "max_labels_count", "max_boxes_count", "calc_bars_count", "max_polylines_count", "dynamic_requests", "behind_chart"]
const P_STRATEGY = ["title", "shorttitle", "overlay", "format", "precision", "scale", "pyramiding", "calc_on_order_fills", "calc_on_every_tick", "max_bars_back", "backtest_fill_limits_assumption", "default_qty_type", "default_qty_value", "initial_capital", "currency", "slippage", "commission_type", "commission_value", "process_orders_on_close", "close_entries_rule", "margin_long", "margin_short", "explicit_plot_zorder", "max_lines_count", "max_labels_count", "max_boxes_count", "calc_bars_count", "risk_free_rate", "use_bar_magnifier", "fill_orders_on_standard_ohlc", "max_polylines_count", "dynamic_requests", "behind_chart"]
const declarar = (tipo: "indicator" | "strategy" | "library", params: string[]): Builtin => ({
  params,
  f: (a, ex) => {
    if (ex.bar === 0) {
      const op: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(a)) if (k !== "__resto" && v !== undefined) op[k] = v
      ex.out.declaracao = { tipo, titulo: S(a.title), overlay: verdade(a.overlay), opcoes: op }
    }
    return NA
  },
})

const opcoesDe = (ex: Exec, v: unknown): unknown[] | undefined => (v === undefined ? undefined : ex.eTuplo(v) ? v.itens : v instanceof PineArray ? v.itens : undefined)
function registarInput(ex: Exec, chave: string, tipo: string, a: Args, defeito: unknown): unknown {
  const reg = ex.estadoTa(`__input:${chave}`, () => {
    const id = `in_${ex.out.inputs.length}`
    const titulo = S(a.title, id)
    const dado = ex.opts.inputs?.[titulo] ?? ex.opts.inputs?.[id]
    let valor = dado === undefined ? defeito : dado
    if (tipo === "color" && typeof valor === "string") valor = corHex(valor)
    if (tipo === "int" && typeof valor === "number") valor = Math.trunc(valor)
    const d = { id, tipo, titulo, defeito, valor, opcoes: opcoesDe(ex, a.options), grupo: a.group === undefined ? undefined : S(a.group), min: a.minval === undefined ? undefined : N(a.minval), max: a.maxval === undefined ? undefined : N(a.maxval), passo: a.step === undefined ? undefined : N(a.step) }
    if (!ex.opts._secundaria) ex.out.inputs.push(d)
    return d
  })
  return reg.valor
}
const P_IN_NUM = ["defval", "title", "minval", "maxval", "step", "tooltip", "inline", "group", "confirm", "display", "active"]
const P_IN_GEN = ["defval", "title", "tooltip", "inline", "group", "confirm", "display", "active"]
const P_IN_OPC = ["defval", "title", "options", "tooltip", "inline", "group", "confirm", "display", "active"]
const entrada = (tipo: string, params: string[] | ((pos: unknown[]) => string[])): Builtin => ({ params, f: (a, ex, k) => registarInput(ex, k, tipo, a, a.defval) })

const INPUT: Record<string, Builtin> = {
  input: { params: P_IN_GEN, f: (a, ex, k) => registarInput(ex, k, typeof a.defval === "boolean" ? "bool" : typeof a.defval === "string" ? "string" : eCor(a.defval) ? "color" : "float", a, a.defval) },
  "input.int": entrada("int", (pos) => (pos.length >= 3 && (pos[2] instanceof PineArray || (pos[2] as { itens?: unknown })?.itens) ? P_IN_OPC : P_IN_NUM)),
  "input.float": entrada("float", (pos) => (pos.length >= 3 && (pos[2] as { itens?: unknown })?.itens ? P_IN_OPC : P_IN_NUM)),
  "input.bool": entrada("bool", P_IN_GEN),
  "input.color": entrada("color", P_IN_GEN),
  "input.string": entrada("string", P_IN_OPC),
  "input.text_area": entrada("string", P_IN_GEN),
  "input.timeframe": entrada("timeframe", P_IN_OPC),
  "input.session": entrada("session", P_IN_OPC),
  "input.symbol": entrada("symbol", P_IN_GEN),
  "input.price": entrada("float", P_IN_GEN),
  "input.time": entrada("time", P_IN_GEN),
  "input.enum": entrada("enum", P_IN_OPC),
  "input.source": {
    params: P_IN_GEN,
    preguicoso: (e, c) => {
      const exprDef = e.nomeados.defval ?? e.args[0]
      const tituloE = e.nomeados.title ?? e.args[1]
      const titulo = tituloE ? S(c.avaliar(tituloE)) : undefined
      const nomeDef = exprDef?.k === "id" ? exprDef.nome : "close"
      const grupoE = e.nomeados.group
      const nome = registarInput(c.ex, c.chave, "source", { title: titulo, group: grupoE ? c.avaliar(grupoE) : undefined }, nomeDef) as string
      const v = typeof nome === "string" ? variavelBuiltin(nome, c.ex, 0) : undefined
      return v !== undefined ? v : exprDef ? c.avaliar(exprDef) : c.ex.velas[c.ex.bar].c
    },
    f: () => NA,
  },
}

// ── tempo, timeframe, request ──
function tempoDe(ex: Exec, a: Args, fecho: boolean): number {
  const v = ex.velas[ex.bar]
  const seg = tfSegundos(a.timeframe, ex.opts.tfSeg)
  const ini = inicioPeriodo(v.t, seg)
  if (a.session !== undefined && !naSessao(v.t * 1000, a.session, a.timezone ?? fusoBolsa(ex))) return NaN
  return (fecho ? ini + seg : ini) * 1000
}
const parteTempo = (campo: "y" | "mo" | "d" | "h" | "mi" | "s" | "wd"): Builtin => ({ params: ["time", "timezone"], f: (a, ex) => { const ms = N(a.time); return Number.isNaN(ms) ? NaN : partes(ms, a.timezone ?? fusoBolsa(ex))[campo] } })

const TEMPO: Record<string, Builtin> = {
  time: { params: ["timeframe", "session", "timezone", "bars_back"], f: (a, ex) => tempoDe(ex, a, false) },
  time_close: { params: ["timeframe", "session", "timezone", "bars_back"], f: (a, ex) => tempoDe(ex, a, true) },
  year: parteTempo("y"),
  month: parteTempo("mo"),
  dayofmonth: parteTempo("d"),
  dayofweek: parteTempo("wd"),
  hour: parteTempo("h"),
  minute: parteTempo("mi"),
  second: parteTempo("s"),
  weekofyear: { params: ["time", "timezone"], f: (a, ex) => { const p = partes(N(a.time), a.timezone ?? fusoBolsa(ex)); const d = Date.UTC(p.y, p.mo - 1, p.d); const ini = Date.UTC(p.y, 0, 1); return Math.ceil(((d - ini) / 86400000 + new Date(ini).getUTCDay() + 1) / 7) } },
  timestamp: {
    params: (pos) => (typeof pos[0] === "string" ? (pos.length === 1 ? ["dateString"] : ["timezone", "year", "month", "day", "hour", "minute", "second"]) : ["year", "month", "day", "hour", "minute", "second"]),
    f: (a, ex) => {
      if (a.dateString !== undefined) { const t = Date.parse(S(a.dateString)); return Number.isNaN(t) ? NaN : t }
      const utc = Date.UTC(N(a.year), N(a.month) - 1, N(a.day), N(def(a.hour, 0)), N(def(a.minute, 0)), N(def(a.second, 0)))
      const zona = a.timezone ?? fusoBolsa(ex)
      return utc - deslocamentoZona(utc, zona)
    },
  },
  "timeframe.in_seconds": { params: ["timeframe"], f: (a, ex) => tfSegundos(a.timeframe, ex.opts.tfSeg) },
  "timeframe.from_seconds": { params: ["seconds"], f: (a) => tfTexto(N(a.seconds)) },
  "timeframe.change": {
    params: ["timeframe"],
    f: (a, ex) => {
      if (ex.bar === 0) return true
      const seg = tfSegundos(a.timeframe, ex.opts.tfSeg)
      return inicioPeriodo(ex.velas[ex.bar].t, seg) !== inicioPeriodo(ex.velas[ex.bar - 1].t, seg)
    },
  },
  "request.security": {
    params: ["symbol", "timeframe", "expression", "gaps", "lookahead", "ignore_invalid_symbol", "currency", "calc_bars_count"],
    preguicoso: (e, c) => {
      const ex = c.ex
      const arg = (nome: string, i: number) => e.nomeados[nome] ?? e.args[i]
      const exprE = arg("expression", 2)
      if (!exprE) throw new ErroPine("request.security sem expressão", e.linha)
      const tfE = arg("timeframe", 1)
      const tf = tfE ? S(c.avaliar(tfE)) : ""
      const seg = tfSegundos(tf, ex.opts.tfSeg)
      const lookE = arg("lookahead", 4), gapsE = arg("gaps", 3)
      const lookahead = lookE ? c.avaliar(lookE) === "barmerge.lookahead_on" : false
      const gaps = gapsE ? c.avaliar(gapsE) === "barmerge.gaps_on" : false
      // Mesma temporalidade (ou dentro da corrida secundária): avalia-se aqui.
      if (seg === ex.opts.tfSeg || ex.opts._secundaria) {
        const v = c.avaliar(exprE)
        if (ex.opts._secundaria) ex.registarCaptura(c.chave, v)
        return v
      }
      if (seg < ex.opts.tfSeg) return c.avaliar(exprE) // temporalidade menor: sem velas para isso
      const sub = ex.secundaria(tf, seg)
      if (!sub) return NA
      const t = ex.velas[ex.bar].t
      const j = indicePeriodo(sub.velas, t)
      if (j < 0) return NA
      const cap = sub.capturas.get(c.chave)
      if (!cap) return NA
      const ultimaDoPeriodo = ex.bar === ex.velas.length - 1 || inicioPeriodo(ex.velas[ex.bar + 1].t, seg) !== inicioPeriodo(t, seg)
      const k = lookahead || ultimaDoPeriodo ? j : j - 1
      if (gaps) {
        const st = ex.estadoTa(c.chave + ":gap", () => ({ k: -1 }))
        if (st.k === k) return NA
        st.k = k
      }
      return cap.em(k)
    },
    f: () => NA,
  },
  "request.security_lower_tf": { params: ["symbol", "timeframe", "expression"], preguicoso: (e, c) => new PineArray([c.avaliar(e.nomeados.expression ?? e.args[2])]), f: () => NA },
  "request.currency_rate": { params: ["from", "to"], f: () => 1 },
  "request.dividends": { params: ["ticker", "field", "gaps", "lookahead"], f: () => NaN },
  "request.earnings": { params: ["ticker", "field", "gaps", "lookahead"], f: () => NaN },
  "request.splits": { params: ["ticker", "field", "gaps", "lookahead"], f: () => NaN },
  "request.financial": { params: ["symbol", "financial_id", "period"], f: () => NaN },
  "request.quandl": { params: ["ticker", "gaps", "index"], f: () => NaN },
  "request.economic": { params: ["country_code", "field"], f: () => NaN },
  "request.seed": { params: ["source", "symbol", "expression"], f: () => NaN },
  "ticker.new": { params: ["prefix", "ticker", "session", "adjustment"], f: (a) => `${S(a.prefix)}:${S(a.ticker)}` },
  "ticker.modify": { params: ["tickerid", "session", "adjustment"], f: (a) => S(a.tickerid) },
  "ticker.standard": { params: ["symbol"], f: (a, ex) => S(a.symbol, `MTM:${ex.opts.ticker}`) },
  "ticker.heikinashi": { params: ["symbol"], f: (a) => S(a.symbol) },
}

function indicePeriodo(velas: VelaP[], t: number): number {
  let lo = 0, hi = velas.length - 1
  if (hi < 0 || t < velas[0].t) return -1
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (velas[m].t <= t) lo = m; else hi = m - 1 }
  return lo
}

// ── básicos ──
const BASE: Record<string, Builtin> = {
  indicator: declarar("indicator", P_INDICATOR),
  study: declarar("indicator", P_INDICATOR),
  strategy: declarar("strategy", P_STRATEGY),
  library: declarar("library", ["title", "overlay", "dynamic_requests"]),
  na: { params: ["x"], f: (a) => eNa(a.x) },
  nz: { params: ["source", "replacement"], f: (a) => (eNa(a.source) ? def(a.replacement, 0) : a.source) },
  int: { params: ["x"], f: (a) => { const x = N(a.x); return Number.isNaN(x) ? NaN : Math.trunc(x) } },
  float: { params: ["x"], f: (a) => N(a.x) },
  bool: { params: ["x"], f: (a) => verdade(a.x) },
  string: { params: ["x"], f: (a) => (eNa(a.x) ? NA : S(a.x)) },
  color: { params: ["x"], f: (a) => (eCor(a.x) ? a.x : NA) },
  label: { params: ["x"], f: (a) => a.x },
  line: { params: ["x"], f: (a) => a.x },
  box: { params: ["x"], f: (a) => a.x },
  table: { params: ["x"], f: (a) => a.x },
  max_bars_back: { params: ["var", "num"], f: () => NA },
  "runtime.error": { params: ["message"], f: (a) => { throw new Error(S(a.message)) } },
  "log.info": { params: ["message"], variadico: true, f: (a, ex) => { if (!ex.opts._secundaria) ex.out.logs.push(`[${ex.bar}] ${formatar(S(a.message), a.__resto ?? [], ex.mintick)}`); return NA } },
  "log.warning": { params: ["message"], variadico: true, f: (a, ex) => { if (!ex.opts._secundaria) ex.out.logs.push(`[${ex.bar}] ⚠ ${formatar(S(a.message), a.__resto ?? [], ex.mintick)}`); return NA } },
  "log.error": { params: ["message"], variadico: true, f: (a, ex) => { if (!ex.opts._secundaria) ex.out.logs.push(`[${ex.bar}] ✖ ${formatar(S(a.message), a.__resto ?? [], ex.mintick)}`); return NA } },
}

export const BUILTINS: Record<string, Builtin> = { ...BASE, ...MATH, ...STR, ...COR, ...ARRAY, ...MAP, ...INPUT, ...TEMPO, ...TA, ...SAIDA, ...DESENHOS, ...ESTRATEGIA }

/** Variáveis embutidas sem espaço de nomes (close, bar_index, time…), com histórico `n`. */
export function variavelBuiltin(nome: string, ex: Exec, n: number): unknown {
  const i = ex.bar - n
  const v = ex.velas[i]
  switch (nome) {
    case "open": return v ? v.o : NaN
    case "high": return v ? v.h : NaN
    case "low": return v ? v.l : NaN
    case "close": return v ? v.c : NaN
    case "volume": return v ? v.v ?? 0 : NaN
    case "hl2": return v ? (v.h + v.l) / 2 : NaN
    case "hlc3": return v ? (v.h + v.l + v.c) / 3 : NaN
    case "ohlc4": return v ? (v.o + v.h + v.l + v.c) / 4 : NaN
    case "hlcc4": return v ? (v.h + v.l + 2 * v.c) / 4 : NaN
    case "bar_index": return i >= 0 ? i : NaN
    case "last_bar_index": return ex.velas.length - 1
    case "last_bar_time": return ex.velas[ex.velas.length - 1].t * 1000
    case "time": return v ? v.t * 1000 : NaN
    case "time_close": return v ? (v.t + ex.opts.tfSeg) * 1000 : NaN
    case "time_tradingday": return v ? Math.floor(v.t / 86400) * 86400000 : NaN
    case "timenow": return Date.now()
    case "year": return v ? partes(v.t * 1000, fusoBolsa(ex)).y : NaN
    case "month": return v ? partes(v.t * 1000, fusoBolsa(ex)).mo : NaN
    case "dayofmonth": return v ? partes(v.t * 1000, fusoBolsa(ex)).d : NaN
    case "dayofweek": return v ? partes(v.t * 1000, fusoBolsa(ex)).wd : NaN
    case "hour": return v ? partes(v.t * 1000, fusoBolsa(ex)).h : NaN
    case "minute": return v ? partes(v.t * 1000, fusoBolsa(ex)).mi : NaN
    case "second": return v ? partes(v.t * 1000, fusoBolsa(ex)).s : NaN
    case "weekofyear": return v ? (BUILTINS.weekofyear.f({ time: v.t * 1000 }, ex, "", null as unknown as Expr) as number) : NaN
  }
  return undefined
}

const NS_CONSTANTES = new Set(["shape", "location", "size", "extend", "position", "xloc", "yloc", "display", "format", "barmerge", "text", "font", "order", "currency", "scale", "session", "adjustment", "dividends", "splits", "earnings", "settlement_as_close", "backadjustment", "plot", "hline", "label", "line", "alert", "dayofweek", "xloc"])
const DIAS: Record<string, number> = { sunday: 1, monday: 2, tuesday: 3, wednesday: 4, thursday: 5, friday: 6, saturday: 7 }

/** Constantes e variáveis com espaço de nomes (color.red, barstate.islast, syminfo.ticker, ta.tr…). */
export function constante(caminho: string, ex: Exec, n: number): unknown {
  const [ns, nome] = [caminho.slice(0, caminho.indexOf(".")), caminho.slice(caminho.indexOf(".") + 1)]
  const ultimo = ex.velas.length - 1
  switch (ns) {
    case "color": return CORES[nome] ? corHex(CORES[nome]) : undefined
    case "math":
      if (nome === "pi") return Math.PI
      if (nome === "e") return Math.E
      if (nome === "phi") return (1 + Math.sqrt(5)) / 2
      if (nome === "rphi") return 2 / (1 + Math.sqrt(5))
      return undefined
    case "barstate": {
      const aberta = !!ex.opts.ultimaAberta && ex.bar === ultimo
      switch (nome) {
        case "isfirst": return ex.bar === 0
        case "islast": return ex.bar === ultimo
        case "ishistory": return !aberta
        case "isrealtime": return aberta
        case "isnew": return true
        case "isconfirmed": return !aberta
        case "islastconfirmedhistory": return ex.opts.ultimaAberta ? ex.bar === ultimo - 1 : ex.bar === ultimo
      }
      return undefined
    }
    case "syminfo": {
      const t = ex.opts.ticker
      switch (nome) {
        case "ticker": case "root": case "description": return t
        case "tickerid": return `MTM:${t}`
        case "prefix": return "MTM"
        case "mintick": return ex.mintick
        case "pointvalue": return 1
        case "timezone": return fusoBolsa(ex)
        case "session": return "24x7"
        case "currency": return /USD$/.test(t) ? "USD" : /EUR$/.test(t) ? "EUR" : /JPY$/.test(t) ? "JPY" : /GBP$/.test(t) ? "GBP" : "USD"
        case "basecurrency": return t.length >= 6 ? t.slice(0, 3) : t
        case "type": return /USDT$|BTC|ETH|SOL/.test(t) ? "crypto" : /^(XAU|XAG|USOIL|UKOIL|WTI)/.test(t) ? "commodity" : /^(US30|NAS100|US500|GER40|UK100|JPN225|SPX|NDX|DJI)/.test(t) ? "index" : "forex"
        case "volumetype": return "base"
        case "minmove": return 1
        case "pricescale": return Math.round(1 / ex.mintick)
      }
      return undefined
    }
    case "timeframe": {
      const s = ex.opts.tfSeg
      switch (nome) {
        case "period": case "main_period": return tfTexto(s)
        case "multiplier": return s % 2592000 === 0 ? s / 2592000 : s % 604800 === 0 ? s / 604800 : s % 86400 === 0 ? s / 86400 : s % 60 === 0 ? s / 60 : s
        case "isintraday": return s < 86400
        case "isdaily": return s >= 86400 && s < 604800
        case "isweekly": return s >= 604800 && s < 2592000
        case "ismonthly": return s >= 2592000
        case "isdwm": return s >= 86400
        case "isminutes": return s >= 60 && s < 86400 && s % 60 === 0
        case "isseconds": return s < 60
        case "isticks": return false
      }
      return undefined
    }
    case "chart":
      switch (nome) {
        case "bg_color": return corHex("#131722")
        case "fg_color": return corHex("#D1D4DC")
        case "is_standard": return true
        case "is_heikinashi": case "is_renko": case "is_linebreak": case "is_kagi": case "is_pnf": case "is_range": return false
        case "left_visible_bar_time": return ex.velas[0].t * 1000
        case "right_visible_bar_time": return ex.velas[ultimo].t * 1000
      }
      return undefined
    case "ta": return variavelTa(caminho, ex, n)
    case "strategy": {
      const v = variavelEstrategia(caminho, ex)
      if (v !== undefined) return v
      if (/^(fixed|cash|percent_of_equity|direct|oca\.|commission\.|direction\.)/.test(nome) || ["long", "short"].includes(nome)) return caminho
      return undefined
    }
    case "dayofweek": return DIAS[nome]
  }
  if (NS_CONSTANTES.has(ns)) return caminho
  if (caminho.startsWith("chart.point")) return undefined
  return undefined
}

/** Fecho da corrida: marcadores nas mensagens e desenhos apagados fora do resultado. */
export function finalizar(ex: Exec) {
  if (ex.opts._secundaria) return
  substituirMarcadores(ex)
  finalizarDesenhos(ex)
}
