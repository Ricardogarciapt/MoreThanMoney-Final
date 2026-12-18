/**
 * Separadores do MTM Charts que se podem abrir de fora pelo URL (/mtmcharts?painel=dca).
 * É assim que os links das páginas antigas (/portfolios, plano e calculadora do scanner) caem no sítio certo.
 * Módulo simples (sem "use client") para a página de servidor o poder ler.
 */
export const PAINEIS_POR_URL = ["terminal", "calculadora", "plano", "dca", "alertas", "mtmalerts", "lista"] as const
export type PainelPorUrl = (typeof PAINEIS_POR_URL)[number]

export function painelDoUrl(v: string | null | undefined): PainelPorUrl | undefined {
  const p = (v ?? "").toLowerCase()
  return (PAINEIS_POR_URL as readonly string[]).includes(p) ? (p as PainelPorUrl) : undefined
}
