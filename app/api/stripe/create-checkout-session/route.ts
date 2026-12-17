import { NextRequest, NextResponse } from 'next/server'
import { opinlyTrack } from '@/lib/opinly/track'
import type Stripe from 'stripe'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getStripeClient } from '@/lib/stripe-client'
import { recusaPlanoDescontinuado, resolverPrecoStripe } from '@/lib/stripe-prices'
import { FOUNDER_HREF, FOUNDER_PLAN_ID, MEMBRO_A_VENDA, MIN_DEPOSIT, NOME_FOUNDER, PROMO_1O_MES_ATIVA } from '@/lib/escada-precos'
import { elegibilidadeFounder, precoFounderStripe } from '@/lib/founder'
import { buildStripeReturnUrl } from '@/lib/site-url'
import { isIosAppRequest, IOS_IAP_REQUIRED } from '@/lib/is-native-request'
import { COOKIE_ATRIBUICAO, normalizar as normalizarAgente } from '@/lib/agentes/atribuicao'
import { registarConsentimentoDaCompra } from '@/lib/captacao-consentimento-registo'
import { CUPAO_INTRO_PREMIUM, ORIGEM_TRIAL, paramsTrialSemCartao, recolhaCompleta } from '@/lib/stripe-checkout-premium'
import { CUSTOM_TEXT_ACESSO_IMEDIATO, criarSessaoCheckout } from '@/lib/legal/checkout-acesso-imediato'

const supabaseAdmin = getSupabaseAdmin()

const SCANNER_LIFETIME_PLANS = new Set([
  'goldkiller_lifetime',
  'aurumflow_lifetime',
  'mtm_scanner_lifetime',
  'scanners_lifetime',
  'trendshot_lifetime',
  'defy_lifetime',
  'rocketnova_lifetime',
  'quantum_lifetime',
  'sniperpro_lifetime',
  'goldenzone_lifetime',
])

