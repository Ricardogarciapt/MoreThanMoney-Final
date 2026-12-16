"use client"

/**
 * «Janela de dados» do TradingView: o que está debaixo da mira — data, OHLC, variação e o valor de
 * cada linha desenhada (indicadores, comparações, Pine). Sem mira, mostra a última vela.
 */
import { useEffect, useState } from "react"

type Linha = { nome: string; cor: string; valor: string }
type Estado = { quando: string; ohlc: { o: number; h: number; l: number; c: number } | null; linhas: Linha[] }

const fmt = (n: number, d: number) => (Number.isFinite(n) ? n.toFixed(d) : "—")

export default function JanelaDados({ obterGrafico, versao, digitos }: { obterGrafico: () => { chart: any; serie: any } | null; versao: number; digitos: number }) {
  const [e, setE] = useState<Estado | null>(null)
  useEffect(() => {
    const g = obterGrafico()
    if (!g?.chart || !g.serie) return
    const { chart, serie } = g
    const ler = (time: number | null, dados: Map<any, any> | null) => {
      let ohlc: Estado["ohlc"] = null
      const principal = dados?.get(serie) ?? (() => { const d = serie.data?.(); return d?.[d.length - 1] })()
      if (principal && "open" in principal) ohlc = { o: principal.open, h: principal.high, l: principal.low, c: principal.close }
      else if (principal && "value" in principal) ohlc = { o: principal.value, h: principal.value, l: principal.value, c: principal.value }
      const t = time ?? principal?.time ?? null
      const linhas: Linha[] = []
      if (dados) {
        for (const [s, d] of dados) {
          if (s === serie || d == null) continue
          const v = "value" in d ? d.value : "close" in d ? d.close : null
          if (v == null) continue
          let op: any = {}
          try { op = s.options() } catch { /* ok */ }
          linhas.push({ nome: op.title || "", cor: op.color || op.lineColor || "#888", valor: fmt(v, Math.abs(v) >= 1000 ? 2 : Math.max(2, digitos)) })
        }
      }
      setE({ quando: typeof t === "number" ? new Date(t * 1000).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) : "", ohlc, linhas })
    }
    const aoMover = (p: any) => ler(p?.time ?? null, p?.seriesData ?? null)
    ler(null, null)
    chart.subscribeCrosshairMove(aoMover)
    return () => { try { chart.unsubscribeCrosshairMove(aoMover) } catch { /* gráfico removido */ } }
  }, [versao, digitos]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!e) return <p className="text-xs text-[var(--mc-fraco)]">Passa o cursor pelo gráfico.</p>
  const v = e.ohlc
  const var_ = v ? v.c - v.o : 0
  const L = ({ k, val, cor }: { k: string; val: string; cor?: string }) => (
    <div className="flex justify-between py-0.5 text-xs"><span className="text-[var(--mc-fraco)]">{k}</span><span className="tabular-nums" style={cor ? { color: cor } : undefined} translate="no">{val}</span></div>
  )
  return (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Janela de dados</div>
      <L k="Data" val={e.quando || "—"} />
      {v && (<>
        <L k="Abertura" val={fmt(v.o, digitos)} />
        <L k="Máximo" val={fmt(v.h, digitos)} />
        <L k="Mínimo" val={fmt(v.l, digitos)} />
        <L k="Fecho" val={fmt(v.c, digitos)} />
        <L k="Variação" val={`${var_ >= 0 ? "+" : ""}${fmt(var_, digitos)} (${v.o ? ((var_ / v.o) * 100).toFixed(2) : "0.00"}%)`} cor={var_ >= 0 ? "#22AB94" : "#F7525F"} />
      </>)}
      {e.linhas.length > 0 && (
        <div className="border-t border-[var(--mc-borda)] pt-2">
          {e.linhas.map((l, i) => (
            <div key={i} className="flex items-center justify-between py-0.5 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 truncate text-[var(--mc-fraco)]"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.cor }} />{l.nome || "Série"}</span>
              <span className="tabular-nums" translate="no">{l.valor}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
