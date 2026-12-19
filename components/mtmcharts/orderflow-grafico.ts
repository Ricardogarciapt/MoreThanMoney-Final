"use client"

/**
 * O ORDERFLOW e as PREVISÕES desenhados no gráfico do MTM Charts (19/12). Uma só primitiva de série,
 * presa às velas: perfil de volume à direita, footprint por cima das velas quando há zoom, e o cone
 * de volatilidade / regressão prolongada à direita da última vela. Os painéis de delta e CVD vão
 * pelo caminho dos indicadores (lib/webtrader/indicadores.ts, INDICADORES_ORDERFLOW).
 *
 * As contas estão em lib/mtmcharts/orderflow.ts; os dados do orderflow vêm da VPS MTM.
 */

import { useEffect, useMemo, useRef, useState } from "react"
import type { Vela } from "@/lib/estudos/comum/velas"
import {
  agregarPorVela, coneVolatilidade, deltaECvd, fmtVol, lerOrderflow, perfilVolume, regressaoProjetada, seguirOrderflow,
  type DadosOF, type Perfil, type Projecao, type VelaOF,
} from "@/lib/mtmcharts/orderflow"
import type { ExtrasIndicadores } from "@/lib/webtrader/indicadores"

type Qualquer = any // eslint-disable-line @typescript-eslint/no-explicit-any

interface Estado {
  perfil: Perfil | null
  porVela: Map<number, VelaOF> | null
  passo: number
  aproximado: boolean
  footprint: boolean
  cone: Projecao | null
  regressao: Projecao | null
  ultimoLogico: number
}

const VERDE = "8,153,129", VERMELHO = "242,54,69", OURO = "#D2A63C", AZUL = "41,98,255"

