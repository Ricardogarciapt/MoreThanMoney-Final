/**
 * GUARDA: a estimativa de IRS e SS não sai do lugar.
 *
 *   npx tsx lib/financas/irs-estimativa.check.ts
 */
import assert from 'node:assert/strict'
import { estimarAnual, irsProgressivo } from './irs-estimativa'

let n = 0
const caso = (nome: string, f: () => void) => {
  try {
    f()
    n++
  } catch (e) {
    console.error(`✗ ${nome}`)
    throw e
  }
}

caso('IRS zero para base zero ou negativa', () => {
  assert.equal(irsProgressivo(0), 0)
  assert.equal(irsProgressivo(-500), 0)
})

caso('primeiro escalão aplica a taxa mais baixa', () => {
  assert.equal(irsProgressivo(7703), 1020.65) // 7703 × 13,25 %
})

caso('escalões marginais somam bem na fronteira seguinte', () => {
  // 7703 × 13,25 % + (11623 − 7703) × 18 %
  assert.equal(irsProgressivo(11623), 1726.25)
})

caso('estimativa anual: zero quando não há faturação', () => {
  const e = estimarAnual(0)
  assert.equal(e.irs, 0)
  assert.equal(e.contribuicoesSS, 0)
  assert.equal(e.taxaMedia, 0)
})

caso('estimativa anual: SS = 21,4 % de 70 % da faturação', () => {
  const e = estimarAnual(10000)
  assert.equal(e.contribuicoesSS, 1498) // 10000 × 0,7 × 0,214
  assert.equal(e.rendimentoRelevante, 7500) // 10000 × 0,75
  assert.equal(e.rendimentoTributavel, 6002)
})

caso('estimativa anual: a taxa média nunca passa de 100 %', () => {
  const e = estimarAnual(200000)
  assert.ok(e.taxaMedia > 0 && e.taxaMedia < 100)
  assert.ok(e.totalEstimado < e.faturacao)
})

console.log(`✓ irs-estimativa: ${n} casos`)
