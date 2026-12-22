/**
 * Cron SEMANAL do flyer "Resultados da Semana" (pedido Ricardo 2026-08-22).
 *
 * Sábado de manhã, com a semana fechada:
 *  1) calcula os números canónicos (lib/mtm-flyer/weekly-stats);
 *  2) envia o flyer (/api/flyer/weekly) ao Ricardo por Telegram (sendPhoto —
 *     o Telegram faz fetch do URL, não precisamos de gerar ficheiro);
 *  3) agenda o mesmo flyer como STORY no @morethanmoney.pt via a fila
 *     `social_scheduled_posts` já usada pelo cron ig-publish. Entra como
 *     'approved' porque a ordem do Ricardo é permanente ("todas as semanas…
 *     postar no instagram stories") — o ig-publish publica em <5 min.
 *
 * Dedup por semana: se já existe uma linha desta semana criada por este cron,
 * não agenda segunda story (re-runs manuais só reenviam o Telegram).
 */

import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { getMtmcopyBotToken } from "@/lib/mtmcopy/telegram-bot"
import { getWeeklyFlyerStats } from "@/lib/mtm-flyer/weekly-stats"
import { resumoDaSemana } from "@/lib/mtm-flyer/visual"
import { agendarStories, enviarAlbum, legendaFlyer, podePublicarFlyer, urlsFlyers } from "@/lib/mtm-flyer/publicar-flyers"
import { agendarCopyTradingSemanal } from "@/lib/copytrading-semanal"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"
export const maxDuration = 60

async function adminChatId(): Promise<string> {
  try {
    const { data } = await getSupabaseAdmin()
      .from("site_settings")
      .select("value")
      .eq("key", "telegram_admin_chat_id")
      .maybeSingle()
    const raw = data?.value
    const v =
      raw && typeof raw === "object" && "chat_id" in (raw as Record<string, unknown>)
        ? String((raw as Record<string, unknown>).chat_id)
        : String(raw ?? "").replace(/["\s]/g, "")
    return v || process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || "1446687230"
  } catch {
    return process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || "1446687230"
  }
}

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabase = getSupabaseAdmin()
  const stats = await getWeeklyFlyerStats(request.nextUrl.searchParams.get("w"))

  // 19/12/2026 (Ricardo): modelos C e D, PT e EN, sem nomes de estratégias → 4 stories MTM,
  // álbum de 4 ao admin e 4 stories Circle Hub (marca própria).
  const chatId = await adminChatId()
  const r = resumoDaSemana(stats.estrategias)
  const urls = urlsFlyers("semana", stats.weekStart, "mtm")
  const token = getMtmcopyBotToken()
  // 22/12/2026 (Ricardo): semana negativa não se publica em canal nenhum (nem ao admin).
  const publicar = podePublicarFlyer(r)
  const album = !publicar
    ? { ok: true, ids: [] as number[], erro: undefined as string | undefined }
    : token
      ? await enviarAlbum(token, chatId, urls, `${legendaFlyer(r, "semana", stats.periodLabel, "pt")}\n\nStories agendadas no @morethanmoney.pt e no Circle Hub.`)
      : { ok: false, ids: [] as number[], erro: "TELEGRAM_AIBOT_TOKEN não configurado" }
  const stories = publicar ? await agendarStories(supabase, "mtm", urls, "weekly-flyer-cron") : []
  const storiesCircle = publicar ? await agendarStories(supabase, "circlehub", urlsFlyers("semana", stats.weekStart, "circlehub"), "weekly-flyer-cron") : []

  // Copy trading de eleição MTM 2027: promoção semanal em todos os canais (Ricardo, 15/12/2026).
  const copytrading = await agendarCopyTradingSemanal(supabase).catch((e) => ({ feito: false, motivo: String(e?.message ?? e) }))

  return NextResponse.json({
    ok: album.ok,
    week: stats.weekStart,
    resumo: r,
    telegram: !publicar ? "não publicado: resultado negativo" : album.ok ? "sent" : album.erro,
    stories,
    storiesCircle,
    urls,
    copytrading,
  })
}
