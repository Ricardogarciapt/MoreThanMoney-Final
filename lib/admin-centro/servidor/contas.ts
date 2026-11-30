import { ehContaMetaApi } from '@/lib/contas/quota-metaapi'
import { CONTAS_MOTOR_TEMPO_REAL } from '@/lib/mtmcopy/provider-constants'
import { direitosEmLote } from '@/lib/copia-contas/servidor/direitos-lote'
import { emCache, esquecerCache } from '../cache'
import { chaveDoSaldo } from '@/lib/copia-contas/servidor/saldos-lidos'
import { erroActual } from '../regras'
import { CONTAS_METAAPI_APAGADAS } from '@/lib/mtmcopy/metaapi-inexistentes'
import { ehErroDeQuotaTexto } from '@/lib/mtmcopy/erro-historico'
import { carregarInfra } from './infra'
import { lerProviders } from './sinais'
import { db, ler, num, semEsquema, txt, type Linha } from './base'
import { lerEtiquetas } from '@/lib/contas/etiquetas-servidor'
import { carregarPainelMestres } from '@/lib/mestres/servidor/painel-leitura'
import { mestresPorConta } from '@/lib/mestres/painel'
import { rotuloUsoT2T } from '@/lib/mtmcopy/alvo-t2t'
import { linhaDeAgua, provenienciaDaConta, type LinhaDeAgua, type Proveniencia } from '../linha-de-agua'

/**
 * CONTAS — todas as contas numa lista (MT4/MT5/TradeLocker/MTM Funded; cliente, casa, seguidoras,
 * equipas), SEM MetaApi: o estado MetaApi vem do que está gravado (mt5_status/estado), da fotografia
 * de streaming e do registo de contas inexistentes.
 *
 * Consultas (cache 30 s): 4 tabelas de contas + subscrições MTM Auto + rotas de cópia + perfis em lote.
 * O painel antigo (/api/admin/mtmauto-copia/contas) fazia o mesmo mais a listagem MetaApi.
 */

export interface ContaCentro {
  ref: string
  origem: 'site' | 'auto' | 'wt' | 'funded'
  plataforma: 'mt4' | 'mt5' | 'tradelocker' | 'mtmfunded'
  categoria: 'cliente' | 'casa' | 'seguidora' | 'equipa' | 'mestre'
  userId: string | null
  email: string | null
  nome: string | null
  plano: string
  motivoDireito: string
  temMtmAuto: boolean
  rotulo: string | null
  /** 113 — a etiqueta que o DONO da conta escreveu (null = não pôs nenhuma). */
  etiquetaDoDono: string | null
  /** 116 — a conta SIM é a MESTRE desta estratégia no motor das mestres («Mestre · Sensei»). */
  mestreDe: { slug: string; rotulo: string; modo: string } | null
  login: string | null
  servidor: string | null
  /** A conta MTM Funded por trás desta ligação (a própria, se for uma Funded). Junta as ligações
   *  T2T/MTM Auto de uma Funded à conta, mesmo quando a ligação não guarda o login. */
  fundedId: string | null
  estado: string
  ativa: boolean
  demo: boolean
  erro: string | null
  erroEstado: 'actual' | 'velho' | null
  metaapiAccountId: string | null
  metaapi: { guardado: string | null; streaming: 'fresco' | 'velho' | null; inexistente: boolean; motorTempoReal: boolean }
  contaMetaApi: boolean
  quota: { emUso: number; limite: number | null; acima: boolean }
  usos: string[]
  estrategias: string[]
  saldo: number | null
  /** De onde vem o saldo: `atual` (motor MTM Funded), `lido` (saldo da corretora guardado da última
   *  leitura — vista ao vivo, cópia ou «Actualizar saldos»), `referencia` (baseline_balance da ligação,
   *  guardado ao ligar) ou `maximo` (o mais alto já visto — MTM Auto, serve para a isenção). */
  saldoFonte: 'atual' | 'lido' | 'referencia' | 'maximo' | null
  /** `lido`: quando o saldo/equity da corretora foi lido (216 · contas_saldo_lido). null nas outras fontes. */
  saldoLidoEm?: string | null
  /** `mtm_trading_accounts.saldo_inicial` — a linha de partida. null = a conta não declara nenhuma. */
  saldoInicial: number | null
  /** «real» ou «simulado»: uma conta SIM entra ao preço do sinal e o saldo dela não é prova. */
  proveniencia: Proveniencia
  /** Saldo actual contra a linha de partida, em % com sinal (lib/admin-centro/linha-de-agua). */
  linhaDeAgua: LinhaDeAgua
  equity: number | null
  ultimaActividade: string | null
  criadaEm: string | null
  atualizadaEm: string | null
}

