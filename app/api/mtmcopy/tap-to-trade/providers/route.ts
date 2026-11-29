import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getSignalSourcesConfig } from '@/lib/mtmcopy/signal-sources-config'
import { normalizeProviderRoutes } from '@/lib/mtmcopy/provider-routes'
import { mtmStrategyPublicLabel } from '@/lib/mtmcopy/provider-constants'
import { appChannelsForRoute, rotuloCanalT2T, tapToTradeEnabledChannels } from '@/lib/mtmcopy/tap-to-trade-channels'

export const dynamic = 'force-dynamic'


const supabase = getSupabaseAdmin()

async function authed(request: NextRequest): Promise<boolean> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return false
  const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))
  return !!user
}

/** Providers/estratégias ativas no Tap to Trade + canais de chat associados. */
export async function GET(request: NextRequest) {
  if (!(await authed(request))) {
    return NextResponse.json({ error: 'Autenticação necessária' }, { status: 401 })
  }

  let routes: ReturnType<typeof normalizeProviderRoutes> = []
  try {
    const config = await getSignalSourcesConfig()
    routes = normalizeProviderRoutes(config)
  } catch (e) {
    return NextResponse.json({ providers: [], channels: [], error: e instanceof Error ? e.message : 'erro' })
  }

  // Só o interruptor do T2T manda, como em tapToTradeEnabledChannels: uma estratégia com a cópia
  // automática pausada (enabled=false) pode continuar no Tap to Trade — ex.: GoldKiller (26/10).
  const active = routes.filter((r) => r.tap_to_trade === true)

  const channelSet = new Set<string>()
  // Fontes sem conta provedora nossa (as «Ideias de Forex», por exemplo): dão botão na app, mas
  // não há posição nossa por trás — quem abre é o cliente. Ver `t2t_extra_channels`.
  let extras: string[] = []
  try {
    const cfg = await getSignalSourcesConfig()
    extras = (cfg.t2t_extra_channels ?? []).map((c) => String(c).trim()).filter(Boolean)
    for (const ch of extras) channelSet.add(ch)
  } catch {
    /* sem extras */
  }
  // Mesma lista que a aceitação usa (tapToTradeEnabledChannels): inclui as estratégias ACTIVAS do
  // MTM Auto (canaisDasEstrategiasActivas), que esta rota não via. Sem isto, com as rotas com
  // tap_to_trade=false, o mtm-auto recebia canais vazios e o /sinais ficava sem sinais T2T.
  const canaisDaLista = await tapToTradeEnabledChannels()
  if (canaisDaLista) for (const ch of canaisDaLista) channelSet.add(ch)
  const providers = active.map((r) => {
    // inclui rotas custom (sem sender_channel) via app_channel / fallback genérico
    for (const ch of appChannelsForRoute(r)) channelSet.add(ch)
    return {
      label: (r.label ?? r.tag ?? '').trim() || mtmStrategyPublicLabel(r.strategy_id),
      strategy: mtmStrategyPublicLabel(r.strategy_id),
      sender_channel: r.sender_channel ?? null,
    }
  })

  // Sensei: só as ideias ACTIVADAS (= trades que abrem na conta provider + aparecem
  // no chat) são elegíveis para T2T → melhora a qualidade dos sinais.
  let senseiSignalIds: string[] = []
  if (channelSet.has('sensei-scanner')) {
    const { data: ideas } = await supabase
      .from('sensei_trade_ideas')
      .select('chat_message_id')
      .eq('status', 'activated')
      .not('chat_message_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(60)
    senseiSignalIds = (ideas ?? [])
      .map((i) => i.chat_message_id as string | null)
      .filter((id): id is string => !!id)
  }

  const providersComExtras = [
    ...providers,
    ...extras.map((ch) => ({
      label: rotuloCanalT2T(ch),
      strategy: rotuloCanalT2T(ch),
      sender_channel: ch,
    })),
  ]

  return NextResponse.json({
    providers: providersComExtras,
    channels: [...channelSet],
    senseiSignalIds,
    enabled: providersComExtras.length > 0,
  })
}
