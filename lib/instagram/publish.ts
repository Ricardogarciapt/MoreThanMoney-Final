/**
 * Instagram Content Publishing — publicação nativa via Graph API v21.0.
 *
 * Substitui ferramentas de terceiros (Postiz) para agendar/publicar nas contas
 * da marca (@morethanmoney.pt) e pessoal (@ricardogarciapt). Ambos os tokens
 * System User têm o scope `instagram_content_publish`.
 *
 * Fluxo por tipo:
 *  - IMAGE:    POST /media (image_url) → media_publish
 *  - CAROUSEL: POST /media (is_carousel_item) por filho → POST /media (CAROUSEL, children) → publish
 *  - STORIES:  POST /media (media_type=STORIES, image_url|video_url) → publish
 *  - REELS:    POST /media (media_type=REELS, video_url) → poll status_code → publish
 *
 * A API exige media hospedada em URL público → usar rehostMedia() para
 * re-hospedar exports do Canva no bucket público `uploads` do Supabase.
 */

import { eCopyTrading2027 } from "@/lib/copytrading-semanal"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"

const GRAPH = "https://graph.facebook.com/v21.0"

export const IG_ACCOUNTS = [
  { id: "17841474872672009", username: "morethanmoney.pt", tokenEnv: "INSTAGRAM_TOKEN" },
  { id: "17841405656956716", username: "ricardogarciapt", tokenEnv: "INSTAGRAM_TOKEN_RICARDO" },
] as const

/** Conta da MARCA — o único destino automático. */
export const IG_BRAND_ID = "17841474872672009"
/** Conta PESSOAL do Ricardo. */
export const IG_PERSONAL_ID = "17841405656956716"

/**
 * O Instagram pessoal do Ricardo NÃO é um destino de automação.
 *
 * O funil chegou a republicar lá conteúdo da marca sozinho (cron content-repost, autopilot
 * ligado) e a máquina de vendas encheu a fila com posts que saíram no perfil dele. É a conta
 * pessoal de uma pessoa real — o que sai dali é decisão dela, não de um cron. A guarda vive
 * aqui, no publicador, para que nenhuma fila nem cron novo possa contorná-la.
 */
export function isAutoPublishBlocked(igAccountId: string | null | undefined): boolean {
  return String(igAccountId ?? "") === IG_PERSONAL_ID
}

/**
 * CONVERSAR não é PUBLICAR (Ricardo, 22/11/2026: «deves também prospetar em ricardogarciapt»).
 *
 * Responder a quem comentou e escrever-lhe por DM é conversa com uma pessoa que nos procurou, e o
 * dono mandou fazê-la também na conta pessoal. Publicar posts continua bloqueado por
 * `isAutoPublishBlocked` (só as excepções nomeadas acima passam). Para voltar a fechar a conversa
 * na pessoal, põe IG_PESSOAL_CONVERSA='false' na Vercel.
 */
export function podeConversarSozinha(igAccountId: string | null | undefined): boolean {
  if (String(igAccountId ?? "") !== IG_PERSONAL_ID) return true
  return process.env.IG_PESSOAL_CONVERSA?.trim() !== "false"
}

/**
 * A ÚNICA excepção, pedida pelo próprio Ricardo a 06/11/2026: «todos os dias cria-me para o
 * Ricardo Garcia conteúdo novo de carrossel (…) e publicar no instagram @ricardogarciapt».
 * Só os carrosséis do cron carrossel-diario (lib/carrossel-diario) passam, e só enquanto o
 * interruptor `site_settings.carrossel_diario.ricardo` estiver ligado (o ig-publish verifica).
 * Nada mais — funil, setter, repost, agentes — escreve ou publica na conta pessoal.
 */
export const CRIADOR_AUTORIZADO_PESSOAL = "carrossel-diario:ricardo"
/**
 * Segunda excepção, pedida pelo Ricardo a 17/11/2026: «reels de @ricardogarciapt (…) publicares já
 * em modo teste». Só REELS feitos pelo motor services/reels-ricardo (gémeo IA com a voz dele), e só
 * enquanto `site_settings.reels_ricardo.ligado` for true (o ig-publish verifica). Em modo teste
 * (`teste: true`) saem como «reels de teste» do Instagram: mostrados primeiro a não seguidores.
 */
