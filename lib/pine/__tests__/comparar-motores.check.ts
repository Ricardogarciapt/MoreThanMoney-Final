/**
 * O motor Pine contra os motores TS (lib/estudos) nas MESMAS velas: os sinais (vela + lado) têm de
 * coincidir. Os motores TS foram validados contra o TradingView; se o Pine bate com eles, o motor
 * Pine reproduz o TradingView nestes scripts.
 */
import { readFileSync } from "fs"
import { correrPine, eFalha, type VelaP, type ResultadoPine } from "@/lib/pine"
import { calcularDefy } from "@/lib/estudos/defy/motor"
import { calcularRocketNova } from "@/lib/estudos/rocketnova/motor"
import { calcularPremium } from "@/lib/estudos/premium-scanner/motor"
import { calcularGoldKiller } from "@/lib/estudos/goldkiller/motor"
import { calcularMTMScanner } from "@/lib/estudos/mtmscanner/motor"
import { calcularSensei } from "@/lib/estudos/sensei/motor"

function velasSinteticas(semente: number, n: number, preco: number, vol: number): VelaP[] {
  let s = semente
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  const out: VelaP[] = []
  let p = preco, deriva = 0
  const t0 = Date.UTC(2026, 9, 5) / 1000
  for (let i = 0; i < n; i++) {
    if (i % 120 === 0) deriva = (rnd() - 0.5) * vol * 0.5
    const o = p, c = o + deriva + (rnd() - 0.5) * vol * 2
    out.push({ t: t0 + i * 900, o, h: Math.max(o, c) + rnd() * vol, l: Math.min(o, c) - rnd() * vol, c, v: 100 + Math.floor(rnd() * 900) })
    p = c
  }
  return out
}

type Sinal = { bar: number; lado: "buy" | "sell"; niv?: number[] }
function sinaisPine(r: ResultadoPine): Sinal[] {
  const out: Sinal[] = []
  for (const a of r.alertas) {
    if (a.tipo !== "alert") continue
    let j: Record<string, unknown>
    try { j = JSON.parse(a.mensagem) } catch { continue }
    if (j.event && j.event !== "entry") continue
    if (j.state && j.state !== "ENTRY") continue
    const lado = String(j.action ?? j.side ?? "").toLowerCase()
    const niv = [j.entry, j.sl, j.tp1, j.tp2, j.tp3].map((x) => (x == null ? NaN : Number(x)))
    if (lado === "buy" || lado === "sell") out.push({ bar: a.bar, lado, niv })
  }
  return out
}

/** Primeira meia-noite UTC depois da vela 300 (o Premium TS salta o aquecimento; o Pine não — o
 * Pine dispara logo com close[60] = na, como o TradingView; a partir de um dia novo voltam a alinhar). */
const meiaNoite = (v: VelaP[]) => v.findIndex((x, i) => i >= 300 && x.t % 86400 === 0)

const casos: Array<{ nome: string; pine: string; ts: (v: VelaP[]) => Sinal[]; desde?: (v: VelaP[]) => number; tolNiv?: number; semNiveis?: string }> = [
  { nome: "DEFY", pine: "defy.pine", ts: (v) => calcularDefy(v).sinais.map((s) => ({ bar: s.i, lado: s.direcao, niv: [s.entrada, s.sl, ...s.tps] })) },
  { nome: "RocketNova", pine: "rocketnova.pine", ts: (v) => calcularRocketNova(v, { simbolo: "XAUUSD" }).sinais.map((s) => ({ bar: s.i, lado: s.direcao, niv: [s.entrada, s.sl, ...s.tps.slice(0, 3)] })), semNiveis: "o TS usa os níveis AUTO do servidor (100 pips no ouro); o Pine usa 2000 pontos (200 pips)" },
  { nome: "Premium", pine: "mtm-premium-scanner.pine", ts: (v) => calcularPremium(v, "XAUUSD").sinais.map((s) => ({ bar: s.i, lado: s.direcao, niv: [s.entrada, s.sl, ...s.tps.slice(0, 3)] })), desde: meiaNoite, tolNiv: 0.005 /* o TS arredonda a 2 casas */ },
  { nome: "GoldKiller", pine: "mtm-goldkiller-alertas.pine", ts: (v) => calcularGoldKiller(v).sinais.filter((s) => s.alerta).map((s) => ({ bar: s.barra, lado: s.lado === "BUY" || (s.lado as string) === "buy" ? "buy" : "sell", niv: [s.entry, s.sl, s.tp1, s.tp2, s.tp3] })) },
  { nome: "MTM Scanner", pine: "mtm-scanner-v3.5.pine", ts: (v) => calcularMTMScanner(v).sinais.filter((s) => s.alerta).map((s) => ({ bar: s.barra, lado: String(s.lado).toLowerCase().startsWith("b") ? "buy" : "sell", niv: [s.entry, s.sl, s.tp1, s.tp2, s.tp3] })), tolNiv: 0.02 /* o TS deduz o mintick das velas sintéticas; o Pine usa 0.01 */ },
  { nome: "Sensei", pine: "MTM-Sensei-X-ajustado.txt", ts: (v) => calcularSensei(v).sinais.map((s) => ({ bar: s.barra, lado: String(s.lado).toLowerCase().startsWith("b") || String(s.lado) === "1" ? "buy" : "sell", niv: [s.niveis.entry, s.niveis.sl, s.niveis.tp1, s.niveis.tp2, s.niveis.tp3] })) },
]

