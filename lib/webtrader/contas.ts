/**
 * AS CONTAS DO WEBTRADER e o ADAPTADOR de cada pedido — com o dono verificado no servidor.
 *
 * Toda a rota /api/webtrader/[plataforma]/… passa por `resolverAdaptador`:
 *   · mtmfunded   → autorizarConta (sessão MTM do dono ou sessão da conta por login+password).
 *   · tradelocker → ligação do próprio (mtmcopy_connections.user_id), conta TradeLocker ligada na app
 *                   MTM Auto (mtmauto_accounts.user_id, credenciais em tradelocker_credenciais) OU sessão
 *                   do WebTrader presa ao utilizador e à conta (lib/webtrader/tradelocker-sessao.ts).
 *   · mt5         → linha do próprio numa das três tabelas (T2T/MTM Copy, MTM Auto, WebTrader) E
 *                   dentro da quota MetaApi do plano (regras.decidirAcessoMt5), aberta com a chave MetaApi
 *                   ONDE a conta vive (casa ou equipa — contas-auto-regras.chaveMetaApiDaConta).
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { ligarCofreTradeLocker, semearDoCofre } from '@/lib/tradelocker/cofre-tokens'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { autorizarConta, ErroOrdem } from '@/lib/mtmfunded/simulado/execucao'
import { sessaoDaLigacao } from '@/lib/tradelocker/ligacao'
import { carregarDireitos } from '@/lib/entitlements'
import {
  estadoDaQuota, contarContasMetaApi, lerContasBrutas, linhasDeContasBrutas, mensagemQuota, type ContasBrutas, type EstadoQuota,
} from '@/lib/contas/quota-metaapi'
import { adaptadorMtmFunded } from './corretoras/mtmfunded'
import { adaptadorTradeLocker } from './corretoras/tradelocker'
import { DEPS_MT5, adaptadorMt5, restMt5ComToken, type DepsMt5 } from './corretoras/mt5'
import { decifrar } from '@/lib/mtmfunded/credenciais'
import { envValido } from '@/lib/tradelocker/ligacao'
import { TradeLockerSessao } from '@/lib/tradelocker/client'
import { neutralizarErroDeEquipa, type TokenResolvido } from '@/lib/copia-contas/tokens'
import { chaveContaTL, chaveMetaApiDaConta, tradeLockerAutoListavel } from './contas-auto-regras'
import { decidirAcessoMt5, lerRefConta, type ContaMetaApiDoUtilizador } from './corretoras/regras'
import { ErroCorretora, type AdaptadorCorretora, type PlataformaWT } from './corretoras/tipos'
import { lerSessaoTL } from './tradelocker-sessao'
import { etiquetaDaLinha } from '@/lib/contas/etiqueta'
import { resolverContaCliente, type ContaClienteResolvida } from './contas-clientes'

/** ⚠ Candidato a morto (05/10) — ver lib/webtrader/tradelocker-sessao.ts (ninguém emite a sessão). */
export const CABECALHO_SESSAO_TL = 'x-webtrader-tl'

export interface ContaListadaWT {
  ref: string
  plataforma: PlataformaWT
  rotulo: string | null
  login: string | null
  servidor: string | null
  demo: boolean
  /** true = corretora real (dinheiro a sério). */
  real: boolean
  /** Motivo por que não abre no WebTrader (quota), ou null. */
  bloqueada: string | null
  /** MetaTrader: 'mt4' quando a conta é MT4 (o adaptador é o mesmo, a etiqueta não). */
  versao?: 'mt4' | 'mt5'
  origem: 'ligador' | 'webtrader'
  /** 113 — a etiqueta que o DONO pôs nesta conta (null = sem etiqueta, mostra-se o nome de sempre). */
  etiquetaDoDono: string | null
  /** Capital/equity da última leitura guardada (216 · contas_saldo_lido) — para o seletor de contas. */
  saldo?: number | null
  equity?: number | null
}

