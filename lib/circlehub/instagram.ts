/**
 * Instagram do Circle Hub (@circlehub.online), ligado à Página do Facebook «Circle Hub».
 *
 * 02/12/2026, Ricardo: o Circle Hub tem Instagram próprio, publica sozinho, em inglês, sem nunca
 * mencionar a MoreThanMoney. O id da conta no Graph só existe depois de a conta ficar ligada à
 * Página, por isso não fica escrito no código: pergunta-se à Página uma vez e guarda-se em
 * `site_settings.circlehub_instagram`. Enquanto não houver ligação, devolve null e o motor do
 * carrossel não gasta IA nem desenha nada para o Circle Hub.
 *
 * Fica FORA de IG_ACCOUNTS de propósito: essa lista alimenta o funil, o engage e os setters da
 * MTM (em português, com links da MTM), que não podem falar em nome do Circle Hub.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { IG_BRAND_ID, tokenForAccount } from '@/lib/instagram/publish'
import { tokenGuardadoDaPagina } from '@/lib/meta/paginas-tokens'

export const PAGINA_CIRCLEHUB = '1425130680691115'
export const ARROBA_CIRCLEHUB = 'circlehub.online'
const CHAVE = 'circlehub_instagram'
const GRAPH = 'https://graph.facebook.com/v21.0'

let cache: { id: string | null; em: number } | null = null

async function tokenDaPaginaCircleHub(): Promise<string | undefined> {
  // Token guardado pelo «Ligar com o Facebook» do /admin/social primeiro.
  const guardado = await tokenGuardadoDaPagina(PAGINA_CIRCLEHUB)
  if (guardado) return guardado
  const base = process.env.INSTAGRAM_TOKEN_CIRCLEHUB?.trim() || (await tokenForAccount(IG_BRAND_ID))
  if (!base) return undefined
  try {
    const r = await fetch(`${GRAPH}/${PAGINA_CIRCLEHUB}?fields=access_token&access_token=${encodeURIComponent(base)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
    const j = await r.json().catch(() => ({}))
    if (typeof j?.access_token === 'string' && j.access_token) return j.access_token
  } catch {
    // já é token de Página, ou sem acesso: usa-se o mesmo
  }
  return base
}

/** Token para publicar no @circlehub.online: o da Página (serve para o Instagram ligado a ela). */
export async function tokenCircleHub(): Promise<string | undefined> {
  return tokenDaPaginaCircleHub()
}

/** Id Graph do @circlehub.online, ou null se a conta ainda não estiver ligada à Página. */
export async function idInstagramCircleHub(): Promise<string | null> {
  const env = process.env.CIRCLEHUB_IG_ID?.trim()
  if (env) return env
  // Uma resposta negativa vale 30 min: o ig-publish chama isto de 5 em 5 minutos.
  if (cache && Date.now() - cache.em < (cache.id ? 6 * 3_600_000 : 30 * 60_000)) return cache.id
  const db = getSupabaseAdmin()
  const { data } = await db.from('site_settings').select('value').eq('key', CHAVE).maybeSingle()
  const guardado = (data?.value as { id?: string } | null)?.id
  if (guardado) {
    cache = { id: guardado, em: Date.now() }
    return guardado
  }
  let id: string | null = null
  try {
    const token = await tokenDaPaginaCircleHub()
    if (token) {
      const r = await fetch(`${GRAPH}/${PAGINA_CIRCLEHUB}?fields=instagram_business_account{id,username}&access_token=${encodeURIComponent(token)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      })
      const j = await r.json().catch(() => ({}))
      const conta = j?.instagram_business_account
      if (conta?.id) {
        id = String(conta.id)
        await db.from('site_settings').upsert(
          { key: CHAVE, value: { id, username: conta.username ?? ARROBA_CIRCLEHUB, pagina: PAGINA_CIRCLEHUB, em: new Date().toISOString() } },
          { onConflict: 'key' },
        )
      }
    }
  } catch {
    id = null
  }
  cache = { id, em: Date.now() }
  return id
}

/** Para o publicador: este id é o do Circle Hub? */
export async function eContaCircleHub(igAccountId: string | null | undefined): Promise<boolean> {
  if (!igAccountId) return false
  const id = await idInstagramCircleHub().catch(() => null)
  return !!id && id === String(igAccountId)
}
