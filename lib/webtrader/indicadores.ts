/**
 * INDICADORES CLÁSSICOS (WebTrader PRO e MTM Charts) — o que o TradingView traz de série e os alunos usam todos
 * os dias: médias, canais, Supertrend, Ichimoku, SAR, RSI, MACD, Estocástico, ADX, ATR, OBV…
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

export type ChaveIndicador =
  | "ema9" | "ema20" | "ema50" | "ema100" | "ema200" | "sma20" | "sma50" | "sma200" | "hma21"
  | "bb" | "vwap" | "supertrend" | "ichimoku" | "donchian" | "keltner" | "psar"
  | "rsi" | "macd" | "stoch" | "atr" | "cci" | "adx" | "willr" | "obv" | "mom" | "momentummtm"
  // Orderflow da VPS MTM (19/12): ligam-se nas Definições, não no diálogo dos indicadores.
  | "ofdelta" | "ofcvd"

export type GrupoIndicador = "medias" | "tendencia" | "volatilidade" | "osciladores" | "volume"

/** Uma série desenhada por um indicador (o nome é a chave em `calcularIndicador`). */
export interface SerieDef { nome: string; tipo?: "linha" | "histograma" | "pontos"; cor: string; largura?: number; tracejado?: boolean; ultimoValor?: boolean; titulo?: string }

export interface DefIndicador {
  chave: ChaveIndicador; nome: string; descricao: string; painel: boolean; cor: string; grupo: GrupoIndicador
  series: SerieDef[]
  /** Linhas horizontais de referência no painel próprio (70/30 do RSI…). */
  niveis?: number[]
  /** Casas decimais do painel próprio; omissão = as do símbolo. */
  precisao?: number
}

const L = (nome: string, cor: string, extra: Partial<SerieDef> = {}): SerieDef => ({ nome, cor, ...extra })

/**
 * A biblioteca gratuita (16/12, pedido do Ricardo): os indicadores de série do TradingView que os
 * alunos usam, escritos por nós (nenhum código de terceiros). Cada um diz que séries desenha.
 */