const txt = (v: unknown) => (v == null || v === '' ? null : String(v))
const demoPeloNome = (s: unknown) => /\b(demo|trial|practice|paper|contest)\b/i.test(String(s ?? ''))

/**
 * Uma linha do ligador do site ainda ligada. O mesmo que o filtro `.neq('mt5_status',
 * 'disconnected')` que as leituras faziam na base: em SQL `NULL <> 'x'` é NULL e a linha sai —
 * por isso aqui uma linha sem estado também não entra.
 */
const siteLigada = (c: Record<string, unknown>) => c.mt5_status != null && String(c.mt5_status) !== 'disconnected'
const mt = (p: unknown) => ['mt5', 'mt4', ''].includes(String(p ?? '').toLowerCase())

/** Todas as linhas MetaApi do utilizador com data (para a ordem da quota no WebTrader) — pura. */
function contasMetaApiDatadas(b: ContasBrutas): ContaMetaApiDoUtilizador[] {
  return [
    ...b.site.filter((c) => siteLigada(c) && c.metaapi_account_id && mt(c.mt5_platform)).map((c) => ({ metaapi_account_id: String(c.metaapi_account_id), login: txt(c.mt5_login), servidor: txt(c.mt5_server), created_at: txt(c.created_at) })),
    ...b.auto.filter((c) => c.metaapi_account_id && mt(c.plataforma)).map((c) => ({ metaapi_account_id: String(c.metaapi_account_id), login: txt(c.login), servidor: txt(c.servidor), created_at: txt(c.created_at) })),
    ...b.wt.filter((c) => c.metaapi_account_id).map((c) => ({ metaapi_account_id: String(c.metaapi_account_id), login: txt(c.login), servidor: txt(c.servidor), created_at: txt(c.created_at) })),
  ]
}

/**
 * O QUE SE SABE DAS CONTAS DE UM UTILIZADOR — direitos, linhas cruas, quota e ordem da quota —
 * lido UMA vez por pedido e guardado 60 s por utilizador.
 *
 * Antes, cada pedido MT5 (incluindo as sondagens de 5 s/10 s) refazia tudo: `carregarDireitos`
 * (3–4 consultas) + `linhasDeContas` (3) + `contasMetaApiDatadas` (as MESMAS 3 tabelas outra vez)
 * + a posse (1). Com a cache quente uma sondagem não lê nada da base para decidir a quota.
 *
 * Quem muda as contas (entrar/remover no WebTrader) chama `esquecerContasDoUtilizador`; o seletor
 * (`listarContasReais`) pede sempre fresco e aquece a cache para as sondagens que vêm a seguir.
 * Uma ligação feita noutro produto (ligador do site, app MTM Auto) demora no máximo 60 s a contar
 * aqui — e o seletor, que é onde ela aparece, não espera.
 */
export interface DadosContas {
  brutas: ContasBrutas
  quota: EstadoQuota
  datadas: ContaMetaApiDoUtilizador[]
}
const DADOS_CONTAS_MS = 60_000
const dadosContasPorUtilizador = new Map<string, { em: number; p: Promise<DadosContas> }>()

export function esquecerContasDoUtilizador(userId: string) {
  dadosContasPorUtilizador.delete(userId)
}

export async function dadosDeContas(userId: string, maxIdadeMs = DADOS_CONTAS_MS): Promise<DadosContas> {
  const c = dadosContasPorUtilizador.get(userId)
  if (c && Date.now() - c.em < maxIdadeMs) return c.p
  const p = (async () => {
    const [d, brutas] = await Promise.all([carregarDireitos(userId), lerContasBrutas(userId)])
    return { brutas, quota: estadoDaQuota(d, contarContasMetaApi(linhasDeContasBrutas(brutas))), datadas: contasMetaApiDatadas(brutas) }
  })()
  // Um erro não fica guardado: a próxima sondagem tenta outra vez.
  p.catch(() => { if (dadosContasPorUtilizador.get(userId)?.p === p) dadosContasPorUtilizador.delete(userId) })
  if (dadosContasPorUtilizador.size > 2_000) dadosContasPorUtilizador.clear()
  dadosContasPorUtilizador.set(userId, { em: Date.now(), p })
  return p
}

