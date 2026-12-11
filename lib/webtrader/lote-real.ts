/**
 * AÇÕES EM LOTE NAS CONTAS REAIS (MT5/MT4 e TradeLocker) — 11/12, decisão do Ricardo: as contas reais
 * ganham o que as contas MTM Funded já tinham (fechar todas / ganhadoras / perdedoras / do símbolo,
 * inverter, cancelar todas as pendentes).
 *
 * Puro (sem rede): escolhe as posições e resume o resultado. Testado em __tests__/lote-real.check.ts.
 */
import type { DirecaoWT, PosicaoWT } from './corretoras/tipos'

export type FiltroLoteReal = 'todas' | 'ganhadoras' | 'perdedoras' | 'simbolo'
export const FILTROS_LOTE_REAL: FiltroLoteReal[] = ['todas', 'ganhadoras', 'perdedoras', 'simbolo']

/** Que posições um «Fechar…» apanha. Ganhadora/perdedora pelo lucro que a corretora deu (sem lucro, fica de fora). */
export function posicoesDoLote(posicoes: PosicaoWT[], filtro: FiltroLoteReal, symbol?: string | null): PosicaoWT[] {
  switch (filtro) {
    case 'todas': return posicoes
    case 'ganhadoras': return posicoes.filter((p) => p.lucro != null && p.lucro > 0)
    case 'perdedoras': return posicoes.filter((p) => p.lucro != null && p.lucro < 0)
    case 'simbolo': return symbol ? posicoes.filter((p) => p.symbol === symbol || p.simboloCorretora === symbol) : []
  }
}

export const ladoOposto = (d: DirecaoWT): DirecaoWT => (d === 'buy' ? 'sell' : 'buy')

/** Uma frase para o ecrã: quantas saíram e, se alguma falhou, porquê (a primeira razão). */
export function resumoLote(acao: 'fechadas' | 'canceladas', ok: number, falhas: string[]): { ok: boolean; mensagem: string } {
  if (!ok && !falhas.length) return { ok: true, mensagem: 'Nada a fazer.' }
  if (!falhas.length) return { ok: true, mensagem: `${ok} ${acao}.` }
  return { ok: false, mensagem: `${ok} ${acao}, ${falhas.length} falharam: ${falhas[0]}` }
}
