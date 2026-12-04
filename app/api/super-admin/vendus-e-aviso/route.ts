import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin } from '@/lib/super-admin'
import { avisarDonoSolucoes } from '@/lib/site-solucoes/avisar-dono'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/**
 * SÓ SUPER ADMIN — duas ações pequenas, sem segredos na URL:
 *
 * GET  → teste de LEITURA à API do Vendus (não emite nada). Devolve só estado HTTP e forma da
 *        resposta, nunca dados de clientes nem a chave.
 * POST → envia ao dono, pelo bot admin do Telegram, o aviso «Campanhas Circle Hub prontas».
 *        O texto é fixo; a rota não aceita texto livre.
 *
 * Autenticação: sessão de super admin (requireSuperAdmin), não CRON_SECRET.
 */
const BASE = 'https://www.vendus.pt/ws/v1.1'

const AVISO_CIRCLE_HUB =
  'Campanhas Circle Hub prontas: 4 campanhas (EN/PT/FR/DE), 10 €/dia no total, em rascunho na conta de anúncios More Than Money e só com a Página Circle Hub. Carrega a conta e diz-me quando publicar.'

export async function GET(request: NextRequest) {
  const negado = await requireSuperAdmin(request)
  if (negado) return negado

  const chave = process.env.VENDUS_API_KEY?.trim()
  if (!chave) return NextResponse.json({ ok: false, porque: 'VENDUS_API_KEY em falta no ambiente' }, { status: 500 })

  const auth = `Basic ${Buffer.from(`${chave}:`).toString('base64')}`
  const pedir = async (caminho: string) => {
    try {
      const r = await fetch(`${BASE}${caminho}`, { headers: { Authorization: auth, Accept: 'application/json' }, cache: 'no-store' })
      const txt = await r.text()
      let forma: string | null = null
      try {
        const j = JSON.parse(txt)
        forma = Array.isArray(j) ? `lista com ${j.length} itens` : `objeto com as chaves: ${Object.keys(j ?? {}).slice(0, 12).join(', ')}`
      } catch {
        forma = 'resposta não é JSON'
      }
      return { status: r.status, forma }
    } catch (e) {
      return { status: 0, forma: e instanceof Error ? e.message.slice(0, 120) : 'erro de rede' }
    }
  }

  const documentos = await pedir('/documents/?per_page=1')
  const registos = await pedir('/registers/')
  // Ids e nomes (sem dados de clientes) para preencher VENDUS_REGISTER_ID e VENDUS_PAYMENT_METHOD_ID.
  const listar = async (caminho: string) => {
    try {
      const r = await fetch(`${BASE}${caminho}`, { headers: { Authorization: auth, Accept: 'application/json' }, cache: 'no-store' })
      const j = await r.json().catch(() => null)
      if (!Array.isArray(j)) return { status: r.status, itens: [] as Array<{ id: string; nome: string }> }
      return { status: r.status, itens: j.slice(0, 50).map((x: any) => ({ id: String(x?.id ?? ''), nome: String(x?.name ?? x?.title ?? x?.description ?? '') })) }
    } catch {
      return { status: 0, itens: [] as Array<{ id: string; nome: string }> }
    }
  }
  const meiosPagamento = await listar('/paymentmethods/')
  const registosIds = await listar('/registers/')
  return NextResponse.json({
    ok: documentos.status === 200,
    documentos,
    registos,
    registos_ids: registosIds,
    meios_pagamento: meiosPagamento,
    nota: 'Só leitura. Nenhum documento foi criado.',
  })
}

export async function POST(request: NextRequest) {
  const negado = await requireSuperAdmin(request)
  if (negado) return negado

  // avisarDonoSolucoes nunca lança: se o chat de admin não estiver configurado, não envia e regista no log.
  await avisarDonoSolucoes(AVISO_CIRCLE_HUB)
  return NextResponse.json({ ok: true, enviado: 'tentado', nota: 'Se o chat admin estiver configurado, o aviso foi enviado. Ver logs para erro.' })
}
