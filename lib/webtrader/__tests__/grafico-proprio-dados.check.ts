/**
 *   npx tsx lib/webtrader/__tests__/grafico-proprio-dados.check.ts
 */
import assert from 'node:assert/strict'
import { velasParaSerie, desenhosValidos, corpoGravacao, graficosProprios, MODO_PROPRIO } from '../grafico-proprio-dados'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }

const hor = { id: 'a', tipo: 'horizontal', p: 2650 }
const lixo = { id: 'b', tipo: 'horizontal' }

caso('velas ordenadas, sem duplicados e sem valores inválidos', () => {
  const s = velasParaSerie([
    { t: 200, o: 1, h: 2, l: 0, c: 1 },
    { t: 100, o: 1, h: 2, l: 0, c: 1 },
    { t: 100, o: 5, h: 6, l: 4, c: 5 },
    { t: 300, o: NaN, h: 1, l: 0, c: 1 },
    null,
  ])
  assert.deepEqual(s.map((v) => v.time), [100, 200])
  assert.equal(s[0].open, 5)
})

caso('desenhos inválidos saem ao ler', () => {
  assert.deepEqual(desenhosValidos([hor, lixo]), [hor])
  assert.deepEqual(desenhosValidos('não é lista'), [])
})

caso('corpo de gravação leva modo próprio e só desenhos válidos', () => {
  const c = corpoGravacao({ nome: '  Rutura  ', symbol: 'OANDA:XAUUSD', tf: '60', desenhos: [hor, lixo] })
  assert.equal(c.chart_name, 'Rutura')
  assert.equal(c.chart_state.modo, MODO_PROPRIO)
  assert.deepEqual(c.drawings_data, [hor])
})

caso('nome vazio cai para Análise', () => {
  assert.equal(corpoGravacao({ nome: '   ', symbol: 'X', tf: '60', desenhos: [] }).chart_name, 'Análise')
})

caso('só os gráficos próprios do símbolo pedido', () => {
  const linhas = [
    { id: '1', symbol: 'OANDA:XAUUSD', chart_name: 'A', timeframe: '60', chart_state: { modo: MODO_PROPRIO }, drawings_data: [hor] },
    { id: '2', symbol: 'OANDA:XAUUSD', chart_name: 'tv', timeframe: '60', chart_state: { symbol: 'x' }, drawings_data: [] },
    { id: '3', symbol: 'BINANCE:BTCUSDT', chart_name: 'B', timeframe: '15', chart_state: { modo: MODO_PROPRIO }, drawings_data: [] },
  ]
  const r = graficosProprios(linhas, 'OANDA:XAUUSD')
  assert.equal(r.length, 1)
  assert.equal(r[0].nome, 'A')
  assert.deepEqual(r[0].desenhos, [hor])
})

console.log(`\n${n} casos ok`)
