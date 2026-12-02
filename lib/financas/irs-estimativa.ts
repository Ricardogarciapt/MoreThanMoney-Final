/**
 * ESTIMATIVA DE IRS E SEGURANÇA SOCIAL — só indicativa. Nunca é um valor a pagar.
 *
 * Pressupostos (ENI, sem IVA, regime simplificado de categoria B, prestação de serviços):
 *  · rendimento tributável = faturação × coeficiente (0,75, art. 31.º do CIRS) − contribuições para a SS;
 *  · contribuições para a SS de trabalhador independente = 21,4 % × 70 % da faturação;
 *  · IRS calculado por escalões marginais sobre o rendimento tributável.
 *
 * Os parâmetros (coeficiente, taxa da SS e escalões do IRS) estão marcados `confirmar: true`:
 * os escalões são uma referência e têm de ser atualizados com a tabela do ano em curso e validados
 * pelo contabilista antes de qualquer decisão. Não submete nada, não calcula retenções nem
 * deduções pessoais (dependentes, saúde, educação, despesas gerais): fica por fazer de propósito.
 *
 *   npx tsx lib/financas/irs-estimativa.check.ts
 */

export const COEFICIENTE_SERVICOS = 0.75 // art. 31.º CIRS — prestação de serviços (confirmar)
export const TAXA_SS_INDEPENDENTE = 0.214 // 21,4 % (confirmar)
export const BASE_SS_INDEPENDENTE = 0.7 // 70 % do rendimento relevante (confirmar)

/** Escalões marginais de referência (limite superior de cada escalão, taxa). Confirmar com a tabela do ano. */
export const ESCALOES_IRS: { ate: number; taxa: number }[] = [
  { ate: 7703, taxa: 0.1325 },
  { ate: 11623, taxa: 0.18 },
  { ate: 16472, taxa: 0.23 },
  { ate: 21321, taxa: 0.26 },
  { ate: 27146, taxa: 0.3275 },
  { ate: 39791, taxa: 0.37 },
  { ate: 51997, taxa: 0.435 },
  { ate: 81199, taxa: 0.45 },
  { ate: Number.POSITIVE_INFINITY, taxa: 0.48 },
]

/** IRS pelos escalões marginais sobre `base` (≥ 0). */
export function irsProgressivo(base: number, escaloes: typeof ESCALOES_IRS = ESCALOES_IRS): number {
  let imposto = 0
  let inicio = 0
  const b = Math.max(0, base)
  for (const e of escaloes) {
    if (b <= inicio) break
    const parte = Math.min(b, e.ate) - inicio
    imposto += parte * e.taxa
    inicio = e.ate
  }
  return Math.round(imposto * 100) / 100
}

export type Estimativa = {
  faturacao: number
  coeficiente: number
  rendimentoRelevante: number
  contribuicoesSS: number
  rendimentoTributavel: number
  irs: number
  totalEstimado: number
  taxaMedia: number
  parametrosPorConfirmar: string[]
}

/** Estimativa anual a partir de uma faturação (em EUR). Só para planear; nunca para pagar. */
export function estimarAnual(faturacao: number): Estimativa {
  const f = Math.max(0, faturacao)
  const rendimentoRelevante = f * COEFICIENTE_SERVICOS
  const contribuicoesSS = f * BASE_SS_INDEPENDENTE * TAXA_SS_INDEPENDENTE
  const rendimentoTributavel = Math.max(0, rendimentoRelevante - contribuicoesSS)
  const irs = irsProgressivo(rendimentoTributavel)
  const totalEstimado = irs + contribuicoesSS
  const arred = (v: number) => Math.round(v * 100) / 100
  return {
    faturacao: arred(f),
    coeficiente: COEFICIENTE_SERVICOS,
    rendimentoRelevante: arred(rendimentoRelevante),
    contribuicoesSS: arred(contribuicoesSS),
    rendimentoTributavel: arred(rendimentoTributavel),
    irs,
    totalEstimado: arred(totalEstimado),
    taxaMedia: f > 0 ? Math.round((totalEstimado / f) * 10000) / 100 : 0,
    parametrosPorConfirmar: ['coeficiente 0,75', 'taxa SS 21,4 % sobre 70 %', 'escalões do IRS'],
  }
}
