import { NextResponse } from "next/server"
import { lerConfigNavegacao } from "@/lib/navegacao-config"

export const dynamic = "force-dynamic"

// Público: a navbar pede isto ao carregar. Cache curto para não bater na BD a cada página.
export async function GET() {
  const config = await lerConfigNavegacao()
  return NextResponse.json(config, {
    headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" },
  })
}
