/**
 * DISPOSIÇÕES GRAVADAS (layouts com nome, como o «Gravar»/«Carregar» do TradingView: Ctrl+S e «.»).
 *
 * Uma disposição é a fotografia das chaves do gráfico (símbolo, temporalidade, gráficos na grelha,
 * indicadores, estratégias, Pine, escala, definições…). Ficam de fora as listas, os alertas, os
 * modelos e o resto que é da pessoa e não do ecrã. Os desenhos continuam por símbolo, como antes.
 *
 * Guarda-se em `mtmcharts_disposicoes` (prefixo mtmcharts_ → vai para a conta). Puro; testes em
 * __tests__/disposicoes.check.ts.
 */

export interface Disposicao { nome: string; em: string; simbolo: string; dados: Record<string, string> }

export const CHAVE_DISPOSICOES = 'mtmcharts_disposicoes'
export const CHAVE_DISPOSICAO_ATUAL = 'mtmcharts_disposicao_atual'
export const MAX_DISPOSICOES = 20
/** O estado da conta aceita até 200 000 caracteres por chave: fica-se bem abaixo. */
const MAX_TOTAL = 180_000

const FORA = new Set([
  CHAVE_DISPOSICOES, CHAVE_DISPOSICAO_ATUAL, 'mtmcharts_listas', 'mtmcharts_lista', 'mtmcharts_alertas', 'mtmcharts_alerta',
  'mtmcharts_disparos', 'mtmcharts_estado', 'mtmcharts_notificar', 'mtmcharts_pesquisas', 'mtmcharts_inputs_alerta',
  'mtmcharts_modelos', 'mtmcharts_modelos_definicoes', 'mtmcharts_tema', 'mtmcharts_tamanhos', 'mtmcharts_ordem_painel',
])

/** Esta chave faz parte de uma disposição? */
export function chaveDaDisposicao(k: string): boolean {
  if (FORA.has(k)) return false
  return k.startsWith('mtmcharts_') || k === 'mtmfunded_tfmtmcharts' || k === 'mtmfunded_grafico_tipo' || k === 'mtmfunded_estudos'
}

export function fotografarDisposicao(armazem: Pick<Storage, 'length' | 'key' | 'getItem'>): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < armazem.length; i++) {
    const k = armazem.key(i)
    if (!k || !chaveDaDisposicao(k)) continue
    const v = armazem.getItem(k)
    if (v != null && v.length < 40_000) out[k] = v
  }
  return out
}

export function lerDisposicoes(texto: string | null): Disposicao[] {
  try {
    const v = JSON.parse(texto || '[]')
    if (!Array.isArray(v)) return []
    return v.filter((d) => d && typeof d.nome === 'string' && typeof d.simbolo === 'string' && d.dados && typeof d.dados === 'object')
      .map((d) => ({ nome: String(d.nome).slice(0, 60), em: String(d.em ?? ''), simbolo: String(d.simbolo), dados: d.dados as Record<string, string> }))
  } catch { return [] }
}

/** Grava (ou substitui pelo nome) e devolve a lista nova; as mais antigas saem se passar do limite. */
export function gravarDisposicao(lista: Disposicao[], d: Disposicao): Disposicao[] {
  const nome = d.nome.trim().slice(0, 60) || 'Sem nome'
  let n = [{ ...d, nome }, ...lista.filter((x) => x.nome.toLowerCase() !== nome.toLowerCase())].slice(0, MAX_DISPOSICOES)
  while (n.length > 1 && JSON.stringify(n).length > MAX_TOTAL) n = n.slice(0, -1)
  return n
}

export function apagarDisposicao(lista: Disposicao[], nome: string): Disposicao[] {
  return lista.filter((x) => x.nome !== nome)
}

/** Escreve a disposição no armazém: as chaves dela entram, as da disposição que ela não tem saem. */
export function aplicarDisposicao(armazem: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>, d: Disposicao) {
  const tirar: string[] = []
  for (let i = 0; i < armazem.length; i++) { const k = armazem.key(i); if (k && chaveDaDisposicao(k) && !(k in d.dados)) tirar.push(k) }
  for (const k of tirar) armazem.removeItem(k)
  for (const [k, v] of Object.entries(d.dados)) { if (chaveDaDisposicao(k) && typeof v === 'string') { try { armazem.setItem(k, v) } catch { /* cheio */ } } }
  try { armazem.setItem(CHAVE_DISPOSICAO_ATUAL, d.nome) } catch { /* ok */ }
}
