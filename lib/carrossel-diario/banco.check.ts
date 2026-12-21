/**
 * Guarda do carrossel diário: `npx tsx lib/carrossel-diario/banco.check.ts`.
 * Prova, sem rede, que todo o banco cumpre as regras do dono (nomes proibidos, promessas, taxas
 * de acerto, brasileirismos), que cabe no desenho, que os ids não se repetem, que as palavras-chave
 * da MTM são de automações que existem, e que a IA mal comportada é recusada.
 */
import assert from 'node:assert/strict'
import { verificarObjecto } from '@/lib/conteudo-magnetico/regras'
import { BANCO } from './banco'
import { TEMAS } from './temas'
import { normalizar } from './gerar'
import { autorizadoNaPessoal, isAutoPublishBlocked, IG_PERSONAL_ID } from '@/lib/instagram/publish'

// Palavras das automações de comentário activas a 06/11/2026 (mtm_automacoes, canal instagram_comentario).
const PALAVRAS_ACTIVAS = new Set(
  'ESTRATEGIA,ESTRATÉGIA,GUIA,CRIAR,MUNDO,DISCIPLINA,PREMIUM,APP,TRIAL,QUERO,COMEÇAR,BORA,CRIPTO,DCA,SINAIS,COPY,GRUPO,FACELESS'.split(','),
)

const ids = new Set<string>()
for (const perfil of ['ricardo', 'mtm', 'circlehub'] as const) {
  for (const c of BANCO[perfil]) {
    assert.equal(c.perfil, perfil, `${c.id}: perfil errado`)
    assert.ok(!ids.has(c.id), `${c.id}: id repetido`)
    ids.add(c.id)
    assert.deepEqual(verificarObjecto(c), [], `${c.id}: falha as regras`)
    assert.ok(c.laminas.length >= 6 && c.laminas.length <= 10, `${c.id}: ${c.laminas.length} lâminas`)
    c.laminas.forEach((l, i) => {
      assert.ok(l.linha.length <= 44, `${c.id}#${i}: linha longa (${l.linha.length})`)
      assert.ok(l.titulo.length <= 34, `${c.id}#${i}: título longo (${l.titulo.length})`)
      assert.ok((l.corpo || '').length <= 230, `${c.id}#${i}: corpo longo`)
      if (i > 0) assert.ok(l.corpo, `${c.id}#${i}: lâmina sem corpo`)
    })
    assert.ok(c.legenda.includes('Conteúdo educativo'), `${c.id}: legenda sem aviso`)
    assert.ok(c.legenda.length <= 2200, `${c.id}: legenda acima do limite do Instagram`)
    if (perfil === 'mtm') assert.ok(c.palavraChave && PALAVRAS_ACTIVAS.has(c.palavraChave), `${c.id}: palavra-chave sem automação`)
    else assert.equal(c.palavraChave, undefined, `${c.id}: a conta pessoal não tem funil de comentários`)
  }
}
for (const t of TEMAS.mtm) assert.ok(t.palavraChave && PALAVRAS_ACTIVAS.has(t.palavraChave) && t.oQue, `tema ${t.slug}: palavra-chave sem automação`)
assert.equal(new Set(TEMAS.ricardo.map((t) => t.slug)).size, TEMAS.ricardo.length)
assert.equal(new Set(TEMAS.mtm.map((t) => t.slug)).size, TEMAS.mtm.length)

// A IA: formato curto é recusado; formato certo passa com CTA e aviso postos por nós.
const tema = TEMAS.mtm[0]
assert.ok(normalizar({ laminas: [{ linha: 'a', titulo: 'b' }] }, 'mtm', tema, 'x').motivo)
const ok = normalizar(
  {
    gancho: 'Gancho de teste.',
    resumo: ['um', 'dois', 'três'],
    laminas: Array.from({ length: 7 }, (_, i) => ({ linha: `Linha ${i}`, titulo: `Título ${i}`, corpo: `Texto ${i}.` })),
  },
  'mtm',
  tema,
  'ia-teste',
)
assert.ok(ok.carrossel)
assert.equal(ok.carrossel!.laminas[0].corpo, '')
assert.ok(ok.carrossel!.legenda.includes(`«${tema.palavraChave}»`))
assert.ok(ok.carrossel!.legenda.includes('Conteúdo educativo'))

