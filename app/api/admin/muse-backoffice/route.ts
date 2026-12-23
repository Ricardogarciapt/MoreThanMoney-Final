import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireSuperAdmin } from '@/lib/super-admin'
import { gravarPrivado, lerPrivado } from '@/lib/museai/cliente'
import { CHAVE_MCP_BACKOFFICE } from '@/lib/agentes/agente-externo-mcp'

export const dynamic = 'force-dynamic'

/**
 * Ecrã /admin/muse-backoffice. Só o super admin.
 *  GET  → { conector: gerado? }
 *  POST → gera (ou roda) a chave do conector do back-office e devolve o URL UMA vez.
 */
export async function GET(req: NextRequest) {
  const recusa = await requireSuperAdmin(req)
  if (recusa) return recusa
  const conector = Boolean(process.env.BACKOFFICE_MCP_TOKEN?.trim() || (await lerPrivado(CHAVE_MCP_BACKOFFICE)))
  return NextResponse.json({ ok: true, conector, origem: process.env.BACKOFFICE_MCP_TOKEN?.trim() ? 'env' : 'cofre' })
}

export async function POST(req: NextRequest) {
  const recusa = await requireSuperAdmin(req)
  if (recusa) return recusa
  if (process.env.BACKOFFICE_MCP_TOKEN?.trim()) {
    return NextResponse.json({ ok: false, erro: 'A chave está na env BACKOFFICE_MCP_TOKEN; roda-a na Vercel.' }, { status: 409 })
  }
  const token = randomBytes(32).toString('hex')
  try {
    await gravarPrivado(CHAVE_MCP_BACKOFFICE, token)
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : 'falhou' }, { status: 500 })
  }
  const origem = req.nextUrl.origin.includes('localhost') ? req.nextUrl.origin : 'https://www.morethanmoney.pt'
  return NextResponse.json({ ok: true, url: `${origem}/api/mcp/backoffice/${token}` })
}
