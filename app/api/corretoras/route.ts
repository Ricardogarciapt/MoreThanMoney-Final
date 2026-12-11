import { NextResponse } from 'next/server'
import { listarCorretoras, urlAbrirConta } from '@/lib/broker-links'

export const dynamic = 'force-dynamic'

/**
 * As corretoras parceiras ativas, tal como o admin as define em /admin/sales-machine.
 *
 * É a fonte única para o site, a app-mobile (e os APK, que a mostram), a app iOS nativa e os funis:
 * mudar o nome, a descrição ou os links de IB no admin muda tudo de uma vez. O `url` é sempre o
 * /abrir-conta da casa, nunca o link de IB direto, para a rotação diária e a contagem continuarem.
 */
export async function GET() {
  const corretoras = (await listarCorretoras())
    .filter((c) => c.ativo)
    .map((c) => ({
      slug: c.slug,
      nome: c.nome,
      descricao: c.descricao,
      validaPremium: c.valida_premium,
      url: urlAbrirConta(c.slug),
    }))
  return NextResponse.json(
    { corretoras },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  )
}
