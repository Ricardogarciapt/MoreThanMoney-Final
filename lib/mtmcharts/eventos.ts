/**
 * Eventos da janela que ligam o gráfico partilhado (components/funded) ao MTM Charts sem o gráfico
 * saber da app: o menu do botão direito pede um alerta, uma ordem ou as definições, e a app trata.
 */
export const EVENTO_ALERTA_EM = "mtmcharts-alerta-em"
export const EVENTO_ORDEM_EM = "mtmcharts-ordem-em"
export const EVENTO_ABRIR_DEFINICOES = "mtmcharts-abrir-definicoes"
export const EVENTO_REMOVER_INDICADORES = "mtmcharts-remover-indicadores"
export const EVENTO_ARVORE = "mtmcharts-arvore-objetos"
export const EVENTO_ALERTAS_MUDARAM = "mtmcharts-alertas-mudaram"

export interface PedidoAlerta { simbolo: string; preco: number }
/** entrada null = a mercado. */
export interface PedidoOrdem { simbolo: string; direcao: "buy" | "sell"; entrada: number | null }

export function emitir<T>(nome: string, detalhe?: T) {
  try { window.dispatchEvent(new CustomEvent(nome, { detail: detalhe })) } catch { /* SSR */ }
}

/** «Desenhar linha horizontal em X» (botão direito e «+» do eixo). */
export const EVENTO_LINHA_H = "mtmcharts-linha-horizontal"
export interface PedidoLinhaH { simbolo: string; preco: number }

/** Começar o Bar Replay no gráfico ativo (botão «Replay» da barra de cima). */
export const EVENTO_REPLAY = "mtmcharts-replay"
