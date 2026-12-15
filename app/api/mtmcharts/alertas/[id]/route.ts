import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { eAdmin, validarAlerta } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/** PATCH → liga/desliga (só `ativo`) ou edita o alerta inteiro. DELETE → apaga. Só o dono. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const db = getSupabaseAdmin()
  let patch: Record<string, unknown>
  if (Object.keys(corpo).length === 1 && 'ativo' in corpo) {
    patch = { ativo: Boolean(corpo.ativo) }
  } else {
    const v = validarAlerta(corpo, await eAdmin(db, uid))
    if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
    // Mudar o que se vigia recomeça a referência (não dispara sinais antigos).
    patch = { ...v.linha, ultimo_sinal_t: null }
  }
  const { data, error } = await db.from('mtmcharts_alertas').update(patch).eq('id', id).eq('user_id', uid).select('*').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Alerta não encontrado.' }, { status: 404 })
  return NextResponse.json({ alerta: data })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const { error } = await getSupabaseAdmin().from('mtmcharts_alertas').delete().eq('id', id).eq('user_id', uid)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
