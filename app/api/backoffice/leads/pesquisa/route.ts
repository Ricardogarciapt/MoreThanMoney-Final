/**
 * PESQUISAR LEADS NO BACKOFFICE (30/11/2026): nome, telefone, email, @utilizador, com filtros por
 * estado, origem e funil. Só leitura. Quem vê a pesquisa é quem tem o CRM (`bo.gestao_crm`).
 *
 * O filtro de texto passa por uma lista de caracteres seguros: as vírgulas e parênteses partem a
 * sintaxe do `or()` do PostgREST, e % e _ são curingas do ILIKE — tiram-se, não se escapam.
 */
import { NextRequest, NextResponse } from 'next/server'
import { exigirCapacidade } from '@/lib/backoffice-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { ESTADOS_PIPELINE } from '@/lib/backoffice-vista'
import { FUNIS, SEM_FUNIL } from '@/lib/backoffice-funis'

export const dynamic = 'force-dynamic'

const LIMITE = 40
const ORIGEM = /^[a-z_]{1,40}$/

function textoSeguro(v: string | null): string {
  return (v ?? '').replace(/[,()%_*\\"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

export async function GET(request: NextRequest) {
  const ctx = await exigirCapacidade(request, 'bo.gestao_crm')
  if (ctx instanceof NextResponse) return ctx

  const sp = request.nextUrl.searchParams
  const q = textoSeguro(sp.get('q'))
  const estado = sp.get('estado') ?? ''
  const origem = sp.get('origem') ?? ''
  const funil = sp.get('funil') ?? ''

  if (estado && !(ESTADOS_PIPELINE as readonly string[]).includes(estado)) return NextResponse.json({ error: 'Estado desconhecido.' }, { status: 400 })
  if (origem && !ORIGEM.test(origem)) return NextResponse.json({ error: 'Origem inválida.' }, { status: 400 })
  if (funil && funil !== SEM_FUNIL && !(FUNIS as readonly string[]).includes(funil)) return NextResponse.json({ error: 'Funil desconhecido.' }, { status: 400 })
  if (q.length < 2 && !estado && !origem && !funil) {
    return NextResponse.json({ ok: true, linhas: [], aviso: 'Escreve pelo menos 2 letras ou escolhe um filtro.' })
  }

  let consulta = getSupabaseAdmin()
    .from('vendas_negocios')
    .select('id, nome, telefone, email, telegram_username, instagram_handle, estado, origem, funil, criado_em')
    .order('criado_em', { ascending: false })
    .limit(LIMITE)

  if (q) {
    consulta = consulta.or(
      ['nome', 'telefone', 'email', 'telegram_username', 'instagram_handle'].map((c) => `${c}.ilike.%${q}%`).join(','),
    )
  }
  if (estado) consulta = consulta.eq('estado', estado)
  if (origem) consulta = consulta.eq('origem', origem)
  if (funil === SEM_FUNIL) consulta = consulta.is('funil', null)
  else if (funil) consulta = consulta.eq('funil', funil)

  const { data, error } = await consulta
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, linhas: data ?? [], limite: LIMITE })
}
