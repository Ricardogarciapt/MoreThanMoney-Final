/**
 * CONTAS MT5 DOS CLIENTES NO WEBTRADER DO SUPER ADMIN (pedido do Ricardo, 10/12/2026).
 *
 * O super admin (e só ele) vê no seletor, no separador «Clientes», as contas MT4/MT5 que os
 * clientes ligaram (ligador do site, app MTM Auto, WebTrader), cada uma com o nome do cliente, e
 * pode operá-las à mão. Três regras que não se dobram:
 *
 *  · A permissão decide-se NO SERVIDOR em cada pedido (`ehSuperAdminPorId`): admin em `profiles`
 *    E email em SUPER_ADMIN_EMAILS. Esconder o separador no ecrã é só cosmética.
 *  · `webtrader_clientes_regras` (299) tira um cliente da lista ('fora') ou deixa-o só para ver
 *    ('leitura'). As contas que não se tocam (Fábio, Lilly, Maria Klink, Sandra, Rúben) estão lá.
 *  · Cada acção que muda alguma coisa numa conta de cliente fica em `webtrader_ordens_admin`
 *    (quem, quando, conta, acção, pedido e resultado) — `registarAcaoCliente`.
 *
 * Ref de uma conta de cliente: `mt5:cliente-<site|auto|wt>:<id da linha>` (lib/webtrader/corretoras/regras.ts).
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { eSuperAdmin } from '@/lib/super-admin-regras'
import { ErroCorretora } from './corretoras/tipos'

export type BaseCliente = 'site' | 'auto' | 'wt'

export interface ContaClienteWT {
  ref: string
  plataforma: 'mt5'
  versao: 'mt4' | 'mt5'
  rotulo: string | null
  login: string | null
  servidor: string | null
  demo: boolean
  real: true
  bloqueada: null
  origem: 'cliente'
  /** No seletor do admin a «etiqueta» de uma conta de cliente é o NOME DO CLIENTE — é o que tem de se ver. */
  etiquetaDoDono: string | null
  cliente: { nome: string; leitura: boolean }
  saldo?: number | null
  equity?: number | null
}

export interface ContaClienteResolvida {
  base: BaseCliente
  id: string
  metaapiId: string
  donoId: string
  login: string | null
  servidor: string | null
  nome: string
  leitura: boolean
}

const txt = (v: unknown) => (v == null || v === '' ? null : String(v))
const mt = (p: unknown) => ['mt5', 'mt4', ''].includes(String(p ?? '').toLowerCase())
const demoPeloNome = (s: unknown) => /\b(demo|trial|practice|paper|contest)\b/i.test(String(s ?? ''))

// ── quem é super admin ───────────────────────────────────────────────────────────────────────

const cacheSuper = new Map<string, { ok: boolean; em: number }>()

/** Admin activo em `profiles` E email na lista de super admin. 60 s em memória por utilizador. */
export async function ehSuperAdminPorId(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false
  const c = cacheSuper.get(userId)
  if (c && Date.now() - c.em < 60_000) return c.ok
  let ok = false
  try {
    const db = getSupabaseAdmin()
    const [{ data: perfil }, { data: u }] = await Promise.all([
      db.from('profiles').select('user_type').eq('id', userId).maybeSingle(),
      db.auth.admin.getUserById(userId),
    ])
    ok = perfil?.user_type === 'admin' && eSuperAdmin(u?.user?.email ?? null)
  } catch {
    ok = false
  }
  if (cacheSuper.size > 500) cacheSuper.clear()
  cacheSuper.set(userId, { ok, em: Date.now() })
  return ok
}

// ── leitura das contas dos clientes ──────────────────────────────────────────────────────────

interface Linha { base: BaseCliente; id: string; userId: string; metaapiId: string; login: string | null; servidor: string | null; versao: 'mt4' | 'mt5'; demo: boolean; rotulo: string | null }

