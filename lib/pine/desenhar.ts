/**
 * MOTOR PINE MTM — põe o resultado de um script no gráfico (lightweight-charts v5), à TradingView:
 *  · plot → linha/histograma/área/pontos (overlay no painel das velas; senão, um painel próprio);
 *  · plotshape/plotchar/plotarrow → marcadores; barcolor → velas recoloridas; hline → linhas de preço;
 *  · bgcolor, fill, label, line, box, linefill, polyline e table → desenhados numa primitiva (canvas),
 *    que acompanha pan, zoom e escala.
 * O resultado chega do worker em JSON (NaN → null, Map → objeto).
 */
import { trTexto } from "./texto-traduzido"
import type { ResultadoPine, VelaP } from "./runtime"

type Cor = { r: number; g: number; b: number; t: number } | null | undefined
type P = Record<string, any>

export interface EstadoPine {
  chart: any
  series: any[]
  marcas: any[]
  primitivas: Array<{ serie: any; prim: any }>
}

export const novoEstadoPine = (): EstadoPine => ({ chart: null, series: [], marcas: [], primitivas: [] })

const css = (c: Cor | string, omissao: string | null = null): string | null => {
  if (typeof c === "string") return c
  if (!c || typeof c !== "object" || c.r == null) return omissao
  return `rgba(${c.r},${c.g},${c.b},${Math.round((1 - (c.t ?? 0) / 100) * 1000) / 1000})`
}
const FONTE: Record<string, number> = { "size.tiny": 9, "size.small": 11, "size.normal": 12, "size.large": 16, "size.huge": 22, "size.auto": 11 }
const tracejado = (estilo: string) => (estilo?.includes("dash") ? [6, 4] : estilo?.includes("dot") ? [2, 3] : [])

/** Tira do gráfico tudo o que o script desenhou. */
export function limparPine(estado: EstadoPine) {
  const chart = estado.chart
  for (const { serie, prim } of estado.primitivas) { try { serie.detachPrimitive(prim) } catch { /* ok */ } }
  for (const m of estado.marcas) { try { m.detach?.() ?? m.setMarkers?.([]) } catch { /* ok */ } }
  if (chart) for (const s of estado.series) { try { chart.removeSeries(s) } catch { /* ok */ } }
  estado.series = []; estado.marcas = []; estado.primitivas = []
}

