/**
 * Banco de fotos diário (migração 296). O swarm do Mac gera fotos novas do Ricardo e das mentoras
 * no Gemini todos os dias (tipo gerar_foto_gemini) e regista-as aqui. Os motores juntam-nas às
 * listas fixas para não repetirem sempre as mesmas fotos (pedido do Ricardo, 06/12/2026).
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

export type PersonaFoto = 'ricardo' | 'iris' | 'ivy'

const PREFIXO = `${process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iwscxotvmtkphajmasof.supabase.co'}/storage/v1/object/public/fotos-banco/`

/** URLs ativos de uma persona, das mais recentes para as mais antigas. Falha → lista vazia. */
export async function fotosDoBanco(persona: PersonaFoto, limite = 60): Promise<string[]> {
  try {
    const { data } = await getSupabaseAdmin()
      .from('fotos_banco')
      .select('url')
      .eq('persona', persona)
      .eq('ativa', true)
      .order('criado_em', { ascending: false })
      .limit(limite)
    return (data ?? []).map((r: { url: string }) => r.url).filter((u) => eDoBanco(u))
  } catch {
    return []
  }
}

/** Só URLs do nosso bucket contam como foto do banco (nunca um endereço vindo de fora). */
export function eDoBanco(url: string): boolean {
  return typeof url === 'string' && url.startsWith(PREFIXO)
}
