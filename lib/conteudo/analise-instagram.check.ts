/** Guarda: `npx tsx lib/conteudo/analise-instagram.check.ts` — a análise IG entra nos prompts sem furar regras da casa. */
import assert from 'node:assert/strict'
import { blocoAnaliseInstagram, CHECKLIST_PUBLICAR, capaCurta, ANALISE_IG } from './analise-instagram'

const geral = blocoAnaliseInstagram('geral')
const ricardo = blocoAnaliseInstagram('ricardo')

// Os números vêm do JSON (o reel viral), não à mão.
assert.ok(geral.includes(String(ANALISE_IG.top_reels[0].views)), 'views do reel viral vêm do JSON')
// SISTEMA e pilares só no perfil pessoal.
assert.ok(ricardo.includes('SISTEMA') && !geral.includes('Comenta SISTEMA'), 'SISTEMA só no @ricardogarciapt')
// O que é decisão do Ricardo não entra nos prompts.
for (const b of [geral, ricardo]) {
  assert.ok(!/pt-br|português do brasil|beacons|12:00|1–2 reels|dourado|76 ?%|4 ?000 alunos/i.test(b), 'sem decisões pendentes no prompt')
  assert.ok(!/você|celular|tela\b/i.test(b), 'PT-PT')
  assert.ok(!/skool|marceloferreira|alves\.trader|tradingacademy|airtrading|magali|timevaluers|alvarinho/i.test(b), 'sem plataforma dos cursos nem concorrentes')
}
assert.ok(ricardo.includes('PÚBLICO-ALVO: Portugal'), 'público-alvo PT')
assert.ok(ricardo.includes('CONVERSÃO para Portugal') && ricardo.includes('morethanmoney.pt/agendar'), 'reels de conversão PT com agendar')
assert.ok(!/Cascais|workshops? gratuitos?/i.test(ricardo), 'sem eventos por marcar')
assert.ok(ricardo.length < 6000, 'bloco curto')
assert.ok(CHECKLIST_PUBLICAR.length >= 9)
assert.ok(capaCurta('O ÚLTIMO FIM DE ANO APERTADO') && !capaCurta('um dois três quatro cinco seis sete'))
// Os exemplos de capa que entram no prompt cumprem as 6 palavras (o JSON tem um com 7, que fica de fora).
const exemplos = ricardo.match(/Exemplos: (.*)\./)?.[1] ?? ''
for (const t of exemplos.split('», «')) assert.ok(capaCurta(t.replace(/[«»]/g, '')), `capa até 6 palavras: ${t}`)
console.log('ok — análise IG nos prompts')
