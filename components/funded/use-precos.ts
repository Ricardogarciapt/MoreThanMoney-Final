"use client"

import { useEffect, useRef, useState } from "react"
import type { PrecoVivo } from "./api"
import { buscarRecentes } from "./armazem-velas"

/**
 * PREÇOS AO VIVO só dos símbolos que estão no ecrã — UM pedido por página, por muitos que peçam.
 *
 * O catálogo vai ter centenas de símbolos; pedir todos a cada 1,5 s era descarregar o mercado
 * inteiro para mostrar seis linhas. Pede-se o que se vê (lista visível + gráfico + posições), e o
 * servidor aproveita o pedido para dizer ao motor que alguém está a olhar para eles.
 *
 * Partilhado (2026-09): antes cada componente com `usePrecos` tinha o seu intervalo — dois
 * gráficos, ou o trader e a faixa do scanner, eram dois polls à mesma rota. Agora há um só «fio» por
 * página: junta os símbolos de todos os subscritores (máx. 60), corre ao ritmo do mais rápido e
 * entrega a cada um só os seus (e só re-renderiza quem teve um preço a mudar). Pára com o separador
 * escondido e volta a pedir logo ao reaparecer. A ficha do símbolo (pre-carga.ts) semeia o primeiro
 * preço, por isso o bid/ask aparece antes do primeiro poll.
 */

type Ouvinte = () => void
const precosGlobais: Record<string, PrecoVivo> = {}
const subscritores = new Map<number, { symbols: string[]; intervaloMs: number }>()
const ouvintes = new Set<Ouvinte>()
let proximoId = 1
let temporizador: ReturnType<typeof setTimeout> | null = null
let emCurso = false
let ultimoErro: string | null = null
let visibilidadeLigada = false
let ultimaIda = 0
/** Duas idas seguidas nunca com menos disto (a lista visível muda a cada scroll). */
const FOLGA_MS = 400

function avisar() { ouvintes.forEach((o) => o()) }

// ── WebSocket do motor (VPS) — o caminho principal desde 2026-09 ─────────────
// MetaApi → motor → wss://stream.morethanmoney.pt/precos → browser. O poll abaixo passa a rede
// de segurança: só corre quando a WS não está viva (motor em baixo, rede a bloquear WS). Foi o
// poll por cliente a ler a Supabase que esgotou o egress a 19/09 — com a WS viva não há UMA
// leitura de preços à base por causa do WebTrader.
// URL canónico por omissão (ordem do dono, 28/09: apresentação imediata, sem depender de env na
// Vercel). NEXT_PUBLIC_FUNDED_WS_URL fica como override; "0" desliga a WS e volta ao poll puro.
const WS_URL = (() => {
  const v = process.env.NEXT_PUBLIC_FUNDED_WS_URL
  if (v === "0" || v === "off") return ""
  return v || "wss://stream.morethanmoney.pt/precos"
})()
let ws: WebSocket | null = null
let wsTentativas = 0
let wsUltimaMsg = 0
let wsChaveEnviada = ""
let wsTimer: ReturnType<typeof setTimeout> | null = null
let avisoTimer: ReturnType<typeof setTimeout> | null = null

function wsVivo() { return !!ws && ws.readyState === 1 && Date.now() - wsUltimaMsg < 8000 }

/**
 * Ticks chegam vários por segundo: os re-renders saem coalescidos e ALINHADOS ao ecrã.
 *
 * 08/12: era um setTimeout fixo de 80 ms — um tick que chegava logo a seguir a um aviso esperava os
 * 80 ms inteiros e o desenho ainda podia cair a meio de um frame. Agora o aviso sai no próximo frame
 * (requestAnimationFrame), com um mínimo de 50 ms entre avisos (~20/s: fluido sem afogar o telemóvel).
 * Com o separador escondido não se desenha nada — o rAF nem corre e o visibilitychange avisa ao voltar.
 */
const AVISO_MIN_MS = 50
let ultimoAviso = 0
function avisarBreve() {
  if (avisoTimer) return
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return
  const espera = Math.max(0, AVISO_MIN_MS - (Date.now() - ultimoAviso))
  avisoTimer = setTimeout(() => {
    const disparar = () => { avisoTimer = null; ultimoAviso = Date.now(); avisar() }
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(disparar)
    else disparar()
  }, espera)
}

