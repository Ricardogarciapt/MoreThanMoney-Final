/**
 * Aula diária da AIDA no Skool. Corre com:
 *   npx tsx lib/skool/aida-aulas.check.ts
 */
import assert from 'node:assert'
import { devePublicar, jaPublicada, proximaAula, textoAviso, type ConfigAidaAulas } from './aida-aulas'
import { ROTULO_EN } from '../aida/bilingue'

const c: ConfigAidaAulas = { aulas: [{ n: 2, pt: 'b', en: 'B' }, { n: 1, pt: 'a', en: 'A', titulo_pt: 'A rede neural', titulo_en: 'The neural network' }], publicadas: [] }
assert.strictEqual(proximaAula(c)?.n, 1, 'começa pela aula 1')
assert.strictEqual(proximaAula({ ...c, publicadas: [1] })?.n, 2, 'depois a 2')
assert.strictEqual(proximaAula({ ...c, publicadas: [1, 2] }), null, 'sem mais aulas')
assert.strictEqual(devePublicar(c, '2026-12-08', 9), false, 'antes das 10h não')
assert.strictEqual(devePublicar(c, '2026-12-08', 10), true, 'às 10h sim')
assert.strictEqual(devePublicar({ ...c, ultimaData: '2026-12-08' }, '2026-12-08', 15), false, 'uma por dia')
assert.strictEqual(devePublicar({ ...c, ligado: false }, '2026-12-08', 15), false, 'interruptor')
assert.strictEqual(devePublicar({}, '2026-12-08', 15), false, 'sem configuração não faz nada')
assert.ok(jaPublicada(new Error('Skool PUT x → HTTP 400 (resposta inesperada). same state')), 'aula já pública não trava o passo')
assert.ok(!jaPublicada(new Error('HTTP 401')), 'outros erros continuam a ser erros')
const av = textoAviso(c.aulas![1])
assert.ok(av.corpo.includes(ROTULO_EN), 'PT e EN no mesmo post')
assert.ok(av.corpo.includes('mentora IA') && av.corpo.includes('AI mentor'), 'apresenta-se como mentora IA')
assert.ok(av.corpo.includes('não é consultoria financeira'), 'aviso educativo')
console.log('aida-aulas: ok')
