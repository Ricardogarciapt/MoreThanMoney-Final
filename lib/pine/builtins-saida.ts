/**
 * MOTOR PINE MTM — o que o script põe no gráfico: plots, formas, fundos, desenhos (label/line/box/
 * table/linefill/polyline), alertas e as ordens de uma strategy (emulador de corretora simples).
 */
import type { Exec, PlotSaida } from "./runtime"
import type { Builtin, Args } from "./builtins-tipos"
import { Caixa, Etiqueta, Linha, NA, PineArray, PineObj, Preenchimento, Tabela, eCor, eNa, num, texto, verdade } from "./valores"

const N = num
const sec = (ex: Exec) => !!ex.opts._secundaria
const str = (v: unknown, d = "") => (typeof v === "string" ? v : eNa(v) ? d : texto(v))

// ── plots ──
function plotDe(ex: Exec, chave: string, tipo: PlotSaida["tipo"], titulo: unknown, opcoes: Record<string, unknown>): PlotSaida {
  const reg = ex.estadoTa(`__plot:${chave}`, () => {
    const p: PlotSaida = {
      id: `plot_${ex.out.plots.length}`, tipo, titulo: str(titulo, `Plot ${ex.out.plots.length}`),
      valores: new Array(ex.velas.length).fill(null), cores: new Array(ex.velas.length).fill(null), opcoes: {},
    }
    ex.out.plots.push(p)
    return p
  })
  for (const [k, v] of Object.entries(opcoes)) if (v !== undefined && reg.opcoes[k] === undefined) reg.opcoes[k] = v
  return reg
}
const corOuNull = (c: unknown) => (eCor(c) ? c : null)
const corCss = (c: unknown): string | null => (eCor(c) ? `rgba(${c.r},${c.g},${c.b},${Math.round((1 - c.t / 100) * 1000) / 1000})` : null)
const valOuNull = (v: unknown) => { const x = N(v); return Number.isNaN(x) ? null : x }

const P_PLOT = ["series", "title", "color", "linewidth", "style", "trackprice", "histbase", "offset", "join", "editable", "show_last", "display", "format", "precision", "force_overlay"]
const P_SHAPE = ["series", "title", "style", "location", "color", "offset", "text", "textcolor", "editable", "size", "show_last", "display", "format", "precision", "force_overlay"]
const P_CHAR = ["series", "title", "char", "location", "color", "offset", "text", "textcolor", "editable", "size", "show_last", "display", "format", "precision", "force_overlay"]

function guardarPlot(ex: Exec, p: PlotSaida, v: unknown, cor: unknown) {
  p.valores[ex.bar] = typeof v === "boolean" ? (v ? 1 : null) : valOuNull(v)
  p.cores[ex.bar] = corCss(cor)
}