export const CRIADOR_REELS_PESSOAL = "reels-ricardo:ricardo"
/**
 * Terceira excepção, pedida pelo Ricardo a 19/11/2026: «quero eu poder aprovar no briefing os reels
 * para se auto publicar». Só REELS feitos pelo clone HeyGen no /estudio, e cada um só sai depois de
 * ele carregar «Publicar» no Telegram (lib/estudio/reel-aprovacao.ts passa-o de draft a approved).
 */
export const CRIADOR_REELS_CLONE = "estudio-clone:ricardo"
/**
 * Quarta excepção, pedida pelo Ricardo a 20/11/2026 19:33: «publica os destaques e stories de forma a
 * que fiquem com a organização correta». Só STORIES do pacote de destaques
 * (/mnt/project-files/destaques-instagram), metidas na fila uma a uma, pela ordem dos destaques.
 */
export const CRIADOR_DESTAQUES_PESSOAL = "destaques:ricardo"
/**
 * Quinta excepção, escolhida pelo Ricardo a 03/12/2026 22:55 no cartão «Deixo os reels do funil
 * publicarem sozinhos no teu @ricardogarciapt?» → «Sim, abre exceção de teste». Só REELS do funil
 * diário (fotos do álbum «Reels para Funil» + narração), e saem SEMPRE como reel de teste (trial
 * MANUAL, só a não seguidores): a passagem aos seguidores é decisão dele na app.
 */
export const CRIADOR_REELS_FUNIL = "reels-funil:ricardo"
/**
 * Sexta excepção: o lançamento do MoreThanMoney Experience. Ricardo, 18/12/2026 19:18: «as tarefas e
 * publicações devem ser todas automáticas em todas as paginas e canais (…) instagram morethanmoney e
 * Ricardo Garcia Também». Só as peças do evento (reels, stories e carrosséis), e só até ao dia dele.
 * Os reels continuam a sair como reel de teste, como todos os da conta (regra de 21/11, no ig-publish).
 */
export const CRIADORES_EVENTO_EXPERIENCE = ["evento-experience:conteudo", "evento-experience:pecas"]
export const EVENTO_EXPERIENCE_ATE = "2027-02-28T00:00:00Z"
const FORMATOS_EVENTO_EXPERIENCE = ["REELS", "STORIES", "CAROUSEL"]
export function autorizadoNaPessoal(row: { created_by?: string | null; media_type?: string | null }, agora: Date = new Date()): boolean {
  // 15/12/2026, Ricardo: o copy trading de eleição MTM 2027 é promovido «em todos os canais»,
  // incluindo o @ricardogarciapt (stories, carrossel, flyer e reel), também na rotina semanal.
  if (eCopyTrading2027(row.created_by)) return true
  if (row.created_by === CRIADOR_AUTORIZADO_PESSOAL && row.media_type === "CAROUSEL") return true
  if (row.created_by === CRIADOR_DESTAQUES_PESSOAL && row.media_type === "STORIES") return true
  if (row.created_by === CRIADOR_REELS_CLONE && row.media_type === "REELS") return true
  if (row.created_by === CRIADOR_REELS_FUNIL && row.media_type === "REELS") return true
  if (
    CRIADORES_EVENTO_EXPERIENCE.includes(String(row.created_by ?? "")) &&
    FORMATOS_EVENTO_EXPERIENCE.includes(String(row.media_type ?? "")) &&
    agora.getTime() < Date.parse(EVENTO_EXPERIENCE_ATE)
  ) return true
  return row.created_by === CRIADOR_REELS_PESSOAL && row.media_type === "REELS"
}

export type IgMediaType = "IMAGE" | "CAROUSEL" | "STORIES" | "REELS"

export interface ScheduledPost {
  id: string
  ig_account_id: string
  ig_username?: string | null
  media_type: IgMediaType
  media_urls: string[]
  caption?: string | null
  creation_id?: string | null
  child_creation_ids?: string[] | null
  /** Só REELS: publica como «reel de teste» (mostrado primeiro a não seguidores). */
  trial?: "MANUAL" | "SS_PERFORMANCE" | null
}

export interface PublishResult {
  mediaId: string
  permalink: string | null
  creationId: string
}

