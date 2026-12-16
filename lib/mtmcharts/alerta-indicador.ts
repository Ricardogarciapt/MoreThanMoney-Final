/**
 * Alertas sobre condições de indicadores (como o «Condition → RSI 14 → Crossing down → 30» do
 * TradingView). Vivem na mesma tabela `mtmcharts_alertas` com tipo 'estrategia' e a regra codificada
 * em `estrategia`: `ind:<indicador>:<série>:<condição>:<alvo>`. O alvo é um número ou `@<série>`
 * (outra linha do mesmo indicador, ex. MACD × sinal) ou `@close` (o preço de fecho).
 */
import type { Vela } from '@/lib/estudos/comum/velas'
import { INDICADORES, calcularIndicador, eChaveIndicador, type ChaveIndicador } from '@/lib/webtrader/indicadores'

export const CONDICOES_INDICADOR = {
  cruza: 'Cruza',
  cruza_acima: 'Cruza para cima',
  cruza_abaixo: 'Cruza para baixo',
  maior: 'Maior que',
  menor: 'Menor que',
} as const
export type CondicaoIndicador = keyof typeof CONDICOES_INDICADOR

export interface RegraIndicador {
  indicador: ChaveIndicador
  serie: string
  condicao: CondicaoIndicador
  /** número ou '@série' / '@close' */
  alvo: number | string
}

export const eRegraIndicador = (s: string | null | undefined): boolean => typeof s === 'string' && s.startsWith('ind:')

export function codificarRegra(r: RegraIndicador): string {
  return `ind:${r.indicador}:${r.serie}:${r.condicao}:${typeof r.alvo === 'number' ? r.alvo : r.alvo}`
}

export function lerRegra(s: string | null | undefined): RegraIndicador | null {
  if (!eRegraIndicador(s)) return null
  const [, ind, serie, cond, ...resto] = String(s).split(':')
  const alvoTxt = resto.join(':')
  if (!ind || !eChaveIndicador(ind)) return null
  const def = INDICADORES.find((i) => i.chave === ind)!
  if (!def.series.some((x) => x.nome === serie)) return null
  if (!(cond in CONDICOES_INDICADOR)) return null
  let alvo: number | string
  if (alvoTxt === '@close') alvo = alvoTxt
  else if (alvoTxt.startsWith('@')) {
    if (!def.series.some((x) => x.nome === alvoTxt.slice(1))) return null
    alvo = alvoTxt
  } else {
    const n = Number(alvoTxt)
    if (!Number.isFinite(n)) return null
    alvo = n
  }
  return { indicador: ind, serie, condicao: cond as CondicaoIndicador, alvo }
}

export function descreverRegra(r: RegraIndicador): string {
  const def = INDICADORES.find((i) => i.chave === r.indicador)
  const alvo = r.alvo === '@close' ? 'preço' : typeof r.alvo === 'string' ? r.alvo.slice(1) : String(r.alvo)
  const serie = def && def.series.length > 1 ? ` (${r.serie})` : ''
  return `${def?.nome ?? r.indicador}${serie} ${CONDICOES_INDICADOR[r.condicao].toLowerCase()} ${alvo}`
}

/** Velas que cada indicador precisa para aquecer (a SMA 200 e o Ichimoku olham para trás). */
export const VELAS_INDICADOR = 600

/**
 * Avalia a regra na ÚLTIMA vela fechada. Cruzamentos olham para a vela anterior (como o TV);
 * maior/menor valem em cada fecho que cumpra. Devolve o lado ou null.
 */
export function avaliarRegra(r: RegraIndicador, velas: Vela[]): { lado: 'cima' | 'baixo'; valor: number; alvo: number } | null {
  if (velas.length < 3) return null
  let series: Record<string, Array<{ time: number; value: number }>>
  try { series = calcularIndicador(r.indicador, velas) } catch { return null }
  const porTempo = (nome: string) => new Map((series[nome] ?? []).map((p) => [p.time, p.value]))
  const s = porTempo(r.serie)
  const tA = velas[velas.length - 2].t, tB = velas[velas.length - 1].t
  const a = s.get(tA), b = s.get(tB)
  if (b == null || !Number.isFinite(b)) return null
  let alvoA: number | undefined, alvoB: number | undefined
  if (typeof r.alvo === 'number') { alvoA = r.alvo; alvoB = r.alvo }
  else if (r.alvo === '@close') { alvoA = velas[velas.length - 2].c; alvoB = velas[velas.length - 1].c }
  else { const o = porTempo(r.alvo.slice(1)); alvoA = o.get(tA); alvoB = o.get(tB) }
  if (alvoB == null || !Number.isFinite(alvoB)) return null
  switch (r.condicao) {
    case 'maior': return b > alvoB ? { lado: 'cima', valor: b, alvo: alvoB } : null
    case 'menor': return b < alvoB ? { lado: 'baixo', valor: b, alvo: alvoB } : null
    default: {
      if (a == null || alvoA == null) return null
      const subiu = a <= alvoA && b > alvoB
      const desceu = a >= alvoA && b < alvoB
      if (subiu && r.condicao !== 'cruza_abaixo') return { lado: 'cima', valor: b, alvo: alvoB }
      if (desceu && r.condicao !== 'cruza_acima') return { lado: 'baixo', valor: b, alvo: alvoB }
      return null
    }
  }
}
