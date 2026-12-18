import type { SupabaseClient } from '@supabase/supabase-js'
import { PREFIXO_CASA, chaveCasa, eAlertaCasa, nomeCasa, webhookDaCasa } from './alerta-casa'
import { codificarRegra, descreverRegra, eRegraIndicador, lerRegra } from './alerta-indicador'
import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { areasPermitidas, normalizarAreas } from '@/lib/backoffice-acessos-site'
import type { UserProfile } from '@/lib/role-redirect'
import { TF_SEG_GRAFICO } from '@/lib/webtrader/timeframes'
import { estrategiaCharts } from './estrategias'
import { PREFIXO_WEBHOOK_MTM, webhookMtmValido } from './webhooks-mtm'
import { CONDICOES_COM_DOIS, ROTULO_CONDICAO, type CondicaoPreco } from './condicoes'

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
  if (!(tf in TF_SEG_GRAFICO)) return { erro: 'Intervalo inválido.' }
  const tipo = b.tipo === 'preco' ? 'preco' : b.tipo === 'estrategia' ? 'estrategia' : null
  if (!tipo) return { erro: 'Tipo inválido.' }
  const linha: Record<string, unknown> = {
    simbolo, tf, tipo,
    nome: String(b.nome ?? '').trim().slice(0, 80) || (tipo === 'preco' ? `Preço ${simbolo}` : `${String(b.estrategia ?? '')} ${simbolo}`),
    uma_vez: Boolean(b.uma_vez),
    ativo: b.ativo === undefined ? true : Boolean(b.ativo),
    mensagem: typeof b.mensagem === 'string' && b.mensagem.trim() ? b.mensagem.slice(0, 4000) : null,
  }
  if (tipo === 'estrategia' && eRegraIndicador(String(b.estrategia ?? ''))) {
    const r = lerRegra(String(b.estrategia))
    if (!r) return { erro: 'Condição de indicador inválida.' }
    linha.estrategia = codificarRegra(r)
    if (!String(b.nome ?? '').trim()) linha.nome = `${descreverRegra(r)} · ${simbolo}`.slice(0, 80)
  } else if (tipo === 'estrategia' && eAlertaCasa(String(b.estrategia ?? ''))) {
    const k = chaveCasa(String(b.estrategia))
    if (!k) return { erro: 'Estudo MTM desconhecido.' }
    linha.estrategia = `${PREFIXO_CASA}${k}`
    if (!String(b.nome ?? '').trim()) linha.nome = `${nomeCasa(k)} · qualquer alert() · ${simbolo}`.slice(0, 80)
  } else if (tipo === 'estrategia') {
    const est = estrategiaCharts(String(b.estrategia ?? ''))
    if (!est) return { erro: 'Estratégia desconhecida.' }
    linha.estrategia = est.chave
  } else {
    const preco = Number(b.preco)
    if (!Number.isFinite(preco) || preco <= 0) return { erro: 'Preço inválido.' }
    const condicao = String(b.condicao ?? 'cruza') as CondicaoPreco
    if (!(condicao in ROTULO_CONDICAO)) return { erro: 'Condição inválida.' }
    linha.preco = preco
    linha.condicao = condicao
    if (CONDICOES_COM_DOIS.has(condicao)) {
      const p2 = Number(b.preco2)
      if (!Number.isFinite(p2) || p2 <= 0) return { erro: condicao.endsWith('_pct') ? 'Número de velas inválido.' : 'Falta o segundo preço do canal.' }
      linha.preco2 = condicao.endsWith('_pct') ? Math.max(1, Math.min(500, Math.round(p2))) : p2
    }
  }
  if (b.expira_em) {
    const t = Date.parse(String(b.expira_em))
    if (!Number.isFinite(t) || t < Date.now()) return { erro: 'A data de expiração tem de ser no futuro.' }
    linha.expira_em = new Date(t).toISOString()
  }
  const destino = b.destino === 'url' ? 'url' : b.destino === 'mtm' ? 'mtm' : 'app'
  if (destino === 'mtm') {
    if (!admin) return { erro: 'O webhook MTM é só para administradores.' }
    // O admin pode escolher para que estratégia do pipeline vai o sinal (qualquer tipo de alerta);
    // sem escolha, vale a de omissão da estratégia.
    const escolhido = b.webhook_estrategia ? webhookMtmValido(b.webhook_estrategia) : null
    if (b.webhook_estrategia && !escolhido) return { erro: 'Estratégia do webhook MTM desconhecida.' }
    const casa = chaveCasa(String(linha.estrategia ?? ''))
    const omissao = tipo !== 'estrategia' ? null : casa ? webhookDaCasa(casa) : eRegraIndicador(String(linha.estrategia)) ? null : estrategiaCharts(String(linha.estrategia))?.webhook ?? null
    if (!escolhido && !omissao) return { erro: 'Escolhe a estratégia do webhook MTM.' }
  }
  if (destino === 'url') {
    const url = String(b.webhook_url ?? '').trim()
    let ok = false
    try { const u = new URL(url); ok = u.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname) } catch { ok = false }
    if (!ok) return { erro: 'O webhook tem de ser um URL https público.' }
    linha.webhook_url = url
  } else if (destino === 'mtm' && b.webhook_estrategia) {
    linha.webhook_url = `${PREFIXO_WEBHOOK_MTM}${webhookMtmValido(b.webhook_estrategia)}`
  } else {
    linha.webhook_url = null
  }
  linha.destino = destino
  return { linha }
}

/**
 * A MESMA porta do site (middleware + lib/member-access): sessão válida, membro registado e activo
 * (isRegisteredMember) e, se o Ricardo restringiu a pessoa por áreas, ter a área «scanner». Os admins
 * passam sempre. Devolve o user id ou a resposta de recusa já pronta.
 */
export async function membroDoPedido(request: Request): Promise<string | NextResponse> {
  const uid = await userIdDoPedido(request)
  if (!uid) return NextResponse.json({ error: 'Entra na tua conta.' }, { status: 401 })
  const db = getSupabaseAdmin()
  const [p, a] = await Promise.all([
    db.from('profiles')
      .select('id, email, user_type, member_category, is_active, inactive_reason, subscription_plan, subscription_platform, subscription_status, stripe_subscription_id, subscription_expires_at, trial_expires_at, trial_expired, profile_data')
      .eq('id', uid).maybeSingle(),
    db.from('backoffice_acessos_site').select('areas').eq('user_id', uid).maybeSingle(),
  ])
  const perfil = p.data as (UserProfile & { user_type?: string; is_active?: boolean }) | null
  if (perfil?.user_type === 'admin' && perfil.is_active !== false) return uid
  if (!areasPermitidas(perfil, normalizarAreas((a.data as { areas?: unknown } | null)?.areas)).has('scanner')) {
    return NextResponse.json({ error: 'O MTM Charts é para membros ativos.' }, { status: 403 })
  }
  return uid
}