export const SAIDA: Record<string, Builtin> = {
  plot: {
    params: P_PLOT,
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "plot", a.title, { style: a.style, linewidth: a.linewidth, offset: a.offset, histbase: a.histbase, display: a.display, trackprice: a.trackprice, precision: a.precision, format: a.format })
      if (!sec(ex)) guardarPlot(ex, p, a.series, a.color ?? corPadrao)
      return p.id
    },
  },
  plotshape: {
    params: P_SHAPE,
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "shape", a.title, { style: a.style ?? "shape.xcross", location: a.location ?? "location.abovebar", size: a.size ?? "size.auto", offset: a.offset, display: a.display })
      if (!sec(ex)) {
        const v = a.series
        const loc = String(p.opcoes.location)
        const ativo = loc === "location.absolute" ? !eNa(v) : typeof v === "boolean" ? v : verdade(v)
        p.valores[ex.bar] = ativo ? (loc === "location.absolute" ? N(v) : 1) : null
        p.cores[ex.bar] = ativo ? corCss(a.color ?? corPadrao) : null
        if (ativo) guardarTexto(p, ex.bar, a.text, a.textcolor)
      }
      return p.id
    },
  },
  plotchar: {
    params: P_CHAR,
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "char", a.title, { char: a.char ?? "★", location: a.location ?? "location.abovebar", size: a.size ?? "size.auto", offset: a.offset, display: a.display })
      if (!sec(ex)) {
        const v = a.series
        const loc = String(p.opcoes.location)
        const ativo = loc === "location.absolute" ? !eNa(v) : verdade(v)
        p.valores[ex.bar] = ativo ? (loc === "location.absolute" ? N(v) : 1) : null
        p.cores[ex.bar] = ativo ? corCss(a.color ?? corPadrao) : null
        if (ativo) guardarTexto(p, ex.bar, a.text, a.textcolor)
      }
      return p.id
    },
  },
  plotarrow: {
    params: ["series", "title", "colorup", "colordown", "offset", "minheight", "maxheight", "editable", "show_last", "display", "format", "precision", "force_overlay"],
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "arrow", a.title, { minheight: a.minheight ?? 5, maxheight: a.maxheight ?? 100 })
      if (!sec(ex)) {
        const v = N(a.series)
        p.valores[ex.bar] = Number.isNaN(v) || v === 0 ? null : v
        p.cores[ex.bar] = Number.isNaN(v) || v === 0 ? null : corCss(v > 0 ? a.colorup ?? corHexRgb(0x4c, 0xaf, 0x50) : a.colordown ?? corHexRgb(0xf2, 0x36, 0x45))
      }
      return p.id
    },
  },
  bgcolor: {
    params: ["color", "offset", "editable", "show_last", "title", "display", "force_overlay"],
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "bgcolor", a.title ?? "Fundo", { offset: a.offset })
      if (!sec(ex)) { p.cores[ex.bar] = corCss(a.color); p.valores[ex.bar] = p.cores[ex.bar] ? 1 : null }
      return NA
    },
  },
  barcolor: {
    params: ["color", "offset", "editable", "show_last", "title", "display"],
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "barcolor", a.title ?? "Cor das velas", { offset: a.offset })
      if (!sec(ex)) { p.cores[ex.bar] = corCss(a.color); p.valores[ex.bar] = p.cores[ex.bar] ? 1 : null }
      return NA
    },
  },
  plotcandle: {
    params: ["open", "high", "low", "close", "title", "color", "wickcolor", "editable", "show_last", "bordercolor", "display", "force_overlay"],
    f: (a, ex, k) => {
      const p = plotDe(ex, k, "candle", a.title, {})
      if (!sec(ex)) {
        const o = (p.opcoes.o ??= new Array(ex.velas.length).fill(null)) as Array<number | null>
        const h = (p.opcoes.h ??= new Array(ex.velas.length).fill(null)) as Array<number | null>
        const l = (p.opcoes.l ??= new Array(ex.velas.length).fill(null)) as Array<number | null>
        o[ex.bar] = valOuNull(a.open); h[ex.bar] = valOuNull(a.high); l[ex.bar] = valOuNull(a.low)
        guardarPlot(ex, p, a.close, a.color ?? corPadrao)
      }
      return p.id
    },
  },
  hline: {
    params: ["price", "title", "color", "linestyle", "linewidth", "editable", "display"],
    f: (a, ex, k) => {
      return ex.estadoTa(`__hline:${k}`, () => {
        const id = `hline_${ex.out.hlines.length}`
        if (!sec(ex)) ex.out.hlines.push({ preco: N(a.price), titulo: str(a.title, "Linha"), cor: corCss(a.color ?? corHexRgb(0x78, 0x7b, 0x86)), estilo: str(a.linestyle, "hline.style_dashed") })
        return id
      })
    },
  },
  fill: {
    params: (pos) => (pos.length >= 6 && typeof pos[2] === "number" ? ["plot1", "plot2", "top_value", "bottom_value", "top_color", "bottom_color", "title", "display", "fillgaps", "editable"] : ["plot1", "plot2", "color", "title", "editable", "show_last", "fillgaps", "display"]),
    f: (a, ex, k) => {
      if (sec(ex)) return NA
      const reg = ex.estadoTa(`__fill:${k}`, () => {
        const f = { a: str(a.plot1), b: str(a.plot2), cor: null as string | null, cores: new Array<string | null>(ex.velas.length).fill(null) }
        ex.out.fills.push(f)
        return f
      })
      const c = a.color ?? a.top_color
      reg.cores![ex.bar] = corCss(c)
      if (!reg.cor) reg.cor = reg.cores![ex.bar]
      return NA
    },
  },

  // ── alertas ──
  alert: {
    params: ["message", "freq"],
    f: (a, ex, k) => {
      if (sec(ex)) return NA
      const freq = str(a.freq, "alert.freq_once_per_bar")
      const st = ex.estadoTa(`__alert:${k}`, () => ({ bar: -1 }))
      if (freq !== "alert.freq_all" && st.bar === ex.bar) return NA
      st.bar = ex.bar
      ex.out.alertas.push({ bar: ex.bar, t: ex.velas[ex.bar].t, mensagem: str(a.message), tipo: "alert", freq })
      return NA
    },
  },
  alertcondition: {
    params: ["condition", "title", "message"],
    f: (a, ex) => {
      if (sec(ex) || !verdade(a.condition)) return NA
      ex.out.alertas.push({ bar: ex.bar, t: ex.velas[ex.bar].t, mensagem: str(a.message), titulo: str(a.title), tipo: "alertcondition" })
      return NA
    },
  },
}

function guardarTexto(p: PlotSaida, bar: number, t: unknown, tc: unknown) {
  if (eNa(t) && eNa(tc)) return
  const textos = (p.opcoes.textos ??= {}) as Record<number, { t: string; c: string | null }>
  textos[bar] = { t: str(t), c: corCss(tc) }
}

function corHexRgb(r: number, g: number, b: number) { return { cor: true as const, r, g, b, t: 0 } }
const corPadrao = corHexRgb(0x21, 0x96, 0xf3)

/** {{close}}, {{ticker}}, {{plot_0}}, {{plot("Título")}}… nas mensagens de alertcondition. */
export function substituirMarcadores(ex: Exec) {
  for (const al of ex.out.alertas) {
    if (al.tipo !== "alertcondition" || !al.mensagem.includes("{{")) continue
    const v = ex.velas[al.bar]
    al.mensagem = al.mensagem.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, nome: string) => {
      const plotN = nome.match(/^plot_(\d+)$/)
      if (plotN) { const p = ex.out.plots[Number(plotN[1])]; return p ? texto(p.valores[al.bar] ?? NaN) : m }
      const plotT = nome.match(/^plot\("(.+)"\)$/)
      if (plotT) { const p = ex.out.plots.find((x) => x.titulo === plotT[1]); return p ? texto(p.valores[al.bar] ?? NaN) : m }
      switch (nome) {
        case "open": return texto(v.o)
        case "high": return texto(v.h)
        case "low": return texto(v.l)
        case "close": return texto(v.c)
        case "volume": return texto(v.v ?? 0)
        case "ticker": return ex.opts.ticker
        case "exchange": return "MTM"
        case "interval": return tfTexto(ex.opts.tfSeg)
        case "time": return new Date(v.t * 1000).toISOString()
        case "timenow": return new Date().toISOString()
      }
      return m
    })
  }
}

