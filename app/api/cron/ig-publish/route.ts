import { IG_ID } from "@/lib/carrossel-diario/tipos"
/**
 * Cron de publicação nativa no Instagram.
 *
 * Faz poll da fila `social_scheduled_posts` e publica apenas os posts que o
 * Ricardo aprovou (status='approved') cuja hora já chegou. NADA é publicado
 * sem aprovação — o gate é humano; este cron só executa o que já foi validado.
 *
 * Recomenda-se cadência de 5 em 5 minutos (ver vercel.json).
 */

import { corrigirPtPt, parecePortugues } from "@/lib/pt-pt"
import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { isCronAuthorized } from "@/lib/cron-auth"
import { levaReserva, guardarReserva, graduarReservas } from "@/lib/instagram/teste-reserva"
import {
  publishScheduledPost,
  MediaNotReadyError,
  usernameForAccount,
  isAutoPublishBlocked,
  autorizadoNaPessoal,
  CRIADOR_REELS_PESSOAL,
  CRIADOR_REELS_CLONE,
  CRIADOR_REELS_FUNIL,
  tokenForAccount,
  publicCaption,
  type ScheduledPost,
} from "@/lib/instagram/publish"
import { espelharNoFacebook, publicarNumaPagina } from "@/lib/facebook/espelho"
import { FB_CIRCLEHUB } from "@/lib/carrossel-diario/motor"
import { agendarStoriesCircleHub } from "@/lib/circlehub/stories-trades"
import { CHAVE_AUTO_PUBLICAR, lerAutoPublicar } from "@/lib/agentes/social-agente"
import { lerInterruptor } from "@/lib/carrossel-diario/interruptor"
import { lerInterruptorReels, type EstadoReelsRicardo } from "@/lib/reels-ricardo/interruptor"
import { garantirCarrosselDoDia } from "@/lib/carrossel-diario/rede"
import { publicarReelNoYoutube } from "@/lib/youtube/shorts-reel"
import { garantirLinhasDoDia } from "@/lib/carrossel-diario/linhas"
import { auditarInstagram, CHAVE_AUDITORIA } from "@/lib/instagram/auditoria"
import { idInstagramMentora, mentoraDoMarcador, MENTORAS } from "@/lib/mentoras/instagram"
import { eDuplicado } from "@/lib/instagram/duplicados"

export const dynamic = "force-dynamic"
export const maxDuration = 300

const CHAVE_SEM_TESTE = "ig_reels_teste_sem_permissao"
const MAX_PER_RUN = 4
const MAX_ATTEMPTS = 3

