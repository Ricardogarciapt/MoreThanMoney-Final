/**
 * Desenhos no gráfico do WebTrader.
 *
 *   npx tsx lib/webtrader/__tests__/desenhos.check.ts
 */
import assert from 'node:assert/strict'
import {
  CLIQUES, COM_TEXTO, anguloEcra, clonarDesenho, perfilVolume, vwapAncorado, comPontos, criarDesenho, distSegmento, guardarDesenhos, lerDesenhos, moverDesenho, niveisFibo,
  niveisFiboExt, pontosDe, razao, regressaoLinear, simplificarTraco, type FerramentaDesenho,
} from '../desenhos'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }
const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m } }

caso('cada ferramenta pede os seus cliques', () => {
  assert.equal(criarDesenho('horizontal', [{ t: 1, p: 2000 }])?.tipo, 'horizontal')
  assert.equal(criarDesenho('tendencia', [{ t: 1, p: 2000 }]), null)
  assert.equal(criarDesenho('fibo', [{ t: 1, p: 2000 }, { t: 2, p: 2100 }])?.tipo, 'fibo')
  assert.equal(criarDesenho('texto', [{ t: 1, p: 2000 }], '   '), null, 'texto vazio não se desenha')
  assert.equal((criarDesenho('texto', [{ t: 1, p: 2000 }], ' Zona ') as { texto: string }).texto, 'Zona')
})

caso('Fibonacci: 0 no fim do movimento, 1 no início, 0.5 a meio', () => {
  const f = niveisFibo(2000, 2100)
  assert.deepEqual(f.map((x) => x.nivel), [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1])
  assert.equal(f[0].preco, 2100)
  assert.equal(f[3].preco, 2050)
  assert.equal(f[6].preco, 2000)
})

caso('guarda por símbolo e ignora lixo no armazenamento', () => {
  const a = memoria()
  const h = criarDesenho('horizontal', [{ t: 1, p: 1.1 }])!
  guardarDesenhos('EURUSD', [h], a)
  assert.deepEqual(lerDesenhos('EURUSD', a), [h])
  assert.deepEqual(lerDesenhos('XAUUSD', a), [])
  a.setItem('mtm_desenhos:US30', '{nao é json')
  assert.deepEqual(lerDesenhos('US30', a), [])
  a.setItem('mtm_desenhos:GER40', JSON.stringify([{ id: 'x', tipo: 'fibo', a: { t: 1 } }, h]))
  assert.deepEqual(lerDesenhos('GER40', a), [h])
})

caso('ferramentas novas: pedem os pontos certos e guardam-nos em pts', () => {
  const pts = (k: number) => Array.from({ length: k }, (_, i) => ({ t: i + 1, p: 2000 + i * 10 }))
  for (const f of Object.keys(CLIQUES) as FerramentaDesenho[]) {
    const k = CLIQUES[f] || 2
    if (COM_TEXTO.has(f)) { assert.ok(criarDesenho(f, pts(k), 'x'), `${f} com texto`); continue }
    assert.ok(criarDesenho(f, pts(k)), `${f} com ${k} pontos`)
    if (CLIQUES[f] > 1) assert.equal(criarDesenho(f, pts(k - 1)), null, `${f} com ${k - 1} pontos ainda não`)
  }
  const x = criarDesenho('xabcd', pts(5))!
  assert.ok('pts' in x && x.pts.length === 5)
  assert.equal(criarDesenho('nota', pts(2), '  '), null, 'nota sem texto não se desenha')
  assert.equal((criarDesenho('nota', pts(2), 'Zona de oferta') as { texto: string }).texto, 'Zona de oferta')
  assert.equal(criarDesenho('polilinha', pts(1)), null)
  assert.equal((criarDesenho('polilinha', pts(4)) as { pts: unknown[] }).pts.length, 4)
})

