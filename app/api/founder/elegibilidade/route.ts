import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { elegibilidadeFounder } from '@/lib/founder'

export const dynamic = 'force-dynamic'

/** GET com Bearer da sessão → a pessoa tem direito ao MTM Founder? (página /founder) */
export async function GET(request: NextRequest) {
  const auth = request.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return NextResponse.json({ ok: false, motivo: 'sem_sessao' })
  const db = getSupabaseAdmin()
  const { data: { user } } = await db.auth.getUser(auth.slice(7))
  if (!user) return NextResponse.json({ ok: false, motivo: 'sem_sessao' })
  const e = await elegibilidadeFounder(db, user.id)
  // O saldo não sai para o browser: só o veredicto e o motivo.
  return NextResponse.json({ ok: e.ok, motivo: e.motivo })
}