export const INDICADORES: ReadonlyArray<DefIndicador> = [
  { chave: "ema9", nome: "EMA 9", descricao: "Média móvel exponencial de 9 velas", painel: false, cor: "#FFEB3B", grupo: "medias", series: [L("ema9", "#FFEB3B")] },
  { chave: "ema20", nome: "EMA 20", descricao: "Média móvel exponencial de 20 velas", painel: false, cor: "#E9C46A", grupo: "medias", series: [L("ema20", "#E9C46A")] },
  { chave: "ema50", nome: "EMA 50", descricao: "Média móvel exponencial de 50 velas", painel: false, cor: "#2962FF", grupo: "medias", series: [L("ema50", "#2962FF")] },
  { chave: "ema100", nome: "EMA 100", descricao: "Média móvel exponencial de 100 velas", painel: false, cor: "#26A69A", grupo: "medias", series: [L("ema100", "#26A69A")] },
  { chave: "ema200", nome: "EMA 200", descricao: "Média móvel exponencial de 200 velas", painel: false, cor: "#FF5252", grupo: "medias", series: [L("ema200", "#FF5252", { largura: 2 })] },
  { chave: "sma20", nome: "SMA 20", descricao: "Média simples de 20 velas", painel: false, cor: "#FFB74D", grupo: "medias", series: [L("sma20", "#FFB74D")] },
  { chave: "sma50", nome: "SMA 50", descricao: "Média simples de 50 velas", painel: false, cor: "#64B5F6", grupo: "medias", series: [L("sma50", "#64B5F6")] },
  { chave: "sma200", nome: "SMA 200", descricao: "Média simples de 200 velas — a tendência de fundo", painel: false, cor: "#F23645", grupo: "medias", series: [L("sma200", "#F23645", { largura: 2 })] },
  { chave: "hma21", nome: "Hull MA 21", descricao: "Média de Hull (21): rápida e suave", painel: false, cor: "#AB47BC", grupo: "medias", series: [L("hma21", "#AB47BC")] },
  { chave: "bb", nome: "Bollinger", descricao: "Bandas de Bollinger (20, 2)", painel: false, cor: "#9C27B0", grupo: "volatilidade", series: [L("bbCima", "#9C27B0cc"), L("bbMeio", "#9C27B088", { tracejado: true }), L("bbBaixo", "#9C27B0cc")] },
  { chave: "keltner", nome: "Keltner", descricao: "Canais de Keltner (EMA 20 ± 2 × ATR 10)", painel: false, cor: "#00897B", grupo: "volatilidade", series: [L("kcCima", "#00897Bcc"), L("kcMeio", "#00897B88", { tracejado: true }), L("kcBaixo", "#00897Bcc")] },
  { chave: "donchian", nome: "Donchian", descricao: "Canal de Donchian (20): máximo e mínimo das últimas 20 velas", painel: false, cor: "#5C6BC0", grupo: "volatilidade", series: [L("dcCima", "#5C6BC0cc"), L("dcMeio", "#5C6BC088", { tracejado: true }), L("dcBaixo", "#5C6BC0cc")] },
  { chave: "vwap", nome: "VWAP", descricao: "Preço médio ponderado pelo volume de ticks, do dia (UTC)", painel: false, cor: "#00BCD4", grupo: "volume", series: [L("vwap", "#00BCD4")] },
  { chave: "supertrend", nome: "Supertrend", descricao: "Supertrend (10, 3): verde em alta, vermelho em baixa", painel: false, cor: "#089981", grupo: "tendencia", series: [L("stAlta", "#089981", { largura: 2 }), L("stBaixa", "#F23645", { largura: 2 })] },
  { chave: "ichimoku", nome: "Ichimoku", descricao: "Ichimoku (9, 26, 52): Tenkan, Kijun e a nuvem (Senkou A/B)", painel: false, cor: "#2962FF", grupo: "tendencia", series: [L("tenkan", "#2962FF"), L("kijun", "#B71C1C"), L("senkouA", "#43A04788"), L("senkouB", "#F2364588")] },
  { chave: "psar", nome: "Parabolic SAR", descricao: "SAR parabólico (0,02 / 0,2)", painel: false, cor: "#E0E0E0", grupo: "tendencia", series: [L("psar", "#E0E0E0", { tipo: "pontos" })] },
  { chave: "rsi", nome: "RSI 14", descricao: "Índice de força relativa, painel próprio (70/30)", painel: true, cor: "#7E57C2", grupo: "osciladores", niveis: [70, 30], precisao: 2, series: [L("rsi", "#7E57C2", { largura: 1.5, ultimoValor: true })] },
  { chave: "macd", nome: "MACD", descricao: "MACD (12, 26, 9), painel próprio", painel: true, cor: "#2962FF", grupo: "osciladores", series: [L("macdHist", "#26A69A", { tipo: "histograma" }), L("macd", "#2962FF", { largura: 1.5 }), L("macdSinal", "#FF6D00")] },
  { chave: "stoch", nome: "Estocástico", descricao: "Estocástico (14, 3, 3), painel próprio (80/20)", painel: true, cor: "#2962FF", grupo: "osciladores", niveis: [80, 20], precisao: 2, series: [L("stochK", "#2962FF", { ultimoValor: true }), L("stochD", "#FF6D00")] },
  { chave: "cci", nome: "CCI 20", descricao: "Commodity Channel Index (20), painel próprio (±100)", painel: true, cor: "#26A69A", grupo: "osciladores", niveis: [100, -100], precisao: 2, series: [L("cci", "#26A69A", { ultimoValor: true })] },
  { chave: "willr", nome: "Williams %R", descricao: "Williams %R (14), painel próprio (−20/−80)", painel: true, cor: "#7E57C2", grupo: "osciladores", niveis: [-20, -80], precisao: 2, series: [L("willr", "#7E57C2", { ultimoValor: true })] },
  { chave: "mom", nome: "Momentum 10", descricao: "Momentum (10): fecho de agora menos o de há 10 velas", painel: true, cor: "#42A5F5", grupo: "osciladores", niveis: [0], series: [L("mom", "#42A5F5", { ultimoValor: true })] },
  { chave: "adx", nome: "ADX / DMI", descricao: "ADX (14) com +DI e −DI, painel próprio (25 = tendência)", painel: true, cor: "#FF9800", grupo: "tendencia", niveis: [25], precisao: 2, series: [L("adx", "#FF9800", { largura: 1.5, ultimoValor: true }), L("diMais", "#089981"), L("diMenos", "#F23645")] },
  { chave: "momentummtm", nome: "Momentum by MTM", descricao: "Cinco confirmações (médias, EMA 50, RSI, MACD, ADX/DMI): +5 compra, −5 venda — docs/pine/momentum-mtm.pine", painel: true, cor: "#D2A63C", grupo: "tendencia", niveis: [5, -5], precisao: 0, series: [L("momScore", "#D2A63C", { tipo: "histograma", ultimoValor: true })] },
  { chave: "atr", nome: "ATR 14", descricao: "Average True Range (14), painel próprio", painel: true, cor: "#B71C1C", grupo: "volatilidade", series: [L("atr", "#EF5350", { ultimoValor: true })] },
  { chave: "obv", nome: "OBV", descricao: "On-Balance Volume, com o volume de ticks", painel: true, cor: "#26C6DA", grupo: "volume", precisao: 0, series: [L("obv", "#26C6DA", { ultimoValor: true })] },
]

