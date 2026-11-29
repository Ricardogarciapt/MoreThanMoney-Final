import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/cron-auth'
import { runDailyReport, reportSummary } from '@/lib/accounts-daily-report'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { correrExtratosMensais } from '@/lib/mtmfunded/extrato-mensal-envio'
import { contasPorConciliar } from '@/lib/mtmfunded/conciliacao-diaria'

/**
 * CRON diário: relatório de crescimento das contas reais (equidade, P&L do dia/mês, win rate,
 * profit factor por conta). Grava em site_settings.accounts_daily_report e envia o resumo ao Ricardo
 * por Telegram. É a base do artefacto diário e das métricas do journaling.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const ADMIN_CHAT = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || '1446687230'

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const report = await runDailyReport()
    const summary = reportSummary(report)

    // Envia o resumo ao Ricardo (o detalhe fica no admin/artefacto).
    const token = getMtmcopyBotToken()
    let sent = false
    if (token && ADMIN_CHAT) {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ADMIN_CHAT, text: summary, disable_web_page_preview: true }),
      }).catch(() => null)
      sent = !!r?.ok
    }

    // Extrato mensal das contas (MTM Funded e reais): corre no ÚLTIMO dia de cada mês, para o mês
    // corrente, dentro deste cron diário para não gastar uma entrada nova no vercel.json (tecto de 100).
    // Idempotente por conta e mês; sem MTM_STATEMENTS_ENVIO=1 fica em simulação.
    let extratos: unknown = null
    const agora = new Date()
    const ultimoDiaDoMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 0)).getUTCDate()
    if (agora.getUTCDate() === ultimoDiaDoMes) {
      try {
        extratos = await correrExtratosMensais({ ano: agora.getUTCFullYear(), mes: agora.getUTCMonth() + 1 })
      } catch (err) {
        extratos = { erro: err instanceof Error ? err.message : 'erro' }
      }
    }

    // Alerta só quando há contas que não conciliam (saldo ≠ extrato). Falha aqui não trava o relatório.
    let porConciliar: unknown = null
    try {
      const fora = await contasPorConciliar()
      porConciliar = fora.length
      if (fora.length && token && ADMIN_CHAT) {
        const linhas = fora.map((c) => `• ${c.etiqueta ?? c.id.slice(0, 8)} (${c.tipo}): saldo ${c.saldoAtual.toFixed(2)} $, diferença ${c.diferenca.toFixed(2)} $`)
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: ADMIN_CHAT, text: `⚠️ Contas que não conciliam com o extrato:\n${linhas.join('\n')}`, disable_web_page_preview: true }),
        }).catch(() => null)
      }
    } catch (err) {
      porConciliar = { erro: err instanceof Error ? err.message : 'erro' }
    }

    return NextResponse.json({ success: true, date: report.date, totals: report.totals, accounts: report.accounts.length, telegram: sent, extratos, porConciliar })
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : 'erro' }, { status: 500 })
  }
}
