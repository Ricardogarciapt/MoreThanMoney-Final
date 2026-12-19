"use client"

import { eIndicadorCasa, temPineCasa } from "@/lib/mtmcharts/pine-casa"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Lock, Zap, Eye, EyeOff, Maximize2, Minimize2 } from "lucide-react"
import { useModoWebtrader } from "./modo-webtrader"
import { useAuth } from "@/contexts/auth-context"
import { scannersPermitidos } from "@/lib/mtmfunded/acesso"
import { ESTRATEGIAS_WEBTRADER, ESTUDOS_WEBTRADER, saidasDaEstrategia, type ChaveEstudoWebtrader } from "@/lib/scanners/estudos"
import SeletorTf from "./seletor-tf"
import TfTeclado from "./tf-teclado"
import type { Direcao } from "@/lib/mtmfunded/simulado/matematica"
import { px } from "./api"
import { eSemTempo, TIPOS_SEM_TEMPO, type TipoSemTempo } from "@/lib/webtrader/sem-tempo"
import { type GraficoProps, type Tf, type TipoGrafico, TIMEFRAMES, TIPOS_GRAFICO, TV, TVC } from "./grafico-tipos"
import { proximoEvento, type EventoCalendario } from "@/lib/webtrader/calendario"
import GraficoLeve from "./grafico-leve"
import { useSinaisEstudos } from "./use-sinais-estudos"
import { useGraficoVisivel } from "./grafico-visivel"
import { useRascunhoOpcional } from "./rascunho-ordem"
import { InterruptorUmClique } from "./um-clique"
import { PopoverInputsSensei, sinalDoSensei, useInputsSensei } from "./sensei-estudo"
import type { ResultadoSensei } from "@/lib/estudos/sensei/tipos"
import { PopoverInputsGoldKiller, sinalDoGoldKiller, useInputsGoldKiller } from "./goldkiller-estudo"
import type { ResultadoGoldKiller } from "@/lib/estudos/goldkiller/tipos"
import { PopoverInputsMTMScanner, sinalDoMTMScanner, useInputsMTMScanner } from "./mtmscanner-estudo"
import type { ResultadoMTMScanner } from "@/lib/estudos/mtmscanner/tipos"
import { sinalDoTrendShot } from "./trendshot-estudo"
import type { ResultadoTrendShot } from "@/lib/estudos/trendshot/motor"
import { sinalDoPremium } from "./premium-estudo"
import type { ResultadoPremium } from "@/lib/estudos/premium-scanner/motor"
import { sinalDoRocketNova } from "./rocketnova-estudo"
import type { ResultadoRocketNova } from "@/lib/estudos/rocketnova/motor"
import { sinalDoDefy } from "./defy-estudo"
import type { ResultadoDefy } from "@/lib/estudos/defy/motor"

export type { PosicaoGrafico, OrdemGrafico, Ferramenta } from "./grafico-tipos"


/**
 * O GRÁFICO DO WEBTRADER — um só modo, com tudo no mesmo gráfico.
 *
 * Não há vista de «análise» à parte: o gráfico é o de negociação (Lightweight Charts v5,
 * grafico-leve.tsx) e leva posições, pendentes, SL/TP/entrada arrastáveis, a ferramenta de
 * posição, o volume e os estudos MTM. O MTM SENSEI está portado (lib/estudos/sensei): o botão
 * desenha o estudo completo, com painéis e roda dentada de inputs, e o «Usar este sinal» lê a trade
 * ativa do cálculo local. O MTM GOLDKILLER também (lib/estudos/goldkiller): níveis em degrau com
 * as faixas, BUY/SELL nas viragens, roda dentada, e o «Usar este sinal» lê a última viragem (entrada =
 * Center Line, SL = Drawdown 50, TP = Gain 50/75/100). O MTM SCANNER também (lib/estudos/mtmscanner,
 * o Pine oficial V3.5): DEMAs, POC, B/S, caixa Entry/Stop/TP, estrutura, roda dentada, e o «Usar este
 * sinal» lê o último B/S (entrada/SL/TP1-3 do alerta). O gráfico gratuito do TradingView fica só no separador Scanner
 * (que não é este componente).
 *
 * A biblioteca licenciada do TradingView (grafico-tradingview.tsx + biblioteca-tv.ts) saiu a 05/10:
 * estava adormecida à espera de public/charting_library/, que nunca existiu, e custava um HEAD (404)
 * e um ecrã vazio «a verificar» em cada abertura. Para a repor: `git show 4c894bdf:components/funded/grafico-tradingview.tsx`.
 *
 * Estudos por perfil (lib/mtmfunded/acesso.ts): membro/admin todos, torneio só GoldKiller, quem
 * entrou só com login+password da conta simulada nenhum.
 *
 * «Mostrar gráfico» (grafico-visivel.ts) esconde o corpo do gráfico sem o desmontar (as velas e os
 * estudos ficam carregados); no SIMPLE o painel das posições fica com o ecrã. ECRÃ INTEIRO (useEcraInteiro):
 * o contentor passa a ocupar a janela e, onde há Fullscreen API, pede-se o ecrã inteiro ao DOCUMENTO
 * — não ao contentor, porque as confirmações das ordens (um-clique.tsx) vivem fora dele e ficariam
 * invisíveis por baixo do ecrã inteiro de um elemento. No iPhone (sem Fullscreen API fora de vídeo)
 * fica só «ocupar a janela». Sai com Esc ou com o botão; o gráfico redimensiona-se (autoSize).
 */