/**
 * Painéis do ORDERFLOW (lib/mtmcharts/orderflow.ts): os dados vêm da VPS e não das velas, por isso não
 * entram na biblioteca (nem nos alertas por indicador) — ligam-se em Definições › Orderflow e previsões.
 */
export const INDICADORES_ORDERFLOW: ReadonlyArray<DefIndicador> = [
  { chave: "ofdelta", nome: "Delta MTM", descricao: "Compra − venda agressora por vela (VPS MTM)", painel: true, cor: "#26A69A", grupo: "volume", precisao: 2, niveis: [0], series: [L("ofDelta", "#26A69A", { tipo: "histograma", ultimoValor: true, titulo: "Delta" })] },
  { chave: "ofcvd", nome: "CVD MTM", descricao: "Delta acumulado (VPS MTM)", painel: true, cor: "#E9C46A", grupo: "volume", precisao: 2, series: [L("ofCvd", "#E9C46A", { largura: 1.5, ultimoValor: true, titulo: "CVD" })] },
]

/** Dados que não saem das velas (orderflow da VPS), já juntos por vela. */
export interface ExtrasIndicadores { delta?: Ponto[]; cvd?: Ponto[] }

export const GRUPOS_INDICADORES: ReadonlyArray<{ chave: GrupoIndicador; nome: string }> = [
  { chave: "medias", nome: "Médias móveis" },
  { chave: "tendencia", nome: "Tendência" },
  { chave: "volatilidade", nome: "Volatilidade e canais" },
  { chave: "osciladores", nome: "Osciladores" },
  { chave: "volume", nome: "Volume" },
]

export const eChaveIndicador = (c: string): c is ChaveIndicador => INDICADORES.some((i) => i.chave === c)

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

/** Média ponderada linear (WMA). */
export function wma(valores: Array<number | null>, n: number): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  const div = (n * (n + 1)) / 2
  for (let i = n - 1; i < valores.length; i++) {
    let soma = 0, ok = true
    for (let j = 0; j < n; j++) { const v = valores[i - j]; if (v == null) { ok = false; break } soma += v * (n - j) }
    if (ok) out[i] = soma / div
  }
  return out
}

