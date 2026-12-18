/**
 * Alertas «Qualquer chamada alert()» (Any alert() function call do TradingView) sobre o Pine
 * ORIGINAL das estratégias e indicadores MTM. O servidor corre o mesmo Pine que desenha o gráfico e
 * dispara uma vez por cada alert() da última vela fechada, com a MENSAGEM do alert() tal e qual — é
 * esse texto que o TradingView manda ao webhook, por isso o webhook fica em sincronia.
 * Codificação em mtmcharts_alertas.estrategia: `casa:<Chave do PINE_CASA>`.
 */
import { PINE_CASA, NOME_TV, INDICADORES_CASA } from './pine-casa'
import { ESTRATEGIAS_CHARTS } from './estrategias'

export const PREFIXO_CASA = 'casa:'

/** A estratégia do motor TS (chave minúscula) → o Pine original. */
export const PINE_DA_ESTRATEGIA: Record<string, string> = {
  defy: 'Defy', rocketnova: 'RocketNova', trendshot: 'TrendShot', premiumscanner: 'PremiumScanner',
  goldkiller: 'Goldkiller', mtmscanner: 'MTMScanner', sensei: 'Sensei',
}

const WEBHOOK_SO_PINE: Record<string, string> = { AurumFlow: 'aurum' }

/**
 * Pine cujo alert() já sai no formato do webhook, mesmo quando o motor TS não sai. O Sensei manda o
 * JSON do «MTM Sensei X» (state ENTRY/SL/BE…), que o webhook lê com ?strategy=sensei — igual ao
 * alerta que estava no TradingView (PEPPERSTONE:XAUUSD 15m, «Any alert() function call»).
 */
const WEBHOOK_DO_PINE: Record<string, string> = { Sensei: 'sensei' }

export const eAlertaCasa = (s: string | null | undefined) => Boolean(s?.startsWith(PREFIXO_CASA))
export function chaveCasa(s: string | null | undefined): string | null {
  if (!eAlertaCasa(s)) return null
  const k = String(s).slice(PREFIXO_CASA.length)
  return k in PINE_CASA ? k : null
}

/** ?strategy= do webhook MTM para este Pine (null = o webhook ainda não o conhece). */
export function webhookDaCasa(chave: string): string | null {
  if (WEBHOOK_DO_PINE[chave]) return WEBHOOK_DO_PINE[chave]
  const est = Object.entries(PINE_DA_ESTRATEGIA).find(([, p]) => p === chave)?.[0]
  if (est) return ESTRATEGIAS_CHARTS.find((e) => e.chave === est)?.webhook ?? null
  // Sem motor TS próprio, mas com webhook no pipeline (o mesmo ?strategy= dos alertas do TradingView).
  return WEBHOOK_SO_PINE[chave] ?? null
}

export function nomeCasa(chave: string): string {
  return NOME_TV[chave] ?? INDICADORES_CASA.find((i) => i.chave === chave)?.nome ?? chave
}

/** Para o formulário: todos os Pine MTM, estratégias primeiro. */
export const OPCOES_CASA: Array<{ chave: string; nome: string }> = Object.keys(PINE_CASA).map((k) => ({ chave: k, nome: nomeCasa(k) }))
