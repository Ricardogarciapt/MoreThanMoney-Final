/**
 * Prova das regras de contacto e de visibilidade de leads (30/11/2026).
 * Corre com: node --experimental-strip-types lib/backoffice-contacto.check.ts (ou tsx).
 */
import assert from 'node:assert/strict'
import { nomeVisivel, primeiroNomeVisivel, textoParaEnvio, ehCanalDeContacto } from './backoffice-contacto'
import { filtroDeParticipacao } from './backoffice-negocios'
import { FILTRO_LEAD_DA_EQUIPA } from './backoffice-bolsa'

const A = '11111111-1111-4111-8111-111111111111'

// Nunca um número de chat como nome.
assert.equal(nomeVisivel({ nome: 'Telegram 733956595' }), 'Contacto sem nome')
assert.equal(nomeVisivel({ nome: 'Telegram 733956595', telegram_username: 'rafa_b10' }), '@rafa_b10')
assert.equal(nomeVisivel({ nome: '733956595', telefone: '+351912345678' }), '+351912345678')
assert.equal(nomeVisivel({ nome: 'Ana Silva' }), 'Ana Silva')
assert.equal(nomeVisivel({ nome: null, instagram_handle: '@ana.fx' }), '@ana.fx')
assert.equal(primeiroNomeVisivel({ nome: 'Ana Silva' }), 'Ana')
assert.equal(primeiroNomeVisivel({ nome: 'Telegram 733956595' }), '')

// Textos e canais.
assert.equal(textoParaEnvio('   '), null)
assert.equal(textoParaEnvio('  olá  '), 'olá')
assert.equal(ehCanalDeContacto('instagram'), true)
assert.equal(ehCanalDeContacto('telefone'), false)

// Lead lançado visível a toda a equipa, e só com a opção ligada.
const comOpcao = filtroDeParticipacao([A], { incluirLeadsDaEquipa: true })!
assert.ok(comOpcao.includes(FILTRO_LEAD_DA_EQUIPA))
const semOpcao = filtroDeParticipacao([A])!
assert.ok(!semOpcao.includes('estado.eq.lead'))

console.log('backoffice-contacto: ok')
