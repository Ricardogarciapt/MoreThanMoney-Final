import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/ricardogarcia/app'
import { icsDoMembro, tokenValido } from '@/lib/ricardogarcia/calendario'

export const dynamic = 'force-dynamic'

// Feed ICS do plano do membro. Só com o id e o token que a própria app mostra.
export async function GET(req: NextRequest) {
  const id = String(req.nextUrl.searchParams.get('m') || '')
  const token = String(req.nextUrl.searchParams.get('t') || '')
  if (!/^[0-9a-f-]{36}$/i.test(id) || !tokenValido(id, token)) {
    return new NextResponse('Não encontrado', { status: 404 })
  }
  const { data: m } = await db().from('rg_app_membros').select('id, criado, plano_inicio, estado').eq('id', id).maybeSingle()
  if (!m || m.estado !== 'ativo') return new NextResponse('Não encontrado', { status: 404 })
  const corpo = await icsDoMembro(m, req.nextUrl.origin)
  return new NextResponse(corpo, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="missao.ics"',
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
