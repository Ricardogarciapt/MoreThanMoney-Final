/**
 * LISTAS DE OBSERVAÇÃO DO MTM CHARTS (watchlists, como no TradingView) — várias listas com nome,
 * secções («### Nome»), marcas de cor por símbolo, ordenar, importar e exportar em texto.
 *
 * Guarda-se em localStorage `mtmcharts_listas` (o prefixo mtmcharts_ vai para a conta pelo
 * lib/mtmcharts/estado.ts). A lista antiga (`mtmcharts_lista`, só símbolos) passa a «Principal».
 * Puro; testes em __tests__/listas.check.ts.
 */
export interface Lista { id: string; nome: string; itens: string[] }
export interface Listas { ativa: string; listas: Lista[]; marcas: Record<string, string> }

export const CHAVE_LISTAS = 'mtmcharts_listas'
export const CHAVE_LISTA_ANTIGA = 'mtmcharts_lista'
export const LISTA_OMISSAO = ['### Metais', 'XAUUSD', '### Forex', 'EURUSD', 'GBPUSD', 'USDJPY', '### Índices', 'NAS100', 'US30', '### Cripto', 'BTCUSD']
export const MAX_LISTAS = 30
export const MAX_ITENS = 300
/** Cores das marcas (bandeiras) por símbolo. */
export const CORES_MARCA = ['#F23645', '#2962FF', '#089981', '#FF9800', '#9C27B0', '#00BCD4', '#E9C46A']

export const eSecao = (item: string) => item.startsWith('### ')
export const nomeSecao = (item: string) => item.slice(4)

