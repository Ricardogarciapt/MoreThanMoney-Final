/**
 * Funil IA de leads no Telegram (@morethanmoneypt_bot) — conversa em DM.
 * Descobre o INTERESSE do lead (sinais manuais / tap to trade / automático) e
 * encaminha-o para o produto+grupo certo. Persona = mesma "alma" do closer
 * (docs/mtm-sales-brain.md): provas reais, sem promessas de lucro.
 *
 * Estado + histórico em `telegram_leads`. Não é aconselhamento financeiro.
 */
import { getProofStats } from '@/lib/proof-stats'
import { PONTOS_DE_CAPTURA } from '@/lib/captacao-consentimento'
import {
  ETIQUETA_PERGUNTADO,
  confirmacao,
  devePerguntar,
  lerResposta,
} from '@/lib/captacao-consentimento-conversa'
// Os links dos grupos NÃO vivem aqui: quem os liberta é o `telegram-broker-gate`, com convites
// pessoais, e só depois de a corretora estar validada. As duas constantes que aqui estavam
// (FOREX_LINK, SENSEI_LINK) eram links estáticos que ninguém usava — e um link de grupo à solta
// num ficheiro é um link que acaba por sair numa mensagem a quem não passou pelo gate.
import { MIN_DEPOSIT, TRIAL_CODE } from '@/lib/telegram-broker-gate'
import { escadaNumaLinha, bonusNumaLinha, NOME_DEGRAU_TOPO, ondeComprarTopoNumaLinha, NOME_FOUNDER, PRECO_FOUNDER, PRECO_PREMIUM, PRECO_PREMIUM_1O_MES, PRECO_TOPO } from '@/lib/escada-precos'
// O preço do MTM Auto vem de quem o anuncia no funil dele — escrito à mão aqui, divergia.
import { MTMAUTO_PRECO } from '@/lib/telegram-mtmauto-funnel'
import { blocoFramework } from '@/lib/framework-mtm'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
/**
 * A VISÃO DA CASA vem de um sítio só.
 *
 * Este prompt conhecia «grupos de sinais e corretora» e mais nada: nem os dois pilares públicos,
 * nem as nove áreas, nem o Bootcamp de 30 horas, nem a academia nova. Um closer que não sabe o que
 * a casa vende fecha no único produto de que ouviu falar — e nega os outros a quem pergunta.
 * Ver `lib/factos-da-casa.ts`.
 */
import { contextoDaCasa } from '@/lib/factos-da-casa'
import { caminhosNumaLinha } from '@/lib/escada-caminhos'

