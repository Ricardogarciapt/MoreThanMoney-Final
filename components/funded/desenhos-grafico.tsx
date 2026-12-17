"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  Activity, ArrowBigDown, ArrowBigLeft, ArrowBigRight, ArrowBigUp, ArrowLeftRight, ArrowUpDown, ArrowUpRight, AudioWaveform, BarChart3, Baseline,
  Bell, BookmarkPlus, Brush, CalendarRange, ChartNoAxesColumn, Circle, Clock, Copy, Crosshair, Dot, Eraser, Eye, EyeOff, Flag, Folder, Ghost,
  GitFork, Grid3x3, Hash, Highlighter, Info, LayoutTemplate, Lightbulb, Link2, ListTree, Lock, Magnet, MapPin, MessageCircle, MessageSquare,
  Minus, MousePointer2, MoveRight, Orbit, PenLine, Pencil, PieChart, Presentation, Radius, RectangleHorizontal, Route, Ruler, Shell, Signpost,
  Slash, Smile, Sparkles, Spline, Square, Sticker, StickyNote, Table, Tag, Trash2, Triangle, TriangleRight, TrendingDown, TrendingUp, Type,
  Undo2, Unlock, Waves, Workflow, XCircle, ZoomIn, ZoomOut, Star, GripVertical, Settings,
} from "lucide-react"
import { EVENTO_ATALHO, FERRAMENTA_DO_ATALHO, copiarDesenho, desenhoCopiado, eAcaoDesenho, eGraficoAtivo, marcarSelecaoDesenho, type PedidoAtalho } from "@/lib/mtmcharts/atalhos"
import {
  ANCORADOS, CLIQUES, COM_TEXTO, clonarDesenho, comPontos, criarDesenho, distSegmento, guardarDesenhos, lerDesenhos, moverDesenho,
  niveisDe, pontosDe, precoNaLinha, riscoRetorno, simplificarTraco, tracoDe, contasPosicao, LINHAS_TV,
  arrastarPega, CAIXA8, rotuloNivel, variacao, fmtDuracao, fmtTempoEixo,
  type Desenho, type FerramentaDesenho, type PontoDesenho,
} from "@/lib/webtrader/desenhos"
import { desenharExtra } from "./desenhos-extra"
import DefinicoesDesenho from "./definicoes-desenho"
import { ICONES_DESENHO } from "./icones-desenho"
import { SeletorCor } from "./seletor-cor"
import { emitir, EVENTO_ARVORE, EVENTO_ORDEM_EM, EVENTO_ALERTAS_MUDARAM, EVENTO_LINHA_H, type PedidoOrdem, type PedidoLinhaH } from "@/lib/mtmcharts/eventos"

/**
 * OS DESENHOS NO GRÁFICO (lib/webtrader/desenhos.ts) — a barra de ferramentas à esquerda do gráfico,
 * como no MT5 e no TradeLocker, e o desenho no canvas como primitiva da série (acompanha pan, zoom e
 * escala, como as zonas da ferramenta Long/Short).
 *
 * Com uma ferramenta escolhida, uma camada por cima do gráfico apanha os cliques (e só então: fora
 * disso o gráfico arrasta-se e as linhas de SL/TP mexem-se como sempre). Esc cancela; depois de cada
 * desenho volta-se ao cursor (a não ser com «manter ferramenta»).
 *
 * Como no TradingView: ferramentas por grupos (menu ao lado), clicar num desenho seleciona-o
 * (pegas nos pontos; arrastar move tudo ou só o ponto), barra do desenho com cor, espessura,
 * tracejado, clonar e apagar; Delete apaga, Ctrl+Z desfaz; íman nos OHLC; bloquear e ocultar.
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

/** Pegas e caixas de seleção de cada desenho, em píxeis (calculadas no último draw). */
interface Pega { x: number; y: number; chave: string; cur: string }
interface Geo { pts: Array<[number, number]>; caixa: boolean; linhaH?: number; linhaV?: number; desdeX?: number; pegas?: Pega[] }

/** As pegas do TV em píxeis: 8 nas caixas, 4 na posição longa/curta, uma por ponto no resto. */
function pegasDe(d: Desenho, pts: Array<[number, number]>, pos?: { x1: number; x2: number; ye: number; ys: number; ya: number }): Pega[] {
  if (pos) return [
    { x: pos.x1, y: pos.ye, chave: "pos:e", cur: "move" }, { x: pos.x1, y: pos.ys, chave: "pos:s", cur: "ns-resize" },
    { x: pos.x1, y: pos.ya, chave: "pos:a", cur: "ns-resize" }, { x: pos.x2, y: pos.ye, chave: "pos:r", cur: "ew-resize" },
  ]
  if (CAIXA8.has(d.tipo) && pts.length === 2) {
    const [[xa, ya], [xb, yb]] = pts, mx = (xa + xb) / 2, my = (ya + yb) / 2
    const diag = (xp: number, yp: number) => ((xp - mx) * (yp - my) > 0 ? "nwse-resize" : "nesw-resize")
    return [
      { x: xa, y: ya, chave: "c:0:0", cur: diag(xa, ya) }, { x: xb, y: yb, chave: "c:1:1", cur: diag(xb, yb) },
      { x: xa, y: yb, chave: "c:0:1", cur: diag(xa, yb) }, { x: xb, y: ya, chave: "c:1:0", cur: diag(xb, ya) },
      { x: xa, y: my, chave: "c:0:-", cur: "ew-resize" }, { x: xb, y: my, chave: "c:1:-", cur: "ew-resize" },
      { x: mx, y: ya, chave: "c:-:0", cur: "ns-resize" }, { x: mx, y: yb, chave: "c:-:1", cur: "ns-resize" },
    ]
  }
  return pts.map(([x, y], k) => ({ x, y, chave: `i:${k}`, cur: "pointer" }))
}
/** Desenhos que se apanham pela área (não só pelas linhas). */
const CAIXA = new Set(["retangulo", "regua", "longa", "curta", "fibo", "fiboext", "intervalopreco", "intervalodatas", "ganncaixa", "elipse", "xabcd", "cypher", "ombros", "triangulopad", "triangulo", "nota",
  "gannquadrado", "perfilvolume", "padraobarras", "topoplano", "fundoplano", "canaldisjunto", "retrodado", "setor", "fibocunha", "notapreco", "balao", "infolinha"])