export function tfTexto(seg: number): string {
  if (seg % 2592000 === 0) return `${seg / 2592000}M`.replace(/^1M$/, "M")
  if (seg % 604800 === 0) return `${seg / 604800}W`.replace(/^1W$/, "W")
  if (seg % 86400 === 0) return `${seg / 86400}D`.replace(/^1D$/, "D")
  if (seg % 60 === 0) return String(seg / 60)
  return `${seg}S`
}

// ── desenhos ──
const ponto = (v: unknown) => (v instanceof PineObj && v.tipo === "chart.point" ? v : null)
function limite(ex: Exec, lista: Array<{ apagada: boolean }>, chave: string, omissao = 50) {
  const max = N(ex.out.declaracao.opcoes[chave] ?? omissao)
  let vivos = 0
  for (let i = lista.length - 1; i >= 0; i--) {
    if (lista[i].apagada) continue
    if (++vivos > max) lista[i].apagada = true
  }
}
/** Ponto → x conforme o xloc. */
const xDe = (p: PineObj, xloc: unknown) => (xloc === "xloc.bar_time" ? p.campos.time : p.campos.index)

const P_LABEL = ["x", "y", "text", "xloc", "yloc", "color", "style", "textcolor", "size", "textalign", "tooltip", "text_font_family", "force_overlay", "text_formatting"]
const P_LABEL_PT = ["point", "text", "xloc", "yloc", "color", "style", "textcolor", "size", "textalign", "tooltip", "text_font_family", "force_overlay", "text_formatting"]
const P_LINE = ["x1", "y1", "x2", "y2", "xloc", "extend", "color", "style", "width", "force_overlay"]
const P_LINE_PT = ["first_point", "second_point", "xloc", "extend", "color", "style", "width", "force_overlay"]
const P_BOX = ["left", "top", "right", "bottom", "border_color", "border_width", "border_style", "extend", "xloc", "bgcolor", "text", "text_size", "text_color", "text_halign", "text_valign", "text_wrap", "text_font_family", "force_overlay", "text_formatting"]
const P_BOX_PT = ["top_left", "bottom_right", "border_color", "border_width", "border_style", "extend", "xloc", "bgcolor", "text", "text_size", "text_color", "text_halign", "text_valign", "text_wrap", "text_font_family", "force_overlay", "text_formatting"]

function limpar(a: Args): Record<string, unknown> {
  const p: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(a)) if (k !== "__resto" && v !== undefined) p[k] = v
  return p
}

function setter<T extends { p: Record<string, unknown>; apagada: boolean }>(campos: string[] | ((a: Args, o: T) => void)): Builtin {
  const params = typeof campos === "function" ? ["id", "v1", "v2"] : ["id", ...campos]
  return {
    params,
    f: (a) => {
      const o = a.id as T
      if (!o || eNa(o)) return NA
      if (typeof campos === "function") campos(a, o)
      else for (const c of campos) if (a[c] !== undefined) o.p[c] = a[c]
      return NA
    },
  }
}
const getter = (campo: string): Builtin => ({ params: ["id"], f: (a) => { const o = a.id as { p: Record<string, unknown> }; return o && !eNa(o) ? o.p[campo] ?? NA : NA } })
const apagar: Builtin = { params: ["id"], f: (a) => { const o = a.id as { apagada: boolean }; if (o && !eNa(o)) o.apagada = true; return NA } }

