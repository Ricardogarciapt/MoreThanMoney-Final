import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin, requireAdmin } from "@/lib/admin-api-helpers"
import {
  CHAVE_CONFIG_SCANNER_V2,
  normalizarConfigScannerV2,
} from "@/lib/scanner-v2/config"

/**
 * DEFINIÇÕES DO SCANNER V2 (só admin) — GET lê, PUT grava em site_settings.
 * O corpo do PUT passa sempre por normalizarConfigScannerV2 antes de ser gravado.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const negado = await requireAdmin(request)
  if (negado) return negado
  const { data } = await getSupabaseAdmin()
    .from("site_settings")
    .select("value")
    .eq("key", CHAVE_CONFIG_SCANNER_V2)
    .maybeSingle()
  return NextResponse.json({ config: normalizarConfigScannerV2(data?.value) })
}

export async function PUT(request: NextRequest) {
  const negado = await requireAdmin(request)
  if (negado) return negado
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 })
  }
  const config = normalizarConfigScannerV2(corpo)
  const { error } = await getSupabaseAdmin()
    .from("site_settings")
    .upsert({ key: CHAVE_CONFIG_SCANNER_V2, value: config, updated_at: new Date().toISOString() }, { onConflict: "key" })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, config })
}
