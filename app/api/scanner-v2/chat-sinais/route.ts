import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { userIdDoPedido } from "@/lib/sessao-do-pedido"
import { CANAIS_CHAT_TRADING_CRIPTO, sinaisDoChat, type MensagemChat } from "@/lib/scanner-v2/chat-sinais"
import { marcarUso } from '@/lib/rotas-uso'

/**
 * Trades dos chats de trading e cripto (e dos canais Telegram que lá entram) para o /scannerV2.
 * Só para utilizadores com sessão; a leitura é das mensagens já publicadas nesses chats.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  marcarUso('/api/scanner-v2/chat-sinais', 'GET')
  const userId = await userIdDoPedido(request)
  if (!userId) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })

  const { data, error } = await getSupabaseAdmin()
    .from("chat_messages")
    .select("id, content, channel_slug, created_at")
    .in("channel_slug", [...CANAIS_CHAT_TRADING_CRIPTO])
    .order("created_at", { ascending: false })
    .limit(80)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true, alerts: sinaisDoChat((data ?? []) as MensagemChat[]) })
}
