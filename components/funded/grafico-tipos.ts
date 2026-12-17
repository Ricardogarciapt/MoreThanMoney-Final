"use client"

import type { Direcao, MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import type { SimboloFicha, PrecoVivo } from "./api"
import type { SinalEstudo } from "./use-sinais-estudos"
import { inicioDaVela } from "@/lib/webtrader/timeframes"

/**
 * O CONTRATO DOS GRÁFICOS DO WEBTRADER.
 *
 * Há um motor de gráfico — `grafico-leve.tsx`, lightweight-charts com a mecânica do TradingView
 * desenhada por cima (a biblioteca licenciada, que nunca foi instalada, saiu a 05/10). O trader dá
 * posições, ordens e callbacks e recebe as acções (modificar SL/TP, mover pendente, fechar,
 * cancelar). A ferramenta Long/Short envia pelo rascunho partilhado (rascunho-ordem.tsx).
 */

export interface PosicaoGrafico {
  id: string; direcao: Direcao; volume: number; preco_entrada: number; sl: number | null; tp: number | null
  /** TPs parciais da gestão automática (072): linhas finas, só referência. */
  tps?: Array<{ preco: number; pct: number; atingido: boolean }> | null
}
/** Alerta de preço do trader (funded_alertas): linha fina amarela, não arrasta. */
export interface AlertaGrafico { id: string; preco: number; nota?: string | null }
export interface OrdemGrafico { id: string; direcao: Direcao; tipo: "limit" | "stop"; volume: number; preco: number; sl: number | null; tp: number | null }
export interface Ferramenta { direcao: Direcao; entrada: number; sl: number; tp: number }

/**
 * Uma negociação JÁ FEITA, para desenhar no gráfico (como as plataformas de corretora mostram as
 * últimas 100): a entrada ou a saída, na vela em que aconteceu, com o resultado na saída.
 */
export interface NegocioGrafico {
  id: string
  /** Segundos unix. */
  em: number
  preco: number | null
  /** Lado da POSIÇÃO (uma saída de um buy é um buy com tipo «saida»). */
  direcao: Direcao
  tipo: "entrada" | "saida"
  lucro?: number | null
  /** Só nas saídas: o preço de entrada da posição (para o resultado em pontos ou pips). */
  precoEntrada?: number | null
}

/** O que a saída mostra no gráfico (Definições › Negociação, 17/12): só a marca, pontos, pips ou saldo. */
export type ModoHistoricoGrafico = "marcas" | "pontos" | "pips" | "saldo"
export const MODOS_HISTORICO: Array<[ModoHistoricoGrafico, string]> = [
  ["marcas", "Só marcar as posições"], ["pontos", "Resultado em pontos"], ["pips", "Resultado em pips"], ["saldo", "Resultado em saldo ($)"],
]

/** Do histórico para o gráfico — puro, testado em __tests__/negocios-grafico.check.ts. */
export function marcasDosNegocios(negocios: NegocioGrafico[], tf: string, limite = 100, opcoes: { modo?: ModoHistoricoGrafico; pip?: number; ponto?: number } = {}): Array<{
  time: number; position: "belowBar" | "aboveBar"; color: string; shape: "arrowUp" | "arrowDown" | "circle"; text: string
}> {
  return [...negocios]
    .filter((n) => Number.isFinite(n.em))
    .sort((a, b) => a.em - b.em)
    .slice(-limite)
    .map((n) => {
      const compra = n.direcao === "buy"
      if (n.tipo === "entrada") {
        return { time: inicioDaVela(n.em, tf), position: compra ? "belowBar" : "aboveBar", color: compra ? "#089981" : "#F23645", shape: compra ? "arrowUp" : "arrowDown", text: compra ? "B" : "S" }
      }
      const modo = opcoes.modo ?? "saldo"
      // A diferença a favor da posição (buy: saída − entrada; sell: entrada − saída).
      const dif = n.preco != null && n.precoEntrada != null ? (compra ? n.preco - n.precoEntrada : n.precoEntrada - n.preco) : null
      const l = modo === "saldo" ? n.lucro ?? null : modo === "marcas" ? n.lucro ?? dif : dif ?? null
      const sinal = (v: number) => (v >= 0 ? "+" : "")
      let text = ""
      if (modo === "saldo") text = l == null ? "×" : `${sinal(l)}${l.toFixed(2)}`
      else if (modo === "pips" && dif != null && opcoes.pip) { const v = dif / opcoes.pip; text = `${sinal(v)}${v.toFixed(1)} pips` }
      else if (modo === "pontos" && dif != null && opcoes.ponto) { const v = Math.round(dif / opcoes.ponto); text = `${sinal(v)}${v} pts` }
      return {
        time: inicioDaVela(n.em, tf), position: compra ? "aboveBar" : "belowBar", color: l == null ? "#787B86" : l >= 0 ? "#089981" : "#F23645", shape: "circle",
        text,
      }
    })
}

/** Como se desenham os preços: os tipos do TradingView que cabem num eixo de tempo. */
export type TipoGrafico = "velas" | "ocas" | "heikin" | "barras" | "linha" | "passos" | "area" | "base" | "maxmin"
export const TIPOS_GRAFICO: Array<[TipoGrafico, string]> = [
  ["velas", "Velas"], ["ocas", "Velas ocas"], ["heikin", "Heikin Ashi"], ["barras", "Barras"],
  ["linha", "Linha"], ["passos", "Linha em degraus"], ["area", "Área"], ["base", "Linha de base"], ["maxmin", "Máx-Mín"],
]
type VelaT = { time: number; open: number; high: number; low: number; close: number }
const OHLC = new Set<TipoGrafico>(["barras", "ocas", "heikin", "maxmin"])

/** Heikin Ashi a partir da anterior (ou da própria vela, na primeira). */
export function velaHeikin(v: VelaT, ant: VelaT | null): VelaT {
  const close = (v.open + v.high + v.low + v.close) / 4
  const open = ant ? (ant.open + ant.close) / 2 : (v.open + v.close) / 2
  return { time: v.time, open, high: Math.max(v.high, open, close), low: Math.min(v.low, open, close), close }
}

/** Uma vela para a série do tipo escolhido. `ant` = o ponto Heikin Ashi anterior (só para «heikin»). */
export function pontoDoTipo(tipo: TipoGrafico, v: VelaT, ant: VelaT | null = null, fechoAnterior?: number) {
  if (tipo === "heikin") return velaHeikin(v, ant)
  if (tipo === "maxmin") return { time: v.time, open: v.high, high: v.high, low: v.low, close: v.low }
  if (OHLC.has(tipo)) return { time: v.time, open: v.open, high: v.high, low: v.low, close: v.close }
  return { time: v.time, value: v.close }
}

/** A série inteira do tipo (o Heikin Ashi e as colunas dependem da vela anterior). */
export function pontosDoTipo(tipo: TipoGrafico, velas: VelaT[]) {
  const out: Array<ReturnType<typeof pontoDoTipo>> = []
  let ant: VelaT | null = null
  for (let i = 0; i < velas.length; i++) {
    const p = pontoDoTipo(tipo, velas[i], ant, velas[i - 1]?.close)
    if (tipo === "heikin") ant = p as VelaT
    out.push(p)
  }
  return out
}

export interface GraficoProps {
  simbolo: SimboloFicha
  preco?: PrecoVivo
  precos: MapaPrecos
  volume: number
  posicoes: PosicaoGrafico[]
  ordens: OrdemGrafico[]
  podeNegociar: boolean
  /**
   * false = sem a ferramenta Long/Short nem «Usar este sinal» (contas reais: o ticket delas não é o
   * rascunho partilhado). Arrastar SL/TP/pendentes e fechar no gráfico continuam.
   */
  ferramenta?: boolean
  ferramentaInicial?: Ferramenta | null
  /** Classe Tailwind da altura da área do gráfico (a app standalone usa quase o ecrã inteiro). */
  alturaClasse?: string
  /** Ocupar a altura toda do pai (painéis redimensionáveis do modo PRO e ecrã inteiro do SIMPLE). */
  preencher?: boolean
  /** Sufixo da chave do timeframe guardado — cada gráfico do multi-gráfico lembra o seu. */
  chaveTf?: string
  alertas?: AlertaGrafico[]
  /** Negociações já feitas neste símbolo (vazio = nada a desenhar). */
  negocios?: NegocioGrafico[]
  /** Velas (por omissão), barras, linha ou área; no MTM Charts também Renko, Kagi, Line Break e PnF. */
  tipoGrafico?: TipoGrafico | import("@/lib/webtrader/sem-tempo").TipoSemTempo
  /** Eventos do calendário económico das moedas do símbolo (lib/webtrader/calendario.ts). */
  eventos?: import("@/lib/webtrader/calendario").EventoCalendario[]
  /** Linha do Ask no gráfico (o preço das velas é o Bid). */
  linhaAsk?: boolean
  /**
   * As acções sobre a conta. Devolvem a promessa do pedido: o gráfico passa-as pela negociação num
   * clique (um-clique.tsx), que confirma ou não, e repõe a linha se falhar ou for cancelada.
   */
  onModificarPosicao: (id: string, sl: number | null, tp: number | null) => Promise<unknown>
  onModificarPendente: (id: string, preco: number, sl: number | null, tp: number | null) => Promise<unknown>
  onFecharPosicao: (id: string) => Promise<unknown>
  /** Gestão da posição no menu da linha (Auto BE, Auto TS, TS já), desenhada pelo trader da conta. */
  gestaoPosicao?: (id: string) => import("react").ReactNode
  /** Fecho parcial pelo menu da linha (volume a fechar). */
  onFecharParcial?: (id: string, volume: number) => Promise<unknown>
  onCancelarPendente: (id: string) => Promise<unknown>
  /** Sinais dos estudos MTM (GoldKiller/Sensei/MTM Scanner) para este símbolo: setas no gráfico. */
  sinais?: SinalEstudo[]
  /** O sinal activo mais recente: linhas ténues de entrada/SL/TP. */
  sinalAtivo?: SinalEstudo | null
  /** «Usar este sinal» → pré-preenche o ticket (origem scanner). */
  onUsarSinal?: (s: SinalEstudo) => void
  /** A biblioteca do TradingView tem pesquisa de símbolos própria: quando se muda lá, o trader segue. */
  onMudarSimbolo?: (symbol: string) => void
  /** Indicadores clássicos escolhidos (biblioteca gratuita, lib/webtrader/indicadores) — MTM Charts. */
  indicadores?: import("@/lib/webtrader/indicadores").ChaveIndicador[]
  /** Script Pine a correr no gráfico pelo motor MTM (lib/pine) — consola e menu do MTM Charts. */
  /** Recebe o gráfico do Lightweight Charts e a série das velas (null ao desmontar): o /mtmcharts sincroniza vários. */
  onChart?: (chart: any | null, serie: any | null) => void
  /** Tema (só o /mtmcharts o muda; omissão = escuro). */
  tema?: TemaGrafico
  pine?: PineNoGrafico | null
  /** Estratégias MTM desenhadas com o Pine original (lib/mtmcharts/pine-casa), várias ao mesmo tempo — MTM Charts. */
  pinesCasa?: string[]
  /** MTM Charts: as temporalidades e o tipo de gráfico vão para a barra de cima (como no TradingView); sem cabeçalho próprio. */
  barraExterna?: HTMLElement | null
  /** Pedido de fora para mudar a temporalidade (MTM Charts: o Terminal MTM põe H4). `n` muda a cada pedido. */
  pedidoTf?: { tf: string; n: number } | null
  /** Estado da corrida do script (para a consola mostrar o erro com a linha, ou o resumo). */
  onPine?: (e: EstadoPineGrafico) => void
  /** Barra de desenhos à esquerda (linhas, tendência, Fibonacci, texto) — MTM Charts. */
  desenhos?: boolean
  /** Todas as estratégias MTM no menu (MTM Charts), e não só as quatro do WebTrader. */
  estrategiasTodas?: boolean
  /** Estratégia escolhida de fora (diálogo de indicadores do MTM Charts): chave ou null = nenhuma. */
  estrategiaAtiva?: string | null
  /** Avisa quem está fora quando a estratégia muda no menu do gráfico. */
  onEstrategia?: (chave: string | null) => void
  /** MTM Charts: várias estratégias ao mesmo tempo (undefined = as guardadas no browser). */
  estrategiasAtivas?: string[]
  onEstrategias?: (chaves: string[]) => void
}

/**
 * Timeframes: a chave é a do endpoint /velas, `seg` o tamanho (nominal em W1/MN — ver
 * lib/webtrader/timeframes.ts) e `rotulo` o botão da barra (como o TradingView os escreve).
 * M2/M3/M10/M30/H2/H6/H8/H12/W1/MN derivam-se no servidor de um nativo; a vela viva abre em
 * `inicioDaVela` (W1/MN pelo calendário, não pela época).
 */
export const TIMEFRAMES = [
  { chave: "S5", seg: 5, rotulo: "5s" },
  { chave: "S15", seg: 15, rotulo: "15s" },
  { chave: "S30", seg: 30, rotulo: "30s" },
  { chave: "M1", seg: 60, rotulo: "1m" },
  { chave: "M2", seg: 120, rotulo: "2m" },
  { chave: "M3", seg: 180, rotulo: "3m" },
  { chave: "M5", seg: 300, rotulo: "5m" },
  { chave: "M10", seg: 600, rotulo: "10m" },
  { chave: "M15", seg: 900, rotulo: "15m" },
  { chave: "M30", seg: 1800, rotulo: "30m" },
  { chave: "H1", seg: 3600, rotulo: "1h" },
  { chave: "H2", seg: 7200, rotulo: "2h" },
  { chave: "H4", seg: 14400, rotulo: "4h" },
  { chave: "H6", seg: 21600, rotulo: "6h" },
  { chave: "H8", seg: 28800, rotulo: "8h" },
  { chave: "H12", seg: 43200, rotulo: "12h" },
  { chave: "D1", seg: 86400, rotulo: "1D" },
  { chave: "W1", seg: 604800, rotulo: "1W" },
  { chave: "MN", seg: 2592000, rotulo: "1M" },
] as const
export type Tf = (typeof TIMEFRAMES)[number]["chave"]
export const tfPorChave = (c: string) => TIMEFRAMES.find((t) => t.chave === c) ?? TIMEFRAMES[6]
export { inicioDaVela } from "@/lib/webtrader/timeframes"

/** A paleta escura do TradingView — o nosso gráfico veste-a para não parecer outra app. */
export const TV = {
  fundo: "#131722",
  painel: "#1E222D",
  grelha: "#2A2E39",
  borda: "#2A2E39",
  texto: "#D1D4DC",
  textoFraco: "#787B86",
  sobe: "#26A69A",
  desce: "#EF5350",
  azul: "#2962FF",
  compra: "#2962FF",
  venda: "#F7525F",
  sl: "#F23645",
  tp: "#089981",
  mira: "#758696",
} as const

/** Tema do gráfico. «escuro» é o do TradingView; «claro» é o branco do TradingView. */
export type TemaGrafico = "escuro" | "claro"
export const TV_CLARO = {
  ...TV,
  fundo: "#FFFFFF",
  painel: "#FFFFFF",
  grelha: "#F0F3FA",
  borda: "#E0E3EB",
  texto: "#131722",
  textoFraco: "#787B86",
  mira: "#9598A1",
}
export const paletaTema = (t?: TemaGrafico | null) => (t === "claro" ? TV_CLARO : TV)
/**
 * A mesma paleta para estilos CSS (barras, menus, etiquetas por cima do gráfico): lê as variáveis do
 * /mtmcharts quando existem (tema claro/escuro) e, fora dele (WebTrader, app), fica igual à escura.
 * O canvas do Lightweight Charts não entende var(): para ele usa-se `paletaTema`.
 */
export const TVC = {
  fundo: "var(--mc-fundo, #131722)",
  painel: "var(--mc-painel, #1E222D)",
  grelha: "var(--mc-borda, #2A2E39)",
  borda: "var(--mc-borda, #2A2E39)",
  texto: "var(--mc-texto, #D1D4DC)",
  textoFraco: "var(--mc-fraco, #787B86)",
} as const

/** Um script Pine no gráfico: com o código (corre no browser) ou só o id (corre no servidor, fonte fechada). */
export interface PineNoGrafico { chave: string; nome: string; codigo?: string; scriptId?: string; inputs?: Record<string, unknown> }
export type EstadoPineGrafico =
  | { estado: "a_correr"; chave: string }
  | { estado: "ok"; chave: string; ms: number; velas: number; resumo: string; inputs: import("@/lib/pine").InputDef[]; titulo: string; logs: string[]; avisos: string[] }
  | { estado: "erro"; chave: string; erro: string; linha?: number }
