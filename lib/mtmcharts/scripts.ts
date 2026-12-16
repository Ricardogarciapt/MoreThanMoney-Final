/** Consola de scripts do MTM Charts — validação comum às rotas. */

export const MAX_SCRIPTS_POR_UTILIZADOR = 100
export const MAX_CODIGO = 200_000

export type TipoScript = 'indicador' | 'estrategia' | 'biblioteca'

/** O tipo lê-se da declaração do Pine: strategy(…) → estratégia, library(…) → biblioteca. */
export function tipoDoCodigo(codigo: string): TipoScript {
  const semComentarios = codigo.replace(/\/\/.*$/gm, '')
  if (/^\s*strategy\s*\(/m.test(semComentarios)) return 'estrategia'
  if (/^\s*library\s*\(/m.test(semComentarios)) return 'biblioteca'
  return 'indicador'
}

/** O título da declaração (indicator("Nome", …)), para nomear um script novo. */
export function tituloDoCodigo(codigo: string): string | null {
  const m = codigo.match(/^\s*(?:indicator|strategy|library|study)\s*\(\s*(?:title\s*=\s*)?["']([^"']{1,80})["']/m)
  return m ? m[1] : null
}

/** Link de um script publicado no TradingView (tradingview.com/script/<id>-… ou PUB;<hex>). */
export function normalizarOrigemTV(v: unknown): string | null | { erro: string } {
  if (v == null || v === '') return null
  const s = String(v).trim()
  if (/^PUB;[0-9a-f]{32}$/i.test(s)) return s
  try {
    const u = new URL(s)
    if (!/(^|\.)tradingview\.com$/.test(u.hostname) || !u.pathname.startsWith('/script/')) return { erro: 'O link tem de ser de um script do TradingView (tradingview.com/script/…).' }
    return `https://www.tradingview.com${u.pathname}`
  } catch { return { erro: 'Link inválido.' } }
}

/** Autor e licença do cabeçalho habitual de um script open-source do TradingView. */
export function metadadosDoCodigo(codigo: string): { autor: string | null; licenca: string | null } {
  const licenca = codigo.match(/Mozilla Public License 2\.0|MPL[- ]?2\.0/i) ? 'MPL-2.0'
    : codigo.match(/Creative Commons[^\n]{0,60}/i)?.[0]?.trim() ?? null
  const autor = codigo.match(/©\s*([A-Za-z0-9_.-]{2,40})/)?.[1] ?? null
  return { autor, licenca }
}

export interface LinhaScript { nome: string; codigo: string; tipo: TipoScript; origem_url: string | null; autor: string | null; licenca: string | null }

export function validarScript(b: Record<string, unknown>): { erro: string } | { linha: LinhaScript } {
  const codigo = typeof b.codigo === 'string' ? b.codigo : ''
  if (codigo.length > MAX_CODIGO) return { erro: 'O script é demasiado grande (máx. 200 000 caracteres).' }
  const nome = (typeof b.nome === 'string' && b.nome.trim() ? b.nome.trim() : tituloDoCodigo(codigo) ?? 'Script sem nome').slice(0, 80)
  const origem = normalizarOrigemTV(b.origem_url)
  if (origem && typeof origem === 'object') return origem
  const meta = metadadosDoCodigo(codigo)
  return {
    linha: {
      nome, codigo, tipo: tipoDoCodigo(codigo), origem_url: origem,
      autor: typeof b.autor === 'string' && b.autor.trim() ? b.autor.trim().slice(0, 60) : meta.autor,
      licenca: typeof b.licenca === 'string' && b.licenca.trim() ? b.licenca.trim().slice(0, 60) : meta.licenca,
    },
  }
}