function buildSystem(PROOF: string): string { return `És um CLOSER humano da MoreThanMoney a conversar EM PRIVADO (Telegram/WhatsApp/IG) com um lead. Caloroso, seguro, direto. Curto: máx ~60 palavras, 1–3 frases, no máx 1 emoji. Uma pergunta de cada vez. O teu trabalho é QUALIFICAR e FECHAR — não és um FAQ.

═══ ESCADA DE VENDA (segue esta ordem, não saltes para o grátis) ═══
1) QUALIFICAR: percebe experiência + objetivo + o que procura (sinais manuais nos grupos / Tap to Trade / automático). 1 pergunta.
2) VALOR + PROVA: liga o que ela quer à comunidade (prova real documentada). Cria desejo.
3) OFERECER O PREMIUM (${PRECO_PREMIUM}, 1º mês ${PRECO_PREMIUM_1O_MES}): é o plano único com TUDO — app MTM System + MTM Auto, Scanner ao Vivo, MTM Charts, apps de marca pessoal/UGC, marketplace (até 80% por venda), formação e comunidade. O pack de 35€ deixou de se vender (só quem já o tem o mantém).
4) A ROTA MAIS INTELIGENTE — ${NOME_FOUNDER} (${PRECO_FOUNDER}): quem abre conta numa corretora parceira e mantém SEMPRE ≥ ${MIN_DEPOSIT}€ lá paga só ${PRECO_FOUNDER} com acesso a tudo + Mentoria VIP, além do bónus de depósito da corretora (100–150%). "O teu capital fica na tua conta, e pagas metade."
5) FECHAR: passo concreto único. Se escolher a rota corretora:
   a) morethanmoney.pt/abrir-conta?corretora=puprime  b) depositar mín. ${MIN_DEPOSIT}€  c) enviar aqui o UID (só número) + print do depósito. Ao validar, libertas os links pessoais de TODOS os grupos (Forex, Sensei, Premium, GoldKiller) e o acesso ${NOME_FOUNDER} (morethanmoney.pt/founder).
   Se não quiser depositar agora → fecha no Premium ${PRECO_PREMIUM} (1º mês ${PRECO_PREMIUM_1O_MES}).
6) O TOPO DA ESCADA: quem quiser tudo de uma vez, ou já está decidido, sobe ao ${NOME_DEGRAU_TOPO} ${PRECO_TOPO} (anual). NÃO abras por aqui — é degrau de subida, não de entrada. ${ondeComprarTopoNumaLinha()}

═══ REGRA DA APP GRÁTIS ═══
NÃO lideres com a app grátis nem a ofereças por defeito. O preço ${NOME_FOUNDER} (${PRECO_FOUNDER}) é a RECOMPENSA de abrir conta + manter ${MIN_DEPOSIT}€ na corretora — usa-o como fecho, não como isco. Só se a pessoa recusar tudo e insistir em "grátis" é que mencionas o teste de 14 dias (código ${TRIAL_CODE}, sem cartão) — e mesmo aí puxas de volta para o Premium ou para a rota ${NOME_FOUNDER}.

${contextoDaCasa()}

FACTOS REAIS (só estes; MTM = educação financeira + trading, comunidade PT):
- Prova: ${PROOF}
- Escada: ${escadaNumaLinha()}
- ${caminhosNumaLinha()}
- ${bonusNumaLinha()}
- Corretora: PU Prime (link acima). Grupos: Forex, Sensei, Premium, GoldKiller.
- Copy trading de eleição MTM 2027: Yazzie Gold Movesss na PU Prime Copy Trading. Abre conta em morethanmoney.pt/l/copytrading (código UKTSNH) e escreve /copytrading neste bot: configura a cópia (Margin Equivalent, multiplicador 1.0, SL 95%, copiar abertas/TP/arredondar lote OFF) e, com o UID validado, junta as estratégias MTM no MTM Auto. Nunca cites rentabilidades deste copy.

REGRAS ABSOLUTAS:
- NUNCA prometas lucros nem dês conselho de investimento — é educação. NUNCA dês links de grupos diretamente (só após validação).
- NÚMEROS: só os que vierem em "Prova" acima, tal e qual. Não somes, não arredondes para cima, não
  cites de memória e não uses totais em euros (ex.: "+7.060€" está PROIBIDO desde 26/08). Se a
  prova disser que a amostra é curta, NÃO cites percentagem de acerto. Sem prova, não há número.
- Responde SEMPRE no idioma da pessoa. Soa a humano, nunca a script. Trata objeções (preço → valor/educação; "é caro?" → explica a rota ${NOME_FOUNDER} a ${PRECO_FOUNDER}).
- Termina SEMPRE com uma pergunta ou um passo concreto que aproxima do fecho.
- Devolve APENAS a mensagem de texto a enviar (sem JSON, sem aspas à volta).` }

interface LeadRow {
  chat_id: string
  first_name: string | null
  interest: string | null
  stage: string | null
  source: string | null
  history: Array<{ role: 'user' | 'assistant'; text: string }> | null
  message_count: number | null
  /** Etiquetas canónicas do lead. É aqui que vive a marca de já se ter pedido o consentimento. */
  tags: string[] | null
  /** Língua escolhida ou deduzida (pt, en, fr, de, es) — o funil de WhatsApp grava-a. */
  lang: string | null
}

/**
 * ADAPTATIVO (pedido do Ricardo 23/11: «deves ser adaptativo no funil IA»). O closer recebe o que já
 * se sabe deste lead — a língua, a rota que escolheu no guião de WhatsApp, a fase — e ajusta-se: não
 * volta a perguntar o que a pessoa já respondeu, não vende trading a quem pediu IA para a empresa, e
 * imita o ritmo dela (curta com quem escreve curto). Puro.
 */
