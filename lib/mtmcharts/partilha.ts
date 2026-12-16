/**
 * PARTILHA do MTM Charts (16/12, pedido do Ricardo): captura do gráfico + desenhos (a análise e o
 * trade desenhado) num link curto /g/<slug>, que abre o gráfico com os mesmos parâmetros. Pode ir
 * para os chats da comunidade ou para o feed social — NUNCA para os chats de sinais.
 *
 * Guardado no Storage público (chat-images/mtmcharts/<slug>.json + .png): sem tabela nova.
 */
import type { Desenho } from "@/lib/webtrader/desenhos"
import { SIGNAL_PUBLISH_CHANNELS } from "@/lib/chat-channel-permissions"

export const BUCKET_PARTILHAS = "chat-images"
export const PASTA_PARTILHAS = "mtmcharts"
/** Os dados (JSON) ficam num bucket PRIVADO sem filtro de tipo: o chat-images só aceita imagens e
 *  recusava o .json (16/12: link, nova aba e comunidade falhavam por isso). */
export const BUCKET_DADOS_PARTILHAS = "estudio"
export const PASTA_DADOS_PARTILHAS = "mtmcharts-partilhas"

export interface Partilha {
  slug: string
  user_id: string
  autor: string | null
  simbolo: string
  tf: string | null
  titulo: string | null
  texto: string | null
  imagem_url: string | null
  desenhos: Desenho[]
  /** Os parâmetros do trade (detetados do desenho Long/Short ou do último sinal MTM, editáveis). */
  trade?: TradePartilha | null
  criado_em: string
}

export interface TradePartilha {
  direcao: "buy" | "sell"
  entrada: number
  sl: number | null
  tps: number[]
  /** De onde veio: «desenho», «sinal <estratégia>» ou «manual». */
  origem: string
}

/** Valida o que chega do navegador (números finitos, no máximo 5 TPs). */
export function lerTrade(x: unknown): TradePartilha | null {
  if (!x || typeof x !== "object") return null
  const o = x as Record<string, unknown>
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null }
  const entrada = num(o.entrada)
  if (!entrada || (o.direcao !== "buy" && o.direcao !== "sell")) return null
  const tps = (Array.isArray(o.tps) ? o.tps : []).map(num).filter((n): n is number => n != null).slice(0, 5)
  return { direcao: o.direcao, entrada, sl: num(o.sl), tps, origem: String(o.origem ?? "manual").slice(0, 40) }
}

/** O trade do último desenho Long/Short. */
export function tradeDosDesenhos(desenhos: Desenho[]): TradePartilha | null {
  const t = [...desenhos].reverse().find((d) => d.tipo === "longa" || d.tipo === "curta") as
    | { tipo: "longa" | "curta"; a: { p: number }; b: { p: number }; c: { p: number } } | undefined
  if (!t) return null
  return { direcao: t.tipo === "longa" ? "buy" : "sell", entrada: t.a.p, sl: t.b.p, tps: [t.c.p], origem: "desenho" }
}

export function resumoTrade(t: TradePartilha): string {
  const risco = t.sl != null ? Math.abs(t.entrada - t.sl) : 0
  const tps = t.tps.map((tp, i) => `TP${t.tps.length > 1 ? i + 1 : ""} ${n(tp)}${risco > 0 ? ` (${(Math.abs(tp - t.entrada) / risco).toFixed(1)}R)` : ""}`)
  return [`${t.direcao === "buy" ? "🟢 Long" : "🔴 Short"} · Entrada ${n(t.entrada)}`, t.sl != null ? `SL ${n(t.sl)}` : null, ...tps].filter(Boolean).join(" · ")
}

const ALFABETO = "abcdefghijkmnpqrstuvwxyz23456789"
export function novoSlug(n = 7): string {
  const b = new Uint8Array(n)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join("")
}
export const slugValido = (s: string) => /^[a-z0-9]{5,12}$/.test(s)

/** Canais de sinais (e os que só o sistema alimenta): a partilha nunca vai para lá. */
const SINAIS_FIXOS = new Set<string>([
  ...SIGNAL_PUBLISH_CHANNELS, "trade-ideas-setup", "ideias-e-sinais", "sinais-goldkiller", "sinais-scanner-mtm",
  "sinais-premium-ii", "aurum-flow", "cripto-perps", "mtm-alerts", "alertas-mtm",
])
export function eCanalDeSinais(slug: string, cfg?: { nivel_escrita?: string | null; escrita?: string | null } | null): boolean {
  const s = slug.toLowerCase()
  if (SINAIS_FIXOS.has(s)) return true
  if (/sinai|signal|ideas|ideias|alert|perps|scanner/.test(s)) return true
  const esc = String(cfg?.nivel_escrita ?? cfg?.escrita ?? "")
  return esc === "ninguem"
}

const n = (x: number) => Number(x.toPrecision(8)).toString()

/** O trade desenhado (posição longa/curta) em texto: entrada, stop, alvo e R:R. */
export function resumoDoTrade(desenhos: Desenho[], trade?: TradePartilha | null): string | null {
  if (trade) return resumoTrade(trade)
  const t = [...desenhos].reverse().find((d) => d.tipo === "longa" || d.tipo === "curta") as
    | { tipo: "longa" | "curta"; a: { p: number }; b: { p: number }; c: { p: number } } | undefined
  if (!t) return null
  const risco = Math.abs(t.a.p - t.b.p), ganho = Math.abs(t.c.p - t.a.p)
  const rr = risco > 0 ? (ganho / risco).toFixed(2) : "—"
  return `${t.tipo === "longa" ? "🟢 Long" : "🔴 Short"} · Entrada ${n(t.a.p)} · SL ${n(t.b.p)} · TP ${n(t.c.p)} · R:R ${rr}`
}

export function textoDaPartilha(p: { simbolo: string; tf: string | null; texto?: string | null; desenhos: Desenho[]; trade?: TradePartilha | null }, link: string): string {
  const linhas = [`📊 ${p.simbolo}${p.tf ? ` · ${p.tf}` : ""} — análise no MTM Charts`]
  const trade = resumoDoTrade(p.desenhos, p.trade)
  if (trade) linhas.push(trade)
  if (p.texto?.trim()) linhas.push("", p.texto.trim())
  linhas.push("", `Abre no gráfico: ${link}`, "Conteúdo educativo, não é consultoria financeira.")
  return linhas.join("\n")
}
