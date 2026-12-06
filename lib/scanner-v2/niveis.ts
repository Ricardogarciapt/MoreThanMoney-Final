/**
 * NÍVEIS DO SINAL NO GRÁFICO — puro. Converte um alerta de /api/mtm-alerts no que se desenha:
 * marcador de entrada na vela certa, e as linhas de entrada, SL e TPs.
 */

export interface AlertaScanner {
  id: string
  ticker: string | null
  timeframe: string | null
  direction: "buy" | "sell" | "neutral"
  entry: number | null
  stopLoss: number | null
  takeProfits: number[]
  strategy: string | null
  createdAt: string | null
}

export interface VelaTempo { time: number }

export interface LinhaNivel { preco: number; titulo: string; cor: string }

export interface MarcadorSinal { time: number; posicao: "aboveBar" | "belowBar"; cor: string; forma: "arrowUp" | "arrowDown"; texto: string }

/** O sinal só se desenha se tiver preço de entrada e o símbolo for o do gráfico. */
export function sinalDesenhavel(a: AlertaScanner, simbolo: string): boolean {
  if (a.direction === "neutral" || a.entry == null || !Number.isFinite(a.entry)) return false
  const t = (a.ticker ?? "").toUpperCase().replace(/^.*:/, "")
  return t === simbolo.toUpperCase().replace(/^.*:/, "")
}

/** Linhas de preço do sinal: entrada, SL e cada TP. */
export function niveisDoSinal(a: AlertaScanner): LinhaNivel[] {
  const out: LinhaNivel[] = []
  if (a.entry != null) out.push({ preco: a.entry, titulo: "Entrada", cor: "#E9C46A" })
  if (a.stopLoss != null && Number.isFinite(a.stopLoss)) out.push({ preco: a.stopLoss, titulo: "SL", cor: "#ef5350" })
  a.takeProfits.forEach((tp, i) => {
    if (Number.isFinite(tp)) out.push({ preco: tp, titulo: `TP${i + 1}`, cor: "#26a69a" })
  })
  return out
}

/** Marcador na vela de fecho/abertura mais próxima ANTES do momento do sinal (nunca no futuro). */
export function marcadorDoSinal(a: AlertaScanner, velas: VelaTempo[]): MarcadorSinal | null {
  if (!velas.length || !a.createdAt) return null
  const alvo = Math.floor(new Date(a.createdAt).getTime() / 1000)
  if (!Number.isFinite(alvo)) return null
  let escolhida: VelaTempo | null = null
  for (const v of velas) {
    if (v.time <= alvo) escolhida = v
    else break
  }
  if (!escolhida) return null
  const compra = a.direction === "buy"
  return {
    time: escolhida.time,
    posicao: compra ? "belowBar" : "aboveBar",
    cor: compra ? "#26a69a" : "#ef5350",
    forma: compra ? "arrowUp" : "arrowDown",
    texto: `${compra ? "BUY" : "SELL"}${a.strategy ? ` · ${a.strategy}` : ""}`,
  }
}
