import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/cron-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { fetchLinkPreview } from '@/lib/link-preview-fetch'
import { backfillLinkPreviews } from '@/lib/social/link-preview'
import { correrCicloSkool } from '@/lib/skool/ciclo'
import { renovarSeNecessario } from '@/lib/skool/login'
import { correrCanaisYoutube } from '@/lib/social/canais-youtube'
import { correrBomDiaAida, bomDiaSkool } from '@/lib/aida/bom-dia'
import { correrInteracaoAida } from '@/lib/aida/interacao'

/**
 * Backfill das thumbnails de link nos posts do feed (pedido do dono a 05/10/2026).
 * Olha para os últimos 200 posts com URL e sem `link_preview` e trata no máximo 20 por
 * corrida (de hora a hora) — rate limit para não martelar sites alheios nem esgotar o
 * tempo da função. Também apanha posts cujo site estava em baixo na hora da publicação.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  try {
    const resultado = await backfillLinkPreviews(getSupabaseAdmin(), fetchLinkPreview, {
      janela: 200,
      maximo: 20,
    })
    // AIDA na app PRIMEIRO (09/12): é rápida e não pode ficar à espera do Skool nem do YouTube,
    // que podem gastar o tempo todo da função. Bom dia às 07h; interação das 9h às 21h.
    const bomDia = await correrBomDiaAida(getSupabaseAdmin())
    const interacao = await correrInteracaoAida(getSupabaseAdmin())
    // Ciclo do Skool encadeado aqui (vercel.json no tecto de 100 crons). Nunca deixa cair o backfill.
    await renovarSeNecessario().catch(() => null)
    const skool = await correrCicloSkool().catch((e) => ({ ok: false, erro: e instanceof Error ? e.message : String(e) }))
    // Canais de YouTube curados → feed da app (24/11). Erro nunca derruba o backfill nem o Skool.
    const canaisYoutube = await correrCanaisYoutube(getSupabaseAdmin()).catch((e) => [{ erro: e instanceof Error ? e.message : String(e) }])
    // Bom dia no Skool (das 7h às 11h, até conseguir). Nunca derruba o resto.
    const bomDiaNoSkool = await bomDiaSkool(getSupabaseAdmin())
    // Estado da AIDA à vista (09/12): sem isto as falhas passavam semanas sem ninguém dar por elas.
    const aida = { em: new Date().toISOString(), bomDia, bomDiaNoSkool, interacao }
    console.log('[aida]', JSON.stringify(aida))
    await getSupabaseAdmin().from('site_settings').upsert({ key: 'aida_estado', value: aida }, { onConflict: 'key' }).then(() => null, () => null)
    return NextResponse.json({ ok: true, ...resultado, skool, canaisYoutube, bomDia, bomDiaNoSkool, interacao })
  } catch (e) {
    console.error('[cron/social-link-preview]', e)
    return NextResponse.json({ error: 'Erro no backfill' }, { status: 500 })
  }
}
