/**
 * SESSÕES AO VIVO NOS CHATS TELEGRAM (pedido do Ricardo, 01/12/2026).
 *
 * Dois chats: «MTM System» (grupo de leads, `site_settings.telegram_leads_group_id`) e «MTM Chat»
 * (comunidade, `site_settings.telegram_comunidade.chat_id`). Para cada um:
 *  · quando uma sala passa a `is_live` (aula agendada ou sessão aberta), publica UMA mensagem com o link da sala;
 *  · 15 minutos antes de uma aula agendada, promove-a UMA vez.
 *
 * Corre no cron `mtm-alerts-evaluate` (a cada 15 min, o loop diário existente) e usa o bot da casa
 * (TELEGRAM_AIBOT_TOKEN). Cada envio fica marcado em site_settings, por chat, para nunca repetir.
 * Erros são devolvidos, nunca lançados: um chat em baixo não derruba o cron.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { aulasConcretas } from '@/lib/agenda/aulas-google-servidor'
import type { AulaConcreta } from '@/lib/agenda/aulas-google'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'

export const SITE = 'https://www.morethanmoney.pt'
export const ANTECEDENCIA_MIN = 15
/** Janela das aulas agendadas que ainda não começaram (o cron corre de 15 em 15 min). */
const JANELA_MIN = 16
const AVISO_LEGAL = 'Conteúdo educativo, não constitui consultoria financeira.'

export interface Destino {
  tag: 'system' | 'chat'
  nome: string
  chat: string
}

/** Pura: o link da sala. */
export function linkDaSala(streamId: string): string {
  return `${SITE}/live-sessions/${streamId}`
}

function comEducador(educador: string | null): string {
  return educador ? ` com ${educador}` : ''
}

/** Pura: mensagem quando a sala entra em direto. */
export function textoSessaoAberta(p: { titulo: string; educador: string | null; streamId: string; gratis: boolean }): string {
  const gratis = p.gratis ? `\n🎁 Sessão grátis, aberta a todos.\nVer todas as sessões grátis: ${SITE}/FreeSession` : ''
  return `🔴 Sessão ao vivo agora: «${p.titulo}»${comEducador(p.educador)}.${gratis}\n\nEntra já: ${linkDaSala(p.streamId)}\n\n${AVISO_LEGAL}`
}

/** Pura: promoção 15 minutos antes de uma aula agendada. */
export function textoPromoAula(p: { titulo: string; educador: string | null; streamId: string }): string {
  return `🎓 Daqui a ${ANTECEDENCIA_MIN} minutos: «${p.titulo}»${comEducador(p.educador)}.\n\nEntra a tempo: ${linkDaSala(p.streamId)}\n\n${AVISO_LEGAL}`
}

/** Pura: minutos até ao início. */
export function minutosAte(inicio: Date, agora: Date): number {
  return (inicio.getTime() - agora.getTime()) / 60_000
}

/** Pura: a aula entra na promoção de 15 min? (começa dentro de 16 min, ainda não começou). */
export function promoDevida(m: number): boolean {
  return m > 0 && m <= JANELA_MIN
}

/** Pura: chave de dedupe de um envio por chat. */
export function chaveEnvio(tipo: 'sessao' | 'promo', id: string, tag: Destino['tag']): string {
  return tipo === 'sessao' ? `telegram_sessao:${id}:${tag}` : `telegram_promo_aula:${id}:${tag}`
}

/** Lê os dois chats. Um chat sem id fica fora (não se adivinha). */
export async function lerDestinos(db: SupabaseClient): Promise<Destino[]> {
  const { data } = await db
    .from('site_settings')
    .select('key, value')
    .in('key', ['telegram_leads_group_id', 'telegram_comunidade'])
  const porChave = new Map((data ?? []).map((r) => [r.key as string, r.value as { chat_id?: string | null } | null]))
  const system = String(porChave.get('telegram_leads_group_id')?.chat_id ?? '').trim()
  const chat = String(porChave.get('telegram_comunidade')?.chat_id ?? '').trim()
  const todos: Destino[] = [
    { tag: 'system', nome: 'MTM System', chat: system },
    { tag: 'chat', nome: 'MTM Chat', chat },
  ]
  return todos.filter((d) => /^-?\d+$/.test(d.chat))
}

async function jaFeito(db: SupabaseClient, chave: string): Promise<boolean> {
  const { data } = await db.from('site_settings').select('key').eq('key', chave).maybeSingle()
  return !!data
}

async function marcar(db: SupabaseClient, chave: string): Promise<void> {
  await db.from('site_settings').upsert({ key: chave, value: true })
}

