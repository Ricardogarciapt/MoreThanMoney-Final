/**
 * Resumo dos números de um flyer, em JSON, para quem publica fora do site (bot do Circle Hub no VPS)
 * decidir se o flyer sai. 22/12/2026 (Ricardo): resultados negativos não se publicam em canal nenhum.
 *   ?d=YYYY-MM-DD (dia)  ou  ?w=YYYY-MM-DD (semana, segunda-feira)
 * Devolve { trades, ganhas, pips, publicar }.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { medirDia } from '@/lib/mtm-flyer/daily-stats'
import { getWeeklyFlyerStats } from '@/lib/mtm-flyer/weekly-stats'
import { resumoDaSemana } from '@/lib/mtm-flyer/visual'
import { podePublicarFlyer } from '@/lib/mtm-flyer/publicar-flyers'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DATA = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  const url = new URL(request.url)
  const d = url.searchParams.get('d')
  const w = url.searchParams.get('w')
  let estrategias
  if (d && DATA.test(d)) {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
    estrategias = (await medirDia(db, d)).estrategias
  } else if (w && DATA.test(w)) {
    estrategias = (await getWeeklyFlyerStats(w)).estrategias
  } else {
    return NextResponse.json({ error: 'indica ?d=YYYY-MM-DD ou ?w=YYYY-MM-DD' }, { status: 400 })
  }
  const r = resumoDaSemana(estrategias)
  return NextResponse.json(
    { trades: r.trades, ganhas: r.ganhas, pips: r.pips, publicar: podePublicarFlyer(r) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
