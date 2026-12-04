/**
 * Instagram das mentoras do curso UGC: Íris (@iris.creatoros, PT) e Ivy (@ivy.creatoros, EN).
 *
 * 02/12/2026, Ricardo: são marcas pessoais delas com o curso UGC, sem logótipos nem ligação direta
 * à MoreThanMoney. Cada uma tem a sua Página do Facebook, e o Instagram publica-se com o token
 * dessa Página, como o Circle Hub (lib/circlehub/instagram.ts).
 *
 * As linhas da fila entram com `ig_account_id = "mentora:iris"` ou `"mentora:ivy"`, porque o id
 * Graph da conta só existe depois de o Instagram ficar ligado à Página. O ig-publish resolve-o
 * aqui na hora de publicar; enquanto não houver ligação, a linha é adiada 30 minutos e não gasta
 * tentativas nem tapa a fila às outras contas.
 *
 * Ficam FORA de IG_ACCOUNTS e de PAGINA_DA_CONTA de propósito: essas listas alimentam o funil, o
 * engage e os setters da MTM, que não podem falar em nome delas.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { IG_BRAND_ID, tokenForAccount } from '@/lib/instagram/publish'
import { tokenGuardadoDaPagina } from '@/lib/meta/paginas-tokens'

export type Mentora = 'iris' | 'ivy'

export const MENTORAS: Record<Mentora, { pagina: string; arroba: string; nome: string }> = {
  iris: { pagina: '1468253676373736', arroba: 'iris.creatoros', nome: 'Íris · Creator OS' },
  ivy: { pagina: '1502666206260029', arroba: 'ivy.creatoros', nome: 'Ivy · Creator OS' },
}

const GRAPH = 'https://graph.facebook.com/v21.0'
const chave = (m: Mentora) => `mentora_instagram_${m}`
const cache = new Map<Mentora, { id: string | null; em: number }>()

/** «mentora:iris» → «iris»; qualquer outra coisa → null. */
export function mentoraDoMarcador(igAccountId: string | null | undefined): Mentora | null {
  const m = String(igAccountId || '').match(/^mentora:(iris|ivy)$/)?.[1]
  return (m as Mentora | undefined) ?? null
}

async function tokenDaPagina(m: Mentora): Promise<string | undefined> {
  // Ids Graph das Páginas (os 615… dos perfis novos dão erro no Graph). O token guardado pelo
  // «Ligar com o Facebook» do /admin/social vem primeiro: o da Página MTM não tira tokens de outras.
  const guardado = await tokenGuardadoDaPagina(MENTORAS[m].pagina)
  if (guardado) return guardado
  const base = process.env.INSTAGRAM_TOKEN_MENTORAS?.trim() || (await tokenForAccount(IG_BRAND_ID))
  if (!base) return undefined
  try {
    const r = await fetch(`${GRAPH}/${MENTORAS[m].pagina}?fields=access_token&access_token=${encodeURIComponent(base)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
    const j = await r.json().catch(() => ({}))
    if (typeof j?.access_token === 'string' && j.access_token) return j.access_token
  } catch {
    // sem acesso à Página: usa-se o mesmo
  }
  return base
}

/** Id Graph do Instagram da mentora, ou null se ainda não estiver ligado à Página dela. */
export async function idInstagramMentora(m: Mentora): Promise<string | null> {
  const c = cache.get(m)
  if (c && Date.now() - c.em < (c.id ? 6 * 3_600_000 : 30 * 60_000)) return c.id
  const db = getSupabaseAdmin()
  const { data } = await db.from('site_settings').select('value').eq('key', chave(m)).maybeSingle()
  const guardado = (data?.value as { id?: string } | null)?.id
  if (guardado) {
    cache.set(m, { id: guardado, em: Date.now() })
    return guardado
  }
  let id: string | null = null
  try {
    const token = await tokenDaPagina(m)
    if (token) {
      const r = await fetch(`${GRAPH}/${MENTORAS[m].pagina}?fields=instagram_business_account{id,username}&access_token=${encodeURIComponent(token)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      })
      const j = await r.json().catch(() => ({}))
      const conta = j?.instagram_business_account
      if (conta?.id) {
        id = String(conta.id)
        await db.from('site_settings').upsert(
          { key: chave(m), value: { id, username: conta.username ?? MENTORAS[m].arroba, pagina: MENTORAS[m].pagina, em: new Date().toISOString() } },
          { onConflict: 'key' },
        )
      }
    }
  } catch {
    id = null
  }
  cache.set(m, { id, em: Date.now() })
  return id
}

/** Para o publicador: de que mentora é este id Graph (já resolvido)? */
export async function mentoraDaConta(igAccountId: string | null | undefined): Promise<Mentora | null> {
  if (!igAccountId) return null
  for (const m of Object.keys(MENTORAS) as Mentora[]) {
    const id = await idInstagramMentora(m).catch(() => null)
    if (id && id === String(igAccountId)) return m
  }
  return null
}

/** Token para publicar no Instagram da mentora: o da Página dela. */
export async function tokenMentora(m: Mentora): Promise<string | undefined> {
  return tokenDaPagina(m)
}
