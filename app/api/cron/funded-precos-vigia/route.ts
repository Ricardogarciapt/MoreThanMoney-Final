import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/cron-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getMarketQuotes } from '@/lib/mtmcopy/metaapi'
import { CANONICAL_PREMIUM_ACCOUNT_ID } from '@/lib/mtmcopy/provider-constants'
import { contaInexistente } from '@/lib/mtmcopy/metaapi-inexistentes'
import { isMarketOpen } from '@/lib/mtmcopy/market-hours'
import { sendTelegramChannelMessage } from '@/lib/mtmcopy/telegram-bot'
import { ehCriptoSeguida, simboloListavel } from '@/lib/cripto-seguida'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * VIGIA DO FEED DE PREÇOS DO MTM FUNDED — os preços têm de estar SEMPRE funcionais.
 *
 * O feed principal é o funded-motor no VPS. Quando ele pára (crash, egress da Supabase, VPS em
 * baixo — aconteceu tudo isto a 2026-09-19/20), o WebTrader congela e nenhum sinal abre. Este
 * cron corre a cada minuto na Vercel, um caminho FÍSICO diferente do VPS:
 *
 *  · feed fresco (tick < 90s em símbolo de mercado aberto) → não faz NADA (zero custo MetaApi);
 *  · feed parado → puxa cotações pelo MetaApi (uma ligação RPC, todos os símbolos ativos com
 *    mercado aberto) e escreve funded_precos — modo degradado a ~1 tick/min, mas o WebTrader
 *    mexe, os SL/TP têm preço e os sinais abrem;
 *  · avisa o admin por Telegram na PRIMEIRA falha e no regresso (dedup em site_settings).
 *
 * Conta MetaApi das cotações: FUNDED_VIGIA_METAAPI_ACCOUNT ou a mestre Premium (sempre deployed).
 */
