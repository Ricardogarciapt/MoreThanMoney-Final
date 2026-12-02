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
