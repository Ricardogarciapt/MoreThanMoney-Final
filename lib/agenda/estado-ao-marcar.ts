/**
 * QUE ESTADO GANHA O NEGÓCIO QUANDO A PESSOA MARCA UMA CHAMADA (30/11/2026).
 *
 * Os tipos de venda da agenda (apresentação, corretora, copytrading, fecho de alto valor) estavam a
 * pôr o negócio em «qualificado», e um negócio já existente nem mudava de estado. Resultado: zero
 * negócios em «marcado» no pipeline, e o closer nunca sabia que tinha uma apresentação.
 *
 * Regra: uma chamada de venda marcada é «marcado». Só se avança — um negócio que já está mais à
 * frente (apresentado, ganho, perdido) não recua por causa de uma marcação.
 */
const ANTES_DE_MARCADO = new Set(['lead', 'contactado', 'qualificado', 'no_show', 'novo'])

/** O estado que a marcação dá a um negócio novo deste tipo. */
export function estadoDeNegocioNovo(estadoDoTipo: string): string {
  return estadoDoTipo === 'qualificado' ? 'marcado' : estadoDoTipo
}

/** O estado para onde um negócio existente avança, ou null se fica como está. */
export function estadoAoMarcar(estadoDoTipo: string, estadoActual: string | null): 'marcado' | null {
  if (estadoDeNegocioNovo(estadoDoTipo) !== 'marcado') return null
  return ANTES_DE_MARCADO.has(String(estadoActual ?? 'lead')) ? 'marcado' : null
}
