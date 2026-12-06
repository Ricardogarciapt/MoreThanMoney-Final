"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { CONFIG_SCANNER_V2_POR_DEFEITO, type ConfigScannerV2 } from "@/lib/scanner-v2/config"

/**
 * DEFINIÇÕES DO SCANNER V2 — /admin/scanners. Grava por /api/admin/scanners-config (só admin).
 * Listas em texto separadas por vírgulas; o servidor normaliza tudo antes de gravar.
 */
export default function AdminScannersPage() {
  const [config, setConfig] = useState<ConfigScannerV2>(CONFIG_SCANNER_V2_POR_DEFEITO)
  const [simbolos, setSimbolos] = useState(CONFIG_SCANNER_V2_POR_DEFEITO.simbolos.join(", "))
  const [estrategias, setEstrategias] = useState("")
  const [aviso, setAviso] = useState<string | null>(null)
  const [aGravar, setAGravar] = useState(false)

  useEffect(() => {
    fetch("/api/admin/scanners-config", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j?.config) return
        setConfig(j.config)
        setSimbolos(j.config.simbolos.join(", "))
        setEstrategias(j.config.estrategiasVisiveis.join(", "))
      })
      .catch(() => setAviso("Não foi possível carregar as definições."))
  }, [])

  async function gravar() {
    setAGravar(true)
    setAviso(null)
    const corpo = {
      ...config,
      simbolos: simbolos.split(",").map((s) => s.trim()).filter(Boolean),
      estrategiasVisiveis: estrategias.split(",").map((s) => s.trim()).filter(Boolean),
    }
    try {
      const r = await fetch("/api/admin/scanners-config", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j?.error ?? "Não foi possível gravar.")
      setConfig(j.config)
      setAviso("Gravado. O /scannerV2 usa as novas definições ao atualizar.")
    } catch (e: any) {
      setAviso(e?.message ?? "Não foi possível gravar.")
    } finally {
      setAGravar(false)
    }
  }

  const campo = "w-full h-9 rounded border border-[#D2A63C]/40 bg-black px-2 text-sm text-[#F3F3E6]"

  return (
    <main className="min-h-screen bg-black p-6 text-[#F3F3E6]">
      <h1 className="text-xl font-semibold text-[#E9C46A] mb-1">Scanners · definições</h1>
      <p className="text-sm text-gray-400 mb-6">Define o que aparece no /scannerV2. Não altera sinais nem trades.</p>

      <div className="grid gap-4 max-w-xl">
        <label className="grid gap-1 text-sm">
          Símbolos do seletor (separados por vírgulas)
          <input className={campo} value={simbolos} onChange={(e) => setSimbolos(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Intervalo inicial
          <select className={campo} value={config.tfPadrao} onChange={(e) => setConfig({ ...config, tfPadrao: e.target.value })}>
            {["1", "5", "15", "30", "60", "240", "D"].map((t) => <option key={t} value={t}>{t === "D" ? "1D" : `${t} min`}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Atualizar sinais a cada (segundos, 15–300)
          <input
            type="number"
            min={15}
            max={300}
            className={campo}
            value={config.intervaloSinaisSegundos}
            onChange={(e) => setConfig({ ...config, intervaloSinaisSegundos: Number(e.target.value) })}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Estratégias visíveis (chaves, vazio = todas; ex.: premium, trendshot)
          <input className={campo} value={estrategias} onChange={(e) => setEstrategias(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={config.mostrarTradeQuo} onChange={(e) => setConfig({ ...config, mostrarTradeQuo: e.target.checked })} />
          Mostrar o cartão dos gráficos TradeQuo
        </label>
        <label className="grid gap-1 text-sm">
          Link dos gráficos TradeQuo (https)
          <input className={campo} value={config.linkTradeQuo} onChange={(e) => setConfig({ ...config, linkTradeQuo: e.target.value })} />
        </label>

        <div className="flex items-center gap-3">
          <Button onClick={gravar} disabled={aGravar} className="bg-[#D2A63C] text-black hover:bg-[#BB8525]">
            {aGravar ? "A gravar…" : "Gravar"}
          </Button>
          {aviso && <span className="text-sm text-[#E9C46A]">{aviso}</span>}
        </div>
      </div>
    </main>
  )
}