/** Hull MA: WMA(2·WMA(n/2) − WMA(n), √n). */
export function hma(valores: number[], n: number): Array<number | null> {
  const a = wma(valores, Math.max(1, Math.floor(n / 2)))
  const b = wma(valores, n)
  const dif = a.map((x, i) => (x == null || b[i] == null ? null : 2 * x - b[i]!))
  return wma(dif, Math.max(1, Math.round(Math.sqrt(n))))
}

/** RMA de Wilder (a `ta.rma` do Pine): começa na média simples das primeiras n. */
export function rma(valores: Array<number | null>, n: number): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  let acc: number | null = null, cont = 0, soma = 0
  for (let i = 0; i < valores.length; i++) {
    const v = valores[i]
    if (v == null) continue
    if (acc == null) { soma += v; cont++; if (cont === n) { acc = soma / n; out[i] = acc } continue }
    acc = (acc * (n - 1) + v) / n
    out[i] = acc
  }
  return out
}

export function trueRange(velas: Vela[]): number[] {
  return velas.map((v, i) => (i === 0 ? v.h - v.l : Math.max(v.h - v.l, Math.abs(v.h - velas[i - 1].c), Math.abs(v.l - velas[i - 1].c))))
}

export function atr(velas: Vela[], n = 14): Array<number | null> { return rma(trueRange(velas), n) }

const maxJanela = (xs: number[], i: number, n: number) => { let m = -Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.max(m, xs[j]); return m }
const minJanela = (xs: number[], i: number, n: number) => { let m = Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.min(m, xs[j]); return m }

export function donchian(velas: Vela[], n = 20) {
  const h = velas.map((v) => v.h), l = velas.map((v) => v.l)
  const cima: Array<number | null> = [], baixo: Array<number | null> = [], meio: Array<number | null> = []
  for (let i = 0; i < velas.length; i++) {
    if (i < n - 1) { cima.push(null); baixo.push(null); meio.push(null); continue }
    const a = maxJanela(h, i, n), b = minJanela(l, i, n)
    cima.push(a); baixo.push(b); meio.push((a + b) / 2)
  }
  return { cima, meio, baixo }
}

export function keltner(velas: Vela[], n = 20, mult = 2, nAtr = 10) {
  const meio = ema(velas.map((v) => v.c), n)
  const a = atr(velas, nAtr)
  return {
    meio,
    cima: meio.map((m, i) => (m == null || a[i] == null ? null : m + mult * a[i]!)),
    baixo: meio.map((m, i) => (m == null || a[i] == null ? null : m - mult * a[i]!)),
  }
}

/** Estocástico lento: %K = SMA(rápido, suavK); %D = SMA(%K, d). */
export function estocastico(velas: Vela[], n = 14, suavK = 3, d = 3) {
  const h = velas.map((v) => v.h), l = velas.map((v) => v.l)
  const rapido: Array<number | null> = velas.map((v, i) => {
    if (i < n - 1) return null
    const a = maxJanela(h, i, n), b = minJanela(l, i, n)
    return a === b ? 50 : (100 * (v.c - b)) / (a - b)
  })
  const k = smaNulos(rapido, suavK)
  return { k, d: smaNulos(k, d) }
}

/** SMA que ignora o aquecimento (nulos à cabeça). */
function smaNulos(valores: Array<number | null>, n: number): Array<number | null> {
  const out: Array<number | null> = new Array(valores.length).fill(null)
  for (let i = n - 1; i < valores.length; i++) {
    let soma = 0, ok = true
    for (let j = i - n + 1; j <= i; j++) { const v = valores[j]; if (v == null) { ok = false; break } soma += v }
    if (ok) out[i] = soma / n
  }
  return out
}