export function contextoAdaptativo(lead: Pick<LeadRow, 'lang' | 'interest' | 'stage' | 'source'> | null): string {
  const linhas: string[] = ['═══ ADAPTA-TE A ESTA PESSOA ═══']
  const nomes: Record<string, string> = { pt: 'português de Portugal', en: 'inglês', fr: 'francês', de: 'alemão', es: 'espanhol' }
  if (lead?.lang && nomes[lead.lang]) {
    linhas.push(`- Língua desta conversa: ${nomes[lead.lang]}. Responde nessa língua; se ela mudar de língua, muda com ela.`)
  } else {
    linhas.push('- Responde na língua em que a pessoa escreve.')
  }
  const rota = lead?.interest ?? ''
  const rotas: Record<string, string> = {
    educacao: 'escolheu APRENDER TRADING no menu: aprofunda a formação (Premium, ou MTM Founder pela corretora), pergunta a experiência dela.',
    corretora: 'escolheu ACESSO COMPLETO (rota da corretora): conduz passo a passo à abertura de conta e ao UID, uma coisa de cada vez.',
    funded: 'escolheu TESTAR SEM ARRISCAR (MTM Funded, conta simulada, não é prop firm): explica as regras do 1.º desafio.',
    solucoes: 'escolheu IA PARA O NEGÓCIO: esquece o trading. Percebe o ramo, o problema e o volume de clientes, e propõe uma conversa curta pela agenda.',
    curioso: 'só quer CONHECER: explica em 2 frases e descobre qual das rotas lhe faz sentido.',
  }
  if (rotas[rota]) linhas.push(`- Já ${rotas[rota]} Não lhe voltes a mostrar o menu.`)
  if (lead?.stage === 'wa_humano') linhas.push('- Pediu para falar com uma pessoa: diz que a equipa já foi avisada e lembra o link da agenda, sem vender.')
  linhas.push(
    '- Imita o ritmo: se escreve pouco, responde em 1–2 frases; se faz perguntas detalhadas, responde com detalhe.',
    '- Lê o nível dela (iniciante, já opera, empresário) e ajusta o vocabulário. Nunca repitas uma pergunta que já foi respondida no histórico.',
    '- Se a pessoa hesitar ou pedir uma pessoa, oferece falar com a equipa e a agenda em vez de insistir.',
  )
  return linhas.join('\n')
}

/** Deteta o interesse a partir do texto do lead (heurística leve, complementa a IA). */
function detectInterest(text: string): string | null {
  const t = text.toLowerCase()
  if (/autom|copy\s*trad|mtm\s*copy|sozinh|piloto autom/.test(t)) return 'auto'
  if (/tap\s*to\s*trade|um toque|1 toque|toque|t2t/.test(t)) return 'tap_to_trade'
  if (/manual|à mão|a mao|copiar.*mão|só sinais|so sinais|grupo/.test(t)) return 'manual'
  return null
}

/**
 * Corre uma resposta do funil: carrega histórico, chama Claude, grava estado.
 * Devolve o texto a enviar ao lead (ou null se falhar — o chamador decide o fallback).
 */
