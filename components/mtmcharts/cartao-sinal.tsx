"use client"

import { useState } from "react"
import { Check, Copy, MousePointerClick, TrendingDown, TrendingUp } from "lucide-react"

/**
 * O CARTÃO DE UM SINAL no MTM Charts (16/12, pedido do Ricardo): direção bem à vista, entrada, SL e
 * TPs arredondados aos dígitos do ativo, risco:retorno, e duas acções —
 *   · Tap to Trade: abre o «Negociar» com o ticket já preenchido (lado, SL, TP) na conta escolhida;
 *   · Copiar: copia a trade (tudo, ou cada campo) para colar na corretora.
 * Clicar no cartão abre o ativo no gráfico.
 */
export interface SinalCartaoDados {
  simbolo: string
  direcao: "buy" | "sell" | null
  entrada: number | null
  sl: number | null
  tps: number[]
  estrategia: string
  cor?: string
  tf?: string | null
  em?: number | string | null
  estado?: string | null
}

/** Dígitos do ativo: a ficha quando a há, senão pela grandeza do preço (ouro/índices 2, JPY 3, forex 5). */
export function digitosDe(simbolo: string, preco: number | null | undefined, digits?: number) {
  if (digits != null) return digits
  if (/JPY/i.test(simbolo)) return 3
  const p = Math.abs(preco ?? 0)
  return p >= 1000 ? 2 : p >= 50 ? 2 : p >= 5 ? 3 : 5
}

const quando = (em: number | string | null | undefined) => {
  if (em == null) return ""
  const d = typeof em === "number" ? new Date(em < 1e12 ? em * 1000 : em) : new Date(em)
  const min = Math.round((Date.now() - d.getTime()) / 60_000)
  if (min < 1) return "agora"
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  return d.toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

export default function CartaoSinal({ s, digits, onAbrir, onTapToTrade }: {
  s: SinalCartaoDados
  digits?: number
  onAbrir?: () => void
  onTapToTrade?: () => void
}) {
  const [copiado, setCopiado] = useState<string | null>(null)
  const dg = digitosDe(s.simbolo, s.entrada ?? s.sl ?? s.tps[0], digits)
  const f = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(dg))
  const compra = s.direcao === "buy"
  const cor = s.direcao == null ? "var(--mc-fraco)" : compra ? "#089981" : "#F23645"
  const risco = s.entrada != null && s.sl != null ? Math.abs(s.entrada - s.sl) : null
  const rr = risco && s.tps[0] != null && s.entrada != null ? Math.abs(s.tps[0] - s.entrada) / risco : null

  const copiar = async (rotulo: string, texto: string) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(rotulo); setTimeout(() => setCopiado(null), 1500) } catch { /* sem permissão */ }
  }
  const tudo = [
    `${s.simbolo} ${compra ? "COMPRA" : s.direcao === "sell" ? "VENDA" : ""}`.trim(),
    s.entrada != null ? `Entrada ${f(s.entrada)}` : null,
    s.sl != null ? `SL ${f(s.sl)}` : null,
    ...s.tps.map((t, i) => `TP${i + 1} ${f(t)}`),
    `(${s.estrategia} · conteúdo educativo, não é recomendação)`,
  ].filter(Boolean).join("\n")

  const Campo = ({ r, v }: { r: string; v: number | null | undefined }) => (
    <button type="button" onClick={(e) => { e.stopPropagation(); if (v != null) void copiar(r, f(v)) }} title={`Copiar ${r}`}
      className="flex min-w-0 flex-col rounded-md bg-[var(--mc-fundo2)] px-1.5 py-1 text-left hover:ring-1 hover:ring-[#D2A63C]/50">
      <span className="text-[9px] uppercase tracking-wide text-[var(--mc-fraco)]">{copiado === r ? "copiado" : r}</span>
      <span className="truncate text-[11.5px] font-semibold tabular-nums text-[var(--mc-forte)]" translate="no">{f(v)}</span>
    </button>
  )

  return (
    <div role="button" tabIndex={0} onClick={onAbrir} onKeyDown={(e) => { if (e.key === "Enter") onAbrir?.() }}
      className="group cursor-pointer overflow-hidden rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-subtil)] transition hover:border-[#D2A63C]/50">
      <div className="flex items-stretch">
        <span className="w-1 shrink-0" style={{ background: s.cor ?? cor }} />
        <div className="min-w-0 flex-1 p-2.5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${cor} 15%, transparent)`, color: cor }}>
              {compra ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[var(--mc-forte)]" translate="no">{s.simbolo}</span>
                <span className="rounded px-1.5 py-px text-[10px] font-bold" style={{ background: cor, color: "#fff" }}>{compra ? "COMPRA" : s.direcao === "sell" ? "VENDA" : "—"}</span>
                {s.tf && <span className="text-[10px] text-[var(--mc-fraco)]">{s.tf}</span>}
              </div>
              <div className="flex items-center gap-1 truncate text-[10.5px] text-[var(--mc-fraco)]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.cor ?? "#D2A63C" }} />
                <span className="truncate">{s.estrategia}</span>
                {s.estado && <span className="truncate">· {s.estado}</span>}
                <span className="ml-auto shrink-0">{quando(s.em)}</span>
              </div>
            </div>
          </div>
          {(s.entrada != null || s.sl != null || s.tps.length > 0) && (
            <div className="mt-2 grid grid-cols-3 gap-1">
              <Campo r="Entrada" v={s.entrada} />
              <Campo r="SL" v={s.sl} />
              <Campo r="TP1" v={s.tps[0]} />
              {s.tps.slice(1, 4).map((t, i) => <Campo key={i} r={`TP${i + 2}`} v={t} />)}
            </div>
          )}
          <div className="mt-2 flex items-center gap-1.5">
            {rr != null && <span className="text-[10.5px] text-[var(--mc-fraco)]">R:R <b className="text-[var(--mc-texto)]">1:{rr.toFixed(1)}</b></span>}
            <button type="button" onClick={(e) => { e.stopPropagation(); void copiar("tudo", tudo) }}
              className="ml-auto flex items-center gap-1 rounded-md border border-[var(--mc-borda)] px-2 py-1 text-[10.5px] text-[var(--mc-texto)] hover:text-[var(--mc-forte)]">
              {copiado === "tudo" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />} Copiar
            </button>
            {onTapToTrade && s.direcao && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onTapToTrade() }}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold text-black" style={{ background: "#D2A63C" }}>
                <MousePointerClick className="h-3 w-3" /> Tap to Trade
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
