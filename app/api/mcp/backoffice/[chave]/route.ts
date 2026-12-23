import { NextRequest } from 'next/server'
import { deleteMcpBackoffice, getMcpBackoffice, postMcpBackoffice } from '@/lib/agentes/agente-externo-mcp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/** Conector MCP do back-office (muse) com a chave no URL (conectores que só pedem um URL). */
type Ctx = { params: Promise<{ chave: string }> }
export async function POST(req: NextRequest, { params }: Ctx) {
  return postMcpBackoffice(req, (await params).chave)
}
export async function GET(req: NextRequest, { params }: Ctx) {
  return getMcpBackoffice(req, (await params).chave)
}
export const DELETE = () => deleteMcpBackoffice()
