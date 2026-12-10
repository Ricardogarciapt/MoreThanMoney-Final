import { NextRequest } from 'next/server'
import { deleteMcpMuseai, getMcpMuseai, postMcpMuseai } from '@/lib/museai/mcp-servidor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Conector MCP da muse.ai com `Authorization: Bearer <MUSEAI_MCP_TOKEN>`. Ver lib/museai/LEIA-ME.md. */
export const POST = (req: NextRequest) => postMcpMuseai(req)
export const GET = (req: NextRequest) => getMcpMuseai(req)
export const DELETE = () => deleteMcpMuseai()
