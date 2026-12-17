import { sanitizeEnv } from '@/lib/env-sanitize'

const PRICE_ENV_KEYS: Record<string, string> = {
  app_member_monthly: 'STRIPE_PRICE_APP_MEMBER_MONTHLY',
  app_member_annual: 'STRIPE_PRICE_APP_MEMBER_ANNUAL',
  premium_monthly: 'STRIPE_PRICE_PREMIUM_MONTHLY',
  premium_annual: 'STRIPE_PRICE_PREMIUM_ANNUAL',
  // Scanners individuais (23/10/2026): 50 € por semestre ou 350 € vitalício, cada um. Os preços
  // vivem no Stripe com `lookup_key` igual ao plano — ver `resolverPrecoStripe`.
  goldkiller_semestral: 'STRIPE_PRICE_GOLDKILLER_SEMESTRAL',
  goldkiller_lifetime: 'STRIPE_PRICE_GOLDKILLER_LIFETIME',
  aurumflow_semestral: 'STRIPE_PRICE_AURUMFLOW_SEMESTRAL',
  aurumflow_lifetime: 'STRIPE_PRICE_AURUMFLOW_LIFETIME',
  trendshot_semestral: 'STRIPE_PRICE_TRENDSHOT_SEMESTRAL',
  trendshot_lifetime: 'STRIPE_PRICE_TRENDSHOT_LIFETIME',
  // DEFY by MTM (05/11/2026): mesma tabela dos outros scanners.
  defy_semestral: 'STRIPE_PRICE_DEFY_SEMESTRAL',
  defy_lifetime: 'STRIPE_PRICE_DEFY_LIFETIME',
  // RocketNova by MTM (08/11/2026): mesma tabela do GoldKiller (50 € semestral / 350 € vitalício).
  rocketnova_semestral: 'STRIPE_PRICE_ROCKETNOVA_SEMESTRAL',
  rocketnova_lifetime: 'STRIPE_PRICE_ROCKETNOVA_LIFETIME',
  // Quantum by MTM (08/11/2026): mesma tabela (50 € semestral / 350 € vitalício).
  quantum_semestral: 'STRIPE_PRICE_QUANTUM_SEMESTRAL',
  quantum_lifetime: 'STRIPE_PRICE_QUANTUM_LIFETIME',
  // SniperPro by MTM (08/11/2026): código da casa (docs/pine/sniperpro*.pine), mesma tabela.
  sniperpro_semestral: 'STRIPE_PRICE_SNIPERPRO_SEMESTRAL',
  sniperpro_lifetime: 'STRIPE_PRICE_SNIPERPRO_LIFETIME',
  // Golden Zone by MTM (08/11/2026): mesma tabela (50 € semestral / 350 € vitalício).
  goldenzone_semestral: 'STRIPE_PRICE_GOLDENZONE_SEMESTRAL',
  goldenzone_lifetime: 'STRIPE_PRICE_GOLDENZONE_LIFETIME',
  // MTM Premium Scanner (27/10/2026): só vitalício, 1250 €. Incluído no Premium.
  premium_scanner_lifetime: 'STRIPE_PRICE_PREMIUM_SCANNER_LIFETIME',
  mtm_scanner_monthly: 'STRIPE_PRICE_MTM_SCANNER_MONTHLY',
  mtm_scanner_semestral: 'STRIPE_PRICE_MTM_SCANNER_SEMESTRAL',
  mtm_scanner_lifetime: 'STRIPE_PRICE_MTM_SCANNER_LIFETIME',
  scanners_monthly: 'STRIPE_PRICE_SCANNERS_MONTHLY',
  scanners_semestral: 'STRIPE_PRICE_SCANNERS_SEMESTRAL',
  scanners_lifetime: 'STRIPE_PRICE_SCANNERS_LIFETIME',
  mtmcopy_addon_monthly: 'STRIPE_PRICE_MTMCOPY_ADDON_MONTHLY',
  // Licença do MTM Sensei EA (MetaTrader 5) — uma conta MT5 por licença.
  sensei_ea_annual: 'STRIPE_PRICE_SENSEI_EA_ANNUAL',
  sensei_ea_lifetime: 'STRIPE_PRICE_SENSEI_EA_LIFETIME',
  sensei_scalp_annual: 'STRIPE_PRICE_SENSEI_SCALP_ANNUAL',
  sensei_scalp_lifetime: 'STRIPE_PRICE_SENSEI_SCALP_LIFETIME',
  premium_scanner_ea_lifetime: 'STRIPE_PRICE_PREMIUM_SCANNER_EA_LIFETIME',
  // Elite / Fundador anual (€597) — acesso Premium + estatuto VIP + perks Elite
  // (isenção de fees, PAMM, negócios digitais, acompanhamento direto).
  elite_annual: 'STRIPE_PRICE_ELITE_ANNUAL',
  /**
   * Pack de fundador: Premium + pack de scanners, num só pagamento recorrente.
   *
   * Nasceu a 25/09 para o Tomi Ilievski — membro de fundação a quem o dono ofereceu o Premium a
   * 35 €/mês em vez de 65. NÃO tem variável de ambiente obrigatória: o preço no Stripe leva
   * `metadata.plan = founder_premium_scanners`, e o webhook usa esse metadado quando não reconhece
   * o preço. Assim um pack destes cria-se sem deploy e sem tocar na Vercel — o que importa quando
   * se faz um por pessoa.
   */
  founder_premium_scanners: 'STRIPE_PRICE_FOUNDER_PREMIUM_SCANNERS',
  /** MTM Founder (17/12/2026): 35 €/mês via corretora. Preço por lookup_key, criado por lib/founder.ts. */
  mtm_founder_monthly: 'STRIPE_PRICE_MTM_FOUNDER_MONTHLY',
}

