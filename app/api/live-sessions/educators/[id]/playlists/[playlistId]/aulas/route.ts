import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { tokenDoYoutube } from "@/lib/videocliper/publicar"

/**
 * AULAS de um curso do educador: os vídeos da playlist do YouTube por ordem, para a app nativa
 * mostrar a lista e tocar cada aula no player da sala (11/12/2026).
 *
 * Lê com o mesmo token que já publica os Shorts (lib/reels-educadores/aulas.ts). Só devolve o
 * que a própria playlist pública já mostra; o gating por tier fica no cliente, como nas playlists.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const API = "https://www.googleapis.com/youtube/v3"

function idDaPlaylist(url: string): string | null {
  try {
    const u = new URL(url)
    const list = u.searchParams.get("list")
    if (list) return list
  } catch {
    /* não é URL */
  }
  return /^PL[\w-]{10,}$/.test(url) ? url : null
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string; playlistId: string }> }) {
  const { id, playlistId } = await ctx.params
  const vazio = (erro?: string) => NextResponse.json({ aulas: [], ...(erro ? { erro } : {}) })
  if (!id || !playlistId) return vazio("pedido_incompleto")

  const { data: pl } = await getSupabaseAdmin()
    .from("lms_educator_playlists")
    .select("id, title, url, access_tier")
    .eq("id", playlistId)
    .eq("educator_id", id)
    .eq("is_active", true)
    .maybeSingle()
  if (!pl?.url) return vazio("curso_nao_encontrado")

  const lista = idDaPlaylist(String(pl.url))
  if (!lista) return vazio("sem_playlist_youtube")

  let token: string
  try {
    token = await tokenDoYoutube()
  } catch {
    return vazio("youtube_indisponivel")
  }
  const auth = { headers: { Authorization: `Bearer ${token}` } }

  const aulas: { posicao: number; videoId: string; titulo: string; imagem: string | null; url: string }[] = []
  let pagina = ""
  for (let n = 0; n < 6; n++) {
    const r = await fetch(
      `${API}/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${encodeURIComponent(lista)}${pagina ? `&pageToken=${pagina}` : ""}`,
      auth,
    )
    if (!r.ok) break
    const j = (await r.json()) as {
      items?: Array<{
        snippet?: { title?: string; position?: number; thumbnails?: Record<string, { url?: string }> }
        contentDetails?: { videoId?: string }
      }>
      nextPageToken?: string
    }
    for (const it of j.items ?? []) {
      const videoId = it.contentDetails?.videoId
      const titulo = String(it.snippet?.title ?? "")
      if (!videoId || /^(private|deleted) video$/i.test(titulo)) continue
      const th = it.snippet?.thumbnails ?? {}
      aulas.push({
        posicao: aulas.length + 1,
        videoId,
        titulo,
        imagem: th.medium?.url ?? th.high?.url ?? th.default?.url ?? null,
        url: `https://www.youtube.com/watch?v=${videoId}&list=${lista}`,
      })
    }
    pagina = j.nextPageToken ?? ""
    if (!pagina) break
  }

  return NextResponse.json(
    { curso: { id: pl.id, titulo: pl.title, tier: pl.access_tier }, aulas },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  )
}
