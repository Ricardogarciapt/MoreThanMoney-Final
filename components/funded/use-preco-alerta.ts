"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { candidatosDeTicker } from "@/lib/mtmfunded/simulado/ordens"
import { usePrecos } from "./use-precos"

/**
 * PREÇO AO VIVO DE UM ALERTA — o mesmo fio de preços do WebTrader, em vez de um pedido de 30 em 30 s.
 *
 * 08/12 (pedido do dono: «mais feed de preços dos alertas, e rápidos»): o cartão de um sinal seguido
 * ia buscar o preço a `/api/mtm-alerts/price` (Yahoo/Binance, pedido a pedido) a cada 30 s. Agora
 * subscreve o ticker no `usePrecos`, que vem do WS do motor (ticks em dezenas de ms, a mesma fonte
 * do gráfico e do bilhete). O ticker do alerta chega com o nome do TradingView (`BINANCE:SOLUSDT`,
 * `OANDA:XAUUSD`, `US100`…): tenta-se cada candidato do catálogo e fica o primeiro com preço fresco.
 *
 * Rede de segurança: sem preço fresco do fio (símbolo fora do catálogo, motor em baixo), usa-se a
 * rota antiga — de 10 em 10 s enquanto o fio não responder, e pára assim que ele responde.
 */
export function usePrecoAlerta(
  ticker: string | null | undefined,
  recurso: () => Promise<number | null>,
): { price: number | null; loading: boolean; aoVivo: boolean } {
  const candidatos = useMemo(() => (ticker ? candidatosDeTicker(ticker).slice(0, 4) : []), [ticker])
  const { precos } = usePrecos(candidatos)
  const vivo = candidatos.map((s) => precos[s]).find((p) => p && p.fresco && (p.bid > 0 || p.ask > 0))
  const precoVivo = vivo ? (vivo.bid > 0 && vivo.ask > 0 ? (vivo.bid + vivo.ask) / 2 : vivo.bid || vivo.ask) : null

  const [precoRecurso, setPrecoRecurso] = useState<number | null>(null)
  const [aCarregar, setACarregar] = useState(true)
  const temVivo = precoVivo != null
  const recursoRef = useRef(recurso)
  recursoRef.current = recurso

  useEffect(() => {
    if (!ticker || temVivo) return
    let activo = true
    const correr = async () => {
      try {
        const p = await recursoRef.current()
        if (activo) setPrecoRecurso(typeof p === "number" ? p : null)
      } catch { /* tenta-se no próximo ciclo */ }
      finally { if (activo) setACarregar(false) }
    }
    // Dá ao fio meio segundo para responder antes de ir à rota lenta.
    const primeiro = setTimeout(correr, 500)
    const iv = setInterval(correr, 10_000)
    return () => { activo = false; clearTimeout(primeiro); clearInterval(iv) }
  }, [ticker, temVivo])

  return {
    price: precoVivo ?? precoRecurso,
    loading: !temVivo && aCarregar && precoRecurso == null,
    aoVivo: temVivo,
  }
}
