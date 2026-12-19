/** Puro: sem base, sem rede. Usado pelos webhooks do Premium II e do Trendshot. */

/**
 * PEDIDO DO RICARDO (19/12/2026):
 *  · «O MTM Auto Premium não deve dar sinais ao fim de semana.» No sábado 19/12 o Premium II publicou
 *    14 sinais de XAUUSD (o TradingView continua a correr o indicador com o mercado fechado).
 *  · «O Trendshot não dá sinais nos fechos das sessões.» Os índices (US30, NAS100, SP500) disparavam
 *    à volta do fecho de Nova Iorque, da pausa diária e da reabertura, onde quase tudo acabava descartado.
 *
 * Fim de semana do ouro/forex: sexta 17:00 → domingo 18:00, hora de Nova Iorque (fecho e reabertura
 * da semana cambial; acompanha a hora de verão sozinho). Cripto negoceia 24/7 e não é afectada.
 */

export type JanelaFecho = { tz: string; de: string; ate: string; nome: string }

/**
 * Fechos de sessão sem entradas do Trendshot. Ajusta-se sem deploy em
 * `mtmauto_providers.sinais_config.janelasFecho` do mtm-auto-trendshot ([] desliga o filtro).
 */
export const JANELAS_FECHO_OMISSAO: JanelaFecho[] = [
  { tz: 'Europe/London', de: '16:00', ate: '16:45', nome: 'fecho de Londres' },
  { tz: 'America/New_York', de: '15:45', ate: '18:15', nome: 'fecho de Nova Iorque, pausa diária e reabertura' },
]

/** Dia da semana (0=Dom) e minutos do dia num fuso. null se o Intl falhar. */
export function horaNoFuso(at: Date, tz: string): { dia: number; hm: number } | null {
  try {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(at)
    const v = (t: string) => partes.find((p) => p.type === t)?.value ?? ''
    const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(v('weekday'))
    const h = Number(v('hour')), m = Number(v('minute'))
    if (dia < 0 || !Number.isFinite(h) || !Number.isFinite(m)) return null
    return { dia, hm: (h % 24) * 60 + m }
  } catch {
    return null
  }
}

function minutos(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim())
  if (!m) return null
  const h = Number(m[1]), mi = Number(m[2])
  return h <= 23 && mi <= 59 ? h * 60 + mi : null
}

/** Ouro/forex/índices fechados para o fim de semana (sexta 17:00 → domingo 18:00, Nova Iorque)? */
export function fimDeSemanaMercado(at: Date): boolean {
  const ny = horaNoFuso(at, 'America/New_York')
  if (!ny) return false
  if (ny.dia === 6) return true
  if (ny.dia === 5) return ny.hm >= 17 * 60
  if (ny.dia === 0) return ny.hm < 18 * 60
  return false
}

/** Cripto (24/7) não tem fim de semana nem fechos de sessão. */
export function eCripto(simbolo: string): boolean {
  const s = (simbolo || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /BTC|ETH|SOL|XRP|DOGE|USDT|PERP|BNB|ADA|AVAX|LINK|LTC|BCH|DOT|MATIC|ARB|SUI|TIA|NEAR/.test(s)
}

/** Nome do fecho de sessão em que `at` cai, ou null. `janelas` inválido usa a omissão. */
export function fechoDeSessao(at: Date, janelas?: unknown): string | null {
  const lista: JanelaFecho[] = Array.isArray(janelas)
    ? janelas.filter((j): j is JanelaFecho => !!j && typeof j === 'object' && typeof (j as JanelaFecho).tz === 'string')
    : JANELAS_FECHO_OMISSAO
  for (const j of lista) {
    const de = minutos(j.de), ate = minutos(j.ate)
    const agora = horaNoFuso(at, j.tz)
    if (de == null || ate == null || !agora) continue
    // Sábado trata-se à parte (fim de semana); o domingo conta, por causa da reabertura de NY.
    if (agora.dia === 6) continue
    const dentro = de <= ate ? agora.hm >= de && agora.hm < ate : agora.hm >= de || agora.hm < ate
    if (dentro) return j.nome || `${j.de}–${j.ate} ${j.tz}`
  }
  return null
}
