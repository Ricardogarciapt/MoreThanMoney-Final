"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, Eye, EyeOff, Minus, MousePointer2, MoveRight, Ruler, Slash, Square, Trash2, TrendingDown, TrendingUp, Type, XCircle } from "lucide-react"
import {
  CLIQUES, criarDesenho, guardarDesenhos, lerDesenhos, niveisFibo, precoNaLinha, riscoRetorno,
  type Desenho, type FerramentaDesenho, type PontoDesenho,
} from "@/lib/webtrader/desenhos"

/**
 * OS DESENHOS NO GRÁFICO (lib/webtrader/desenhos.ts) — a barra de ferramentas à esquerda do gráfico,
 * como no MT5 e no TradeLocker, e o desenho no canvas como primitiva da série (acompanha pan, zoom e
 * escala, como as zonas da ferramenta Long/Short).
 *
 * Com uma ferramenta escolhida, uma camada por cima do gráfico apanha os cliques (e só então: fora
 * disso o gráfico arrasta-se e as linhas de SL/TP mexem-se como sempre). Esc cancela; depois de cada
 * desenho volta-se ao cursor.
 */

const COR = "#E9C46A"
const COR_FIBO = ["#787B86", "#F23645", "#FF9800", "#4CAF50", "#089981", "#2962FF", "#787B86"]

/** x de um tempo: a vela mais próxima (o desenho fica no sítio ao mudar de timeframe). */
function xDoTempo(chart: any, t: number): number | null {
  const ts = chart.timeScale()
  const direto = ts.timeToCoordinate(t)
  if (direto != null) return direto
  try {
    const i = ts.timeToIndex?.(t, true)
    return i == null ? null : ts.logicalToCoordinate(i)
  } catch { return null }
}

