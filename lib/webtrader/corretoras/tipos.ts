/**
 * O CONTRATO DAS CORRETORAS DO WEBTRADER — uma interface, três plataformas.
 *
 *   mtmfunded   → conta simulada (motor `sim`, lib/mtmfunded/simulado). Tudo: bracket TP1-3,
 *                 trailing, OCO, regras/barras de quebra, diário, alertas.
 *   tradelocker → conta REAL na corretora, pela API TradeLocker (lib/tradelocker).
 *   mt5         → conta REAL na corretora, pela MetaApi (lib/mtmcopy/metaapi). Custa dinheiro por
 *                 conta e por leitura: ver mt5.ts e lib/contas/quota-metaapi.ts.
 *
 * As rotas /api/webtrader/[plataforma]/[acao] só falam com esta interface. O ecrã decide o que
 * mostra pelas `capacidades` — o que uma plataforma não tem fica escondido com uma nota curta.
 *
 * Puro (sem base, sem Next): testado em lib/webtrader/__tests__/corretoras.check.ts.
 */
import { erroDosNiveis } from '../regras-ordem'

export type PlataformaWT = 'mtmfunded' | 'tradelocker' | 'mt5'
export const PLATAFORMAS_WT: PlataformaWT[] = ['mtmfunded', 'tradelocker', 'mt5']

export type DirecaoWT = 'buy' | 'sell'

export interface ContaWT {
  saldo: number | null
  equity: number | null
  margem: number | null
  margemLivre: number | null
  /**
   * Equity ÷ margem usada, em %. Estava só no trader das contas MTM Funded, e é o número que diz
   * o quão perto se está da chamada de margem — não ter simetria aqui era a mesma conta a mostrar
   * mais ou menos coisas consoante a corretora. `null` quando não há margem usada (nada aberto).
   */
  nivelMargem: number | null
  flutuante: number | null
  /**
   * Crédito/bónus da corretora (MetaTrader `credit`). Entra na equity mas não é dinheiro do cliente:
   * sem esta coluna, equity < saldo lia-se como posições em perda quando era só o bónus a sair.
   * `null` onde a plataforma não o diz.
   */
  credito: number | null
  moeda: string | null
  /** Só contas MetaTrader: a versão que a MetaApi diz (o MT4 não tem Stop Limit). */
  versaoMt?: 'mt4' | 'mt5' | null
}

/** Um movimento de conta que não é uma trade: depósito, levantamento, crédito, comissão, ajuste. */
export interface MovimentoWT {
  id: string
  em: string | null
  tipo: 'deposito' | 'levantamento' | 'credito' | 'comissao' | 'ajuste'
  valor: number | null
  /** o tipo cru da corretora (DEAL_TYPE_BALANCE…) */
  tipoCorretora: string
  comentario: string | null
}

export interface PosicaoWT {
  id: string
  /** Símbolo canónico (XAUUSD) — o do catálogo e do gráfico. */
  symbol: string
  /** Símbolo na corretora (XAUUSD.s, GOLD…). */
  simboloCorretora: string
  direcao: DirecaoWT
  volume: number
  precoEntrada: number
  precoAtual: number | null
  sl: number | null
  tp: number | null
  lucro: number | null
  abertaEm: string | null
}

export interface OrdemWT {
  id: string
  symbol: string
  simboloCorretora: string
  direcao: DirecaoWT
  /**
   * `stop_limit` (só MT5): chega a `preco` (o stop) e põe uma limit em `precoLimite`. Mostra-se e
   * cancela-se; mover e criar novas ainda não (mexer no stop sem o limite partia a ordem).
   */
  tipo: 'limit' | 'stop' | 'stop_limit'
  volume: number
  preco: number
  precoLimite?: number | null
  sl: number | null
  tp: number | null
  criadaEm: string | null
}

