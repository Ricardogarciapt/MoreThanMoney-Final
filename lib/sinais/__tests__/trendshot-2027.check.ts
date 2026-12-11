import assert from 'node:assert/strict'
import { atr, decidirTrendshot2027, ema, eIndiceTrendshot2027, CONFIG_2027 } from '../trendshot-2027'
import { ESTRATEGIA_DO_WEBHOOK } from '../../mestres/servidor/sinal-mestre'
import { configDoProvider, gestaoDoSinal } from '../../mtmfunded/estrategias-sinais/calculo'

/** Trendshot 2027 (teste 11/12). Correr: npx tsx lib/sinais/__tests__/trendshot-2027.check.ts */
assert.equal(eIndiceTrendshot2027('NAS100'), true)
assert.equal(eIndiceTrendshot2027('US500'), true)
assert.equal(eIndiceTrendshot2027('XAUUSD'), false)
assert.equal(eIndiceTrendshot2027('EURUSD'), false)

assert.equal(ema([1, 2, 3], 5), null)
assert.equal(ema([2, 2, 2, 2], 3), 2)
const plano = Array.from({ length: 20 }, () => ({ h: 110, l: 100, c: 105 }))
assert.equal(atr(plano, 14), 10)

const sobe = Array.from({ length: 250 }, (_, i) => ({ h: 1000 + i + 1, l: 1000 + i - 1, c: 1000 + i }))
const m15 = Array.from({ length: 30 }, () => ({ h: 1240, l: 1200, c: 1220 })) // ATR 40 → stop 60

// Compra a favor da tendência: abre com stop 1,5×ATR e alvos 0,5R/1R/2R
const d = decidirTrendshot2027({ simbolo: 'US30', direcao: 'buy', entrada: 1300, velasH4: sobe, velasM15: m15 })
assert.equal(d.abre, true)
if (d.abre) {
  assert.equal(d.stopPontos, 60)
  assert.equal(d.sl, 1240)
  assert.deepEqual(d.tps, [1330, 1360, 1420])
}
// Venda contra a tendência: não abre
const v = decidirTrendshot2027({ simbolo: 'US30', direcao: 'sell', entrada: 1300, velasH4: sobe, velasM15: m15 })
assert.equal(v.abre, false)
// Stop limitado a 30–100 pontos
const largo = Array.from({ length: 30 }, () => ({ h: 1400, l: 1200, c: 1300 }))
const dl = decidirTrendshot2027({ simbolo: 'NAS100', direcao: 'buy', entrada: 1300, velasH4: sobe, velasM15: largo })
assert.equal(dl.abre && dl.stopPontos, 100)
const estreito = Array.from({ length: 30 }, () => ({ h: 1301, l: 1300, c: 1300.5 }))
const de = decidirTrendshot2027({ simbolo: 'NAS100', direcao: 'buy', entrada: 1300, velasH4: sobe, velasM15: estreito })
assert.equal(de.abre && de.stopPontos, 30)
// Sem velas, ouro: não abre
assert.equal(decidirTrendshot2027({ simbolo: 'US30', direcao: 'buy', entrada: 1300, velasH4: [], velasM15: m15 }).abre, false)
assert.equal(decidirTrendshot2027({ simbolo: 'XAUUSD', direcao: 'buy', entrada: 1300, velasH4: sobe, velasM15: m15 }).abre, false)

// A fonte existe e ignora o interruptor do provider (fica escondida dos clientes)
assert.equal(ESTRATEGIA_DO_WEBHOOK.trendshot2027?.slug, 'mtm-auto-trendshot-2027')
assert.equal(ESTRATEGIA_DO_WEBHOOK.trendshot2027?.ignoraProviderAtivo, true)

// Gestão com a config da 2027: 2 parciais (0,5R 50 %, 1R 30 %), BE a 0,5R, trailing a partir de 1R
const cfg = configDoProvider({ sinais_config: CONFIG_2027 })
const simb = { symbol: 'US30', digits: 2, pip_size: 0.01, contract_size: 1, volume_min: 0.01, volume_step: 0.01, volume_max: 500 } as never
const g = gestaoDoSinal({ simbolo: simb, direcao: 'buy', precoExecucao: 1300, volume: 0.1, sl: 1240, tps: [1330, 1360, 1420], cfg })
assert.equal(g.tpFinal, 1420)
assert.equal(g.parciais, 2)
assert.deepEqual(g.gestao.tps?.map((t) => [t.preco, t.pct]), [[1330, 50], [1360, 30]])
assert.equal(g.gestao.be_gatilho, 30)
assert.equal(g.gestao.trailing_ativacao, 60)
assert.equal(g.gestao.trailing_distancia, 30)
console.log('trendshot-2027 ok')
