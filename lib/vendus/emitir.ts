/**
 * EMISSÃO DE FATURA-RECIBO NO VENDUS — uma fatura por pagamento Stripe.
 *
 * Só emite quando `VENDUS_EMISSAO_ATIVA=1`. Com o interruptor desligado, não faz nenhum pedido ao
 * Vendus e não grava nada: a lista diária continua a mostrar tudo como por faturar.
 *
 * Uma fatura emitida não se desfaz (ATCUD e número ficam no Vendus), por isso:
 *  - nada corre sem `VENDUS_REGISTER_ID`, `VENDUS_PAYMENT_METHOD_ID` e `VENDUS_ISENCAO_CODIGO`
 *    definidos no ambiente. Não há valores por omissão para códigos fiscais;
 *  - um pagamento já `emitida` nunca é emitido de novo (idempotência por `charge_id`);
 *  - sem NIF, a fatura vai para «consumidor final» (NIF 999999990).
 *
 * Campos do pedido confirmados na documentação Vendus (v1.1): `register_id`, `type` = FR, `client`
 * (fiscal_id, name, email), `items` (title, qty, gross_price, tax_id, tax_exemption,
 * tax_exemption_law), `payments` (id, amount). Por confirmar antes de ligar: o código do meio de
 * pagamento e o código de isenção do art. 53.º (ver `montarPedido`).
 */
import type Stripe from 'stripe'
import type { SupabaseClient } from '@supabase/supabase-js'

const BASE = 'https://www.vendus.pt/ws/v1.1'
const NIF_CONSUMIDOR_FINAL = '999999990'

export type DadosPagamento = {
  chargeId: string
  data: string
  valor: number // EUR, bruto, com IVA incluído (isento)
  moeda: string
  nome: string | null
  email: string | null
  nif: string | null
  descricao: string | null
}

export type PedidoVendus = {
  register_id: number
  type: 'FR'
  date: string
  client: { fiscal_id: string; name: string; email?: string }
  items: Array<{ title: string; qty: number; gross_price: number; tax_id: 'ISE'; tax_exemption: string; tax_exemption_law: string }>
  payments: Array<{ id: string; amount: number }>
}

export function emissaoAtiva(): boolean {
  return process.env.VENDUS_EMISSAO_ATIVA?.trim() === '1'
}

/** Monta o corpo do pedido. Lança erro se faltar algum código fiscal: nunca adivinha. */
export function montarPedido(p: DadosPagamento, env: Record<string, string | undefined> = process.env): PedidoVendus {
  const registo = Number(env.VENDUS_REGISTER_ID)
  const meio = env.VENDUS_PAYMENT_METHOD_ID?.trim()
  const isencao = env.VENDUS_ISENCAO_CODIGO?.trim()
  const lei = env.VENDUS_ISENCAO_LEI?.trim() || 'Artigo 53.º do Código do IVA'
  if (!registo) throw new Error('VENDUS_REGISTER_ID em falta')
  if (!meio) throw new Error('VENDUS_PAYMENT_METHOD_ID em falta (código do meio de pagamento por confirmar)')
  if (!isencao) throw new Error('VENDUS_ISENCAO_CODIGO em falta (código de isenção do art. 53.º por confirmar)')
  const nif = p.nif?.replace(/\s/g, '') || NIF_CONSUMIDOR_FINAL
  return {
    register_id: registo,
    type: 'FR',
    date: p.data,
    client: { fiscal_id: nif, name: p.nome?.trim() || 'Consumidor final', ...(p.email ? { email: p.email } : {}) },
    items: [
      {
        title: (p.descricao?.trim() || 'Produto digital MoreThanMoney').slice(0, 200),
        qty: 1,
        gross_price: Number(p.valor.toFixed(2)),
        tax_id: 'ISE',
        tax_exemption: isencao,
        tax_exemption_law: lei,
      },
    ],
    payments: [{ id: meio, amount: Number(p.valor.toFixed(2)) }],
  }
}

export type RespostaVendus = { id?: string | number; number?: string; atcud?: string }

