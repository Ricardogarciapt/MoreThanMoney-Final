import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { membroDoPedido } from '@/lib/mtmcharts/servidor'
import { limparEstado } from '@/lib/mtmcharts/estado'

export const dynamic = 'force-dynamic'

/**
 * O espaço de trabalho do /mtmcharts na conta: desenhos por símbolo, indicadores, disposição, tema…
 *   GET → { dados, atualizado_em } (dados = {} se ainda não há nada guardado ou a tabela não existe)
 *   PUT { dados } → grava (só chaves conhecidas; ver lib/mtmcharts/estado.ts)
 */
export async function GET(request: NextRequest) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const { data, error } = await getSupabaseAdmin().from('mtmcharts_estado').select('dados, atualizado_em').eq('user_id', uid).maybeSingle()
  if (error) return NextResponse.json({ dados: {}, atualizado_em: null, aviso: 'sem-tabela' })
  return NextResponse.json({ dados: data?.dados ?? {}, atualizado_em: data?.atualizado_em ?? null })
}

export async function PUT(request: NextRequest) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const corpo = (await request.json().catch(() => null)) as { dados?: unknown } | null
  const dados = limparEstado(corpo?.dados)
  if (!dados) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  if (JSON.stringify(dados).length > 900_000) return NextResponse.json({ error: 'Demasiados desenhos guardados.' }, { status: 413 })
  const atualizado_em = new Date().toISOString()
  const { error } = await getSupabaseAdmin().from('mtmcharts_estado').upsert({ user_id: uid, dados, atualizado_em }, { onConflict: 'user_id' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, atualizado_em })
}
