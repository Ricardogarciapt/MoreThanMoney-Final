import { readdirSync, readFileSync } from "fs"
import { correrPine, eFalha, type VelaP } from "@/lib/pine"

// velas sintéticas: passeio aleatório determinístico, M15, ~1500 velas
let s = 42
const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
const velas: VelaP[] = []
let p = 2000
const t0 = Date.UTC(2026, 9, 1) / 1000
for (let i = 0; i < 1500; i++) {
  const o = p, c = o + (rnd() - 0.5) * 6
  velas.push({ t: t0 + i * 900, o, h: Math.max(o, c) + rnd() * 3, l: Math.min(o, c) - rnd() * 3, c, v: 100 + Math.floor(rnd() * 900) })
  p = c
}
let falhas = 0
const so = process.argv[2]
for (const f of readdirSync("docs/pine").filter((f) => /\.(pine|txt)$/.test(f) && (!so || f.includes(so)))) {
  const r = correrPine(readFileSync(`docs/pine/${f}`, "utf8"), { velas, ticker: "XAUUSD", mintick: 0.01, tfSeg: 900 })
  if (eFalha(r)) { falhas++; console.log("ERR", f, `linha ${r.linha ?? "?"} vela ${r.bar ?? "?"}:`, r.erro); continue }
  console.log("OK ", f, `${Math.round(r.ms)}ms plots=${r.plots.length} inputs=${r.inputs.length} alertas=${r.alertas.length} etiquetas=${r.etiquetas.length} linhas=${r.linhas.length} caixas=${r.caixas.length} tabelas=${r.tabelas.length} ordens=${r.ordens.length}`)
}
console.log(falhas ? `${falhas} com erro` : "todos correram")