export function cci(velas: Vela[], n = 20): Array<number | null> {
  const tp = velas.map((v) => (v.h + v.l + v.c) / 3)
  const m = sma(tp, n)
  return tp.map((x, i) => {
    if (m[i] == null) return null
    let desvio = 0
    for (let j = i - n + 1; j <= i; j++) desvio += Math.abs(tp[j] - m[i]!)
    desvio /= n
    return desvio === 0 ? 0 : (x - m[i]!) / (0.015 * desvio)
  })
}

export function williamsR(velas: Vela[], n = 14): Array<number | null> {
  const h = velas.map((v) => v.h), l = velas.map((v) => v.l)
  return velas.map((v, i) => {
    if (i < n - 1) return null
    const a = maxJanela(h, i, n), b = minJanela(l, i, n)
    return a === b ? -50 : (-100 * (a - v.c)) / (a - b)
  })
}

export function momentum(valores: number[], n = 10): Array<number | null> {
  return valores.map((v, i) => (i < n ? null : v - valores[i - n]))
}

/** ADX/DMI de Wilder (a `ta.dmi` do Pine). */
export function adx(velas: Vela[], n = 14) {
  const mais: number[] = [0], menos: number[] = [0]
  for (let i = 1; i < velas.length; i++) {
    const cima = velas[i].h - velas[i - 1].h, baixo = velas[i - 1].l - velas[i].l
    mais.push(cima > baixo && cima > 0 ? cima : 0)
    menos.push(baixo > cima && baixo > 0 ? baixo : 0)
  }
  const tr = rma(trueRange(velas), n)
  const rMais = rma(mais, n), rMenos = rma(menos, n)
  const diMais = tr.map((t, i) => (t == null || !t || rMais[i] == null ? null : (100 * rMais[i]!) / t))
  const diMenos = tr.map((t, i) => (t == null || !t || rMenos[i] == null ? null : (100 * rMenos[i]!) / t))
  const dx = diMais.map((p, i) => {
    const m = diMenos[i]
    if (p == null || m == null) return null
    const s = p + m
    return s === 0 ? 0 : (100 * Math.abs(p - m)) / s
  })
  return { adx: rma(dx, n), diMais, diMenos }
}

export function obv(velas: Vela[]): number[] {
  let acc = 0
  return velas.map((v, i) => {
    if (i > 0) { const vol = v.v && v.v > 0 ? v.v : 1; if (v.c > velas[i - 1].c) acc += vol; else if (v.c < velas[i - 1].c) acc -= vol }
    return acc
  })
}

/** Supertrend (ATR n, mult) como no Pine `ta.supertrend`: devolve a linha e a direcção (1 alta, −1 baixa). */
export function supertrend(velas: Vela[], n = 10, mult = 3) {
  const a = atr(velas, n)
  const linha: Array<number | null> = [], dir: Array<1 | -1 | null> = []
  let cimaAnt: number | null = null, baixoAnt: number | null = null, dirAnt: 1 | -1 = 1, stAnt: number | null = null
  for (let i = 0; i < velas.length; i++) {
    const v = velas[i]
    if (a[i] == null) { linha.push(null); dir.push(null); continue }
    const hl2 = (v.h + v.l) / 2
    let cima = hl2 + mult * a[i]!, baixo = hl2 - mult * a[i]!
    const cAnt = i > 0 ? velas[i - 1].c : v.c
    if (baixoAnt != null && !(baixo > baixoAnt || cAnt < baixoAnt)) baixo = baixoAnt
    if (cimaAnt != null && !(cima < cimaAnt || cAnt > cimaAnt)) cima = cimaAnt
    let d: 1 | -1
    if (stAnt == null) d = 1
    else if (stAnt === cimaAnt) d = v.c > cima ? 1 : -1
    else d = v.c < baixo ? -1 : 1
    const st = d === 1 ? baixo : cima
    linha.push(st); dir.push(d)
    cimaAnt = cima; baixoAnt = baixo; dirAnt = d; stAnt = st
  }
  void dirAnt
  return { linha, dir }
}

