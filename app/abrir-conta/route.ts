import { NextResponse } from 'next/server'
import { linkDoDia, contarClique, listarCorretoras } from '@/lib/broker-links'

export const dynamic = 'force-dynamic'

/**
 * /abrir-conta — o único endereço de "abrir conta na corretora" que deve andar por aí.
 *
 * É este que vai para o site, para o Telegram, para as apps e para os funis. Assim, mudar de IB,
 * acrescentar um, ou corrigir um link partido é uma edição no painel — e não uma caça a links
 * espalhados por vinte sítios, alguns deles já impressos em imagens.
 */
export async function GET(req: Request) {
  // ?corretora=<slug> roda os links dessa corretora (definidos no admin); sem parâmetro, a primeira
  // corretora ativa (PU Prime por omissão, o funil do Telegram é PU Prime).
  const pedida = (new URL(req.url).searchParams.get('corretora') || '').toLowerCase()
  const corretoras = (await listarCorretoras()).filter((c) => c.ativo)
  const alvo = corretoras.find((c) => c.slug === pedida)?.slug ?? corretoras[0]?.slug ?? 'puprime'
  const { url, id } = await linkDoDia(alvo)
  await contarClique(id)
  return NextResponse.redirect(url, { status: 302 })
}
