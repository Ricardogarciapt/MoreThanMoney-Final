/**
 * Ganchos e regras de legenda que todos os geradores de conteúdo da casa partilham.
 *
 * Adaptado (10/11) de duas skills MIT revistas para o estúdio: rediumvex/viral-hooks-skill
 * (100 fórmulas em 10 gatilhos) e Jakeschincariol/instagram-agent-skill (ig-reel, ig-caption,
 * ig-dm). Só as ideias: fórmulas reescritas em PT-PT para o nosso nicho, filtradas pelas regras
 * da casa (sem números inventados, sem promessas, sem nomear concorrentes).
 *
 * Guarda: `npx tsx lib/conteudo/ganchos.check.ts`.
 */

export type Gatilho =
  | 'curiosidade' | 'contrario' | 'autoridade' | 'emocao' | 'lista'
  | 'pergunta' | 'historia' | 'negacao' | 'especifico' | 'confissao'

export type Formula = { gatilho: Gatilho; modelo: string; exemplo: string }

/** Pára o dedo (primeiro segundo) vs. segura a atenção (até aos 7 s). */
export const PARA_DEDO: Gatilho[] = ['negacao', 'especifico', 'pergunta', 'contrario']
export const SEGURA: Gatilho[] = ['historia', 'confissao', 'emocao', 'curiosidade']

export const FORMULAS: Formula[] = [
  { gatilho: 'curiosidade', modelo: 'Ninguém te fala de [coisa inesperada] em [tema]', exemplo: 'Ninguém te fala do custo de entrar sem plano numa operação' },
  { gatilho: 'curiosidade', modelo: 'O custo escondido de [coisa popular]', exemplo: 'O custo escondido de seguir sinais sem perceber o porquê' },
  { gatilho: 'contrario', modelo: 'Pára de [conselho que toda a gente dá]', exemplo: 'Pára de procurar a estratégia perfeita' },
  { gatilho: 'contrario', modelo: '[Prática comum] está a fazer-te perder [coisa]', exemplo: 'Operar todos os dias está a fazer-te perder disciplina' },
  { gatilho: 'autoridade', modelo: 'Depois de [N anos/horas reais] a [fazer X], aprendi uma coisa', exemplo: 'Depois de anos a ensinar trading, aprendi uma coisa sobre o medo' },
  { gatilho: 'autoridade', modelo: 'Testei [coisa] durante [tempo real]. Isto foi o que vi', exemplo: 'Testei operar só 15 minutos por dia. Isto foi o que vi' },
  { gatilho: 'emocao', modelo: 'Se [dor concreta], isto é para ti', exemplo: 'Se trabalhas 40 horas e o dinheiro nunca chega, isto é para ti' },
  { gatilho: 'emocao', modelo: 'O dia em que percebi que [verdade incómoda]', exemplo: 'O dia em que percebi que o salário não me ia libertar' },
  { gatilho: 'lista', modelo: '[N] erros que [público] comete em [tema]', exemplo: '3 erros que quem começa no trading comete na primeira semana' },
  { gatilho: 'lista', modelo: '[N] coisas que eu faria se começasse do zero', exemplo: '3 coisas que eu faria se começasse hoje do zero' },
  { gatilho: 'pergunta', modelo: 'Sabes porque é que [problema comum] te acontece?', exemplo: 'Sabes porque é que fechas sempre a operação cedo demais?' },
  { gatilho: 'pergunta', modelo: 'E se [crença] estiver errada?', exemplo: 'E se precisares de menos capital do que pensas para aprender?' },
  { gatilho: 'historia', modelo: 'Há [tempo] eu [situação difícil]. Hoje [mudança sem números]', exemplo: 'Há uns anos eu não sabia ler um gráfico. Hoje ensino outros a fazê-lo' },
  { gatilho: 'historia', modelo: 'Um aluno disse-me isto e mudou a forma como ensino', exemplo: 'Um aluno disse-me isto e mudou a forma como ensino gestão de risco' },
  { gatilho: 'negacao', modelo: 'Não precisas de [requisito que assusta] para [objectivo]', exemplo: 'Não precisas de ser economista para perceber o mercado' },
  { gatilho: 'negacao', modelo: 'Isto não é [o que parece]. É [o que é]', exemplo: 'Isto não é um esquema. É um método com regras escritas' },
  { gatilho: 'especifico', modelo: 'A regra de [valor de risco concreto] que me protege', exemplo: 'A regra do 1% por operação que me protege dos dias maus' },
  { gatilho: 'especifico', modelo: '[Tempo curto] por dia: o que faço exactamente', exemplo: '15 minutos por dia: o que faço exactamente antes de abrir o gráfico' },
  { gatilho: 'confissao', modelo: 'Vou ser honesto: [erro meu]', exemplo: 'Vou ser honesto: durante anos operei com o coração' },
  { gatilho: 'confissao', modelo: 'O erro que me custou mais do que [coisa]', exemplo: 'O erro que me custou mais do que qualquer stop loss' },
]

/** Bloco para colar no prompt de sistema de qualquer gerador de conteúdo (reels, carrosséis, posts). */
export function blocoGanchos(): string {
  const por = (g: Gatilho[]) => FORMULAS.filter((f) => g.includes(f.gatilho)).map((f) => `· ${f.modelo} — ex.: «${f.exemplo}»`).join('\n')
  return [
    'GANCHOS (primeira linha / primeiros 2 segundos):',
    '- Até 12 palavras. Promete uma coisa concreta que o resto entrega. Nunca uma saudação.',
    '- Combina um gancho que PÁRA O DEDO (negação, específico, pergunta, contrário) com uma segunda frase que SEGURA (história, confissão, emoção, curiosidade).',
    '- Números só se vierem dos factos/notas; regras de risco (1% por operação, 15 min/dia) são permitidas. Nunca resultados nem promessas.',
    'Fórmulas que param o dedo:',
    por(PARA_DEDO),
    'Fórmulas que seguram:',
    por(SEGURA),
  ].join('\n')
}

