"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { arredAosDigitos } from "@/lib/webtrader/formato"
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react"
import ChecklistSensei from "@/lib/estudos/sensei/checklist"
import DesenhosGrafico from "./desenhos-grafico"
import LegendaGoldKiller from "@/lib/estudos/goldkiller/legenda"
import type { InputsGoldKiller, ResultadoGoldKiller } from "@/lib/estudos/goldkiller/tipos"
import LegendaMTMScanner from "@/lib/estudos/mtmscanner/legenda"
import type { InputsMTMScanner, ResultadoMTMScanner } from "@/lib/estudos/mtmscanner/tipos"
import type { ResultadoTrendShot } from "@/lib/estudos/trendshot/motor"
import type { ResultadoRocketNova } from "@/lib/estudos/rocketnova/motor"
import type { ResultadoPremium } from "@/lib/estudos/premium-scanner/motor"
import type { InputsSensei, ResultadoSensei, Vela } from "@/lib/estudos/sensei/tipos"
import { type Direcao, lucroUsd, normalizarVolume, spreadEmPreco } from "@/lib/mtmfunded/simulado/matematica"
import { px, usd } from "./api"
import { type GraficoProps, type Tf, type TipoGrafico, TV, TVC, paletaTema, inicioDaVela, marcasDosNegocios, pontoDoTipo, pontosDoTipo } from "./grafico-tipos"
import { TF_SEG_GRAFICO } from "@/lib/webtrader/timeframes"
import { fechadoFimDeSemana } from "@/lib/mercado/velas-proprias"
import PainelFerramenta from "./painel-ferramenta"
import { carregarExtrasSensei, useCalculadoraSensei } from "./sensei-estudo"
import { useCalculadoraGoldKiller } from "./goldkiller-estudo"
import { useCalculadoraMTMScanner } from "./mtmscanner-estudo"
import { useRascunho } from "./rascunho-ordem"
import { VELAS_PRIMEIRA_JANELA } from "./pre-carga"
import { TF_VIZINHOS, buscarAntigas, buscarRecentes, fresco, lerDerivado, lerDisco, lerMemoria, preBuscar, tocarVelaViva } from "./armazem-velas"
import type { VelaC } from "@/lib/webtrader/velas"
import { AccaoCancelada, useUmClique } from "./um-clique"
import { calcularTrendShot } from "@/lib/estudos/trendshot/motor"
import { calcularDefy, type ResultadoDefy } from "@/lib/estudos/defy/motor"
import { calcularRocketNova } from "@/lib/estudos/rocketnova/motor"
import { calcularPremium } from "@/lib/estudos/premium-scanner/motor"
import { focarPosicao, useFocoPosicao } from "./foco-posicao"
import { aplicarIndicadores, type ChaveIndicador, type SeriesIndicadores } from "@/lib/webtrader/indicadores"
import { useOrderflowGrafico } from "@/components/mtmcharts/orderflow-grafico"
import LegendaOhlc, { type Ohlc } from "./legenda-ohlc"
import { aplicarPine, limparPine, novoEstadoPine, type EstadoPine } from "@/lib/pine/desenhar"
import { VELAS_PINE_CASA, VELAS_PINE_CASA_OMISSAO } from "@/lib/mtmcharts/pine-casa"
import type { PedidoPine, RespostaPine } from "@/lib/pine/pine.worker"
import type { ResultadoPine } from "@/lib/pine"

/**
 * O GRÁFICO DOS WEB TRADERS — Lightweight Charts v5 (o motor open-source do TradingView, pacote
 * npm `lightweight-charts`) vestido com a paleta e a mecânica do paper trading do TradingView:
 * linha da posição com quantidade e lucro ao vivo, SL/TP arrastáveis com «×» para remover,
 * pendentes arrastáveis com «×» para cancelar, a ferramenta Long/Short com as zonas de risco e
 * alvo e as setas dos sinais dos estudos. Sem painel de volume (pedido do dono, 18/09): o gráfico fica
 * com a altura toda para as velas, em todos os modos.
 *
 * É O gráfico dos web traders, num modo só (WebTrader e faixa do dock do scanner). A biblioteca
 * licenciada do TradingView, que esperava por public/charting_library/ e nunca foi instalada, saiu
 * a 05/10 (ver funded-grafico.tsx).
 *
 * Como está feito, peça a peça (API v5, https://tradingview.github.io/lightweight-charts/):
 *  · a biblioteca importa-se DINAMICAMENTE no cliente (não entra no bundle do servidor nem no SSR);
 *  · velas com `addSeries(CandlestickSeries)` (um só painel — o de volume saiu a 18/09);
 *  · setas com `createSeriesMarkers`, marca de água com `createTextWatermark`;
 *  · as linhas são `createPriceLine` (a linha e a etiqueta no eixo); a etiqueta à TradingView
 *    (corpo | quantidade | ×) é HTML por cima, na mesma coordenada, e o arrasto é nosso (pointer
 *    events na fase de captura — o gráfico não sabe arrastar price lines). O Lightweight ouve RATO
 *    e TOQUE (não pointer events): durante um arrasto de linha, um ouvinte nativo na fase de
 *    captura engole mousedown/move/up, touchstart/move/end e wheel antes de chegarem ao canvas
 *    (o gráfico não faz pan/zoom) e cancela o toque (a página/webview não faz scroll). Além disso
 *    `handleScroll/handleScale` ficam desligados e a escala congelada até largar ou cancelar;
 *  · as zonas vermelha/verde da ferramenta são uma primitiva de série (`attachPrimitive`), como nos
 *    exemplos oficiais de plugins: desenham-se no canvas do gráfico e acompanham pan e zoom;
 *  · tempo real incremental: `series.update()` a cada preço, nunca `setData` por tick;
 *  · atribuição obrigatória da licença: `layout.attributionLogo: true` («Charts by TradingView»).
 *
 * MTM SENSEI (prop `sensei`): o estudo completo, portado do Pine (lib/estudos/sensei) — DEMAs,
 * cloud/bandas, estrutura (CHoCH/BOS/IDM), order blocks, etiquetas «CON +N/20 SL:xxxp», a trade
 * ativa com ENTRY/SL/EXIT, velas pintadas (barcolor) e os painéis CHECKLIST/CONFIRMAÇÕES/TRADE.
 * Com o Sensei ligado pedem-se 3000 velas (e H4/M1 à parte); o cálculo corre num Web Worker e só
 * se repete quando FECHA uma vela (ou mudam velas/inputs) — nunca a cada tick.
 *
 * MTM GOLDKILLER (prop `goldkiller`): o estudo completo, portado do Pine (lib/estudos/goldkiller) —
 * níveis Gain/Drawdown em degrau com as faixas até à Center Line, etiquetas dos níveis na escala,
 * BUY/SELL nas viragens e a linha de estado. Mesmo caminho do Sensei: 3000 velas, Web Worker,
 * recalcula só com vela fechada. Os dois estudos podem estar ligados ao mesmo tempo.
 *
 * MTM SCANNER (prop `mtmscanner`): o estudo oficial «MoreThanMoney - Scanner V3.5», portado do Pine
 * (lib/estudos/mtmscanner) — DEMA 15/50/238, POC (fecho da vela de maior volume de ticks), B/S nos
 * cruzamentos com o POC, caixa Entry/Stop/TP1-3 da última barra, estrutura CHoCH/BOS/IDM/x e swings.
 * Mesmo caminho: 3000 velas, Web Worker, recalcula só com vela fechada.
 *
 * Mover/fechar/cancelar passa pela negociação num clique (um-clique.tsx): desligada, pede
 * confirmação; cancelada ou falhada, a linha volta ao sítio.
 */

import { GraficoSemTempo } from "./grafico-sem-tempo"
import { EVENTO_DEFINICOES, lerDefinicoes, gravarDefinicoes, formatarTempo, type DefinicoesGrafico } from "@/lib/mtmcharts/definicoes"
import { EVENTO_PREFS_ESTUDOS, guardarDefsCasa, lerInputsCasa } from "@/lib/mtmcharts/estudos-prefs"
import { EVENTO_ATALHO, eAcaoGrafico, eGraficoAtivo, type PedidoAtalho } from "@/lib/mtmcharts/atalhos"
import { emitir, EVENTO_ALERTA_EM, EVENTO_ORDEM_EM, EVENTO_ABRIR_DEFINICOES, EVENTO_REMOVER_INDICADORES, EVENTO_ARVORE, EVENTO_ALERTAS_MUDARAM, EVENTO_LINHA_H, EVENTO_REPLAY, type PedidoAlerta, type PedidoOrdem, type PedidoLinhaH } from "@/lib/mtmcharts/eventos"
import { eSemTempo } from "@/lib/webtrader/sem-tempo"

type LW = typeof import("lightweight-charts")
let lwPromessa: Promise<LW> | null = null
function carregarLW(): Promise<LW> {
  if (typeof window === "undefined") return Promise.reject(new Error("sem janela"))
  if (!lwPromessa) lwPromessa = import("lightweight-charts").catch((e) => { lwPromessa = null; throw e })
  return lwPromessa
}

/**
 * As zonas da ferramenta de posição (risco a vermelho, alvo a verde) como primitiva de série.
 * Os preços convertem-se em píxeis no momento de desenhar, por isso acompanham pan, zoom e escala.
 */
class ZonasFerramenta {
  private serie: any = null
  private pedirDesenho: (() => void) | null = null
  private zonas: Array<{ de: number; ate: number; cor: string }> = []
  attached(p: { series: any; requestUpdate: () => void }) { this.serie = p.series; this.pedirDesenho = p.requestUpdate }
  detached() { this.serie = null; this.pedirDesenho = null }
  definir(zonas: Array<{ de: number; ate: number; cor: string }>) {
    if (JSON.stringify(zonas) === JSON.stringify(this.zonas)) return
    this.zonas = zonas
    this.pedirDesenho?.()
  }
  updateAllViews() { /* as coordenadas calculam-se no draw */ }
  paneViews() {
    return [{
      zOrder: () => "bottom" as const,
      renderer: () => ({
        draw: (alvo: any) => {
          const serie = this.serie
          if (!serie || !this.zonas.length) return
          alvo.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, verticalPixelRatio: vr }: any) => {
            // Como a ferramenta do TradingView: a caixa começa a meio do gráfico e vai até ao eixo.
            const x0 = Math.round(bitmapSize.width * 0.45)
            for (const z of this.zonas) {
              const y1 = serie.priceToCoordinate(z.de)
              const y2 = serie.priceToCoordinate(z.ate)
              if (y1 == null || y2 == null) continue
              ctx.fillStyle = z.cor
              ctx.fillRect(x0, Math.round(Math.min(y1, y2) * vr), bitmapSize.width - x0, Math.round(Math.abs(y2 - y1) * vr))
            }
          })
        },
      }),
    }]
  }
}

/**
 * Resultados dos estudos por símbolo+timeframe+inputs+velas (2026-09): voltar a um timeframe já
 * calculado desenha o estudo logo, sem ir outra vez ao Web Worker (nem pedir o H4/M1 do Sensei).
 * A chave inclui a última vela (tempo e fecho): vela nova ou preço diferente → calcula de novo.
 */
const CACHE_ESTUDOS = new Map<string, unknown>()
function chaveEstudo(nome: string, symbol: string, tf: string, inputs: string, velas: Vela[]) {
  const u = velas[velas.length - 1]
  return `${nome}|${symbol}|${tf}|${inputs}|${velas.length}|${velas[0]?.t}|${u?.t}|${u?.c}`
}
function guardarEstudo(k: string, v: unknown) {
  CACHE_ESTUDOS.delete(k)
  CACHE_ESTUDOS.set(k, v)
  while (CACHE_ESTUDOS.size > 18) CACHE_ESTUDOS.delete(CACHE_ESTUDOS.keys().next().value as string)
}

/** Puxar a linha de uma posição: para o lado do lucro é o TP, para o da perda é o SL. */
export function campoDoPuxao(direcao: Direcao, entrada: number, preco: number): "sl" | "tp" {
  return (direcao === "buy" ? preco > entrada : preco < entrada) ? "tp" : "sl"
}

type Dono =
  | { tipo: "pos"; id: string; campo: "sl" | "tp" | "entrada" }
  | { tipo: "ord"; id: string; campo: "sl" | "tp" | "preco" }
  | { tipo: "tool"; campo: "sl" | "tp" | "entrada" }
  | { tipo: "sinal"; id: string; campo: "sl" | "tp" | "entrada" }

interface Linha {
  chave: string
  preco: number
  cor: string
  /** Corpo da etiqueta (lado esquerdo), p. ex. «+12,40 $» ou «SL −23,10 $». */
  corpo: string
  /** Caixa colorida do meio: quantidade (posição/ordem). */
  qtd?: string
  arrastavel: boolean
  tracejada?: boolean
  /** O «×»: fechar posição, remover SL/TP, cancelar ordem. A ferramenta não tem. */
  fecho?: "fechar" | "remover" | "cancelar"
  dono: Dono
}

const corGrelha = (t?: string | null) => (t === "claro" ? "rgba(240,243,250,1)" : "rgba(42,46,57,0.6)")
const corEtiquetaMira = (t?: string | null) => (t === "claro" ? "#131722" : "#363A45")