/** `desloc`: índice, no gráfico, da primeira vela que o script viu (quando correu só nas últimas). */
export function aplicarPine(LW: any, chart: any, serieVelas: any, velas: VelaP[], r: ResultadoPine, estado: EstadoPine, digitos: number, tfSeg: number, desloc = 0) {
  limparPine(estado)
  estado.chart = chart
  const overlay = r.declaracao.overlay
  const n = velas.length
  const tempo = (i: number) => velas[i]?.t
  const precisao = Number(r.declaracao.opcoes.precision ?? (overlay ? digitos : 2))
  const fmt = { type: "price", precision: precisao, minMove: Math.pow(10, -precisao) }
  const pane = overlay ? 0 : chart.panes().length
  let seriePainel: any = overlay ? serieVelas : null
  const seriesPorPlot = new Map<string, any>()

  // ── plots ──
  for (const p of r.plots) {
    if (p.tipo !== "plot" && p.tipo !== "candle") continue
    if (String(p.opcoes.display ?? "") === "display.none") continue
    const estilo = String(p.opcoes.style ?? "plot.style_line")
    const largura = Math.max(1, Number(p.opcoes.linewidth ?? 1))
    const off = Number(p.opcoes.offset ?? 0) || 0
    const base = { priceLineVisible: false, lastValueVisible: !!p.titulo && p.tipo === "plot", crosshairMarkerVisible: false, priceFormat: fmt, title: "" }
    let s: any
    if (p.tipo === "candle") s = chart.addSeries(LW.CandlestickSeries, { ...base, upColor: "#089981", downColor: "#F23645", wickUpColor: "#089981", wickDownColor: "#F23645", borderVisible: false }, pane)
    // No painel das velas o TradingView desenha as colunas a partir do fundo do gráfico sem meter a base (0) na
    // escala: aqui também não entram no auto-escalar (senão a escala ia até 0 e as velas ficavam espalmadas).
    else if (estilo.includes("histogram") || estilo.includes("columns")) s = chart.addSeries(LW.HistogramSeries, { ...base, base: Number(p.opcoes.histbase ?? 0), ...(overlay ? { autoscaleInfoProvider: () => null } : {}) }, pane)
    else if (estilo.includes("area")) s = chart.addSeries(LW.AreaSeries, { ...base, lineWidth: largura }, pane)
    else s = chart.addSeries(LW.LineSeries, {
      ...base, lineWidth: largura, lineType: estilo.includes("step") ? 1 : 0,
      ...(estilo.includes("circles") || estilo.includes("cross") ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: Math.max(1.5, largura) } : {}),
    }, pane)
    const quebra = estilo.endsWith("br") || estilo.includes("histogram") || estilo.includes("columns") || estilo.includes("circles") || estilo.includes("cross")
    const dados: any[] = []
    for (let i = 0; i < n; i++) {
      const j = i + off
      const t = j < n ? tempo(j) : undefined
      if (t == null) continue
      const v = p.valores[i]
      const cor = p.cores[i]
      if (p.tipo === "candle") {
        const o = (p.opcoes.o as any[])?.[i], h = (p.opcoes.h as any[])?.[i], l = (p.opcoes.l as any[])?.[i]
        if (v == null || o == null || h == null || l == null) { dados.push({ time: t }); continue }
        dados.push({ time: t, open: o, high: h, low: l, close: v, ...(cor ? { color: cor, wickColor: cor } : {}) })
        continue
      }
      if (v == null || !Number.isFinite(v)) { if (quebra) dados.push({ time: t }); continue }
      if (cor === null && p.cores.some((c) => c)) { if (quebra) dados.push({ time: t }); else dados.push({ time: t, value: v, color: "rgba(0,0,0,0)" }); continue }
      dados.push(cor ? { time: t, value: v, color: cor } : { time: t, value: v })
    }
    try { s.setData(dados) } catch { /* dados inválidos — ignora este plot */ }
    if (!p.cores.some((c) => c) && p.tipo === "plot") s.applyOptions({ color: "#2196F3" })
    estado.series.push(s)
    seriesPorPlot.set(p.id, s)
    seriePainel ??= s
  }
  if (!seriePainel) {
    // painel sem plots (só formas/fundos): uma série invisível para lhes dar sítio
    const s = chart.addSeries(LW.LineSeries, { visible: false, priceLineVisible: false, lastValueVisible: false }, pane)
    s.setData(velas.map((v) => ({ time: v.t, value: v.c })))
    estado.series.push(s)
    seriePainel = s
  }

  // ── hline ──
  const hlines = new Map<string, number>()
  r.hlines.forEach((h, k) => {
    hlines.set(`hline_${k}`, h.preco)
    try { seriePainel.createPriceLine({ price: h.preco, color: h.cor ?? "rgba(120,123,134,0.6)", lineWidth: 1, lineStyle: h.estilo?.includes("solid") ? 0 : h.estilo?.includes("dotted") ? 1 : 2, axisLabelVisible: false, title: h.titulo ?? "" }) } catch { /* ok */ }
  })

  // ── marcadores (plotshape/plotchar/plotarrow) ──
  const marcas: any[] = []
  for (const p of r.plots) {
    if (p.tipo !== "shape" && p.tipo !== "char" && p.tipo !== "arrow") continue
    const estilo = String(p.opcoes.style ?? "")
    const loc = String(p.opcoes.location ?? "location.abovebar")
    const textos = (p.opcoes.textos ?? {}) as Record<string, { t: string; c: string | null }>
    for (let i = 0; i < n; i++) {
      const v = p.valores[i]
      if (v == null) continue
      const t = tempo(i)
      if (p.tipo === "arrow") {
        marcas.push({ time: t, position: v > 0 ? "belowBar" : "aboveBar", shape: v > 0 ? "arrowUp" : "arrowDown", color: p.cores[i] ?? (v > 0 ? "#089981" : "#F23645"), size: 1 })
        continue
      }
      const forma = p.tipo === "char" ? "circle"
        : /up/.test(estilo) ? "arrowUp" : /down/.test(estilo) ? "arrowDown" : /circle/.test(estilo) ? "circle" : "square"
      const posicao = loc.includes("absolute") ? "atPriceMiddle" : loc.includes("below") || loc.includes("bottom") ? "belowBar" : loc.includes("top") || loc.includes("above") ? "aboveBar" : "inBar"
      const tx = trTexto(textos[i]?.t ?? (p.tipo === "char" ? String(p.opcoes.char ?? "★") : ""))
      const tam = String(p.opcoes.size ?? "size.auto")
      marcas.push({
        time: t, position: posicao, shape: forma, color: p.cores[i] ?? "#2196F3", text: tx,
        size: p.tipo === "char" ? 0 : tam.includes("tiny") ? 0.5 : tam.includes("small") ? 0.8 : tam.includes("large") ? 1.6 : tam.includes("huge") ? 2.2 : 1,
        ...(posicao === "atPriceMiddle" ? { price: v } : {}),
      })
    }
  }
  if (marcas.length) {
    marcas.sort((a, b) => a.time - b.time)
    try { estado.marcas.push(LW.createSeriesMarkers(overlay ? serieVelas : seriePainel, marcas)) } catch { /* ok */ }
  }

  // ── barcolor: velas por cima, só nas barras pintadas ──
  const bc = r.plots.find((p) => p.tipo === "barcolor")
  if (bc) {
    const s = chart.addSeries(LW.CandlestickSeries, { priceLineVisible: false, lastValueVisible: false, borderVisible: false, priceScaleId: "right" }, 0)
    s.setData(velas.map((v, i) => {
      const c = bc.cores[i]
      return c ? { time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, color: c, wickColor: c, borderColor: c } : { time: v.t }
    }))
    estado.series.push(s)
  }

  // ── primitiva: fundos, fills, desenhos e tabelas ──
  const indice = (x: number, xloc: string) => {
    if (xloc !== "xloc.bar_time") return x
    const s = x / 1000
    if (!n) return NaN
    if (s >= velas[n - 1].t) return n - 1 + (s - velas[n - 1].t) / tfSeg
    let lo = 0, hi = n - 1
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (velas[m].t <= s) lo = m; else hi = m - 1 }
    return lo
  }
  const prim = new PrimitivaPine(chart, r, velas, indice, hlines, desloc)
  try { (overlay ? serieVelas : seriePainel).attachPrimitive(prim); estado.primitivas.push({ serie: overlay ? serieVelas : seriePainel, prim }) } catch { /* ok */ }
}

