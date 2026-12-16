"use client"

/**
 * A LEGENDA O/H/L/C do modo PRO — a linha do canto do TradingView: abertura, máximo, mínimo, fecho e
 * a variação da vela debaixo da mira (sem mira, a última). Não apanha toques.
 */

export interface Ohlc { o: number; h: number; l: number; c: number; anterior: number | null }

export default function LegendaOhlc({ v, digitos, symbol, tf, topo = 6, variacao = true }: { v: Ohlc | null; digitos: number; symbol: string; tf: string; topo?: number; variacao?: boolean }) {
  if (!v) return null
  const f = (x: number) => x.toFixed(digitos)
  const base = v.anterior ?? v.o
  const dif = v.c - base
  const pct = base ? (dif / base) * 100 : 0
  const cor = dif >= 0 ? "#089981" : "#F23645"
  return (
    <div data-topo-grafico className="pointer-events-none absolute left-12 right-16 z-[6] flex flex-nowrap items-baseline gap-x-2 overflow-hidden whitespace-nowrap font-mono text-[10.5px]" style={{ top: topo, color: "var(--mc-medio, #B2B5BE)" }}>
      <span className="font-sans font-semibold text-[var(--mc-forte,#fff)]">{symbol} · {tf}</span>
      <span>O<b style={{ color: cor }} className="ml-0.5 font-normal">{f(v.o)}</b></span>
      <span>H<b style={{ color: cor }} className="ml-0.5 font-normal">{f(v.h)}</b></span>
      <span>L<b style={{ color: cor }} className="ml-0.5 font-normal">{f(v.l)}</b></span>
      <span>C<b style={{ color: cor }} className="ml-0.5 font-normal">{f(v.c)}</b></span>
      {variacao && <span style={{ color: cor }}>{dif >= 0 ? "+" : ""}{f(dif)} ({dif >= 0 ? "+" : ""}{pct.toFixed(2)}%)</span>}
    </div>
  )
}
