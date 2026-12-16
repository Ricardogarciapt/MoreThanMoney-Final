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
  criado_em: string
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
export function resumoDoTrade(desenhos: Desenho[]): string | null {
  const t = [...desenhos].reverse().find((d) => d.tipo === "longa" || d.tipo === "curta") as
    | { tipo: "longa" | "curta"; a: { p: number }; b: { p: number }; c: { p: number } } | undefined
  if (!t) return null
  const risco = Math.abs(t.a.p - t.b.p), ganho = Math.abs(t.c.p - t.a.p)
  const rr = risco > 0 ? (ganho / risco).toFixed(2) : "—"
  return `${t.tipo === "longa" ? "🟢 Long" : "🔴 Short"} · Entrada ${n(t.a.p)} · SL ${n(t.b.p)} · TP ${n(t.c.p)} · R:R ${rr}`
}

export function textoDaPartilha(p: { simbolo: string; tf: string | null; texto?: string | null; desenhos: Desenho[] }, link: string): string {
  const linhas = [`📊 ${p.simbolo}${p.tf ? ` · ${p.tf}` : ""} — análise no MTM Charts`]
  const trade = resumoDoTrade(p.desenhos)
  if (trade) linhas.push(trade)
  if (p.texto?.trim()) linhas.push("", p.texto.trim())
  linhas.push("", `Abre no gráfico: ${link}`, "Conteúdo educativo, não é consultoria financeira.")
  return linhas.join("\n")
}