class PrimitivaDesenhos {
  private serie: any = null
  private pedir: (() => void) | null = null
  desenhos: Desenho[] = []
  provisorio: Desenho | null = null
  visiveis = true
  velasEntre: ((t1: number, t2: number) => number | null) | null = null
  constructor(private chart: any) {
    this.velasEntre = (t1, t2) => {
      try {
        const ts = this.chart.timeScale()
        const i1 = ts.timeToIndex?.(t1, true), i2 = ts.timeToIndex?.(t2, true)
        return i1 == null || i2 == null ? null : Math.abs(i2 - i1)
      } catch { return null }
    }
  }
  attached(p: { series: any; requestUpdate: () => void }) { this.serie = p.series; this.pedir = p.requestUpdate }
  detached() { this.serie = null; this.pedir = null }
  definir(desenhos: Desenho[], provisorio: Desenho | null, visiveis: boolean) {
    this.desenhos = desenhos; this.provisorio = provisorio; this.visiveis = visiveis
    this.pedir?.()
  }
  updateAllViews() { /* as coordenadas calculam-se no draw */ }
  paneViews() {
    return [{
      zOrder: () => "top" as const,
      renderer: () => ({
        draw: (alvo: any) => {
          const serie = this.serie
          if (!serie || !this.visiveis) return
          const todos = this.provisorio ? [...this.desenhos, this.provisorio] : this.desenhos
          if (!todos.length) return
          alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
            const y = (p: number) => serie.priceToCoordinate(p) as number | null
            ctx.lineWidth = 1.5
            ctx.font = "11px ui-sans-serif, system-ui"
            const W = mediaSize.width, H = mediaSize.height
            const x = (t: number) => xDoTempo(this.chart, t)
            const fmt = (p: number) => { const a = Math.abs(p); return p.toFixed(a >= 1000 ? 2 : a >= 10 ? 3 : 5) }
            const etiqueta = (txt: string, xx: number, yy: number, fundo: string) => {
              const w = ctx.measureText(txt).width + 8
              ctx.fillStyle = fundo; ctx.fillRect(xx, yy - 13, w, 16)
              ctx.fillStyle = "#FFFFFF"; ctx.fillText(txt, xx + 4, yy - 1)
            }
            // Linha de (x1,y1) a (x2,y2), prolongada para a direita (raio) ou para os dois lados (alargada).
            const linha = (x1: number, y1: number, x2: number, y2: number, ext: "nao" | "dir" | "ambos") => {
              let ax = x1, ay = y1, bx = x2, by = y2
              if (ext !== "nao" && x2 !== x1) {
                const m = (y2 - y1) / (x2 - x1)
                const dir = x2 >= x1 ? 1 : -1
                bx = dir > 0 ? W : 0; by = y1 + m * (bx - x1)
                if (ext === "ambos") { ax = dir > 0 ? 0 : W; ay = y1 + m * (ax - x1) }
              }
              ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
            }
            for (const d of todos) {
              ctx.setLineDash(d === this.provisorio ? [4, 4] : [])
              ctx.strokeStyle = COR; ctx.fillStyle = COR
              if (d.tipo === "horizontal") {
                const yy = y(d.p); if (yy == null) continue
                ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke()
              } else if (d.tipo === "vertical") {
                const xx = x(d.t); if (xx == null) continue
                ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, H); ctx.stroke()
              } else if (d.tipo === "tendencia" || d.tipo === "raio" || d.tipo === "alargada" || d.tipo === "seta") {
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                linha(x1, y1, x2, y2, d.tipo === "raio" ? "dir" : d.tipo === "alargada" ? "ambos" : "nao")
                if (d.tipo === "seta") {
                  const ang = Math.atan2(y2 - y1, x2 - x1), k = 10
                  ctx.beginPath(); ctx.moveTo(x2, y2)
                  ctx.lineTo(x2 - k * Math.cos(ang - 0.45), y2 - k * Math.sin(ang - 0.45))
                  ctx.lineTo(x2 - k * Math.cos(ang + 0.45), y2 - k * Math.sin(ang + 0.45))
                  ctx.closePath(); ctx.fill()
                }
              } else if (d.tipo === "retangulo") {
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                ctx.fillStyle = "rgba(233,196,106,0.12)"
                ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
                ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
              } else if (d.tipo === "canal") {
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                const desvio = d.c.p - precoNaLinha(d.a, d.b, d.c.t)
                const y3 = y(d.a.p + desvio), y4 = y(d.b.p + desvio)
                if (x1 == null || x2 == null || y1 == null || y2 == null || y3 == null || y4 == null) continue
                ctx.fillStyle = "rgba(41,98,255,0.10)"
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2, y4); ctx.lineTo(x1, y3); ctx.closePath(); ctx.fill()
                ctx.strokeStyle = "#2962FF"
                linha(x1, y1, x2, y2, "nao"); linha(x1, y3, x2, y4, "nao")
                ctx.setLineDash([3, 3]); const ym1 = (y1 + y3) / 2, ym2 = (y2 + y4) / 2; linha(x1, ym1, x2, ym2, "nao")
              } else if (d.tipo === "fibo") {
                const x1 = x(d.a.t)
                if (x1 == null) continue
                niveisFibo(d.a.p, d.b.p).forEach(({ nivel, preco }, k) => {
                  const yy = y(preco); if (yy == null) return
                  ctx.strokeStyle = COR_FIBO[k]; ctx.fillStyle = COR_FIBO[k]
                  ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(W, yy); ctx.stroke()
                  ctx.fillText(`${nivel} (${fmt(preco).replace(/0+$/, "").replace(/\.$/, "")})`, x1 + 4, yy - 3)
                })
              } else if (d.tipo === "regua") {
                // Régua (TradingView «Price range» + «Date range»): diferença de preço, % e velas.
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                const sobe = d.b.p >= d.a.p
                ctx.fillStyle = sobe ? "rgba(41,98,255,0.15)" : "rgba(242,54,69,0.15)"
                ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
                ctx.strokeStyle = sobe ? "#2962FF" : "#F23645"
                ctx.beginPath(); ctx.moveTo((x1 + x2) / 2, y1); ctx.lineTo((x1 + x2) / 2, y2); ctx.stroke()
                const dif = d.b.p - d.a.p, pct = d.a.p ? (dif / d.a.p) * 100 : 0
                const velas = this.velasEntre?.(d.a.t, d.b.t) ?? null
                const txt = `${dif >= 0 ? "+" : ""}${fmt(dif)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)${velas != null ? ` · ${velas} velas` : ""}`
                etiqueta(txt, Math.min(x1, x2), sobe ? Math.min(y1, y2) - 4 : Math.max(y1, y2) + 18, sobe ? "#2962FF" : "#F23645")
              } else if (d.tipo === "longa" || d.tipo === "curta") {
                const x1 = x(d.a.t), x2r = x(d.c.t), ye = y(d.a.p), ys = y(d.b.p), ya = y(d.c.p)
                if (x1 == null || ye == null || ys == null || ya == null) continue
                const x2 = x2r != null && Math.abs(x2r - x1) > 20 ? x2r : x1 + 120
                const l = Math.min(x1, x2), w = Math.abs(x2 - x1)
                ctx.fillStyle = "rgba(8,153,129,0.22)"; ctx.fillRect(l, Math.min(ye, ya), w, Math.abs(ya - ye))
                ctx.fillStyle = "rgba(242,54,69,0.22)"; ctx.fillRect(l, Math.min(ye, ys), w, Math.abs(ys - ye))
                ctx.strokeStyle = "#787B86"; ctx.beginPath(); ctx.moveTo(l, ye); ctx.lineTo(l + w, ye); ctx.stroke()
                const rr = riscoRetorno(d.a.p, d.b.p, d.c.p)
                etiqueta(`Alvo ${fmt(d.c.p)} (${fmt(Math.abs(d.c.p - d.a.p))})`, l, d.tipo === "longa" ? Math.min(ya, ye) - 4 : Math.max(ya, ye) + 18, "#089981")
                etiqueta(`Stop ${fmt(d.b.p)} (${fmt(Math.abs(d.b.p - d.a.p))})`, l, d.tipo === "longa" ? Math.max(ys, ye) + 18 : Math.min(ys, ye) - 4, "#F23645")
                const rotulo = `${d.tipo === "longa" ? "Longa" : "Curta"} · R:R ${rr == null ? "—" : rr.toFixed(2)}`
                const lr = ctx.measureText(rotulo).width + 12
                // À direita do caixote; se não couber antes da escala de preços, por dentro, à esquerda.
                etiqueta(rotulo, l + w + lr < W ? l + w + 4 : l + 4, ye + 5, "#434651")
              } else if (d.tipo === "texto") {
                const xx = x(d.a.t), yy = y(d.a.p)
                if (xx == null || yy == null) continue
                ctx.font = "600 12px ui-sans-serif, system-ui"
                ctx.fillText(d.texto, xx, yy)
                ctx.font = "11px ui-sans-serif, system-ui"
              }
            }
            ctx.setLineDash([])
          })
        },
      }),
    }]
  }
}

