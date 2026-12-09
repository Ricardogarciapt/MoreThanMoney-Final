import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { ErroOrdem, autorizarConta } from '@/lib/mtmfunded/simulado/execucao'

export const dynamic = 'force-dynamic'

/**
 * HISTÓRICO POR PERÍODO — o filtro do separador «Histórico» do WebTrader (09/12, pedido do Ricardo:
 * último dia, última semana, último mês…). O estado da conta só traz as últimas 100 partes fechadas;
 * aqui lê-se o período pedido, até 1 000 partes, com as mesmas regras (sem as anuladas por erro).
 *
 * GET ?accountId=&dias=1|7|30|90|365 — leitura: dono ou sessão da conta (master ou investor).
 */
const DIAS = new Set([1, 7, 30, 90, 365])

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const { conta } = await autorizarConta(request, sp.get('accountId') ?? '')
    const dias = Number(sp.get('dias'))
    if (!DIAS.has(dias)) return NextResponse.json({ error: 'período inválido' }, { status: 400 })
    const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
    const { data, error } = await getSupabaseAdmin().from('funded_positions').select('*')
      .eq('account_id', (conta as { id: string }).id).eq('estado', 'fechada')
      .or('fora_estatisticas.is.null,fora_estatisticas.neq.anulada_erro')
      .gte('fechada_em', desde)
      .order('fechada_em', { ascending: false }).limit(1000)
    if (error) throw error
    return NextResponse.json({ historico: data ?? [], limite: (data?.length ?? 0) >= 1000 }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof ErroOrdem) return NextResponse.json({ error: e.message }, { status: e.status })
    console.error('[funded/historico]', e)
    return NextResponse.json({ error: 'erro interno' }, { status: 500 })
  }
}
