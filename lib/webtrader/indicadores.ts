/**
 * INDICADORES CLÁSSICOS DO WEBTRADER PRO — o que o TradingView traz de série e os alunos usam todos
 * os dias: médias (EMA 20/50, SMA 200), Bandas de Bollinger, VWAP, RSI e MACD.
 *
 * Duas metades:
 *  · contas puras (sem DOM nem biblioteca) — testáveis e iguais em qualquer gráfico;
 *  · `aplicarIndicadores`, que mete as séries no gráfico Lightweight Charts v5: as sobreposições
 *    no painel das velas (0), o RSI e o MACD em painéis próprios por baixo (`addSeries(…, pane)`),
 *    como no TradingView. Arrasta-se o separador para dar mais ou menos altura a cada painel.
 *
 * As velas são as do nosso motor (Bid, as mesmas do gráfico e da execução). O VWAP usa o volume de
 * ticks (o mesmo do POC do MTM Scanner) e recomeça à meia-noite UTC.
 */

import type { Vela } from "@/lib/estudos/comum/velas"

export type ChaveIndicador = "ema20" | "ema50" | "sma200" | "bb" | "vwap" | "rsi" | "macd"

export const INDICADORES: ReadonlyArray<{ chave: ChaveIndicador; nome: string; descricao: string; painel: boolean; cor: string }> = [
  { chave: "ema20", nome: "EMA 20", descricao: "Média móvel exponencial de 20 velas", painel: false, cor: "#E9C46A" },
  { chave: "ema50", nome: "EMA 50", descricao: "Média móvel exponencial de 50 velas", painel: false, cor: "#2962FF" },
  { chave: "sma200", nome: "SMA 200", descricao: "Média simples de 200 velas — a tendência de fundo", painel: false, cor: "#F23645" },
  { chave: "bb", nome: "Bollinger", descricao: "Bandas de Bollinger (20, 2)", painel: false, cor: "#9C27B0" },
  { chave: "vwap", nome: "VWAP", descricao: "Preço médio ponderado pelo volume de ticks, do dia (UTC)", painel: false, cor: "#00BCD4" },
  { chave: "rsi", nome: "RSI 14", descricao: "Índice de força relativa, painel próprio (70/30)", painel: true, cor: "#7E57C2" },
  { chave: "macd", nome: "MACD", descricao: "MACD (12, 26, 9), painel próprio", painel: true, cor: "#2962FF" },
]

export type Ponto = { time: number; value: number }

export function sma(valores: number[], n: number): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  let soma = 0
  for (let i = 0; i < valores.length; i++) {
    soma += valores[i]
    if (i >= n) soma -= valores[i - n]
    if (i >= n - 1) out[i] = soma / n
  }
  return out
}

export function ema(valores: number[], n: number): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  if (valores.length < n) return out
  const k = 2 / (n + 1)
  let e = 0
  for (let i = 0; i < n; i++) e += valores[i]
  e /= n
  out[n - 1] = e
  for (let i = n; i < valores.length; i++) { e = valores[i] * k + e * (1 - k); out[i] = e }
  return out
}

/** RSI de Wilder (o do TradingView). */
export function rsi(valores: number[], n = 14): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  if (valores.length <= n) return out
  let ganho = 0, perda = 0
  for (let i = 1; i <= n; i++) {
    const d = valores[i] - valores[i - 1]
    if (d >= 0) ganho += d; else perda -= d
  }
  ganho /= n; perda /= n
  const valor = () => (perda === 0 ? 100 : 100 - 100 / (1 + ganho / perda))
  out[n] = valor()
  for (let i = n + 1; i < valores.length; i++) {
    const d = valores[i] - valores[i - 1]
    ganho = (ganho * (n - 1) + Math.max(d, 0)) / n
    perda = (perda * (n - 1) + Math.max(-d, 0)) / n
    out[i] = valor()
  }
  return out
}

export function bollinger(valores: number[], n = 20, mult = 2) {
  const meio = sma(valores, n)
  const cima: Array<number | null> = new Array(valores.length).fill(null)
  const baixo: Array<number | null> = new Array(valores.length).fill(null)
  for (let i = n - 1; i < valores.length; i++) {
    const m = meio[i]!
    let v = 0
    for (let j = i - n + 1; j <= i; j++) v += (valores[j] - m) ** 2
    const dp = Math.sqrt(v / n)
    cima[i] = m + mult * dp
    baixo[i] = m - mult * dp
  }
  return { meio, cima, baixo }
}

export function macd(valores: number[], rapida = 12, lenta = 26, sinal = 9) {
  const r = ema(valores, rapida)
  const l = ema(valores, lenta)
  const linha: Array<number | null> = valores.map((_, i) => (r[i] == null || l[i] == null ? null : r[i]! - l[i]!))
  const inicio = linha.findIndex((x) => x != null)
  const sinalArr: Array<number | null> = new Array(valores.length).fill(null)
  if (inicio >= 0) {
    const sub = ema(linha.slice(inicio) as number[], sinal)
    sub.forEach((v, i) => { sinalArr[inicio + i] = v })
  }
  const hist = linha.map((x, i) => (x == null || sinalArr[i] == null ? null : x - sinalArr[i]!))
  return { linha, sinal: sinalArr, hist }
}

