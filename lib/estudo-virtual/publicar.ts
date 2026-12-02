/**
 * Publicação do estudo em frente no grupo de Telegram (decisão do Ricardo, 02/12/2026: só quando
 * uma conta simulada passa uma fase). Título obrigatório «Estudo interno de mercado · contas
 * simuladas»: nunca se apresentam como pessoas nem como resultados reais. Grupos: o de leads MTM
 * System (site_settings.telegram_leads_group_id) e, pela fila estudo_virtual_publicacoes, o Free
 * Signals do Circle Hub (publicado pelo bot do VPS). Nunca lança.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import type { ResultadoPersona } from './motor'

export const TITULO_ESTUDO = 'Estudo interno de mercado · contas simuladas'
const NOME_FASE: Record<number, string> = { 1: 'Fase 1', 2: 'Fase 2', 3: 'Patrocínio' }

/** Texto do certificado: código da conta, fase, data e carimbo de simulação. Puro (testável). */
export function textoCertificado(r: ResultadoPersona, fase: number, total: number, passaram: number): string {
  const f = r.fases.find((x) => x.fase === fase)!
  const data = (f.terminada_em ?? '').slice(0, 10).split('-').reverse().join('/')
  return [
    `📊 <b>${TITULO_ESTUDO}</b>`,
    '',
    `🎓 Certificado de estudo · conta simulada <b>${r.persona.id}</b>`,
    `${NOME_FASE[fase] ?? `Fase ${fase}`} do desafio 10K concluída a ${data}`,
    `Resultado ${f.resultado_pct.toLocaleString('pt-PT')} % · ${f.dias} dias · ${f.trades} trades · DD máx. ${f.max_dd_pct.toLocaleString('pt-PT')} %`,
    '',
    `No estudo: ${passaram} de ${total} contas simuladas passaram esta fase, a seguir os sinais ao vivo de DEFY, Trendshot e Premium desde 02/12/2026.`,
    '',
    '🔖 CONTA SIMULADA · ESTUDO. Não é uma pessoa nem um resultado real. Conteúdo educativo, não é consultoria financeira.',
  ].join('\n')
}

/** Versão para o Circle Hub (inglês, sem marca MTM). Puro. */
export function textoCertificadoEn(r: ResultadoPersona, fase: number, total: number, passaram: number): string {
  const f = r.fases.find((x) => x.fase === fase)!
  const nome = fase === 3 ? 'Sponsorship' : `Phase ${fase}`
  return [
    '📊 Internal market study · simulated accounts',
    '',
    `🎓 Study certificate · simulated account ${r.persona.id}`,
    `${nome} of the 10K challenge completed on ${(f.terminada_em ?? '').slice(0, 10)}`,
    `Result ${f.resultado_pct}% · ${f.dias} days · ${f.trades} trades · max DD ${f.max_dd_pct}%`,
    '',
    `In the study: ${passaram} of ${total} simulated accounts passed this phase, following the live DEFY, Trendshot and Premium signals since 2 Dec 2026.`,
    '',
    '🔖 SIMULATED ACCOUNT · STUDY. Not a person and not a real result. Educational content, not financial advice.',
  ].join('\n')
}

/** Publica um certificado por cada fase que uma conta passou e que ainda não tinha passado antes. */
export async function publicarNovasPassagens(
  resultados: ResultadoPersona[],
  jaPassadas: Set<string>,
): Promise<{ publicados: number; erro?: string }> {
  try {
    const novas: { r: ResultadoPersona; fase: number }[] = []
    for (const r of resultados) for (const f of r.fases) {
      if (f.estado === 'passou' && !jaPassadas.has(`${r.persona.id}|${f.fase}`)) novas.push({ r, fase: f.fase })
    }
    if (!novas.length) return { publicados: 0 }
    const token = getMtmcopyBotToken()
    const { data } = await getSupabaseAdmin().from('site_settings').select('value').eq('key', 'telegram_leads_group_id').maybeSingle()
    const chat = (data?.value as { chat_id?: string } | null)?.chat_id
    let publicados = 0
    for (const { r, fase } of novas.slice(0, 5)) {
      const passaram = resultados.filter((x) => x.fases.some((f) => f.fase === fase && f.estado === 'passou')).length
      const res = token && chat ? await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: textoCertificado(r, fase, resultados.length, passaram), parse_mode: 'HTML', disable_web_page_preview: true }),
      }) : null
      if (res?.ok) publicados++
      // Fila para o Free Signals do Circle Hub (o bot do VPS publica).
      await getSupabaseAdmin().from('estudo_virtual_publicacoes').upsert(
        { persona_id: r.persona.id, fase, texto_en: textoCertificadoEn(r, fase, resultados.length, passaram) },
        { onConflict: 'persona_id,fase', ignoreDuplicates: true },
      )
    }
    return { publicados }
  } catch (e) {
    return { publicados: 0, erro: (e as Error).message }
  }
}