const FERRAMENTAS: Array<[FerramentaDesenho, string, typeof Minus]> = [
  ["tendencia", "Linha de tendência", TrendingUp],
  ["raio", "Raio", MoveRight],
  ["alargada", "Linha alargada", Slash],
  ["seta", "Seta", ArrowUpRight],
  ["horizontal", "Linha horizontal", Minus],
  ["vertical", "Linha vertical", VerticalIcone as unknown as typeof Minus],
  ["canal", "Canal paralelo (3 cliques)", CanalIcone as unknown as typeof Minus],
  ["retangulo", "Retângulo", Square],
  ["fibo", "Retração de Fibonacci", FiboIcone as unknown as typeof Minus],
  ["regua", "Régua: preço, % e velas", Ruler],
  ["longa", "Posição longa (entrada, stop, alvo)", TrendingUp],
  ["curta", "Posição curta (entrada, stop, alvo)", TrendingDown],
  ["texto", "Texto", Type],
]

function VerticalIcone({ className }: { className?: string }) {
  return <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M8 1v14" /></svg>
}
function CanalIcone({ className }: { className?: string }) {
  return <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M1 11 11 2M5 14l10-9" /></svg>
}

function FiboIcone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d="M2 3h12M2 6.5h12M2 9.5h12M2 13h12" />
    </svg>
  )
}

