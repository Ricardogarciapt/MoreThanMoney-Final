import assert from 'node:assert/strict'
import { chaveSincronizada, limparEstado, fotografar, aplicar } from '../estado'

assert.equal(chaveSincronizada('mtm_desenhos:XAUUSD'), true)
assert.equal(chaveSincronizada('mtmcharts_layout'), true)
assert.equal(chaveSincronizada('mtmfunded_estudos'), true)
assert.deepEqual(limparEstado({ mtmfunded_estudos: '["Sensei"]' }), { mtmfunded_estudos: '["Sensei"]' })
assert.equal(chaveSincronizada('sb-access-token'), false)
assert.deepEqual(limparEstado({ 'mtm_desenhos:X': '[]', 'sb-auth': 'segredo', mtmcharts_tema: 1 }), { 'mtm_desenhos:X': '[]' })
assert.equal(limparEstado([]), null)
const m = new Map<string, string>([['mtmcharts_tema', 'claro'], ['token', 'x']])
const armazem = { get length() { return m.size }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } }
assert.deepEqual(fotografar(armazem), { mtmcharts_tema: 'claro' })
aplicar(armazem, { 'mtm_desenhos:EURUSD': '[1]', token: 'y' })
assert.equal(m.get('mtm_desenhos:EURUSD'), '[1]'); assert.equal(m.get('token'), 'x')
console.log('estado ok')
