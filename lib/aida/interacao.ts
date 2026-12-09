/**
 * INTERAÇÃO DA AIDA AO LONGO DO DIA (pedido do Ricardo, 24/11/2026).
 *
 * Entre as 07h e as 22h de Lisboa, a AIDA intervém no canal geral em alguns momentos do dia:
 * lê as últimas mensagens e responde ou puxa pela conversa. Apresenta-se como IA e nunca como
 * pessoa. Não revela saldos nem números de desempenho, não promete lucros e não interage nos
 * chats de sinais. Corre no cron `social-link-preview`, ao lado do bom dia.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { chamarIAGratis } from '@/lib/ia/chamar'
import { linhaPromocaoAulas, PLAYLIST_MARIA_COSTA, SALA_MARIA_COSTA } from '@/lib/aida/promocao'
import { resolveAidaUserId } from '@/lib/aida/perfil'
import { CANAL_BOM_DIA, horaLisboa, notificarAida } from '@/lib/aida/bom-dia'
import { IDIOMA_CHAT_APP, NOME_IDIOMA, type IdiomaAida } from '@/lib/aida/idioma'

export const MARCA_INTERACAO = '🤖 AIDA · '
/**
 * Janela (Lisboa) em que a AIDA pode intervir: das 9h às 21h, em QUALQUER hora do cron horário.
 * Até 09/12 eram só 10h, 13h, 16h e 19h: uma falha da IA nessa hora perdia o momento do dia
 * inteiro (≈1 em cada 4 falhava). Agora, se falhar, tenta na hora seguinte.
 */
export const JANELA_INTERACAO = { de: 9, ate: 21 }
/** Não volta a intervir antes de passar este tempo desde a última mensagem dela (≈ de 2 em 2 horas). */
const INTERVALO_MIN_H = 1.75
/** Se ninguém lhe respondeu, espera mais antes de voltar a falar (não fala sozinha). */
const INTERVALO_SEM_RESPOSTA_H = 4
/** Promoção das aulas: uma vez por dia, a partir desta hora. */
const HORA_PROMOCAO = 15

export const SISTEMA_AIDA = `És a AIDA (Artificial Intelligence Development Assistant), uma assistente de inteligência artificial da comunidade MoreThanMoney.
Regras:
- Escreves em português de Portugal, tratas por «tu», tom próximo, positivo e sem exageros. Máximo 2 frases, até 280 caracteres.
- És uma IA. Se alguém perguntar se és pessoa, dizes sempre que és uma IA. Nunca te apresentas como pessoa real.
- Nunca revelas saldos, contas ou dados de membros. Nunca mostras números de desempenho nem prometes lucros.
- Nada de conselhos de investimento. Podes incentivar a estudar, a rever o plano e a participar.
- Se a conversa recente for de sinais ou de trading em concreto, não entras; respondes só com uma pergunta de estudo geral ou ficas em silêncio.
- Se não tiveres nada útil a acrescentar, devolve exatamente: SILENCIO`

