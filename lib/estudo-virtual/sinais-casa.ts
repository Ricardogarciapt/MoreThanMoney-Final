/**
 * ESTUDO VIRTUAL — histórico REAL de sinais da conta da casa «Todos os sinais» (id 52070492…).
 * LEITURA APENAS. Lê funded_positions (sem anuladas por erro) e devolve SinalHistorico[] para o motor.
 * O motor (motor.ts) nunca importa este ficheiro: quem o usa é o correr.ts.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import type { SinalHistorico } from './motor'

export const PREFIXO_CONTA_SINAIS = '52070492'

export async function carregarSinaisCasa(): Promise<{ contaId: string; sinais: SinalHistorico[] }> {
  const db = getSupabaseAdmin()
  const { data: contas, error: eConta } = await db
    .from('mtm_trading_accounts').select('id').like('id', `${PREFIXO_CONTA_SINAIS}%`).limit(2)
  if (eConta) throw new Error(`conta: ${eConta.message}`)
  if (!contas || contas.length !== 1) throw new Error('A conta de sinais não é única com esse prefixo.')
  const contaId = contas[0].id as string

  const { data, error } = await db
    .from('funded_positions')
    .select('id, symbol, direcao, pnl, risco_inicial, fechada_em, aberta_em, estado, fora_estatisticas')
    .eq('account_id', contaId)
    .neq('estado', 'aberta')
    .or('fora_estatisticas.is.null,fora_estatisticas.neq.anulada_erro')
    .gt('risco_inicial', 0)
    .order('fechada_em', { ascending: true })
  if (error) throw new Error(`posições: ${error.message}`)

  // r = resultado bruto em múltiplos do risco inicial. O custo por persona entra no motor.
  const sinais: SinalHistorico[] = (data ?? []).map((p) => ({
    id: String(p.id),
    ts: new Date((p.fechada_em ?? p.aberta_em) as string).toISOString(),
    simbolo: String(p.symbol),
    lado: String(p.direcao).toLowerCase().startsWith('s') ? 'sell' : 'buy',
    r: Number(p.pnl) / Number(p.risco_inicial),
  }))
  return { contaId, sinais }
}

/**
 * Estratégias do estudo (decisão do Ricardo, 02/12/2026): só DEFY, Trendshot e MTM Auto Premium
 * (Premium II fica disponível à parte). Uma conta-fonte por estratégia para não contar cópias repetidas.
 */
export const CONTAS_ESTRATEGIA = {
  defy: { conta: 'fb601d58-a07e-4d0d-9d4c-9506d3e815e6', comentario: 'MTM Auto DEFY' },
  trendshot: { conta: '6bdb9247-5afd-49fe-a994-7979fa283ea4', comentario: 'MTM Auto Trendshot' },
  premium: { conta: '1c6a3789-6981-465e-8d28-375a4079a352', comentario: 'MTM Auto Premium' },
  premium2: { conta: '2487160e-8490-4b35-b7ec-47e5eade9fad', comentario: 'MTM Auto Premium II' },
} as const
export type EstrategiaEstudo = keyof typeof CONTAS_ESTRATEGIA
export const ESTRATEGIAS_ESTUDO: EstrategiaEstudo[] = ['defy', 'trendshot', 'premium']

/** Sinais fechados das estratégias pedidas (só leitura). `desde` = só sinais abertos depois dessa hora. */
export async function carregarSinaisEstrategias(
  estrategias: EstrategiaEstudo[] = ESTRATEGIAS_ESTUDO,
  desde?: string,
): Promise<SinalHistorico[]> {
  const db = getSupabaseAdmin()
  const todos: SinalHistorico[] = []
  for (const e of estrategias) {
    const { conta, comentario } = CONTAS_ESTRATEGIA[e]
    let q = db
      .from('funded_positions')
      .select('id, symbol, direcao, pnl, risco_inicial, aberta_em, comentario')
      .eq('account_id', conta)
      .neq('estado', 'aberta')
      .or('fora_estatisticas.is.null,fora_estatisticas.neq.anulada_erro')
      .gt('risco_inicial', 0)
      .ilike('comentario', `${comentario}%`)
    if (desde) q = q.gt('aberta_em', desde)
    const { data, error } = await q.order('aberta_em', { ascending: true }).limit(5000)
    if (error) throw new Error(`posições ${e}: ${error.message}`)
    for (const p of data ?? []) {
      // «MTM Auto Premium» também apanha «MTM Auto Premium II»: separa-os.
      if (e === 'premium' && String(p.comentario ?? '').startsWith('MTM Auto Premium II')) continue
      todos.push({
        id: `${e}:${p.id}`,
        ts: new Date(p.aberta_em as string).toISOString(),
        simbolo: String(p.symbol),
        lado: String(p.direcao).toLowerCase().startsWith('s') ? 'sell' : 'buy',
        r: Number(p.pnl) / Number(p.risco_inicial),
      })
    }
  }
  return todos.sort((a, b) => a.ts.localeCompare(b.ts))
}
