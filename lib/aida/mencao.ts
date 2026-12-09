/**
 * MENÇÕES A @aida (pedido do Ricardo, 24/11/2026).
 *
 * Um membro escreve «@aida» numa mensagem do canal geral e a AIDA responde logo a seguir,
 * como resposta a essa mensagem. Usa a cadeia de IA grátis e as mesmas regras da interação:
 * é IA quando lhe perguntam, não revela saldos nem números de desempenho, não promete lucros.
 * Só corre no canal geral (os chats de sinais ficam de fora). Erros são engolidos: nunca
 * afetam a publicação da mensagem do membro.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { chamarIAGratis } from '@/lib/ia/chamar'
import { resolveAidaUserId } from '@/lib/aida/perfil'
import { CANAL_BOM_DIA, notificarAida } from '@/lib/aida/bom-dia'
import { MARCA_INTERACAO, sistemaAidaPara } from '@/lib/aida/interacao'
import { idiomaDaMensagem, IDIOMA_CHAT_APP, NOME_IDIOMA, type IdiomaAida } from '@/lib/aida/idioma'
import { respostaDeAnalise } from '@/lib/aida/analise'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

const MENCAO_AIDA = /(^|\s)@aida\b/i

/**
 * Canais onde a AIDA ouve menções: todos, menos os de sinais (regra do Ricardo: não entra nos chats de sinais).
 * Puro.
 */
export function canalOuvidoPelaAida(channelSlug: string): boolean {
  return !!channelSlug && !channelSlug.toLowerCase().startsWith('sinais')
}

const RECURSO_AIDA: Record<IdiomaAida, (nome: string) => string> = {
  pt: (nome) => `Estou aqui, ${nome}. Diz-me o que precisas e tento ajudar-te.`,
  en: (nome) => `I'm here, ${nome}. Tell me what you need and I'll try to help.`,
  fr: (nome) => `Je suis là, ${nome}. Dis-moi ce dont tu as besoin et j'essaierai de t'aider.`,
  de: (nome) => `Ich bin da, ${nome}. Sag mir, was du brauchst, und ich versuche dir zu helfen.`,
  es: (nome) => `Aquí estoy, ${nome}. Dime qué necesitas y intentaré ayudarte.`,
}

/** Resposta de recurso quando a IA não tem nada a acrescentar: a AIDA nunca fica calada perante uma menção. Puro. */
export function respostaDeRecurso(nome: string, idioma: IdiomaAida = 'pt'): string {
  return RECURSO_AIDA[idioma](nome)
}

/** Verdadeiro se a mensagem menciona @aida. Puro. */
export function mencionaAida(texto: string | null | undefined): boolean {
  return !!texto && MENCAO_AIDA.test(texto)
}

/** Pergunta que a AIDA recebe: a mensagem do membro, com o contexto recente. Puro. */
export function pedidoDeMencao(nome: string, texto: string, recentes: { content: string | null }[], idioma: IdiomaAida = 'pt'): string {
  const contexto = recentes
    .slice()
    .reverse()
    .map((m) => `- ${String(m.content ?? '').slice(0, 200)}`)
    .join('\n')
  const base = `Contexto recente do canal geral:\n${contexto || '(sem mensagens recentes)'}\n\n${nome} escreveu-te diretamente:\n"${texto.slice(0, 800)}"`
  if (idioma !== 'pt') {
    return `${base}\n\nReply to ${nome} in ${NOME_IDIOMA[idioma]}, at most 2 sentences. Do not stay silent: this question is for you.`
  }
  return `${base}\n\nResponde a ${nome} em 2 frases no máximo. Não fiques em silêncio: esta pergunta é para ti.`
}

/**
 * Responde a uma menção. Chamada depois de a mensagem do membro estar guardada.
 * Devolve o estado para o registo; nunca lança.
 */
export async function responderMencaoAida(
  db: SupabaseClient,
  p: { channelSlug: string; texto: string; nome: string; messageId: string; userId: string },
): Promise<{ estado: string; erro?: string }> {
  const resultado = await responderMencaoAidaInterno(db, p)
  console.log('[aida-mencao]', JSON.stringify({ canal: p.channelSlug, msg: p.messageId, ...resultado }))
  if (resultado.estado === 'erro') console.error('[aida-mencao] falhou:', resultado.erro)
  return resultado
}

