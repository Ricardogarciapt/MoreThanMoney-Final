"use client"

import { useEffect, useRef, useState } from "react"

/**
 * WIDGETS GRATUITOS DO TRADINGVIEW dentro da Janela de dados do MTM Charts (17/12, Ricardo):
 * calendário económico e screener de ações. São os embeds oficiais por script (sem conta paga);
 * só carregam quando o sub-separador abre, e o contentor limpa-se ao desmontar.
 */
function WidgetTv({ script, config }: { script: string; config: Record<string, unknown> }) {
  const caixa = useRef<HTMLDivElement>(null)
  const chave = JSON.stringify(config)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    el.innerHTML = ""
    const alvo = document.createElement("div")
    alvo.className = "tradingview-widget-container__widget"
    alvo.style.height = "100%"
    el.appendChild(alvo)
    const s = document.createElement("script")
    s.src = `https://s3.tradingview.com/external-embedding/${script}`
    s.async = true
    s.type = "text/javascript"
    s.innerHTML = chave
    el.appendChild(s)
    return () => { el.innerHTML = "" }
  }, [script, chave])
  return <div ref={caixa} data-sem-traducao className="tradingview-widget-container h-full min-h-0 w-full" />
}

const tvTema = (tema: string) => (tema === "claro" ? "light" : "dark")

export function CalendarioTv({ tema }: { tema: string }) {
  const [impacto, setImpacto] = useState<"0,1" | "1" | "-1,0,1">("0,1")
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[420px] flex-col gap-1.5">
      <div className="flex gap-1 text-[11px]">
        {([["1", "Alto impacto"], ["0,1", "Médio e alto"], ["-1,0,1", "Todos"]] as const).map(([v, r]) => (
          <button key={v} type="button" onClick={() => setImpacto(v)}
            className={`rounded border px-2 py-0.5 ${impacto === v ? "border-[var(--mc-ouro)] text-[var(--mc-ouro)]" : "border-[var(--mc-borda)] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{r}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <WidgetTv script="embed-widget-events.js" config={{
          colorTheme: tvTema(tema), isTransparent: true, width: "100%", height: "100%", locale: "pt",
          importanceFilter: impacto, countryFilter: "us,eu,gb,jp,ch,au,ca,nz,cn,de,fr,it,es,pt,br",
        }} />
      </div>
      <p className="text-[10px] text-[var(--mc-fraco)]">Calendário: TradingView. Horas no fuso do dispositivo.</p>
    </div>
  )
}

const MERCADOS = [
  ["america", "EUA"], ["portugal", "Portugal"], ["uk", "Reino Unido"], ["germany", "Alemanha"],
  ["france", "França"], ["spain", "Espanha"], ["brazil", "Brasil"], ["japan", "Japão"],
] as const

const ECRAS = [
  ["most_capitalized", "Maior capitalização"], ["volume_leaders", "Mais negociadas"], ["top_gainers", "Maiores subidas"],
  ["top_losers", "Maiores descidas"], ["ath", "Máximos históricos"], ["overbought", "Sobrecompradas"], ["oversold", "Sobrevendidas"],
] as const

const CHAVE = "mtmcharts_screener"

export function ScreenerTv({ tema }: { tema: string }) {
  const [mercado, setMercado] = useState<string>("america")
  const [ecra, setEcra] = useState<string>("most_capitalized")
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(CHAVE) || "null"); if (v?.mercado) setMercado(v.mercado); if (v?.ecra) setEcra(v.ecra) } catch { /* ok */ }
  }, [])
  const mudar = (m: string, e: string) => {
    setMercado(m); setEcra(e)
    try { localStorage.setItem(CHAVE, JSON.stringify({ mercado: m, ecra: e })) } catch { /* ok */ }
  }
  const sel = "min-w-0 flex-1 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1.5 py-1 text-[11px] text-[var(--mc-texto)]"
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[420px] flex-col gap-1.5">
      <div className="flex gap-1.5">
        <select value={mercado} onChange={(e) => mudar(e.target.value, ecra)} className={sel} aria-label="Mercado">
          {MERCADOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <select value={ecra} onChange={(e) => mudar(mercado, e.target.value)} className={sel} aria-label="Filtro">
          {ECRAS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </div>
      <div className="min-h-0 flex-1">
        <WidgetTv script="embed-widget-screener.js" config={{
          width: "100%", height: "100%", defaultColumn: "overview", defaultScreen: ecra, market: mercado,
          showToolbar: true, colorTheme: tvTema(tema), locale: "pt", isTransparent: true,
        }} />
      </div>
      <p className="text-[10px] text-[var(--mc-fraco)]">Screener: TradingView, com atraso conforme a bolsa. Conteúdo educativo, não constitui consultoria financeira.</p>
    </div>
  )
}

/**
 * 18/12 (Ricardo): os screeners do scanner-access também no MTM Charts (Janela de dados).
 * Mapa de calor de ações/ETF: o embed oficial do TradingView (S&P 500 por setor, como no scanner-access).
 */
export function HeatmapTv({ tema }: { tema: string }) {
  const [fonte, setFonte] = useState<string>("SPX500")
  const sel = "min-w-0 flex-1 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1.5 py-1 text-[11px] text-[var(--mc-texto)]"
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[420px] flex-col gap-1.5">
      <select value={fonte} onChange={(e) => setFonte(e.target.value)} className={sel} aria-label="Índice">
        {([["SPX500", "S&P 500"], ["NASDAQ100", "Nasdaq 100"], ["DAX", "DAX"], ["AllUSA", "Todas as ações dos EUA"]] as const).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
      <div className="min-h-0 flex-1">
        <WidgetTv script="embed-widget-stock-heatmap.js" config={{
          exchanges: [], dataSource: fonte, grouping: "sector", blockSize: "market_cap_basic", blockColor: "change",
          locale: "pt", colorTheme: tvTema(tema), hasTopBar: true, isDataSetEnabled: false, isZoomEnabled: true,
          hasSymbolTooltip: true, isMonoSize: false, width: "100%", height: "100%",
        }} />
      </div>
      <p className="text-[10px] text-[var(--mc-fraco)]">Mapa de calor: TradingView, com atraso conforme a bolsa. Conteúdo educativo, não constitui consultoria financeira.</p>
    </div>
  )
}

/** Bolhas cripto: o mesmo cryptobubbles.net que o scanner-access mostra. */
export function BolhasCripto() {
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[420px] flex-col gap-1.5">
      <iframe src="https://cryptobubbles.net" title="Crypto Bubbles" loading="lazy" className="min-h-0 w-full flex-1 rounded border border-[var(--mc-borda)] bg-black" />
      <p className="text-[10px] text-[var(--mc-fraco)]">Bolhas: cryptobubbles.net. Conteúdo educativo, não constitui consultoria financeira.</p>
    </div>
  )
}