/** Uma linha MT ligada das três tabelas, normalizada — pura. */
export function linhaCliente(base: BaseCliente, c: Record<string, unknown>): Linha | null {
  const metaapiId = txt(c.metaapi_account_id)
  const userId = txt(c.user_id)
  if (!metaapiId || !userId) return null
  if (base === 'site') {
    if (c.mt5_status == null || String(c.mt5_status) === 'disconnected' || !mt(c.mt5_platform)) return null
    return { base, id: String(c.id), userId, metaapiId, login: txt(c.mt5_login), servidor: txt(c.mt5_server), versao: String(c.mt5_platform).toLowerCase() === 'mt4' ? 'mt4' : 'mt5', demo: demoPeloNome(c.mt5_server), rotulo: txt(c.account_label) }
  }
  if (base === 'auto') {
    if (!mt(c.plataforma)) return null
    return { base, id: String(c.id), userId, metaapiId, login: txt(c.login), servidor: txt(c.servidor), versao: String(c.plataforma).toLowerCase() === 'mt4' ? 'mt4' : 'mt5', demo: Boolean(c.demo), rotulo: txt(c.rotulo) ?? txt(c.corretora) }
  }
  if (c.estado !== 'connected') return null
  return { base, id: String(c.id), userId, metaapiId, login: txt(c.login), servidor: txt(c.servidor), versao: c.plataforma === 'mt4' ? 'mt4' : 'mt5', demo: demoPeloNome(c.servidor), rotulo: txt(c.rotulo) }
}

/**
 * Uma conta por id MetaApi: a mesma conta MT5 ligada no site e na app MTM Auto aparecia duas vezes.
 * Fica a da app (`auto`), que é onde vive a chave da equipa; depois a do site; por fim a do WebTrader. Pura.
 */
export function deduplicarPorMetaApi(linhas: Linha[]): Linha[] {
  const peso: Record<BaseCliente, number> = { auto: 0, site: 1, wt: 2 }
  const porId = new Map<string, Linha>()
  for (const l of linhas) {
    const atual = porId.get(l.metaapiId)
    if (!atual || peso[l.base] < peso[atual.base]) porId.set(l.metaapiId, l)
  }
  return [...porId.values()]
}

async function regrasDosClientes(): Promise<Map<string, 'fora' | 'leitura'>> {
  const { data, error } = await getSupabaseAdmin().from('webtrader_clientes_regras').select('user_id, modo')
  // Sem a tabela (299 por aplicar) não se arrisca nada: ninguém aparece.
  if (error) throw new ErroCorretora(503, 'Regras das contas de clientes indisponíveis.')
  return new Map((data ?? []).map((r) => [String(r.user_id), r.modo === 'leitura' ? 'leitura' : 'fora']))
}

/** Lista para o separador «Clientes». Quem não é super admin recebe [] (e a rota já devolveu 403). */
export async function listarContasClientes(adminId: string): Promise<ContaClienteWT[]> {
  if (!(await ehSuperAdminPorId(adminId))) return []
  const db = getSupabaseAdmin()
  const [site, auto, wt, regras] = await Promise.all([
    db.from('mtmcopy_connections').select('*').not('metaapi_account_id', 'is', null),
    db.from('mtmauto_accounts').select('*').not('metaapi_account_id', 'is', null),
    db.from('webtrader_contas_mt5').select('*').not('metaapi_account_id', 'is', null),
    regrasDosClientes(),
  ])
  const brutas: Linha[] = [
    ...((site.data ?? []) as Record<string, unknown>[]).map((c) => linhaCliente('site', c)),
    ...((auto.data ?? []) as Record<string, unknown>[]).map((c) => linhaCliente('auto', c)),
    ...(wt.error ? [] : ((wt.data ?? []) as Record<string, unknown>[]).map((c) => linhaCliente('wt', c))),
  ].filter((l): l is Linha => Boolean(l))

  const donos = [...new Set(brutas.map((l) => l.userId))]
  if (!donos.length) return []
  const { data: perfis } = await db.from('profiles').select('id, full_name, email, user_type').in('id', donos)
  const perfil = new Map((perfis ?? []).map((p) => [String(p.id), p]))
  // Contas da equipa (admins, incluindo os dois logins do Ricardo) não são «clientes» — já estão em «As minhas».
  const deCliente = brutas.filter((l) => {
    const p = perfil.get(l.userId)
    return p && p.user_type !== 'admin' && regras.get(l.userId) !== 'fora'
  })
  const contas = deduplicarPorMetaApi(deCliente).map((l): ContaClienteWT => {
    const p = perfil.get(l.userId)!
    const nome = (txt(p.full_name) ?? txt(p.email) ?? 'Cliente').trim()
    return {
      ref: `mt5:cliente-${l.base}:${l.id}`, plataforma: 'mt5', versao: l.versao, rotulo: l.rotulo, login: l.login, servidor: l.servidor,
      demo: l.demo, real: true, bloqueada: null, origem: 'cliente', etiquetaDoDono: nome,
      cliente: { nome, leitura: regras.get(l.userId) === 'leitura' },
    }
  }).sort((a, b) => a.cliente.nome.localeCompare(b.cliente.nome, 'pt'))

  // Equity da última leitura guardada (216), sem tocar na corretora.
  try {
    const ids = deduplicarPorMetaApi(deCliente).map((l) => l.metaapiId)
    const { data } = await db.from('contas_saldo_lido').select('chave, saldo, equity').in('chave', ids)
    const n = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
    const porChave = new Map((data ?? []).map((r) => [String(r.chave), r]))
    const porRef = new Map(deduplicarPorMetaApi(deCliente).map((l) => [`mt5:cliente-${l.base}:${l.id}`, l.metaapiId]))
    for (const c of contas) {
      const r = porChave.get(porRef.get(c.ref) ?? '')
      if (r) { c.saldo = n(r.saldo); c.equity = n(r.equity) }
    }
  } catch { /* sem leitura guardada a linha sai sem números */ }
  return contas
}