/**
 * Fresco é sempre a IDADE do tick, nunca «chegou pela WS».
 *
 * 25/09: o `snap` que a WS manda ao subscrever traz o último preço guardado de cada símbolo, por
 * velho que seja. Vinha marcado `fresco: true` e o ecrã pintava um EURUSD de 5 minutos a branco,
 * com o bilhete activo — o trader via preços «congelados» sem nada a dizer-lho. O mesmo limite da
 * execução (PRECO_FRESCO_MS, 5 s): o que não serve para executar não serve para mostrar como vivo.
 */
const FRESCO_MS = 5_000
function ehFresco(emMs: number) { return Date.now() - emMs <= FRESCO_MS }

function wsAoPreco(p: { s: string; b: number; a: number; t: number }) {
  const vivo: PrecoVivo = { symbol: p.s, bid: p.b, ask: p.a, em: new Date(p.t).toISOString(), fresco: ehFresco(p.t) }
  const antes = precosGlobais[p.s]
  if (!antes || Date.parse(vivo.em) >= Date.parse(antes.em)) precosGlobais[p.s] = vivo
}

function wsSincronizar() {
  if (!ws || ws.readyState !== 1) return
  const chave = chaveGlobal()
  if (chave === wsChaveEnviada) return
  wsChaveEnviada = chave
  try { ws.send(JSON.stringify({ sub: chave ? chave.split(",") : [] })) } catch { /* o onclose trata */ }
}

function wsLigar() {
  if (!WS_URL || typeof window === "undefined" || ws || !subscritores.size) return
  try { ws = new WebSocket(WS_URL) } catch { ws = null; return }
  ws.onopen = () => { wsTentativas = 0; wsUltimaMsg = Date.now(); wsChaveEnviada = ""; wsSincronizar() }
  ws.onmessage = (ev) => {
    wsUltimaMsg = Date.now()
    try {
      const m = JSON.parse(String(ev.data))
      if (m?.tipo === "hb") return // batimento do motor: só prova que a ligação está viva
      if (m?.tipo === "snap") { for (const p of m.precos ?? []) wsAoPreco(p); avisar(); return }
      if (m?.s) { wsAoPreco(m); avisarBreve() }
    } catch { /* mensagem estranha não derruba o fio */ }
  }
  ws.onerror = () => { try { ws?.close() } catch { /* onclose trata */ } }
  ws.onclose = () => {
    ws = null
    wsChaveEnviada = ""
    if (!subscritores.size) return
    const espera = Math.min(30_000, 1000 * 2 ** wsTentativas++)
    if (wsTimer) clearTimeout(wsTimer)
    wsTimer = setTimeout(wsLigar, espera)
    pedirJa() // o poll cobre o buraco no mesmo instante
  }
}

function wsFechar() {
  if (wsTimer) { clearTimeout(wsTimer); wsTimer = null }
  const w = ws
  ws = null
  try { w?.close() } catch { /* já fechada */ }
}

/** Preços que chegaram por outro caminho (a ficha do símbolo) — só se forem mais recentes. */
export function semearPrecos(lista: PrecoVivo[]) {
  let mudou = false
  for (const p of lista) {
    const antes = precosGlobais[p.symbol]
    if (!antes || new Date(p.em).getTime() >= new Date(antes.em).getTime()) { precosGlobais[p.symbol] = p; mudou = true }
  }
  if (mudou) avisar()
}

/**
 * Um símbolo que deixa de tiquetaquear não gera mensagem nenhuma — sem isto ficava para sempre
 * branco e «fresco» com o último valor. De segundo a segundo reavalia-se a idade de todos e só se
 * avisa quando algum muda de estado.
 */
let relogioFrescura: ReturnType<typeof setInterval> | null = null
/**
 * RECURSO ÀS VELAS DO GRÁFICO (09/12, pedido do Ricardo): um activo que o motor não está a ler (ou
 * cujo motor falhou) mostrava o bid/ask vazio ou parado. Passa a mostrar o fecho da última vela M1
 * das referências do gráfico (Binance/Yahoo, rota /velas), com o spread do último tick conhecido.
 * Fica marcado NÃO fresco: o servidor continua a só executar ao preço do motor, por isso a ordem
 * não sai a um preço de referência — mas o trader vê onde está o mercado. Contas reais com feed
 * directo da corretora (MT4/MT5/TradeLocker) já trazem os preços dela (use-feed-conta).
 */
