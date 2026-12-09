/**
 * Guarda da presença da AIDA na app (09/12/2026).
 *   npx tsx lib/aida/interacao.check.ts
 */
import assert from 'node:assert'
import { aidaSeguidas, momentoDoDia, podeIntervir, MARCA_INTERACAO } from './interacao'

// Dezembro: Lisboa = UTC.
assert.strictEqual(podeIntervir(new Date('2026-12-09T08:15:00Z')), false, '8h ainda não')
for (const h of [9, 11, 12, 14, 17, 21]) assert.strictEqual(podeIntervir(new Date(`2026-12-09T${String(h).padStart(2, '0')}:15:00Z`)), true, `${h}h pode`)
assert.strictEqual(podeIntervir(new Date('2026-12-09T22:15:00Z')), false, '22h já não')

assert.match(momentoDoDia(10), /bom dia/)
assert.match(momentoDoDia(16), /NÃO digas «bom dia»/)
assert.match(momentoDoDia(21), /boa noite/)

assert.strictEqual(aidaSeguidas([{ content: `${MARCA_INTERACAO}a` }, { content: `${MARCA_INTERACAO}b` }, { content: 'membro' }]), 2)
assert.strictEqual(aidaSeguidas([{ content: 'membro' }, { content: `${MARCA_INTERACAO}b` }]), 0)
console.log('interacao: janela 9–21h, sem «bom dia» à tarde, não fala sozinha ✓')