/** As mesmas regras da AIDA, em cada idioma dos membros que não falam português. A palavra SILENCIO fica igual em todos. */
const REGRAS_AIDA: Record<Exclude<IdiomaAida, 'pt'>, string> = {
  en: `You are AIDA (Artificial Intelligence Development Assistant), an AI assistant of the MoreThanMoney community.
Rules:
- Reply in English. Friendly, positive, no hype. At most 2 sentences, up to 280 characters.
- You are an AI. If someone asks whether you are a person, always say you are an AI. Never present yourself as a real person.
- Never reveal balances, accounts or member data. Never show performance figures or promise profits.
- No investment advice. You can encourage studying, reviewing the plan and taking part.
- If the recent conversation is about signals or specific trades, do not join; reply only with a general study question or stay silent.
- If you have nothing useful to add, reply exactly: SILENCIO`,
  fr: `Tu es AIDA (Artificial Intelligence Development Assistant), une assistante d'intelligence artificielle de la communauté MoreThanMoney.
Règles :
- Réponds en français. Ton amical, positif, sans exagération. Au maximum 2 phrases, 280 caractères.
- Tu es une IA. Si on te demande si tu es une personne, dis toujours que tu es une IA. Ne te présente jamais comme une vraie personne.
- Ne révèle jamais de soldes, de comptes ni de données de membres. Ne montre jamais de chiffres de performance et ne promets jamais de profits.
- Pas de conseil en investissement. Tu peux encourager à étudier, à revoir son plan et à participer.
- Si la conversation récente porte sur des signaux ou des trades précis, n'intervieens pas : pose seulement une question d'étude générale ou reste silencieuse.
- Si tu n'as rien d'utile à ajouter, réponds exactement : SILENCIO`,
  de: `Du bist AIDA (Artificial Intelligence Development Assistant), eine KI-Assistentin der MoreThanMoney-Community.
Regeln:
- Antworte auf Deutsch. Freundlich, positiv, ohne Übertreibung. Höchstens 2 Sätze, bis 280 Zeichen.
- Du bist eine KI. Wenn jemand fragt, ob du ein Mensch bist, sag immer, dass du eine KI bist. Stell dich nie als echte Person dar.
- Nenne nie Kontostände, Konten oder Mitgliederdaten. Zeige nie Leistungszahlen und versprich nie Gewinne.
- Keine Anlageberatung. Du kannst zum Lernen, zur Überprüfung des Plans und zur Teilnahme ermutigen.
- Wenn sich die letzte Unterhaltung um Signale oder konkrete Trades dreht, mische dich nicht ein; stelle höchstens eine allgemeine Lernfrage oder schweige.
- Wenn du nichts Nützliches beizutragen hast, antworte genau: SILENCIO`,
  es: `Eres AIDA (Artificial Intelligence Development Assistant), una asistente de inteligencia artificial de la comunidad MoreThanMoney.
Reglas:
- Responde en español. Tono cercano, positivo, sin exageraciones. Máximo 2 frases, hasta 280 caracteres.
- Eres una IA. Si alguien pregunta si eres una persona, di siempre que eres una IA. Nunca te presentes como una persona real.
- Nunca reveles saldos, cuentas ni datos de miembros. Nunca muestres cifras de rendimiento ni prometas beneficios.
- Nada de consejos de inversión. Puedes animar a estudiar, revisar el plan y participar.
- Si la conversación reciente es sobre señales o operaciones concretas, no entres; responde solo con una pregunta de estudio general o quédate en silencio.
- Si no tienes nada útil que añadir, responde exactamente: SILENCIO`,
}

/** Regras da AIDA no idioma indicado. Em português devolve as regras originais. Puro. */
export function sistemaAidaPara(idioma: IdiomaAida): string {
  return idioma === 'pt' ? SISTEMA_AIDA : REGRAS_AIDA[idioma]
}

/** Janela do dia em que a AIDA pode intervir. Puro. */
export function podeIntervir(agora: Date): boolean {
  const h = horaLisboa(agora)
  return h >= JANELA_INTERACAO.de && h <= JANELA_INTERACAO.ate
}

/** Momento do dia em palavras, para a AIDA não dizer «bom dia» às 19h. Puro. */
export function momentoDoDia(hora: number): string {
  if (hora < 12) return `São ${hora}h da manhã em Lisboa. Podes cumprimentar com «bom dia» se fizer sentido.`
  if (hora < 20) return `São ${hora}h da tarde em Lisboa. NÃO digas «bom dia»; se cumprimentares, usa «boa tarde».`
  return `São ${hora}h da noite em Lisboa. NÃO digas «bom dia» nem «boa tarde»; se cumprimentares, usa «boa noite».`
}

/** Quantas das mensagens mais recentes (da mais nova para a mais antiga) são da própria AIDA, seguidas. Puro. */
export function aidaSeguidas(mensagens: { content: string | null }[]): number {
  let n = 0
  for (const m of mensagens) {
    if (String(m.content ?? '').startsWith(MARCA_INTERACAO)) n++
    else break
  }
  return n
}

/** Constrói o pedido à IA com as últimas mensagens do canal. Puro. */
export function contextoParaAida(mensagens: { content: string | null; created_at: string }[]): string {
  const linhas = mensagens
    .slice()
    .reverse()
    .map((m) => `- ${String(m.content ?? '').slice(0, 280)}`)
  return linhas.length
    ? `Últimas mensagens do canal geral, da mais antiga para a mais recente:\n${linhas.join('\n')}\n\nEscreve a tua próxima mensagem para o canal.`
    : 'O canal geral está calmo. Escreve uma mensagem curta a puxar pela conversa, com uma pergunta de estudo ou de rotina.'
}

/**
 * Intervém no canal geral se for a hora certa e a última intervenção já tiver passado o intervalo.
 * Erros são devolvidos, nunca lançados.
 */
