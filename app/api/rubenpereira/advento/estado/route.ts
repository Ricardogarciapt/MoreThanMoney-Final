import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { DIAS_ADVENTO, DIAS_PARA_PREMIUM, faltamParaPremium, linguaValida, type LinguaAdvento } from '@/lib/rubenpereira/advento'

export const dynamic = 'force-dynamic'

// Estado do calendário de quem tem o token. Ofertas só aparecem nos dias já abertos.
export async function GET(req: NextRequest) {
  const token = String(req.nextUrl.searchParams.get('t') || '')
  if (!/^[0-9a-f]{48}$/.test(token)) return NextResponse.json({ ok: false, erro: 'token' }, { status: 401 })

  const db = getSupabaseAdmin()
  const { data: ins } = await db.from('advento_ruben_inscritos').select('id, nome, lingua').eq('token', token).maybeSingle()
  if (!ins) return NextResponse.json({ ok: false, erro: 'token' }, { status: 401 })

  const lingua: LinguaAdvento = linguaValida(ins.lingua)
  const [{ data: abertos }, { data: recs }] = await Promise.all([
    db.from('advento_ruben_dias').select('dia, aberto_em').eq('inscrito_id', ins.id),
    db.from('advento_ruben_recompensas').select(`dia, cripto, oferta_${lingua}, link, ativo`).order('dia'),
  ])
  // Lições (licao_*): a coluna só existe depois da migração 290. Sem ela a página segue sem lição.
  const { data: licoesRows } = await db.from('advento_ruben_recompensas').select(`dia, licao_${lingua}`)
  const licoes = new Map((licoesRows || []).map((l) => [l.dia as number, ((l as Record<string, unknown>)[`licao_${lingua}`] as string | null) || null]))
  const abertosSet = new Map((abertos || []).map((d) => [d.dia as number, d.aberto_em as string]))
  const dias = (recs || []).map((r) => {
    const aberto = abertosSet.has(r.dia as number)
    const oferta = (r as Record<string, unknown>)[`oferta_${lingua}`] as string | null
    return {
      dia: r.dia,
      cripto: r.cripto || null,
      ativo: r.ativo !== false,
      aberto,
      oferta: aberto ? oferta : null,
      link: aberto ? r.link || null : null,
      licao: aberto ? licoes.get(r.dia as number) || null : null,
    }
  })
  const total = abertosSet.size
  return NextResponse.json({
    ok: true,
    nome: ins.nome,
    lingua,
    diasTotal: DIAS_ADVENTO,
    diasAbertos: total,
    diasParaPremium: DIAS_PARA_PREMIUM,
    faltamParaPremium: faltamParaPremium(total),
    dias,
  })
}
