/**
 * ESTUDO VIRTUAL EM FRENTE (forward test). Uma coorte fixa de personas começa a 02/12/2026 12:00 UTC
 * e só consome sinais ao vivo de DEFY, Trendshot e Premium abertos DEPOIS dessa hora.
 * O motor é determinístico, por isso recalcular todos os dias a partir do início equivale a correr
 * ao vivo, sem guardar estado. Cada corrida substitui a anterior (só fica a mais recente).
 * Simulação interna: nada se publica e as personas nunca aparecem como pessoas.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { gerarPersonas, correrEstudo } from './motor'
import { FASES_ESTUDO } from './correr-fases'
import { carregarSinaisEstrategias, ESTRATEGIAS_ESTUDO } from './sinais-casa'
import { gravarEstudo } from './persistir'
import { publicarNovasPassagens } from './publicar'

export const INICIO_FORWARD = '2026-12-02T12:00:00.000Z'
export const PREFIXO_FORWARD = 'forward'

export async function correrForward(): Promise<{ execucaoId: string; sinais: number; funded: number; publicados: number }> {
  // Fases já passadas na corrida anterior: só as novas passagens vão para o grupo.
  const db = getSupabaseAdmin()
  const { data: ant } = await db.from('estudo_virtual_execucoes').select('id').like('fonte_sinais', `${PREFIXO_FORWARD}%`)
    .order('criado_em', { ascending: false }).limit(1).maybeSingle()
  const jaPassadas = new Set<string>()
  if (ant) {
    const { data: fs } = await db.from('estudo_virtual_fases').select('persona_id, fase').eq('execucao_id', ant.id).eq('estado', 'passou')
    for (const f of fs ?? []) jaPassadas.add(`${f.persona_id}|${f.fase}`)
  }
  const sinais = await carregarSinaisEstrategias(ESTRATEGIAS_ESTUDO, INICIO_FORWARD)
  const resultados = correrEstudo(gerarPersonas(150, 'estudo-virtual-forward-v1'), sinais, FASES_ESTUDO)
  const execucaoId = await gravarEstudo({
    fonteSinais: `${PREFIXO_FORWARD} DEFY+Trendshot+Premium desde ${INICIO_FORWARD.slice(0, 10)}`,
    sinaisN: sinais.length,
    fases: FASES_ESTUDO,
    resultados,
  })
  await db
    .from('estudo_virtual_execucoes')
    .delete()
    .like('fonte_sinais', `${PREFIXO_FORWARD}%`)
    .neq('id', execucaoId)
  // Sem corrida anterior não se publica nada (evita despejar tudo de uma vez na 1.ª corrida).
  const pub = ant ? await publicarNovasPassagens(resultados, jaPassadas) : { publicados: 0 }
  return { execucaoId, sinais: sinais.length, funded: resultados.filter((r) => r.chegou_funded).length, publicados: pub.publicados }
}

export const FONTE_HISTORICO = 'histórico DEFY+Trendshot+Premium'

/** Histórico completo das três estratégias, recalculado todas as madrugadas (só fica o mais recente). */
export async function correrHistorico(): Promise<{ execucaoId: string; sinais: number; funded: number }> {
  const sinais = await carregarSinaisEstrategias(ESTRATEGIAS_ESTUDO)
  const resultados = correrEstudo(gerarPersonas(150), sinais, FASES_ESTUDO, { arranqueEscalonado: true })
  const execucaoId = await gravarEstudo({ fonteSinais: FONTE_HISTORICO, sinaisN: sinais.length, fases: FASES_ESTUDO, resultados })
  await getSupabaseAdmin().from('estudo_virtual_execucoes').delete().eq('fonte_sinais', FONTE_HISTORICO).neq('id', execucaoId)
  return { execucaoId, sinais: sinais.length, funded: resultados.filter((r) => r.chegou_funded).length }
}
