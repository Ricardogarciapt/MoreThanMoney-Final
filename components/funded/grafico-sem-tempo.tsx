"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  caixaAuto, kagi, lineBreak, pontoFigura, renko, temposSinteticos, TIPOS_SEM_TEMPO,
  type ColunaPnF, type TipoSemTempo, type VelaST,
} from "@/lib/webtrader/sem-tempo"
import { paletaTema, TV, TVC, type TemaGrafico } from "./grafico-tipos"

/**
 * Renko, Kagi, Line Break e Ponto e Figura (MTM Charts). Não seguem o tempo, por isso têm um gráfico
 * próprio por cima do das velas: cada tijolo/coluna fica num passo do eixo e o eixo mostra a hora
 * REAL em que se formou. Os desenhos, as posições e os estudos continuam no gráfico das velas.
 */

type Defs = { caixa: number | null; reversao: number; linhas: number }
const CHAVE = "mtmcharts_semtempo"
const lerDefs = (): Record<string, Defs> => { try { return JSON.parse(localStorage.getItem(CHAVE) || "{}") } catch { return {} } }

/** X e O do Ponto e Figura, desenhados caixa a caixa. */
class PrimitivaPnF {
  colunas: Array<ColunaPnF & { t: number }> = []
  caixa = 1
  private chart: any; private serie: any = null; private pedir: (() => void) | null = null
  constructor(chart: any) { this.chart = chart }
  attached(p: { series: any; requestUpdate: () => void }) { this.serie = p.series; this.pedir = p.requestUpdate }
  detached() { this.serie = null; this.pedir = null }
  definir(colunas: Array<ColunaPnF & { t: number }>, caixa: number) { this.colunas = colunas; this.caixa = caixa; this.pedir?.() }
  paneViews() {
    return [{
      zOrder: () => "top",
      renderer: () => ({
        draw: (alvo: any) => alvo.useMediaCoordinateSpace(({ context: ctx }: { context: CanvasRenderingContext2D }) => {
          const ts = this.chart.timeScale(), s = this.serie
          if (!s) return
          const espaco = Math.max(4, Math.min(28, ts.options().barSpacing ?? 8))
          for (const c of this.colunas) {
            const x = ts.timeToCoordinate(c.t)
            if (x == null) continue
            const n = Math.round((c.topo - c.fundo) / this.caixa)
            ctx.strokeStyle = c.x ? TV.sobe : TV.desce
            ctx.lineWidth = 1.5
            for (let k = 0; k <= n; k++) {
              const p = c.fundo + k * this.caixa
              const y1 = s.priceToCoordinate(p + this.caixa / 2), y0 = s.priceToCoordinate(p - this.caixa / 2)
              if (y1 == null || y0 == null) continue
              const h = Math.abs(y0 - y1) * 0.8, w = espaco * 0.8, cy = (y0 + y1) / 2
              const r = Math.min(h, w) / 2
              ctx.beginPath()
              if (c.x) { ctx.moveTo(x - r, cy - r); ctx.lineTo(x + r, cy + r); ctx.moveTo(x + r, cy - r); ctx.lineTo(x - r, cy + r) }
              else ctx.ellipse(x, cy, r, r, 0, 0, Math.PI * 2)
              ctx.stroke()
            }
          }
        }),
      }),
    }]
  }
}

