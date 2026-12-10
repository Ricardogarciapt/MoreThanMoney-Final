import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-api-helpers'
import { listOpenPositions, closePositionById } from '@/lib/mtmcopy/metaapi'

/**
 * Admin: lista (GET) ou fecha a mercado (POST) posições de UMA conta MetaApi.
 * Para corrigir erros do copy (ex.: ordens órfãs que abriram na corretora mas ficaram como «erro»).
 * GET  ?account=<metaapiId>
 * POST { account, direcao?: 'buy'|'sell'|'todas', simbolo?, ids?: string[] }  — sem filtros fecha TODAS.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Pos = { id: string; symbol?: string; type?: string; volume?: number; openPrice?: number; profit?: number }

const resumo = (p: Pos) => ({ id: String(p.id), simbolo: p.symbol ?? '?', tipo: p.type ?? '?', volume: p.volume ?? 0, abertura: p.openPrice ?? null, lucro: p.profit ?? null })

export async function GET(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const account = req.nextUrl.searchParams.get('account')?.trim()
  if (!account) return NextResponse.json({ ok: false, error: 'account em falta' }, { status: 400 })
  const pos = (await listOpenPositions(account)) as Pos[]
  return NextResponse.json({ ok: true, account, posicoes: pos.map(resumo) })
}

export async function POST(req: NextRequest) {
  const negado = await requireAdmin(req)
  if (negado) return negado
  const b = (await req.json().catch(() => ({}))) as { account?: string; direcao?: string; simbolo?: string; ids?: string[] }
  const account = b.account?.trim()
  if (!account) return NextResponse.json({ ok: false, error: 'account em falta' }, { status: 400 })
  const dir = (b.direcao ?? 'todas').toLowerCase()
  const antes = (await listOpenPositions(account)) as Pos[]
  const alvo = antes.filter((p) => {
    if (b.ids?.length && !b.ids.map(String).includes(String(p.id))) return false
    if (b.simbolo && p.symbol !== b.simbolo) return false
    if (dir === 'sell' && p.type !== 'POSITION_TYPE_SELL') return false
    if (dir === 'buy' && p.type !== 'POSITION_TYPE_BUY') return false
    return true
  })
  const fechos = []
  for (const p of alvo) {
    const r = await closePositionById(account, String(p.id))
    fechos.push({ ...resumo(p), ok: r.success, erro: r.error ?? null })
  }
  const depois = (await listOpenPositions(account)) as Pos[]
  console.log('[admin/fechar-posicoes]', account, JSON.stringify(fechos))
  return NextResponse.json({ ok: true, account, fechos, abertasDepois: depois.map(resumo) })
}
