/**
 * THINKERBELL — portões de validação. Puros: recebem R por trade e devolvem passa/chumba com motivo.
 * Não escrevem em BD nem mexem em régua, rotas ou contas. O resultado vai para o relatório.
 */
import { sharpeDeflacionado, tStat, momentos } from './estatistica'

export interface PortaoResultado {
  portao: string
  passa: boolean
  valor: number | string
  motivo: string
}

export interface ConfigPortoes {
  minTrades: number     // artigo: amostra grande; 100 aqui, a régua atual usa 20
  tMinimo: number       // 3,0
  dsrMinimo: number     // 0,95
  fracaoTreino: number  // 0,7: escolhe-se no treino, valida-se no resto
  minValidacao: number  // trades mínimos na validação
}

export const CONFIG_PADRAO: ConfigPortoes = { minTrades: 100, tMinimo: 3, dsrMinimo: 0.95, fracaoTreino: 0.7, minValidacao: 20 }

/** Corte cronológico. Nunca embaralha. */
export function separarTreinoValidacao<T>(xs: T[], fracaoTreino: number): { treino: T[]; validacao: T[] } {
  const k = Math.floor(xs.length * fracaoTreino)
  return { treino: xs.slice(0, k), validacao: xs.slice(k) }
}

/** Custos a dobrar: desconta a parte de custo que já está modelada (custoExtraR em R por trade). */
export function custosDobrados(rs: number[], custoExtraR: number): number[] {
  return rs.map((r) => r - custoExtraR)
}

/** Look-ahead: a entrada tem de ser numa barra POSTERIOR ao sinal. */
export function semLookAhead(pares: Array<{ barraSinal: number; barraEntrada: number }>): PortaoResultado {
  const maus = pares.filter((p) => p.barraEntrada <= p.barraSinal).length
  return {
    portao: 'sem look-ahead',
    passa: maus === 0,
    valor: maus,
    motivo: maus === 0 ? 'Todas as entradas são em barra posterior ao sinal.' : `${maus} entradas na própria barra do sinal.`,
  }
}

/**
 * Portões do artigo sobre R por trade. `N` = TODAS as hipóteses testadas (vem de estudo_hipoteses).
 * `custoExtraR` = custo que já está no R (ex.: 0,1 R). Ao dobrar, desconta-se outra vez.
 */
export function avaliarPortoes(
  rs: number[],
  opcoes: { N: number; varSharpes: number; custoExtraR: number; cfg?: ConfigPortoes; lookAhead?: PortaoResultado },
): { passa: boolean; resultados: PortaoResultado[] } {
  const cfg = opcoes.cfg ?? CONFIG_PADRAO
  const { treino, validacao } = separarTreinoValidacao(rs, cfg.fracaoTreino)
  const resultados: PortaoResultado[] = []

  if (opcoes.lookAhead) resultados.push(opcoes.lookAhead)

  resultados.push({
    portao: 'amostra mínima',
    passa: rs.length >= cfg.minTrades,
    valor: rs.length,
    motivo: `${rs.length} trades (mínimo ${cfg.minTrades}).`,
  })

  const soma = rs.reduce((s, x) => s + x, 0)
  resultados.push({ portao: 'lucrativo', passa: soma > 0, valor: round(soma), motivo: `Soma de R ${soma.toFixed(2)}.` })

  const mediaDobrada = momentos(custosDobrados(rs, opcoes.custoExtraR)).media
  resultados.push({
    portao: 'custos a dobrar',
    passa: mediaDobrada > 0,
    valor: round(mediaDobrada, 3),
    motivo: `R médio com custo extra de ${opcoes.custoExtraR} R descontado outra vez: ${mediaDobrada.toFixed(3)}.`,
  })

  const mv = momentos(validacao).media
  resultados.push({
    portao: 'dados não vistos lucrativos',
    passa: validacao.length >= cfg.minValidacao && mv > 0,
    valor: round(mv, 3),
    motivo: `Validação (últimos ${validacao.length} trades): R médio ${mv.toFixed(3)}.`,
  })

  const mt = momentos(treino).media
  resultados.push({
    portao: 'walk-forward',
    passa: mt > 0 && mv > 0,
    valor: `${mt.toFixed(3)} / ${mv.toFixed(3)}`,
    motivo: 'Treino e validação ambos positivos.',
  })

  const t = tStat(rs)
  resultados.push({ portao: 't > 3', passa: t > cfg.tMinimo, valor: round(t, 2), motivo: `t = ${t.toFixed(2)}.` })

  const d = sharpeDeflacionado(rs, opcoes.N, opcoes.varSharpes)
  resultados.push({
    portao: 'Sharpe deflacionado ≥ 0,95',
    passa: d.dsr >= cfg.dsrMinimo,
    valor: round(d.dsr, 3),
    motivo: `DSR ${d.dsr.toFixed(3)} com N=${opcoes.N} (Sharpe de troco ${d.sr0.toFixed(3)}).`,
  })

  return { passa: resultados.every((r) => r.passa), resultados }
}

const round = (x: number, casas = 2) => Math.round(x * 10 ** casas) / 10 ** casas
