/**
 * QUEM NOS ESCREVE POR DM NO INSTAGRAM — de conversa a lead, e de lead a chamada marcada (13/12/2026).
 *
 * O closer das DMs respondia a ~50 mensagens por semana na @ricardogarciapt e nenhuma dessas
 * pessoas chegava ao CRM: a ingestão só lia `ig_leads` (comentários com palavra-chave), e as
 * marcações vindas do Instagram não se ligavam a ninguém. Aqui ficam as três peças que faltavam:
 *
 *  1. `precisaDePessoa` — dinheiro, devoluções e queixas NÃO são conversa para o closer automático.
 *     A 12–13/12 um cliente pediu os 1 000 € da corretora em 10 mensagens seguidas e levou 10
 *     respostas genéricas. Isso passa para o Ricardo (reembolsos só com ele), com aviso no Telegram.
 *  2. `comRastoInstagram` — todo o link da agenda que sai numa DM leva `utm_content=igdm:<igsid>`,
 *     para a marcação se ligar ao negócio certo (`negocioDoInstagram`).
 *  3. `perfilInstagram` — o @ de quem escreveu (a Graph API dá-o pelo IGSID), para a ficha do CRM ter
 *     um contacto e não um número.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

const GRAPH = 'https://graph.facebook.com/v21.0'

/**
 * Assuntos que são de uma pessoa, não de um robô: dinheiro do cliente, devoluções, queixas,
 * ameaças legais. Puro.
 */
const PEDE_PESSOA = new RegExp(
  [
    'reembols',
    'devolu[çc]',
    'devolv',
    'receber (os |o )?(meus |meu )?(\\d|dinheiro|euros|€)',
    '(o |os )?meu(s)? (dinheiro|euros|\\d+ ?(€|euros))',
    'levantamento',
    'levantar (o |os )?(meu|dinheiro|saldo|\\d)',
    'burla',
    'roub(o|aram|ar)',
    'esquema',
    'queixa',
    'reclama[çc]',
    'advogad',
    'tribunal',
    '\\bdeco\\b',
    'cmvm',
    'cancelar (a |o )?(subscri|assinatura|pagamento)',
    'cobra(ram|nça) (indevid|a mais|duas vezes)',
  ].join('|'),
  'i',
)

export function precisaDePessoa(texto: unknown): boolean {
  return PEDE_PESSOA.test(String(texto ?? ''))
}

/** A única resposta automática quando o assunto é de uma pessoa. Honesta: não finge ser o Ricardo. */
export const RESPOSTA_PASSA_A_PESSOA =
  'Isto é um assunto para o Ricardo tratar diretamente. Já lhe passei a tua mensagem e ele responde-te aqui o mais depressa que conseguir 🙏'

/** Depois de passar a uma pessoa, o closer fica calado com esta pessoa durante este tempo. */
export const SILENCIO_APOS_PESSOA_MS = 48 * 3600_000

/** Marca de rasto da DM, lida de volta pela agenda. */
export function marcaInstagram(igsid: string): string {
  return `igdm:${String(igsid).replace(/[^\d]/g, '')}`
}

export function lerMarcaInstagram(v: unknown): string | null {
  const m = /^igdm:(\d{5,})$/.exec(String(v ?? '').trim())
  return m ? m[1] : null
}

/**
 * Acrescenta o rasto da DM a todos os links da agenda do texto que ainda não o têm. Idempotente e
 * puro. Mantém o `?ag=` do agente que já lá estiver.
 */
export function comRastoInstagram(texto: string, igsid: string): string {
  const marca = marcaInstagram(igsid)
  return String(texto ?? '').replace(/https?:\/\/(?:www\.)?morethanmoney\.pt\/agendar[^\s)\]]*/gi, (url) => {
    try {
      const u = new URL(url)
      if (u.searchParams.get('utm_content')) return url
      u.searchParams.set('utm_source', 'instagram')
      u.searchParams.set('utm_medium', 'dm')
      u.searchParams.set('utm_content', marca)
      return u.toString()
    } catch {
      return url
    }
  })
}

/** O @ e o nome de quem escreveu, pela Graph API (IGSID → username). Nunca rebenta. */
export async function perfilInstagram(
  igsid: string,
  tokens: string[],
): Promise<{ username: string | null; nome: string | null }> {
  for (const t of tokens) {
    try {
      const r = await fetch(`${GRAPH}/${igsid}?fields=name,username&access_token=${encodeURIComponent(t)}`, { cache: 'no-store' })
      const j = await r.json().catch(() => ({}))
      if (r.ok && !j?.error) {
        const username = typeof j.username === 'string' && j.username ? j.username.toLowerCase() : null
        const nome = typeof j.name === 'string' && j.name ? j.name : null
        if (username || nome) return { username, nome }
      }
    } catch {}
  }
  return { username: null, nome: null }
}

/** `sender_name` guarda o @ quando o conhecemos (`@fulano`), senão o nome. */
export function nomeParaLog(p: { username: string | null; nome: string | null }): string | null {
  if (p.username) return `@${p.username}`
  return p.nome ? p.nome.slice(0, 120) : null
}

/** De `sender_name` de volta ao @ (sem arroba, minúsculas), se for um @. */
export function handleDoLog(senderName: unknown): string | null {
  const s = String(senderName ?? '').trim()
  return s.startsWith('@') && s.length > 1 ? s.slice(1).toLowerCase() : null
}

/** A chave do negócio desta pessoa no pipeline — a mesma dos comentários quando há @. */
export function chaveDoNegocioIg(igsid: string, handle: string | null): string {
  return handle ? `ig-pessoa:${handle}` : `ig-dm:${igsid}`
}

/**
 * A marcação veio de uma DM do Instagram? Então o negócio é o dessa pessoa: liga-se, guarda-se o
 * email que ela deixou e etiqueta-se `agendou_ig`. Devolve o id do negócio ou null.
 */
export async function negocioDoInstagram(p: { utm: Record<string, unknown>; email: string }): Promise<string | null> {
  const igsid = lerMarcaInstagram(p.utm?.utm_content)
  if (!igsid) return null
  try {
    const db = getSupabaseAdmin()
    const { data: log } = await db
      .from('ig_dm_log')
      .select('sender_name')
      .eq('sender_id', igsid)
      .not('sender_name', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const handle = handleDoLog(log?.sender_name)
    const chaves = [`ig-dm:${igsid}`, ...(handle ? [`ig-pessoa:${handle}`] : [])]
    const { data: negs } = await db
      .from('vendas_negocios')
      .select('id, email, etiquetas')
      .in('chave_origem', chaves)
      .order('criado_em', { ascending: false })
      .limit(1)
    const n = negs?.[0] as { id: string; email: string | null; etiquetas: string[] | null } | undefined
    if (!n) return null
    await db
      .from('vendas_negocios')
      .update({
        ...(n.email ? {} : { email: p.email }),
        etiquetas: [...new Set([...(n.etiquetas ?? []), 'agendou_ig'])],
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', n.id)
    return n.id
  } catch {
    return null
  }
}
