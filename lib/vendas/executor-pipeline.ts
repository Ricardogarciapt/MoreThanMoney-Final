/**
 * EXECUTOR DO PIPELINE — o que faltava para os negócios saírem de «lead» sozinhos, dentro da lei.
 *
 * ═══ O QUE SE MEDIU A 10/11/2026 ═══════════════════════════════════════════════════════════
 *
 * 4.117 de 4.125 negócios em «lead». Desses, 3.969 são `whatsapp_import` — uma lista de contactos
 * importada, só telefone, sem consentimento nenhum: NÃO se podem contactar por iniciativa (Lei
 * 41/2004 art. 13.º-A; regras da Meta). Este executor não lhes toca. O funil real são ~156.
 *
 * E nesses ~156 nada saía porque:
 *  · o follow-up do Telegram só olhava para `new/qualifying/routed`, e 57 dos 62 leads estão em
 *    `no_grupo`/`pedido_sinais` (corrigido no funil + opt-in de um toque, lib/telegram-optin.ts);
 *  · a passagem legal que aprova envios (`autoAprovarFilaSite`) só corria quando o AIOS do Mac a
 *    chamava — Mac desligado, nada saía. Agora corre aqui, no cron do servidor;
 *  · não havia seguimento por email para quem deu consentimento de email;
 *  · ninguém mexia o estado do negócio quando uma mensagem saía.
 *
 * ═══ A REGRA ═══════════════════════════════════════════════════════════════════════════════
 *
 * Nada sai por este ficheiro directamente. Ele ESCREVE rascunhos na fila (`aios_tasks`, kinds
 * `envio:*`) e chama a passagem legal de sempre (`autoAprovarFilaSite` → `decidirContacto` com a
 * evidência da base: exclusão global, consentimento por canal, soft opt-in, tectos diários). Só o
 * que ela marca «sai» sai. Interruptor: `site_settings.pipeline_executor.ligado`; `limite` é o
 * máximo de mensagens por corrida (por omissão 20). Desligado → não escreve nem envia nada.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHmac } from 'crypto'
import { KIND_ENVIO } from '@/lib/envios-aprovacao'
import { linkAssinado } from '@/lib/agentes/codigos'
import { AGENTE_DO_PASSO } from '@/lib/vendas/escada-followup'
import { NOME_FOUNDER, PRECO_FOUNDER, PRECO_PREMIUM } from '@/lib/escada-precos'
import { MIN_DEPOSIT } from '@/lib/broker/deposito-minimo'
import { porta } from '@/lib/escada-caminhos'

type Db = SupabaseClient

export const CHAVE_CONFIG = 'pipeline_executor'
export const MAX_TOQUES_EMAIL = 3
/** Dias entre toques de email: 1.º logo, 2.º 3 dias depois, 3.º 5 dias depois do 2.º. */
export const DIAS_ENTRE_TOQUES = [0, 3, 5] as const
/**
 * Variante «freebie GoldKiller» (23/11, pedido do Ricardo): quem pediu o GoldKiller grátis (cupão
 * FREEBIE, 30 dias, etiqueta `freebie-goldkiller` posta pela página /gratis/goldkiller) recebe os
 * mesmos 3 toques pela mesma fila e passagem legal, mas com texto sobre o scanner e ao ritmo do
 * acesso: 1.º 3 dias depois do pedido (o email de ativação já saiu), 2.º no dia ~12, 3.º no dia ~28.
 */
export const ETQ_FREEBIE_GOLDKILLER = 'freebie-goldkiller'
export const DIAS_FREEBIE_GOLDKILLER = [3, 9, 16] as const
export type VarianteSeguimento = 'padrao' | 'freebie-goldkiller'
export function varianteDoNegocio(etiquetas: string[] | null | undefined): VarianteSeguimento {
  return (etiquetas ?? []).includes(ETQ_FREEBIE_GOLDKILLER) ? 'freebie-goldkiller' : 'padrao'
}
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.morethanmoney.pt').replace(/\/$/, '')

// ── Puro ────────────────────────────────────────────────────────────────────────────────────

/** Assinatura do link de saída (sem login: quem recebe o email tem de conseguir sair num clique). */
export function assinaturaSaida(email: string): string {
  const seg = process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'mtm'
  return createHmac('sha256', seg).update(String(email).trim().toLowerCase()).digest('hex').slice(0, 24)
}

