/**
 * AGENTE EXTERNO NO BACK-OFFICE (23/12/2026) — o muse (ou outro agente com o conector) trabalha o
 * pipeline como PROSPECTOR, SETTER ou CLOSER.
 *
 * NÃO HÁ REGRAS NOVAS AQUI. O agente externo entra na pele de um dos agentes de vendas que já existem
 * (AG-PROSPECTOR, AG-SETTER, AG-CLOSER em `agentes_equipa`) e passa pelas MESMAS portas:
 *  · acções no pipeline → `executarAccaoPipeline` (catálogo fechado, sem apagar, sem «ganho»,
 *    negócio de um humano = só notas, tecto diário, tudo registado em vendas_agentes_accoes);
 *  · contactar → `decidirContacto` (exclusão global, base legal, tectos por canal, registo em
 *    agentes_envios). Só sai quando a lei deixa; senão fica em rascunho para uma pessoa enviar.
 * O envio em si é o mesmo do modal «Contactar» das pessoas (lib/backoffice-enviar-casa.ts).
 *
 * Cada acção leva `via: 'muse'` no pedido registado, para se distinguir do motor do Mac.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { executarAccaoPipeline, retratoPipeline } from '@/lib/agentes/pipeline-agentes-db'
import { ACCOES_PIPELINE, COLUNAS_HUMANAS } from '@/lib/agentes/pipeline-agentes'
import {
  contarHoje, decidirContacto, juntarEvidencia, registarEnvio, TECTOS_PADRAO,
  type Familia, type PedidoContacto, type Tectos,
} from '@/lib/agentes/contacto-inicial'
import type { TipoEnvio } from '@/lib/envios-aprovacao'
import { lerConfigOs, tectosContactoDb } from '@/lib/agentes/os/os-db'
import { ehCanalDeContacto, textoParaEnvio, CONTA_DA_CASA } from '@/lib/backoffice-contacto'
import { comentarioRecenteIG, enviarPelaCasa } from '@/lib/backoffice-enviar-casa'
import { ehUuid } from '@/lib/backoffice-negocios'

export const PAPEIS_DO_AGENTE_EXTERNO = ['prospector', 'setter', 'closer'] as const
export type PapelExterno = (typeof PAPEIS_DO_AGENTE_EXTERNO)[number]
const CODIGO: Record<PapelExterno, string> = { prospector: 'AG-PROSPECTOR', setter: 'AG-SETTER', closer: 'AG-CLOSER' }
export const VIA = 'muse'
/** Sem tecto diário de acções no pipeline para o muse (Ricardo, 23/12). Os tectos de MENSAGENS por canal mantêm-se. */
const SEM_TECTO = { semTecto: true }

export class ErroAgente extends Error {}

function papelDe(v: unknown): PapelExterno {
  const p = String(v ?? 'setter').trim().toLowerCase()
  if (!(PAPEIS_DO_AGENTE_EXTERNO as readonly string[]).includes(p)) {
    throw new ErroAgente(`«como» tem de ser: ${PAPEIS_DO_AGENTE_EXTERNO.join(', ')}.`)
  }
  return p as PapelExterno
}

export async function agenteDoPapel(db: SupabaseClient, como: unknown): Promise<{ id: string; papel: PapelExterno }> {
  const papel = papelDe(como)
  const { data } = await db.from('agentes_equipa').select('id, estado').eq('chave_receita', CODIGO[papel]).maybeSingle()
  if (!data) throw new ErroAgente(`O agente ${CODIGO[papel]} não existe na equipa.`)
  return { id: String(data.id), papel }
}

const COLS_FICHA =
  'id, nome, email, telefone, telegram_id, telegram_username, instagram_handle, estado, origem, interesse, pack_previsto, funil, nota, etiquetas, idioma, pais, agente_id, agente_pontuacao, agente_qualificacao, prospector_id, setter_id, closer_id, team_leader_id, afiliado_id, criado_em, atualizado_em'

/** Retrato do pipeline para o papel: os meus negócios, a bolsa, tarefas, tecto do dia. */
export async function retrato(db: SupabaseClient, args: Record<string, unknown>) {
  const ag = await agenteDoPapel(db, args.como)
  return { como: ag.papel, ...(await retratoPipeline(db, ag.id, { diasParado: Number(args.dias_parado) })) }
}