/** VWAP do dia (UTC), com o volume de ticks; sem volume, cada vela pesa 1. */
export function vwap(velas: Vela[]): Array<number | null> {
  const out: Array<number | null> = []
  let dia = -1, pv = 0, vol = 0
  for (const v of velas) {
    const d = Math.floor(v.t / 86400)
    if (d !== dia) { dia = d; pv = 0; vol = 0 }
    const peso = v.v && v.v > 0 ? v.v : 1
    pv += ((v.h + v.l + v.c) / 3) * peso
    vol += peso
    out.push(vol > 0 ? pv / vol : null)
  }
  return out
}

const pontos = (velas: Vela[], valores: Array<number | null>): Ponto[] => {
  const out: Ponto[] = []
  for (let i = 0; i < velas.length; i++) { const v = valores[i]; if (v != null && Number.isFinite(v)) out.push({ time: velas[i].t, value: v }) }
  return out
}

/** As séries de cada indicador, prontas para o gráfico (nome da série → pontos). */
export function calcularIndicador(chave: ChaveIndicador, velas: Vela[]): Record<string, Ponto[]> {
  const c = velas.map((v) => v.c)
  switch (chave) {
    case "ema20": return { ema20: pontos(velas, ema(c, 20)) }
    case "ema50": return { ema50: pontos(velas, ema(c, 50)) }
    case "sma200": return { sma200: pontos(velas, sma(c, 200)) }
    case "vwap": return { vwap: pontos(velas, vwap(velas)) }
    case "bb": { const b = bollinger(c); return { bbMeio: pontos(velas, b.meio), bbCima: pontos(velas, b.cima), bbBaixo: pontos(velas, b.baixo) } }
    case "rsi": return { rsi: pontos(velas, rsi(c)) }
    case "macd": { const m = macd(c); return { macd: pontos(velas, m.linha), macdSinal: pontos(velas, m.sinal), macdHist: pontos(velas, m.hist) } }
  }
}

/** O que o gráfico guarda entre chamadas: as séries criadas e a combinação que as criou. */
export interface SeriesIndicadores { chart: unknown; assinatura: string; series: Map<string, any> }
export const novasSeriesIndicadores = (): SeriesIndicadores => ({ chart: null, assinatura: "", series: new Map() })

/**
 * Põe (ou actualiza) os indicadores escolhidos no gráfico. Mudou a escolha → tira tudo e volta a pôr
 * (os índices dos painéis mudam); só mudaram as velas → `setData` nas séries que já lá estão.
 */
export function aplicarIndicadores(LW: any, chart: any, velas: Vela[], chaves: ChaveIndicador[], estado: SeriesIndicadores, digitos: number) {
  const ordem = INDICADORES.map((i) => i.chave).filter((c) => chaves.includes(c))
  const assinatura = ordem.join(",")
  if (estado.chart !== chart) { estado.chart = chart; estado.series = new Map(); estado.assinatura = "" }
  if (estado.assinatura !== assinatura) {
    for (const s of estado.series.values()) { try { chart.removeSeries(s) } catch { /* já removida */ } }
    estado.series = new Map()
    estado.assinatura = assinatura
    const fmt = { type: "price", precision: digitos, minMove: Math.pow(10, -digitos) }
    const fino = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }
    let painel = 0
    for (const c of ordem) {
      const def = INDICADORES.find((i) => i.chave === c)!
      const pane = def.painel ? ++painel : 0
      const linha = (nome: string, opcoes: Record<string, unknown>) =>
        estado.series.set(nome, chart.addSeries(LW.LineSeries, { ...fino, priceFormat: def.painel ? { type: "price", precision: 2, minMove: 0.01 } : fmt, ...opcoes }, pane))
      if (c === "bb") {
        linha("bbCima", { color: `${def.cor}cc` })
        linha("bbMeio", { color: `${def.cor}88`, lineStyle: 2 })
        linha("bbBaixo", { color: `${def.cor}cc` })
      } else if (c === "rsi") {
        linha("rsi", { color: def.cor, lineWidth: 1.5, lastValueVisible: true })
        const s = estado.series.get("rsi")
        try {
          s.createPriceLine({ price: 70, color: "rgba(120,123,134,0.6)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "" })
          s.createPriceLine({ price: 30, color: "rgba(120,123,134,0.6)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "" })
        } catch { /* ok */ }
      } else if (c === "macd") {
        estado.series.set("macdHist", chart.addSeries(LW.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "price", precision: digitos, minMove: Math.pow(10, -digitos) } }, pane))
        linha("macd", { color: "#2962FF", lineWidth: 1.5, priceFormat: { type: "price", precision: digitos, minMove: Math.pow(10, -digitos) } })
        linha("macdSinal", { color: "#FF6D00", priceFormat: { type: "price", precision: digitos, minMove: Math.pow(10, -digitos) } })
      } else {
        linha(c, { color: def.cor, lineWidth: c === "sma200" ? 2 : 1.5 })
      }
    }
    // Painéis novos nascem pequenos: o das velas fica com a maior parte.
    try {
      const panes = chart.panes()
      if (panes.length > 1) for (let i = 1; i < panes.length; i++) panes[i].setHeight?.(110)
    } catch { /* versão sem setHeight */ }
  }
  if (!ordem.length || velas.length < 2) return
  for (const c of ordem) {
    const dados = calcularIndicador(c, velas)
    for (const [nome, pts] of Object.entries(dados)) {
      const s = estado.series.get(nome)
      if (!s) continue
      try {
        if (nome === "macdHist") s.setData(pts.map((p) => ({ ...p, color: p.value >= 0 ? "rgba(8,153,129,0.55)" : "rgba(242,54,69,0.55)" })))
        else s.setData(pts)
      } catch { /* tempos fora de ordem — o próximo cálculo corrige */ }
    }
  }
}
