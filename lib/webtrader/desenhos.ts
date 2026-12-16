/**
 * DESENHOS NO GRÁFICO DO WEBTRADER — linha horizontal, linha de tendência, Fibonacci e texto, como
 * no MT5 e no TradeLocker. Guardam-se no browser, por símbolo (não vão ao servidor).
 *
 * Um ponto guarda o tempo da vela (segundos unix) e o preço: assim o desenho fica no sítio ao mudar
 * de timeframe ou ao carregar mais histórico. Puro; testes em __tests__/desenhos.check.ts.
 */
export type FerramentaDesenho =
  | 'horizontal' | 'vertical' | 'tendencia' | 'raio' | 'alargada' | 'seta' | 'retangulo' | 'canal'
  | 'fibo' | 'regua' | 'longa' | 'curta' | 'texto'

export interface PontoDesenho { t: number; p: number }

export type Desenho =
  | { id: string; tipo: 'horizontal'; p: number }
  | { id: string; tipo: 'vertical'; t: number }
  | { id: string; tipo: 'tendencia' | 'raio' | 'alargada' | 'seta' | 'retangulo' | 'fibo' | 'regua'; a: PontoDesenho; b: PontoDesenho }
  /** Canal paralelo: A–B é a primeira linha; C dá a distância da paralela. */
  | { id: string; tipo: 'canal'; a: PontoDesenho; b: PontoDesenho; c: PontoDesenho }
  /** Posição longa/curta (TradingView): A = entrada, B = stop, C = alvo (só o preço; o fim do caixote é o tempo de C). */
  | { id: string; tipo: 'longa' | 'curta'; a: PontoDesenho; b: PontoDesenho; c: PontoDesenho }
  | { id: string; tipo: 'texto'; a: PontoDesenho; texto: string }

/** Quantos cliques cada ferramenta pede. */
export const CLIQUES: Record<FerramentaDesenho, 1 | 2 | 3> = {
  horizontal: 1, vertical: 1, texto: 1,
  tendencia: 2, raio: 2, alargada: 2, seta: 2, retangulo: 2, fibo: 2, regua: 2,
  canal: 3, longa: 3, curta: 3,
}

/** Risco:retorno de uma posição desenhada (alvo ÷ stop, em distância ao preço de entrada). */
export function riscoRetorno(entrada: number, stop: number, alvo: number): number | null {
  const r = Math.abs(entrada - stop)
  return r > 0 ? Math.abs(alvo - entrada) / r : null
}

/** Preço da linha A–B no tempo t (prolongada para os dois lados). */
export function precoNaLinha(a: PontoDesenho, b: PontoDesenho, t: number): number {
  return b.t === a.t ? b.p : a.p + ((b.p - a.p) * (t - a.t)) / (b.t - a.t)
}

/** Os níveis clássicos da retração de Fibonacci (0 = ponto B, 1 = ponto A). */
export const NIVEIS_FIBO = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

/** Preço de cada nível entre A (início do movimento) e B (fim). */
export function niveisFibo(a: number, b: number): Array<{ nivel: number; preco: number }> {
  return NIVEIS_FIBO.map((nivel) => ({ nivel, preco: b - (b - a) * nivel }))
}

let seq = 0
const novoId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`

/** O desenho que os cliques dados completam, ou null se ainda faltam cliques. */
export function criarDesenho(ferramenta: FerramentaDesenho, pontos: PontoDesenho[], texto = ''): Desenho | null {
  if (pontos.length < CLIQUES[ferramenta]) return null
  const [a, b, c] = pontos
  if (ferramenta === 'horizontal') return { id: novoId(), tipo: 'horizontal', p: a.p }
  if (ferramenta === 'vertical') return { id: novoId(), tipo: 'vertical', t: a.t }
  if (ferramenta === 'texto') return texto.trim() ? { id: novoId(), tipo: 'texto', a, texto: texto.trim().slice(0, 80) } : null
  if (ferramenta === 'canal' || ferramenta === 'longa' || ferramenta === 'curta') return { id: novoId(), tipo: ferramenta, a, b, c }
  return { id: novoId(), tipo: ferramenta, a, b }
}

const chave = (symbol: string) => `mtm_desenhos:${symbol}`

/** Lê os desenhos guardados; um valor estragado dá lista vazia, nunca um gráfico partido. */
export function lerDesenhos(symbol: string, armazem: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): Desenho[] {
  try {
    const v = JSON.parse(armazem?.getItem(chave(symbol)) ?? '[]')
    return Array.isArray(v) ? v.filter(valido) : []
  } catch { return [] }
}

export function guardarDesenhos(symbol: string, desenhos: Desenho[], armazem: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
  try { armazem?.setItem(chave(symbol), JSON.stringify(desenhos.slice(-200))) } catch { /* cheio ou bloqueado */ }
}

const DOIS = new Set<string>(['tendencia', 'raio', 'alargada', 'seta', 'retangulo', 'fibo', 'regua'])
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const ponto = (x: unknown) => !!x && num((x as PontoDesenho).t) && num((x as PontoDesenho).p)
function valido(d: unknown): d is Desenho {
  const x = d as Desenho
  if (!x || typeof x.id !== 'string') return false
  if (x.tipo === 'horizontal') return num(x.p)
  if (x.tipo === 'vertical') return num(x.t)
  if (x.tipo === 'canal' || x.tipo === 'longa' || x.tipo === 'curta') return ponto(x.a) && ponto(x.b) && ponto(x.c)
  if (DOIS.has(x.tipo)) return ponto((x as { a: unknown }).a) && ponto((x as { b: unknown }).b)
  if (x.tipo === 'texto') return ponto(x.a) && typeof x.texto === 'string'
  return false
}
