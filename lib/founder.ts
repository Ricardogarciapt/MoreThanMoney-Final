/**
 * MTM FOUNDER — 35 €/mês para quem tem conta numa corretora parceira com o saldo mínimo (17/12/2026).
 *
 * Anúncio do Ricardo à comunidade: o pack Membro de 35 € termina e fica o Premium de 65 € com tudo.
 * Quem tem conta numa das corretoras parceiras (PU Prime ou TradeQuo, aberta pelo nosso link) com
 * pelo menos MIN_DEPOSIT lá, e o mantém SEMPRE, paga só 35 € como MTM Founder, com acesso a tudo e
 * Mentoria VIP. Antes disto a rota corretora dava o Premium sem custo (cupão de 30 dias renovado
 * pelo cron `broker-gate-renew`); a passagem a pago tem aviso e 30 dias (cartão de 17/12).
 *
 * O que vive aqui:
 *  · `elegibilidadeFounder` — a pessoa tem direito ao preço Founder? (conta validada + saldo);
 *  · `precoFounderStripe` — o preço no Stripe, criado na primeira compra se ainda não existir
 *    (lookup_key = plano), para não depender de alguém o criar à mão no painel;
 *  · `estadoFounderPago` — o interruptor `site_settings.founder_pago` que decide quando a rota
 *    corretora deixa de renovar o Premium sem custo.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'
import { FOUNDER_MENSAL_EUR, FOUNDER_PLAN_ID, MIN_DEPOSIT, NOME_FOUNDER } from '@/lib/escada-precos'

/** Dias que o relatório da corretora vale como prova do saldo. */
const FRESCO_DIAS = 40

export type MotivoFounder = 'ok' | 'sem_conta_validada' | 'saldo_abaixo' | 'sem_sessao'

export interface ElegibilidadeFounder {
  ok: boolean
  motivo: MotivoFounder
  uid: string | null
  saldoUsd: number | null
  /** O saldo vem de um relatório da corretora recente? Sem relatório fresco não se recusa à cega. */
  saldoFresco: boolean
}

/**
 * Puro. A regra, para se poder provar sem base de dados:
 *  · sem conta validada (UID verificado) → não;
 *  · saldo conhecido e FRESCO abaixo do mínimo → não;
 *  · o resto → sim (saldo acima, ou relatório antigo/em falta: os exports da corretora são manuais,
 *    e recusar por falta de dados era cobrar 65 € a quem cumpre).
 */
export function decidirFounder(p: { uid: string | null; verificado: boolean; saldoUsd: number | null; fresco: boolean }): ElegibilidadeFounder {
  const base = { uid: p.uid, saldoUsd: p.saldoUsd, saldoFresco: p.fresco }
  if (!p.uid || !p.verificado) return { ok: false, motivo: 'sem_conta_validada', ...base }
  if (p.saldoUsd !== null && p.fresco && p.saldoUsd < MIN_DEPOSIT) return { ok: false, motivo: 'saldo_abaixo', ...base }
  return { ok: true, motivo: 'ok', ...base }
}

/**
 * A conta validada da pessoa: o UID no perfil (`broker_uid` + `broker_verified`) ou, para quem foi
 * validado pelo bot e resgatou o cupão da corretora na app, o lead `granted` com esse cupão.
 */
export async function elegibilidadeFounder(db: SupabaseClient, userId: string): Promise<ElegibilidadeFounder> {
  const { data: perfil } = await db
    .from('profiles')
    .select('broker_uid, broker_verified, coupon_code')
    .eq('id', userId)
    .maybeSingle()
  const p = (perfil ?? {}) as { broker_uid?: string | null; broker_verified?: boolean | null; coupon_code?: string | null }
  let uid = String(p.broker_uid ?? '').trim() || null
  let verificado = Boolean(p.broker_verified) && !!uid

  if (!verificado && p.coupon_code) {
    const { data: lead } = await db
      .from('telegram_leads')
      .select('broker_uid, stage')
      .eq('coupon_code', p.coupon_code)
      .maybeSingle()
    const l = (lead ?? {}) as { broker_uid?: string | null; stage?: string | null }
    if (l.stage === 'granted' && l.broker_uid) {
      uid = String(l.broker_uid)
      verificado = true
    }
  }

  let saldoUsd: number | null = null
  let fresco = false
  if (uid) {
    const { data: bc } = await db.from('broker_clients').select('balance_usd, updated_at').eq('uid', uid).maybeSingle()
    if (bc) {
      const b = bc as { balance_usd?: number | null; updated_at?: string | null }
      saldoUsd = Number(b.balance_usd ?? 0)
      fresco = !!b.updated_at && Date.now() - new Date(b.updated_at).getTime() < FRESCO_DIAS * 864e5
    }
  }
  return decidirFounder({ uid, verificado, saldoUsd, fresco })
}

/**
 * O preço Founder no Stripe. Procura pelo lookup_key; se não houver, cria produto + preço
 * (35 €/mês, recorrente) com `metadata.plan`, que é o que o webhook usa quando não conhece o preço.
 */
export async function precoFounderStripe(stripe: Stripe): Promise<string> {
  const { data } = await stripe.prices.list({ lookup_keys: [FOUNDER_PLAN_ID], active: true, limit: 1 })
  if (data[0]?.id) return data[0].id
  const produto = await stripe.products.create({
    name: `${NOME_FOUNDER} — Mensal`,
    description: 'Acesso a tudo o que o Premium tem + Mentoria VIP, para clientes de corretora parceira com o saldo mínimo.',
    metadata: { plan: FOUNDER_PLAN_ID },
  })
  const preco = await stripe.prices.create({
    product: produto.id,
    currency: 'eur',
    unit_amount: FOUNDER_MENSAL_EUR * 100,
    recurring: { interval: 'month' },
    lookup_key: FOUNDER_PLAN_ID,
    metadata: { plan: FOUNDER_PLAN_ID },
  })
  return preco.id
}

export interface FounderPago {
  /** O interruptor está ligado (o aviso pode sair). */
  ativo: boolean
  /** A partir de quando a rota corretora deixa de renovar o Premium sem custo (ISO). */
  cobraDesde: string | null
}

/** Lê `site_settings.founder_pago` = { ativo, cobra_desde }. Sem linha = desligado. */
export async function estadoFounderPago(db: SupabaseClient): Promise<FounderPago> {
  const { data } = await db.from('site_settings').select('value').eq('key', 'founder_pago').maybeSingle()
  const v = ((data as { value?: unknown } | null)?.value ?? {}) as { ativo?: boolean; cobra_desde?: string | null }
  return { ativo: v.ativo === true, cobraDesde: typeof v.cobra_desde === 'string' ? v.cobra_desde : null }
}

/** Puro: já se cobra? (interruptor ligado e a data de corte passou) */
export function founderJaCobra(f: FounderPago, agora = new Date()): boolean {
  return f.ativo && !!f.cobraDesde && agora.getTime() >= new Date(f.cobraDesde).getTime()
}
