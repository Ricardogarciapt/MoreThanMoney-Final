import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { MAX_ALERTAS_POR_UTILIZADOR, eAdmin, validarAlerta } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/**
 * MTM CHARTS — os alertas do utilizador.
 *   GET  → { alertas, disparos (últimos 50), admin }
 *   POST → cria um alerta (corpo: simbolo, tf, tipo, estrategia | preco+condicao, destino, webhook_url, mensagem, uma_vez)
 */
export async function GET(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const db = getSupabaseAdmin()
  const [a, d, admin] = await Promise.all([
    db.from('mtmcharts_alertas').select('*').eq('user_id', uid).order('criado_em', { ascending: false }),
    db.from('mtmcharts_disparos').select('*').eq('user_id', uid).order('em', { ascending: false }).limit(50),
    eAdmin(db, uid),
  ])
  if (a.error) return NextResponse.json({ error: a.error.message }, { status: 500 })
  return NextResponse.json({ alertas: a.data ?? [], disparos: d.data ?? [], admin })
}

export async function POST(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const db = getSupabaseAdmin()
  const { count } = await db.from('mtmcharts_alertas').select('id', { count: 'exact', head: true }).eq('user_id', uid)
  if ((count ?? 0) >= MAX_ALERTAS_POR_UTILIZADOR) {
    return NextResponse.json({ error: `Máximo de ${MAX_ALERTAS_POR_UTILIZADOR} alertas.` }, { status: 400 })
  }
  const v = validarAlerta(corpo, await eAdmin(db, uid))
  if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
  const { data, error } = await db.from('mtmcharts_alertas').insert({ ...v.linha, user_id: uid }).select('*').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ alerta: data })
}
