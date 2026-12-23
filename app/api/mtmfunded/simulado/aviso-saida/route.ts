import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { internalApiHeaders } from "@/lib/internal-api"
import { marcarUso } from '@/lib/rotas-uso'

export const dynamic = 'force-dynamic'

/**
 * AVISO DE SAÍDA DE UMA TRADE (09/12, pedido do Ricardo) — push ao dono quando uma trade que ele
 * abriu ou aceitou atinge a saída (SL, TP, TP parcial, stop out). Chamado pelo gatilho da base
 * (migração 298) com { positionId }.
 *
 * Não confia em nada do pedido além do id: relê a posição, só avisa se fechou há menos de 15 min por
 * um desses motivos e não veio de uma conta-mestre (origem «estrategia»), respeita o interruptor da
 * conta (funded_avisos_conta) e só avisa UMA vez por posição (funded_avisos_saida, chave primária).
 * O vocabulário é o dos desfechos dos sinais (lib/mtm-alerts/notify-outcome.ts).
 */
const MOTIVOS: Record<string, { emoji: string; nome: string }> = {
  tp: { emoji: '🎯', nome: 'Take profit atingido' },
  tp_parcial: { emoji: '🎯', nome: 'TP parcial atingido' },
  sl: { emoji: '🛑', nome: 'Stop loss atingido' },
  stop_out: { emoji: '🛑', nome: 'Stop out' },
}

export async function POST(request: NextRequest) {
  marcarUso('/api/mtmfunded/simulado/aviso-saida', 'POST')
  const corpo = (await request.json().catch(() => null)) as { positionId?: string } | null
  const id = String(corpo?.positionId ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'posição inválida' }, { status: 400 })
  const db = getSupabaseAdmin()
  const { data: p } = await db.from('funded_positions')
    .select('id, account_id, symbol, direcao, volume, preco_entrada, preco_fecho, pnl, motivo_fecho, origem, estado, fechada_em')
    .eq('id', id).maybeSingle()
  if (!p || p.estado !== 'fechada') return NextResponse.json({ ok: true, ignorado: 'não fechada' })
  const meta = MOTIVOS[String(p.motivo_fecho ?? '')]
  if (!meta || p.origem === 'estrategia') return NextResponse.json({ ok: true, ignorado: 'motivo/origem' })
  if (!p.fechada_em || Date.now() - new Date(p.fechada_em).getTime() > 15 * 60_000) return NextResponse.json({ ok: true, ignorado: 'antiga' })

  const [{ data: conta }, { data: pref }] = await Promise.all([
    db.from('mtm_trading_accounts').select('id, user_id, login').eq('id', p.account_id).maybeSingle(),
    db.from('funded_avisos_conta').select('saidas').eq('account_id', p.account_id).maybeSingle(),
  ])
  if (!conta?.user_id) return NextResponse.json({ ok: true, ignorado: 'sem dono' })
  if (pref && pref.saidas === false) return NextResponse.json({ ok: true, ignorado: 'desligado' })

  // Uma vez por posição: quem ganhar o insert avisa.
  const { error: dup } = await db.from('funded_avisos_saida').insert({ position_id: p.id })
  if (dup) return NextResponse.json({ ok: true, ignorado: 'já avisado' })

  const pnl = Number(p.pnl ?? 0)
  const valor = `${pnl >= 0 ? '+' : ''}${pnl.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`
  const lado = p.direcao === 'buy' ? 'Compra' : 'Venda'
  const origem = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.morethanmoney.pt').trim().replace(/\/+$/, '')
  const url = `/webtrader?symbol=${encodeURIComponent(String(p.symbol))}`
  try {
    await fetch(`${origem}/api/notifications/send-push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...internalApiHeaders() },
      body: JSON.stringify({
        userIds: [conta.user_id],
        title: `${meta.emoji} ${p.symbol} · ${meta.nome}`,
        body: `${lado} ${Number(p.volume)} lotes fechada a ${Number(p.preco_fecho)} · ${valor}${conta.login ? ` · conta ${conta.login}` : ''}`,
        url,
        data: { type: 'funded_saida', position_id: String(p.id), symbol: String(p.symbol), url },
        tag: `funded_saida_${p.id}`,
      }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (e) {
    console.error('[funded/aviso-saida] push falhou', (e as Error).message)
  }
  return NextResponse.json({ ok: true })
}
