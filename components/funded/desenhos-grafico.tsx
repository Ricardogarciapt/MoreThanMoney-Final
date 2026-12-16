"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  Activity, ArrowBigDown, ArrowBigUp, ArrowLeftRight, ArrowUpDown, ArrowUpRight, Brush, CalendarRange, Circle, Copy, Crosshair,
  Eye, EyeOff, Flag, GitFork, Grid3x3, Highlighter, Lock, Magnet, MessageSquare, Minus, MousePointer2, MoveRight, Orbit, PenLine,
  Pin, Radius, Route, Ruler, Slash, Spline, Square, Tag, Trash2, Triangle, TrendingDown, TrendingUp, Type, Undo2, Unlock,
  Waves, Workflow, XCircle,
} from "lucide-react"
import {
  CLIQUES, COM_TEXTO, clonarDesenho, comPontos, criarDesenho, distSegmento, guardarDesenhos, lerDesenhos, moverDesenho,
  niveisFibo, pontosDe, precoNaLinha, riscoRetorno, simplificarTraco,
  type Desenho, type FerramentaDesenho, type PontoDesenho,
} from "@/lib/webtrader/desenhos"
import { desenharExtra } from "./desenhos-extra"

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
interface Geo { pts: Array<[number, number]>; caixa: boolean; linhaH?: number; linhaV?: number; desdeX?: number }
/** Desenhos que se apanham pela área (não só pelas linhas). */
const CAIXA = new Set(["retangulo", "regua", "longa", "curta", "fibo", "fiboext", "intervalopreco", "intervalodatas", "ganncaixa", "elipse", "xabcd", "ombros", "triangulopad", "triangulo", "nota"])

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
  definir(desenhos: Desenho[], provisorio: Desenho | null, visiveis: boolean, selecionado: string | null) {
    this.desenhos = desenhos; this.provisorio = provisorio; this.visiveis = visiveis; this.selecionado = selecionado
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
              fmt: (p: number) => fmt(p),
              etiqueta: (txt: string, xx: number, yy: number, fundo: string) => etiqueta(txt, xx, yy, fundo),
            }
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
              const cor = d.cor ?? COR
              ctx.lineWidth = d.w ?? 1.5
              ctx.setLineDash(d === this.provisorio || d.tr ? [4, 4] : [])
              ctx.strokeStyle = cor; ctx.fillStyle = cor
              if (d !== this.provisorio) {
                // Pegas e área para selecionar (em píxeis).
                const ps = pontosDe(d).map((q) => [d.tipo === "horizontal" ? W / 2 : x(q.t), d.tipo === "vertical" ? H / 2 : y(q.p)] as [number | null, number | null])
                if (ps.every(([a, b]) => a != null && b != null)) {
                  const g: Geo = { pts: ps as Array<[number, number]>, caixa: CAIXA.has(d.tipo) }
                  if (d.tipo === "horizontal" || d.tipo === "raioh" || d.tipo === "cruz") g.linhaH = ps[0][1] as number
                  if (d.tipo === "raioh") g.desdeX = ps[0][0] as number
                  if (d.tipo === "vertical" || d.tipo === "cruz") g.linhaV = ps[0][0] as number
                  if (d.tipo === "longa" || d.tipo === "curta") { const [p0] = g.pts; if (Math.abs(g.pts[2][0] - p0[0]) <= 20) g.pts = [...g.pts, [p0[0] + 120, p0[1]]] }
                  this.geo.set(d.id, g)
                }
              }
              if ("pts" in d) { desenharExtra(d, { ...ajudas, cor }); ctx.lineWidth = d.w ?? 1.5; continue }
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
                ctx.globalAlpha = 0.12
                ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
                ctx.globalAlpha = 1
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
                const x1 = x(d.a.t), x2 = x(d.b.t), ya = y(d.a.p), yb = y(d.b.p)
                if (x1 == null) continue
                if (x2 != null && ya != null && yb != null) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x1, ya); ctx.lineTo(x2, yb); ctx.stroke(); ctx.setLineDash(d.tr ? [4, 4] : []) }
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
            // Pegas do desenho selecionado.
            const g = this.selecionado ? this.geo.get(this.selecionado) : null
            if (g) {
              ctx.lineWidth = 1.5
              for (const [a, b] of g.pts) {
                ctx.beginPath(); ctx.arc(a, b, 4.5, 0, Math.PI * 2)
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
  raio: ["Raio", ic(MoveRight)],
  alargada: ["Linha alargada", ic(Slash)],
  seta: ["Seta", ic(ArrowUpRight)],
  horizontal: ["Linha horizontal", ic(Minus)],
  raioh: ["Raio horizontal", ic(ArrowLeftRight)],
  vertical: ["Linha vertical", VerticalIcone],
  cruz: ["Linha cruzada", ic(Crosshair)],
  canal: ["Canal paralelo", CanalIcone],
  regressao: ["Tendência de regressão", ic(Activity)],
  ciclicas: ["Linhas cíclicas", ic(Grid3x3)],
  fibo: ["Retração de Fibonacci", FiboIcone],
  fiboext: ["Extensão de Fibonacci pela tendência", FiboIcone],
  fibotempo: ["Zonas temporais de Fibonacci", ic(CalendarRange)],
  fibotempotend: ["Tempo de Fibonacci pela tendência", ic(CalendarRange)],
  fibocirculos: ["Círculos de Fibonacci", ic(Orbit)],
  fiboarcos: ["Arcos de resistência de Fibonacci", ic(Radius)],
  fibofan: ["Leque de resistência de Fibonacci", ic(Workflow)],
  gannfan: ["Leque de Gann", ic(Workflow)],
  ganncaixa: ["Caixa de Gann", ic(Grid3x3)],
  pitchfork: ["Forquilha (Andrews)", ic(GitFork)],
  schiff: ["Forquilha de Schiff", ic(GitFork)],
  schiffmod: ["Forquilha de Schiff modificada", ic(GitFork)],
  pitchforkint: ["Forquilha interior", ic(GitFork)],
  xabcd: ["Padrão XABCD (Gartley, Borboleta, Caranguejo, Morcego)", ic(Waves)],
  abcd: ["Padrão ABCD", ic(Waves)],
  ombros: ["Ombro-cabeça-ombro", ic(Waves)],
  triangulopad: ["Padrão de triângulo", ic(Triangle)],
  tresimpulsos: ["Três impulsos (three drives)", ic(Waves)],
  elliott5: ["Onda de impulso de Elliott (12345)", ic(Route)],
  elliottabc: ["Onda de correção de Elliott (ABC)", ic(Route)],
  elliotttri: ["Triângulo de Elliott (ABCDE)", ic(Route)],
  elliottwxy: ["Combinação dupla de Elliott (WXY)", ic(Route)],
  elliottwxyxz: ["Combinação tripla de Elliott (WXYXZ)", ic(Route)],
  longa: ["Posição longa (entrada, stop, alvo)", ic(TrendingUp)],
  curta: ["Posição curta (entrada, stop, alvo)", ic(TrendingDown)],
  regua: ["Régua: preço, % e velas", ic(Ruler)],
  intervalopreco: ["Intervalo de preço", ic(ArrowUpDown)],
  intervalodatas: ["Intervalo de datas", ic(ArrowLeftRight)],
  previsao: ["Previsão", ic(TrendingUp)],
  projecao: ["Projeção", ic(Spline)],
  pincel: ["Pincel (arrastar)", ic(Brush)],
  marcador: ["Marcador (arrastar)", ic(Highlighter)],
  retangulo: ["Retângulo", ic(Square)],
  circulo: ["Círculo", ic(Circle)],
  elipse: ["Elipse", ic(Circle)],
  triangulo: ["Triângulo", ic(Triangle)],
  arco: ["Arco", ic(Spline)],
  curva: ["Curva", ic(Spline)],
  polilinha: ["Polilinha (duplo clique acaba)", ic(PenLine)],
  texto: ["Texto", ic(Type)],
  nota: ["Nota com seta (balão)", ic(MessageSquare)],
  etiquetapreco: ["Etiqueta de preço", ic(Tag)],
  setacima: ["Marca de seta para cima", ic(ArrowBigUp)],
  setabaixo: ["Marca de seta para baixo", ic(ArrowBigDown)],
  bandeira: ["Bandeira", ic(Flag)],
}

const GRUPOS: Array<{ nome: string; itens: FerramentaDesenho[] }> = [
  { nome: "Linhas", itens: ["tendencia", "raio", "alargada", "seta", "horizontal", "raioh", "vertical", "cruz", "canal", "regressao", "ciclicas"] },
  { nome: "Fibonacci e Gann", itens: ["fibo", "fiboext", "fibotempo", "fibotempotend", "fibocirculos", "fiboarcos", "fibofan", "gannfan", "ganncaixa", "pitchfork", "schiff", "schiffmod", "pitchforkint"] },
  { nome: "Padrões e ondas", itens: ["xabcd", "abcd", "ombros", "triangulopad", "tresimpulsos", "elliott5", "elliottabc", "elliotttri", "elliottwxy", "elliottwxyxz"] },
  { nome: "Previsão e medição", itens: ["longa", "curta", "regua", "intervalopreco", "intervalodatas", "previsao", "projecao"] },
  { nome: "Formas e pincel", itens: ["pincel", "marcador", "retangulo", "circulo", "elipse", "triangulo", "arco", "curva", "polilinha"] },
  { nome: "Anotações", itens: ["texto", "nota", "etiquetapreco", "setacima", "setabaixo", "bandeira"] },
]

const CORES = ["#E9C46A", "#2962FF", "#089981", "#F23645", "#FF9800", "#9C27B0", "#00BCD4", "#FFFFFF", "#787B86"]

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
function acertar(geo: Map<string, Geo>, ordem: string[], selecionado: string | null, px: number, py: number): { id: string; pega: number | null } | null {
  if (selecionado) {
    const g = geo.get(selecionado)
    const k = g?.pts.findIndex(([a, b]) => Math.hypot(a - px, b - py) <= 7) ?? -1
    if (g && k >= 0 && g.linhaH == null && g.linhaV == null) return { id: selecionado, pega: k }
  }
  for (let i = ordem.length - 1; i >= 0; i--) {
    const g = geo.get(ordem[i]); if (!g) continue
    if (g.linhaH != null && Math.abs(py - g.linhaH) <= 5 && (g.desdeX == null || px >= g.desdeX - 5)) return { id: ordem[i], pega: null }
    if (g.linhaV != null && Math.abs(px - g.linhaV) <= 5) return { id: ordem[i], pega: null }
    if (g.linhaH != null || g.linhaV != null) continue
    if (g.pts.length === 1) { if (Math.hypot(g.pts[0][0] - px, g.pts[0][1] - py) <= 14) return { id: ordem[i], pega: null }; continue }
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

export default function DesenhosGrafico({ chart, serie, symbol }: { chart: any; serie: any; symbol: string }) {
  const [desenhos, setDesenhos] = useState<Desenho[]>([])
  const [ferramenta, setFerramenta] = useState<FerramentaDesenho | null>(null)
  const [pontos, setPontos] = useState<PontoDesenho[]>([])
  const [rato, setRato] = useState<PontoDesenho | null>(null)
  const [visiveis, setVisiveis] = useState(true)
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [aberto, setAberto] = useState<number | null>(null)
  const [ultimo, setUltimo] = useState<number[]>(() => GRUPOS.map(() => 0))
  const [ima, setIma] = useState(false)
  const [manter, setManter] = useState(false)
  const [bloqueado, setBloqueado] = useState(false)
  const prim = useRef<PrimitivaDesenhos | null>(null)
  const historico = useRef<Desenho[][]>([])
  const traco = useRef<Array<PontoDesenho & { x: number; y: number }> | null>(null)
  const estado = useRef({ desenhos, selecionado, bloqueado, visiveis, ferramenta })
  estado.current = { desenhos, selecionado, bloqueado, visiveis, ferramenta }

  useEffect(() => { setDesenhos(lerDesenhos(symbol)); setFerramenta(null); setPontos([]); setSelecionado(null); historico.current = [] }, [symbol])

  useEffect(() => {
    if (!chart || !serie) return
    const p = new PrimitivaDesenhos(chart)
    serie.attachPrimitive(p as any)
    prim.current = p
    return () => { try { serie.detachPrimitive(p as any) } catch { /* série já removida */ } prim.current = null }
  }, [chart, serie])

  // O desenho a meio (do primeiro clique até ao rato) vê-se tracejado.
  const livre = ferramenta != null && CLIQUES[ferramenta] === 0
  const provisorio = ferramenta && pontos.length && (rato || livre)
    ? criarDesenho(ferramenta, rato && ferramenta !== "pincel" && ferramenta !== "marcador" ? [...pontos, rato] : pontos, "…")
    : null
  useEffect(() => { prim.current?.definir(desenhos, provisorio, visiveis, selecionado) })

  const mudar = useCallback((novos: Desenho[], guardarHistorico = true) => {
    if (guardarHistorico) historico.current = [...historico.current.slice(-49), estado.current.desenhos]
    setDesenhos(novos); guardarDesenhos(symbol, novos)
  }, [symbol])

  const acabar = useCallback((juntos: PontoDesenho[]) => {
    const f = estado.current.ferramenta
    if (!f) return
    const texto = COM_TEXTO.has(f) ? window.prompt(f === "nota" ? "Texto da nota" : "Texto no gráfico") ?? "" : ""
    const d = criarDesenho(f, juntos, texto)
    if (d) { mudar([...estado.current.desenhos, d]); setSelecionado(d.id) }
    setPontos([]); setRato(null)
    if (!manter) setFerramenta(null)
  }, [manter, mudar])

  // Teclado: Esc cancela/desseleciona; Enter acaba a polilinha; Delete apaga; Ctrl+Z desfaz.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable)) return
      const { selecionado: sel, desenhos: ds, ferramenta: f } = estado.current
      if (e.key === "Escape") { setFerramenta(null); setPontos([]); setSelecionado(null); setAberto(null) }
      else if (e.key === "Enter" && f === "polilinha" && pontos.length >= 2) acabar(pontos)
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); mudar(ds.filter((d) => d.id !== sel)); setSelecionado(null) }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && historico.current.length) {
        e.preventDefault()
        const ant = historico.current.pop()!
        setDesenhos(ant); guardarDesenhos(symbol, ant); setSelecionado(null)
      }
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [acabar, mudar, pontos, symbol])

  /** Tempo e preço de um ponto do ecrã (com tempo para lá da última vela e íman nos OHLC). */
  const pontoEm = useCallback((x: number, y: number, comIma: boolean): PontoDesenho | null => {
    const p = serie?.coordinateToPrice(y)
    const ts = chart?.timeScale()
    let t: number | null = ts?.coordinateToTime(x) ?? null
    if (t == null) {
      const l = ts?.coordinateToLogical?.(x)
      t = l == null ? null : prim.current?.tempoDoIndice(l) ?? null
    }
    if (p == null || t == null) return null
    let preco = Number(p)
    if (comIma && prim.current) {
      const dados = prim.current.dados()
      const i = prim.current.indice(Number(t))
      const v = i != null && Number.isInteger(i) ? dados[i] : null
      if (v && v.open != null) {
        const cands = [v.open, v.high, v.low, v.close].map(Number)
        const melhor = cands.reduce((m, c) => Math.abs((serie.priceToCoordinate(c) ?? 1e9) - y) < Math.abs((serie.priceToCoordinate(m) ?? 1e9) - y) ? c : m)
        if (Math.abs((serie.priceToCoordinate(melhor) ?? 1e9) - y) <= 40) preco = melhor
      }
    }
    return { t: Number(t), p: preco }
  }, [chart, serie])

  const local = (e: { clientX: number; clientY: number; currentTarget: EventTarget | null }) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }

  const premir = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ferramenta) return
    e.preventDefault(); e.stopPropagation()
    const [lx, ly] = local(e)
    const pt = pontoEm(lx, ly, ima); if (!pt) return
    if (ferramenta === "pincel" || ferramenta === "marcador") {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      traco.current = [{ ...pt, x: lx, y: ly }]
      setPontos([pt]); return
    }
    if (e.detail >= 2 && ferramenta === "polilinha") { if (pontos.length >= 2) acabar(pontos); return }
    const juntos = [...pontos, pt]
    if (CLIQUES[ferramenta] === 0 || juntos.length < CLIQUES[ferramenta]) { setPontos(juntos); return }
    acabar(juntos)
  }
  const mexer = (e: React.PointerEvent<HTMLDivElement>) => {
    const [lx, ly] = local(e)
    if (traco.current) {
      const pt = pontoEm(lx, ly, false); if (!pt) return
      traco.current.push({ ...pt, x: lx, y: ly })
      setPontos(simplificarTraco(traco.current).map(({ t, p }) => ({ t, p })))
      return
    }
    if (pontos.length) setRato(pontoEm(lx, ly, ima))
  }
  const largar = () => {
    if (!traco.current) return
    const pts = simplificarTraco(traco.current).map(({ t, p }) => ({ t, p }))
    traco.current = null
    if (pts.length >= 2) acabar(pts); else setPontos([])
  }

  // Selecionar e arrastar desenhos com o cursor: escuta em captura no gráfico e, se acertar num
  // desenho, engole o evento (o gráfico não arrasta).
  useEffect(() => {
    const el: HTMLElement | null = chart?.chartElement?.() ?? null
    if (!el || !serie) return
    let arrasto: { id: string; pega: number | null; x0: number; y0: number; orig: Desenho; ini: PontoDesenho | null; mexeu: boolean } | null = null
    let engolir = false
    const parar = (e: Event) => { if (engolir) { e.stopPropagation(); e.preventDefault() } }
    const baixo = (e: PointerEvent) => {
      const s = estado.current
      if (s.ferramenta || !s.visiveis || !prim.current || e.button > 0) return
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      const hit = acertar(prim.current.geo, s.desenhos.map((d) => d.id), s.selecionado, px, py)
      if (!hit) { engolir = false; if (s.selecionado) setSelecionado(null); return }
      engolir = true
      e.stopPropagation(); e.preventDefault()
      setSelecionado(hit.id)
      const orig = s.desenhos.find((d) => d.id === hit.id)
      if (!orig || s.bloqueado) return
      arrasto = { id: hit.id, pega: hit.pega, x0: px, y0: py, orig, ini: pontoEm(px, py, false), mexeu: false }
      window.addEventListener("pointermove", mover)
      window.addEventListener("pointerup", soltar, { once: true })
    }
    const mover = (e: PointerEvent) => {
      if (!arrasto || !prim.current) return
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      if (!arrasto.mexeu && Math.hypot(px - arrasto.x0, py - arrasto.y0) < 3) return
      arrasto.mexeu = true
      const agora = pontoEm(px, py, arrasto.pega != null && ima)
      if (!agora || !arrasto.ini) return
      let novo: Desenho
      if (arrasto.pega != null) {
        const pts = pontosDe(arrasto.orig).slice()
        pts[arrasto.pega] = agora
        novo = comPontos(arrasto.orig, pts)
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
      const ds = estado.current.desenhos.map((d) => (d.id === arrasto!.id ? novo : d))
      setDesenhos(ds)
    }
    const soltar = () => {
      window.removeEventListener("pointermove", mover)
      engolir = false
      if (arrasto?.mexeu) {
        historico.current = [...historico.current.slice(-49), estado.current.desenhos.map((d) => (d.id === arrasto!.id ? arrasto!.orig : d))]
        guardarDesenhos(symbol, estado.current.desenhos)
      }
      arrasto = null
    }
    const op = { capture: true } as const
    el.addEventListener("pointerdown", baixo, op)
    el.addEventListener("mousedown", parar, op)
    el.addEventListener("touchstart", parar, op)
    el.addEventListener("mousemove", parar, op)
    return () => {
      el.removeEventListener("pointerdown", baixo, op)
      el.removeEventListener("mousedown", parar, op)
      el.removeEventListener("touchstart", parar, op)
      el.removeEventListener("mousemove", parar, op)
      window.removeEventListener("pointermove", mover)
    }
  }, [chart, serie, symbol, pontoEm, ima])

  const sel = selecionado ? desenhos.find((d) => d.id === selecionado) ?? null : null
  const estilo = (mud: Partial<Desenho>) => { if (sel) mudar(desenhos.map((d) => (d.id === sel.id ? ({ ...d, ...mud } as Desenho) : d))) }

  const escolher = (g: number, k: number) => {
    const f = GRUPOS[g].itens[k]
    setUltimo((u) => u.map((v, i) => (i === g ? k : v)))
    setFerramenta(f); setPontos([]); setAberto(null); setSelecionado(null)
  }

  const botao = "grid h-7 w-8 place-items-center rounded-md text-[var(--mc-fraco,#a1a1aa)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.1))] hover:text-[var(--mc-forte,#fff)]"
  const ativo = "bg-[#D2A63C]/20 text-[#D2A63C]"
  return (
    <>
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
      {ferramenta && (
        <div data-desenhos className="pointer-events-none absolute left-1/2 top-2 z-[9] -translate-x-1/2 rounded-md bg-[var(--mc-fundo,#131722)]/90 px-2 py-0.5 text-[11px] text-[var(--mc-fraco,#a1a1aa)] ring-1 ring-[var(--mc-borda,rgba(255,255,255,0.1))]">
          {INFO[ferramenta][0]}
          {CLIQUES[ferramenta] > 1 ? ` · ponto ${Math.min(pontos.length + 1, CLIQUES[ferramenta])} de ${CLIQUES[ferramenta]}` : ferramenta === "polilinha" ? " · duplo clique ou Enter para acabar" : ""}
          {" · Esc cancela"}
        </div>
      )}
      {sel && !ferramenta && (
        <div role="toolbar" aria-label="Desenho selecionado" data-desenhos className="absolute left-1/2 top-2 z-[9] flex -translate-x-1/2 items-center gap-1 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] px-1.5 py-1 shadow-lg">
          <span className="px-1 text-[11px] text-[var(--mc-fraco,#a1a1aa)]">{INFO[sel.tipo as FerramentaDesenho]?.[0]}</span>
          {CORES.map((c) => (
            <button key={c} type="button" title="Cor" aria-label={`Cor ${c}`} onClick={() => estilo({ cor: c })}
              className={`h-4 w-4 rounded-full ring-1 ${(sel.cor ?? COR) === c ? "ring-2 ring-[#D2A63C]" : "ring-black/30"}`} style={{ background: c }} />
          ))}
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
          {(sel.tipo === "texto" || sel.tipo === "nota") && (
            <button type="button" title="Editar texto" onClick={() => {
              const atual = "texto" in sel ? sel.texto ?? "" : ""
              const novo = window.prompt("Texto", atual)?.trim()
              if (novo) estilo({ texto: novo.slice(0, 120) } as Partial<Desenho>)
            }} className={`${botao} h-6 w-6`}><Type className="h-3.5 w-3.5" /></button>
          )}
          <button type="button" title="Clonar" onClick={() => { const c = clonarDesenho(sel); mudar([...desenhos, c]); setSelecionado(c.id) }} className={`${botao} h-6 w-6`}><Copy className="h-3.5 w-3.5" /></button>
          <button type="button" title="Apagar (Delete)" onClick={() => { mudar(desenhos.filter((d) => d.id !== sel.id)); setSelecionado(null) }} className={`${botao} h-6 w-6 hover:text-[#F23645]`}><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      )}
      <div role="toolbar" aria-label="Desenhos" data-desenhos className="absolute left-1 top-10 z-[9] max-h-[calc(100%-5rem)] flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] p-0.5 backdrop-blur [scrollbar-width:none]">
        <button type="button" title="Cursor (Esc)" aria-pressed={!ferramenta} onClick={() => { setFerramenta(null); setPontos([]); setAberto(null) }} className={`${botao} ${!ferramenta ? "text-[#D2A63C]" : ""}`}><MousePointer2 className="h-4 w-4" /></button>
        {GRUPOS.map((g, gi) => {
          const f = g.itens[ultimo[gi]]
          const Ic = INFO[f][1]
          const noGrupo = ferramenta != null && g.itens.includes(ferramenta)
          return (
            <div key={g.nome} className="relative flex">
              <button type="button" title={`${INFO[f][0]}`} aria-label={INFO[f][0]} aria-pressed={ferramenta === f}
                onClick={() => (ferramenta === f ? setFerramenta(null) : escolher(gi, ultimo[gi]))}
                className={`${botao} ${noGrupo ? ativo : ""}`}>
                <Ic className={`h-4 w-4 ${f === "longa" ? "text-[#089981]" : f === "curta" ? "text-[#F23645]" : ""}`} />
              </button>
              <button type="button" title={g.nome} aria-label={`Mais: ${g.nome}`} aria-expanded={aberto === gi}
                onClick={() => setAberto(aberto === gi ? null : gi)}
                className="absolute -right-0.5 bottom-0 h-2.5 w-2.5 text-[8px] leading-none text-[var(--mc-fraco,#a1a1aa)] hover:text-[#D2A63C]">◢</button>
            </div>
          )
        })}
        <span className="mx-1 my-0.5 h-px shrink-0 bg-[var(--mc-borda,rgba(255,255,255,0.1))]" />
        <button type="button" title={ima ? "Íman ligado (prende aos OHLC)" : "Íman: prender aos OHLC"} aria-pressed={ima} onClick={() => setIma(!ima)} className={`${botao} ${ima ? ativo : ""}`}><Magnet className="h-4 w-4" /></button>
        <button type="button" title={manter ? "Manter ferramenta: ligado" : "Manter a ferramenta depois de desenhar"} aria-pressed={manter} onClick={() => setManter(!manter)} className={`${botao} ${manter ? ativo : ""}`}><Pin className="h-4 w-4" /></button>
        <button type="button" title={bloqueado ? "Desbloquear desenhos" : "Bloquear todos os desenhos"} aria-pressed={bloqueado} onClick={() => setBloqueado(!bloqueado)} className={`${botao} ${bloqueado ? ativo : ""}`}>{bloqueado ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}</button>
        <button type="button" title={visiveis ? "Ocultar desenhos" : "Mostrar desenhos"} aria-pressed={!visiveis} onClick={() => setVisiveis(!visiveis)} className={botao}>
          {visiveis ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>
        <button type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!historico.current.length}
          onClick={() => { const ant = historico.current.pop(); if (ant) { setDesenhos(ant); guardarDesenhos(symbol, ant); setSelecionado(null) } }} className={`${botao} disabled:opacity-30`}>
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" title="Apagar todos os desenhos" aria-label="Apagar todos os desenhos" disabled={!desenhos.length}
          onClick={() => { mudar([]); setSelecionado(null) }} className={`${botao} disabled:opacity-30`}>
          <XCircle className="h-4 w-4" />
        </button>
      </div>
      {aberto != null && (
        <div role="menu" aria-label={GRUPOS[aberto].nome} data-desenhos
          className="absolute left-11 top-10 z-[10] max-h-[calc(100%-5rem)] w-72 overflow-y-auto rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] py-1 shadow-xl">
          <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">{GRUPOS[aberto].nome}</p>
          {GRUPOS[aberto].itens.map((f, k) => {
            const [nome, Ic] = INFO[f]
            return (
              <button key={f} role="menuitem" type="button" onClick={() => escolher(aberto, k)}
                className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12.5px] text-[var(--mc-forte,#e4e4e7)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.08))] ${ferramenta === f ? "text-[#D2A63C]" : ""}`}>
                <Ic className="h-4 w-4 shrink-0 opacity-80" />
                <span className="flex-1">{nome}</span>
                {CLIQUES[f] > 1 && <span className="text-[10px] text-[var(--mc-fraco,#a1a1aa)]">{CLIQUES[f]} pts</span>}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