export function linkSaida(email: string): string {
  const e = String(email).trim().toLowerCase()
  return `${SITE}/api/sair?e=${encodeURIComponent(e)}&t=${assinaturaSaida(e)}`
}

/** O email de cada toque. Tom do framework: sem promessas de lucro, preço dito, saída em todos. */
export function emailDoToque(
  toque: number,
  primeiroNome: string | null,
  email: string,
  variante: VarianteSeguimento = 'padrao',
): { assunto: string; texto: string } {
  const ola = primeiroNome ? `Olá ${primeiroNome},` : 'Olá,'
  const membro = linkAssinado('/register?plan=premium', AGENTE_DO_PASSO.membro)
  const corretora = linkAssinado('/abrir-conta', AGENTE_DO_PASSO.corretora)
  // Degraus de entrada (pagamento único) para quem recusa a mensalidade — lib/escada-caminhos.ts.
  const ler = porta('entrada_ler')
  const desafio = porta('entrada_praticar')
  const rodape =
    `\n\n—\nRicardo Garcia · MoreThanMoney (morethanmoney.pt)\n` +
    `Conteúdo educativo, não constitui consultoria financeira. Resultados passados não garantem resultados futuros.\n` +
    `Recebes isto porque aceitaste receber novidades da MoreThanMoney. Para deixar de receber: ${linkSaida(email)}`
  if (variante === 'freebie-goldkiller') {
    const guia = `${SITE}/gratis/goldkiller`
    if (toque <= 1) {
      return {
        assunto: 'Como usar o GoldKiller em 15 minutos por dia',
        texto:
          `${ola}\n\nJá tens o GoldKiller no teu TradingView. A rotina que recomendamos é curta: abre o ouro (XAU/USD) ` +
          `no gráfico de 15 minutos, vê a zona que o scanner marca, espera pela confirmação e define o stop ANTES de entrar. ` +
          `Se não houver sinal claro, não há operação, e isso também é método.\n\nO guia que recebeste explica cada passo ` +
          `e continua disponível aqui: ${guia}\n\nDúvidas num gráfico? Responde a este email com um print.` + rodape,
      }
    }
    if (toque === 2) {
      return {
        assunto: 'O scanner é uma parte. O resto é gestão de risco',
        texto:
          `${ola}\n\nUma ferramenta marca o mapa; quem decide és tu. É por isso que os membros da MoreThanMoney têm mais do que ` +
          `o scanner: sessões ao vivo, as academias, a comunidade e cada sinal mostrado do início ao fim em pips.\n\n` +
          `No Premium (${PRECO_PREMIUM}) o GoldKiller e todos os scanners continuam ativos quando os teus 30 dias acabarem. Cancelas quando quiseres.\n\n` +
          `Conhece aqui: ${membro}` + rodape,
      }
    }
    return {
      assunto: 'O teu GoldKiller grátis está a acabar',
      texto:
        `${ola}\n\nFaltam poucos dias para o teu acesso de 30 dias ao GoldKiller terminar. Se quiseres mantê-lo, ` +
        `o Premium (${PRECO_PREMIUM}) inclui-o, com todos os scanners, a formação e a comunidade: ${membro}\n\n` +
        `Se preferires a rota da corretora, com a conta validada pagas só ${PRECO_FOUNDER} como ${NOME_FOUNDER}: ${corretora}\n\n` +
        `Se ainda não é altura de uma mensalidade: ${desafio.titulo}. ${desafio.texto} ${SITE}${desafio.href}\n\n` +
        `Não te volto a escrever sobre isto. Qualquer dúvida, é só responder.` + rodape,
    }
  }
  if (toque <= 1) {
    return {
      assunto: 'O próximo passo na MoreThanMoney',
      texto:
        `${ola}\n\nObrigado pelo interesse na MoreThanMoney. O caminho mais simples para começar é o Premium (${PRECO_PREMIUM}), com tudo incluído: ` +
        `formação, sessões ao vivo e a comunidade, com cada sinal mostrado do início ao fim em pips e percentagem.\n\n` +
        `Entras aqui: ${membro}\n\nSe tiveres dúvidas, responde a este email.` + rodape,
    }
  }
  if (toque === 2) {
    return {
      assunto: 'Tudo por 35 € com a tua conta na corretora',
      texto:
        `${ola}\n\nHá outro caminho: abrir a tua conta na PU Prime (corretora regulada) e depositar a partir de ${MIN_DEPOSIT} €. ` +
        `Com a conta validada e o saldo mantido, tens acesso a tudo como ${NOME_FOUNDER} por ${PRECO_FOUNDER}, mais Mentoria VIP. ` +
        `O dinheiro fica sempre na tua conta, em teu nome.\n\nAbres aqui: ${corretora}` + rodape,
    }
  }
  return {
    assunto: 'Fico por aqui',
    texto:
      `${ola}\n\nNão te volto a escrever sobre isto. Se um dia quiseres avançar, o Premium está em ${membro} ` +
      `e a rota da corretora em ${corretora}.\n\nSe ainda não é altura de uma mensalidade, há um primeiro passo de pagamento único: ` +
      `${ler.titulo} (${SITE}${ler.href}), ou ${desafio.titulo} (${SITE}${desafio.href}).\n\nQualquer dúvida, é só responder.` + rodape,
  }
}

