import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { membroDoPedido } from "@/lib/mtmcharts/servidor"
import { lerPartilha } from "@/lib/mtmcharts/partilha-servidor"
import { eCanalDeSinais, textoDaPartilha } from "@/lib/mtmcharts/partilha"
import { canWriteChannel, type ChatChannelConfig } from "@/lib/chat-channel-permissions"
import { canalDaMtm } from "@/lib/tenant-mtm"
import { ehAdminUi, ehVipUi } from "@/lib/perfil-ui"
import { getSiteOrigin } from "@/lib/site-url"

export const dynamic = "force-dynamic"

/**
 * POST /api/mtmcharts/partilhas/<slug>/publicar — { destino: "chat" | "feed", canal?, texto? }.
 * Só o autor publica a sua partilha. Chats de sinais recusados sempre (regra do Ricardo, 16/12).
 */
export async function POST(request: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const uid = await membroDoPedido(request)
  if (typeof uid !== "string") return uid
  const { slug } = await ctx.params
  const p = await lerPartilha(slug)
  if (!p) return NextResponse.json({ error: "Partilha não encontrada." }, { status: 404 })
  if (p.user_id !== uid) return NextResponse.json({ error: "Só quem criou a partilha a pode publicar." }, { status: 403 })
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const texto = textoDaPartilha({ ...p, texto: typeof b.texto === "string" ? b.texto.slice(0, 1500) : p.texto }, `${getSiteOrigin()}/g/${slug}`)
  const db = getSupabaseAdmin()
  const { data: perfil } = await db.from("profiles").select("id, user_type, member_category, membership_level, subscription_plan, is_active").eq("id", uid).maybeSingle()
  if (!perfil) return NextResponse.json({ error: "Perfil não encontrado." }, { status: 403 })

  if (b.destino === "feed") {
    if (!ehAdminUi(perfil as any) && !ehVipUi(perfil as any)) return NextResponse.json({ error: "O feed social é para membros VIP." }, { status: 403 })
    const { data, error } = await db.from("social_posts").insert({
      user_id: uid, content: texto, media_url: p.imagem_url, media_type: p.imagem_url ? "image" : null,
      link_url: `${getSiteOrigin()}/g/${slug}`, likes_count: 0, comments_count: 0,
    }).select("id").single()
    if (error) return NextResponse.json({ error: "Não deu para publicar no feed." }, { status: 500 })
    return NextResponse.json({ ok: true, destino: "feed", id: (data as { id: string }).id })
  }

  const canal = String(b.canal ?? "").trim()
  if (!canal) return NextResponse.json({ error: "Escolhe o chat." }, { status: 400 })
  const { data: cfg } = await db.from("chat_channels").select("*").eq("slug", canal).maybeSingle()
  if (!cfg || !canalDaMtm(cfg as any)) return NextResponse.json({ error: "Chat inexistente." }, { status: 404 })
  if (eCanalDeSinais(canal, cfg as any)) return NextResponse.json({ error: "Os chats de sinais não recebem partilhas." }, { status: 403 })
  if (!canWriteChannel(canal, perfil as any, cfg as ChatChannelConfig)) return NextResponse.json({ error: "Sem permissão para escrever nesse chat." }, { status: 403 })
  const { data, error } = await db.from("chat_messages").insert({
    channel_slug: canal, user_id: uid, content: texto, image_url: p.imagem_url,
    message_type: p.imagem_url ? "image" : "text", notified: false,
  }).select("id").single()
  if (error) return NextResponse.json({ error: "Não deu para publicar no chat." }, { status: 500 })
  return NextResponse.json({ ok: true, destino: "chat", canal, id: (data as { id: string }).id, abrir: `/app-mobile?tab=chat&channel=${encodeURIComponent(canal)}&msg=${(data as { id: string }).id}` })
}
