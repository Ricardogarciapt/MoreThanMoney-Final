/**
 * MTM CHARTS — ONDE AVISA UM ALERTA (as «Notificações» do TradingView, 16/12 pedido do Ricardo).
 *
 *  · app    → sino da app MTM System e do site (tabela notifications)
 *  · push   → notificação no telemóvel / browser (Firebase, a mesma do resto do ecossistema)
 *  · popup  → janela no ecrã do MTM Charts quando está aberto
 *  · som    → toque no MTM Charts quando está aberto
 *  · email  → email para a conta
 * O webhook é à parte (destino url/mtm) e pode ir junto com qualquer destes, como no TradingView.
 *
 * Fica por alerta na chave sincronizada `mtmcharts_notificar` do espaço de trabalho (JSON
 * { idDoAlerta: Canais }), para não precisar de colunas novas. Sem entrada = CANAIS_OMISSAO.
 */
export interface Canais { app: boolean; push: boolean; popup: boolean; som: boolean; email: boolean }

export const CANAIS_OMISSAO: Canais = { app: true, push: true, popup: true, som: true, email: false }
export const CHAVE_NOTIFICAR = 'mtmcharts_notificar'

export const ROTULO_CANAL: Record<keyof Canais, string> = {
  app: 'Notificação na app (sino)',
  push: 'Push no telemóvel (MTM System)',
  popup: 'Pop-up no ecrã',
  som: 'Tocar som',
  email: 'Enviar email',
}

export function limparCanais(v: unknown): Canais {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const c = { ...CANAIS_OMISSAO }
  for (const k of Object.keys(c) as Array<keyof Canais>) if (typeof o[k] === 'boolean') c[k] = o[k] as boolean
  return c
}

/** O mapa { id: Canais } guardado no espaço de trabalho (texto JSON). */
export function lerMapaCanais(texto: unknown): Record<string, Canais> {
  if (typeof texto !== 'string') return {}
  try {
    const o = JSON.parse(texto) as Record<string, unknown>
    const out: Record<string, Canais> = {}
    for (const [k, v] of Object.entries(o ?? {})) out[k] = limparCanais(v)
    return out
  } catch { return {} }
}

export function canaisDoAlerta(mapa: Record<string, Canais>, id: string): Canais {
  return mapa[id] ?? CANAIS_OMISSAO
}
