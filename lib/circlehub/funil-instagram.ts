/**
 * Funil de comentários do @circlehub.online, em inglês, sem nunca falar da MoreThanMoney.
 *
 * 02/12/2026, Ricardo: os leads do Circle Hub são tratados sozinhos pelo sistema, mas entram na
 * mesma base dos leads da casa. Por isso:
 *  - a resposta (DM privada ao comentário, ou resposta pública com o link se a DM não sair) é do
 *    Circle Hub, em inglês (ou na língua da palavra que a pessoa escreveu), com links do Circle Hub;
 *  - o lead fica em `ig_leads` como os outros, com `ig_username = 'circlehub.online'` e a intenção
 *    `circlehub:*`, e daí segue para o pipeline pela ingestão de sempre (lib/backoffice-dia-ingestao.ts).
 *
 * Fica fora do funil da MTM (lib/instagram/funnel.ts) de propósito: as regras de lá respondem em
 * português com links da MTM e escrevem no ecrã das automações da casa.
 *
 * Só responde a quem escreveu uma palavra-chave (pediu o guia ou os sinais): é esse o consentimento.
 * Nada de setter por IA aqui, nem resposta a comentários sem pedido.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { respostaPrivada } from '@/lib/instagram/resposta-privada'
import { ARROBA_CIRCLEHUB, idInstagramCircleHub, tokenCircleHub } from './instagram'

const GRAPH = 'https://graph.facebook.com/v21.0'
const DIAS_JANELA = 7 // a Meta só aceita resposta privada a comentários com menos de 7 dias
const MAX_POSTS = 25
const MAX_POR_CORRIDA = 30

const SITE = 'https://circlhub.online'
const SINAIS = 'https://t.me/CircleHubSignals'

export type Lingua = 'en' | 'pt' | 'fr' | 'de'

const AVISO: Record<Lingua, string> = {
  en: 'Educational content, not financial advice.',
  pt: 'Conteúdo educativo, não é consultoria financeira.',
  fr: 'Contenu éducatif, pas un conseil financier.',
  de: 'Bildungsinhalt, keine Finanzberatung.',
}

export interface IntencaoCircleHub {
  chave: 'guide' | 'signals'
  palavra: string
  lingua: Lingua
}

// Palavras inteiras, para «ME» não apanhar «MEMBER». A ordem importa: sinais antes do guia.
const SINAIS_PALAVRAS: Array<[string, Lingua]> = [
  ['SIGNALS', 'en'], ['SIGNAL', 'en'], ['TELEGRAM', 'en'], ['GROUP', 'en'],
  ['SINAIS', 'pt'], ['SINAL', 'pt'], ['GRUPO', 'pt'],
  ['SIGNAUX', 'fr'], ['GROUPE', 'fr'],
  ['SIGNALE', 'de'], ['GRUPPE', 'de'],
]
const GUIA_PALAVRAS: Array<[string, Lingua]> = [
  ['GUIDE', 'en'], ['FREE', 'en'], ['START', 'en'], ['LEARN', 'en'], ['EBOOK', 'en'], ['BOOK', 'en'],
  ['JOURNAL', 'en'], ['PLAN', 'en'], ['LINK', 'en'], ['INFO', 'en'], ['WANT', 'en'], ['INTERESTED', 'en'],
  ['GUIA', 'pt'], ['QUERO', 'pt'], ['GRÁTIS', 'pt'], ['GRATIS', 'pt'], ['LIVRO', 'pt'], ['COMEÇAR', 'pt'], ['COMECAR', 'pt'],
  ['GRATUIT', 'fr'], ['VEUX', 'fr'],
  ['LEITFADEN', 'de'], ['KOSTENLOS', 'de'], ['BUCH', 'de'],
]

function temPalavra(texto: string, palavra: string): boolean {
  const esc = palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, 'u').test(texto)
}

/** Que pediu a pessoa, e em que língua. Puro, para se poder testar. */
export function intencaoCircleHub(texto: string | null | undefined): IntencaoCircleHub | null {
  const t = (texto ?? '').toUpperCase()
  if (!t.trim()) return null
  for (const [p, l] of SINAIS_PALAVRAS) if (temPalavra(t, p)) return { chave: 'signals', palavra: p, lingua: l }
  for (const [p, l] of GUIA_PALAVRAS) if (temPalavra(t, p)) return { chave: 'guide', palavra: p, lingua: l }
  return null
}