export default function GraficoLeve(props: GraficoProps & {
  tf: Tf
  modo: Direcao | null
  setModo: (m: Direcao | null) => void
  /** Faixa compacta (dock do scanner): sem barra da ferramenta e sem painel de volume. */
  compacto?: boolean
  /** MTM Sensei desenhado no gráfico (null/undefined = desligado). */
  sensei?: {
    inputs: InputsSensei
    /** Painéis CHECKLIST/CONFIRMAÇÕES/TRADE por cima do gráfico (a faixa compacta não os leva). */
    paineis?: boolean
    /** Cada resultado novo (null ao desligar) — alimenta o «Usar este sinal». */
    aoCalcular?: (r: ResultadoSensei | null) => void
  } | null
  /** MTM GoldKiller desenhado no gráfico (null/undefined = desligado). */
  goldkiller?: {
    inputs: InputsGoldKiller
    /** Cada resultado novo (null ao desligar) — alimenta o «Usar este sinal». */
    aoCalcular?: (r: ResultadoGoldKiller | null) => void
  } | null
  /** MTM Scanner desenhado no gráfico (null/undefined = desligado). */
  mtmscanner?: {
    inputs: InputsMTMScanner
    /** Cada resultado novo (null ao desligar) — alimenta o «Usar este sinal». */
    aoCalcular?: (r: ResultadoMTMScanner | null) => void
  } | null
  /** TrendShot desenhado no gráfico (null/undefined = desligado) — lib/estudos/trendshot. */
  trendshot?: {
    /** Cada resultado novo (null ao desligar) — alimenta o «Usar este sinal». */
    aoCalcular?: (r: ResultadoTrendShot | null) => void
  } | null
  /** DEFY calculada no gráfico, em qualquer activo (null/undefined = desligado) — lib/estudos/defy. */
  defy?: {
    aoCalcular?: (r: ResultadoDefy | null) => void
  } | null
  /** RocketNova desenhado no gráfico (null/undefined = desligado) — lib/estudos/rocketnova. */
  rocketnova?: {
    aoCalcular?: (r: ResultadoRocketNova | null) => void
  } | null
  /** MTM Premium Scanner desenhado no gráfico (null/undefined = desligado) — lib/estudos/premium-scanner. */
  premium?: {
    aoCalcular?: (r: ResultadoPremium | null) => void
  } | null
  /**
   * SÓ O SINAL (modo SIMPLE, 09/12): o estudo calcula-se igual, mas não se desenha nada dele — nem
   * médias, nem níveis, nem painéis. O gráfico fica limpo e mostra só o sinal activo deste timeframe
   * (as linhas de entrada/SL/TP e a seta), que o FundedGrafico passa em `sinalAtivo`/`sinais`.
   */
  soSinal?: boolean
  /** Indicadores clássicos (modo PRO): médias e Bollinger por cima das velas; RSI e MACD em painéis. */
  indicadores?: ChaveIndicador[]
  /** Legenda O/H/L/C da vela debaixo da mira, como no TradingView (modo PRO). */
  legenda?: boolean
}) {
  const { simbolo, preco, precos, volume, posicoes, ordens, podeNegociar, tf, modo, setModo } = props
  const [estadoVelas, setEstadoVelas] = useState<"a_carregar" | "historico" | "ao_vivo" | "erro">("a_carregar")
  const [erroLib, setErroLib] = useState<string | null>(null)
  // A ordem em preparação é do rascunho partilhado com o ticket (rascunho-ordem.tsx).
  const k = useRascunho()
  const [loteTexto, setLoteTexto] = useState<string | null>(null)
  const umClique = useUmClique()
  // Com uma acção a correr (`ocupado`) não se inicia outra a partir do gráfico: o um-clique trata
  // um `executar` durante esse tempo como aninhado (sem confirmação) — ver um-clique.tsx.
  const accao = (descricao: string, fn: () => Promise<unknown>) =>
    umClique.ocupado ? Promise.reject(new AccaoCancelada()) : umClique.executar(descricao, fn, { confirmar: true, digitos: simbolo.digits })
  const [rascunho, setRascunho] = useState<Record<string, number>>({})
  const [ys, setYs] = useState<Record<string, number>>({})
  const [menu, setMenu] = useState<{ x: number; y: number; dono: Dono } | null>(null)
  const [menuG, setMenuG] = useState<{ x: number; y: number; preco: number; escala: boolean; mais?: boolean } | null>(null)
  /** O «+» do eixo de preços (como o TradingView): segue a mira e abre alerta / ordem / linha. */
  const [maisY, setMaisY] = useState<{ y: number; preco: number } | null>(null)
  const [pronto, setPronto] = useState(false)
  const temaRef = useRef(props.tema)
  const onChartRef = useRef(props.onChart)
  onChartRef.current = props.onChart
  temaRef.current = props.tema

  const caixaRef = useRef<HTMLDivElement>(null)
  const graficoRef = useRef<any>(null)
  const serieRef = useRef<any>(null)
  const marcasRef = useRef<any>(null)
  // As negociações já feitas têm o seu próprio conjunto de marcas: as setas dos estudos não as apagam.
  const negociosRef = useRef<any>(null)
  const eventosRef = useRef<any>(null)
  const linhaAskRef = useRef<any>(null)
  /**
   * Barras, linha e área: uma série POR CIMA da das velas, que fica transparente mas continua a ser
   * a dona das linhas (posições, ordens, rascunho), das marcas e dos estudos — trocar de tipo não
   * mexe em nada disso. `espelhar` mantém-na igual às velas (histórico e tick a tick).
   */
  const tipoRef = useRef<TipoGrafico>("velas")
  const sobreRef = useRef<any>(null)
  type VelaLW = { time: number; open: number; high: number; low: number; close: number; volume?: number }
  // Heikin Ashi e colunas dependem da vela anterior: guarda-se o último ponto escrito e o anterior a ele,
  // para que um tick na mesma vela recalcule a partir do anterior e não de si próprio.
  const ultimosTipoRef = useRef<{ ant: any; ult: any; fechoAnt?: number; fechoUlt?: number }>({ ant: null, ult: null })
  const espelhar = (dados: VelaLW | VelaLW[]) => {
    const s = sobreRef.current
    if (!s || tipoRef.current === "velas") return
    const t = tipoRef.current
    try {
      if (Array.isArray(dados)) {
        const pts = pontosDoTipo(t, dados)
        s.setData(pts)
        ultimosTipoRef.current = { ant: pts[pts.length - 2] ?? null, ult: pts[pts.length - 1] ?? null, fechoAnt: dados[dados.length - 2]?.close, fechoUlt: dados[dados.length - 1]?.close }
      } else {
        const u = ultimosTipoRef.current
        const mesma = u.ult && u.ult.time === dados.time
        const base = mesma ? u.ant : u.ult
        const fecho = mesma ? u.fechoAnt : u.fechoUlt
        const p = pontoDoTipo(t, dados, t === "heikin" ? base : null, fecho)
        s.update(p)
        ultimosTipoRef.current = mesma ? { ...u, ult: p, fechoUlt: dados.close } : { ant: u.ult, ult: p, fechoAnt: u.fechoUlt, fechoUlt: dados.close }
      }
    } catch { /* série a ser recriada */ }
  }
  const marcaAguaRef = useRef<any>(null)
  const zonasRef = useRef<ZonasFerramenta | null>(null)
  const etiquetasEixoRef = useRef<Map<string, { pl: any; assinatura: string }>>(new Map())
  const ultimaVelaRef = useRef<{ time: number; open: number; high: number; low: number; close: number; volume: number } | null>(null)
  const linhasRef = useRef<Linha[]>([])
  const dragRef = useRef<{ chave: string; dono: Dono; y0: number; moveu: boolean; timer: ReturnType<typeof setTimeout> | null } | null>(null)
  const toqueRef = useRef<{ x: number; y: number } | null>(null)
  const zonaRef = useRef<HTMLDivElement>(null)

  // Durante o arrasto de uma linha, nada chega ao Lightweight (ouve rato/toque, não pointer events)
  // e o toque não vira scroll da página nem gesto da webview. Fase de CAPTURA na caixa: corre antes
  // do canvas. Os botões das etiquetas («×») nunca começam arrasto, por isso não são afectados.
  useEffect(() => {
    const el = zonaRef.current
    if (!el) return
    const engolir = (e: Event) => {
      if (!dragRef.current) return
      e.stopPropagation()
      if (e.cancelable && (e.type.startsWith("touch") || e.type === "wheel")) e.preventDefault()
    }
    const tipos = ["mousedown", "mousemove", "mouseup", "touchstart", "touchmove", "touchend", "touchcancel", "wheel", "dblclick"]
    for (const t of tipos) el.addEventListener(t, engolir, { capture: true, passive: false })
    return () => { for (const t of tipos) el.removeEventListener(t, engolir, { capture: true }) }
  }, [])
  const larguraEscalaRef = useRef(56)
  // As velas carregadas + a viva, espelho exato da série (o Sensei precisa dos MESMOS tempos).
  const velasRef = useRef<Vela[]>([])
  /** Sobe quando o conjunto de velas FECHADAS muda (histórico novo ou abriu uma vela) → recalcular o Sensei. */
  const [versaoVelas, setVersaoVelas] = useState(0)
  const senseiLigado = Boolean(props.sensei)
  // Só cresce: ligar o Sensei pede 3000 velas; desligá-lo não volta a pedir 300 (as a mais não fazem mal).
  const goldkillerLigado = Boolean(props.goldkiller)
  // O GoldKiller também: os níveis são percentis das pernas passadas — mais velas, mais pernas.
  // O MTM Scanner: DEMA 238 aquece em 474 velas e a estrutura (swings 50) precisa de história.
  const mtmscannerLigado = Boolean(props.mtmscanner)
  // O histórico falhou por rede/servidor (≠ «não há histórico»): diz-se, com «tentar outra vez».
  const [falhaHistorico, setFalhaHistorico] = useState(false)
  const [tentativaHistorico, setTentativaHistorico] = useState(0)
  const [limiteHistorico, setLimiteHistorico] = useState(() => (props.sensei || props.goldkiller || props.mtmscanner ? 3000 : 300))
  useEffect(() => { if (senseiLigado || goldkillerLigado || mtmscannerLigado) setLimiteHistorico(3000) }, [senseiLigado, goldkillerLigado, mtmscannerLigado])
  const senseiRef = useRef<import("@/lib/estudos/sensei/lightweight").SenseiLW | null>(null)
  const [senseiPronto, setSenseiPronto] = useState(false)
  const [senseiR, setSenseiR] = useState<ResultadoSensei | null>(null)
  const [senseiMs, setSenseiMs] = useState<{ ms: number; onde: string; velas: number } | null>(null)
  const coresRef = useRef<Map<number, string>>(new Map())
  const [paineisAbertos, setPaineisAbertos] = useState(true)
  const calcular = useCalculadoraSensei()
  const aoCalcularRef = useRef(props.sensei?.aoCalcular)
  aoCalcularRef.current = props.sensei?.aoCalcular
  const gkRef = useRef<import("@/lib/estudos/goldkiller/lightweight").GoldKillerLW | null>(null)
  const [gkPronto, setGkPronto] = useState(false)
  const [gkR, setGkR] = useState<ResultadoGoldKiller | null>(null)
  const [gkMs, setGkMs] = useState<{ ms: number; onde: string; velas: number } | null>(null)
  const calcularGK = useCalculadoraGoldKiller()
  const aoCalcularGKRef = useRef(props.goldkiller?.aoCalcular)
  aoCalcularGKRef.current = props.goldkiller?.aoCalcular
  const msRef = useRef<import("@/lib/estudos/mtmscanner/lightweight").MTMScannerLW | null>(null)
  const [msPronto, setMsPronto] = useState(false)
  const [msR, setMsR] = useState<ResultadoMTMScanner | null>(null)
  const [msMs, setMsMs] = useState<{ ms: number; onde: string; velas: number } | null>(null)
  const calcularMS = useCalculadoraMTMScanner()
  const aoCalcularMSRef = useRef(props.mtmscanner?.aoCalcular)
  aoCalcularMSRef.current = props.mtmscanner?.aoCalcular
  const tsRef = useRef<import("@/lib/estudos/trendshot/lightweight").TrendShotLW | null>(null)
  const [tsPronto, setTsPronto] = useState(false)
  const trendshotLigado = Boolean(props.trendshot)
  const aoCalcularTSRef = useRef(props.trendshot?.aoCalcular)
  aoCalcularTSRef.current = props.trendshot?.aoCalcular
  const dfRef = useRef<import("@/lib/estudos/defy/lightweight").DefyLW | null>(null)
  const [dfPronto, setDfPronto] = useState(false)
  const defyLigado = Boolean(props.defy)
  const aoCalcularDFRef = useRef(props.defy?.aoCalcular)
  aoCalcularDFRef.current = props.defy?.aoCalcular
  const rnRef = useRef<import("@/lib/estudos/rocketnova/lightweight").RocketNovaLW | null>(null)
  const [rnPronto, setRnPronto] = useState(false)
  const rocketnovaLigado = Boolean(props.rocketnova)
  const aoCalcularRNRef = useRef(props.rocketnova?.aoCalcular)
  aoCalcularRNRef.current = props.rocketnova?.aoCalcular
  const psRef = useRef<import("@/lib/estudos/premium-scanner/lightweight").PremiumLW | null>(null)
  const [psPronto, setPsPronto] = useState(false)
  const premiumLigado = Boolean(props.premium)
  const aoCalcularPSRef = useRef(props.premium?.aoCalcular)
  aoCalcularPSRef.current = props.premium?.aoCalcular
  // Telemóvel: os painéis começam fechados (tapavam o gráfico todo); abrem-se no botão.
  useEffect(() => { try { if (window.matchMedia("(max-width: 767px)").matches) setPaineisAbertos(false) } catch { /* ok */ } }, [])

  useEffect(() => { setRascunho({}); setMenu(null); setMenuG(null) }, [simbolo.symbol])

  const arred = useCallback((v: number) => arredAosDigitos(v, simbolo.digits), [simbolo.digits])

  // ── Definições do MTM Charts (velas, grelha, mira, linha do preço, marca de água, fundo) ──
  const [defs, setDefs] = useState<DefinicoesGrafico | null>(null)
  const defsRef = useRef<DefinicoesGrafico | null>(null)
  defsRef.current = defs
  useEffect(() => {
    if (!props.desenhos) return
    const ler = () => setDefs(lerDefinicoes())
    ler()
    window.addEventListener(EVENTO_DEFINICOES, ler)
    window.addEventListener("storage", ler)
    return () => { window.removeEventListener(EVENTO_DEFINICOES, ler); window.removeEventListener("storage", ler) }
  }, [props.desenhos])
  useEffect(() => {
    const c = graficoRef.current, serie = serieRef.current
    if (!c || !serie || !pronto || !defs) return
    const g = defs.corGrelha || corGrelha(props.tema)
    const dig = defs.precisao === "" ? simbolo.digits : Number(defs.precisao)
    // Velas de segundos (S5/S15/S30): o eixo e a mira mostram os segundos.
    const emSegundos = tf.startsWith("S")
    const defsTempo = emSegundos ? { ...defs, segundos: true } : defs
    try {
      const fundo = defs.fundo
        ? (defs.fundo2 ? { type: "gradient", topColor: defs.fundo, bottomColor: defs.fundo2 } : { type: "solid", color: defs.fundo })
        : null
      const linhaMira = { style: defs.estiloMira, ...(defs.corMira ? { color: defs.corMira } : {}) }
      c.applyOptions({
        grid: { vertLines: { visible: defs.grelhaV, color: g }, horzLines: { visible: defs.grelhaH, color: g } },
        crosshair: { mode: defs.mira, vertLine: linhaMira, horzLine: linhaMira },
        timeScale: {
          // As previsões (cone/regressão) desenham-se à direita da última vela: abrir espaço para elas.
          rightOffset: Math.max(defs.margemDireita, defs.prevCone || defs.prevRegressao ? (defs.prevHorizonte ?? 30) + 4 : 0), secondsVisible: defs.segundos || emSegundos,
          tickMarkFormatter: (t: number, tipo: number) => formatarTempo(Number(t), defsTempo, tipo <= 0 ? "ano" : tipo === 1 ? "mes" : tipo === 2 ? "dia" : tipo === 3 ? "hora" : "segundos"),
        },
        rightPriceScale: { scaleMargins: { top: defs.margemTopo / 100, bottom: defs.margemBaixo / 100 } },
        localization: { priceFormatter: (x: number) => x.toFixed(dig), timeFormatter: (t: number) => formatarTempo(Number(t), defsTempo, "completo") },
        layout: { fontSize: defs.tamanhoTexto, ...(defs.corTexto ? { textColor: defs.corTexto } : {}), ...(fundo ? { background: fundo } : {}) },
      })
      if ((props.tipoGrafico ?? "velas") === "velas") {
        serie.applyOptions({
          upColor: defs.corpo ? defs.sobe : "rgba(0,0,0,0)", downColor: defs.corpo ? defs.desce : "rgba(0,0,0,0)",
          borderVisible: defs.contorno || !defs.corpo, borderUpColor: defs.contornoSobe || defs.sobe, borderDownColor: defs.contornoDesce || defs.desce,
          wickVisible: defs.pavio, wickUpColor: defs.pavioSobe || defs.sobe, wickDownColor: defs.pavioDesce || defs.desce,
        })
      }
      serie.applyOptions({ priceLineVisible: defs.linhaPreco, priceFormat: { type: "price", precision: dig, minMove: Math.pow(10, -dig) } })
      marcaAguaRef.current?.applyOptions({ visible: defs.marcaAgua })
    } catch { /* gráfico a desmontar */ }
  }, [defs, pronto, props.tema, props.tipoGrafico, simbolo.digits, tf])
  // Linhas dos alertas MTM Charts deste símbolo (Definições › Alertas, como no TradingView).
  const [alertasMtm, setAlertasMtm] = useState<Array<{ id: string; preco: number; nota?: string | null }>>([])
  useEffect(() => {
    if (!props.desenhos || !defs?.linhasAlertas) { setAlertasMtm([]); return }
    let vivo = true
    const ler = () => {
      fetch("/api/mtmcharts/alertas", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!vivo || !j) return
        const lista = (Array.isArray(j.alertas) ? j.alertas : []) as Array<Record<string, any>>
        setAlertasMtm(lista
          .filter((a) => String(a.simbolo ?? "").toUpperCase() === simbolo.symbol.toUpperCase() && Number.isFinite(Number(a.preco)) && Number(a.preco) > 0 && (!defs.soAlertasAtivos || a.ativo !== false))
          .map((a) => ({ id: `mtm:${a.id}`, preco: Number(a.preco), nota: a.nome ?? a.condicao ?? null })))
      }).catch(() => { /* sem rede */ })
    }
    ler()
    window.addEventListener(EVENTO_ALERTAS_MUDARAM, ler)
    return () => { vivo = false; window.removeEventListener(EVENTO_ALERTAS_MUDARAM, ler) }
  }, [props.desenhos, defs?.linhasAlertas, defs?.soAlertasAtivos, simbolo.symbol])
  useEffect(() => {
    const chart = graficoRef.current
    if (!pronto || !chart || !props.desenhos) return
    const mover = (param: any) => {
      const pt = param?.point
      if (!pt || pt.y == null) { setMaisY((a) => (a && menuGRef.current?.mais ? a : null)); return }
      const p = serieRef.current?.coordinateToPrice(pt.y)
      if (p == null || !Number.isFinite(p)) return
      setMaisY({ y: pt.y, preco: Number(p) })
    }
    try { chart.subscribeCrosshairMove(mover) } catch { /* ok */ }
    return () => { try { chart.unsubscribeCrosshairMove(mover) } catch { /* ok */ } }
  }, [pronto, props.desenhos])
  // Fecho do dia anterior e máximo/mínimo do que se vê (Escalas e linhas).
  const linhasExtraRef = useRef<{ fecho?: any; max?: any; min?: any }>({})
  useEffect(() => {
    const serie = serieRef.current, chart = graficoRef.current
    const x = linhasExtraRef.current
    const tirar = (k: "fecho" | "max" | "min") => { if (x[k]) { try { serie?.removePriceLine(x[k]) } catch { /* ok */ } x[k] = undefined } }
    if (!serie || !chart || !pronto || !defs) { tirar("fecho"); tirar("max"); tirar("min"); return }
    const por = (k: "fecho" | "max" | "min", preco: number | null, cor: string, titulo: string) => {
      if (preco == null || !Number.isFinite(preco)) { tirar(k); return }
      const o = { price: preco, color: cor, lineWidth: 1 as const, lineStyle: 2, axisLabelVisible: true, title: titulo }
      try { if (x[k]) x[k].applyOptions(o); else x[k] = serie.createPriceLine(o) } catch { /* ok */ }
    }
    const arr = velasRef.current
    if (defs.fechoAnterior && arr.length) {
      const diaDe = (t: number) => Math.floor(t / 86400)
      const hoje = diaDe(arr[arr.length - 1].t)
      let i = arr.length - 1
      while (i >= 0 && diaDe(arr[i].t) === hoje) i--
      por("fecho", i >= 0 ? arr[i].c : null, "#787B86", "Fecho ant.")
    } else tirar("fecho")
    if (!defs.maxMinVisiveis) { tirar("max"); tirar("min"); return }
    const medir = () => {
      const r = chart.timeScale().getVisibleRange?.()
      const vis = velasRef.current.filter((v) => !r || (v.t >= Number(r.from) && v.t <= Number(r.to)))
      if (!vis.length) { tirar("max"); tirar("min"); return }
      por("max", Math.max(...vis.map((v) => v.h)), "#089981", "Máx")
      por("min", Math.min(...vis.map((v) => v.l)), "#F23645", "Mín")
    }
    medir()
    try { chart.timeScale().subscribeVisibleTimeRangeChange(medir) } catch { /* ok */ }
    return () => { try { chart.timeScale().unsubscribeVisibleTimeRangeChange(medir) } catch { /* ok */ } }
  }, [defs, pronto, versaoVelas, simbolo.symbol, tf])
  // Contagem para o fecho da vela (como o TradingView, por baixo do último preço no eixo).
  const [contagem, setContagem] = useState<{ y: number; txt: string } | null>(null)
  useEffect(() => {
    if (!defs?.contagem || !pronto) { setContagem(null); return }
    const seg = (TF_SEG_GRAFICO as Record<string, number>)[tf] ?? 300
    const id = setInterval(() => {
      const u = ultimaVelaRef.current, serie = serieRef.current
      if (!u || !serie) return
      const falta = Math.max(0, u.time + seg - Math.floor(Date.now() / 1000))
      const y = serie.priceToCoordinate(u.close)
      if (y == null || seg >= 86400) { setContagem(null); return }
      const h = Math.floor(falta / 3600), m = Math.floor((falta % 3600) / 60), x = falta % 60
      setContagem({ y, txt: `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` })
    }, 1000)
    return () => clearInterval(id)
  }, [defs?.contagem, pronto, tf])

  // ── tema claro/escuro (o /mtmcharts muda-o ao vivo) ──
  useEffect(() => {
    const c = graficoRef.current
    if (!c || !pronto) return
    const P = paletaTema(props.tema)
    const g = corGrelha(props.tema)
    const m = { color: P.mira, labelBackgroundColor: corEtiquetaMira(props.tema) }
    try {
      c.applyOptions({
        layout: { background: { type: "solid", color: P.fundo }, textColor: P.textoFraco, panes: { separatorColor: P.borda } },
        grid: { vertLines: { color: g }, horzLines: { color: g } },
        rightPriceScale: { borderColor: P.borda },
        timeScale: { borderColor: P.borda },
        crosshair: { vertLine: m, horzLine: m },
      })
    } catch { /* gráfico a desmontar */ }
  }, [props.tema, pronto])

  // ── criar o gráfico ──
  useEffect(() => {
    let vivo = true
    carregarLW().then((LW) => {
      if (!vivo || !caixaRef.current) return
      const P = paletaTema(temaRef.current)
      const chart = LW.createChart(caixaRef.current, {
        autoSize: true,
        layout: {
          background: { type: LW.ColorType.Solid, color: P.fundo }, textColor: P.textoFraco, fontSize: 11,
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
          // Obrigatório pela licença (Apache-2.0 + NOTICE do TradingView): «Charts by TradingView».
          attributionLogo: true,
          panes: { separatorColor: P.borda, separatorHoverColor: "rgba(41,98,255,0.3)", enableResize: true },
        },
        grid: { vertLines: { color: corGrelha(temaRef.current) }, horzLines: { color: corGrelha(temaRef.current) } },
        rightPriceScale: { borderColor: P.borda, scaleMargins: { top: 0.1, bottom: 0.08 } },
        timeScale: { borderColor: P.borda, timeVisible: true, secondsVisible: false, rightOffset: 6 },
        crosshair: {
          mode: LW.CrosshairMode.Normal,
          vertLine: { color: P.mira, style: 2, width: 1, labelBackgroundColor: corEtiquetaMira(temaRef.current) },
          horzLine: { color: P.mira, style: 2, width: 1, labelBackgroundColor: corEtiquetaMira(temaRef.current) },
        },
        localization: { priceFormatter: (p: number) => p.toFixed(simbolo.digits) },
      })
      const serie = chart.addSeries(LW.CandlestickSeries, {
        upColor: TV.sobe, downColor: TV.desce, borderVisible: false, wickUpColor: TV.sobe, wickDownColor: TV.desce,
        priceFormat: { type: "price", precision: simbolo.digits, minMove: Math.pow(10, -simbolo.digits) },
        // A escala automática inclui as linhas (posições, ordens, rascunho): um SL escrito no ticket
        // fora do ecrã ficava invisível — e uma linha que não se vê não se arrasta. Durante um
        // arrasto a escala CONGELA: se acompanhasse a linha, o preço debaixo do dedo fugia.
        autoscaleInfoProvider: (original: () => any): any => {
          const base = original()
          // «Scale price chart only» (09/12, pedido do Ricardo): os níveis das ESTRATÉGIAS (sinais, TPs
          // parciais, alertas) não esticam a escala — só as velas e as linhas que são do utilizador.
          // 16/12 (Ricardo): repor a vista tem de mostrar as VELAS — um TP/SL muito longe (ex.: TP a
          // 90 000 com o BTC a 44 000) achatava tudo numa linha. Só entram as linhas perto das velas
          // (até 1,5× a amplitude visível, mínimo 0,3 % do preço); as longe ficam na etiqueta do eixo.
          const lo = base?.priceRange?.minValue, hi = base?.priceRange?.maxValue
          const folga = Number.isFinite(lo) && Number.isFinite(hi) ? Math.max((hi - lo) * 1.5, Math.abs(hi) * 0.003) : Infinity
          const niveis = linhasRef.current.filter((l) => l.dono?.tipo !== "sinal").map((l) => l.preco)
            .filter((p) => Number.isFinite(p) && p > 0 && (!Number.isFinite(folga) || (p >= lo - folga && p <= hi + folga)))
          const r = !base || !niveis.length ? base : {
            ...base,
            priceRange: {
              minValue: Math.min(base.priceRange.minValue, ...niveis),
              maxValue: Math.max(base.priceRange.maxValue, ...niveis),
            },
          }
          return r
        },
      })
      marcaAguaRef.current = LW.createTextWatermark(chart.panes()[0], {
        horzAlign: "center", vertAlign: "center",
        lines: [{ text: simbolo.symbol, color: "rgba(120,123,134,0.10)", fontSize: props.compacto ? 28 : 44 }],
      })
      marcasRef.current = LW.createSeriesMarkers(serie, [])
      negociosRef.current = LW.createSeriesMarkers(serie, [])
      eventosRef.current = LW.createSeriesMarkers(serie, [])
      const zonas = new ZonasFerramenta()
      serie.attachPrimitive(zonas as any)
      zonasRef.current = zonas
      graficoRef.current = chart
      serieRef.current = serie
      etiquetasEixoRef.current = new Map()
      setErroLib(null)
      setPronto(true)
      onChartRef.current?.(chart, serie)
    }).catch((e) => vivo && setErroLib((e as Error).message))
    return () => {
      vivo = false
      setPronto(false)
      if (graficoRef.current) onChartRef.current?.(null, null)
      try { graficoRef.current?.remove() } catch { /* já removido */ }
      graficoRef.current = null
      serieRef.current = null
      marcasRef.current = null
      sobreRef.current = null
      negociosRef.current = null
      eventosRef.current = null
      linhaAskRef.current = null
      marcaAguaRef.current = null
      zonasRef.current = null
      etiquetasEixoRef.current = new Map()
    }
  }, [props.compacto]) // eslint-disable-line react-hooks/exhaustive-deps

  // Trocar de símbolo NÃO recria o gráfico (2026-09): antes, dígitos diferentes (XAUUSD 2 → EURUSD 5)
  // destruíam o canvas e voltavam a importar e montar tudo. Agora só mudam o formato e a escala.
  useEffect(() => {
    if (!pronto) return
    try {
      serieRef.current?.applyOptions({ priceFormat: { type: "price", precision: simbolo.digits, minMove: Math.pow(10, -simbolo.digits) } })
      graficoRef.current?.applyOptions({ localization: { priceFormatter: (p: number) => p.toFixed(simbolo.digits) } })
    } catch { /* ok */ }
  }, [pronto, simbolo.digits])

  useEffect(() => {
    try { marcaAguaRef.current?.applyOptions({ lines: [{ text: simbolo.symbol, color: "rgba(120,123,134,0.10)", fontSize: props.compacto ? 28 : 44 }] }) } catch { /* ok */ }
  }, [simbolo.symbol, pronto])

  // ── histórico ──
  // «Rápido como o TradingView» (2026-09). Trocar de timeframe ou de símbolo nunca destrói o gráfico:
  // é `setData` na mesma série, e o que se desenha primeiro vem do armazém (armazem-velas.ts), por
  // esta ordem — memória (já visto neste separador) → derivado de um timeframe menor em memória
  // (M5 → H1) → disco (IndexedDB) — e só depois a rede junta as velas que faltam por cima. Sem nada
  // disto, o círculo, como antes.
  // Em dois tempos: primeiro a janela recente (300 velas); depois, se os estudos precisam de
  // história (3000), a janela grande em segundo plano, colada por baixo sem mexer no que se vê.
  // Os estudos só calculam com a janela verdadeira completa — nunca com velas derivadas.
  const [historicoCompleto, setHistoricoCompleto] = useState(false)
  const historicoCompletoRef = useRef(false)
  historicoCompletoRef.current = historicoCompleto
  /** symbol:tf do que está na série — a mesma série a pedir mais história não se limpa. */
  const serieChaveRef = useRef("")
  /** O que está desenhado veio de agregar outro timeframe (não serve para estudos nem para histórico para trás). */
  const derivadoRef = useRef(false)
  const antigasRef = useRef<{ emCurso: boolean; fim: boolean }>({ emCurso: false, fim: false })
  /** A última vela da série foi mexida por preços ao vivo desde o último `setData`. */
  const vivaDoPrecoRef = useRef(false)

  /** Bar Replay (16/12): com o replay ligado a série mostra só até à vela do replay. */
  const replayRef = useRef<{ todas: Vela[]; idx: number } | null>(null)
  const aplicarVelas = useCallback((lista: VelaC[], manterVista: boolean, fonte: string) => {
    const serie = serieRef.current
    if (!serie || replayRef.current) return
    const velas = lista.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, volume: Number(v.v) || 0 }))
    // A vela viva que já correu por cima do histórico (preços chegados entretanto) mantém-se — só se
    // foi formada por preços ao vivo: a última vela do disco ou de uma derivação pode ser velha, e o
    // fecho dela não pode tapar o da rede.
    const viva = vivaDoPrecoRef.current ? ultimaVelaRef.current : null
    const n = velas.length
    if (viva && n && viva.time >= velas[n - 1].time) {
      if (viva.time === velas[n - 1].time) velas[n - 1] = { ...velas[n - 1], high: Math.max(velas[n - 1].high, viva.high), low: Math.min(velas[n - 1].low, viva.low), close: viva.close }
      else velas.push(viva)
    }
    const escala = graficoRef.current?.timeScale()
    const antes = manterVista ? escala?.getVisibleLogicalRange() : null
    const velhas = velasRef.current
    // Quantas velas entraram ANTES da primeira que se estava a ver (histórico para trás ou janela
    // grande): a vista desloca-se isso para ficar exatamente no mesmo sítio.
    let aEsquerda = 0
    if (antes && velhas.length && velas.length) {
      const t0 = velhas[0].t
      let lo = 0, hi = velas.length
      while (lo < hi) { const m = (lo + hi) >> 1; if (velas[m].time < t0) lo = m + 1; else hi = m }
      aEsquerda = lo
    }
    const cores = coresRef.current
    serie.setData(velas.map(({ volume: _v, ...c }) => {
      const cor = cores.size ? cores.get(c.time) : undefined
      return cor ? { ...c, color: cor, wickColor: cor, borderColor: cor } : c
    }))
    espelhar(velas)
    ultimaVelaRef.current = velas.length ? velas[velas.length - 1] : null
    vivaDoPrecoRef.current = Boolean(viva && ultimaVelaRef.current && viva.time === ultimaVelaRef.current.time)
    velasRef.current = velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume }))
    try { performance.mark("wt:velas", { detail: { symbol: simbolo.symbol, tf, n: velas.length, fonte } }) } catch { /* ok */ }
    if (antes) {
      // Quem estava a olhar para a vela atual continua nela (entraram velas novas à direita).
      if (antes.to >= velhas.length - 2) escala?.scrollToRealTime()
      else if (aEsquerda > 0) {
        try { escala?.setVisibleLogicalRange({ from: antes.from + aEsquerda, to: antes.to + aEsquerda }) } catch { /* ok */ }
      }
    } else escala?.scrollToRealTime()
  }, [simbolo.symbol, tf])

  useEffect(() => {
    if (!pronto) return
    let vivo = true
    const symbol = simbolo.symbol
    const chave = `${symbol}:${tf}`
    const mesmaSerie = serieChaveRef.current === chave
    serieChaveRef.current = chave
    setHistoricoCompleto(false)
    let mostrado = mesmaSerie && velasRef.current.length > 0
    if (!mesmaSerie) {
      ultimaVelaRef.current = null
      vivaDoPrecoRef.current = false
      velasRef.current = []
      coresRef.current = new Map()
      derivadoRef.current = false
      antigasRef.current = { emCurso: false, fim: false }
      const mem = lerMemoria(symbol, tf)
      const derivado = mem ? null : lerDerivado(symbol, tf)
      if (mem) {
        aplicarVelas(mem.velas, false, "memoria")
        mostrado = true
      } else if (derivado) {
        derivadoRef.current = true
        aplicarVelas(derivado, false, "derivado")
        mostrado = true
      } else {
        try { serieRef.current?.setData([]) } catch { /* ok */ }
      }
      setEstadoVelas(mostrado ? "historico" : "a_carregar")
    }
    const verdadeiro = (lista: VelaC[], fonte: string) => {
      // Velas derivadas → verdadeiras: bar spacing diferente, volta-se ao fim (não há vista a manter).
      const manter = mostrado && !derivadoRef.current
      derivadoRef.current = false
      aplicarVelas(lista, manter, fonte)
      mostrado = true
    }
    ;(async () => {
      try {
        let serie = lerMemoria(symbol, tf)
        if (!serie) {
          const disco = await lerDisco(symbol, tf)
          if (!vivo || !serieRef.current) return
          if (disco?.velas.length) {
            verdadeiro(disco.velas, "disco")
            setEstadoVelas("historico")
            serie = disco
          }
        }
        if (!fresco(serie) || (serie && serie.janela < VELAS_PRIMEIRA_JANELA)) {
          // Ao mudar de ativo o gráfico ficava às vezes em branco (16/12, Ricardo): um pedido que
          // falha ou vem vazio tenta-se outra vez (0,6 s, 1,5 s, 3 s) antes de desistir.
          let recentes = await buscarRecentes(symbol, tf, VELAS_PRIMEIRA_JANELA).catch(() => ({ velas: [] as VelaC[], janela: 0 } as unknown as Awaited<ReturnType<typeof buscarRecentes>>))
          for (const espera of [600, 1500, 3000]) {
            if (recentes.velas.length || !vivo) break
            await new Promise((ok) => setTimeout(ok, espera))
            if (!vivo || !serieRef.current) return
            recentes = await buscarRecentes(symbol, tf, VELAS_PRIMEIRA_JANELA).catch(() => recentes)
          }
          if (!vivo || !serieRef.current) return
          serie = recentes
          if (recentes.velas.length) verdadeiro(recentes.velas, "rede")
          setEstadoVelas(recentes.velas.length ? "historico" : "ao_vivo")
        } else if (derivadoRef.current && serie) {
          verdadeiro(serie.velas, "memoria")
        }
        if (!serie?.velas.length) {
          if (!velasRef.current.length) setEstadoVelas("ao_vivo")
          setHistoricoCompleto(true)
          setVersaoVelas((x) => x + 1)
          return
        }
        // O MTM Sensei/GoldKiller/Scanner precisam de história (DEMA 238 aquece em 474 velas).
        if (limiteHistorico > VELAS_PRIMEIRA_JANELA && serie.janela < limiteHistorico && serie.velas.length < limiteHistorico) {
          const grande = await buscarRecentes(symbol, tf, limiteHistorico)
          if (!vivo || !serieRef.current) return
          if (grande.velas.length > velasRef.current.length) aplicarVelas(grande.velas, true, "rede-grande")
        }
        setHistoricoCompleto(true)
        setVersaoVelas((x) => x + 1)
        // Os vizinhos (em M15: H1 e M5) em tempo morto — a próxima troca de timeframe já não espera.
        preBuscar(symbol, TF_VIZINHOS[tf] ?? [])
        // MTM Charts: as temporalidades da barra também (de duas em duas, em tempo morto).
        if (props.desenhos) for (const par of [["M1", "M5"], ["M15", "H1"], ["H4", "D1"], ["M3", "M30"]]) preBuscar(symbol, par.filter((x) => x !== tf))
      } catch {
        if (vivo) {
          if (!velasRef.current.length) { try { serieRef.current?.setData([]) } catch { /* ok */ } setEstadoVelas("ao_vivo"); setFalhaHistorico(true) }
          setHistoricoCompleto(true)
        }
      }
    })()
    return () => { vivo = false }
  }, [pronto, simbolo.symbol, tf, limiteHistorico, tentativaHistorico]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFalhaHistorico(false) }, [simbolo.symbol, tf])

  // ── BAR REPLAY (como o TradingView): escolhe-se a vela de início e as seguintes vão aparecendo ──
  const [replay, setReplay] = useState<{ modo: "escolher" | "ativo"; aTocar: boolean; ms: number; idx: number; total: number } | null>(null)
  const replayAte = (i: number) => {
    const r = replayRef.current, serie = serieRef.current
    if (!r || !serie) return
    const parte = r.todas.slice(0, i + 1)
    r.idx = i
    velasRef.current = parte
    try { serie.setData(parte.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }))) } catch { /* ok */ }
    const u = parte[parte.length - 1]
    ultimaVelaRef.current = u ? { time: u.t, open: u.o, high: u.h, low: u.l, close: u.c, volume: Number(u.v) || 0 } : null
    setVersaoVelas((x) => x + 1)
    setReplay((x) => (x ? { ...x, modo: "ativo", idx: i, total: r.todas.length } : x))
  }
  const replayPasso = () => {
    const r = replayRef.current, serie = serieRef.current
    if (!r || !serie) return false
    if (r.idx >= r.todas.length - 1) { setReplay((x) => (x ? { ...x, aTocar: false } : x)); return false }
    r.idx++
    const v = r.todas[r.idx]
    try { serie.update({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }) } catch { /* ok */ }
    velasRef.current = r.todas.slice(0, r.idx + 1)
    ultimaVelaRef.current = { time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, volume: Number(v.v) || 0 }
    setVersaoVelas((x) => x + 1)
    setReplay((x) => (x ? { ...x, idx: r.idx } : x))
    return true
  }
  const sairReplay = useCallback(() => {
    const r = replayRef.current
    replayRef.current = null
    setReplay(null)
    if (!r) return
    velasRef.current = r.todas
    const u = r.todas[r.todas.length - 1]
    try { serieRef.current?.setData(r.todas.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }))) } catch { /* ok */ }
    ultimaVelaRef.current = u ? { time: u.t, open: u.o, high: u.h, low: u.l, close: u.c, volume: Number(u.v) || 0 } : null
    setVersaoVelas((x) => x + 1)
    try { graficoRef.current?.timeScale().scrollToRealTime() } catch { /* ok */ }
    setTentativaHistorico((n) => n + 1)
  }, [])
  useEffect(() => {
    if (!props.desenhos) return
    const comecar = () => { if (velasRef.current.length > 20) setReplay({ modo: "escolher", aTocar: false, ms: 1000, idx: 0, total: velasRef.current.length }) }
    window.addEventListener(EVENTO_REPLAY, comecar)
    return () => window.removeEventListener(EVENTO_REPLAY, comecar)
  }, [props.desenhos])
  useEffect(() => {
    if (!replay) return
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") { if (replayRef.current) sairReplay(); else setReplay(null) }
      else if (e.key === "ArrowRight" && e.shiftKey && replayRef.current && !e.defaultPrevented) { e.preventDefault(); replayPasso() }
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (replayRef.current) sairReplay(); else setReplay(null) }, [simbolo.symbol, tf]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!replay?.aTocar) return
    const id = setInterval(() => { if (!replayPasso()) clearInterval(id) }, replay.ms)
    return () => clearInterval(id)
  }, [replay?.aTocar, replay?.ms]) // eslint-disable-line react-hooks/exhaustive-deps
  const escolherInicioReplay = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    const t = graficoRef.current?.timeScale().coordinateToTime(e.clientX - r.left)
    const base = replayRef.current?.todas ?? velasRef.current
    if (t == null || !base.length) return
    let i = base.findIndex((v) => v.t >= Number(t))
    if (i < 0) i = base.length - 1
    i = Math.max(10, Math.min(base.length - 2, i))
    if (!replayRef.current) replayRef.current = { todas: base.slice(), idx: i }
    replayAte(i)
  }
  // Sem velas nenhumas depois de tudo: volta a pedir de 8 em 8 s (até 5 vezes) em vez de ficar em branco.
  const tentativasVaziasRef = useRef(0)
  useEffect(() => { tentativasVaziasRef.current = 0 }, [simbolo.symbol, tf])
  useEffect(() => {
    if (estadoVelas !== "ao_vivo" || velasRef.current.length > 0 || tentativasVaziasRef.current >= 5) return
    const id = setTimeout(() => { tentativasVaziasRef.current++; setTentativaHistorico((n) => n + 1) }, 8000)
    return () => clearTimeout(id)
  }, [estadoVelas, versaoVelas, simbolo.symbol, tf])

  // Histórico para trás ao arrastar para a esquerda: perto do início pede-se mais 1000 velas (com
  // `ate`, na CDN 1 h) e cola-se por baixo sem saltar a vista. Pára quando o servidor não tem mais.
  useEffect(() => {
    const chart = graficoRef.current
    if (!pronto || !chart) return
    const escala = chart.timeScale()
    const aoMudar = (r: { from: number; to: number } | null) => {
      const estado = antigasRef.current
      // Só depois da carga inicial (a janela grande dos estudos ainda pode estar a caminho).
      if (!r || r.from > 40 || estado.emCurso || estado.fim || derivadoRef.current || !historicoCompletoRef.current) return
      const primeira = velasRef.current[0]
      if (!primeira) return
      const symbol = simbolo.symbol, tfAgora = tf, chave = serieChaveRef.current
      estado.emCurso = true
      buscarAntigas(symbol, tfAgora, primeira.t, 1000)
        .then(({ serie, novas }) => {
          if (serieChaveRef.current !== chave || antigasRef.current !== estado) return
          if (novas <= 0) { estado.fim = true; return }
          aplicarVelas(serie.velas, true, "antigas")
        })
        .catch(() => { estado.fim = true })
        .finally(() => { estado.emCurso = false })
    }
    escala.subscribeVisibleLogicalRangeChange(aoMudar)
    return () => { try { escala.unsubscribeVisibleLogicalRangeChange(aoMudar) } catch { /* gráfico removido */ } }
  }, [pronto, simbolo.symbol, tf, aplicarVelas])

  // ── a vela viva ──
  useEffect(() => {
    const serie = serieRef.current
    if (!serie || !preco || estadoVelas === "a_carregar" || replayRef.current) return
    // W1/MN abrem pelo calendário (segunda / dia 1), os outros pela época — lib/webtrader/timeframes.ts.
    const t = inicioDaVela(Math.floor(new Date(preco.em).getTime() / 1000), tf)
    const v = preco.bid
    const u = ultimaVelaRef.current
    // Um preço sem valor, ou de OUTRO símbolo (ao trocar de ativo o preço antigo chega um instante
    // ao gráfico novo: o EURUSD a 1,07 numa vela do ouro), puxava uma sombra até ~0 e partia a escala.
    if (!(v > 0)) return
    if (u && u.close > 0 && Math.abs(v - u.close) / u.close > 0.2) return
    // Fim de semana (ouro, forex, índices): o preço é o de sexta repetido. Não se abrem velas
    // planas novas por cima das de sexta, senão o gráfico fica só com traços (19/12).
    if (u && t > u.time && fechadoFimDeSemana(simbolo.symbol, t)) return
    let nova
    // Incremental: só a última vela muda (`update`), nunca se reescreve a série inteira por tick.
    // O volume da vela viva conta os preços recebidos (ticks), como o volume de ticks da MetaApi.
    if (u && u.time === t) nova = { ...u, high: Math.max(u.high, v), low: Math.min(u.low, v), close: v, volume: u.volume + 1 }
    else if (!u || t > u.time) nova = { time: t, open: u?.close ?? v, high: Math.max(v, u?.close ?? v), low: Math.min(v, u?.close ?? v), close: v, volume: 1 }
    else return
    try {
      // O volume de ticks continua a contar (os estudos usam-no — o POC do MTM Scanner); só não se desenha.
      serie.update({ time: nova.time, open: nova.open, high: nova.high, low: nova.low, close: nova.close })
      espelhar(nova)
      const abriuVela = !u || t > u.time
      ultimaVelaRef.current = nova
      vivaDoPrecoRef.current = true
      const vv = { t, o: nova.open, h: nova.high, l: nova.low, c: nova.close, v: nova.volume }
      const arr = velasRef.current
      if (arr.length && arr[arr.length - 1].t === t) arr[arr.length - 1] = vv
      else arr.push(vv)
      // O armazém também: voltar a este timeframe mostra a vela viva, não a de quando se saiu.
      if (!derivadoRef.current) tocarVelaViva(simbolo.symbol, tf, vv)
      // Abriu uma vela = a anterior FECHOU: é o único momento em que o Sensei pode dar sinal novo.
      if (abriuVela) setVersaoVelas((x) => x + 1)
    } catch { /* tempo fora de ordem */ }
  }, [preco, tf, estadoVelas]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── as linhas ──
  const valorDe = (chave: string, base: number) => (rascunho[chave] ?? base)
  const dolares = (v: number | null) => (v == null ? "— $" : `${v >= 0 ? "+" : ""}${usd(v)} $`)

  const foco = useFocoPosicao()
  const linhas: Linha[] = useMemo(() => {
    const out: Linha[] = []
    // Com uma posição em foco (tocada na lista ou no gráfico), as outras ficam esbatidas.
    const haFoco = foco != null && posicoes.some((q) => q.id === foco)
    for (const p of posicoes) {
      const esbatida = haFoco && p.id !== foco
      const cor = `${p.direcao === "buy" ? TV.compra : TV.venda}${esbatida ? "66" : ""}`
      // Lucro ao vivo pelo preço de fecho (bid para compras, ask para vendas), como o TradingView.
      const saida = preco ? (p.direcao === "buy" ? preco.bid : preco.ask) : null
      const lucro = saida == null ? null : lucroUsd(simbolo, p.direcao, p.volume, p.preco_entrada, saida, precos)
      // A linha da posição ARRASTA-SE (como no TradingView): puxar para o lado do lucro cria/move o
      // TP, para o lado da perda o SL. A entrada não muda — uma posição aberta não muda de preço.
      out.push({ chave: `pos:${p.id}:entrada`, preco: p.preco_entrada, cor, corpo: `${p.direcao === "buy" ? "Compra" : "Venda"} ${dolares(lucro)}`, qtd: String(p.volume), arrastavel: podeNegociar, fecho: podeNegociar ? "fechar" : undefined, dono: { tipo: "pos", id: p.id, campo: "entrada" } })
      const puxado = rascunho[`pos:${p.id}:entrada`]
      if (puxado != null) {
        const campo = campoDoPuxao(p.direcao, p.preco_entrada, puxado)
        const valor = lucroUsd(simbolo, p.direcao, p.volume, p.preco_entrada, puxado, precos)
        out.push({ chave: `pos:${p.id}:puxao`, preco: puxado, cor: campo === "sl" ? TV.sl : TV.tp, corpo: `${campo === "sl" ? "Novo SL" : "Novo TP"} ${dolares(valor)}`, qtd: String(p.volume), arrastavel: false, tracejada: true, dono: { tipo: "sinal", id: `puxao:${p.id}`, campo } })
      }
      for (const campo of ["sl", "tp"] as const) {
        const chave = `pos:${p.id}:${campo}`
        const base = p[campo]
        if (base == null && rascunho[chave] == null) continue
        const nivel = valorDe(chave, base ?? 0)
        const valor = lucroUsd(simbolo, p.direcao, p.volume, p.preco_entrada, nivel, precos)
        out.push({ chave, preco: nivel, cor: `${campo === "sl" ? TV.sl : TV.tp}${esbatida ? "66" : ""}`, corpo: `${campo.toUpperCase()} ${dolares(valor)}`, qtd: String(p.volume), arrastavel: podeNegociar, tracejada: true, fecho: podeNegociar ? "remover" : undefined, dono: { tipo: "pos", id: p.id, campo } })
      }
    }
    for (const o of ordens) {
      const cor = o.direcao === "buy" ? TV.compra : TV.venda
      out.push({ chave: `ord:${o.id}:preco`, preco: valorDe(`ord:${o.id}:preco`, o.preco), cor, corpo: `${o.direcao === "buy" ? "Compra" : "Venda"} ${o.tipo === "limit" ? "limite" : "stop"}`, qtd: String(o.volume), arrastavel: podeNegociar, tracejada: true, fecho: podeNegociar ? "cancelar" : undefined, dono: { tipo: "ord", id: o.id, campo: "preco" } })
      if (o.sl != null) out.push({ chave: `ord:${o.id}:sl`, preco: valorDe(`ord:${o.id}:sl`, o.sl), cor: TV.sl, corpo: "SL (ordem)", arrastavel: podeNegociar, tracejada: true, fecho: podeNegociar ? "remover" : undefined, dono: { tipo: "ord", id: o.id, campo: "sl" } })
      if (o.tp != null) out.push({ chave: `ord:${o.id}:tp`, preco: valorDe(`ord:${o.id}:tp`, o.tp), cor: TV.tp, corpo: "TP (ordem)", arrastavel: podeNegociar, tracejada: true, fecho: podeNegociar ? "remover" : undefined, dono: { tipo: "ord", id: o.id, campo: "tp" } })
    }
    // TPs parciais da gestão automática e alertas de preço: referência, não arrastam nem fecham.
    for (const p of posicoes) {
      for (const [i, t] of (p.tps ?? []).entries()) {
        if (t.atingido) continue
        out.push({ chave: `pos:${p.id}:tp${i + 1}`, preco: t.preco, cor: `${TV.tp}aa`, corpo: `TP${i + 1} · ${t.pct}%`, arrastavel: false, tracejada: true, dono: { tipo: "sinal", id: `tp:${p.id}:${i}`, campo: "tp" } })
      }
    }
    for (const a of [...(props.alertas ?? []), ...alertasMtm]) {
      out.push({ chave: `alerta:${a.id}`, preco: a.preco, cor: "#F5B301", corpo: `🔔 ${a.nota ? a.nota.slice(0, 24) : "alerta"}`, arrastavel: false, tracejada: true, dono: { tipo: "sinal", id: `alerta:${a.id}`, campo: "entrada" } })
    }
    // O sinal activo do estudo: só referência visual (ténue, não arrasta, não fecha).
    const sa = props.sinalAtivo
    if (sa) {
      // Todos os alvos do sinal (TP1, TP2, TP3…), não só o primeiro (pedido do Ricardo, 09/12).
      const alvos = sa.tps && sa.tps.length ? sa.tps : sa.tp != null ? [sa.tp] : []
      const niveis: Array<["entrada" | "sl" | "tp", number | null, string, string]> = [
        ["entrada", sa.entrada, "entrada", "entrada"], ["sl", sa.sl, "SL", "sl"],
        ...alvos.map((tp, k) => ["tp", tp, alvos.length > 1 ? `TP${k + 1}` : "TP", `tp${k + 1}`] as ["tp", number, string, string]),
      ]
      for (const [campo, nivel, nome, id] of niveis) {
        if (nivel == null) continue
        out.push({ chave: `sinal:${sa.id}:${id}`, preco: nivel, cor: `${sa.estudo.cor}99`, corpo: `${sa.estudo.curto} ${sa.direcao === "buy" ? "▲" : "▼"} ${nome}`, arrastavel: false, tracejada: true, dono: { tipo: "sinal", id: sa.id, campo } })
      }
    }
    // O rascunho da ordem (ticket ⇄ gráfico). Níveis inválidos ficam vermelhos com «⚠».
    if (k.mostrar && k.entrada != null) {
      const { r, resumo, erros } = k
      const invalido = "#FF1744"
      const corEntrada = erros.entrada || erros.margem || erros.volume ? invalido : "#B2B5BE"
      const nomeTipo = r.tipo === "mercado" ? "a mercado" : `${r.lado} ${r.tipo}`
      out.push({ chave: "tool:entrada", preco: k.entrada, cor: corEntrada, corpo: `${erros.entrada || erros.margem ? "⚠ " : ""}${r.lado === "buy" ? "Compra" : "Venda"} · ${nomeTipo}`, qtd: String(volume), arrastavel: true, dono: { tipo: "tool", campo: "entrada" } })
      if (k.sl != null) out.push({ chave: "tool:sl", preco: k.sl, cor: erros.sl ? invalido : TV.sl, corpo: `${erros.sl ? "⚠ " : ""}Stop ${resumo.pipsSl ?? "—"} pips · ${usd(resumo.risco)} $${resumo.riscoPct != null ? ` (${resumo.riscoPct}%)` : ""}`, arrastavel: true, tracejada: Boolean(erros.sl), dono: { tipo: "tool", campo: "sl" } })
      if (k.tp != null) out.push({ chave: "tool:tp", preco: k.tp, cor: erros.tp ? invalido : TV.tp, corpo: `${erros.tp ? "⚠ " : ""}Alvo ${resumo.pipsTp ?? "—"} pips · ${resumo.ganho != null && resumo.ganho >= 0 ? "+" : ""}${usd(resumo.ganho)} $${resumo.ganhoPct != null ? ` (${resumo.ganhoPct}%)` : ""}${resumo.rr ? ` · R:R ${resumo.rr}` : ""}`, arrastavel: true, tracejada: Boolean(erros.tp), dono: { tipo: "tool", campo: "tp" } })
    }
    return out
  }, [posicoes, ordens, k.mostrar, k.entrada, k.sl, k.tp, k.r, k.erros, k.resumo, rascunho, podeNegociar, simbolo, volume, precos, preco, props.sinalAtivo, props.alertas, alertasMtm, foco]) // eslint-disable-line react-hooks/exhaustive-deps
  linhasRef.current = linhas

  // Setas dos sinais dos estudos, na vela em que chegaram (arredondada ao timeframe).
  useEffect(() => {
    const m = marcasRef.current
    if (!m || !pronto || estadoVelas === "a_carregar") return
    const marcas = (props.sinais ?? []).map((s) => ({
      time: inicioDaVela(s.em, tf),
      position: s.direcao === "buy" ? "belowBar" : "aboveBar",
      color: s.estudo.cor,
      shape: s.direcao === "buy" ? "arrowUp" : "arrowDown",
      text: s.estudo.curto,
    })).sort((a, b) => a.time - b.time)
    try { m.setMarkers(marcas) } catch { /* tempo fora das velas carregadas */ }
  }, [props.sinais, pronto, estadoVelas, tf])

  // Negociações já feitas (as últimas 100), como nas plataformas de corretora: entrada com seta, saída
  // com o resultado. Desligam-se no botão «Negociações» da barra do gráfico.
  useEffect(() => {
    const m = negociosRef.current
    if (!m || !pronto || estadoVelas === "a_carregar") return
    // No MTM Charts (defs lidas) obedece às Definições › Negociação: oculto por omissão; modo das saídas.
    const lista = defs && !defs.historicoNegociacao ? [] : (props.negocios ?? [])
    const opcoes = { modo: defs?.historicoModo ?? "saldo" as const, pip: simbolo.pip_size, ponto: Math.pow(10, -simbolo.digits) }
    try { m.setMarkers(marcasDosNegocios(lista, tf, 100, opcoes)) } catch { /* tempo fora das velas carregadas */ }
  }, [props.negocios, pronto, estadoVelas, tf, defs?.historicoNegociacao, defs?.historicoModo, simbolo.pip_size, simbolo.digits])

  // O tipo de gráfico: velas = a própria série; os outros = série por cima e velas transparentes.
  const tipoPedido = props.tipoGrafico ?? "velas"
  // Renko, Kagi, Line Break e PnF desenham-se num gráfico próprio por cima (grafico-sem-tempo.tsx).
  const semTempo = eSemTempo(tipoPedido) ? tipoPedido : null
  const tipo: TipoGrafico = semTempo ? "velas" : (tipoPedido as TipoGrafico)
  useEffect(() => {
    const chart = graficoRef.current, serie = serieRef.current
    if (!chart || !serie || !pronto) return
    tipoRef.current = tipo
    if (sobreRef.current) { try { chart.removeSeries(sobreRef.current) } catch { /* ok */ } sobreRef.current = null }
    const transparente = "rgba(0,0,0,0)"
    serie.applyOptions(tipo === "velas"
      ? { upColor: defsRef.current?.sobe ?? TV.sobe, downColor: defsRef.current?.desce ?? TV.desce, wickUpColor: defsRef.current?.sobe ?? TV.sobe, wickDownColor: defsRef.current?.desce ?? TV.desce, lastValueVisible: true }
      : { upColor: transparente, downColor: transparente, wickUpColor: transparente, wickDownColor: transparente, lastValueVisible: false })
    if (tipo === "velas") return
    carregarLW().then((LW) => {
      if (tipoRef.current !== tipo || !graficoRef.current) return
      const precisao = { priceFormat: { type: "price" as const, precision: simbolo.digits, minMove: Math.pow(10, -simbolo.digits) }, priceLineVisible: false }
      const g = graficoRef.current
      const ultimo = velasRef.current[velasRef.current.length - 1]?.c
      sobreRef.current =
        tipo === "barras" ? g.addSeries(LW.BarSeries, { ...precisao, upColor: TV.sobe, downColor: TV.desce, thinBars: false })
        : tipo === "maxmin" ? g.addSeries(LW.BarSeries, { ...precisao, upColor: "#2962FF", downColor: "#2962FF", openVisible: false, thinBars: false })
        : tipo === "heikin" ? g.addSeries(LW.CandlestickSeries, { ...precisao, upColor: TV.sobe, downColor: TV.desce, borderVisible: false, wickUpColor: TV.sobe, wickDownColor: TV.desce })
        // Velas ocas (TradingView): a subir só o contorno, a descer cheias.
        : tipo === "ocas" ? g.addSeries(LW.CandlestickSeries, { ...precisao, upColor: "rgba(0,0,0,0)", downColor: TV.desce, borderVisible: true, borderUpColor: TV.sobe, borderDownColor: TV.desce, wickUpColor: TV.sobe, wickDownColor: TV.desce })
        : tipo === "linha" ? g.addSeries(LW.LineSeries, { ...precisao, color: "#2962FF", lineWidth: 2 })
        : tipo === "passos" ? g.addSeries(LW.LineSeries, { ...precisao, color: "#2962FF", lineWidth: 2, lineType: 1 })
        : tipo === "base" && ultimo ? g.addSeries(LW.BaselineSeries, { ...precisao, baseValue: { type: "price", price: ultimo }, topLineColor: TV.sobe, topFillColor1: "rgba(38,166,154,0.28)", topFillColor2: "rgba(38,166,154,0.05)", bottomLineColor: TV.desce, bottomFillColor1: "rgba(239,83,80,0.05)", bottomFillColor2: "rgba(239,83,80,0.28)", lineWidth: 2 })
        : g.addSeries(LW.AreaSeries, { ...precisao, lineColor: "#2962FF", topColor: "rgba(41,98,255,0.28)", bottomColor: "rgba(41,98,255,0.02)", lineWidth: 2 })
      espelhar(velasRef.current.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c })))
    }).catch(() => { /* fica em velas */ })
  }, [tipo, pronto, simbolo.digits]) // eslint-disable-line react-hooks/exhaustive-deps

  // Eventos do calendário económico (como no MT5): um quadrado por cima da vela em que saíram, vermelho
  // para impacto alto e âmbar para médio. Os que ainda não saíram não têm vela — vão no aviso da barra.
  useEffect(() => {
    const m = eventosRef.current
    if (!m || !pronto || estadoVelas === "a_carregar") return
    const ultima = ultimaVelaRef.current?.time ?? 0
    const marcas = (props.eventos ?? []).filter((e) => e.em <= ultima).map((e) => ({
      time: inicioDaVela(e.em, tf), position: "aboveBar", shape: "square", size: 0.6,
      color: e.impacto === "alto" ? "#F23645" : "#F5B301",
      text: `${e.moeda} ${e.titulo.length > 18 ? `${e.titulo.slice(0, 17)}…` : e.titulo}`,
    }))
    try { m.setMarkers(marcas) } catch { /* tempo fora das velas carregadas */ }
  }, [props.eventos, pronto, estadoVelas, tf, versaoVelas])

  // A linha do Ask (as velas são o Bid): tracejada, com o preço no eixo.
  const ask = preco?.ask
  useEffect(() => {
    const serie = serieRef.current
    if (!serie || !pronto) return
    if (!props.linhaAsk || ask == null || !Number.isFinite(ask)) {
      if (linhaAskRef.current) { try { serie.removePriceLine(linhaAskRef.current) } catch { /* ok */ } linhaAskRef.current = null }
      return
    }
    if (linhaAskRef.current) linhaAskRef.current.applyOptions({ price: ask })
    else linhaAskRef.current = serie.createPriceLine({ price: ask, color: "#2962FF", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "Ask" })
  }, [props.linhaAsk, ask, pronto])

  // ── MTM Sensei ──
  // Anexar/retirar o adaptador (séries das DEMAs, primitivo de desenho, marcadores) com o estudo.
  useEffect(() => {
    if (!pronto || !senseiLigado) return
    // Só o sinal: calcula-se sem anexar nada ao gráfico (o resultado vai direto para o «aoCalcular»).
    if (props.soSinal) {
      setSenseiPronto(true)
      return () => { setSenseiPronto(false); setSenseiR(null); aoCalcularRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/sensei/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      senseiRef.current = mod.anexarSensei(graficoRef.current, serieRef.current, {
        aoCalcular: (r) => { setSenseiR(r); aoCalcularRef.current?.(r) },
      })
      setSenseiPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { senseiRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      senseiRef.current = null
      setSenseiPronto(false)
      setSenseiR(null)
      aoCalcularRef.current?.(null)
      // Tirar a cor às velas (barcolor) ao desligar.
      if (coresRef.current.size) {
        coresRef.current = new Map()
        try { serieRef.current?.setData(velasRef.current.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }))) } catch { /* ok */ }
      }
    }
  // Símbolo/timeframe na chave: o gráfico já não se recria ao trocar, e os desenhos do estudo anterior
  // (DEMAs noutra escala de preço, noutros tempos) ficariam por cima das velas novas até recalcular.
  }, [pronto, senseiLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  // Recalcular: com velas novas (histórico ou vela FECHADA) e quando mudam os inputs — nunca por tick.
  const inputsSensei = props.sensei?.inputs
  const chaveInputsSensei = inputsSensei ? JSON.stringify(inputsSensei) : ""
  useEffect(() => {
    if (!senseiPronto || !inputsSensei || estadoVelas === "a_carregar" || !historicoCompleto) return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 50) return
    let vivo = true
    const tfSeg = TF_SEG_GRAFICO[tf]
    const inputs: Partial<InputsSensei> = { ...inputsSensei, simbolo: simbolo.symbol, tfSegundos: tfSeg, mintick: Math.pow(10, -simbolo.digits) }
    ;(async () => {
      const kc = chaveEstudo("sensei", simbolo.symbol, tf, chaveInputsSensei, snapshot)
      let c = CACHE_ESTUDOS.get(kc) as Awaited<ReturnType<typeof calcular>> | undefined
      if (!c) {
        const extra = await carregarExtrasSensei(simbolo.symbol, tfSeg, { ...inputsSensei, ...inputs } as InputsSensei, snapshot)
        if (!vivo) return
        c = await calcular(snapshot, inputs, extra)
        if (c) guardarEstudo(kc, c)
      }
      if (!vivo || !c) return
      if (!senseiRef.current) {
        if (props.soSinal) { setSenseiR(c.r); aoCalcularRef.current?.(c.r) }
        return
      }
      senseiRef.current.aplicar(snapshot, c.r)
      setSenseiMs({ ms: Math.round(c.ms), onde: c.onde, velas: snapshot.length })
      // barcolor(): as velas de sinal pintadas na própria série (uma vez por vela fechada, não por tick).
      const cores = new Map<number, string>()
      c.r.series.corVela.forEach((cor, i) => { if (cor && snapshot[i]) cores.set(snapshot[i].t, cor) })
      const mudou = cores.size !== coresRef.current.size || [...cores].some(([t, cor]) => coresRef.current.get(t) !== cor)
      if (mudou && serieRef.current) {
        coresRef.current = cores
        try {
          serieRef.current.setData(velasRef.current.map((v) => {
            const cor = cores.get(v.t)
            return cor ? { time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, color: cor, wickColor: cor, borderColor: cor } : { time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }
          }))
        } catch { /* série a ser recriada */ }
      }
    })()
    return () => { vivo = false }
  }, [senseiPronto, versaoVelas, historicoCompleto, chaveInputsSensei, simbolo.symbol, simbolo.digits, tf]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── MTM GoldKiller ──
  useEffect(() => {
    if (!pronto || !goldkillerLigado) return
    if (props.soSinal) {
      setGkPronto(true)
      return () => { setGkPronto(false); setGkR(null); aoCalcularGKRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/goldkiller/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      gkRef.current = mod.anexarGoldKiller(graficoRef.current, serieRef.current, {
        // Na faixa compacta (240 px) as dez etiquetas no eixo tapavam a escala toda.
        etiquetasEixo: !props.compacto,
        aoCalcular: (r) => { setGkR(r); aoCalcularGKRef.current?.(r) },
      })
      setGkPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { gkRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      gkRef.current = null
      setGkPronto(false)
      setGkR(null)
      aoCalcularGKRef.current?.(null)
    }
  }, [pronto, goldkillerLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  const inputsGK = props.goldkiller?.inputs
  const chaveInputsGK = inputsGK ? JSON.stringify(inputsGK) : ""
  useEffect(() => {
    if (!gkPronto || !inputsGK || estadoVelas === "a_carregar" || !historicoCompleto) return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 50) return
    let vivo = true
    const tfSeg = TF_SEG_GRAFICO[tf]
    const inputs: Partial<InputsGoldKiller> = { ...inputsGK, simbolo: simbolo.symbol, tfSegundos: tfSeg, mintick: Math.pow(10, -simbolo.digits) }
    ;(async () => {
      const kc = chaveEstudo("gk", simbolo.symbol, tf, chaveInputsGK, snapshot)
      let c = CACHE_ESTUDOS.get(kc) as Awaited<ReturnType<typeof calcularGK>> | undefined
      if (!c) { c = await calcularGK(snapshot, inputs); if (c) guardarEstudo(kc, c) }
      if (!vivo || !c) return
      if (!gkRef.current) {
        if (props.soSinal) { setGkR(c.r); aoCalcularGKRef.current?.(c.r) }
        return
      }
      gkRef.current.aplicar(snapshot, c.r)
      setGkMs({ ms: Math.round(c.ms), onde: c.onde, velas: snapshot.length })
    })()
    return () => { vivo = false }
  }, [gkPronto, versaoVelas, historicoCompleto, chaveInputsGK, simbolo.symbol, simbolo.digits, tf]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── TrendShot ── (EMAs: cálculo leve, sem Web Worker)
  useEffect(() => {
    if (!pronto || !trendshotLigado) return
    if (props.soSinal) {
      setTsPronto(true)
      return () => { setTsPronto(false); aoCalcularTSRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/trendshot/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      tsRef.current = mod.anexarTrendShot(graficoRef.current, serieRef.current, { simbolo: simbolo.symbol, etiquetasEixo: !props.compacto })
      setTsPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { tsRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      tsRef.current = null
      setTsPronto(false)
      aoCalcularTSRef.current?.(null)
    }
  }, [pronto, trendshotLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tsPronto || estadoVelas === "a_carregar") return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 60) return
    if (tsRef.current) aoCalcularTSRef.current?.(tsRef.current.update(snapshot))
    else if (props.soSinal) aoCalcularTSRef.current?.(calcularTrendShot(snapshot, { simbolo: simbolo.symbol }))
  }, [tsPronto, versaoVelas, historicoCompleto, estadoVelas])

  // ── DEFY ── (bandas, confluências e gestão: cálculo leve, sem Web Worker)
  useEffect(() => {
    if (!pronto || !defyLigado) return
    if (props.soSinal) {
      setDfPronto(true)
      return () => { setDfPronto(false); aoCalcularDFRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/defy/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      dfRef.current = mod.anexarDefy(graficoRef.current, serieRef.current, { etiquetasEixo: !props.compacto })
      setDfPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { dfRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      dfRef.current = null
      setDfPronto(false)
      aoCalcularDFRef.current?.(null)
    }
  }, [pronto, defyLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dfPronto || estadoVelas === "a_carregar") return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 120) return
    if (dfRef.current) aoCalcularDFRef.current?.(dfRef.current.update(snapshot))
    else if (props.soSinal) aoCalcularDFRef.current?.(calcularDefy(snapshot))
  }, [dfPronto, versaoVelas, historicoCompleto, estadoVelas])

  // ── RocketNova ── (EMAs, estrelas e Rocket Candles: cálculo leve, sem Web Worker)
  useEffect(() => {
    if (!pronto || !rocketnovaLigado) return
    if (props.soSinal) {
      setRnPronto(true)
      return () => { setRnPronto(false); aoCalcularRNRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/rocketnova/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      rnRef.current = mod.anexarRocketNova(graficoRef.current, serieRef.current, { simbolo: simbolo.symbol, etiquetasEixo: !props.compacto })
      setRnPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { rnRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      rnRef.current = null
      setRnPronto(false)
      aoCalcularRNRef.current?.(null)
    }
  }, [pronto, rocketnovaLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!rnPronto || estadoVelas === "a_carregar") return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 60) return
    if (rnRef.current) aoCalcularRNRef.current?.(rnRef.current.update(snapshot))
    else if (props.soSinal) aoCalcularRNRef.current?.(calcularRocketNova(snapshot, { simbolo: simbolo.symbol }))
  }, [rnPronto, versaoVelas, historicoCompleto, estadoVelas])

  // ── Premium Scanner ── (voto de 5 e níveis fixos: cálculo leve, sem Web Worker)
  useEffect(() => {
    if (!pronto || !premiumLigado) return
    if (props.soSinal) {
      setPsPronto(true)
      return () => { setPsPronto(false); aoCalcularPSRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/premium-scanner/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      psRef.current = mod.anexarPremium(graficoRef.current, serieRef.current, { simbolo: simbolo.symbol, etiquetasEixo: !props.compacto })
      setPsPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { psRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      psRef.current = null
      setPsPronto(false)
      aoCalcularPSRef.current?.(null)
    }
  }, [pronto, premiumLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!psPronto || estadoVelas === "a_carregar") return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 220) return
    if (psRef.current) aoCalcularPSRef.current?.(psRef.current.update(snapshot))
    else if (props.soSinal) aoCalcularPSRef.current?.(calcularPremium(snapshot, simbolo.symbol))
  }, [psPronto, versaoVelas, historicoCompleto, estadoVelas])

  // ── MTM Scanner ──
  useEffect(() => {
    if (!pronto || !mtmscannerLigado) return
    if (props.soSinal) {
      setMsPronto(true)
      return () => { setMsPronto(false); setMsR(null); aoCalcularMSRef.current?.(null) }
    }
    let vivo = true
    import("@/lib/estudos/mtmscanner/lightweight").then((mod) => {
      if (!vivo || !graficoRef.current || !serieRef.current) return
      msRef.current = mod.anexarMTMScanner(graficoRef.current, serieRef.current, {
        etiquetasEixo: !props.compacto,
        aoCalcular: (r) => { setMsR(r); aoCalcularMSRef.current?.(r) },
      })
      setMsPronto(true)
    }).catch(() => { /* sem estudo — o gráfico continua */ })
    return () => {
      vivo = false
      try { msRef.current?.remove() } catch { /* o gráfico já foi removido */ }
      msRef.current = null
      setMsPronto(false)
      setMsR(null)
      aoCalcularMSRef.current?.(null)
    }
  }, [pronto, mtmscannerLigado, simbolo.symbol, tf, props.soSinal]) // eslint-disable-line react-hooks/exhaustive-deps

  const inputsMS = props.mtmscanner?.inputs
  const chaveInputsMS = inputsMS ? JSON.stringify(inputsMS) : ""
  useEffect(() => {
    if (!msPronto || !inputsMS || estadoVelas === "a_carregar" || !historicoCompleto) return
    const snapshot = velasRef.current.slice()
    if (snapshot.length < 50) return
    let vivo = true
    const tfSeg = TF_SEG_GRAFICO[tf]
    // mintick = o tick do símbolo no funded_symbols (digits); o volume é o de ticks da rota das velas.
    const inputs: Partial<InputsMTMScanner> = { ...inputsMS, simbolo: simbolo.symbol, tfSegundos: tfSeg, mintick: Math.pow(10, -simbolo.digits) }
    ;(async () => {
      const kc = chaveEstudo("ms", simbolo.symbol, tf, chaveInputsMS, snapshot)
      let c = CACHE_ESTUDOS.get(kc) as Awaited<ReturnType<typeof calcularMS>> | undefined
      if (!c) { c = await calcularMS(snapshot, inputs); if (c) guardarEstudo(kc, c) }
      if (!vivo || !c) return
      if (!msRef.current) {
        if (props.soSinal) { setMsR(c.r); aoCalcularMSRef.current?.(c.r) }
        return
      }
      msRef.current.aplicar(snapshot, c.r)
      setMsMs({ ms: Math.round(c.ms), onde: c.onde, velas: snapshot.length })
    })()
    return () => { vivo = false }
  }, [msPronto, versaoVelas, historicoCompleto, chaveInputsMS, simbolo.symbol, simbolo.digits, tf]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Indicadores clássicos (PRO) ──
  // Recalculam-se com velas novas e, com a vela viva a mexer, no máximo uma vez por segundo.
  // «Ocultar» da barra de desenho (MTM Charts): indicadores (e Pine) e posições/ordens.
  // Escala de preço como no canto do TradingView: %, log, indexada a 100, invertida, auto (MTM Charts).
  // Roda dentada do canto inferior direito (16/12, Ricardo): o menu da escala do TradingView —
  // auto, fixar (escala parada), só o preço conta para a escala, inverter, modos e escala à esquerda.
  type Escala = { modo: 0 | 1 | 2 | 3; inv: boolean; fixa?: boolean; soPreco?: boolean; esquerda?: boolean }
  const [escala, setEscala] = useState<Escala>({ modo: 0, inv: false })
  useEffect(() => {
    if (!props.desenhos) return
    try { const e = JSON.parse(localStorage.getItem("mtmcharts_escala") || "null"); if (e && typeof e.modo === "number") setEscala({ modo: e.modo, inv: !!e.inv, fixa: !!e.fixa, soPreco: !!e.soPreco, esquerda: !!e.esquerda }) } catch { /* omissão */ }
  }, [props.desenhos])
  const escalaRef = useRef<Escala>(escala)
  escalaRef.current = escala
  const mudarEscala = (e: Escala) => { escalaRef.current = e; setEscala(e); try { localStorage.setItem("mtmcharts_escala", JSON.stringify(e)) } catch { /* ok */ } }
  const [versaoSeries, setVersaoSeries] = useState(0)
  const ultimaEscalaRef = useRef<{ e: Escala; g: unknown } | null>(null)
  useEffect(() => {
    if (!pronto || !props.desenhos) return
    const g = graficoRef.current
    if (!g) return
    const lado = escala.esquerda ? "left" : "right"
    try {
      // À esquerda a barra de desenho fica por cima: a escala ganha largura mínima para os números
      // ficarem à direita da barra (o texto da escala esquerda encosta ao gráfico).
      const escalaNova = ultimaEscalaRef.current?.e !== escala || ultimaEscalaRef.current?.g !== g
      if (escalaNova) g.applyOptions({ leftPriceScale: { visible: Boolean(escala.esquerda), minimumWidth: escala.esquerda ? 108 : 0 }, rightPriceScale: { visible: !escala.esquerda } })
      // A escala automática só se repõe quando a escolha da escala muda — não a cada volta das séries
      // (a cada 4 s), senão o eixo que a pessoa arrastou/esticou voltava ao automático a meio (16/12).
      if (escalaNova) {
        ultimaEscalaRef.current = { e: escala, g }
        g.priceScale(lado).applyOptions({ mode: escala.modo, invertScale: escala.inv, autoScale: !escala.fixa })
      }
    } catch { /* ok */ }
    // Todas as séries do painel principal mudam de lado juntas (senão ficavam em escalas diferentes);
    // «apenas escala de preço»: as outras séries deixam de puxar a escala.
    try {
      const paineis = (g as unknown as { panes?: () => Array<{ getSeries: () => Array<{ applyOptions: (o: Record<string, unknown>) => void; options: () => { priceScaleId?: string } }> }> }).panes?.() ?? []
      const principal = paineis[0]
      for (const sr of principal?.getSeries() ?? []) {
        const id = sr.options().priceScaleId
        if (id === "right" || id === "left" || id === undefined) sr.applyOptions({ priceScaleId: lado })
        if (sr !== (serieRef.current as unknown)) sr.applyOptions({ autoscaleInfoProvider: escala.soPreco ? () => null : undefined })
      }
    } catch { /* ok */ }
  }, [escala, pronto, props.desenhos, versaoSeries])
  useEffect(() => {
    if (!props.desenhos) return
    const id = setInterval(() => setVersaoSeries((v) => v + 1), 4000)
    return () => clearInterval(id)
  }, [props.desenhos])
  const [ocultar, setOcultarEstado] = useState({ indicadores: false, posicoes: false })
  const esconderPos = ocultar.posicoes || defs?.posicoesOrdens === false
  const setOcultar = useCallback((o: { indicadores: boolean; posicoes: boolean }) => {
    setOcultarEstado((a) => (a.indicadores === o.indicadores && a.posicoes === o.posicoes ? a : o))
  }, [])
  useEffect(() => {
    const vis = !ocultar.indicadores
    const aplicar = (x: any) => { if (Array.isArray(x)) x.forEach(aplicar); else if (x && typeof x.applyOptions === "function") { try { x.applyOptions({ visible: vis }) } catch { /* removida */ } } }
    if (!ocultar.indicadores && !ocultadosRef.current) return
    ocultadosRef.current = ocultar.indicadores
    indicadoresRef.current?.series.forEach(aplicar)
    pineRef.current?.estado.series.forEach(aplicar)
    casaRef.current.forEach((x) => x.estado.series.forEach(aplicar))
  })
  const ocultadosRef = useRef(false)
  useEffect(() => {
    for (const [, e] of etiquetasEixoRef.current) { try { e.pl.applyOptions({ lineVisible: !esconderPos, axisLabelVisible: !esconderPos }) } catch { /* ok */ } }
  }, [esconderPos])
  // ── Orderflow e previsões (19/12): ligados em Definições › Orderflow e previsões; dados da VPS MTM ──
  const extrasOF = useOrderflowGrafico({
    chart: pronto ? graficoRef.current : null, serie: pronto ? serieRef.current : null,
    simbolo: simbolo.symbol, velas: velasRef.current, versao: versaoVelas,
    delta: Boolean(defs?.ofDelta), cvd: Boolean(defs?.ofCvd), perfil: Boolean(defs?.ofPerfil), footprint: Boolean(defs?.ofFootprint),
    perfilModo: defs?.ofPerfilModo ?? "visivel", cone: Boolean(defs?.prevCone), regressao: Boolean(defs?.prevRegressao), horizonte: defs?.prevHorizonte ?? 30,
  })
  const extrasOFRef = useRef(extrasOF)
  extrasOFRef.current = extrasOF
  const indicadoresRef = useRef<SeriesIndicadores | null>(null)
  const chavesIndicadores = [...(props.indicadores ?? []), ...(defs?.ofDelta ? ["ofdelta"] : []), ...(defs?.ofCvd ? ["ofcvd"] : [])].join(",")
  const ultimoIndicadoresRef = useRef(0)
  const desenharIndicadores = useCallback(() => {
    const chart = graficoRef.current
    if (!chart) return
    if (!indicadoresRef.current) indicadoresRef.current = { chart: null, assinatura: "", series: new Map() }
    const estado = indicadoresRef.current
    if (!chavesIndicadores && !estado.assinatura) return
    ultimoIndicadoresRef.current = Date.now()
    carregarLW().then((LW) => {
      if (graficoRef.current !== chart) return
      aplicarIndicadores(LW, chart, velasRef.current, (chavesIndicadores ? chavesIndicadores.split(",") : []) as ChaveIndicador[], estado, simbolo.digits, extrasOFRef.current)
    }).catch(() => { /* sem indicadores — o gráfico continua */ })
  }, [chavesIndicadores, simbolo.digits, extrasOF])
  useEffect(() => {
    if (!pronto || estadoVelas === "a_carregar") return
    desenharIndicadores()
  }, [pronto, desenharIndicadores, versaoVelas, historicoCompleto, estadoVelas, simbolo.symbol, tf])
  useEffect(() => {
    if (!pronto || !chavesIndicadores || estadoVelas === "a_carregar") return
    if (Date.now() - ultimoIndicadoresRef.current < 1000) return
    desenharIndicadores()
  }, [preco]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Script Pine (motor MTM, lib/pine) ──
  // Com o código: corre num worker, no browser. Só com o id (script da casa, fonte fechada): corre no
  // servidor e vem só o resultado. Volta a correr com cada vela nova (não com cada tick).
  const pine = props.pine ?? null
  const pineChave = pine ? `${pine.chave}|${pine.codigo?.length ?? 0}|${JSON.stringify(pine.inputs ?? {})}` : ""
  const pineRef = useRef<{ estado: EstadoPine; worker: Worker | null; pedido: number; ultimo: ResultadoPine | null }>({ estado: novoEstadoPine(), worker: null, pedido: 0, ultimo: null })
  const onPineRef = useRef(props.onPine)
  onPineRef.current = props.onPine
  useEffect(() => () => { pineRef.current.worker?.terminate(); pineRef.current.worker = null }, [])
  useEffect(() => {
    const st = pineRef.current
    if (!pine) { limparPine(st.estado); st.ultimo = null; return }
    if (!pronto || estadoVelas === "a_carregar" || !velasRef.current.length) return
    const id = ++st.pedido
    const velas = velasRef.current.map((v) => ({ t: v.t, o: v.o, h: v.h, l: v.l, c: v.c, v: Number(v.v) || 0 }))
    const tfSeg = TF_SEG_GRAFICO[tf]
    const opts = { velas, ticker: simbolo.symbol, mintick: Math.pow(10, -simbolo.digits), tfSeg, inputs: pine.inputs, ultimaAberta: true }
    onPineRef.current?.({ estado: "a_correr", chave: pine.chave })
    const desenhar = (r: ResultadoPine, vs = velas) => {
      if (id !== st.pedido) return
      st.ultimo = r
      const chart = graficoRef.current, serie = serieRef.current
      if (!chart || !serie) return
      carregarLW().then((LW) => {
        if (id !== st.pedido || graficoRef.current !== chart) return
        aplicarPine(LW, chart, serie, vs, r, st.estado, simbolo.digits, tfSeg, velas.length - vs.length)
      }).catch(() => { /* sem biblioteca — fica sem o script */ })
      const n = (x: unknown[]) => x.length
      const partes = [`${n(r.plots)} plots`, r.etiquetas.length ? `${n(r.etiquetas)} etiquetas` : "", r.linhas.length ? `${n(r.linhas)} linhas` : "", r.caixas.length ? `${n(r.caixas)} caixas` : "", r.alertas.length ? `${n(r.alertas)} alertas no histórico` : "", r.ordens.length ? `${n(r.ordens)} ordens` : ""].filter(Boolean)
      onPineRef.current?.({ estado: "ok", chave: pine.chave, ms: Math.round(r.ms), velas: vs.length, resumo: partes.join(" · "), inputs: r.inputs, titulo: r.declaracao.titulo, logs: r.logs.slice(-200), avisos: r.erros })
    }
    const falhou = (erro: string, linha?: number) => { if (id === st.pedido) { limparPine(st.estado); onPineRef.current?.({ estado: "erro", chave: pine.chave, erro, linha }) } }
    if (pine.codigo != null) {
      if (!st.worker) st.worker = new Worker(new URL("../../lib/pine/pine.worker.ts", import.meta.url), { type: "module" })
      st.worker.onmessage = (e: MessageEvent<RespostaPine>) => {
        if (e.data.id !== id) return
        if ("falha" in e.data) falhou(e.data.falha.erro, e.data.falha.linha)
        else desenhar(e.data.r)
      }
      st.worker.postMessage({ id, codigo: pine.codigo, opts } satisfies PedidoPine)
    } else if (pine.scriptId) {
      const ultimas = velas.slice(-3000)
      fetch(`/api/mtmcharts/pine/${pine.scriptId}/correr`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...opts, velas: ultimas }) })
        .then((r) => r.json())
        .then((j: { r?: ResultadoPine; falha?: { erro: string; linha?: number }; error?: string }) => {
          if (j.r) {
            // o servidor correu só as últimas 3000 velas: os índices são dessas
            desenhar(j.r, ultimas)
          } else falhou(j.falha?.erro ?? j.error ?? "O script falhou.", j.falha?.linha)
        })
        .catch(() => falhou("Sem ligação ao servidor."))
    }
  }, [pineChave, pronto, estadoVelas, versaoVelas, historicoCompleto, simbolo.symbol, tf]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Estratégias MTM com o Pine original (16/12): uma corrida no servidor por estratégia, cada uma
  // com o seu estado de desenho; corre de novo com cada vela fechada nova (não com cada tick). ──
  const chavesCasa = (props.pinesCasa ?? []).join(",")
  // As entradas de cada estratégia (roda dentada da legenda): mudar volta a correr o Pine.
  const [versaoPrefs, setVersaoPrefs] = useState(0)
  useEffect(() => {
    const f = () => setVersaoPrefs((v) => v + 1)
    window.addEventListener(EVENTO_PREFS_ESTUDOS, f)
    return () => window.removeEventListener(EVENTO_PREFS_ESTUDOS, f)
  }, [])
  const casaRef = useRef<Map<string, { estado: EstadoPine; pedido: number }>>(new Map())
  const ultimaVelaCasa = useRef("")
  useEffect(() => () => { casaRef.current.forEach((x) => limparPine(x.estado)); casaRef.current.clear() }, [])
  useEffect(() => {
    const mapa = casaRef.current
    const lista = chavesCasa ? chavesCasa.split(",") : []
    for (const [k, x] of mapa) if (!lista.includes(k)) { limparPine(x.estado); mapa.delete(k) }
    if (!lista.length || !pronto || estadoVelas === "a_carregar" || !velasRef.current.length) return
    const todas = velasRef.current
    // a última vela ainda aberta não conta: só volta a correr quando fecha uma vela
    const inputsCasa = lerInputsCasa()
    const assinatura = `${chavesCasa}|${simbolo.symbol}|${tf}|${todas.length > 1 ? todas[todas.length - 2].t : 0}|${historicoCompleto}|${JSON.stringify(lista.map((c) => inputsCasa[c] ?? null))}`
    if (assinatura === ultimaVelaCasa.current) return
    ultimaVelaCasa.current = assinatura
    const tfSeg = TF_SEG_GRAFICO[tf]
    for (const chave of lista) {
      if (!mapa.has(chave)) mapa.set(chave, { estado: novoEstadoPine(), pedido: 0 })
      const st = mapa.get(chave)!
      const id = ++st.pedido
      const n = VELAS_PINE_CASA[chave] ?? VELAS_PINE_CASA_OMISSAO
      const vs = todas.slice(-n).map((v) => ({ t: v.t, o: v.o, h: v.h, l: v.l, c: v.c, v: Number(v.v) || 0 }))
      fetch(`/api/mtmcharts/casa/${encodeURIComponent(chave)}/correr`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ velas: vs, ticker: simbolo.symbol, mintick: Math.pow(10, -simbolo.digits), tfSeg, ...(inputsCasa[chave] ? { inputs: inputsCasa[chave] } : {}) }),
      })
        .then((r) => r.json())
        .then((j: { r?: ResultadoPine }) => {
          if (!j.r || id !== st.pedido || !mapa.has(chave)) return
          guardarDefsCasa(chave, j.r.inputs ?? [])
          const chart = graficoRef.current, serie = serieRef.current
          if (!chart || !serie) return
          return carregarLW().then((LW) => {
            if (id !== st.pedido || graficoRef.current !== chart || !mapa.has(chave)) return
            aplicarPine(LW, chart, serie, vs, j.r!, st.estado, simbolo.digits, tfSeg, todas.length - vs.length)
          })
        })
        .catch(() => { /* sem ligação: fica o desenho anterior */ })
    }
  }, [chavesCasa, pronto, estadoVelas, versaoVelas, historicoCompleto, simbolo.symbol, tf, versaoPrefs]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Legenda O/H/L/C (PRO) ──
  const [ohlc, setOhlc] = useState<Ohlc | null>(null)
  useEffect(() => {
    const chart = graficoRef.current
    if (!pronto || !chart || !props.legenda) { setOhlc(null); return }
    const daVela = (t: number | null) => {
      const arr = velasRef.current
      if (!arr.length) return null
      let i = arr.length - 1
      if (t != null) { i = arr.findIndex((v) => v.t === t); if (i < 0) return null }
      const v = arr[i]
      return { o: v.o, h: v.h, l: v.l, c: v.c, anterior: i > 0 ? arr[i - 1].c : null }
    }
    const mover = (param: any) => setOhlc(daVela(param?.time != null ? Number(param.time) : null))
    try { chart.subscribeCrosshairMove(mover) } catch { /* ok */ }
    setOhlc(daVela(null))
    return () => { try { chart.unsubscribeCrosshairMove(mover) } catch { /* gráfico removido */ } }
  }, [pronto, props.legenda, versaoVelas, estadoVelas, simbolo.symbol, tf])

  // As zonas da ferramenta (primitiva no canvas).
  useEffect(() => {
    const z = zonasRef.current
    if (!z || !pronto) return
    const zonas: Array<{ de: number; ate: number; cor: string }> = []
    if (k.mostrar && k.entrada != null) {
      if (k.sl != null) zonas.push({ de: k.entrada, ate: k.sl, cor: "rgba(242,54,69,0.18)" })
      if (k.tp != null) zonas.push({ de: k.entrada, ate: k.tp, cor: "rgba(8,153,129,0.18)" })
    }
    z.definir(zonas)
  }, [pronto, k.mostrar, k.entrada, k.sl, k.tp])

  // As linhas são price lines do gráfico (linha + caixa com o preço no eixo, como o TradingView as
  // põe). Só se tocam as que mudaram: a cada tick muda o lucro das etiquetas, não o preço das linhas.
  useEffect(() => {
    const serie = serieRef.current
    if (!serie || !pronto) return
    const mapa = etiquetasEixoRef.current
    const vistas = new Set<string>()
    for (const l of linhas) {
      vistas.add(l.chave)
      const opcoes = { price: l.preco, color: l.cor, lineWidth: 1 as const, lineStyle: l.tracejada ? 2 : 0, lineVisible: !esconderPos, axisLabelVisible: !esconderPos, title: "" }
      const assinatura = `${l.preco}|${l.cor}|${l.tracejada ? 1 : 0}|${esconderPos ? 1 : 0}`
      const existente = mapa.get(l.chave)
      try {
        if (existente) {
          if (existente.assinatura !== assinatura) { existente.pl.applyOptions(opcoes); existente.assinatura = assinatura }
        } else mapa.set(l.chave, { pl: serie.createPriceLine(opcoes), assinatura })
      } catch { /* série a ser recriada */ }
    }
    for (const [chave, e] of mapa) {
      if (vistas.has(chave)) continue
      try { serie.removePriceLine(e.pl) } catch { /* ok */ }
      mapa.delete(chave)
    }
  }, [linhas, pronto, esconderPos])

  /**
   * COORDENADAS DAS LINHAS — recalculadas só quando algo as pode ter mexido (05/10).
   *
   * Antes: um `requestAnimationFrame` permanente (60 medições/s, cada uma a converter todas as
   * linhas e a serializar o resultado) mais um `setInterval` de 300 ms de rede de segurança — a
   * correr com o gráfico parado, em todos os gráficos abertos (o multi-gráfico tem até 4).
   * Agora mede-se por EVENTO, e várias pedidas no mesmo frame juntam-se numa só:
   *  · as linhas mudaram (preço novo nas etiquetas, arrasto, ordem nova) — efeito em `linhas`;
   *  · vela nova / vela viva — `versaoVelas` e o preço;
   *  · scroll/zoom no tempo — `subscribeVisibleLogicalRangeChange`;
   *  · resize — `subscribeSizeChange` (e o autoSize do gráfico);
   *  · arrasto/zoom do eixo de preços — não há evento no Lightweight: apanha-se pelo movimento do
   *    ponteiro (`subscribeCrosshairMove`) e pela roda/fim do toque no contentor.
   * A rede de segurança de quem tem rAF estrangulado (WebViews, separador em fundo) fica: o mesmo
   * pedido também agenda um `setTimeout` de 50 ms, e o primeiro a chegar cancela o outro.
   */
  const coordAgendadas = useRef<{ raf: number; to: ReturnType<typeof setTimeout> | null; antes: string }>({ raf: 0, to: null, antes: "" })
  const medirCoordenadas = useCallback(() => {
    const a = coordAgendadas.current
    if (a.raf) { cancelAnimationFrame(a.raf); a.raf = 0 }
    if (a.to) { clearTimeout(a.to); a.to = null }
    const serie = serieRef.current
    if (!serie) return
    const novo: Record<string, number> = {}
    for (const l of linhasRef.current) {
      const y = serie.priceToCoordinate(l.preco)
      if (y != null) novo[l.chave] = Math.round(y * 2) / 2
    }
    try { larguraEscalaRef.current = graficoRef.current?.priceScale("right").width() ?? 56 } catch { /* ok */ }
    const s = JSON.stringify(novo)
    if (s !== a.antes) { a.antes = s; setYs(novo) }
  }, [])
  const agendarCoordenadas = useCallback(() => {
    const a = coordAgendadas.current
    if (a.raf || a.to) return
    a.raf = requestAnimationFrame(medirCoordenadas)
    a.to = setTimeout(medirCoordenadas, 50)
  }, [medirCoordenadas])
  useEffect(() => () => {
    const a = coordAgendadas.current
    if (a.raf) cancelAnimationFrame(a.raf)
    if (a.to) clearTimeout(a.to)
  }, [])
  // As linhas, a vela viva e as velas fechadas mudaram.
  useEffect(() => { agendarCoordenadas() }, [linhas, preco, versaoVelas, estadoVelas, pronto, agendarCoordenadas])
  // O gráfico mexeu-se sozinho ou pela mão do trader.
  useEffect(() => {
    const chart = graficoRef.current
    const caixa = caixaRef.current
    if (!pronto || !chart) return
    const escala = chart.timeScale()
    try { escala.subscribeVisibleLogicalRangeChange(agendarCoordenadas) } catch { /* ok */ }
    try { escala.subscribeSizeChange(agendarCoordenadas) } catch { /* ok */ }
    try { chart.subscribeCrosshairMove(agendarCoordenadas) } catch { /* ok */ }
    caixa?.addEventListener("wheel", agendarCoordenadas, { passive: true })
    caixa?.addEventListener("pointerup", agendarCoordenadas)
    window.addEventListener("resize", agendarCoordenadas)
    agendarCoordenadas()
    return () => {
      try { escala.unsubscribeVisibleLogicalRangeChange(agendarCoordenadas) } catch { /* gráfico removido */ }
      try { escala.unsubscribeSizeChange(agendarCoordenadas) } catch { /* ok */ }
      try { chart.unsubscribeCrosshairMove(agendarCoordenadas) } catch { /* ok */ }
      caixa?.removeEventListener("wheel", agendarCoordenadas)
      caixa?.removeEventListener("pointerup", agendarCoordenadas)
      window.removeEventListener("resize", agendarCoordenadas)
    }
  }, [pronto, agendarCoordenadas])

  // Roda do rato no eixo dos preços = zoom vertical (como no TV). Fora do eixo fica o zoom no tempo.
  useEffect(() => {
    const chart = graficoRef.current
    const caixa = caixaRef.current
    if (!pronto || !chart || !caixa) return
    const naRoda = (e: WheelEvent) => {
      const esquerda = escalaRef.current.esquerda
      const lado = esquerda ? "left" : "right"
      let ps
      try { ps = chart.priceScale(lado) } catch { return }
      const r = caixa.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      const larg = ps.width()
      const noEixo = esquerda ? x >= 0 && x <= larg : x >= r.width - larg && x <= r.width
      let altPainel = r.height
      try { altPainel = chart.panes()[0]?.getHeight() ?? r.height } catch { /* ok */ }
      if (!noEixo || y < 0 || y > altPainel || !larg) return
      const vis = ps.getVisibleRange()
      if (!vis || !(vis.to > vis.from)) return
      e.preventDefault()
      e.stopPropagation()
      const passo = Math.max(-1, Math.min(1, e.deltaY / 100))
      const fator = Math.pow(1.12, passo)
      const meio = (vis.from + vis.to) / 2
      const meia = ((vis.to - vis.from) / 2) * fator
      try {
        ps.applyOptions({ autoScale: false })
        ps.setVisibleRange({ from: meio - meia, to: meio + meia })
      } catch { /* ok */ }
      agendarCoordenadas()
    }
    caixa.addEventListener("wheel", naRoda, { capture: true, passive: false })
    return () => caixa.removeEventListener("wheel", naRoda, { capture: true })
  }, [pronto, agendarCoordenadas])

  // ── interacção ──
  const precoNoY = (y: number): number | null => {
    const p = serieRef.current?.coordinateToPrice(y)
    return p == null || !Number.isFinite(p) ? null : arred(p)
  }
  const linhaPerto = (y: number, raio: number) => {
    let melhor: Linha | null = null
    let dist = raio
    for (const l of linhasRef.current) {
      if (l.dono.tipo === "sinal") continue
      const ly = ys[l.chave]
      if (ly == null) continue
      const d = Math.abs(ly - y)
      if (d <= dist) { dist = d; melhor = l }
    }
    return melhor
  }
  const bloquearPan = (sim: boolean) => {
    try { graficoRef.current?.applyOptions({ handleScroll: !sim, handleScale: !sim }) } catch { /* ok */ }
    // Escala parada durante o arrasto (ver autoscaleInfoProvider); volta a automática ao largar.
    try { graficoRef.current?.priceScale(escalaRef.current.esquerda ? "left" : "right").applyOptions({ autoScale: !sim && !escalaRef.current.fixa }) } catch { /* ok */ }
  }

  const colocarFerramenta = (direcao: Direcao, entrada: number) => {
    // SL a uma distância que se vê no ecrã (10% da escala visível ou 5× o spread), TP a 2R.
    const serie = serieRef.current
    const alto = serie?.coordinateToPrice(0)
    const baixo = serie?.coordinateToPrice((caixaRef.current?.clientHeight ?? 300) - 30)
    const faixa = alto != null && baixo != null ? Math.abs(alto - baixo) : entrada * 0.005
    const d = Math.max(faixa * 0.1, spreadEmPreco(simbolo) * 5, simbolo.pip_size * 5)
    k.colocar(direcao, entrada, d)
    setModo(null)
  }

  // O «×» das etiquetas: fechar / remover SL-TP / cancelar (com confirmação se o num clique estiver desligado).
  const accaoFecho = (l: Linha) => {
    const dono = l.dono
    const nada = () => {}
    if (dono.tipo === "pos") {
      const p = posicoes.find((q) => q.id === dono.id)
      if (!p) return
      if (dono.campo === "entrada") return void accao(`Fechar ${simbolo.symbol} ${p.volume}`, () => props.onFecharPosicao(p.id)).catch(nada)
      void accao(`Remover ${dono.campo.toUpperCase()} de ${simbolo.symbol}`, () => props.onModificarPosicao(p.id, dono.campo === "sl" ? null : p.sl, dono.campo === "tp" ? null : p.tp)).catch(nada)
    } else if (dono.tipo === "ord") {
      const o = ordens.find((q) => q.id === dono.id)
      if (!o) return
      if (dono.campo === "preco") return void accao(`Cancelar ${o.direcao} ${o.tipo} ${simbolo.symbol} @ ${px(o.preco, simbolo.digits)}`, () => props.onCancelarPendente(o.id)).catch(nada)
      void accao(`Remover ${dono.campo.toUpperCase()} da ordem`, () => props.onModificarPendente(o.id, o.preco, dono.campo === "sl" ? null : o.sl, dono.campo === "tp" ? null : o.tp)).catch(nada)
    }
  }

  const aoPressionar = (e: React.PointerEvent<HTMLDivElement>) => {
    // Os botões das etiquetas («×», menu) tratam-se sozinhos — não começam arrasto.
    if ((e.target as HTMLElement).closest("[data-linha-botao]")) return
    // A barra e a camada dos desenhos tratam os seus cliques (desenhos-grafico.tsx).
    if ((e.target as HTMLElement).closest("[data-desenhos]")) return
    setMenu(null)
    const r = e.currentTarget.getBoundingClientRect()
    const y = e.clientY - r.top
    toqueRef.current = { x: e.clientX - r.left, y }
    const l = linhaPerto(y, e.pointerType === "touch" ? 18 : 10)
    if (!l) return
    e.stopPropagation()
    bloquearPan(true)
    const dono = l.dono
    if (dono.tipo === "pos") focarPosicao(dono.id)
    const timer = setTimeout(() => {
      // Pressão longa sem arrastar = menu (fechar/cancelar), como o botão direito no desktop.
      if (dragRef.current && !dragRef.current.moveu && dono.tipo !== "tool") {
        setMenu({ x: toqueRef.current?.x ?? 40, y, dono })
        dragRef.current = null
        bloquearPan(false)
      }
    }, 550)
    dragRef.current = { chave: l.chave, dono, y0: y, moveu: false, timer }
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ok */ }
  }

  const aoMover = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    const y = e.clientY - r.top
    if (Math.abs(y - d.y0) > 4) d.moveu = true
    if (!d.moveu) return
    const l = linhasRef.current.find((x) => x.chave === d.chave)
    if (!l?.arrastavel) return
    const p = precoNoY(y)
    if (p == null) return
    if (d.dono.tipo === "tool") {
      // Arrastar o rascunho escreve no ticket, ao vivo (e a entrada troca Mercado/Limit/Stop).
      k.definirNivel(d.dono.campo, p)
    } else {
      setRascunho((x) => ({ ...x, [d.chave]: p }))
    }
  }

  const aoLargar = async (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-linha-botao]") && !dragRef.current) return
    const d = dragRef.current
    const r = e.currentTarget.getBoundingClientRect()
    const y = e.clientY - r.top
    const x = e.clientX - r.left
    if (!d) {
      // Toque simples no gráfico com a ferramenta escolhida → coloca a entrada aí.
      const t = toqueRef.current
      if (modo && t && Math.hypot(t.x - x, t.y - y) < 8) {
        const p = precoNoY(y)
        if (p != null) colocarFerramenta(modo, p)
      }
      return
    }
    if (d.timer) clearTimeout(d.timer)
    dragRef.current = null
    bloquearPan(false)
    const dono = d.dono
    if (!d.moveu || dono.tipo === "tool") return
    const novo = rascunho[d.chave]
    if (novo == null) return
    const limpar = () => setRascunho((x) => { const c = { ...x }; delete c[d.chave]; return c })
    try {
      // A linha fica onde se largou enquanto a confirmação está aberta; cancelar ou falhar repõe-na.
      if (dono.tipo === "pos") {
        const p = posicoes.find((q) => q.id === dono.id)
        if (!p) return limpar()
        // Puxar a linha da posição: o lado decide se é o TP ou o SL que se põe/move.
        const campo = dono.campo === "entrada" ? campoDoPuxao(p.direcao, p.preco_entrada, novo) : dono.campo
        await accao(`${p[campo] == null ? "Pôr" : "Mover"} ${campo.toUpperCase()} de ${simbolo.symbol} em ${px(novo, simbolo.digits)}`,
          () => props.onModificarPosicao(p.id, campo === "sl" ? novo : p.sl, campo === "tp" ? novo : p.tp))
      } else if (dono.tipo === "ord") {
        const o = ordens.find((q) => q.id === dono.id)
        if (!o) return limpar()
        await accao(`Mover ${dono.campo === "preco" ? `${o.direcao} ${o.tipo}` : `${dono.campo.toUpperCase()} da ordem`} para ${px(novo, simbolo.digits)}`,
          () => props.onModificarPendente(o.id, dono.campo === "preco" ? novo : o.preco, dono.campo === "sl" ? novo : o.sl, dono.campo === "tp" ? novo : o.tp))
      }
    } catch (e) {
      /* cancelado, ou o erro já aparece no aviso */ void (e instanceof AccaoCancelada)
    } finally {
      // O valor verdadeiro volta no refresh; se falhou, a linha regressa ao sítio — honesto.
      limpar()
    }
  }

  // O browser/webview tirou-nos o ponteiro (gesto do sistema, alerta, troca de app): larga sem gravar.
  const aoCancelar = () => {
    const d = dragRef.current
    if (!d) return
    if (d.timer) clearTimeout(d.timer)
    dragRef.current = null
    bloquearPan(false)
    if (d.dono.tipo !== "tool") setRascunho((x) => { const c = { ...x }; delete c[d.chave]; return c })
  }

  const aoMenuContexto = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const y = e.clientY - r.top
    const x = e.clientX - r.left
    setMenuG(null)
    const l = linhaPerto(y, 10)
    if (l && l.dono.tipo !== "tool") {
      e.preventDefault()
      setMenu({ x, y, dono: l.dono })
      return
    }
    // Botão direito à TradingView (16/12, pedido do Ricardo) — só no MTM Charts. Um desenho debaixo
    // do cursor já tratou o evento (menu do desenho).
    if (!props.desenhos || e.nativeEvent.defaultPrevented) return
    const p = precoNoY(y)
    if (p == null) return
    e.preventDefault()
    setMenu(null)
    setMenuG({ x, y, preco: p, escala: x >= r.width - (larguraEscalaRef.current || 56) })
  }
  const menuGRef = useRef(menuG)
  menuGRef.current = menuG
  const precoReferencia = (): number | null => {
    if (preco && preco.bid > 0) return (preco.bid + preco.ask) / 2
    return ultimaVelaRef.current?.close ?? null
  }
  // SELL/BUY a mercado como no TradingView: com a negociação num clique ligada a ordem sai logo
  // (com o volume, SL e TP do ticket); desligada, abre o resumo para confirmar. A preço dado
  // (menu do botão direito, «+» do eixo) põe a ferramenta Long/Short arrastável, como antes.
  const [envioMercado, setEnvioMercado] = useState<Direcao | null>(null)
  useEffect(() => {
    if (!envioMercado || k.r.lado !== envioMercado) return
    setEnvioMercado(null)
    if (k.temErros || k.entrada == null || k.aEnviar) k.set({ escolhido: true })
    else void k.enviar()
  }, [envioMercado, k.r.lado]) // eslint-disable-line react-hooks/exhaustive-deps
  const pedirOrdem = (direcao: Direcao, entrada: number | null) => {
    if (podeNegociar && entrada == null) {
      if (umClique.ligado) { k.set({ lado: direcao, visivel: true }); setEnvioMercado(direcao) }
      else k.set({ lado: direcao, escolhido: true, visivel: true })
      return
    }
    if (podeNegociar) {
      const ref = entrada ?? (preco ? (direcao === "buy" ? preco.ask : preco.bid) : precoReferencia())
      if (ref != null) colocarFerramenta(direcao, ref)
      return
    }
    emitir<PedidoOrdem>(EVENTO_ORDEM_EM, { simbolo: simbolo.symbol, direcao, entrada })
  }
  const mudarDef = (p: Partial<DefinicoesGrafico>) => { gravarDefinicoes({ ...lerDefinicoes(), ...p }) }
  const reporVista = () => {
    try {
      graficoRef.current?.priceScale(escalaRef.current.esquerda ? "left" : "right").applyOptions({ autoScale: true })
      graficoRef.current?.timeScale().resetTimeScale()
      graficoRef.current?.timeScale().scrollToRealTime()
    } catch { /* ok */ }
  }

  // ── ATALHOS DO TRADINGVIEW no gráfico ativo (mapa em lib/mtmcharts/atalhos.ts) ──
  const [irData, setIrData] = useState<{ texto: string; erro?: string } | null>(null)
  const irParaData = (texto: string) => {
    const t = Math.floor(new Date(texto).getTime() / 1000)
    const vs = velasRef.current
    const ts = graficoRef.current?.timeScale()
    if (!Number.isFinite(t) || !ts || !vs.length) { setIrData({ texto, erro: "Data inválida." }); return }
    if (t < vs[0].t) { setIrData({ texto, erro: "Antes do histórico carregado: anda para trás no gráfico para carregar mais velas." }); return }
    let i = vs.findIndex((v) => v.t >= t)
    if (i < 0) i = vs.length - 1
    const r = ts.getVisibleLogicalRange()
    const largura = r ? Math.max(20, r.to - r.from) : 100
    try { ts.setVisibleLogicalRange({ from: i - largura / 2, to: i + largura / 2 }) } catch { /* ok */ }
    try { graficoRef.current?.setCrosshairPosition?.(vs[i].c, vs[i].t, serieRef.current) } catch { /* ok */ }
    setIrData(null)
  }
  const tratarAtalho = useRef<(a: PedidoAtalho["acao"]) => void>(() => {})
  tratarAtalho.current = (acao) => {
    const g = graficoRef.current
    if (!g) return
    const ts = g.timeScale()
    const andar = (n: number) => { const r = ts.getVisibleLogicalRange(); if (r) ts.setVisibleLogicalRange({ from: r.from + n, to: r.to + n }) }
    const largura = () => { const r = ts.getVisibleLogicalRange(); return r ? Math.max(10, r.to - r.from) : 100 }
    const zoom = (f: number) => {
      const r = ts.getVisibleLogicalRange()
      if (!r) return
      const w = Math.max(5, Math.min(5000, (r.to - r.from) * f))
      ts.setVisibleLogicalRange({ from: r.to - w, to: r.to })
    }
    switch (acao) {
      case "repor_vista": reporVista(); return
      case "escala_inv": mudarEscala({ ...escalaRef.current, inv: !escalaRef.current.inv }); return
      case "escala_log": mudarEscala({ ...escalaRef.current, modo: escalaRef.current.modo === 1 ? 0 : 1 }); return
      case "escala_pct": mudarEscala({ ...escalaRef.current, modo: escalaRef.current.modo === 2 ? 0 : 2 }); return
      case "ir_para_data": {
        const r = ts.getVisibleRange()
        const d = new Date(((r?.to as number) ?? Date.now() / 1000) * 1000)
        const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
        setIrData({ texto: local }); return
      }
      case "barra_esq": andar(-1); return
      case "barra_dir": andar(1); return
      case "mais_esq": andar(-Math.max(5, Math.round(largura() / 4))); return
      case "mais_dir": andar(Math.max(5, Math.round(largura() / 4))); return
      case "primeira": { const w = largura(); ts.setVisibleLogicalRange({ from: -2, to: w - 2 }); return }
      case "ultima": ts.scrollToRealTime(); return
      case "zoom_mais": zoom(0.8); return
      case "zoom_menos": zoom(1.25); return
      case "replay_play": if (replayRef.current) setReplay((x) => (x && x.modo === "ativo" ? { ...x, aTocar: !x.aTocar } : x)); return
      case "replay_passo": if (replayRef.current) replayPasso(); return
    }
  }
  useEffect(() => {
    const f = (e: Event) => {
      const acao = (e as CustomEvent<PedidoAtalho>).detail?.acao
      if (!acao || !eAcaoGrafico(acao) || !eGraficoAtivo(graficoRef.current)) return
      try { tratarAtalho.current(acao) } catch { /* gráfico a mudar */ }
    }
    window.addEventListener(EVENTO_ATALHO, f)
    return () => window.removeEventListener(EVENTO_ATALHO, f)
  }, [])
  useEffect(() => {
    if (!menuG) return
    const fechar = (ev: Event) => { if (!(ev.target as HTMLElement | null)?.closest?.("[data-menu-grafico]")) setMenuG(null) }
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape") setMenuG(null) }
    window.addEventListener("pointerdown", fechar, true)
    window.addEventListener("keydown", tecla)
    return () => { window.removeEventListener("pointerdown", fechar, true); window.removeEventListener("keydown", tecla) }
  }, [menuG])

  const larguraEscala = larguraEscalaRef.current

  return (
    <div className={props.preencher ? "flex min-h-0 flex-1 flex-col" : undefined} style={{ background: TVC.fundo }}>
      <div
        ref={zonaRef}
        className={`relative touch-pan-y select-none ${props.preencher ? "min-h-0 flex-1" : props.alturaClasse ?? (props.compacto ? "h-[200px] md:h-[240px]" : "h-[400px] md:h-[500px]")} ${modo ? "cursor-crosshair" : ""}`}
        onPointerDownCapture={aoPressionar}
        onPointerMoveCapture={aoMover}
        onPointerUpCapture={aoLargar}
        onPointerCancelCapture={aoCancelar}
        onLostPointerCapture={aoCancelar}
        onContextMenu={aoMenuContexto}
      >
        <div ref={caixaRef} className="absolute inset-0" />
        {contagem && !semTempo && (
          <span className="pointer-events-none absolute z-10 rounded-sm px-1 text-[10px] tabular-nums text-white" translate="no"
            style={{ right: 0, top: contagem.y + 10, width: larguraEscalaRef.current || 56, textAlign: "center", background: "rgba(120,123,134,0.85)" }}>{contagem.txt}</span>
        )}
        {props.desenhos && pronto && !semTempo && maisY && !menuG && (
          <button type="button" data-linha-botao title={`Adicionar alerta ou ordem a ${maisY.preco.toFixed(defs?.precisao ? Number(defs.precisao) : simbolo.digits)}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              const w = caixaRef.current?.clientWidth ?? 600
              setMenuG({ x: w - (larguraEscalaRef.current || 56) - 270, y: maisY.y, preco: arred(maisY.preco), escala: false, mais: true })
            }}
            className="absolute z-[11] grid h-[20px] w-[20px] -translate-y-1/2 place-items-center rounded-sm text-[14px] font-bold leading-none text-white"
            style={{ right: (larguraEscalaRef.current || 56), top: maisY.y, background: "#131722", border: "1px solid rgba(255,255,255,0.35)" }}>+</button>
        )}
        {props.desenhos && pronto && !semTempo && (
          <button type="button" title="Definições da escala" aria-label="Definições da escala"
            onClick={() => { const w = caixaRef.current?.clientWidth ?? 600, h = caixaRef.current?.clientHeight ?? 400; setMenuG({ x: w - 270, y: h - 380, preco: 0, escala: true }) }}
            className="absolute bottom-[2px] z-10 grid h-[24px] w-[24px] place-items-center rounded"
            style={{ ...(escala.esquerda ? { left: 4 } : { right: 4 }), color: TVC.textoFraco, background: TVC.fundo }}>
            <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
        )}
        {semTempo && pronto && (
          <GraficoSemTempo tipo={semTempo} digits={simbolo.digits} passo={(TF_SEG_GRAFICO as Record<string, number>)[tf] ?? 300} tema={props.tema} versao={versaoVelas}
            velas={velasRef.current.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c }))} />
        )}
        {/* A barra de desenho lateral saiu do WebTrader (09/12, pedido do Ricardo); volta só no MTM Charts (prop `desenhos`). */}
        {props.desenhos && pronto && graficoRef.current && serieRef.current && (
          <DesenhosGrafico chart={graficoRef.current} serie={serieRef.current} symbol={simbolo.symbol} tf={tf} onOcultar={setOcultar} />
        )}
        {/* Sobreposição: só as etiquetas (as linhas e as zonas estão no canvas do gráfico). Não
            apanha toques — quem os apanha é a caixa por cima, na fase de captura. Só os botões das
            etiquetas («×») são clicáveis. */}
        <div className={`pointer-events-none absolute inset-0 z-[5] overflow-hidden ${esconderPos ? "hidden" : ""}`}>
          {linhas.map((l) => {
            const y = ys[l.chave]
            if (y == null) return null
            const ferr = l.dono.tipo === "tool"
            return (
              <div key={l.chave} className="absolute left-0" style={{ top: y, right: larguraEscala }}>
                {/* Etiqueta à TradingView: corpo | quantidade | ×. Ferramenta à esquerda, posições e ordens à direita. */}
                <div
                  className={`absolute flex -translate-y-1/2 items-stretch overflow-hidden whitespace-nowrap rounded-sm text-[10.5px] font-semibold leading-none ${ferr ? "left-[46%]" : "right-10"}`}
                  style={{ border: `1px solid ${l.cor}`, background: TVC.fundo, cursor: l.arrastavel ? "ns-resize" : "default" }}
                >
                  <span className="px-1.5 py-[3px]" style={{ color: l.cor }}>
                    {l.corpo}{ferr ? ` · ${px(l.preco, simbolo.digits)}` : ""}
                  </span>
                  {l.qtd && <span className="px-1.5 py-[3px] text-white" style={{ background: l.cor }}>{l.qtd}</span>}
                  {l.fecho && (
                    <button
                      type="button"
                      data-linha-botao
                      aria-label={l.fecho === "fechar" ? "fechar posição" : l.fecho === "cancelar" ? "cancelar ordem" : `remover ${l.dono.campo}`}
                      onClick={(e) => { e.stopPropagation(); accaoFecho(l) }}
                      className="pointer-events-auto px-1.5 py-[3px]"
                      style={{ color: l.cor, borderLeft: `1px solid ${l.cor}` }}
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {senseiLigado && props.sensei?.paineis !== false && !props.compacto && senseiR && (
          <>
            {paineisAbertos && <ChecklistSensei resultado={senseiR} />}
            <button
              type="button"
              data-linha-botao
              onClick={() => setPaineisAbertos((a) => !a)}
              title={senseiMs ? `Sensei: ${senseiMs.velas} velas calculadas em ${senseiMs.ms} ms (${senseiMs.onde === "worker" ? "Web Worker" : "thread principal"})` : "Sensei"}
              data-sensei-ms={senseiMs?.ms}
              className="absolute left-2 top-2 z-[7] flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ background: "rgba(19,23,34,0.85)", border: "1px solid rgba(244,114,182,0.5)", color: "#F472B6" }}
            >
              Sensei {paineisAbertos ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </>
        )}
        {goldkillerLigado && gkR && !props.soSinal && (
          <div
            data-goldkiller-ms={gkMs?.ms}
            title={gkMs ? `GoldKiller: ${gkMs.velas} velas calculadas em ${gkMs.ms} ms (${gkMs.onde === "worker" ? "Web Worker" : "thread principal"})` : undefined}
          >
            <LegendaGoldKiller
              resultado={gkR}
              compacto={props.compacto}
              topo={senseiLigado && props.sensei?.paineis !== false && !props.compacto && senseiR ? 30 : 6}
            />
          </div>
        )}
        {mtmscannerLigado && msR && !props.soSinal && (
          <div
            data-mtmscanner-ms={msMs?.ms}
            title={msMs ? `MTM Scanner: ${msMs.velas} velas calculadas em ${msMs.ms} ms (${msMs.onde === "worker" ? "Web Worker" : "thread principal"})` : undefined}
          >
            <LegendaMTMScanner
              resultado={msR}
              compacto={props.compacto}
              topo={(senseiLigado && props.sensei?.paineis !== false && !props.compacto && senseiR ? 30 : 6) + (goldkillerLigado && gkR ? (props.compacto ? 18 : 34) : 0)}
            />
          </div>
        )}
        {props.legenda && defs?.legenda !== false && <LegendaOhlc v={ohlc} digitos={defs?.precisao ? Number(defs.precisao) : simbolo.digits} symbol={simbolo.symbol} tf={tf} variacao={defs?.legendaVariacao !== false} />}
        {props.desenhos && props.legenda && defs?.botoesCompraVenda !== false && pronto && !semTempo && (preco?.bid || ultimaVelaRef.current) && (() => {
          const bid = preco?.bid || ultimaVelaRef.current?.close || 0
          const ask = preco?.ask || bid
          const dig = defs?.precisao ? Number(defs.precisao) : simbolo.digits
          const spread = simbolo.pip_size ? (ask - bid) / simbolo.pip_size : 0
          return (
            <div data-topo-grafico className="absolute left-12 top-[26px] z-[7] flex items-stretch overflow-hidden rounded text-[11px] font-semibold leading-tight shadow" translate="no">
              <button type="button" title="Vender a mercado" onClick={() => pedirOrdem("sell", null)} className="flex flex-col items-start px-2 py-1 text-white" style={{ background: "#F23645" }}>
                <span className="tabular-nums">{bid.toFixed(dig)}</span><span className="text-[9px] font-normal opacity-90">VENDER</span>
              </button>
              {podeNegociar ? (
                // Lotes da ordem a mercado, como no TradingView: escreve-se aqui ou com as setas (passo do símbolo).
                <label className="flex flex-col items-center justify-center px-0.5" style={{ background: TVC.painel }} title={`Lotes · spread ${spread > 0 ? spread.toFixed(1) : "—"}`}>
                  <input type="text" inputMode="decimal" aria-label="Lotes" value={loteTexto ?? String(volume)}
                    onChange={(e) => { setLoteTexto(e.target.value); const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) k.setVolume(v) }}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
                      e.preventDefault(); const passo = simbolo.volume_step || 0.01
                      const n = normalizarVolume(simbolo, volume + (e.key === "ArrowUp" ? passo : -passo)); if (n != null) { k.setVolume(n); setLoteTexto(null) }
                    }}
                    onBlur={() => { setLoteTexto(null); k.setVolume(normalizarVolume(simbolo, volume) ?? simbolo.volume_min) }}
                    className="w-11 bg-transparent text-center text-[11px] font-semibold tabular-nums outline-none" style={{ color: TVC.texto }} />
                  <span className="text-[8.5px] font-normal tabular-nums" style={{ color: TVC.textoFraco }}>{spread > 0 ? spread.toFixed(1) : "·"}</span>
                </label>
              ) : (
                <span className="grid place-items-center px-1 text-[9.5px] tabular-nums" style={{ background: TVC.painel, color: TVC.textoFraco }}>{spread > 0 ? spread.toFixed(1) : "·"}</span>
              )}
              <button type="button" title="Comprar a mercado" onClick={() => pedirOrdem("buy", null)} className="flex flex-col items-end px-2 py-1 text-white" style={{ background: "#2962FF" }}>
                <span className="tabular-nums">{ask.toFixed(dig)}</span><span className="text-[9px] font-normal opacity-90">COMPRAR</span>
              </button>
            </div>
          )
        })()}
        {podeNegociar && !modo && foco != null && posicoes.some((q) => q.id === foco) && (
          <div className="pointer-events-none absolute bottom-8 left-1/2 z-[6] -translate-x-1/2 whitespace-nowrap rounded px-3 py-1 text-[11px]" style={{ background: TVC.painel, color: TVC.texto, border: "1px solid rgba(210,166,60,0.5)" }}>
            Arrasta a linha da posição: para o lucro põe o TP, para a perda o SL
          </div>
        )}
        {modo && (
          <div className="pointer-events-none absolute left-1/2 top-2 z-[6] -translate-x-1/2 rounded px-3 py-1 text-[11px]" style={{ background: TVC.painel, color: TVC.texto, border: `1px solid ${TVC.borda}` }}>
            Toca no gráfico onde queres a entrada ({modo === "buy" ? "Compra" : "Venda"})
          </div>
        )}
        {estadoVelas === "ao_vivo" && falhaHistorico && (
          <div className="absolute inset-x-0 top-1/3 z-[6] px-4 text-center text-[12px]" style={{ color: TVC.texto }}>
            Não foi possível carregar o histórico de {simbolo.symbol} (sem ligação?).{" "}
            <button type="button" onClick={() => { setFalhaHistorico(false); setTentativaHistorico((n) => n + 1) }} className="font-semibold underline" style={{ color: TV.azul }}>Tentar outra vez</button>
          </div>
        )}
        {estadoVelas === "ao_vivo" && !falhaHistorico && !ultimaVelaRef.current && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-[12px]" style={{ color: TVC.textoFraco }}>
            Sem histórico para {simbolo.symbol} — as velas vão-se formando com os preços ao vivo desde que abriste.
          </div>
        )}
        {(estadoVelas === "a_carregar" && !erroLib) && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin" style={{ color: TV.azul }} /></div>
        )}
        {erroLib && <div className="absolute inset-0 grid place-items-center text-[12px] text-rose-300">{erroLib}</div>}
        {irData && (
          <div role="dialog" aria-modal="true" aria-label="Ir para a data" className="pointer-events-auto absolute left-1/2 top-1/4 z-[60] w-72 -translate-x-1/2 rounded-md p-3 shadow-2xl" style={{ background: TVC.painel, color: TVC.texto, border: `1px solid ${TVC.borda}` }}>
            <p className="mb-1.5 text-[11px]" style={{ color: TVC.textoFraco }}>Ir para</p>
            <form onSubmit={(e) => { e.preventDefault(); irParaData(irData.texto) }} className="flex gap-1.5">
              <input type="datetime-local" autoFocus value={irData.texto} aria-label="Data e hora"
                onChange={(e) => setIrData({ texto: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setIrData(null) } }}
                className="h-8 min-w-0 flex-1 rounded border bg-transparent px-2 text-[13px] outline-none focus:border-[#D2A63C]" style={{ borderColor: TVC.borda, colorScheme: "dark light" }} />
              <button type="submit" className="h-8 rounded bg-[#D2A63C] px-3 text-[12.5px] font-semibold text-black">Ir</button>
              <button type="button" onClick={() => setIrData(null)} className="h-8 rounded px-2 text-[12.5px]" style={{ color: TVC.textoFraco }}>✕</button>
            </form>
            {irData.erro && <p className="mt-1.5 text-[11px] text-[#F23645]">{irData.erro}</p>}
          </div>
        )}
        {replay?.modo === "escolher" && (
          <div className="absolute inset-0 z-[25] cursor-crosshair" onPointerDown={escolherInicioReplay} onContextMenu={(e) => e.preventDefault()}>
            <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded px-3 py-1 text-[11.5px]" style={{ background: TVC.painel, color: TVC.texto, border: "1px solid #2962FF" }}>
              Replay: clica na vela onde começa · Esc cancela
            </div>
          </div>
        )}
        {replay && (
          <div data-linha-botao className="absolute bottom-9 left-1/2 z-[26] flex -translate-x-1/2 items-center gap-1 rounded-md px-1.5 py-1 text-[12px] shadow-xl" translate="no"
            style={{ background: TVC.painel, color: TVC.texto, border: `1px solid ${TVC.borda}` }} onKeyDown={(e) => { if (e.key === "Escape") sairReplay() }}>
            <span className="px-1 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: "#2962FF" }}>Replay</span>
            <button type="button" title="Escolher outra vela de início" onClick={() => setReplay((x) => (x ? { ...x, modo: "escolher", aTocar: false } : x))} className="rounded px-1.5 py-0.5 hover:bg-white/10">⇤ Início</button>
            <button type="button" title={replay.aTocar ? "Pausa" : "Reproduzir"} disabled={replay.modo !== "ativo"} onClick={() => setReplay((x) => (x ? { ...x, aTocar: !x.aTocar } : x))} className="rounded px-2 py-0.5 hover:bg-white/10 disabled:opacity-40">{replay.aTocar ? "❚❚" : "▶"}</button>
            <button type="button" title="Avançar uma vela" disabled={replay.modo !== "ativo"} onClick={() => replayPasso()} className="rounded px-1.5 py-0.5 hover:bg-white/10 disabled:opacity-40">▶|</button>
            <select value={replay.ms} onChange={(e) => setReplay((x) => (x ? { ...x, ms: Number(e.target.value) } : x))} title="Velocidade" className="h-6 rounded bg-transparent text-[11.5px]" style={{ border: `1px solid ${TVC.borda}` }}>
              {[[3000, "0,3×"], [1000, "1×"], [500, "2×"], [300, "3×"], [100, "10×"]].map(([v, r]) => <option key={v} value={v} style={{ background: TVC.painel }}>{r}</option>)}
            </select>
            {replay.modo === "ativo" && <span className="px-1 tabular-nums text-[10.5px]" style={{ color: TVC.textoFraco }}>{replay.idx + 1}/{replay.total}</span>}
            <button type="button" title="Sair do replay e voltar ao tempo real" onClick={sairReplay} className="rounded px-1.5 py-0.5 hover:bg-white/10">✕</button>
          </div>
        )}
        {menuG && (() => {
          const mg = menuG
          const dig = defs?.precisao ? Number(defs.precisao) : simbolo.digits
          const txt = mg.preco.toFixed(dig)
          const ref = precoReferencia()
          const acima = ref != null && mg.preco > ref
          const item = (rotulo: React.ReactNode, fn: () => void, atalho?: string, cor?: string) => (
            <button type="button" className="flex w-full items-center justify-between gap-6 rounded px-2.5 py-1.5 text-left hover:bg-white/5" style={cor ? { color: cor } : undefined}
              onClick={() => { setMenuG(null); fn() }}>
              <span>{rotulo}</span>{atalho && <span className="text-[10.5px]" style={{ color: TVC.textoFraco }}>{atalho}</span>}
            </button>
          )
          const marca = (sim: boolean) => <span className="mr-1.5 inline-block w-3 text-center">{sim ? "✓" : ""}</span>
          const sep = <div className="my-1 h-px" style={{ background: TVC.borda }} />
          const largura = caixaRef.current?.clientWidth ?? 600
          const altura = caixaRef.current?.clientHeight ?? 400
          return (
            <div data-menu-grafico data-linha-botao className="absolute z-30 min-w-[250px] overflow-y-auto rounded-md py-1 text-[12.5px] shadow-2xl"
              style={{ left: Math.max(4, Math.min(mg.x, largura - 260)), top: Math.max(4, Math.min(mg.y, altura - (mg.escala ? 520 : 380))), maxHeight: altura - 8, background: TVC.painel, border: `1px solid ${TVC.borda}`, color: TVC.texto }}
              onContextMenu={(ev) => ev.preventDefault()}>
              {mg.mais ? (
                <>
                  {item(<>🔔 Adicionar alerta a {simbolo.symbol} em <b className="tabular-nums">{txt}</b></>, () => emitir<PedidoAlerta>(EVENTO_ALERTA_EM, { simbolo: simbolo.symbol, preco: mg.preco }), "⌥A")}
                  {sep}
                  {item(<>⌄ Vender {simbolo.symbol} @ <b className="tabular-nums">{txt}</b> {acima ? "limite" : "stop"}</>, () => pedirOrdem("sell", mg.preco), undefined, "#F7525F")}
                  {item(<>⌃ Comprar {simbolo.symbol} @ <b className="tabular-nums">{txt}</b> {acima ? "stop" : "limite"}</>, () => pedirOrdem("buy", mg.preco), undefined, "#5B9CF6")}
                  {item(<>Adicionar ordem em {simbolo.symbol} a <b className="tabular-nums">{txt}</b>…</>, () => pedirOrdem(acima ? "sell" : "buy", mg.preco), "⇧T")}
                  {sep}
                  {item(<>⟝ Desenhar linha horizontal em <b className="tabular-nums">{txt}</b></>, () => emitir<PedidoLinhaH>(EVENTO_LINHA_H, { simbolo: simbolo.symbol, preco: mg.preco }), "⌥H")}
                </>
              ) : mg.escala ? (
                <>
                  {item("↺ Reiniciar escala de preços", () => { mudarEscala({ ...escala, fixa: false }); reporVista() }, "⌥R")}
                  {sep}
                  {item(<>{marca(!escala.fixa)}Auto (ajusta os dados ao ecrã)</>, () => { mudarEscala({ ...escala, fixa: false }); try { graficoRef.current?.priceScale(escala.esquerda ? "left" : "right").applyOptions({ autoScale: true }) } catch { /* ok */ } })}
                  {item(<>{marca(Boolean(escala.fixa))}Fixar a escala (preço por barra)</>, () => mudarEscala({ ...escala, fixa: !escala.fixa }))}
                  {item(<>{marca(Boolean(escala.soPreco))}Apenas escala de preço</>, () => mudarEscala({ ...escala, soPreco: !escala.soPreco }))}
                  {item(<>{marca(escala.inv)}Inverter escala</>, () => mudarEscala({ ...escala, inv: !escala.inv }), "⌥I")}
                  {sep}
                  {([[0, "Regular"], [2, "Percentual"], [3, "Indexada em 100"], [1, "Logarítmica"]] as const).map(([m, n]) => (
                    <div key={n}>{item(<>{marca(escala.modo === m)}{n}</>, () => mudarEscala({ ...escala, modo: m }), m === 1 ? "⌥L" : undefined)}</div>
                  ))}
                  {sep}
                  {item(escala.esquerda ? "Mover a escala para a direita" : "Mover a escala para a esquerda", () => mudarEscala({ ...escala, esquerda: !escala.esquerda }))}
                  {sep}
                  <div className="px-2.5 pb-0.5 pt-1 text-[10.5px] uppercase tracking-wide" style={{ color: TVC.textoFraco }}>Legendas</div>
                  {item(<>{marca(defs?.linhaPreco !== false)}Linha do último preço</>, () => mudarDef({ linhaPreco: !(defs?.linhaPreco !== false) }))}
                  {item(<>{marca(Boolean(defs?.contagem))}Contagem para o fecho da vela</>, () => mudarDef({ contagem: !defs?.contagem }))}
                  {item(<>{marca(Boolean(defs?.fechoAnterior))}Fecho do dia anterior</>, () => mudarDef({ fechoAnterior: !defs?.fechoAnterior }))}
                  {item(<>{marca(Boolean(defs?.maxMinVisiveis))}Máximo e mínimo visíveis</>, () => mudarDef({ maxMinVisiveis: !defs?.maxMinVisiveis }))}
                  {item(<>{marca(defs?.linhasAlertas !== false)}Linhas dos alertas</>, () => mudarDef({ linhasAlertas: !(defs?.linhasAlertas !== false) }))}
                  {sep}
                  {item("Definições da escala…", () => emitir(EVENTO_ABRIR_DEFINICOES, "escalas"))}
                </>
              ) : (
                <>
                  {item("Repor a vista do gráfico", reporVista, "⌥R")}
                  {item(<>Copiar o preço <b className="tabular-nums">{txt}</b></>, () => { try { void navigator.clipboard?.writeText(txt) } catch { /* ok */ } })}
                  {sep}
                  {item(<>🔔 Adicionar alerta em {simbolo.symbol} a <b className="tabular-nums">{txt}</b>…</>, () => emitir<PedidoAlerta>(EVENTO_ALERTA_EM, { simbolo: simbolo.symbol, preco: mg.preco }), "⌥A")}
                  {item(<>Vender {simbolo.symbol} @ <b className="tabular-nums">{txt}</b> {acima ? "limite" : "stop"}</>, () => pedirOrdem("sell", mg.preco), undefined, "#F7525F")}
                  {item(<>Comprar {simbolo.symbol} @ <b className="tabular-nums">{txt}</b> {acima ? "stop" : "limite"}</>, () => pedirOrdem("buy", mg.preco), undefined, "#5B9CF6")}
                  {item(<>Adicionar ordem em {simbolo.symbol} a <b className="tabular-nums">{txt}</b>…</>, () => pedirOrdem(acima ? "sell" : "buy", mg.preco), "⇧T")}
                  {item(<>Desenhar linha horizontal em <b className="tabular-nums">{txt}</b></>, () => emitir<PedidoLinhaH>(EVENTO_LINHA_H, { simbolo: simbolo.symbol, preco: mg.preco }), "⌥H")}
                  {sep}
                  {item("Árvore de objetos…", () => emitir(EVENTO_ARVORE))}
                  {item("Remover indicadores", () => emitir(EVENTO_REMOVER_INDICADORES), undefined, "#F7525F")}
                  {sep}
                  {item("Definições…", () => emitir(EVENTO_ABRIR_DEFINICOES))}
                </>
              )}
            </div>
          )
        })()}
        {menu && (
          <div data-linha-botao className="absolute z-20 min-w-[230px] rounded-md p-1 text-[12px] shadow-xl" style={{ left: Math.max(4, Math.min(menu.x, (caixaRef.current?.clientWidth ?? 600) - 300)), top: menu.y + 8, background: TVC.painel, border: `1px solid ${TVC.borda}`, color: TVC.texto }}>
            {menu.dono.tipo === "pos" && (() => {
              const dono = menu.dono as Extract<Dono, { tipo: "pos" }>
              const p = posicoes.find((q) => q.id === dono.id)
              if (!p) return null
              const d = Math.max(spreadEmPreco(simbolo) * 5, simbolo.pip_size * 20)
              const s = p.direcao === "buy" ? 1 : -1
              return (
                <>
                  <button className="block w-full rounded px-2 py-1.5 text-left text-rose-300 hover:bg-white/5" onClick={() => { setMenu(null); accao(`Fechar ${simbolo.symbol} ${p.volume}`, () => props.onFecharPosicao(p.id)).catch(() => {}) }}>Fechar posição</button>
                  {props.onFecharParcial && [50, 25].map((pc) => {
                    // Fecho parcial à TradingView, arredondado ao passo do lote e nunca abaixo do mínimo.
                    const passo = simbolo.volume_step || 0.01, min = simbolo.volume_min || passo
                    const v = Math.max(min, Math.floor((p.volume * pc) / 100 / passo) * passo)
                    const vol = Number(v.toFixed(6))
                    if (!(vol < p.volume)) return null
                    return <button key={pc} className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" onClick={() => { setMenu(null); accao(`Fechar ${pc}% de ${simbolo.symbol} (${vol})`, () => props.onFecharParcial!(p.id, vol)).catch(() => {}) }}>Fechar {pc}% <span className="tabular-nums" style={{ color: TVC.textoFraco }}>({vol})</span></button>
                  })}
                  <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" title="Move o stop para o preço de entrada" onClick={() => { setMenu(null); accao(`Break-even em ${simbolo.symbol}: SL para ${arred(p.preco_entrada)}`, () => props.onModificarPosicao(p.id, arred(p.preco_entrada), p.tp)).catch(() => {}) }}>BE já (SL na entrada)</button>
                  {props.gestaoPosicao && (
                    <div className="mt-1 border-t px-2 pb-1 pt-1.5" style={{ borderColor: TVC.borda }} onClick={(e) => e.stopPropagation()}>
                      <p className="mb-1 text-[10.5px] uppercase tracking-wide" style={{ color: TVC.textoFraco }}>Gestão automática</p>
                      {props.gestaoPosicao(p.id)}
                    </div>
                  )}
                  {p.sl == null && <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" onClick={() => { setMenu(null); accao(`Pôr SL em ${simbolo.symbol}`, () => props.onModificarPosicao(p.id, arred(p.preco_entrada - s * d), p.tp)).catch(() => {}) }}>Pôr SL (arrasta depois)</button>}
                  {p.tp == null && <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" onClick={() => { setMenu(null); accao(`Pôr TP em ${simbolo.symbol}`, () => props.onModificarPosicao(p.id, p.sl, arred(p.preco_entrada + s * 2 * d))).catch(() => {}) }}>Pôr TP (arrasta depois)</button>}
                  {(dono.campo === "sl" || dono.campo === "tp") && (
                    <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" onClick={() => { setMenu(null); accao(`Remover ${dono.campo.toUpperCase()} de ${simbolo.symbol}`, () => props.onModificarPosicao(p.id, dono.campo === "sl" ? null : p.sl, dono.campo === "tp" ? null : p.tp)).catch(() => {}) }}>Remover {dono.campo.toUpperCase()}</button>
                  )}
                </>
              )
            })()}
            {menu.dono.tipo === "ord" && (
              <button className="block w-full rounded px-2 py-1.5 text-left text-rose-300 hover:bg-white/5" onClick={() => { const id = (menu.dono as { id: string }).id; setMenu(null); accao(`Cancelar ordem ${simbolo.symbol}`, () => props.onCancelarPendente(id)).catch(() => {}) }}>Cancelar ordem</button>
            )}
            <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/5" style={{ color: TVC.textoFraco }} onClick={() => setMenu(null)}>Fechar menu</button>
          </div>
        )}
      </div>

      {k.mostrar && k.entrada != null && !props.compacto && <PainelFerramenta />}
    </div>
  )
}
