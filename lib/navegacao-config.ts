import { getSupabaseAdmin } from "@/lib/admin-api-helpers"
import {
  CHAVE_CONFIG_NAVEGACAO,
  CONFIG_NAVEGACAO_POR_OMISSAO,
  sanitizarConfigNavegacao,
  type ConfigNavegacao,
} from "@/lib/navegacao"

/** Lê a configuração da navbar de `site_settings`. Sem linha ou sem BD, devolve a omissão (tudo visível). */
export async function lerConfigNavegacao(): Promise<ConfigNavegacao> {
  try {
    const { data } = await getSupabaseAdmin()
      .from("site_settings")
      .select("value")
      .eq("key", CHAVE_CONFIG_NAVEGACAO)
      .maybeSingle()
    if (!data?.value) return CONFIG_NAVEGACAO_POR_OMISSAO
    const bruto = typeof data.value === "string" ? JSON.parse(data.value) : data.value
    return sanitizarConfigNavegacao(bruto)
  } catch {
    return CONFIG_NAVEGACAO_POR_OMISSAO
  }
}

export async function gravarConfigNavegacao(config: ConfigNavegacao): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("site_settings")
    .upsert(
      {
        key: CHAVE_CONFIG_NAVEGACAO,
        // value é jsonb em produção: passa-se o objeto, não uma string JSON.
        value: config,
        description: "Navbar: entradas escondidas e ordem (Configurações → Navegação)",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    )
  if (error) throw new Error(error.message)
}
