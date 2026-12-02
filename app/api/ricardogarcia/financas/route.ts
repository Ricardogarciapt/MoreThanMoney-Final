/**
 * PAINEL FISCAL DO RICARDO — só o super admin (decisão do Ricardo, 2/12/2026).
 *
 * GET  devolve: regime, prazos dos próximos 60 dias (com quem trata), o que já está feito, fechos
 *      mensais, pagamentos Stripe do ano por mês, pagamentos por faturar, faturas marcadas, despesas
 *      MTM do ano e uma estimativa de IRS/SS marcada como estimativa.
 * POST muda o estado de uma obrigação (feita / por fazer) ou o regime (ENI/empresa, IVA).
 *
 * Não submete nada à AT, não paga nada e não emite faturas: mostra e regista o que o Ricardo confirma.
 * As credenciais do Portal das Finanças nunca passam por aqui.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { requireSuperAdmin } from '@/lib/super-admin'
import { getStripeClient } from '@/lib/stripe-client'
import { lerVendas } from '@/lib/financas/fecho-mes'
import { prazosDoAno, proximosPrazos, type Regime, type RegimeIva, type Entidade } from '@/lib/financas/prazos-fiscais'
import { estimarAnual } from '@/lib/financas/irs-estimativa'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const CHAVE_REGIME = 'financas_regime'
const CHAVE_FEITAS = 'financas_obrigacoes_feitas'
const ENTIDADES: Entidade[] = ['eni', 'empresa']
const IVAS: RegimeIva[] = ['mensal', 'trimestral', 'isento']

/** `site_settings.value` pode vir como jsonb ou como texto JSON, conforme a coluna. */
function lerJson(v: unknown): unknown {
  if (typeof v === 'string') {
    try {
      return JSON.parse(v)
    } catch {
      return null
    }
  }
  return v ?? null
}

async function lerSetting(key: string): Promise<unknown> {
  const { data } = await getSupabaseAdmin().from('site_settings').select('value').eq('key', key).maybeSingle()
  return lerJson(data?.value)
}

async function gravarSetting(key: string, value: unknown) {
  const { error } = await getSupabaseAdmin()
    .from('site_settings')
    .upsert({ key, value }, { onConflict: 'key' })
  if (error) throw new Error(error.message)
}

const arred = (v: number) => Math.round(v * 100) / 100

