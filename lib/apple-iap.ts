// lib/apple-iap.ts
// Utilitários para validação de recibos Apple IAP (StoreKit 2) e assinatura de ofertas promocionais.

import crypto from 'crypto'

export const APPLE_BUNDLE_ID = 'pt.morethanmoney.app'

// Planos disponíveis no App Store Connect
export const APPLE_PRODUCTS = {
  member_monthly:   'pt.morethanmoney.app.member.monthly',
  member_annual:    'pt.morethanmoney.app.member.annual',
  premium_monthly:  'pt.morethanmoney.app.premium.monthly',
  premium_annual:   'pt.morethanmoney.app.premium.annual',
} as const

// Ofertas promocionais configuradas no App Store Connect
export const APPLE_PROMO_OFFERS = {
  founder_50pct: 'founder_50pct', // 50% off — cupão 50OFFFOUNDER
  mtm_founder:   'mtm_founder',   // 1 mês grátis — cupão MTMFOUNDER
} as const

/** Preços base em cêntimos (EUR) para comissões MLM quando a plataforma não envia valor (Apple). */
export const PLAN_AMOUNT_CENTS_EUR: Record<string, number> = {
  app_member: 3500,
  app_member_monthly: 3500,
  app_member_annual: 33600,
  premium: 6500,
  premium_monthly: 6500,
  premium_annual: 62400,
  [APPLE_PRODUCTS.member_monthly]: 3500,
  [APPLE_PRODUCTS.member_annual]: 33600,
  [APPLE_PRODUCTS.premium_monthly]: 6500,
  [APPLE_PRODUCTS.premium_annual]: 62400,
}

export function planAmountCentsEur(planOrProductId: string): number {
  return PLAN_AMOUNT_CENTS_EUR[planOrProductId] ?? 3500
}

/** Resolve a oferta promocional Apple para um cupão do site (sincronizado com a tabela `coupons`).
 *  1) Usa apple_offer_id/apple_offer_products se definidos na BD (controlo explícito do admin).
 *  2) Caso contrário, deriva do tipo/valor do cupão para uma das ofertas configuradas na ASC.
 *  Devolve null quando o cupão não tem equivalente Apple (ex.: migração per-user, grátis-para-sempre)
 *  — esses concedem-se pela WEB (login sem pagar), não por IAP. */
export function resolveAppleOfferForCoupon(coupon: {
  apple_offer_id?: string | null
  apple_offer_products?: string[] | null
  type?: string | null
  discount_value?: number | string | null
  plan_override?: string | null
}): { offerIdentifier: string; applicableProducts: string[] } | null {
  const premiumProducts = [APPLE_PRODUCTS.premium_monthly, APPLE_PRODUCTS.premium_annual]
  const memberProducts = [APPLE_PRODUCTS.member_monthly, APPLE_PRODUCTS.member_annual]
  const allProducts = Object.values(APPLE_PRODUCTS) as string[]

  const plan = coupon.plan_override
  // Produtos que o plano do cupão permite. Sem lista explícita, um cupão de Membro NÃO pode
  // assinar a oferta no Premium (19/11: SHEISFACELESS, de Membro, abria a oferta em todos).
  const productsDoPlano =
    plan === 'app_member' ? memberProducts
    : plan === 'premium' || plan === 'vip' ? premiumProducts
    : plan === 'mtmfunded' ? []
    : allProducts

  // 1) Mapeamento explícito na BD
  if (coupon.apple_offer_id) {
    const products = coupon.apple_offer_products?.length
      ? coupon.apple_offer_products.filter((p) => productsDoPlano.includes(p))
      : productsDoPlano
    if (!products.length) return null
    return { offerIdentifier: coupon.apple_offer_id, applicableProducts: products }
  }

  // 2) Derivação por tipo (só ofertas que EXISTEM na ASC: founder_50pct, mtm_founder)
  const val = Number(coupon.discount_value)
  if (coupon.type === 'discount_pct' && val >= 50) {
    return { offerIdentifier: APPLE_PROMO_OFFERS.founder_50pct, applicableProducts: premiumProducts }
  }
  if ((coupon.type === 'free_months' || coupon.type === 'free_subscription') && val >= 1) {
    const products =
      plan === 'app_member' ? memberProducts : plan === 'premium' ? premiumProducts : allProducts
    return { offerIdentifier: APPLE_PROMO_OFFERS.mtm_founder, applicableProducts: products }
  }

  // free_subscription value 0 (migração per-user) / outros → sem oferta Apple (só web)
  return null
}

// Mapeamento de produto → plano Supabase
export function productToSubscriptionPlan(productId: string): { plan: string; category: string; billing: string } {
  switch (productId) {
    case APPLE_PRODUCTS.member_monthly:
      return { plan: 'app_member_monthly', category: 'standard', billing: 'monthly' }
    case APPLE_PRODUCTS.member_annual:
      return { plan: 'app_member_annual', category: 'standard', billing: 'annual' }
    case APPLE_PRODUCTS.premium_monthly:
      return { plan: 'premium_monthly', category: 'premium', billing: 'monthly' }
    case APPLE_PRODUCTS.premium_annual:
      return { plan: 'premium_annual', category: 'premium', billing: 'annual' }
    default:
      return { plan: 'app_member_monthly', category: 'standard', billing: 'monthly' }
  }
}