/** Erro que sinaliza ao cron "ainda a processar, tenta outra vez" (ex.: Reels em encoding). */
export class MediaNotReadyError extends Error {
  creationId: string
  childIds?: string[]
  constructor(creationId: string, childIds?: string[]) {
    super("MEDIA_NOT_READY")
    this.name = "MediaNotReadyError"
    this.creationId = creationId
    this.childIds = childIds
  }
}

/**
 * O token de uma conta — da base primeiro, do ambiente depois.
 *
 * Os tokens do Instagram duram 60 dias. Enquanto só viviam em variáveis de ambiente, renová-los
 * era mexer na Vercel e voltar a publicar o site — e por isso adiava-se, e por isso passavam a
 * validade. É exactamente o que aconteceu: as variáveis estão criadas mas VAZIAS, e nada de
 * Instagram funciona há semanas sem nenhum aviso.
 *
 * Agora podem ser coladas no /admin/social e valem no minuto seguinte. O ambiente continua a
 * valer como reserva: quem já lá tem um token não precisa de fazer nada.
 */
const CHAVE_TOKENS = "instagram_tokens"
let cache: { em: number; valores: Record<string, string> } | null = null

async function tokensGuardados(): Promise<Record<string, string>> {
  // 60 segundos: um token novo entra em vigor quase já, sem uma leitura à base por publicação.
  if (cache && Date.now() - cache.em < 60_000) return cache.valores
  try {
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin-client")
    const { data } = await getSupabaseAdmin()
      .from("site_settings")
      .select("value")
      .eq("key", CHAVE_TOKENS)
      .maybeSingle()
    const v = data?.value
    const obj = (typeof v === "string" ? JSON.parse(v) : v) as Record<string, string> | null
    cache = { em: Date.now(), valores: obj && typeof obj === "object" ? obj : {} }
  } catch {
    // Sem base, o ambiente decide. Falhar aqui não pode parar uma publicação que tinha token.
    cache = { em: Date.now(), valores: {} }
  }
  return cache.valores
}

/** Esquece o que está em cache — para o admin ver o efeito de colar um token, não daqui a um minuto. */
export function esquecerTokensIG(): void {
  cache = null
}

export async function tokenForAccount(igAccountId: string): Promise<string | undefined> {
  const acc = IG_ACCOUNTS.find((a) => a.id === igAccountId)
  if (!acc && igAccountId) {
    // @circlehub.online vive fora de IG_ACCOUNTS (lib/circlehub/instagram.ts): publica com o token da Página dele.
    const ch = await import("@/lib/circlehub/instagram")
    if (await ch.eContaCircleHub(igAccountId)) {
      const t = await ch.tokenCircleHub()
      if (t) return t
    }
    // Íris e Ivy (lib/mentoras/instagram.ts): publicam com o token da Página de cada uma.
    const mt = await import("@/lib/mentoras/instagram")
    const m = await mt.mentoraDaConta(igAccountId)
    if (m) {
      const t = await mt.tokenMentora(m)
      if (t) return t
    }
  }
  const guardados = await tokensGuardados()
  const daBase = acc ? guardados[acc.tokenEnv]?.trim() : undefined
  if (daBase) return daBase
  const scoped = acc ? process.env[acc.tokenEnv]?.trim() : undefined
  return scoped || guardados.INSTAGRAM_TOKEN?.trim() || process.env.INSTAGRAM_TOKEN?.trim()
}

export function usernameForAccount(igAccountId: string): string | undefined {
  return IG_ACCOUNTS.find((a) => a.id === igAccountId)?.username
}

// ── Graph helpers ──────────────────────────────────────────────────────────

