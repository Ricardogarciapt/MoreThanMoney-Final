"use client"

import { useEffect, useRef, useState } from "react"
import ProtectedPage from "@/components/protected-page"
import { Button } from "@/components/ui/button"
import {
  CONFIG_SCANNER_V2_POR_DEFEITO,
  estrategiaVisivel,
  type ConfigScannerV2,
} from "@/lib/scanner-v2/config"
import {
  marcadorDoSinal,
  niveisDoSinal,
  sinalDesenhavel,
  type AlertaScanner,
  type MarcadorSinal,
} from "@/lib/scanner-v2/niveis"

/**
 * SCANNER V2 — gráfico grande (Lightweight Charts) com os sinais da estratégia desenhados por cima:
 * marcador BUY/SELL na vela do sinal e linhas de Entrada, SL e TPs. Os sinais vêm de /api/mtm-alerts
 * (o mesmo feed que alimenta o chat e o Telegram), pelo que um sinal publicado aparece no gráfico no
 * próximo ciclo de atualização. Trades dos chats de trading e cripto (/api/scanner-v2/chat-sinais) entram
 * pelo mesmo caminho. O scanner atual (/scanner-access) fica como está.
 */

interface VelaLW { time: number; open: number; high: number; low: number; close: number }

export default function ScannerV2Page() {
  return (
    <ProtectedPage redirectPath="/login?redirect=/scannerV2" loadingMessage="A preparar o Scanner V2...">
      <ScannerV2 />
    </ProtectedPage>
  )
}