/**
 * Formatos humanos que mais crescem no Instagram (estudo de 2/12/2026: 54 reels vistos frame a frame
 * de uma criadora PT com ~289 mil seguidores + regras públicas do Instagram em 2026; ficheiros em
 * /mnt/project-files/estudos/). Só formatos e mecânicas, nunca textos dela.
 */
export const FORMATOS_VIRAIS = [
  { id: 'cara-legendas', nome: 'Cara a falar ao telemóvel', receita: 'selfie em casa ou no escritório, título curto no topo nos primeiros 2 s, legendas palavra a palavra em cor de destaque, 7 a 30 s, uma ideia só' },
  { id: 'recurso-palavra', nome: 'Recurso grátis por palavra-chave', receita: 'promete um recurso concreto (guia, checklist, prompt, modelo) e pede UMA palavra nos comentários para o receber por DM; é o que gera mais comentários' },
  { id: 'prompt-copiavel', nome: 'Copia este comando', receita: 'no vídeo mostra o resultado e diz «está na legenda»; a legenda traz o prompt completo, pronto a copiar; é o formato mais guardado e enviado' },
  { id: 'alerta-util', nome: 'Alerta útil', receita: 'gancho de risco real («pode acontecer-te isto») + a acção em 1 passo + «guarda para não perderes»; nunca alarmismo falso' },
  { id: 'tutorial-ecra', nome: 'Tutorial com print de ecrã', receita: 'cara no canto ou voz + prints do telemóvel/computador com o passo marcado; 20 a 50 s; acaba com a palavra-chave' },
  { id: 'noticia-licao', nome: 'Notícia + lição', receita: 'cartão com o título de uma notícia do sector (mercados, IA, redes) e em 15 s a lição prática para quem vê; nunca expor a vida privada de pessoas' },
  { id: 'historia-pessoal', nome: 'História pessoal', receita: 'voz real do educador, sem gémeo nem avatar; vulnerabilidade + o que mudou + convite; conta-se uma vez por semana no máximo' },
  { id: 'frase-envio', nome: 'Frase para enviar a alguém', receita: 'slide ou ecrã de 4 a 7 s com uma frase que a pessoa quer mandar a um amigo; sem CTA de venda' },
  { id: 'contraste-regra', nome: 'Faria / não faria', receita: 'duas colunas ou dois planos: o que não farias e o que farias no lugar, 3 a 5 pares curtos; acaba com «guarda para a próxima vez»' },
  { id: 'lista-guardar', nome: 'Lista para guardar', receita: 'carrossel ou reel de 28 a 50 s com uma lista numerada útil (passos, erros, ferramentas), um ponto por plano ou diapositivo; é o que mais se guarda' },
] as const

export function blocoFormatosVirais(): string {
  return [
    'FORMATOS HUMANOS (escolhe um e diz qual em visual_brief):',
    ...FORMATOS_VIRAIS.map((f) => `· ${f.nome}: ${f.receita}.`),
    'MECÂNICA: o vídeo diz uma coisa útil sem pedir nada antes dos 3 s; o pedido vem em duas camadas, no fim do vídeo («comenta X e envio-te») e na legenda (palavra-chave em maiúsculas + «segue para mais»).',
    'PENSA EM ENVIOS: cada peça tem de ser algo que alguém quer enviar a um amigo ou guardar (o Instagram mede envios por alcance). Escreve como se falasses com uma pessoa, frases curtas, nada de discurso de marca.',
    'NUNCA: promessas de seguidores, de dinheiro ou de prazo («ÚLTIMOS DIAS» falso); excertos de filmes/séries de terceiros; logótipos de outras apps; truques para esconder coisas de alguém. Cena com pessoa gerada por IA leva o rótulo da Meta.',
  ].join('\n')
}

/** Formatos de carrossel que mais se guardam e enviam (mesmo estudo, 19 carrosséis vistos). */
export function blocoFormatosCarrossel(): string {
  return [
    'FORMATO DO CARROSSEL (escolhe o que melhor serve o tema):',
    '· Lista para guardar: passos, erros ou ferramentas numerados, um ponto por lâmina; é o que mais se guarda.',
    '· Faria / não faria: cada lâmina do meio põe lado a lado o erro comum e o que farias no lugar.',
    '· Antes de / checklist: o que verificar antes de uma decisão, uma verificação por lâmina.',
    'A capa promete o que a lista entrega, em até 7 palavras. A última lâmina diz para guardar ou enviar a quem precisa. Sem promessas, sem números de resultados.',
  ].join('\n')
}

/** Regras de legenda e de reel que valem em todo o lado. */
export function blocoLegendaReel(): string {
  return [
    'LEGENDA: 1.ª linha (até 125 caracteres) = gancho ou pedido, sem emoji no início. Parágrafos curtos. UM só pedido (comentar UMA palavra-chave em maiúsculas, sem espaços). Sem links na legenda. No máximo 5 hashtags específicas no fim (nada de #viral/#fyp). Escreve as expressões que alguém pesquisaria em texto corrido, não em hashtags.',
    'REEL: 0–2 s gancho (fala e texto no ecrã diferentes, com movimento); 2–7 s porque importa a quem vê; corpo com uma ideia por plano e o plano a mudar a cada 3–4 s; últimos 3 s entregam o que o gancho prometeu + o pedido; a última frase ecoa uma palavra do gancho (loop). 15 a 45 s.',
  ].join('\n')
}