class PrimitivaPine {
  private serie: any = null
  private pedir: (() => void) | null = null
  constructor(
    private chart: any, private r: ResultadoPine, private velas: VelaP[],
    private indice: (x: number, xloc: string) => number, private hlines: Map<string, number>,
    private desloc: number,
  ) {}
  attached(p: { series: any; requestUpdate: () => void }) { this.serie = p.series; this.pedir = p.requestUpdate }
  detached() { this.serie = null; this.pedir = null }
  updateAllViews() { /* coordenadas no draw */ }
  paneViews() {
    return [
      { zOrder: () => "bottom" as const, renderer: () => ({ draw: (alvo: any) => this.desenhar(alvo, true) }) },
      { zOrder: () => "top" as const, renderer: () => ({ draw: (alvo: any) => this.desenhar(alvo, false) }) },
    ]
  }

  private desenhar(alvo: any, fundo: boolean) {
    const serie = this.serie
    if (!serie) return
    const ts = this.chart.timeScale()
    const X = (i: number) => (Number.isFinite(i) ? ts.logicalToCoordinate(i + this.desloc) as number | null : null)
    const Y = (p: number) => (p == null || !Number.isFinite(p) ? null : serie.priceToCoordinate(p) as number | null)
    const passo = ts.options().barSpacing ?? 6
    const vis = ts.getVisibleLogicalRange?.() ?? { from: 0, to: this.velas.length }
    const de = Math.max(0, Math.floor(vis.from) - this.desloc - 1), ate = Math.min(this.velas.length - 1, Math.ceil(vis.to) - this.desloc + 1)

    alvo.useMediaCoordinateSpace(({ context: ctx, mediaSize }: any) => {
      if (fundo) {
        // bgcolor
        for (const p of this.r.plots) {
          if (p.tipo !== "bgcolor") continue
          const off = Number(p.opcoes.offset ?? 0) || 0
          for (let i = de; i <= ate; i++) {
            const c = p.cores[i - off]
            if (!c) continue
            const x = X(i)
            if (x == null) continue
            ctx.fillStyle = c
            ctx.fillRect(x - passo / 2, 0, passo + 0.5, mediaSize.height)
          }
        }
        // fill entre plots/hlines
        for (const f of this.r.fills) {
          const valor = (id: string, i: number): number | null => {
            if (this.hlines.has(id)) return this.hlines.get(id)!
            const p = this.r.plots.find((q) => q.id === id)
            const v = p?.valores[i]
            return v == null ? null : v
          }
          let aberto = false
          const topo: Array<[number, number]> = [], base: Array<[number, number]> = []
          const fechar = (cor: string | null) => {
            if (topo.length > 1 && cor) {
              ctx.beginPath()
              ctx.moveTo(topo[0][0], topo[0][1])
              for (const [x, y] of topo) ctx.lineTo(x, y)
              for (let k = base.length - 1; k >= 0; k--) ctx.lineTo(base[k][0], base[k][1])
              ctx.closePath(); ctx.fillStyle = cor; ctx.fill()
            }
            topo.length = 0; base.length = 0; aberto = false
          }
          let corAtual: string | null = null
          for (let i = de; i <= ate; i++) {
            const a = valor(f.a, i), b = valor(f.b, i)
            const cor = f.cores?.[i] ?? f.cor
            const x = X(i), ya = a == null ? null : Y(a), yb = b == null ? null : Y(b)
            if (x == null || ya == null || yb == null || !cor) { fechar(corAtual); continue }
            if (aberto && cor !== corAtual) { const ut = topo[topo.length - 1], ub = base[base.length - 1]; fechar(corAtual); topo.push(ut); base.push(ub) }
            corAtual = cor; aberto = true
            topo.push([x, ya]); base.push([x, yb])
          }
          fechar(corAtual)
        }
        // caixas (por baixo das velas, como no TradingView)
        for (const b of this.r.caixas) this.caixa(ctx, b.p, X, Y, mediaSize.width)
        // preenchimentos entre linhas
        for (const f of this.r.preenchimentos) {
          const fp = f.p as P
          const l1 = fp.line1?.p, l2 = fp.line2?.p
          const c = css(fp.color)
          if (!l1 || !l2 || !c) continue
          const pts = [[l1.x1, l1.y1, l1.xloc], [l1.x2, l1.y2, l1.xloc], [l2.x2, l2.y2, l2.xloc], [l2.x1, l2.y1, l2.xloc]].map(([x, y, xl]) => [X(this.indice(x, xl)), Y(y)])
          if (pts.some(([x, y]) => x == null || y == null)) continue
          ctx.beginPath(); ctx.moveTo(pts[0][0]!, pts[0][1]!); for (const [x, y] of pts) ctx.lineTo(x!, y!); ctx.closePath()
          ctx.fillStyle = c; ctx.fill()
        }
        return
      }
      for (const l of this.r.linhas) this.linha(ctx, l.p, X, Y, mediaSize.width)
      for (const e of this.r.etiquetas) this.etiqueta(ctx, e.p, X, Y)
      for (const t of this.r.tabelas) this.tabela(ctx, t as any, mediaSize)
    })
  }