const RECURSO_VELHO_MS = 15_000
const RECURSO_CADA_MS = 10_000
let ultimoRecurso = 0
function recursoVelas() {
  if (Date.now() - ultimoRecurso < RECURSO_CADA_MS) return
  ultimoRecurso = Date.now()
  const chave = chaveGlobal()
  if (!chave) return
  for (const s of chave.split(",").slice(0, 12)) {
    const p = precosGlobais[s]
    if (p && Date.now() - Date.parse(p.em) < RECURSO_VELHO_MS) continue
    void buscarRecentes(s, "M1", 3).then((serie) => {
      const v = serie.velas[serie.velas.length - 1]
      if (!v || !Number.isFinite(v.c)) return
      const em = Math.min(Date.now(), (v.t + 60) * 1000)
      const antes = precosGlobais[s]
      if (antes && Date.parse(antes.em) >= em) return
      const spread = antes ? Math.max(0, antes.ask - antes.bid) : 0
      precosGlobais[s] = { symbol: s, bid: v.c, ask: v.c + spread, em: new Date(em).toISOString(), fresco: false }
      avisar()
    }).catch(() => { /* sem velas — fica como estava */ })
  }
}

function ligarRelogioFrescura() {
  if (relogioFrescura || typeof window === "undefined") return
  relogioFrescura = setInterval(() => {
    recursoVelas()
    let mudou = false
    for (const [sym, p] of Object.entries(precosGlobais)) {
      const agora = ehFresco(Date.parse(p.em))
      if (agora !== p.fresco) { precosGlobais[sym] = { ...p, fresco: agora }; mudou = true }
    }
    if (mudou) avisar()
  }, 1000)
}

function chaveGlobal() {
  const todos = new Set<string>()
  for (const s of subscritores.values()) s.symbols.forEach((x) => todos.add(x))
  return [...todos].sort().slice(0, 60).join(",")
}
function intervaloGlobal() {
  let min = Infinity
  for (const s of subscritores.values()) min = Math.min(min, s.intervaloMs)
  return Number.isFinite(min) ? min : 1500
}

async function correr() {
  temporizador = null
  if (!subscritores.size) return
  const escondido = typeof document !== "undefined" && document.visibilityState === "hidden"
  // WS viva → zero polls; fica só um batimento a verificar que ela continua a dar sinal.
  if (wsVivo()) {
    wsSincronizar()
    tapaBuracos(escondido)
    // 2 s (era 5): é este batimento que dá ritmo ao tapaBuracos — com 5 s um símbolo parado só
    // voltava a ser pedido de 5 em 5 s. Não gasta rede: o tapaBuracos só vai à rota se faltar algo.
    if (!escondido && !temporizador) temporizador = setTimeout(correr, 2000)
    return
  }
  const chave = chaveGlobal()
  if (chave && !escondido && !emCurso) {
    emCurso = true
    ultimaIda = Date.now()
    try {
      const r = await fetch(`/api/mtmfunded/simulado/precos?symbols=${encodeURIComponent(chave)}`, { cache: "no-store" })
      // O estado primeiro: uma página de erro em HTML (502) dava um SyntaxError em vez de «indisponíveis».
      const d = await r.json().catch(() => null)
      if (!r.ok || !d) throw new Error(d?.error || "preços indisponíveis")
      for (const p of d.precos as PrecoVivo[]) precosGlobais[p.symbol] = p
      ultimoErro = null
    } catch (e) {
      ultimoErro = (e as Error).message
    } finally {
      emCurso = false
    }
    avisar()
  }
  // Escondido: não se agenda — o visibilitychange acorda o fio.
  if (subscritores.size && !escondido && !temporizador) temporizador = setTimeout(correr, intervaloGlobal())
}

/**
 * WS viva mas o motor não publica um símbolo (21/09: sem MetaApi, só o cripto e o que os recursos
 * cobrem): sem isto esse símbolo ficava SEM preço nenhum no ecrã, nem o último guardado. Pede-se
 * à rota só o que falta ou está velho, no máximo de 20 em 20 s — nunca o poll inteiro de volta.
 */
