import { NextRequest } from 'next/server'
import { deleteMcpBackoffice, getMcpBackoffice, postMcpBackoffice } from '@/lib/agentes/agente-externo-mcp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/** Conector MCP do back-office (muse) com `Authorization: Bearer <chave>`. Ver lib/agentes/agente-externo.ts. */
export const POST = (req: NextRequest) => postMcpBackoffice(req)
export const GET = (req: NextRequest) => getMcpBackoffice(req)
export const DELETE = () => deleteMcpBackoffice()