// Circle Hub: inglês, aviso EN + linha PT do Ricardo, nunca a casa-mãe; a IA que a mencione é recusada.
for (const c of BANCO.circlehub) {
  assert.ok(c.legenda.includes('Not financial advice'), `${c.id}: sem aviso EN`)
  assert.ok(!/more\s*than\s*money|morethanmoney|\bmtm\b/i.test(JSON.stringify(c)), `${c.id}: menciona a MTM`)
}
assert.equal(new Set(TEMAS.circlehub.map((t) => t.slug)).size, TEMAS.circlehub.length)
const ch = (texto: string) =>
  normalizar(
    { gancho: 'Hook.', resumo: ['one', 'two', 'three'], laminas: Array.from({ length: 7 }, (_, i) => ({ linha: `Line ${i}`, titulo: `Title ${i}`, corpo: i === 3 ? texto : `Text ${i}.` })) },
    'circlehub',
    TEMAS.circlehub[0],
    'ia-ch-teste',
  )
assert.ok(ch('Plain text.').carrossel?.legenda.includes('Follow @circlehub.online'))
assert.ok(ch('Learn it at More Than Money.').motivo)
assert.ok(ch('The MTM way.').motivo)

// A conta pessoal: só o carrossel diário do Ricardo passa; tudo o resto continua bloqueado.
assert.ok(isAutoPublishBlocked(IG_PERSONAL_ID))
assert.ok(autorizadoNaPessoal({ created_by: 'carrossel-diario:ricardo', media_type: 'CAROUSEL' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'carrossel-diario:ricardo', media_type: 'IMAGE' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'agente:AG-SOCIAL', media_type: 'CAROUSEL' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'content-repost', media_type: 'CAROUSEL' }))
assert.ok(autorizadoNaPessoal({ created_by: 'reels-ricardo:ricardo', media_type: 'REELS' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'reels-ricardo:ricardo', media_type: 'CAROUSEL' }))
assert.ok(autorizadoNaPessoal({ created_by: 'reels-funil:ricardo', media_type: 'REELS' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'reels-funil:ricardo', media_type: 'STORIES' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'thread:reels-funil-3-12', media_type: 'REELS' }))
assert.ok(!autorizadoNaPessoal({ created_by: 'agente:AG-SOCIAL', media_type: 'REELS' }))
// Evento MoreThanMoney Experience (Ricardo, 18/12): passa até ao dia do evento e só nos formatos dele.
const antesDoEvento = new Date('2026-12-22T10:00:00Z')
for (const media_type of ['REELS', 'STORIES', 'CAROUSEL']) {
  assert.ok(autorizadoNaPessoal({ created_by: 'evento-experience:conteudo', media_type }, antesDoEvento))
  assert.ok(autorizadoNaPessoal({ created_by: 'evento-experience:pecas', media_type }, antesDoEvento))
}
assert.ok(!autorizadoNaPessoal({ created_by: 'evento-experience:conteudo', media_type: 'IMAGE' }, antesDoEvento))
assert.ok(!autorizadoNaPessoal({ created_by: 'evento-experience:outro', media_type: 'REELS' }, antesDoEvento))
assert.ok(!autorizadoNaPessoal({ created_by: 'evento-experience:conteudo', media_type: 'REELS' }, new Date('2027-03-01T10:00:00Z')))

console.log(`carrossel-diario: OK (${BANCO.ricardo.length} Ricardo + ${BANCO.mtm.length} MTM + ${BANCO.circlehub.length} Circle Hub no banco, ${TEMAS.ricardo.length + TEMAS.mtm.length + TEMAS.circlehub.length} temas)`)
