/**
 * Análise em ficheiro (descarregar e carregar).
 *
 *   npx tsx lib/webtrader/__tests__/analise-ficheiro.check.ts
 */
import assert from 'node:assert/strict'
import { criarAnalise, lerAnalise, nomeFicheiroAnalise, MAX_BYTES_ANALISE } from '../analise-ficheiro'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }

const horizontal = { id: 'a1', tipo: 'horizontal', p: 2652.4 }
const tendencia = { id: 'b2', tipo: 'tendencia', a: { t: 1700000000, p: 2600 }, b: { t: 1700003600, p: 2640 } }
const lixo = { id: 'c3', tipo: 'horizontal' } // sem preço

caso('criar descarta desenhos inválidos e guarda os válidos', () => {
  const a = criarAnalise({ nome: 'Rutura', simbolo: 'OANDA:XAUUSD', intervalo: '60', desenhos: [horizontal, lixo, tendencia], agora: new Date(0) })
  assert.equal(a.desenhos.length, 2)
  assert.equal(a.tipo, 'mtm-analise')
  assert.equal(a.versao, 1)
  assert.equal(a.criadoEm, '1970-01-01T00:00:00.000Z')
})

caso('ida e volta: o que se descarrega volta igual ao ser carregado', () => {
  const a = criarAnalise({ nome: 'Rutura', simbolo: 'OANDA:XAUUSD', intervalo: '60', desenhos: [horizontal, tendencia] })
  const r = lerAnalise(JSON.stringify(a))
  assert.ok(r.ok)
  assert.deepEqual(r.ok && r.analise.desenhos, [horizontal, tendencia])
})

caso('JSON estragado dá erro, sem lançar', () => {
  const r = lerAnalise('{ isto não é json')
  assert.equal(r.ok, false)
})

caso('um ficheiro que não é análise MTM é recusado', () => {
  assert.equal(lerAnalise(JSON.stringify({ tipo: 'outra', versao: 1 })).ok, false)
})

caso('versão desconhecida é recusada', () => {
  assert.equal(lerAnalise(JSON.stringify({ tipo: 'mtm-analise', versao: 99 })).ok, false)
})

caso('um desenho com forma errada invalida o ficheiro inteiro', () => {
  const a = criarAnalise({ nome: 'x', simbolo: 'BINANCE:BTCUSDT', intervalo: '15', desenhos: [horizontal] })
  const adulterado = JSON.parse(JSON.stringify(a))
  adulterado.desenhos.push(lixo)
  assert.equal(lerAnalise(JSON.stringify(adulterado)).ok, false)
})

caso('ficheiro acima do limite é recusado antes de ler', () => {
  assert.equal(lerAnalise('x'.repeat(MAX_BYTES_ANALISE + 1)).ok, false)
})

caso('nome do ficheiro sem caracteres estranhos', () => {
  assert.equal(
    nomeFicheiroAnalise({ nome: 'Rutura de Londres!', simbolo: 'OANDA:XAUUSD', intervalo: '60' }),
    'OANDA-XAUUSD-60-Rutura-de-Londres.mtm.json'
  )
})

console.log(`\n${n} casos ok`)
