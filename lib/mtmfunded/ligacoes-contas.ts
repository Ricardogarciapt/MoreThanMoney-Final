/**
 * A QUE SISTEMA ESTÁ LIGADA CADA CONTA MTM FUNDED — as etiquetas das listas de contas
 * (pedido do dono, 9/12: «as contas devem ter a etiqueta a que sistema estão ligadas, com saldo
 * visível, se é mestre de rota ou não»).
 *
 * Uma conta pode estar ligada a várias coisas ao mesmo tempo, e cada uma guarda a ligação num
 * sítio diferente:
 *   · mestre de estratégia (motor das mestres) — `mestres_estrategias.conta_mestre_id`
 *   · conta/espelho de uma estratégia do MTM Auto — `mtmauto_providers.funded_account_id` / `espelho_funded_account_id`
 *   · MESTRE DE ROTA (há contas a copiar desta) — `copia_rotas` com esta conta na ORIGEM
 *   · recebe cópia (esta copia outra) — `copia_rotas` com esta conta no DESTINO
 *   · T2T / MTM Copy — `mtmcopy_connections.funded_account_id`
 *   · app MTM Auto — `mtmauto_accounts.funded_account_id`
 *   · segue uma estratégia — `mtm_trading_accounts.segue_estrategia`
 *
 * As rotas guardam a conta por TEXTO (`funded:<id>` / `mtmfunded:<id>`), e também pelas ligações
 * do T2T (`site:<id>`) e da app (`auto:<id>`) — a mesma leitura de apagar-conta-servidor.ts.
 *
 * A parte pura (`ligacoesDasContas`) não toca na base; `lerLigacoesDasContas` lê tudo de uma vez
 * (as tabelas são pequenas: dezenas de linhas) e cruza em memória — nada de um `in()` com mil ids.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type TipoLigacao =
  | 'mestre_estrategia' | 'conta_estrategia' | 'espelho' | 'mestre_rota' | 'recebe_copia'
  | 't2t' | 'mtm_auto' | 'segue'

export interface Ligacao {
  tipo: TipoLigacao
  /** O texto curto da etiqueta. */
  rotulo: string
  /** O que aparece ao passar o rato. */
  detalhe: string
}

export interface ResumoLigacoes {
  ligacoes: Ligacao[]
  /** Há contas a copiar desta (rotas com esta conta na origem). */
  mestreDeRota: boolean
  /** Quantas dessas rotas estão activas e em LIVE. */
  rotasLive: number
}

