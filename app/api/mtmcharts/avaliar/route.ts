import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { isCronAuthorized } from '@/lib/cron-auth'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { getSiteOrigin } from '@/lib/site-url'
import { avaliarAlertas } from '@/lib/mtmcharts/avaliar'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Avaliador dos alertas do MTM Charts.
 *   GET  (CRON_SECRET) → todos os alertas — é o que o VPS (mtm-vigias, tarefa mtmcharts-alertas) corre.
 *   POST (sessão)      → só os do utilizador: o botão «Avaliar agora» do ecrã.
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const r = await avaliarAlertas(getSupabaseAdmin(), { origem: getSiteOrigin() })
  return NextResponse.json({ ok: true, ...r })
}

export async function POST(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const r = await avaliarAlertas(getSupabaseAdmin(), { userId: uid, origem: getSiteOrigin() })
  return NextResponse.json({ ok: true, ...r })
}