const so = process.argv[2]
let falhas = 0
for (const [semente, preco, vol] of [[7, 2400, 2.5], [99, 1.085, 0.0004], [2026, 65000, 90]] as const) {
  const velas = velasSinteticas(semente, Number(process.env.VELAS ?? 2500), preco, vol)
  const mintick = preco < 10 ? 0.00001 : 0.01
  for (const c of casos) {
    if (so && !c.nome.toLowerCase().includes(so.toLowerCase())) continue
    const r = correrPine(readFileSync(`docs/pine/${c.pine}`, "utf8"), { velas, ticker: "XAUUSD", mintick, tfSeg: 900, fuso: "Etc/UTC" }) // os motores TS contam em UTC
    if (eFalha(r)) { falhas++; console.log(`ERR ${c.nome}: ${r.erro}`); continue }
    const d0 = c.desde?.(velas) ?? 0
    // o TS deixa de fora a última vela (pode estar aberta); compara-se até à penúltima
    const a = sinaisPine(r).filter((x) => x.bar >= d0 && x.bar < velas.length - 1), b = c.ts(velas).filter((x) => x.bar >= d0 && x.bar < velas.length - 1)
    const ka = new Set(a.map((s) => `${s.bar}:${s.lado}`)), kb = new Set(b.map((s) => `${s.bar}:${s.lado}`))
    const soPine = [...ka].filter((k) => !kb.has(k)), soTs = [...kb].filter((k) => !ka.has(k))
    // níveis (entrada, SL, TP1–TP3) de cada sinal comum
    const mapaTs = new Map(b.map((x) => [`${x.bar}:${x.lado}`, x.niv ?? []]))
    let difNiv = ""
    for (const x of a) {
      const t = mapaTs.get(`${x.bar}:${x.lado}`)
      if (!t || !x.niv || c.semNiveis) continue
      for (let k = 0; k < 5; k++) {
        const u = x.niv[k], w = t[k]
        if (Number.isNaN(u) || w === undefined || !Number.isFinite(w)) continue
        if (Math.abs(u - w) > Math.max(c.tolNiv ?? 0, mintick * 1.0001, Math.abs(w) * 2e-6)) { difNiv ||= `vela ${x.bar} nível ${k}: pine ${u} ts ${w}`; break }
      }
    }
    if (difNiv) soPine.push(difNiv)
    const ok = !soPine.length && !soTs.length
    if (!ok) falhas++
    console.log(`${ok ? "OK " : "DIF"} ${c.nome.padEnd(12)} semente ${semente}: pine ${a.length} ts ${b.length}${c.semNiveis ? " (só velas e lado)" : " (+ níveis)"}${ok ? "" : `  só pine ${soPine.slice(0, 6).join(" ")}  só ts ${soTs.slice(0, 6).join(" ")}`}`)
  }
}
console.log(falhas ? `${falhas} diferenças` : "motores iguais")