/** Contas TradeLocker e MT5 do utilizador (as MTM Funded vêm de /api/mtmfunded/simulado/contas). */
export async function listarContasReais(userId: string): Promise<ContaListadaWT[]> {
  // Sempre fresco: é a lista onde uma conta acabada de ligar tem de aparecer já.
  const { brutas, datadas, quota } = await dadosDeContas(userId, 0)
  const site = brutas.site.filter(siteLigada)
  const auto = brutas.auto
  const wt = brutas.wt
  const out: ContaListadaWT[] = []
  const vistos = new Set<string>()
  const acesso = (id: string) => {
    const d = decidirAcessoMt5(quota, datadas, id)
    return d.ok ? null : d.erro
  }

  const tlVistas = new Set<string>()
  for (const c of site) {
    const p = String(c.mt5_platform ?? 'mt5').toLowerCase()
    if (p === 'tradelocker' && c.tl_account_id) {
      tlVistas.add(chaveContaTL(c.tl_env, c.tl_account_id))
      out.push({ ref: `tradelocker:site:${c.id}`, plataforma: 'tradelocker', etiquetaDoDono: etiquetaDaLinha(c), rotulo: txt(c.account_label), login: txt(c.tl_acc_num) ?? txt(c.tl_account_id), servidor: txt(c.tl_server), demo: c.tl_env === 'demo', real: true, bloqueada: null, origem: 'ligador' })
    } else if ((p === 'mt5' || p === 'mt4') && c.metaapi_account_id && !vistos.has(String(c.metaapi_account_id))) {
      vistos.add(String(c.metaapi_account_id))
      out.push({ ref: `mt5:site:${c.id}`, plataforma: 'mt5', versao: p === 'mt4' ? 'mt4' : 'mt5', etiquetaDoDono: etiquetaDaLinha(c), rotulo: txt(c.account_label), login: txt(c.mt5_login) ?? (c.mt5_login_last4 ? `••••${c.mt5_login_last4}` : null), servidor: txt(c.mt5_server), demo: demoPeloNome(c.mt5_server), real: true, bloqueada: acesso(String(c.metaapi_account_id)), origem: 'ligador' })
    }
  }
  for (const c of auto) {
    const p = String(c.plataforma ?? 'mt5').toLowerCase()
    // TradeLocker ligada na app MTM Auto. Se a mesma conta também está no ligador do site, fica a do site.
    if (tradeLockerAutoListavel(c)) {
      const chave = chaveContaTL(c.tl_env, c.tl_account_id)
      if (tlVistas.has(chave)) continue
      tlVistas.add(chave)
      out.push({ ref: `tradelocker:auto:${c.id}`, plataforma: 'tradelocker', etiquetaDoDono: etiquetaDaLinha(c), rotulo: txt(c.rotulo) ?? txt(c.corretora), login: txt(c.tl_acc_num) ?? txt(c.tl_account_id), servidor: txt(c.tl_server) ?? txt(c.servidor), demo: c.tl_env === 'demo' || Boolean(c.demo), real: true, bloqueada: null, origem: 'ligador' })
      continue
    }
    if ((p === 'mt5' || p === 'mt4') && c.metaapi_account_id && !vistos.has(String(c.metaapi_account_id))) {
      vistos.add(String(c.metaapi_account_id))
      out.push({ ref: `mt5:auto:${c.id}`, plataforma: 'mt5', versao: p === 'mt4' ? 'mt4' : 'mt5', etiquetaDoDono: etiquetaDaLinha(c), rotulo: txt(c.rotulo) ?? txt(c.corretora), login: txt(c.login), servidor: txt(c.servidor), demo: Boolean(c.demo), real: true, bloqueada: acesso(String(c.metaapi_account_id)), origem: 'ligador' })
    }
  }
  for (const c of wt) {
    if (!c.metaapi_account_id || vistos.has(String(c.metaapi_account_id)) || c.estado !== 'connected') continue
    vistos.add(String(c.metaapi_account_id))
    out.push({ ref: `mt5:wt:${c.id}`, plataforma: 'mt5', versao: c.plataforma === 'mt4' ? 'mt4' : 'mt5', etiquetaDoDono: etiquetaDaLinha(c), rotulo: txt(c.rotulo), login: txt(c.login), servidor: txt(c.servidor), demo: demoPeloNome(c.servidor), real: true, bloqueada: acesso(String(c.metaapi_account_id)), origem: 'webtrader' })
  }
  await juntarSaldosLidos(out, brutas)
  return out
}