/**
 * A linha de água entra nas linhas de `base` como este vazio e é calculada UMA vez no fim, já com
 * o saldo e a linha de partida decididos. Assim nenhum dos quatro laços de leitura repete a conta.
 */
const SEM_LINHA: LinhaDeAgua = { pct: null, delta: null, acima: null, proveniencia: 'real' }

const plat = (v: unknown): ContaCentro['plataforma'] => {
  const p = String(v ?? 'mt5').toLowerCase()
  return p === 'mt4' || p === 'tradelocker' || p === 'mtmfunded' ? p : 'mt5'
}
const demoPeloNome = (s: unknown) => /\b(demo|trial|practice|paper|contest)\b/i.test(String(s ?? ''))

export async function carregarContas(): Promise<{ contas: ContaCentro[]; avisos: string[]; lidaEm: string }> {
  const r = await emCache('centro:contas', 30_000, lerContas)
  return { ...r.v, avisos: r.velho ? [...r.v.avisos, 'leitura nova falhou — a mostrar a última boa'] : r.v.avisos }
}

/**
 * De onde vem o saldo de uma conta MTM Auto — e, com ele, a LINHA DE PARTIDA e a PROVENIÊNCIA.
 *
 * As três andam juntas de propósito: se o saldo vier da conta MTM Funded por trás, a linha de água
 * tem de ser medida contra o `saldo_inicial` DESSA conta e marcada com o motor DELA («sim» = número
 * simulado). Devolver o saldo sem a origem era o que deixava um +18% simulado passar por real.
 */
function saldoAuto(
  funded: { saldo: number | null; inicial: number | null; motor: string | null; tipo?: string | null } | null,
  site: number | undefined,
  maximo: number | null,
): { saldo: number | null; saldoFonte: ContaCentro['saldoFonte']; saldoInicial: number | null; proveniencia: Proveniencia } {
  if (funded?.saldo != null) {
    return { saldo: funded.saldo, saldoFonte: 'atual', saldoInicial: funded.inicial, proveniencia: provenienciaDaConta(funded.tipo, funded.motor) }
  }
  // Sem saldo da MTM Funded, o número é de uma conta de corretora: real, e sem linha de partida
  // declarada (o `baseline_balance` é a referência de quando se ligou, não uma linha de água).
  if (site != null) return { saldo: site, saldoFonte: 'referencia', saldoInicial: null, proveniencia: 'real' }
  return { saldo: maximo, saldoFonte: maximo == null ? null : 'maximo', saldoInicial: null, proveniencia: 'real' }
}