export interface NegocioWT {
  id: string
  symbol: string
  simboloCorretora: string
  direcao: DirecaoWT | null
  volume: number | null
  preco: number | null
  lucro: number | null
  em: string | null
  /** 'fechado' (saída), 'aberto' (entrada), 'cancelada', 'executada'… */
  estado: string
  /** A posição a que o negócio pertence (MT5: positionId) — junta a saída à entrada. */
  posicao?: string | null
  /** Linhas 'fechado' agrupadas por posição: preço médio e hora da entrada (null se fora da leitura). */
  precoEntrada?: number | null
  abertoEm?: string | null
}

export interface SimboloWT {
  symbol: string
  simboloCorretora: string
  nome?: string | null
}

export interface PrecoWT {
  symbol: string
  bid: number
  ask: number
  em: string
  /** true = preço do nosso feed (indicativo), não da corretora — a execução é ao preço da corretora. */
  indicativo: boolean
  /**
   * Quão recente é a leitura. Sem isto, um preço parado há meses era servido como se fosse de
   * agora — e um número plausível é pior do que um número em falta. Ver `lib/webtrader/frescura-preco.ts`.
   */
  grau?: 'vivo' | 'atrasado' | 'sessao_anterior' | 'morto'
  idadeSegundos?: number
  fresco?: boolean
  /** O que o ecrã escreve ao lado do número. Vazio quando o preço está vivo. */
  rotulo?: string
}

export interface PedidoOrdemWT {
  symbol: string
  direcao: DirecaoWT
  /** `stop_limit` só nas contas MT5 (`capacidades.stopLimit`): `preco` é o stop e `precoLimite` a limit. */
  tipo: 'mercado' | 'limit' | 'stop' | 'stop_limit'
  volume: number
  preco?: number | null
  precoLimite?: number | null
  sl?: number | null
  tp?: number | null
}

/** O que chega de fora (o tipo por omissão é «mercado»); `validarPedido` devolve o PedidoOrdemWT completo. */
export type EntradaOrdemWT = Omit<PedidoOrdemWT, 'tipo'> & { tipo?: PedidoOrdemWT['tipo'] }

export interface ModificacaoWT {
  alvo: 'posicao' | 'ordem'
  id: string
  sl?: number | null
  tp?: number | null
  /** Só ordens pendentes. */
  preco?: number | null
  /**
   * Tirar o SL/TP (campo apagado no WebTrader). Sem isto, `sl: null` quer dizer «não mexer» — é o que
   * o motor de cópia e a gestão automática esperam.
   */
  remover?: { sl?: boolean; tp?: boolean }
}

export interface ResultadoWT {
  ok: true
  id?: string | null
  mensagem?: string
}

export interface CapacidadesWT {
  mercado: boolean
  limit: boolean
  stop: boolean
  /** Buy/Sell Stop Limit (só MT5). */
  stopLimit: boolean
  slTp: boolean
  fechoParcial: boolean
  modificarPendente: boolean
  historico: boolean
  /** Só MTM Funded (motor simulado). */
  bracketTps: boolean
  trailing: boolean
  oco: boolean
  regras: boolean
  diario: boolean
  alertas: boolean
}

export const CAPACIDADES: Record<PlataformaWT, CapacidadesWT> = {
  mtmfunded: { mercado: true, limit: true, stop: true, stopLimit: false, slTp: true, fechoParcial: true, modificarPendente: true, historico: true, bracketTps: true, trailing: true, oco: true, regras: true, diario: true, alertas: true },
  tradelocker: { mercado: true, limit: true, stop: true, stopLimit: false, slTp: true, fechoParcial: true, modificarPendente: true, historico: true, bracketTps: false, trailing: false, oco: false, regras: false, diario: false, alertas: false },
  mt5: { mercado: true, limit: true, stop: true, stopLimit: true, slTp: true, fechoParcial: true, modificarPendente: true, historico: true, bracketTps: false, trailing: false, oco: false, regras: false, diario: false, alertas: false },
}

/** Conta real (dinheiro a sério) vs simulada. */
export const ehReal = (p: PlataformaWT) => p !== 'mtmfunded'

