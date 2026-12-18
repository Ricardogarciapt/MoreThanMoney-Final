/**
 * Fuso da bolsa (18/12): time(tf, sessão) usa o fuso do símbolo como no TradingView.
 *   node_modules/.bin/tsx lib/pine/__tests__/fuso-bolsa.check.ts
 */
import assert from 'node:assert/strict'
import { correrPine, eFalha } from '../index'
const cod = `//@version=5
indicator("t")
s = not na(time(timeframe.period, "0800-2100"))
if s
    alert("in", alert.freq_once_per_bar_close)
plot(hour)`
const velas = (iniIso: string, n: number) => { const t0 = Date.parse(iniIso)/1000; return Array.from({length:n},(_,i)=>({t:t0+i*300,o:1,h:1,l:1,c:1,v:1})) }
function dentro(ticker: string, iso: string) {
  const v = velas(iso, 3)
  const r = correrPine(cod, { velas: v, ticker, tfSeg: 300 })
  if (eFalha(r)) throw new Error(JSON.stringify(r))
  return r.alertas.some(a => a.bar === 2)
}
// última vela = iso + 10 min
assert.equal(dentro('US30', '2026-12-17T23:10:00Z'), true)   // 18:20 NY
assert.equal(dentro('US30', '2026-12-18T07:55:00Z'), false)  // 03:05 NY
assert.equal(dentro('BTCUSDT', '2026-12-18T07:55:00Z'), true) // 08:05 UTC
assert.equal(dentro('BTCUSDT', '2026-12-17T23:10:00Z'), false)
console.log('fuso ok')
