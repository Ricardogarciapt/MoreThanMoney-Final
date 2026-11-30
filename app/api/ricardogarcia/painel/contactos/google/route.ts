import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { requireSuperAdmin } from '@/lib/super-admin'
import { contactosDoGoogle } from '@/lib/agenda/google'
import { gravarContactos } from '@/lib/ricardogarcia/contactos-importar'

export const dynamic = 'force-dynamic'

const ANFITRIAO_RICARDO = '215dd36f-ccd8-43df-9436-29554eceb560'

// Importa os contactos do Google do Ricardo (mesma ligação da agenda, só leitura).
export async function POST(req: NextRequest) {
  const bloqueio = await requireSuperAdmin(req)
  if (bloqueio) return bloqueio
  const { data: a } = await getSupabaseAdmin().from('agenda_anfitrioes').select('*').eq('id', ANFITRIAO_RICARDO).maybeSingle()
  if (!a || !a.google_ligado) {
    return NextResponse.json({ ok: false, erro: 'Liga primeiro o Google Calendar.', precisaLigar: true }, { status: 400 })
  }
  try {
    const lidos = await contactosDoGoogle(a as any)
    if (!lidos.length) return NextResponse.json({ ok: false, erro: 'Não encontrei contactos nesta conta Google.' }, { status: 400 })
    const r = await gravarContactos(lidos)
    return NextResponse.json({ ok: true, ...r })
  } catch (e: any) {
    if (e?.code === 'sem_ambito_contactos') {
      return NextResponse.json({ ok: false, erro: 'Falta dar acesso aos contactos. Liga o Google de novo e aceita também os contactos.', precisaLigar: true }, { status: 403 })
    }
    return NextResponse.json({ ok: false, erro: 'Não consegui ler os contactos do Google. Tenta de novo.' }, { status: 502 })
  }
}
