import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { eAdmin, validarAlerta, membroDoPedido } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/**
 * PATCH → liga/desliga (só `ativo`) ou edita o alerta inteiro. DELETE → apaga.
 * Só o dono; os alertas da casa (destino «mtm») podem ser geridos por qualquer admin.
 */
async function podeMexer(db: ReturnType<typeof getSupabaseAdmin>, id: string, uid: string, admin: boolean): Promise<boolean> {
  const { data } = await db.from('mtmcharts_alertas').select('user_id, destino').eq('id', id).maybeSingle()
  const x = data as { user_id?: string; destino?: string } | null
  return !!x && (x.user_id === uid || (admin && x.destino === 'mtm'))
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const db = getSupabaseAdmin()
  const admin = await eAdmin(db, uid)
  if (!(await podeMexer(db, id, uid, admin))) return NextResponse.json({ error: 'Alerta não encontrado.' }, { status: 404 })
  let patch: Record<string, unknown>
  if (Object.keys(corpo).length === 1 && 'ativo' in corpo) {
    patch = { ativo: Boolean(corpo.ativo) }
  } else {
    const v = validarAlerta(corpo, admin)
    if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
    // Mudar o que se vigia recomeça a referência (não dispara sinais antigos).
    patch = { ...v.linha, ultimo_sinal_t: null }
  }
  const { data, error } = await db.from('mtmcharts_alertas').update(patch).eq('id', id).select('*').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Alerta não encontrado.' }, { status: 404 })
  return NextResponse.json({ alerta: data })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const db = getSupabaseAdmin()
  if (!(await podeMexer(db, id, uid, await eAdmin(db, uid)))) return NextResponse.json({ error: 'Alerta não encontrado.' }, { status: 404 })
  const { error } = await db.from('mtmcharts_alertas').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
