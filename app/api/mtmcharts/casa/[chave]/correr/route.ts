import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { membroDoPedido } from '@/lib/mtmcharts/servidor'
import { PINE_CASA } from '@/lib/mtmcharts/pine-casa'
import { correrPine, eFalha, type VelaP } from '@/lib/pine'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_VELAS = 5000
const CACHE = new Map<string, string>()

/**
 * POST { velas, ticker, mintick, tfSeg, inputs? } → o resultado do Pine ORIGINAL da estratégia MTM
 * (plots, caixas, linhas, etiquetas, tabelas), nunca a fonte. Para membros com acesso ao MTM Charts.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ chave: string }> }) {
  const { chave } = await params
  const ficheiro = PINE_CASA[chave]
  if (!ficheiro) return NextResponse.json({ error: 'Estratégia sem Pine.' }, { status: 404 })
  const uid = await membroDoPedido(request)
  if (typeof uid !== 'string') return uid
  const corpo = (await request.json().catch(() => null)) as { velas?: unknown; ticker?: unknown; mintick?: unknown; tfSeg?: unknown; inputs?: unknown } | null
  if (!corpo || !Array.isArray(corpo.velas)) return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400 })
  const velas: VelaP[] = []
  for (const v of corpo.velas.slice(-MAX_VELAS)) {
    const x = v as Record<string, unknown>
    const vela = { t: Number(x.t), o: Number(x.o), h: Number(x.h), l: Number(x.l), c: Number(x.c), v: Number(x.v ?? 0) || 0 }
    if (![vela.t, vela.o, vela.h, vela.l, vela.c].every(Number.isFinite)) return NextResponse.json({ error: 'Velas inválidas.' }, { status: 400 })
    velas.push(vela)
  }
  if (!velas.length) return NextResponse.json({ error: 'Sem velas.' }, { status: 400 })
  let codigo = CACHE.get(ficheiro)
  if (!codigo) {
    try { codigo = await fs.readFile(path.join(process.cwd(), 'docs', 'pine', ficheiro), 'utf8') } catch { return NextResponse.json({ error: 'Estudo indisponível.' }, { status: 404 }) }
    CACHE.set(ficheiro, codigo)
  }
  const tfSeg = Number(corpo.tfSeg)
  const r = correrPine(codigo, {
    velas,
    ticker: String(corpo.ticker ?? '').slice(0, 30) || 'MTM',
    mintick: Number(corpo.mintick) > 0 ? Number(corpo.mintick) : 0.01,
    tfSeg: Number.isFinite(tfSeg) && tfSeg > 0 ? tfSeg : 900,
    inputs: corpo.inputs && typeof corpo.inputs === 'object' ? (corpo.inputs as Record<string, unknown>) : undefined,
    ultimaAberta: true,
    maxIteracoes: 2_000_000,
  })
  if (eFalha(r)) return NextResponse.json({ falha: { erro: 'O estudo falhou nestas velas.' } })
  return NextResponse.json({ r: JSON.parse(JSON.stringify(r, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v))) })
}
