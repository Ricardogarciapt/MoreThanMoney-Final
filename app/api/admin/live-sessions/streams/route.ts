import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin, requireAdmin } from "@/lib/admin-api-helpers"
import { getLmsIngestServerUrl } from "@/lib/lms-stream-ingest"
import { DEFAULT_RESTREAM_INGEST_URL, normalizeRestreamIngestUrl } from "@/lib/lms-restream"
import { normalizeIngestProvider, normalizePlaybackMode } from "@/lib/lms-stream-options"
import { RECUSA_SALA_NUNCA_AO_VIVO, salaNuncaVaiAoVivo } from "@/lib/lms-sala-introducao"
import { internalApiHeaders } from "@/lib/internal-api"

const supabase = getSupabaseAdmin()

/**
 * Dispara a notificação "🔴 Estamos em Direto!" para todos os utilizadores.
 * Mesma payload que a rota do educador (presence) — antes só o studio do educador
 * notificava; o toggle/criação do admin não, por isso nem todas as sessões disparavam.
 * Await (não fire-and-forget) para garantir o envio antes de a função serverless congelar.
 */
async function sendLiveNotification(stream: {
  id: string
  title?: string | null
  nunca_ao_vivo?: boolean | null
}): Promise<void> {
  // Salas de gravação (Introdução) não notificam ninguém: não há sessão para onde ir.
  if (stream.nunca_ao_vivo) return
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.morethanmoney.pt"
  try {
    await fetch(`${siteUrl}/api/notifications/send-push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...internalApiHeaders() },
      body: JSON.stringify({
        all: true,
        title: "🔴 Estamos em Direto!",
        body: `"${stream.title ?? "Sessão"}" está agora ao vivo. Entra já!`,
        data: { type: "live_session", url: "/app-mobile?tab=live", streamId: stream.id },
      }),
    })
  } catch (e) {
    console.error("[admin/streams] live push failed:", e)
  }
}

export async function GET(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck

  const { data, error } = await supabase
    .from("lms_streams")
    .select(`
      *,
      academy:lms_academies(id, name),
      educator:lms_educators(id, display_name)
    `)
    .order("updated_at", { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Os materiais de cada sala (211), numa só leitura. Sem a tabela (migração por aplicar) a lista
  // de salas sai igual, só sem materiais — o admin não pode ficar sem salas por causa disto.
  const salas = (data || []) as Array<Record<string, unknown> & { id: string }>
  const { data: mats } = salas.length
    ? await supabase
        .from("lms_stream_materiais")
        .select("id, stream_id, titulo, descricao, url, tipo, ordem")
        .in("stream_id", salas.map((s) => s.id))
        .order("ordem", { ascending: true })
    : { data: [] }
  const porSala = new Map<string, unknown[]>()
  for (const m of (mats || []) as Array<{ stream_id: string }>) {
    porSala.set(m.stream_id, [...(porSala.get(m.stream_id) ?? []), m])
  }
  return NextResponse.json({
    success: true,
    data: salas.map((s) => ({ ...s, materiais: porSala.get(s.id) ?? [] })),
  })
}

export async function POST(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck

  try {
    const body = await request.json()
    const payload = {
      academy_id: body.academy_id,
      educator_id: body.educator_id,
      title: String(body.title || "").trim(),
      description: String(body.description || "").trim() || null,
      thumbnail_url: String(body.thumbnail_url || "").trim() || null,
      square_image_url: String(body.square_image_url || "").trim() || null,
      playlist_url: String(body.playlist_url || "").trim() || null,
      playlist_title: String(body.playlist_title || "").trim() || null,
      playlist_access_tier: ["free", "all", "app_member", "premium", "vip"].includes(body.playlist_access_tier)
        ? body.playlist_access_tier
        : null,
      category: String(body.category || "").trim() || null,
      scheduled_start_at: body.scheduled_start_at ? String(body.scheduled_start_at) : null,
      viewer_count: typeof body.viewer_count === "number" ? body.viewer_count : 0,
      stream_key: String(body.stream_key || "").trim() || null,
      rtmps_url: String(body.rtmps_url || "").trim() || getLmsIngestServerUrl(),
      playback_url: String(body.playback_url || "").trim() || null,
      restream_embed_url: String(body.restream_embed_url || "").trim() || null,
      playback_mode: normalizePlaybackMode(body.playback_mode),
      ingest_provider: normalizeIngestProvider(body.ingest_provider),
      chat_enabled: body.chat_enabled !== false,
      is_live: Boolean(body.is_live),
      access_tier: ["free", "all", "app_member", "premium", "vip"].includes(body.access_tier) ? body.access_tier : "all",
    }

    if (!payload.academy_id || !payload.educator_id || !payload.title) {
      return NextResponse.json({ error: "academy_id, educator_id e title são obrigatórios" }, { status: 400 })
    }

    const { data, error } = await supabase
      .from("lms_streams")
      .insert(payload)
      .select("*")
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    // Sala criada já em direto → notifica.
    if (data?.is_live) await sendLiveNotification(data)

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Erro interno" }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck

  try {
    const body = await request.json()
    const id = String(body.id || "")
    if (!id) return NextResponse.json({ error: "id é obrigatório" }, { status: 400 })

    const updates: Record<string, any> = {}
    const fields = [
      "academy_id",
      "educator_id",
      "title",
      "description",
      "thumbnail_url",
      "square_image_url",
      "playlist_url",
      "playlist_title",
      "playlist_access_tier",
      "category",
      "scheduled_start_at",
      "viewer_count",
      "stream_key",
      "rtmps_url",
      "playback_url",
      "restream_embed_url",
      "playback_mode",
      "ingest_provider",
      "chat_enabled",
      "is_live",
      "access_tier",
    ]

    for (const field of fields) {
      if (body[field] !== undefined) updates[field] = body[field]
    }
    if (updates.title !== undefined) updates.title = String(updates.title || "").trim()
    if (updates.description !== undefined) updates.description = String(updates.description || "").trim() || null
    if (updates.playback_mode !== undefined) updates.playback_mode = normalizePlaybackMode(updates.playback_mode)
    if (updates.ingest_provider !== undefined) updates.ingest_provider = normalizeIngestProvider(updates.ingest_provider)

    // A sala «Introdução» (e qualquer outra marcada `nunca_ao_vivo`) não se liga. É uma sala de
    // gravação: o ingest continua a ser gravado e a subir ao YouTube, mas ninguém pode ser levado
    // a pensar que há uma sessão a decorrer. A recusa é explícita — em silêncio, o toggle do admin
    // parecia estar partido.
    if (updates.is_live === true && (await salaNuncaVaiAoVivo(id))) {
      return NextResponse.json({ error: RECUSA_SALA_NUNCA_AO_VIVO }, { status: 400 })
    }

    // Deteta a transição desligado→ligado para notificar só uma vez (não em cada PATCH).
    let wasLive = false
    if (updates.is_live === true) {
      const { data: prev } = await supabase
        .from("lms_streams")
        .select("is_live")
        .eq("id", id)
        .maybeSingle()
      wasLive = Boolean(prev?.is_live)
    }

    if (updates.is_live === true) {
      updates.live_started_at = new Date().toISOString()
      updates.live_ended_at = null
    }
    if (updates.is_live === false) {
      updates.live_ended_at = new Date().toISOString()
    }

    // Quando um admin coloca o canal "Online" por toggle, garantimos que o ingest/stream_key
    // batem com a config do educador (Restream -> YouTube/HLS via re_...; senão MTM).
    // Isto evita o caso em que o canal fica is_live=true mas com stream_key vazio/MTM,
    // e o site procura o HLS da chave errada.
    const shouldAutoApplyKeysToStart =
      updates.is_live === true && updates.stream_key === undefined && updates.rtmps_url === undefined

    if (shouldAutoApplyKeysToStart) {
      const { data: streamRow, error: streamRowError } = await supabase
        .from("lms_streams")
        .select("id, educator_id, stream_key, rtmps_url, ingest_provider")
        .eq("id", id)
        .single()

      if (streamRowError || !streamRow) {
        return NextResponse.json({ error: streamRowError?.message || "Stream não encontrada" }, { status: 404 })
      }

      const { data: educatorRow, error: educatorRowError } = await supabase
        .from("lms_educators")
        .select("stream_key_fixed, restream_enabled, restream_ingest_url, restream_stream_key")
        .eq("id", streamRow.educator_id)
        .single()

      if (educatorRowError || !educatorRow) {
        return NextResponse.json({ error: educatorRowError?.message || "Educador não encontrado" }, { status: 404 })
      }

      const restreamBase =
        normalizeRestreamIngestUrl(educatorRow?.restream_ingest_url || null) || DEFAULT_RESTREAM_INGEST_URL
      const restreamKey = educatorRow?.restream_stream_key || null
      const restreamEnabled = Boolean(educatorRow?.restream_enabled)
      const ingestProvider = normalizeIngestProvider(streamRow.ingest_provider)
      const shouldUseRestream = Boolean(ingestProvider === "restream" && restreamEnabled && restreamKey)

      if (ingestProvider === "restream" && !shouldUseRestream) {
        return NextResponse.json(
          {
            error:
              "Canal em Ingest Restream sem configuração válida no educador (ativar Restream + stream key).",
          },
          { status: 400 }
        )
      }

      const fixedKey = educatorRow?.stream_key_fixed || streamRow.stream_key
      if (!fixedKey && !shouldUseRestream) {
        return NextResponse.json({ error: "Falta definir chave de ingestão para iniciar o canal." }, { status: 400 })
      }

      updates.stream_key = shouldUseRestream ? restreamKey : fixedKey
      updates.rtmps_url = shouldUseRestream ? restreamBase : getLmsIngestServerUrl()
    }

    const { data, error } = await supabase
      .from("lms_streams")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    // Notifica só quando o admin liga (transição desligado→ligado).
    if (updates.is_live === true && !wasLive && data) await sendLiveNotification(data)

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Erro interno" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const authCheck = await requireAdmin(request)
  if (authCheck) return authCheck

  try {
    const body = await request.json()
    const id = String(body.id || "")
    if (!id) return NextResponse.json({ error: "id é obrigatório" }, { status: 400 })

    const { error } = await supabase.from("lms_streams").delete().eq("id", id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Erro interno" }, { status: 500 })
  }
}