/**
 * Planos que já não se vendem. O preço continua no Stripe (as subscrições antigas renovam e o
 * webhook precisa de o reconhecer), mas nenhum checkout novo o pode abrir.
 *
 * MTM Copy (fase 1 da consolidação): descontinuado. Quem já pagava mantém o acesso — com os
 * mesmos direitos de um subscritor do MTM Auto — até a subscrição acabar.
 */
export const PLANOS_DESCONTINUADOS: Record<string, { error: string; code: string; redirect: string }> = {
  mtmcopy_addon_monthly: {
    error:
      'O MTM Copy foi descontinuado e já não aceita novas subscrições. A cópia automática vive agora no MTM Auto — em morethanmoney.pt/mtmauto.',
    code: 'plano_descontinuado',
    redirect: '/mtmauto',
  },
}

/** Devolve a recusa (para responder com 410) se o plano já não se vende; null caso contrário. */
export function recusaPlanoDescontinuado(planId: unknown) {
  return typeof planId === 'string' ? PLANOS_DESCONTINUADOS[planId] ?? null : null
}

export function getStripePriceId(planId: string): string {
  const envKey = PRICE_ENV_KEYS[planId]
  if (!envKey) return ''
  return sanitizeEnv(process.env[envKey])
}

export function requireStripePriceId(planId: string): string {
  const priceId = getStripePriceId(planId)
  if (!priceId) {
    throw new Error(`Plano "${planId}" não encontrado ou preço não configurado`)
  }
  return priceId
}

/**
 * Preço a cobrar por um plano: primeiro o preço ACTIVO do Stripe com `lookup_key` igual ao plano,
 * depois a variável de ambiente.
 *
 * O lookup_key ganha porque um preço do Stripe não se edita: mudar o valor é criar outro. Com a
 * variável à frente, cada mudança de preço exigia tocar na Vercel e redeploy, e até lá o site
 * continuava a cobrar o valor antigo. Assim basta criar o preço novo e transferir-lhe o lookup_key.
 */
export async function resolverPrecoStripe(
  stripe: { prices: { list: (p: { lookup_keys: string[]; active: boolean; limit: number }) => Promise<{ data: { id: string }[] }> } },
  planId: string,
): Promise<string> {
  try {
    const { data } = await stripe.prices.list({ lookup_keys: [planId], active: true, limit: 1 })
    if (data[0]?.id) return data[0].id
  } catch (err) {
    console.warn(`[stripe-prices] lookup_key ${planId} falhou, a usar a variável de ambiente:`, err)
  }
  return requireStripePriceId(planId)
}

/** Mapeia price_id Stripe → planId interno (ex: app_member_monthly). */
export function getPlanIdFromPriceId(priceId: string): string | null {
  const clean = priceId.trim()
  for (const [planId, envKey] of Object.entries(PRICE_ENV_KEYS)) {
    if (sanitizeEnv(process.env[envKey]) === clean) return planId
  }
  return null
}

/** Normaliza planId para subscription_plan no perfil (app_member | premium). */
export function normalizeSubscriptionPlan(planId: string): string {
  // Elite/Fundador dá acesso Premium completo (a distinção Elite vive em member_category='vip').
  if (planId.startsWith('elite')) return 'premium'
  // O pack de fundador é Premium com outro preço — o acesso é o mesmo.
  if (planId.startsWith('founder')) return 'premium'
  // MTM Founder (17/12/2026): acesso a tudo o que o Premium tem, a 35 € via corretora.
  if (planId.startsWith('mtm_founder')) return 'premium'
  if (planId.startsWith('premium')) return 'premium'
  if (planId.startsWith('app_member')) return 'app_member'
  return planId
}

/** member_category conforme plano. */
export function memberCategoryForPlan(planId: string): string {
  if (planId.startsWith('elite')) return 'vip'
  // O pack de fundador dá Premium, não VIP: o VIP é o degrau do Elite anual, e inflacioná-lo aqui
  // dava a estas pessoas perks que ninguém lhes prometeu.
  if (planId.startsWith('founder')) return 'premium'
  if (planId.startsWith('mtm_founder')) return 'premium'
  return planId.startsWith('premium') ? 'premium' : 'standard'
}