async function responderMencaoAidaInterno(
  db: SupabaseClient,
  p: { channelSlug: string; texto: string; nome: string; messageId: string; userId: string },
): Promise<{ estado: string; erro?: string }> {
  // Escrita com a chave de serviço: o cliente do membro é barrado pela regra de INSERT (user_id tem de ser o do próprio).
  const escrita = getSupabaseAdmin()
  try {
    if (!canalOuvidoPelaAida(p.channelSlug)) return { estado: 'canal_fora' }
    if (!mencionaAida(p.texto)) return { estado: 'sem_mencao' }

    const { data: recentes } = await db
      .from('chat_messages')
      .select('content')
      .eq('channel_slug', p.channelSlug)
      .order('created_at', { ascending: false })
      .limit(8)

    // Pedido de análise técnica, preço ou DCA: resposta com números reais (lib/aida/analise).
    const analise = await respostaDeAnalise(p.texto, p.nome)
    if (analise) {
      const aidaId0 = await resolveAidaUserId(escrita)
      const { data: m0, error: e0 } = await escrita.from('chat_messages').insert({
        channel_slug: p.channelSlug,
        user_id: aidaId0,
        content: `${MARCA_INTERACAO}${analise.slice(0, 1200)}`,
        image_url: null,
        link_url: null,
        link_preview: null,
        message_type: 'text',
        reply_to_id: p.messageId,
      }).select('id').single()
      if (e0) return { estado: 'erro', erro: e0.message }
      if (p.channelSlug === CANAL_BOM_DIA) await notificarAida(m0?.id, 'AIDA', 'Leitura respondida no canal geral', aidaId0)
      return { estado: 'analise' }
    }

    // Menções na app respondem sempre em português (regra do Ricardo, 7/12).
    const idioma: IdiomaAida = IDIOMA_CHAT_APP
    const resposta = await chamarIAGratis({
      sistema: sistemaAidaPara(idioma),
      mensagens: [{ role: 'user', content: pedidoDeMencao(p.nome, p.texto, recentes ?? [], idioma) }],
      maxTokens: 160,
      temperatura: 0.7,
      tarefa: 'aida-mencao',
      preferencia: 'rapido',
    })

    // Uma menção nunca fica sem resposta: se a IA devolver silêncio ou vazio, responde o recurso.
    const gerado = resposta.texto.trim()
    const texto = !gerado || gerado === 'SILENCIO' ? respostaDeRecurso(p.nome, idioma) : gerado

    const aidaId = await resolveAidaUserId(escrita)
    const { data: msg, error } = await escrita.from('chat_messages').insert({
      channel_slug: p.channelSlug,
      user_id: aidaId,
      content: `${MARCA_INTERACAO}${texto.slice(0, 600)}`,
      image_url: null,
      link_url: null,
      link_preview: null,
      message_type: 'text',
      reply_to_id: p.messageId,
    }).select('id').single()
    if (error) return { estado: 'erro', erro: error.message }
    if (p.channelSlug === CANAL_BOM_DIA) await notificarAida(msg?.id, 'AIDA', texto.slice(0, 140), aidaId)
    return { estado: 'respondeu' }
  } catch (e) {
    return { estado: 'erro', erro: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * Resposta da AIDA a uma menção vinda do Telegram (grupos MTM Chat e MTM System). Sem histórico do
 * grupo: responde à mensagem com o que ela diz. Nunca lança e nunca fica em silêncio.
 */
export async function gerarRespostaMencaoAidaTelegram(nome: string, texto: string): Promise<string> {
  try {
    const analise = await respostaDeAnalise(texto, nome)
    if (analise) return analise.slice(0, 1200)
    const idioma = idiomaDaMensagem(texto)
    const resposta = await chamarIAGratis({
      sistema: sistemaAidaPara(idioma),
      mensagens: [{ role: 'user', content: pedidoDeMencao(nome, texto, [], idioma) }],
      maxTokens: 160,
      temperatura: 0.7,
      tarefa: 'aida-mencao-telegram',
      preferencia: 'rapido',
    })
    const gerado = resposta.texto.trim()
    return !gerado || gerado === 'SILENCIO' ? respostaDeRecurso(nome, idioma) : gerado.slice(0, 600)
  } catch {
    return respostaDeRecurso(nome, idiomaDaMensagem(texto))
  }
}

/**
 * Rede de segurança (cron a cada 15 min): procura menções a @aida das últimas 84 h em canais ouvidos
 * que ainda não têm resposta da AIDA (reply_to_id) e responde-lhes. Máximo de 5 por corrida.
 */
export async function repararMencoesAida(db: SupabaseClient): Promise<{ encontradas: number; respondidas: number }> {
  const desde = new Date(Date.now() - 84 * 3_600_000).toISOString()
  const { data: mencoes } = await db
    .from('chat_messages')
    .select('id, channel_slug, content, user_id')
    .ilike('content', '%@aida%')
    .gte('created_at', desde)
    .order('created_at', { ascending: true })
    .limit(50)
  const candidatas = (mencoes ?? []).filter((m) => canalOuvidoPelaAida(m.channel_slug) && mencionaAida(m.content))
  if (!candidatas.length) return { encontradas: 0, respondidas: 0 }

  const { data: respostas } = await db
    .from('chat_messages')
    .select('reply_to_id')
    .in('reply_to_id', candidatas.map((m) => m.id))
  const jaRespondidas = new Set((respostas ?? []).map((r) => r.reply_to_id))
  const pendentes = candidatas.filter((m) => !jaRespondidas.has(m.id)).slice(0, 5)

  let respondidas = 0
  for (const m of pendentes) {
    const { data: autor } = await db.from('profiles').select('full_name').eq('id', m.user_id).maybeSingle()
    const r = await responderMencaoAida(db, {
      channelSlug: m.channel_slug,
      texto: m.content ?? '',
      nome: autor?.full_name || 'Membro',
      messageId: m.id,
      userId: m.user_id,
    })
    if (r.estado === 'respondeu' || r.estado === 'analise') respondidas++
  }
  return { encontradas: pendentes.length, respondidas }
}
