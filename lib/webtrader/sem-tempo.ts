/**
 * Gráficos que não seguem o tempo (como no TradingView): Renko, Kagi, Line Break e Ponto e Figura.
 * Puro e sem dependências — testado em __tests__/sem-tempo.check.ts.
 *
 * Todos partem dos FECHOS das velas (o «Close» do TradingView, a fonte por omissão). Cada elemento
 * guarda o tempo da vela em que se formou: o gráfico mostra essa hora no eixo, mesmo que vários
 * tijolos nasçam na mesma vela.
 */

export interface VelaST { time: number; open: number; high: number; low: number; close: number }
export type TipoSemTempo = "renko" | "kagi" | "linebreak" | "pnf"
export const TIPOS_SEM_TEMPO: Array<[TipoSemTempo, string]> = [
  ["renko", "Renko"], ["linebreak", "Line Break"], ["kagi", "Kagi"], ["pnf", "Ponto e Figura"],
]
export const eSemTempo = (t: string): t is TipoSemTempo => TIPOS_SEM_TEMPO.some(([k]) => k === t)

/** Um tijolo / linha / coluna: abre e fecha (como uma vela), com o tempo em que se formou. */
export interface Bloco { time: number; open: number; close: number; high: number; low: number; sobe: boolean }

/** ATR simples (média das amplitudes verdadeiras) — o «ATR» do tamanho da caixa no TradingView. */
export function atr(velas: VelaST[], n = 14): number {
  if (velas.length < 2) return velas[0] ? Math.max(velas[0].high - velas[0].low, 0) : 0
  const tr: number[] = []
  for (let i = 1; i < velas.length; i++) {
    const v = velas[i], p = velas[i - 1].close
    tr.push(Math.max(v.high - v.low, Math.abs(v.high - p), Math.abs(v.low - p)))
  }
  const ult = tr.slice(-n)
  return ult.reduce((a, b) => a + b, 0) / ult.length
}

/** Arredonda a caixa a um número «limpo» do mesmo tamanho (1, 2, 2.5, 5 × 10^k). */
export function caixaLimpa(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 1
  const e = Math.pow(10, Math.floor(Math.log10(x)))
  const m = x / e
  const f = m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10
  return +(f * e).toPrecision(6)
}

/** Caixa por omissão: o ATR(14) arredondado, como o «ATR» do TradingView. */
export const caixaAuto = (velas: VelaST[]) => caixaLimpa(atr(velas, 14))

/** Renko tradicional: um tijolo novo a cada `caixa` no mesmo sentido; inverter pede duas caixas. */
export function renko(velas: VelaST[], caixa: number, maxBlocos = 5000): Bloco[] {
  if (!velas.length || !(caixa > 0)) return []
  const out: Bloco[] = []
  let alto = Math.floor(velas[0].close / caixa) * caixa
  let baixo = alto
  for (const v of velas) {
    const c = v.close
    while (c >= alto + caixa && out.length < maxBlocos * 4) {
      out.push({ time: v.time, open: alto, close: alto + caixa, high: alto + caixa, low: alto, sobe: true })
      baixo = alto; alto += caixa
    }
    while (c <= baixo - caixa && out.length < maxBlocos * 4) {
      out.push({ time: v.time, open: baixo, close: baixo - caixa, high: baixo, low: baixo - caixa, sobe: false })
      alto = baixo; baixo -= caixa
    }
  }
  return out.slice(-maxBlocos)
}

/** Line Break de N linhas (3 por omissão): inverter exige passar o extremo das últimas N linhas. */
export function lineBreak(velas: VelaST[], n = 3, maxBlocos = 5000): Bloco[] {
  if (!velas.length) return []
  const out: Bloco[] = []
  const v0 = velas[0]
  if (v0.close !== v0.open) out.push(bloco(v0.time, v0.open, v0.close))
  for (let i = 1; i < velas.length; i++) {
    const v = velas[i], c = v.close
    const ult = out[out.length - 1]
    if (!ult) { if (c !== v0.close) out.push(bloco(v.time, v0.close, c)); continue }
    const ultimas = out.slice(-n)
    const max = Math.max(...ultimas.map((b) => b.high)), min = Math.min(...ultimas.map((b) => b.low))
    if (ult.sobe) {
      if (c > ult.close) out.push(bloco(v.time, ult.close, c))
      else if (c < min) out.push(bloco(v.time, ult.open, c))
    } else {
      if (c < ult.close) out.push(bloco(v.time, ult.close, c))
      else if (c > max) out.push(bloco(v.time, ult.open, c))
    }
  }
  return out.slice(-maxBlocos)
}
const bloco = (time: number, open: number, close: number): Bloco =>
  ({ time, open, close, high: Math.max(open, close), low: Math.min(open, close), sobe: close > open })

