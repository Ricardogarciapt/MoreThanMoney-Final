/**
 * Curso UGC das mentoras (Íris em PT, Ivy em EN): Essencial (12 aulas) + Pro (12 aulas, 4 módulos).
 *
 * OCULTO até o dono aprovar. Três travões, todos no servidor:
 *  1. `site_settings.curso_ugc_publicado` tem de ser `true` (por omissão não existe → fechado);
 *  2. o produto `PRODUTO_SLUG` tem de existir no marketplace e a pessoa tê-lo comprado;
 *  3. admin entra sempre (para rever).
 * Os vídeos vêm de `site_settings.curso_ugc_videos` = { pt: { <aulaId>: url | 'storage:<caminho>' }, en: {…} }.
 * 'storage:' aponta para o balde PRIVADO `cursos-ugc`; a sala assina um link de leitura por visita (3 h).
 * O texto de cada aula é o guião narrado, gerado a partir de /mnt/project-files/academia-ugc/aulas/<id>/guiao.json.
 */
import { temAcessoAoProduto } from '@/lib/marketplace/regras'
import { comprasDoMembro } from '@/lib/marketplace/servidor'
import { sessaoDoMembro } from '@/lib/marketplace/sessao'
import { ehAdminUi } from '@/lib/perfil-ui'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import INDICE from './ugc-indice.json'

export const PRODUTO_SLUG = 'curso-ugc-creator-os'
export const BUCKET_VIDEOS = 'cursos-ugc'
export const LINGUAS = ['pt', 'en'] as const
export type Lingua = (typeof LINGUAS)[number]

export type Bloco = { t: string; f: string }
export type Aula = { id: string; titulo: string; blocos: Bloco[] }
export type Modulo = { id: string; nome: string; aulas: Aula[] }
export const indice = INDICE as Record<Lingua, Modulo[]>

export function aulaPorId(l: Lingua, id: string): { modulo: Modulo; aula: Aula; n: number } | null {
  let n = 0
  for (const modulo of indice[l]) {
    for (const aula of modulo.aulas) {
      n++
      if (aula.id === id) return { modulo, aula, n }
    }
  }
  return null
}

async function definicao<T>(chave: string): Promise<T | null> {
  const { data } = await getSupabaseAdmin().from('site_settings').select('value').eq('key', chave).maybeSingle()
  return (data?.value as T | undefined) ?? null
}

/** 'admin' | 'aluno' | null (sem acesso). */
export async function acessoAoCurso(req?: Request): Promise<'admin' | 'aluno' | null> {
  const sessao = await sessaoDoMembro(req)
  if (!sessao) return null
  if (ehAdminUi(sessao.perfil)) return 'admin'
  if ((await definicao<boolean>('curso_ugc_publicado')) !== true) return null
  const { data: produto } = await getSupabaseAdmin().from('marketplace_produtos').select('id').eq('slug', PRODUTO_SLUG).maybeSingle()
  if (!produto) return null
  const compras = await comprasDoMembro(sessao.userId)
  return temAcessoAoProduto(compras, produto.id as string, new Date().toISOString(), sessao.perfil) ? 'aluno' : null
}

export async function videosDoCurso(l: Lingua): Promise<Record<string, string>> {
  const v = (await definicao<Record<string, Record<string, string>>>('curso_ugc_videos'))?.[l] ?? {}
  const st = getSupabaseAdmin().storage.from(BUCKET_VIDEOS)
  const pares = await Promise.all(
    Object.entries(v).map(async ([id, url]) => {
      if (!url.startsWith('storage:')) return [id, url] as const
      const { data } = await st.createSignedUrl(url.slice(8), 3 * 3600)
      return [id, data?.signedUrl ?? ''] as const
    }),
  )
  return Object.fromEntries(pares.filter(([, u]) => u))
}
