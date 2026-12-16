import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { MAX_ALERTAS_POR_UTILIZADOR, eAdmin, validarAlerta, membroDoPedido } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/**
 * MTM CHARTS — os alertas do utilizador.
 *   GET  → { alertas, disparos (últimos 50), admin }
 *   POST → cria um alerta (corpo: simbolo, tf, tipo, estrategia | preco+condicao, destino, webhook_url, mensagem, uma_vez)
 */
export async function GET(request: NextRequest) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const db = getSupabaseAdmin()
  const admin = await eAdmin(db, uid)
  // Os alertas da CASA (destino «mtm»: alimentam o webhook dos sinais, o MTM Alerts e as apps) são só
  // dos admins: todos os admins veem-nos e gerem-nos; um membro nunca os vê, nem os próprios disparos.
  const [a, d] = admin
    ? await Promise.all([
      db.from('mtmcharts_alertas').select('*').or(`user_id.eq.${uid},destino.eq.mtm`).order('criado_em', { ascending: false }),
      db.from('mtmcharts_disparos').select('*').or(`user_id.eq.${uid},destino.eq.mtm`).order('em', { ascending: false }).limit(80),
    ])
    : await Promise.all([
      db.from('mtmcharts_alertas').select('*').eq('user_id', uid).neq('destino', 'mtm').order('criado_em', { ascending: false }),
      db.from('mtmcharts_disparos').select('*').eq('user_id', uid).neq('destino', 'mtm').order('em', { ascending: false }).limit(50),
    ])
  if (a.error) return NextResponse.json({ error: a.error.message }, { status: 500 })
  const alertas = (a.data ?? []).map((x: { destino?: string; user_id?: string }) => ({ ...x, casa: x.destino === 'mtm', meu: x.user_id === uid }))
  return NextResponse.json({ alertas, disparos: d.data ?? [], admin })
}

export async function POST(request: NextRequest) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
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
  if (error) {
    // Migração 305 ainda por aplicar: as condições novas e a expiração precisam dela.
    const falta = /preco2|expira_em|condicao_check/.test(error.message)
    return NextResponse.json({ error: falta ? 'Esta condição precisa de uma atualização da base que ainda não foi aplicada. Usa «Cruza» por agora.' : error.message }, { status: falta ? 503 : 500 })
  }
  return NextResponse.json({ alerta: data })
}
