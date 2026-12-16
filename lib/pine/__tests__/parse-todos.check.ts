import { readdirSync, readFileSync } from "fs"
import { analisar } from "@/lib/pine/parser"
let falhas = 0
for (const f of readdirSync("docs/pine").filter((f) => /\.(pine|txt)$/.test(f))) {
  try { const p = analisar(readFileSync(`docs/pine/${f}`, "utf8")); console.log("OK ", f, p.corpo.length, "instruções") }
  catch (e) { falhas++; console.log("ERR", f, (e as Error).message) }
}
console.log(falhas ? `${falhas} com erro` : "todos analisados")
