import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getSiteOrigin } from '@/lib/site-url'
import {
  APP_ID_META,
  CHAVE_TOKENS_PAGINAS,
  COOKIE_ESTADO,
  esquecerPaginasGuardadas,
  urlRetornoMeta,
  type PaginaGuardada,
} from '@/lib/meta/paginas-tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const GRAPH = 'https://graph.facebook.com/v21.0'

/**
 * Retorno do «Ligar com o Facebook»: código → token de utilizador → token de 60 dias → tokens de
 * Página (que não expiram). Guarda-os em site_settings e volta ao painel só com contagens: nenhum
 * token sai daqui.
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req)
  if (guard) return guard

  const volta = (q: string) => {
    const res = NextResponse.redirect(`${getSiteOrigin()}/admin/social?meta=${q}`)
    res.cookies.delete(COOKIE_ESTADO)
    return res
  }

  const code = req.nextUrl.searchParams.get('code')
  const estado = req.nextUrl.searchParams.get('state')
  if (!code || !estado || estado !== req.cookies.get(COOKIE_ESTADO)?.value) return volta('estado-invalido')

  const db = getSupabaseAdmin()
  const { data: s } = await db.from('site_settings').select('value').eq('key', 'instagram_app_secret').maybeSingle()
  const segredo = typeof s?.value === 'string' ? s.value : (s?.value as { segredo?: string } | null)?.segredo
  if (!segredo) return volta('sem-segredo')

  try {
    const r1 = await fetch(
      `${GRAPH}/oauth/access_token?client_id=${APP_ID_META}&redirect_uri=${encodeURIComponent(urlRetornoMeta())}` +
        `&client_secret=${encodeURIComponent(segredo)}&code=${encodeURIComponent(code)}`,
      { cache: 'no-store' },
    )
    const curto = (await r1.json().catch(() => ({})))?.access_token as string | undefined
    if (!curto) return volta('troca-falhou')

    const r2 = await fetch(
      `${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID_META}` +
        `&client_secret=${encodeURIComponent(segredo)}&fb_exchange_token=${encodeURIComponent(curto)}`,
      { cache: 'no-store' },
    )
    const longo = ((await r2.json().catch(() => ({})))?.access_token as string | undefined) || curto

    const r3 = await fetch(
      `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100` +
        `&access_token=${encodeURIComponent(longo)}`,
      { cache: 'no-store' },
    )
    const paginas = ((await r3.json().catch(() => ({})))?.data ?? []) as Array<{
      id: string
      name?: string
      access_token?: string
      instagram_business_account?: { id: string; username?: string }
    }>

    const { data: g } = await db.from('site_settings').select('value').eq('key', CHAVE_TOKENS_PAGINAS).maybeSingle()
    const atuais = ((typeof g?.value === 'string' ? JSON.parse(g.value) : g?.value) ?? {}) as Record<string, PaginaGuardada>
    const em = new Date().toISOString()
    let n = 0
    for (const p of paginas) {
      if (!p.id || !p.access_token) continue
      atuais[p.id] = { token: p.access_token, nome: p.name, instagram: p.instagram_business_account ?? null, em }
      n++
    }
    if (n === 0) return volta('sem-paginas')
    await db.from('site_settings').upsert(
      {
        key: CHAVE_TOKENS_PAGINAS,
        value: atuais,
        description: 'Tokens de Página (Ligar com o Facebook). Nunca devolvidos.',
        updated_at: em,
      },
      { onConflict: 'key' },
    )
    esquecerPaginasGuardadas()
    return volta(`ligado-${n}`)
  } catch {
    return volta('erro')
  }
}
