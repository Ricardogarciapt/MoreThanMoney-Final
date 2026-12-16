/**
 * CARREGAR O FICHEIRO DE UM PRODUTO PAGO — só admin.
 *
 * Devolve um URL de upload assinado (válido 2 h) para o caminho fixo do produto no bucket privado
 * `downloads-produtos`. Assim o instalador sobe a partir do Mac sem a chave de serviço sair do
 * servidor: o token só serve para ESTE ficheiro, e caduca sozinho.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { BUCKET_DOWNLOADS, DOWNLOADS } from '@/lib/downloads/produtos-digitais'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { configR2, urlAssinadoR2 } from '@/lib/downloads/r2'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const negado = await requireAdmin(request)
  if (negado) return negado

  const { slug } = await ctx.params
  const ficheiro = DOWNLOADS[slug]
  if (!ficheiro) return NextResponse.json({ error: 'Produto sem download' }, { status: 404 })

  // Com o R2 configurado, devolve um PUT pré-assinado de 2 h (R2 aceita até 5 GB num só PUT).
  const r2 = configR2()
  if (r2) {
    return NextResponse.json(
      { destino: 'r2', caminho: ficheiro.caminho, signedUrl: urlAssinadoR2(r2, 'PUT', ficheiro.caminho, 7200) },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const { data, error } = await getSupabaseAdmin()
    .storage.from(BUCKET_DOWNLOADS)
    .createSignedUploadUrl(ficheiro.caminho, { upsert: true })
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Falhou' }, { status: 502 })

  return NextResponse.json(
    { bucket: BUCKET_DOWNLOADS, caminho: ficheiro.caminho, signedUrl: data.signedUrl, token: data.token },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
