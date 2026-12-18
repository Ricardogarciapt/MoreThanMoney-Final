import { NextRequest, NextResponse } from 'next/server'
import { getStripeClient } from '@/lib/stripe-client'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getSiteOrigin } from '@/lib/site-url'
import { CAMPANHA_EXPERIENCE, dadosDoCheckout, usernameLivre } from '@/lib/campanhas/experience'
import { findAuthUserByEmail, provisionStripeRegistrationFromSession } from '@/lib/stripe-complete-registration'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const DESTINO = '/onboarding/mtm?lang=pt&experience=1'

/**
 * GET /api/campanhas/experience/entrar?session_id=… — o regresso do Stripe.
 *
 * Confirma no Stripe que a sessão é desta campanha, está paga e é recente (24 h). Garante que a
 * conta existe (o webhook normalmente já a criou; se ainda não, cria-a aqui pelo mesmo caminho) e
 * abre a sessão com um magic link gerado no servidor, que leva direto ao onboarding. O id da sessão
 * do Stripe só o comprador o tem (vem no redirect do próprio Stripe).
 */
export async function GET(request: NextRequest) {
  const origin = getSiteOrigin()
  const login = (msg: string) => NextResponse.redirect(`${origin}/login?message=${encodeURIComponent(msg)}&redirect=${encodeURIComponent(DESTINO)}`, { status: 303 })
  const sessionId = request.nextUrl.searchParams.get('session_id') || ''
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return login('Pagamento recebido. Entra com o teu email para continuar.')

  try {
    const session = await getStripeClient().checkout.sessions.retrieve(sessionId)
    const recente = Date.now() / 1000 - (session.created ?? 0) < 24 * 3600
    const paga = session.payment_status === 'paid' || session.status === 'complete'
    if (session.metadata?.campanha !== CAMPANHA_EXPERIENCE || !paga || !recente) {
      return login('Pagamento recebido. Entra com o teu email para continuar.')
    }
    const d = dadosDoCheckout(session)
    if (!d.email) return login('Pagamento recebido. Entra com o teu email para continuar.')

    // Conta: espera um pouco pelo webhook; se não chegou, cria aqui (o caminho é idempotente por email).
    let user = await findAuthUserByEmail(d.email)
    for (let i = 0; !user && i < 4; i++) {
      await new Promise((r) => setTimeout(r, 1500))
      user = await findAuthUserByEmail(d.email)
    }
    if (!user) {
      await provisionStripeRegistrationFromSession(session, {
        email: d.email,
        full_name: d.nome ?? undefined,
        username: await usernameLivre(d.username, d.email),
        phone: d.telefone ?? undefined,
        whatsapp: d.telefone ?? undefined,
        plan: 'premium',
        billing: 'monthly',
        sendSetPasswordEmail: true,
      })
    }

    const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
      type: 'magiclink',
      email: d.email,
      options: { redirectTo: `${origin}/auth/finish?redirect=${encodeURIComponent(DESTINO)}` },
    })
    const link = data?.properties?.action_link
    if (error || !link) return login('A tua conta está criada. Entra com o teu email (enviámos-te o link para definires a password).')
    return NextResponse.redirect(link, { status: 303 })
  } catch (e) {
    console.error('[experience/entrar]', e instanceof Error ? e.message : e)
    return login('Pagamento recebido. Entra com o teu email para continuar.')
  }
}
