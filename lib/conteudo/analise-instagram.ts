/**
 * Análise real do Instagram @ricardogarciapt (10/12/2026) ao serviço de todos os geradores de conteúdo.
 *
 * Fonte única dos números: docs/instagram/analise-ricardogarciapt-2026-12-10.json (cópia em
 * /mnt/project-files/instagram-avaliacao/). Os números que entram nos prompts vêm de lá, nunca à mão.
 *
 * O que FICA DE FORA de propósito (são decisões do Ricardo, pedidas por cartão a 10/12):
 *  · cadência 1–2 reels/dia e hora fixa 12–13h (ele escolheu manter 5/dia a 10/12);
 *  · narração e texto em português do Brasil: o Ricardo DECIDIU a 10/12 «PT-PT focado em Portugal» (bloco ricardo);
 *  · palavra em destaque a ouro e capa nova (o estilo de capa em vigor é Anton branco/ciano + faixa azul);
 *  · bio curta e link beacons.ai;
 *  · via de alcance em PT-BR da secção clientes_portugueses (o Ricardo escolheu Portugal) e eventos presenciais por marcar;
 *  · números de prova social sem origem confirmada («win rate 76 %», «4 000 alunos»).
 *
 * Guarda: `npx tsx lib/conteudo/analise-instagram.check.ts`.
 */
import analise from '../../docs/instagram/analise-ricardogarciapt-2026-12-10.json'

export const ANALISE_IG = analise
export const ANALISE_IG_DATA = analise.meta.data_recolha

type Perfil = 'ricardo' | 'geral'

const top = analise.top_reels

/** Lições medidas: o que reteve e o que falhou, com os números reais da conta. */
function licoesMedidas(): string {
  const r = (i: number) => top[i]
  return [
    `O QUE OS DADOS DO INSTAGRAM MOSTRARAM (@ricardogarciapt, ${analise.desempenho_28_dias.periodo}; usa estes números só como contexto, não os ponhas no conteúdo):`,
    `· O reel que mais alcançou (${r(0).views} Views, ${r(0).follows} novos seguidores): 2.ª pessoa + promessa de futuro melhor + família/parceiro + pedido de envio. Repete o ÂNGULO com variações, nunca o mesmo vídeo.`,
    `· Três frases curtas e ritmadas («o que tu pensas, tu manifestas») deram o maior tempo médio de visualização (${r(1).avg_watch_s} s) e a melhor taxa de guardados.`,
    `· Dor identificável (problemas em casa, rua à noite) teve o menor skip do top 5 (${r(2).skip_rate_pct} %). Pergunta directa a quem vê teve o menor skip do top 10 (${r(6).skip_rate_pct} %).`,
    `· Fé na voz de Deus + «Escreve AMÉM» teve a maior taxa de gostos (${r(3).like_rate_pct} %) e de comentários: é o motor de comentários da conta.`,
    `· FALHOU: «Segue» sem motivo concreto (${r(4).follows} seguidor em ${r(4).views} Views); «Segue» + «Partilha» juntos; texto longo nos primeiros 3 s (skip ${r(5).skip_rate_pct} %); gancho só na legenda e não no vídeo; ganchos em inglês.`,
    `· Conteúdo técnico puro (corretora, custos, checklists) ficou entre 30 e 250 Views: precisa de gancho emocional ou pergunta e de pedido de funil, não só de informação.`,
    `· ${analise.desempenho_28_dias.views_nao_seguidores_pct} % das Views vieram de não-seguidores e só houve ${analise.desempenho_28_dias.bio_link_taps} toques no link da bio em 28 dias: o alcance existe, falta a ponte para o funil em CADA reel.`,
  ].join('\n')
}

/** Regras de retenção, edição e legenda que não chocam com nada em vigor (aplicam-se a todas as marcas). */
function regrasRetencao(): string {
  const e = analise.especificacao_edicao_motor_mtm
  return [
    'RETENÇÃO E EDIÇÃO (análise IG 10/12):',
    '· Gancho COMPLETO nos primeiros 2 segundos, escrito no vídeo E dito em voz alta; cabe numa frase. Nunca começar com «Olá, eu sou…».',
    `· Mudança visual a cada 3–5 s (corte, zoom 105–110 %, b-roll, texto novo); nunca mais de 0,5 s de silêncio; nenhum plano parado acima de 5 s.`,
    '· Legendas queimadas sempre (o reel tem de fazer sentido sem som), no máximo 3 palavras por linha, sincronizadas com a fala, palavras de impacto em maiúsculas.',
    `· Zonas seguras: ${e.formato_base.zonas_seguras}`,
    `· Duração: ${e.formato_base.duracao}`,
    '· Uma ideia por reel e UM só pedido por reel. A 1.ª linha da legenda é o gancho sem repetir o texto do vídeo palavra por palavra; a última é o pedido.',
    '· B-roll ilustra a emoção do gancho (teste: sem som, o plano conta a mesma história?); mesma luz em todo o reel; não repetir o mesmo plano na mesma semana; nada de stock que pareça anúncio.',
    '· Nunca publicar o mesmo reel (ou o mesmo gancho noutra versão) duas vezes no mesmo dia: duplicados canibalizam o alcance.',
  ].join('\n')
}

