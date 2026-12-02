/**
 * ESTUDO VIRTUAL — resumo agregado (puro). Usado pelo painel admin e pelo relatório interno.
 * Nunca se publica: os números são de simulação com público virtual.
 */
import type { ResultadoPersona, EstadoFase } from './motor'

export interface LinhaFaseResumo {
  fase: number
  entraram: number
  passaram: number
  falharam: number
  tempo_esgotado: number
  em_curso: number
  taxa_passa_pct: number
  mediana_dias_passar: number | null
  dd_medio_pct: number
}

const mediana = (xs: number[]): number | null => {
  if (!xs.length) return null
  const o = [...xs].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

export function resumirFases(
  linhas: Array<{ fase: number; estado: EstadoFase; dias: number; max_dd_pct: number }>,
): LinhaFaseResumo[] {
  const porFase = new Map<number, typeof linhas>()
  for (const l of linhas) porFase.set(l.fase, [...(porFase.get(l.fase) ?? []), l])
  return [...porFase.entries()]
    .sort(([a], [b]) => a - b)
    .map(([fase, ls]) => {
      const passaram = ls.filter((l) => l.estado === 'passou')
      return {
        fase,
        entraram: ls.length,
        passaram: passaram.length,
        falharam: ls.filter((l) => l.estado === 'falhou').length,
        tempo_esgotado: ls.filter((l) => l.estado === 'tempo_esgotado').length,
        em_curso: ls.filter((l) => l.estado === 'em_curso').length,
        taxa_passa_pct: ls.length ? Math.round((passaram.length / ls.length) * 1000) / 10 : 0,
        mediana_dias_passar: mediana(passaram.map((l) => l.dias)),
        dd_medio_pct: ls.length
          ? Math.round((ls.reduce((s, l) => s + l.max_dd_pct, 0) / ls.length) * 100) / 100
          : 0,
      }
    })
}

export function resumirEstudo(resultados: ResultadoPersona[]) {
  const linhas = resultados.flatMap((r) =>
    r.fases.map((f) => ({ fase: f.fase, estado: f.estado, dias: f.dias, max_dd_pct: f.max_dd_pct })),
  )
  return {
    personas: resultados.length,
    chegaram_funded: resultados.filter((r) => r.chegou_funded).length,
    porFase: resumirFases(linhas),
  }
}
