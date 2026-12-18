/**
 * GET /api/admin/eventos — controlo de vendas do MoreThanMoney Experience (só admin).
 *
 * Junta três fontes: as encomendas gravadas pelo webhook (eventos_vendas), os bilhetes vivos do
 * Eventbrite (quando há EVENTBRITE_TOKEN) e os interessados da landing.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, requireAdmin } from '@/lib/admin-api-helpers'
import { BILHETES, EVENTO_CAPACIDADE, EVENTO_SLUG, EVENTBRITE_EVENT_ID, EVENTBRITE_URL, CUPAO_FOUNDER, EARLY_BIRD_FIM_ISO, EVENTO_INICIO_ISO } from '@/lib/eventos/experience'
import { classesDeBilhete, eventbriteLigado } from '@/lib/eventos/eventbrite'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const sb = getSupabaseAdmin()
  const [vendas, interessados, classes] = await Promise.all([
    sb.from('eventos_vendas').select('*').eq('evento', EVENTO_SLUG).order('criado_em', { ascending: false }).limit(500),
    sb.from('eventos_interessados').select('id,nome,telefone,email,bilhete_interesse,origem,consentimento,criado_em').eq('evento', EVENTO_SLUG).order('criado_em', { ascending: false }).limit(500),
    classesDeBilhete(EVENTBRITE_EVENT_ID),
  ])
  const linhas = (vendas.data ?? []).filter((v) => v.estado === 'placed')
  const porTipo: Record<string, { quantidade: number; valor: number }> = {}
  let receita = 0
  let vendidos = 0
  let comCupao = 0
  for (const v of linhas) {
    receita += Number(v.valor_bruto || 0)
    vendidos += Number(v.quantidade || 0)
    if ((v.cupao || '').toLowerCase() === CUPAO_FOUNDER.toLowerCase()) comCupao += Number(v.quantidade || 0)
    for (const b of (v.bilhetes as Array<{ tipo: string; quantidade: number; valor: number }>) ?? []) {
      porTipo[b.tipo] ??= { quantidade: 0, valor: 0 }
      porTipo[b.tipo].quantidade += b.quantidade
      porTipo[b.tipo].valor += b.valor
    }
  }
  const vendidosVivos = classes.reduce((s, c) => s + (c.quantity_sold || 0), 0)
  return NextResponse.json({
    evento: { slug: EVENTO_SLUG, capacidade: EVENTO_CAPACIDADE, inicio: EVENTO_INICIO_ISO, earlyBirdFim: EARLY_BIRD_FIM_ISO, eventbriteUrl: EVENTBRITE_URL, eventbriteId: EVENTBRITE_EVENT_ID, bilhetes: BILHETES },
    eventbriteLigado: eventbriteLigado(),
    resumo: {
      vendidos: Math.max(vendidos, vendidosVivos),
      receita,
      comCupao,
      lugaresLivres: Math.max(0, EVENTO_CAPACIDADE - Math.max(vendidos, vendidosVivos)),
      interessados: interessados.data?.length ?? 0,
    },
    porTipo,
    classes,
    vendas: vendas.data ?? [],
    interessados: interessados.data ?? [],
  })
}