export interface AdaptadorCorretora {
  plataforma: PlataformaWT
  capacidades: CapacidadesWT
  /** true = a corretora executa com dinheiro real. */
  real: boolean
  /** false = só leitura (investor, conta quebrada, fora da quota). */
  podeNegociar: boolean
  conta(): Promise<ContaWT>
  posicoes(): Promise<PosicaoWT[]>
  ordens(): Promise<OrdemWT[]>
  historico(dias?: number): Promise<NegocioWT[]>
  /** Depósitos, levantamentos, créditos e comissões (deals que não são trades). Só onde a plataforma os dá. */
  movimentos?(dias?: number): Promise<MovimentoWT[]>
  /** Histórico completo para o link público de auditoria (lib/mtmfunded/auditoria-real.ts). */
  historicoAuditoria?(dias: number): Promise<import('@/lib/mtmfunded/auditoria-real').HistoricoReal>
  enviarOrdem(p: EntradaOrdemWT): Promise<ResultadoWT>
  modificar(m: ModificacaoWT): Promise<ResultadoWT>
  /** volume em lotes; sem volume = fecha tudo. */
  fechar(positionId: string, volume?: number | null): Promise<ResultadoWT>
  cancelar(orderId: string): Promise<ResultadoWT>
  simbolos(q?: string): Promise<SimboloWT[]>
  preco(symbol: string): Promise<PrecoWT | null>
}

export class ErroCorretora extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
    readonly codigo?: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(mensagem)
    this.name = 'ErroCorretora'
  }
}

/** Validação comum do pedido, antes de qualquer corretora (nunca confia no cliente). */
export function validarPedido(p: Partial<PedidoOrdemWT>): PedidoOrdemWT {
  const symbol = String(p.symbol ?? '').trim().toUpperCase()
  if (!/^[A-Z0-9._#+-]{2,24}$/.test(symbol)) throw new ErroCorretora(400, 'símbolo inválido')
  if (p.direcao !== 'buy' && p.direcao !== 'sell') throw new ErroCorretora(400, 'direcção inválida')
  const tipo = p.tipo ?? 'mercado'
  if (tipo !== 'mercado' && tipo !== 'limit' && tipo !== 'stop' && tipo !== 'stop_limit') throw new ErroCorretora(400, 'tipo de ordem inválido')
  const volume = Number(p.volume)
  if (!(volume > 0) || volume > 100) throw new ErroCorretora(400, 'volume inválido')
  const pos = (v: unknown) => (v == null || v === '' ? null : Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : NaN)
  const preco = pos(p.preco)
  const sl = pos(p.sl)
  const tp = pos(p.tp)
  const precoLimite = tipo === 'stop_limit' ? pos(p.precoLimite) : null
  if ([preco, sl, tp, precoLimite].some((v) => Number.isNaN(v))) throw new ErroCorretora(400, 'preço, SL ou TP inválido')
  if (tipo !== 'mercado' && preco == null) throw new ErroCorretora(400, 'falta o preço da ordem pendente')
  if (tipo === 'stop_limit') {
    if (precoLimite == null) throw new ErroCorretora(400, 'falta o preço limite da Stop Limit')
    // Ao chegar ao stop, a corretora põe uma limit: a de compra fica no stop ou abaixo, a de venda no stop ou acima.
    if (p.direcao === 'buy' ? precoLimite > Number(preco) : precoLimite < Number(preco)) {
      throw new ErroCorretora(400, p.direcao === 'buy' ? 'numa buy stop limit o limite fica no stop ou abaixo' : 'numa sell stop limit o limite fica no stop ou acima')
    }
  }
  // Os níveis contra o preço da pendente — a MESMA regra do ticket e do motor simulado
  // (lib/webtrader/regras-ordem.ts). A mercado não há referência fiável aqui: é a corretora que valida.
  // Numa Stop Limit a entrada é o limite.
  const ref = tipo === 'mercado' ? null : tipo === 'stop_limit' ? precoLimite : preco
  if (ref != null) {
    const erro = erroDosNiveis(p.direcao, ref, sl, tp)
    if (erro) throw new ErroCorretora(400, erro)
  }
  return { symbol, direcao: p.direcao, tipo, volume, preco, ...(tipo === 'stop_limit' ? { precoLimite } : {}), sl, tp }
}
