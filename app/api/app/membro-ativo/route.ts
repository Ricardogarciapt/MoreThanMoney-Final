import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/admin-api-helpers'
import { marcarUso } from '@/lib/rotas-uso'

/**
 * «JÁ SOU MEMBRO» NA APP iOS (Ricardo, 10/12/2026).
 *
 * Quem já paga no site descarrega a app e não paga outra vez: escreve o email de membro, a app
 * pergunta aqui se há subscrição ativa e, se houver, leva-o ao login normal (Apple, Google ou
 * email/palavra-passe da MTM). O acesso continua a ser decidido no login, pelo perfil; isto só
 * escolhe o ecrã. Responde apenas sim/não (nada de plano, nome ou datas) para não expor dados.
 */
export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  marcarUso('/api/app/membro-ativo', 'POST')
  let email = ''
  try {
    const body = await req.json()
    email = String(body?.email ?? '').trim().toLowerCase()
  } catch {
    /* corpo inválido */
  }
  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json({ ativo: false, erro: 'email_invalido' }, { status: 400 })
  }

  const supabase = getSupabaseAdmin()
  const { data: p } = await supabase
    .from('profiles')
    .select('is_active, user_type, member_category, subscription_status, subscription_expires_at')
    .eq('email', email)
    .maybeSingle()

  const agora = Date.now()
  const noPrazo = !p?.subscription_expires_at || new Date(p.subscription_expires_at as string).getTime() > agora
  const tipo = String(p?.user_type ?? '').toLowerCase()
  const estado = String(p?.subscription_status ?? '').toLowerCase()
  const ativo = Boolean(
    p &&
      p.is_active !== false &&
      (tipo === 'admin' || tipo === 'vip' || String(p.member_category ?? '').toLowerCase() === 'vip' ||
        (['active', 'trialing', 'grace_period', 'billing_retry'].includes(estado) && noPrazo)),
  )
  return NextResponse.json({ ativo }, { headers: { 'Cache-Control': 'no-store' } })
}
