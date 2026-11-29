import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

/**
 * ALERTAS DE PREÇO POR UTILIZADOR — tabela price_alerts (RLS: cada um vê e mexe só nos seus).
 *
 *   GET    /api/price-alerts                 → os meus alertas
 *   POST   /api/price-alerts                 → criar { symbol, alert_type, target_value, symbol_type?, current_price? }
 *   DELETE /api/price-alerts?id=<uuid>       → apagar um alerta meu
 *
 * Quem dispara e avisa é app/api/notifications/check-alerts (cron): notificação in-app + push.
 */

export const runtime = "nodejs"

const TIPOS = ["price_above", "price_below", "take_profit", "stop_loss"] as const
const TIPOS_SIMBOLO = ["crypto", "forex", "index", "commodity", "scanner"] as const
const MAX_ATIVOS_POR_UTILIZADOR = 50

async function clienteAutenticado() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        },
      },
    }
  )
}

async function utilizadorId(supabase: Awaited<ReturnType<typeof clienteAutenticado>>): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET() {
  const supabase = await clienteAutenticado()
  const uid = await utilizadorId(supabase)
  if (!uid) return NextResponse.json({ success: false, error: "Não autenticado" }, { status: 401 })

  const { data, error } = await supabase
    .from("price_alerts")
    .select("id, symbol, symbol_type, alert_type, target_value, current_price, is_active, triggered, triggered_at, created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(MAX_ATIVOS_POR_UTILIZADOR)

  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, alerts: data ?? [] })
}

export async function POST(request: NextRequest) {
  const supabase = await clienteAutenticado()
  const uid = await utilizadorId(supabase)
  if (!uid) return NextResponse.json({ success: false, error: "Não autenticado" }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, error: "Corpo do pedido inválido (JSON)." }, { status: 400 })
  }

  const symbol = typeof body.symbol === "string" ? body.symbol.trim().slice(0, 64) : ""
  const alertType = typeof body.alert_type === "string" ? body.alert_type : ""
  const target = typeof body.target_value === "number" ? body.target_value : NaN
  const symbolType = typeof body.symbol_type === "string" && (TIPOS_SIMBOLO as readonly string[]).includes(body.symbol_type)
    ? body.symbol_type
    : "scanner"
  const current = typeof body.current_price === "number" && Number.isFinite(body.current_price) ? body.current_price : 0

  if (!symbol) return NextResponse.json({ success: false, error: "Símbolo em falta." }, { status: 400 })
  if (!(TIPOS as readonly string[]).includes(alertType)) {
    return NextResponse.json({ success: false, error: "Tipo de alerta inválido." }, { status: 400 })
  }
  if (!Number.isFinite(target) || target <= 0) {
    return NextResponse.json({ success: false, error: "Preço do alerta tem de ser um número positivo." }, { status: 400 })
  }

  const { count } = await supabase
    .from("price_alerts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", uid)
    .eq("is_active", true)
  if ((count ?? 0) >= MAX_ATIVOS_POR_UTILIZADOR) {
    return NextResponse.json(
      { success: false, error: `Limite de ${MAX_ATIVOS_POR_UTILIZADOR} alertas ativos atingido.` },
      { status: 400 }
    )
  }

  const { data, error } = await supabase
    .from("price_alerts")
    .insert({
      user_id: uid,
      symbol,
      symbol_type: symbolType,
      alert_type: alertType,
      target_value: target,
      current_price: current,
      is_active: true,
      triggered: false,
    })
    .select("id, symbol, symbol_type, alert_type, target_value, is_active, created_at")
    .single()

  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, alert: data })
}

export async function DELETE(request: NextRequest) {
  const supabase = await clienteAutenticado()
  const uid = await utilizadorId(supabase)
  if (!uid) return NextResponse.json({ success: false, error: "Não autenticado" }, { status: 401 })

  const id = request.nextUrl.searchParams.get("id") ?? ""
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ success: false, error: "Identificador inválido." }, { status: 400 })
  }

  const { error } = await supabase.from("price_alerts").delete().eq("id", id).eq("user_id", uid)
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
