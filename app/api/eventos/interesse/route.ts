/**
 * POST /api/eventos/interesse — formulário curto da landing /eventos.
 *
 * Quem ainda não compra deixa nome + WhatsApp para saber o LOCAL quando for anunciado e o fim do
 * Early Bird. Só grava; o contacto por WhatsApp sai pelo caminho de consentimento da casa e só
 * com `consentimento=true` (a caixa da landing, desmarcada por omissão).
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, checkRateLimit, sanitizeString, isValidEmail } from '@/lib/admin-api-helpers'
import { EVENTO_SLUG } from '@/lib/eventos/experience'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'anon'
  if (!checkRateLimit(`eventos-interesse:${ip}`, 5, 60_000).allowed) {
    return NextResponse.json({ ok: false, erro: 'Demasiados pedidos. Tenta daqui a um minuto.' }, { status: 429 })
  }
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const nome = sanitizeString(String(b.nome ?? '')).slice(0, 120)
  const telefone = String(b.telefone ?? '').replace(/[^\d+]/g, '').slice(0, 20)
  const email = String(b.email ?? '').trim().toLowerCase().slice(0, 160)
  if (!nome || (telefone.replace(/\D/g, '').length < 9 && !isValidEmail(email))) {
    return NextResponse.json({ ok: false, erro: 'Deixa o teu nome e um WhatsApp ou email válido.' }, { status: 400 })
  }
  const utm = typeof b.utm === 'object' && b.utm ? b.utm : null
  const { error } = await getSupabaseAdmin().from('eventos_interessados').insert({
    evento: EVENTO_SLUG,
    nome,
    telefone: telefone || null,
    email: isValidEmail(email) ? email : null,
    bilhete_interesse: sanitizeString(String(b.bilhete ?? '')).slice(0, 40) || null,
    origem: sanitizeString(String(b.origem ?? 'landing')).slice(0, 60),
    utm,
    consentimento: b.consentimento === true,
  })
  if (error) {
    console.error('[eventos/interesse]', error.message)
    return NextResponse.json({ ok: false, erro: 'Não foi possível guardar. Tenta outra vez.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
