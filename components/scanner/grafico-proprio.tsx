"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import DesenhosGrafico from "@/components/funded/desenhos-grafico"
import { guardarDesenhos, lerDesenhos } from "@/lib/webtrader/desenhos"
import { corpoGravacao, graficosProprios, velasParaSerie } from "@/lib/webtrader/grafico-proprio-dados"

/**
 * GRÁFICO PRÓPRIO NO SCANNER — velas públicas no lightweight-charts, os desenhos do utilizador
 * (DesenhosGrafico) e gravação/leitura em user_charts pela API /api/charts. Convive com o tv.js: é
 * o modo «Os meus desenhos» do scanner, não substitui o gráfico do TradingView.
 */
export default function GraficoProprio({ symbol, tf }: { symbol: string; tf: string }) {
  const caixaRef = useRef<HTMLDivElement>(null)
  const [chart, setChart] = useState<any>(null)
  const [serie, setSerie] = useState<any>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [nome, setNome] = useState("")
  const [guardados, setGuardados] = useState<ReturnType<typeof graficosProprios>>([])
  const [versao, setVersao] = useState(0)

  // Velas + gráfico: refaz-se quando muda o símbolo ou o intervalo.
  useEffect(() => {
    let vivo = true
    let ch: any = null
    setErro(null)
    ;(async () => {
      try {
        const [LWm, r] = await Promise.all([
          import("lightweight-charts"),
          fetch(`/api/charts/velas?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(tf)}`, { cache: "no-store" }),
        ])
        if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "Sem velas para este símbolo.")
        const { velas } = await r.json()
        if (!vivo || !caixaRef.current) return
        ch = LWm.createChart(caixaRef.current, {
          autoSize: true,
          height: 520,
          layout: { background: { color: "#0b0b0b" }, textColor: "#D9D9D9" },
          grid: { vertLines: { color: "#1c1c1c" }, horzLines: { color: "#1c1c1c" } },
        })
        const s = ch.addSeries(LWm.CandlestickSeries, {
          upColor: "#26a69a", downColor: "#ef5350", borderVisible: false,
          wickUpColor: "#26a69a", wickDownColor: "#ef5350",
        })
        s.setData(velasParaSerie(velas))
        ch.timeScale().fitContent()
        setChart(ch)
        setSerie(s)
      } catch (e: any) {
        if (vivo) setErro(e?.message || "Não foi possível carregar o gráfico.")
      }
    })()
    return () => {
      vivo = false
      try { ch?.remove() } catch { /* já removido */ }
      setChart(null)
      setSerie(null)
    }
  }, [symbol, tf])

  async function atualizarLista() {
    try {
      const r = await fetch("/api/charts", { credentials: "include", cache: "no-store" })
      const j = await r.json()
      setGuardados(j?.success ? graficosProprios(j.charts ?? [], symbol) : [])
    } catch {
      setGuardados([])
    }
  }
  useEffect(() => { atualizarLista() }, [symbol])

  async function gravar() {
    setAviso(null)
    const desenhos = lerDesenhos(symbol)
    try {
      const r = await fetch("/api/charts", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpoGravacao({ nome, symbol, tf, desenhos })),
      })
      const j = await r.json()
      if (!j?.success) throw new Error(j?.error || "Não foi possível gravar.")
      setAviso(`Gravado: ${nome.trim() || "Análise"} (${desenhos.length} desenhos).`)
      setNome("")
      atualizarLista()
    } catch (e: any) {
      setAviso(e?.message || "Não foi possível gravar.")
    }
  }

  function carregar(id: string) {
    const g = guardados.find((x) => x.id === id)
    if (!g) return
    guardarDesenhos(symbol, g.desenhos)
    setVersao((v) => v + 1) // remonta os desenhos a partir do que ficou guardado
    setAviso(`Carregado: ${g.nome} (${g.desenhos.length} desenhos).`)
  }

  return (
    <div className="rounded-lg border border-[#D2A63C]/30 bg-black/60 p-3 md:p-4">
      <div className="flex flex-col md:flex-row md:items-center gap-2 mb-3">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome da análise"
          className="h-9 rounded border border-[#D2A63C]/40 bg-black px-2 text-sm text-[#F3F3E6]"
        />
        <Button size="sm" onClick={gravar} className="bg-[#D2A63C] text-black hover:bg-[#BB8525]">Gravar análise</Button>
        <select
          defaultValue=""
          onChange={(e) => carregar(e.target.value)}
          className="h-9 rounded border border-[#D2A63C]/40 bg-black px-2 text-sm text-[#F3F3E6]"
        >
          <option value="" disabled>{guardados.length ? "Carregar análise…" : "Sem análises guardadas"}</option>
          {guardados.map((g) => <option key={g.id} value={g.id}>{g.nome} · {g.tf}</option>)}
        </select>
      </div>
      {aviso && <p className="text-xs text-[#E9C46A] mb-2">{aviso}</p>}
      {erro && <p className="text-sm text-red-400 mb-2">{erro}</p>}
      <div ref={caixaRef} className="w-full" style={{ minHeight: 520 }} />
      {chart && serie && <DesenhosGrafico key={versao} chart={chart} serie={serie} symbol={symbol} />}
    </div>
  )
}
