/**
 * Entrada do webhook `?strategy=Trendshot` (pedido do dono, 23/10/2026).
 *
 * Caminho próprio e curto, à parte dos gates dos outros scanners: o alerta do Trendshot traz só a
 * direcção (e o `{{close}}`), e os níveis saem de `niveisTrendshot`. Publica no chat da app
 * `sinais-trendshot` e no grupo Telegram «Ideias e sinais - Scanner TrendShot» (id canónico em
 * lib/telegram-channel-ids, env TELEGRAM_CHANNEL_TRENDSHOT sobrepõe). O acompanhamento por preço (alvos/BE/stop no chat e no Telegram) é o
 * do tracker — o canal está em CANAIS_SO_SEGUIMENTO. A entrada vai também à mestre «MTM Auto
 * Trendshot» pelo mesmo `encaminharSinalParaMestre` das outras estratégias: sem linha em
 * mestres_estrategias, ou em `sinal_modo` desligado, não abre nada (o motivo fica no registo).
 */
import { eCripto, fechoDeSessao, fimDeSemanaMercado } from '@/lib/sinais/janelas-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { grupoTelegramTrendshot } from '@/lib/telegram-seguimento'
import { normalizeSymbol } from '@/lib/mtmcopy/signal-parser'
import { velasDoSinal } from '@/lib/sinais/grafico-velas'
import { enviarGraficoTelegram, legendaDoGrafico, urlDoGraficoDoSinal } from '@/lib/sinais/grafico-publicar'
import { sendTelegramChannelPush } from '@/lib/telegram-channel-push'
import { formatarSinal } from '@/lib/sinais/formato-sinal'
import { encaminharSinalParaMestre } from '@/lib/mestres/servidor/sinal-mestre'
import {
  CANAL_TRENDSHOT,
  ESTRATEGIA_TRENDSHOT,
  direcaoTrendshot,
  niveisTrendshot,
} from '@/lib/sinais/trendshot'
import { decidirTrendshot2027, eIndiceTrendshot2027 } from '@/lib/sinais/trendshot-2027'

type Json = Record<string, unknown>

/** Janela em que o mesmo par na mesma direcção é o mesmo alerta (o TradingView repete-se). */
const JANELA_DUPLICADO_MS = 10 * 60_000

function primeiro(p: Json, nomes: string[]): unknown {
  for (const n of nomes) {
    const v = p[n]
    if (v != null && v !== '') return v
  }
  return null
}