export function GraficoSemTempo({ tipo, velas, digits, passo, tema, versao }: {
  tipo: TipoSemTempo; velas: VelaST[]; digits: number; passo: number; tema?: TemaGrafico; versao: number
}) {
  const caixaRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<any>(null)
  const serieRef = useRef<any>(null)
  const pnfRef = useRef<PrimitivaPnF | null>(null)
  const realRef = useRef<Map<number, number>>(new Map())
  const [lw, setLw] = useState<typeof import("lightweight-charts") | null>(null)
  const [defs, setDefs] = useState<Defs>({ caixa: null, reversao: tipo === "pnf" ? 3 : 0, linhas: 3 })
  useEffect(() => {
    const d = lerDefs()[tipo]
    setDefs({ caixa: d?.caixa ?? null, reversao: d?.reversao ?? (tipo === "pnf" ? 3 : 0), linhas: d?.linhas ?? 3 })
  }, [tipo])
  const gravar = (d: Defs) => {
    setDefs(d)
    try { const t = lerDefs(); t[tipo] = d; localStorage.setItem(CHAVE, JSON.stringify(t)) } catch { /* ok */ }
  }

  // A caixa «auto» (ATR 14 arredondado) só muda quando muda o histórico, não a cada tick.
  const auto = useMemo(() => caixaAuto(velas.slice(-300)), [versao, velas.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  const caixa = defs.caixa && defs.caixa > 0 ? defs.caixa : auto
  const fmt = (p: number) => p.toFixed(digits)

  useEffect(() => {
    let vivo = true
    import("lightweight-charts").then((LW) => {
      if (!vivo || !caixaRef.current) return
      const P = paletaTema(tema)
      const chart = LW.createChart(caixaRef.current, {
        autoSize: true,
        layout: { background: { type: LW.ColorType.Solid, color: P.fundo }, textColor: P.textoFraco, fontSize: 11, attributionLogo: true },
        grid: { vertLines: { color: tema === "claro" ? "#F0F3FA" : "rgba(42,46,57,0.6)" }, horzLines: { color: tema === "claro" ? "#F0F3FA" : "rgba(42,46,57,0.6)" } },
        rightPriceScale: { borderColor: P.borda, scaleMargins: { top: 0.1, bottom: 0.08 } },
        timeScale: {
          borderColor: P.borda, timeVisible: true, rightOffset: 4, barSpacing: 10,
          tickMarkFormatter: (t: number) => {
            const r = realRef.current.get(t)
            if (r == null) return ""
            const d = new Date(r * 1000)
            return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
          },
        },
        crosshair: { mode: LW.CrosshairMode.Normal },
        localization: {
          priceFormatter: (p: number) => p.toFixed(digits),
          timeFormatter: (t: number) => { const r = realRef.current.get(t); return r == null ? "" : new Date(r * 1000).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) },
        },
      })
      chartRef.current = chart
      setLw(LW)
    })
    return () => { vivo = false; try { chartRef.current?.remove() } catch { /* ok */ } chartRef.current = null; serieRef.current = null; pnfRef.current = null; setLw(null) }
  }, [tema, digits])

  // A série muda com o tipo; os dados com as velas (histórico e ticks).
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !lw) return
    if (serieRef.current) { try { chart.removeSeries(serieRef.current) } catch { /* ok */ } serieRef.current = null; pnfRef.current = null }
    const fp = { priceFormat: { type: "price" as const, precision: digits, minMove: Math.pow(10, -digits) } }
    if (tipo === "kagi") serieRef.current = chart.addSeries(lw.LineSeries, { ...fp, lineType: 1, lineWidth: 2, color: TV.sobe, priceLineVisible: true })
    else if (tipo === "pnf") {
      serieRef.current = chart.addSeries(lw.CandlestickSeries, { ...fp, upColor: "rgba(0,0,0,0)", downColor: "rgba(0,0,0,0)", borderVisible: false, wickVisible: false, priceLineVisible: false, lastValueVisible: false })
      pnfRef.current = new PrimitivaPnF(chart)
      serieRef.current.attachPrimitive(pnfRef.current)
    } else serieRef.current = chart.addSeries(lw.CandlestickSeries, { ...fp, upColor: TV.sobe, downColor: TV.desce, borderVisible: true, borderUpColor: TV.sobe, borderDownColor: TV.desce, wickVisible: false })
    // O PnF precisa de colunas largas para os X e O se lerem.
    try { chart.timeScale().applyOptions({ barSpacing: tipo === "pnf" ? 24 : tipo === "kagi" ? 18 : 10 }) } catch { /* ok */ }
    primeira.current = true
  }, [tipo, lw, digits])
  const primeira = useRef(true)

  const ultimoClose = velas[velas.length - 1]?.close
  useEffect(() => {
    const s = serieRef.current
    if (!s || !velas.length) return
    const fim = velas[velas.length - 1].time
    try {
      if (tipo === "kagi") {
        const rev = defs.reversao > 0 ? defs.reversao : caixa
        const { itens, real } = temposSinteticos(kagi(velas, rev), passo, fim)
        realRef.current = real
        s.setData(itens.map((p) => ({ time: p.t, value: p.valor, color: p.yang ? TV.sobe : TV.desce })))
      } else if (tipo === "pnf") {
        const { itens, real } = temposSinteticos(pontoFigura(velas, caixa, defs.reversao || 3), passo, fim)
        realRef.current = real
        s.setData(itens.map((c) => ({ time: c.t, open: c.fundo - caixa / 2, close: c.topo + caixa / 2, high: c.topo + caixa / 2, low: c.fundo - caixa / 2 })))
        pnfRef.current?.definir(itens, caixa)
      } else {
        const blocos = tipo === "renko" ? renko(velas, caixa) : lineBreak(velas, defs.linhas || 3)
        const { itens, real } = temposSinteticos(blocos, passo, fim)
        realRef.current = real
        s.setData(itens.map((b) => ({ time: b.t, open: b.open, high: b.high, low: b.low, close: b.close })))
      }
      if (primeira.current) { chartRef.current?.timeScale().scrollToRealTime(); primeira.current = false }
    } catch { /* série a ser recriada */ }
  }, [tipo, caixa, defs.reversao, defs.linhas, versao, ultimoClose, lw, passo]) // eslint-disable-line react-hooks/exhaustive-deps

  const nome = TIPOS_SEM_TEMPO.find(([k]) => k === tipo)?.[1] ?? tipo
  const campo = "w-20 rounded border bg-transparent px-1.5 py-0.5 text-[11px] tabular-nums"
  return (
    <div className="absolute inset-0 z-20 flex flex-col" style={{ background: TVC.fundo }}>
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-1 text-[11px]" style={{ borderColor: TVC.borda, color: TVC.textoFraco }}>
        <span className="font-semibold" style={{ color: TVC.texto }}>{nome}</span>
        {(tipo === "renko" || tipo === "pnf") && (
          <label className="flex items-center gap-1">Caixa
            <input type="number" step="any" min={0} className={campo} style={{ borderColor: TVC.borda, color: TVC.texto }}
              placeholder={fmt(auto)} value={defs.caixa ?? ""} onChange={(e) => gravar({ ...defs, caixa: e.target.value ? Number(e.target.value) : null })} />
            {!defs.caixa && <span title="ATR(14) arredondado, como o TradingView">auto (ATR 14)</span>}
          </label>
        )}
        {tipo === "pnf" && (
          <label className="flex items-center gap-1">Reversão
            <input type="number" min={1} max={10} className={campo} style={{ borderColor: TVC.borda, color: TVC.texto }}
              value={defs.reversao || 3} onChange={(e) => gravar({ ...defs, reversao: Math.max(1, Number(e.target.value) || 3) })} /> caixas
          </label>
        )}
        {tipo === "kagi" && (
          <label className="flex items-center gap-1">Reversão
            <input type="number" step="any" min={0} className={campo} style={{ borderColor: TVC.borda, color: TVC.texto }}
              placeholder={fmt(auto)} value={defs.reversao || ""} onChange={(e) => gravar({ ...defs, reversao: Number(e.target.value) || 0 })} />
            {!defs.reversao && <span>auto (ATR 14)</span>}
          </label>
        )}
        {tipo === "linebreak" && (
          <label className="flex items-center gap-1">Linhas
            <input type="number" min={1} max={10} className={campo} style={{ borderColor: TVC.borda, color: TVC.texto }}
              value={defs.linhas} onChange={(e) => gravar({ ...defs, linhas: Math.min(10, Math.max(1, Number(e.target.value) || 3)) })} />
          </label>
        )}
        <span className="ml-auto hidden sm:inline">Desenhos, posições e estratégias ficam no gráfico de velas.</span>
      </div>
      <div ref={caixaRef} className="relative min-h-0 flex-1" />
    </div>
  )
}