/**
 * Capital/equity no seletor, como nas MTM Funded: a última leitura GUARDADA da corretora (216), a
 * mesma chave que a cópia e o admin escrevem — id MetaApi no MT4/MT5, `site:`/`auto:` no TradeLocker.
 * Nenhuma chamada à corretora; sem leitura guardada a linha fica como estava.
 */
async function juntarSaldosLidos(out: ContaListadaWT[], brutas: ContasBrutas): Promise<void> {
  const chaveDe = (c: ContaListadaWT): string | null => {
    const m = /^(mt5|tradelocker):(site|auto|wt):(.+)$/.exec(c.ref)
    if (!m) return null
    if (m[1] === 'tradelocker') return `${m[2]}:${m[3]}`
    return metaApiDaRefNasBrutas(brutas, m[2] as 'site' | 'auto' | 'wt', m[3])
  }
  const chaves = new Map(out.map((c) => [c.ref, chaveDe(c)]))
  const lista = [...new Set([...chaves.values()].filter((k): k is string => Boolean(k)))]
  if (!lista.length) return
  try {
    const { data } = await getSupabaseAdmin().from('contas_saldo_lido').select('chave, saldo, equity').in('chave', lista)
    const n = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
    const porChave = new Map((data ?? []).map((l) => [String(l.chave), l]))
    for (const c of out) {
      const l = porChave.get(chaves.get(c.ref) ?? '')
      if (l) { c.saldo = n(l.saldo); c.equity = n(l.equity) }
    }
  } catch {
    // 216 por aplicar: o seletor sai sem números, como antes.
  }
}

/**
 * A conta MT5 (id MetaApi) de uma referência, SÓ se for do utilizador — pura, sobre as linhas
 * cruas dele (que já estão filtradas por `user_id`): a posse é a linha existir ali.
 */
export function metaApiDaRefNasBrutas(b: ContasBrutas, origem: 'site' | 'auto' | 'wt', id: string): string | null {
  if (origem === 'site') {
    const c = b.site.find((x) => String(x.id) === id)
    if (!c || !siteLigada(c) || !mt(c.mt5_platform)) return null
    return txt(c.metaapi_account_id)
  }
  if (origem === 'auto') {
    const c = b.auto.find((x) => String(x.id) === id)
    if (!c || !mt(c.plataforma)) return null
    return txt(c.metaapi_account_id)
  }
  const c = b.wt.find((x) => String(x.id) === id)
  if (!c || c.estado !== 'connected') return null
  return txt(c.metaapi_account_id)
}

export async function metaApiDaRef(userId: string, origem: 'site' | 'auto' | 'wt', id: string): Promise<string | null> {
  return metaApiDaRefNasBrutas((await dadosDeContas(userId)).brutas, origem, id)
}

export async function resolverAdaptador(request: Request, plataforma: PlataformaWT, refBruta: unknown): Promise<AdaptadorCorretora> {
  return (await resolverAdaptadorComDono(request, plataforma, refBruta)).adaptador
}