function numero(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Preço de mercado quando o alerta não traz `{{close}}`: o último fecho da referência pública
 * (Binance/Yahoo, as mesmas velas do WebTrader). Só serve uma referência que já esteja ao nível da
 * corretora — sem âncora não se reescala, e um preço errado dá níveis errados.
 */
async function precoDeReferencia(simbolo: string, timeframe: string | null): Promise<number | null> {
  try {
    const velas = await velasDoSinal({
      ticker: simbolo,
      timeframe: timeframe ?? '15',
      direcao: 'buy',
      entry: null,
      sl: null,
      tps: [],
      emSeg: Math.floor(Date.now() / 1000),
    })
    const ultima = velas[velas.length - 1]
    if (!ultima || Date.now() / 1000 - ultima.t > 3 * 3600) return null
    return numero(ultima.c)
  } catch {
    return null
  }
}

async function janelasFechoTrendshot(): Promise<unknown> {
  try {
    const { data } = await getSupabaseAdmin().from('mtmauto_providers').select('sinais_config').eq('slug', 'mtm-auto-trendshot').maybeSingle()
    const cfg = (data?.sinais_config ?? null) as { janelasFecho?: unknown } | null
    return cfg && 'janelasFecho' in cfg ? cfg.janelasFecho : undefined
  } catch {
    return undefined
  }
}

export async function processarTrendshot(
  payloadBruto: Json,
  rawBody: string,
  query?: URLSearchParams,
): Promise<{ ok: boolean; [k: string]: unknown }> {
  const supabase = getSupabaseAdmin()
  // Par e timeframe também pelo URL (`&ticker=XAUUSD&tf=15`): os alertas do tipo «alert() function
  // call» não deixam editar a mensagem, e a mensagem do Pine só diz «Trendshot: BUY signal».
  const payload: Json = { ...payloadBruto }
  for (const [k, nomes] of [['ticker', ['ticker', 'symbol']], ['timeframe', ['tf', 'timeframe', 'interval']]] as const) {
    if (primeiro(payload, [...nomes]) != null) continue
    const v = nomes.map((n) => query?.get(n)).find((x) => x && x.trim())
    if (v) payload[k] = v.trim()
  }
  const tickerBruto = String(primeiro(payload, ['ticker', 'symbol', 'pair', 'instrument']) ?? '')
  const simbolo = normalizeSymbol(tickerBruto.split(':').pop() ?? '')
  const texto = [primeiro(payload, ['action', 'side', 'signal']), primeiro(payload, ['alert_name', 'alert', 'name']), primeiro(payload, ['message', 'comment', 'text']), rawBody]
    .map((x) => String(x ?? ''))
    .join(' ')
  const direcao = direcaoTrendshot(texto)
  const timeframe = String(primeiro(payload, ['timeframe', 'interval', 'tf']) ?? '') || null
  const precoDoAlerta = numero(primeiro(payload, ['price', 'close', 'entry']))
  const entrada = precoDoAlerta ?? (simbolo ? await precoDeReferencia(simbolo, timeframe) : null)
  if (entrada && !precoDoAlerta) payload.preco_origem = 'referencia'

  const { data: log } = await supabase
    .from('tradingview_signals')
    .insert({
      source: 'tradingview',
      ticker: tickerBruto || null,
      timeframe,
      action: direcao,
      price: entrada,
      alert_name: ESTRATEGIA_TRENDSHOT,
      raw_payload: payload,
      estrategia: 'trendshot',
      signal_kind: 'entry',
      ligacao: 'origem',
    })
    .select('id')
    .single()
  const logId = (log?.id as string | undefined) ?? null
  const falha = async (motivo: string) => {
    // 'filtered': nunca foi sinal, por isso não ocupa vaga no feed dos Alertas MTM (migração 221).
    if (logId) await supabase.from('tradingview_signals').update({ ai_error: `trendshot: ${motivo}`, trade_status: 'filtered' }).eq('id', logId)
    return { ok: true, skipped: motivo }
  }

  if (!simbolo) return falha('sem ticker — a mensagem do alerta tem de mandar "ticker":"{{ticker}}" (ou o URL &ticker=PAR)')
  if (!direcao) return falha('sem direcção (BUY/SELL)')
  if (!entrada) return falha('sem preço — o alerta tem de mandar {{close}} (e não houve referência de mercado)')

  // 19/12 (Ricardo): o Trendshot não dá sinais nos fechos das sessões (nem com o mercado fechado).
  // Cripto negoceia 24/7 e passa. Janelas ajustáveis em sinais_config.janelasFecho do mtm-auto-trendshot.
  if (!eCripto(simbolo)) {
    if (fimDeSemanaMercado(new Date())) return falha('fim de semana (mercado fechado)')
    const fecho = fechoDeSessao(new Date(), await janelasFechoTrendshot())
    if (fecho) return falha(`fecho de sessão (${fecho}) — sem entradas`)
  }

  // Mesmo par, mesma direcção, há menos de 10 min → é repetição do TradingView.
  const desde = new Date(Date.now() - JANELA_DUPLICADO_MS).toISOString()
  const { data: recentes } = await supabase
    .from('tradingview_signals')
    .select('id')
    .eq('estrategia', 'trendshot')
    .eq('action', direcao)
    .eq('chat_status', 'sent')
    .ilike('ticker', `%${simbolo.slice(0, 6)}%`)
    .gte('received_at', desde)
    .limit(1)
  if (recentes?.length) return falha('duplicado (mesmo par e direcção há <10 min)')

  const proprios = {
    sl: numero(primeiro(payload, ['sl', 'stop_loss', 'stoploss'])),
    tps: ['tp1', 'tp2', 'tp3', 'tp4'].map((k) => numero(payload[k])),
  }
  const auto = niveisTrendshot(simbolo, direcao, entrada)
  const sl = proprios.sl ?? auto.sl
  const tps = proprios.tps.every((t) => t != null) ? (proprios.tps as number[]) : [...auto.tps]

  const texto_ = formatarSinal({ estrategia: ESTRATEGIA_TRENDSHOT, simbolo, direcao, entrada, sl, tps, timeframe })

  const { data: msg, error } = await supabase
    .from('chat_messages')
    .insert({
      channel_slug: CANAL_TRENDSHOT,
      message_type: 'telegram_forward',
      content: texto_,
      telegram_sender: `📈 ${ESTRATEGIA_TRENDSHOT}`,
      user_id: null,
      ...(logId ? { image_url: urlDoGraficoDoSinal(logId) } : {}),
    })
    .select('id')
    .single()
  if (error || !msg) return falha(`chat: ${error?.message ?? 'sem id'}`)
  const chatId = msg.id as string

  let telegramMessageId: number | null = null
  const grupo = grupoTelegramTrendshot()
  const token = getMtmcopyBotToken()
  if (grupo && token) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: grupo, text: texto_, disable_web_page_preview: true }),
      })
      const j = (await res.json()) as { ok?: boolean; result?: { message_id?: number }; description?: string }
      if (j.ok && j.result?.message_id) telegramMessageId = j.result.message_id
      else console.warn('[trendshot] telegram:', j.description)
    } catch (e) {
      console.warn('[trendshot] telegram falhou:', e instanceof Error ? e.message : String(e))
    }
  }
  if (telegramMessageId) await supabase.from('chat_messages').update({ telegram_message_id: telegramMessageId }).eq('id', chatId)
  if (logId) {
    // A coluna `tp` só guarda o TP1: o gráfico lê os quatro alvos do payload.
    payload.tp1 = tps[0]; payload.tp2 = tps[1]; payload.tp3 = tps[2]; payload.tp4 = tps[3]; payload.sl = sl; payload.entry = entrada
    await supabase.from('tradingview_signals').update({ raw_payload: payload, chart_image_url: urlDoGraficoDoSinal(logId) }).eq('id', logId)
  }
  if (telegramMessageId && grupo && token && logId) {
    await enviarGraficoTelegram(token, grupo, urlDoGraficoDoSinal(logId, { png: true }), legendaDoGrafico(ESTRATEGIA_TRENDSHOT, simbolo, timeframe), telegramMessageId)
  }
  if (logId) {
    await supabase
      .from('tradingview_signals')
      .update({
        sl,
        tp: tps[0],
        chat_status: 'sent',
        chat_message_id: chatId,
        telegram_status: telegramMessageId ? 'sent' : grupo ? 'failed' : 'skipped',
        telegram_chat_id: grupo,
        telegram_message_id: telegramMessageId,
        processed_at: new Date().toISOString(),
      })
      .eq('id', logId)
  }
  await sendTelegramChannelPush({ slug: CANAL_TRENDSHOT, content: texto_, chatMessageId: chatId }).catch(() => undefined)

  // Mestre: a publicação já saiu; uma falha aqui fica escrita e não parte o webhook.
  let mestre: string | null = null
  try {
    const m = await encaminharSinalParaMestre({ fonte: 'trendshot', symbol: simbolo, direcao, entrada, sl, tps, externalRef: String(logId ?? '') })
    mestre = m.modo === 'desligado' ? null : m.modo
    if (m.motivo && logId) await supabase.from('tradingview_signals').update({ ai_error: `mestre trendshot: ${m.motivo}`.slice(0, 300) }).eq('id', logId)
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e)
    console.error('[trendshot] mestre:', motivo)
    if (logId) await supabase.from('tradingview_signals').update({ ai_error: `mestre trendshot: erro ao encaminhar: ${motivo}`.slice(0, 300) }).eq('id', logId)
  }
  const teste2027 = await encaminharTrendshot2027(simbolo, direcao, entrada, logId)
  return { ok: true, estrategia: 'trendshot', simbolo, direcao, entrada, sl, tps, chatId, telegram: !!telegramMessageId, mestre, teste2027 }
}