/** Envia para um chat, com a capa da sala quando existe. Devolve o erro, ou null. */
async function enviar(chat: string, texto: string, capa: string | null): Promise<string | null> {
  const token = getMtmcopyBotToken()
  if (!token) return 'TELEGRAM_AIBOT_TOKEN em falta'
  const foto = capa && /^https?:\/\//i.test(capa) ? capa : null
  const metodo = foto ? 'sendPhoto' : 'sendMessage'
  const corpo = foto
    ? { chat_id: chat, photo: foto, caption: texto.slice(0, 1000) }
    : { chat_id: chat, text: texto, disable_web_page_preview: false }
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(25_000),
    })
    const j = (await r.json().catch(() => null)) as { ok?: boolean; description?: string } | null
    return j?.ok ? null : (j?.description ?? `HTTP ${r.status}`)
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

type SalaAoVivo = { id: string; title: string | null; access_tier: string | null; thumbnail_url: string | null; educator: { display_name: string | null } | { display_name: string | null }[] | null }

async function salasAoVivo(db: SupabaseClient): Promise<SalaAoVivo[]> {
  const { data, error } = await db
    .from('lms_streams')
    .select('id, title, access_tier, thumbnail_url, educator:lms_educators(display_name)')
    .eq('is_live', true)
  if (error) throw new Error(`salas ao vivo ilegíveis: ${error.message}`)
  return (data ?? []) as unknown as SalaAoVivo[]
}

/** Remove as marcas de salas que já terminaram, para a próxima emissão voltar a anunciar. */
async function limparSalasFechadas(db: SupabaseClient, vivas: Set<string>): Promise<void> {
  const { data } = await db.from('site_settings').select('key').like('key', 'telegram_sessao:%')
  for (const r of data ?? []) {
    const id = String(r.key).split(':')[1]
    if (id && !vivas.has(id)) await db.from('site_settings').delete().eq('key', r.key)
  }
}

export interface ResultadoSessoes {
  estado: string
  anunciadas: number
  promovidas: number
  erros?: string[]
}

/**
 * Anuncia as salas que estão em direto e promove as aulas que começam em 15 minutos, nos dois chats.
 * Chamada pelo cron `mtm-alerts-evaluate`. Devolve o que fez; nunca lança.
 */
export async function anunciarSessoesNoTelegram(db: SupabaseClient, agora: Date = new Date()): Promise<ResultadoSessoes> {
  try {
    const destinos = await lerDestinos(db)
    if (!destinos.length) return { estado: 'sem_destinos', anunciadas: 0, promovidas: 0 }

    const erros: string[] = []
    let anunciadas = 0
    let promovidas = 0

    // 1. Salas em direto agora (inclui aulas agendadas no momento em que começam).
    const vivas = await salasAoVivo(db)
    for (const s of vivas) {
      const educador = Array.isArray(s.educator) ? s.educator[0]?.display_name ?? null : s.educator?.display_name ?? null
      const texto = textoSessaoAberta({ titulo: s.title ?? 'Sessão ao vivo', educador, streamId: s.id, gratis: s.access_tier === 'free' })
      for (const d of destinos) {
        const k = chaveEnvio('sessao', s.id, d.tag)
        if (await jaFeito(db, k)) continue
        const erro = await enviar(d.chat, texto, s.thumbnail_url)
        if (erro) erros.push(`sessão ${s.id} ${d.nome}: ${erro}`)
        else {
          await marcar(db, k)
          anunciadas++
        }
      }
    }
    await limparSalasFechadas(db, new Set(vivas.map((s) => s.id)))

    // 2. Aulas agendadas que começam dentro de 15 minutos.
    const aulas = await aulasConcretas(agora, 1)
    for (const a of aulas as AulaConcreta[]) {
      if (!promoDevida(minutosAte(a.inicio, agora))) continue
      const streamId = a.streamId ?? a.chave.split(':')[0]
      const texto = textoPromoAula({ titulo: a.titulo, educador: a.educadorNome, streamId })
      for (const d of destinos) {
        const k = chaveEnvio('promo', a.chave, d.tag)
        if (await jaFeito(db, k)) continue
        const erro = await enviar(d.chat, texto, null)
        if (erro) erros.push(`promo ${a.chave} ${d.nome}: ${erro}`)
        else {
          await marcar(db, k)
          promovidas++
        }
      }
    }

    return { estado: 'ok', anunciadas, promovidas, ...(erros.length ? { erros } : {}) }
  } catch (e) {
    return { estado: 'erro', anunciadas: 0, promovidas: 0, erros: [e instanceof Error ? e.message : String(e)] }
  }
}