export async function GET(request: NextRequest) {
  const inicioRonda = Date.now()
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabase = getSupabaseAdmin()
  const nowIso = new Date().toISOString()

  // Uma ronda que morreu a meio (timeout) deixa a linha em «publishing» para sempre. Passados
  // 15 minutos sem mexer, volta a «approved» e entra nesta mesma ronda. A tentativa já foi contada,
  // por isso ao fim de MAX_ATTEMPTS acaba em «failed» em vez de rodar sem fim.
  await supabase
    .from("social_scheduled_posts")
    .update({ status: "approved", error: "retomado: a ronda anterior não terminou", updated_at: nowIso })
    .eq("status", "publishing")
    .lt("updated_at", new Date(Date.now() - 15 * 60_000).toISOString())
    .lt("attempts", MAX_ATTEMPTS)

  // Trades grátis do Circle Hub fechadas em lucro → story no @circlehub.online / Página (17/12).
  try {
    const st = await agendarStoriesCircleHub()
    if (st.agendadas) console.log("[ig-publish] stories Circle Hub agendadas:", st.agendadas)
  } catch (e) {
    console.error("[ig-publish] stories Circle Hub:", e instanceof Error ? e.message : e)
  }

  // Se o cron das 07:00 do carrossel diário falhar, a fila do dia fica vazia: agenda-o aqui.
  try {
    const rede = await garantirCarrosselDoDia()
    if (rede.length) console.log("[ig-publish] carrossel do dia pela rede de segurança:", JSON.stringify(rede.map((r) => ({ perfil: r.perfil, estado: r.estado, motivo: r.motivo }))))
  } catch (e) {
    console.error("[ig-publish] rede do carrossel falhou:", e instanceof Error ? e.message : e)
  }

  // As 5 publicações diárias por linha (3 funis, seguidores, CTA): no máximo uma por ronda.
  try {
    const linhas = await garantirLinhasDoDia()
    if (linhas.length) console.log("[ig-publish] linhas diárias:", JSON.stringify(linhas.map((r) => ({ linha: r.linha, estado: r.estado, motivo: r.motivo }))))
  } catch (e) {
    console.error("[ig-publish] linhas diárias falharam:", e instanceof Error ? e.message : e)
  }

  // A primeira auditoria do perfil corre aqui, logo a seguir ao deploy; depois é o cron diário.
  try {
    const { data: aud } = await supabase.from("site_settings").select("key").eq("key", CHAVE_AUDITORIA).maybeSingle()
    if (!aud) console.log("[ig-publish] primeira auditoria do Instagram:", JSON.stringify(await auditarInstagram()))
  } catch (e) {
    console.error("[ig-publish] auditoria falhou:", e instanceof Error ? e.message : e)
  }

  // Técnica «rascunho duplicado»: mede os reels de teste e solta as reservas que viralizaram (de 3 em 3 h).
  try {
    const g = await graduarReservas(supabase)
    if (g?.length) console.log("[ig-publish] reservas:", JSON.stringify(g))
  } catch (e) {
    console.error("[ig-publish] reservas falharam:", e instanceof Error ? e.message : e)
  }

  // Elegíveis: aprovados cuja hora chegou, ou já em processamento (ex.: Reels em encoding).
  const { data: due, error } = await supabase
    .from("social_scheduled_posts")
    .select("*")
    .in("status", ["approved", "processing"])
    .lte("scheduled_at", nowIso)
    .order("scheduled_at", { ascending: true })
    .limit(MAX_PER_RUN)

  if (error) {
    console.error("[ig-publish] erro a ler fila:", error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!due || due.length === 0) {
    return NextResponse.json({ ok: true, published: 0, message: "nada a publicar" })
  }

  const results: Array<Record<string, unknown>> = []

  // Posts dos AGENTES (created_by «agente:…») só saem com o botão «Auto-publicar posts dos agentes»
  // ligado. O dono pausa tudo desligando-o: o que estava aprovado volta a rascunho, nada sai.
  const { data: autoRow } = await supabase.from("site_settings").select("value").eq("key", CHAVE_AUTO_PUBLICAR).maybeSingle()
  const autoAgentes = lerAutoPublicar(autoRow?.value)
  let carrosselLigado: Record<"ricardo" | "mtm" | "circlehub", boolean> | undefined
  let reelsRicardo: EstadoReelsRicardo | undefined
  // Contas cuja app não tem permissão para reels de TESTE (24–27/11: os 17 reels do motor no
  // @morethanmoney.pt falharam todos com «Application does not have permission»). Nelas o reel sai
  // normal, para os seguidores, e não se guarda reserva. Aprende-se sozinho no primeiro erro.
  const { data: semTesteRow } = await supabase.from("site_settings").select("value").eq("key", CHAVE_SEM_TESTE).maybeSingle()
  const semTeste = new Set<string>(Array.isArray(semTesteRow?.value) ? semTesteRow.value.map(String) : [])

  for (const row of due) {
    // Íris e Ivy: a linha entra com «mentora:iris|ivy» porque o id Graph só existe depois de o
    // Instagram ficar ligado à Página. Resolve-se agora; sem ligação, adia 30 min sem gastar tentativas.
    const mentora = mentoraDoMarcador(row.ig_account_id)
    if (mentora) {
      const idReal = await idInstagramMentora(mentora).catch(() => null)
      if (!idReal) {
        await supabase
          .from("social_scheduled_posts")
          .update({
            scheduled_at: new Date(Date.now() + 30 * 60_000).toISOString(),
            error: `À espera de o @${MENTORAS[mentora].arroba} ficar ligado à Página ${MENTORAS[mentora].nome}.`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id)
        results.push({ id: row.id, status: "approved", reason: `${mentora} sem ligação` })
        continue
      }
      row.ig_account_id = idReal
      row.ig_username = MENTORAS[mentora].arroba
      await supabase.from("social_scheduled_posts").update({ ig_account_id: idReal, ig_username: row.ig_username }).eq("id", row.id)
    }
    // Circle Hub sem Instagram ligado à Página: sai só na Página do Facebook. Com a ligação feita,
    // passa a ser um post normal do @circlehub.online (e o espelho leva-o à Página).
    if (row.ig_account_id === FB_CIRCLEHUB) {
      const ch = await import("@/lib/circlehub/instagram")
      const idIg = await ch.idInstagramCircleHub().catch(() => null)
      if (idIg) {
        row.ig_account_id = idIg
        row.ig_username = ch.ARROBA_CIRCLEHUB
        await supabase.from("social_scheduled_posts").update({ ig_account_id: idIg, ig_username: row.ig_username }).eq("id", row.id)
      } else {
        const tentativas = (row.attempts ?? 0) + 1
        try {
          const token = await ch.tokenCircleHub()
          if (!token) throw new Error("sem token da Página Circle Hub")
          const fb = await publicarNumaPagina({ pagina: ch.PAGINA_CIRCLEHUB, nome: "Circle Hub" }, row, String(row.caption ?? "").replace(/free guide in the link in bio\.?/i, "free guide: https://circlhub.online/en/guia/").replace(/Comment SIGNALS and we send you the free trades of the day/i, "Free trades of the day: https://t.me/CircleHubSignals"), token)
          if (!fb.ok) throw new Error(fb.erro)
          await supabase
            .from("social_scheduled_posts")
            .update({ status: "published", published_media_id: fb.id, permalink: `https://www.facebook.com/${fb.id}`, attempts: tentativas, error: null, updated_at: new Date().toISOString() })
            .eq("id", row.id)
          results.push({ id: row.id, account: "facebook:circlehub", status: "published", facebook: fb.id })
        } catch (e: any) {
          const falhou = tentativas >= MAX_ATTEMPTS
          await supabase
            .from("social_scheduled_posts")
            .update({ status: falhou ? "failed" : "approved", attempts: tentativas, error: `Página Circle Hub: ${String(e?.message || e).slice(0, 400)}`, updated_at: new Date().toISOString() })
            .eq("id", row.id)
          results.push({ id: row.id, status: falhou ? "failed" : "retry", error: String(e?.message || e) })
        }
        continue
      }
    }
    if (String(row.created_by || "").startsWith("agente:") && !autoAgentes.ligado) {
      await supabase
        .from("social_scheduled_posts")
        .update({ status: "draft", error: "Pausado pelo dono (auto-publicar dos agentes desligado).", updated_at: new Date().toISOString() })
        .eq("id", row.id)
      results.push({ id: row.id, status: "draft", reason: "agentes pausados" })
      continue
    }
    // Carrossel diário (lib/carrossel-diario): o interruptor do perfil manda até ao último
    // momento. Desligado, o que estava na fila volta a rascunho e nada sai.
    const perfilCarrossel = String(row.created_by || "").match(/^carrossel-diario:(ricardo|mtm|circlehub)$/)?.[1] as "ricardo" | "mtm" | "circlehub" | undefined
    if (perfilCarrossel) {
      carrosselLigado ??= await lerInterruptor().catch(() => ({ ricardo: false, mtm: false, circlehub: false }))
      if (!carrosselLigado[perfilCarrossel]) {
        await supabase
          .from("social_scheduled_posts")
          .update({ status: "draft", error: "Carrossel diário desligado pelo dono.", updated_at: new Date().toISOString() })
          .eq("id", row.id)
        results.push({ id: row.id, status: "draft", reason: "carrossel diário desligado" })
        continue
      }
    }
    // Reels de marca pessoal (services/reels-ricardo): só com o interruptor ligado.
    if (row.created_by === CRIADOR_REELS_PESSOAL) {
      reelsRicardo ??= await lerInterruptorReels().catch(() => ({ ligado: false, teste: true, porDia: 1 }))
      if (!reelsRicardo.ligado) {
        await supabase
          .from("social_scheduled_posts")
          .update({ status: "draft", error: "Reels do @ricardogarciapt desligados pelo dono.", updated_at: new Date().toISOString() })
          .eq("id", row.id)
        results.push({ id: row.id, status: "draft", reason: "reels ricardo desligados" })
        continue
      }
    }
    // O Instagram pessoal do Ricardo não é destino de automação: se alguma coisa pôs uma linha
    // na fila para lá, morre aqui em vez de sair no perfil dele. A única excepção é o carrossel
    // diário que o próprio Ricardo pediu (ver autorizadoNaPessoal).
    if (isAutoPublishBlocked(row.ig_account_id) && !autorizadoNaPessoal(row)) {
      await supabase
        .from("social_scheduled_posts")
        .update({
          status: "cancelled",
          error: "Conta pessoal (@ricardogarciapt) não recebe publicações automáticas.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
      results.push({ id: row.id, status: "cancelled", reason: "conta pessoal" })
      continue
    }
    // Reels do funil (excepção de 03/12): só saem como reel de teste. Se a conta perdeu os reels de
    // teste, ficam em rascunho em vez de saírem para os seguidores.
    if (row.created_by === CRIADOR_REELS_FUNIL && semTeste.has(String(row.ig_account_id))) {
      await supabase
        .from("social_scheduled_posts")
        .update({ status: "draft", error: "Reels do funil só saem como reel de teste, e esta conta está sem teste.", updated_at: new Date().toISOString() })
        .eq("id", row.id)
      results.push({ id: row.id, status: "draft", reason: "funil sem reel de teste" })
      continue
    }

    // 10/12 (análise IG): o mesmo reel (vídeo ou gancho) não sai duas vezes na mesma conta em 24 h.
    // A reserva de um reel de teste (reserva_de) é a excepção intencional.
    if (row.media_type === "REELS" && !row.reserva_de) {
      const { data: recentes } = await supabase
        .from("social_scheduled_posts")
        .select("media_urls, caption")
        .eq("ig_account_id", row.ig_account_id)
        .in("status", ["published", "publishing"])
        .neq("id", row.id)
        .gte("updated_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
        .limit(60)
      if (recentes && eDuplicado(row, recentes)) {
        await supabase
          .from("social_scheduled_posts")
          .update({ status: "cancelled", error: "Duplicado: o mesmo reel (vídeo ou gancho) já saiu nesta conta nas últimas 24 h.", updated_at: new Date().toISOString() })
          .eq("id", row.id)
        results.push({ id: row.id, status: "cancelled", reason: "duplicado 24 h" })
        continue
      }
    }

    const attempts = (row.attempts ?? 0) + 1

    // Marca como em publicação (lock otimista).
    await supabase
      .from("social_scheduled_posts")
      .update({ status: "publishing", attempts, updated_at: new Date().toISOString() })
      .eq("id", row.id)

    const post: ScheduledPost = {
      id: row.id,
      ig_account_id: row.ig_account_id,
      ig_username: row.ig_username,
      media_type: row.media_type,
      media_urls: row.media_urls || [],
      // Última passagem antes de sair: trocas seguras de PT-BR para PT-PT na legenda (só em
      // texto em português; os flyers EN passam intactos). Não toca no que já está publicado.
      // Nov/2026 o Instagram aceita no máximo 5 hashtags: as que passarem disso saem da legenda.
      caption: maxHashtags(row.caption && parecePortugues(row.caption) ? corrigirPtPt(row.caption).texto : row.caption),
      creation_id: row.creation_id,
      child_creation_ids: row.child_creation_ids,
      // 21/11/2026, Ricardo: «Todos os meus reels devem ser postados como teste» → qualquer REEL do
      // @ricardogarciapt sai como «reel de teste» do Instagram (só a não seguidores). «E depois eu decido
      // se publico»: graduação MANUAL, a passagem aos seguidores é decisão dele na app.
      // 22/11 «rascunho duplicado»: os reels do motor (estudio-clone) saem como teste em QUALQUER conta e
      // guardam uma reserva; a reserva (reserva_de) é a cópia que sai normal, para os seguidores, se o teste viralizar.
      trial: row.media_type === "REELS" && !row.reserva_de && !semTeste.has(String(row.ig_account_id)) && (row.ig_account_id === IG_ID.ricardo
        || row.created_by === CRIADOR_REELS_CLONE
        || row.created_by === CRIADOR_REELS_FUNIL
        || (row.created_by === CRIADOR_REELS_PESSOAL && reelsRicardo?.teste)) ? "MANUAL" : null,
    }

    try {
      const res = await publishScheduledPost(post)
      await supabase
        .from("social_scheduled_posts")
        .update({
          status: "published",
          published_media_id: res.mediaId,
          permalink: res.permalink,
          creation_id: res.creationId,
          error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
      results.push({
        id: row.id,
        account: usernameForAccount(row.ig_account_id),
        status: "published",
        permalink: res.permalink,
      })
      // O mesmo post, já aprovado e publicado no Instagram, vai também para a Página do Facebook
      // ligada a essa conta (lib/facebook/espelho.ts). Falhar aqui só fica registado.
      if (!post.trial && !row.reserva_de) {
        const fb = await espelharNoFacebook(row, publicCaption(post.caption ?? ""), await tokenForAccount(row.ig_account_id)).catch((e) => ({ ok: false as const, erro: String(e?.message ?? e) }))
        if (fb) {
          results.push({ id: row.id, facebook: fb.ok ? fb.id : null, facebook_erro: fb.ok ? null : fb.erro })
          if (!fb.ok) console.error("[ig-publish] espelho no Facebook falhou:", fb.erro)
          await supabase
            .from("site_settings")
            .upsert({ key: "fb_espelho_ultimo", value: { em: new Date().toISOString(), post: row.id, ...fb } }, { onConflict: "key" })
            .then(({ error }) => { if (error) console.error("[ig-publish] estado do espelho não guardado:", error.message) })
        }
      }
      if (!semTeste.has(String(row.ig_account_id)) && levaReserva(row, post.trial ?? null)) await guardarReserva(supabase, row).catch((e) => console.error("[ig-publish] reserva:", e?.message))
      if (row.media_type === "REELS") await agendarReelEmStory(supabase, row)
      if (row.media_type === "REELS") {
        // Depois do Instagram estar marcado como publicado: falhar aqui não repete nem reverte o reel.
        const yt = await publicarReelNoYoutube(row as any, post.caption ?? "", inicioRonda)
        if (yt) {
          results.push({ id: row.id, youtube: yt.ok ? yt.url : null, youtube_erro: yt.erro ?? null })
          // Estado guardado para aparecer ao lado do reel em /admin/social (colunas: migração 284).
          await supabase
            .from("social_scheduled_posts")
            .update(yt.ok
              ? { youtube_short_id: yt.videoId, youtube_short_url: yt.url, youtube_erro: null }
              : { youtube_erro: yt.erro ?? "erro no YouTube" })
            .eq("id", row.id)
            .then(({ error }) => { if (error) console.error("[ig-publish] estado do Short não guardado:", error.message) })
        }
      }
    } catch (e: any) {
      if (e instanceof MediaNotReadyError) {
        // Container ainda a processar — guarda e retoma na próxima ronda.
        await supabase
          .from("social_scheduled_posts")
          .update({
            status: "processing",
            creation_id: e.creationId,
            child_creation_ids: e.childIds ?? row.child_creation_ids,
            error: "media em processamento",
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id)
        results.push({ id: row.id, status: "processing" })
        continue
      }
      if (post.trial && /does not have permission/i.test(String(e?.message))) {
        // Sem permissão para o teste: regista a conta e devolve o reel à fila para sair normal já na próxima ronda.
        semTeste.add(String(row.ig_account_id))
        await supabase.from("site_settings").upsert({ key: CHAVE_SEM_TESTE, value: [...semTeste] }, { onConflict: "key" })
        await supabase
          .from("social_scheduled_posts")
          .update({ status: "approved", attempts: attempts - 1, error: "sem permissão para reel de teste: sai normal", updated_at: new Date().toISOString() })
          .eq("id", row.id)
        results.push({ id: row.id, status: "retry", reason: "conta sem reels de teste" })
        continue
      }
      const failed = attempts >= MAX_ATTEMPTS
      await supabase
        .from("social_scheduled_posts")
        .update({
          status: failed ? "failed" : "approved", // reagenda p/ nova tentativa se ainda houver margem
          error: String(e?.message || e).slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
      console.error(`[ig-publish] post ${row.id} erro (tentativa ${attempts}):`, e?.message)
      results.push({ id: row.id, status: failed ? "failed" : "retry", error: String(e?.message) })
    }
  }

  const published = results.filter((r) => r.status === "published").length
  return NextResponse.json({ ok: true, published, processed: results.length, results })
}

/**
 * Cada reel publicado volta a sair em story 20 minutos depois, com o mesmo vídeo (pedido do
 * Ricardo a 28/10). Fica com o mesmo `created_by`, por isso o botão que pausa os agentes também
 * o pára. Se já houver uma story com esse vídeo na mesma conta, não se repete.
 */
async function agendarReelEmStory(supabase: ReturnType<typeof getSupabaseAdmin>, row: Record<string, any>) {
  const video = (row.media_urls || [])[0]
  if (!video) return
  const { count } = await supabase
    .from("social_scheduled_posts")
    .select("id", { count: "exact", head: true })
    .eq("ig_account_id", row.ig_account_id)
    .eq("media_type", "STORIES")
    .contains("media_urls", [video])
  if (count) return
  const agora = new Date()
  const { error } = await supabase.from("social_scheduled_posts").insert({
    channel: row.channel ?? "instagram",
    ig_account_id: row.ig_account_id,
    ig_username: row.ig_username,
    pillar: row.pillar ?? "reel-em-story",
    media_type: "STORIES",
    media_urls: [video],
    caption: row.caption,
    scheduled_at: new Date(agora.getTime() + 20 * 60_000).toISOString(),
    status: "approved",
    approved_by: row.approved_by ?? "reel publicado",
    approved_at: agora.toISOString(),
    created_by: row.created_by,
    agente_codigo: row.agente_codigo ?? null,
  })
  if (error) console.error("[ig-publish] reel→story:", error.message)
}

/** Deixa só as primeiras 5 hashtags (regra do Instagram desde nov/2026). */
function maxHashtags(t: string | null | undefined, max = 5): string | null | undefined {
  if (!t) return t
  let n = 0
  return t.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, (m) => (++n <= max ? m : '')).replace(/[ \t]+\n/g, '\n').trimEnd()
}
