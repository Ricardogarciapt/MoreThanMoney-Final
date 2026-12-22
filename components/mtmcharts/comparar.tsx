"use client"

/**
 * «Comparar ou adicionar símbolo» do TradingView: outros símbolos em linha por cima do gráfico
 * principal, com a escala em % (como o TV faz ao comparar). As velas vêm do mesmo armazém do
 * WebTrader, por isso não há pedidos novos à corretora. Guardado no navegador.
 */
import { useEffect, useRef, useState } from "react"
import { Plus, X } from "lucide-react"
import { buscarRecentes } from "@/components/funded/armazem-velas"

const CHAVE = "mtmcharts_comparar"
const CORES = ["#F7525F", "#22AB94", "#2962FF", "#FF9800", "#AB47BC", "#00BCD4"]
const MAX = 6

function lerTf(): string {
  try { const v = JSON.parse(localStorage.getItem("mtmfunded_tfmtmcharts") || "null"); return typeof v === "string" ? v : "M15" } catch { return "M15" }
}

export default function Comparar({ obterGrafico, versao, simboloPrincipal, sugestoes, botaoClasse }: {
  obterGrafico: () => { chart: any; serie: any } | null
  versao: number
  simboloPrincipal: string
  sugestoes: string[]
  botaoClasse: string
}) {
  const [lista, setLista] = useState<string[]>([])
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState("")
  const botao = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [tf, setTf] = useState("M15")
  const series = useRef(new Map<string, any>())
  const graficoAtual = useRef<any>(null)
  const pusPercent = useRef(false)

  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(CHAVE) || "[]"); if (Array.isArray(v)) setLista(v.filter((s) => typeof s === "string").slice(0, MAX)) } catch { /* ok */ }
    setTf(lerTf())
    // O intervalo muda dentro do gráfico (sem evento): lê-se de 2 em 2 s.
    const id = setInterval(() => setTf((t) => { const n = lerTf(); return n === t ? t : n }), 2000)
    return () => clearInterval(id)
  }, [])

  const gravar = (l: string[]) => { setLista(l); try { localStorage.setItem(CHAVE, JSON.stringify(l)) } catch { /* ok */ } }

  // Séries no gráfico: cria/remove conforme a lista; refaz se o gráfico for outro (mudou o tipo).
  useEffect(() => {
    let vivo = true
    const g = obterGrafico()
    const chart = g?.chart
    if (!chart) return
    if (graficoAtual.current !== chart) { series.current.clear(); graficoAtual.current = chart }
    const LWp = import("lightweight-charts")
    const quer = new Set(lista.filter((s) => s !== simboloPrincipal))
    for (const [s, serie] of series.current) {
      if (!quer.has(s)) { try { chart.removeSeries(serie) } catch { /* ok */ } series.current.delete(s) }
    }
    try {
      if (quer.size) { chart.priceScale("right").applyOptions({ mode: 2 }); pusPercent.current = true }
      else if (pusPercent.current) { chart.priceScale("right").applyOptions({ mode: 0 }); pusPercent.current = false }
    } catch { /* ok */ }
    const carregar = async () => {
      const LW = await LWp
      for (const [i, s] of [...quer].entries()) {
        if (!vivo) return
        let serie = series.current.get(s)
        if (!serie) {
          try {
            serie = chart.addSeries(LW.LineSeries, { color: CORES[i % CORES.length], lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: s, crosshairMarkerVisible: true })
            series.current.set(s, serie)
          } catch { continue }
        }
        try {
          const r = await buscarRecentes(s, tf, 1500)
          if (!vivo) return
          serie.setData(r.velas.map((v) => ({ time: v.t, value: v.c })))
        } catch { /* símbolo sem velas: fica vazio */ }
      }
    }
    void carregar()
    const id = setInterval(() => void carregar(), 15_000)
    return () => { vivo = false; clearInterval(id) }
  }, [lista, tf, versao, simboloPrincipal]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ao desmontar, devolve o gráfico como estava.
  useEffect(() => () => {
    const chart = graficoAtual.current
    for (const serie of series.current.values()) { try { chart?.removeSeries(serie) } catch { /* ok */ } }
    series.current.clear()
    if (pusPercent.current) { try { chart?.priceScale("right").applyOptions({ mode: 0 }) } catch { /* ok */ } }
  }, [])

  const adicionar = (s: string) => {
    const x = s.trim().toUpperCase()
    if (!x || x === simboloPrincipal || lista.includes(x)) return
    gravar([...lista, x].slice(0, MAX)); setTexto("")
  }
  const filtradas = sugestoes.filter((s) => s !== simboloPrincipal && !lista.includes(s) && s.includes(texto.trim().toUpperCase())).slice(0, 12)

  return (
    <div className="relative">
      <button ref={botao} type="button" onClick={() => {
          // Menu `fixed` (22/12): o botão vive numa faixa que rola e cortava um menu `absolute`.
          const r = botao.current?.getBoundingClientRect()
          if (r) setPos({ x: Math.max(8, Math.min(r.left, window.innerWidth - 264)), y: r.bottom + 4 })
          setAberto((v) => !v)
        }} className={botaoClasse} title="Comparar ou adicionar símbolo" aria-expanded={aberto}>
        <Plus className="h-4 w-4" />
        {lista.length > 0 && <span className="rounded bg-[#D2A63C]/20 px-1 text-[10px] text-[var(--mc-ouro)]">{lista.length}</span>}
      </button>
      {aberto && (
        <div style={pos ? ({ "--cx": `${pos.x}px`, "--cy": `${pos.y}px` } as React.CSSProperties) : undefined}
          className="fixed inset-x-2 top-12 z-[950] md:inset-x-auto md:left-[var(--cx)] md:top-[var(--cy)] md:w-64 rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-2 shadow-xl">
          <p className="pb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Comparar símbolo</p>
          <form onSubmit={(e) => { e.preventDefault(); adicionar(texto) }}>
            <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: EURUSD, BTCUSD"
              className="h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-xs outline-none focus:border-[#D2A63C]/60" translate="no" />
          </form>
          {lista.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {lista.map((s, i) => (
                <span key={s} className="flex items-center gap-1 rounded bg-[var(--mc-hover)] px-1.5 py-0.5 text-[11px]" translate="no">
                  <span className="h-2 w-2 rounded-full" style={{ background: CORES[i % CORES.length] }} />{s}
                  <button type="button" onClick={() => gravar(lista.filter((x) => x !== s))} aria-label={`Tirar ${s}`} className="text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="mt-2 max-h-48 overflow-y-auto">
            {filtradas.map((s) => (
              <button key={s} type="button" onClick={() => adicionar(s)} className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-[var(--mc-hover)]" translate="no">{s}</button>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-[var(--mc-fraco)]">Com símbolos a comparar, a escala passa a % (como no TradingView).</p>
        </div>
      )}
    </div>
  )
}
