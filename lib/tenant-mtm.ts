// A base Supabase é partilhada com marcas parceiras (ex.: Rogério Santana, tenant_key
// "rogerio_santana"). A MTM só mostra o que é seu: tenant_key = "mtm" (o valor por omissão
// das colunas). Linhas sem a coluna (base antiga) contam como MTM.
export const TENANT_MTM = "mtm"

type CanalTenant = { tenant_key?: string | null }
export function canalDaMtm(c: CanalTenant): boolean {
  return !c.tenant_key || c.tenant_key === TENANT_MTM
}

// Academias de outras marcas (as salas delas não entram nas listas da MTM). Cache de 1 min.
let cache: { ids: string[]; ate: number } | null = null
type ClienteMin = { from: (t: string) => any }
export async function academiasDeOutrasMarcas(db: ClienteMin): Promise<string[]> {
  if (cache && cache.ate > Date.now()) return cache.ids
  const { data, error } = await db.from("lms_academies").select("id").neq("tenant_key", TENANT_MTM)
  const ids = error ? [] : ((data ?? []) as { id: string }[]).map((r) => r.id)
  cache = { ids, ate: Date.now() + 60_000 }
  return ids
}

/** Filtro PostgREST `or` que deixa passar salas sem academia e salas de academias MTM. */
export function filtroAcademiasMtm(ids: string[]): string | null {
  return ids.length ? `academy_id.is.null,academy_id.not.in.(${ids.join(",")})` : null
}
