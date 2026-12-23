import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { CHAVE_CONFIG_SCANNER_V2, normalizarConfigScannerV2 } from "@/lib/scanner-v2/config"
import { marcarUso } from '@/lib/rotas-uso'

/** Definições públicas do /scannerV2 (sem dados sensíveis). */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  marcarUso('/api/scanner-v2/config', 'GET')
  const { data } = await getSupabaseAdmin()
    .from("site_settings")
    .select("value")
    .eq("key", CHAVE_CONFIG_SCANNER_V2)
    .maybeSingle()
  return NextResponse.json(
    { config: normalizarConfigScannerV2(data?.value) },
    { headers: { "Cache-Control": "no-store" } }
  )
}