export const DESENHOS: Record<string, Builtin> = {
  "chart.point.new": { params: ["time", "index", "price"], f: (a) => new PineObj("chart.point", { time: N(a.time), index: N(a.index), price: N(a.price) }) },
  "chart.point.from_index": { params: ["index", "price"], f: (a) => new PineObj("chart.point", { time: NaN, index: N(a.index), price: N(a.price) }) },
  "chart.point.from_time": { params: ["time", "price"], f: (a, ex) => new PineObj("chart.point", { time: N(a.time), index: indiceDoTempo(ex, N(a.time)), price: N(a.price) }) },
  "chart.point.now": { params: ["price"], f: (a, ex) => new PineObj("chart.point", { time: ex.velas[ex.bar].t * 1000, index: ex.bar, price: N(a.price ?? ex.velas[ex.bar].c) }) },
  "chart.point.copy": { params: ["id"], f: (a) => (a.id instanceof PineObj ? new PineObj("chart.point", { ...a.id.campos }) : NA) },

  "label.new": {
    params: (pos) => (ponto(pos[0]) ? P_LABEL_PT : P_LABEL),
    f: (a, ex) => {
      const p = limpar(a)
      const pt = ponto(a.point)
      if (pt) { p.x = xDe(pt, a.xloc); p.y = pt.campos.price; delete p.point }
      p.xloc ??= "xloc.bar_index"; p.yloc ??= "yloc.price"; p.style ??= "label.style_label_down"; p.size ??= "size.normal"
      p.text ??= ""
      const l = new Etiqueta(p, ex.bar)
      if (!sec(ex)) { ex.out.etiquetas.push(l); limite(ex, ex.out.etiquetas, "max_labels_count") }
      return l
    },
  },
  "label.set_x": setter<Etiqueta>(["x"]),
  "label.set_y": setter<Etiqueta>(["y"]),
  "label.set_xy": setter<Etiqueta>(["x", "y"]),
  "label.set_text": setter<Etiqueta>(["text"]),
  "label.set_color": setter<Etiqueta>(["color"]),
  "label.set_textcolor": setter<Etiqueta>(["textcolor"]),
  "label.set_style": setter<Etiqueta>(["style"]),
  "label.set_size": setter<Etiqueta>(["size"]),
  "label.set_textalign": setter<Etiqueta>(["textalign"]),
  "label.set_tooltip": setter<Etiqueta>(["tooltip"]),
  "label.set_xloc": setter<Etiqueta>(["x", "xloc"]),
  "label.set_yloc": setter<Etiqueta>(["yloc"]),
  "label.set_text_font_family": setter<Etiqueta>(["text_font_family"]),
  "label.set_point": setter<Etiqueta>((a, o) => { const pt = ponto(a.v1); if (pt) { o.p.x = xDe(pt, o.p.xloc); o.p.y = pt.campos.price } }),
  "label.get_x": getter("x"),
  "label.get_y": getter("y"),
  "label.get_text": getter("text"),
  "label.delete": apagar,
  "label.copy": {
    params: ["id"],
    f: (a, ex) => {
      const o = a.id as Etiqueta
      if (!(o instanceof Etiqueta)) return NA
      const c = new Etiqueta({ ...o.p }, ex.bar)
      if (!sec(ex)) { ex.out.etiquetas.push(c); limite(ex, ex.out.etiquetas, "max_labels_count") }
      return c
    },
  },

  "line.new": {
    params: (pos) => (ponto(pos[0]) ? P_LINE_PT : P_LINE),
    f: (a, ex) => {
      const p = limpar(a)
      const p1 = ponto(a.first_point), p2 = ponto(a.second_point)
      if (p1 && p2) {
        p.x1 = xDe(p1, a.xloc); p.y1 = p1.campos.price; p.x2 = xDe(p2, a.xloc); p.y2 = p2.campos.price
        delete p.first_point; delete p.second_point
      }
      p.xloc ??= "xloc.bar_index"; p.extend ??= "extend.none"; p.style ??= "line.style_solid"; p.width ??= 1
      const l = new Linha(p, ex.bar)
      if (!sec(ex)) { ex.out.linhas.push(l); limite(ex, ex.out.linhas, "max_lines_count") }
      return l
    },
  },
  "line.set_x1": setter<Linha>(["x1"]),
  "line.set_y1": setter<Linha>(["y1"]),
  "line.set_x2": setter<Linha>(["x2"]),
  "line.set_y2": setter<Linha>(["y2"]),
  "line.set_xy1": setter<Linha>(["x1", "y1"]),
  "line.set_xy2": setter<Linha>(["x2", "y2"]),
  "line.set_color": setter<Linha>(["color"]),
  "line.set_width": setter<Linha>(["width"]),
  "line.set_style": setter<Linha>(["style"]),
  "line.set_extend": setter<Linha>(["extend"]),
  "line.set_xloc": setter<Linha>(["x1", "x2", "xloc"]),
  "line.set_first_point": setter<Linha>((a, o) => { const pt = ponto(a.v1); if (pt) { o.p.x1 = xDe(pt, o.p.xloc); o.p.y1 = pt.campos.price } }),
  "line.set_second_point": setter<Linha>((a, o) => { const pt = ponto(a.v1); if (pt) { o.p.x2 = xDe(pt, o.p.xloc); o.p.y2 = pt.campos.price } }),
  "line.get_x1": getter("x1"),
  "line.get_y1": getter("y1"),
  "line.get_x2": getter("x2"),
  "line.get_y2": getter("y2"),
  "line.get_price": {
    params: ["id", "x"],
    f: (a) => {
      const o = a.id as Linha
      if (!(o instanceof Linha)) return NaN
      const x1 = N(o.p.x1), x2 = N(o.p.x2), y1 = N(o.p.y1), y2 = N(o.p.y2)
      return x1 === x2 ? y1 : y1 + ((y2 - y1) * (N(a.x) - x1)) / (x2 - x1)
    },
  },
  "line.delete": apagar,
  "line.copy": {
    params: ["id"],
    f: (a, ex) => {
      const o = a.id as Linha
      if (!(o instanceof Linha)) return NA
      const c = new Linha({ ...o.p }, ex.bar)
      if (!sec(ex)) { ex.out.linhas.push(c); limite(ex, ex.out.linhas, "max_lines_count") }
      return c
    },
  },

  "box.new": {
    params: (pos) => (ponto(pos[0]) ? P_BOX_PT : P_BOX),
    f: (a, ex) => {
      const p = limpar(a)
      const tl = ponto(a.top_left), br = ponto(a.bottom_right)
      if (tl && br) {
        p.left = xDe(tl, a.xloc); p.top = tl.campos.price; p.right = xDe(br, a.xloc); p.bottom = br.campos.price
        delete p.top_left; delete p.bottom_right
      }
      p.xloc ??= "xloc.bar_index"; p.extend ??= "extend.none"; p.border_width ??= 1; p.border_style ??= "line.style_solid"
      const b = new Caixa(p, ex.bar)
      if (!sec(ex)) { ex.out.caixas.push(b); limite(ex, ex.out.caixas, "max_boxes_count") }
      return b
    },
  },
  "box.set_left": setter<Caixa>(["left"]),
  "box.set_right": setter<Caixa>(["right"]),
  "box.set_top": setter<Caixa>(["top"]),
  "box.set_bottom": setter<Caixa>(["bottom"]),
  "box.set_lefttop": setter<Caixa>(["left", "top"]),
  "box.set_rightbottom": setter<Caixa>(["right", "bottom"]),
  "box.set_top_left_point": setter<Caixa>((a, o) => { const pt = ponto(a.v1); if (pt) { o.p.left = xDe(pt, o.p.xloc); o.p.top = pt.campos.price } }),
  "box.set_bottom_right_point": setter<Caixa>((a, o) => { const pt = ponto(a.v1); if (pt) { o.p.right = xDe(pt, o.p.xloc); o.p.bottom = pt.campos.price } }),
  "box.set_bgcolor": setter<Caixa>(["bgcolor"]),
  "box.set_border_color": setter<Caixa>(["border_color"]),
  "box.set_border_width": setter<Caixa>(["border_width"]),
  "box.set_border_style": setter<Caixa>(["border_style"]),
  "box.set_extend": setter<Caixa>(["extend"]),
  "box.set_text": setter<Caixa>(["text"]),
  "box.set_text_color": setter<Caixa>(["text_color"]),
  "box.set_text_size": setter<Caixa>(["text_size"]),
  "box.set_text_halign": setter<Caixa>(["text_halign"]),
  "box.set_text_valign": setter<Caixa>(["text_valign"]),
  "box.set_text_wrap": setter<Caixa>(["text_wrap"]),
  "box.get_left": getter("left"),
  "box.get_right": getter("right"),
  "box.get_top": getter("top"),
  "box.get_bottom": getter("bottom"),
  "box.delete": apagar,
  "box.copy": {
    params: ["id"],
    f: (a, ex) => {
      const o = a.id as Caixa
      if (!(o instanceof Caixa)) return NA
      const c = new Caixa({ ...o.p }, ex.bar)
      if (!sec(ex)) { ex.out.caixas.push(c); limite(ex, ex.out.caixas, "max_boxes_count") }
      return c
    },
  },

  "linefill.new": {
    params: ["line1", "line2", "color"],
    f: (a, ex) => {
      const f = new Preenchimento({ line1: a.line1, line2: a.line2, color: a.color })
      if (!sec(ex)) ex.out.preenchimentos.push(f)
      return f
    },
  },
  "linefill.set_color": setter<Preenchimento>(["color"]),
  "linefill.delete": apagar,
  "linefill.get_line1": getter("line1"),
  "linefill.get_line2": getter("line2"),

  "polyline.new": {
    params: ["points", "curved", "closed", "xloc", "line_color", "fill_color", "line_style", "line_width", "force_overlay"],
    f: (a, ex) => {
      const pts = a.points instanceof PineArray ? a.points.itens.map((p) => ponto(p)).filter(Boolean) as PineObj[] : []
      const xloc = a.xloc ?? "xloc.bar_index"
      const l = new Linha({
        poli: pts.map((p) => ({ x: xDe(p, xloc), y: p.campos.price })), curved: verdade(a.curved), closed: verdade(a.closed), xloc,
        color: a.line_color ?? corPadrao, fill: a.fill_color, style: a.line_style ?? "line.style_solid", width: a.line_width ?? 1,
      }, ex.bar)
      if (!sec(ex)) { ex.out.linhas.push(l); limite(ex, ex.out.linhas, "max_polylines_count", 100) }
      return l
    },
  },
  "polyline.delete": apagar,

  "table.new": {
    params: ["position", "columns", "rows", "bgcolor", "frame_color", "frame_width", "border_color", "border_width", "force_overlay"],
    f: (a, ex) => {
      const t = new Tabela(limpar(a))
      if (!sec(ex)) ex.out.tabelas.push(t)
      return t
    },
  },
  "table.cell": {
    params: ["table_id", "column", "row", "text", "width", "height", "text_color", "text_halign", "text_valign", "text_size", "bgcolor", "tooltip", "text_font_family", "text_formatting"],
    f: (a) => {
      const t = a.table_id as Tabela
      if (!(t instanceof Tabela)) return NA
      const p = limpar(a)
      delete p.table_id
      t.celulas.set(`${N(a.column)}:${N(a.row)}`, p)
      return NA
    },
  },
  "table.merge_cells": {
    params: ["table_id", "start_column", "start_row", "end_column", "end_row"],
    f: (a) => {
      const t = a.table_id as Tabela
      if (!(t instanceof Tabela)) return NA
      const m = (t.p.merges ??= []) as unknown[]
      m.push([N(a.start_column), N(a.start_row), N(a.end_column), N(a.end_row)])
      return NA
    },
  },
  "table.clear": {
    params: ["table_id", "start_column", "start_row", "end_column", "end_row"],
    f: (a) => {
      const t = a.table_id as Tabela
      if (!(t instanceof Tabela)) return NA
      const c0 = N(a.start_column), r0 = N(a.start_row)
      const c1 = a.end_column === undefined ? c0 : N(a.end_column), r1 = a.end_row === undefined ? r0 : N(a.end_row)
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) t.celulas.delete(`${c}:${r}`)
      return NA
    },
  },
  "table.delete": apagar,
  "table.set_position": setter<Tabela>(["position"]),
  "table.set_bgcolor": setter<Tabela>(["bgcolor"]),
  "table.set_border_color": setter<Tabela>(["border_color"]),
  "table.set_border_width": setter<Tabela>(["border_width"]),
  "table.set_frame_color": setter<Tabela>(["frame_color"]),
  "table.set_frame_width": setter<Tabela>(["frame_width"]),
}

