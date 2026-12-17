"use client"

/**
 * TERMINAL MTM — a lógica partilhada (17/12): preço ao vivo, velas diárias, técnicos e a leitura
 * com IA. Vive aqui para servir a página /mtm-terminal e o separador «Terminal MTM» do MTM Charts
 * (que usa o gráfico do próprio MTM Charts em vez do embed do TradingView).
 */

import { useCallback, useEffect, useRef, useState } from "react"
import type { TerminalAsset, ReferenceInstrument } from "@/lib/mtm-terminal-assets"
import type { LiveQuote } from "@/lib/mtm-terminal-live"
import type { Candle } from "@/lib/mtm-terminal-technicals"

export interface Dashboard {
  verdict: { direction: "BULLISH" | "BEARISH" | "NEUTRO"; conviction: string; rationale: string }
  macro?: string[]
  news?: { headline: string; impact: "alto" | "medio" | "baixo"; source?: string }[]
  scenarios?: { kind: "bull" | "base" | "bear"; movePct: number; triggers: string }[]
  levels?: { supports: number[]; resistances: number[] }
  risks?: string[]
  recommendation?: { bias: string; timing: string; risk: string }
  grounding?: { asOf: string; price: number | null; priceSource: string; webSearch: boolean; signals: number }
}

export interface StoredAnalysis {
  dashboard: Dashboard
  generatedAt: string | null
  model: string | null
  quote: Partial<LiveQuote> | null
}

export const LIVE_POLL_MS = 3_000
const CANDLES_POLL_MS = 60_000
const GENERATE_TIMEOUT_MS = 130_000

export function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—"
  const a = Math.abs(v)
  const dp = a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 5 : 6
  return v.toLocaleString("pt-PT", { minimumFractionDigits: dp, maximumFractionDigits: dp })
}

/** Corre `fn` a cada `ms` enquanto o separador está visível; pára quando fica escondido. */
export function useVisibleInterval(fn: () => void, ms: number, deps: unknown[]) {
  const fnRef = useRef(fn)
  fnRef.current = fn
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer) return
      fnRef.current()
      timer = setInterval(() => fnRef.current(), ms)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVis = () => (document.hidden ? stop() : start())
    if (!document.hidden) start()
    document.addEventListener("visibilitychange", onVis)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps])
}

export function useNow(ms = 1_000): number {
  const [now, setNow] = useState(() => Date.now())
  useVisibleInterval(() => setNow(Date.now()), ms, [])
  return now
}

export function useLiveQuote(symbol: string) {
  const [quote, setQuote] = useState<LiveQuote | null>(null)
  const [error, setError] = useState(false)
  const current = useRef(symbol)
  const busy = useRef(false)
  useEffect(() => {
    current.current = symbol
    setQuote(null)
    setError(false)
  }, [symbol])
  useVisibleInterval(
    async () => {
      if (busy.current) return
      busy.current = true
      const sym = symbol
      try {
        const res = await fetch(`/api/mtm-terminal/live?symbol=${sym}`, { signal: AbortSignal.timeout(8_000) })
        const data = await res.json()
        if (current.current !== sym) return
        if (res.ok && data.quote) {
          setQuote(data.quote)
          setError(false)
        } else setError(true)
      } catch {
        if (current.current === sym) setError(true)
      } finally {
        busy.current = false
      }
    },
    LIVE_POLL_MS,
    [symbol],
  )
  return { quote, error }
}

/** Velas + a referência que as deu (o sameLevel é o DELA: as de reserva são reescaladas) + se já respondeu. */
export function useCandles(symbol: string) {
  const [candles, setCandles] = useState<Candle[]>([])
  const [ref, setRef] = useState<ReferenceInstrument | null>(null)
  const [loaded, setLoaded] = useState(false)
  const current = useRef(symbol)
  useEffect(() => {
    current.current = symbol
    setCandles([])
    setRef(null)
    setLoaded(false)
  }, [symbol])
  useVisibleInterval(
    async () => {
      const sym = symbol
      try {
        const res = await fetch(`/api/mtm-terminal/candles?symbol=${sym}`, { signal: AbortSignal.timeout(10_000) })
        const data = await res.json()
        if (current.current !== sym) return
        setLoaded(true)
        if (!Array.isArray(data.velas) || !data.velas.length) return
        setCandles((data.velas as number[][]).map(([t, o, h, l, c]) => ({ t, o, h, l, c })))
        if (data.ref && typeof data.ref.sameLevel === "boolean") setRef(data.ref as ReferenceInstrument)
      } catch {
        /* mantém as últimas */
        if (current.current === sym) setLoaded(true)
      }
    },
    CANDLES_POLL_MS,
    [symbol],
  )
  return { candles, ref, loaded }
}


