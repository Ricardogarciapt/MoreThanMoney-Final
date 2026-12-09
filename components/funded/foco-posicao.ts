"use client"

import { useSyncExternalStore } from "react"

/**
 * A POSIÇÃO EM FOCO — a que o trader tocou (na lista de posições ou na linha dela no gráfico).
 *
 * Um só valor para o WebTrader inteiro, fora do React (como um pequeno store): a lista escreve, os
 * gráficos (1 a 4 no PRO) lêem. Com foco, o gráfico realça as linhas dessa posição e esbate as
 * outras, e diz que se pode puxar a linha para pôr o TP/SL. Some sozinho ao fim de 20 s sem uso,
 * para o gráfico não ficar preso num realce que já ninguém está a ver.
 */

let atual: string | null = null
let temporizador: ReturnType<typeof setTimeout> | null = null
const ouvintes = new Set<() => void>()

function avisar() { for (const f of ouvintes) f() }

export function focarPosicao(id: string | null) {
  if (temporizador) { clearTimeout(temporizador); temporizador = null }
  if (id) temporizador = setTimeout(() => focarPosicao(null), 20_000)
  if (atual === id) return
  atual = id
  avisar()
}

export function useFocoPosicao(): string | null {
  return useSyncExternalStore(
    (f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } },
    () => atual,
    () => null,
  )
}