/** Ichimoku: Tenkan/Kijun e as Senkou A/B deslocadas `desloc` velas para a frente (só sobre velas que existem). */
export function ichimoku(velas: Vela[], nT = 9, nK = 26, nB = 52, desloc = 26) {
  const h = velas.map((v) => v.h), l = velas.map((v) => v.l)
  const meioJ = (i: number, n: number) => (i < n - 1 ? null : (maxJanela(h, i, n) + minJanela(l, i, n)) / 2)
  const tenkan = velas.map((_, i) => meioJ(i, nT))
  const kijun = velas.map((_, i) => meioJ(i, nK))
  const aBase = tenkan.map((t, i) => (t == null || kijun[i] == null ? null : (t + kijun[i]!) / 2))
  const bBase = velas.map((_, i) => meioJ(i, nB))
  const empurrar = (xs: Array<number | null>) => velas.map((_, i) => (i - (desloc - 1) >= 0 ? xs[i - (desloc - 1)] : null))
  return { tenkan, kijun, senkouA: empurrar(aBase), senkouB: empurrar(bBase) }
}

/** SAR parabólico (como o `ta.sar` do Pine). */
export function psar(velas: Vela[], inicio = 0.02, passo = 0.02, maximo = 0.2): Array<number | null> {
  const out: Array<number | null> = new Array(velas.length).fill(null)
  if (velas.length < 2) return out
  let alta = velas[1].c >= velas[0].c
  let sar = alta ? velas[0].l : velas[0].h
  let ep = alta ? velas[1].h : velas[1].l
  let af = inicio
  out[1] = sar
  for (let i = 2; i < velas.length; i++) {
    const v = velas[i]
    sar = sar + af * (ep - sar)
    if (alta) {
      sar = Math.min(sar, velas[i - 1].l, velas[i - 2].l)
      if (v.l < sar) { alta = false; sar = ep; ep = v.l; af = inicio }
      else if (v.h > ep) { ep = v.h; af = Math.min(af + passo, maximo) }
    } else {
      sar = Math.max(sar, velas[i - 1].h, velas[i - 2].h)
      if (v.h > sar) { alta = true; sar = ep; ep = v.h; af = inicio }
      else if (v.l < ep) { ep = v.l; af = Math.min(af + passo, maximo) }
    }
    out[i] = sar
  }
  return out
}

/** Momentum by MTM: a soma das cinco confirmações (−5…+5) — o mesmo cálculo do Pine (docs/pine/momentum-mtm.pine). */
export function momentumMtm(velas: Vela[]): Array<number | null> {
  const c = velas.map((v) => v.c)
  const e1 = ema(c, 9), e2 = ema(c, 21), e3 = ema(c, 50), r = rsi(c, 14), m = macd(c), d = adx(velas, 14)
  const sinal = (x: boolean, y: boolean) => (x ? 1 : y ? -1 : 0)
  return velas.map((v, i) => {
    const h = m.hist[i], hAnt = i > 0 ? m.hist[i - 1] : null
    if (e1[i] == null || e2[i] == null || e3[i] == null || r[i] == null || h == null || hAnt == null || d.adx[i] == null) return null
    const p = d.diMais[i]!, n = d.diMenos[i]!
    return sinal(e1[i]! > e2[i]!, e1[i]! < e2[i]!) + sinal(v.c > e3[i]!, v.c < e3[i]!) + sinal(r[i]! > 55, r[i]! < 45)
      + sinal(h > 0 && h > hAnt, h < 0 && h < hAnt) + (d.adx[i]! > 20 ? sinal(p > n, n > p) : 0)
  })
}

