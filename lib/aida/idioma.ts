/**
 * IDIOMA DA AIDA (pedido do Ricardo, 2/12/2026): membros que não falam português.
 *
 * A AIDA responde no idioma de quem lhe escreveu. Por omissão (e sempre que não há certeza) fica
 * em português de Portugal, que é a voz da casa. Idiomas suportados: pt, en, fr, de, es.
 *
 * Deteção por vocabulário de função (artigos, pronomes, palavras muito comuns), sem dependências.
 * Só muda de idioma quando um idioma estrangeiro marca mais pontos do que o português, por isso
 * uma mensagem curta e ambígua («ok», «sim», «@aida») fica em PT.
 */

export type IdiomaAida = 'pt' | 'en' | 'fr' | 'de' | 'es'

export const IDIOMAS_AIDA: IdiomaAida[] = ['pt', 'en', 'fr', 'de', 'es']

/**
 * Regra do Ricardo (7/12/2026): na app MTM System a AIDA escreve SEMPRE em português; a tradução
 * fica a cargo do tradutor da própria app. A deteção de idioma (acima) só vale para o Skool e
 * para o que não passa pela app.
 */
export const IDIOMA_CHAT_APP: IdiomaAida = 'pt'

/** Nome do idioma em inglês, para instruções ao modelo. */
export const NOME_IDIOMA: Record<IdiomaAida, string> = {
  pt: 'Portuguese (Portugal)',
  en: 'English',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
}

// Palavras que quase só aparecem num idioma. Evitam-se as que existem em vários («de», «a», «no»).
const VOCABULARIO: Record<IdiomaAida, Set<string>> = {
  pt: new Set([
    'não', 'você', 'vocês', 'obrigado', 'obrigada', 'olá', 'tenho', 'estou', 'está', 'estás', 'uma', 'também',
    'mas', 'muito', 'meu', 'minha', 'isso', 'para', 'com', 'pode', 'podes', 'queria', 'ajuda', 'tu', 'eu', 'é', 'são',
  ]),
  en: new Set([
    'the', 'and', 'is', 'are', 'you', 'your', 'what', 'how', 'this', 'that', 'with', 'for', 'it', 'my', 'i',
    'can', 'not', 'have', 'thanks', 'hello', 'hi', 'please', 'would', 'should', 'why', 'where', 'when',
  ]),
  fr: new Set([
    'le', 'la', 'les', 'et', 'est', 'vous', 'je', 'une', 'des', 'pour', 'avec', 'pas', 'mais', 'sur',
    'merci', 'bonjour', 'ce', 'qui', "c'est", 'suis', 'très', 'comment', 'peux', 'bien',
  ]),
  de: new Set([
    'der', 'die', 'das', 'und', 'ist', 'ich', 'nicht', 'mit', 'ein', 'eine', 'zu', 'auf', 'für',
    'danke', 'bitte', 'wir', 'auch', 'aber', 'hallo', 'wie', 'kann', 'sind', 'habe',
  ]),
  es: new Set([
    'el', 'los', 'las', 'y', 'es', 'para', 'con', 'por', 'una', 'gracias', 'hola', 'qué', 'cómo',
    'yo', 'muy', 'pero', 'tengo', 'está', 'puedo', 'porque', 'cuál', 'buenos', 'necesito',
  ]),
}

/** Idioma provável de um texto. Puro. Devolve 'pt' quando não há sinal claro. */
export function idiomaDaMensagem(texto: string | null | undefined): IdiomaAida {
  const palavras = String(texto ?? '').toLowerCase().match(/[\p{L}']+/gu) ?? []
  const pontos: Record<IdiomaAida, number> = { pt: 0, en: 0, fr: 0, de: 0, es: 0 }
  for (const p of palavras) {
    for (const idioma of IDIOMAS_AIDA) if (VOCABULARIO[idioma].has(p)) pontos[idioma]++
  }
  let melhor: IdiomaAida = 'pt'
  for (const idioma of IDIOMAS_AIDA) {
    if (idioma !== 'pt' && pontos[idioma] > pontos[melhor]) melhor = idioma
  }
  return melhor === 'pt' || pontos[melhor] <= pontos.pt ? 'pt' : melhor
}

/** Idioma de uma conversa: o da mensagem mais recente que não seja da própria AIDA. Puro. */
export function idiomaDaConversa(mensagens: { content: string | null }[], marcaAida: string): IdiomaAida {
  for (const m of mensagens) {
    const texto = String(m.content ?? '')
    if (!texto || texto.startsWith(marcaAida)) continue
    return idiomaDaMensagem(texto)
  }
  return 'pt'
}
