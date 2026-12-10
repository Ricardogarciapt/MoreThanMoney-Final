import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireSuperAdmin } from '@/lib/super-admin'
import {
  CHAVE_API, CHAVE_MCP, chaveApi, enviarDeUrl, gravarPrivado, listarVideos, lerPrivado, resumo, MUSE_BASE, type Visibilidade,
} from '@/lib/museai/cliente'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Ecrã /admin/museai. Só o super admin.
 *  GET  → estado (ligada? quantos vídeos? conector gerado?) + últimos vídeos. Nunca devolve a chave da API.
 *  POST { acao: 'chave', chave }              → grava a chave da API da muse.ai em integracoes_privadas e testa-a.
 *  POST { acao: 'conector' }                  → gera (ou roda) a chave do conector MCP e devolve o URL UMA vez.
 *  POST { acao: 'enviar', url, titulo?, … }   → envia um vídeo por URL (fica não listado).
 */
async function estado() {
  const temChave = Boolean(await chaveApi())
  const origemChave = process.env.MUSEAI_API_KEY?.trim() ? 'env' : temChave ? 'cofre' : null
  const conector = Boolean(process.env.MUSEAI_MCP_TOKEN?.trim() || (await lerPrivado(CHAVE_MCP)))
  let ligada = false
  let erro: string | undefined
  let videos: ReturnType<typeof resumo>[] = []
  let total = 0
  if (temChave) {
    try {
      const v = await listarVideos()
      total = v.length
      videos = v.sort((a, b) => (b.tcreated ?? 0) - (a.tcreated ?? 0)).slice(0, 20).map(resumo)
      ligada = true
    } catch (e) {
      erro = e instanceof Error ? e.message : 'falhou'
    }
  }
  return { api: MUSE_BASE, temChave, origemChave, ligada, erro, conector, total, videos }
}

export async function GET(req: NextRequest) {
  const negado = await requireSuperAdmin(req)
  if (negado) return negado
  return NextResponse.json(await estado())
}

export async function POST(req: NextRequest) {
  const negado = await requireSuperAdmin(req)
  if (negado) return negado
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>
  try {
    if (b.acao === 'chave') {
      const chave = String(b.chave ?? '').trim()
      if (chave.length < 16 || /\s/.test(chave)) throw new Error('chave inválida')
      await gravarPrivado(CHAVE_API, chave)
      return NextResponse.json({ ok: true, ...(await estado()) })
    }
    if (b.acao === 'conector') {
      if (process.env.MUSEAI_MCP_TOKEN?.trim()) throw new Error('a chave do conector está na env MUSEAI_MCP_TOKEN; roda-a na Vercel')
      const token = randomBytes(32).toString('hex')
      await gravarPrivado(CHAVE_MCP, token)
      const origem = req.nextUrl.origin.includes('localhost') ? req.nextUrl.origin : 'https://www.morethanmoney.pt'
      return NextResponse.json({ ok: true, url: `${origem}/api/mcp/museai/${token}` })
    }
    if (b.acao === 'enviar') {
      const v = await enviarDeUrl({
        url: String(b.url ?? ''),
        titulo: String(b.titulo ?? '').trim() || undefined,
        descricao: String(b.descricao ?? '').trim() || undefined,
        visibilidade: (['private', 'unlisted', 'hidden'].includes(String(b.visibilidade)) ? b.visibilidade : 'unlisted') as Visibilidade,
      })
      return NextResponse.json({ ok: true, video: resumo(v) })
    }
    return NextResponse.json({ ok: false, erro: 'acção desconhecida' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : 'falhou' }, { status: 400 })
  }
}