function ScannerV2() {
  const [config, setConfig] = useState<ConfigScannerV2>(CONFIG_SCANNER_V2_POR_DEFEITO)
  const [simbolo, setSimbolo] = useState(CONFIG_SCANNER_V2_POR_DEFEITO.simbolos[0])
  const [tf, setTf] = useState(CONFIG_SCANNER_V2_POR_DEFEITO.tfPadrao)
  const [velas, setVelas] = useState<VelaLW[]>([])
  const [alertas, setAlertas] = useState<AlertaScanner[]>([])
  const [erroVelas, setErroVelas] = useState<string | null>(null)
  const [erroSinais, setErroSinais] = useState<string | null>(null)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)

  const caixaRef = useRef<HTMLDivElement>(null)
  const [serie, setSerie] = useState<any>(null)
  const [plugin, setPlugin] = useState<any>(null)
  const linhasRef = useRef<any[]>([])

  // Definições públicas (símbolos, intervalo, estratégias visíveis, TradeQuo).
  useEffect(() => {
    fetch("/api/scanner-v2/config", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j?.config) {
          setConfig(j.config)
          setSimbolo((s) => (j.config.simbolos.includes(s) ? s : j.config.simbolos[0]))
          setTf(j.config.tfPadrao)
        }
      })
      .catch(() => { /* fica com as definições por defeito */ })
  }, [])

  // Velas do símbolo e do intervalo.
  useEffect(() => {
    let vivo = true
    setErroVelas(null)
    fetch(`/api/charts/velas?symbol=${encodeURIComponent(simbolo)}&tf=${encodeURIComponent(tf)}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j?.error ?? "Sem velas para este símbolo.")
        return j.velas as VelaLW[]
      })
      .then((v) => { if (vivo) setVelas(v) })
      .catch((e) => { if (vivo) { setVelas([]); setErroVelas(e.message) } })
    return () => { vivo = false }
  }, [simbolo, tf])

  // Sinais: ciclo de atualização, filtrado pelo símbolo e pelas estratégias visíveis.
  useEffect(() => {
    let vivo = true
    async function carregar() {
      try {
        const [r, rChat] = await Promise.all([
          fetch("/api/mtm-alerts", { credentials: "include", cache: "no-store" }),
          fetch("/api/scanner-v2/chat-sinais", { credentials: "include", cache: "no-store" }).catch(() => null),
        ])
        const j = await r.json()
        if (!r.ok || !j?.success) throw new Error(j?.error ?? "Sem sinais de momento.")
        // Trades dos chats de trading e cripto (e dos canais Telegram que lá entram) juntam-se aos do webhook.
        const jChat = rChat && rChat.ok ? await rChat.json().catch(() => null) : null
        const todos = [...(j.alerts as AlertaScanner[]), ...((jChat?.alerts as AlertaScanner[]) ?? [])]
        const vistos = new Set<string>()
        const unicos = todos
          .filter((a) => sinalDesenhavel(a, simbolo) && estrategiaVisivel(config, a.strategy))
          .filter((a) => {
            const chave = `${a.direction}|${a.entry}|${a.stopLoss}|${a.createdAt?.slice(0, 16)}`
            if (vistos.has(chave)) return false
            vistos.add(chave)
            return true
          })
          .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))
        if (!vivo) return
        setAlertas(unicos)
        setErroSinais(null)
        setAtualizadoEm(new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" }))
      } catch (e: any) {
        if (vivo) setErroSinais(e?.message || "Não foi possível carregar os sinais.")
      }
    }
    carregar()
    const id = setInterval(carregar, config.intervaloSinaisSegundos * 1000)
    return () => { vivo = false; clearInterval(id) }
  }, [simbolo, config])

  // Gráfico: cria-se uma vez por símbolo/intervalo, com as velas.
  useEffect(() => {
    let ch: any = null
    let vivo = true
    ;(async () => {
      if (!caixaRef.current || !velas.length) return
      const LW = await import("lightweight-charts")
      if (!vivo || !caixaRef.current) return
      ch = LW.createChart(caixaRef.current, {
        autoSize: true,
        layout: { background: { color: "#0b0b0b" }, textColor: "#D9D9D9" },
        grid: { vertLines: { color: "#1c1c1c" }, horzLines: { color: "#1c1c1c" } },
        timeScale: { timeVisible: true, secondsVisible: false },
      })
      const s = ch.addSeries(LW.CandlestickSeries, {
        upColor: "#26a69a", downColor: "#ef5350", borderVisible: false,
        wickUpColor: "#26a69a", wickDownColor: "#ef5350",
      })
      s.setData(velas.slice().sort((a, b) => a.time - b.time))
      ch.timeScale().fitContent()
      setPlugin(LW.createSeriesMarkers ? LW.createSeriesMarkers(s, []) : null)
      setSerie(s)
    })()
    return () => {
      vivo = false
      try { ch?.remove() } catch { /* já removido */ }
      setSerie(null)
      setPlugin(null)
      linhasRef.current = []
    }
  }, [velas])

  // Sinais por cima do gráfico: linhas de preço e marcadores.
  useEffect(() => {
    const s = serie
    if (!s) return
    for (const l of linhasRef.current) { try { s.removePriceLine(l) } catch { /* já removida */ } }
    linhasRef.current = []
    const recentes = alertas.slice(0, 12)
    const marcadores: MarcadorSinal[] = []
    for (const a of recentes) {
      for (const n of niveisDoSinal(a)) {
        linhasRef.current.push(s.createPriceLine({ price: n.preco, color: n.cor, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: `${n.titulo}${a.strategy ? ` ${a.strategy}` : ""}` }))
      }
      const m = marcadorDoSinal(a, velas)
      if (m) marcadores.push(m)
    }
    const ordenados = marcadores.sort((x, y) => x.time - y.time)
    if (plugin?.setMarkers) plugin.setMarkers(ordenados)
    else if (s.setMarkers) s.setMarkers(ordenados)
  }, [alertas, velas, serie, plugin])

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="px-3 pt-3 md:px-6 flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold text-[#E9C46A] mr-auto">Scanner V2</h1>
        <select
          value={simbolo}
          onChange={(e) => setSimbolo(e.target.value)}
          className="h-9 rounded border border-[#D2A63C]/40 bg-black px-2 text-sm"
        >
          {config.simbolos.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          value={tf}
          onChange={(e) => setTf(e.target.value)}
          className="h-9 rounded border border-[#D2A63C]/40 bg-black px-2 text-sm"
        >
          {["1", "5", "15", "30", "60", "240", "D"].map((t) => <option key={t} value={t}>{t === "D" ? "1D" : `${t} min`}</option>)}
        </select>
      </div>

      {/* Gráfico grande: quase o ecrã inteiro em telemóvel. */}
      <div className="px-2 md:px-6 mt-2">
        {erroVelas && <p className="text-sm text-red-400 mb-2">{erroVelas}</p>}
        <div
          ref={caixaRef}
          className="w-full rounded-lg border border-[#D2A63C]/30 bg-[#0b0b0b]"
          style={{ height: "min(78dvh, 760px)", minHeight: 360 }}
        />
        <p className="text-[11px] text-gray-500 mt-1">
          Atualizado às {atualizadoEm ?? "—"} · cada {config.intervaloSinaisSegundos}s · {alertas.length} sinal(is) neste símbolo
        </p>
      </div>

      {/* Lista dos sinais desenhados. */}
      <section className="px-3 md:px-6 mt-3 pb-8">
        {erroSinais && <p className="text-sm text-red-400 mb-2">{erroSinais}</p>}
        {!erroSinais && alertas.length === 0 && (
          <p className="text-sm text-gray-400">Sem sinais de {simbolo} de momento. Entram aqui assim que forem publicados.</p>
        )}
        <ul className="space-y-2">
          {alertas.slice(0, 12).map((a) => (
            <li key={a.id} className="rounded border border-[#D2A63C]/20 bg-black/60 p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className={a.direction === "buy" ? "text-[#26a69a] font-semibold" : "text-[#ef5350] font-semibold"}>
                  {a.direction === "buy" ? "BUY" : "SELL"}
                </span>
                <span className="text-gray-400">{a.strategy ?? "MTM"}</span>
                <span className="ml-auto text-xs text-gray-500">{a.createdAt ? new Date(a.createdAt).toLocaleString("pt-PT") : ""}</span>
              </div>
              <div className="mt-1 text-xs text-gray-300">
                Entrada {a.entry} · SL {a.stopLoss ?? "—"} · TPs {a.takeProfits.length ? a.takeProfits.join(" / ") : "—"}
              </div>
            </li>
          ))}
        </ul>

        {config.mostrarTradeQuo && (
          <div className="mt-6 rounded-lg border border-[#D2A63C]/30 bg-black/60 p-4">
            <h2 className="text-sm font-semibold text-[#E9C46A]">Gráficos TradeQuo</h2>
            <p className="text-xs text-gray-400 mt-1">
              Abre os gráficos da TradeQuo com a tua conta. Não há ligação automática à tua conta: os sinais MTM
              aparecem aqui, neste gráfico.
            </p>
            <Button asChild size="sm" className="mt-3 bg-[#D2A63C] text-black hover:bg-[#BB8525]">
              <a href={config.linkTradeQuo} target="_blank" rel="noopener noreferrer">Abrir gráficos TradeQuo</a>
            </Button>
          </div>
        )}
      </section>
    </main>
  )
}
