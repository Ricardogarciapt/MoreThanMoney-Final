/**
 * APAGAR UM NEGÓCIO (lead) — só o administrador (pedido do Ricardo, 23/12/2026).
 *
 * Apaga-se de vez: o negócio, o histórico e os dossiês (cascata). As tarefas abertas ficam canceladas
 * antes, para não aparecerem soltas em «Hoje»; o registo dos agentes e as conversas de WhatsApp
 * ficam, sem ligação ao negócio.
 *
 * NÃO SE APAGA o que tem dinheiro: um negócio «ganho», ou com venda ou comissão ligada, é o rasto de
 * um pagamento e das comissões da equipa. Esses dão-se por «perdido», não se apagam.
 */
import { NextRequest, NextResponse } from 'next/server'
import { exigirCapacidade } from '@/lib/backoffice-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { ehUuid } from '@/lib/backoffice-negocios'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await exigirCapacidade(request, 'bo.pipeline_proprio')
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.admin) return NextResponse.json({ error: 'Só o administrador pode apagar leads.' }, { status: 403 })

  const { id } = await params
  if (!ehUuid(id)) return NextResponse.json({ error: 'id inválido' }, { status: 400 })

  const db = getSupabaseAdmin()
  const { data: n, error } = await db.from('vendas_negocios').select('id, nome, estado').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!n) return NextResponse.json({ error: 'Negócio não encontrado.' }, { status: 404 })
  if (n.estado === 'ganho') {
    return NextResponse.json({ error: 'Um negócio ganho tem pagamento e comissões ligados: não se apaga.' }, { status: 409 })
  }

  const [vendas, comissoes] = await Promise.all([
    db.from('vendas_vendas').select('id', { count: 'exact', head: true }).eq('negocio_id', id),
    db.from('vendas_comissoes').select('id', { count: 'exact', head: true }).eq('negocio_id', id),
  ])
  if (vendas.error || comissoes.error) {
    return NextResponse.json({ error: 'Não consegui confirmar que não há vendas ligadas — não apaguei.' }, { status: 500 })
  }
  if ((vendas.count ?? 0) > 0 || (comissoes.count ?? 0) > 0) {
    return NextResponse.json({ error: 'Este negócio tem vendas ou comissões ligadas: dá-o por «perdido» em vez de apagar.' }, { status: 409 })
  }

  await db.from('vendas_tarefas').update({ estado: 'cancelada' }).eq('negocio_id', id).eq('estado', 'aberta')
  await db.from('crm_eventos_recebidos').update({ negocio_id: null }).eq('negocio_id', id)

  const { error: erroApagar } = await db.from('vendas_negocios').delete().eq('id', id)
  if (erroApagar) return NextResponse.json({ error: `Não apaguei: ${erroApagar.message}` }, { status: 500 })

  console.info(`[pipeline] negócio ${id} («${n.nome}») apagado por ${ctx.userId}`)
  return NextResponse.json({ ok: true })
}