export class PrimitivaOrderflow {
  private serie: Qualquer = null
  private chart: Qualquer = null
  private pedir: (() => void) | null = null
  estado: Estado = { perfil: null, porVela: null, passo: 0, aproximado: false, footprint: false, cone: null, regressao: null, ultimoLogico: 0 }
  attached(p: { chart: Qualquer; series: Qualquer; requestUpdate: () => void }) { this.chart = p.chart; this.serie = p.series; this.pedir = p.requestUpdate }
  detached() { this.serie = null; this.chart = null; this.pedir = null }
  definir(e: Partial<Estado>) { this.estado = { ...this.estado, ...e }; this.pedir?.() }
  updateAllViews() { /* as coordenadas calculam-se no draw */ }
  paneViews() {
    return [{
      zOrder: () => "top" as const,
      renderer: () => ({ draw: (alvo: Qualquer) => alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: Qualquer) => this.desenhar(ctx, mediaSize.width, mediaSize.height)) }),
    }]
  }

  private y(p: number): number | null { return this.serie?.priceToCoordinate(p) ?? null }

  private desenhar(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const e = this.estado
    if (!this.serie || !this.chart) return
    const ts = this.chart.timeScale()
    ctx.save()
    // ── Previsões (à direita da última vela) ──
    const x = (k: number) => ts.logicalToCoordinate(e.ultimoLogico + k) as number | null
    const banda = (pr: Projecao, a: "s1a" | "s2a", b: "s1b" | "s2b", cor: string) => {
      const cima: Array<[number, number]> = [], baixo: Array<[number, number]> = []
      for (const p of pr.passos) {
        const xx = x(p.k), ya = this.y(p[a]), yb = this.y(p[b])
        if (xx == null || ya == null || yb == null) continue
        cima.push([xx, ya]); baixo.push([xx, yb])
      }
      if (cima.length < 2) return
      ctx.beginPath()
      cima.forEach(([xx, yy], i) => (i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy)))
      for (let i = baixo.length - 1; i >= 0; i--) ctx.lineTo(baixo[i][0], baixo[i][1])
      ctx.closePath()
      ctx.fillStyle = cor
      ctx.fill()
    }
    const linha = (pr: Projecao, campo: "meio" | "s1a" | "s1b" | "s2a" | "s2b", cor: string, tracejado: number[], largura = 1) => {
      ctx.beginPath()
      let n = 0
      for (const p of pr.passos) {
        const xx = x(p.k), yy = this.y(p[campo])
        if (xx == null || yy == null) continue
        if (n++) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy)
      }
      ctx.setLineDash(tracejado); ctx.strokeStyle = cor; ctx.lineWidth = largura; ctx.stroke(); ctx.setLineDash([])
    }
    if (e.cone) {
      banda(e.cone, "s2a", "s2b", "rgba(210,166,60,0.08)")
      banda(e.cone, "s1a", "s1b", "rgba(210,166,60,0.14)")
      linha(e.cone, "s2a", "rgba(210,166,60,0.6)", [3, 3]); linha(e.cone, "s2b", "rgba(210,166,60,0.6)", [3, 3])
      linha(e.cone, "s1a", "rgba(210,166,60,0.85)", []); linha(e.cone, "s1b", "rgba(210,166,60,0.85)", [])
      linha(e.cone, "meio", OURO, [6, 4])
      const u = e.cone.passos[e.cone.passos.length - 1]
      const xx = x(u.k)
      if (xx != null) {
        ctx.font = "10px system-ui, sans-serif"; ctx.fillStyle = OURO; ctx.textAlign = "left"
        for (const [c, r] of [["s2a", "+2σ"], ["s1a", "+1σ"], ["s1b", "−1σ"], ["s2b", "−2σ"]] as const) {
          const yy = this.y(u[c]); if (yy != null) ctx.fillText(r, xx + 4, yy + 3)
        }
      }
    }
    if (e.regressao) {
      linha(e.regressao, "meio", `rgba(${AZUL},0.95)`, [], 1.5)
      linha(e.regressao, "s1a", `rgba(${AZUL},0.6)`, [4, 3]); linha(e.regressao, "s1b", `rgba(${AZUL},0.6)`, [4, 3])
      linha(e.regressao, "s2a", `rgba(${AZUL},0.4)`, [2, 3]); linha(e.regressao, "s2b", `rgba(${AZUL},0.4)`, [2, 3])
    }

    // ── Footprint (venda × compra por nível), só com zoom suficiente ──
    if (e.footprint && e.porVela && e.passo > 0) {
      const espaco = ts.options().barSpacing as number
      const y0 = this.y(0) ?? 0, y1 = this.y(e.passo) ?? 0
      const alturaNivel = Math.abs(y0 - y1)
      if (espaco >= 56 && alturaNivel > 0) {
        // Níveis juntos até cada linha ter ≥ 11 px de altura.
        const junta = Math.max(1, Math.ceil(11 / alturaNivel))
        const vis = ts.getVisibleRange?.()
        ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace"
        ctx.textAlign = "center"; ctx.textBaseline = "middle"
        for (const [t, v] of e.porVela) {
          if (vis && (t < vis.from || t > vis.to)) continue
          const xc = ts.timeToCoordinate(t)
          if (xc == null) continue
          const linhas = new Map<number, [number, number]>()
          for (const [k, [c, vv]] of v.niveis) {
            const g = Math.floor(k / junta) * junta
            const z = linhas.get(g)
            if (z) { z[0] += c; z[1] += vv } else linhas.set(g, [c, vv])
          }
          const larg = Math.min(espaco - 6, 110)
          for (const [g, [c, vv]] of linhas) {
            const yy = this.y((g + junta / 2) * e.passo)
            if (yy == null || yy < -10 || yy > H + 10) continue
            const desequilibrio = c >= vv * 3 && c > 0 ? 1 : vv >= c * 3 && vv > 0 ? -1 : 0
            ctx.fillStyle = desequilibrio > 0 ? `rgba(${VERDE},0.35)` : desequilibrio < 0 ? `rgba(${VERMELHO},0.35)` : "rgba(19,23,34,0.55)"
            ctx.fillRect(xc - larg / 2, yy - 6, larg, 12)
            ctx.fillStyle = "#fff"
            ctx.fillText(`${fmtVol(vv)} × ${fmtVol(c)}`, xc, yy)
          }
        }
      }
    }

    // ── Perfil de volume (à direita, até 22 % da largura) ──
    if (e.perfil && e.passo > 0) {
      const p = e.perfil
      const largMax = Math.min(220, W * 0.22)
      const xd = W - 2
      for (const n of p.niveis) {
        const ya = this.y(n.preco + e.passo / 2), yb = this.y(n.preco - e.passo / 2)
        if (ya == null || yb == null) continue
        const topo = Math.min(ya, yb), alt = Math.max(1, Math.abs(yb - ya) - 0.5)
        if (topo > H || topo + alt < 0) continue
        const dentro = n.preco <= p.vah + 1e-12 && n.preco >= p.val - 1e-12
        const lc = (n.c / p.max) * largMax, lv = (n.v / p.max) * largMax
        ctx.fillStyle = `rgba(${VERDE},${dentro ? 0.45 : 0.22})`
        ctx.fillRect(xd - lc - lv, topo, lc, alt)
        ctx.fillStyle = `rgba(${VERMELHO},${dentro ? 0.45 : 0.22})`
        ctx.fillRect(xd - lv, topo, lv, alt)
      }
      const nivel = (preco: number, cor: string, rot: string, tracejado: number[]) => {
        const yy = this.y(preco); if (yy == null) return
        ctx.beginPath(); ctx.setLineDash(tracejado); ctx.moveTo(W - largMax - 40, yy); ctx.lineTo(W, yy)
        ctx.strokeStyle = cor; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([])
        ctx.font = "10px system-ui, sans-serif"; ctx.fillStyle = cor; ctx.textAlign = "right"; ctx.textBaseline = "bottom"
        ctx.fillText(rot, W - largMax - 44, yy + 4)
      }
      nivel(p.poc, OURO, "POC", [])
      nivel(p.vah, "rgba(210,166,60,0.7)", "VAH", [4, 3])
      nivel(p.val, "rgba(210,166,60,0.7)", "VAL", [4, 3])
      if (e.aproximado) {
        ctx.font = "10px system-ui, sans-serif"; ctx.fillStyle = "rgba(120,123,134,0.9)"; ctx.textAlign = "right"; ctx.textBaseline = "top"
        ctx.fillText("orderflow aprox. (ticks)", W - 4, 4)
      }
    }
    ctx.restore()
  }
}

