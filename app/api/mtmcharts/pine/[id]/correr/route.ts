import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { correrPine, eFalha, type VelaP } from '@/lib/pine'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_VELAS = 5000

/**
 * POST { velas, ticker, mintick, tfSeg, inputs? } → o RESULTADO do script (plots, desenhos, alertas),
 * nunca a fonte. É assim que um cliente corre um script da casa tornado permanente sem o ver: o motor
 * Pine corre aqui, no servidor. O dono (ou um script permanente) pode; mais ninguém.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const corpo = (await request.json().catch(() => null)) as { velas?: unknown; ticker?: unknown; mintick?: unknown; tfSeg?: unknown; inputs?: unknown } | null
  if (!corpo || !Array.isArray(corpo.velas)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const velas: VelaP[] = []
  for (const v of corpo.velas.slice(-MAX_VELAS)) {
    const x = v as Record<string, unknown>
    const vela = { t: Number(x.t), o: Number(x.o), h: Number(x.h), l: Number(x.l), c: Number(x.c), v: Number(x.v ?? 0) || 0 }
    if (![vela.t, vela.o, vela.h, vela.l, vela.c].every(Number.isFinite)) return NextResponse.json({ error: 'Velas inválidas.' }, { status: 400 })
    velas.push(vela)
  }
  if (!velas.length) return NextResponse.json({ error: 'Sem velas.' }, { status: 400 })
  const { data, error } = await getSupabaseAdmin().from('mtmcharts_scripts').select('user_id, codigo, permanente').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || (data.user_id !== uid && !data.permanente)) return NextResponse.json({ error: 'Script não encontrado.' }, { status: 404 })
  const tfSeg = Number(corpo.tfSeg)
  const r = correrPine(String(data.codigo), {
    velas,
    ticker: String(corpo.ticker ?? '').slice(0, 30) || 'MTM',
    mintick: Number(corpo.mintick) > 0 ? Number(corpo.mintick) : 0.01,
    tfSeg: Number.isFinite(tfSeg) && tfSeg > 0 ? tfSeg : 900,
    inputs: corpo.inputs && typeof corpo.inputs === 'object' ? (corpo.inputs as Record<string, unknown>) : undefined,
    maxIteracoes: 500_000,
  })
  // A falha de um script fechado não diz a linha a quem não é o dono (seria um pedaço da fonte).
  if (eFalha(r)) return NextResponse.json({ falha: data.user_id === uid ? r : { erro: 'O script falhou nestas velas.' } })
  return NextResponse.json({ r: JSON.parse(JSON.stringify(r, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v))) })
}