/** Procurar negócios por nome, @instagram, email ou telefone (e/ou etapa). */
export async function procurar(db: SupabaseClient, args: Record<string, unknown>) {
  const t = String(args.texto ?? '').trim().replace(/[%,()]/g, ' ').slice(0, 80)
  const limite = Math.max(1, Math.min(50, Number(args.limite) || 20))
  let q = db
    .from('vendas_negocios')
    .select('id, nome, estado, origem, instagram_handle, email, telefone, etiquetas, agente_id, prospector_id, setter_id, closer_id, atualizado_em')
    .order('atualizado_em', { ascending: false })
    .limit(limite)
  if (t) {
    const h = t.replace(/^@/, '')
    q = q.or(`nome.ilike.%${t}%,instagram_handle.ilike.%${h}%,email.ilike.%${t}%,telefone.ilike.%${t}%`)
  }
  if (typeof args.estado === 'string' && args.estado) q = q.eq('estado', args.estado)
  if (typeof args.etiqueta === 'string' && args.etiqueta) q = q.contains('etiquetas', [args.etiqueta])
  if (args.so_bolsa === true) {
    q = q.is('agente_id', null)
    for (const c of COLUNAS_HUMANAS) q = q.is(c, null)
  }
  const { data, error } = await q
  if (error) throw new ErroAgente(error.message)
  return (data ?? []).map((n) => {
    const r = n as Record<string, unknown>
    return {
      id: r.id, nome: r.nome, estado: r.estado, origem: r.origem, instagram: r.instagram_handle,
      tem_email: Boolean(r.email), tem_telefone: Boolean(r.telefone), etiquetas: r.etiquetas,
      de_humano: COLUNAS_HUMANAS.some((c) => r[c]), com_agente: Boolean(r.agente_id), atualizado_em: r.atualizado_em,
    }
  })
}

/** A ficha de um negócio: dados, histórico recente e tarefas abertas. */
export async function ficha(db: SupabaseClient, args: Record<string, unknown>) {
  if (!ehUuid(args.negocio_id)) throw new ErroAgente('negocio_id inválido.')
  const id = args.negocio_id
  const [n, ev, tf] = await Promise.all([
    db.from('vendas_negocios').select(COLS_FICHA).eq('id', id).maybeSingle(),
    db.from('vendas_negocio_eventos').select('de, para, nota, criado_em, agente_id').eq('negocio_id', id).order('criado_em', { ascending: false }).limit(20),
    db.from('vendas_tarefas').select('id, titulo, prazo, estado, agente_id, responsavel_id').eq('negocio_id', id).eq('estado', 'aberta').limit(20),
  ])
  if (n.error) throw new ErroAgente(n.error.message)
  if (!n.data) throw new ErroAgente('Negócio não encontrado.')
  const r = n.data as unknown as Record<string, unknown>
  return {
    negocio: { ...r, de_humano: COLUNAS_HUMANAS.some((c) => r[c]) },
    historico: ev.data ?? [],
    tarefas_abertas: tf.data ?? [],
  }
}

/** Uma acção do catálogo fechado do pipeline. */
export async function accao(db: SupabaseClient, args: Record<string, unknown>) {
  const ag = await agenteDoPapel(db, args.como)
  const { como: _como, ...resto } = args
  void _como
  const r = await executarAccaoPipeline(db, ag.id, { ...resto, via: VIA }, SEM_TECTO)
  return { como: ag.papel, ...r }
}

/**
 * Contactar uma pessoa do pipeline pelas contas da casa — se a lei deixar.
 * Sai: envia, regista no histórico, e um lead passa a «contactado».
 * Não sai (fila): fica um rascunho no negócio para uma pessoa enviar. Bloqueado: diz porquê.
 */