export interface OpcoesOrderflowGrafico {
  chart: Qualquer
  serie: Qualquer
  simbolo: string
  velas: Vela[]
  /** muda quando as velas mudam (o array pode ser o mesmo objecto) */
  versao: number
  delta: boolean; cvd: boolean; perfil: boolean; footprint: boolean
  perfilModo: "visivel" | "dia"
  cone: boolean; regressao: boolean; horizonte: number
}

/**
 * Liga a primitiva ao gráfico, segue o orderflow do símbolo na VPS (só se alguma peça de orderflow
 * estiver ligada) e devolve os extras do delta/CVD para os painéis de indicadores.
 */
export function useOrderflowGrafico(o: OpcoesOrderflowGrafico): ExtrasIndicadores {
  const primRef = useRef<PrimitivaOrderflow | null>(null)
  const [dados, setDados] = useState<DadosOF | null>(null)
  const [versaoVis, setVersaoVis] = useState(0)
  const precisaOF = o.delta || o.cvd || o.perfil || o.footprint
  const algum = precisaOF || o.cone || o.regressao

  // primitiva presa à série das velas enquanto houver alguma peça ligada
  useEffect(() => {
    if (!algum || !o.serie) return
    const p = new PrimitivaOrderflow()
    try { o.serie.attachPrimitive(p) } catch { return }
    primRef.current = p
    return () => { try { o.serie.detachPrimitive(p) } catch { /* série já removida */ } primRef.current = null }
  }, [algum, o.serie])

  useEffect(() => {
    if (!precisaOF || !o.simbolo) { setDados(null); return }
    setDados(lerOrderflow(o.simbolo))
    return seguirOrderflow(o.simbolo, () => setDados(lerOrderflow(o.simbolo)))
  }, [precisaOF, o.simbolo])

  // o perfil das velas visíveis acompanha o arrasto/zoom
  useEffect(() => {
    if (!o.chart || !o.perfil || o.perfilModo !== "visivel") return
    let t: ReturnType<typeof setTimeout> | null = null
    const f = () => { if (!t) t = setTimeout(() => { t = null; setVersaoVis((v) => v + 1) }, 120) }
    try { o.chart.timeScale().subscribeVisibleLogicalRangeChange(f) } catch { return }
    return () => { try { o.chart.timeScale().unsubscribeVisibleLogicalRangeChange(f) } catch { /* ok */ } if (t) clearTimeout(t) }
  }, [o.chart, o.perfil, o.perfilModo])

  const porVela = useMemo(() => (precisaOF ? agregarPorVela(dados, o.velas) : null), [precisaOF, dados, o.velas, o.versao]) // eslint-disable-line react-hooks/exhaustive-deps
  const extras = useMemo<ExtrasIndicadores>(() => {
    if (!porVela || !(o.delta || o.cvd)) return {}
    return deltaECvd(porVela, o.velas)
  }, [porVela, o.delta, o.cvd, o.velas])

  useEffect(() => {
    const p = primRef.current
    if (!p) return
    const passo = dados?.passo ?? 0
    let perfil: Perfil | null = null
    if (o.perfil && porVela && passo > 0 && o.velas.length) {
      let tempos: number[]
      if (o.perfilModo === "dia") {
        const dia = Math.floor(o.velas[o.velas.length - 1].t / 86400) * 86400
        tempos = o.velas.filter((v) => v.t >= dia).map((v) => v.t)
      } else {
        const r = o.chart?.timeScale().getVisibleRange?.()
        tempos = o.velas.filter((v) => !r || (v.t >= r.from && v.t <= r.to)).map((v) => v.t)
      }
      perfil = perfilVolume(porVela, tempos, passo)
    }
    const n = (() => { try { return (o.serie?.data?.().length ?? o.velas.length) - 1 } catch { return o.velas.length - 1 } })()
    p.definir({
      perfil, porVela: o.footprint ? porVela : null, passo, footprint: o.footprint,
      aproximado: dados?.fonte === "ticks",
      cone: o.cone ? coneVolatilidade(o.velas, o.horizonte) : null,
      regressao: o.regressao ? regressaoProjetada(o.velas, o.horizonte) : null,
      ultimoLogico: Math.max(0, n),
    })
  }, [dados, porVela, o.perfil, o.perfilModo, o.footprint, o.cone, o.regressao, o.horizonte, o.velas, o.versao, versaoVis, o.chart, o.serie, algum])

  return extras
}