/** Um ponto de viragem do Kagi; `yang` = linha grossa (passou o ombro anterior), senão yin. */
export interface PontoKagi { time: number; valor: number; yang: boolean }

/** Kagi: a linha só muda de sentido quando o preço recua `reversao` desde o extremo. */
export function kagi(velas: VelaST[], reversao: number, maxPontos = 5000): PontoKagi[] {
  if (!velas.length || !(reversao > 0)) return []
  const pts: PontoKagi[] = [{ time: velas[0].time, valor: velas[0].close, yang: true }]
  let dir = 0 // 1 a subir, -1 a descer, 0 ainda sem sentido
  let ext = velas[0].close, tExt = velas[0].time
  let yang = true
  let ombro = Infinity, cintura = -Infinity // último máximo e último mínimo de viragem
  const fecharSegmento = () => {
    // A linha que acabou de se fixar decide a espessura da seguinte.
    if (dir > 0 && ext > ombro) yang = true
    if (dir < 0 && ext < cintura) yang = false
    pts.push({ time: tExt, valor: ext, yang })
    if (dir > 0) ombro = ext; else cintura = ext
  }
  for (let i = 1; i < velas.length; i++) {
    const c = velas[i].close, t = velas[i].time
    if (dir === 0) {
      if (Math.abs(c - ext) >= reversao) { dir = c > ext ? 1 : -1; ext = c; tExt = t }
      continue
    }
    if (dir > 0) {
      if (c > ext) { ext = c; tExt = t }
      else if (ext - c >= reversao) { fecharSegmento(); dir = -1; ext = c; tExt = t }
    } else {
      if (c < ext) { ext = c; tExt = t }
      else if (c - ext >= reversao) { fecharSegmento(); dir = 1; ext = c; tExt = t }
    }
  }
  if (dir !== 0) {
    // A linha viva (ainda pode crescer): a espessura segue a mesma regra.
    const y = dir > 0 && ext > ombro ? true : dir < 0 && ext < cintura ? false : yang
    pts.push({ time: tExt, valor: ext, yang: y })
  }
  return pts.slice(-maxPontos)
}

/** Uma coluna de Ponto e Figura: X a subir, O a descer, de `fundo` a `topo` (em múltiplos da caixa). */
export interface ColunaPnF { time: number; x: boolean; topo: number; fundo: number }

/** Ponto e Figura: nova caixa a cada `caixa`; mudar de coluna pede `reversao` caixas (3 por omissão). */
export function pontoFigura(velas: VelaST[], caixa: number, reversao = 3, maxColunas = 3000): ColunaPnF[] {
  if (!velas.length || !(caixa > 0)) return []
  const nivel = (p: number, cima: boolean) => (cima ? Math.floor(p / caixa + 1e-9) : Math.ceil(p / caixa - 1e-9)) * caixa
  const out: ColunaPnF[] = []
  const ref = nivel(velas[0].close, true)
  for (const v of velas) {
    const c = v.close
    const col = out[out.length - 1]
    if (!col) {
      if (c >= ref + caixa) out.push({ time: v.time, x: true, fundo: ref + caixa, topo: nivel(c, true) })
      else if (c <= ref - caixa) out.push({ time: v.time, x: false, topo: ref - caixa, fundo: nivel(c, false) })
      continue
    }
    if (col.x) {
      if (c >= col.topo + caixa) col.topo = nivel(c, true)
      else if (c <= col.topo - reversao * caixa) out.push({ time: v.time, x: false, topo: col.topo - caixa, fundo: nivel(c, false) })
    } else {
      if (c <= col.fundo - caixa) col.fundo = nivel(c, false)
      else if (c >= col.fundo + reversao * caixa) out.push({ time: v.time, x: true, fundo: col.fundo + caixa, topo: nivel(c, true) })
    }
  }
  return out.slice(-maxColunas)
}

/**
 * Tempos sintéticos para um eixo sem buracos: o elemento i fica em `fim - (n-1-i)·passo`. O mapa
 * devolve, para cada tempo sintético, o tempo real em que o elemento se formou (para o eixo).
 */
export function temposSinteticos<T extends { time: number }>(itens: T[], passo: number, fim: number) {
  const real = new Map<number, number>()
  const n = itens.length
  const comTempo = itens.map((it, i) => {
    const t = fim - (n - 1 - i) * passo
    real.set(t, it.time)
    return { ...it, t }
  })
  return { itens: comTempo, real }
}
