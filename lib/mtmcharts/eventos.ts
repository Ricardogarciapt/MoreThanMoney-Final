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

/**
 * NEGOCIAR NO GRÁFICO (16/12, pedido do Ricardo): sem a vista «Negociar». Tap to Trade, o botão
 * direito e o «Negociar» de um sinal pedem a ordem ao trader que vive no próprio gráfico do MTM
 * Charts. Se ainda não há conta aberta, o pedido fica guardado 2 minutos e aplica-se quando a
 * pessoa escolher uma (a app abre o seletor de contas com EVENTO_ESCOLHER_CONTA).
 */
export const EVENTO_NEGOCIAR = "mtmcharts-negociar"
export const EVENTO_ESCOLHER_CONTA = "mtmcharts-escolher-conta"
export interface PedidoNegociar {
  simbolo: string
  direcao: "buy" | "sell"
  entrada?: number | null
  sl?: number | null
  tp?: number | null
  origem?: "manual" | "scanner" | "ideia_mtm"
}
let pendente: { p: PedidoNegociar; em: number } | null = null
export function pedirNegociar(p: PedidoNegociar) {
  pendente = { p, em: Date.now() }
  emitir<PedidoNegociar>(EVENTO_NEGOCIAR, p)
}
/** O trader tira o pedido quando o aplica (uma vez só). */
export function tirarPedidoNegociar(): PedidoNegociar | null {
  const x = pendente
  pendente = null
  return x && Date.now() - x.em < 120_000 ? x.p : null
}

/** Há um trader (conta aberta) no gráfico principal? O layout-charts marca-o ao montar. */
let traderMontados = 0
export function marcarTraderNoGrafico(montado: boolean) { traderMontados = Math.max(0, traderMontados + (montado ? 1 : -1)) }
export function traderNoGrafico() { return traderMontados > 0 }