const CHAVE_ESTUDOS = "mtmfunded_estudos"
const CHAVE_NEGOCIOS = "mtmfunded_grafico_negocios"
const CHAVE_ASK = "mtmfunded_grafico_ask"
const CHAVE_TIPO = "mtmfunded_grafico_tipo"
const CHAVE_EVENTOS = "mtmfunded_grafico_eventos"
const CHAVE_TF = "mtmfunded_tf"

/** Ecrã inteiro do gráfico: `api` (Fullscreen API do documento + ocupar a janela) ou `janela` (só ocupar a janela). */
function useEcraInteiro() {
  const [cheio, setCheio] = useState<false | "api" | "janela">(false)
  const cheioRef = useRef(cheio)
  cheioRef.current = cheio
  const doc = () => document as Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> | void }
  const elementoCheio = () => doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null
  const sair = useCallback(() => {
    const d = doc()
    if (elementoCheio()) { try { void (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.())?.catch?.(() => {}) } catch { /* ok */ } }
    setCheio(false)
  }, [])
  const entrar = useCallback(async () => {
    const d = doc()
    const raiz = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
    const pode = Boolean(d.fullscreenEnabled || d.webkitFullscreenEnabled) && Boolean(raiz.requestFullscreen || raiz.webkitRequestFullscreen)
    setCheio(pode ? "api" : "janela")
    if (!pode) return
    try { await (raiz.requestFullscreen ? raiz.requestFullscreen() : raiz.webkitRequestFullscreen?.()) } catch { setCheio("janela") }
  }, [])
  useEffect(() => {
    if (!cheio) return
    // Saiu do ecrã inteiro pelo browser (Esc, gesto): sai também de «ocupar a janela».
    const mudou = () => { if (cheioRef.current === "api" && !elementoCheio()) setCheio(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && cheioRef.current === "janela") setCheio(false) }
    document.addEventListener("fullscreenchange", mudou)
    document.addEventListener("webkitfullscreenchange", mudou)
    window.addEventListener("keydown", tecla)
    // A página por trás não faz scroll enquanto o gráfico ocupa a janela.
    const antes = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("fullscreenchange", mudou)
      document.removeEventListener("webkitfullscreenchange", mudou)
      window.removeEventListener("keydown", tecla)
      document.body.style.overflow = antes
    }
  }, [cheio])
  // Desmontar o gráfico em ecrã inteiro (trocar de conta/modo) não deixa o browser preso nele.
  useEffect(() => () => { if (cheioRef.current === "api" && elementoCheio()) { try { void document.exitFullscreen?.().catch(() => {}) } catch { /* ok */ } } }, [])
  return { cheio, entrar, sair }
}

function ler<T>(chave: string, defeito: T): T {
  try { const v = localStorage.getItem(chave); return v == null ? defeito : (JSON.parse(v) as T) } catch { return defeito }
}
function guardar(chave: string, v: unknown) {
  try { localStorage.setItem(chave, JSON.stringify(v)) } catch { /* ok */ }
}

