import assert from 'node:assert/strict'
import { eCripto, fechoDeSessao, fimDeSemanaMercado } from '../janelas-sessao'

/** Fim de semana (Premium II) e fechos de sessão (Trendshot), 19/12. Correr: npx tsx lib/sinais/__tests__/janelas-sessao.check.ts */
// Inverno (NY = UTC−5). Sábado 19/12 todo fechado; os 14 sinais de hoje (00:15–13:45 UTC) caem aqui.
assert.equal(fimDeSemanaMercado(new Date('2026-12-19T00:15:00Z')), true)
assert.equal(fimDeSemanaMercado(new Date('2026-12-19T13:45:00Z')), true)
// Sexta 18/12: 21:59 UTC (16:59 NY) aberto, 22:00 UTC (17:00 NY) fechado
assert.equal(fimDeSemanaMercado(new Date('2026-12-18T21:59:00Z')), false)
assert.equal(fimDeSemanaMercado(new Date('2026-12-18T22:00:00Z')), true)
// Domingo 20/12: 22:59 UTC fechado, 23:00 UTC (18:00 NY) reabre
assert.equal(fimDeSemanaMercado(new Date('2026-12-20T22:59:00Z')), true)
assert.equal(fimDeSemanaMercado(new Date('2026-12-20T23:00:00Z')), false)
assert.equal(fimDeSemanaMercado(new Date('2026-12-16T12:00:00Z')), false)
// Verão (NY = UTC−4): sexta 3/7 21:00 UTC = 17:00 NY fechado
assert.equal(fimDeSemanaMercado(new Date('2027-07-02T21:00:00Z')), true)

// Fechos (dias úteis): NY 15:45–18:15 = 20:45–23:15 UTC no inverno
assert.ok(fechoDeSessao(new Date('2026-12-16T21:00:00Z')))
assert.ok(fechoDeSessao(new Date('2026-12-17T23:05:00Z')))
assert.equal(fechoDeSessao(new Date('2026-12-17T23:20:00Z')), null)
// Domingo 20/12 23:05 UTC = 18:05 NY (reabertura) também bloqueia
assert.ok(fechoDeSessao(new Date('2026-12-20T23:05:00Z')))
assert.equal(fechoDeSessao(new Date('2026-12-17T14:35:00Z')), null)
// Londres 16:00–16:45 (inverno = UTC)
assert.ok(fechoDeSessao(new Date('2026-12-16T16:10:00Z')))
assert.equal(fechoDeSessao(new Date('2026-12-16T16:50:00Z')), null)
// [] desliga; lista própria substitui
assert.equal(fechoDeSessao(new Date('2026-12-16T21:00:00Z'), []), null)
assert.ok(fechoDeSessao(new Date('2026-12-16T10:00:00Z'), [{ tz: 'UTC', de: '09:50', ate: '10:10', nome: 'x' }]))
// Cripto
assert.equal(eCripto('BTCUSDT'), true)
assert.equal(eCripto('US30'), false)
console.log('janelas-sessao: ok')
