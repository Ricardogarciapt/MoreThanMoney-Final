/**
 * DESCARREGAR UM PRODUTO PAGO — a app, o instalador.
 *
 * A mesma porta da Biblioteca (`temAcessoAoProduto`): compra paga, conta activa, ou admin. Só
 * depois disso se assina um link de 24 h para o ficheiro no bucket privado e se redireciona.
 * Sem sessão vai ao login e volta aqui.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { BUCKET_DOWNLOADS, DOWNLOADS, VALIDADE_LINK_S } from '@/lib/downloads/produtos-digitais'
import { temAcessoAoProduto } from '@/lib/marketplace/regras'
import { comprasDoMembro } from '@/lib/marketplace/servidor'
import { sessaoDoMembro } from '@/lib/marketplace/sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { configR2, urlAssinadoR2 } from '@/lib/downloads/r2'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const ficheiro = DOWNLOADS[slug]
  if (!ficheiro) return NextResponse.json({ error: 'Produto sem download' }, { status: 404 })

  const sessao = await sessaoDoMembro(request)
  if (!sessao) {
    const volta = encodeURIComponent(`/api/downloads/${slug}`)
    return NextResponse.redirect(new URL(`/login?redirect=${volta}`, request.url))
  }

  const db = getSupabaseAdmin()
  const { data: produto } = await db.from('marketplace_produtos').select('id').eq('slug', slug).maybeSingle()
  if (!produto) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

  const compras = await comprasDoMembro(sessao.userId)
  if (!temAcessoAoProduto(compras, produto.id as string, new Date().toISOString(), sessao.perfil)) {
    return NextResponse.redirect(new URL(`/marketplace/${slug}`, request.url))
  }

  // R2 primeiro (ficheiros grandes, decisão de 16/12); Supabase fica como recurso.
  const r2 = configR2()
  if (r2) {
    const url = urlAssinadoR2(r2, 'GET', ficheiro.caminho, VALIDADE_LINK_S, ficheiro.nome)
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'no-store' } })
  }

  const { data, error } = await db.storage
    .from(BUCKET_DOWNLOADS)
    .createSignedUrl(ficheiro.caminho, VALIDADE_LINK_S, { download: ficheiro.nome })
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: 'Ficheiro indisponível. Fala connosco em morethanmoney.pt.' }, { status: 503 })
  }
  return NextResponse.redirect(data.signedUrl, { headers: { 'Cache-Control': 'no-store' } })
}
