/**
 * Stories do Circle Hub com as trades grátis que fecharam em lucro.
 *
 * 17/12/2026, Ricardo: cada trade grátis positiva do canal Circle Hub · Free Signals sai também em
 * story no @circlehub.online e na Página do Facebook, para trazer seguidores de fora da lista dele.
 *
 * Fonte: `circlehub_trades_gratis` (o bot do VPS insere a linha quando publica o fecho no canal; a
 * imagem 1080×1920 é a rota pública /api/circlehub/resultado?msg=…&f=story). Aqui só se agenda:
 * linha com resultado > 0, story_url e story_agendada_em vazio → uma STORIES aprovada na fila, com o
 * marcador fb:circlehub. Enquanto o Instagram não estiver ligado à Página sai só na Página; com a
 * ligação feita, o ig-publish troca o marcador pelo id do @circlehub.online e o espelho leva-a à
 * Página também (ver CRIADOR_STORIES_CIRCLEHUB em lib/facebook/espelho.ts).
 *
 * Corre no início de cada ronda do ig-publish (5 em 5 min), porque o vercel.json está no limite de
 * 100 crons. Sem a tabela (migração por aplicar) não faz nada.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { FB_CIRCLEHUB } from '@/lib/carrossel-diario/motor'

export const CRIADOR_STORIES_CIRCLEHUB = 'circlehub-stories'
/** Máximo por ronda (5 min): uma story por trade, sem rajadas. */
const MAX_POR_RONDA = 3
/** Trades mais antigas do que isto já não interessam em story. */
const JANELA_HORAS = 24

interface Linha {
  msg_id: string
  resultado: number | string | null
  story_url: string | null
  fechada_em: string | null
}

export async function agendarStoriesCircleHub(): Promise<{ agendadas: number; motivo?: string }> {
  if (process.env.CIRCLEHUB_STORIES === 'false') return { agendadas: 0, motivo: 'desligado' }
  const db = getSupabaseAdmin()
  const desde = new Date(Date.now() - JANELA_HORAS * 3_600_000).toISOString()
  const { data, error } = await db
    .from('circlehub_trades_gratis')
    .select('msg_id, resultado, story_url, fechada_em')
    .gt('resultado', 0)
    .is('story_agendada_em', null)
    .not('story_url', 'is', null)
    .gte('fechada_em', desde)
    .order('fechada_em', { ascending: true })
    .limit(MAX_POR_RONDA)
  if (error) return { agendadas: 0, motivo: error.message }

  let agendadas = 0
  for (const l of (data ?? []) as Linha[]) {
    if (!l.story_url) continue
    // Marca primeiro (só se ainda estiver vazio): duas rondas ao mesmo tempo não duplicam.
    const agora = new Date().toISOString()
    const { data: marcada } = await db
      .from('circlehub_trades_gratis')
      .update({ story_agendada_em: agora })
      .eq('msg_id', l.msg_id)
      .is('story_agendada_em', null)
      .select('msg_id')
    if (!marcada?.length) continue
    const { error: e } = await db.from('social_scheduled_posts').insert({
      channel: 'instagram',
      ig_account_id: FB_CIRCLEHUB,
      ig_username: 'circlehub.online',
      pillar: `circlehub:trade-gratis:${l.msg_id}`,
      media_type: 'STORIES',
      media_urls: [l.story_url],
      caption: null,
      scheduled_at: agora,
      status: 'approved',
      approved_by: 'circlehub: trade grátis fechada em lucro',
      approved_at: agora,
      created_by: CRIADOR_STORIES_CIRCLEHUB,
    })
    if (e) {
      // Devolve a linha para a ronda seguinte tentar outra vez.
      await db.from('circlehub_trades_gratis').update({ story_agendada_em: null }).eq('msg_id', l.msg_id)
      continue
    }
    agendadas++
  }
  return { agendadas }
}
