"use client"

import { useEffect, useMemo, useState } from "react"
import { authHeaders } from "@/lib/auth-token"
import { scannerKeyFromStrategy } from "@/lib/mtm-alerts/scanners"
import { candidatosDeTicker } from "@/lib/mtmfunded/simulado/ordens"
import { ESTUDOS_WEBTRADER, type ChaveEstudoWebtrader, type EstudoWebtrader } from "@/lib/scanners/estudos"

/**
 * OS SINAIS DOS ESTUDOS MTM PARA O SÍMBOLO DO GRÁFICO.
 *
 * O gráfico de negociação (o nosso ou a biblioteca do TradingView) não corre scripts Pine — só o
 * widget gratuito os corre. Mas o que interessa ao trader são os SINAIS que esses estudos deram, e
 * esses já estão na base de dados: o webhook do TradingView grava-os em `tradingview_signals` e
 * /api/mtm-alerts normaliza-os (entrada, SL, TPs, estratégia, estado). É a mesma fonte dos alertas
 * da app, por isso uma seta no gráfico é sempre um alerta que o trader também recebeu.
 *
 * O ticker do alerta (OANDA:XAUUSD, XAUUSD.s…) passa pelo mesmo `candidatosDeTicker` do webhook
 * antes de se comparar com o símbolo do catálogo.
 *
 * Precisa de sessão MTM (os alertas são de membros); quem entrou só com login+password da conta
 * simulada não vê sinais — e também não tem estudos permitidos.
 */

export interface SinalEstudo {
  id: string
  estudo: EstudoWebtrader
  direcao: "buy" | "sell"
  entrada: number | null
  sl: number | null
  tp: number | null
  /** Todos os alvos do sinal, por ordem (TP1, TP2, TP3…). `tp` é o primeiro. */
  tps?: number[]
  em: number // unix s
  ativo: boolean
  /** Temporalidade em que o sinal foi validado (segundos); null = desconhecida. */
  tfSeg?: number | null
}

/** «5», «15», «60», «240», «D», «W» (TradingView) → segundos. */
export function segDoTfAlerta(tf: unknown): number | null {
  const t = String(tf ?? "").trim().toUpperCase().replace(/^M(?=\d)/, "")
  if (!t) return null
  if (/^\d+$/.test(t)) return Number(t) * 60
  if (t === "D" || t === "1D") return 86_400
  if (t === "W" || t === "1W") return 604_800
  const h = t.match(/^H(\d+)$/) ?? t.match(/^(\d+)H$/)
  return h ? Number(h[1]) * 3600 : null
}

const REFRESCO_MS = 60_000

export function useSinaisEstudos(symbol: string | null, ativos: ChaveEstudoWebtrader[], tfSeg?: number) {
  const [brutos, setBrutos] = useState<any[]>([])
  const ligado = ativos.length > 0 && Boolean(symbol)

  useEffect(() => {
    if (!ligado || !symbol) { setBrutos([]); return }
    let vivo = true
    const correr = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return
      try {
        // Só as estratégias ligadas: sem este filtro, os sinais de alto volume do mesmo símbolo
        // (Sensei, Premium…) empurravam os da Defy e da Aurum Flow para fora dos últimos 60.
        const chaves = ESTUDOS_WEBTRADER.filter((e) => ativos.includes(e.chave)).map((e) => e.alerta).join(",")
        const r = await fetch(`/api/mtm-alerts?symbol=${encodeURIComponent(symbol)}&limit=100&estrategia=${encodeURIComponent(chaves)}`, {
          credentials: "include", cache: "no-store", headers: await authHeaders(),
        })
        if (!r.ok) return
        const d = await r.json()
        if (vivo) setBrutos(Array.isArray(d.alerts) ? d.alerts : [])
      } catch { /* sem sinais — o gráfico continua */ }
    }
    correr()
    const iv = setInterval(correr, REFRESCO_MS)
    return () => { vivo = false; clearInterval(iv) }
  }, [symbol, ligado, ativos.join(",")]) // eslint-disable-line react-hooks/exhaustive-deps

  const todos = useMemo<SinalEstudo[]>(() => {
    if (!symbol) return []
    const out: SinalEstudo[] = []
    for (const a of brutos) {
      if (a?.direction !== "buy" && a?.direction !== "sell") continue
      if (!candidatosDeTicker(String(a.ticker ?? a.tvSymbol ?? "")).includes(symbol)) continue
      const chaveAlerta = scannerKeyFromStrategy(a.strategy ?? a.alertName)
      const estudo = ESTUDOS_WEBTRADER.find((e) => e.alerta === chaveAlerta)
      if (!estudo || !ativos.includes(estudo.chave)) continue
      const em = Math.floor(new Date(a.createdAt).getTime() / 1000)
      if (!Number.isFinite(em)) continue
      const estado = String(a.tradeStatus ?? "active")
      out.push({
        id: String(a.id), estudo, direcao: a.direction,
        entrada: typeof a.entry === "number" ? a.entry : null,
        sl: typeof a.stopLoss === "number" ? a.stopLoss : null,
        tp: Array.isArray(a.takeProfits) && typeof a.takeProfits[0] === "number" ? a.takeProfits[0] : null,
        tps: Array.isArray(a.takeProfits) ? a.takeProfits.filter((x: unknown): x is number => typeof x === "number" && Number.isFinite(x)) : undefined,
        em, ativo: estado === "active" || estado === "pending",
        tfSeg: segDoTfAlerta(a.timeframe),
      })
    }
    return out.sort((x, y) => x.em - y.em)
  }, [brutos, symbol, ativos])

  // Cada sinal desenha-se na temporalidade em que foi validado (pedido do Ricardo, 09/12): um sinal
  // da Defy de 5m não aparece no gráfico de 1h. Os de temporalidade desconhecida aparecem sempre.
  const sinaisDoTf = useMemo(
    () => (tfSeg ? todos.filter((s) => s.tfSeg == null || s.tfSeg === tfSeg) : todos),
    [todos, tfSeg],
  )
  // Temporalidades onde HÁ sinais deste símbolo, para o gráfico sugerir a mudança.
  const tfsComSinais = useMemo(
    () => Array.from(new Set(todos.map((s) => s.tfSeg).filter((x): x is number => x != null))).sort((a, b) => a - b),
    [todos],
  )

  // O sinal «em jogo»: o mais recente ainda activo — é esse que ganha linhas e o botão «Usar este sinal».
  const ultimoAtivo = useMemo(() => [...sinaisDoTf].reverse().find((s) => s.ativo && s.entrada != null) ?? null, [sinaisDoTf])

  return { sinais: sinaisDoTf, ultimoAtivo, tfsComSinais }
}
