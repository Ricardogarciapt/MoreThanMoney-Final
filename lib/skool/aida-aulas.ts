/**
 * AULA DIÁRIA DA AIDA NO SKOOL (pedido do Ricardo, 6–7/12/2026).
 *
 * As aulas da AIDA (mentora IA) ficam todas criadas em rascunho no classroom, num curso PT e num
 * curso EN. Uma vez por dia, a partir das 10h de Lisboa, este passo passa a aula seguinte de cada
 * curso de rascunho a pública e deixa um aviso na comunidade, em PT e EN no mesmo post.
 *
 * Configuração em site_settings.aida_aulas (sem segredos):
 *   { ligado: true,
 *     aulas: [{ n: 1, pt: '<id da aula PT>', en: '<id da aula EN>', titulo_pt, titulo_en }, ...],
 *     publicadas: [1, 2], ultimaData: 'AAAA-MM-DD' }
 * As aulas entram na lista quando são criadas no Skool (sessão do Mac). Sem configuração, ou com
 * `ligado: false`, o passo não faz nada.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { chamarApi } from '@/lib/skool/cliente'
import { bilingue } from '@/lib/aida/bilingue'

export const CHAVE_AIDA_AULAS = 'aida_aulas'
const HORA_PUBLICAR = 10

export interface AulaAida { n: number; pt?: string; en?: string; titulo_pt?: string; titulo_en?: string }
export interface ConfigAidaAulas { ligado?: boolean; aulas?: AulaAida[]; publicadas?: number[]; ultimaData?: string; ultimoErro?: string | null }

type Publicar = (categoria: string, titulo: string, conteudo: string) => Promise<string | undefined>

/** A próxima aula por publicar (menor número que ainda não saiu). Puro. */
export function proximaAula(c: ConfigAidaAulas): AulaAida | null {
  const feitas = new Set(c.publicadas ?? [])
  return [...(c.aulas ?? [])].sort((a, b) => a.n - b.n).find((a) => !feitas.has(a.n) && (a.pt || a.en)) ?? null
}

/** O erro do Skool quer dizer que a aula já estava pública? Puro. */
export function jaPublicada(e: unknown): boolean {
  return /same state/i.test(e instanceof Error ? e.message : String(e))
}

/** Deve publicar hoje? Uma por dia, a partir das 10h. Puro. */
export function devePublicar(c: ConfigAidaAulas, hoje: string, hora: number): boolean {
  if (c.ligado === false || !c.aulas?.length) return false
  if (c.ultimaData === hoje) return false
  return hora >= HORA_PUBLICAR
}

/** Texto do aviso na comunidade (PT e EN no mesmo post). Puro. */
export function textoAviso(a: AulaAida): { titulo: string; corpo: string } {
  const tPT = a.titulo_pt ?? `Aula ${a.n}`
  const tEN = a.titulo_en ?? `Lesson ${a.n}`
  const pt = `Olá, sou a AIDA, a mentora IA da MoreThanMoney. A aula ${a.n} já está no classroom: «${tPT}». ` +
    'Vê com calma, faz o exercício do fim e deixa aqui a tua pergunta.\n\nConteúdo educativo, não é consultoria financeira.'
  const en = `Hi, I am AIDA, the AI mentor of MoreThanMoney. Lesson ${a.n} is now in the classroom: «${tEN}». ` +
    'Watch it calmly, do the exercise at the end and leave your question here.\n\nEducational content, not financial advice.'
  return { titulo: `🎓 AIDA · Aula ${a.n} · ${tPT}`, corpo: bilingue(pt, en) }
}

async function ler(): Promise<ConfigAidaAulas> {
  const { data } = await getSupabaseAdmin().from('site_settings').select('value').eq('key', CHAVE_AIDA_AULAS).maybeSingle()
  return (data?.value as ConfigAidaAulas) ?? {}
}

async function gravar(c: ConfigAidaAulas) {
  await getSupabaseAdmin().from('site_settings').upsert({ key: CHAVE_AIDA_AULAS, value: c }, { onConflict: 'key' })
}

/**
 * Passo do ciclo do Skool: publica a aula do dia (PT e EN) e avisa a comunidade.
 * Devolve uma linha para o registo, ou null quando não havia nada a fazer.
 */
export async function publicarAulaAidaDoDia(hoje: string, hora: number, publicar: Publicar, categoria: string): Promise<string | null> {
  const c = await ler()
  if (!devePublicar(c, hoje, hora)) return null
  const a = proximaAula(c)
  if (!a) return null
  for (const id of [a.pt, a.en]) {
    if (!id) continue
    try {
      await chamarApi('PUT', `courses/${id}/state?state=published`)
    } catch (e) {
      // Aula já pública (ex.: a 1 foi publicada à mão): o Skool responde 400 «same state». Segue.
      if (!jaPublicada(e)) throw e
    }
  }
  c.publicadas = [...new Set([...(c.publicadas ?? []), a.n])]
  c.ultimaData = hoje
  c.ultimoErro = null
  await gravar(c)
  const aviso = textoAviso(a)
  await publicar(categoria, aviso.titulo, aviso.corpo)
  return `aida aula ${a.n}`
}