// Setters das células: table.cell_set_text(table_id, column, row, text) …
for (const campo of ["text", "bgcolor", "text_color", "text_halign", "text_valign", "text_size", "width", "height", "tooltip", "text_font_family"]) {
  DESENHOS[`table.cell_set_${campo}`] = {
    params: ["table_id", "column", "row", campo],
    f: (a) => {
      const t = a.table_id as Tabela
      if (!(t instanceof Tabela)) return NA
      const k = `${N(a.column)}:${N(a.row)}`
      const c = t.celulas.get(k) ?? {}
      c[campo] = a[campo]
      t.celulas.set(k, c)
      return NA
    },
  }
}

function indiceDoTempo(ex: Exec, ms: number): number {
  const s = ms / 1000
  let lo = 0, hi = ex.velas.length - 1
  if (hi < 0 || s < ex.velas[0].t) return NaN
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ex.velas[m].t <= s) lo = m; else hi = m - 1 }
  return lo
}

/** Tira do resultado os desenhos apagados (como o TradingView no fim do cálculo). */
export function finalizarDesenhos(ex: Exec) {
  ex.out.etiquetas = ex.out.etiquetas.filter((x) => !x.apagada)
  ex.out.linhas = ex.out.linhas.filter((x) => !x.apagada)
  ex.out.caixas = ex.out.caixas.filter((x) => !x.apagada)
  ex.out.tabelas = ex.out.tabelas.filter((x) => !x.apagada)
  ex.out.preenchimentos = ex.out.preenchimentos.filter((x) => !x.apagada && !(x.p.line1 as Linha)?.apagada && !(x.p.line2 as Linha)?.apagada)
}

