/**
 * DADOS DO GRÁFICO PRÓPRIO (scanner-access) — puro, sem browser nem rede.
 *
 * Transforma as velas que chegam da API nas do lightweight-charts, prepara o corpo que se grava em
 * `user_charts` (com os desenhos do utilizador) e separa os gráficos próprios dos do tv.js.
 * Testes em __tests__/grafico-proprio-dados.check.ts.
 */
import { desenhoValido, MAX_DESENHOS_ANALISE, type DesenhoAnalise } from './analise-ficheiro'

export const MODO_PROPRIO = 'proprio'
export interface VelaApi { t: number; o: number; h: number; l: number; c: number }
export interface VelaSerie { time: number; open: number; high: number; low: number; close: number }

const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** Velas ordenadas por tempo, sem duplicados e sem valores inválidos (o lightweight-charts rebenta com eles). */
export function velasParaSerie(velas: unknown[]): VelaSerie[] {
  const porTempo = new Map<number, VelaSerie>()
  for (const v of velas) {
    const x = v as VelaApi
    if (!x || !fin(x.t) || !fin(x.o) || !fin(x.h) || !fin(x.l) || !fin(x.c)) continue
    porTempo.set(x.t, { time: x.t, open: x.o, high: x.h, low: x.l, close: x.c })
  }
  return [...porTempo.values()].sort((a, b) => a.time - b.time)
}

/** Só os desenhos com forma válida; o resto cai, e o limite de desenhos é o da análise. */
export function desenhosValidos(v: unknown): DesenhoAnalise[] {
  if (!Array.isArray(v)) return []
  return v.filter(desenhoValido).slice(0, MAX_DESENHOS_ANALISE)
}

export interface CorpoGravacao {
  chart_name: string
  symbol: string
  timeframe: string
  theme: 'dark'
  chart_state: { modo: typeof MODO_PROPRIO; versao: 1 }
  drawings_data: DesenhoAnalise[]
  selected_studies: string[]
  is_favorite: false
}

/** Corpo do POST /api/charts para um gráfico próprio. */
export function corpoGravacao(input: { nome: string; symbol: string; tf: string; desenhos: unknown[] }): CorpoGravacao {
  return {
    chart_name: input.nome.trim().slice(0, 80) || 'Análise',
    symbol: input.symbol,
    timeframe: input.tf,
    theme: 'dark',
    chart_state: { modo: MODO_PROPRIO, versao: 1 },
    drawings_data: desenhosValidos(input.desenhos),
    selected_studies: [],
    is_favorite: false,
  }
}

/** Dos gráficos guardados, só os próprios do símbolo pedido (os do tv.js não se misturam). */
export function graficosProprios(linhas: unknown[], symbol: string): Array<{ id: string; nome: string; tf: string; desenhos: DesenhoAnalise[] }> {
  const out: Array<{ id: string; nome: string; tf: string; desenhos: DesenhoAnalise[] }> = []
  for (const l of linhas as any[]) {
    if (!l || l.symbol !== symbol) continue
    if (l.chart_state?.modo !== MODO_PROPRIO) continue
    out.push({ id: String(l.id), nome: String(l.chart_name ?? 'Sem nome'), tf: String(l.timeframe ?? '60'), desenhos: desenhosValidos(l.drawings_data) })
  }
  return out
}