async function lerContas(): Promise<{ contas: ContaCentro[]; avisos: string[]; lidaEm: string }> {
  const avisos: string[] = []
  const agora = Date.now()
  const [site, auto, wt, funded, subs, rotas, tenants, providers, infra, lidos] = await Promise.all([
    ler(db().from('mtmcopy_connections').select('id, user_id, account_label, mt5_login, mt5_server, mt5_platform, mt5_status, is_active, last_error, last_signal_at, metaapi_account_id, purpose, t2t_enabled, account_role, copyfactory_strategy_pick, copyfactory_subscribed, copy_method, baseline_balance, tl_env, tl_acc_num, tl_server, tl_last_error, funded_account_id, created_at, updated_at').neq('mt5_status', 'disconnected').limit(3000)),
    ler(db().from('mtmauto_accounts').select('id, user_id, metaapi_account_id, login, servidor, corretora, plataforma, estado, erro, tl_last_error, copia_ativa, rotulo, demo, saldo_maximo, saldo_visto_em, funded_account_id, created_at, updated_at').limit(3000)),
    ler(db().from('webtrader_contas_mt5').select('id, user_id, metaapi_account_id, plataforma, login, servidor, rotulo, estado, erro, created_at, updated_at').limit(3000)),
    lerFunded(),
    ler(db().from('mtmauto_subscriptions').select('conta_id, provider_id, user_id, auto_aceitar').eq('ativo', true).limit(5000)),
    ler(db().from('copia_rotas').select('id, origem_ref, destino_ref, estado, ativa, modo').neq('estado', 'recusada').limit(2000)),
    ler(db().from('mtmauto_users').select('user_id, tenant_id').not('tenant_id', 'is', null).limit(3000)),
    lerProviders(),
    carregarInfra(),
    ler(db().from('contas_saldo_lido').select('chave, saldo, equity, lido_em').limit(5000)),
  ])
  // As etiquetas (113) vêm à PARTE e nunca falham a lista: juntá-las aos selects acima faria o
  // `ler()` tratar a coluna em falta como tabela em falta e o painel aparecia sem contas nenhumas.
  const [etiqSite, etiqAuto, etiqWt, etiqFunded] = await Promise.all([
    lerEtiquetas('mtmcopy_connections'),
    lerEtiquetas('mtmauto_accounts'),
    lerEtiquetas('webtrader_contas_mt5'),
    lerEtiquetas('mtm_trading_accounts'),
  ])
  // Motor das mestres (116): as contas-mestre e o modo EFECTIVO de cada rota (a coluna `modo` das rotas
  // do motor fica sempre «shadow» — quem decide é estratégia × conta × interruptores).
  const painel = await carregarPainelMestres().catch(() => null)
  const mestres = mestresPorConta((painel?.estrategias ?? []).map((e) => ({ conta_mestre_id: e.contaMestre?.id, slug: e.slug, nome: e.nome, modo: e.modo })))
  const rotasMotor = new Map<string, { slug: string; efectivo: string; tipo: string }>()
  for (const e of painel?.estrategias ?? []) for (const r of e.rotas) rotasMotor.set(r.id, { slug: e.slug, efectivo: r.efectivo, tipo: r.tipo })
  // Nenhuma lista desaparece em silêncio: toda a leitura que falhe diz o nome e o erro. A coluna
  // inexistente entra aqui com «coluna inexistente no select: …» — era exactamente isto que faltava
  // no dia em que as contas T2T/site sumiram.
  for (const [n, x] of [
    ['T2T/site', site], ['MTM Auto', auto], ['WebTrader', wt], ['MTM Funded', funded],
    ['subscrições', subs], ['rotas de cópia', rotas], ['equipas', tenants],
  ] as const) if (x.erro) avisos.push(`${n}: ${x.erro}`)
  if (wt.semTabela) avisos.push('WebTrader MT5 (076) por aplicar')
  if (lidos.semTabela) avisos.push('Saldos lidos (216) por aplicar — Capital/Equity das contas de corretora ficam vazios')

  const nomeProv = new Map(providers.map((p) => [String(p.id), String(p.nome ?? p.slug ?? '—')]))
  const contasProvider = new Set(providers.map((p) => txt(p.metaapi_account_id)).filter(Boolean) as string[])
  const equipa = new Set(tenants.linhas.map((t) => String(t.user_id)))
  const inexistentes = new Set([...CONTAS_METAAPI_APAGADAS, ...infra.fantasmas.contas.map((f) => f.conta)])
  const snap = new Map(infra.streaming.map((s) => [s.conta, s]))
  const usosRota = new Map<string, string[]>()
  for (const x of rotas.linhas) {
    const m = rotasMotor.get(String(x.id))
    if (m) {
      const uso = `Motor das mestres · ${m.slug}${m.tipo === 't2t' ? ' (T2T)' : ''} (${m.efectivo === 'live' ? 'LIVE' : m.efectivo})`
      usosRota.set(String(x.destino_ref), [...(usosRota.get(String(x.destino_ref)) ?? []), uso])
      continue
    }
    const modo = x.modo === 'live' ? 'LIVE' : 'sombra'
    usosRota.set(String(x.origem_ref), [...(usosRota.get(String(x.origem_ref)) ?? []), `Origem de cópia (${modo})`])
    usosRota.set(String(x.destino_ref), [...(usosRota.get(String(x.destino_ref)) ?? []), `Destino de cópia (${modo})`])
  }
  const estrategiasConta = new Map<string, string[]>()
  for (const s of subs.linhas) if (s.conta_id) estrategiasConta.set(String(s.conta_id), [...(estrategiasConta.get(String(s.conta_id)) ?? []), `${nomeProv.get(String(s.provider_id)) ?? '—'}${s.auto_aceitar ? ' · auto' : ''}`])

  const metaapi = (id: string | null, guardado: string | null) => {
    const s = id ? snap.get(id) : undefined
    return {
      guardado,
      streaming: s ? ((s.idadeS ?? 9e9) < 120 && s.sincronizado ? 'fresco' as const : 'velho' as const) : null,
      inexistente: id ? inexistentes.has(id) : false,
      motorTempoReal: id ? CONTAS_MOTOR_TEMPO_REAL.includes(id) : false,
    }
  }

  // Saldos conhecidos por conta ligada — para as contas MTM Auto que não guardam o seu.
  const saldoSitePorMetaApi = new Map<string, number>()
  for (const c of site.linhas) { const acc = txt(c.metaapi_account_id); const s = num(c.baseline_balance); if (acc && s != null) saldoSitePorMetaApi.set(acc, s) }
  // Uma conta MTM Funded por id: saldo, a linha de partida e o motor (real vs simulado). As contas
  // MTM Auto e do site que apontam para uma delas herdam as TRÊS coisas, nunca só o número.
  const fundedPorId = new Map<string, { saldo: number | null; inicial: number | null; motor: string | null; tipo: string | null }>()
  const equityFunded = new Map<string, number>()
  for (const f of funded.linhas) {
    fundedPorId.set(String(f.id), { saldo: num(f.sim_saldo), inicial: num(f.saldo_inicial), motor: txt(f.motor), tipo: txt(f.tipo) })
    const e = num(f.sim_equity)
    if (e != null) equityFunded.set(String(f.id), e)
  }

  const base: Omit<ContaCentro, 'email' | 'nome' | 'plano' | 'motivoDireito' | 'temMtmAuto' | 'quota'>[] = []
  for (const c of site.linhas) {
    const plataforma = plat(c.mt5_platform)
    const acc = txt(c.metaapi_account_id)
    const usos: string[] = []
    // O MESMO rótulo do ligador do site e do painel da app (lib/mtmcopy/alvo-t2t).
    const usoT2T = rotuloUsoT2T(c)
    if (usoT2T) usos.push(usoT2T)
    if (c.purpose !== 'tap_to_trade' && plataforma !== 'mtmfunded') usos.push(c.copyfactory_strategy_pick ? `CopyFactory ${c.copyfactory_strategy_pick}${c.copyfactory_subscribed ? '' : ' (não subscrita)'}` : `Cópia (${c.copy_method ?? '—'})`)
    usos.push(...(usosRota.get(`site:${c.id}`) ?? []))
    const erro = txt(c.last_error) ?? txt(c.tl_last_error)
    base.push({
      ref: `site:${c.id}`, origem: 'site', plataforma,
      categoria: c.account_role === 'master' || (acc && contasProvider.has(acc)) ? 'mestre' : 'cliente',
      userId: txt(c.user_id), rotulo: txt(c.account_label), etiquetaDoDono: etiqSite.get(String(c.id)) ?? null, mestreDe: null,
      login: plataforma === 'tradelocker' ? txt(c.tl_acc_num) : txt(c.mt5_login), servidor: plataforma === 'tradelocker' ? txt(c.tl_server) ?? txt(c.mt5_server) : txt(c.mt5_server),
      fundedId: txt(c.funded_account_id),
      estado: String(c.mt5_status ?? '—'), ativa: c.is_active !== false, demo: plataforma === 'tradelocker' ? c.tl_env === 'demo' : demoPeloNome(c.mt5_server),
      erro, erroEstado: erro && ehErroDeQuotaTexto(erro) && c.last_signal_at && Date.parse(String(c.last_signal_at)) > Date.parse(String(c.updated_at ?? 0)) ? 'velho' : erroActual(erro, txt(c.updated_at), agora),
      metaapiAccountId: acc, metaapi: metaapi(acc, txt(c.mt5_status)),
      contaMetaApi: ehContaMetaApi({ metaapi_account_id: acc, login: txt(c.mt5_login), plataforma, estado: txt(c.mt5_status) }),
      usos, estrategias: c.copyfactory_strategy_pick ? [String(c.copyfactory_strategy_pick)] : [],
      // `balance` nunca existiu nesta tabela: pedi-la fazia o select inteiro falhar e as contas
      // T2T/site desapareciam do painel. O saldo guardado é o `baseline_balance`.
      ...saldoAuto(c.funded_account_id ? fundedPorId.get(String(c.funded_account_id)) ?? null : null, num(c.baseline_balance) ?? undefined, null),
      linhaDeAgua: SEM_LINHA, equity: null, ultimaActividade: txt(c.last_signal_at), criadaEm: txt(c.created_at), atualizadaEm: txt(c.updated_at),
    })
  }
  for (const c of auto.linhas) {
    const plataforma = plat(c.plataforma)
    const acc = txt(c.metaapi_account_id)
    const erro = txt(c.erro) ?? txt(c.tl_last_error)
    base.push({
      ref: `auto:${c.id}`, origem: 'auto', plataforma, categoria: equipa.has(String(c.user_id)) ? 'equipa' : acc && contasProvider.has(acc) ? 'mestre' : 'cliente',
      userId: txt(c.user_id), rotulo: txt(c.rotulo) ?? txt(c.corretora), etiquetaDoDono: etiqAuto.get(String(c.id)) ?? null, mestreDe: null, login: txt(c.login), servidor: txt(c.servidor),
      fundedId: txt(c.funded_account_id),
      estado: String(c.estado ?? '—'), ativa: c.copia_ativa !== false, demo: Boolean(c.demo), erro, erroEstado: erroActual(erro, txt(c.updated_at), agora),
      metaapiAccountId: acc, metaapi: metaapi(acc, txt(c.estado)),
      contaMetaApi: ehContaMetaApi({ metaapi_account_id: acc, login: txt(c.login), plataforma, estado: txt(c.estado) }),
      usos: ['MTM Auto', ...(usosRota.get(`auto:${c.id}`) ?? [])], estrategias: estrategiasConta.get(String(c.id)) ?? [],
      // Saldo actual da MTM Funded por trás, se houver; senão a referência da ligação do site com o
      // mesmo id MetaApi; em último caso o `saldo_maximo` (o mais alto visto, não o actual).
      ...saldoAuto(c.funded_account_id ? fundedPorId.get(String(c.funded_account_id)) ?? null : null, acc ? saldoSitePorMetaApi.get(acc) : undefined, num(c.saldo_maximo)),
      linhaDeAgua: SEM_LINHA,
      equity: c.funded_account_id ? equityFunded.get(String(c.funded_account_id)) ?? null : null, ultimaActividade: txt(c.saldo_visto_em), criadaEm: txt(c.created_at), atualizadaEm: txt(c.updated_at),
    })
  }
  for (const c of wt.linhas) {
    const acc = txt(c.metaapi_account_id)
    const plataforma = c.plataforma === 'mt4' ? 'mt4' : 'mt5'
    base.push({
      ref: `wt:${c.id}`, origem: 'wt', plataforma, categoria: 'cliente', userId: txt(c.user_id), rotulo: txt(c.rotulo), etiquetaDoDono: etiqWt.get(String(c.id)) ?? null, mestreDe: null, login: txt(c.login), servidor: txt(c.servidor), fundedId: null,
      estado: String(c.estado ?? '—'), ativa: true, demo: demoPeloNome(c.servidor), erro: txt(c.erro), erroEstado: erroActual(txt(c.erro), txt(c.updated_at), agora),
      metaapiAccountId: acc, metaapi: metaapi(acc, txt(c.estado)),
      contaMetaApi: ehContaMetaApi({ metaapi_account_id: acc, login: txt(c.login), plataforma, estado: txt(c.estado) }),
      usos: ['WebTrader', ...(usosRota.get(`wt:${c.id}`) ?? [])], estrategias: [], saldo: null, saldoFonte: null, saldoInicial: null, proveniencia: 'real', linhaDeAgua: SEM_LINHA, equity: null, ultimaActividade: null, criadaEm: txt(c.created_at), atualizadaEm: txt(c.updated_at),
    })
  }
  for (const f of funded.linhas) {
    // A conta real da casa (109) é da casa mesmo sem `conta_casa` (a de T2T do dono).
    const real = f.conta_real_casa === true
    const casa = f.conta_casa === true || real
    const mestre = mestres.get(String(f.id)) ?? null
    base.push({
      ref: `funded:${f.id}`, origem: 'funded', plataforma: 'mtmfunded', categoria: mestre ? 'mestre' : casa ? 'casa' : f.segue_estrategia ? 'seguidora' : 'cliente',
      userId: txt(f.user_id), rotulo: [mestre?.rotulo ?? null, real ? 'Casa · auditoria' : casa ? 'Casa' : null, txt(f.tipo), f.recolhe_todos_sinais === true ? 'todos os sinais' : null].filter(Boolean).join(' · ') || 'MTM Funded',
      etiquetaDoDono: etiqFunded.get(String(f.id)) ?? null,
      mestreDe: mestre ? { slug: mestre.slug, rotulo: mestre.rotulo, modo: mestre.modo } : null,
      login: txt(f.mt5_login), servidor: txt(f.servidor) ?? 'MTM Funded', fundedId: String(f.id), estado: String(f.estado ?? '—'), ativa: f.estado === 'ativa', demo: false,
      erro: txt(f.quebrou_regra), erroEstado: f.quebrou_regra ? 'actual' : null, metaapiAccountId: txt(f.metaapi_account_id),
      metaapi: metaapi(txt(f.metaapi_account_id), f.motor === 'sim' ? 'simulada' : null), contaMetaApi: false,
      usos: [f.motor === 'sim' ? 'Simulada' : 'MT5', ...(mestre ? [`${mestre.rotulo} (motor: ${mestre.modo})`] : []), ...(f.segue_estrategia ? [`Segue ${f.segue_estrategia}`] : []), ...(f.aceita_t2t ? ['Aceita T2T'] : []), ...(usosRota.get(`funded:${f.id}`) ?? [])],
      estrategias: f.segue_estrategia ? [String(f.segue_estrategia)] : [], saldo: num(f.sim_saldo), saldoFonte: num(f.sim_saldo) == null ? null : 'atual',
      saldoInicial: num(f.saldo_inicial), proveniencia: provenienciaDaConta(txt(f.tipo), txt(f.motor)), linhaDeAgua: SEM_LINHA, equity: num(f.sim_equity),
      ultimaActividade: txt(f.sim_ultimo_dia), criadaEm: txt(f.created_at), atualizadaEm: txt(f.updated_at),
    })
  }

  // Saldo e equity LIDOS da corretora (216): ganham à referência e ao máximo, nunca ao motor MTM Funded
  // (`atual`). Vêm guardados — zero chamadas à MetaApi por linha.
  const saldoLido = new Map(lidos.linhas.map((l) => [String(l.chave), l]))
  for (const c of base) {
    if (c.saldoFonte === 'atual') continue
    const k = chaveDoSaldo(c)
    const l = k ? saldoLido.get(k) : undefined
    if (!l || (num(l.saldo) == null && num(l.equity) == null)) continue
    Object.assign(c, { saldo: num(l.saldo), equity: num(l.equity), saldoFonte: 'lido', saldoInicial: null, proveniencia: 'real', saldoLidoEm: txt(l.lido_em) })
  }

  const ids = [...new Set(base.map((c) => c.userId).filter((x): x is string => Boolean(x)))]
  const direitos = await direitosEmLote(ids)
  const uso = new Map<string, Set<string>>()
  for (const c of base) {
    if (!c.contaMetaApi || !c.userId) continue
    uso.set(c.userId, (uso.get(c.userId) ?? new Set<string>()).add(c.metaapiAccountId ?? `${c.login}@${String(c.servidor ?? '').toLowerCase()}`))
  }
  const contas: ContaCentro[] = base.map((c) => {
    const d = c.userId ? direitos.get(c.userId) : undefined
    const emUso = c.userId ? uso.get(c.userId)?.size ?? 0 : 0
    const limite = d && Number.isFinite(d.quotaBase.limite) ? d.quotaBase.limite : null
    return {
      ...c, email: d?.email ?? null, nome: d?.nome ?? null, plano: d?.plano ?? '—', motivoDireito: d?.motivo ?? '—', temMtmAuto: d?.temMtmAuto ?? false,
      quota: { emUso, limite, acima: limite != null && emUso > limite },
      // A linha de água mede-se contra `saldo_inicial` e sai marcada com a proveniência do saldo.
      linhaDeAgua: linhaDeAgua(c.saldo, c.saldoInicial, c.proveniencia),
    }
  })
  return { contas, avisos, lidaEm: new Date().toISOString() }
}

