/**
 * Desenhos no gráfico do WebTrader.
 *
 *   npx tsx lib/webtrader/__tests__/desenhos.check.ts
 */
import assert from 'node:assert/strict'
import {
  CLIQUES, COM_TEXTO, anguloEcra, clonarDesenho, perfilVolume, vwapAncorado, comPontos, criarDesenho, distSegmento, guardarDesenhos, lerDesenhos, moverDesenho, niveisFibo,
  niveisFiboExt, pontosDe, razao, regressaoLinear, simplificarTraco, type FerramentaDesenho,
  arrastarPega, rotuloNivel, variacao, fmtDuracao, fmtTempoEixo,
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

caso('pegas à TradingView: caixa com 8 pegas, posição longa/curta e Shift', () => {
  const r = { id: 'r', tipo: 'retangulo' as const, a: { t: 10, p: 100 }, b: { t: 20, p: 200 } }
  const canto = arrastarPega(r, 'c:0:1', { t: 5, p: 250 }) as typeof r
  assert.deepEqual([canto.a, canto.b], [{ t: 5, p: 100 }, { t: 20, p: 250 }], 'canto mexe tempo de A e preço de B')
  const lado = arrastarPega(r, 'c:1:-', { t: 30, p: 999 }) as typeof r
  assert.deepEqual([lado.a, lado.b], [{ t: 10, p: 100 }, { t: 30, p: 200 }], 'meio da aresta só mexe o tempo')
  const topo = arrastarPega(r, 'c:-:0', { t: 99, p: 50 }) as typeof r
  assert.deepEqual([topo.a, topo.b], [{ t: 10, p: 50 }, { t: 20, p: 200 }], 'meio de cima só mexe o preço')
  const L = { id: 'l', tipo: 'longa' as const, a: { t: 10, p: 100 }, b: { t: 10, p: 90 }, c: { t: 30, p: 120 } }
  assert.deepEqual((arrastarPega(L, 'pos:s', { t: 77, p: 80 }) as typeof L).b, { t: 10, p: 80 }, 'stop só mexe o preço')
  assert.equal((arrastarPega(L, 'pos:s', { t: 77, p: 110 }) as typeof L).b.p, 100, 'stop não passa a entrada')
  assert.deepEqual((arrastarPega(L, 'pos:a', { t: 77, p: 150 }) as typeof L).c, { t: 30, p: 150 }, 'alvo só mexe o preço')
  assert.equal((arrastarPega(L, 'pos:r', { t: 50, p: 1 }) as typeof L).c.t, 50, 'aresta direita só mexe o tempo')
  assert.equal(arrastarPega(L, 'pos:r', { t: 5, p: 1 }), L, 'aresta direita não passa para trás da entrada')
  const e = arrastarPega(L, 'pos:e', { t: 12, p: 130 }) as typeof L
  assert.deepEqual(e.a, { t: 12, p: 120 }, 'entrada presa entre stop e alvo')
  const C = { id: 'c', tipo: 'curta' as const, a: { t: 10, p: 100 }, b: { t: 10, p: 110 }, c: { t: 30, p: 80 } }
  assert.equal((arrastarPega(C, 'pos:a', { t: 0, p: 105 }) as typeof C).c.p, 100, 'alvo da curta não sobe acima da entrada')
  const t = { id: 't', tipo: 'tendencia' as const, a: { t: 1, p: 1 }, b: { t: 2, p: 2 } }
  assert.deepEqual((arrastarPega(t, 'i:1', { t: 9, p: 9 }) as typeof t).b, { t: 9, p: 9 })
})

caso('percentagens, ticks e durações como no TV', () => {
  assert.equal(rotuloNivel(0.618), '0.618'); assert.equal(rotuloNivel(0.618, true), '61.8%'); assert.equal(rotuloNivel(1.272, true), '127.2%')
  const v = variacao(2000, 1997.87, 0.01)
  assert.equal(v.ticks, -213); assert.ok(Math.abs(v.pct + 0.1065) < 1e-3)
  assert.equal(fmtDuracao(45 * 60), '45m'); assert.equal(fmtDuracao(3 * 3600 + 20 * 60), '3h 20m'); assert.equal(fmtDuracao(2 * 86400 + 4 * 3600), '2d 4h')
  assert.equal(fmtTempoEixo(Date.UTC(2026, 11, 16, 14, 30) / 1000), "Qua 16 Dez '26 14:30")
})

console.log(`\n${n} casos ok`)
