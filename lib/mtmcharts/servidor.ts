import type { SupabaseClient } from '@supabase/supabase-js'
import { TF_SEG_GRAFICO } from '@/lib/webtrader/timeframes'
import { estrategiaCharts } from './estrategias'

/** É admin activo? (o destino 'mtm' — webhook dos sinais reais — é só deles). */
export async function eAdmin(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await db.from('profiles').select('user_type').eq('id', userId).maybeSingle()
  return (data as { user_type?: string } | null)?.user_type === 'admin'
}

export const MAX_ALERTAS_POR_UTILIZADOR = 50

/** Valida e normaliza o corpo de criação/edição. Devolve o erro em PT-PT ou a linha. */
export function validarAlerta(b: Record<string, unknown>, admin: boolean): { erro: string } | { linha: Record<string, unknown> } {
  const simbolo = String(b.simbolo ?? '').trim().toUpperCase()
  if (!/^[A-Z0-9._#-]{1,24}$/.test(simbolo)) return { erro: 'Símbolo inválido.' }
  const tf = String(b.tf ?? 'M15').trim().toUpperCase()
  if (!(tf in TF_SEG_GRAFICO)) return { erro: 'Timeframe inválido.' }
  const tipo = b.tipo === 'preco' ? 'preco' : b.tipo === 'estrategia' ? 'estrategia' : null
  if (!tipo) return { erro: 'Tipo inválido.' }
  const linha: Record<string, unknown> = {
    simbolo, tf, tipo,
    nome: String(b.nome ?? '').trim().slice(0, 80) || (tipo === 'preco' ? `Preço ${simbolo}` : `${String(b.estrategia ?? '')} ${simbolo}`),
    uma_vez: Boolean(b.uma_vez),
    ativo: b.ativo === undefined ? true : Boolean(b.ativo),
    mensagem: typeof b.mensagem === 'string' && b.mensagem.trim() ? b.mensagem.slice(0, 4000) : null,
  }
  if (tipo === 'estrategia') {
    const est = estrategiaCharts(String(b.estrategia ?? ''))
    if (!est) return { erro: 'Estratégia desconhecida.' }
    linha.estrategia = est.chave
  } else {
    const preco = Number(b.preco)
    if (!Number.isFinite(preco) || preco <= 0) return { erro: 'Preço inválido.' }
    const condicao = String(b.condicao ?? 'cruza')
    if (!['cruza', 'cruza_acima', 'cruza_abaixo'].includes(condicao)) return { erro: 'Condição inválida.' }
    linha.preco = preco
    linha.condicao = condicao
  }
  const destino = b.destino === 'url' ? 'url' : b.destino === 'mtm' ? 'mtm' : 'app'
  if (destino === 'mtm') {
    if (!admin) return { erro: 'O webhook MTM é só para administradores.' }
    if (tipo !== 'estrategia' || !estrategiaCharts(String(linha.estrategia))?.webhook) return { erro: 'Esta estratégia ainda não tem webhook MTM.' }
  }
  if (destino === 'url') {
    const url = String(b.webhook_url ?? '').trim()
    let ok = false
    try { const u = new URL(url); ok = u.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname) } catch { ok = false }
    if (!ok) return { erro: 'O webhook tem de ser um URL https público.' }
    linha.webhook_url = url
  } else {
    linha.webhook_url = null
  }
  linha.destino = destino
  return { linha }
}
