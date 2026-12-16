/**
 * DEFINIÇÕES DO GRÁFICO do MTM Charts (16/12, pedido do Ricardo) — o «Definições» do TradingView:
 * velas, grelha, mira, linha do último preço, marca de água, escalas, tempo. Guardadas no browser
 * (prefixo mtmcharts_, por isso vão para a conta com o resto do estado) e aplicadas em direto a
 * todos os gráficos abertos por um evento da janela.
 */
export interface DefinicoesGrafico {
  sobe: string
  desce: string
  contorno: boolean
  pavio: boolean
  grelhaV: boolean
  grelhaH: boolean
  /** 0 normal, 1 íman (cola no OHLC), 3 íman forte, 2 livre. Valores do CrosshairMode. */
  mira: 0 | 1 | 2 | 3
  linhaPreco: boolean
  marcaAgua: boolean
  /** Fundo do gráfico ('' = o do tema). */
  fundo: string
  /** Espaço à direita da última vela, em barras. */
  margemDireita: number
  segundos: boolean
  /** Contagem decrescente para o fecho da vela no eixo (como no TradingView). */
  contagem: boolean
}

export const CHAVE_DEFINICOES = "mtmcharts_definicoes"
export const EVENTO_DEFINICOES = "mtmcharts-definicoes"
export const DEFINICOES_OMISSAO: DefinicoesGrafico = {
  sobe: "#26A69A", desce: "#EF5350", contorno: false, pavio: true, grelhaV: true, grelhaH: true,
  mira: 0, linhaPreco: true, marcaAgua: true, fundo: "", margemDireita: 6, segundos: false, contagem: true,
}

export function lerDefinicoes(): DefinicoesGrafico {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_DEFINICOES) || "null")
    return v && typeof v === "object" ? { ...DEFINICOES_OMISSAO, ...v } : DEFINICOES_OMISSAO
  } catch { return DEFINICOES_OMISSAO }
}

export function gravarDefinicoes(d: DefinicoesGrafico) {
  try { localStorage.setItem(CHAVE_DEFINICOES, JSON.stringify(d)) } catch { /* ok */ }
  try { window.dispatchEvent(new Event(EVENTO_DEFINICOES)) } catch { /* ok */ }
}