/** Um pedido HTTP ao Vendus. A chave vai como utilizador do Basic auth, nunca no erro devolvido. */
export async function criarDocumento(pedido: PedidoVendus, chave: string): Promise<RespostaVendus> {
  const auth = `Basic ${Buffer.from(`${chave}:`).toString('base64')}`
  const r = await fetch(`${BASE}/documents/`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(pedido),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  const txt = await r.text()
  if (!r.ok) throw new Error(`Vendus HTTP ${r.status}: ${txt.slice(0, 200).replaceAll(chave, '[chave]')}`)
  try {
    return JSON.parse(txt) as RespostaVendus
  } catch {
    throw new Error('Vendus devolveu resposta que não é JSON')
  }
}

/** O id da cobrança (ch_…) de um evento Stripe pago, ou null. Só lê; não emite nada. */
export async function chargeDoEvento(stripe: Stripe, event: Stripe.Event): Promise<string | null> {
  const pagarPi = async (pi: string | Stripe.PaymentIntent | null | undefined): Promise<string | null> => {
    if (!pi) return null
    const obj = typeof pi === 'string' ? await stripe.paymentIntents.retrieve(pi) : pi
    return typeof obj.latest_charge === 'string' ? obj.latest_charge : (obj.latest_charge?.id ?? null)
  }
  if (event.type === 'invoice.payment_succeeded') {
    const inv = event.data.object as Stripe.Invoice & { charge?: string | Stripe.Charge | null; payment_intent?: string | Stripe.PaymentIntent | null }
    if (typeof inv.charge === 'string') return inv.charge
    if (inv.charge && typeof inv.charge === 'object') return inv.charge.id
    return pagarPi(inv.payment_intent)
  }
  if (event.type === 'checkout.session.completed') {
    const s = event.data.object as Stripe.Checkout.Session
    if (s.payment_status !== 'paid') return null
    return pagarPi(s.payment_intent)
  }
  return null
}

export type ResultadoEmissao ={ estado: 'ignorada' | 'ja_emitida' | 'emitida' | 'erro'; motivo?: string; numero?: string }

/**
 * Emite a fatura-recibo de um pagamento Stripe. Não lança exceções: devolve o estado e grava-o em
 * `vendus_faturas`, para o webhook nunca falhar por causa do Vendus.
 */
export async function emitirFaturaDoPagamento(
  stripe: Stripe,
  db: SupabaseClient,
  chargeId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<ResultadoEmissao> {
  if (!emissaoAtiva()) return { estado: 'ignorada', motivo: 'VENDUS_EMISSAO_ATIVA desligado' }

  // Reserva atómica: dois eventos Stripe do mesmo pagamento (p. ex. sessão + fatura) não emitem duas vezes.
  const { error: reserva } = await db.from('vendus_faturas').insert({ charge_id: chargeId, estado: 'pendente' })
  if (reserva) {
    const { data: ja } = await db.from('vendus_faturas').select('estado, numero').eq('charge_id', chargeId).maybeSingle()
    if (ja?.estado === 'emitida') return { estado: 'ja_emitida', numero: ja.numero ?? undefined }
    if (ja?.estado !== 'erro') return { estado: 'ignorada', motivo: 'emissão já em curso' }
    // Estava em erro: reserva de novo, só se ainda estiver em erro.
    const { data: retomada } = await db
      .from('vendus_faturas')
      .update({ estado: 'pendente', erro: null, atualizado_em: new Date().toISOString() })
      .eq('charge_id', chargeId)
      .eq('estado', 'erro')
      .select('charge_id')
    if (!retomada?.length) return { estado: 'ignorada', motivo: 'emissão já em curso' }
  }

  try {
    const c = await stripe.charges.retrieve(chargeId)
    if (c.status !== 'succeeded' || !c.paid) return { estado: 'ignorada', motivo: 'cobrança não paga' }
    const dados: DadosPagamento = {
      chargeId,
      data: new Date(c.created * 1000).toISOString().slice(0, 10),
      valor: (c.amount - (c.amount_refunded ?? 0)) / 100,
      moeda: c.currency.toUpperCase(),
      nome: c.billing_details?.name ?? null,
      email: c.billing_details?.email ?? c.receipt_email ?? null,
      nif: c.metadata?.nif ?? null,
      descricao: c.description ?? null,
    }
    if (dados.moeda !== 'EUR') return { estado: 'ignorada', motivo: `moeda ${dados.moeda} fora do Vendus PT` }
    if (dados.valor <= 0) {
      await db.from('vendus_faturas').update({ estado: 'erro', erro: 'valor líquido zero', atualizado_em: new Date().toISOString() }).eq('charge_id', chargeId)
      return { estado: 'ignorada', motivo: 'valor líquido zero' }
    }
    const chave = env.VENDUS_API_KEY?.trim()
    if (!chave) throw new Error('VENDUS_API_KEY em falta')
    const pedido = montarPedido(dados, env)
    const doc = await criarDocumento(pedido, chave)
    const numero = doc.number ? String(doc.number) : null
    await db
      .from('vendus_faturas')
      .update({
        estado: 'emitida',
        documento_id: doc.id != null ? String(doc.id) : null,
        numero,
        atcud: doc.atcud ?? null,
        erro: null,
        atualizado_em: new Date().toISOString(),
      })
      .eq('charge_id', chargeId)
    return { estado: 'emitida', numero: numero ?? undefined }
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e)
    await db
      .from('vendus_faturas')
      .upsert({ charge_id: chargeId, estado: 'erro', erro: erro.slice(0, 500), atualizado_em: new Date().toISOString() }, { onConflict: 'charge_id' })
    console.error(`[VENDUS] fatura do pagamento ${chargeId} falhou:`, erro)
    return { estado: 'erro', motivo: erro }
  }
}
