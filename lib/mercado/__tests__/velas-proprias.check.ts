import assert from 'node:assert/strict'
import { AgregadorM1, agregarM1, juntarProprias } from '../velas-proprias'

const ag = new AgregadorM1()
const t0 = Date.UTC(2026, 11, 16, 22, 0, 0)
ag.tick('XAUUSD', 10, t0 + 1000); ag.tick('XAUUSD', 12, t0 + 20_000); ag.tick('XAUUSD', 9, t0 + 50_000)
ag.tick('XAUUSD', 11, t0 + 61_000)
assert.equal(ag.fechadas(t0 + 30_000).length, 0, 'minuto ainda aberto não sai')
const f = ag.fechadas(t0 + 65_000)
assert.equal(f.length, 1); assert.deepEqual([f[0].o, f[0].h, f[0].l, f[0].c, f[0].n], [10, 12, 9, 9, 3])
assert.equal(ag.fechadas(t0 + 66_000).length, 0, 'cada vela sai uma vez')
ag.tick('XAUUSD', 50, t0 + 10_000) // tick atrasado de minuto já entregue
assert.equal(ag.lerFechadas('XAUUSD', 0, t0 + 125_000)[0].h, 12)
assert.equal(ag.fechadas(t0 + 125_000).length, 1)

const s = t0 / 1000
const m1 = [0, 1, 2, 3, 4, 5].map((i) => ({ t: s + 60 * i + 120, o: i, h: i + 1, l: i - 1, c: i, n: 1 }))
const m5 = agregarM1(m1, 300)
assert.equal(m5.length, 2)
const ref = [0, 1, 2, 3].map((i) => ({ t: s - 300 + 300 * i, o: 100, h: 100, l: 100, c: 100 }))
const j = juntarProprias(ref, m1, 300, 100)
// primeiro balde completo nosso começa em s+300 → ref até s, nossas de s+300
assert.deepEqual(j.map((v) => v.t), [s - 300, s, s + 300, s + 600])
assert.equal(j[2].o, 3)
console.log('velas-proprias ok')
