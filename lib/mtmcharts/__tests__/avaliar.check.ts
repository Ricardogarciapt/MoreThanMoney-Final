/**
 * Verificação do avaliador do MTM Charts (sem rede nem base de dados):
 *   node_modules/.bin/tsx lib/mtmcharts/__tests__/avaliar.check.ts
 */
import assert from 'node:assert/strict'
import { condicaoPreco, cruzouPreco, decidir, soFechadas, usaAlert, type AlertaLinha } from '../avaliar'
import { ESTRATEGIAS_CHARTS, preencherMensagem, tfTradingView } from '../estrategias'
import type { Vela } from '@/lib/estudos/comum/velas'

const v = (t: number, o: number, h: number, l: number, c: number): Vela => ({ t, o, h, l, c, v: 100 })
const base: AlertaLinha = {
  id: 'a', user_id: 'u', nome: 'Teste', simbolo: 'XAUUSD', tf: 'M15', tipo: 'preco', estrategia: null,
  condicao: 'cruza', preco: 2000, destino: 'app', webhook_url: null, mensagem: null, ativo: true, uma_vez: false, ultimo_sinal_t: null,
}

// 1) tf → timeframe.period do TradingView
assert.equal(tfTradingView('M15'), '15'); assert.equal(tfTradingView('H4'), '240'); assert.equal(tfTradingView('D1'), 'D')

// 1b) condições do TradingView
const c2 = [v(0, 10, 10, 10, 10), v(900, 10, 10, 10, 10), v(1800, 10, 11, 10, 11)]
assert.equal(condicaoPreco(c2, 'maior', 10.5), 'cima'); assert.equal(condicaoPreco(c2, 'menor', 10.5), null)
assert.equal(condicaoPreco(c2, 'sobe_pct', 9, 1), 'cima'); assert.equal(condicaoPreco(c2, 'sobe_pct', 11, 1), null)
assert.equal(condicaoPreco(c2, 'desce_pct', 1, 2), null)
assert.equal(condicaoPreco(c2, 'entra_canal', 10.8, 12), 'cima'); assert.equal(condicaoPreco(c2, 'sai_canal', 9, 10.5), 'cima')
assert.equal(condicaoPreco(c2, 'dentro_canal', 12, 10.5), 'cima'); assert.equal(condicaoPreco(c2, 'fora_canal', 9, 10.5), 'cima')
assert.equal(condicaoPreco(c2, 'entra_canal', 9, 12), null)
assert.ok(decidir({ ...base, condicao: 'entra_canal', preco: 10.8, preco2: 12 }, c2, 900).disparo)

// 2) vela aberta sai
const agora = 1_000_000 * 1000
assert.equal(soFechadas([v(999_000, 1, 1, 1, 1), v(1_000_000 - 100, 1, 1, 1, 1)], 900, agora).length, 1)

// 3) cruzamento de preço
const sobe = [v(0, 1990, 1995, 1985, 1995), v(900, 1995, 2003, 1994, 2001)]
assert.equal(cruzouPreco(sobe, 2000, 'cruza'), 'cima')
assert.equal(cruzouPreco(sobe, 2000, 'cruza_abaixo'), null)
const d1 = decidir(base, sobe, 900)
assert.ok(d1.disparo); assert.equal(d1.ultimoSinalT, 900)
// nunca dispara duas vezes na mesma vela
assert.equal(decidir({ ...base, ultimo_sinal_t: 900 }, sobe, 900).disparo, null)

// 4) mensagem com marcadores do TradingView
const m = preencherMensagem('{{ticker}} {{interval}} a {{close}} {{desconhecido}}', { ticker: 'XAUUSD', exchange: '', interval: '15', close: 2001, time: 900 })
assert.equal(m, 'XAUUSD 15 a 2001 {{desconhecido}}')

// 5) cada motor corre numa série sintética sem rebentar, e o payload tem strategy/ticker/action
const velas: Vela[] = []
let p = 2000
for (let i = 0; i < 1500; i++) {
  const o = p
  p = p + Math.sin(i / 17) * 3 + Math.cos(i / 5) * 1.5
  velas.push(v(1_700_000_000 + i * 900, o, Math.max(o, p) + 1, Math.min(o, p) - 1, p))
}
for (const e of ESTRATEGIAS_CHARTS) {
  const s = e.ultimoSinal(velas, 'XAUUSD')
  console.log(e.chave.padEnd(15), s ? `${s.direcao} t=${s.t} entrada=${s.entrada} sl=${s.sl} tps=${s.tps.length}` : 'sem sinal')
  if (s) {
    const corpo = e.payload(s, { ticker: 'XAUUSD', exchange: '', timeframe: '15' })
    assert.ok(corpo.strategy, `${e.chave}: falta strategy`)
    assert.equal(corpo.ticker, 'XAUUSD')
    // o alerta da estratégia: só dispara se o sinal for da última vela (ou da anterior)
    const r = decidir({ ...base, tipo: 'estrategia', estrategia: e.chave, preco: null, condicao: null }, velas, 900)
    assert.equal(r.ultimoSinalT, s.t)
    if (s.t >= velas[velas.length - 1].t - 900) assert.ok(r.disparo)
    else assert.equal(r.disparo, null)
  }
}
console.log('mtmcharts avaliar: ok')

// «Any alert() function call»: os alertcondition() só contam quando o script não tem alert() (17/12)
assert.equal(usaAlert('if x\n    alert(f_json("buy"), alert.freq_once_per_bar_close)\nalertcondition(x, "A", "B")'), true)
assert.equal(usaAlert('alertcondition(x, "A", "B")\n// alert() comentado\ny = input.string("Any alert() function call")'), false)
assert.equal(usaAlert('ok = true // alert(x)'), false)
console.log('usaAlert: ok')
