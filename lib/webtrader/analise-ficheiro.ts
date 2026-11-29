/**
 * ANÁLISE EM FICHEIRO — o cliente descarrega a sua análise (desenhos + símbolo + intervalo) como
 * ficheiro .json e carrega-a mais tarde, em qualquer sessão. Não depende do gráfico nem de rede.
 *
 * Puro e sem imports (corre directamente com `node`); testes em __tests__/analise-ficheiro.check.ts.
 */

export const VERSAO_ANALISE = 1
export const TIPO_ANALISE = 'mtm-analise'
/** Limite de segurança: um ficheiro maior do que isto não é uma análise normal. */
export const MAX_BYTES_ANALISE = 200_000
export const MAX_DESENHOS_ANALISE = 200

export interface PontoAnalise { t: number; p: number }
export type DesenhoAnalise =
  | { id: string; tipo: 'horizontal'; p: number }
  | { id: string; tipo: 'tendencia' | 'fibo'; a: PontoAnalise; b: PontoAnalise }
  | { id: string; tipo: 'texto'; a: PontoAnalise; texto: string }

export interface Analise {
  tipo: typeof TIPO_ANALISE
  versao: typeof VERSAO_ANALISE
  nome: string
  simbolo: string
  intervalo: string
  criadoEm: string
  desenhos: DesenhoAnalise[]
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const ponto = (x: unknown): x is PontoAnalise => !!x && num((x as PontoAnalise).t) && num((x as PontoAnalise).p)

/** Um desenho é válido se tiver a forma certa para a sua ferramenta. */
export function desenhoValido(d: unknown): d is DesenhoAnalise {
  const x = d as DesenhoAnalise
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || x.id.length > 64) return false
  if (x.tipo === 'horizontal') return num((x as { p: unknown }).p)
  if (x.tipo === 'tendencia' || x.tipo === 'fibo') return ponto((x as { a: unknown }).a) && ponto((x as { b: unknown }).b)
  if (x.tipo === 'texto') {
    const t = x as { a: unknown; texto: unknown }
    return ponto(t.a) && typeof t.texto === 'string' && t.texto.length <= 80
  }
  return false
}

/** Constrói o ficheiro a partir do estado atual do gráfico. Os desenhos inválidos saem. */
export function criarAnalise(input: {
  nome: string
  simbolo: string
  intervalo: string
  desenhos: unknown[]
  agora?: Date
}): Analise {
  const nome = input.nome.trim().slice(0, 80) || 'Análise'
  const desenhos = input.desenhos.filter(desenhoValido).slice(0, MAX_DESENHOS_ANALISE)
  return {
    tipo: TIPO_ANALISE,
    versao: VERSAO_ANALISE,
    nome,
    simbolo: input.simbolo,
    intervalo: input.intervalo,
    criadoEm: (input.agora ?? new Date()).toISOString(),
    desenhos,
  }
}

export type ResultadoLeitura = { ok: true; analise: Analise } | { ok: false; erro: string }

/** Lê um texto JSON vindo de um upload. Nunca lança: devolve o motivo do erro. */
export function lerAnalise(texto: string): ResultadoLeitura {
  if (texto.length > MAX_BYTES_ANALISE) return { ok: false, erro: 'Ficheiro demasiado grande para ser uma análise.' }
  let v: any
  try { v = JSON.parse(texto) } catch { return { ok: false, erro: 'O ficheiro não é JSON válido.' } }
  if (!v || typeof v !== 'object' || v.tipo !== TIPO_ANALISE) return { ok: false, erro: 'Não é uma análise MTM.' }
  if (v.versao !== VERSAO_ANALISE) return { ok: false, erro: `Versão ${String(v.versao)} não suportada.` }
  if (typeof v.simbolo !== 'string' || !v.simbolo || v.simbolo.length > 64) return { ok: false, erro: 'Símbolo em falta ou inválido.' }
  if (typeof v.intervalo !== 'string' || !v.intervalo || v.intervalo.length > 8) return { ok: false, erro: 'Intervalo em falta ou inválido.' }
  if (!Array.isArray(v.desenhos) || v.desenhos.length > MAX_DESENHOS_ANALISE) return { ok: false, erro: 'Lista de desenhos inválida.' }
  if (!v.desenhos.every(desenhoValido)) return { ok: false, erro: 'Há desenhos com formato inválido.' }
  return {
    ok: true,
    analise: {
      tipo: TIPO_ANALISE,
      versao: VERSAO_ANALISE,
      nome: typeof v.nome === 'string' ? v.nome.trim().slice(0, 80) || 'Análise' : 'Análise',
      simbolo: v.simbolo,
      intervalo: v.intervalo,
      criadoEm: typeof v.criadoEm === 'string' ? v.criadoEm : new Date(0).toISOString(),
      desenhos: v.desenhos,
    },
  }
}

/** Nome do ficheiro para descarregar, sem caracteres problemáticos. */
export function nomeFicheiroAnalise(a: Pick<Analise, 'nome' | 'simbolo' | 'intervalo'>): string {
  const base = `${a.simbolo}-${a.intervalo}-${a.nome}`.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return `${base || 'analise'}.mtm.json`
}
