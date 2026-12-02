/**
 * ESTUDO VIRTUAL — grava uma execução nas tabelas estudo_virtual_* (migração 291).
 * Só service role. Nunca escreve em contas, posições, extratos ou torneio.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import type { FaseDef, ResultadoPersona } from './motor'

const LOTE = 500

export async function gravarEstudo(opts: {
  fonteSinais: string
  sinaisN: number
  fases: FaseDef[]
  resultados: ResultadoPersona[]
}): Promise<string> {
  const db = getSupabaseAdmin()
  const { data: exec, error: eExec } = await db
    .from('estudo_virtual_execucoes')
    .insert({
      personas_n: opts.resultados.length,
      sinais_n: opts.sinaisN,
      fonte_sinais: opts.fonteSinais,
      regras: opts.fases.map((f) => ({ fase: f.fase, nome: f.nome, regras: f.regras })),
    })
    .select('id')
    .single()
  if (eExec || !exec) throw new Error(`execução: ${eExec?.message ?? 'sem id'}`)
  const execucaoId = exec.id as string

  const personas = opts.resultados.map((r) => ({
    execucao_id: execucaoId,
    persona_id: r.persona.id,
    capital: r.persona.capital,
    risco_pct: r.persona.risco_pct,
    adesao: r.persona.adesao,
    custo_r: r.persona.custo_r,
    chegou_funded: r.chegou_funded,
  }))
  for (let i = 0; i < personas.length; i += LOTE) {
    const { error } = await db.from('estudo_virtual_personas').insert(personas.slice(i, i + LOTE))
    if (error) throw new Error(`personas: ${error.message}`)
  }

  const fases = opts.resultados.flatMap((r) =>
    r.fases.map((f) => ({
      execucao_id: execucaoId,
      persona_id: r.persona.id,
      fase: f.fase,
      estado: f.estado,
      motivo: f.motivo ?? null,
      dias: f.dias,
      trades: f.trades,
      resultado_pct: f.resultado_pct,
      max_dd_pct: f.max_dd_pct,
      iniciada_em: f.iniciada_em,
      terminada_em: f.terminada_em,
    })),
  )
  for (let i = 0; i < fases.length; i += LOTE) {
    const { error } = await db.from('estudo_virtual_fases').insert(fases.slice(i, i + LOTE))
    if (error) throw new Error(`fases: ${error.message}`)
  }
  return execucaoId
}
