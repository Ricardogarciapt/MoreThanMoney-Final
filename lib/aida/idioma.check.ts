/**
 * Deteção de idioma da AIDA. Corre com:
 *   npx tsx lib/aida/idioma.check.ts
 */
import assert from 'node:assert'
import { idiomaDaConversa, idiomaDaMensagem } from './idioma'

const casos: Array<[string, string]> = [
  ['Olá AIDA, como estás? Podes ajudar-me com uma dúvida?', 'pt'],
  ['Não consigo entrar na app, tenho um problema', 'pt'],
  ['Hi AIDA, how are you? Can you help me with the app?', 'en'],
  ['What is the best way to start with the Fast Start course?', 'en'],
  ['Bonjour, je suis nouveau ici. Comment je peux commencer ?', 'fr'],
  ['Hallo, ich bin neu hier. Wie kann ich anfangen?', 'de'],
  ['Hola, soy nuevo aquí. ¿Cómo puedo empezar con el curso?', 'es'],
  ['thanks!', 'en'],
  ['ok', 'pt'],
  ['', 'pt'],
  ['@aida', 'pt'],
  ['Sim, percebi o teu ponto', 'pt'],
]

for (const [texto, esperado] of casos) {
  assert.strictEqual(idiomaDaMensagem(texto), esperado, `«${texto}» devia ser ${esperado}`)
}

// Conversa: conta a mensagem mais recente de um membro, ignorando as da AIDA.
const marca = '🤖 AIDA · '
assert.strictEqual(
  idiomaDaConversa([{ content: `${marca}Bom dia!` }, { content: 'Hello everyone, how is the course?' }, { content: 'oi' }], marca),
  'en',
)
assert.strictEqual(idiomaDaConversa([{ content: `${marca}Hi there` }, { content: null }], marca), 'pt')

console.log(`idioma.check: ${casos.length + 2} casos OK`)
