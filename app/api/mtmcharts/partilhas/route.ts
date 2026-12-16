import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { membroDoPedido } from "@/lib/mtmcharts/servidor"
import { BUCKET_DADOS_PARTILHAS, BUCKET_PARTILHAS, PASTA_DADOS_PARTILHAS, PASTA_PARTILHAS, lerTrade, novoSlug, type Partilha } from "@/lib/mtmcharts/partilha"
import { getSiteOrigin } from "@/lib/site-url"

export const dynamic = "force-dynamic"

/**
 * POST /api/mtmcharts/partilhas — guarda a captura (PNG em data URL) e os desenhos do gráfico e
 * devolve o link curto /g/<slug>. Corpo: { simbolo, tf, texto?, desenhos, imagem }.
 */
export async function POST(request: NextRequest) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== "string") return uid
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  const simbolo = String(b.simbolo ?? "").toUpperCase().replace(/[^A-Z0-9._\-!]/g, "").slice(0, 24)
  if (!simbolo) return NextResponse.json({ error: "Falta o símbolo." }, { status: 400 })
  const tf = b.tf ? String(b.tf).slice(0, 8) : null
  const texto = typeof b.texto === "string" ? b.texto.slice(0, 1500) : null
  const desenhos = Array.isArray(b.desenhos) ? (b.desenhos as unknown[]).slice(0, 200) : []
  if (JSON.stringify(desenhos).length > 400_000) return NextResponse.json({ error: "Desenhos a mais para partilhar." }, { status: 413 })

  const db = getSupabaseAdmin()
  const slug = novoSlug()
  let imagem_url: string | null = null
  const img = typeof b.imagem === "string" ? b.imagem : ""
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(img)
  if (m) {
    const buf = Buffer.from(m[2], "base64")
    if (buf.length > 6 * 1024 * 1024) return NextResponse.json({ error: "Imagem grande demais." }, { status: 413 })
    const caminho = `${PASTA_PARTILHAS}/${slug}.${m[1] === "png" ? "png" : "jpg"}`
    const { error } = await db.storage.from(BUCKET_PARTILHAS).upload(caminho, buf, { contentType: `image/${m[1]}`, upsert: false })
    if (error) return NextResponse.json({ error: "Não deu para guardar a imagem." }, { status: 500 })
    imagem_url = db.storage.from(BUCKET_PARTILHAS).getPublicUrl(caminho).data.publicUrl
  }
  const { data: perfil } = await db.from("profiles").select("full_name").eq("id", uid).maybeSingle()
  const p: Partilha = {
    slug, user_id: uid, autor: (perfil as { full_name?: string | null } | null)?.full_name ?? null,
    simbolo, tf, titulo: `${simbolo}${tf ? ` · ${tf}` : ""}`, texto, imagem_url,
    desenhos: desenhos as Partilha["desenhos"], trade: lerTrade(b.trade), criado_em: new Date().toISOString(),
  }
  const { error } = await db.storage.from(BUCKET_DADOS_PARTILHAS)
    .upload(`${PASTA_DADOS_PARTILHAS}/${slug}.json`, Buffer.from(JSON.stringify(p)), { contentType: "application/json", upsert: false })
  if (error) { console.error("[mtmcharts/partilhas] json", error.message); return NextResponse.json({ error: "Não deu para guardar a partilha." }, { status: 500 }) }
  return NextResponse.json({ slug, url: `${getSiteOrigin()}/g/${slug}`, imagem_url })
}
