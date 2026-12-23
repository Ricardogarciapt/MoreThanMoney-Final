import { NextResponse } from 'next/server'

/**
 * Proxy do antigo motor FastAPI do MTMcopy — DESLIGADO (auditoria 23/12/2026).
 *
 * Reencaminhava qualquer pedido, com todos os cabeçalhos e sem autenticação, para
 * MTMCOPY_FASTAPI_URL. O motor foi descontinuado (o MTMcopier usa a Bot API na Vercel) e nada no
 * site chama esta rota; mantê-la viva era deixar uma porta aberta para onde a variável apontasse.
 */
function descontinuado() {
  return NextResponse.json(
    {
      error: 'Motor FastAPI descontinuado. MTMcopier usa Bot API na Vercel — /mtmcopy (cliente) ou /admin/mtmcopy (admin)',
    },
    { status: 410 },
  )
}

export const GET = descontinuado
export const POST = descontinuado
export const PUT = descontinuado
export const PATCH = descontinuado
export const DELETE = descontinuado
export const OPTIONS = descontinuado