/**
 * O MESMO adaptador, mais o dono já resolvido. A gestão automática das posições precisa de saber de
 * quem é a conta para gravar a configuração na linha certa — e pedir a sessão outra vez só para
 * descobrir o user_id era um `getUser` a mais em cada leitura do WebTrader.
 */
export async function resolverAdaptadorComDono(
  request: Request, plataforma: PlataformaWT, refBruta: unknown,
): Promise<{ adaptador: AdaptadorCorretora; userId: string | null; cliente?: ContaClienteResolvida }> {
  const ref = lerRefConta(plataforma, refBruta)
  if (!ref) throw new ErroCorretora(400, 'conta inválida')

  // Conta MT5 de um CLIENTE, aberta pelo super admin (10/12) — permissão e regra do cliente no servidor.
  if (ref.plataforma === 'mt5' && ref.origem === 'cliente') {
    const userId = await userIdDoPedido(request)
    if (!userId) throw new ErroCorretora(401, 'Entra com a tua conta MTM.')
    const cliente = await resolverContaCliente(userId, ref.base, ref.id)
    const token = await chaveDaContaMt(cliente.donoId, ref.base, ref.id)
    return { adaptador: adaptadorMt5(cliente.metaapiId, { podeNegociar: !cliente.leitura }, depsDaChave(token)), userId, cliente }
  }

  if (ref.plataforma === 'mtmfunded') {
    try {
      const { conta, modo } = await autorizarConta(request, ref.id)
      return { adaptador: adaptadorMtmFunded(conta, modo), userId: (conta as { user_id?: string | null }).user_id ?? null }
    } catch (e) {
      if (e instanceof ErroOrdem) throw new ErroCorretora(e.status, e.message)
      throw e
    }
  }

  const userId = await userIdDoPedido(request)
  if (!userId) throw new ErroCorretora(401, 'Entra com a tua conta MTM para usar contas reais no WebTrader.')
  return { adaptador: await adaptadorReal(userId, ref, request), userId }
}

/**
 * O adaptador de uma conta de corretora SEM pedido — para quem corre em segundo plano (o executor da
 * gestão automática). A posse verifica-se exactamente da mesma maneira: o `userId` entra nos filtros
 * das tabelas, como quando vem de uma sessão.
 *
 * A única conta que não abre por aqui é a TradeLocker por SESSÃO do separador: as credenciais nunca
 * chegam ao servidor (o bilhete vive no separador), e por isso ela só se gere com o WebTrader aberto.
 */
export async function adaptadorDoDono(userId: string, plataforma: PlataformaWT, refBruta: unknown): Promise<AdaptadorCorretora> {
  const ref = lerRefConta(plataforma, refBruta)
  if (!ref) throw new ErroCorretora(400, 'conta inválida')
  if (ref.plataforma === 'mtmfunded') throw new ErroCorretora(400, 'Contas MTM Funded abrem pelo motor simulado.')
  if (ref.plataforma === 'mt5' && ref.origem === 'cliente') throw new ErroCorretora(400, 'Contas de clientes só se operam com o WebTrader aberto pelo super admin.')
  return adaptadorReal(userId, ref, null)
}

type RefReal = Extract<Exclude<ReturnType<typeof lerRefConta>, null>, { plataforma: 'tradelocker' | 'mt5' }>