  private linha(ctx: CanvasRenderingContext2D, p: P, X: (i: number) => number | null, Y: (p: number) => number | null, largura: number) {
    ctx.save()
    ctx.strokeStyle = css(p.color, "#2196F3")!
    ctx.lineWidth = Number(p.width ?? 1)
    ctx.setLineDash(tracejado(String(p.style ?? "")))
    if (Array.isArray(p.poli)) {
      const pts = (p.poli as P[]).map((q) => [X(this.indice(q.x, p.xloc)), Y(q.y)]).filter(([x, y]) => x != null && y != null) as number[][]
      if (pts.length > 1) {
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts) ctx.lineTo(x, y)
        if (p.closed) ctx.closePath()
        const f = css(p.fill); if (f) { ctx.fillStyle = f; ctx.fill() }
        ctx.stroke()
      }
      ctx.restore(); return
    }
    let x1 = X(this.indice(p.x1, p.xloc)), x2 = X(this.indice(p.x2, p.xloc))
    let y1 = Y(p.y1), y2 = Y(p.y2)
    if (x1 == null || x2 == null || y1 == null || y2 == null) { ctx.restore(); return }
    const ext = String(p.extend ?? "")
    if (ext.includes("right") || ext.includes("both")) { const k = x2 === x1 ? 0 : (y2 - y1) / (x2 - x1); const nx = x2 >= x1 ? largura : 0; y2 = y2 + k * (nx - x2); x2 = nx }
    if (ext.includes("left") || ext.includes("both")) { const k = x2 === x1 ? 0 : (y2 - y1) / (x2 - x1); const nx = x2 >= x1 ? 0 : largura; y1 = y1 + k * (nx - x1); x1 = nx }
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
    if (String(p.style).includes("arrow")) {
      const seta = (ax: number, ay: number, bx: number, by: number) => {
        const ang = Math.atan2(by - ay, bx - ax)
        ctx.beginPath(); ctx.moveTo(bx, by)
        ctx.lineTo(bx - 8 * Math.cos(ang - 0.4), by - 8 * Math.sin(ang - 0.4)); ctx.moveTo(bx, by)
        ctx.lineTo(bx - 8 * Math.cos(ang + 0.4), by - 8 * Math.sin(ang + 0.4)); ctx.stroke()
      }
      if (String(p.style).includes("right") || String(p.style).includes("both")) seta(x1, y1, x2, y2)
      if (String(p.style).includes("left") || String(p.style).includes("both")) seta(x2, y2, x1, y1)
    }
    ctx.restore()
  }

  private caixa(ctx: CanvasRenderingContext2D, p: P, X: (i: number) => number | null, Y: (p: number) => number | null, largura: number) {
    let x1 = X(this.indice(p.left, p.xloc)), x2 = X(this.indice(p.right, p.xloc))
    const y1 = Y(p.top), y2 = Y(p.bottom)
    if (x1 == null || x2 == null || y1 == null || y2 == null) return
    const ext = String(p.extend ?? "")
    if (ext.includes("right") || ext.includes("both")) x2 = largura
    if (ext.includes("left") || ext.includes("both")) x1 = 0
    const fundo = css(p.bgcolor, "rgba(33,150,243,0.2)")
    ctx.save()
    if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(x1, y1, x2 - x1, y2 - y1) }
    const borda = css(p.border_color, "#2196F3")
    if (borda && Number(p.border_width ?? 1) > 0) {
      ctx.strokeStyle = borda; ctx.lineWidth = Number(p.border_width ?? 1); ctx.setLineDash(tracejado(String(p.border_style ?? "")))
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1)
    }
    if (p.text) {
      ctx.fillStyle = css(p.text_color, "#D1D4DC")!
      ctx.font = `${FONTE[String(p.text_size ?? "size.auto")] ?? 11}px ui-sans-serif, system-ui`
      const ha = String(p.text_halign ?? "text.align_center"), va = String(p.text_valign ?? "text.align_center")
      ctx.textAlign = ha.includes("left") ? "left" : ha.includes("right") ? "right" : "center"
      ctx.textBaseline = va.includes("top") ? "top" : va.includes("bottom") ? "bottom" : "middle"
      const tx = ha.includes("left") ? Math.min(x1, x2) + 4 : ha.includes("right") ? Math.max(x1, x2) - 4 : (x1 + x2) / 2
      const ty = va.includes("top") ? Math.min(y1, y2) + 3 : va.includes("bottom") ? Math.max(y1, y2) - 3 : (y1 + y2) / 2
      ctx.fillText(trTexto(String(p.text)), tx, ty)
    }
    ctx.restore()
  }

  private etiqueta(ctx: CanvasRenderingContext2D, p: P, X: (i: number) => number | null, Y: (p: number) => number | null) {
    const i = this.indice(Number(p.x), String(p.xloc))
    const x = X(i)
    if (x == null) return
    const v = this.velas[Math.round(i)]
    const yloc = String(p.yloc ?? "yloc.price")
    const preco = yloc.includes("above") ? v?.h : yloc.includes("below") ? v?.l : Number(p.y)
    let y = Y(preco as number)
    if (y == null) return
    const estilo = String(p.style ?? "label.style_label_down")
    const texto = trTexto(String(p.text ?? ""))
    const fs = FONTE[String(p.size ?? "size.normal")] ?? 12
    ctx.save()
    ctx.font = `${fs}px ui-sans-serif, system-ui`
    const linhas = texto.split("\n")
    const w = Math.max(...linhas.map((l) => ctx.measureText(l).width)) + 10
    const h = linhas.length * (fs + 3) + 5
    const fundo = css(p.color, "#2962FF")
    const corTexto = css(p.textcolor, "#FFFFFF")!
    if (estilo === "label.style_none" || !fundo) {
      ctx.fillStyle = corTexto; ctx.textAlign = "center"; ctx.textBaseline = "middle"
      linhas.forEach((l, k) => ctx.fillText(l, x, y! + (k - (linhas.length - 1) / 2) * (fs + 3)))
      ctx.restore(); return
    }
    if (yloc.includes("above")) y -= 4
    if (yloc.includes("below")) y += 4
    let bx = x - w / 2, by = y - h / 2
    const seta = 6
    if (estilo.includes("label_down") || estilo.includes("arrowdown") || estilo.includes("triangledown")) by = y - h - seta
    else if (estilo.includes("label_up") || estilo.includes("arrowup") || estilo.includes("triangleup")) by = y + seta
    else if (estilo.includes("label_left")) { bx = x + seta; by = y - h / 2 }
    else if (estilo.includes("label_right")) { bx = x - w - seta; by = y - h / 2 }
    const forma = estilo.match(/style_(circle|square|diamond|cross|xcross|flag|triangleup|triangledown|arrowup|arrowdown)$/)
    ctx.fillStyle = fundo
    if (forma) {
      const r = fs / 2 + 2
      ctx.beginPath()
      if (forma[1] === "circle") ctx.arc(x, y, r, 0, Math.PI * 2)
      else if (forma[1].includes("up")) { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r) }
      else if (forma[1].includes("down")) { ctx.moveTo(x, y + r); ctx.lineTo(x + r, y - r); ctx.lineTo(x - r, y - r) }
      else if (forma[1] === "diamond") { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y) }
      else ctx.rect(x - r, y - r, 2 * r, 2 * r)
      ctx.closePath(); ctx.fill()
      if (texto) { ctx.fillStyle = corTexto; ctx.textAlign = "center"; ctx.textBaseline = forma[1].includes("down") ? "bottom" : "top"; ctx.fillText(texto, x, forma[1].includes("down") ? y - r - 2 : y + r + 2) }
      ctx.restore(); return
    }
    ctx.beginPath()
    ctx.roundRect?.(bx, by, w, h, 3) ?? ctx.rect(bx, by, w, h)
    ctx.fill()
    ctx.beginPath()
    if (estilo.includes("label_down")) { ctx.moveTo(x - seta, by + h); ctx.lineTo(x + seta, by + h); ctx.lineTo(x, y) }
    else if (estilo.includes("label_up")) { ctx.moveTo(x - seta, by); ctx.lineTo(x + seta, by); ctx.lineTo(x, y) }
    else if (estilo.includes("label_left")) { ctx.moveTo(bx, y - seta); ctx.lineTo(bx, y + seta); ctx.lineTo(x, y) }
    else if (estilo.includes("label_right")) { ctx.moveTo(bx + w, y - seta); ctx.lineTo(bx + w, y + seta); ctx.lineTo(x, y) }
    ctx.fill()
    ctx.fillStyle = corTexto
    const al = String(p.textalign ?? "text.align_center")
    ctx.textAlign = al.includes("left") ? "left" : al.includes("right") ? "right" : "center"
    ctx.textBaseline = "top"
    const tx = al.includes("left") ? bx + 5 : al.includes("right") ? bx + w - 5 : bx + w / 2
    linhas.forEach((l, k) => ctx.fillText(l, tx, by + 3 + k * (fs + 3)))
    ctx.restore()
  }

  private tabela(ctx: CanvasRenderingContext2D, t: { p: P; celulas: Record<string, P> }, tam: { width: number; height: number }) {
    const cols = Number(t.p.columns ?? 1), lins = Number(t.p.rows ?? 1)
    const cel = t.celulas ?? {}
    if (!Object.keys(cel).length) return
    ctx.save()
    const larg = new Array(cols).fill(0), alt = new Array(lins).fill(0)
    const fonte = (c: P) => FONTE[String(c.text_size ?? "size.normal")] ?? 12
    for (const [k, c] of Object.entries(cel)) {
      const [ci, ri] = k.split(":").map(Number)
      if (ci >= cols || ri >= lins) continue
      ctx.font = `${fonte(c)}px ui-sans-serif, system-ui`
      const linhas = trTexto(String(c.text ?? "")).split("\n")
      larg[ci] = Math.max(larg[ci], ...linhas.map((l) => ctx.measureText(l).width + 10))
      alt[ri] = Math.max(alt[ri], linhas.length * (fonte(c) + 3) + 6)
    }
    const W = larg.reduce((a, b) => a + b, 0), H = alt.reduce((a, b) => a + b, 0)
    const pos = String(t.p.position ?? "position.top_right")
    const m = 8
    const x0 = pos.includes("left") ? m : pos.includes("right") ? tam.width - W - m - 60 : (tam.width - W) / 2
    const y0 = pos.includes("top") ? m : pos.includes("bottom") ? tam.height - H - m : (tam.height - H) / 2
    const fundo = css(t.p.bgcolor)
    if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(x0, y0, W, H) }
    let y = y0
    for (let ri = 0; ri < lins; ri++) {
      let x = x0
      for (let ci = 0; ci < cols; ci++) {
        const c = cel[`${ci}:${ri}`]
        if (c) {
          const bg = css(c.bgcolor)
          if (bg) { ctx.fillStyle = bg; ctx.fillRect(x, y, larg[ci], alt[ri]) }
          ctx.fillStyle = css(c.text_color, "#D1D4DC")!
          ctx.font = `${fonte(c)}px ui-sans-serif, system-ui`
          const ha = String(c.text_halign ?? "text.align_center")
          ctx.textAlign = ha.includes("left") ? "left" : ha.includes("right") ? "right" : "center"
          ctx.textBaseline = "top"
          const tx = ha.includes("left") ? x + 5 : ha.includes("right") ? x + larg[ci] - 5 : x + larg[ci] / 2
          trTexto(String(c.text ?? "")).split("\n").forEach((l, k) => ctx.fillText(l, tx, y + 3 + k * (fonte(c) + 3)))
        }
        x += larg[ci]
      }
      y += alt[ri]
    }
    const borda = css(t.p.border_color)
    if (borda && Number(t.p.border_width ?? 0) > 0) {
      ctx.strokeStyle = borda; ctx.lineWidth = Number(t.p.border_width)
      let yy = y0
      for (const a of alt) { yy += a; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + W, yy); ctx.stroke() }
      let xx = x0
      for (const l of larg) { xx += l; ctx.beginPath(); ctx.moveTo(xx, y0); ctx.lineTo(xx, y0 + H); ctx.stroke() }
    }
    const moldura = css(t.p.frame_color)
    if (moldura && Number(t.p.frame_width ?? 0) > 0) { ctx.strokeStyle = moldura; ctx.lineWidth = Number(t.p.frame_width); ctx.strokeRect(x0, y0, W, H) }
    ctx.restore()
  }
}
