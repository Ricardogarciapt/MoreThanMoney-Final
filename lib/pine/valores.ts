/** MOTOR PINE MTM — os valores em tempo de execução (na, cores, arrays, mapas, objetos, desenhos). */

/** `na` genérico (para números usa-se NaN; `na(x)` aceita os dois). */
export const NA = null

export interface Cor { cor: true; r: number; g: number; b: number; t: number }

export const eNa = (v: unknown): boolean =>
  v === null || v === undefined || (typeof v === "number" && Number.isNaN(v))

export function cor(r: number, g: number, b: number, t = 0): Cor {
  return { cor: true, r: Math.round(r), g: Math.round(g), b: Math.round(b), t: Math.max(0, Math.min(100, t)) }
}
export const eCor = (v: unknown): v is Cor => typeof v === "object" && v !== null && (v as Cor).cor === true

export function corHex(h: string): Cor {
  const s = h.replace("#", "")
  const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16)
  const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1
  return cor(r, g, b, (1 - a) * 100)
}

/** CSS rgba de uma cor Pine (t = transparência 0–100). */
export function corCss(c: unknown): string | null {
  if (!eCor(c)) return null
  return `rgba(${c.r},${c.g},${c.b},${Math.round((1 - c.t / 100) * 1000) / 1000})`
}

export const CORES: Record<string, string> = {
  aqua: "#00BCD4", black: "#363A45", blue: "#2196F3", fuchsia: "#E040FB", gray: "#787B86", green: "#4CAF50",
  lime: "#00E676", maroon: "#880E4F", navy: "#311B92", olive: "#808000", orange: "#FF9800", purple: "#9C27B0",
  red: "#F23645", silver: "#B2B5BE", teal: "#089981", white: "#FFFFFF", yellow: "#FDD835",
}

export class PineArray { constructor(public itens: unknown[] = [], public tipo = "float") {} }
export class PineMap { constructor(public m = new Map<unknown, unknown>()) {} }
export class PineMatriz { constructor(public linhas: unknown[][] = []) {} }
export class PineObj { constructor(public tipo: string, public campos: Record<string, unknown>) {} }
export interface PineEnum { enumv: true; tipo: string; nome: string; titulo: string }

export interface Ponto { x: number; xloc: string; y: number }

export class Etiqueta {
  apagada = false
  constructor(public p: Record<string, unknown>, public criadaEm: number) {}
}
export class Linha {
  apagada = false
  constructor(public p: Record<string, unknown>, public criadaEm: number) {}
}
export class Caixa {
  apagada = false
  constructor(public p: Record<string, unknown>, public criadaEm: number) {}
}
export class Tabela {
  apagada = false
  celulas = new Map<string, Record<string, unknown>>()
  constructor(public p: Record<string, unknown>) {}
}
export class Preenchimento {
  apagada = false
  constructor(public p: Record<string, unknown>) {}
}

/** Número Pine: bool → 1/0, na → NaN. */
export function num(v: unknown): number {
  if (typeof v === "number") return v
  if (typeof v === "boolean") return v ? 1 : 0
  if (v === null || v === undefined) return NaN
  if (typeof v === "string") { const n = Number(v); return Number.isFinite(n) ? n : NaN }
  return NaN
}

/** Verdade Pine: na e 0 são falsos. */
export function verdade(v: unknown): boolean {
  if (typeof v === "boolean") return v
  if (typeof v === "number") return !Number.isNaN(v) && v !== 0
  return v !== null && v !== undefined
}

export function texto(v: unknown, formato?: unknown, mintick = 0.01): string {
  if (v === null || v === undefined) return "NaN"
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "NaN"
    if (typeof formato === "string") {
      if (formato === "format.mintick") {
        const casas = Math.max(0, Math.round(-Math.log10(mintick)))
        return (Math.round(v / mintick) * mintick).toFixed(casas)
      }
      if (formato === "format.percent") return `${(v).toFixed(2)}%`
      if (formato === "format.volume") return Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(2)}K` : String(v)
      if (formato.startsWith("format.")) return String(v)
      // máscara "#.##", "0.00", "#,###.0"
      const m = formato.match(/\.([0#]+)/)
      const casas = m ? m[1].length : 0
      const obrig = m ? (m[1].match(/0/g) ?? []).length : 0
      let s = v.toFixed(casas)
      if (casas > obrig && s.includes(".")) {
        s = s.replace(/0+$/, "")
        const partes = s.split(".")
        if (partes[1].length < obrig) s = partes[0] + "." + partes[1].padEnd(obrig, "0")
        if (s.endsWith(".")) s = s.slice(0, -1)
      }
      return s
    }
    if (Number.isInteger(v)) return String(v)
    // O TradingView mostra até ~8 casas sem zeros à direita.
    return String(Number(v.toFixed(8)))
  }
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "string") return v
  if (v instanceof PineArray) return "[" + v.itens.map((x) => texto(x)).join(", ") + "]"
  if (eCor(v)) return corCss(v) ?? ""
  if (typeof v === "object" && (v as PineEnum).enumv) return (v as PineEnum).titulo
  return String(v)
}
