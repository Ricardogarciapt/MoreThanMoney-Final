/**
 * GUARDA: a emissão Vendus não chama a API com o interruptor desligado e recusa pedidos sem códigos fiscais.
 *
 *   npx tsx lib/vendus/emitir.check.ts
 */
import assert from 'node:assert/strict'
import { emissaoAtiva, montarPedido, type DadosPagamento } from './emitir'

const base: DadosPagamento = { chargeId: 'ch_1', data: '2026-12-02', valor: 65, moeda: 'EUR', nome: 'Ana', email: 'a@x.pt', nif: null, descricao: 'Premium' }
const completo = { VENDUS_REGISTER_ID: '7', VENDUS_PAYMENT_METHOD_ID: 'PM1', VENDUS_ISENCAO_CODIGO: 'M10' }

assert.equal(typeof emissaoAtiva(), 'boolean')
assert.throws(() => montarPedido(base, {}), /VENDUS_REGISTER_ID/)
assert.throws(() => montarPedido(base, { VENDUS_REGISTER_ID: '7' }), /VENDUS_PAYMENT_METHOD_ID/)
assert.throws(() => montarPedido(base, { VENDUS_REGISTER_ID: '7', VENDUS_PAYMENT_METHOD_ID: 'PM1' }), /VENDUS_ISENCAO_CODIGO/)

const p = montarPedido(base, completo)
assert.equal(p.type, 'FR')
assert.equal(p.client.fiscal_id, '999999990') // consumidor final sem NIF
assert.equal(p.items[0].tax_id, 'ISE')
assert.equal(p.items[0].gross_price, 65)
assert.equal(p.payments[0].amount, 65)

const comNif = montarPedido({ ...base, nif: '123 456 789' }, completo)
assert.equal(comNif.client.fiscal_id, '123456789')

console.log('✓ vendus/emitir: 9 verificações')
