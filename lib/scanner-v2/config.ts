/**
 * DEFINIÇÕES DO SCANNER V2 (/scannerV2) — puro, sem rede nem base de dados.
 *
 * Guardado em `site_settings` com a chave `scanner_v2_config` (a página de edição foi removida).
 * Só afina a apresentação: não decide trades nem altera sinais.
 */

export const CHAVE_CONFIG_SCANNER_V2 = 'scanner_v2_config'

export interface ConfigScannerV2 {
  /** Símbolos que aparecem no seletor do gráfico. */
  simbolos: string[]
  /** Intervalo inicial do gráfico (minutos, ou 1D/D). */
  tfPadrao: string
  /** Intervalo de atualização dos sinais no ecrã, em segundos (15–300). */
  intervaloSinaisSegundos: number
  /** Estratégias visíveis (chaves em minúsculas). Lista vazia = todas. */
  estrategiasVisiveis: string[]
  /** Mostra o cartão de ligação à conta de gráficos TradeQuo. */
  mostrarTradeQuo: boolean
  /** Endereço dos gráficos TradeQuo (link de abertura, não é integração). */
  linkTradeQuo: string
}

export const CONFIG_SCANNER_V2_POR_DEFEITO: ConfigScannerV2 = {
  simbolos: ['XAUUSD', 'EURUSD', 'GBPUSD', 'US30', 'BTCUSD'],
  tfPadrao: '15',
  intervaloSinaisSegundos: 30,
  estrategiasVisiveis: [],
  mostrarTradeQuo: true,
  linkTradeQuo: 'https://tv.tradequo.com/',
}

const TF_VALIDOS = /^(1|3|5|15|30|60|120|240|1D|D)$/
const SIMBOLO_VALIDO = /^[A-Za-z0-9._:-]{1,32}$/
const URL_HTTPS = /^https:\/\/[^\s]{4,300}$/

/** Junta o que chegou com as definições por defeito; descarta valores inválidos sem rebentar. */
export function normalizarConfigScannerV2(entrada: unknown): ConfigScannerV2 {
  const base = CONFIG_SCANNER_V2_POR_DEFEITO
  if (!entrada || typeof entrada !== 'object') return { ...base }
  const e = entrada as Record<string, unknown>

  const simbolos = Array.isArray(e.simbolos)
    ? [...new Set(e.simbolos.map((s) => String(s).trim().toUpperCase()).filter((s) => SIMBOLO_VALIDO.test(s)))].slice(0, 40)
    : base.simbolos
  const tfPadrao = typeof e.tfPadrao === 'string' && TF_VALIDOS.test(e.tfPadrao) ? e.tfPadrao : base.tfPadrao
  const intervalo = Number(e.intervaloSinaisSegundos)
  const intervaloSinaisSegundos = Number.isFinite(intervalo) ? Math.min(300, Math.max(15, Math.round(intervalo))) : base.intervaloSinaisSegundos
  const estrategiasVisiveis = Array.isArray(e.estrategiasVisiveis)
    ? [...new Set(e.estrategiasVisiveis.map((s) => String(s).trim().toLowerCase()).filter(Boolean))].slice(0, 40)
    : base.estrategiasVisiveis
  const mostrarTradeQuo = typeof e.mostrarTradeQuo === 'boolean' ? e.mostrarTradeQuo : base.mostrarTradeQuo
  const linkTradeQuo = typeof e.linkTradeQuo === 'string' && URL_HTTPS.test(e.linkTradeQuo) ? e.linkTradeQuo : base.linkTradeQuo

  return {
    simbolos: simbolos.length ? simbolos : base.simbolos,
    tfPadrao,
    intervaloSinaisSegundos,
    estrategiasVisiveis,
    mostrarTradeQuo,
    linkTradeQuo,
  }
}

/** Um sinal aparece se a lista de estratégias estiver vazia ou se a estratégia lá estiver. */
export function estrategiaVisivel(config: ConfigScannerV2, estrategia: string | null | undefined): boolean {
  if (!config.estrategiasVisiveis.length) return true
  return !!estrategia && config.estrategiasVisiveis.includes(estrategia.trim().toLowerCase())
}
