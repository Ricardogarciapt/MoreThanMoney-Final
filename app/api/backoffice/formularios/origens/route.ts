/**
 * AS ENTRADAS POR CAMPANHA E FUNIL (30/11/2026): de onde vêm os contactos que entram no pipeline.
 *
 * O módulo Formulários só lista os formulários que o admin cria. Os leads de anúncios (Meta Lead Ads),
 * do site, do Telegram e da agenda também são formulários de entrada e ficavam de fora. Esta rota
 * conta-os por origem, em leitura. Não escreve nada.
 */
import { NextRequest, NextResponse } from 'next/server'
import { exigirCapacidade } from '@/lib/backoffice-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

export const dynamic = 'force-dynamic'

const ROTULOS: Record<string, string> = {
  meta_lead_ads: 'Anúncios Meta (formulário de lead)',
  formulario: 'Formulário do site',
  telegram: 'Funil do Telegram',
  instagram: 'Comentário no Instagram',
  threads: 'Threads',
  agenda: 'Agenda (marcação)',
  skool: 'Skool',
  corretora: 'Rede de corretora',
  base: 'Base de membros',
  whatsapp_import: 'Lista WhatsApp importada',
}

export async function GET(request: NextRequest) {
  const ctx = await exigirCapacidade(request, 'bo.gestao_crm')
  if (ctx instanceof NextResponse) return ctx
  const { data, error } = await getSupabaseAdmin().from('vendas_negocios').select('origem, criado_em').limit(10000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const porOrigem = new Map<string, { total: number; ultimo: string | null }>()
  for (const r of (data ?? []) as Array<{ origem: string | null; criado_em: string | null }>) {
    const k = r.origem || 'sem_origem'
    const acc = porOrigem.get(k) ?? { total: 0, ultimo: null }
    acc.total += 1
    if (r.criado_em && (!acc.ultimo || r.criado_em > acc.ultimo)) acc.ultimo = r.criado_em
    porOrigem.set(k, acc)
  }
  const linhas = [...porOrigem.entries()]
    .map(([origem, v]) => ({ origem, rotulo: ROTULOS[origem] ?? origem, total: v.total, ultimo: v.ultimo }))
    .sort((a, b) => b.total - a.total)
  return NextResponse.json({ ok: true, linhas })
}