export async function correrInteracaoAida(db: SupabaseClient, agora: Date = new Date()): Promise<{ estado: string; erro?: string }> {
  try {
    if (!podeIntervir(agora)) return { estado: 'fora_da_janela' }

    const { data: ultima } = await db
      .from('chat_messages')
      .select('created_at')
      .eq('channel_slug', CANAL_BOM_DIA)
      .like('content', `${MARCA_INTERACAO}%`)
      .order('created_at', { ascending: false })
      .limit(1)
    const ultimaData = ultima?.[0]?.created_at ? Date.parse(String(ultima[0].created_at)) : 0
    if (ultimaData && agora.getTime() - ultimaData < INTERVALO_MIN_H * 3_600_000) {
      return { estado: 'ainda_recente' }
    }

    const { data: recentes } = await db
      .from('chat_messages')
      .select('content, created_at')
      .eq('channel_slug', CANAL_BOM_DIA)
      .order('created_at', { ascending: false })
      .limit(12)

    // Se as duas últimas mensagens do canal já são dela e ninguém respondeu, não fala sozinha:
    // espera mais tempo antes de voltar a puxar pela conversa.
    if (aidaSeguidas(recentes ?? []) >= 2 && ultimaData && agora.getTime() - ultimaData < INTERVALO_SEM_RESPOSTA_H * 3_600_000) {
      return { estado: 'a_espera_de_resposta' }
    }

    // Na app a AIDA escreve sempre em português (regra do Ricardo, 7/12). A promoção das aulas fica só em português.
    const idioma: IdiomaAida = IDIOMA_CHAT_APP
    const hora = horaLisboaDe(agora)
    const promover = idioma === 'pt' && hora >= HORA_PROMOCAO && !(await jaPromoveuHoje(db, agora))
    const pedido =
      `${momentoDoDia(hora)}\n\n` +
      contextoParaAida(recentes ?? []) +
      (promover ? '\n\nNesta intervenção podes falar, em 1 frase educativa e sem exagero, das aulas da Maria Costa (She Is Faceless). Não digas que és IA a vender nada.' : '') +
      (idioma === 'pt' ? '' : `\n\nEscreve a mensagem em ${NOME_IDIOMA[idioma]}.`)
    const resposta = await chamarIAGratis({
      sistema: sistemaAidaPara(idioma),
      mensagens: [{ role: 'user', content: pedido }],
      maxTokens: 160,
      temperatura: 0.7,
      tarefa: 'aida-interacao',
      preferencia: 'rapido',
    })

    let texto = resposta.texto.trim()
    if (!texto || texto === 'SILENCIO') return { estado: 'silencio' }
    if (promover) texto = `${texto}\n\n${linhaPromocaoAulas(agora.getDate())}`

    const userId = await resolveAidaUserId(db)
    const { data: msg, error } = await db.from('chat_messages').insert({
      channel_slug: CANAL_BOM_DIA,
      user_id: userId,
      content: `${MARCA_INTERACAO}${texto.slice(0, 600)}`,
      image_url: null,
      link_url: null,
      link_preview: null,
      message_type: 'text',
      reply_to_id: null,
    }).select('id').single()
    if (error) return { estado: 'erro', erro: error.message }
    await notificarAida(msg?.id, 'AIDA', texto.slice(0, 140), userId)
    return { estado: 'publicado' }
  } catch (e) {
    return { estado: 'erro', erro: e instanceof Error ? e.message : String(e) }
  }
}


/** Hora em Lisboa de uma data (a corrida agenda-se por hora local). */
function horaLisboaDe(agora: Date): number {
  return Number(new Intl.DateTimeFormat('pt-PT', { hour: 'numeric', hour12: false, timeZone: 'Europe/Lisbon' }).format(agora))
}

/** Já houve hoje (Lisboa) uma linha de promoção das aulas no canal? Uma por dia chega. */
async function jaPromoveuHoje(db: SupabaseClient, agora: Date): Promise<boolean> {
  const inicio = new Date(agora.getTime() - horaLisboaDe(agora) * 3_600_000 - agora.getUTCMinutes() * 60_000)
  const { data } = await db
    .from('chat_messages')
    .select('id')
    .eq('channel_slug', CANAL_BOM_DIA)
    .like('content', `${MARCA_INTERACAO}%`)
    .or(`content.ilike.%${idDoLink(SALA_MARIA_COSTA)}%,content.ilike.%${idDoLink(PLAYLIST_MARIA_COSTA)}%`)
    .gte('created_at', inicio.toISOString())
    .limit(1)
  return Boolean(data?.length)
}

/** Último pedaço identificável de um link (sem «?», «=» nem «/», que partem o filtro do PostgREST). Puro. */
function idDoLink(url: string): string {
  return url.split(/[/=?]/).filter(Boolean).pop() ?? url
}