/**
 * A análise do ativo: ao abrir/mudar mostra a guardada; só gera se ainda não houver nenhuma.
 * `generate` pede uma nova (1 por ativo a cada 5 min, regra do servidor).
 */
export function useAnaliseTerminal(selected: TerminalAsset) {
  const [analysis, setAnalysis] = useState<StoredAnalysis | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [genSeconds, setGenSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const activeSymbolRef = useRef<string>(selected.symbol)

  const generate = useCallback(async (asset: TerminalAsset) => {
    activeSymbolRef.current = asset.symbol
    setGenerating(true)
    setGenSeconds(0)
    setError(null)
    setNotice(null)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), GENERATE_TIMEOUT_MS)
    const stillActive = () => activeSymbolRef.current === asset.symbol
    try {
      const res = await fetch("/api/mtm-terminal/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ symbol: asset.symbol }),
        signal: ctrl.signal,
      })
      const type = res.headers.get("content-type") || ""
      if (!type.includes("ndjson")) {
        const data = await res.json().catch(() => ({}))
        if (!stillActive()) return
        if (data.dashboard) {
          setAnalysis({ dashboard: data.dashboard, generatedAt: data.generatedAt ?? null, model: data.model ?? null, quote: data.quote ?? null })
        }
        if (res.status === 429) setNotice(data.error || "Aguarda uns minutos antes de pedir outra análise.")
        else setError(data.error || `Falha ao gerar análise (HTTP ${res.status})`)
        return
      }
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let done = false
      let finished = false
      while (!done) {
        const chunk = await reader.read()
        done = chunk.done
        buffer += decoder.decode(chunk.value ?? new Uint8Array(), { stream: !done })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""
        for (const line of lines) {
          if (!line.trim()) continue
          let msg: Record<string, any>
          try {
            msg = JSON.parse(line)
          } catch {
            continue
          }
          if (!stillActive()) continue
          if (msg.estado === "a_gerar") setGenSeconds(Number(msg.segundos) || 0)
          else if (msg.ok === true) {
            finished = true
            setAnalysis({ dashboard: msg.dashboard, generatedAt: msg.generatedAt ?? null, model: msg.model ?? null, quote: msg.quote ?? null })
          } else if (msg.ok === false) {
            finished = true
            setError(msg.error || "Falha ao gerar a análise")
          }
        }
      }
      if (!finished && stillActive()) {
        setError("A ligação terminou sem resposta (tempo limite do servidor). Tenta novamente daqui a pouco.")
      }
    } catch (err: any) {
      if (!stillActive()) return
      setError(
        err?.name === "AbortError"
          ? "A análise demorou mais de 2 minutos e foi cancelada. Tenta novamente daqui a pouco."
          : err?.message || "Erro ao gerar análise",
      )
    } finally {
      clearTimeout(timer)
      if (stillActive()) setGenerating(false)
    }
  }, [])

  // Ao abrir / mudar de ativo: mostra a análise guardada; só gera se ainda não existir nenhuma.
  useEffect(() => {
    activeSymbolRef.current = selected.symbol
    let cancelled = false
    setAnalysis(null)
    setError(null)
    setNotice(null)
    setGenerating(false)
    const load = async () => {
      setAnalysisLoading(true)
      try {
        const res = await fetch(`/api/mtm-terminal/analyze?symbol=${selected.symbol}`, {
          credentials: "include",
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        })
        const data = await res.json().catch(() => ({}))
        if (cancelled || activeSymbolRef.current !== selected.symbol) return
        // Análises do formato antigo (sem `grounding`) podiam trazer factos inventados: não se mostram, gera-se nova.
        if (res.ok && data.cached?.dashboard?.grounding) {
          setAnalysis({
            dashboard: data.cached.dashboard,
            generatedAt: data.cached.generatedAt ?? null,
            model: data.cached.model ?? null,
            quote: data.cached.quote ?? null,
          })
          return
        }
        if (!res.ok) {
          setError(data.error || "Análise guardada indisponível agora. Os preços e níveis continuam ao vivo.")
          return
        }
      } catch {
        if (!cancelled) setError("Não foi possível carregar a análise guardada. Os preços e níveis continuam ao vivo.")
        return
      } finally {
        if (!cancelled) setAnalysisLoading(false)
      }
      if (!cancelled) generate(selected)
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.symbol])

  return { analysis, analysisLoading, generating, genSeconds, error, notice, generate }
}
