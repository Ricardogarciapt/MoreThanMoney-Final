import { INDICADORES, calcularIndicador, rsi, supertrend, psar, adx, estocastico } from "@/lib/webtrader/indicadores"
const velas = Array.from({ length: 400 }, (_, i) => { const c = 100 + Math.sin(i / 9) * 5 + i * 0.02; return { t: 1700000000 + i * 900, o: c - 0.3, h: c + 0.8, l: c - 0.9, c, v: 10 + (i % 7) } })
let falhas = 0
for (const d of INDICADORES) {
  const r = calcularIndicador(d.chave, velas)
  for (const s of d.series) { const pts = r[s.nome]; if (!pts || !pts.length || pts.some((p) => !Number.isFinite(p.value))) { console.log("FALHA", d.chave, s.nome, pts?.length); falhas++ } }
}
const rr = rsi(velas.map(v=>v.c)).filter((x): x is number => x != null); if (rr.some(x => x < 0 || x > 100)) { console.log("rsi fora"); falhas++ }
const st = supertrend(velas); console.log("st dirs", new Set(st.dir).size)
const ps = psar(velas).filter(x=>x!=null).length; console.log("psar", ps)
const a = adx(velas).adx.filter(x=>x!=null) as number[]; console.log("adx last", a.at(-1)?.toFixed(2))
const k = estocastico(velas).k.filter(x=>x!=null) as number[]; if (k.some(x=>x<0||x>100)) { console.log("stoch fora"); falhas++ }
console.log(falhas ? `FALHAS ${falhas}` : `OK ${INDICADORES.length} indicadores`)
process.exit(falhas ? 1 : 0)