/**
 * Contas MTM Funded (simuladas e MT5) — tenta com as colunas da 084 (conta_casa…), cai sem elas.
 * Aqui o degrau é DE PROPÓSITO por coluna (migração noutro ramo), por isso usa `semEsquema` e não
 * `semTabela`: em toda a outra leitura do Centro uma coluna em falta é bug e tem de gritar.
 */
async function lerFunded() {
  const cols = 'id, user_id, tipo, mt5_login, servidor, estado, motor, quebrou_regra, metaapi_account_id, saldo_inicial, sim_saldo, sim_equity, sim_ultimo_dia, segue_estrategia, aceita_t2t, created_at, updated_at'
  // 109 (`conta_real_casa`) primeiro; sem ela, como antes — a conta real da casa só não se distingue.
  const real = await ler(db().from('mtm_trading_accounts').select(`${cols}, conta_casa, recolhe_todos_sinais, conta_real_casa`).order('created_at', { ascending: false }).limit(3000))
  if (!semEsquema(real)) return real
  const com = await ler(db().from('mtm_trading_accounts').select(`${cols}, conta_casa, recolhe_todos_sinais`).order('created_at', { ascending: false }).limit(3000))
  if (!semEsquema(com)) return com
  return ler(db().from('mtm_trading_accounts').select(cols).order('created_at', { ascending: false }).limit(3000))
}