// 25/09: eram 20 s entre tentativas e só se pedia um símbolo com mais de 30 s. Com a WS viva a
// publicar cripto e o forex em baixo (conector pendurado), o EURUSD ficava minutos sem uma única
// ida buscá-lo. Passa a ser o limite da execução (5 s) e uma tentativa a cada 3 s.
const BURACO_MS = 3_000
const BURACO_IDADE_MS = FRESCO_MS
let ultimoBuraco = 0
function tapaBuracos(escondido: boolean) {
  if (escondido || emCurso || Date.now() - ultimoBuraco < BURACO_MS) return
  const agora = Date.now()
  const faltam = chaveGlobal().split(",").filter((s) => {
    if (!s) return false
    const p = precosGlobais[s]
    return !p || agora - Date.parse(p.em) > BURACO_IDADE_MS
  })
  if (!faltam.length) return
  ultimoBuraco = agora
  void fetch(`/api/mtmfunded/simulado/precos?symbols=${encodeURIComponent(faltam.join(","))}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d?.precos) semearPrecos(d.precos as PrecoVivo[]) })
    .catch(() => { /* a WS continua; volta-se a tentar no próximo buraco */ })
}

function pedirJa() {
  if (temporizador) { clearTimeout(temporizador); temporizador = null }
  const espera = FOLGA_MS - (Date.now() - ultimaIda)
  if (emCurso || espera > 0) {
    // Há um pedido a meio (ou acabou de sair): o próximo ciclo sai logo a seguir, com a lista nova.
    temporizador = setTimeout(correr, Math.max(50, espera))
    return
  }
  void correr()
}

function ligarVisibilidade() {
  if (visibilidadeLigada || typeof document === "undefined") return
  visibilidadeLigada = true
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden" && subscritores.size) { avisar(); pedirJa() }
  })
}

function subconjunto(chave: string): Record<string, PrecoVivo> {
  const out: Record<string, PrecoVivo> = {}
  if (chave) for (const s of chave.split(",")) if (precosGlobais[s]) out[s] = precosGlobais[s]
  return out
}
/** Os preços `novos` já estão todos iguais em `antes`? (então não há re-render) */
function jaTem(antes: Record<string, PrecoVivo>, novos: Record<string, PrecoVivo>) {
  return Object.keys(novos).every((k) => {
    const a = antes[k], b = novos[k]
    return a && a.em === b.em && a.bid === b.bid && a.ask === b.ask && a.fresco === b.fresco
  })
}

export function usePrecos(symbols: string[], intervaloMs = 1500) {
  const chave = [...new Set(symbols.filter(Boolean))].sort().slice(0, 60).join(",")
  const [precos, setPrecos] = useState<Record<string, PrecoVivo>>(() => subconjunto(chave))
  const [erro, setErro] = useState<string | null>(null)
  const chaveRef = useRef(chave)
  chaveRef.current = chave

  useEffect(() => {
    const ouvir = () => {
      const novo = subconjunto(chaveRef.current)
      setPrecos((antes) => (jaTem(antes, novo) ? antes : { ...antes, ...novo }))
      setErro((e) => (e === ultimoErro ? e : ultimoErro))
    }
    ouvintes.add(ouvir)
    ouvir()
    return () => { ouvintes.delete(ouvir) }
  }, [])

  useEffect(() => {
    if (!chave) return
    ligarVisibilidade()
    const id = proximoId++
    const antes = chaveGlobal()
    subscritores.set(id, { symbols: chave.split(","), intervaloMs })
    const novo = subconjunto(chave)
    if (Object.keys(novo).length) setPrecos((a) => ({ ...a, ...novo }))
    wsLigar()
    wsSincronizar()
    ligarRelogioFrescura()
    const escondido = typeof document !== "undefined" && document.visibilityState === "hidden"
    if (escondido) {
      // Um ecrã aberto em segundo plano não deve voltar sem preços: uma ida, sem agendar.
      void fetch(`/api/mtmfunded/simulado/precos?symbols=${encodeURIComponent(chave)}`, { cache: "no-store" })
        .then((r) => r.json()).then((d) => semearPrecos((d?.precos ?? []) as PrecoVivo[])).catch(() => {})
    } else if (chaveGlobal() !== antes || !temporizador) {
      // Símbolo novo → pede já, sem esperar pelo próximo ciclo (com WS viva, o correr sincroniza e
      // tapa logo os buracos do símbolo novo, sem esperar os 20 s).
      if (chaveGlobal() !== antes) ultimoBuraco = 0
      pedirJa()
    }
    return () => {
      subscritores.delete(id)
      if (!subscritores.size) {
        if (temporizador) { clearTimeout(temporizador); temporizador = null }
        if (relogioFrescura) { clearInterval(relogioFrescura); relogioFrescura = null }
        wsFechar()
      }
    }
  }, [chave, intervaloMs])

  return { precos, erro }
}
