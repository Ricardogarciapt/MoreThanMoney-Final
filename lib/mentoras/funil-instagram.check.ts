/** npx tsx lib/mentoras/funil-instagram.check.ts */
import assert from 'node:assert/strict'
import { palavraMentora, textoDmMentora, textoPublicoMentora } from './funil-instagram'

assert.equal(palavraMentora('iris', 'Portefólio 🙏'), 'PORTEFÓLIO')
assert.equal(palavraMentora('iris', 'quero!'), 'QUERO')
assert.equal(palavraMentora('ivy', 'PORTFOLIO please'), 'PORTFOLIO')
assert.equal(palavraMentora('ivy', 'great video'), null)
assert.equal(palavraMentora('iris', 'adorei'), null)
for (const t of [textoDmMentora('iris'), textoDmMentora('ivy'), textoPublicoMentora('iris', 'ana'), textoPublicoMentora('ivy', 'bo')]) {
  assert.doesNotMatch(t, /more\s*than\s*money|morethanmoney|\bmtm\b|ricardo|https?:/i, t)
  assert.ok(t.length < 1000, `longo: ${t.length}`)
}
assert.match(textoDmMentora('iris'), /criada com IA/)
assert.match(textoDmMentora('ivy'), /AI-made/)
console.log('funil das mentoras: ok')
