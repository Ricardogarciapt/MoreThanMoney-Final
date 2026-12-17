/**
 *   npx tsx lib/mtmcharts/__tests__/disposicoes.check.ts
 */
import assert from 'node:assert/strict'
import { CHAVE_DISPOSICAO_ATUAL, MAX_DISPOSICOES, aplicarDisposicao, apagarDisposicao, chaveDaDisposicao, fotografarDisposicao, gravarDisposicao, lerDisposicoes } from '../disposicoes'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }
const armazem = (o: Record<string, string>) => ({
  get length() { return Object.keys(o).length },
  key: (i: number) => Object.keys(o)[i] ?? null,
  getItem: (k: string) => o[k] ?? null,
  setItem: (k: string, v: string) => { o[k] = v },
  removeItem: (k: string) => { delete o[k] },
})

caso('a fotografia leva o ecrã e deixa listas, alertas e modelos', () => {
  const f = fotografarDisposicao(armazem({ mtmcharts_layout: '4', mtmcharts_indicadores: '["rsi"]', mtmfunded_tfmtmcharts: '"H1"', mtmcharts_listas: '{}', mtmcharts_alertas: '[]', mtm_desenhos_XAUUSD: '[]', mtmcharts_modelos: '{}' }))
  assert.deepEqual(Object.keys(f).sort(), ['mtmcharts_indicadores', 'mtmcharts_layout', 'mtmfunded_tfmtmcharts'])
  assert.equal(chaveDaDisposicao('mtmcharts_disposicoes'), false)
})
caso('gravar substitui pelo nome e limita', () => {
  let l = gravarDisposicao([], { nome: 'Ouro', em: '', simbolo: 'XAUUSD', dados: {} })
  l = gravarDisposicao(l, { nome: 'ouro', em: '', simbolo: 'EURUSD', dados: {} })
  assert.equal(l.length, 1); assert.equal(l[0].simbolo, 'EURUSD')
  for (let i = 0; i < 30; i++) l = gravarDisposicao(l, { nome: `d${i}`, em: '', simbolo: 'X', dados: {} })
  assert.equal(l.length, MAX_DISPOSICOES)
  assert.equal(apagarDisposicao(l, 'd29').length, MAX_DISPOSICOES - 1)
})
caso('aplicar põe as chaves dela e tira as que ela não tem', () => {
  const o: Record<string, string> = { mtmcharts_pine: '{"x":1}', mtmcharts_layout: '1', mtmcharts_listas: 'L' }
  aplicarDisposicao(armazem(o), { nome: 'A', em: '', simbolo: 'X', dados: { mtmcharts_layout: '4', mtmcharts_listas: 'NÃO' } })
  assert.equal(o.mtmcharts_layout, '4'); assert.equal(o.mtmcharts_pine, undefined); assert.equal(o.mtmcharts_listas, 'L'); assert.equal(o[CHAVE_DISPOSICAO_ATUAL], 'A')
})
caso('lixo dá lista vazia', () => {
  assert.deepEqual(lerDisposicoes('nada'), [])
  assert.deepEqual(lerDisposicoes(JSON.stringify([{ nome: 1 }])), [])
})
console.log(`\n${n} casos ok`)
