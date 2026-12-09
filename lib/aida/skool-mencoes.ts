/**
 * AIDA na comunidade Skool: responde quando um membro escreve «@aida» num comentário
 * (pedido do Ricardo, 29/11: estar sempre a ouvir quando mencionada e responder).
 *
 * Corre dentro do cron mtm-alerts-evaluate (a cada 15 min, sem cron novo: vercel.json está no limite).
 * Só lê posts recentes e os seus comentários, responde com a mesma lógica do chat
 * (`gerarRespostaMencaoAidaTelegram`) e guarda os ids já vistos em site_settings para nunca responder duas vezes.
 * Se a sessão do Skool tiver caído (cookie expirado), devolve um erro e não faz nada.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import { chamarApi, idDoGrupo, lerComentarios, lerPagina, lerSessao } from "@/lib/skool/cliente"
import { mencionaAida, gerarRespostaMencaoAidaTelegram } from "@/lib/aida/mencao"

const CHAVE_VISTAS = "aida_skool_mencoes_vistas"
const MAX_VISTAS = 400
const MAX_POSTS = 15
const MAX_RESPOSTAS_POR_CORRIDA = 3

type NoPost = { post?: any; children?: NoPost[] }

function achatar(nos: NoPost[] | undefined, saida: any[] = []): any[] {
  for (const n of nos ?? []) {
    if (n?.post) saida.push(n.post)
    if (n?.children?.length) achatar(n.children, saida)
  }
  return saida
}

async function lerVistas(db: SupabaseClient): Promise<{ ids: Set<string>; primeiraVez: boolean }> {
  const { data } = await db.from("site_settings").select("value").eq("key", CHAVE_VISTAS).maybeSingle()
  const v = (data?.value as { ids?: string[] } | null)?.ids
  return { ids: new Set(Array.isArray(v) ? v : []), primeiraVez: !data }
}

async function guardarVistas(db: SupabaseClient, ids: Set<string>) {
  const lista = [...ids].slice(-MAX_VISTAS)
  await db.from("site_settings").upsert({ key: CHAVE_VISTAS, value: { ids: lista } }, { onConflict: "key" })
}

export async function correrMencoesSkoolAida(db: SupabaseClient): Promise<{ estado: string; respostas?: number; erros?: string[] }> {
  const erros: string[] = []
  let respostas = 0
  try {
    const sessao = await lerSessao()
    const grupo = sessao.grupo
    const { ids: vistas, primeiraVez } = await lerVistas(db)
    const { pageProps: lista } = await lerPagina(`${grupo}?s=newest-cm`)
    const posts = ((lista.postTrees ?? []) as any[]).map((t) => t.post).filter((p) => p && Number(p?.metadata?.comments ?? 0) > 0).slice(0, MAX_POSTS)

    for (const post of posts) {
      if (respostas >= MAX_RESPOSTAS_POR_CORRIDA) break
      try {
        const { pageProps: pp } = await lerPagina(`${grupo}/${encodeURIComponent(String(post.name))}`)
        const arvore = pp.postTree ?? pp.postModal ?? null
        if (!arvore?.post) continue
        // A página já não traz os comentários (12/2026): lê-os da API.
        const filhos = arvore.children?.length ? arvore.children : await lerComentarios(String(arvore.post.id))
        const comentarios = achatar(filhos)
        for (const c of comentarios) {
          if (respostas >= MAX_RESPOSTAS_POR_CORRIDA) break
          const id = String(c?.id ?? "")
          const texto = String(c?.metadata?.content ?? "")
          if (!id || vistas.has(id) || !mencionaAida(texto)) continue
          vistas.add(id)
          // Primeira corrida: só marca o que já existe, sem responder a menções antigas.
          if (primeiraVez) continue
          const nome = String(c?.user?.firstName ?? "").trim() || "membro"
          const resposta = await gerarRespostaMencaoAidaTelegram(nome, texto)
          if (!resposta.trim()) continue
          await chamarApi("POST", "posts?follow=true", {
            post_type: "comment",
            group_id: await idDoGrupo(),
            root_id: String(arvore.post.id),
            parent_id: id,
            metadata: { content: resposta, attachments: "", action: 0, video_ids: "" },
          })
          respostas++
        }
      } catch (e) {
        erros.push(`${post.name}: ${(e as Error)?.message ?? e}`)
      }
    }
    await guardarVistas(db, vistas)
    return { estado: "ok", respostas, ...(erros.length ? { erros } : {}) }
  } catch (e) {
    return { estado: "erro", respostas, erros: [...erros, (e as Error)?.message ?? String(e)] }
  }
}