async function adaptadorReal(userId: string, ref: Exclude<ReturnType<typeof lerRefConta>, null>, request: Request | null): Promise<AdaptadorCorretora> {
  if (ref.plataforma === 'mtmfunded') throw new ErroCorretora(400, 'conta inválida')
  const r = ref as RefReal

  if (r.plataforma === 'tradelocker') {
    if (r.origem === 'sessao') {
      if (!request) throw new ErroCorretora(409, 'Esta conta TradeLocker só abre com o WebTrader aberto (entrou por sessão do separador).', 'sessao_tl')
      const s = lerSessaoTL(request.headers.get(CABECALHO_SESSAO_TL), userId, r.id)
      if (!s) throw new ErroCorretora(401, 'A sessão TradeLocker expirou — entra outra vez.', 'sessao_tl')
      return adaptadorTradeLocker(s.sessao, { podeNegociar: true })
    }
    if (r.origem === 'auto') return adaptadorTradeLocker(await sessaoTradeLockerAuto(userId, r.id), { podeNegociar: true })
    const { data: conn } = await getSupabaseAdmin().from('mtmcopy_connections').select('*').eq('id', r.id).eq('user_id', userId).eq('mt5_platform', 'tradelocker').neq('mt5_status', 'disconnected').maybeSingle()
    if (!conn) throw new ErroCorretora(404, 'Conta TradeLocker não encontrada.')
    const { sessao, erro } = await sessaoDaLigacao(conn)
    if (!sessao) throw new ErroCorretora(409, erro ?? 'Conta TradeLocker sem sessão.')
    return adaptadorTradeLocker(sessao, { podeNegociar: true })
  }

  if (r.origem === 'cliente') throw new ErroCorretora(400, 'conta inválida')
  const { accountId, deps } = await autorizarMt5(userId, r.origem, r.id)
  return adaptadorMt5(accountId, { podeNegociar: true }, deps)
}

// ── TradeLocker ligada no MTM Auto ───────────────────────────────────────────────────────────

/**
 * Sessão partilhada 10 min por conta: o WebTrader relê posições a cada poucos segundos, e ler e
 * decifrar as credenciais (e voltar a autenticar na TradeLocker) em cada leitura seria um login por
 * sondagem. A chave inclui o utilizador — a posse foi verificada quando a sessão entrou na cache.
 */
const sessoesTLAuto = new Map<string, { s: TradeLockerSessao; em: number }>()

async function sessaoTradeLockerAuto(userId: string, contaId: string): Promise<TradeLockerSessao> {
  const k = `${userId}:${contaId}`
  const c = sessoesTLAuto.get(k)
  if (c && Date.now() - c.em < 10 * 60_000) return c.s
  const db = getSupabaseAdmin()
  const { data: conta } = await db.from('mtmauto_accounts').select('id, plataforma, tl_account_id, tl_acc_num').eq('id', contaId).eq('user_id', userId).maybeSingle()
  if (!conta || !tradeLockerAutoListavel(conta)) throw new ErroCorretora(404, 'Conta TradeLocker não encontrada.')
  const { data: cred } = await db.from('tradelocker_credenciais').select('tl_email, tl_password_cifrada, tl_server, tl_env').eq('mtmauto_account_id', contaId).maybeSingle()
  const password = cred ? decifrar(String(cred.tl_password_cifrada)) : null
  const env = envValido(cred?.tl_env)
  if (!cred || !password || !env) throw new ErroCorretora(409, 'Conta TradeLocker sem credenciais — volta a ligá-la na app MTM Auto.')
  // Mesmo cofre das contas ligadas no site: um login, depois só renovações (ver cofre-tokens.ts).
  const credTL = { email: String(cred.tl_email), password, server: String(cred.tl_server), env }
  ligarCofreTradeLocker()
  await semearDoCofre(credTL)
  const s = new TradeLockerSessao(credTL, String(conta.tl_account_id), String(conta.tl_acc_num))
  if (sessoesTLAuto.size > 500) sessoesTLAuto.clear()
  sessoesTLAuto.set(k, { s, em: Date.now() })
  return s
}

// ── chave MetaApi da conta ───────────────────────────────────────────────────────────────────

const tokensEquipa = new Map<string, { token: string | null; em: number }>()