/** As séries de cada indicador, prontas para o gráfico (nome da série → pontos). */
export function calcularIndicador(chave: ChaveIndicador, velas: Vela[], extras?: ExtrasIndicadores): Record<string, Ponto[]> {
  const c = velas.map((v) => v.c)
  const P = (xs: Array<number | null>) => pontos(velas, xs)
  switch (chave) {
    case "ema9": return { ema9: P(ema(c, 9)) }
    case "ema20": return { ema20: P(ema(c, 20)) }
    case "ema50": return { ema50: P(ema(c, 50)) }
    case "ema100": return { ema100: P(ema(c, 100)) }
    case "ema200": return { ema200: P(ema(c, 200)) }
    case "sma20": return { sma20: P(sma(c, 20)) }
    case "sma50": return { sma50: P(sma(c, 50)) }
    case "sma200": return { sma200: P(sma(c, 200)) }
    case "hma21": return { hma21: P(hma(c, 21)) }
    case "vwap": return { vwap: P(vwap(velas)) }
    case "bb": { const b = bollinger(c); return { bbMeio: P(b.meio), bbCima: P(b.cima), bbBaixo: P(b.baixo) } }
    case "keltner": { const k = keltner(velas); return { kcMeio: P(k.meio), kcCima: P(k.cima), kcBaixo: P(k.baixo) } }
    case "donchian": { const d = donchian(velas); return { dcMeio: P(d.meio), dcCima: P(d.cima), dcBaixo: P(d.baixo) } }
    case "supertrend": {
      const s = supertrend(velas)
      // Duas séries com «buracos»: cada uma só tem pontos enquanto a direcção é a sua.
      return {
        stAlta: P(s.linha.map((x, i) => (s.dir[i] === 1 ? x : null))),
        stBaixa: P(s.linha.map((x, i) => (s.dir[i] === -1 ? x : null))),
      }
    }
    case "ichimoku": { const k = ichimoku(velas); return { tenkan: P(k.tenkan), kijun: P(k.kijun), senkouA: P(k.senkouA), senkouB: P(k.senkouB) } }
    case "psar": return { psar: P(psar(velas)) }
    case "rsi": return { rsi: P(rsi(c)) }
    case "macd": { const m = macd(c); return { macd: P(m.linha), macdSinal: P(m.sinal), macdHist: P(m.hist) } }
    case "stoch": { const s = estocastico(velas); return { stochK: P(s.k), stochD: P(s.d) } }
    case "cci": return { cci: P(cci(velas)) }
    case "willr": return { willr: P(williamsR(velas)) }
    case "mom": return { mom: P(momentum(c)) }
    case "adx": { const a = adx(velas); return { adx: P(a.adx), diMais: P(a.diMais), diMenos: P(a.diMenos) } }
    case "atr": return { atr: P(atr(velas)) }
    case "obv": return { obv: P(obv(velas)) }
    case "momentummtm": return { momScore: P(momentumMtm(velas)) }
    case "ofdelta": return { ofDelta: extras?.delta ?? [] }
    case "ofcvd": return { ofCvd: extras?.cvd ?? [] }
  }
}

/** O que o gráfico guarda entre chamadas: as séries criadas e a combinação que as criou. */
export interface SeriesIndicadores { chart: unknown; assinatura: string; series: Map<string, any> }
export const novasSeriesIndicadores = (): SeriesIndicadores => ({ chart: null, assinatura: "", series: new Map() })

/**
 * Põe (ou actualiza) os indicadores escolhidos no gráfico. Mudou a escolha → tira tudo e volta a pôr
 * (os índices dos painéis mudam); só mudaram as velas → `setData` nas séries que já lá estão.
 * As sobreposições vão para o painel das velas (0); cada oscilador tem o seu painel por baixo.
 */