let seq = 0
const novoId = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`

/** Símbolo limpo («oanda:xauusd» → «XAUUSD»); null se não for símbolo. */
export function limparSimbolo(s: string): string | null {
  const t = s.trim().split(':').pop()!.trim().toUpperCase().replace(/[^A-Z0-9._#-]/g, '')
  return /^[A-Z0-9._#-]{2,24}$/.test(t) ? t : null
}

export function novasListas(antiga?: string[] | null): Listas {
  const id = novoId()
  const itens = antiga?.length ? antiga.map((s) => limparSimbolo(s)).filter((s): s is string => !!s) : LISTA_OMISSAO
  return { ativa: id, listas: [{ id, nome: 'Principal', itens }], marcas: {} }
}

/** Lê do armazenamento (com migração da lista antiga); lixo dá as listas por omissão. */
export function lerListas(armazem: Pick<Storage, 'getItem'> | null): Listas {
  try {
    const v = JSON.parse(armazem?.getItem(CHAVE_LISTAS) ?? 'null')
    if (v && Array.isArray(v.listas) && v.listas.length) {
      const listas: Lista[] = v.listas
        .filter((l: Lista) => l && typeof l.id === 'string' && Array.isArray(l.itens))
        .map((l: Lista) => ({ id: l.id, nome: String(l.nome || 'Lista').slice(0, 40), itens: l.itens.filter((i) => typeof i === 'string').slice(0, MAX_ITENS) }))
        .slice(0, MAX_LISTAS)
      if (listas.length) {
        const marcas = v.marcas && typeof v.marcas === 'object' ? v.marcas as Record<string, string> : {}
        return { ativa: listas.some((l) => l.id === v.ativa) ? v.ativa : listas[0].id, listas, marcas }
      }
    }
  } catch { /* cai para baixo */ }
  let antiga: string[] | null = null
  try { const a = JSON.parse(armazem?.getItem(CHAVE_LISTA_ANTIGA) ?? 'null'); if (Array.isArray(a)) antiga = a } catch { /* nada */ }
  return novasListas(antiga)
}

export const listaAtiva = (l: Listas): Lista => l.listas.find((x) => x.id === l.ativa) ?? l.listas[0]
export const simbolosDe = (lista: Lista) => lista.itens.filter((i) => !eSecao(i))

const mudarAtiva = (l: Listas, f: (x: Lista) => Lista): Listas => ({ ...l, listas: l.listas.map((x) => (x.id === listaAtiva(l).id ? f(x) : x)) })

export function criarLista(l: Listas, nome: string, itens: string[] = []): Listas {
  if (l.listas.length >= MAX_LISTAS) return l
  const id = novoId()
  return { ...l, ativa: id, listas: [...l.listas, { id, nome: nome.trim().slice(0, 40) || 'Nova lista', itens }] }
}
export const renomearLista = (l: Listas, nome: string) => mudarAtiva(l, (x) => ({ ...x, nome: nome.trim().slice(0, 40) || x.nome }))
export const duplicarLista = (l: Listas) => criarLista(l, `${listaAtiva(l).nome} (cópia)`, [...listaAtiva(l).itens])
export function apagarLista(l: Listas): Listas {
  if (l.listas.length <= 1) return mudarAtiva(l, (x) => ({ ...x, itens: [] }))
  const resto = l.listas.filter((x) => x.id !== listaAtiva(l).id)
  return { ...l, ativa: resto[0].id, listas: resto }
}
export const escolherLista = (l: Listas, id: string): Listas => (l.listas.some((x) => x.id === id) ? { ...l, ativa: id } : l)

/** Junta símbolos (sem repetir) ao fim da lista, ou logo a seguir a uma secção. */
export function juntar(l: Listas, simbolos: string[], depoisDe?: string): Listas {
  return mudarAtiva(l, (x) => {
    const novos = simbolos.map(limparSimbolo).filter((s): s is string => !!s && !x.itens.includes(s))
    const unicos = [...new Set(novos)]
    if (!unicos.length) return x
    const i = depoisDe ? x.itens.indexOf(depoisDe) : -1
    const itens = i >= 0 ? [...x.itens.slice(0, i + 1), ...unicos, ...x.itens.slice(i + 1)] : [...x.itens, ...unicos]
    return { ...x, itens: itens.slice(0, MAX_ITENS) }
  })
}
export const tirar = (l: Listas, item: string) => mudarAtiva(l, (x) => ({ ...x, itens: x.itens.filter((i) => i !== item) }))
export const juntarSecao = (l: Listas, nome: string) => {
  const n = nome.trim().slice(0, 40)
  return n ? mudarAtiva(l, (x) => ({ ...x, itens: [...x.itens, `### ${n}`].slice(0, MAX_ITENS) })) : l
}
/** Move um item uma posição (−1 sobe, +1 desce) ou para um índice. */
export function mover(l: Listas, item: string, para: number | 'cima' | 'baixo'): Listas {
  return mudarAtiva(l, (x) => {
    const i = x.itens.indexOf(item); if (i < 0) return x
    const j = para === 'cima' ? i - 1 : para === 'baixo' ? i + 1 : para
    if (j < 0 || j >= x.itens.length || j === i) return x
    const itens = x.itens.slice(); itens.splice(i, 1); itens.splice(j, 0, item)
    return { ...x, itens }
  })
}
/** Ordena os símbolos dentro de cada secção. */
export function ordenar(l: Listas, cmp: (a: string, b: string) => number): Listas {
  return mudarAtiva(l, (x) => {
    const out: string[] = []
    let bloco: string[] = []
    const fechar = () => { out.push(...bloco.sort(cmp)); bloco = [] }
    for (const i of x.itens) { if (eSecao(i)) { fechar(); out.push(i) } else bloco.push(i) }
    fechar()
    return { ...x, itens: out }
  })
}
export function marcar(l: Listas, simbolo: string, cor: string | null): Listas {
  const marcas = { ...l.marcas }
  if (cor) marcas[simbolo] = cor; else delete marcas[simbolo]
  return { ...l, marcas }
}

/** Exporta como o TradingView (símbolos separados por vírgulas; secções com ###). */
export const exportar = (lista: Lista) => lista.itens.join(',')
/** Importa texto colado (vírgulas, espaços ou linhas; «###Secção» aceite). */
export function importar(texto: string): string[] {
  const out: string[] = []
  for (const bruto of texto.split(/[,\n\r\t]+/)) {
    const p = bruto.trim(); if (!p) continue
    if (p.startsWith('###')) { const n = p.replace(/^#+\s*/, '').trim(); if (n) out.push(`### ${n}`); continue }
    for (const parte of p.split(/\s+/)) { const s = limparSimbolo(parte); if (s && !out.includes(s)) out.push(s) }
  }
  return out.slice(0, MAX_ITENS)
}

/** Próximo/anterior símbolo da lista (setas do teclado, como no TradingView). */
export function vizinho(lista: Lista, atual: string, passo: 1 | -1): string | null {
  const s = simbolosDe(lista)
  if (!s.length) return null
  const i = s.indexOf(atual)
  if (i < 0) return s[0]
  return s[(i + passo + s.length) % s.length]
}