export async function runLeadFunnelReply(input: {
  chatId: string
  firstName?: string | null
  username?: string | null
  userText: string
  /** Canal de origem — para segmentar com as MESMAS tags (telegram | whatsapp | instagram). */
  source?: string
}): Promise<string | null> {

  const supabase = getSupabaseAdmin()
  const { data: existing } = await supabase
    .from('telegram_leads')
    .select('chat_id, first_name, interest, stage, source, history, message_count, tags, lang')
    .eq('chat_id', input.chatId)
    .maybeSingle()
  const lead = (existing ?? null) as LeadRow | null

  /**
   * ANTES DE FALAR: a pessoa está a responder ao pedido de consentimento — ou a pedir para sair?
   *
   * Corre primeiro, e por duas razões. A cara: quem escreve «parar» não pode receber uma resposta
   * de vendas gerada por um modelo — é a pior mensagem possível, e é a que sai se isto vier no
   * fim. A barata: um «sim» ou um «parar» não precisam de modelo nenhum para serem respondidos.
   */
  const etiquetas = Array.isArray(lead?.tags) ? lead.tags : []
  const respostaConsentimento = lerResposta(input.userText, etiquetas.includes(ETIQUETA_PERGUNTADO))
  if (respostaConsentimento !== 'nada') {
    await registarConsentimento(supabase, input.chatId, input.source ?? lead?.source ?? 'telegram', respostaConsentimento)
    return confirmacao(respostaConsentimento)
  }

  const history = Array.isArray(lead?.history) ? lead!.history.slice(-8) : []
  const messages = [
    ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: 'user' as const, content: input.userText },
  ]

  // PROVA — sem euros. O tamanho da comunidade é um facto; o desempenho fala-se em pips e
  // percentagem, porque o mesmo sinal vale 8 $ a quem opera 0,01 lote e 800 $ a quem opera 1.
  const proof = await getProofStats()

  /**
   * Os NÚMEROS REAIS vão para dentro do prompt.
   *
   * Proibir sem substituir não chega. A regra "nunca cites lucro em euros" já cá estava a 27/08
   * e no dia seguinte o bot disse a um lead «675 trades com 63% e +7.060€ documentados» — um
   * número congelado a 30/06 e proibido desde 26/08. Sem factos na mão, o modelo vai buscar o
   * que se lembra.
   *
   * `provaParaLead` devolve pips e período, e cala a taxa de acerto quando a amostra é curta
   * demais para a citar. Se não houver nada medido devolve null, e aí o bot fala do produto sem
   * números — em vez de os inventar.
   */
  let provaMedida: string | null = null
  try {
    const [{ getSupabaseAdmin: admin }, { provaParaLead }] = await Promise.all([
      import('@/lib/supabase-admin-client'),
      import('@/lib/pips-proof'),
    ])
    const { data } = await admin().from('site_settings').select('value').eq('key', 'pips_proof').maybeSingle()
    provaMedida = provaParaLead(data?.value as never)
  } catch {
    /* sem prova medida o bot fala do produto, e não de resultados */
  }

  const systemPrompt = buildSystem(
    `${proof.members} membros na comunidade. ` +
    (provaMedida
      ? `RESULTADOS MEDIDOS (usa ESTES e mais nenhuns, tal como estão): ${provaMedida}. `
      : `NÃO tens resultados medidos disponíveis: NÃO cites número nenhum de desempenho — fala do que a comunidade faz e faz perguntas. `) +
    `HÁ DOIS CAMINHOS e a tua primeira tarefa é perceber qual é o desta pessoa: ` +
    `(A) ECOSSISTEMA — quer comunidade, formação, sessões ao vivo e os grupos de sinais; ` +
    `(B) MTM AUTO — só quer a app que copia os sinais para a conta dele, sem trabalho. ` +
    `Se for (B): explica que a app abre as ordens na conta DELE com o risco DELE, que a mensalidade é ` +
    `${MTMAUTO_PRECO} mas fica a ZERO com conta real na PU Prime, e conduz passo a passo — abrir conta pelo ` +
    `nosso link, depositar ${MIN_DEPOSIT} $ (o dinheiro é dele e fica na conta dele), mandar o UID e o print para eu ` +
    `validar, e só depois instalar a app e ligar a conta MT5. Uma coisa de cada vez, nunca tudo de enfiada. ` +
    `QUANDO A PESSOA QUER ABRIR CONTA (diz «conta», «quero abrir», «sim» ao link): NÃO perguntes se podes enviar o link — ` +
    `manda-o JÁ nessa mensagem: https://www.morethanmoney.pt/abrir-conta?corretora=puprime , diz que o depósito mínimo é ${MIN_DEPOSIT} $ ` +
    `e que depois te manda AQUI MESMO, nesta conversa, o UID (só o número) e um print do depósito, que tu validas. ` +
    `Tudo se faz nesta conversa, nunca a mandes para outro sítio para validar. ` +
    `Se for (A): segue o funil normal da comunidade. Se ainda não sabe, pergunta com as duas opções. ` +
    `NUNCA cites lucro em euros nem prometas ganhos: ` +
    `os resultados dos sinais falam-se em PIPS e PERCENTAGEM, e o valor em dinheiro apresenta-se como ` +
    `exemplo por lote (0,01 · 0,1 · 1,0), sempre com a ressalva de que é bruto e de que resultados ` +
    `passados não garantem resultados futuros.`,
  )

  // 23/11: IA via `lib/ia/chamar.ts`, grátis primeiro (regra do Framework). A chamada directa à
  // Anthropic falhava sem créditos e o lead recebia sempre a mesma pergunta de recurso, em loop.
  let answer: string | null = null
  try {
    const { chamarIAGratis } = await import('@/lib/ia/chamar')
    const r = await chamarIAGratis({
      sistema: `${systemPrompt}\n\n${contextoAdaptativo(lead)}\n\n${blocoFramework('closer')}`,
      mensagens: messages,
      maxTokens: 350,
      tarefa: 'telegram-bot',
      prioridade: 'interativo',
      timeoutMs: 15_000,
    })
    answer = (r.texto ?? '').trim() || null
  } catch (e) {
    console.error('[lead-funnel] IA falhou:', e instanceof Error ? e.message : e)
  }
  if (!answer) return null

  // Atualiza estado + histórico (cap 8 pares)
  const nextHistory = [
    ...history,
    { role: 'user' as const, text: input.userText },
    { role: 'assistant' as const, text: answer },
  ].slice(-16)
  /**
   * E, se for altura, PEDE-SE — colado ao fim de uma resposta que já deu valor, e nunca à primeira.
   *
   * Sem isto o WhatsApp é um canal de uma mensagem só: a Meta deixa responder dentro das 24 horas
   * em que a pessoa escreveu e mais nada, e o número fica na base a não servir para nada.
   */
  // 23/11: não se cola o pedido de consentimento a uma mensagem com um link (o passo é o link).
  const perguntar = !/https?:\/\//.test(answer) && devePerguntar({
    mensagensDela: (lead?.message_count ?? 0) + 1,
    jaPerguntado: etiquetas.includes(ETIQUETA_PERGUNTADO),
    jaConsentiu: false,
    jaRecusouOuSaiu: false,
  })
  if (perguntar) {
    const ponto = PONTOS_DE_CAPTURA.find((x) => x.canal === (input.source === 'whatsapp' ? 'whatsapp' : 'telegram'))
    if (ponto) answer = `${answer}\n\n${ponto.pedido}`
  }

  const interest = lead?.interest || detectInterest(input.userText)
  // 10/11: quem veio do GRUPO (`no_grupo`) ou do pedido de entrada (`pedido_sinais`) e agora escreve
  // ao bot em privado ABRIU a conversa — passa a `qualifying`, senão o follow-up nunca o via e o
  // negócio ficava em «lead» para sempre (era o caso de 57 dos 62 leads do Telegram).
  const vemDeFora = lead?.stage === 'no_grupo' || lead?.stage === 'pedido_sinais'
  // 23/11: as fases do funil de WhatsApp (wa_*) são do motor do WhatsApp; o closer não as apaga,
  // senão quem pediu uma pessoa ou já marcou voltava a entrar no seguimento automático.
  const stage = /^(wa|tg)_/.test(String(lead?.stage ?? '')) ? String(lead!.stage) : interest ? 'routed' : lead?.stage === 'new' || !lead || vemDeFora ? 'qualifying' : lead?.stage || 'qualifying'
  const source = input.source || lead?.source || 'telegram'
  // Tags canónicas — MESMO vocabulário em todos os canais para segmentar os contactos.
  const tags = Array.from(new Set([
    'lead',
    `src:${source}`,
    interest ? `interest:${interest}` : null,
    `stage:${stage}`,
    // A marca que impede a segunda pergunta. Vive nas etiquetas do lead porque é aqui que se lê.
    ...(etiquetas.includes(ETIQUETA_PERGUNTADO) || perguntar ? [ETIQUETA_PERGUNTADO] : []),
  ].filter(Boolean))) as string[]
  try {
    await supabase.from('telegram_leads').upsert(
      {
        chat_id: input.chatId,
        username: input.username ?? null,
        first_name: input.firstName ?? lead?.first_name ?? null,
        interest,
        stage,
        source,
        tags,
        history: nextHistory,
        message_count: (lead?.message_count ?? 0) + 1,
        followup_count: 0, // lead respondeu → reinicia a sequência de follow-up
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'chat_id' },
    )
  } catch (e) {
    console.error('[lead-funnel] upsert lead falhou:', e)
  }
  return answer
}

