"use client"

import { useEffect, useRef, useState } from "react"
import { type Tf, TIMEFRAMES, TVC } from "./grafico-tipos"
import { EVENTO_ATALHO, type PedidoAtalho } from "@/lib/mtmcharts/atalhos"

/**
 * MUDAR A TEMPORALIDADE PELO TECLADO (16/12, pedido do Ricardo), como no TradingView: com o gráfico
 * à vista, escrever um número abre a caixa «Temporalidade»; Enter aplica, Esc cancela.
 *   5 → 5m · «,» abre a caixa vazia
 *   · 30s → 30 s · 1h / 4H → horas · D / 1d → diário · W → semanal · 1M (maiúsculo) → mensal
 * Só entram as temporalidades que o gráfico tem; outra dá aviso em vez de mudar.
 */
export function tfDoTexto(texto: string): Tf | null {
  const m = texto.trim().match(/^(\d+)?\s*([sSmMhHdDwW]?)$/)
  if (!m || (!m[1] && !m[2])) return null
  const n = m[1] ? Number(m[1]) : 1
  if (!(n > 0)) return null
  const u = m[2]
  const seg = u === "s" || u === "S" ? n
    : u === "" || u === "m" ? n * 60
    : u === "h" || u === "H" ? n * 3600
    : u === "d" || u === "D" ? n * 86400
    : u === "w" || u === "W" ? n * 604800
    : u === "M" ? (n === 1 ? 2592000 : -1) : -1
  if (seg < 60) return null // sem segundos (19/12, Ricardo)
  return TIMEFRAMES.find((t) => t.seg === seg)?.chave ?? null
}

export default function TfTeclado({ setTf }: { setTf: (t: Tf) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  const caixa = useRef<HTMLInputElement>(null)
  const setTfRef = useRef(setTf)
  setTfRef.current = setTf
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (texto != null || e.ctrlKey || e.metaKey || e.altKey || !/^[0-9]$/.test(e.key)) return
      const alvo = e.target as HTMLElement | null
      if (alvo?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog']")) return
      if (document.querySelector("[role='dialog'][aria-modal='true']")) return
      e.preventDefault()
      setTexto(e.key)
    }
    // «,» (como no TradingView) abre a caixa vazia: vem do mapa de atalhos do MTM Charts.
    const atalho = (e: Event) => { if ((e as CustomEvent<PedidoAtalho>).detail?.acao === "temporalidade" && texto == null) setTexto("") }
    window.addEventListener("keydown", tecla)
    window.addEventListener(EVENTO_ATALHO, atalho)
    return () => { window.removeEventListener("keydown", tecla); window.removeEventListener(EVENTO_ATALHO, atalho) }
  }, [texto])
  useEffect(() => { if (texto != null) caixa.current?.focus() }, [texto != null]) // eslint-disable-line react-hooks/exhaustive-deps
  if (texto == null) return null
  const tf = tfDoTexto(texto)
  const rotulo = tf ? TIMEFRAMES.find((t) => t.chave === tf)?.rotulo : null
  return (
    <div className="pointer-events-auto absolute left-1/2 top-1/3 z-[60] w-60 -translate-x-1/2 rounded-md border p-3 shadow-2xl" style={{ background: TVC.fundo, borderColor: TVC.borda, color: TVC.texto }}>
      <p className="mb-1.5 text-[11px]" style={{ color: TVC.textoFraco }}>Temporalidade</p>
      <input ref={caixa} value={texto} aria-label="Temporalidade"
        onChange={(e) => setTexto(e.target.value.slice(0, 6))}
        onBlur={() => setTexto(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); setTexto(null) }
          if (e.key === "Enter") { e.preventDefault(); if (tf) { setTfRef.current(tf); setTexto(null) } }
        }}
        className="w-full rounded border bg-transparent px-2 py-1.5 font-mono text-[15px] outline-none focus:border-[#D2A63C]" style={{ borderColor: TVC.borda }} />
      <p className="mt-1.5 text-[11px]" style={{ color: tf || texto.trim() === "" ? TVC.textoFraco : "#F23645" }}>
        {tf ? `Enter para mudar para ${rotulo}` : texto.trim() === "" ? "Escreve a temporalidade (ex.: 5, 1h, D)" : "Temporalidade não disponível"}
      </p>
    </div>
  )
}