// ── strategy.* — emulador simples de corretora (ordens à abertura da vela seguinte) ──
interface Ordem { tipo: "entry" | "exit" | "close" | "order"; id: string; dir: number; qtd: number; limit: number; stop: number; de?: string; lucroT?: number; perdaT?: number; trailPts?: number; trailOff?: number; comentario?: string; alerta?: string; imediata?: boolean }
interface Entrada { id: string; dir: number; qtd: number; preco: number; bar: number }
export interface EstadoEstrategia {
  pendentes: Ordem[]
  abertas: Entrada[]
  fechadas: Array<{ id: string; dir: number; qtd: number; entrada: number; saida: number; lucro: number; barE: number; barS: number }>
  lucro: number; bruto: number; perda: number
  capital: number
  trailMax: Record<string, number>
}

export function estrategia(ex: Exec): EstadoEstrategia {
  return ex.estadoTa("__strategy", () => {
    const st: EstadoEstrategia = { pendentes: [], abertas: [], fechadas: [], lucro: 0, bruto: 0, perda: 0, capital: N(ex.out.declaracao.opcoes.initial_capital ?? 1_000_000), trailMax: {} }
    if (!sec(ex)) ex.ganchos.push(() => processarOrdens(ex, st))
    return st
  })
}

export const posicao = (st: EstadoEstrategia) => st.abertas.reduce((s, e) => s + e.dir * e.qtd, 0)
const precoMedio = (st: EstadoEstrategia) => {
  const q = st.abertas.reduce((s, e) => s + e.qtd, 0)
  return q ? st.abertas.reduce((s, e) => s + e.preco * e.qtd, 0) / q : NaN
}

function registar(ex: Exec, accao: string, id: string, dir: number, qtd: number, preco: number, o?: Ordem) {
  ex.out.ordens.push({ bar: ex.bar, t: ex.velas[ex.bar].t, accao, id, direcao: dir > 0 ? "long" : "short", qtd, preco, opcoes: { comentario: o?.comentario, alerta: o?.alerta } })
  if (o?.alerta) ex.out.alertas.push({ bar: ex.bar, t: ex.velas[ex.bar].t, mensagem: o.alerta, tipo: "alert", freq: "strategy" })
}

function fecharEntradas(ex: Exec, st: EstadoEstrategia, filtro: (e: Entrada) => boolean, preco: number, o: Ordem | undefined, qtdMax = Infinity) {
  let resta = qtdMax
  for (const e of [...st.abertas]) {
    if (!filtro(e) || resta <= 0) continue
    const q = Math.min(e.qtd, resta)
    const lucro = (preco - e.preco) * e.dir * q
    st.lucro += lucro
    if (lucro >= 0) st.bruto += lucro; else st.perda -= lucro
    st.fechadas.push({ id: e.id, dir: e.dir, qtd: q, entrada: e.preco, saida: preco, lucro, barE: e.bar, barS: ex.bar })
    registar(ex, o?.tipo === "exit" ? "exit" : "close", o?.id ?? e.id, -e.dir, q, preco, o)
    e.qtd -= q
    resta -= q
    if (e.qtd <= 1e-12) st.abertas.splice(st.abertas.indexOf(e), 1)
  }
}

function abrir(ex: Exec, st: EstadoEstrategia, o: Ordem, preco: number) {
  const pos = posicao(st)
  if (o.tipo === "entry" && pos !== 0 && Math.sign(pos) !== o.dir) fecharEntradas(ex, st, () => true, preco, { ...o, tipo: "close", id: o.id })
  const pir = N(ex.out.declaracao.opcoes.pyramiding ?? 1)
  if (o.tipo === "entry" && st.abertas.filter((e) => e.dir === o.dir).length >= Math.max(1, pir)) return
  st.abertas.push({ id: o.id, dir: o.dir, qtd: o.qtd, preco, bar: ex.bar })
  registar(ex, "entry", o.id, o.dir, o.qtd, preco, o)
}

