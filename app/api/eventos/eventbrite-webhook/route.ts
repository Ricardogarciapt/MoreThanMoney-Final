/**
 * POST /api/eventos/eventbrite-webhook — o Eventbrite avisa de encomendas (order.placed,
 * order.updated, order.refunded, attendee.updated).
 *
 * O corpo traz só `api_url`; a encomenda lê-se com o nosso token na API oficial (encomendaPorUrl
 * recusa qualquer outro anfitrião). Grava em eventos_vendas — é daí que o /admin/eventos conta e
 * que a confirmação de WhatsApp («põe na agenda») sai. Responde 200 depressa: nada lento antes.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/admin-api-helpers'
import { EVENTO_SLUG } from '@/lib/eventos/experience'
import { encomendaPorUrl, resumoEncomenda } from '@/lib/eventos/eventbrite'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { api_url?: string; config?: { action?: string } }
  const acao = b.config?.action ?? ''
  if (!b.api_url) return NextResponse.json({ ok: true, ignorado: 'sem api_url' })
  if (!/\/v3\/orders\//.test(b.api_url)) return NextResponse.json({ ok: true, ignorado: acao })

  const o = await encomendaPorUrl(b.api_url)
  if (!o) return NextResponse.json({ ok: true, ignorado: 'encomenda ilegível' })

  const r = resumoEncomenda(o)
  const estado = acao === 'order.refunded' ? 'refunded' : o.status === 'deleted' || o.status === 'cancelled' ? 'cancelled' : 'placed'
  const { error } = await getSupabaseAdmin()
    .from('eventos_vendas')
    .upsert(
      {
        evento: EVENTO_SLUG,
        eventbrite_order_id: o.id,
        eventbrite_event_id: o.event_id,
        nome: o.name,
        email: o.email,
        telefone: r.telefone,
        bilhetes: r.bilhetes,
        quantidade: r.quantidade,
        valor_bruto: r.valor_bruto,
        moeda: r.moeda,
        cupao: r.cupao,
        afiliado: r.afiliado,
        estado,
        origem: 'eventbrite',
        criado_em: o.created,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: 'eventbrite_order_id' }
    )
  if (error) console.error('[eventbrite-webhook]', error.message)
  return NextResponse.json({ ok: true })
}

export async function GET() {
  return NextResponse.json({ ok: true, servico: 'eventbrite-webhook' })
}
