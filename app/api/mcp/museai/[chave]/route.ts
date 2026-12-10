import { NextRequest } from 'next/server'
import { deleteMcpMuseai, getMcpMuseai, postMcpMuseai } from '@/lib/museai/mcp-servidor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Conector MCP da muse.ai com a chave no URL (conectores personalizados do claude.ai). */
type Ctx = { params: Promise<{ chave: string }> }
export async function POST(req: NextRequest, { params }: Ctx) {
  return postMcpMuseai(req, (await params).chave)
}
export async function GET(req: NextRequest, { params }: Ctx) {
  return getMcpMuseai(req, (await params).chave)
}
export const DELETE = () => deleteMcpMuseai()