/** Já é altura do toque `n` (1-based), dado quando saiu o anterior? */
export function toqueDevido(
  n: number,
  ultimoEnvioIso: string | null,
  agora = Date.now(),
  variante: VarianteSeguimento = 'padrao',
  criadoIso: string | null = null,
): boolean {
  if (n < 1 || n > MAX_TOQUES_EMAIL) return false
  const dias = variante === 'freebie-goldkiller' ? DIAS_FREEBIE_GOLDKILLER : DIAS_ENTRE_TOQUES
  if (n === 1) {
    if (variante === 'padrao') return true
    // Freebie: conta a partir do pedido; sem data conhecida não arrisca um toque cedo demais.
    if (!criadoIso) return false
    return agora - Date.parse(criadoIso) >= dias[0] * 86_400_000
  }
  if (!ultimoEnvioIso) return false
  return agora - Date.parse(ultimoEnvioIso) >= dias[n - 1] * 86_400_000
}

// ── Base de dados ───────────────────────────────────────────────────────────────────────────

export interface ConfigExecutor { ligado: boolean; limite: number }

export async function lerConfig(db: Db): Promise<ConfigExecutor> {
  try {
    const { data } = await db.from('site_settings').select('value').eq('key', CHAVE_CONFIG).maybeSingle()
    const v = (typeof data?.value === 'string' ? JSON.parse(data.value) : data?.value) ?? {}
    const limite = Number(v.limite)
    return { ligado: v.ligado === true, limite: Number.isFinite(limite) && limite > 0 ? Math.min(limite, 60) : 20 }
  } catch {
    return { ligado: false, limite: 0 }
  }
}

/**
 * Quem carregou no opt-in (ou escreveu ao bot) abriu a conversa: garante a linha em
 * `telegram_leads` e tira-a de `no_grupo`/`pedido_sinais`, para o follow-up a poder ver.
 */
export async function garantirConversaAberta(
  db: Db,
  chatId: string,
  from: { first_name?: string | null; username?: string | null } | null,
): Promise<void> {
  try {
    const { data } = await db.from('telegram_leads').select('chat_id, stage').eq('chat_id', chatId).maybeSingle()
    const agora = new Date().toISOString()
    if (!data) {
      await db.from('telegram_leads').insert({
        chat_id: chatId,
        first_name: from?.first_name ?? null,
        username: from?.username ?? null,
        stage: 'qualifying',
        source: 'optin-seguimento',
        message_count: 0,
        followup_count: 0,
        updated_at: agora,
      })
    } else if (['no_grupo', 'pedido_sinais', 'new'].includes(String((data as { stage: string | null }).stage ?? ''))) {
      await db.from('telegram_leads').update({ stage: 'qualifying', updated_at: agora }).eq('chat_id', chatId)
    }
  } catch (e) {
    console.error('[executor-pipeline] garantirConversaAberta', e)
  }
}

/** Emails com consentimento de email vivo (inclui a caixa do checkout/marketplace). */
async function emailsComConsentimento(db: Db): Promise<Set<string>> {
  const { data } = await db
    .from('captacao_consentimento')
    .select('email, canal, base_legal, retirado_em')
    .not('email', 'is', null)
    .limit(5000)
  const vivos = new Set<string>()
  const retirados = new Set<string>()
  for (const c of (data ?? []) as Array<{ email: string; canal: string | null; base_legal: string; retirado_em: string | null }>) {
    const e = String(c.email).trim().toLowerCase()
    if (c.retirado_em) retirados.add(e)
    else if (c.base_legal === 'consentimento' && ['email', 'checkout', 'marketplace'].includes(String(c.canal ?? ''))) vivos.add(e)
  }
  for (const e of retirados) vivos.delete(e)
  return vivos
}

