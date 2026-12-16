/**
 * Preferências por estudo no MTM Charts (16/12, menu ⋯ da legenda à TradingView): favoritos,
 * visibilidade nos intervalos e as entradas (inputs) das estratégias MTM. Ficam no browser.
 * Ids: `ind:<chave>` (biblioteca), `est:<chave>` (estratégias/indicadores MTM), `pine`.
 */
import { TIMEFRAMES_GRAFICO } from "@/lib/webtrader/timeframes"

const CHAVE_FAV = "mtmcharts_fav_estudos"
const CHAVE_VIS = "mtmcharts_vis_intervalos"
const CHAVE_INPUTS = "mtmcharts_inputs_casa"
export const EVENTO_PREFS_ESTUDOS = "mtmcharts-prefs-estudos"

function ler<T>(k: string, omissao: T): T {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : omissao } catch { return omissao }
}
function gravar(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); window.dispatchEvent(new Event(EVENTO_PREFS_ESTUDOS)) } catch { /* ok */ }
}

export const lerFavoritos = () => ler<string[]>(CHAVE_FAV, [])
export function alternarFavorito(id: string) {
  const l = lerFavoritos()
  gravar(CHAVE_FAV, l.includes(id) ? l.filter((x) => x !== id) : [...l, id])
}

/** Intervalos onde o estudo aparece. Sem entrada = em todos. */
export const INTERVALOS_VIS = TIMEFRAMES_GRAFICO
export const lerVisibilidade = () => ler<Record<string, string[]>>(CHAVE_VIS, {})
export function gravarVisibilidade(id: string, tfs: string[] | null) {
  const m = lerVisibilidade()
  if (!tfs || tfs.length >= INTERVALOS_VIS.length) delete m[id]; else m[id] = tfs
  gravar(CHAVE_VIS, m)
}
export function visivelNoIntervalo(vis: Record<string, string[]>, id: string, tf: string | null) {
  const l = vis[id]
  return !l || !tf || l.includes(tf)
}

export const lerInputsCasa = () => ler<Record<string, Record<string, unknown>>>(CHAVE_INPUTS, {})
export function gravarInputsCasa(chave: string, v: Record<string, unknown> | null) {
  const m = lerInputsCasa()
  if (!v || !Object.keys(v).length) delete m[chave]; else m[chave] = v
  gravar(CHAVE_INPUTS, m)
}

/** As entradas (definições) de cada estratégia MTM, como o motor Pine as leu na última corrida. */
const DEFS = new Map<string, unknown[]>()
export const EVENTO_DEFS_CASA = "mtmcharts-defs-casa"
export function guardarDefsCasa(chave: string, defs: unknown[]) {
  DEFS.set(chave, defs)
  try { window.dispatchEvent(new CustomEvent(EVENTO_DEFS_CASA, { detail: chave })) } catch { /* ok */ }
}
export const defsCasa = (chave: string) => DEFS.get(chave) ?? null
