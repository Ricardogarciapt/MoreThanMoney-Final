import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-api-helpers"
import { lerConfigNavegacao, gravarConfigNavegacao } from "@/lib/navegacao-config"
import { sanitizarConfigNavegacao } from "@/lib/navegacao"

export async function GET(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck
  return NextResponse.json({ data: await lerConfigNavegacao() })
}

export async function POST(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck
  try {
    const body = await request.json()
    const config = sanitizarConfigNavegacao(body)
    await gravarConfigNavegacao(config)
    return NextResponse.json({ ok: true, data: config })
  } catch (error) {
    console.error("Erro ao gravar navegação:", error)
    return NextResponse.json({ error: "Não foi possível guardar a navegação" }, { status: 500 })
  }
}
