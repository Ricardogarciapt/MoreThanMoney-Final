/**
 * Distribuição dos flyers de resultados (19/12/2026, Ricardo): os modelos C («pips») e D («frase»),
 * cada um em PT e EN, todos os dias e todas as semanas — na MTM e no Circle Hub.
 *
 * Aqui só se montam os URLs, a legenda curta e o agendamento das stories; quem chama decide os
 * canais (MTM Chat, grupo de leads, admin, stories). As imagens são as rotas públicas
 * /api/flyer/daily e /api/flyer/weekly, que o Telegram e o Graph API buscam diretamente.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { FB_CIRCLEHUB } from '@/lib/carrossel-diario/motor'
import { CRIADOR_STORIES_CIRCLEHUB } from '@/lib/circlehub/stories-trades'
import { fmtNum, type FlyerLang } from './weekly-stats'
import { pctGanhas, type MarcaFlyer, type ResumoFlyer, type VarianteFlyer } from './visual'

export const IG_ACCOUNT_MTM = '17841474872672009' // @morethanmoney.pt

const ORDEM: { lang: FlyerLang; v: VarianteFlyer }[] = [
  { lang: 'pt', v: 'pips' },
  { lang: 'pt', v: 'frase' },
  { lang: 'en', v: 'pips' },
  { lang: 'en', v: 'frase' },
]

function site(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.morethanmoney.pt'
}

/**
 * 22/12/2026 (Ricardo): flyers com resultado negativo (diários ou semanais) não se publicam em
 * nenhuma rede nem canal. Negativo = pips de forex e metais abaixo de zero; sem trades também não sai.
 */
export function podePublicarFlyer(r: ResumoFlyer): boolean {
  return r.trades > 0 && r.pips >= 0
}

/** Os 4 URLs (PT pips, PT frase, EN pips, EN frase) de um dia (`d`) ou de uma semana (`w`). */
export function urlsFlyers(periodo: 'dia' | 'semana', chave: string, marca: MarcaFlyer, langs: FlyerLang[] = ['pt', 'en']): string[] {
  const rota = periodo === 'dia' ? `daily?d=${chave}` : `weekly?w=${chave}`
  const m = marca === 'circlehub' ? '&marca=circlehub' : ''
  return ORDEM.filter((o) => langs.includes(o.lang)).map((o) => `${site()}/api/flyer/${rota}&lang=${o.lang}&v=${o.v}${m}`)
}

/** Legenda curta, sem nomes de estratégias. */
export function legendaFlyer(r: ResumoFlyer, periodo: 'dia' | 'semana', rotulo: string, lang: FlyerLang): string {
  const pips = (r.pips > 0 ? '+' : r.pips < 0 ? '−' : '') + fmtNum(Math.abs(r.pips), lang)
  if (lang === 'en') {
    const tit = periodo === 'dia' ? `Today's results · ${rotulo}` : `Weekly results · ${rotulo}`
    return r.trades === 0
      ? `📊 ${tit}\nNo closed trades.`
      : `📊 ${tit}\n${r.trades} trades shared · ${r.ganhas} won (${pctGanhas(r)}%) · ${pips} pips on forex and gold\n\nEducational content, not financial advice. Past results do not guarantee future results.`
  }
  const tit = periodo === 'dia' ? `Resultados de hoje · ${rotulo}` : `Resultados da semana · ${rotulo}`
  return r.trades === 0
    ? `📊 ${tit}\nSem trades fechadas.`
    : `📊 ${tit}\n${r.trades} trades partilhadas · ${r.ganhas} ganhas (${pctGanhas(r)}%) · ${pips} pips em forex e ouro\n\nConteúdo educativo, não é consultoria financeira. Resultados passados não garantem resultados futuros.`
}

/** Álbum no Telegram (sendMediaGroup), legenda na primeira imagem. Devolve os message_id. */
export async function enviarAlbum(token: string, chatId: string | number, urls: string[], legenda: string): Promise<{ ok: boolean; ids: number[]; erro?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMediaGroup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      media: urls.map((u, i) => ({ type: 'photo', media: u, ...(i === 0 ? { caption: legenda.slice(0, 1024) } : {}) })),
    }),
  })
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: { message_id: number }[]; description?: string }
  return j.ok ? { ok: true, ids: (j.result ?? []).map((m) => m.message_id) } : { ok: false, ids: [], erro: j.description ?? 'sendMediaGroup falhou' }
}

/** Agenda as stories (aprovadas) no IG da marca; não repete URLs já na fila. */
export async function agendarStories(db: SupabaseClient, marca: MarcaFlyer, urls: string[], criadoPor: string): Promise<string[]> {
  const out: string[] = []
  const agora = new Date().toISOString()
  for (const u of urls) {
    const { data: existe } = await db.from('social_scheduled_posts').select('id').contains('media_urls', [u]).limit(1)
    if (existe?.length) {
      out.push('já na fila')
      continue
    }
    const base =
      marca === 'circlehub'
        ? { ig_account_id: FB_CIRCLEHUB, ig_username: 'circlehub.online', pillar: 'circlehub:flyer-resultados', created_by: CRIADOR_STORIES_CIRCLEHUB }
        : { ig_account_id: IG_ACCOUNT_MTM, ig_username: 'morethanmoney.pt', pillar: 'resultados', created_by: criadoPor }
    const { error } = await db.from('social_scheduled_posts').insert({
      channel: 'instagram',
      ...base,
      media_type: 'STORIES',
      media_urls: [u],
      caption: '',
      scheduled_at: agora,
      status: 'approved',
      approved_by: criadoPor,
      approved_at: agora,
    })
    out.push(error ? `erro: ${error.message}` : 'agendada')
  }
  return out
}
