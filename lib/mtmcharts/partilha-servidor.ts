import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { BUCKET_DADOS_PARTILHAS, PASTA_DADOS_PARTILHAS, slugValido, type Partilha } from "./partilha"

/** Lê uma partilha do Storage (null se não existir). Pública: quem tem o link vê. */
export async function lerPartilha(slug: string): Promise<Partilha | null> {
  if (!slugValido(slug)) return null
  const { data, error } = await getSupabaseAdmin().storage.from(BUCKET_DADOS_PARTILHAS).download(`${PASTA_DADOS_PARTILHAS}/${slug}.json`)
  if (error || !data) return null
  try { return JSON.parse(await data.text()) as Partilha } catch { return null }
}
