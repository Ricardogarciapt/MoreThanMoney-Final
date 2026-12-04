import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { BUCKET_VIDEOS } from '@/lib/cursos/ugc'

export const dynamic = 'force-dynamic'

/**
 * Só admin. Devolve links de envio assinados (válidos ~2 h) para pôr os vídeos das aulas do curso UGC
 * no balde PRIVADO `cursos-ugc`. POST { caminhos: ['pt/essencial-01.mp4', …] } (máx. 60, só pt|en/<id>.mp4).
 * Os vídeos nunca ficam públicos: a sala do curso assina um link de leitura por visita.
 */
export async function POST(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const b = (await req.json().catch(() => ({}))) as { caminhos?: unknown }
  const caminhos = Array.isArray(b.caminhos) ? b.caminhos.map(String).slice(0, 60) : []
  if (!caminhos.length || caminhos.some((c) => !/^(pt|en)\/[a-z0-9-]+\.mp4$/.test(c))) {
    return NextResponse.json({ ok: false, erro: 'caminhos inválidos (pt|en/<aula>.mp4)' }, { status: 400 })
  }
  const st = getSupabaseAdmin().storage.from(BUCKET_VIDEOS)
  const links: { caminho: string; url: string }[] = []
  for (const c of caminhos) {
    const { data, error } = await st.createSignedUploadUrl(c, { upsert: true })
    if (error || !data) return NextResponse.json({ ok: false, erro: `${c}: ${error?.message ?? 'sem link'}` }, { status: 502 })
    links.push({ caminho: c, url: data.signedUrl })
  }
  return NextResponse.json({ ok: true, links })
}
