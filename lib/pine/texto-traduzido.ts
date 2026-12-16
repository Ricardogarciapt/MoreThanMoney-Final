/**
 * Tradução dos textos que o Pine desenha no gráfico (etiquetas, caixas, tabelas, marcas).
 * O motor não conhece línguas: quem monta o gráfico (MTM Charts) regista aqui o tradutor.
 */
let tradutor: ((s: string) => string) | null = null

export function definirTradutorTexto(f: ((s: string) => string) | null) { tradutor = f }

export function trTexto(s: string): string {
  if (!tradutor || !s) return s
  try { return s.split("\n").map((l) => tradutor!(l)).join("\n") } catch { return s }
}
