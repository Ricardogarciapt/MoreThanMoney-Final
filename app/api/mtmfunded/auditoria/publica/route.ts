import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { lerAuditoriaPorToken } from '@/lib/mtmfunded/auditoria-servidor'

export const dynamic = 'force-dynamic'

/**
 * AUDITORIA PÚBLICA EM JSON — os mesmos dados da página /mtmfunded/auditoria/<token>, para outras
 * marcas da casa (Circle Hub) desenharem a auditoria com o seu próprio aspecto, em tempo real.
 * Só sai o que a página pública já mostra (lerAuditoriaPorToken filtra). Leitura apenas; cache de 30 s.
 */
const ORIGENS = [/^https:\/\/circlehub[a-z0-9-]*\.vercel\.app$/, /^https:\/\/([a-z0-9-]+\.)?circlehub\.[a-z.]+$/, /^http:\/\/localhost(:\d+)?$/]

function cors(req: NextRequest): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return ORIGENS.some((r) => r.test(o)) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {}
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: { ...cors(req), 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } })
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? ''
  const a = await lerAuditoriaPorToken(getSupabaseAdmin(), token).catch(() => null)
  if (!a) return NextResponse.json({ error: 'não encontrada' }, { status: 404, headers: cors(req) })
  // curva reduzida (no máximo 400 pontos) para a página carregar depressa
  const c = a.metricas.curva, passo = Math.max(1, Math.ceil(c.length / 400))
  const curva = c.filter((_, i) => i % passo === 0 || i === c.length - 1)
  return NextResponse.json({ ...a, metricas: { ...a.metricas, curva } }, {
    headers: { ...cors(req), 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
  })
}
