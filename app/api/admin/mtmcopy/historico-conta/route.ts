import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { lerHistorico } from '@/lib/mtmcopy/metaapi'

export const dynamic = 'force-dynamic'

/**
 * HISTÓRICO DE NEGOCIAÇÃO DE UMA CONTA DE CORRETORA (admin, SÓ LEITURA).
 *
 * Serve para confirmar se uma ordem chegou à corretora: lê os deals da conta MetaApi nessa janela
 * e devolve-os tal como a MetaApi os dá. Não escreve nada na base nem na corretora.
 *
 * GET ?accountId=<id MetaApi>&from=<ISO, omissão: 6 h atrás>&to=<ISO, omissão: agora>
 *
 * Quando a leitura falha devolve 502 (não uma lista vazia), para não confundir "não negociou"
 * com "não consegui ler".
 */
export async function GET(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado

  const sp = req.nextUrl.searchParams
  const accountId = (sp.get('accountId') ?? '').trim()
  if (!/^[0-9a-f-]{20,}$/i.test(accountId)) {
    return NextResponse.json({ error: 'accountId inválido' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }

  const agora = new Date()
  const de = sp.get('from') ? new Date(String(sp.get('from'))) : new Date(agora.getTime() - 6 * 3600 * 1000)
  const ate = sp.get('to') ? new Date(String(sp.get('to'))) : agora
  if (!Number.isFinite(de.getTime()) || !Number.isFinite(ate.getTime()) || de >= ate) {
    return NextResponse.json({ error: 'janela de datas inválida' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }

  try {
    const deals = await lerHistorico(accountId, de, ate)
    if (deals == null) {
      return NextResponse.json({ error: 'leitura do histórico falhou' }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
    }
    return NextResponse.json({
      accountId,
      de: de.toISOString(),
      ate: ate.toISOString(),
      total: deals.length,
      deals,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[admin/mtmcopy/historico-conta]', e)
    return NextResponse.json({ error: 'erro interno' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