export async function GET(req: NextRequest) {
  const bloqueio = await requireSuperAdmin(req)
  if (bloqueio) return bloqueio

  const db = getSupabaseAdmin()
  const agora = new Date()
  const hoje = agora.toISOString().slice(0, 10)
  const ano = Number(hoje.slice(0, 4))
  const mesAtual = agora.getUTCMonth() + 1

  const regimeGuardado = (lerJson(await lerSetting(CHAVE_REGIME)) ?? {}) as Partial<Regime>
  const regime: Regime = { entidade: regimeGuardado.entidade ?? null, iva: regimeGuardado.iva ?? null }
  const feitas = new Set(((await lerSetting(CHAVE_FEITAS)) as string[] | null) ?? [])

  const prazos = proximosPrazos(hoje, regime, 60).map((p) => ({ ...p, feito: feitas.has(p.id) }))
  // Sem regime confirmado, mostra o calendário das duas hipóteses para não esconder nenhum prazo.
  const calendarioAno = prazosDoAno(ano, regime).map((p) => ({ ...p, feito: feitas.has(p.id) }))

  const [fechos, porFaturar, faturadas, despesas] = await Promise.all([
    db.from('financas_fechos').select('mes, resumo, ficheiros, gerado_em').order('mes', { ascending: false }).limit(12),
    db.from('financas_por_faturar').select('charge_id, data, valor, reembolsado, moeda, cliente_email, produto')
      .is('faturado_em', null).order('data', { ascending: true }).limit(200),
    db.from('financas_por_faturar').select('valor, reembolsado, moeda, faturado_em, numero_fatura')
      .gte('faturado_em', `${ano}-01-01`).limit(5000),
    db.from('financas_despesas').select('valor, iva, moeda, entidade, data')
      .eq('entidade', 'mtm').gte('data', `${ano}-01-01`).lt('data', `${ano + 1}-01-01`).limit(5000),
  ])

  const pendentes = (porFaturar.data ?? []).map((p: any) => ({ ...p, valor: Number(p.valor), reembolsado: Number(p.reembolsado) }))
  const faturadasAno = (faturadas.data ?? []) as any[]

  // Receitas Stripe do ano, mês a mês (bruto e reembolsos). Taxas e saldo ficam no fecho mensal.
  const stripeMeses: { mes: string; n: number; bruto: number; reembolsado: number; porMoeda: Record<string, number> }[] = []
  let stripeErro: string | null = null
  try {
    const stripe = getStripeClient()
    for (let m = 1; m <= mesAtual; m++) {
      const mes = `${ano}-${String(m).padStart(2, '0')}`
      const vendas = await lerVendas(stripe, mes)
      const porMoeda: Record<string, number> = {}
      let bruto = 0
      let reembolsado = 0
      for (const v of vendas) {
        porMoeda[v.moeda] = arred((porMoeda[v.moeda] ?? 0) + v.valor)
        if (v.moeda === 'EUR') {
          bruto += v.valor
          reembolsado += v.reembolsado
        }
      }
      stripeMeses.push({ mes, n: vendas.length, bruto: arred(bruto), reembolsado: arred(reembolsado), porMoeda })
    }
  } catch (e) {
    stripeErro = e instanceof Error ? e.message.slice(0, 200) : 'erro desconhecido'
  }
  const stripeEurosAno = arred(stripeMeses.reduce((s, m) => s + m.bruto - m.reembolsado, 0))

  // Estimativa: faturação EUR do ano até agora e projeção para o ano inteiro, sempre marcadas.
  const decorridos = mesAtual
  const projecao = decorridos > 0 ? arred((stripeEurosAno * 12) / decorridos) : 0
  const estimativa = {
    base: 'Stripe em EUR, ano até agora',
    ateAgora: estimarAnual(stripeEurosAno),
    projecaoAnual: estimarAnual(projecao),
    aviso: 'Estimativa indicativa com parâmetros por confirmar. Não é um valor a pagar nem substitui o contabilista.',
  }

  return NextResponse.json({
    hoje,
    ano,
    regime: { ...regime, definido: !!(regime.entidade && regime.iva) },
    prazos,
    calendarioAno,
    obrigacoesFeitas: [...feitas],
    fechos: fechos.data ?? [],
    faturacao: {
      stripeMeses,
      stripeEurosAno,
      stripeErro,
      pendentes,
      pendentesTotal: arred(pendentes.reduce((s, p) => s + p.valor - p.reembolsado, 0)),
      faturadasAno: faturadasAno.length,
      faturadasAnoValor: arred(faturadasAno.reduce((s, p) => s + Number(p.valor) - Number(p.reembolsado), 0)),
      vendus: 'Sem ligação de dados ainda: as faturas emitidas no Vendus entram quando a faturação automática estiver ligada.',
    },
    despesasMtmAno: {
      n: despesas.data?.length ?? 0,
      total: arred((despesas.data ?? []).reduce((s: number, d: any) => s + Number(d.valor), 0)),
      iva: arred((despesas.data ?? []).reduce((s: number, d: any) => s + Number(d.iva ?? 0), 0)),
    },
    estimativa,
    portal: 'https://www.portaldasfinancas.gov.pt',
  })
}

export async function POST(req: NextRequest) {
  const bloqueio = await requireSuperAdmin(req)
  if (bloqueio) return bloqueio

  let b: any = {}
  try {
    b = await req.json()
  } catch {
    return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  }

  try {
    if (b.acao === 'obrigacao') {
      const id = String(b.id ?? '')
      if (!/^[a-z0-9-]{3,80}$/.test(id)) return NextResponse.json({ error: 'Obrigação inválida' }, { status: 400 })
      const atuais = new Set(((await lerSetting(CHAVE_FEITAS)) as string[] | null) ?? [])
      if (b.feita) atuais.add(id)
      else atuais.delete(id)
      await gravarSetting(CHAVE_FEITAS, [...atuais].slice(-500))
      return NextResponse.json({ ok: true, feitas: [...atuais] })
    }
    if (b.acao === 'regime') {
      const entidade = ENTIDADES.includes(b.entidade) ? b.entidade : null
      const iva = IVAS.includes(b.iva) ? b.iva : null
      if (!entidade || !iva) return NextResponse.json({ error: 'Regime inválido' }, { status: 400 })
      await gravarSetting(CHAVE_REGIME, { entidade, iva })
      return NextResponse.json({ ok: true, regime: { entidade, iva } })
    }
    return NextResponse.json({ error: 'Ação desconhecida' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Erro' }, { status: 500 })
  }
}
