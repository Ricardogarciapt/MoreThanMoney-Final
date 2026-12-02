/** npx tsx lib/circlehub/funil-instagram.check.ts */
import assert from 'node:assert/strict'
import { intencaoCircleHub, textoDm, textoPublico, respostaDmCircleHub } from './funil-instagram'

assert.equal(intencaoCircleHub('GUIDE please')?.chave, 'guide')
assert.equal(intencaoCircleHub('signals 🔥')?.chave, 'signals')
assert.equal(intencaoCircleHub('quero o guia')?.lingua, 'pt')
assert.equal(intencaoCircleHub('SIGNALE bitte')?.lingua, 'de')
assert.equal(intencaoCircleHub('great post, member here'), null) // palavras inteiras
assert.equal(intencaoCircleHub('nice'), null)
for (const t of [
  textoDm({ chave: 'guide', palavra: 'GUIDE', lingua: 'en' }, ''),
  textoDm({ chave: 'signals', palavra: 'SINAIS', lingua: 'pt' }, ''),
  textoPublico({ chave: 'guide', palavra: 'GUIA', lingua: 'pt' }, 'ana'),
  respostaDmCircleHub('hello'),
]) {
  assert.doesNotMatch(t, /more\s*than\s*money|morethanmoney|\bmtm\b|ricardo/i, t)
  assert.match(t, /circlhub\.online|CircleHubSignals/)
}
assert.match(respostaDmCircleHub('hello'), /not financial advice/)
console.log('funil-instagram do Circle Hub: ok')