/**
 * Trendshot 2027 (teste, 11/12): o mesmo alerta, com os filtros de lib/sinais/trendshot-2027. Nunca
 * parte o webhook nem mexe no sinal publicado; o motivo de não abrir fica em `mestres_sinais`
 * (pelo encaminhar) ou no log, com prefixo «2027».
 */
async function encaminharTrendshot2027(simbolo: string, direcao: 'buy' | 'sell', entrada: number, logId: string | null): Promise<string> {
  if (!eIndiceTrendshot2027(simbolo)) return 'fora (não é índice)'
  const supabase = getSupabaseAdmin()
  const anotar = async (txt: string) => {
    if (!logId) return
    const { data } = await supabase.from('tradingview_signals').select('raw_payload').eq('id', logId).maybeSingle()
    const raw = ((data?.raw_payload as Json | null) ?? {}) as Json
    await supabase.from('tradingview_signals').update({ raw_payload: { ...raw, teste_2027: txt.slice(0, 300) } }).eq('id', logId)
  }
  try {
    const emSeg = Math.floor(Date.now() / 1000)
    const base = { ticker: simbolo, direcao, entry: entrada, sl: null, tps: [] as number[], emSeg }
    const [velasH4, velasM15] = await Promise.all([
      velasDoSinal({ ...base, timeframe: '240', historico: 220 }).catch(() => []),
      velasDoSinal({ ...base, timeframe: '15' }).catch(() => []),
    ])
    const agora = emSeg + 60
    const d = decidirTrendshot2027({
      simbolo, direcao, entrada,
      velasH4: velasH4.filter((v) => v.t <= agora),
      velasM15: velasM15.filter((v) => v.t <= agora),
    })
    if (!d.abre) {
      await anotar(`não abriu: ${d.motivo}`)
      return d.motivo
    }
    const m = await encaminharSinalParaMestre({ fonte: 'trendshot2027', symbol: simbolo, direcao, entrada, sl: d.sl, tps: [...d.tps], externalRef: String(logId ?? '') })
    const txt = `${m.modo}${m.motivo ? `: ${m.motivo}` : ''} · stop ${d.stopPontos} pts (ATR ${d.atr}) · EMA200 H4 ${d.ema200}`
    await anotar(txt)
    return txt
  } catch (e) {
    const motivo = `erro: ${e instanceof Error ? e.message : String(e)}`
    console.error('[trendshot 2027]', motivo)
    await anotar(motivo).catch(() => undefined)
    return motivo
  }
}
