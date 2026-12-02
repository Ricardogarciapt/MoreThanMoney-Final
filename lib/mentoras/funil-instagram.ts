/**
 * Funil de comentários das mentoras Íris (@iris.creatoros, PT) e Ivy (@ivy.creatoros, EN).
 *
 * 02/12/2026: o recurso grátis por palavra-chave, como no estudo da KT Creator (o motor de
 * comentários e leads dela). Quem comenta a palavra recebe por DM privada os três guiões do
 * portefólio UGC. O recurso vai DENTRO da mensagem, sem links: as mentoras são marcas pessoais e
 * não apontam para a MoreThanMoney.
 *
 * Só responde a quem escreveu a palavra (é esse o pedido). Lead em `ig_leads` com
 * `intent = mentora:<m>:guia`, como o Circle Hub, para seguir na base de leads de sempre.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { respostaPrivada } from '@/lib/instagram/resposta-privada'
import { MENTORAS, idInstagramMentora, tokenMentora, type Mentora } from './instagram'

const GRAPH = 'https://graph.facebook.com/v21.0'
const DIAS_JANELA = 7
const MAX_POSTS = 25
const MAX_POR_CORRIDA = 30

const PALAVRAS: Record<Mentora, string[]> = {
  iris: ['PORTEFÓLIO', 'PORTEFOLIO', 'PORTFÓLIO', 'PORTFOLIO', 'GUIÃO', 'GUIAO', 'GUIÕES', 'GUIOES', 'GUIA', 'QUERO'],
  ivy: ['PORTFOLIO', 'SCRIPT', 'SCRIPTS', 'GUIDE', 'WANT'],
}

function temPalavra(texto: string, palavra: string): boolean {
  const esc = palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, 'u').test(texto)
}

/** A palavra-chave que a pessoa escreveu, ou null. Puro, para se poder testar. */
export function palavraMentora(m: Mentora, texto: string | null | undefined): string | null {
  const t = (texto ?? '').toUpperCase()
  if (!t.trim()) return null
  return PALAVRAS[m].find((p) => temPalavra(t, p)) ?? null
}

/** O recurso grátis, inteiro na DM (< 1000 caracteres). */
export function textoDmMentora(m: Mentora): string {
  if (m === 'iris') {
    return [
      'Olá! 🙌 Aqui tens os 3 guiões do teu primeiro portefólio UGC:',
      '',
      '1) Unboxing (20 s): «Chegou e vou abrir contigo.» Mostra a embalagem, o primeiro toque e uma reação honesta. Fecha com «o que mais me surpreendeu foi…».',
      '2) Demonstração (30 s): «Uso isto todos os dias para…» Mostra o problema, o produto a resolvê-lo e o resultado, em 3 planos.',
      '3) Opinião honesta (30 s): «O que ninguém te diz sobre…» Um ponto forte, um ponto fraco e para quem é.',
      '',
      'Grava com uma janela à frente, telemóvel à altura dos olhos e legendas. Usa produtos que já tens em casa.',
      'Não é promessa de rendimento: é uma competência que se treina. 💪',
      '— Íris (apresentadora criada com IA)',
    ].join('\n')
  }
  return [
    'Hey! 🙌 Here are the 3 scripts for your first UGC portfolio:',
    '',
    '1) Unboxing (20 s): "It just arrived, let\'s open it together." Show the box, the first touch and an honest reaction. Close with "what surprised me most was…".',
    '2) Demo (30 s): "I use this every day to…" Show the problem, the product solving it and the result, in 3 shots.',
    '3) Honest review (30 s): "What nobody tells you about…" One strength, one weakness and who it\'s for.',
    '',
    'Film facing a window, phone at eye level, captions on. Use products you already own.',
    'Not an income promise: it\'s a skill you practise. 💪',
    '— Ivy (AI-made presenter)',
  ].join('\n')
}

/** Resposta pública quando a DM não sai: sem link, só a convidar a abrir a conversa. */
export function textoPublicoMentora(m: Mentora, arroba: string): string {
  const quem = arroba ? `@${arroba} ` : ''
  return m === 'iris'
    ? `${quem}🙌 Manda-me «PORTEFÓLIO» por mensagem e envio-te os 3 guiões.`
    : `${quem}🙌 Send me "PORTFOLIO" in a DM and I'll send you the 3 scripts.`
}

async function gget(caminho: string, token: string) {
  const sep = caminho.includes('?') ? '&' : '?'
  const r = await fetch(`${GRAPH}/${caminho}${sep}access_token=${encodeURIComponent(token)}`, { cache: 'no-store' })
  const json = await r.json().catch(() => ({}))
  return { ok: r.ok && !json?.error, json } as { ok: boolean; json: any }
}

export interface ResultadoFunilMentora {
  mentora: Mentora
  ligado: boolean
  leads: number
  dms: number
  publicas: number
  repetidos: number
  erros: string[]
}

async function funilDe(m: Mentora): Promise<ResultadoFunilMentora> {
  const res: ResultadoFunilMentora = { mentora: m, ligado: false, leads: 0, dms: 0, publicas: 0, repetidos: 0, erros: [] }
  const igId = await idInstagramMentora(m).catch(() => null)
  if (!igId) return res
  const token = await tokenMentora(m)
  if (!token) { res.erros.push('sem token da Página'); return res }
  res.ligado = true
  const arroba = MENTORAS[m].arroba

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
      if (!quem || quem.toLowerCase() === arroba) continue
      const palavra = palavraMentora(m, c.text)
      if (!palavra) continue
      const { data: ja } = await db.from('ig_leads').select('comment_id').eq('comment_id', c.id).maybeSingle()
      if (ja) { res.repetidos++; continue }
      res.leads++

      const dm = textoDmMentora(m)
      let estado = 'window_expired'
      let erro: string | null = null
      if (!c.timestamp || new Date(c.timestamp).getTime() >= corte) {
        const r = await respostaPrivada(c.id, dm, token)
        if (r.ok) { estado = 'sent'; res.dms++ }
        else {
          erro = String(r.json?.error?.message ?? r.status).slice(0, 200)
          const body = new URLSearchParams({ message: textoPublicoMentora(m, quem), access_token: token })
          const pub = await fetch(`${GRAPH}/${c.id}/replies`, { method: 'POST', body }).then((x) => x.json()).catch(() => ({}))
          if (pub?.id) { estado = 'public_fallback'; res.publicas++ }
          else { estado = 'error'; res.erros.push(`${c.id}: dm(${erro}) pub(${pub?.error?.message ?? 'erro'})`) }
        }
      }

      await db.from('ig_leads').upsert({
        comment_id: c.id,
        media_id: post.id,
        ig_account_id: igId,
        ig_username: arroba,
        commenter: quem,
        keyword: palavra,
        intent: `mentora:${m}:guia`,
        comment_text: (c.text ?? '').slice(0, 500),
        dm_status: estado,
        dm_text: dm,
        dm_error: erro,
      }, { onConflict: 'comment_id' })
    }
  }
  return res
}

export async function runFunilMentoras(): Promise<ResultadoFunilMentora[]> {
  const out: ResultadoFunilMentora[] = []
  for (const m of Object.keys(MENTORAS) as Mentora[]) {
    try { out.push(await funilDe(m)) } catch (e) {
      out.push({ mentora: m, ligado: false, leads: 0, dms: 0, publicas: 0, repetidos: 0, erros: [String(e).slice(0, 200)] })
    }
  }
  return out
}