type L = Record<string, unknown>
const s = (v: unknown) => (v == null ? '' : String(v))
const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`

export interface EntradaLigacoes {
  contas: Array<{ id: string; segue_estrategia?: unknown }>
  mestres: L[]       // mestres_estrategias: slug, conta_mestre_id, modo, provider_id
  providers: L[]     // mtmauto_providers: id, slug, nome, funded_account_id, espelho_funded_account_id
  rotas: L[]         // copia_rotas: id, origem_ref, origem_chave, destino_ref, destino_chave, ativa, modo, estrategia_slug, rotulo, estado
  t2t: L[]           // mtmcopy_connections: id, funded_account_id
  auto: L[]          // mtmauto_accounts: id, funded_account_id
}

/** O nome que se mostra de uma estratégia: o do provider, senão o slug. */
function nomeEstrategia(slug: string, nomes: Map<string, string>): string {
  return nomes.get(slug) || slug || 'estratégia'
}

export function ligacoesDasContas(e: EntradaLigacoes): Map<string, ResumoLigacoes> {
  const ids = new Set(e.contas.map((c) => s(c.id).toLowerCase()))
  const out = new Map<string, ResumoLigacoes>()
  const de = (id: string) => {
    let r = out.get(id)
    if (!r) { r = { ligacoes: [], mestreDeRota: false, rotasLive: 0 }; out.set(id, r) }
    return r
  }

  const nomePorSlug = new Map<string, string>()
  const nomePorId = new Map<string, string>()
  for (const p of e.providers) {
    if (p.slug) nomePorSlug.set(s(p.slug), s(p.nome) || s(p.slug))
    if (p.id) nomePorId.set(s(p.id), s(p.nome) || s(p.slug))
  }

  // Mestre de estratégia (motor das mestres).
  for (const m of e.mestres) {
    const id = s(m.conta_mestre_id).toLowerCase()
    if (!ids.has(id)) continue
    const nome = nomePorId.get(s(m.provider_id)) || nomeEstrategia(s(m.slug), nomePorSlug)
    de(id).ligacoes.push({ tipo: 'mestre_estrategia', rotulo: `Mestre · ${nome}`, detalhe: `Conta-mestre da estratégia ${nome} no motor das mestres (${s(m.modo) || 'desligado'}).` })
  }

  // Conta / espelho de uma estratégia do MTM Auto.
  for (const p of e.providers) {
    const nome = s(p.nome) || s(p.slug)
    const conta = s(p.funded_account_id).toLowerCase()
    const espelho = s(p.espelho_funded_account_id).toLowerCase()
    if (conta && ids.has(conta)) de(conta).ligacoes.push({ tipo: 'conta_estrategia', rotulo: `Estratégia · ${nome}`, detalhe: `Conta da estratégia ${nome} no MTM Auto.` })
    if (espelho && ids.has(espelho)) de(espelho).ligacoes.push({ tipo: 'espelho', rotulo: `Espelho · ${nome}`, detalhe: `Conta-espelho da estratégia ${nome}.` })
  }

  // Referências das ligações (T2T e app), para as rotas que as guardam assim.
  const refParaConta = new Map<string, string>()
  const t2tPorConta = new Map<string, number>()
  const autoPorConta = new Map<string, number>()
  for (const c of e.t2t) {
    const id = s(c.funded_account_id).toLowerCase()
    if (!ids.has(id)) continue
    refParaConta.set(`site:${s(c.id).toLowerCase()}`, id)
    t2tPorConta.set(id, (t2tPorConta.get(id) ?? 0) + 1)
  }
  for (const c of e.auto) {
    const id = s(c.funded_account_id).toLowerCase()
    if (!ids.has(id)) continue
    refParaConta.set(`auto:${s(c.id).toLowerCase()}`, id)
    autoPorConta.set(id, (autoPorConta.get(id) ?? 0) + 1)
  }
  const contaDaRef = (ref: unknown, chave: unknown): string | null => {
    for (const v of [s(ref).toLowerCase(), s(chave).toLowerCase()]) {
      if (!v) continue
      const m = /^(?:funded|mtmfunded):([0-9a-f-]{36})$/.exec(v)
      if (m && ids.has(m[1])) return m[1]
      const x = refParaConta.get(v)
      if (x) return x
    }
    return null
  }

  // Rotas de cópia: origem = mestre de rota; destino = recebe cópia.
  const origens = new Map<string, { total: number; live: number; estrategias: Set<string> }>()
  const destinos = new Map<string, { total: number; estrategias: Set<string> }>()
  for (const r of e.rotas) {
    if (s(r.estado) === 'recusada') continue
    const viva = r.ativa === true && s(r.modo) === 'live'
    const est = s(r.estrategia_slug) ? nomeEstrategia(s(r.estrategia_slug), nomePorSlug) : s(r.rotulo)
    const o = contaDaRef(r.origem_ref, r.origem_chave)
    if (o) {
      const x = origens.get(o) ?? { total: 0, live: 0, estrategias: new Set<string>() }
      x.total++; if (viva) x.live++; if (est) x.estrategias.add(est)
      origens.set(o, x)
    }
    const d = contaDaRef(r.destino_ref, r.destino_chave)
    if (d) {
      const x = destinos.get(d) ?? { total: 0, estrategias: new Set<string>() }
      x.total++; if (est) x.estrategias.add(est)
      destinos.set(d, x)
    }
  }
  for (const [id, x] of origens) {
    const r = de(id)
    r.mestreDeRota = true
    r.rotasLive = x.live
    const ests = [...x.estrategias]
    r.ligacoes.push({
      tipo: 'mestre_rota',
      rotulo: `Mestre de rota · ${x.total}${x.live ? ` (${x.live} live)` : ''}`,
      detalhe: `Há ${plural(x.total, 'rota', 'rotas')} de cópia a copiar desta conta${x.live ? `, ${x.live} em LIVE` : ''}${ests.length ? ` — ${ests.join(', ')}` : ''}.`,
    })
  }
  for (const [id, x] of destinos) {
    const ests = [...x.estrategias]
    de(id).ligacoes.push({
      tipo: 'recebe_copia',
      rotulo: ests.length === 1 ? `Copia · ${ests[0]}` : `Recebe cópia · ${x.total}`,
      detalhe: `Recebe cópia por ${plural(x.total, 'rota', 'rotas')}${ests.length ? ` — ${ests.join(', ')}` : ''}.`,
    })
  }

  for (const [id, n] of t2tPorConta) de(id).ligacoes.push({ tipo: 't2t', rotulo: 'T2T / MTM Copy', detalhe: `Ligada no site (T2T / MTM Copy)${n > 1 ? ` — ${n} ligações` : ''}.` })
  for (const [id, n] of autoPorConta) de(id).ligacoes.push({ tipo: 'mtm_auto', rotulo: 'App MTM Auto', detalhe: `Ligada na app MTM Auto${n > 1 ? ` — ${n} contas` : ''}.` })

  for (const c of e.contas) {
    const slug = s(c.segue_estrategia)
    if (!slug) continue
    const nome = nomeEstrategia(slug, nomePorSlug)
    de(s(c.id).toLowerCase()).ligacoes.push({ tipo: 'segue', rotulo: `Segue · ${nome}`, detalhe: `Segue a estratégia ${nome}.` })
  }

  return out
}

/** Ordem de importância das etiquetas no ecrã: o que parte a cópia dos outros primeiro. */
const ORDEM: TipoLigacao[] = ['mestre_rota', 'mestre_estrategia', 'conta_estrategia', 'espelho', 'recebe_copia', 'segue', 't2t', 'mtm_auto']
export function ordenarLigacoes(xs: Ligacao[]): Ligacao[] {
  return [...xs].sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo))
}

/** As cores das etiquetas — família ouro/carvão, com o vermelho-âmbar para o que outros dependem. */
export const COR_LIGACAO: Record<TipoLigacao, string> = {
  mestre_rota: '#F59E0B',
  mestre_estrategia: '#E9C46A',
  conta_estrategia: '#D2A63C',
  espelho: '#D2A63C',
  recebe_copia: '#60A5FA',
  segue: '#D2A63C',
  t2t: '#34D399',
  mtm_auto: '#2DD4BF',
}

const SEM: ResumoLigacoes = { ligacoes: [], mestreDeRota: false, rotasLive: 0 }

/**
 * Lê as tabelas das ligações e devolve o resumo de cada conta pedida.
 * Uma tabela que falhe conta como vazia: as etiquetas são informação, não bloqueiam a lista.
 */
export async function lerLigacoesDasContas(
  db: SupabaseClient,
  contas: Array<{ id: string; segue_estrategia?: unknown }>,
): Promise<Map<string, ResumoLigacoes>> {
  if (!contas.length) return new Map()
  const linhas = async (q: PromiseLike<{ data: unknown }>) => {
    try { return ((await q).data ?? []) as L[] } catch { return [] as L[] }
  }
  const [mestres, providers, rotas, t2t, auto] = await Promise.all([
    linhas(db.from('mestres_estrategias').select('slug, conta_mestre_id, modo, provider_id').limit(200)),
    linhas(db.from('mtmauto_providers').select('id, slug, nome, funded_account_id, espelho_funded_account_id').limit(300)),
    linhas(db.from('copia_rotas').select('id, origem_ref, origem_chave, destino_ref, destino_chave, ativa, modo, estrategia_slug, rotulo, estado').limit(5000)),
    linhas(db.from('mtmcopy_connections').select('id, funded_account_id').not('funded_account_id', 'is', null).limit(5000)),
    linhas(db.from('mtmauto_accounts').select('id, funded_account_id').not('funded_account_id', 'is', null).limit(5000)),
  ])
  const m = ligacoesDasContas({ contas, mestres, providers, rotas, t2t, auto })
  const res = new Map<string, ResumoLigacoes>()
  for (const c of contas) {
    const r = m.get(String(c.id).toLowerCase()) ?? SEM
    res.set(String(c.id), { ...r, ligacoes: ordenarLigacoes(r.ligacoes) })
  }
  return res
}
