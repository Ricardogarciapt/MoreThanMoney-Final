import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { DIAS_PARA_PREMIUM, ganhouPremium } from '@/lib/rubenpereira/advento'

export const dynamic = 'force-dynamic'

// Painel do calendário de advento do Rúben: só admin.
export async function GET(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const db = getSupabaseAdmin()
  const [{ data: inscritos }, { data: dias }, { data: recompensas }] = await Promise.all([
    db.from('advento_ruben_inscritos').select('id, nome, email, telefone, lingua, premium_ganho, criado_em').order('criado_em', { ascending: false }).limit(500),
    db.from('advento_ruben_dias').select('inscrito_id, dia, aberto_em, ia_motivo, ia_fornecedor').order('aberto_em', { ascending: false }).limit(5000),
    db.from('advento_ruben_recompensas').select('*').order('dia'),
  ])
  const porInscrito = new Map<string, number>()
  for (const d of dias || []) porInscrito.set(d.inscrito_id as string, (porInscrito.get(d.inscrito_id as string) || 0) + 1)
  const leads = (inscritos || []).map((i) => {
    const abertos = porInscrito.get(i.id as string) || 0
    return { ...i, diasAbertos: abertos, elegivelPremium: ganhouPremium(abertos) }
  })
  return NextResponse.json({
    ok: true,
    limitePremium: DIAS_PARA_PREMIUM,
    leads,
    comprovativos: (dias || []).slice(0, 300),
    recompensas: recompensas || [],
  })
}

// Edita uma recompensa (um dia). Ação «premio» marca a mensalidade Premium de quem chegou aos 80 %.
export async function PATCH(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!corpo) return NextResponse.json({ ok: false, erro: 'pedido_invalido' }, { status: 400 })
  const db = getSupabaseAdmin()

  if (corpo.acao === 'premio') {
    const id = String(corpo.inscrito_id || '')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false, erro: 'id' }, { status: 400 })
    const { count } = await db.from('advento_ruben_dias').select('dia', { count: 'exact', head: true }).eq('inscrito_id', id)
    if (!ganhouPremium(count || 0)) return NextResponse.json({ ok: false, erro: 'abaixo_de_80' }, { status: 409 })
    const { error } = await db.from('advento_ruben_inscritos').update({ premium_ganho: true }).eq('id', id)
    if (error) return NextResponse.json({ ok: false, erro: 'gravacao' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  const dia = Number(corpo.dia)
  if (!Number.isInteger(dia) || dia < 1 || dia > 25) return NextResponse.json({ ok: false, erro: 'dia' }, { status: 400 })
  const campos = ['cripto', 'oferta_pt', 'oferta_fr', 'oferta_en', 'link', 'licao_pt', 'licao_fr', 'licao_en'] as const
  const alteracao: Record<string, unknown> = { atualizado_em: new Date().toISOString() }
  for (const c of campos) if (c in corpo) alteracao[c] = corpo[c] === '' ? null : String(corpo[c]).slice(0, 1000)
  if ('ativo' in corpo) alteracao.ativo = corpo.ativo === true
  const { error } = await db.from('advento_ruben_recompensas').update(alteracao).eq('dia', dia)
  if (error) return NextResponse.json({ ok: false, erro: 'gravacao' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
