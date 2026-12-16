import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { validarScript } from '@/lib/mtmcharts/scripts'
import { eAdmin } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/**
 * GET → o script com o código (o dono, ou qualquer um se for «permanente»).
 * PATCH → grava { nome?, codigo, origem_url? }; `permanente` só um admin muda. DELETE → apaga. Só o dono.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const { data, error } = await getSupabaseAdmin().from('mtmcharts_scripts').select('*').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || (data.user_id !== uid && !data.permanente)) return NextResponse.json({ error: 'Script não encontrado.' }, { status: 404 })
  const meu = data.user_id === uid
  // A fonte de um script da casa (sem origem no TradingView) não sai para quem não é o dono:
  // os clientes usam-no pelo motor, como os estudos MTM. Os importados open-source vêm com o código.
  if (!meu && !data.origem_url) return NextResponse.json({ script: { ...data, codigo: null, fechado: true, meu } })
  return NextResponse.json({ script: { ...data, meu } })
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const db = getSupabaseAdmin()
  let patch: Record<string, unknown>
  if (Object.keys(corpo).length === 1 && 'permanente' in corpo) {
    if (!(await eAdmin(db, uid))) return NextResponse.json({ error: 'Só um administrador torna um script permanente.' }, { status: 403 })
    patch = { permanente: Boolean(corpo.permanente) }
  } else {
    const v = validarScript(corpo)
    if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
    patch = { ...v.linha, atualizado_em: new Date().toISOString() }
  }
  const { data, error } = await db.from('mtmcharts_scripts')
    .update(patch).eq('id', id).eq('user_id', uid).select('*').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Script não encontrado.' }, { status: 404 })
  return NextResponse.json({ script: data })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const { error } = await getSupabaseAdmin().from('mtmcharts_scripts').delete().eq('id', id).eq('user_id', uid)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
