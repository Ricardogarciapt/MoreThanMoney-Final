/**
 * Tipos de gráfico do WebTrader (velas, barras, linha, área).
 *
 *   npx tsx components/funded/__tests__/tipos-grafico.check.ts
 */
import assert from 'node:assert/strict'
import { TIPOS_GRAFICO, pontoDoTipo, pontosDoTipo } from '../grafico-tipos'

const v = { time: 100, open: 1, high: 3, low: 0.5, close: 2 }
assert.deepEqual(TIPOS_GRAFICO.map(([k]) => k), ['velas', 'ocas', 'heikin', 'barras', 'linha', 'passos', 'area', 'base', 'maxmin'])
// Heikin Ashi: fecho = média OHLC; abertura = média da abertura e fecho HA anteriores.
const ha = pontosDoTipo('heikin', [{ time: 1, open: 10, high: 14, low: 8, close: 12 }, { time: 2, open: 12, high: 16, low: 11, close: 15 }]) as Array<{ open: number; close: number }>
assert.equal(ha[0].close, 11); assert.equal(ha[0].open, 11); assert.equal(ha[1].close, 13.5); assert.equal(ha[1].open, 11)
assert.deepEqual(pontoDoTipo('barras', v), v)
assert.deepEqual(pontoDoTipo('linha', v), { time: 100, value: 2 })
assert.deepEqual(pontoDoTipo('area', v), { time: 100, value: 2 })
console.log('  ok  barras levam OHLC; linha e área o fecho\n\n1 caso ok')