const GUIA_URL = (l: Lingua) => `${SITE}/${l}/guia/`

/** A DM privada. Nunca menciona outra marca. */
export function textoDm(i: IntencaoCircleHub, nome: string): string {
  const oi = nome ? ` ${nome}` : ''
  const l = i.lingua
  if (i.chave === 'signals') {
    const corpo: Record<Lingua, string> = {
      en: `Hey${oi}! 🙌 Here's our free signals channel on Telegram 👉 ${SINAIS}\nEvery idea comes with entry, stop and targets, and the reasoning behind it. Start small and size every trade so a loss doesn't hurt.`,
      pt: `Olá${oi}! 🙌 Aqui tens o nosso canal gratuito de sinais no Telegram 👉 ${SINAIS}\nCada ideia vem com entrada, stop e alvos, e o porquê. Começa pequeno e dimensiona cada trade para uma perda não doer.`,
      fr: `Salut${oi} ! 🙌 Voici notre canal de signaux gratuit sur Telegram 👉 ${SINAIS}\nChaque idée avec entrée, stop et objectifs, et le raisonnement. Commence petit et dimensionne chaque trade.`,
      de: `Hey${oi}! 🙌 Hier ist unser kostenloser Signal-Kanal auf Telegram 👉 ${SINAIS}\nJede Idee mit Einstieg, Stop und Zielen, plus Begründung. Fang klein an und dimensioniere jeden Trade.`,
    }
    return `${corpo[l]}\n\n${AVISO[l]}`
  }
  const corpo: Record<Lingua, string> = {
    en: `Hey${oi}! 🙌 Here's the free guide 👉 ${GUIA_URL('en')}\nIt covers risk per trade, where to put the stop and how to keep a journal. Free signals too: ${SINAIS}`,
    pt: `Olá${oi}! 🙌 Aqui tens o guia gratuito 👉 ${GUIA_URL('pt')}\nRisco por trade, onde pôr o stop e como manter um diário. Sinais gratuitos também: ${SINAIS}`,
    fr: `Salut${oi} ! 🙌 Voici le guide gratuit 👉 ${GUIA_URL('fr')}\nRisque par trade, placement du stop et journal de trading. Signaux gratuits aussi : ${SINAIS}`,
    de: `Hey${oi}! 🙌 Hier ist der kostenlose Leitfaden 👉 ${GUIA_URL('de')}\nRisiko pro Trade, Stop-Platzierung und Trading-Journal. Kostenlose Signale auch: ${SINAIS}`,
  }
  return `${corpo[l]}\n\n${AVISO[l]}`
}

/** A resposta pública, quando a DM não sai. Curta e com o link, para a pessoa se servir sozinha. */
export function textoPublico(i: IntencaoCircleHub, arroba: string): string {
  const quem = arroba ? `@${arroba} ` : ''
  const link = i.chave === 'signals' ? SINAIS : GUIA_URL(i.lingua)
  const frase: Record<Lingua, string> = {
    en: i.chave === 'signals' ? 'free signals here' : 'the free guide is here',
    pt: i.chave === 'signals' ? 'sinais gratuitos aqui' : 'o guia gratuito está aqui',
    fr: i.chave === 'signals' ? 'signaux gratuits ici' : 'le guide gratuit est ici',
    de: i.chave === 'signals' ? 'kostenlose Signale hier' : 'der kostenlose Leitfaden ist hier',
  }
  return `${quem}🙌 ${frase[i.lingua]} 👉 ${link}`
}

