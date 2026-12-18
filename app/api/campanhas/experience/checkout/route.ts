import { NextRequest, NextResponse } from 'next/server'
import crypto from 'node:crypto'
import type Stripe from 'stripe'
import { getStripeClient } from '@/lib/stripe-client'
import { requireStripePriceId } from '@/lib/stripe-prices'
import { getSiteOrigin } from '@/lib/site-url'
import { recolhaCompleta } from '@/lib/stripe-checkout-premium'
import { CUSTOM_TEXT_ACESSO_IMEDIATO, criarSessaoCheckout } from '@/lib/legal/checkout-acesso-imediato'
import { COOKIE_ATRIBUICAO, normalizar as normalizarAgente } from '@/lib/agentes/atribuicao'
import { CAMPANHA_EXPERIENCE } from '@/lib/campanhas/experience'

export const dynamic = 'force-dynamic'

/**
 * GET /api/campanhas/experience/checkout — o LINK ÚNICO da campanha de Natal (curto: /l/experience).
 *
 * Abre logo o checkout do Premium 65 €/mês. Sem formulário antes: o próprio checkout recolhe email,
 * nome, telemóvel, morada de faturação e (opcional) o nome de utilizador. A conta nasce no webhook
 * (`pending_registration`) e o regresso passa por /entrar, que abre a sessão e leva ao onboarding.
 * `?ref=` (patrocinador) e `?ag=`/cookie (agente) seguem no metadata, como no registo normal.
 */
export async function GET(request: NextRequest) {
  const origin = getSiteOrigin()
  try {
    const stripe = getStripeClient()
    const regToken = crypto.randomUUID()
    const agente = normalizarAgente(request.nextUrl.searchParams.get('ag') || request.cookies.get(COOKIE_ATRIBUICAO)?.value)
    const sponsor = (request.nextUrl.searchParams.get('ref') || '').replace(/[^\w.-]/g, '').slice(0, 40)
    const origem = (request.nextUrl.searchParams.get('utm_source') || 'link').replace(/[^\w.-]/g, '').slice(0, 30)

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      line_items: [{ price: requireStripePriceId('premium_monthly'), quantity: 1 }],
      ...recolhaCompleta(false),
      custom_text: CUSTOM_TEXT_ACESSO_IMEDIATO,
      payment_method_collection: 'always',
      allow_promotion_codes: false,
      locale: 'pt',
      custom_fields: [
        {
          key: 'username',
          label: { type: 'custom', custom: 'Nome de utilizador na MTM (opcional)' },
          type: 'text',
          optional: true,
          text: { minimum_length: 3, maximum_length: 24 },
        },
      ],
      success_url: `${origin}/api/campanhas/experience/entrar?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/eventos?checkout=cancelado`,
      metadata: {
        pending_registration: 'true',
        reg_token: regToken,
        plan: 'premium_monthly',
        campanha: CAMPANHA_EXPERIENCE,
        sponsor_username: sponsor,
        origem,
        ...(agente ? { agente_codigo: agente } : {}),
      },
      subscription_data: {
        metadata: { campanha: CAMPANHA_EXPERIENCE, ...(agente ? { agente_codigo: agente } : {}) },
      },
    }
    const session = await criarSessaoCheckout(stripe, params)
    if (!session.url) throw new Error('Stripe não devolveu URL')
    return NextResponse.redirect(session.url, { status: 303 })
  } catch (e) {
    console.error('[experience/checkout]', e instanceof Error ? e.message : e)
    return NextResponse.redirect(`${origin}/register?message=${encodeURIComponent('Não conseguimos abrir o pagamento agora. Tenta outra vez dentro de um minuto.')}`, { status: 303 })
  }
}