export default function DesenhosGrafico({ chart, serie, symbol }: { chart: any; serie: any; symbol: string }) {
  const [desenhos, setDesenhos] = useState<Desenho[]>([])
  const [ferramenta, setFerramenta] = useState<FerramentaDesenho | null>(null)
  const [pontos, setPontos] = useState<PontoDesenho[]>([])
  const [rato, setRato] = useState<PontoDesenho | null>(null)
  const [visiveis, setVisiveis] = useState(true)
  const prim = useRef<PrimitivaDesenhos | null>(null)

  useEffect(() => { setDesenhos(lerDesenhos(symbol)); setFerramenta(null); setPontos([]) }, [symbol])

  useEffect(() => {
    if (!chart || !serie) return
    const p = new PrimitivaDesenhos(chart)
    serie.attachPrimitive(p as any)
    prim.current = p
    return () => { try { serie.detachPrimitive(p as any) } catch { /* série já removida */ } prim.current = null }
  }, [chart, serie])

  // O desenho a meio (do primeiro clique até ao rato) vê-se tracejado.
  const provisorio = ferramenta && pontos.length && rato ? criarDesenho(ferramenta, [...pontos, rato], "…") : null
  useEffect(() => { prim.current?.definir(desenhos, provisorio, visiveis) })

  useEffect(() => {
    if (!ferramenta) return
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setFerramenta(null); setPontos([]) } }
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [ferramenta])

  const mudar = (novos: Desenho[]) => { setDesenhos(novos); guardarDesenhos(symbol, novos) }

  const pontoDe = (e: React.PointerEvent<HTMLDivElement>): PontoDesenho | null => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const p = serie?.coordinateToPrice(y)
    const ts = chart?.timeScale()
    let t = ts?.coordinateToTime(x)
    // À direita da última vela não há tempo: fica na última visível.
    if (t == null) t = ts?.getVisibleRange?.()?.to
    return p == null || t == null ? null : { t: Number(t), p: Number(p) }
  }

  const clicar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ferramenta) return
    e.preventDefault(); e.stopPropagation()
    const pt = pontoDe(e); if (!pt) return
    const juntos = [...pontos, pt]
    if (juntos.length < CLIQUES[ferramenta]) { setPontos(juntos); return }
    const texto = ferramenta === "texto" ? window.prompt("Texto no gráfico") ?? "" : ""
    const d = criarDesenho(ferramenta, juntos, texto)
    if (d) mudar([...desenhos, d])
    setPontos([]); setFerramenta(null)
  }

  const botao = "grid h-7 w-8 place-items-center rounded-md text-[var(--mc-fraco,#a1a1aa)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.1))] hover:text-[var(--mc-forte,#fff)]"
  return (
    <>
      {ferramenta && (
        <div
          data-desenhos
          className="absolute inset-0 z-[8] cursor-crosshair"
          onPointerDown={clicar}
          onPointerMove={(e) => { if (pontos.length) setRato(pontoDe(e)) }}
          aria-label="Clica no gráfico para desenhar"
        />
      )}
      <div role="toolbar" aria-label="Desenhos" data-desenhos className="absolute left-1 top-10 z-[9] max-h-[calc(100%-5rem)] flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] p-0.5 backdrop-blur [scrollbar-width:none]">
        <button type="button" title="Cursor (Esc)" aria-pressed={!ferramenta} onClick={() => { setFerramenta(null); setPontos([]) }} className={`${botao} ${!ferramenta ? "text-[#D2A63C]" : ""}`}><MousePointer2 className="h-4 w-4" /></button>
        {FERRAMENTAS.map(([f, nome, Icone]) => (
          <button key={f} type="button" title={nome} aria-label={nome} aria-pressed={ferramenta === f}
            onClick={() => { setFerramenta(ferramenta === f ? null : f); setPontos([]) }}
            className={`${botao} ${ferramenta === f ? "bg-[#D2A63C]/20 text-[#D2A63C]" : ""}`}>
            <Icone className={`h-4 w-4 ${f === "longa" ? "text-[#089981]" : f === "curta" ? "text-[#F23645]" : ""}`} />
          </button>
        ))}
        <span className="mx-1 my-0.5 h-px shrink-0 bg-[var(--mc-borda,rgba(255,255,255,0.1))]" />
        <button type="button" title={visiveis ? "Ocultar desenhos" : "Mostrar desenhos"} aria-pressed={!visiveis} onClick={() => setVisiveis(!visiveis)} className={botao}>
          {visiveis ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>
        <button type="button" title="Apagar o último desenho" aria-label="Apagar o último desenho" disabled={!desenhos.length}
          onClick={() => mudar(desenhos.slice(0, -1))} className={`${botao} disabled:opacity-30`}>
          <Trash2 className="h-4 w-4" />
        </button>
        <button type="button" title="Apagar todos os desenhos" aria-label="Apagar todos os desenhos" disabled={!desenhos.length}
          onClick={() => mudar([])} className={`${botao} disabled:opacity-30`}>
          <XCircle className="h-4 w-4" />
        </button>
      </div>
    </>
  )
}