caso('os desenhos novos sobrevivem ao armazenamento e o lixo cai', () => {
  const a = memoria()
  const ok = criarDesenho('pitchfork', [{ t: 1, p: 1 }, { t: 2, p: 2 }, { t: 3, p: 1.5 }])!
  const estilo = { ...criarDesenho('elliott5', Array.from({ length: 6 }, (_, i) => ({ t: i, p: i })))!, cor: '#2962FF', w: 2.5, tr: true }
  a.setItem('mtm_desenhos:X', JSON.stringify([ok, estilo, { id: 'm', tipo: 'xabcd', pts: [{ t: 1, p: 1 }] }, { id: 'n', tipo: 'inventado', pts: [] }]))
  assert.deepEqual(lerDesenhos('X', a), [ok, estilo])
})

caso('pontos, mover e clonar funcionam em todos os formatos', () => {
  const h = criarDesenho('horizontal', [{ t: 5, p: 100 }])!
  assert.equal((moverDesenho(h, 10, 5) as { p: number }).p, 105)
  const v = criarDesenho('vertical', [{ t: 5, p: 100 }])!
  assert.equal((moverDesenho(v, 10, 5) as { t: number }).t, 15)
  const l = criarDesenho('longa', [{ t: 1, p: 10 }, { t: 2, p: 9 }, { t: 3, p: 13 }])!
  assert.deepEqual(pontosDe(moverDesenho(l, 1, 1)).map((q) => q.p), [11, 10, 14])
  const e = criarDesenho('abcd', [{ t: 1, p: 1 }, { t: 2, p: 2 }, { t: 3, p: 1.5 }, { t: 4, p: 2.5 }])!
  const pts = pontosDe(e).slice(); pts[3] = { t: 9, p: 9 }
  assert.deepEqual(pontosDe(comPontos(e, pts))[3], { t: 9, p: 9 })
  const c = clonarDesenho(e)
  assert.notEqual(c.id, e.id); assert.deepEqual(pontosDe(c), pontosDe(e))
})

caso('extensão de Fibonacci, razões e regressão', () => {
  const ext = niveisFiboExt(100, 200, 150)
  assert.equal(ext.find((x) => x.nivel === 1)!.preco, 250)
  assert.equal(ext.find((x) => x.nivel === 1.618)!.preco, 150 + 161.8)
  assert.equal(razao(100, 200, 150), 0.5)
  assert.equal(razao(100, 100, 150), null)
  const r = regressaoLinear([1, 3, 5, 7])!
  assert.equal(r.declive, 2); assert.equal(r.origem, 1); assert.equal(r.desvio, 0)
  assert.equal(regressaoLinear([1]), null)
})

caso('distância ao segmento e pincel simplificado', () => {
  assert.equal(distSegmento(5, 5, 0, 0, 10, 0), 5)
  assert.equal(distSegmento(-3, 4, 0, 0, 10, 0), 5)
  const tr = Array.from({ length: 1000 }, (_, i) => ({ x: i, y: 0 }))
  assert.ok(simplificarTraco(tr, 3, 100).length <= 100)
  assert.equal(simplificarTraco([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0 }]).length, 2)
})

caso('VWAP ancorado, perfil de volume e ângulo', () => {
  const v = vwapAncorado([{ high: 12, low: 8, close: 10, volume: 1 }, { high: 22, low: 18, close: 20, volume: 3 }], 0)
  assert.equal(v[0], 10); assert.equal(v[1], (10 + 60) / 4)
  assert.deepEqual(vwapAncorado([{ high: 3, low: 3, close: 3 }, { high: 5, low: 5, close: 5 }], 1), [5], 'sem volume pesa 1 e começa no índice')
  const pf = perfilVolume([{ high: 10, low: 0, close: 5, volume: 10 }, { high: 2, low: 0, close: 1, volume: 100 }], 5)!
  assert.equal(pf.faixas.length, 5); assert.equal(pf.poc, 0)
  assert.ok(Math.abs(pf.faixas.reduce((s, f) => s + f.vol, 0) - 110) < 1e-9)
  assert.equal(perfilVolume([]), null)
  assert.equal(Math.round(anguloEcra(0, 10, 10, 0)), 45)
})

console.log(`\n${n} casos ok`)