export function aplicarIndicadores(LW: any, chart: any, velas: Vela[], chaves: ChaveIndicador[], estado: SeriesIndicadores, digitos: number, extras?: ExtrasIndicadores) {
  const ordem = [...INDICADORES, ...INDICADORES_ORDERFLOW].filter((i) => chaves.includes(i.chave))
  const assinatura = ordem.map((i) => i.chave).join(",")
  if (estado.chart !== chart) { estado.chart = chart; estado.series = new Map(); estado.assinatura = "" }
  if (estado.assinatura !== assinatura) {
    for (const s of estado.series.values()) { try { chart.removeSeries(s) } catch { /* já removida */ } }
    estado.series = new Map()
    estado.assinatura = assinatura
    const fmtPreco = { type: "price", precision: digitos, minMove: Math.pow(10, -digitos) }
    let painel = 0
    for (const def of ordem) {
      const pane = def.painel ? ++painel : 0
      const fmt = def.painel && def.precisao != null ? { type: "price", precision: def.precisao, minMove: Math.pow(10, -def.precisao) } : fmtPreco
      let primeira: any = null
      for (const sd of def.series) {
        const base = { priceLineVisible: false, lastValueVisible: Boolean(sd.ultimoValor), crosshairMarkerVisible: false, priceFormat: fmt, ...(sd.titulo ? { title: sd.titulo } : {}) }
        const serie = sd.tipo === "histograma"
          ? chart.addSeries(LW.HistogramSeries, base, pane)
          : chart.addSeries(LW.LineSeries, {
            ...base, color: sd.cor, lineWidth: sd.largura ?? 1.5, lineStyle: sd.tracejado ? 2 : 0,
            ...(sd.tipo === "pontos" ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 } : {}),
          }, pane)
        estado.series.set(`${def.chave}:${sd.nome}`, serie)
        primeira ??= serie
      }
      if (def.niveis && primeira) {
        for (const nivel of def.niveis) {
          try { primeira.createPriceLine({ price: nivel, color: "rgba(120,123,134,0.6)", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "" }) } catch { /* ok */ }
        }
      }
    }
    // Painéis novos nascem pequenos: o das velas fica com a maior parte.
    try {
      const panes = chart.panes()
      if (panes.length > 1) for (let i = 1; i < panes.length; i++) panes[i].setHeight?.(110)
    } catch { /* versão sem setHeight */ }
  }
  marcarPaineis(chart, ordem)
  if (!ordem.length || velas.length < 2) return
  for (const def of ordem) {
    const dados = calcularIndicador(def.chave, velas, extras)
    for (const sd of def.series) {
      const s = estado.series.get(`${def.chave}:${sd.nome}`)
      const pts = dados[sd.nome]
      if (!s || !pts) continue
      try {
        if (sd.tipo === "histograma" && def.chave === "momentummtm") s.setData(pts.map((p) => ({ ...p, color: p.value >= 5 ? "#089981" : p.value === 4 ? "rgba(8,153,129,0.5)" : p.value <= -5 ? "#F23645" : p.value === -4 ? "rgba(242,54,69,0.5)" : "rgba(120,123,134,0.5)" })))
        else if (sd.tipo === "histograma") s.setData(pts.map((p) => ({ ...p, color: p.value >= 0 ? "rgba(8,153,129,0.55)" : "rgba(242,54,69,0.55)" })))
        else s.setData(pts)
      } catch { /* tempos fora de ordem — o próximo cálculo corrige */ }
    }
  }
}

/**
 * Marca o elemento de cada painel de oscilador com `data-painel-ind="<chave>"`: a legenda do MTM
 * Charts põe o nome do indicador DENTRO do seu painel (como no TradingView), e não no topo do gráfico.
 */
function marcarPaineis(chart: any, ordem: Array<{ chave: string; painel: boolean }>) {
  const marcar = () => {
    try {
      const panes = chart.panes?.() ?? []
      let n = 0
      for (const p of panes) p.getHTMLElement?.()?.removeAttribute?.("data-painel-ind")
      for (const def of ordem) {
        if (!def.painel) continue
        n++
        panes[n]?.getHTMLElement?.()?.setAttribute?.("data-painel-ind", def.chave)
      }
    } catch { /* gráfico já removido */ }
  }
  marcar()
  if (typeof requestAnimationFrame !== "undefined") requestAnimationFrame(marcar)
}
