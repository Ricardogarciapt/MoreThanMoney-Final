/**
 * Os destinos do webhook MTM (/api/webhooks/tradingview?strategy=…) que um admin pode escolher num
 * alerta do MTM Charts. É a mesma lista de `?strategy=` que o webhook conhece: cada valor leva o
 * sinal à estratégia certa (chat da app, Telegram, relays, cópias).
 *
 * Num alerta com destino «mtm», a escolha do admin grava-se em `webhook_url` como `mtm:<valor>`
 * (a coluna não serve para mais nada nesse destino). Sem escolha, vale a de omissão da estratégia.
 */
export const WEBHOOKS_MTM: Array<{ valor: string; rotulo: string }> = [
  { valor: 'defy', rotulo: 'DEFY' },
  { valor: 'premiumscanner', rotulo: 'Premium Scanner (Premium II)' },
  { valor: 'trendshot', rotulo: 'Trendshot' },
  { valor: 'goldkiller', rotulo: 'Gold Killer' },
  { valor: 'mtmscanner', rotulo: 'MTM Scanner (Forex)' },
  { valor: 'sensei', rotulo: 'Sensei' },
  { valor: 'aurum', rotulo: 'Aurum Flow (cripto)' },
  { valor: 'mtmperps', rotulo: 'MTM Perps (cripto)' },
  { valor: 'rocketnova', rotulo: 'RocketNova' },
  { valor: 'quantum', rotulo: 'Quantum' },
]

export const PREFIXO_WEBHOOK_MTM = 'mtm:'

export function webhookMtmValido(v: unknown): string | null {
  const s = String(v ?? '').trim().toLowerCase()
  return WEBHOOKS_MTM.some((w) => w.valor === s) ? s : null
}

/** A escolha gravada num alerta (`mtm:<valor>` em webhook_url), ou null. */
export function webhookMtmGravado(webhookUrl: string | null | undefined): string | null {
  const s = String(webhookUrl ?? '')
  return s.startsWith(PREFIXO_WEBHOOK_MTM) ? webhookMtmValido(s.slice(PREFIXO_WEBHOOK_MTM.length)) : null
}
