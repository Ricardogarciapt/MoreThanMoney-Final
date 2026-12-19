/**
 * VELAS PRÓPRIAS (16/12, pedido do Ricardo: «rapidez, boa leitura e fiabilidade em todos os ativos»).
 *
 * O motor do VPS recebe os nossos preços ao vivo (conector MT5: forex, ouro, prata; TradeLocker:
 * índices; Binance: cripto) e publica-os no WS /precos. O mtm-vigias liga-se a esse WS, junta os
 * ticks em velas de 1 minuto (bid, como a vela viva do gráfico) e grava-as em `mercado_velas_m1`.
 *
 * As velas das referências públicas (Yahoo/Binance, lib/mercado) continuam a dar o histórico antigo
 * e a servir de reserva; por cima delas, a partir da primeira vela nossa, ganham as nossas. Assim os
 * índices e a prata (futuros da CME no Yahoo, ~10 min de atraso) deixam de chegar tarde aos alertas.
 *
 * Puro onde dá (agregador, junção); testes em __tests__/velas-proprias.check.ts.
 */

import { fimDeSemanaFx, marketKindForSymbol } from '../mtmcopy/market-hours'

/**
 * Fim de semana cambial para este símbolo (cripto nunca fecha). Ao fim de semana o motor continua a
 * repetir o último preço de sexta: sem isto gravavam-se ~2 900 velas planas por símbolo e o M1/M5
 * do gráfico mostrava só traços em vez das velas de sexta (19/12, Ricardo: «deves apresentar sempre velas»).
 */
export function fechadoFimDeSemana(symbol: string, tSeg: number): boolean {
  return marketKindForSymbol(symbol) !== 'crypto' && fimDeSemanaFx(new Date(tSeg * 1000))
}

export interface VelaM1 { t: number; o: number; h: number; l: number; c: number; n: number }
export interface VelaSimples { t: number; o: number; h: number; l: number; c: number; v?: number }

export const TABELA_VELAS_PROPRIAS = 'mercado_velas_m1'

/** Quanto se guarda (memória no VPS e janela que o site lê): chega para alertas e para o gráfico recente. */
export const JANELA_PROPRIAS_SEG = 24 * 3600
/** Retenção na base (apagadas uma vez por dia). 30 símbolos × 1 440 × 7 ≈ 300 mil linhas (~30 MB). */
export const RETENCAO_PROPRIAS_DIAS = 7

/**
 * Junta ticks em velas de 1 minuto, por símbolo. Para a base sai só a vela FECHADA, uma vez, em lote
 * (uma escrita por minuto para todos os símbolos — nada de updates por tick). As últimas 24 h ficam
 * em memória para o próprio processo (os alertas do mtm-vigias leem daqui, sem ir à base).
 */
export class AgregadorM1 {
  private velas = new Map<string, Map<number, VelaM1>>()
  private entregues = new Map<string, number>()

  tick(symbol: string, preco: number, emMs: number) {
    if (!(preco > 0) || !Number.isFinite(emMs)) return
    if (fechadoFimDeSemana(symbol, emMs / 1000)) return // preço repetido de sexta, não é mercado
    const t = Math.floor(emMs / 60_000) * 60
    if (t <= (this.entregues.get(symbol) ?? -1)) return // tick atrasado de um minuto já fechado
    let porT = this.velas.get(symbol)
    if (!porT) { porT = new Map(); this.velas.set(symbol, porT) }
    const v = porT.get(t)
    if (!v) porT.set(t, { t, o: preco, h: preco, l: preco, c: preco, n: 1 })
    else { v.h = Math.max(v.h, preco); v.l = Math.min(v.l, preco); v.c = preco; v.n++ }
  }

  /** As velas que fecharam desde a última vez (cada uma sai uma só vez); esquece o que passou das 24 h. */
  fechadas(agoraMs = Date.now()): Array<VelaM1 & { symbol: string }> {
    const atual = Math.floor(agoraMs / 60_000) * 60
    const out: Array<VelaM1 & { symbol: string }> = []
    for (const [symbol, porT] of this.velas) {
      const ja = this.entregues.get(symbol) ?? -1
      let maior = ja
      for (const [t, v] of porT) if (t < atual && t > ja) { out.push({ symbol, ...v }); maior = Math.max(maior, t) }
      this.entregues.set(symbol, maior)
      for (const t of porT.keys()) if (t < atual - JANELA_PROPRIAS_SEG) porT.delete(t)
    }
    return out
  }

  /** As velas fechadas de um símbolo desde `desdeSeg` (memória, sem base). */
  lerFechadas(symbol: string, desdeSeg: number, agoraMs = Date.now()): VelaM1[] {
    const atual = Math.floor(agoraMs / 60_000) * 60
    const porT = this.velas.get(symbol)
    if (!porT) return []
    return [...porT.values()].filter((v) => v.t >= desdeSeg && v.t < atual).sort((a, b) => a.t - b.t)
  }
}

/** O agregador do processo atual, quando há um (só no mtm-vigias). */
const G = globalThis as unknown as { __mtmVelasProprias?: AgregadorM1 }
export const registarAgregadorLocal = (a: AgregadorM1) => { G.__mtmVelasProprias = a }
export const agregadorLocal = (): AgregadorM1 | undefined => G.__mtmVelasProprias

/** Agrega velas de 1 min num timeframe (segundos), alinhado à época UTC (como o resto do gráfico). */
export function agregarM1(m1: VelaM1[], tfSeg: number): VelaSimples[] {
  if (tfSeg <= 60) return m1.map((v) => ({ t: v.t, o: v.o, h: v.h, l: v.l, c: v.c, v: v.n }))
  const out: VelaSimples[] = []
  let cur: VelaSimples | null = null
  for (const v of [...m1].sort((a, b) => a.t - b.t)) {
    const t = Math.floor(v.t / tfSeg) * tfSeg
    if (!cur || cur.t !== t) { if (cur) out.push(cur); cur = { t, o: v.o, h: v.h, l: v.l, c: v.c, v: v.n } }
    else { cur.h = Math.max(cur.h, v.h); cur.l = Math.min(cur.l, v.l); cur.c = v.c; cur.v = (cur.v ?? 0) + v.n }
  }
  if (cur) out.push(cur)
  return out
}

/**
 * Junta as nossas velas às da referência: a partir da primeira vela COMPLETA nossa (o primeiro balde
 * cujo início já tínhamos a gravar), ganham as nossas; antes disso fica a referência.
 */
export function juntarProprias<T extends VelaSimples>(ref: T[], m1: VelaM1[], tfSeg: number, limite: number): T[] {
  if (!m1.length) return ref
  const primeiroMin = Math.min(...m1.map((v) => v.t))
  const inicio = Math.ceil(primeiroMin / tfSeg) * tfSeg
  const nossas = agregarM1(m1.filter((v) => v.t >= inicio), tfSeg)
  if (!nossas.length) return ref
  const corte = nossas[0].t
  const fim = nossas[nossas.length - 1].t
  const antes = ref.filter((v) => v.t < corte)
  // Se o nosso preço parou (motor em baixo), a referência continua a partir daí: reserva, não buraco.
  const depois = ref.filter((v) => v.t > fim)
  return [...antes, ...(nossas as unknown as T[]), ...depois].slice(-limite)
}