class PrimitivaDesenhos {
  private serie: any = null
  geo = new Map<string, Geo>()
  selecionado: string | null = null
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
  tf = ""
  definir(desenhos: Desenho[], provisorio: Desenho | null, visiveis: boolean, selecionado: string | null, tf = "") {
    // Ocultos (árvore de objetos) e fora da temporalidade escolhida não se desenham nem se apanham.
    this.desenhos = desenhos.filter((d) => !d.oculto && (!d.tfs?.length || !tf || d.tfs.includes(tf)))
    this.provisorio = provisorio; this.visiveis = visiveis; this.selecionado = selecionado; this.tf = tf
    this.pedir?.()
  }
  /** Velas da série (cache por tamanho; para o íman, regressão e tempo futuro). */
  private cacheDados: any[] = []
  dados(): any[] {
    try { const d = this.serie?.data?.() ?? []; this.cacheDados = d; return d } catch { return this.cacheDados }
  }
  /** Índice lógico de um tempo; depois da última vela, extrapola pelo intervalo das velas. */
  indice(t: number): number | null {
    const d = this.cacheDados.length ? this.cacheDados : this.dados()
    const n = d.length
    if (!n) return null
    const ult = Number(d[n - 1].time), int = n > 1 ? ult - Number(d[n - 2].time) : 60
    if (t > ult) return n - 1 + (t - ult) / (int || 60)
    let lo = 0, hi = n - 1
    while (lo < hi) { const m = (lo + hi) >> 1; if (Number(d[m].time) < t) lo = m + 1; else hi = m }
    if (lo > 0 && Math.abs(Number(d[lo - 1].time) - t) < Math.abs(Number(d[lo].time) - t)) lo--
    return lo
  }
  /** Tempo de um índice lógico (com extrapolação para lá da última vela). */
  tempoDoIndice(i: number): number | null {
    const d = this.cacheDados.length ? this.cacheDados : this.dados()
    const n = d.length
    if (!n) return null
    const k = Math.round(i)
    if (k >= 0 && k < n) return Number(d[k].time)
    const ult = Number(d[n - 1].time), int = n > 1 ? ult - Number(d[n - 2].time) : 60
    return k >= n ? ult + (k - (n - 1)) * int : Number(d[0].time) + k * int
  }
  xDe(t: number): number | null {
    const ts = this.chart.timeScale()
    const direto = ts.timeToCoordinate(t)
    if (direto != null) return direto
    const i = this.indice(t)
    return i == null ? xDoTempo(this.chart, t) : ts.logicalToCoordinate(i)
  }
  updateAllViews() { /* as coordenadas calculam-se no draw */ }
  /** O tick do símbolo (minMove da escala), para os ticks das réguas e da posição, como no TV. */
  tick(): number {
    try { const m = Number(this.serie?.options?.()?.priceFormat?.minMove); if (m > 0) return m } catch { /* ok */ }
    return 0.01
  }
  /** O desenho a que se mostram as etiquetas nos eixos: o que se está a desenhar, senão o selecionado. */
  private emFoco(): Desenho | null {
    if (this.provisorio) return this.provisorio
    return this.selecionado ? this.desenhos.find((d) => d.id === this.selecionado) ?? null : null
  }
  private eixos(): { precos: number[]; tempos: number[] } {
    const d = this.emFoco()
    if (!d || ANCORADOS.has(d.tipo)) return { precos: [], tempos: [] }
    if (d.tipo === "horizontal") return { precos: [d.p], tempos: [] }
    if (d.tipo === "vertical") return { precos: [], tempos: [d.t] }
    if (d.tipo === "longa" || d.tipo === "curta") return { precos: [d.a.p, d.b.p, d.c.p], tempos: [d.a.t, d.c.t] }
    const ps = pontosDe(d)
    if (d.tipo === "raioh" || d.tipo === "etiquetapreco") return { precos: [ps[0].p], tempos: [ps[0].t] }
    return { precos: [...new Set(ps.map((q) => q.p))], tempos: [...new Set(ps.map((q) => q.t))] }
  }
  /** Etiquetas no eixo dos preços e no do tempo (o TV marca os pontos do desenho selecionado). */
  priceAxisViews() {
    if (!this.serie || !this.visiveis) return []
    const fmtP = (p: number) => { try { return this.serie.priceFormatter().format(p) } catch { return String(p) } }
    return this.eixos().precos.map((p) => ({
      coordinate: () => this.serie?.priceToCoordinate(p) ?? -100,
      text: () => fmtP(p), textColor: () => "#131722", backColor: () => "#D2A63C", visible: () => true, tickVisible: () => true,
    }))
  }
  timeAxisViews() {
    if (!this.serie || !this.visiveis) return []
    return this.eixos().tempos.map((t) => ({
      coordinate: () => this.xDe(t) ?? -100,
      text: () => fmtTempoEixo(t), textColor: () => "#131722", backColor: () => "#D2A63C", visible: () => true, tickVisible: () => true,
    }))
  }
  /** A faixa entre os pontos, sombreada nos dois eixos (como o TV). */
  priceAxisPaneViews() {
    const ps = this.eixos().precos
    if (ps.length < 2 || !this.serie) return []
    return [{ zOrder: () => "bottom" as const, renderer: () => ({ draw: (alvo: any) => alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
      const ys = ps.map((p) => this.serie?.priceToCoordinate(p)).filter((v: any): v is number => v != null)
      if (ys.length < 2) return
      ctx.fillStyle = "rgba(210,166,60,0.18)"; ctx.fillRect(0, Math.min(...ys), mediaSize.width, Math.max(...ys) - Math.min(...ys))
    }) }) }]
  }
  timeAxisPaneViews() {
    const ts = this.eixos().tempos
    if (ts.length < 2) return []
    return [{ zOrder: () => "bottom" as const, renderer: () => ({ draw: (alvo: any) => alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
      const xs = ts.map((t) => this.xDe(t)).filter((v): v is number => v != null)
      if (xs.length < 2) return
      ctx.fillStyle = "rgba(210,166,60,0.18)"; ctx.fillRect(Math.min(...xs), 0, Math.max(...xs) - Math.min(...xs), mediaSize.height)
    }) }) }]
  }
  paneViews() {
    return [{
      zOrder: () => "top" as const,
      renderer: () => ({
        draw: (alvo: any) => {
          const serie = this.serie
          if (!serie || !this.visiveis) return
          const todos = this.provisorio ? [...this.desenhos, this.provisorio] : this.desenhos
          this.geo.clear()
          if (!todos.length) return
          this.dados()
          alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
            const y = (p: number) => serie.priceToCoordinate(p) as number | null
            ctx.lineWidth = 1.5
            ctx.font = "11px ui-sans-serif, system-ui"
            const W = mediaSize.width, H = mediaSize.height
            const x = (t: number) => this.xDe(t)
            const ts = this.chart.timeScale()
            const ajudas = {
              ctx, W, H, x, y, cor: COR,
              indice: (t: number) => this.indice(t),
              xi: (i: number) => ts.logicalToCoordinate(i) as number | null,
              fechos: (i1: number, i2: number) => this.cacheDados.slice(Math.max(0, i1), i2 + 1).map((v: any) => Number(v.close ?? v.value)).filter(Number.isFinite),
              velas: (i1: number, i2: number) => this.cacheDados.slice(Math.max(0, i1), i2 + 1).filter((v: any) => v.high != null),
              ultimo: () => this.cacheDados.length - 1,
              fmt: (p: number) => fmt(p),
              tick: this.tick(),
              etiqueta: (txt: string, xx: number, yy: number, fundo: string) => etiqueta(txt, xx, yy, fundo),
            }
            const fmt = (p: number) => { const a = Math.abs(p); return p.toFixed(a >= 1000 ? 2 : a >= 10 ? 3 : 5) }
            const etiqueta = (txt: string, xx: number, yy: number, fundo: string) => {
              const w = ctx.measureText(txt).width + 8
              ctx.fillStyle = fundo; ctx.fillRect(xx, yy - 13, w, 16)
              ctx.fillStyle = "#FFFFFF"; ctx.fillText(txt, xx + 4, yy - 1)
            }
            // Caixa de texto centrada (várias linhas), como as etiquetas da régua e da posição no TV.
            const caixaCentro = (linhas: string[], cx: number, yRef: number, acima: boolean, fundo: string) => {
              ctx.save(); ctx.setLineDash([]); ctx.font = "12px ui-sans-serif, system-ui"
              const lh = 16, w = Math.max(...linhas.map((q) => ctx.measureText(q).width)) + 16, hh = linhas.length * lh + 6
              const bx = Math.min(Math.max(2, cx - w / 2), W - w - 2)
              const by = acima ? yRef - hh - 6 : yRef + 6
              ctx.fillStyle = fundo
              ctx.beginPath(); (ctx as any).roundRect ? (ctx as any).roundRect(bx, by, w, hh, 4) : ctx.rect(bx, by, w, hh); ctx.fill()
              ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "center"; ctx.textBaseline = "top"
              linhas.forEach((q, i) => ctx.fillText(q, bx + w / 2, by + 4 + i * lh))
              ctx.restore()
            }
            const tick = this.tick()
            const sinal = (v: number, txt: string) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${txt.replace(/^-/, "")}`
            const setaPonta = (ax: number, ay: number, bx: number, by: number) => {
              const ang = Math.atan2(by - ay, bx - ax), k = 7
              ctx.beginPath(); ctx.moveTo(bx, by)
              ctx.lineTo(bx - k * Math.cos(ang - 0.5), by - k * Math.sin(ang - 0.5)); ctx.moveTo(bx, by)
              ctx.lineTo(bx - k * Math.cos(ang + 0.5), by - k * Math.sin(ang + 0.5)); ctx.stroke()
            }
            // Linha de (x1,y1) a (x2,y2), prolongada para a direita (raio) ou para os dois lados (alargada).
            const linha = (x1: number, y1: number, x2: number, y2: number, ext: "nao" | "esq" | "dir" | "ambos") => {
              let ax = x1, ay = y1, bx = x2, by = y2
              if (ext !== "nao" && x2 !== x1) {
                const m = (y2 - y1) / (x2 - x1)
                const dir = x2 >= x1 ? 1 : -1
                if (ext === "dir" || ext === "ambos") { bx = dir > 0 ? W : 0; by = y1 + m * (bx - x1) }
                if (ext === "esq" || ext === "ambos") { ax = dir > 0 ? 0 : W; ay = y1 + m * (ax - x1) }
              }
              ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
            }
            const fonteDe = (d: Desenho, base = 12) => `${d.italico ? "italic " : ""}${d.negrito === false ? "400" : "600"} ${d.tamTexto ?? base}px ui-sans-serif, system-ui`
            const ponta = (ax: number, ay: number, bx: number, by: number) => {
              const ang = Math.atan2(by - ay, bx - ax), k = 9 + (ctx.lineWidth || 1.5)
              ctx.save(); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(bx, by)
              ctx.lineTo(bx - k * Math.cos(ang - 0.45), by - k * Math.sin(ang - 0.45))
              ctx.lineTo(bx - k * Math.cos(ang + 0.45), by - k * Math.sin(ang + 0.45))
              ctx.closePath(); ctx.fill(); ctx.restore()
            }
            // Texto num desenho qualquer (TV: separador «Texto» de linhas, retângulos e formas), com
            // alinhamento horizontal/vertical, fundo e borda.
            const textoEm = (d: Desenho, txt: string, x1: number, y1: number, x2: number, y2: number, linhaInclinada: boolean) => {
              if (!txt) return
              ctx.save(); ctx.setLineDash([])
              ctx.font = fonteDe(d)
              const aH = d.alH ?? "centro", aV = d.alV ?? (linhaInclinada ? "cima" : "meio")
              const l = Math.min(x1, x2), r = Math.max(x1, x2), t = Math.min(y1, y2), b = Math.max(y1, y2)
              let px = aH === "esq" ? l + 4 : aH === "dir" ? r - 4 : (l + r) / 2
              let py = aV === "cima" ? t - 6 : aV === "baixo" ? b + 6 : (t + b) / 2
              if (linhaInclinada) {
                const f = aH === "esq" ? 0.08 : aH === "dir" ? 0.92 : 0.5
                px = x1 + (x2 - x1) * f; py = y1 + (y2 - y1) * f + (aV === "cima" ? -6 : aV === "baixo" ? 6 : 0)
              } else if (!linhaInclinada && aV !== "meio") { py = aV === "cima" ? t + 4 : b - 4 }
              ctx.textAlign = aH === "esq" ? "left" : aH === "dir" ? "right" : "center"
              ctx.textBaseline = linhaInclinada ? (aV === "cima" ? "bottom" : aV === "baixo" ? "top" : "middle") : aV === "cima" ? "top" : aV === "baixo" ? "bottom" : "middle"
              const linhas = txt.split("\n"), lh = (d.tamTexto ?? 12) + 3
              const larg = Math.max(...linhas.map((q) => ctx.measureText(q).width))
              const alt = linhas.length * lh
              const bx = ctx.textAlign === "left" ? px : ctx.textAlign === "right" ? px - larg : px - larg / 2
              const by0 = ctx.textBaseline === "top" ? py : ctx.textBaseline === "bottom" ? py - alt : py - alt / 2
              if (d.fundoTexto || d.bordaTexto) {
                if (d.fundoTexto) { ctx.fillStyle = d.fundoTexto; ctx.fillRect(bx - 5, by0 - 3, larg + 10, alt + 6) }
                if (d.bordaTexto) { ctx.strokeStyle = d.bordaTexto; ctx.lineWidth = 1; ctx.strokeRect(bx - 5, by0 - 3, larg + 10, alt + 6) }
              }
              ctx.fillStyle = d.corTexto ?? d.cor ?? COR
              ctx.textBaseline = "top"
              linhas.forEach((q, i) => ctx.fillText(q, px, by0 + i * lh))
              ctx.restore()
            }
            // Estatísticas das linhas (TV «Stats»): intervalo de preço, %, velas, tempo, distância e ângulo.
            const estatisticas = (d: Desenho, a: { t: number; p: number }, b: { t: number; p: number }, x1: number, y1: number, x2: number, y2: number) => {
              const quais = d.estat ?? (d.tipo === "infolinha" ? ["preco", "pct", "barras", "data", "ang"] as const : [])
              if (!quais.length || (!d.estatSempre && this.selecionado !== d.id && d.tipo !== "infolinha")) return
              const partes: string[] = []
              const dif = b.p - a.p
              if (quais.includes("preco")) partes.push(`${dif >= 0 ? "+" : ""}${fmt(dif)}`)
              if (quais.includes("pct") && a.p) partes.push(`${dif >= 0 ? "+" : ""}${((dif / a.p) * 100).toFixed(2)}%`)
              const velas = this.velasEntre?.(a.t, b.t) ?? null
              if (quais.includes("barras") && velas != null) partes.push(`${velas} velas`)
              if (quais.includes("data")) { const s2 = Math.abs(b.t - a.t); const dd = Math.floor(s2 / 86400), hh = Math.floor((s2 % 86400) / 3600), mm = Math.floor((s2 % 3600) / 60); partes.push(dd ? `${dd}d ${hh}h` : hh ? `${hh}h ${mm}m` : `${mm}m`) }
              if (quais.includes("dist")) partes.push(`${Math.round(Math.hypot(x2 - x1, y2 - y1))} px`)
              if (quais.includes("ang")) partes.push(`${(Math.atan2(y1 - y2, x2 - x1) * 180 / Math.PI).toFixed(1)}°`)
              if (!partes.length || d.tipo === "infolinha") { if (d.tipo !== "infolinha" || !d.estat) return }
              ctx.save(); ctx.setLineDash([]); ctx.font = "11px ui-sans-serif, system-ui"
              const txt = partes.join("  ·  ")
              etiqueta(txt, Math.min(Math.max(4, x2 + 8), W - ctx.measureText(txt).width - 12), y2 + (y2 >= y1 ? 20 : -6), "rgba(19,23,34,0.9)")
              ctx.restore()
            }
            const decorar = (d: Desenho) => {
              const ps = pontosDe(d)
              if (LINHAS_TV.has(d.tipo) && ps.length >= 2) {
                const [a, b] = ps, x1 = x(a.t), x2 = x(b.t), y1 = y(a.p), y2 = y(b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) return
                ctx.fillStyle = d.cor ?? COR
                if (d.pIni === "seta") ponta(x2, y2, x1, y1)
                if (d.pFim === "seta" && d.tipo !== "seta") ponta(x1, y1, x2, y2)
                if (d.meio) { ctx.beginPath(); ctx.arc((x1 + x2) / 2, (y1 + y2) / 2, 3.5, 0, Math.PI * 2); ctx.fill() }
                if (d.rotulo) textoEm(d, d.rotulo, x1, y1, x2, y2, true)
                estatisticas(d, a, b, x1, y1, x2, y2)
                return
              }
              if (d.tipo === "texto") return
              if (!d.rotulo && !(d.meio && d.tipo === "retangulo")) return
              const xs = ps.map((q) => x(q.t)).filter((v): v is number => v != null)
              const ys = ps.map((q) => y(q.p)).filter((v): v is number => v != null)
              if (!xs.length || !ys.length) return
              const l = Math.min(...xs), r = Math.max(...xs, l + 1), t = Math.min(...ys), b = Math.max(...ys)
              if (d.meio && d.tipo === "retangulo") { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = d.cor ?? COR; ctx.beginPath(); ctx.moveTo(l, (t + b) / 2); ctx.lineTo(d.ext === "dir" || d.ext === "ambos" ? W : r, (t + b) / 2); ctx.stroke(); ctx.restore() }
              if (d.rotulo) textoEm(d, d.rotulo, l, t, r, b, false)
            }
            for (const d of todos) {
              const cor = d.cor ?? COR
              ctx.lineWidth = d.w ?? 1.5
              ctx.setLineDash(d === this.provisorio ? [4, 4] : tracoDe(d))
              ctx.strokeStyle = cor; ctx.fillStyle = cor
              if (d !== this.provisorio) {
                // Pegas e área para selecionar (em píxeis).
                const anc = ANCORADOS.has(d.tipo)
                const ps = pontosDe(d).map((q) => (anc ? [q.t * W, q.p * H] : [d.tipo === "horizontal" ? W / 2 : x(q.t), d.tipo === "vertical" ? H / 2 : y(q.p)]) as [number | null, number | null])
                if (ps.every(([a, b]) => a != null && b != null)) {
                  const g: Geo = { pts: ps as Array<[number, number]>, caixa: CAIXA.has(d.tipo) }
                  if (d.tipo === "horizontal" || d.tipo === "raioh" || d.tipo === "cruz") g.linhaH = ps[0][1] as number
                  if (d.tipo === "raioh") g.desdeX = ps[0][0] as number
                  if (d.tipo === "vertical" || d.tipo === "cruz") g.linhaV = ps[0][0] as number
                  if (d.tipo === "longa" || d.tipo === "curta") {
                    // Caixote: da entrada até ao tempo do alvo (mínimo 120 px); pegas na aresta esquerda e à direita da entrada.
                    const [[x1, ye], [, ys], [x2r, ya]] = g.pts
                    const x2 = Math.abs(x2r - x1) > 20 ? x2r : x1 + 120
                    g.pts = [[x1, ye], [x2, ys], [x2, ya], [x1, ya]]
                    g.pegas = pegasDe(d, g.pts, { x1, x2, ye, ys, ya })
                  } else g.pegas = pegasDe(d, g.pts)
                  this.geo.set(d.id, g)
                }
              }
              if ("pts" in d) { desenharExtra(d, { ...ajudas, cor }); ctx.lineWidth = d.w ?? 1.5; decorar(d); continue }
              if (d.tipo === "horizontal") {
                const yy = y(d.p); if (yy == null) continue
                ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke()
              } else if (d.tipo === "vertical") {
                const xx = x(d.t); if (xx == null) continue
                ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, H); ctx.stroke()
              } else if (d.tipo === "tendencia" || d.tipo === "raio" || d.tipo === "alargada" || d.tipo === "seta") {
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                linha(x1, y1, x2, y2, d.ext ?? (d.tipo === "raio" ? "dir" : d.tipo === "alargada" ? "ambos" : "nao"))
                if (d.tipo === "seta" && d.pFim !== "normal") {
                  const ang = Math.atan2(y2 - y1, x2 - x1), k = 10
                  ctx.beginPath(); ctx.moveTo(x2, y2)
                  ctx.lineTo(x2 - k * Math.cos(ang - 0.45), y2 - k * Math.sin(ang - 0.45))
                  ctx.lineTo(x2 - k * Math.cos(ang + 0.45), y2 - k * Math.sin(ang + 0.45))
                  ctx.closePath(); ctx.fill()
                }
              } else if (d.tipo === "retangulo") {
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                const rl = d.ext === "esq" || d.ext === "ambos" ? 0 : Math.min(x1, x2)
                const rr2 = d.ext === "dir" || d.ext === "ambos" ? W : Math.max(x1, x2)
                ctx.globalAlpha = d.opac ?? 0.12
                if (d.fundo) ctx.fillStyle = d.fundo
                ctx.fillRect(rl, Math.min(y1, y2), rr2 - rl, Math.abs(y2 - y1))
                ctx.globalAlpha = 1
                ctx.strokeRect(rl, Math.min(y1, y2), rr2 - rl, Math.abs(y2 - y1))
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
                // Retração de Fibonacci com os níveis do próprio desenho (definições), fundo entre níveis,
                // prolongar, inverter e preços/rótulos — como no TradingView.
                const x1 = x(d.a.t), x2 = x(d.b.t), ya = y(d.a.p), yb = y(d.b.p)
                if (x1 == null) continue
                if (x2 != null && ya != null && yb != null) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x1, ya); ctx.lineTo(x2, yb); ctx.stroke(); ctx.setLineDash(tracoDe(d)) }
                const [pa, pb] = d.inv ? [d.b.p, d.a.p] : [d.a.p, d.b.p]
                const ext = d.ext ?? "dir"
                const xe = Math.min(x1, x2 ?? x1), xd = Math.max(x1, x2 ?? x1)
                const ini = ext === "esq" || ext === "ambos" ? 0 : xe
                const fim = ext === "dir" || ext === "ambos" ? W : xd
                const ns = niveisDe(d).map((n) => { const preco = pb - (pb - pa) * n.v; return { ...n, preco, yy: y(preco) } })
                const op = d.opac ?? 0.06
                if (op > 0) for (let i = 0; i < ns.length - 1; i++) {
                  const n1 = ns[i], n2 = ns[i + 1]
                  if (n1.yy == null || n2.yy == null) continue
                  ctx.globalAlpha = op; ctx.fillStyle = n2.cor
                  ctx.fillRect(ini, Math.min(n1.yy, n2.yy), fim - ini, Math.abs(n2.yy - n1.yy))
                  ctx.globalAlpha = 1
                }
                for (const n of ns) {
                  if (n.yy == null) continue
                  ctx.strokeStyle = n.cor; ctx.fillStyle = n.cor
                  ctx.beginPath(); ctx.moveTo(ini, n.yy); ctx.lineTo(fim, n.yy); ctx.stroke()
                  const partes = [d.semRotulos ? "" : rotuloNivel(n.v, d.nivPct), d.semPrecos ? "" : `(${fmt(n.preco).replace(/0+$/, "").replace(/\.$/, "")})`].filter(Boolean)
                  if (partes.length) ctx.fillText(partes.join(" "), (ext === "esq" || ext === "ambos" ? Math.max(4, xe) : xe) + 4, n.yy - 3)
                }
              } else if (d.tipo === "regua") {
                // Régua (TV «Date and price range»/medir): setas de preço e de tempo e a etiqueta
                // «diferença (%) ticks» / «N velas, duração» / volume, centrada por baixo (ou por cima).
                const x1 = x(d.a.t), x2 = x(d.b.t), y1 = y(d.a.p), y2 = y(d.b.p)
                if (x1 == null || x2 == null || y1 == null || y2 == null) continue
                const sobe = d.b.p >= d.a.p
                const corR = d.cor && d.cor !== COR ? d.cor : sobe ? "#2962FF" : "#F23645"
                ctx.globalAlpha = d.opac ?? 0.15; ctx.fillStyle = d.fundo ?? corR
                ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
                ctx.globalAlpha = 1; ctx.strokeStyle = corR; ctx.setLineDash([])
                const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
                ctx.beginPath(); ctx.moveTo(mx, y1); ctx.lineTo(mx, y2); ctx.moveTo(x1, my); ctx.lineTo(x2, my); ctx.stroke()
                if (Math.abs(y2 - y1) > 8) setaPonta(mx, y1, mx, y2)
                if (Math.abs(x2 - x1) > 8) setaPonta(x1, my, x2, my)
                const v = variacao(d.a.p, d.b.p, tick)
                const velas = this.velasEntre?.(d.a.t, d.b.t) ?? null
                const dirT = d.b.t >= d.a.t ? 1 : -1
                const linhasR = [
                  `${sinal(v.dif, fmt(v.dif))} (${sinal(v.pct, v.pct.toFixed(2))}%) ${sinal(v.ticks, String(v.ticks))}`,
                  `${velas != null ? `${dirT * velas} velas, ` : ""}${dirT < 0 ? "−" : ""}${fmtDuracao(d.b.t - d.a.t)}`,
                ]
                const i1 = this.indice(Math.min(d.a.t, d.b.t)), i2 = this.indice(Math.max(d.a.t, d.b.t))
                if (i1 != null && i2 != null) {
                  const vol = this.cacheDados.slice(Math.max(0, Math.round(i1)), Math.round(i2) + 1).reduce((acc: number, c: any) => acc + (Number(c.volume) || 0), 0)
                  if (vol > 0) linhasR.push(`Vol ${vol >= 1e9 ? `${(vol / 1e9).toFixed(2)}B` : vol >= 1e6 ? `${(vol / 1e6).toFixed(2)}M` : vol >= 1e3 ? `${(vol / 1e3).toFixed(2)}K` : vol.toFixed(0)}`)
                }
                caixaCentro(linhasR, mx, sobe ? Math.min(y1, y2) : Math.max(y1, y2), sobe, corR)
              } else if (d.tipo === "longa" || d.tipo === "curta") {
                // Posição longa/curta à TradingView: conta, risco (% ou valor), quantidade, P&L no alvo e
                // no stop, R:R, cores de lucro/perda e modo compacto (definições → «Entradas»).
                const x1 = x(d.a.t), x2r = x(d.c.t), ye = y(d.a.p), ys = y(d.b.p), ya = y(d.c.p)
                if (x1 == null || ye == null || ys == null || ya == null) continue
                const x2 = x2r != null && Math.abs(x2r - x1) > 20 ? x2r : x1 + 120
                const l = Math.min(x1, x2), w = Math.abs(x2 - x1)
                const op = d.opac ?? 0.22
                ctx.globalAlpha = op
                ctx.fillStyle = d.corLucro ?? "#089981"; ctx.fillRect(l, Math.min(ye, ya), w, Math.abs(ya - ye))
                ctx.fillStyle = d.corPerda ?? "#F23645"; ctx.fillRect(l, Math.min(ye, ys), w, Math.abs(ys - ye))
                ctx.globalAlpha = 1
                ctx.strokeStyle = "#787B86"; ctx.beginPath(); ctx.moveTo(l, ye); ctx.lineTo(l + w, ye); ctx.stroke()
                const k = contasPosicao(d, d.a.p, d.b.p, d.c.p)
                const din = (v: number) => v.toLocaleString("pt-PT", { maximumFractionDigits: 2 })
                // Etiquetas como no TV: «Alvo: distância (%) ticks, Valor» por cima do lucro, «Stop: …» por
                // baixo da perda e, no meio, o P&L em aberto, a quantidade e o rácio risco/retorno.
                const va = variacao(d.a.p, d.c.p, tick), vs = variacao(d.a.p, d.b.p, tick)
                const abs = (n: number) => fmt(Math.abs(n))
                const txtAlvo = d.compacto ? `${abs(va.dif)} (${Math.abs(va.pct).toFixed(2)}%)` : `Alvo: ${abs(va.dif)} (${Math.abs(va.pct).toFixed(2)}%) ${Math.abs(va.ticks)}, Valor: ${din(k.ganho)}`
                const txtStop = d.compacto ? `${abs(vs.dif)} (${Math.abs(vs.pct).toFixed(2)}%)` : `Stop: ${abs(vs.dif)} (${Math.abs(vs.pct).toFixed(2)}%) ${Math.abs(vs.ticks)}, Valor: ${din(k.emRisco)}`
                const cx = l + w / 2, longa = d.tipo === "longa"
                const topoA = longa ? Math.min(ya, ye) : Math.max(ya, ye), baseS = longa ? Math.max(ys, ye) : Math.min(ys, ye)
                caixaCentro([txtAlvo], cx, topoA, longa, d.corLucro ?? "#089981")
                caixaCentro([txtStop], cx, baseS, !longa, d.corPerda ?? "#F23645")
                const fechos = this.cacheDados
                const ult = fechos.length ? Number(fechos[fechos.length - 1].close ?? fechos[fechos.length - 1].value) : NaN
                const aberto = Number.isFinite(ult) && fechos.length && Number(fechos[fechos.length - 1].time) >= d.a.t ? (ult - d.a.p) * k.qtd * (longa ? 1 : -1) : 0
                const qtdTxt = k.qtd >= 100 ? String(Math.round(k.qtd)) : k.qtd.toFixed(k.qtd >= 1 ? 2 : 4)
                const rrTxt = k.rr == null ? "—" : k.rr.toFixed(2)
                if (d.compacto) caixaCentro([`R:R ${rrTxt}`], cx, ye - 11, false, "#434651")
                else if (this.selecionado === d.id || d === this.provisorio) caixaCentro([`P&L em aberto: ${din(aberto)}, Qtd: ${qtdTxt}`, `Rácio risco/retorno: ${rrTxt}`], cx, ye - 22, false, "#434651")
              } else if (d.tipo === "texto") {
                const xx = x(d.a.t), yy = y(d.a.p)
                if (xx == null || yy == null) continue
                ctx.font = fonteDe(d)
                const linhasT = d.texto.split("\n"), lhT = (d.tamTexto ?? 12) + 3
                if (d.fundoTexto || d.bordaTexto) {
                  const lg = Math.max(...linhasT.map((q) => ctx.measureText(q).width))
                  if (d.fundoTexto) { ctx.fillStyle = d.fundoTexto; ctx.fillRect(xx - 5, yy - lhT - 1, lg + 10, linhasT.length * lhT + 6) }
                  if (d.bordaTexto) { ctx.strokeStyle = d.bordaTexto; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeRect(xx - 5, yy - lhT - 1, lg + 10, linhasT.length * lhT + 6) }
                }
                ctx.fillStyle = d.corTexto ?? cor
                linhasT.forEach((q, i) => ctx.fillText(q, xx, yy + i * lhT))
                ctx.font = "11px ui-sans-serif, system-ui"
              }
              decorar(d)
            }
            ctx.setLineDash([])
            // Pegas do desenho selecionado.
            const g = this.selecionado ? this.geo.get(this.selecionado) : null
            if (g) {
              ctx.lineWidth = 1.5
              for (const q of g.pegas ?? g.pts.map(([a, b]) => ({ x: a, y: b }))) {
                ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, Math.PI * 2)
                ctx.fillStyle = "#131722"; ctx.fill(); ctx.strokeStyle = "#D2A63C"; ctx.stroke()
              }
            }
          })
        },
      }),
    }]
  }
}

type Icone = (p: { className?: string }) => React.ReactElement
const ic = (C: unknown) => C as Icone

/** Nome e ícone de cada ferramenta. */
const INFO: Record<FerramentaDesenho, [string, Icone]> = {
  tendencia: ["Linha de tendência", ic(TrendingUp)],
  seta: ["Seta", ic(ArrowUpRight)],
  raio: ["Raio", ic(MoveRight)],
  infolinha: ["Linha de informação (distância, velas, ângulo)", ic(Info)],
  alargada: ["Linha estendida", ic(Slash)],
  angulo: ["Ângulo de tendência", ic(TriangleRight)],
  horizontal: ["Linha horizontal", ic(Minus)],
  raioh: ["Raio horizontal", ic(ArrowLeftRight)],
  vertical: ["Linha vertical", VerticalIcone],
  cruz: ["Linha cruzada", ic(Crosshair)],
  canal: ["Canal paralelo", CanalIcone],
  regressao: ["Tendência de regressão", ic(Activity)],
  topoplano: ["Topo plano", ic(Baseline)],
  fundoplano: ["Fundo plano", ic(Baseline)],
  canaldisjunto: ["Canal disjunto", CanalIcone],
  vwap: ["VWAP ancorado", ic(AudioWaveform)],
  fibo: ["Retração de Fibonacci", FiboIcone],
  fiboext: ["Extensão de Fibonacci pela tendência", FiboIcone],
  fibocanal: ["Canal de Fibonacci", CanalIcone],
  fibotempo: ["Zonas temporais de Fibonacci", ic(CalendarRange)],
  fibotempotend: ["Tempo de Fibonacci pela tendência", ic(CalendarRange)],
  fibocirculos: ["Círculos de Fibonacci", ic(Orbit)],
  fiboespiral: ["Espiral de Fibonacci", ic(Shell)],
  fiboarcos: ["Arcos de velocidade e resistência de Fibonacci", ic(Radius)],
  fibofan: ["Leque de velocidade e resistência de Fibonacci", ic(Workflow)],
  fibocunha: ["Cunha de Fibonacci", ic(PieChart)],
  pitchfork: ["Forcado (Andrews)", ic(GitFork)],
  schiff: ["Forcado de Schiff", ic(GitFork)],
  schiffmod: ["Forcado de Schiff modificado", ic(GitFork)],
  pitchforkint: ["Forcado interno", ic(GitFork)],
  pitchfan: ["Leque de forcado (pitchfan)", ic(Workflow)],
  ganncaixa: ["Caixa de Gann", ic(Grid3x3)],
  gannquadrado: ["Quadrado de Gann", ic(Hash)],
  gannquadradofixo: ["Quadrado de Gann fixo", ic(Hash)],
  gannfan: ["Leque de Gann", ic(Workflow)],
  xabcd: ["Padrão XABCD", ic(Waves)],
  cypher: ["Padrão Cypher", ic(Waves)],
  abcd: ["Padrão ABCD", ic(Waves)],
  triangulopad: ["Padrão de triângulo", ic(Triangle)],
  tresimpulsos: ["Três impulsos (three drives)", ic(Waves)],
  ombros: ["Cabeça e ombros", ic(Waves)],
  elliott5: ["Onda de impulso de Elliott (12345)", ic(Route)],
  elliottabc: ["Onda corretiva de Elliott (ABC)", ic(Route)],
  elliotttri: ["Onda triângulo de Elliott (ABCDE)", ic(Route)],
  elliottwxy: ["Dupla combinação de Elliott (WXY)", ic(Route)],
  elliottwxyxz: ["Tripla combinação de Elliott (WXYXZ)", ic(Route)],
  ciclicas: ["Linhas cíclicas", ic(Grid3x3)],
  ciclostempo: ["Ciclos de tempo", ic(Orbit)],
  senoide: ["Linha senoidal", ic(AudioWaveform)],
  longa: ["Posição comprada (entrada, stop, alvo)", ic(TrendingUp)],
  curta: ["Posição vendida (entrada, stop, alvo)", ic(TrendingDown)],
  previsao: ["Previsão", ic(TrendingUp)],
  padraobarras: ["Padrão de barras (copia um movimento)", ic(BarChart3)],
  ghostfeed: ["Velas fantasma (projeção; duplo clique acaba)", ic(Ghost)],
  projecao: ["Projeção", ic(Spline)],
  intervalopreco: ["Intervalo de preços", ic(ArrowUpDown)],
  intervalodatas: ["Intervalo de datas", ic(ArrowLeftRight)],
  regua: ["Intervalo de data e preço", ic(Ruler)],
  perfilvolume: ["Perfil de volume de intervalo fixo", ic(ChartNoAxesColumn)],
  setor: ["Setor", ic(PieChart)],
  pincel: ["Pincel (arrastar)", ic(Brush)],
  marcador: ["Marcador (arrastar)", ic(Highlighter)],
  retangulo: ["Retângulo", ic(Square)],
  retrodado: ["Retângulo rodado", ic(RectangleHorizontal)],
  circulo: ["Círculo", ic(Circle)],
  elipse: ["Elipse", ic(Circle)],
  triangulo: ["Triângulo", ic(Triangle)],
  arco: ["Arco", ic(Spline)],
  curva: ["Curva", ic(Spline)],
  curvadupla: ["Curva dupla", ic(Spline)],
  caminho: ["Caminho (duplo clique acaba)", ic(Route)],
  polilinha: ["Polilinha (duplo clique acaba)", ic(PenLine)],
  texto: ["Texto", ic(Type)],
  textoancorado: ["Texto ancorado (fixo no ecrã)", ic(Type)],
  nota: ["Nota", ic(StickyNote)],
  notapreco: ["Nota de preço", ic(Tag)],
  notaancorada: ["Nota ancorada (fixa no ecrã)", ic(StickyNote)],
  balao: ["Balão de fala (callout)", ic(MessageSquare)],
  comentario: ["Comentário", ic(MessageCircle)],
  etiquetapreco: ["Etiqueta de preço", ic(Tag)],
  placa: ["Placa (signpost)", ic(Signpost)],
  pin: ["Pin", ic(MapPin)],
  tabela: ["Tabela (colunas com |, linhas com ;)", ic(Table)],
  ideia: ["Ideia", ic(Lightbulb)],
  marcadorseta: ["Marcador de seta", ic(ArrowUpRight)],
  setaesq: ["Seta para a esquerda", ic(ArrowBigLeft)],
  setadir: ["Seta para a direita", ic(ArrowBigRight)],
  setacima: ["Seta para cima", ic(ArrowBigUp)],
  setabaixo: ["Seta para baixo", ic(ArrowBigDown)],
  bandeira: ["Bandeira", ic(Flag)],
  icone: ["Ícone", ic(Smile)],
  sticker: ["Sticker", ic(Sticker)],
}

const GRUPOS: Array<{ nome: string; itens: FerramentaDesenho[]; secoes?: Array<[string, number]> }> = [
  { nome: "Linhas de tendência", itens: ["tendencia", "seta", "raio", "infolinha", "alargada", "angulo", "horizontal", "raioh", "vertical", "cruz", "canal", "regressao", "topoplano", "fundoplano", "canaldisjunto", "vwap"],
    secoes: [["Linhas", 0], ["Canais", 10], ["Volume ancorado", 15]] },
  { nome: "Gann e Fibonacci", itens: ["fibo", "fiboext", "fibocanal", "fibotempo", "fibotempotend", "fibocirculos", "fiboespiral", "fiboarcos", "fibofan", "fibocunha", "pitchfork", "schiff", "schiffmod", "pitchforkint", "pitchfan", "ganncaixa", "gannquadrado", "gannquadradofixo", "gannfan"],
    secoes: [["Fibonacci", 0], ["Forcados", 10], ["Gann", 15]] },
  { nome: "Padrões", itens: ["xabcd", "cypher", "abcd", "triangulopad", "tresimpulsos", "ombros", "elliott5", "elliottabc", "elliotttri", "elliottwxy", "elliottwxyxz", "ciclicas", "ciclostempo", "senoide"],
    secoes: [["Padrões", 0], ["Ondas de Elliott", 6], ["Ciclos", 11]] },
  { nome: "Previsão e medição", itens: ["longa", "curta", "previsao", "padraobarras", "ghostfeed", "projecao", "intervalopreco", "intervalodatas", "regua", "perfilvolume", "setor"],
    secoes: [["Previsão", 0], ["Medição", 6]] },
  { nome: "Formas geométricas", itens: ["pincel", "marcador", "retangulo", "retrodado", "circulo", "elipse", "triangulo", "arco", "curva", "curvadupla", "caminho", "polilinha"],
    secoes: [["Pincéis", 0], ["Formas", 2]] },
  { nome: "Anotações", itens: ["texto", "textoancorado", "nota", "notapreco", "notaancorada", "balao", "comentario", "etiquetapreco", "placa", "pin", "tabela", "ideia", "marcadorseta", "setaesq", "setadir", "setacima", "setabaixo", "bandeira"],
    secoes: [["Texto e notas", 0], ["Marcadores", 12]] },
]

/** Ícones, autocolantes e emojis (grupo 8). */
const ICONES = ["★", "✓", "✗", "⚠", "⚑", "♦", "●", "▲", "▼", "◆", "⬆", "⬇", "➜", "↗", "↘", "⟲", "$", "€", "%", "∞"]
const EMOJIS = ["🚀", "🔥", "🎯", "💰", "💎", "📈", "📉", "⏰", "⚡", "🐂", "🐻", "👀", "✅", "❌", "⚠️", "💡", "🧠", "🏆", "📌", "🛑", "🟢", "🔴", "🟡", "🤑"]
const STICKERS = ["🚀", "🐂", "🐻", "💎", "🔥", "🏆", "🎯", "🤑", "😱", "🥳", "🙌", "👑"]

type ModoCursor = "mira" | "ponto" | "seta" | "demo" | "magico" | "borracha"
const CURSORES: Array<[ModoCursor, string, Icone]> = [
  ["mira", "Mira", ic(Crosshair)],
  ["ponto", "Ponto", ic(Dot)],
  ["seta", "Seta", ic(MousePointer2)],
  ["demo", "Demonstração", ic(Presentation)],
  ["magico", "Mágico (rasto)", ic(Sparkles)],
  ["borracha", "Borracha (apaga ao clicar)", ic(Eraser)],
]

const TFS = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"]
const ALERTAVEIS = new Set(["horizontal", "raioh", "etiquetapreco", "notapreco", "tendencia", "raio", "alargada", "infolinha"])
const CHAVE_MODELOS = "mtmcharts_modelos"
type Modelos = Record<string, Array<{ nome: string; cor?: string; w?: number; tr?: boolean }>>
const CHAVE_FAVORITAS = "mtmcharts_favoritas"
const CHAVE_FAV_POS = "mtmcharts_favoritas_pos"
const lerFavoritas = (): FerramentaDesenho[] => { try { const v = JSON.parse(localStorage.getItem(CHAVE_FAVORITAS) ?? "[]"); return Array.isArray(v) ? v : [] } catch { return [] } }
const lerModelos = (): Modelos => { try { return JSON.parse(localStorage.getItem(CHAVE_MODELOS) ?? "{}") ?? {} } catch { return {} } }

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

/** Que desenho (e que pega) está debaixo do rato; o de cima ganha. */
function acertar(geo: Map<string, Geo>, ordem: string[], selecionado: string | null, px: number, py: number): { id: string; pega: string | null; cur?: string } | null {
  if (selecionado) {
    const g = geo.get(selecionado)
    if (g && g.linhaH == null && g.linhaV == null) {
      // A pega mais perto (≤ 8 px), para as dos cantos e das arestas não se roubarem umas às outras.
      let melhor: Pega | null = null, dm = 8
      for (const q of g.pegas ?? []) { const dd = Math.hypot(q.x - px, q.y - py); if (dd <= dm) { dm = dd; melhor = q } }
      if (melhor) return { id: selecionado, pega: melhor.chave, cur: melhor.cur }
    }
  }
  for (let i = ordem.length - 1; i >= 0; i--) {
    const g = geo.get(ordem[i]); if (!g) continue
    if (g.linhaH != null && Math.abs(py - g.linhaH) <= 5 && (g.desdeX == null || px >= g.desdeX - 5)) return { id: ordem[i], pega: null }
    if (g.linhaV != null && Math.abs(px - g.linhaV) <= 5) return { id: ordem[i], pega: null }
    if (g.linhaH != null || g.linhaV != null) continue
    if (g.pts.length === 1) { if (Math.hypot(g.pts[0][0] - px, g.pts[0][1] - py) <= 16) return { id: ordem[i], pega: null }; continue }
    if (g.caixa) {
      const xs = g.pts.map((q) => q[0]), ys = g.pts.map((q) => q[1])
      if (px >= Math.min(...xs) - 4 && px <= Math.max(...xs) + 4 && py >= Math.min(...ys) - 4 && py <= Math.max(...ys) + 4) return { id: ordem[i], pega: null }
    }
    for (let k = 1; k < g.pts.length; k++) {
      if (distSegmento(px, py, g.pts[k - 1][0], g.pts[k - 1][1], g.pts[k][0], g.pts[k][1]) <= 6) return { id: ordem[i], pega: null }
    }
  }
  return null
}

/** Os canvas do gráfico têm cursor próprio; uma regra por atributo sobrepõe-se (mão, mover, redimensionar). */
function garantirEstiloCursor() {
  if (typeof document === "undefined" || document.getElementById("mtm-cursor-desenho")) return
  const st = document.createElement("style")
  st.id = "mtm-cursor-desenho"
  st.textContent = ["pointer", "move", "ns-resize", "ew-resize", "nwse-resize", "nesw-resize"]
    .map((c) => `[data-cursor-desenho="${c}"], [data-cursor-desenho="${c}"] canvas { cursor: ${c} !important; }`).join("\n")
  document.head.appendChild(st)
}

let instancias = 0

export default function DesenhosGrafico({ chart, serie, symbol, tf = "", onOcultar }: {
  chart: any; serie: any; symbol: string; tf?: string
  /** Ocultar indicadores e posições/ordens (o gráfico trata deles). */
  onOcultar?: (o: { indicadores: boolean; posicoes: boolean }) => void
}) {
  const [desenhos, setDesenhos] = useState<Desenho[]>([])
  const [ferramenta, setFerramenta] = useState<FerramentaDesenho | null>(null)
  const [pontos, setPontos] = useState<PontoDesenho[]>([])
  const [rato, setRato] = useState<PontoDesenho | null>(null)
  const [visiveis, setVisiveis] = useState(true)
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [defsDesenho, setDefsDesenho] = useState<string | null>(null)
  const [aberto, setAberto] = useState<number | "cursores" | "icones" | "ocultar" | null>(null)
  const [ultimo, setUltimo] = useState<number[]>(() => GRUPOS.map(() => 0))
  const [ima, setIma] = useState<"nao" | "fraco" | "forte">("nao")
  const [manter, setManter] = useState(false)
  const [bloqueado, setBloqueado] = useState(false)
  const [cursor, setCursor] = useState<ModoCursor>("mira")
  const [especial, setEspecial] = useState<"medir" | "zoom" | null>(null)
  const [medicao, setMedicao] = useState<Desenho | null>(null)
  const [simbolo, setSimbolo] = useState<string>("★")
  const [sincronizar, setSincronizar] = useState(true)
  const [arvore, setArvore] = useState(false)
  const [ocultos, setOcultos] = useState({ indicadores: false, posicoes: false })
  const [menuDesenho, setMenuDesenho] = useState<"modelos" | "tfs" | null>(null)
  /** Botão direito num desenho (16/12, como o TradingView). */
  const [menuCtx, setMenuCtx] = useState<{ x: number; y: number; id: string; preco: number | null; sub: "modelo" | "ordem" | "tfs" | null } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [favoritas, setFavoritas] = useState<FerramentaDesenho[]>([])
  // Estrela da barra lateral (como no TV): mostra ou esconde a barra de favoritos.
  const [barraFav, setBarraFav] = useState(true)
  // No telemóvel a barra de desenhos (≈24 botões) tapava o lado esquerdo do gráfico: fica recolhida num
  // só botão, abre com um toque e volta a recolher quando se escolhe uma ferramenta (17/12, Ricardo).
  const [eTlm, setETlm] = useState(false)
  const [barraTlm, setBarraTlm] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)")
    const ver = () => setETlm(mq.matches)
    ver(); mq.addEventListener("change", ver)
    return () => mq.removeEventListener("change", ver)
  }, [])
  useEffect(() => { if (eTlm && (ferramenta || especial)) { setBarraTlm(false); setAberto(null) } }, [eTlm, ferramenta, especial])
  useEffect(() => { try { setBarraFav(localStorage.getItem("mtmcharts_fav_barra") !== "0") } catch { /* ok */ } }, [])
  const alternarBarraFav = () => {
    const v = !barraFav
    setBarraFav(v)
    try { localStorage.setItem("mtmcharts_fav_barra", v ? "1" : "0") } catch { /* ok */ }
    if (v && !favoritas.length) { setAviso("Ainda não tens favoritos: abre um grupo de ferramentas e toca na estrela ao lado de cada uma."); setTimeout(() => setAviso(null), 4000) }
  }
  const [favPos, setFavPos] = useState<{ x: number; y: number }>({ x: 56, y: 8 })
  const arrastoFav = useRef<{ dx: number; dy: number } | null>(null)
  useEffect(() => {
    setFavoritas(lerFavoritas().filter((f) => f in INFO))
    try { const p = JSON.parse(localStorage.getItem(CHAVE_FAV_POS) ?? "null"); if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) setFavPos(p) } catch { /* sem posição */ }
    const ouvir = (e: StorageEvent) => { if (e.key === CHAVE_FAVORITAS) setFavoritas(lerFavoritas().filter((f) => f in INFO)) }
    window.addEventListener("storage", ouvir)
    return () => window.removeEventListener("storage", ouvir)
  }, [])
  const alternarFavorita = (f: FerramentaDesenho) => {
    setFavoritas((atual) => {
      const nova = atual.includes(f) ? atual.filter((x) => x !== f) : [...atual, f]
      try { localStorage.setItem(CHAVE_FAVORITAS, JSON.stringify(nova)) } catch { /* cheio */ }
      return nova
    })
  }
  const prim = useRef<PrimitivaDesenhos | null>(null)
  const historico = useRef<Desenho[][]>([])
  const refazer = useRef<Desenho[][]>([])
  const zooms = useRef<any[]>([])
  const traco = useRef<Array<PontoDesenho & { x: number; y: number }> | null>(null)
  const eu = useRef(`d${++instancias}`)
  const camada = useRef<HTMLCanvasElement | null>(null)
  const estado = useRef({ desenhos, selecionado, bloqueado, visiveis, ferramenta, cursor, sincronizar, medicao })
  estado.current = { desenhos, selecionado, bloqueado, visiveis, ferramenta, cursor, sincronizar, medicao }

  useEffect(() => { setDesenhos(lerDesenhos(symbol)); setFerramenta(null); setPontos([]); setSelecionado(null); historico.current = [] }, [symbol])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3500); return () => clearTimeout(t) }, [aviso])
  useEffect(() => { onOcultar?.(ocultos) }, [ocultos, onOcultar])

  // Sincronizar desenhos: outros gráficos do mesmo símbolo (neste layout ou noutro separador) relêem.
  useEffect(() => {
    const reler = (sym: string, origem?: string) => {
      if (!estado.current.sincronizar || sym !== symbol || origem === eu.current) return
      setDesenhos(lerDesenhos(symbol))
    }
    const local = (e: Event) => { const d = (e as CustomEvent).detail; reler(d?.symbol, d?.origem) }
    const outro = (e: StorageEvent) => { if (e.key === `mtm_desenhos:${symbol}`) reler(symbol) }
    window.addEventListener("mtm-desenhos", local)
    window.addEventListener("storage", outro)
    return () => { window.removeEventListener("mtm-desenhos", local); window.removeEventListener("storage", outro) }
  }, [symbol])

  const guardar = useCallback((ds: Desenho[]) => {
    guardarDesenhos(symbol, ds)
    if (estado.current.sincronizar) window.dispatchEvent(new CustomEvent("mtm-desenhos", { detail: { symbol, origem: eu.current } }))
  }, [symbol])

  useEffect(() => {
    if (!chart || !serie) return
    const p = new PrimitivaDesenhos(chart)
    serie.attachPrimitive(p as any)
    prim.current = p
    return () => { try { serie.detachPrimitive(p as any) } catch { /* série já removida */ } prim.current = null }
  }, [chart, serie])

  // Cursores: a mira do gráfico some em «ponto», «seta», «demonstração» e «mágico».
  useEffect(() => {
    if (!chart) return
    const linhas = cursor === "mira" || cursor === "borracha"
    try { chart.applyOptions({ crosshair: { vertLine: { visible: linhas, labelVisible: true }, horzLine: { visible: linhas, labelVisible: true } } }) } catch { /* ok */ }
    const el: HTMLElement | null = chart.chartElement?.() ?? null
    if (el) el.dataset.cursorMtm = cursor
  }, [chart, cursor])

  // Camada dos cursores ponto / demonstração / mágico (não apanha cliques).
  useEffect(() => {
    const el: HTMLElement | null = chart?.chartElement?.() ?? null
    const cv = camada.current
    if (!el || !cv || cursor === "mira" || cursor === "seta" || cursor === "borracha") { if (cv) cv.getContext("2d")?.clearRect(0, 0, cv.width, cv.height); return }
    const rasto: Array<{ x: number; y: number; t: number }> = []
    let pos: { x: number; y: number } | null = null
    let raf = 0
    const pintar = () => {
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr) }
      const ctx = cv.getContext("2d"); if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height)
      const agora = performance.now()
      while (rasto.length && agora - rasto[0].t > 600) rasto.shift()
      if (cursor === "magico" && rasto.length > 1) {
        for (let k = 1; k < rasto.length; k++) {
          const a = 1 - (agora - rasto[k].t) / 600
          ctx.strokeStyle = `rgba(233,196,106,${a})`; ctx.lineWidth = 1 + a * 4; ctx.lineCap = "round"
          ctx.beginPath(); ctx.moveTo(rasto[k - 1].x, rasto[k - 1].y); ctx.lineTo(rasto[k].x, rasto[k].y); ctx.stroke()
        }
      }
      if (pos) {
        if (cursor === "ponto" || cursor === "magico") { ctx.fillStyle = "#E9C46A"; ctx.beginPath(); ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2); ctx.fill() }
        if (cursor === "demo") {
          ctx.fillStyle = "rgba(242,54,69,0.25)"; ctx.beginPath(); ctx.arc(pos.x, pos.y, 18, 0, Math.PI * 2); ctx.fill()
          ctx.strokeStyle = "rgba(242,54,69,0.8)"; ctx.lineWidth = 2; ctx.stroke()
        }
      }
      if (rasto.length || cursor !== "magico") raf = requestAnimationFrame(pintar)
    }
    const mexer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pos = { x: e.clientX - r.left, y: e.clientY - r.top }
      rasto.push({ ...pos, t: performance.now() })
      cancelAnimationFrame(raf); raf = requestAnimationFrame(pintar)
    }
    const sair = () => { pos = null; raf = requestAnimationFrame(pintar) }
    el.addEventListener("pointermove", mexer); el.addEventListener("pointerleave", sair)
    return () => { el.removeEventListener("pointermove", mexer); el.removeEventListener("pointerleave", sair); cancelAnimationFrame(raf) }
  }, [chart, cursor])

  // O desenho a meio (do primeiro clique até ao rato) vê-se tracejado.
  const livre = ferramenta != null && CLIQUES[ferramenta] === 0
  const provisorio = ferramenta && pontos.length && (rato || livre)
    ? criarDesenho(ferramenta, rato && ferramenta !== "pincel" && ferramenta !== "marcador" ? [...pontos, rato] : pontos, "…")
    : null
  useEffect(() => {
    prim.current?.definir(medicao ? [...desenhos, { ...medicao, id: "medicao" }] : desenhos, provisorio, visiveis, selecionado, tf)
  })

  const mudar = useCallback((novos: Desenho[], guardarHistorico = true) => {
    if (guardarHistorico) historico.current = [...historico.current.slice(-49), estado.current.desenhos]
    setDesenhos(novos); guardar(novos)
  }, [guardar])

  /** Dimensões do painel de preço (para os desenhos ancorados ao ecrã). */
  const painel = () => {
    const el: HTMLElement | null = chart?.chartElement?.() ?? null
    const ts = chart?.timeScale()
    const w = ts?.width?.() ?? el?.clientWidth ?? 1
    const h = (el?.clientHeight ?? 1) - (ts?.height?.() ?? 0)
    return { w: Math.max(1, w), h: Math.max(1, h) }
  }
  const ultimoXY = useRef<[number, number]>([0, 0])

  const acabar = useCallback((juntos: PontoDesenho[]) => {
    const f = estado.current.ferramenta
    if (!f) return
    if (especial === "medir") { setMedicao(criarDesenho("regua", juntos)); setPontos([]); setRato(null); setFerramenta(null); setEspecial(null); return }
    if (especial === "zoom") {
      const ts = chart?.timeScale()
      const a = prim.current?.indice(juntos[0].t), b = prim.current?.indice(juntos[1].t)
      if (ts && a != null && b != null && Math.abs(b - a) >= 2) { zooms.current.push(ts.getVisibleLogicalRange()); ts.setVisibleLogicalRange({ from: Math.min(a, b), to: Math.max(a, b) }) }
      setPontos([]); setRato(null); setFerramenta(null); setEspecial(null); return
    }
    let pts = juntos
    if (ANCORADOS.has(f)) { const { w, h } = painel(); pts = [{ t: ultimoXY.current[0] / w, p: ultimoXY.current[1] / h }] }
    const texto = f === "icone" || f === "sticker" ? simbolo
      : COM_TEXTO.has(f) ? window.prompt(f === "tabela" ? "Tabela: colunas separadas por |, linhas por ; (ex.: Par | Entrada; XAUUSD | 2650)" : "Texto") ?? "" : ""
    const d = criarDesenho(f, pts, texto)
    if (d) {
      const predef = lerModelos()[d.tipo]?.find((m) => m.nome === "__predef")
      const final = predef ? { ...d, cor: predef.cor, w: predef.w, tr: predef.tr } as Desenho : d
      mudar([...estado.current.desenhos, final]); setSelecionado(final.id)
    }
    setPontos([]); setRato(null)
    if (!manter) setFerramenta(null)
  }, [manter, mudar, especial, chart, simbolo]) // eslint-disable-line react-hooks/exhaustive-deps

  // Teclado: Esc cancela/desseleciona; Enter acaba a polilinha; Delete apaga; Ctrl+Z desfaz.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return
      const { selecionado: sel, desenhos: ds, ferramenta: f } = estado.current
      if (e.key === "Escape") { setFerramenta(null); setPontos([]); setSelecionado(null); setAberto(null); setEspecial(null); setMedicao(null); setMenuDesenho(null) }
      else if (e.key === "Enter" && f && CLIQUES[f] === 0 && pontos.length >= 2) acabar(pontos)
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); mudar(ds.filter((d) => d.id !== sel)); setSelecionado(null) }
      else if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")) {
        // Refazer (Ctrl+Shift+Z / Ctrl+Y), como o TradingView.
        const prox = refazer.current.pop()
        if (!prox) return
        e.preventDefault()
        historico.current = [...historico.current.slice(-49), estado.current.desenhos]
        setDesenhos(prox); guardar(prox); setSelecionado(null)
      }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && historico.current.length) {
        e.preventDefault()
        const ant = historico.current.pop()!
        refazer.current = [...refazer.current.slice(-49), estado.current.desenhos]
        setDesenhos(ant); guardar(ant); setSelecionado(null)
      }
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [acabar, mudar, pontos, guardar])

  // ── ATALHOS DO TRADINGVIEW (só no gráfico ativo do MTM Charts; mapa em lib/mtmcharts/atalhos.ts) ──
  useEffect(() => { marcarSelecaoDesenho(chart, selecionado != null); return () => marcarSelecaoDesenho(chart, false) }, [chart, selecionado])
  useEffect(() => {
    const f = (e: Event) => {
      const acao = (e as CustomEvent<PedidoAtalho>).detail?.acao
      if (!acao || !eAcaoDesenho(acao) || !eGraficoAtivo(chart)) return
      const { selecionado: sel, desenhos: ds } = estado.current
      const d = sel ? ds.find((x) => x.id === sel) : null
      const ferr = FERRAMENTA_DO_ATALHO[acao] as FerramentaDesenho | undefined
      if (ferr) { setFerramenta(ferr); setPontos([]); setSelecionado(null); setEspecial(null); setAberto(null); return }
      if (acao === "ocultar_desenhos") { setVisiveis((v) => !v); return }
      if (acao === "copiar_desenho") { if (d) copiarDesenho(d); return }
      if (acao === "colar_desenho") {
        const c = desenhoCopiado<Desenho>()
        if (!c) return
        const novo = clonarDesenho(c)
        mudar([...ds, novo]); setSelecionado(novo.id); return
      }
      if (!d || d.bloq || ANCORADOS.has(d.tipo as FerramentaDesenho)) return
      // Setas: uma vela para os lados, 4 píxeis de preço para cima/baixo.
      let dt = 0, dp = 0
      if (acao === "mover_esq" || acao === "mover_dir") {
        let passo = 60
        try { const dados = serie?.data?.() ?? []; const n = dados.length; if (n >= 2) passo = Math.max(1, Number(dados[n - 1].time) - Number(dados[n - 2].time)) } catch { /* ok */ }
        dt = acao === "mover_dir" ? passo : -passo
      } else {
        const h = painel().h || 400
        const a = serie?.coordinateToPrice(h / 2), b = serie?.coordinateToPrice(h / 2 + 4)
        if (a == null || b == null) return
        dp = acao === "mover_cima" ? a - b : b - a
      }
      mudar(ds.map((x) => (x.id === d.id ? moverDesenho(x, dt, dp) : x)))
    }
    window.addEventListener(EVENTO_ATALHO, f)
    return () => window.removeEventListener(EVENTO_ATALHO, f)
  }, [chart, serie, mudar]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Tempo e preço de um ponto do ecrã (tempo para lá da última vela; íman fraco ≤ 40 px, forte sempre). */
  const pontoEm = useCallback((x: number, y: number, modoIma: "nao" | "fraco" | "forte"): PontoDesenho | null => {
    const p = serie?.coordinateToPrice(y)
    const ts = chart?.timeScale()
    let t: number | null = ts?.coordinateToTime(x) ?? null
    if (t == null) {
      const l = ts?.coordinateToLogical?.(x)
      t = l == null ? null : prim.current?.tempoDoIndice(l) ?? null
    }
    if (p == null || t == null) return null
    let preco = Number(p)
    if (modoIma !== "nao" && prim.current) {
      const dados = prim.current.dados()
      const i = prim.current.indice(Number(t))
      const v = i != null && Number.isInteger(i) ? dados[i] : null
      if (v && v.open != null) {
        const cands = [v.open, v.high, v.low, v.close].map(Number)
        const dist = (c: number) => Math.abs((serie.priceToCoordinate(c) ?? 1e9) - y)
        const melhor = cands.reduce((m, c) => (dist(c) < dist(m) ? c : m))
        if (modoIma === "forte" || dist(melhor) <= 40) preco = melhor
      }
    }
    return { t: Number(t), p: preco }
  }, [chart, serie])

  /** Ponto do ecrã preso a múltiplos de 45° a partir de `outro` (Shift, como no TV). */
  const restringir45 = useCallback((outro: PontoDesenho, px: number, py: number): PontoDesenho | null => {
    const ox = prim.current?.xDe(outro.t), oy = serie?.priceToCoordinate(outro.p)
    if (ox == null || oy == null) return null
    const dx = px - ox, dy = py - oy
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
    const c = Math.cos(ang), sn = Math.sin(ang)
    const len = dx * c + dy * sn
    const q = pontoEm(ox + len * c, oy + len * sn, "nao")
    if (!q) return null
    if (Math.abs(sn) < 1e-9) return { t: q.t, p: outro.p }
    if (Math.abs(c) < 1e-9) return { t: outro.t, p: q.p }
    return q
  }, [serie, pontoEm])

  const local = (e: { clientX: number; clientY: number; currentTarget: EventTarget | null }) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }

  const premir = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ferramenta) return
    e.preventDefault(); e.stopPropagation()
    const [lx, ly] = local(e)
    ultimoXY.current = [lx, ly]
    let pt = pontoEm(lx, ly, especial || e.shiftKey ? "nao" : ima); if (!pt) return
    if (e.shiftKey && LINHAS_TV.has(ferramenta) && pontos.length === 1) pt = restringir45(pontos[0], lx, ly) ?? pt
    if (ferramenta === "pincel" || ferramenta === "marcador") {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      traco.current = [{ ...pt, x: lx, y: ly }]
      setPontos([pt]); return
    }
    if (e.detail >= 2 && CLIQUES[ferramenta] === 0) { if (pontos.length >= 2) acabar(pontos); return }
    const juntos = [...pontos, pt]
    if (CLIQUES[ferramenta] === 0 || juntos.length < CLIQUES[ferramenta]) { setPontos(juntos); return }
    acabar(juntos)
  }
  const mexer = (e: React.PointerEvent<HTMLDivElement>) => {
    const [lx, ly] = local(e)
    if (traco.current) {
      const pt = pontoEm(lx, ly, "nao"); if (!pt) return
      traco.current.push({ ...pt, x: lx, y: ly })
      setPontos(simplificarTraco(traco.current).map(({ t, p }) => ({ t, p })))
      return
    }
    if (pontos.length) {
      const q = pontoEm(lx, ly, especial || e.shiftKey ? "nao" : ima)
      setRato(q && e.shiftKey && ferramenta && LINHAS_TV.has(ferramenta) && pontos.length === 1 ? restringir45(pontos[0], lx, ly) ?? q : q)
    }
  }
  const largar = () => {
    if (!traco.current) return
    const pts = simplificarTraco(traco.current).map(({ t, p }) => ({ t, p }))
    traco.current = null
    if (pts.length >= 2) acabar(pts); else setPontos([])
  }

  // Selecionar, arrastar e apagar (borracha) com o cursor: escuta em captura no gráfico e, se acertar
  // num desenho, engole o evento (o gráfico não arrasta).
  useEffect(() => {
    const el: HTMLElement | null = chart?.chartElement?.() ?? null
    if (!el || !serie) return
    let arrasto: { id: string; pega: string | null; x0: number; y0: number; orig: Desenho; ini: PontoDesenho | null; mexeu: boolean; clonar: boolean; copia?: boolean } | null = null
    let engolir = false
    let ultimoToque = { id: "", t: 0 }
    const parar = (e: Event) => { if (engolir) { e.stopPropagation(); e.preventDefault() } }
    const baixo = (e: PointerEvent) => {
      const s = estado.current
      if (s.ferramenta || !s.visiveis || !prim.current || e.button > 0) return
      if (s.medicao) setMedicao(null)
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      const hit = acertar(prim.current.geo, s.desenhos.map((d) => d.id), s.selecionado, px, py)
      if (!hit) { engolir = false; if (s.selecionado) setSelecionado(null); return }
      engolir = true
      e.stopPropagation(); e.preventDefault()
      const orig = s.desenhos.find((d) => d.id === hit.id)
      if (s.cursor === "borracha") {
        if (orig && !orig.bloq) { historico.current = [...historico.current.slice(-49), s.desenhos]; const ds = s.desenhos.filter((d) => d.id !== hit.id); setDesenhos(ds); guardar(ds) }
        return
      }
      // Duplo clique num desenho abre as definições dele (como no TradingView).
      const agora = Date.now()
      if (ultimoToque.id === hit.id && agora - ultimoToque.t < 380) { ultimoToque = { id: "", t: 0 }; setSelecionado(hit.id); setDefsDesenho(hit.id); return }
      ultimoToque = { id: hit.id, t: agora }
      setSelecionado(hit.id)
      if (!orig || s.bloqueado || orig.bloq) return
      // Ctrl/⌘/Alt a arrastar o corpo deixa o original e leva uma cópia (como no TV).
      arrasto = { id: hit.id, pega: hit.pega, x0: px, y0: py, orig, ini: pontoEm(px, py, "nao"), mexeu: false, clonar: hit.pega == null && (e.ctrlKey || e.metaKey || e.altKey) }
      window.addEventListener("pointermove", mover)
      window.addEventListener("pointerup", soltar, { once: true })
    }
    const mover = (e: PointerEvent) => {
      if (!arrasto || !prim.current) return
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      if (!arrasto.mexeu && Math.hypot(px - arrasto.x0, py - arrasto.y0) < 3) return
      if (!arrasto.mexeu && arrasto.clonar) {
        const copia = clonarDesenho(arrasto.orig)
        historico.current = [...historico.current.slice(-49), estado.current.desenhos]
        estado.current.desenhos = [...estado.current.desenhos, copia]
        arrasto.orig = copia; arrasto.id = copia.id; arrasto.clonar = false; arrasto.copia = true
        setSelecionado(copia.id)
      }
      arrasto.mexeu = true
      let novo: Desenho
      if (ANCORADOS.has(arrasto.orig.tipo)) {
        const { w, h } = painel()
        const [q] = pontosDe(arrasto.orig)
        novo = comPontos(arrasto.orig, [{ t: q.t + (px - arrasto.x0) / w, p: q.p + (py - arrasto.y0) / h }])
      } else {
        let agora = pontoEm(px, py, arrasto.pega != null && !e.shiftKey ? ima : "nao")
        if (!agora || !arrasto.ini) return
        if (arrasto.pega != null) {
          // Shift numa ponta de linha: ângulos de 45° (horizontal, vertical, diagonal), como no TV.
          const k = arrasto.pega.startsWith("i:") ? Number(arrasto.pega.slice(2)) : -1
          const ps0 = pontosDe(arrasto.orig)
          if (e.shiftKey && LINHAS_TV.has(arrasto.orig.tipo) && ps0.length === 2 && (k === 0 || k === 1)) agora = restringir45(ps0[1 - k], px, py) ?? agora
          novo = arrastarPega(arrasto.orig, arrasto.pega, agora)
        } else {
          // Mover tudo: em velas (índice lógico) para não escorregar nos fins de semana.
          const i0 = prim.current.indice(arrasto.ini.t), i1 = prim.current.indice(agora.t)
          const dp = agora.p - arrasto.ini.p
          if (i0 == null || i1 == null) novo = moverDesenho(arrasto.orig, agora.t - arrasto.ini.t, dp)
          else {
            const di = Math.round(i1 - i0)
            novo = comPontos(arrasto.orig, pontosDe(arrasto.orig).map((q) => {
              const iq = prim.current!.indice(q.t)
              const t = iq == null ? q.t : prim.current!.tempoDoIndice(iq + di) ?? q.t
              return { t: arrasto!.orig.tipo === "horizontal" ? q.t : t, p: q.p + dp }
            }))
          }
        }
      }
      const ds = estado.current.desenhos.map((d) => (d.id === arrasto!.id ? novo : d))
      setDesenhos(ds)
    }
    const soltar = () => {
      window.removeEventListener("pointermove", mover)
      engolir = false
      if (arrasto?.mexeu) {
        if (!arrasto.copia) historico.current = [...historico.current.slice(-49), estado.current.desenhos.map((d) => (d.id === arrasto!.id ? arrasto!.orig : d))]
        guardar(estado.current.desenhos)
      }
      arrasto = null
    }
    const contexto = (e: MouseEvent) => {
      const s = estado.current
      if (s.ferramenta || !s.visiveis || !prim.current) return
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      const hit = acertar(prim.current.geo, s.desenhos.map((d) => d.id), s.selecionado, px, py)
      if (!hit) { setMenuCtx(null); return }
      e.preventDefault()
      setSelecionado(hit.id)
      setMenuDesenho(null)
      setMenuCtx({ x: px, y: py, id: hit.id, preco: pontoEm(px, py, "nao")?.p ?? null, sub: null })
    }
    // Cursor à TV: mão sobre um desenho, setas de redimensionar sobre as pegas.
    const pairar = (e: PointerEvent) => {
      const s = estado.current
      let cur = ""
      if (arrasto) cur = arrasto.pega ? (el.dataset.cursorDesenho ?? "") : "move"
      else if (!s.ferramenta && s.visiveis && prim.current && s.cursor !== "borracha") {
        const r = el.getBoundingClientRect()
        const hit = acertar(prim.current.geo, s.desenhos.map((d) => d.id), s.selecionado, e.clientX - r.left, e.clientY - r.top)
        cur = hit ? (hit.pega ? hit.cur ?? "pointer" : "pointer") : ""
      }
      if ((el.dataset.cursorDesenho ?? "") !== cur) { if (cur) el.dataset.cursorDesenho = cur; else delete el.dataset.cursorDesenho }
    }
    garantirEstiloCursor()
    el.addEventListener("pointermove", pairar)
    const op = { capture: true } as const
    el.addEventListener("contextmenu", contexto)
    el.addEventListener("pointerdown", baixo, op)
    el.addEventListener("mousedown", parar, op)
    el.addEventListener("touchstart", parar, op)
    el.addEventListener("mousemove", parar, op)
    return () => {
      el.removeEventListener("pointermove", pairar); delete el.dataset.cursorDesenho
      el.removeEventListener("contextmenu", contexto)
      el.removeEventListener("pointerdown", baixo, op)
      el.removeEventListener("mousedown", parar, op)
      el.removeEventListener("touchstart", parar, op)
      el.removeEventListener("mousemove", parar, op)
      window.removeEventListener("pointermove", mover)
    }
  }, [chart, serie, symbol, pontoEm, ima, guardar]) // eslint-disable-line react-hooks/exhaustive-deps

  const sel = selecionado ? desenhos.find((d) => d.id === selecionado) ?? null : null
  const desenhoDefs = defsDesenho ? desenhos.find((d) => d.id === defsDesenho) ?? null : null
  const alterar = (id: string, mud: Partial<Desenho>) => mudar(desenhos.map((d) => (d.id === id ? ({ ...d, ...mud } as Desenho) : d)))
  const estilo = (mud: Partial<Desenho>) => { if (sel) alterar(sel.id, mud) }

  const escolher = (g: number, k: number) => {
    const f = GRUPOS[g].itens[k]
    setUltimo((u) => u.map((v, i) => (i === g ? k : v)))
    setFerramenta(f); setPontos([]); setAberto(null); setSelecionado(null); setEspecial(null)
  }
  const escolherFerramenta = (f: FerramentaDesenho) => {
    if (ferramenta === f && !especial) { setFerramenta(null); return }
    const g = GRUPOS.findIndex((x) => x.itens.includes(f))
    if (g >= 0) escolher(g, GRUPOS[g].itens.indexOf(f))
    else { setFerramenta(f); setPontos([]); setAberto(null); setSelecionado(null); setEspecial(null) }
  }
  useEffect(() => {
    const abrir = () => setArvore(true)
    window.addEventListener(EVENTO_ARVORE, abrir)
    return () => window.removeEventListener(EVENTO_ARVORE, abrir)
  }, [])
  useEffect(() => {
    const linha = (e: Event) => {
      const d = (e as CustomEvent<PedidoLinhaH>).detail
      if (!d || d.simbolo !== symbol) return
      const ult = prim.current?.dados().slice(-1)[0]
      const novo = criarDesenho("horizontal", [{ t: Number(ult?.time ?? Math.floor(Date.now() / 1000)), p: d.preco }])
      if (!novo) return
      const predef = lerModelos()[novo.tipo]?.find((m) => m.nome === "__predef")
      const final = predef ? { ...novo, cor: predef.cor, w: predef.w, tr: predef.tr } as Desenho : novo
      mudar([...estado.current.desenhos, final]); setSelecionado(final.id)
    }
    window.addEventListener(EVENTO_LINHA_H, linha)
    return () => window.removeEventListener(EVENTO_LINHA_H, linha)
  }, [symbol, mudar])
  useEffect(() => {
    if (!menuCtx) return
    const fechar = (ev: Event) => { if (!(ev.target as HTMLElement | null)?.closest?.("[data-menu-desenho]")) setMenuCtx(null) }
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape") setMenuCtx(null) }
    window.addEventListener("pointerdown", fechar, true)
    window.addEventListener("keydown", tecla)
    return () => { window.removeEventListener("pointerdown", fechar, true); window.removeEventListener("keydown", tecla) }
  }, [menuCtx])
  /** Ordem visual: o último da lista desenha-se por cima. */
  const reordenar = (id: string, para: "frente" | "tras" | "subir" | "descer") => {
    const i = desenhos.findIndex((d) => d.id === id)
    if (i < 0) return
    const ds = desenhos.slice()
    const [d] = ds.splice(i, 1)
    const j = para === "frente" ? ds.length : para === "tras" ? 0 : para === "subir" ? Math.min(ds.length, i + 1) : Math.max(0, i - 1)
    ds.splice(j, 0, d)
    mudar(ds)
  }

  const especialAtivar = (m: "medir" | "zoom") => {
    if (especial === m) { setEspecial(null); setFerramenta(null); return }
    setEspecial(m); setFerramenta(m === "medir" ? "regua" : "retangulo"); setPontos([]); setSelecionado(null); setAberto(null)
  }

  /** Alerta de preço na linha selecionada (o preço da linha agora; cruza acima/abaixo do último fecho). */
  const criarAlerta = async () => {
    if (!sel || !prim.current) return
    const dados = prim.current.dados()
    const ult = dados[dados.length - 1]
    const agora = Number(ult?.time ?? 0)
    const [a, b] = pontosDe(sel)
    const preco = sel.tipo === "horizontal" || sel.tipo === "raioh" || sel.tipo === "etiquetapreco" || sel.tipo === "notapreco" || !b ? a.p : precoNaLinha(a, b, agora)
    const fecho = Number(ult?.close ?? preco)
    const r = await fetch("/api/mtmcharts/alertas", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simbolo: symbol, tf: tf || "M15", tipo: "preco", preco: Number(preco.toFixed(6)), condicao: preco >= fecho ? "cruza_acima" : "cruza_abaixo", destino: "app", uma_vez: true, nome: `${INFO[sel.tipo as FerramentaDesenho]?.[0] ?? "Linha"} ${symbol}` }),
    }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (r?.ok) emitir(EVENTO_ALERTAS_MUDARAM)
    setAviso(r?.ok ? `Alerta criado: ${symbol} ${preco >= fecho ? "acima de" : "abaixo de"} ${preco.toFixed(5).replace(/0+$/, "")}` : j?.error ?? "Não deu para criar o alerta.")
  }

  const modelos = typeof window === "undefined" ? {} : lerModelos()
  const guardarModelo = (nome: string) => {
    if (!sel) return
    const m = lerModelos()
    const lista = (m[sel.tipo] ?? []).filter((x) => x.nome !== nome)
    m[sel.tipo] = [...lista, { nome, cor: sel.cor, w: sel.w, tr: sel.tr }].slice(-20)
    try { localStorage.setItem(CHAVE_MODELOS, JSON.stringify(m)) } catch { /* cheio */ }
    setAviso(nome === "__predef" ? "Predefinido para esta ferramenta." : `Modelo «${nome}» guardado.`)
    setMenuDesenho(null)
  }
  const apagarModelo = (tipo: string, nome: string) => {
    const m = lerModelos()
    m[tipo] = (m[tipo] ?? []).filter((x) => x.nome !== nome)
    try { localStorage.setItem(CHAVE_MODELOS, JSON.stringify(m)) } catch { /* cheio */ }
    setAviso(nome === "__predef" ? "Predefinido reposto." : `Modelo «${nome}» apagado.`)
    setMenuDesenho(null)
  }

  const botao = "grid h-7 w-8 place-items-center rounded-md text-[var(--mc-fraco,#a1a1aa)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.1))] hover:text-[var(--mc-forte,#fff)]"
  const ativo = "bg-[#D2A63C]/20 text-[#D2A63C]"
  const menuCls = "absolute left-11 top-10 z-[10] max-h-[calc(100%-5rem)] w-72 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] py-1 shadow-xl"
  const itemCls = "flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12.5px] text-[var(--mc-forte,#e4e4e7)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.08))]"
  const CursorIc = CURSORES.find((c) => c[0] === cursor)![2]
  const pastas = Array.from(new Set(desenhos.map((d) => d.grupo ?? ""))).sort()
  return (
    <>
      <style>{`[data-cursor-mtm="seta"] canvas,[data-cursor-mtm="demo"] canvas{cursor:default!important}[data-cursor-mtm="ponto"] canvas,[data-cursor-mtm="magico"] canvas{cursor:none!important}[data-cursor-mtm="borracha"] canvas{cursor:cell!important}`}</style>
      <canvas ref={camada} aria-hidden className="pointer-events-none absolute inset-0 z-[7] h-full w-full" />
      {ferramenta && (
        <div
          data-desenhos
          className="absolute inset-0 z-[8] cursor-crosshair touch-none"
          onPointerDown={premir}
          onPointerMove={mexer}
          onPointerUp={largar}
          aria-label="Clica no gráfico para desenhar"
        />
      )}
      {(ferramenta || aviso) && (
        <div data-desenhos className="pointer-events-none absolute left-1/2 top-2 z-[9] -translate-x-1/2 rounded-md bg-[var(--mc-fundo,#131722)]/90 px-2 py-0.5 text-[11px] text-[var(--mc-fraco,#a1a1aa)] ring-1 ring-[var(--mc-borda,rgba(255,255,255,0.1))]">
          {aviso ?? <>
            {especial === "medir" ? "Medir: clica no início e no fim" : especial === "zoom" ? "Zoom: escolhe o início e o fim da área" : INFO[ferramenta!][0]}
            {!especial && CLIQUES[ferramenta!] > 1 ? ` · ponto ${Math.min(pontos.length + 1, CLIQUES[ferramenta!])} de ${CLIQUES[ferramenta!]}` : !especial && CLIQUES[ferramenta!] === 0 && ferramenta !== "pincel" && ferramenta !== "marcador" ? " · duplo clique ou Enter para acabar" : ""}
            {" · Esc cancela"}
          </>}
        </div>
      )}
      {menuCtx && (() => {
        const d = desenhos.find((x) => x.id === menuCtx.id)
        if (!d) return null
        const fechar = () => setMenuCtx(null)
        const it = (rotulo: React.ReactNode, fn: () => void, cor?: string) => (
          <button type="button" className={itemCls} style={cor ? { color: cor } : undefined} onClick={() => { fn() }}>{rotulo}</button>
        )
        const sub = (nome: "modelo" | "ordem" | "tfs", rotulo: string) => (
          <button type="button" className={`${itemCls} justify-between`} aria-expanded={menuCtx.sub === nome} onClick={() => setMenuCtx({ ...menuCtx, sub: menuCtx.sub === nome ? null : nome })}>
            <span>{rotulo}</span><span className="text-[var(--mc-fraco,#a1a1aa)]">{menuCtx.sub === nome ? "▾" : "▸"}</span>
          </button>
        )
        const recuo = "pl-4 border-l border-[var(--mc-borda,rgba(255,255,255,0.1))] ml-3"
        const sep = <div className="my-1 h-px bg-[var(--mc-borda,rgba(255,255,255,0.1))]" />
        const ms = (lerModelos()[d.tipo] ?? []).filter((m) => m.nome !== "__predef")
        const ult = prim.current?.dados().slice(-1)[0]
        const ref = Number(ult?.close ?? NaN)
        const p = menuCtx.preco ?? pontosDe(d)[0]?.p ?? null
        const TFS_MENU = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"]
        return (
          <div data-menu-desenho data-desenhos onContextMenu={(e) => e.preventDefault()}
            className="absolute z-[12] max-h-[85%] w-64 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] py-1 shadow-2xl"
            style={{ left: Math.max(4, menuCtx.x - (menuCtx.x > 420 ? 260 : 0)), top: Math.max(4, Math.min(menuCtx.y, 160)) }}>
            {ALERTAVEIS.has(d.tipo) && it(<><Bell className="h-4 w-4" />Adicionar alerta</>, () => { fechar(); void criarAlerta() })}
            {sub("modelo", "Modelo")}
            {menuCtx.sub === "modelo" && (
              <div className={recuo}>
                {it("Aplicar o padrão", () => { const pre = lerModelos()[d.tipo]?.find((m) => m.nome === "__predef"); alterar(d.id, { cor: pre?.cor, w: pre?.w, tr: pre?.tr }); fechar() })}
                {it("Guardar como…", () => { const n = window.prompt("Nome do modelo")?.trim(); if (n) guardarModelo(n.slice(0, 40)); fechar() })}
                {it("Usar como predefinido", () => { guardarModelo("__predef"); fechar() })}
                {ms.map((m) => (
                  <div key={m.nome} className="group flex items-center">
                    {it(<><span className="h-3 w-3 rounded-full" style={{ background: m.cor ?? COR }} />{m.nome}</>, () => { alterar(d.id, { cor: m.cor, w: m.w, tr: m.tr }); fechar() })}
                    <button type="button" title="Apagar modelo" onClick={() => apagarModelo(d.tipo, m.nome)} className="px-2 text-[var(--mc-fraco,#a1a1aa)] hover:text-[#F23645]"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
            {sub("ordem", "Ordem visual")}
            {menuCtx.sub === "ordem" && (
              <div className={recuo}>
                {it("Trazer para a frente", () => { reordenar(d.id, "frente"); fechar() })}
                {it("Enviar para trás", () => { reordenar(d.id, "tras"); fechar() })}
                {it("Avançar um", () => { reordenar(d.id, "subir"); fechar() })}
                {it("Recuar um", () => { reordenar(d.id, "descer"); fechar() })}
              </div>
            )}
            {sub("tfs", "Visibilidade nos intervalos")}
            {menuCtx.sub === "tfs" && (
              <div className={recuo}>
                <label className={itemCls}><input type="checkbox" checked={!d.tfs?.length} onChange={() => alterar(d.id, { tfs: undefined })} /> Todos</label>
                {TFS_MENU.map((t) => (
                  <label key={t} className={itemCls}>
                    <input type="checkbox" checked={!!d.tfs?.includes(t)} onChange={() => {
                      const base = d.tfs?.length ? d.tfs : []
                      const nova = base.includes(t) ? base.filter((x) => x !== t) : [...base, t]
                      alterar(d.id, { tfs: nova.length ? nova : undefined })
                    }} /> {t}
                  </label>
                ))}
              </div>
            )}
            {it(<><ListTree className="h-4 w-4" />Árvore de objetos…</>, () => { setArvore(true); fechar() })}
            {sep}
            {p != null && Number.isFinite(p) && it(<>Criar ordem limite a <b className="tabular-nums">{Number(p.toFixed(6))}</b>…</>, () => {
              emitir<PedidoOrdem>(EVENTO_ORDEM_EM, { simbolo: symbol, direcao: Number.isFinite(ref) && p > ref ? "sell" : "buy", entrada: p }); fechar()
            })}
            {it(<><Copy className="h-4 w-4" />Duplicar</>, () => { const c = clonarDesenho(d); mudar([...desenhos, c]); setSelecionado(c.id); fechar() })}
            {sep}
            {it("Reverter estilo", () => { alterar(d.id, { cor: undefined, w: undefined, tr: undefined }); fechar() })}
            {it(<>{d.bloq ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}{d.bloq ? "Desbloquear" : "Bloquear"}</>, () => { alterar(d.id, { bloq: !d.bloq }); fechar() })}
            {it(<><EyeOff className="h-4 w-4" />Ocultar</>, () => { alterar(d.id, { oculto: true }); setSelecionado(null); fechar() })}
            {it(<><Trash2 className="h-4 w-4" />Remover</>, () => { mudar(desenhos.filter((x) => x.id !== d.id)); setSelecionado(null); fechar() }, "#F23645")}
            {sep}
            {it("Configurações…", () => { setSelecionado(d.id); setDefsDesenho(d.id); fechar() })}
          </div>
        )
      })()}
      {sel && !ferramenta && !aviso && (
        <div role="toolbar" aria-label="Desenho selecionado" data-desenhos className="absolute left-1/2 top-2 z-[9] flex -translate-x-1/2 items-center gap-1 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] px-1.5 py-1 shadow-lg">
          <span className="max-w-[140px] truncate px-1 text-[11px] text-[var(--mc-fraco,#a1a1aa)]">{sel.nome ?? INFO[sel.tipo as FerramentaDesenho]?.[0]}</span>
          <span className="flex h-6 w-6 items-center justify-center">
            <SeletorCor key={sel.id} valor={sel.cor ?? COR} onCor={(c) => estilo({ cor: c })} tamanho={16} alinhar="esq" />
          </span>
          <span className="mx-0.5 h-4 w-px bg-[var(--mc-borda,rgba(255,255,255,0.1))]" />
          {[1, 2, 3].map((w) => (
            <button key={w} type="button" title={`Espessura ${w}`} onClick={() => estilo({ w: w === 1 ? 1.5 : w + 0.5 })}
              className={`${botao} h-6 w-6 ${(sel.w ?? 1.5) === (w === 1 ? 1.5 : w + 0.5) ? ativo : ""}`}>
              <span className="block w-3.5 rounded bg-current" style={{ height: w + 0.5 }} />
            </button>
          ))}
          <button type="button" title="Tracejado" aria-pressed={!!sel.tr} onClick={() => estilo({ tr: !sel.tr })} className={`${botao} h-6 w-6 ${sel.tr ? ativo : ""}`}>
            <span className="block w-3.5 border-t-2 border-dashed border-current" />
          </button>
          {"texto" in sel && sel.tipo !== "icone" && sel.tipo !== "sticker" && (
            <button type="button" title="Editar texto" onClick={() => {
              const novo = window.prompt("Texto", ("texto" in sel ? sel.texto : "") ?? "")?.trim()
              if (novo) estilo({ texto: novo.slice(0, 120) } as Partial<Desenho>)
            }} className={`${botao} h-6 w-6`}><Type className="h-3.5 w-3.5" /></button>
          )}
          <button type="button" title="Definições do desenho" aria-label="Definições do desenho" onClick={() => setDefsDesenho(sel.id)} className={`${botao} h-6 w-6`}><Settings className="h-3.5 w-3.5" /></button>
          {ALERTAVEIS.has(sel.tipo) && (
            <button type="button" title="Criar alerta nesta linha" onClick={criarAlerta} className={`${botao} h-6 w-6`}><Bell className="h-3.5 w-3.5" /></button>
          )}
          <div className="relative">
            <button type="button" title="Modelos" aria-expanded={menuDesenho === "modelos"} onClick={() => setMenuDesenho(menuDesenho === "modelos" ? null : "modelos")} className={`${botao} h-6 w-6 ${menuDesenho === "modelos" ? ativo : ""}`}><LayoutTemplate className="h-3.5 w-3.5" /></button>
            {menuDesenho === "modelos" && (
              <div className="absolute left-0 top-8 w-56 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] py-1 shadow-xl">
                <button type="button" className={itemCls} onClick={() => { const n = window.prompt("Nome do modelo")?.trim(); if (n) guardarModelo(n.slice(0, 40)) }}><BookmarkPlus className="h-4 w-4" />Guardar como modelo…</button>
                <button type="button" className={itemCls} onClick={() => guardarModelo("__predef")}><BookmarkPlus className="h-4 w-4" />Usar como predefinido</button>
                {(modelos[sel.tipo] ?? []).some((m) => m.nome === "__predef") && (
                  <button type="button" className={itemCls} onClick={() => apagarModelo(sel.tipo, "__predef")}><XCircle className="h-4 w-4" />Repor estilo de origem</button>
                )}
                {(modelos[sel.tipo] ?? []).filter((m) => m.nome !== "__predef").map((m) => (
                  <div key={m.nome} className="group flex items-center">
                    <button type="button" className={itemCls} onClick={() => { estilo({ cor: m.cor, w: m.w, tr: m.tr }); setMenuDesenho(null) }}>
                      <span className="h-3 w-3 rounded-full" style={{ background: m.cor ?? COR }} />{m.nome}
                    </button>
                    <button type="button" title="Apagar modelo" onClick={() => apagarModelo(sel.tipo, m.nome)} className="px-2 text-[var(--mc-fraco,#a1a1aa)] opacity-0 hover:text-[#F23645] group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="relative">
            <button type="button" title="Visibilidade nos intervalos" aria-expanded={menuDesenho === "tfs"} onClick={() => setMenuDesenho(menuDesenho === "tfs" ? null : "tfs")} className={`${botao} h-6 w-6 ${sel.tfs?.length ? ativo : ""}`}><Clock className="h-3.5 w-3.5" /></button>
            {menuDesenho === "tfs" && (
              <div className="absolute left-0 top-8 w-48 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] p-2 shadow-xl">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">Mostrar em</p>
                <label className="flex items-center gap-2 py-0.5 text-[12px] text-[var(--mc-forte,#e4e4e7)]">
                  <input type="checkbox" checked={!sel.tfs?.length} onChange={() => estilo({ tfs: undefined })} /> Todas
                </label>
                {TFS.map((t) => {
                  const on = !!sel.tfs?.includes(t)
                  return (
                    <label key={t} className="flex items-center gap-2 py-0.5 text-[12px] text-[var(--mc-forte,#e4e4e7)]">
                      <input type="checkbox" checked={on} onChange={() => {
                        const base = sel.tfs?.length ? sel.tfs : []
                        const nova = on ? base.filter((x) => x !== t) : [...base, t]
                        estilo({ tfs: nova.length ? nova : undefined })
                      }} /> {t}
                    </label>
                  )
                })}
              </div>
            )}
          </div>
          <button type="button" title={sel.bloq ? "Desbloquear" : "Bloquear"} onClick={() => estilo({ bloq: !sel.bloq })} className={`${botao} h-6 w-6 ${sel.bloq ? ativo : ""}`}>{sel.bloq ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</button>
          <button type="button" title="Clonar" onClick={() => { const c = clonarDesenho(sel); mudar([...desenhos, c]); setSelecionado(c.id) }} className={`${botao} h-6 w-6`}><Copy className="h-3.5 w-3.5" /></button>
          <button type="button" title="Apagar (Delete)" onClick={() => { mudar(desenhos.filter((d) => d.id !== sel.id)); setSelecionado(null) }} className={`${botao} h-6 w-6 hover:text-[#F23645]`}><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {eTlm && !barraTlm && (
        <button type="button" data-desenhos aria-label="Abrir ferramentas de desenho" title="Ferramentas de desenho" aria-expanded={false}
          onClick={() => setBarraTlm(true)}
          className={`absolute left-1 top-10 z-[9] grid h-9 w-9 place-items-center rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)]/90 backdrop-blur ${ferramenta ? "text-[#D2A63C]" : "text-[var(--mc-fraco,#a1a1aa)]"}`}>
          <Pencil className="h-4 w-4" />
        </button>
      )}
      <div role="toolbar" aria-label="Desenhos" data-desenhos
        className="absolute left-1 top-10 z-[9] max-h-[calc(100%-5rem)] flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] p-0.5 backdrop-blur [scrollbar-width:none]" style={eTlm && !barraTlm ? { display: "none" } : undefined}>
        {eTlm && (
          <button type="button" aria-label="Recolher ferramentas de desenho" title="Recolher" onClick={() => { setBarraTlm(false); setAberto(null) }}
            className="grid h-7 w-full place-items-center rounded text-[var(--mc-fraco,#a1a1aa)] hover:text-[#D2A63C]">
            <XCircle className="h-4 w-4" />
          </button>
        )}
        {/* 1. Cursores */}
        <div className="relative flex">
          <button type="button" title={`Cursor: ${CURSORES.find((c) => c[0] === cursor)![1]}`} aria-label="Cursor" aria-pressed={!ferramenta}
            onClick={() => { setFerramenta(null); setPontos([]); setAberto(null); setEspecial(null) }} className={`${botao} ${!ferramenta ? "text-[#D2A63C]" : ""}`}>
            <CursorIc className="h-4 w-4" />
          </button>
          <button type="button" title="Cursores" aria-label="Mais: Cursores" aria-expanded={aberto === "cursores"} onClick={() => setAberto(aberto === "cursores" ? null : "cursores")}
            className="absolute -right-0.5 bottom-0 h-2.5 w-2.5 text-[8px] leading-none text-[var(--mc-fraco,#a1a1aa)] hover:text-[#D2A63C]">◢</button>
        </div>
        {/* 2–7. Grupos de ferramentas */}
        {GRUPOS.map((g, gi) => {
          const f = g.itens[ultimo[gi]]
          const Ic = ICONES_DESENHO[f] ?? INFO[f][1]
          const noGrupo = !especial && ferramenta != null && g.itens.includes(ferramenta)
          return (
            <div key={g.nome} className="relative flex">
              <button type="button" title={`${INFO[f][0]}`} aria-label={INFO[f][0]} aria-pressed={ferramenta === f && !especial}
                onClick={() => (ferramenta === f && !especial ? setFerramenta(null) : escolher(gi, ultimo[gi]))}
                className={`${botao} ${noGrupo ? ativo : ""}`}>
                <Ic className={`h-5 w-5 ${f === "longa" ? "text-[#089981]" : f === "curta" ? "text-[#F23645]" : ""}`} />
              </button>
              <button type="button" title={g.nome} aria-label={`Mais: ${g.nome}`} aria-expanded={aberto === gi}
                onClick={() => setAberto(aberto === gi ? null : gi)}
                className="absolute -right-0.5 bottom-0 h-2.5 w-2.5 text-[8px] leading-none text-[var(--mc-fraco,#a1a1aa)] hover:text-[#D2A63C]">◢</button>
            </div>
          )
        })}
        {/* 8. Ícones, autocolantes e emojis */}
        <button type="button" title="Ícones, autocolantes e emojis" aria-label="Mais: Ícones, autocolantes e emojis" aria-expanded={aberto === "icones"}
          onClick={() => setAberto(aberto === "icones" ? null : "icones")} className={`${botao} ${ferramenta === "icone" || ferramenta === "sticker" ? ativo : ""}`}>
          <Smile className="h-4 w-4" />
        </button>
        <span className="mx-1 my-0.5 h-px shrink-0 bg-[var(--mc-borda,rgba(255,255,255,0.1))]" />
        {/* Utilitários */}
        <button type="button" title="Medir (preço, %, velas e tempo; não fica)" aria-pressed={especial === "medir"} onClick={() => especialAtivar("medir")} className={`${botao} ${especial === "medir" ? ativo : ""}`}><Ruler className="h-4 w-4" /></button>
        <button type="button" title="Mais zoom (escolhe a área)" aria-pressed={especial === "zoom"} onClick={() => especialAtivar("zoom")} className={`${botao} ${especial === "zoom" ? ativo : ""}`}><ZoomIn className="h-4 w-4" /></button>
        {zooms.current.length > 0 && (
          <button type="button" title="Menos zoom" onClick={() => { const r = zooms.current.pop(); if (r) chart?.timeScale().setVisibleLogicalRange(r); setAviso(null) }} className={botao}><ZoomOut className="h-4 w-4" /></button>
        )}
        <button type="button" title={ima === "nao" ? "Íman desligado" : ima === "fraco" ? "Íman fraco (perto dos OHLC)" : "Íman forte (sempre nos OHLC)"} aria-pressed={ima !== "nao"}
          onClick={() => setIma(ima === "nao" ? "fraco" : ima === "fraco" ? "forte" : "nao")} className={`${botao} relative ${ima !== "nao" ? ativo : ""}`}>
          <Magnet className="h-4 w-4" />{ima === "forte" && <span className="absolute right-0.5 top-0.5 text-[8px] font-bold">F</span>}
        </button>
        <button type="button" title={manter ? "Manter modo de desenho: ligado" : "Manter modo de desenho"} aria-pressed={manter} onClick={() => setManter(!manter)} className={`${botao} ${manter ? ativo : ""}`}><Pencil className="h-4 w-4" /></button>
        <button type="button" title={bloqueado ? "Desbloquear desenhos" : "Bloquear todos os desenhos"} aria-pressed={bloqueado} onClick={() => setBloqueado(!bloqueado)} className={`${botao} ${bloqueado ? ativo : ""}`}>{bloqueado ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}</button>
        <button type="button" title="Ocultar" aria-label="Ocultar" aria-expanded={aberto === "ocultar"} onClick={() => setAberto(aberto === "ocultar" ? null : "ocultar")}
          className={`${botao} ${!visiveis || ocultos.indicadores || ocultos.posicoes ? ativo : ""}`}>
          {!visiveis || ocultos.indicadores || ocultos.posicoes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <button type="button" title={sincronizar ? "Sincronizar desenhos: ligado (mesmo ativo em todos os gráficos)" : "Sincronizar desenhos"} aria-pressed={sincronizar} onClick={() => setSincronizar(!sincronizar)} className={`${botao} ${sincronizar ? ativo : ""}`}><Link2 className="h-4 w-4" /></button>
        <button type="button" title="Árvore de objetos" aria-pressed={arvore} onClick={() => setArvore(!arvore)} className={`${botao} ${arvore ? ativo : ""}`}><ListTree className="h-4 w-4" /></button>
        <button type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!historico.current.length}
          onClick={() => { const ant = historico.current.pop(); if (ant) { setDesenhos(ant); guardar(ant); setSelecionado(null) } }} className={`${botao} disabled:opacity-30`}>
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" title="Apagar todos os desenhos" aria-label="Apagar todos os desenhos" disabled={!desenhos.length}
          onClick={() => { mudar([]); setSelecionado(null) }} className={`${botao} disabled:opacity-30`}>
          <XCircle className="h-4 w-4" />
        </button>
        <button type="button" title={barraFav ? "Esconder a barra de favoritos" : "Mostrar a barra de favoritos"} aria-label="Barra de favoritos" aria-pressed={barraFav}
          onClick={alternarBarraFav} className={`${botao} ${barraFav && favoritas.length ? "text-[#D2A63C]" : ""}`}>
          <Star className="h-4 w-4" fill={barraFav && favoritas.length ? "currentColor" : "none"} />
        </button>
      </div>
      {aberto === "cursores" && (
        <div role="menu" aria-label="Cursores" data-desenhos className={menuCls}>
          <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">Cursores</p>
          {CURSORES.map(([m, nome, Ic]) => (
            <button key={m} role="menuitem" type="button" className={`${itemCls} ${cursor === m ? "text-[#D2A63C]" : ""}`}
              onClick={() => { setCursor(m); setFerramenta(null); setEspecial(null); setAberto(null) }}>
              <Ic className="h-4 w-4 shrink-0 opacity-80" />{nome}
            </button>
          ))}
        </div>
      )}
      {typeof aberto === "number" && (
        <div role="menu" aria-label={GRUPOS[aberto].nome} data-desenhos className={menuCls}>
          {GRUPOS[aberto].itens.map((f, k) => {
            const nome = INFO[f][0], Ic = ICONES_DESENHO[f] ?? INFO[f][1]
            const secao = GRUPOS[aberto].secoes?.find(([, i]) => i === k)?.[0]
            return (
              <div key={f}>
                {(secao || k === 0) && <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">{secao ?? GRUPOS[aberto].nome}</p>}
                <div className="group flex items-center">
                  <button role="menuitem" type="button" onClick={() => escolher(aberto, k)} className={`${itemCls} ${ferramenta === f ? "text-[#D2A63C]" : ""}`}>
                    <Ic className="h-4 w-4 shrink-0 opacity-80" />
                    <span className="flex-1">{nome}</span>
                    {CLIQUES[f] > 1 && <span className="text-[10px] text-[var(--mc-fraco,#a1a1aa)]">{CLIQUES[f]} pts</span>}
                  </button>
                  <button type="button" title={favoritas.includes(f) ? "Tirar dos favoritos" : "Juntar aos favoritos"} aria-pressed={favoritas.includes(f)} onClick={() => alternarFavorita(f)}
                    className={`px-2.5 ${favoritas.includes(f) ? "text-[#D2A63C]" : "text-[var(--mc-fraco,#a1a1aa)] opacity-0 group-hover:opacity-100"}`}>
                    <Star className="h-3.5 w-3.5" fill={favoritas.includes(f) ? "currentColor" : "none"} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {aberto === "icones" && (
        <div role="menu" aria-label="Ícones, autocolantes e emojis" data-desenhos className={`${menuCls} px-2`}>
          {([["Ícones", ICONES, "icone"], ["Emojis", EMOJIS, "icone"], ["Stickers", STICKERS, "sticker"]] as const).map(([titulo, lista, tipo]) => (
            <div key={titulo}>
              <p className="px-1 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">{titulo}</p>
              <div className="grid grid-cols-8 gap-0.5">
                {lista.map((c) => (
                  <button key={`${tipo}${c}`} type="button" title={c} onClick={() => { setSimbolo(c); setFerramenta(tipo); setPontos([]); setAberto(null); setEspecial(null) }}
                    className={`grid h-8 place-items-center rounded-md hover:bg-[var(--mc-hover,rgba(255,255,255,0.08))] ${tipo === "sticker" ? "text-[22px]" : "text-[16px]"} text-[var(--mc-forte,#e4e4e7)]`}>{c}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {aberto === "ocultar" && (
        <div role="menu" aria-label="Ocultar" data-desenhos className={`${menuCls} top-auto bottom-10 w-60`}>
          <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">Ocultar</p>
          <button type="button" className={itemCls} onClick={() => setVisiveis(!visiveis)}>{visiveis ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-[#D2A63C]" />}Desenhos</button>
          {onOcultar && <>
            <button type="button" className={itemCls} onClick={() => setOcultos({ ...ocultos, indicadores: !ocultos.indicadores })}>{ocultos.indicadores ? <EyeOff className="h-4 w-4 text-[#D2A63C]" /> : <Eye className="h-4 w-4" />}Indicadores</button>
            <button type="button" className={itemCls} onClick={() => setOcultos({ ...ocultos, posicoes: !ocultos.posicoes })}>{ocultos.posicoes ? <EyeOff className="h-4 w-4 text-[#D2A63C]" /> : <Eye className="h-4 w-4" />}Posições e ordens</button>
          </>}
          <button type="button" className={itemCls} onClick={() => {
            const tudo = !(!visiveis && (!onOcultar || (ocultos.indicadores && ocultos.posicoes)))
            setVisiveis(!tudo); setOcultos({ indicadores: tudo, posicoes: tudo })
          }}><EyeOff className="h-4 w-4" />Tudo</button>
        </div>
      )}
      {favoritas.length > 0 && visiveis && barraFav && (
        <div aria-label="Barra de favoritos" data-desenhos style={{ left: favPos.x, top: favPos.y }}
          className="absolute z-[9] flex items-center gap-0.5 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)]/95 p-0.5 shadow-lg backdrop-blur">
          <span title="Arrastar" className="grid h-7 w-4 cursor-grab touch-none place-items-center text-[var(--mc-fraco,#a1a1aa)] active:cursor-grabbing"
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); arrastoFav.current = { dx: e.clientX - favPos.x, dy: e.clientY - favPos.y } }}
            onPointerMove={(e) => { const a = arrastoFav.current; if (a) setFavPos({ x: Math.max(0, e.clientX - a.dx), y: Math.max(0, e.clientY - a.dy) }) }}
            onPointerUp={() => { arrastoFav.current = null; try { localStorage.setItem(CHAVE_FAV_POS, JSON.stringify(favPos)) } catch { /* cheio */ } }}>
            <GripVertical className="h-3.5 w-3.5" />
          </span>
          {favoritas.map((f) => {
            const nome = INFO[f][0], Ic = ICONES_DESENHO[f] ?? INFO[f][1]
            return (
              <button key={f} type="button" title={nome} aria-label={nome} aria-pressed={ferramenta === f && !especial} onClick={() => escolherFerramenta(f)}
                className={`${botao} ${ferramenta === f && !especial ? ativo : ""}`}>
                <Ic className="h-4 w-4" />
              </button>
            )
          })}
        </div>
      )}
      {arvore && (
        <div aria-label="Árvore de objetos" data-desenhos className="absolute bottom-8 right-16 z-[10] flex max-h-[60%] w-72 flex-col rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] shadow-xl">
          <div className="flex items-center justify-between border-b border-[var(--mc-borda,rgba(255,255,255,0.1))] px-3 py-2">
            <p className="text-[12px] font-semibold text-[var(--mc-forte,#e4e4e7)]">Árvore de objetos · {desenhos.length}</p>
            <button type="button" title="Fechar" onClick={() => setArvore(false)} className="text-[var(--mc-fraco,#a1a1aa)] hover:text-[var(--mc-forte,#fff)]"><XCircle className="h-4 w-4" /></button>
          </div>
          <div className="overflow-y-auto py-1">
            {!desenhos.length && <p className="px-3 py-3 text-[12px] text-[var(--mc-fraco,#a1a1aa)]">Ainda não há desenhos neste ativo.</p>}
            {pastas.map((pasta) => (
              <div key={pasta || "_"}>
                {pasta && <p className="flex items-center gap-1.5 px-3 pb-0.5 pt-1.5 text-[11px] font-semibold text-[var(--mc-fraco,#a1a1aa)]"><Folder className="h-3.5 w-3.5" />{pasta}</p>}
                {desenhos.map((d, i) => (d.grupo ?? "") !== pasta ? null : (
                  <div key={d.id} className={`group flex items-center gap-1 px-2 py-1 text-[12px] ${selecionado === d.id ? "bg-[#D2A63C]/15" : "hover:bg-[var(--mc-hover,rgba(255,255,255,0.06))]"} ${pasta ? "pl-6" : ""}`}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.cor ?? COR }} />
                    <button type="button" onClick={() => setSelecionado(d.id)} className={`flex-1 truncate text-left ${d.oculto ? "text-[var(--mc-fraco,#a1a1aa)] line-through" : "text-[var(--mc-forte,#e4e4e7)]"}`}>
                      {d.nome ?? INFO[d.tipo as FerramentaDesenho]?.[0] ?? d.tipo}{d.tfs?.length ? ` · ${d.tfs.join(",")}` : ""}
                    </button>
                    <button type="button" title="Mudar o nome" onClick={() => { const n = window.prompt("Nome", d.nome ?? "")?.trim(); if (n != null) alterar(d.id, { nome: n || undefined }) }} className="opacity-60 hover:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Pasta" onClick={() => { const n = window.prompt("Pasta (vazio = nenhuma)", d.grupo ?? "")?.trim(); if (n != null) alterar(d.id, { grupo: n || undefined }) }} className="opacity-60 hover:opacity-100"><Folder className="h-3.5 w-3.5" /></button>
                    <button type="button" title={d.oculto ? "Mostrar" : "Ocultar"} onClick={() => alterar(d.id, { oculto: !d.oculto })} className="opacity-60 hover:opacity-100">{d.oculto ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
                    <button type="button" title={d.bloq ? "Desbloquear" : "Bloquear"} onClick={() => alterar(d.id, { bloq: !d.bloq })} className="opacity-60 hover:opacity-100">{d.bloq ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</button>
                    <button type="button" title="Para cima (por cima dos outros)" disabled={i === desenhos.length - 1} onClick={() => { const ds = desenhos.slice(); [ds[i], ds[i + 1]] = [ds[i + 1], ds[i]]; mudar(ds) }} className="opacity-60 hover:opacity-100 disabled:opacity-20">▲</button>
                    <button type="button" title="Apagar" onClick={() => { mudar(desenhos.filter((x) => x.id !== d.id)); if (selecionado === d.id) setSelecionado(null) }} className="opacity-60 hover:text-[#F23645] hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {desenhoDefs && (
        <DefinicoesDesenho d={desenhoDefs} nome={desenhoDefs.nome ?? INFO[desenhoDefs.tipo as FerramentaDesenho]?.[0] ?? "Desenho"}
          coordenadas={!ANCORADOS.has(desenhoDefs.tipo)}
          onMudar={(mud) => alterar(desenhoDefs.id, mud)} onFechar={() => setDefsDesenho(null)} />
      )}
    </>
  )
}
