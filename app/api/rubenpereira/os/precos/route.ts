import { NextRequest, NextResponse } from 'next/server'
import { ativosParaFlyer, limparSimbolos } from '@/lib/rubenpereira/os'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/rubenpereira/os/precos?s=BTC,ETH&moeda=eur
 * Preço, variação 24 h e logótipo (data URI) para o flyer DCA do OS do Rúben. Público e só de
 * leitura: dados de mercado da CoinGecko, até 8 símbolos, com cache de 1 min.
 */
export async function GET(req: NextRequest) {
  const simbolos = limparSimbolos(req.nextUrl.searchParams.get('s'))
  const moeda = req.nextUrl.searchParams.get('moeda') === 'usd' ? 'usd' : 'eur'
  if (!simbolos.length) return NextResponse.json({ ok: false, erro: 'Escolhe pelo menos um ativo.' }, { status: 400 })
  try {
    const r = await ativosParaFlyer(simbolos, moeda)
    return NextResponse.json({ ok: true, ...r, atualizado: new Date().toISOString(), fonte: 'CoinGecko' }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' },
    })
  } catch {
    return NextResponse.json({ ok: false, erro: 'Não consegui ler os preços agora. Tenta daqui a um minuto.' }, { status: 503 })
  }
}