/**
 * «Actualizar saldos»: lê saldo/equity das contas de corretora com leitura velha (ou nunca lida),
 * em lotes pequenos e com pouca concorrência — 1 pedido por conta física, nunca por ligação. Contas
 * inexistentes na MetaApi ficam de fora. Devolve quantas faltam para o botão poder continuar.
 */
const LOTE_SALDOS = 25
const CONCORRENCIA_SALDOS = 3
const IDADE_SALDO_MS = 10 * 60_000

export async function actualizarSaldos(refs?: string[]): Promise<{ lidas: number; falhas: { ref: string; erro: string }[]; restantes: number }> {
  const { lerEGuardarSaldo } = await import('@/lib/copia-contas/servidor/escritores')
  const { contas } = await carregarContas()
  const agora = Date.now()
  const pedidas = refs?.length ? new Set(refs) : null
  const porChave = new Map<string, ContaCentro>()
  for (const c of contas) {
    if (pedidas && !pedidas.has(c.ref)) continue
    if (c.saldoFonte === 'atual' || c.metaapi.inexistente) continue
    const k = chaveDoSaldo(c)
    if (!k || porChave.has(k)) continue
    // Sem `refs`, só as velhas; pedidas uma a uma lêem-se sempre.
    if (!pedidas && c.saldoLidoEm && agora - Date.parse(c.saldoLidoEm) < IDADE_SALDO_MS) continue
    porChave.set(k, c)
  }
  // As nunca lidas primeiro, depois as mais velhas.
  const fila = [...porChave.values()].sort((a, b) => Date.parse(a.saldoLidoEm ?? '1970-01-01') - Date.parse(b.saldoLidoEm ?? '1970-01-01'))
  const lote = fila.slice(0, LOTE_SALDOS)
  const falhas: { ref: string; erro: string }[] = []
  let lidas = 0
  for (let i = 0; i < lote.length; i += CONCORRENCIA_SALDOS) {
    const r = await Promise.all(lote.slice(i, i + CONCORRENCIA_SALDOS).map(async (c) => ({ c, r: await lerEGuardarSaldo(c.ref) })))
    for (const { c, r: x } of r) { if (x.ok) lidas++; else falhas.push({ ref: c.ref, erro: x.erro }) }
  }
  esquecerCache('centro:contas')
  return { lidas, falhas, restantes: Math.max(0, fila.length - lote.length) }
}

export type { Linha }