/** Corre no início de cada vela, com o OHLC dela, antes do script. */
function processarOrdens(ex: Exec, st: EstadoEstrategia) {
  const v = ex.velas[ex.bar]
  // 1) ordens a mercado (sem limit/stop) — à abertura
  for (const o of [...st.pendentes]) {
    if (o.tipo === "exit" || !Number.isNaN(o.limit) || !Number.isNaN(o.stop)) continue
    st.pendentes.splice(st.pendentes.indexOf(o), 1)
    if (o.tipo === "close") fecharEntradas(ex, st, (e) => o.id === "*" || e.id === o.id, v.o, o, o.qtd)
    else abrir(ex, st, o, v.o)
  }
  // 2) limit/stop de entrada e saídas (bracket), pelo caminho abertura → extremo mais próximo → outro → fecho
  const altoPrimeiro = Math.abs(v.h - v.o) < Math.abs(v.o - v.l)
  const caminho = altoPrimeiro ? [v.o, v.h, v.l, v.c] : [v.o, v.l, v.h, v.c]
  for (let s = 0; s < 3; s++) {
    const a = caminho[s], b = caminho[s + 1]
    const lo = Math.min(a, b), hi = Math.max(a, b)
    const toca = (p: number) => !Number.isNaN(p) && p >= lo && p <= hi
    for (const o of [...st.pendentes]) {
      if (!st.pendentes.includes(o)) continue
      if (o.tipo === "exit") {
        const alvo = st.abertas.filter((e) => !o.de || e.id === o.de)
        if (!alvo.length) continue
        const dir = alvo[0].dir, base = alvo.reduce((x, e) => x + e.preco * e.qtd, 0) / alvo.reduce((x, e) => x + e.qtd, 0)
        const tick = ex.mintick
        const lim = !Number.isNaN(o.limit) ? o.limit : o.lucroT !== undefined ? base + dir * o.lucroT * tick : NaN
        let stp = !Number.isNaN(o.stop) ? o.stop : o.perdaT !== undefined ? base - dir * o.perdaT * tick : NaN
        if (o.trailPts !== undefined) {
          const kk = o.id
          const ext = st.trailMax[kk] ?? base
          const novo = dir > 0 ? Math.max(ext, hi) : Math.min(ext, lo)
          st.trailMax[kk] = novo
          if ((novo - base) * dir >= o.trailPts * tick) {
            const t = novo - dir * (o.trailOff ?? 0) * tick
            stp = Number.isNaN(stp) ? t : dir > 0 ? Math.max(stp, t) : Math.min(stp, t)
          }
        }
        const pLim = toca(lim) ? lim : NaN, pStp = toca(stp) ? stp : NaN
        // o primeiro a ser tocado no sentido do movimento
        let preco = NaN
        if (!Number.isNaN(pLim) && !Number.isNaN(pStp)) preco = Math.abs(pLim - a) < Math.abs(pStp - a) ? pLim : pStp
        else preco = Number.isNaN(pLim) ? pStp : pLim
        if (Number.isNaN(preco)) continue
        // gap: se a abertura já passou o nível, sai à abertura
        if (s === 0) {
          if (!Number.isNaN(lim) && (dir > 0 ? v.o >= lim : v.o <= lim)) preco = v.o
          if (!Number.isNaN(stp) && (dir > 0 ? v.o <= stp : v.o >= stp)) preco = v.o
        }
        st.pendentes.splice(st.pendentes.indexOf(o), 1)
        fecharEntradas(ex, st, (e) => !o.de || e.id === o.de, preco, o, o.qtd)
        continue
      }
      const preco = toca(o.limit) ? o.limit : toca(o.stop) ? o.stop : NaN
      if (Number.isNaN(preco)) continue
      st.pendentes.splice(st.pendentes.indexOf(o), 1)
      if (o.tipo === "close") fecharEntradas(ex, st, (e) => e.id === o.id, preco, o, o.qtd)
      else abrir(ex, st, o, preco)
    }
  }
}

function qtdPadrao(ex: Exec, preco: number): number {
  const op = ex.out.declaracao.opcoes
  const t = String(op.default_qty_type ?? "strategy.fixed"), v = N(op.default_qty_value ?? 1)
  const st = estrategia(ex)
  if (t === "strategy.percent_of_equity") return ((st.capital + st.lucro) * v) / 100 / preco
  if (t === "strategy.cash") return v / preco
  return v
}

const dirDe = (d: unknown) => (d === "short" || d === "strategy.short" ? -1 : 1)

