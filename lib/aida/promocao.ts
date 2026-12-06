/**
 * Promoção das aulas e cursos dos educadores (pedido do Ricardo, 30/11). Primeiro caso: a Maria Costa
 * (She Is Faceless Academy, sala https://www.morethanmoney.pt/live/05b60ed9-…). A AIDA fala delas de forma
 * educativa e rotativa, sem exagero, sem se rotular IA como argumento de venda e sem prometer resultados.
 */
export const PLAYLIST_MARIA_COSTA = 'https://www.youtube.com/playlist?list=PLK3w_DvbNcTo'
export const SALA_MARIA_COSTA = 'https://www.morethanmoney.pt/live/05b60ed9-63a1-4d19-a8ee-52dab02e3765'

const FRASES = [
  'Se estás a montar uma presença faceless, as aulas da Maria Costa (She Is Faceless) são um bom ponto de partida',
  'A Maria Costa tem aulas sobre conteúdo faceless: se queres perceber a base antes de publicar, vale a pena ver',
  'Para quem quer começar a criar conteúdo sem mostrar a cara, a sessão da She Is Faceless ensina o método passo a passo',
]

/** Linha de promoção rotativa para a intervenção ou o bom dia. Puro e determinístico por dia. */
export function linhaPromocaoAulas(indice: number): string {
  const i = Math.abs(indice) % (FRASES.length + 1)
  // Na última variante, o membro pode rever as aulas na playlist (a sala continua a ser o destino principal).
  if (i === FRASES.length) return `🎓 Queres rever as aulas da She Is Faceless? Playlist: ${PLAYLIST_MARIA_COSTA}`
  return `🎓 ${FRASES[i]}. Sala: ${SALA_MARIA_COSTA}`
}

const FRASES_EN = [
  'If you are building a faceless presence, the She Is Faceless classes by Maria Costa are a good starting point',
  'Maria Costa teaches faceless content: if you want to understand the basics before you publish, it is worth a look',
  'For anyone who wants to create content without showing their face, the She Is Faceless session teaches the method step by step',
]

/** Versão EN da linha de promoção, com o mesmo índice da PT. Puro. */
export function linhaPromocaoAulasEN(indice: number): string {
  const i = Math.abs(indice) % (FRASES_EN.length + 1)
  if (i === FRASES_EN.length) return `🎓 Want to rewatch the She Is Faceless classes? Playlist: ${PLAYLIST_MARIA_COSTA}`
  return `🎓 ${FRASES_EN[i]}. Room: ${SALA_MARIA_COSTA}`
}

/** Nas corridas de interação, a AIDA menciona as aulas só em algumas (10h e 16h), para não virar publicidade. Puro. */
export function devePromoverAulas(hora: number): boolean {
  return hora === 10 || hora === 16
}
