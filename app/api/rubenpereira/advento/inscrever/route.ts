import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { linguaValida } from '@/lib/rubenpereira/advento'

export const dynamic = 'force-dynamic'

// Entrada no calendário: nome + contacto. Cria o inscrito e o lead no CRM (origem «advento-ruben»).
export async function POST(req: NextRequest) {
  let corpo: Record<string, unknown>
  try {
    corpo = await req.json()
  } catch {
    return NextResponse.json({ ok: false, erro: 'pedido_invalido' }, { status: 400 })
  }
  const nome = String(corpo.nome || '').trim().slice(0, 120)
  const email = String(corpo.email || '').trim().toLowerCase().slice(0, 200)
  const telefone = String(corpo.telefone || '').replace(/[^\d+ ]/g, '').trim().slice(0, 30)
  const lingua = linguaValida(corpo.lingua)
  if (nome.length < 2) return NextResponse.json({ ok: false, erro: 'nome' }, { status: 400 })
  if (!email && !telefone) return NextResponse.json({ ok: false, erro: 'contacto' }, { status: 400 })
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, erro: 'email' }, { status: 400 })

  const db = getSupabaseAdmin()
  const token = randomBytes(24).toString('hex')

  // 1) Lead no CRM. Se falhar, não bloqueia o calendário: fica registado sem negócio e volta-se a ligar.
  let negocioId: string | null = null
  const { data: negocio } = await db
    .from('vendas_negocios')
    .insert({ nome, email: email || null, telefone: telefone || null, origem: 'advento-ruben', estado: 'lead' })
    .select('id')
    .maybeSingle()
  if (negocio?.id) negocioId = negocio.id as string

  // 2) Inscrito.
  const { error } = await db.from('advento_ruben_inscritos').insert({
    token,
    nome,
    email: email || null,
    telefone: telefone || null,
    lingua,
    negocio_id: negocioId,
  })
  if (error) return NextResponse.json({ ok: false, erro: 'gravacao' }, { status: 500 })

  return NextResponse.json({ ok: true, token })
}