export default function FundedGrafico(props: GraficoProps) {
  const { simbolo, preco, podeNegociar } = props
  const { user } = useAuth()
  /**
   * SIMPLE (09/12, pedido do Ricardo): o gráfico mostra só o SINAL ACTIVO da estratégia escolhida
   * neste timeframe — entrada, SL, TP e a seta — e não o estudo inteiro (médias, níveis, painéis).
   * A barra encolhe para temporalidade + estratégia + ecrã inteiro: o símbolo e o preço já estão
   * na barra de cima do SIMPLE, e o resto (tipo de gráfico, camadas, ferramenta Long/Short) é do PRO.
   */
  const { modo: modoWT } = useModoWebtrader()
  const simples = modoWT === "simples"
  // A ferramenta Long/Short vive no rascunho (partilhada com o ticket); sem rascunho, fica local.
  const [modoLocal, setModoLocal] = useState<Direcao | null>(null)
  const rascunho = useRascunhoOpcional()
  // A ferramenta Long/Short e «Usar este sinal» só onde o rascunho É o ticket (contas MTM Funded).
  const comFerramenta = Boolean(rascunho) && props.ferramenta !== false
  const modo = rascunho ? rascunho.ferramenta : modoLocal
  const setModo = (d: Direcao | null) => (rascunho ? rascunho.setFerramenta(d) : setModoLocal(d))
  const [tf, setTfEstado] = useState<Tf>("M5")
  const [estudos, setEstudos] = useState<ChaveEstudoWebtrader[]>(["Goldkiller"])
  // O que o gráfico mostra além das velas (guardado no browser, como os estudos).
  const [verNegocios, setVerNegocios] = useState(true)
  const [verAsk, setVerAsk] = useState(false)
  const [tipoGrafico, setTipoGrafico] = useState<TipoGrafico | TipoSemTempo>("velas")
  // Renko, Kagi, Line Break e PnF só no MTM Charts (no WebTrader as posições vivem no gráfico de velas).
  const tiposMenu: Array<[string, string]> = props.estrategiasTodas ? [...TIPOS_GRAFICO, ...TIPOS_SEM_TEMPO] : TIPOS_GRAFICO
  // Eventos do calendário económico das moedas do símbolo (rota /api/webtrader/calendario, Finnhub).
  const [verEventos, setVerEventos] = useState(true)
  const [eventos, setEventos] = useState<EventoCalendario[]>([])
  useEffect(() => { setVerEventos(ler(CHAVE_EVENTOS, true)) }, [])
  useEffect(() => {
    if (!verEventos) { setEventos([]); return }
    let vivo = true
    const carregar = () => fetch(`/api/webtrader/calendario?symbol=${encodeURIComponent(simbolo.symbol)}`)
      .then((r) => r.json()).then((d) => { if (vivo) setEventos(Array.isArray(d?.eventos) ? d.eventos : []) })
      .catch(() => { /* sem eventos — o gráfico continua */ })
    void carregar()
    const id = setInterval(carregar, 30 * 60_000)
    return () => { vivo = false; clearInterval(id) }
  }, [simbolo.symbol, verEventos])
  const [agora, setAgora] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => { const id = setInterval(() => setAgora(Math.floor(Date.now() / 1000)), 60_000); return () => clearInterval(id) }, [])
  const proximo = verEventos ? proximoEvento(eventos, agora) : null
  useEffect(() => {
    setVerNegocios(ler(CHAVE_NEGOCIOS, true)); setVerAsk(ler(CHAVE_ASK, false))
    const t = ler<string>(CHAVE_TIPO, "velas")
    if (TIPOS_GRAFICO.some(([k]) => k === t) || (props.estrategiasTodas && eSemTempo(t))) setTipoGrafico(t as TipoGrafico)
  }, [])

  useEffect(() => {
    // Uma estratégia de cada vez (pedido do Ricardo, 22/11): de uma lista antiga com várias fica a última.
    const todos = ler<ChaveEstudoWebtrader[]>(CHAVE_ESTUDOS, ["PremiumScanner"])
    const guardados = props.estrategiasTodas ? todos : todos.slice(-1)
    // Uma estratégia que saiu do menu (Sensei, GoldKiller…) dá lugar ao Premium.
    const menu: ReadonlyArray<{ chave: string }> = props.estrategiasTodas ? ESTUDOS_WEBTRADER : ESTRATEGIAS_WEBTRADER
    if (props.estrategiasTodas) {
      const validos = guardados.filter((g) => menu.some((e) => e.chave === g) || eIndicadorCasa(g))
      setEstudos(validos)
      props.onEstrategias?.(validos)
    } else setEstudos(guardados.length && !menu.some((e) => e.chave === guardados[0]) ? ["PremiumScanner"] : guardados)
    const guardado = ler<string | null>(CHAVE_TF + (props.chaveTf ?? ""), null)
    if (guardado && TIMEFRAMES.some((t) => t.chave === guardado && t.seg >= 60)) setTfEstado(guardado as Tf)
  }, [])
  const setTf = (t: Tf) => { setTfEstado(t); guardar(CHAVE_TF + (props.chaveTf ?? ""), t) }
  useEffect(() => {
    const t = props.pedidoTf?.tf
    if (t && TIMEFRAMES.some((x) => x.chave === t)) setTf(t as Tf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.pedidoTf?.n])

  // Quem pode usar que estudos — a mesma regra das páginas do MTM Funded e dos torneios.
  const permitidos = useMemo(() => {
    const lista = scannersPermitidos(user ?? null)
    // Só as quatro estratégias do WebTrader (09/12, pedido do Ricardo), pela ordem e com os nomes dele.
    // O MTM Charts (estrategiasTodas) mostra todos os estudos MTM, com os nomes do catálogo.
    const base = props.estrategiasTodas
      ? ESTUDOS_WEBTRADER.map((e) => ({ ...e }))
      : ESTRATEGIAS_WEBTRADER.map(({ chave, nome }) => ({ ...ESTUDOS_WEBTRADER.find((e) => e.chave === chave)!, rotulo: nome }))
    return base.filter((e) => lista === null || lista.some((p) => p.toLowerCase() === e.acesso.toLowerCase()))
  }, [user, props.estrategiasTodas])
  const ativos = useMemo(
    () => estudos.filter((c) => permitidos.some((p) => p.chave === c)),
    [estudos, permitidos],
  )
  // MTM Charts (16/12): várias estratégias ao mesmo tempo; o WebTrader continua com uma de cada vez.
  const multi = !!props.estrategiasTodas
  const alternarEstudo = (c: ChaveEstudoWebtrader) => {
    // Exclusivo no WebTrader: escolher uma estratégia desliga a anterior; tocar na ligada desliga-a.
    const novo: ChaveEstudoWebtrader[] = multi
      ? (estudos.includes(c) ? estudos.filter((x) => x !== c) : [...estudos, c])
      : (estudos.includes(c) ? [] : [c])
    props.onEstrategias?.(novo)
    setEstudos(novo)
    guardar(CHAVE_ESTUDOS, novo)
    props.onEstrategia?.(novo[0] ?? null)
  }
  // Escolhida de fora (MTM Charts): segue o pai.
  useEffect(() => {
    if (props.estrategiaAtiva === undefined) return
    const novo = props.estrategiaAtiva ? [props.estrategiaAtiva as ChaveEstudoWebtrader] : []
    setEstudos(novo)
    guardar(CHAVE_ESTUDOS, novo)
  }, [props.estrategiaAtiva])
  const chaveMulti = props.estrategiasAtivas ? props.estrategiasAtivas.join(",") : null
  useEffect(() => {
    if (chaveMulti == null) return
    const novo = (chaveMulti ? chaveMulti.split(",") : []) as ChaveEstudoWebtrader[]
    setEstudos(novo)
    guardar(CHAVE_ESTUDOS, novo)
  }, [chaveMulti])

  // MTM Charts (16/12): as estratégias com Pine original desenham-se com ele (igual ao TradingView);
  // o motor portado e as setas por webhook ficam só para o WebTrader e para o TrendShot.
  const todosPermitidos = scannersPermitidos(user ?? null) === null
  const extrasCasa = (estudos as string[]).filter((c) => eIndicadorCasa(c)).join(",")
  const pinesCasa = useMemo(
    () => (multi ? [...ativos.filter((c) => temPineCasa(c)), ...(todosPermitidos && extrasCasa ? extrasCasa.split(",") : [])] : []) as ChaveEstudoWebtrader[],
    [multi, ativos, todosPermitidos, extrasCasa],
  )
  const pelaCasa = (c: string) => pinesCasa.includes(c as ChaveEstudoWebtrader)
  // Sensei, GoldKiller e MTM Scanner: o estudo completo calculado aqui, no gráfico Lightweight.
  const senseiLocal = ativos.includes("Sensei") && !pelaCasa("Sensei")
  const { inputs: inputsSensei, definir: definirSensei, repor: reporSensei } = useInputsSensei(user?.id)
  const [resultadoSensei, setResultadoSensei] = useState<ResultadoSensei | null>(null)
  const gkLocal = ativos.includes("Goldkiller") && !pelaCasa("Goldkiller")
  const { inputs: inputsGK, definir: definirGK, repor: reporGK } = useInputsGoldKiller(user?.id)
  const [resultadoGK, setResultadoGK] = useState<ResultadoGoldKiller | null>(null)
  const msLocal = ativos.includes("MTMScanner") && !pelaCasa("MTMScanner")
  const { inputs: inputsMS, definir: definirMS, repor: reporMS } = useInputsMTMScanner(user?.id)
  const [resultadoMS, setResultadoMS] = useState<ResultadoMTMScanner | null>(null)
  const tsLocal = ativos.includes("TrendShot")
  const [resultadoTS, setResultadoTS] = useState<ResultadoTrendShot | null>(null)
  const psLocal = ativos.includes("PremiumScanner") && !pelaCasa("PremiumScanner")
  const [resultadoPS, setResultadoPS] = useState<ResultadoPremium | null>(null)
  // DEFY (09/12): calculada no gráfico para TODOS os activos; o webhook só existe em alguns.
  const dfLocal = ativos.includes("Defy") && !pelaCasa("Defy")
  const [resultadoDF, setResultadoDF] = useState<ResultadoDefy | null>(null)
  const rnLocal = ativos.includes("RocketNova") && !pelaCasa("RocketNova")
  const [resultadoRN, setResultadoRN] = useState<ResultadoRocketNova | null>(null)
  const estudosSetas = useMemo(
    () => ativos.filter((c) => !pelaCasa(c) && !(senseiLocal && c === "Sensei") && !(gkLocal && c === "Goldkiller") && !(msLocal && c === "MTMScanner") && !(tsLocal && c === "TrendShot") && !(psLocal && c === "PremiumScanner") && !(rnLocal && c === "RocketNova") && !(dfLocal && c === "Defy")),
    [ativos, pinesCasa, senseiLocal, gkLocal, msLocal, tsLocal, psLocal, rnLocal, dfLocal], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const segTf = TIMEFRAMES.find((t) => t.chave === tf)?.seg
  const { sinais, ultimoAtivo: ultimoAlerta, tfsComSinais } = useSinaisEstudos(simbolo.symbol, estudosSetas, segTf)
  // Estratégias de sinais (Defy, Aurum Flow): se não há nada nesta temporalidade mas há noutras,
  // o gráfico diz onde foram validados e muda com um toque.
  const tfsSugeridos = estudosSetas.length && !sinais.length
    ? TIMEFRAMES.filter((t) => tfsComSinais.includes(t.seg)) : []
  const sinalSensei = useMemo(() => (senseiLocal ? sinalDoSensei(resultadoSensei, simbolo.symbol) : null), [senseiLocal, resultadoSensei, simbolo.symbol])
  const sinalGK = useMemo(() => (gkLocal ? sinalDoGoldKiller(resultadoGK, simbolo.symbol) : null), [gkLocal, resultadoGK, simbolo.symbol])
  const sinalMS = useMemo(() => (msLocal ? sinalDoMTMScanner(resultadoMS, simbolo.symbol) : null), [msLocal, resultadoMS, simbolo.symbol])
  const sinalTS = useMemo(() => (tsLocal ? sinalDoTrendShot(resultadoTS, simbolo.symbol) : null), [tsLocal, resultadoTS, simbolo.symbol])
  const sinalPS = useMemo(() => (psLocal ? sinalDoPremium(resultadoPS, simbolo.symbol) : null), [psLocal, resultadoPS, simbolo.symbol])
  const sinalDF = useMemo(() => (dfLocal ? sinalDoDefy(resultadoDF, simbolo.symbol) : null), [dfLocal, resultadoDF, simbolo.symbol])
  const sinalRN = useMemo(() => (rnLocal ? sinalDoRocketNova(resultadoRN, simbolo.symbol) : null), [rnLocal, resultadoRN, simbolo.symbol])
  // O sinal em jogo: o mais recente entre a trade ativa do Sensei, a viragem do GoldKiller, o B/S do MTM Scanner, o cruzamento do TrendShot e o último alerta ativo.
  const ultimoAtivo = [sinalSensei, sinalGK, sinalMS, sinalTS, sinalPS, sinalRN, sinalDF, ultimoAlerta].reduce<typeof ultimoAlerta>((melhor, x) => (x && (!melhor || x.em > melhor.em) ? x : melhor), null)
  const configSensei = useMemo(
    () => (senseiLocal ? { inputs: inputsSensei, paineis: !simples, aoCalcular: setResultadoSensei } : null),
    [senseiLocal, simples, JSON.stringify(inputsSensei)], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const configGK = useMemo(
    () => (gkLocal ? { inputs: inputsGK, aoCalcular: setResultadoGK } : null),
    [gkLocal, JSON.stringify(inputsGK)], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const configMS = useMemo(
    () => (msLocal ? { inputs: inputsMS, aoCalcular: setResultadoMS } : null),
    [msLocal, JSON.stringify(inputsMS)], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const configTS = useMemo(() => (tsLocal ? { aoCalcular: setResultadoTS } : null), [tsLocal])
  const configDF = useMemo(() => (dfLocal ? { aoCalcular: setResultadoDF } : null), [dfLocal])
  const configPS = useMemo(() => (psLocal ? { aoCalcular: setResultadoPS } : null), [psLocal])
  const configRN = useMemo(() => (rnLocal ? { aoCalcular: setResultadoRN } : null), [rnLocal])

  const usarSinal = () => {
    // Só pré-preenche: nunca envia, nem com a negociação num clique ligada.
    if (!ultimoAtivo || !rascunho) return
    const local = ultimoAtivo.id.startsWith("sensei-local:") || ultimoAtivo.id.startsWith("goldkiller-local:") || ultimoAtivo.id.startsWith("mtmscanner-local:") || ultimoAtivo.id.startsWith("trendshot-local:") || ultimoAtivo.id.startsWith("premium-local:") || ultimoAtivo.id.startsWith("rocketnova-local:") || ultimoAtivo.id.startsWith("defy-local:")
    // Todas as saídas do sinal (09/12): o TP final é o último alvo e os anteriores vão como parciais,
    // com as proporções da estratégia (saidasDaEstrategia). Assim o ticket copia o sinal inteiro.
    const alvos = ultimoAtivo.tps && ultimoAtivo.tps.length ? ultimoAtivo.tps : ultimoAtivo.tp != null ? [ultimoAtivo.tp] : []
    const tpFinal = alvos.length ? alvos[alvos.length - 1] : null
    rascunho.aplicar({ lado: ultimoAtivo.direcao, entrada: ultimoAtivo.entrada, sl: ultimoAtivo.sl, tp: tpFinal, origem: "scanner", ideiaRef: local ? null : ultimoAtivo.id, escolhido: false })
    const pcts = saidasDaEstrategia(ultimoAtivo.estudo.chave, alvos.length)
    rascunho.setAvancado({
      aberto: alvos.length > 1, tpsModo: "preco",
      tps: alvos.length > 1 ? alvos.map((p, k) => ({ valor: px(p, simbolo.digits), pct: String(pcts[k]) })) : [],
    })
  }

  const spread = preco ? Math.round((preco.ask - preco.bid) * Math.pow(10, simbolo.digits)) : null
  const [visivel, setVisivel] = useGraficoVisivel()
  const { cheio, entrar, sair } = useEcraInteiro()
  // Em ecrã inteiro o gráfico mostra-se sempre e enche o contentor.
  const mostrar = visivel || Boolean(cheio)
  const encher = Boolean(props.preencher || cheio)
  const botao = "flex shrink-0 items-center gap-1 rounded border px-2 py-1"

  return (
    <div
      className={`overflow-hidden border ${cheio ? "fixed inset-0 z-[940] flex flex-col rounded-none" : `relative rounded-md ${props.preencher ? "flex h-full min-h-0 flex-col" : ""}`}`}
      style={{ background: TVC.fundo, borderColor: TVC.borda, color: TVC.texto, ...(cheio ? { paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)", paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" } : {}) }}
      data-grafico-cheio={cheio || undefined}
    >
      {/* Escrever um número muda a temporalidade (como no TradingView) — só o gráfico principal do MTM Charts. */}
      {props.barraExterna && <TfTeclado setTf={setTf} />}
      {/* Linha 1 — símbolo, bid/spread/ask, ⚡ (no SIMPLE não: a barra de cima já diz o símbolo e o preço) */}
      {props.barraExterna ? createPortal(
        <div className="flex items-center gap-1 text-[12px]">
          <SeletorTf tf={tf} setTf={setTf} />
          <select aria-label="Tipo de gráfico" value={tipoGrafico} onChange={(e) => { const v = e.target.value as TipoGrafico | TipoSemTempo; setTipoGrafico(v); guardar(CHAVE_TIPO, v) }}
            className="h-8 shrink-0 rounded border-0 bg-transparent px-1 text-[12.5px] hover:bg-[var(--mc-borda)]" style={{ color: TVC.texto, colorScheme: "var(--mc-esquema, dark)" as never }}>
            {tiposMenu.map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}
          </select>
        </div>, props.barraExterna) : simples ? (
        <BarraSimples
          tf={tf} setTf={setTf} permitidos={permitidos} ativos={ativos} alternarEstudo={alternarEstudo} simbolo={simbolo.symbol}
          cheio={cheio} entrar={entrar} sair={sair} umClique={podeNegociar && Boolean(rascunho)}
        />
      ) : (<>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-2.5 py-1.5" style={{ borderColor: TVC.borda }}>
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="text-[14px] font-bold" style={{ color: TVC.texto }}>{simbolo.symbol}</span>
          <span className="hidden truncate text-[11px] sm:inline" style={{ color: TVC.textoFraco }}>{simbolo.nome ?? ""}</span>
        </div>
        <div className="flex items-center gap-1 font-mono text-[11.5px]">
          <span className="rounded px-1.5 py-0.5" style={{ color: TV.venda, background: "rgba(247,82,95,0.12)" }}>{px(preco?.bid, simbolo.digits)}</span>
          <span style={{ color: TVC.textoFraco }}>{spread ?? "—"}</span>
          <span className="rounded px-1.5 py-0.5" style={{ color: "#8FA8FF", background: "rgba(41,98,255,0.14)" }}>{px(preco?.ask, simbolo.digits)}</span>
        </div>
        {proximo && (
          <span className="flex min-w-0 items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px]" title={`${proximo.moeda} · ${proximo.titulo}${proximo.previsto ? ` · previsto ${proximo.previsto}` : ""}${proximo.anterior ? ` · anterior ${proximo.anterior}` : ""}`}
            style={{ color: proximo.impacto === "alto" ? "#F7525F" : "#F5B301", background: proximo.impacto === "alto" ? "rgba(247,82,95,0.12)" : "rgba(245,179,1,0.12)" }}>
            ● {proximo.moeda} {proximo.titulo} · {new Date(proximo.em * 1000).toLocaleString("pt-PT", { weekday: "short", hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
        {podeNegociar && rascunho && <div className="ml-auto flex h-7 [@media(pointer:coarse)]:h-auto"><InterruptorUmClique /></div>}
      </div>

      {/* Linha 2 (09/12, pedido do Ricardo): temporalidades favoritas + menu com todas, tipo de gráfico,
          a estratégia num menu e «Mostrar gráfico». Indicadores, camadas, ecrã inteiro e Long/Short
          saíram daqui (a posição longa/curta desenha-se a partir do ticket). */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b px-2 py-1 text-[12px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ borderColor: TVC.borda }}>
        <SeletorTf tf={tf} setTf={setTf} />
        <select aria-label="Tipo de gráfico" value={tipoGrafico} onChange={(e) => { const v = e.target.value as TipoGrafico | TipoSemTempo; setTipoGrafico(v); guardar(CHAVE_TIPO, v) }}
          className="min-h-[30px] shrink-0 rounded border bg-transparent px-1.5 text-[11.5px]" style={{ borderColor: TVC.borda, color: TVC.texto, colorScheme: "var(--mc-esquema, dark)" as never }}>
          {tiposMenu.map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}
        </select>
        <span className="mx-0.5 h-4 w-px shrink-0" style={{ background: TVC.borda }} />
        {!multi && <SeletorEstrategia permitidos={permitidos} ativos={ativos} alternarEstudo={alternarEstudo} simbolo={simbolo.symbol} multi={multi} />}
        {!cheio && (
          <button type="button" onClick={() => setVisivel(!visivel)} className={`${botao} ml-auto min-h-[30px]`}
            title={visivel ? "Esconder o gráfico (fica o painel das posições)" : "Mostrar gráfico"} aria-label="mostrar gráfico" aria-pressed={visivel}
            style={visivel ? { borderColor: TVC.borda, color: TVC.texto } : { borderColor: TV.azul, color: "#fff", background: "rgba(41,98,255,0.2)" }}>
            {visivel ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} <span className="hidden sm:inline">Mostrar gráfico</span>
          </button>
        )}
      </div>

      </>)}

      {tfsSugeridos.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b px-2.5 py-1 text-[11px]" style={{ borderColor: TVC.borda, color: TVC.textoFraco }}>
          {permitidos.find((e) => e.chave === estudosSetas[0])?.rotulo}: sinais validados em
          {tfsSugeridos.map((t) => (
            <button key={t.chave} type="button" onClick={() => setTf(t.chave as Tf)}
              className="rounded border px-1.5 py-0.5 font-semibold text-[#E9C46A]" style={{ borderColor: TVC.borda }}>{t.rotulo}</button>
          ))}
        </div>
      )}
      {simples && ativos.length > 0 && !ultimoAtivo && tfsSugeridos.length === 0 && (
        <div className="border-b px-2.5 py-1 text-[11px]" style={{ borderColor: TVC.borda, color: TVC.textoFraco }}>
          {permitidos.find((e) => e.chave === ativos[0])?.rotulo}: sem sinal activo em {TIMEFRAMES.find((t) => t.chave === tf)?.rotulo ?? tf} — muda de temporalidade ou espera pela próxima vela.
        </div>
      )}
      {ultimoAtivo && comFerramenta && podeNegociar && (
        <div className="flex flex-wrap items-center gap-2 border-b px-2.5 py-1.5 text-[11.5px]" style={{ borderColor: TVC.borda, background: `${ultimoAtivo.estudo.cor}10` }}>
          <Zap className="h-3.5 w-3.5" style={{ color: ultimoAtivo.estudo.cor }} />
          <span>
            <b style={{ color: ultimoAtivo.estudo.cor }}>{ultimoAtivo.estudo.rotulo}</b> {ultimoAtivo.direcao === "buy" ? "compra" : "venda"}
            {ultimoAtivo.entrada != null ? ` @ ${px(ultimoAtivo.entrada, simbolo.digits)}` : ""}
            {ultimoAtivo.sl != null ? ` · SL ${px(ultimoAtivo.sl, simbolo.digits)}` : ""}
            {ultimoAtivo.tp != null ? ` · TP ${px(ultimoAtivo.tp, simbolo.digits)}` : ""}
          </span>
          <button onClick={usarSinal} className="ml-auto rounded px-2.5 py-1 font-semibold text-white" style={{ background: TV.azul }}>Usar este sinal</button>
        </div>
      )}

      {/* Escondido fica montado (display:none): velas, estudos e subscrições não se perdem. */}
      <div className={mostrar ? "contents" : "hidden"}>
      {/* A trade ativa do Sensei já tem as linhas ENTRY/SL/EXIT do próprio estudo e o GoldKiller os
          seus níveis: só o alerta (não o sinal local) leva as linhas ténues de referência. */}
      <GraficoLeve {...props}
        negocios={verNegocios && !simples ? props.negocios : []} linhaAsk={verAsk && !simples} tipoGrafico={simples ? "velas" : tipoGrafico} eventos={verEventos && !simples ? eventos : []} preencher={encher}
        sinais={simples ? (ultimoAtivo ? [ultimoAtivo] : []) : sinais} sinalAtivo={simples ? ultimoAtivo : ultimoAlerta}
        soSinal={simples} indicadores={simples ? [] : (props.indicadores ?? [])} tema={props.tema} onChart={props.onChart} pine={simples ? null : props.pine} pinesCasa={simples ? [] : pinesCasa} onPine={props.onPine} legenda={!simples} sensei={configSensei} goldkiller={configGK} mtmscanner={configMS} trendshot={configTS} defy={configDF} premium={configPS} rocketnova={configRN} tf={tf} modo={modo} setModo={setModo} />
      </div>
    </div>
  )
}

/**
 * A barra do gráfico no SIMPLE: temporalidades em pastilhas, UMA estratégia num menu (o sinal dela
 * é o que se vê), a negociação num clique e o ecrã inteiro. Nada mais.
 */
function BarraSimples({ tf, setTf, permitidos, ativos, alternarEstudo, simbolo, cheio, entrar, sair, umClique }: {
  tf: Tf; setTf: (t: Tf) => void
  permitidos: ReadonlyArray<{ chave: ChaveEstudoWebtrader; rotulo: string; cor: string }>
  ativos: ChaveEstudoWebtrader[]; alternarEstudo: (c: ChaveEstudoWebtrader) => void
  simbolo: string
  cheio: false | "api" | "janela"; entrar: () => Promise<void>; sair: () => void
  umClique: boolean
}) {
  const ativo = permitidos.find((e) => e.chave === ativos[0])
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto border-b px-2 py-1 text-[12px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ borderColor: TVC.borda }}>
      <SeletorTf tf={tf} setTf={setTf} dourado />
      <SeletorEstrategia permitidos={permitidos} ativos={ativos} alternarEstudo={alternarEstudo} simbolo={simbolo} rotuloVazio="Sem sinal" />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {umClique && <div className="flex h-7 [@media(pointer:coarse)]:h-auto"><InterruptorUmClique /></div>}
        <button type="button" onClick={() => (cheio ? sair() : void entrar())} className="grid h-8 w-8 place-items-center rounded border"
          title={cheio ? "Sair do ecrã inteiro (Esc)" : "Gráfico em ecrã inteiro"} aria-label={cheio ? "sair do ecrã inteiro" : "gráfico em ecrã inteiro"} aria-pressed={Boolean(cheio)}
          style={{ borderColor: TVC.borda, color: TVC.texto }}>
          {cheio ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  )
}

/** A estratégia num menu (09/12): uma de cada vez — Premium, Trendshot, Aurum Flow, Defy. */
function SeletorEstrategia({ permitidos, ativos, alternarEstudo, simbolo, rotuloVazio = "Sem estratégia", multi = false }: {
  permitidos: ReadonlyArray<{ chave: ChaveEstudoWebtrader; rotulo: string; cor: string }>
  ativos: ChaveEstudoWebtrader[]; alternarEstudo: (c: ChaveEstudoWebtrader) => void
  simbolo: string; rotuloVazio?: string; multi?: boolean
}) {
  if (permitidos.length === 0) {
    return <span className="flex shrink-0 items-center gap-1 text-[11px]" style={{ color: TVC.textoFraco }}><Lock className="h-3 w-3" /> Estratégias MTM para membros</span>
  }
  const ativo = permitidos.find((e) => e.chave === ativos[0])
  if (multi) {
    // Várias de uma vez: uma pastilha por estratégia ligada (toque desliga) e um menu para juntar.
    const livres = permitidos.filter((e) => !ativos.includes(e.chave))
    return (
      <div className="flex shrink-0 items-center gap-1">
        {ativos.map((c) => {
          const e = permitidos.find((x) => x.chave === c)
          if (!e) return null
          return (
            <button key={c} type="button" onClick={() => alternarEstudo(c)} title={`Tirar ${e.rotulo}`}
              className="flex min-h-[26px] items-center gap-1 rounded-md border px-1.5 text-[11px] font-semibold" style={{ borderColor: e.cor, color: e.cor }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: e.cor }} />{e.rotulo}<span className="opacity-60">×</span>
            </button>
          )
        })}
        {livres.length > 0 && (
          <select aria-label="Juntar estratégia ao gráfico" value="" onChange={(e) => { const v = e.target.value as ChaveEstudoWebtrader; if (v) alternarEstudo(v) }}
            className="min-h-[26px] rounded-md border bg-transparent px-1 text-[11.5px] outline-none" style={{ borderColor: TVC.borda, color: TVC.textoFraco, colorScheme: "var(--mc-esquema, dark)" as never }}>
            <option value="">{ativos.length ? "+ Estratégia" : rotuloVazio}</option>
            {livres.map((e) => {
              const soOuro = e.chave === "PremiumScanner" && !/XAU/i.test(simbolo)
              return <option key={e.chave} value={e.chave} disabled={soOuro}>{e.rotulo}{soOuro ? " (só ouro)" : ""}</option>
            })}
          </select>
        )}
      </div>
    )
  }
  return (
    <label className="flex shrink-0 items-center gap-1 rounded-md border px-1.5" style={{ borderColor: ativo ? ativo.cor : TVC.borda }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: ativo ? ativo.cor : TVC.textoFraco }} />
      <select aria-label="Estratégia no gráfico" value={ativo?.chave ?? ""} onChange={(e) => {
          const v = e.target.value as ChaveEstudoWebtrader | ""
          if (!v) { if (ativo) alternarEstudo(ativo.chave) } else if (v !== ativo?.chave) alternarEstudo(v)
        }}
        className="min-h-[30px] bg-transparent text-[11.5px] font-semibold outline-none" style={{ color: ativo ? ativo.cor : TVC.textoFraco, colorScheme: "var(--mc-esquema, dark)" as never }}>
        <option value="">{rotuloVazio}</option>
        {permitidos.map((e) => {
          const soOuro = e.chave === "PremiumScanner" && !/XAU/i.test(simbolo)
          return <option key={e.chave} value={e.chave} disabled={soOuro}>{e.rotulo}{soOuro ? " (só ouro)" : ""}</option>
        })}
      </select>
    </label>
  )
}
