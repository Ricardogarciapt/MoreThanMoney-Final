import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { eAdmin } from '@/lib/mtmcharts/servidor'
import { MAX_SCRIPTS_POR_UTILIZADOR, validarScript } from '@/lib/mtmcharts/scripts'

export const dynamic = 'force-dynamic'

/**
 * MTM CHARTS — os scripts do utilizador (consola).
 *   GET  → { scripts (os meus, sem o código), permanentes (os que o admin abriu a todos), admin }
 *   POST → cria { nome?, codigo, origem_url?, autor?, licenca? } (+ permanente, só admin)
 */
export async function GET(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const db = getSupabaseAdmin()
  const campos = 'id, nome, tipo, origem_url, autor, licenca, permanente, criado_em, atualizado_em'
  const [s, p, admin] = await Promise.all([
    db.from('mtmcharts_scripts').select(campos).eq('user_id', uid).order('atualizado_em', { ascending: false }),
    db.from('mtmcharts_scripts').select(campos).eq('permanente', true).neq('user_id', uid).order('nome'),
    eAdmin(db, uid),
  ])
  if (s.error) return NextResponse.json({ error: s.error.message }, { status: 500 })
  return NextResponse.json({ scripts: s.data ?? [], permanentes: p.data ?? [], admin })
}

export async function POST(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const v = validarScript(corpo)
  if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
  const db = getSupabaseAdmin()
  const { count } = await db.from('mtmcharts_scripts').select('id', { count: 'exact', head: true }).eq('user_id', uid)
  if ((count ?? 0) >= MAX_SCRIPTS_POR_UTILIZADOR) return NextResponse.json({ error: `Máximo de ${MAX_SCRIPTS_POR_UTILIZADOR} scripts.` }, { status: 400 })
  const permanente = corpo.permanente === true && (await eAdmin(db, uid))
  const { data, error } = await db.from('mtmcharts_scripts').insert({ ...v.linha, permanente, user_id: uid }).select('*').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ script: data })
}
