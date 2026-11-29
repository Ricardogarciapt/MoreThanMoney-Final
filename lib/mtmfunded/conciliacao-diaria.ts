import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

/**
 * Contas simuladas (MTM Funded e reais) cujo saldo não bate certo com o extrato: saldo inicial +
 * fechos + ajustes + comissões + levantamentos, comparado com `sim_saldo`. Só lê; quem chama
 * decide se avisa. Uma conta que falha a leitura não bloqueia as outras.
 */
export async function contasPorConciliar(): Promise<Array<{ id: string; tipo: string; etiqueta: string | null; saldoAtual: number; diferenca: number }>> {
  const db = getSupabaseAdmin()
  const { data: contas, error } = await db
    .from('mtm_trading_accounts')
    .select('id, tipo, etiqueta')
    .eq('motor', 'sim')
    .eq('estado', 'ativa')
    .in('tipo', ['financiada', 'real'])
  if (error) throw new Error(`conciliação: ${error.message}`)

  const ini = '2000-01-01T00:00:00Z'
  const fim = new Date(Date.now() + 86_400_000).toISOString()
  const fora: Array<{ id: string; tipo: string; etiqueta: string | null; saldoAtual: number; diferenca: number }> = []
  for (const c of contas ?? []) {
    const { data, error: eRpc } = await db.rpc('mtm_funded_extrato', { p_account: c.id, p_ini: ini, p_fim: fim })
    if (eRpc || !data) continue
    const e = data as { conciliado?: boolean; diferenca_conciliacao?: number; saldo_atual?: number }
    if (e.conciliado === false) {
      fora.push({ id: c.id, tipo: c.tipo, etiqueta: c.etiqueta ?? null, saldoAtual: Number(e.saldo_atual ?? 0), diferenca: Number(e.diferenca_conciliacao ?? 0) })
    }
  }
  return fora
}
