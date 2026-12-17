/**
 * RESULTADO DE UM SINAL GRÁTIS DO CIRCLE HUB — a posição real que esse sinal abriu numa conta da casa.
 *
 * 17/12/2026, Ricardo: no canal «Circle Hub · Free Signals» saem 3 sinais grátis por sessão e, quando a
 * trade fecha, publica-se o recorte do histórico da conta MTM Funded que a abriu, com o PNL (em valor).
 * Nada de mensagens de fecho soltas a entupir o canal.
 *
 * Onde se procura a posição, por ordem:
 *  1. `funded_sinal_posicoes.chat_message_id = <id do sinal>` numa conta com `conta_real_casa` (a conta
 *     «Todos os sinais» liga cada posição à mensagem que a abriu);
 *  2. a conta de auditoria da estratégia (as mesmas da página circlhub.online/audit), pelo símbolo, pela
 *     direção e pela hora (a posição nasce segundos depois da mensagem).
 *
 * O resultado é LÍQUIDO e soma a mãe e as filhas (parciais), a mesma convenção de
 * `lib/mtmfunded/historico-parciais.ts`. Só se dá por fechada quando a RAIZ fechou.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

/** Contas de auditoria por estratégia (tokens em funded_auditoria_links; ver memória circlehub-bot-detalhes). */
export const CONTA_AUDITORIA: Record<string, string> = {
  defy: 'fb601d58-a07e-4d0d-9d4c-9506d3e815e6',
  'premium-ii': '2487160e-8490-4b35-b7ec-47e5eade9fad',
  trendshot: '6bdb9247-5afd-49fe-a994-7979fa283ea4',
}

export interface ParteResultado {
  volume: number
  preco: number | null
  resultado: number
  motivo: string | null
  quando: string | null
}

export interface ResultadoTrade {
  estado: 'aberta' | 'fechada' | 'sem_posicao'
  positionId?: string
  conta?: string // login mascarado (••0739)
  symbol?: string
  direcao?: 'buy' | 'sell'
  volume?: number
  entrada?: number
  abertaEm?: string
  fechadaEm?: string | null
  partes?: ParteResultado[]
  resultado?: number // líquido, na moeda da conta (USD)
  saldoInicial?: number
  percentagem?: number | null
}

const SIM: Record<string, string> = { COMPRA: 'buy', BUY: 'buy', VENDA: 'sell', SELL: 'sell' }

/** «🔴 XAUUSD · VENDA» → { symbol: 'XAUUSD', direcao: 'sell' } */
export function lerCabecalho(conteudo: string): { symbol: string; direcao: 'buy' | 'sell' } | null {
  const l1 = String(conteudo || '').split('\n')[0] || ''
  const m = l1.match(/([A-Z0-9.]{3,})\s*·\s*(COMPRA|VENDA|BUY|SELL)/)
  if (!m) return null
  return { symbol: m[1], direcao: SIM[m[2]] as 'buy' | 'sell' }
}

const liquido = (p: { pnl: unknown; swap: unknown; comissao: unknown }) =>
  Number(p.pnl ?? 0) + Number(p.swap ?? 0) - Number(p.comissao ?? 0)

const mascarar = (login: unknown) => {
  const s = String(login ?? '')
  return s.length > 4 ? `••${s.slice(-4)}` : s
}

export async function resultadoDoSinal(chatMessageId: string, estrategia?: string | null): Promise<ResultadoTrade> {
  const sb = getSupabaseAdmin()
  const { data: msg } = await sb
    .from('chat_messages')
    .select('id, channel_slug, content, created_at')
    .eq('id', chatMessageId)
    .maybeSingle()
  if (!msg) return { estado: 'sem_posicao' }
  const est = estrategia || String(msg.channel_slug || '').replace(/^sinais-/, '')
  const cab = lerCabecalho(String(msg.content))

  // 1. ligação direta, numa conta real da casa
  let positionId: string | null = null
  const { data: diretas } = await sb
    .from('funded_sinal_posicoes')
    .select('funded_position_id, account_id, mtm_trading_accounts!inner(conta_real_casa)')
    .eq('chat_message_id', chatMessageId)
    .not('funded_position_id', 'is', null)
    .eq('mtm_trading_accounts.conta_real_casa', true)
    .limit(1)
  if (diretas?.[0]?.funded_position_id) positionId = String(diretas[0].funded_position_id)

  // 2. conta de auditoria da estratégia, por símbolo + direção + hora
  if (!positionId && cab && CONTA_AUDITORIA[est]) {
    const t0 = new Date(new Date(msg.created_at).getTime() - 60_000).toISOString()
    const t1 = new Date(new Date(msg.created_at).getTime() + 10 * 60_000).toISOString()
    const { data: cand } = await sb
      .from('funded_sinal_posicoes')
      .select('funded_position_id, created_at')
      .eq('account_id', CONTA_AUDITORIA[est])
      .eq('symbol', cab.symbol)
      .eq('direcao', cab.direcao)
      .gte('created_at', t0)
      .lte('created_at', t1)
      .not('funded_position_id', 'is', null)
      .order('created_at', { ascending: true })
      .limit(1)
    if (cand?.[0]?.funded_position_id) positionId = String(cand[0].funded_position_id)
  }
  if (!positionId) return { estado: 'sem_posicao', symbol: cab?.symbol, direcao: cab?.direcao }

  const { data: mae } = await sb
    .from('funded_positions')
    .select('id, account_id, symbol, direcao, volume, volume_inicial, preco_entrada, preco_fecho, pnl, swap, comissao, motivo_fecho, estado, aberta_em, fechada_em')
    .eq('id', positionId)
    .maybeSingle()
  if (!mae) return { estado: 'sem_posicao' }
  const { data: filhas } = await sb
    .from('funded_positions')
    .select('volume, preco_fecho, pnl, swap, comissao, motivo_fecho, estado, fechada_em')
    .eq('mae_id', positionId)
    .order('fechada_em', { ascending: true })
  const { data: conta } = await sb
    .from('mtm_trading_accounts')
    .select('mt5_login, saldo_inicial')
    .eq('id', mae.account_id)
    .maybeSingle()

  const partes: ParteResultado[] = [...(filhas ?? []), ...(mae.estado === 'fechada' ? [mae] : [])]
    .filter((p) => p.estado === 'fechada')
    .map((p) => ({
      volume: Number(p.volume ?? 0),
      preco: p.preco_fecho == null ? null : Number(p.preco_fecho),
      resultado: Math.round(liquido(p) * 100) / 100,
      motivo: p.motivo_fecho ?? null,
      quando: p.fechada_em ?? null,
    }))
  const resultado = Math.round(partes.reduce((a, p) => a + p.resultado, 0) * 100) / 100
  const saldoInicial = Number(conta?.saldo_inicial ?? 0) || undefined
  return {
    estado: mae.estado === 'fechada' ? 'fechada' : 'aberta',
    positionId,
    conta: mascarar(conta?.mt5_login),
    symbol: String(mae.symbol),
    direcao: mae.direcao === 'sell' ? 'sell' : 'buy',
    volume: Number(mae.volume_inicial ?? mae.volume ?? 0),
    entrada: Number(mae.preco_entrada),
    abertaEm: mae.aberta_em,
    fechadaEm: mae.fechada_em,
    partes,
    resultado,
    saldoInicial,
    percentagem: saldoInicial ? Math.round((resultado / saldoInicial) * 10000) / 100 : null,
  }
}
