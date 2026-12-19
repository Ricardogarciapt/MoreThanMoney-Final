/**
 * Publica o flyer diário "Resultados de Hoje" no MTM Chat (22:00 Lisboa, uma vez por dia).
 *
 * Chamado de hora a hora a partir de um cron já existente (ig-curation), porque o projeto Vercel
 * está no limite de 100 crons. Só publica quando a hora de Lisboa é >= 22 e o dia ainda não saiu
 * (dedup em site_settings.flyer_diario_postado). `force` ignora hora e dedup (testes manuais).
 */

import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { getMtmcopyBotToken } from "@/lib/mtmcopy/telegram-bot"
import { lerConfig, CHAVE_CONFIG } from "@/lib/telegram-comunidade"
import { diaLisboa, horaLisboa, medirDia } from "@/lib/mtm-flyer/daily-stats"
import { fmtSignedNum, fmtUsd } from "@/lib/mtm-flyer/weekly-stats"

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
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.morethanmoney.pt"
  const flyerUrl = `${site}/api/flyer/daily?d=${dia}`
  const linhas = stats.estrategias.map((e) => {
    const emPips = e.pips !== 0 || e.points === 0
    return `${e.nome} ${emPips ? fmtSignedNum(e.pips, "pt") : `${fmtSignedNum(e.points, "pt")} pts`}`
  })
  const caption =
    `📊 Resultados de hoje · ${stats.dataLabel}\n` +
    (stats.totalTrades > 0
      ? `${fmtSignedNum(stats.totalPips, "pt")} pips em ${stats.totalTrades} trades fechadas · ≈ ${fmtUsd(Math.round(stats.totalPips * 0.1), "pt")} a lote 0.01\n${linhas.join(" · ")}\n`
      : "Sem trades fechadas hoje nas contas-mestre.\n") +
    `\n<i>Conteúdo educativo, não constitui consultoria financeira. Resultados não garantidos.</i>`

  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, photo: flyerUrl, caption, parse_mode: "HTML" }),
  })
  const data = (await res.json()) as { ok?: boolean; description?: string }
  if (!data.ok) return { ok: false, status: 502, dia, error: data.description ?? "sendPhoto falhou", flyerUrl }

  if (!force) {
    await supabase.from("site_settings").upsert({ key: CHAVE_DEDUP, value: { dia }, updated_at: agora.toISOString() }, { onConflict: "key" })
  }
  return { ok: true, status: 200, dia, trades: stats.totalTrades, totalPips: stats.totalPips, flyerUrl }
}
