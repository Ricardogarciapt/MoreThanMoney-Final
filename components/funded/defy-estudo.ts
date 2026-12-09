"use client"

import { ESTUDOS_WEBTRADER } from "@/lib/scanners/estudos"
import type { ResultadoDefy } from "@/lib/estudos/defy/motor"
import type { SinalEstudo } from "./use-sinais-estudos"

const ESTUDO_DF = ESTUDOS_WEBTRADER.find((e) => e.chave === "Defy")!

/**
 * A ideia da DEFY calculada no gráfico, para o «Usar este sinal»: a última, enquanto não tocar no SL
 * nem no TP3. Leva os três alvos (as saídas parciais copiam-se com as proporções da estratégia).
 */
export function sinalDoDefy(r: ResultadoDefy | null, symbol: string): SinalEstudo | null {
  const u = r?.ultima
  if (!u || u.slTocado || u.tpTocado[2]) return null
  const s = u.sinal
  const tps = s.tps.filter((_, k) => !u.tpTocado[k])
  return {
    id: `defy-local:${symbol}:${s.t}`,
    estudo: ESTUDO_DF,
    direcao: s.direcao,
    entrada: s.entrada,
    sl: s.sl,
    tp: tps[0] ?? null,
    tps,
    em: s.t,
    ativo: true,
  }
}