export async function contactar(db: SupabaseClient, args: Record<string, unknown>) {
  const ag = await agenteDoPapel(db, args.como)
  if (!ehUuid(args.negocio_id)) throw new ErroAgente('negocio_id inválido.')
  if (!ehCanalDeContacto(args.canal)) throw new ErroAgente('Canal: whatsapp, email, telegram ou instagram.')
  const canal = args.canal
  const texto = textoParaEnvio(args.texto)
  if (!texto) throw new ErroAgente('A mensagem está vazia.')

  const { data: n, error } = await db.from('vendas_negocios').select(COLS_FICHA).eq('id', args.negocio_id).maybeSingle()
  if (error) throw new ErroAgente(error.message)
  if (!n) throw new ErroAgente('Negócio não encontrado.')
  const neg = n as unknown as Record<string, unknown>
  if (COLUNAS_HUMANAS.some((c) => neg[c])) {
    throw new ErroAgente('Este negócio é de uma pessoa da equipa: o agente só deixa notas (acção «nota»).')
  }
  if (neg.agente_id && neg.agente_id !== ag.id) throw new ErroAgente('Este negócio está com outro agente.')

  // Destino e «quem iniciou» lidos da base, nunca do pedido.
  let destino = ''
  let iniciou = false
  let tipoResposta: TipoEnvio | null = null
  if (canal === 'whatsapp') {
    destino = String(neg.telefone ?? '')
    if (destino) {
      const desde = new Date(Date.now() - 24 * 3_600_000).toISOString()
      const { data } = await db.from('whatsapp_mensagens').select('id').eq('telefone', destino).eq('direcao', 'entrada').gte('criado_em', desde).limit(1)
      iniciou = (data ?? []).length > 0
      if (iniciou) tipoResposta = 'resposta_a_mensagem'
    }
  } else if (canal === 'telegram') {
    destino = String(neg.telegram_id ?? '')
    if (destino) {
      const { data } = await db.from('telegram_leads').select('message_count').eq('chat_id', destino).maybeSingle()
      iniciou = Number((data as { message_count?: number } | null)?.message_count ?? 0) > 0
      if (iniciou) tipoResposta = 'resposta_a_mensagem'
    }
  } else if (canal === 'email') {
    destino = String(neg.email ?? '')
  } else {
    destino = String(neg.instagram_handle ?? '').replace(/^@/, '')
    // Responder em privado a quem comentou nos últimos 7 dias é responder a quem iniciou.
    if (destino && (await comentarioRecenteIG(db, destino))) {
      iniciou = true
      tipoResposta = 'dm_ao_comentador'
    }
  }
  if (!destino) throw new ErroAgente(`Este negócio não tem contacto de ${canal}.`)

  const p: PedidoContacto = {
    canal,
    destino,
    texto,
    familiaOferta: (args.familia_oferta as Familia) ?? null,
    tipoResposta,
    natureza: args.natureza === 'servico' ? 'servico' : null,
  }
  const ev = await juntarEvidencia(db, p, { iniciou })
  const usados = await contarHoje(db, ag.id, canal)
  if (!usados) throw new ErroAgente('Não se leu o registo de envios de hoje — o tecto não se pode verificar, por isso não sai.')
  const { data: cfg } = await db.from('site_settings').select('value').eq('key', 'agentes_motor').maybeSingle()
  const ct = ((cfg?.value ?? {}) as { contacto_tectos?: { por_agente_dia?: number; por_canal_dia?: Tectos['porCanalDia'] } }).contacto_tectos
  let tectos: Tectos = ct ? { porAgenteDia: Number(ct.por_agente_dia ?? TECTOS_PADRAO.porAgenteDia), porCanalDia: ct.por_canal_dia ?? TECTOS_PADRAO.porCanalDia } : TECTOS_PADRAO
  if ((await lerConfigOs(db)).ligado) {
    const t = await tectosContactoDb(db, ag.id)
    tectos = { porAgenteDia: t.porAgenteDia, porCanalDia: t.porCanalDia }
  }
  const d = decidirContacto(p, ev, usados, tectos)
  const reg = await registarEnvio(db, ag.id, p, d, false)

  if (!d.pode || !reg.ok) {
    const porque = !reg.ok ? `Registo da base legal falhou (${reg.erro}) — não sai sem registo.` : d.porque
    // Fica o texto no negócio, para uma pessoa decidir e enviar. Bloqueado pela lei não deixa rascunho.
    let rascunho: unknown = null
    if (d.destino !== 'bloqueado' || !reg.ok) {
      rascunho = await executarAccaoPipeline(db, ag.id, {
        accao: 'rascunho_mensagem', negocio_id: neg.id, canal, texto, via: VIA,
      }, SEM_TECTO)
    }
    return { como: ag.papel, enviado: false, decisao: d.destino, porque, rascunho }
  }

  let envio
  try {
    envio = await enviarPelaCasa(db, neg, canal, texto)
  } catch (e) {
    envio = { ok: false, detalhe: e instanceof Error ? e.message : 'Falha no envio.' }
  }
  if (!envio.ok) return { como: ag.papel, enviado: false, decisao: 'falhou', porque: envio.detalhe }

  // Histórico + lead → contactado (pelo catálogo, para ficar no registo do agente).
  await executarAccaoPipeline(db, ag.id, {
    accao: 'registar_actividade', negocio_id: neg.id, tipo: 'contacto_tentado', via: VIA,
    texto: `Mensagem enviada por ${canal} pela conta da casa (${CONTA_DA_CASA[canal]}), base ${d.base}: ${texto.slice(0, 500)}`,
  }, SEM_TECTO)
  let etapa: unknown = null
  if (neg.estado === 'lead') {
    if (!neg.agente_id) await executarAccaoPipeline(db, ag.id, { accao: 'assumir', negocio_id: neg.id, via: VIA }, SEM_TECTO)
    etapa = await executarAccaoPipeline(db, ag.id, { accao: 'mudar_etapa', negocio_id: neg.id, para: 'contactado', nota: `Primeira mensagem por ${canal}.`, via: VIA }, SEM_TECTO)
  }
  return { como: ag.papel, enviado: true, base: d.base, detalhe: envio.detalhe, etapa }
}

export const CATALOGO_ACCOES = ACCOES_PIPELINE
