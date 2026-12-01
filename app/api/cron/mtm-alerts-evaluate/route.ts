import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { evaluateOpenAlerts } from "@/lib/mtm-alerts/evaluate"
import { avisarAulasAida } from "@/lib/aida/aulas"
import { anunciarSessoesNoTelegram } from "@/lib/aida/sessoes-telegram"
import { correrMencoesSkoolAida } from "@/lib/aida/skool-mencoes"
import { repararMencoesAida } from "@/lib/aida/mencao"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"

/**
 * CRON: avalia o estado dos Alertas MTM abertos (pending/active) contra o preço
 * atual e escala para exit_1/2/3 (win) ou loss. Alimenta o win rate mostrado
 * nos Alertas MTM e na mensagem de estado diária.
 * Horário: a cada 15 minutos.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 120

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  // Aviso da AIDA 15 min antes de cada aula (pedido do Ricardo, 24/11). Nunca derruba a avaliação.
  const avisoAulas = await avisarAulasAida(getSupabaseAdmin()).catch((e) => ({ estado: "erro", erro: String(e) }))
  // Sessões ao vivo e aulas de 15 min nos chats Telegram MTM System e MTM Chat (01/12). Nunca derruba a avaliação.
  const avisoTelegram = await anunciarSessoesNoTelegram(getSupabaseAdmin()).catch((e) => ({ estado: "erro", erro: String(e) }))
  const mencoesChat = await repararMencoesAida(getSupabaseAdmin()).catch((e) => ({ encontradas: 0, respondidas: 0, erro: String(e) }))
  const mencoesSkool = await correrMencoesSkoolAida(getSupabaseAdmin()).catch((e) => ({ estado: "erro", erro: String(e) }))

  try {
    // origin + CRON_SECRET → o avaliador vai buscar as velas dos perps à rota edge/fra1
    // /api/bybit/klines (este cron corre em node/iad1, onde a Bybit está geo-bloqueada).
    const result = await evaluateOpenAlerts(300, {
      origin: new URL(request.url).origin,
      secret: process.env.CRON_SECRET,
    })
    return NextResponse.json({ success: true, avisoAulas, avisoTelegram, mencoesSkool, mencoesChat, ...result })
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "erro" },
      { status: 500 }
    )
  }
}
