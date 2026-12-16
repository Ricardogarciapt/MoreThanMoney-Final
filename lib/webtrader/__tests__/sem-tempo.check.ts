/* npx tsx lib/webtrader/__tests__/sem-tempo.check.ts */
import { caixaLimpa, kagi, lineBreak, pontoFigura, renko, temposSinteticos, type VelaST } from "../sem-tempo"

let falhas = 0
const ok = (c: boolean, m: string) => { if (!c) { falhas++; console.error("FALHA", m) } else console.log("  ok ", m) }
const V = (closes: number[]): VelaST[] => closes.map((c, i) => ({ time: 1000 + i * 60, open: closes[i - 1] ?? c, high: Math.max(c, closes[i - 1] ?? c), low: Math.min(c, closes[i - 1] ?? c), close: c }))

// Renko caixa 1: 10 → 13 dá 3 tijolos a subir; descer a 11 (2 abaixo do fundo do último) dá 1 a descer.
{
  const r = renko(V([10, 13, 12.5, 11]), 1)
  ok(r.length === 4, `renko: 4 tijolos (${r.length})`)
  ok(r.slice(0, 3).every((b) => b.sobe) && !r[3].sobe, "renko: 3 a subir e 1 a descer (inverter pede 2 caixas)")
  ok(r[3].open === 12 && r[3].close === 11, `renko: o tijolo de descida vai de 12 a 11 (${r[3].open}→${r[3].close})`)
  ok(r[1].time === r[0].time, "renko: tijolos da mesma vela guardam o mesmo tempo real")
}
// Line Break 3: só inverte quando passa o mínimo das 3 últimas linhas.
{
  const lb = lineBreak(V([10, 11, 12, 13, 11.5, 9.5]), 3)
  ok(lb.filter((b) => b.sobe).length === 3, `line break: 3 linhas a subir (${lb.map((b) => b.close).join(",")})`)
  ok(!lb[lb.length - 1].sobe && lb[lb.length - 1].close === 9.5, "line break: 11.5 não inverte, 9.5 inverte")
}
// Kagi reversão 2: 10→15 sobe, 12 inverte (recuo 3), 16 sobe acima do ombro 15 → yang.
{
  const k = kagi(V([10, 12, 15, 12, 16]), 2)
  ok(k.map((p) => p.valor).join(",") === "10,15,12,16", `kagi: viragens 10,15,12,16 (${k.map((p) => p.valor).join(",")})`)
  ok(k[k.length - 1].yang, "kagi: passar o ombro anterior dá linha yang")
}
// Ponto e Figura caixa 1, reversão 3.
{
  const p = pontoFigura(V([10, 14, 13, 11, 8, 12]), 1, 3)
  ok(p.length === 3, `pnf: 3 colunas (${JSON.stringify(p)})`)
  ok(p[0].x && p[0].topo === 14 && !p[1].x && p[1].fundo === 8 && p[2].x, "pnf: X até 14, O até 8, X de novo")
  ok(p[1].topo === 13, "pnf: a coluna de O começa uma caixa abaixo do topo dos X")
}
{
  ok(caixaLimpa(2.37) === 2.5 && caixaLimpa(0.00083) === 0.001 && caixaLimpa(17) === 20, "caixa limpa: 2.37→2.5, 0.00083→0.001, 17→20")
  const s = temposSinteticos([{ time: 5 }, { time: 5 }, { time: 9 }], 60, 1000)
  ok(s.itens.map((i) => i.t).join(",") === "880,940,1000" && s.real.get(940) === 5, "tempos sintéticos sem buracos e mapa para o real")
}
console.log(falhas ? `${falhas} falhas` : "todos os casos ok")
process.exit(falhas ? 1 : 0)