export const ESTRATEGIA: Record<string, Builtin> = {
  "strategy.entry": {
    params: ["id", "direction", "qty", "limit", "stop", "oca_name", "oca_type", "comment", "alert_message", "disable_alert"],
    f: (a, ex) => {
      const st = estrategia(ex)
      const id = str(a.id)
      st.pendentes = st.pendentes.filter((o) => !(o.tipo === "entry" && o.id === id))
      st.pendentes.push({ tipo: "entry", id, dir: dirDe(a.direction), qtd: a.qty === undefined || eNa(a.qty) ? qtdPadrao(ex, ex.velas[ex.bar].c) : N(a.qty), limit: N(a.limit), stop: N(a.stop), comentario: str(a.comment) || undefined, alerta: str(a.alert_message) || undefined })
      return NA
    },
  },
  "strategy.order": {
    params: ["id", "direction", "qty", "limit", "stop", "oca_name", "oca_type", "comment", "alert_message", "disable_alert"],
    f: (a, ex) => {
      const st = estrategia(ex)
      st.pendentes.push({ tipo: "order", id: str(a.id), dir: dirDe(a.direction), qtd: a.qty === undefined || eNa(a.qty) ? qtdPadrao(ex, ex.velas[ex.bar].c) : N(a.qty), limit: N(a.limit), stop: N(a.stop), comentario: str(a.comment) || undefined, alerta: str(a.alert_message) || undefined })
      return NA
    },
  },
  "strategy.exit": {
    params: ["id", "from_entry", "qty", "qty_percent", "profit", "limit", "loss", "stop", "trail_price", "trail_points", "trail_offset", "oca_name", "comment", "comment_profit", "comment_loss", "comment_trailing", "alert_message", "alert_profit", "alert_loss", "alert_trailing", "disable_alert"],
    f: (a, ex) => {
      const st = estrategia(ex)
      const id = str(a.id)
      const de = a.from_entry === undefined || eNa(a.from_entry) || a.from_entry === "" ? undefined : str(a.from_entry)
      st.pendentes = st.pendentes.filter((o) => !(o.tipo === "exit" && o.id === id && o.de === de))
      const pct = a.qty_percent === undefined || eNa(a.qty_percent) ? 100 : N(a.qty_percent)
      const total = st.abertas.filter((e) => !de || e.id === de).reduce((s, e) => s + e.qtd, 0)
      const qtd = a.qty !== undefined && !eNa(a.qty) ? N(a.qty) : pct >= 100 ? Infinity : (total * pct) / 100
      st.pendentes.push({
        tipo: "exit", id, dir: 0, qtd, de, limit: N(a.limit), stop: N(a.stop),
        lucroT: a.profit === undefined || eNa(a.profit) ? undefined : N(a.profit),
        perdaT: a.loss === undefined || eNa(a.loss) ? undefined : N(a.loss),
        trailPts: a.trail_points === undefined || eNa(a.trail_points) ? undefined : N(a.trail_points),
        trailOff: a.trail_offset === undefined || eNa(a.trail_offset) ? undefined : N(a.trail_offset),
        comentario: str(a.comment) || undefined, alerta: str(a.alert_message) || undefined,
      })
      return NA
    },
  },
  "strategy.close": {
    params: ["id", "comment", "qty", "qty_percent", "alert_message", "immediately", "disable_alert"],
    f: (a, ex) => {
      const st = estrategia(ex)
      const id = str(a.id)
      const o: Ordem = { tipo: "close", id, dir: 0, qtd: a.qty === undefined || eNa(a.qty) ? Infinity : N(a.qty), limit: NaN, stop: NaN, comentario: str(a.comment) || undefined, alerta: str(a.alert_message) || undefined }
      if (verdade(a.immediately)) fecharEntradas(ex, st, (e) => e.id === id, ex.velas[ex.bar].c, o, o.qtd)
      else st.pendentes.push(o)
      return NA
    },
  },
  "strategy.close_all": {
    params: ["comment", "alert_message", "immediately", "disable_alert"],
    f: (a, ex) => {
      const st = estrategia(ex)
      const o: Ordem = { tipo: "close", id: "*", dir: 0, qtd: Infinity, limit: NaN, stop: NaN, comentario: str(a.comment) || undefined, alerta: str(a.alert_message) || undefined }
      if (verdade(a.immediately)) fecharEntradas(ex, st, () => true, ex.velas[ex.bar].c, o)
      else st.pendentes.push(o)
      return NA
    },
  },
  "strategy.cancel": { params: ["id"], f: (a, ex) => { const st = estrategia(ex); st.pendentes = st.pendentes.filter((o) => o.id !== str(a.id)); return NA } },
  "strategy.cancel_all": { params: [], f: (_a, ex) => { estrategia(ex).pendentes = []; return NA } },
}

/** strategy.position_size, strategy.equity… */
export function variavelEstrategia(nome: string, ex: Exec): unknown {
  const st = estrategia(ex)
  switch (nome) {
    case "strategy.position_size": return posicao(st)
    case "strategy.position_avg_price": return precoMedio(st)
    case "strategy.position_entry_name": return st.abertas[st.abertas.length - 1]?.id ?? ""
    case "strategy.opentrades": return st.abertas.length
    case "strategy.closedtrades": return st.fechadas.length
    case "strategy.wintrades": return st.fechadas.filter((f) => f.lucro > 0).length
    case "strategy.losstrades": return st.fechadas.filter((f) => f.lucro < 0).length
    case "strategy.eventrades": return st.fechadas.filter((f) => f.lucro === 0).length
    case "strategy.netprofit": return st.lucro
    case "strategy.grossprofit": return st.bruto
    case "strategy.grossloss": return st.perda
    case "strategy.initial_capital": return st.capital
    case "strategy.openprofit": { const c = ex.velas[ex.bar].c; return st.abertas.reduce((s, e) => s + (c - e.preco) * e.dir * e.qtd, 0) }
    case "strategy.equity": { const c = ex.velas[ex.bar].c; return st.capital + st.lucro + st.abertas.reduce((s, e) => s + (c - e.preco) * e.dir * e.qtd, 0) }
    case "strategy.long": return "long"
    case "strategy.short": return "short"
  }
  return undefined
}