/**
 * O PRIMEIRO MÊS DO MEMBRO É PREMIUM (Ricardo, 10/12/2026).
 *
 * Na App Store vende-se o Membro (35 €/mês, auto-renovável) com uma oferta de introdução de um
 * mês grátis. Durante essa oferta a pessoa tem acesso Premium; quando a Apple cobra o primeiro
 * mês, volta a Membro e a app propõe o upgrade para o Premium (65 €) no mesmo grupo.
 * A Apple marca a transação da oferta de introdução com `offerType: 1`.
 */
export function emOfertaIntroducao(tx: Record<string, unknown> | null | undefined): boolean {
  return Number(tx?.offerType) === 1
}

export function membroComPremiumOferecido(productId: string, tx: Record<string, unknown> | null | undefined): boolean {
  const membro = productId === APPLE_PRODUCTS.member_monthly || productId === APPLE_PRODUCTS.member_annual
  return membro && emOfertaIntroducao(tx)
}

/** Categoria a gravar no perfil para esta transação Apple (premium durante o mês oferecido). */
export function categoriaApple(productId: string, tx: Record<string, unknown> | null | undefined): string {
  return membroComPremiumOferecido(productId, tx) ? 'premium' : productToSubscriptionPlan(productId).category
}

/** Transação sem dinheiro (teste grátis): não gera venda nem comissão. */
export function transacaoSemValor(tx: Record<string, unknown> | null | undefined): boolean {
  if (!tx) return false
  if (String(tx.offerDiscountType ?? '').toUpperCase() === 'FREE_TRIAL') return true
  return tx.price !== undefined && tx.price !== null && Number(tx.price) === 0
}

// Decode JWS payload de StoreKit 2 (sem verificação criptográfica completa — confiamos no cliente iOS)
// Para verificação completa usa @apple/app-store-server-library
export function decodeJWSPayload(jws: string): Record<string, unknown> | null {
  try {
    const parts = jws.split('.')
    if (parts.length !== 3) return null
    const payload = Buffer.from(parts[1], 'base64url').toString('utf8')
    return JSON.parse(payload)
  } catch {
    return null
  }
}

// Assinar oferta promocional Apple (ECDSA P-256)
// Necessita de APPLE_IAP_KEY (.p8), APPLE_IAP_KEY_ID e APPLE_IAP_ISSUER_ID nas env vars
export function signPromotionalOffer(opts: {
  productId: string
  offerIdentifier: string
  applicationUsername: string
  nonce: string
  timestamp: number
}): { signature: string; keyIdentifier: string; nonce: string; timestamp: number } | null {
  // Aceita a chave com newlines reais (multiline) ou com \n escapado (single-line em env var).
  const keyPem  = process.env.APPLE_IAP_KEY?.replace(/\\n/g, '\n')
  const keyId   = process.env.APPLE_IAP_KEY_ID

  if (!keyPem || !keyId) {
    console.error('[APPLE-IAP] APPLE_IAP_KEY ou APPLE_IAP_KEY_ID não configurados')
    return null
  }

  try {
    // O payload a assinar é:
    // bundleId + '\0' + keyId + '\0' + productId + '\0' + offerIdentifier + '\0' + appUsername + '\0' + nonce + '\0' + timestamp
    const payload = [
      APPLE_BUNDLE_ID,
      keyId,
      opts.productId,
      opts.offerIdentifier,
      opts.applicationUsername,
      opts.nonce.toLowerCase(),
      String(opts.timestamp),
    ].join('\0')

    const sign = crypto.createSign('SHA256')
    sign.update(payload)
    sign.end()

    const signature = sign.sign({
      key: keyPem,
      format: 'pem',
      type: 'pkcs8',
      dsaEncoding: 'ieee-p1363', // Apple espera formato IEEE P1363 (r || s concatenado)
    }, 'base64')

    return {
      signature,
      keyIdentifier: keyId,
      nonce: opts.nonce,
      timestamp: opts.timestamp,
    }
  } catch (err) {
    console.error('[APPLE-IAP] Erro ao assinar oferta:', err)
    return null
  }
}

// Verificar identity token do Sign in with Apple via JWKS da Apple
export async function verifyAppleIdentityToken(identityToken: string, nonce: string): Promise<{
  appleUserId: string
  email?: string
  emailVerified?: boolean
} | null> {
  try {
    const { createRemoteJWKSet, jwtVerify } = await import('jose')

    const APPLE_JWKS_URL = new URL('https://appleid.apple.com/auth/keys')
    const jwks = createRemoteJWKSet(APPLE_JWKS_URL)

    const { payload } = await jwtVerify(identityToken, jwks, {
      issuer:   'https://appleid.apple.com',
      audience: APPLE_BUNDLE_ID,
    })

    // Verificar nonce (SHA-256 hash do nonce original)
    const nodeCrypto = await import('crypto')
    const nonceHash = nodeCrypto.default
      .createHash('sha256')
      .update(nonce)
      .digest('hex')

    if (payload.nonce !== nonceHash) {
      console.error('[SIWA] Nonce inválido')
      return null
    }

    return {
      appleUserId:   payload.sub as string,
      email:         payload.email as string | undefined,
      emailVerified: payload.email_verified === 'true' || payload.email_verified === true,
    }
  } catch (err) {
    console.error('[SIWA] Erro ao verificar identity token:', err)
    return null
  }
}
