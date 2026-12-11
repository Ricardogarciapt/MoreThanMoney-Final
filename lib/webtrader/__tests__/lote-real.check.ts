/** Correr: npx tsx lib/webtrader/__tests__/lote-real.check.ts */
import assert from 'node:assert/strict'
import { ladoOposto, posicoesDoLote, resumoLote } from '../lote-real'
import type { PosicaoWT } from '../corretoras/tipos'

const pos = (id: string, lucro: number | null, symbol = 'XAUUSD'): PosicaoWT => ({
  id, symbol, simboloCorretora: `${symbol}.s`, direcao: 'buy', volume: 0.1, precoEntrada: 1, precoAtual: 1, sl: null, tp: null, lucro, abertaEm: null,
})
const lista = [pos('1', 5), pos('2', -3), pos('3', null), pos('4', 2, 'EURUSD')]
assert.deepEqual(posicoesDoLote(lista, 'todas').map((p) => p.id), ['1', '2', '3', '4'])
assert.deepEqual(posicoesDoLote(lista, 'ganhadoras').map((p) => p.id), ['1', '4'])
assert.deepEqual(posicoesDoLote(lista, 'perdedoras').map((p) => p.id), ['2'], 'sem lucro conhecido fica de fora')
assert.deepEqual(posicoesDoLote(lista, 'simbolo', 'EURUSD').map((p) => p.id), ['4'])
assert.deepEqual(posicoesDoLote(lista, 'simbolo', 'XAUUSD.s').map((p) => p.id), ['1', '2', '3'])
assert.deepEqual(posicoesDoLote(lista, 'simbolo', null), [])
assert.equal(ladoOposto('buy'), 'sell')
assert.deepEqual(resumoLote('fechadas', 3, []), { ok: true, mensagem: '3 fechadas.' })
assert.equal(resumoLote('fechadas', 2, ['Market is closed']).ok, false)
assert.match(resumoLote('canceladas', 0, ['x']).mensagem, /0 canceladas, 1 falharam: x/)
console.log('lote-real.check: OK')
