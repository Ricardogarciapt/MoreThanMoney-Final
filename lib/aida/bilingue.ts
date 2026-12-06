/**
 * POSTS DA AIDA EM PT E EN (pedido do Ricardo, 6/12/2026).
 *
 * Cada post que a AIDA publica de forma agendada (bom dia, aviso de aula) sai com o mesmo conteúdo
 * em português de Portugal e em inglês, no mesmo post: o bloco PT primeiro e, por baixo, o bloco EN.
 * Assim um post só gera uma notificação, uma marca de dedupe e uma entrada no Skool.
 *
 * Puro: sem acesso à base de dados nem à rede.
 */

export const ROTULO_EN = '\n\n🇬🇧 English\n\n'

/** Junta o bloco PT e o bloco EN no mesmo post. Puro. */
export function bilingue(pt: string, en: string): string {
  return `${pt}${ROTULO_EN}${en}`
}

/** Versão EN de um texto só para o bloco EN (sem marca). Puro. Útil em testes e no Skool. */
export function soBloco(texto: string, idioma: 'pt' | 'en'): string {
  const i = texto.indexOf(ROTULO_EN)
  if (i < 0) return texto
  return idioma === 'pt' ? texto.slice(0, i) : texto.slice(i + ROTULO_EN.length)
}