/** Rascunhos de email de seguimento para negócios abertos cujo email consentiu. Nunca envia. */
export async function rascunharEmails(db: Db, max: number): Promise<number> {
  const consent = await emailsComConsentimento(db)
  if (!consent.size) return 0
  const { data: negocios } = await db
    .from('vendas_negocios')
    .select('id, nome, email, estado, etiquetas, criado_em')
    .in('estado', ['lead', 'contactado', 'qualificado'])
    .not('email', 'is', null)
    .limit(1000)
  const alvo = ((negocios ?? []) as Array<{
    id: string; nome: string | null; email: string; estado: string; etiquetas: string[] | null; criado_em: string | null
  }>)
    .filter((n) => consent.has(String(n.email).trim().toLowerCase()))
  if (!alvo.length) return 0

  const { data: tarefas } = await db
    .from('aios_tasks')
    .select('payload, status, enviado_em')
    .eq('kind', KIND_ENVIO.EMAIL_SEGUIMENTO)
    .in('payload->>negocio_id', alvo.map((n) => n.id))
  const historico = new Map<string, { toque: number; enviado_em: string | null; aberto: boolean }>()
  for (const t of (tarefas ?? []) as Array<{ payload: { negocio_id: string; toque: number }; status: string; enviado_em: string | null }>) {
    const h = historico.get(t.payload.negocio_id) ?? { toque: 0, enviado_em: null, aberto: false }
    if (['pendente', 'aprovado'].includes(t.status)) h.aberto = true
    if (t.status === 'enviado' && Number(t.payload.toque) > h.toque) { h.toque = Number(t.payload.toque); h.enviado_em = t.enviado_em }
    if (['rejeitado', 'falhou'].includes(t.status) && Number(t.payload.toque) > h.toque) h.toque = MAX_TOQUES_EMAIL // parou: não insiste
    historico.set(t.payload.negocio_id, h)
  }

  const { criarEnvioPorAprovar } = await import('@/lib/envios-fila')
  let criados = 0
  for (const n of alvo) {
    if (criados >= max) break
    const h = historico.get(n.id) ?? { toque: 0, enviado_em: null, aberto: false }
    if (h.aberto) continue
    const toque = h.toque + 1
    const variante = varianteDoNegocio(n.etiquetas)
    if (!toqueDevido(toque, h.enviado_em, Date.now(), variante, n.criado_em)) continue
    const email = String(n.email).trim().toLowerCase()
    const nome = (n.nome ?? '').split(' ')[0] || null
    const m = emailDoToque(toque, nome, email, variante)
    const r = await criarEnvioPorAprovar({
      kind: KIND_ENVIO.EMAIL_SEGUIMENTO,
      chave: `email-seguimento:${n.id}:${toque}`,
      titulo: `Email de seguimento · toque ${toque}/${MAX_TOQUES_EMAIL} · ${nome ?? email}`,
      detalhes: `Negócio em «${n.estado}» com consentimento de email. Assunto: ${m.assunto}\n\n${m.texto}`,
      payload: {
        email,
        assunto: m.assunto,
        texto: m.texto,
        link: `${SITE}/register?plan=premium`,
        origem: 'vendas_negocios',
        referencia: n.id,
        negocio_id: n.id,
        toque,
        variante,
        agente: AGENTE_DO_PASSO.membro,
        familia_oferta: 'formacao',
      } as never,
    })
    if (r.criado) criados++
  }
  return criados
}

/**
 * Negócios em «lead» a quem JÁ saiu uma mensagem (Telegram ou email) passam a «contactado», com o
 * evento no histórico. Só sobe de «lead»: nunca mexe num estado que uma pessoa já pôs.
 */