const FLAG = 'funded_precos_vigia'
const ADMIN_CHAT = () => process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || '1446687230'

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const db = getSupabaseAdmin()
  try {
    /**
     * Frescura POR SÍMBOLO, não a do mais fresco de todos.
     *
     * 25/09: este vigia esteve 4h20 calado enquanto TODO o forex estava parado, porque o ouro e o
     * BTC (Binance, 24/7) continuavam a tiquetaquear e o tick mais fresco dizia «motor vivo». Não
     * era o motor que estava em baixo: eram as três fontes de forex ao mesmo tempo (terminal do
     * conector pendurado no limite de 100 gráficos do MT5, Yahoo a devolver 429 à VPS, MetaApi
     * desligada por decisão). Um feed «vivo» com metade dos símbolos congelados é um feed avariado,
     * e o webtrader mostrava preços de 5 minutos como se fossem de agora.
     *
     * Regra: conta-se quantos símbolos de MERCADO ABERTO estão velhos. Basta um para o vigia agir —
     * o modo degradado escreve todos e não faz mal a quem já estava fresco.
     */
    const { data: ticks } = await db.from('funded_precos').select('symbol, em').limit(400)
    const agora = Date.now()
    const IDADE_MAX_MS = 90_000
    /**
     * As cripto que o sistema deixou de seguir (lib/cripto-seguida.ts) não contam como feed parado.
     *
     * A linha delas fica na base com o último preço e nunca mais envelhece por tick novo — e como
     * o cripto está sempre «de mercado aberto», sem esta excepção o vigia veria 55 símbolos
     * congelados para sempre, avisava o admin e ficava em modo degradado a gastar MetaApi a vida
     * toda. Um símbolo que ninguém segue não é um símbolo avariado.
     */
    const { data: criptoCatalogo } = await db.from('funded_symbols').select('symbol').eq('classe', 'cripto').eq('ativo', true).limit(200)
    const largados = new Set((criptoCatalogo ?? []).map((s) => String(s.symbol)).filter((s) => !ehCriptoSeguida(s)))
    /**
     * SAÚDE DO CONECTOR MT5 — vigiada à parte, TODOS os minutos, mesmo com a base «fresca».
     *
     * 28/09: o conector esteve 16 h mudo (idadeP50 do pulso a 59M ms) sem um único aviso, porque
     * os recursos (TradeLocker/Yahoo/âncora do ouro) mantinham a base abaixo dos 90 s — mas as
     * ABERTURAS exigem ≤5 s e recusavam «sem preço ao vivo» às mãos-cheias. Base fresca não prova
     * conector vivo; o pulso do motor prova.
     */
    const CONECTOR_MUDO_MS = 2 * 60_000
    const FLAG_CONECTOR = 'funded_conector_vigia'
    try {
      const { data: pulso } = await db.from('servicos_pulso').select('em, estado').eq('servico', 'mtm-funded-motor').maybeSingle()
      const pulsoFresco = pulso && agora - Date.parse(String(pulso.em)) < 3 * 60_000
      const c = (pulso?.estado as { conectorMt5?: { ligada?: boolean; idadeP50Ms?: number | null; terminais?: number } } | null)?.conectorMt5
      // Só com o forex aberto: ao fim de semana o terminal cala-se de propósito. (08/12: a idade passou
      // a ser de janela rodante — antes ficava presa nos primeiros ticks e esta vigia nunca disparava.)
      const conectorMudo = Boolean(pulsoFresco && c && c.ligada && isMarketOpen('EURUSD').open &&
        (c.idadeP50Ms == null || c.idadeP50Ms > CONECTOR_MUDO_MS))
      const { data: flagC } = await db.from('site_settings').select('value').eq('key', FLAG_CONECTOR).maybeSingle()
      const alertadoC = Boolean((flagC?.value as { alertado_em?: string } | null)?.alertado_em)
      if (conectorMudo && !alertadoC) {
        await db.from('site_settings').upsert({ key: FLAG_CONECTOR, value: { alertado_em: new Date().toISOString() } }, { onConflict: 'key' })
        const h = c?.idadeP50Ms ? (c.idadeP50Ms / 60_000).toFixed(0) : '?'
        await sendTelegramChannelMessage(
          ADMIN_CHAT(),
          `🟠 MTM Funded: o CONECTOR MT5 está mudo (último tick há ${h} min; ${c?.terminais ?? '?'} terminal).\n` +
            `O motor está bom — é o terminal MT5 do VPS que parou de escrever ticks (EA MTMConector).\n` +
            `Reabrir o terminal, confirmar ligação à corretora e AutoTrading LIGADO; cuidado com o limite de 100 gráficos (25/09).\n` +
            `Até lá as aberturas dependem dos recursos (TL/Yahoo/âncora) e recusam «sem preço ao vivo» com frequência.`,
        ).catch(() => undefined)
      } else if (!conectorMudo && alertadoC) {
        await db.from('site_settings').delete().eq('key', FLAG_CONECTOR)
        await sendTelegramChannelMessage(ADMIN_CHAT(), '✅ MTM Funded: o conector MT5 voltou a entregar ticks frescos.').catch(() => undefined)
      }
    } catch {
      // vigia do conector nunca pode partir o vigia dos preços
    }

    const vigiados = (ticks ?? []).filter((t) => !largados.has(String(t.symbol)) && isMarketOpen(String(t.symbol)).open)
    const velhos = vigiados.filter((t) => agora - Date.parse(String(t.em)) > IDADE_MAX_MS)
    // A idade a REPORTAR é a do pior símbolo aberto (era a do melhor — o que escondia o problema).
    const idadeMs = velhos.length
      ? Math.max(...velhos.map((t) => agora - Date.parse(String(t.em))))
      : 0
    const congelados = velhos.map((t) => String(t.symbol)).sort()
    const { data: flag } = await db.from('site_settings').select('value').eq('key', FLAG).maybeSingle()
    const alertado = Boolean((flag?.value as { alertado_em?: string } | null)?.alertado_em)

    if (!velhos.length) {
      if (alertado) {
        await db.from('site_settings').delete().eq('key', FLAG)
        await sendTelegramChannelMessage(ADMIN_CHAT(), '✅ MTM Funded: o feed de preços do motor voltou — vigia de novo em espera.').catch(() => undefined)
      }
      return NextResponse.json({ ok: true, motor: 'vivo', simbolosAbertos: vigiados.length })
    }

    // O ALERTA sai PRIMEIRO — as cotações podem falhar ou esgotar o tempo (se a própria MetaApi
    // estiver em baixo, como a 21/09, é garantido), e um vigia que morre calado não vigia nada.
    if (!alertado) {
      await db.from('site_settings').upsert({ key: FLAG, value: { alertado_em: new Date().toISOString() } }, { onConflict: 'key' })
      const min = Number.isFinite(idadeMs) ? Math.round(idadeMs / 60_000) : '?'
      // Dizer QUAIS congelaram: «o feed parou» mandava reiniciar o motor, e a 25/09 o motor estava
      // bom — o que faltava era a fonte de uma classe. A lista aponta logo para a fonte certa.
      const amostra = congelados.slice(0, 12).join(', ') + (congelados.length > 12 ? ` (+${congelados.length - 12})` : '')
      await sendTelegramChannelMessage(
        ADMIN_CHAT(),
        `🚨 MTM Funded: ${congelados.length} de ${vigiados.length} símbolos de mercado ABERTO com preço parado (o pior há ${min} min).\n` +
          `Congelados: ${amostra}\n` +
          `O vigia da Vercel vai tentar modo degradado via MetaApi (~1 tick/min).\n` +
          `Se for só uma classe (ex.: forex), o motor está bom — é a FONTE dessa classe que caiu:\n` +
          `· forex/ouro pelo terminal MT5: sudo systemctl restart mtm-conector-terminal (e ver «open charts limit reached» no diário)\n` +
          `· motor todo em baixo: sudo systemctl restart mtm-funded-motor`,
      ).catch(() => undefined)
    }

    // Cotações com TETO de tempo: a ligação RPC tem retries de 55s cada — sem teto, a função
    // morre aos 60s (504) sem escrever nada.
    const { data: simbolos } = await db.from('funded_symbols').select('symbol, classe').eq('ativo', true).order('ordem').limit(25)
    // Pelo mesmo motivo de cima: o modo degradado não gasta cotações a escrever cripto que o
    // sistema já não segue — seriam linhas novas na base para ninguém.
    const abertos = (simbolos ?? []).filter((s) => simboloListavel(String(s.symbol), String(s.classe))).map((s) => String(s.symbol)).filter((s) => isMarketOpen(s).open)
    const conta = process.env.FUNDED_VIGIA_METAAPI_ACCOUNT?.trim() || CANONICAL_PREMIUM_ACCOUNT_ID
    // Conta apagada na MetaApi (a 530d2e07 desde 04/11): nem tentar — ia só repetir o erro a cada
    // minuto (924 linhas de log/dia). Segue directo para a Binance; forex fica à espera do motor.
    const contaViva = !(await contaInexistente(conta))
    const quotes = !contaViva || !abertos.length ? {} as Record<string, { bid: number; ask: number }> : await Promise.race([
      getMarketQuotes(conta, abertos),
      new Promise<Record<string, { bid: number; ask: number }>>((res) => setTimeout(() => res({}), 40_000)),
    ])
    // Cripto que a MetaApi não deu vem da Binance (REST público, sem chave) — com a MetaApi E o
    // VPS em baixo ao mesmo tempo (2026-09-21), BTC/ETH continuam vivos no site.
    const CRIPTO_BINANCE: Record<string, string> = { BTCUSD: 'BTCUSDT', ETHUSD: 'ETHUSDT' }
    const emFalta = Object.entries(CRIPTO_BINANCE).filter(([canon]) => abertos.includes(canon) && !quotes[canon])
    if (emFalta.length) {
      try {
        const r = await fetch(
          `https://api.binance.com/api/v3/ticker/bookTicker?symbols=${encodeURIComponent(JSON.stringify(emFalta.map(([, b]) => b)))}`,
          { cache: 'no-store', signal: AbortSignal.timeout(8000) },
        )
        const lista = (await r.json()) as Array<{ symbol: string; bidPrice: string; askPrice: string }>
        for (const [canon, binance] of emFalta) {
          const t = Array.isArray(lista) ? lista.find((x) => x.symbol === binance) : null
          const bid = Number(t?.bidPrice), ask = Number(t?.askPrice)
          if (bid > 0 && ask > 0) quotes[canon] = { bid, ask }
        }
      } catch {
        // Binance indisponível não estraga o resto da corrida
      }
    }
    const linhas = Object.entries(quotes).map(([symbol, q]) => ({ symbol, bid: q.bid, ask: q.ask, em: new Date().toISOString() }))
    let escritos = 0
    if (linhas.length) {
      const { error } = await db.from('funded_precos').upsert(linhas, { onConflict: 'symbol' })
      if (!error) escritos = linhas.length
    }
    return NextResponse.json({ ok: true, motor: 'parado', metaapi: contaViva ? conta : null, idadeSeg: Number.isFinite(idadeMs) ? Math.round(idadeMs / 1000) : null, congelados, simbolosAbertos: abertos.length, escritos })
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'erro' }, { status: 500 })
  }
}
