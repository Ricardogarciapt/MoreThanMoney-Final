/**
 * Tokens de Página guardados pela ligação «Ligar com o Facebook» (/api/admin/meta/ligar).
 *
 * 02/12/2026: o token base do motor é um token da Página More Than Money. Lê o nome de outras
 * Páginas, mas não tira o token delas, por isso o Circle Hub, a Íris e a Ivy nunca chegavam a
 * publicar. A ligação OAuth corre uma vez com a conta do Ricardo, vai buscar o token de cada
 * Página que ele gere (token de Página derivado de um token de utilizador de 60 dias, que não
 * expira) e guarda-os aqui. NUNCA são devolvidos por nenhuma rota.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { getSiteOrigin } from '@/lib/site-url'

/** App da Meta do Instagram da casa (a mesma do /api/admin/ig-tokens). */
export const APP_ID_META = '1468588267606256'
export const COOKIE_ESTADO = 'mtm_meta_ligar_estado'
export const PERMISSOES_META = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'pages_manage_metadata',
  'pages_messaging',
  'instagram_basic',
  'instagram_content_publish',
  'instagram_manage_comments',
  'instagram_manage_messages',
  'business_management',
].join(',')

export function urlRetornoMeta(): string {
  return `${getSiteOrigin()}/api/admin/meta/ligar/retorno`
}

export const CHAVE_TOKENS_PAGINAS = 'meta_paginas_tokens'

export interface PaginaGuardada {
  token: string
  nome?: string
  instagram?: { id: string; username?: string } | null
  em?: string
}

let cache: { em: number; valores: Record<string, PaginaGuardada> } | null = null

export async function paginasGuardadas(): Promise<Record<string, PaginaGuardada>> {
  if (cache && Date.now() - cache.em < 60_000) return cache.valores
  try {
    const { data } = await getSupabaseAdmin()
      .from('site_settings')
      .select('value')
      .eq('key', CHAVE_TOKENS_PAGINAS)
      .maybeSingle()
    const v = data?.value
    const obj = (typeof v === 'string' ? JSON.parse(v) : v) as Record<string, PaginaGuardada> | null
    cache = { em: Date.now(), valores: obj && typeof obj === 'object' ? obj : {} }
  } catch {
    cache = { em: Date.now(), valores: {} }
  }
  return cache.valores
}

/** Token guardado para esta Página (id Graph da Página), se a ligação já correu. */
export async function tokenGuardadoDaPagina(paginaId: string): Promise<string | undefined> {
  const t = (await paginasGuardadas())[paginaId]?.token?.trim()
  return t || undefined
}

export function esquecerPaginasGuardadas(): void {
  cache = null
}
