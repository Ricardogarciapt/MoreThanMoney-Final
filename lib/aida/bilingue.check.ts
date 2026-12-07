/**
 * Posts da AIDA em PT e EN. Corre com:
 *   npx tsx lib/aida/bilingue.check.ts
 */
import assert from 'node:assert'
import { bilingue, ROTULO_EN, soBloco } from './bilingue'
import { textoBomDia, textoBomDiaEN, textoBomDiaBilingue, MARCA_BOM_DIA } from './bom-dia'
import { textoAvisoAula, textoAvisoAulaPT } from './aulas'
import { IDIOMA_CHAT_APP } from './idioma'

// Regra 7/12: na app a AIDA escreve sempre em português (a app traduz).
assert.strictEqual(IDIOMA_CHAT_APP, 'pt')
assert.ok(!/in 15 minutes|English/.test(textoAvisoAulaPT('Início Rápido', 'Ricardo')), 'o aviso da app só tem PT')

// 7 de Dezembro de 2026, 07h de Lisboa (06:00 UTC, UTC+0 em dezembro? Lisboa é UTC+0 no inverno).
const agora = new Date('2026-12-07T07:00:00Z')

const pt = textoBomDia(agora, null)
const en = textoBomDiaEN(agora, null)
const post = textoBomDiaBilingue(agora, null)

// A marca PT continua na primeira linha (é o que o dedupe procura).
assert.ok(post.startsWith(MARCA_BOM_DIA), 'a marca tem de abrir o post')
assert.strictEqual(post, bilingue(pt, en))

// Os dois blocos existem e separam-se pela etiqueta.
assert.strictEqual(soBloco(post, 'pt'), pt)
assert.strictEqual(soBloco(post, 'en'), en)

// O bloco EN não tem palavras PT da casa, e o PT não tem as EN.
assert.ok(!/Bom dia|Foco do dia|Sou a AIDA/.test(en), 'o bloco EN não pode ter texto PT')
assert.ok(/Focus of the day|I am AIDA|Educational content/.test(en), 'o bloco EN tem de ter a voz EN')
assert.ok(!/Focus of the day|Educational content/.test(pt), 'o bloco PT não pode ter texto EN')

// Ocasião: Black Friday (27 de Novembro) sai nos dois idiomas.
const bf = new Date('2026-11-27T07:00:00Z')
assert.ok(textoBomDiaEN(bf, null).includes('Black Friday'))
assert.ok(textoBomDia(bf, null).includes('Black Friday'))

// Aviso de aula: os dois idiomas no mesmo post.
const aviso = textoAvisoAula('Início Rápido', 'Ricardo')
assert.ok(aviso.includes('daqui a 15 minutos') && aviso.includes('in 15 minutes'))
assert.ok(aviso.includes(ROTULO_EN.trim()))

console.log('bilingue.check: OK')
