/**
 * Funil por palavra-chave nos comentários das PÁGINAS do Facebook (MTM e Ricardo Garcia).
 *
 * 02/12/2026, Ricardo: as Páginas passam a ter respostas automáticas e captura de leads, como o
 * Instagram. As palavras e as respostas são as MESMAS do funil do Instagram (detectIntent: regras
 * editáveis em /admin/social e as do código), para não haver duas listas a divergir.
 *
 * Quem comenta uma palavra-chave recebe uma resposta privada no Messenger (a Meta deixa uma por
 * comentário, dentro de 7 dias). Se a Meta recusar, responde-se em público no comentário, como no
 * Instagram. Cada comentário fica em ig_leads (ig_username = 'facebook:<Página>'), e o id único
 * do comentário impede responder duas vezes. As conversas que seguem no Messenger já são do motor
 * de DMs (webhook meta-leadgen → lib/social/dm-motor).
 *
 * Interruptor: FB_FUNIL='false' na Vercel.
 */
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { prepararMensagem } from "@/lib/agentes/mensagem-saida"
import { detectIntent } from "@/lib/instagram/funnel"
import { podeConversarSozinha, tokenForAccount } from "@/lib/instagram/publish"
import { PAGINA_DA_CONTA, tokenDaPagina } from "./espelho"

const GRAPH = "https://graph.facebook.com/v21.0"
const JANELA_MS = 7 * 86_400_000
const MAX_POR_PAGINA = 20

export type ResultadoPagina = { pagina: string; leads: number; privadas: number; publicas: number; repetidos: number; erros: string[] }

async function g(caminho: string, token: string, metodo: "GET" | "POST" = "GET", params: Record<string, string> = {}) {
  const qs = new URLSearchParams({ ...params, access_token: token })
  const r = await fetch(`${GRAPH}/${caminho}${metodo === "GET" ? `${caminho.includes("?") ? "&" : "?"}${qs}` : ""}`, {
    method: metodo,
    headers: metodo === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : undefined,
    body: metodo === "POST" ? qs.toString() : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  })
  const json = await r.json().catch(() => ({}))
  return { ok: r.ok && !json?.error, status: r.status, json }
}

type Comentario = { id: string; message?: string; created_time?: string; from?: { id?: string; name?: string } }

async function funilDaPagina(igId: string, pagina: string, nome: string): Promise<ResultadoPagina> {
  const res: ResultadoPagina = { pagina: nome, leads: 0, privadas: 0, publicas: 0, repetidos: 0, erros: [] }
  const tokenIg = await tokenForAccount(igId)
  if (!tokenIg) { res.erros.push("sem token"); return res }
  const token = await tokenDaPagina(pagina, tokenIg)
  const db = getSupabaseAdmin()

  const posts = await g(`${pagina}/posts?fields=id,comments.limit(50){id,message,created_time,from}&limit=15`, token)
  if (!posts.ok) { res.erros.push(`posts: ${posts.json?.error?.message ?? posts.status}`); return res }

  for (const post of (posts.json?.data ?? []) as Array<{ id: string; comments?: { data?: Comentario[] } }>) {
    for (const c of post.comments?.data ?? []) {
      if (res.leads >= MAX_POR_PAGINA) return res
      if (!c.id || c.from?.id === pagina) continue
      if (c.created_time && Date.now() - new Date(c.created_time).getTime() > JANELA_MS) continue
      const intent = await detectIntent(c.message ?? "")
      if (!intent) continue

      const { data: ja } = await db.from("ig_leads").select("comment_id").eq("comment_id", c.id).maybeSingle()
      if (ja) { res.repetidos++; continue }
      res.leads++

      const primeiro = c.from?.name ? ` ${c.from.name.split(" ")[0]}` : ""
      const funil = `facebook:funil:${intent.key}`
      const dm = prepararMensagem({ canal: "instagram", texto: intent.dm(primeiro), funil, codigoExplicito: null, herancaFalhou: true }).texto
      const pub = prepararMensagem({ canal: "instagram", texto: intent.pub(primeiro), funil, codigoExplicito: null, herancaFalhou: true }).texto

      let dm_status = "sent"
      let dm_error: string | null = null
      const privada = await g(`${c.id}/private_replies`, token, "POST", { message: dm.slice(0, 990) })
      if (privada.ok) res.privadas++
      else {
        dm_error = String(privada.json?.error?.message ?? privada.status).slice(0, 200)
        // A Página pessoal do Ricardo segue a mesma regra do Instagram pessoal dele.
        if (!podeConversarSozinha(igId)) { dm_status = "window_expired" } else {
        const publica = await g(`${c.id}/comments`, token, "POST", { message: pub })
        if (publica.ok) { dm_status = "public_fallback"; res.publicas++ }
        else { dm_status = "error"; res.erros.push(`${c.id}: ${dm_error} · pub ${publica.json?.error?.message ?? publica.status}`) }
        }
      }

      await db.from("ig_leads").upsert({
        comment_id: c.id,
        media_id: post.id,
        ig_account_id: igId,
        ig_username: `facebook:${nome}`,
        commenter: c.from?.name ?? null,
        keyword: intent.kw.find((k) => (c.message || "").toUpperCase().includes(k)) ?? intent.key,
        intent: intent.key,
        comment_text: (c.message || "").slice(0, 500),
        dm_status,
        dm_text: dm,
        dm_error,
      }, { onConflict: "comment_id" })
    }
  }
  return res
}

export async function runFbFunil(): Promise<ResultadoPagina[]> {
  if (process.env.FB_FUNIL?.trim() === "false") return []
  const out: ResultadoPagina[] = []
  for (const [igId, { pagina, nome }] of Object.entries(PAGINA_DA_CONTA)) {
    try { out.push(await funilDaPagina(igId, pagina, nome)) }
    catch (e) { out.push({ pagina: nome, leads: 0, privadas: 0, publicas: 0, repetidos: 0, erros: [String(e).slice(0, 200)] }) }
  }
  return out
}
