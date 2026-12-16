import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { eAdmin } from '@/lib/mtmcharts/servidor'

export const dynamic = 'force-dynamic'

/**
 * MTM CHARTS — a fonte dos scripts MTM (docs/pine), SÓ PARA ADMINS.
 * Os clientes usam os estudos MTM pelo menu do gráfico (motores portados); o código não lhes chega
 * por esta app. GET → lista; GET ?nome=x.pine → { nome, codigo }.
 */
const PASTA = path.join(process.cwd(), 'docs', 'pine')
const NOME_VALIDO = /^[A-Za-z0-9._-]+\.(pine|txt)$/

export async function GET(request: NextRequest) {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  if (!(await eAdmin(getSupabaseAdmin(), uid))) return NextResponse.json({ error: 'Só para administradores.' }, { status: 403 })
  const nome = request.nextUrl.searchParams.get('nome')
  try {
    if (nome) {
      if (!NOME_VALIDO.test(nome)) return NextResponse.json({ error: 'Nome inválido.' }, { status: 400 })
      const codigo = await fs.readFile(path.join(PASTA, nome), 'utf8')
      return NextResponse.json({ nome, codigo })
    }
    const lista = (await fs.readdir(PASTA)).filter((f) => NOME_VALIDO.test(f)).sort()
    return NextResponse.json({ scripts: lista })
  } catch {
    return NextResponse.json({ error: 'Scripts MTM indisponíveis.' }, { status: 404 })
  }
}