export async function POST(request: NextRequest) {
  try {
    // App iOS: compras têm de ser via Apple In-App Purchase (Guideline 3.1.1)
    if (isIosAppRequest(request)) {
      return NextResponse.json(IOS_IAP_REQUIRED, { status: 403 })
    }
    // Autenticar utilizador
    const authHeader = request.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Autenticação necessária' }, { status: 401 })
    }
    const accessToken = authHeader.replace('Bearer ', '')
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(accessToken)
    if (userError || !user) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const { planId, email, tradingview_username, sponsorCode, consentimentoEmail, trial } = await request.json()

    // A caixa «lembretes e novidades por email» (opcional, desmarcada — 06/10 F4). O email é o da
    // sessão, nunca o do corpo: com sessão, a identidade não vem do pedido.
    await registarConsentimentoDaCompra({
      aceitou: consentimentoEmail,
      email: user.email,
      canal: 'checkout',
      origemUrl: request.headers.get('referer'),
    })

    if (!planId) {
      return NextResponse.json({ error: 'planId é obrigatório' }, { status: 400 })
    }

    // MTM Copy descontinuado: 410 Gone, com a mensagem a apontar para o MTM Auto.
    const descontinuado = recusaPlanoDescontinuado(planId)
    if (descontinuado) {
      return NextResponse.json(descontinuado, { status: 410 })
    }

    // 17/12/2026: o pack Membro saiu da venda. Quem o tem ativo renova pelo Stripe sem passar aqui;
    // uma compra NOVA vai para o Premium (ou para o MTM Founder, se tiver conta na corretora).
    if (!MEMBRO_A_VENDA && typeof planId === 'string' && planId.startsWith('app_member')) {
      return NextResponse.json({
        error: `O pack Membro deixou de estar à venda. Agora há um só plano: Premium com tudo incluído. Se tens conta numa corretora parceira, vê o ${NOME_FOUNDER} em ${FOUNDER_HREF}.`,
        code: 'membro_fora_de_venda',
        redirect: '/upgrade',
      }, { status: 410 })
    }

    const stripe = getStripeClient()

    // MTM Founder: só para quem tem a conta da corretora validada e o saldo mínimo.
    if (planId === FOUNDER_PLAN_ID) {
      const eleg = await elegibilidadeFounder(supabaseAdmin, user.id)
      if (!eleg.ok) {
        return NextResponse.json({
          error: eleg.motivo === 'saldo_abaixo'
            ? `O ${NOME_FOUNDER} pede pelo menos ${MIN_DEPOSIT} € na tua conta da corretora parceira.`
            : `O ${NOME_FOUNDER} é para quem tem conta validada numa corretora parceira. Abre ou valida a tua em ${FOUNDER_HREF}.`,
          code: 'founder_sem_direito',
          motivo: eleg.motivo,
        }, { status: 403 })
      }
    }
    const priceId = planId === FOUNDER_PLAN_ID ? await precoFounderStripe(stripe) : await resolverPrecoStripe(stripe, planId)

    const isLifetime = SCANNER_LIFETIME_PLANS.has(planId) || planId.includes('lifetime') || planId.includes('semestral')
    const mode: 'subscription' | 'payment' = isLifetime ? 'payment' : 'subscription'

    // Obter ou criar customer Stripe
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('stripe_customer_id, email, full_name, phone, mlm_sponsor_username, subscription_platform, subscription_status, member_category, stripe_subscription_id, inactive_reason')
      .eq('id', user.id)
      .single()

    // Guard cross-canal: não abrir checkout Stripe a quem já tem subscrição ATIVA
    // gerida pela loja (Apple/Google) — evita dupla cobrança. Muda-se na respetiva loja.
    if (mode === 'subscription' && profile?.subscription_status === 'active' &&
        (profile?.subscription_platform === 'app_store' || profile?.subscription_platform === 'google_play')) {
      const store = profile.subscription_platform === 'app_store' ? 'App Store' : 'Google Play'
      return NextResponse.json({
        error: `Já tens uma subscrição ativa gerida pela ${store}. Para mudar de pack, faz upgrade/downgrade na ${store} (Definições → Subscrições).`,
        code: 'managed_by_store',
      }, { status: 409 })
    }

    const sponsorUsername = (sponsorCode || profile?.mlm_sponsor_username || '').trim()

    let customerId = profile?.stripe_customer_id as string | undefined
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: email || profile?.email || user.email,
        name: profile?.full_name,
        ...(profile?.phone ? { phone: profile.phone } : {}),
        metadata: { user_id: user.id },
      })
      customerId = customer.id
      await supabaseAdmin
        .from('profiles')
        .update({ stripe_customer_id: customerId })
        .eq('id', user.id)
    }

    const cancelPath = profile?.inactive_reason === 'trial_sem_pagamento' ? '/ativar-premium' : '/scanner'

    // O código do agente que trouxe esta pessoa, lido do cookie (ver o metadata, abaixo).
    const agenteCodigo = normalizarAgente(request.cookies.get(COOKIE_ATRIBUICAO)?.value)

    const sessionParams: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      mode,
      custom_text: CUSTOM_TEXT_ACESSO_IMEDIATO,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: buildStripeReturnUrl('/success', { plan: planId }),
      cancel_url: buildStripeReturnUrl(cancelPath, {}, { includeSessionPlaceholder: false }),
      metadata: {
        user_id: user.id,
        plan: planId,
        // QUEM TROUXE ESTA COMPRA. Vem do cookie que `components/agentes/captura-atribuicao.tsx`
        // escreve a partir do `?ag=` do link, e viaja no metadata para o webhook o poder gravar no
        // livro de vendas (`vendas_vendas.agente_codigo`, migração 170). Lê-se do cookie e não do
        // corpo do pedido pela mesma razão que o `opinly_anon_id`: um botão de compra que se
        // esquecesse de o mandar não dava erro — dava uma venda sem dono, indistinguível de uma que
        // nenhum agente trouxe. `normalizarAgente` devolve nulo a tudo o que não tenha a forma de
        // um código de agente, por isso um cupão de desconto no `?ag=` não credita ninguém.
        ...(agenteCodigo ? { agente_codigo: agenteCodigo } : {}),
        ...(tradingview_username ? { tradingview_username } : {}),
        sponsor_username: sponsorUsername,
        // anonId do pixel Opinly: o webhook usa-o para atribuir a compra ao visitante
        ...(request.cookies.get('opinly_anon_id')?.value
          ? { opinly_anon_id: request.cookies.get('opinly_anon_id')!.value }
          : {}),
      },
    }

    // Premium mensal para quem nunca foi Premium: duas portas (lib/stripe-checkout-premium.ts).
    //   trial → 3 dias sem cobrança e SEM cartão, depois 65€/mês (ativa em /ativar-premium);
    //   já    → 1º mês a 35€ (desconto único), depois 65€/mês.
    // Quem renova depois de uma pausa (já teve subscrição) paga o preço normal, sem trial.
    // Quem já gastou o período grátis (trial 3 dias / campanha 90 dias) ativa a 65 €/mês, sem
    // novo trial nem desconto de entrada — é a página /ativar-premium.
    const gastouPeriodoGratis = profile?.inactive_reason === 'trial_sem_pagamento'
    const primeiraVezPremium = !gastouPeriodoGratis && planId === 'premium_monthly' && profile?.subscription_status !== 'active' &&
      profile?.member_category !== 'premium' && profile?.member_category !== 'vip'
    const isTrial = primeiraVezPremium && trial === true && !profile?.stripe_subscription_id
    if (mode === 'subscription') {
      Object.assign(sessionParams, recolhaCompleta(isTrial), { payment_method_collection: 'always' })
    }
    if (isTrial) {
      Object.assign(sessionParams, paramsTrialSemCartao())
      sessionParams.metadata = { ...sessionParams.metadata, is_trial: '1', periodo_gratis: ORIGEM_TRIAL }
    } else if (primeiraVezPremium && PROMO_1O_MES_ATIVA) {
      sessionParams.discounts = [{ coupon: CUPAO_INTRO_PREMIUM }]
    }

    // O código também vai para a SUBSCRIÇÃO: com trial ou mês grátis esta sessão vale 0 € e o primeiro
    // dinheiro chega numa fatura dias depois — é pela subscrição que o webhook o liga ao agente.
    if (agenteCodigo && sessionParams.mode === 'subscription') {
      sessionParams.subscription_data = {
        ...(sessionParams.subscription_data ?? {}),
        metadata: { ...(sessionParams.subscription_data?.metadata ?? {}), agente_codigo: agenteCodigo },
      }
    }
    const session = await criarSessaoCheckout(stripe, sessionParams)

    // Funil Opinly: inicio de checkout (best-effort; anonId via cookie do pixel)
    await opinlyTrack('begin_checkout', { plan: planId }, {
      externalEventId: `bc_${session.id}`,
      email: profile?.email ?? user.email ?? undefined,
      anonId: request.cookies.get('opinly_anon_id')?.value,
    })

    // Registar sessão de checkout (não bloquear se a tabela ainda não existir)
    const { error: insertError } = await supabaseAdmin.from('checkout_sessions').insert({
      stripe_session_id: session.id,
      user_id: user.id,
      plan: planId,
      status: 'pending',
      created_at: new Date().toISOString(),
    })
    if (insertError) {
      console.warn('⚠️ [CHECKOUT] checkout_sessions insert:', insertError.message)
    }

    return NextResponse.json({ url: session.url, sessionId: session.id })

  } catch (error: any) {
    console.error('❌ [CHECKOUT] Erro:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao criar sessão de pagamento' },
      { status: 500 }
    )
  }
}