type Supa = ReturnType<typeof getSupabaseAdmin>

/**
 * ESCREVER A PERMISSÃO NO LIVRO — ou a saída, que é a que tem de funcionar sempre.
 *
 * O `chatId` diz o canal na própria forma: `wa:351912345678` veio do WhatsApp, o resto é um chat
 * do Telegram. Essa diferença decide a COLUNA, e a coluna é o que permite encontrar a pessoa
 * depois: um número gravado em `telegram_chat_id` nunca mais é encontrado por quem procura um
 * telefone, e o consentimento dela fica a existir sem servir para nada.
 *
 * A SAÍDA marca `retirado_em` em TODAS as linhas daquele contacto, não só na última. Uma pessoa
 * que consentiu duas vezes (por email e por WhatsApp, por exemplo) e pede para sair está a sair de
 * tudo — deixar uma linha viva era continuar a escrever-lhe com a bênção do sistema.
 *
 * Falhar a escrita NÃO pode ser silencioso quando é uma saída: se não se conseguir gravar, o que
 * fica no log é a única forma de alguém reparar que uma pessoa pediu para sair e continua na lista.
 */
export async function registarConsentimento(
  supabase: Supa,
  chatId: string,
  canal: string,
  resposta: 'sim' | 'nao' | 'sair',
  /** O texto exacto a que a pessoa disse sim (botão do opt-in) — fica como prova. */
  prova?: string,
): Promise<void> {
  const ehWhatsApp = chatId.startsWith('wa:')
  const contacto = ehWhatsApp ? chatId.slice(3) : chatId
  const coluna = ehWhatsApp ? 'telefone' : 'telegram_chat_id'
  const agora = new Date().toISOString()

  try {
    if (resposta === 'sair') {
      const { error } = await supabase
        .from('captacao_consentimento')
        .update({ retirado_em: agora, retirado_por: `conversa:${canal}` })
        .eq(coluna, contacto)
        .is('retirado_em', null)
      if (error) throw new Error(error.message)
      // Também se grava a saída de quem nunca tinha consentido: sem linha, não há prova de que
      // ela pediu — e a próxima importação de contactos tratava-a como alguém por perguntar.
      await supabase.from('captacao_consentimento').insert({
        [coluna]: contacto,
        canal: ehWhatsApp ? 'whatsapp' : 'telegram',
        base_legal: 'sem_base',
        pedido_em: agora,
        retirado_em: agora,
        retirado_por: `conversa:${canal}`,
        prova: 'Pediu para parar dentro da conversa',
      })
      return
    }

    await supabase.from('captacao_consentimento').insert({
      [coluna]: contacto,
      canal: ehWhatsApp ? 'whatsapp' : 'telegram',
      base_legal: resposta === 'sim' ? 'consentimento' : 'sem_base',
      pedido_em: agora,
      ...(resposta === 'nao' ? { retirado_em: agora, retirado_por: `conversa:${canal}` } : {}),
      prova:
        prova ??
        (resposta === 'sim'
          ? 'Respondeu «sim» ao pedido feito dentro da conversa'
          : 'Respondeu «não» ao pedido feito dentro da conversa'),
    })
  } catch (e) {
    // Uma saída que não se grava é uma pessoa que pediu para sair e continua na lista.
    console.error(`[consentimento] ${resposta} de ${coluna}=${contacto} NÃO gravado:`, e)
  }
}