async function graphPost(
  igId: string,
  edge: string,
  params: Record<string, string>,
  token: string,
): Promise<any> {
  const body = new URLSearchParams({ ...params, access_token: token })
  const r = await fetch(`${GRAPH}/${igId}/${edge}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j?.error) {
    const msg = j?.error?.message || `HTTP ${r.status}`
    throw new Error(`[IG ${edge}] ${msg}`)
  }
  return j
}

async function graphGet(id: string, fields: string, token: string): Promise<any> {
  const r = await fetch(`${GRAPH}/${id}?fields=${encodeURIComponent(fields)}&access_token=${token}`)
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j?.error) {
    const msg = j?.error?.message || `HTTP ${r.status}`
    throw new Error(`[IG get ${id}] ${msg}`)
  }
  return j
}

// ── Media re-hosting (Canva export → bucket público) ─────────────────────────

/**
 * Re-hospeda uma imagem/vídeo de um URL (possivelmente temporário/assinado, ex.: Canva)
 * no bucket público `uploads` do Supabase, e devolve o URL público estável.
 */
export async function rehostMedia(
  sourceUrl: string,
  opts: { prefix?: string } = {},
): Promise<string> {
  const res = await fetch(sourceUrl)
  if (!res.ok) throw new Error(`rehostMedia: fetch falhou (${res.status})`)
  const contentType = res.headers.get("content-type") || "image/jpeg"
  const buf = Buffer.from(await res.arrayBuffer())
  return uploadBufferToBucket(buf, contentType, opts.prefix)
}

/** Faz upload de um Buffer no bucket público `uploads` e devolve o URL público estável. */
export async function uploadBufferToBucket(
  buf: Buffer,
  contentType = "image/png",
  prefix = "social",
): Promise<string> {
  const ext = contentType.includes("png")
    ? "png"
    : contentType.includes("mp4") || contentType.includes("video")
      ? "mp4"
      : contentType.includes("webp")
        ? "webp"
        : "jpg"
  const key = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`
  const admin = getSupabaseAdmin()
  const { error } = await admin.storage.from("uploads").upload(key, buf, { contentType, upsert: true })
  if (error) throw new Error(`uploadBufferToBucket: upload falhou — ${error.message}`)
  const { data } = admin.storage.from("uploads").getPublicUrl(key)
  return data.publicUrl
}

// ── Container builders ───────────────────────────────────────────────────────

async function createImageContainer(igId: string, url: string, caption: string, token: string) {
  const j = await graphPost(igId, "media", { image_url: url, caption }, token)
  return j.id as string
}

async function createStoriesContainer(igId: string, url: string, isVideo: boolean, token: string) {
  const params: Record<string, string> = { media_type: "STORIES" }
  if (isVideo) params.video_url = url
  else params.image_url = url
  const j = await graphPost(igId, "media", params, token)
  return j.id as string
}

async function createReelsContainer(
  igId: string,
  url: string,
  caption: string,
  token: string,
  extra: { coverUrl?: string; trial?: "MANUAL" | "SS_PERFORMANCE" | null } = {},
) {
  const params: Record<string, string> = { media_type: "REELS", video_url: url, caption }
  if (extra.coverUrl) params.cover_url = extra.coverUrl
  // Reels de teste (Graph API): graduação automática pelo desempenho ou manual na app.
  if (extra.trial) params.trial_params = JSON.stringify({ graduation_strategy: extra.trial })
  const j = await graphPost(igId, "media", params, token)
  return j.id as string
}

async function createCarouselContainer(
  igId: string,
  urls: string[],
  caption: string,
  token: string,
): Promise<{ parentId: string; childIds: string[] }> {
  // Os filhos criam-se em paralelo: um a um, 8 lâminas passavam dos 60 s do cron e a ronda
  // morria a meio (08/11: os dois carrosséis diários ficaram presos em «publishing»).
  const childIds: string[] = await Promise.all(
    urls.slice(0, 10).map(async (url) => {
      const isVideo = /\.(mp4|mov)(\?|$)/i.test(url)
      const params: Record<string, string> = { is_carousel_item: "true" }
      if (isVideo) {
        params.media_type = "VIDEO"
        params.video_url = url
      } else {
        params.image_url = url
      }
      const j = await graphPost(igId, "media", params, token)
      return j.id as string
    }),
  )
  const parent = await graphPost(
    igId,
    "media",
    { media_type: "CAROUSEL", children: childIds.join(","), caption },
    token,
  )
  return { parentId: parent.id as string, childIds }
}

/** Devolve true quando o container está pronto a publicar (FINISHED). Lança em ERROR. */
async function isContainerReady(creationId: string, token: string): Promise<boolean> {
  const j = await graphGet(creationId, "status_code", token)
  const status = j.status_code as string
  if (status === "FINISHED") return true
  if (status === "ERROR" || status === "EXPIRED") throw new Error(`Container ${status}`)
  return false
}

async function publishContainer(igId: string, creationId: string, token: string): Promise<string> {
  const j = await graphPost(igId, "media_publish", { creation_id: creationId }, token)
  return j.id as string
}

async function fetchPermalink(mediaId: string, token: string): Promise<string | null> {
  try {
    const j = await graphGet(mediaId, "permalink", token)
    return (j.permalink as string) || null
  } catch {
    return null
  }
}

// ── Orquestração ─────────────────────────────────────────────────────────────

/**
 * Publica um post agendado. Cria o(s) container(es) e publica.
 *
 * Para media que precisa de encoding (REELS / vídeo em carrossel) faz poll curto;
 * se ainda não estiver pronto lança MediaNotReadyError com o creation_id para o
 * cron guardar e retomar na próxima ronda (sem recriar containers).
 */
/**
 * Sentinela de nota INTERNA na legenda. Tudo a partir daqui (brief visual, notas do rascunho
 * gerado pela máquina) é cortado antes de publicar — viaja com o rascunho para o Ricardo rever,
 * mas NUNCA vai para o Instagram.
 */
export const CAPTION_INTERNAL_MARK = "—INTERNO—"
export function publicCaption(raw: string): string {
  const i = raw.indexOf(CAPTION_INTERNAL_MARK)
  return (i >= 0 ? raw.slice(0, i) : raw).trim()
}

export async function publishScheduledPost(post: ScheduledPost): Promise<PublishResult> {
  const igId = post.ig_account_id
  const token = await tokenForAccount(igId)
  if (!token) throw new Error(`Sem token IG para a conta ${igId} (verifica env vars na Vercel)`)

  const urls = (post.media_urls || []).filter(Boolean)
  if (urls.length === 0) throw new Error("Post sem media_urls")
  const caption = publicCaption(post.caption || "")

  // Retoma: se já existe um container criado (ex.: Reels a processar), só publica.
  if (post.creation_id) {
    const ready = await waitReady(post.creation_id, token)
    if (!ready) throw new MediaNotReadyError(post.creation_id, post.child_creation_ids || undefined)
    const mediaId = await publishContainer(igId, post.creation_id, token)
    return { mediaId, permalink: await fetchPermalink(mediaId, token), creationId: post.creation_id }
  }

  let creationId: string
  let needsWait = false

  switch (post.media_type) {
    case "CAROUSEL": {
      const { parentId } = await createCarouselContainer(igId, urls, caption, token)
      creationId = parentId
      needsWait = urls.some((u) => /\.(mp4|mov)(\?|$)/i.test(u))
      break
    }
    case "STORIES": {
      const isVideo = /\.(mp4|mov)(\?|$)/i.test(urls[0])
      creationId = await createStoriesContainer(igId, urls[0], isVideo, token)
      needsWait = isVideo
      break
    }
    case "REELS": {
      // media_urls[1], se for imagem, é a capa do reel.
      const coverUrl = urls[1] && /\.(jpe?g|png)(\?|$)/i.test(urls[1]) ? urls[1] : undefined
      creationId = await createReelsContainer(igId, urls[0], caption, token, { coverUrl, trial: post.trial })
      needsWait = true
      break
    }
    case "IMAGE":
    default: {
      creationId = await createImageContainer(igId, urls[0], caption, token)
      break
    }
  }

  // SEMPRE confirmar que o container está FINISHED antes de publicar — inclusive IMAGE. Publicar
  // à pressa devolvia "[IG media_publish] Media ID is not available" (6 falhas em 30d): o Instagram
  // ainda estava a processar. Para imagem costuma ficar pronto à 1ª verificação (custo ~0).
  {
    const ready = await waitReady(creationId, token, needsWait ? 5 : 3)
    if (!ready) throw new MediaNotReadyError(creationId) // o cron guarda o creation_id e retoma
  }

  const mediaId = await publishContainer(igId, creationId, token)
  return { mediaId, permalink: await fetchPermalink(mediaId, token), creationId }
}

/** Poll curto (dentro do budget do cron): N tentativas × 4s (1.ª imediata). */
async function waitReady(creationId: string, token: string, attempts = 5): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    if (await isContainerReady(creationId, token)) return true
    await new Promise((r) => setTimeout(r, 4000))
  }
  return false
}