/** Regras para quem escreve o texto que vai para a voz (Fish/HeyGen/Piper). */
export function regrasNarracao(): string {
  const v = analise.voz_narrada_ia
  return [
    'GUIÃO PARA VOZ:',
    '· Escreve como se fala: frases até 12 palavras, sem parênteses nem travessões, sem abreviaturas («por cento», «euros»); números por extenso quando ditos.',
    '· No máximo 60 palavras num reel de 20 s e 120 num de 45 s.',
    '· Tom calmo e confiante, ritmo de conversa; sobe no gancho, acalma no meio, sobe no pedido final dito devagar.',
    `· ${v.checklist_de_qualidade_da_voz[4]}`,
  ].join('\n')
}

/** O que é só do @ricardogarciapt: pilares, pedidos por objectivo, ganchos de capa, SISTEMA. */
function blocoRicardo(): string {
  const c = analise.o_que_funciona.ctas_por_objetivo
  const capas = analise.ganchos_capa
  const pt = analise.clientes_portugueses
  const pilares = analise.temas.pilares.map((p) => `${p.nome} (${p.peso})`).join(' · ')
  return [
    'PERFIL @ricardogarciapt — FUNIL E PILARES (análise IG 10/12):',
    '· PÚBLICO-ALVO: Portugal (decisão do Ricardo, 10/12). Tudo em PT-PT, com a realidade portuguesa nos ganchos: subsídio de Natal, IRS, ordenado mínimo, renda da casa, recibos verdes, Lisboa e Porto, valores em euros. O alcance do Brasil não é o objectivo: queremos clientes portugueses.',
    `· Reels de CONVERSÃO para Portugal (pelo menos 3 por semana): temas portugueses (${pt.temas_portugueses.slice(0, 5).map((t) => t.split(' — ')[0]).join('; ')}). O pedido final destes é «${c.chamadas}», não só SISTEMA. Ganchos de capa PT: ${pt.ganchos_pt.filter(capaCurta).map((t) => `«${t}»`).join(', ')}.`,
    '· Prova local só verdadeira: testemunhos de alunos portugueses apenas com nome e cidade reais e autorizados; mostrar educadores portugueses da casa; nunca anunciar eventos presenciais que não estejam marcados.',
    '· SISTEMA em todos os outros reels: o fecho de cada reel leva «Comenta SISTEMA no post fixado e recebes o plano grátis», com ganchos variados. Num reel de envio, dois passos: «envia ao teu parceiro E comenta SISTEMA».',
    `· Pedidos por objectivo: partilhas «${c.follows_e_partilhas}»; comentários «${c.comentarios}»; guardados «${c.guardados}»; funil «${c.funil}»; chamadas «${c.chamadas}». Um só por reel.`,
    `· Pilares (um tema por reel): ${pilares}.`,
    '· Território único: história real dele (Exército aos 19, 14 anos na GNR, regra escrita, dias aborrecidos). Nunca inventar factos da vida dele.',
    '· Scanners MTM a funcionar no ecrã (antes/depois do sinal), sem promessas de lucro; trading prático numerado («3 coisas…») com pedido de guardar; humor uma vez por semana («o erro de trader da semana»).',
    `· Capa: o gancho em no máximo 6 palavras, legível num quadrado pequeno, sobre foto dele a olhar para a câmara. Exemplos: ${[...capas.fim_de_ano_dinheiro.slice(0, 2), ...capas.fe_mindset.slice(0, 2), ...capas.disciplina_historia.slice(0, 2), ...capas.trading_pratico.slice(0, 2)].filter(capaCurta).map((t) => `«${t}»`).join(', ')}.`,
    '· Hashtags: no máximo 5, sempre #MoreThanMoney + 4 do tema.',
    '· Números de prova social só com origem confirmada (sinais e pips do sistema); nunca «alunos» nem taxas de acerto sem fonte.',
  ].join('\n')
}

/**
 * Bloco para colar no prompt de sistema dos geradores. `ricardo` acrescenta o funil SISTEMA, os pilares e
 * as capas do perfil pessoal; `geral` (MTM, Circle Hub, educadores) leva só as lições e a retenção.
 */
export function blocoAnaliseInstagram(perfil: Perfil = 'geral'): string {
  const partes = [licoesMedidas(), regrasRetencao()]
  if (perfil === 'ricardo') partes.push(blocoRicardo(), regrasNarracao())
  return partes.join('\n\n')
}

/** Checklist que o motor de vídeo/capas corre antes de entregar um reel (devolve o que falha). */
export const CHECKLIST_PUBLICAR: readonly string[] = analise.especificacao_edicao_motor_mtm.checklist_antes_de_publicar.map((p) =>
  // A pergunta da análise sobre o pedido diz «SISTEMA ou agendar»; nas outras marcas vale a palavra-chave da marca.
  p.replace('é SISTEMA ou agendar', 'é a palavra-chave da marca (SISTEMA no @ricardogarciapt) ou agendar'),
)

/** Texto de capa válido: no máximo 6 palavras. */
export function capaCurta(texto: string): boolean {
  return String(texto || '').trim().split(/\s+/).filter(Boolean).length <= 6
}
