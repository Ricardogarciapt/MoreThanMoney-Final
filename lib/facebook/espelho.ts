/**
 * Espelho Instagram → Página do Facebook.
 *
 * 02/12/2026, Ricardo: as Páginas do Facebook vazias têm de ser alimentadas automaticamente.
 * O que sai no Instagram já passou pela aprovação dele (status 'approved' na fila
 * social_scheduled_posts), por isso o mesmo post vai também para a Página ligada a essa conta.
 * Nada novo é publicado: só se repete no Facebook o que o Instagram acabou de publicar.
 *
 * - IMAGE → foto na Página · CAROUSEL → publicação com várias fotos · REELS → vídeo na Página.
 * - STORIES não passam (as histórias da Página são outra coisa), exceto o copy trading de eleição
 *   MTM 2027 (Ricardo, 15/12/2026: «o storytelling em todos os locais onde haja stories»), que sai
 *   também como história da Página (foto não publicada → photo_stories).
 * - Falhar aqui nunca reverte nem repete o Instagram: o cron chama isto depois de marcar o post
 *   como publicado e só regista o erro.
 * - Desliga-se com FB_ESPELHO='false' na Vercel.
 */

import { eCopyTrading2027 } from "@/lib/copytrading-semanal"

const GRAPH = "https://graph.facebook.com/v21.0"

/** Página do Facebook ligada a cada conta de Instagram (Business Manager «RicardoGarciaPT»). */
export const PAGINA_DA_CONTA: Record<string, { pagina: string; nome: string }> = {
  "17841474872672009": { pagina: "1194330033767059", nome: "More Than Money" },
  "17841405656956716": { pagina: "703646486337596", nome: "Ricardo Subtil Garcia" },
}

export type EspelhoFb = { ok: true; id: string; pagina: string } | { ok: false; erro: string; pagina?: string } | null

type Post = { ig_account_id: string; media_type: string; media_urls?: string[] | null; created_by?: string | null }

export function espelhoLigado(): boolean {
  return process.env.FB_ESPELHO?.trim() !== "false"
}

async function graph(caminho: string, params: Record<string, string>, metodo: "GET" | "POST" = "POST"): Promise<any> {
  const corpo = new URLSearchParams(params)
  const url = metodo === "GET" ? `${GRAPH}/${caminho}?${corpo}` : `${GRAPH}/${caminho}`
  const r = await fetch(url, {
    method: metodo,
    headers: metodo === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : undefined,
    body: metodo === "POST" ? corpo.toString() : undefined,
    signal: AbortSignal.timeout(25_000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j?.error) throw new Error(j?.error?.message || `HTTP ${r.status}`)
  return j
}

/**
 * O token guardado pode já ser o da Página ou ser de um utilizador de sistema com acesso a ela.
 * No segundo caso pede-se o token da Página; no primeiro a Meta recusa o campo e usa-se o mesmo.
 */
export async function tokenDaPagina(pagina: string, token: string): Promise<string> {
  try {
    const j = await graph(pagina, { fields: "access_token", access_token: token }, "GET")
    if (typeof j?.access_token === "string" && j.access_token) return j.access_token
  } catch {
    // já é token de Página
  }
  return token
}

const eVideo = (u: string) => /\.(mp4|mov)(\?|$)/i.test(u)

export async function espelharNoFacebook(post: Post, legenda: string, tokenIg: string | undefined): Promise<EspelhoFb> {
  if (!espelhoLigado()) return null
  let alvo = PAGINA_DA_CONTA[String(post.ig_account_id)]
  if (!alvo) {
    // @circlehub.online → Página Circle Hub. Fica fora de PAGINA_DA_CONTA porque essa lista também
    // alimenta o funil de comentários da MTM (em português, com links da MTM).
    const ch = await import("@/lib/circlehub/instagram")
    if (await ch.eContaCircleHub(post.ig_account_id)) alvo = { pagina: ch.PAGINA_CIRCLEHUB, nome: "Circle Hub" }
  }
  if (!alvo) {
    // @iris.creatoros / @ivy.creatoros → a Página de cada mentora.
    const mt = await import("@/lib/mentoras/instagram")
    const m = await mt.mentoraDaConta(post.ig_account_id)
    if (m) alvo = { pagina: mt.MENTORAS[m].pagina, nome: mt.MENTORAS[m].nome }
  }
  if (!alvo || !tokenIg) return null
  // As stories das trades grátis do Circle Hub também vão à Página (17/12, Ricardo).
  if (post.media_type === "STORIES" && !eCopyTrading2027(post.created_by) && post.created_by !== "circlehub-stories") return null
  const urls = (post.media_urls || []).filter(Boolean)
  if (!urls.length) return null
  if (post.media_type === "REELS" ? !eVideo(urls[0]) : !urls.some((u) => !eVideo(u))) return null

  try {
    const token = await tokenDaPagina(alvo.pagina, tokenIg)
    return await publicarNumaPagina(alvo, post, legenda, token)
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e), pagina: alvo.nome }
  }
}

/**
 * Publica um post (foto, várias fotos ou vídeo) directamente numa Página, com o token da Página.
 * Usado pelo espelho e pelo Circle Hub enquanto o Instagram dele não está ligado à Página.
 * Lança em caso de erro.
 */
export async function publicarNumaPagina(
  alvo: { pagina: string; nome: string },
  post: Post,
  legenda: string,
  token: string,
): Promise<Exclude<EspelhoFb, null>> {
  const urls = (post.media_urls || []).filter(Boolean)
  if (!urls.length) throw new Error("post sem media")
  {
    const p = alvo.pagina

    if (post.media_type === "STORIES") {
      const foto = urls.find((u) => !eVideo(u))
      if (!foto) throw new Error("história sem foto")
      const f = await graph(`${p}/photos`, { url: foto, published: "false", access_token: token })
      const j = await graph(`${p}/photo_stories`, { photo_id: String(f.id), access_token: token })
      return { ok: true, id: String(j.post_id || j.id || f.id), pagina: alvo.nome }
    }

    if (post.media_type === "REELS") {
      if (!eVideo(urls[0])) throw new Error("reel sem vídeo")
      const j = await graph(`${p}/videos`, { file_url: urls[0], description: legenda, access_token: token })
      return { ok: true, id: String(j.id), pagina: alvo.nome }
    }

    const fotos = urls.filter((u) => !eVideo(u))
    if (!fotos.length) throw new Error("post sem fotos")

    if (post.media_type === "CAROUSEL" && fotos.length > 1) {
      const ids: string[] = []
      for (const u of fotos.slice(0, 10)) {
        const f = await graph(`${p}/photos`, { url: u, published: "false", access_token: token })
        ids.push(String(f.id))
      }
      const params: Record<string, string> = { message: legenda, access_token: token }
      ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }) })
      const j = await graph(`${p}/feed`, params)
      return { ok: true, id: String(j.id), pagina: alvo.nome }
    }

    const j = await graph(`${p}/photos`, { url: fotos[0], caption: legenda, access_token: token })
    return { ok: true, id: String(j.post_id || j.id), pagina: alvo.nome }
  }
}