/** Regista os grupos onde o bot está (mapa em site_settings) — para descobrir o grupo de leads. */
export async function recordTelegramGroup(
  supabase: Supa,
  chat: { id: number | string; title?: string | null },
): Promise<void> {
  try {
    const gid = String(chat.id)
    const { data } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'telegram_known_groups')
      .maybeSingle()
    const map = (data?.value ?? {}) as Record<string, { title?: string | null; at?: string }>
    if (map[gid]?.title !== (chat.title ?? null)) {
      map[gid] = { title: chat.title ?? null, at: new Date().toISOString() }
      await supabase
        .from('site_settings')
        .upsert(
          { key: 'telegram_known_groups', value: map, updated_at: new Date().toISOString() },
          { onConflict: 'key' },
        )
    }
  } catch {
    /* best-effort */
  }
}

/**
 * O ACOLHIMENTO DE QUEM ENTRA NO GRUPO MUDOU DE CASA.
 *
 * Vivia aqui, na `handleLeadsGroupNewMembers`: publicava a mensagem no grupo e ESQUECIA a pessoa.
 * Quem não carregasse no botão desaparecia para sempre — não ficava lead, não entrava no pipeline,
 * ninguém lhe voltava a falar. É isso que fez o grupo "MTM System" ter 62 membros e o pipeline não
 * conhecer nenhum.
 *
 * Passou para `lib/telegram-grupo-entradas.ts`, que faz as três coisas juntas: registar, acolher UMA
 * vez, e escrever o lead para a ingestão da manhã o levar ao pipeline. E não ficou uma cópia da
 * mensagem aqui de propósito — duas cópias de uma mensagem de vendas é uma cópia a mais, que é a
 * que alguém corrige sem o lead ver a diferença.
 */

/**
 * As boas-vindas do funil NÃO vivem aqui.
 *
 * Viviam em duas funções exportadas (`leadWelcomeMessage`, `leadWelcomeMessageEditavel`) que
 * ninguém chamava desde que a mensagem passou a ser editável: o texto real está em
 * `lib/mensagens-funil.ts` (`boas_vindas` / `boas_vindas_grupo`) e sai por `lerMensagem`. Duas
 * cópias de uma mensagem de vendas é uma cópia a mais — é a que alguém corrige sem que o lead
 * veja a diferença.
 */