export async function sincronizarEstados(db: Db): Promise<number> {
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const { data: saidas } = await db
    .from('aios_tasks')
    .select('kind, payload')
    .like('kind', 'envio:%')
    .eq('status', 'enviado')
    .gte('enviado_em', desde)
    .limit(2000)
  const chats = new Set<string>()
  const emails = new Set<string>()
  for (const s of (saidas ?? []) as Array<{ kind: string; payload: Record<string, unknown> }>) {
    if (s.payload?.chat_id) chats.add(String(s.payload.chat_id))
    if (s.payload?.email) emails.add(String(s.payload.email).trim().toLowerCase())
  }
  const ors = [
    ...(chats.size ? [`telegram_id.in.(${[...chats].map((c) => `"${c.replace(/"/g, '')}"`).join(',')})`] : []),
    ...(emails.size ? [`email.in.(${[...emails].map((e) => `"${e.replace(/"/g, '')}"`).join(',')})`] : []),
  ]
  if (!ors.length) return 0
  const { data: negocios } = await db.from('vendas_negocios').select('id').eq('estado', 'lead').or(ors.join(',')).limit(500)
  let n = 0
  for (const x of (negocios ?? []) as Array<{ id: string }>) {
    const { data: mudou } = await db
      .from('vendas_negocios')
      .update({ estado: 'contactado', atualizado_em: new Date().toISOString() })
      .eq('id', x.id)
      .eq('estado', 'lead')
      .select('id')
    if (mudou?.length) {
      await db.from('vendas_negocio_eventos').insert({ negocio_id: x.id, de: 'lead', para: 'contactado', nota: 'executor do pipeline: mensagem de seguimento enviada' })
      n++
    }
  }
  return n
}

export interface ResultadoExecutor {
  ok: boolean
  ligado: boolean
  rascunhosTelegram: number
  rascunhosEmail: number
  enviados: number
  ficam: number
  contactados: number
  porDestino: Record<string, number>
  erros: string[]
  /** Reencontro no WhatsApp (`lib/whatsapp/reencontro.ts`), com interruptor próprio. */
  reencontro?: unknown
  /** Motor das 7 fases (`lib/vendas/funil-motor.ts`). */
  fases?: unknown
  fasesMarcadas?: number
}

export async function correrExecutor(db: Db): Promise<ResultadoExecutor> {
  const cfg = await lerConfig(db)
  const r: ResultadoExecutor = { ok: true, ligado: cfg.ligado, rascunhosTelegram: 0, rascunhosEmail: 0, enviados: 0, ficam: 0, contactados: 0, porDestino: {}, erros: [] }
  try {
    // Interruptor próprio (site_settings.whatsapp_reencontro): corre mesmo com o executor desligado.
    const { correrReencontro } = await import('@/lib/whatsapp/reencontro')
    r.reencontro = await correrReencontro(db)
  } catch (e) { r.erros.push(`reencontro: ${e instanceof Error ? e.message : String(e)}`) }
  if (!cfg.ligado) return r
  try {
    const { runLeadFollowups } = await import('@/lib/telegram-lead-followup')
    r.rascunhosTelegram = (await runLeadFollowups()).rascunhos
  } catch (e) { r.erros.push(`telegram: ${e instanceof Error ? e.message : String(e)}`) }
  try {
    r.rascunhosEmail = await rascunharEmails(db, cfg.limite)
  } catch (e) { r.erros.push(`email: ${e instanceof Error ? e.message : String(e)}`) }
  try {
    // 7 fases (21/11): classifica funil, marca recrutas e rascunha Edificação/Onboarding/Recrutador.
    const { correrFases } = await import('@/lib/vendas/funil-motor')
    r.fases = await correrFases(db, cfg.limite)
  } catch (e) { r.erros.push(`fases: ${e instanceof Error ? e.message : String(e)}`) }
  try {
    const { autoAprovarFilaSite } = await import('@/lib/envios-auto-aprovar')
    const a = await autoAprovarFilaSite(db, { quem: 'executor-pipeline', limite: cfg.limite })
    r.enviados = a.enviados
    r.ficam = a.ficam
    r.porDestino = a.porDestino
    r.erros.push(...a.erros)
  } catch (e) { r.erros.push(`aprovar: ${e instanceof Error ? e.message : String(e)}`) }
  try {
    r.contactados = await sincronizarEstados(db)
  } catch (e) { r.erros.push(`estados: ${e instanceof Error ? e.message : String(e)}`) }
  try {
    const { marcarFasesEnviadas } = await import('@/lib/vendas/funil-motor')
    r.fasesMarcadas = await marcarFasesEnviadas(db)
  } catch (e) { r.erros.push(`fases-marcar: ${e instanceof Error ? e.message : String(e)}`) }
  return r
}