/** Equipa do dono (só contas `auto:`) e a chave dessa equipa, 5 min em memória. Nunca vai para logs. */
async function tokenDaEquipaDoDono(userId: string): Promise<{ tenantId: string | null; token: string | null }> {
  const db = getSupabaseAdmin()
  const { data: u } = await db.from('mtmauto_users').select('tenant_id').eq('user_id', userId).maybeSingle()
  const tenantId = txt(u?.tenant_id)
  if (!tenantId) return { tenantId: null, token: null }
  const c = tokensEquipa.get(tenantId)
  if (c && Date.now() - c.em < 300_000) return { tenantId, token: c.token }
  const { data } = await db.from('mtmauto_tenants').select('metaapi_token').eq('id', tenantId).maybeSingle()
  const token = txt(data?.metaapi_token)
  tokensEquipa.set(tenantId, { token, em: Date.now() })
  return { tenantId, token }
}

/** Dependências REST na chave certa. Erros de limite de uma equipa não travam a chave da casa. */
function depsDaChave(t: TokenResolvido): DepsMt5 {
  if (t.chave === 'casa') return DEPS_MT5
  const rest = restMt5ComToken(t.token)
  return {
    rest: async (id, caminho, init) => {
      try { return await rest(id, caminho, init) } catch (e) { throw neutralizarErroDeEquipa(e, t.chave) }
    },
    // A fotografia de streaming só existe para contas da casa.
    snapshot: async () => null,
  }
}

async function chaveDaContaMt(userId: string, origem: 'site' | 'auto' | 'wt', id: string): Promise<TokenResolvido> {
  const equipa = origem === 'auto' ? await tokenDaEquipaDoDono(userId) : { tenantId: null, token: null }
  const t = chaveMetaApiDaConta({ origem, contaId: id, tenantId: equipa.tenantId, tokenEquipa: equipa.token, tokenCasa: process.env.METAAPI_TOKEN ?? null })
  if (!t) throw new ErroCorretora(503, 'MetaApi indisponível no servidor.')
  return t
}

/**
 * «Ligar conta» numa conta de CLIENTE, pelo super admin (decisão do Ricardo 11/12, com aviso de custo).
 * A permissão é a mesma de abrir a conta (resolverContaCliente: super admin + regra do cliente); o
 * deploy usa a chave MetaApi onde a conta vive.
 */
export async function autorizarLigarCliente(adminId: string, base: 'site' | 'auto' | 'wt', id: string): Promise<{ accountId: string; token: string; cliente: ContaClienteResolvida }> {
  const cliente = await resolverContaCliente(adminId, base, id)
  const t = await chaveDaContaMt(cliente.donoId, base, id)
  return { accountId: cliente.metaapiId, token: t.token, cliente }
}

/**
 * Id MetaApi de uma conta MT5/MT4 SÓ se for do utilizador E estiver dentro da quota do plano, com a
 * chave MetaApi onde ela vive. A quota decide-se primeiro e da mesma forma para casa e equipas.
 */
export async function autorizarMt5(userId: string, origem: 'site' | 'auto' | 'wt', id: string): Promise<{ accountId: string; token: TokenResolvido; deps: DepsMt5 }> {
  // Posse, quota e ordem da quota saem da MESMA leitura (60 s em memória por utilizador).
  const { brutas, quota, datadas } = await dadosDeContas(userId)
  const metaapiId = metaApiDaRefNasBrutas(brutas, origem, id)
  if (!metaapiId) throw new ErroCorretora(404, 'Conta MT5 não encontrada.')
  const acesso = decidirAcessoMt5(quota, datadas, metaapiId)
  if (!acesso.ok) throw new ErroCorretora(402, acesso.erro, 'quota_metaapi', { quota: { plano: quota.plano, emUso: quota.emUso, limite: Number.isFinite(quota.limite) ? quota.limite : null, mensagem: mensagemQuota(quota) } })
  const token = await chaveDaContaMt(userId, origem, id)
  return { accountId: metaapiId, token, deps: depsDaChave(token) }
}
