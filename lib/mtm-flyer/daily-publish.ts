/**
 * Publica o flyer diário "Resultados de Hoje" (22:00 Lisboa, uma vez por dia).
 *
 * Desde 19/12/2026 (Ricardo): modelos C e D em PT e EN → álbum de 4 no MTM Chat, 4 stories no
 * @morethanmoney.pt e 4 stories Circle Hub (marca própria) no @circlehub.online / Página.
 *
 * Chamado de hora a hora a partir de um cron já existente (ig-curation), porque o projeto Vercel
 * está no limite de 100 crons. Só publica quando a hora de Lisboa é >= 22 e o dia ainda não saiu
 * (dedup em site_settings.flyer_diario_postado). `force` ignora hora e dedup (testes manuais).
 */

import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { getMtmcopyBotToken } from "@/lib/mtmcopy/telegram-bot"
import { lerConfig, CHAVE_CONFIG } from "@/lib/telegram-comunidade"
import { diaLisboa, horaLisboa, medirDia } from "@/lib/mtm-flyer/daily-stats"
import { resumoDaSemana, rotuloDia } from "@/lib/mtm-flyer/visual"
import { agendarStories, enviarAlbum, legendaFlyer, podePublicarFlyer, urlsFlyers } from "@/lib/mtm-flyer/publicar-flyers"

const CHAVE_DEDUP = "flyer_diario_postado"

export interface ResultadoFlyerDiario {
  ok: boolean
  status: number
  dia?: string
  skipped?: string
  error?: string
  trades?: number
  totalPips?: number
  flyerUrl?: string
}

export async function publicarFlyerDiario(opts: { force?: boolean; agora?: Date } = {}): Promise<ResultadoFlyerDiario> {
  const agora = opts.agora ?? new Date()
  const force = opts.force === true
  const hoje = diaLisboa(agora)
  const hora = horaLisboa(agora)

  // Janela normal: a partir das 22:00 publica o dia de hoje.
  // Janela de recuperação: entre as 00:00 e as 02:00 (Lisboa) publica o flyer de ONTEM, se ainda não saiu.
  // Assim, um deploy que chega depois das 22:00 não deixa o dia sem flyer.
  let dia = hoje
  if (!force) {
    if (hora >= 22) dia = hoje
    else if (hora < 2) dia = diaLisboa(new Date(agora.getTime() - 12 * 3600_000))
    else return { ok: true, status: 200, dia: hoje, skipped: "antes das 22:00 de Lisboa" }
  }

  const supabase = getSupabaseAdmin()
  if (!force) {
    const { data } = await supabase.from("site_settings").select("value").eq("key", CHAVE_DEDUP).maybeSingle()
    if (String((data?.value as { dia?: string } | null)?.dia ?? "") === dia) return { ok: true, status: 200, dia, skipped: "já publicado" }
  }

  const { data: cfgRow } = await supabase.from("site_settings").select("value").eq("key", CHAVE_CONFIG).maybeSingle()
  const chatId = lerConfig(cfgRow?.value).chat_id
  if (!chatId) return { ok: false, status: 500, dia, error: "MTM Chat sem chat_id em telegram_comunidade" }

  const token = getMtmcopyBotToken()
  if (!token) return { ok: false, status: 500, dia, error: "TELEGRAM_AIBOT_TOKEN não configurado" }

  const stats = await medirDia(supabase, dia)
  const r = resumoDaSemana(stats.estrategias)
  const urls = urlsFlyers("dia", dia, "mtm")
  const flyerUrl = urls[0]
  if (r.trades === 0) {
    // Fim de semana ou dia parado: não se publica um flyer vazio.
    if (!force) await supabase.from("site_settings").upsert({ key: CHAVE_DEDUP, value: { dia }, updated_at: agora.toISOString() }, { onConflict: "key" })
    return { ok: true, status: 200, dia, skipped: "sem trades fechadas hoje", trades: 0 }
  }
  if (!podePublicarFlyer(r)) {
    // 22/12/2026 (Ricardo): dia negativo não se publica em canal nenhum.
    if (!force) await supabase.from("site_settings").upsert({ key: CHAVE_DEDUP, value: { dia }, updated_at: agora.toISOString() }, { onConflict: "key" })
    return { ok: true, status: 200, dia, skipped: "resultado negativo: não se publica", trades: r.trades, totalPips: r.pips }
  }
  const album = await enviarAlbum(token, chatId, urls, legendaFlyer(r, "dia", rotuloDia(dia, "pt"), "pt"))
  if (!album.ok) return { ok: false, status: 502, dia, error: album.erro, flyerUrl }
  await agendarStories(supabase, "mtm", urls, "daily-flyer")
  await agendarStories(supabase, "circlehub", urlsFlyers("dia", dia, "circlehub"), "daily-flyer")
  await supabase.from("site_settings").upsert(
    { key: "flyer_diario_mensagens", value: { dia, chat_id: chatId, ids: album.ids }, updated_at: agora.toISOString() },
    { onConflict: "key" },
  )

  if (!force) {
    await supabase.from("site_settings").upsert({ key: CHAVE_DEDUP, value: { dia }, updated_at: agora.toISOString() }, { onConflict: "key" })
  }
  return { ok: true, status: 200, dia, trades: r.trades, totalPips: r.pips, flyerUrl }
}
