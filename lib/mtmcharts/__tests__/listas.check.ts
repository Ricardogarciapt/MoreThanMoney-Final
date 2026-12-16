/**
 *   npx tsx lib/mtmcharts/__tests__/listas.check.ts
 */
import assert from 'node:assert/strict'
import {
  CHAVE_LISTAS, apagarLista, criarLista, duplicarLista, escolherLista, exportar, importar, juntar, juntarSecao, lerListas,
  limparSimbolo, listaAtiva, marcar, mover, ordenar, renomearLista, simbolosDe, tirar, vizinho,
} from '../listas'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }
const mem = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null })

caso('migra a lista antiga e aguenta lixo', () => {
  const l = lerListas(mem({ mtmcharts_lista: JSON.stringify(['xauusd', 'EURUSD', '!!']) }))
  assert.deepEqual(listaAtiva(l).itens, ['XAUUSD', 'EURUSD'])
  assert.equal(listaAtiva(l).nome, 'Principal')
  assert.ok(simbolosDe(listaAtiva(lerListas(mem({ [CHAVE_LISTAS]: '{lixo' })))).includes('XAUUSD'))
  const g = lerListas(mem({ [CHAVE_LISTAS]: JSON.stringify({ ativa: 'x', listas: [{ id: 'a', nome: 'A', itens: ['US30', 3] }], marcas: { US30: '#F23645' } }) }))
  assert.equal(g.ativa, 'a'); assert.deepEqual(listaAtiva(g).itens, ['US30']); assert.equal(g.marcas.US30, '#F23645')
})

caso('várias listas: criar, renomear, duplicar, escolher, apagar', () => {
  let l = lerListas(null)
  const principal = l.ativa
  l = criarLista(l, ' Swing ')
  assert.equal(listaAtiva(l).nome, 'Swing'); assert.equal(l.listas.length, 2)
  l = renomearLista(l, 'Swing H4')
  l = juntar(l, ['oanda:gbpjpy', 'GBPJPY', 'XAUUSD'])
  assert.deepEqual(listaAtiva(l).itens, ['GBPJPY', 'XAUUSD'])
  l = duplicarLista(l)
  assert.equal(listaAtiva(l).nome, 'Swing H4 (cópia)'); assert.deepEqual(listaAtiva(l).itens, ['GBPJPY', 'XAUUSD'])
  l = escolherLista(l, principal); assert.equal(listaAtiva(l).nome, 'Principal')
  l = apagarLista(l); assert.equal(l.listas.length, 2); assert.notEqual(l.ativa, principal)
  l = apagarLista(apagarLista(l)); assert.equal(l.listas.length, 1); assert.deepEqual(listaAtiva(l).itens, [], 'a última fica vazia, não desaparece')
})

caso('secções, mover, ordenar, tirar e marcas', () => {
  let l = lerListas(null)
  l = criarLista(l, 'T', ['### B', 'ZZZ', 'AAA', '### A', 'MMM', 'BBB'])
  l = ordenar(l, (a, b) => a.localeCompare(b))
  assert.deepEqual(listaAtiva(l).itens, ['### B', 'AAA', 'ZZZ', '### A', 'BBB', 'MMM'], 'ordena dentro de cada secção')
  l = mover(l, 'MMM', 'cima'); assert.equal(listaAtiva(l).itens[4], 'MMM')
  l = mover(l, 'AAA', 0); assert.equal(listaAtiva(l).itens[0], 'AAA')
  l = juntar(l, ['NEW'], '### A'); assert.equal(listaAtiva(l).itens[listaAtiva(l).itens.indexOf('### A') + 1], 'NEW')
  l = juntarSecao(l, 'Cripto'); assert.equal(listaAtiva(l).itens.at(-1), '### Cripto')
  l = tirar(l, 'ZZZ'); assert.ok(!listaAtiva(l).itens.includes('ZZZ'))
  l = marcar(l, 'AAA', '#2962FF'); assert.equal(l.marcas.AAA, '#2962FF')
  l = marcar(l, 'AAA', null); assert.equal(l.marcas.AAA, undefined)
})

caso('importar/exportar como o TradingView e setas do teclado', () => {
  assert.deepEqual(importar('OANDA:XAUUSD,###Forex, EURUSD\nGBPUSD  gbpusd'), ['XAUUSD', '### Forex', 'EURUSD', 'GBPUSD'])
  const l = criarLista(lerListas(null), 'X', ['### F', 'EURUSD', 'GBPUSD'])
  assert.equal(exportar(listaAtiva(l)), '### F,EURUSD,GBPUSD')
  assert.equal(vizinho(listaAtiva(l), 'EURUSD', 1), 'GBPUSD')
  assert.equal(vizinho(listaAtiva(l), 'GBPUSD', 1), 'EURUSD', 'dá a volta')
  assert.equal(vizinho(listaAtiva(l), 'XAUUSD', -1), 'EURUSD')
  assert.equal(limparSimbolo(' fx:eur/usd '), 'EURUSD'); assert.equal(limparSimbolo('!'), null)
})

console.log(`\n${n} casos ok`)
