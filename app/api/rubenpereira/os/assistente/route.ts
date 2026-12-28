import { NextRequest, NextResponse } from 'next/server'
import { chamarIAGratis, mensagemIndisponivel, type MensagemIA } from '@/lib/ia/chamar'
import { sistemaAssistenteRuben } from '@/lib/rubenpereira/os'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * POST /api/rubenpereira/os/assistente  { mensagens: [{role, content}] }
 * O assistente do OS do Rúben. As chaves ficam no servidor (cadeia grátis de `chamarIA`); a página
 * só envia a conversa. Só aceita pedidos do próprio site e com limite por IP, para não virar uma
 * porta aberta à IA grátis da casa.
 */
const LIMITE = 30
const JANELA_MS = 10 * 60_000
const usos = new Map<string, number[]>()

function origemPermitida(req: NextRequest): boolean {
  const o = req.headers.get('origin') || req.headers.get('referer') || ''
  if (!o) return false
  try {
    const h = new URL(o).hostname
    return h === 'morethanmoney.pt' || h.endsWith('.morethanmoney.pt') || h === 'localhost' || h.endsWith('.vercel.app')
  } catch { return false }
}

function dentroDoLimite(ip: string): boolean {
  const agora = Date.now()
  const lista = (usos.get(ip) || []).filter((t) => agora - t < JANELA_MS)
  if (lista.length >= LIMITE) { usos.set(ip, lista); return false }
  lista.push(agora)
  usos.set(ip, lista)
  if (usos.size > 5000) usos.clear()
  return true
}

export async function POST(req: NextRequest) {
  if (!origemPermitida(req)) return NextResponse.json({ ok: false, erro: 'Pedido fora do site.' }, { status: 403 })
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'desconhecido'
  if (!dentroDoLimite(ip)) {
    return NextResponse.json({ ok: false, erro: 'Muitos pedidos seguidos. Espera uns minutos e tenta outra vez.' }, { status: 429 })
  }
  const b = (await req.json().catch(() => null)) as { mensagens?: MensagemIA[] } | null
  const mensagens = (b?.mensagens ?? [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
  if (!mensagens.length || mensagens[mensagens.length - 1].role !== 'user') {
    return NextResponse.json({ ok: false, erro: 'Escreve uma pergunta.' }, { status: 400 })
  }
  try {
    const r = await chamarIAGratis({
      sistema: sistemaAssistenteRuben(),
      mensagens,
      maxTokens: 900,
      tarefa: 'rubenpereira-os-assistente',
      prioridade: 'interativo',
      preferencia: 'qualidade',
    })
    return NextResponse.json({ ok: true, texto: r.texto })
  } catch (err) {
    console.error('[rubenpereira-os] assistente', mensagemIndisponivel(err))
    return NextResponse.json({ ok: false, erro: 'O assistente não respondeu agora. Tenta daqui a um minuto.' }, { status: 503 })
  }
}
