import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { APP_ID_META, COOKIE_ESTADO, PERMISSOES_META, urlRetornoMeta } from '@/lib/meta/paginas-tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * «Ligar com o Facebook»: abre o diálogo de login da Meta com a app do Instagram da casa.
 *
 * Um clique de um admin chega: o retorno (./retorno) troca o código por um token de 60 dias e
 * guarda o token de cada Página que essa conta gere (Circle Hub, Íris, Ivy e as outras). Sem
 * colar tokens à mão, sem Graph API Explorer.
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req)
  if (guard) return guard
  const estado = randomBytes(16).toString('hex')
  const url =
    `https://www.facebook.com/v21.0/dialog/oauth?client_id=${APP_ID_META}` +
    `&redirect_uri=${encodeURIComponent(urlRetornoMeta())}` +
    `&state=${estado}&scope=${encodeURIComponent(PERMISSOES_META)}&response_type=code`
  const res = NextResponse.redirect(url)
  res.cookies.set(COOKIE_ESTADO, estado, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 })
  return res
}