/**
 * A conta de cliente de uma ref, SÓ para o super admin e SÓ se o cliente não estiver «fora».
 * Recusa com 403 (não é super admin) ou 404 (não existe / fora / é da equipa).
 */
export async function resolverContaCliente(adminId: string, base: BaseCliente, id: string): Promise<ContaClienteResolvida> {
  if (!(await ehSuperAdminPorId(adminId))) throw new ErroCorretora(403, 'Contas de clientes só abrem para o super admin.')
  const db = getSupabaseAdmin()
  const tabela = base === 'site' ? 'mtmcopy_connections' : base === 'auto' ? 'mtmauto_accounts' : 'webtrader_contas_mt5'
  const { data } = await db.from(tabela).select('*').eq('id', id).maybeSingle()
  const l = data ? linhaCliente(base, data as Record<string, unknown>) : null
  if (!l) throw new ErroCorretora(404, 'Conta do cliente não encontrada.')
  const [regras, { data: p }] = await Promise.all([
    regrasDosClientes(),
    db.from('profiles').select('full_name, email, user_type').eq('id', l.userId).maybeSingle(),
  ])
  if (!p || p.user_type === 'admin' || regras.get(l.userId) === 'fora') throw new ErroCorretora(404, 'Conta do cliente não encontrada.')
  return {
    base, id, metaapiId: l.metaapiId, donoId: l.userId, login: l.login, servidor: l.servidor,
    nome: (txt(p.full_name) ?? txt(p.email) ?? 'Cliente').trim(), leitura: regras.get(l.userId) === 'leitura',
  }
}

/**
 * Regista uma acção do super admin numa conta de cliente. Nunca guarda segredos (o corpo das ordens
 * só tem símbolo, direcção, volume, preços e ids). Uma falha a gravar não se engole: quem chama
 * decide — antes da ordem, recusa; depois da ordem, devolve o resultado e deixa o erro nos logs.
 */
export async function registarAcaoCliente(r: {
  adminId: string
  conta: ContaClienteResolvida
  acao: string
  pedido: Record<string, unknown>
  ok: boolean | null
  resultado?: unknown
  erro?: string | null
}): Promise<number | null> {
  const { data, error } = await getSupabaseAdmin().from('webtrader_ordens_admin').insert({
    admin_user_id: r.adminId, cliente_user_id: r.conta.donoId, metaapi_account_id: r.conta.metaapiId,
    login: r.conta.login, servidor: r.conta.servidor, acao: r.acao, pedido: r.pedido, ok: r.ok,
    resultado: r.resultado == null ? null : JSON.parse(JSON.stringify(r.resultado)), erro: r.erro ?? null,
  }).select('id').single()
  if (error) throw new Error(`registo da acção falhou: ${error.message}`)
  return Number(data?.id ?? 0) || null
}

/** Fecha um registo aberto antes da ordem com o resultado. */
export async function fecharRegistoCliente(id: number, ok: boolean, resultado: unknown, erro: string | null): Promise<void> {
  const { error } = await getSupabaseAdmin().from('webtrader_ordens_admin')
    .update({ ok, resultado: resultado == null ? null : JSON.parse(JSON.stringify(resultado)), erro }).eq('id', id)
  if (error) console.error('[webtrader/clientes] registo por fechar', id, error.message)
}
