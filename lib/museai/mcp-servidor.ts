import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { FERRAMENTAS_MUSEAI, ferramentaMuseai } from '@/lib/museai/ferramentas'
import { CHAVE_MCP, lerPrivado } from '@/lib/museai/cliente'

/**
 * Servidor MCP da muse.ai / skiv.com (JSON-RPC sobre HTTP, sem stream). Mesmo desenho que /api/mcp/skool.
 *
 * A chave do conector chega de duas maneiras:
 *  · `Authorization: Bearer <chave>` em /api/mcp/museai (Claude Code, AIOS, scripts);
 *  · no URL, /api/mcp/museai/<chave> (conectores personalizados do claude.ai, que só pedem um URL).
 * Vem da env `MUSEAI_MCP_TOKEN` ou de `integracoes_privadas.museai_mcp_token` (gerada no /admin/museai).
 * Sem nenhuma, 503. Ver lib/museai/LEIA-ME.md.
 */

const VERSOES = ['2025-06-18', '2025-03-26', '2024-11-05']

function igual(dado: string, esperado: string): boolean {
  const a = Buffer.from(dado)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function chaveEsperada(): Promise<string> {
  return process.env.MUSEAI_MCP_TOKEN?.trim() || (await lerPrivado(CHAVE_MCP))
}

async function verificar(req: NextRequest, chaveNoUrl?: string): Promise<NextResponse | null> {
  const esperado = await chaveEsperada()
  // Chaves curtas não contam: um valor vazio ou de teste não pode abrir a videoteca inteira.
  if (esperado.length < 24) return NextResponse.json({ error: 'Chave do conector muse.ai não definida (gera-a em /admin/museai) — endpoint fechado' }, { status: 503 })
  const dado = (chaveNoUrl ?? (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')).trim()
  if (!dado || !igual(dado, esperado)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return null
}

interface Pedido {
  jsonrpc?: string
  id?: number | string | null
  method?: string
  params?: Record<string, unknown>
}

const ok = (id: Pedido['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result })
const falha = (id: Pedido['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function tratar(p: Pedido): Promise<object | null> {
  switch (p.method) {
    case 'initialize': {
      const pedida = String((p.params as { protocolVersion?: string })?.protocolVersion ?? '')
      return ok(p.id, {
        protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'museai-mtm', version: '1.0.0' },
        instructions:
          'Videoteca da MoreThanMoney na muse.ai (skiv.com). Começa por museai_estado. Envios, clips e coleções ficam não listados; pôr público ou apagar só com confirmar=true depois de o Ricardo aprovar. Conteúdo de trading leva «Conteúdo educativo, não é consultoria financeira». PT-PT, tu.',
      })
    }
    case 'ping':
      return ok(p.id, {})
    case 'tools/list':
      return ok(p.id, { tools: FERRAMENTAS_MUSEAI.map((f) => ({ name: f.nome, description: f.descricao, inputSchema: f.esquema })) })
    case 'tools/call': {
      const nome = String((p.params as { name?: string })?.name ?? '')
      const args = ((p.params as { arguments?: Record<string, unknown> })?.arguments ?? {}) as Record<string, unknown>
      const f = ferramentaMuseai(nome)
      if (!f) return falha(p.id, -32602, `Ferramenta desconhecida: ${nome}`)
      try {
        const saida = await f.correr(args)
        return ok(p.id, { content: [{ type: 'text', text: JSON.stringify(saida, null, 2) }] })
      } catch (e) {
        return ok(p.id, { content: [{ type: 'text', text: e instanceof Error ? e.message : 'erro' }], isError: true })
      }
    }
    default:
      // Notificações (sem id) não têm resposta.
      if (p.method?.startsWith('notifications/') || p.id === undefined) return null
      return falha(p.id, -32601, `Método não suportado: ${p.method ?? '(nenhum)'}`)
  }
}

export async function postMcpMuseai(req: NextRequest, chaveNoUrl?: string) {
  const recusa = await verificar(req, chaveNoUrl)
  if (recusa) return recusa
  const corpo = await req.json().catch(() => null)
  if (corpo === null) return NextResponse.json(falha(null, -32700, 'JSON inválido'), { status: 400 })
  if (Array.isArray(corpo)) {
    const respostas = (await Promise.all(corpo.map((p) => tratar(p as Pedido)))).filter(Boolean)
    return respostas.length ? NextResponse.json(respostas) : new NextResponse(null, { status: 202 })
  }
  const r = await tratar(corpo as Pedido)
  return r ? NextResponse.json(r) : new NextResponse(null, { status: 202 })
}

/** GET: sem stream SSE (405 para clientes MCP); com JSON, diz se está de pé. */
export async function getMcpMuseai(req: NextRequest, chaveNoUrl?: string) {
  const recusa = await verificar(req, chaveNoUrl)
  if (recusa) return recusa
  if ((req.headers.get('accept') ?? '').includes('text/event-stream')) {
    return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
  }
  return NextResponse.json({ ok: true, servidor: 'museai-mtm', ferramentas: FERRAMENTAS_MUSEAI.map((f) => f.nome) })
}

export function deleteMcpMuseai() {
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
}