async function gget(caminho: string, token: string) {
  const sep = caminho.includes('?') ? '&' : '?'
  const r = await fetch(`${GRAPH}/${caminho}${sep}access_token=${encodeURIComponent(token)}`, { cache: 'no-store' })
  const json = await r.json().catch(() => ({}))
  return { ok: r.ok && !json?.error, json } as { ok: boolean; json: any }
}

export interface ResultadoFunilCircleHub {
  ligado: boolean
  leads: number
  dms: number
  publicas: number
  repetidos: number
  erros: string[]
}

export async function runFunilCircleHub(): Promise<ResultadoFunilCircleHub> {
  const res: ResultadoFunilCircleHub = { ligado: false, leads: 0, dms: 0, publicas: 0, repetidos: 0, erros: [] }
  const igId = await idInstagramCircleHub()
  if (!igId) return res // conta ainda não ligada à Página: nada a fazer
  const token = await tokenCircleHub()
  if (!token) { res.erros.push('sem token da Página Circle Hub'); return res }
  res.ligado = true

  const db = getSupabaseAdmin()
  const corte = Date.now() - DIAS_JANELA * 86_400_000
  const media = await gget(`${igId}/media?fields=id,comments_count,timestamp&limit=${MAX_POSTS}`, token)
  if (!media.ok) { res.erros.push(`media: ${media.json?.error?.message ?? 'erro'}`); return res }

  for (const post of (media.json?.data ?? []) as Array<{ id: string; comments_count?: number }>) {
    if (res.leads >= MAX_POR_CORRIDA) break
    if (!post.comments_count) continue
    const cs = await gget(`${post.id}/comments?fields=id,text,username,timestamp&limit=50`, token)
    if (!cs.ok) { res.erros.push(`comments ${post.id}: ${cs.json?.error?.message ?? 'erro'}`); continue }
    for (const c of (cs.json?.data ?? []) as Array<{ id: string; text?: string; username?: string; timestamp?: string }>) {
      if (res.leads >= MAX_POR_CORRIDA) break
      const quem = c.username ?? null
      if (!quem || quem.toLowerCase() === ARROBA_CIRCLEHUB) continue
      const intencao = intencaoCircleHub(c.text)
      if (!intencao) continue
      const { data: ja } = await db.from('ig_leads').select('comment_id').eq('comment_id', c.id).maybeSingle()
      if (ja) { res.repetidos++; continue }
      res.leads++

      const dm = textoDm(intencao, '')
      let estado = 'window_expired'
      let erro: string | null = null
      const dentro = !c.timestamp || new Date(c.timestamp).getTime() >= corte
      if (dentro) {
        const r = await respostaPrivada(c.id, dm, token)
        if (r.ok) { estado = 'sent'; res.dms++ }
        else {
          erro = String(r.json?.error?.message ?? r.status).slice(0, 200)
          const body = new URLSearchParams({ message: textoPublico(intencao, quem), access_token: token })
          const pub = await fetch(`${GRAPH}/${c.id}/replies`, { method: 'POST', body }).then((x) => x.json()).catch(() => ({}))
          if (pub?.id) { estado = 'public_fallback'; res.publicas++ }
          else { estado = 'error'; res.erros.push(`${c.id}: dm(${erro}) pub(${pub?.error?.message ?? 'erro'})`) }
        }
      }

      await db.from('ig_leads').upsert({
        comment_id: c.id,
        media_id: post.id,
        ig_account_id: igId,
        ig_username: ARROBA_CIRCLEHUB,
        commenter: quem,
        keyword: intencao.palavra,
        intent: `circlehub:${intencao.chave}:${intencao.lingua}`,
        comment_text: (c.text ?? '').slice(0, 500),
        dm_status: estado,
        dm_text: dm,
        dm_error: erro,
      }, { onConflict: 'comment_id' })
    }
  }
  return res
}

/** Resposta fixa a uma DM recebida no Circle Hub (Instagram ou Messenger da Página). */
export function respostaDmCircleHub(texto: string): string {
  const i = intencaoCircleHub(texto)
  const lingua: Lingua = i?.lingua ?? 'en'
  return textoDm(i ?? { chave: 'guide', palavra: '', lingua }, '')
}
