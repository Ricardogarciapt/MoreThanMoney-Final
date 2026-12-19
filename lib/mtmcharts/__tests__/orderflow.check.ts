import { agregarPorVela, coneVolatilidade, deltaECvd, perfilVolume, regressaoProjetada, type DadosOF } from "@/lib/mtmcharts/orderflow"
let falhas = 0
const ok = (c: boolean, m: string) => { if (!c) { console.log("FALHA", m); falhas++ } }
// 30 minutos de baldes; velas M5
const t0 = 1_800_000_000 - (1_800_000_000 % 300)
const dados: DadosOF = { s: "XAUUSD", fonte: "ticks", passo: 1, baldes: Array.from({ length: 30 }, (_, i) => ({ t: t0 + i * 60, c: 3, v: 1, n: 4, p: [[4300 + (i % 5), 3, 1]] as Array<[number, number, number]> })) }
const velas = Array.from({ length: 6 }, (_, i) => ({ t: t0 + i * 300, o: 4300, h: 4305, l: 4299, c: 4300 + i, v: 0 }))
const pv = agregarPorVela(dados, velas)
ok(pv.size === 6, "6 velas com dados")
ok(pv.get(t0)!.c === 15 && pv.get(t0)!.v === 5, "soma de 5 minutos por vela M5")
const { delta, cvd } = deltaECvd(pv, velas)
ok(delta[0].value === 10 && cvd.at(-1)!.value === 60, "delta 10/vela, CVD 60")
const pf = perfilVolume(pv, velas.map((v) => v.t), 1)!
ok(pf.niveis.length === 5 && pf.val <= pf.poc && pf.poc <= pf.vah, "perfil com POC dentro da área de valor")
const vv = Array.from({ length: 200 }, (_, i) => ({ t: i * 60, o: 100, h: 101, l: 99, c: 100 + Math.sin(i / 5) + i * 0.01 }))
const cone = coneVolatilidade(vv, 30)!
ok(cone.passos.length === 31 && cone.passos[30].s2a > cone.passos[30].s1a && cone.passos[0].s1a === cone.passos[0].meio, "cone abre com √n")
const rg = regressaoProjetada(vv, 30)!
ok(rg.passos.at(-1)!.k === 30 && rg.passos[0].k === -99 && rg.passos.at(-1)!.meio > rg.passos[0].meio, "regressão prolongada sobe com a tendência")
console.log(falhas ? `FALHAS ${falhas}` : "OK orderflow")
process.exit(falhas ? 1 : 0)
