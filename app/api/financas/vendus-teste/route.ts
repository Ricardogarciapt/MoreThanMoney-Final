import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/cron-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/**
 * TESTE SÓ DE LEITURA À API DO VENDUS. Não emite nada.
 *
 * Serve para confirmar, com a chave de produção, que a conta tem API e que a chave funciona.
 * A autenticação é HTTP Basic com a chave como utilizador e palavra-passe vazia (documentação
 * Vendus, v1.1). A chave lê-se de `VENDUS_API_KEY` e nunca aparece na resposta.
 *
 * Protegido por `CRON_SECRET`. Devolve só o estado HTTP e a forma da resposta, nunca os dados
 * dos clientes nem a chave.
 */
const BASE = 'https://www.vendus.pt/ws/v1.1'

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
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
  return NextResponse.json({
    ok: documentos.status === 200,
    documentos,
    registos,
    nota: 'Só leitura. Nenhum documento foi criado.',
  })
}
