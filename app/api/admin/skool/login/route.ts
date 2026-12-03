import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/lib/super-admin'
import { guardarCredenciaisSkool, renovarSessaoSkool } from '@/lib/skool/login'

export const dynamic = 'force-dynamic'

/**
 * Guarda o email e a palavra-passe do Skool (cifrados) e testa o login.
 * Só o super admin. Nunca devolve as credenciais.
 */
export async function POST(request: NextRequest) {
  const negado = await requireSuperAdmin(request)
  if (negado) return negado
  const corpo = (await request.json().catch(() => ({}))) as { email?: string; password?: string }
  try {
    await guardarCredenciaisSkool({ email: String(corpo.email ?? ''), password: String(corpo.password ?? '') })
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : 'falhou' }, { status: 400 })
  }
  const teste = await renovarSessaoSkool()
  return NextResponse.json({ ok: teste.ok, ...(teste.ok ? { sessaoRenovada: true } : { erro: teste.erro }) })
}
