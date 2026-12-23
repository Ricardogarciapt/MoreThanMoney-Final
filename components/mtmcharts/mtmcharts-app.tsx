"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { ArrowLeft, Keyboard, Receipt, Table2, AlarmClock, Camera, Maximize2, Redo2, Rewind, Undo2, Settings, ArrowDownAZ, ChevronDown, Copy, Download, Pencil, Upload, Bell, Link2, Monitor, Rows2, Moon, Sun, BellRing, ChevronRight, Code2, LineChart, ListChecks, Loader2, PanelRight, MoreHorizontal, Play, Plus, Radio, Search, Star, Trash2, X, Zap, BrainCircuit, Calculator, ClipboardList, PiggyBank } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import FundedGrafico from "@/components/funded/funded-grafico"
import { RascunhoProvider } from "@/components/funded/rascunho-ordem"
import { aplicar as aplicarEstado, fotografar } from "@/lib/mtmcharts/estado"
import {
  CHAVE_LISTAS, CORES_MARCA, apagarLista, criarLista, duplicarLista, eSecao, escolherLista, exportar as exportarLista, importar, juntar,
  juntarSecao, lerListas, listaAtiva, marcar, mover as moverItem, nomeSecao, ordenar as ordenarLista, renomearLista, simbolosDe, tirar,
  vizinho, type Listas,
} from "@/lib/mtmcharts/listas"
import { usePrecos } from "@/components/funded/use-precos"
import { buscarRecentes, preBuscar } from "@/components/funded/armazem-velas"
import { ExtrasGraficoContexto } from "@/components/funded/trader-contexto"
import CartaoSinal, { digitosDe } from "./cartao-sinal"
import DefinicoesDialogo from "./definicoes-dialogo"
import FaixaRolavel from "./faixa-rolavel"
import MenuPartilha, { capturarGrafico } from "./partilha"
import { AjudaAtalhos, DisposicoesGravadas, PesquisaRapida } from "./atalhos-dialogos"
import { acaoDaTecla, definirGraficoAtivo, desenhoCopiado, eAcaoDesenho, eAcaoGrafico, haDesenhoSelecionadoNoAtivo, EVENTO_ATALHO, type Acao, type PedidoAtalho } from "@/lib/mtmcharts/atalhos"
import { CHAVE_DISPOSICAO_ATUAL, CHAVE_DISPOSICOES, aplicarDisposicao, apagarDisposicao, fotografarDisposicao, gravarDisposicao, lerDisposicoes, type Disposicao } from "@/lib/mtmcharts/disposicoes"
import { guardarDesenhos, lerDesenhos, type Desenho } from "@/lib/webtrader/desenhos"
import { pedirNegociar, traderNoGrafico, EVENTO_ESCOLHER_CONTA, type PedidoNegociar } from "@/lib/mtmcharts/eventos"
import { emitir, EVENTO_ALERTA_EM, EVENTO_ORDEM_EM, EVENTO_ABRIR_DEFINICOES, EVENTO_REMOVER_INDICADORES, EVENTO_ALERTAS_MUDARAM, EVENTO_REPLAY, type PedidoAlerta, type PedidoOrdem } from "@/lib/mtmcharts/eventos"

/** Um sinal a negociar (Tap to Trade). */
interface PedidoTap { simbolo: string; direcao: "buy" | "sell"; sl: number | null; tp: number | null }
import { ModoForcado } from "@/components/funded/modo-webtrader"
import type { SimboloFicha } from "@/components/funded/api"
import type { MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import { TIMEFRAMES, type EstadoPineGrafico, type PineNoGrafico, type TemaGrafico } from "@/components/funded/grafico-tipos"
import { URL_VELAS, deColunas } from "@/lib/webtrader/velas"
import { CONDICOES_COM_DOIS, ROTULO_CONDICAO, type CondicaoPreco } from "@/lib/mtmcharts/condicoes"
import { ESTRATEGIAS_CHARTS, tfTradingView, type SinalComum } from "@/lib/mtmcharts/estrategias"
import { OPCOES_CASA, PINE_DA_ESTRATEGIA, PREFIXO_CASA, chaveCasa, nomeCasa, webhookDaCasa } from "@/lib/mtmcharts/alerta-casa"
import { WEBHOOKS_MTM, webhookMtmGravado } from "@/lib/mtmcharts/webhooks-mtm"
import { CANAIS_OMISSAO, CHAVE_NOTIFICAR, ROTULO_CANAL, canaisDoAlerta, lerMapaCanais, type Canais } from "@/lib/mtmcharts/notificar"
import { INDICADORES, eChaveIndicador, type ChaveIndicador } from "@/lib/webtrader/indicadores"
import { CONDICOES_INDICADOR, codificarRegra, descreverRegra, lerRegra, type CondicaoIndicador } from "@/lib/mtmcharts/alerta-indicador"
import DialogoIndicadores from "./dialogo-indicadores"
import LogoMtmCharts from "./logo"
import Comparar from "./comparar"
import JanelaDados from "./janela-dados"
import LegendaEstudos, { type ItemLegenda } from "./legenda-estudos"
import { NOME_TV } from "@/lib/mtmcharts/pine-casa"
import { PainelCalculadora, PainelPlano, PainelTerminal } from "@/components/mtmcharts/paineis-ferramentas"
import { PainelDca } from "@/components/mtmcharts/painel-dca"
import { BolhasCripto, CalendarioTv, HeatmapTv, ScreenerTv } from "@/components/mtmcharts/widgets-tv"
import { semCripto } from "@/lib/ios-sem-cripto"
import { ESTUDOS_WEBTRADER } from "@/lib/scanners/estudos"
import PineAtivo from "./pine-ativo"
import DefinicoesEstudo from "./definicoes-estudo"
import AvisosAlertas from "./avisos-alertas"
import SeletorLingua from "./seletor-lingua"
import { ehAppNativaPorUA } from "@/lib/app-nativa"
import { useI18n } from "@/components/i18n-provider"
import { useTradutorGrafico, useTradutorInterface } from "@/lib/mtmcharts/traduzir-estudos"
import { EVENTO_PREFS_ESTUDOS, lerVisibilidade, visivelNoIntervalo } from "@/lib/mtmcharts/estudos-prefs"

const carregando = () => <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-[#D2A63C]" /></div>
const FundedWebtrader = dynamic(() => import("@/components/funded/funded-webtrader"), { ssr: false, loading: carregando })
const ConsolaScripts = dynamic(() => import("./consola"), { ssr: false, loading: carregando })

/**
 * MTM CHARTS — a plataforma de gráficos própria (sem TradingView pago).
 *
 * O gráfico é o do WebTrader (Lightweight Charts v5 + estudos MTM portados do Pine + indicadores +
 * desenhos). Em «Negociar» abre o WebTrader com as contas ligadas do utilizador (MTM Funded, MT5 e
 * TradeLocker do MTM Auto/T2T): desenhas a ordem no gráfico e confirmas. Em baixo, a Consola Pine.
 * À direita, como no TradingView, uma barra de ícones com separadores:
 *   · MTM Alerts — os sinais das estratégias que já chegam ao site;
 *   · Alertas — os alertas do utilizador (estratégia ou preço → app, webhook próprio ou webhook MTM);
 *   · Disparos — o registo do que disparou e o que o webhook respondeu;
 *   · Estratégias — o último sinal de cada motor neste símbolo e o JSON exacto que vai para o webhook;
 *   · Lista — símbolos favoritos com preço ao vivo.
 */

type Separador = "mtmalerts" | "alertas" | "disparos" | "estrategias" | "lista" | "dados" | "ordem" | "terminal" | "calculadora" | "plano" | "dca"

const SEPARADORES: Array<{ k: Separador; rotulo: string; Icone: typeof Bell; soAdmin?: boolean; soConta?: boolean }> = [
  // O ticket de ordem (F9) vive aqui desde 16/12 (Ricardo); só aparece com uma conta para negociar.
  { k: "ordem", rotulo: "Ordem (F9)", Icone: Receipt, soConta: true },
  { k: "lista", rotulo: "Lista de observação", Icone: ListChecks },
  { k: "alertas", rotulo: "Alertas", Icone: AlarmClock },
  { k: "mtmalerts", rotulo: "MTM Alerts", Icone: Radio },
  { k: "disparos", rotulo: "Registo de disparos", Icone: BellRing },
  { k: "dados", rotulo: "Janela de dados · calendário · screener", Icone: Table2 },
  // Mostra as rotas do webhook da casa e o JSON que lhes chega: só para admins.
  { k: "estrategias", rotulo: "Estratégias e webhooks", Icone: Zap, soAdmin: true },
  // 17/12 (Ricardo): por baixo do relâmpago, as ferramentas que viviam noutras páginas.
  { k: "terminal", rotulo: "Terminal MTM", Icone: BrainCircuit },
  { k: "calculadora", rotulo: "Calculadora de risco", Icone: Calculator },
  { k: "plano", rotulo: "Plano de trading", Icone: ClipboardList },
  { k: "dca", rotulo: "Portfólios DCA", Icone: PiggyBank },
]
const CHAVE_INDICADORES = "mtmcharts_indicadores"
const CHAVE_PINE = "mtmcharts_pine"
const CHAVE_TEMA = "mtmcharts_tema"
const CHAVE_LAYOUT = "mtmcharts_layout"
const CHAVE_EXTRAS = "mtmcharts_extras"
const CHAVE_ORDEM_PAINEL = "mtmcharts_ordem_painel"
// v2 (16/12, Ricardo): cada gráfico do layout rola e tem o seu ativo; sincronizar é opção, não omissão.
const CHAVE_SINC = "mtmcharts_sinc_v2"

/**
 * TIPOS DE LAYOUT (16/12, como o TradingView): de 1 a 9 gráficos, com as disposições dele. Cada
 * disposição é um grid-template-areas: as letras a…i são os gráficos 1…9 (a = o principal).
 * No telemóvel os gráficos ficam um por baixo do outro, com deslize.
 */
type Layout = string
const DISPOSICOES: Record<number, string[][]> = {
  1: [["a"]],
  2: [["a b"], ["a", "b"]],
  3: [["a b c"], ["a", "b", "c"], ["a b", "a c"], ["a c", "b c"], ["a a", "b c"], ["a b", "c c"]],
  4: [["a b", "c d"], ["a", "b", "c", "d"], ["a b c d"], ["a b", "a c", "a d"], ["b a", "c a", "d a"], ["a a a", "b c d"], ["b c d", "a a a"], ["a b d", "a c d"], ["a a b", "a a c", "a a d"], ["a b", "a c", "d d"]],
  5: [["a a a a", "b c d e"], ["a b c d e"], ["a", "b", "c", "d", "e"], ["a b", "a c", "a d", "a e"], ["b a", "c a", "d a", "e a"], ["a a b b c c", "d d d e e e"], ["a a a b b b", "c c d d e e"], ["b c d e", "a a a a"], ["a b c", "a d e"], ["a b e", "c d e"]],
  6: [["a b c", "d e f"], ["a b c d e f"], ["a", "b", "c", "d", "e", "f"], ["a b", "c d", "e f"], ["a a b b c c", "d d d e e f"], ["a a b b c c", "d d e e f f"]],
  7: [["a b c d", "e f g g"], ["a b c d e f g"], ["a b", "a c", "a d", "a e", "a f", "a g"]],
  8: [["a b c d", "e f g h"], ["a b", "c d", "e f", "g h"], ["a b c d e f g h"], ["a", "b", "c", "d", "e", "f", "g", "h"]],
  9: [["a b c", "d e f", "g h i"], ["a b c d e", "f g h i i"], ["a b c d e f g h i"], ["a", "b", "c", "d", "e", "f", "g", "h", "i"]],
}
const LETRAS = "abcdefghi"
const chaveLayout = (n: number, i: number) => (i === 0 ? String(n) : `${n}.${i}`)
function disposicaoDe(k: Layout): { n: number; linhas: string[] } {
  const [a, b] = String(k).split(".")
  const n = Number(a)
  const lista = DISPOSICOES[n]
  if (!lista) return { n: 1, linhas: ["a"] }
  // chaves antigas (2h, 2v, 4)
  if (k === "2h") return { n: 2, linhas: DISPOSICOES[2][0] }
  if (k === "2v") return { n: 2, linhas: DISPOSICOES[2][1] }
  return { n, linhas: lista[Number(b ?? 0)] ?? lista[0] }
}
function estiloGrelha(linhas: string[]): React.CSSProperties {
  const cols = linhas[0].split(" ").length
  return {
    ["--mc-areas" as string]: linhas.map((l) => `"${l.split(" ").map((x) => `c${LETRAS.indexOf(x)}`).join(" ")}"`).join(" "),
    ["--mc-cols" as string]: `repeat(${cols}, minmax(0, 1fr))`,
    ["--mc-rows" as string]: `repeat(${linhas.length}, minmax(0, 1fr))`,
  }
}
/** O ícone da disposição (rectângulos desenhados a partir das áreas). */
function IconeLayout({ linhas, className }: { linhas: string[]; className?: string }) {
  const R = linhas.length, C = linhas[0].split(" ").length
  const W = 20, H = 16
  const caixas: Array<[number, number, number, number]> = []
  for (const L of LETRAS) {
    let r0 = 99, r1 = -1, c0 = 99, c1 = -1
    linhas.forEach((l, r) => l.split(" ").forEach((x, c) => { if (x === L) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c) } }))
    if (r1 >= 0) caixas.push([c0 * W / C, r0 * H / R, (c1 - c0 + 1) * W / C, (r1 - r0 + 1) * H / R])
  }
  return (
    <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className={className ?? "h-4 w-5"} fill="none" stroke="currentColor" strokeWidth={1.2} aria-hidden>
      {caixas.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={1.2} />)}
    </svg>
  )
}
const EXTRAS_OMISSAO = ["EURUSD", "NAS100", "BTCUSD", "GBPUSD", "US30", "ETHUSD", "USDJPY", "XAGUSD"]

/**
 * Tema dinâmico: «auto» segue o sistema (e muda ao vivo quando o telemóvel/computador muda), ou
 * escolhe-se escuro/claro. As cores vivem em variáveis CSS (--mc-*) que o gráfico partilhado também
 * lê; fora do /mtmcharts essas variáveis não existem e tudo fica no escuro de sempre.
 */
type PreferenciaTema = "auto" | TemaGrafico
const VARS_TEMA: Record<TemaGrafico, Record<string, string>> = {
  escuro: {
    "--mc-fundo": "#131722", "--mc-fundo2": "#0d0f14", "--mc-painel": "#1E222D", "--mc-borda": "#2A2E39",
    "--mc-hover": "#2A2E39", "--mc-subtil": "rgba(255,255,255,0.03)", "--mc-texto": "#D1D4DC", "--mc-medio": "#B2B5BE",
    "--mc-fraco": "#787B86", "--mc-forte": "#FFFFFF", "--mc-ouro": "#E9C46A", "--mc-esquema": "dark",
  },
  claro: {
    "--mc-fundo": "#FFFFFF", "--mc-fundo2": "#F8F9FD", "--mc-painel": "#FFFFFF", "--mc-borda": "#E0E3EB",
    "--mc-hover": "#F0F3FA", "--mc-subtil": "rgba(19,23,34,0.03)", "--mc-texto": "#131722", "--mc-medio": "#434651",
    "--mc-fraco": "#787B86", "--mc-forte": "#000000", "--mc-ouro": "#9A7420", "--mc-esquema": "light",
  },
}
const ICONE_TEMA = { auto: Monitor, escuro: Moon, claro: Sun } as const
const ROTULO_TEMA = { auto: "Tema: automático (segue o sistema)", escuro: "Tema: escuro", claro: "Tema: claro" } as const

const TFS_ALERTA = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"]

interface AlertaUI {
  id: string; nome: string; simbolo: string; tf: string; tipo: "estrategia" | "preco"; estrategia: string | null
  condicao: string | null; preco: number | null; preco2?: number | null; expira_em?: string | null; destino: "app" | "url" | "mtm"; webhook_url: string | null
  mensagem: string | null; ativo: boolean; uma_vez: boolean; casa?: boolean; meu?: boolean; ultimo_disparo_em: string | null; ultima_avaliacao_em: string | null; erro: string | null
}
interface DisparoUI { id: string; alerta_id: string; simbolo: string; tf: string; direcao: string | null; corpo: Record<string, unknown>; destino: string; webhook_estado: number | null; webhook_resposta: string | null; em: string }
interface MtmAlertUI { id: string; ticker: string | null; direction: string; entry: number | null; stopLoss: number | null; takeProfits: number[]; strategy: string | null; alertName: string | null; timeframe: string | null; createdAt: string; tradeStatus: string | null }

const quando = (iso: string | null | undefined) => {
  if (!iso) return "—"
  const d = new Date(iso)
  return d.toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

async function json<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error || `Erro ${r.status}`)
  return j as T
}

/**
 * O espaço de trabalho vive na CONTA (lib/mtmcharts/estado.ts): ao abrir, o que está guardado na conta
 * passa para o browser antes de o gráfico ler; depois, de 4 em 4 s (e ao sair da página), o que mudou
 * — desenhos, indicadores, disposição, tema, temporalidades — volta para a conta.
 */
/** emApp: o MTM Charts no lugar do WebTrader dentro das apps (/webtrader e o separador da app-mobile). */
/**
 * A ficha de um símbolo, com reserva para os pares em USDT dos alertas (SOLUSDT, JUPUSDT…), que não
 * estão no catálogo: usa-se a ficha do par em USD (SOLUSD) com o nome pedido — as velas e o preço
 * vêm da Binance pelo próprio nome. Sem isto o gráfico ficava preso no ativo anterior (19/12, Ricardo).
 */
async function fichaComReserva(simbolo: string): Promise<SimboloFicha | null> {
  const f = await fichaDe(simbolo)
  if (f) return f
  const sym = simbolo.toUpperCase()
  const m = sym.match(/^([A-Z0-9]{2,10})USDT$/)
  const usd = m ? await fichaDe(`${m[1]}USD`).catch(() => null) : null
  if (usd) {
    const f2 = { ...usd, symbol: sym, nome: usd.nome ?? sym }
    FICHAS.set(f2.symbol, f2)
    return f2
  }
  return fichaExterna(sym)
}

/**
 * Ficha de um ativo fora do nosso catálogo (19/12, Ricardo: «todos os ativos disponíveis»): só
 * análise. Os dígitos tiram-se do último fecho; o resto são valores neutros (não se negocia).
 */
async function fichaExterna(sym: string): Promise<SimboloFicha | null> {
  const d = await fetch(`/api/mtmfunded/simulado/velas?symbol=${encodeURIComponent(sym)}&tf=D1&limit=20`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  const velas = (d?.velas ?? []) as Array<{ c: number }>
  const c = velas.length ? Number(velas[velas.length - 1].c) : NaN
  if (!(c > 0)) return null
  const digits = c >= 1000 ? 2 : c >= 10 ? 2 : c >= 1 ? 4 : c >= 0.01 ? 5 : 8
  const t = sym.replace(/^YF:/, "")
  const classe: SimboloFicha["classe"] = /USDT$|-USD$/.test(t) ? "cripto" : /=X$/.test(t) ? "forex" : t.startsWith("^") ? "indice" : /=F$/.test(t) ? "commodity" : "acao"
  const f: SimboloFicha = {
    symbol: sym, nome: t, classe, digits, contract_size: 1, pip_size: Math.pow(10, -digits), spread_pontos: 0, comissao_lote: 0,
    volume_min: 0.01, volume_step: 0.01, volume_max: 100, alavancagem_max: 1,
  }
  FICHAS.set(sym, f)
  return f
}

export default function MtmChartsApp(props: { simboloInicial: string; tfInicial: string; emApp?: boolean; altura?: string }) {
  const { user, isLoading } = useAuth()
  const { lang } = useI18n()
  useTradutorGrafico(lang)
  useTradutorInterface(lang)
  const [pronto, setPronto] = useState(false)
  const ultimo = useRef<string>("")
  useEffect(() => {
    if (isLoading) return
    if (!user) { setPronto(true); return }
    let vivo = true
    fetch("/api/mtmcharts/estado", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { dados?: Record<string, string> } | null) => {
        if (!vivo) return
        const dados = d?.dados ?? {}
        if (Object.keys(dados).length) { aplicarEstado(localStorage, dados); ultimo.current = JSON.stringify(fotografar(localStorage)) }
      })
      .catch(() => { /* sem rede: fica o que está no browser */ })
      .finally(() => vivo && setPronto(true))
    return () => { vivo = false }
  }, [user, isLoading])
  useEffect(() => {
    if (!pronto || !user) return
    const gravar = (sair = false) => {
      let txt = ""
      try { txt = JSON.stringify(fotografar(localStorage)) } catch { return }
      if (txt === ultimo.current) return
      ultimo.current = txt
      fetch("/api/mtmcharts/estado", { method: "PUT", headers: { "Content-Type": "application/json" }, body: `{"dados":${txt}}`, keepalive: sair && txt.length < 60_000 })
        .catch(() => { ultimo.current = "" })
    }
    const t = window.setInterval(() => gravar(), 4000)
    const escondida = () => { if (document.visibilityState === "hidden") gravar(true) }
    document.addEventListener("visibilitychange", escondida)
    const sair = () => gravar(true)
    window.addEventListener("pagehide", sair)
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", escondida); window.removeEventListener("pagehide", sair); gravar() }
  }, [pronto, user])
  if (!pronto) return <div className="flex h-[100dvh] items-center justify-center bg-[#131722]"><Loader2 className="h-5 w-5 animate-spin text-[#D2A63C]" /></div>
  return <ModoForcado.Provider value="pro"><MtmChartsInterno {...props} /></ModoForcado.Provider>
}

function MtmChartsInterno({ simboloInicial, tfInicial, emApp = false, altura }: { simboloInicial: string; tfInicial: string; emApp?: boolean; altura?: string }) {
  const { user, isLoading, logout } = useAuth()
  const eAdminUI = user?.user_type === "admin"
  // Dentro das cascas nativas há barra de separadores: a seta de voltar só confundia.
  const [nativa, setNativa] = useState(false)
  useEffect(() => { setNativa(ehAppNativaPorUA(navigator.userAgent)) }, [])
  const [simbolo, setSimbolo] = useState(simboloInicial)
  const [layout, setLayout] = useState<Layout>("1")
  const [extras, setExtras] = useState<string[]>(EXTRAS_OMISSAO)
  const [ativa, setAtiva] = useState(0)
  // Sincronização entre gráficos (TradingView): mira sempre; tempo e símbolo à escolha.
  const [sinc, setSinc] = useState<{ tempo: boolean; simbolo: boolean }>({ tempo: false, simbolo: false })
  const disp = disposicaoDe(layout)
  const nCelulas = disp.n
  const [menuLayout, setMenuLayout] = useState(false)
  // Telemóvel: o que não cabe na barra de cima vai para o menu «⋯» (17/12, Ricardo).
  const [menuMais, setMenuMais] = useState(false)
  const celAtiva = ativa < nCelulas ? ativa : 0
  const simboloAtivo = celAtiva === 0 ? simbolo : extras[celAtiva - 1] ?? simbolo
  const escolherSimbolo = useCallback((s: string) => {
    const S = s.toUpperCase()
    if (sinc.simbolo || celAtiva === 0) setSimbolo(S)
    if (sinc.simbolo) { setExtras((e) => { const n = e.map(() => S); try { localStorage.setItem(CHAVE_EXTRAS, JSON.stringify(n)) } catch { /* ok */ } return n }); return }
    if (celAtiva > 0) setExtras((e) => { const n = [...e]; n[celAtiva - 1] = S; try { localStorage.setItem(CHAVE_EXTRAS, JSON.stringify(n)) } catch { /* ok */ } return n })
  }, [celAtiva, sinc.simbolo])
  const mudarLayout = (l: Layout) => { setLayout(l); setAtiva(0); try { localStorage.setItem(CHAVE_LAYOUT, l) } catch { /* ok */ } }
  const mudarSinc = (k: "tempo" | "simbolo") => setSinc((v) => { const n = { ...v, [k]: !v[k] }; try { localStorage.setItem(CHAVE_SINC, JSON.stringify(n)) } catch { /* ok */ } return n })
  useEffect(() => {
    try { const v = localStorage.getItem(CHAVE_LAYOUT); if (v && /^[1-9](\.\d+)?$|^2h$|^2v$/.test(v)) setLayout(v) } catch { /* ok */ }
    try { const v = JSON.parse(localStorage.getItem(CHAVE_EXTRAS) || "null"); if (Array.isArray(v) && v.every((x) => typeof x === "string")) setExtras([...v, ...EXTRAS_OMISSAO.slice(v.length)].slice(0, 8)) } catch { /* ok */ }
    try { const v = JSON.parse(localStorage.getItem(CHAVE_SINC) || "null"); if (v && typeof v === "object") setSinc({ tempo: v.tempo === true, simbolo: v.simbolo === true }) } catch { /* ok */ }
  }, [])
  // Gráficos vivos por célula: a mira e o intervalo de tempo de um repetem-se nos outros.
  const graficos = useRef<Array<{ chart: any; serie: any } | null>>(Array(9).fill(null))
  const [versaoGraficos, setVersaoGraficos] = useState(0)
  const registarGrafico = useCallback((i: number) => (chart: any | null, serie: any | null) => {
    graficos.current[i] = chart ? { chart, serie } : null
    setVersaoGraficos((v) => v + 1)
  }, [])
  const registos = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => registarGrafico(i)), [registarGrafico])
  useEffect(() => {
    if (nCelulas < 2) return
    const vivos = graficos.current.slice(0, nCelulas).map((g, i) => ({ g, i })).filter((x) => x.g) as Array<{ g: { chart: any; serie: any }; i: number }>
    if (vivos.length < 2) return
    let aSincronizar = false
    const desligar: Array<() => void> = []
    for (const { g, i } of vivos) {
      const mira = (p: any) => {
        if (aSincronizar) return
        aSincronizar = true
        for (const o of vivos) {
          if (o.i === i) continue
          try {
            if (p?.time == null) { o.g.chart.clearCrosshairPosition(); continue }
            const idx = o.g.chart.timeScale().timeToIndex?.(p.time, true)
            const d = idx == null ? null : o.g.serie.dataByIndex?.(idx, -1)
            const preco = d?.close ?? d?.value
            if (preco != null) o.g.chart.setCrosshairPosition(preco, d.time ?? p.time, o.g.serie)
            else o.g.chart.clearCrosshairPosition()
          } catch { /* gráfico a mudar */ }
        }
        aSincronizar = false
      }
      const tempo = (r: any) => {
        if (aSincronizar || !r || !sinc.tempo) return
        aSincronizar = true
        for (const o of vivos) { if (o.i !== i) { try { o.g.chart.timeScale().setVisibleRange(r) } catch { /* sem velas nesse intervalo */ } } }
        aSincronizar = false
      }
      g.chart.subscribeCrosshairMove(mira)
      g.chart.timeScale().subscribeVisibleTimeRangeChange(tempo)
      desligar.push(() => { try { g.chart.unsubscribeCrosshairMove(mira); g.chart.timeScale().unsubscribeVisibleTimeRangeChange(tempo) } catch { /* removido */ } })
    }
    return () => desligar.forEach((f) => f())
  }, [nCelulas, versaoGraficos, sinc.tempo])
  const [ficha, setFicha] = useState<SimboloFicha | null>(null)
  const [erroFicha, setErroFicha] = useState<string | null>(null)
  const [sep, setSep] = useState<Separador>("lista")
  const [painelAberto, setPainelAberto] = useState(true)
  const [listas, setListas] = useState<Listas>(() => lerListas(null))
  const lista = useMemo(() => simbolosDe(listaAtiva(listas)), [listas])
  const [defsAbertas, setDefsAbertas] = useState<false | string>(false)
  const [pedidoAlerta, setPedidoAlerta] = useState<{ preco: number; n: number; indicador?: ChaveIndicador; casa?: string } | null>(null)
  const [partilhaAberta, setPartilhaAberta] = useState(false)
  const [avisoPartilha, setAvisoPartilha] = useState<string | null>(null)
  const [consolaAberta, setConsolaAberta] = useState(false)
  // Barra de cima única, como a do TradingView: as temporalidades e o tipo do gráfico principal entram aqui.
  const [slotBarra, setSlotBarra] = useState<HTMLElement | null>(null)
  const [slotConta, setSlotConta] = useState<HTMLElement | null>(null)
  const [slotOrdem, setSlotOrdem] = useState<HTMLElement | null>(null)
  const [ordemDisponivel, setOrdemDisponivel] = useState(false)
  // 17/12 (Ricardo): cada pessoa organiza os ícones da barra lateral arrastando-os. A ordem vai na
  // chave sincronizada da conta; separadores novos que ainda não estão na ordem ficam no sítio de origem.
  const [ordemSeps, setOrdemSeps] = useState<Separador[]>([])
  const [subDados, setSubDados] = useState<"dados" | "calendario" | "screener" | "heatmap" | "bolhas">("dados")
  const arrastado = useRef<Separador | null>(null)
  const [alvoArrasto, setAlvoArrasto] = useState<Separador | null>(null)
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(CHAVE_ORDEM_PAINEL) || "null"); if (Array.isArray(v)) setOrdemSeps(v.filter((x): x is Separador => SEPARADORES.some((s) => s.k === x))) } catch { /* ok */ }
  }, [])
  const seps = useMemo(() => {
    const vis = SEPARADORES.filter((x) => (!x.soAdmin || eAdminUI) && (!x.soConta || ordemDisponivel))
    if (!ordemSeps.length) return vis
    const pos = (k: Separador) => { const i = ordemSeps.indexOf(k); return i < 0 ? SEPARADORES.findIndex((s) => s.k === k) - 0.5 : i }
    return [...vis].sort((a, b) => pos(a.k) - pos(b.k))
  }, [ordemSeps, eAdminUI, ordemDisponivel])
  const moverSep = (de: Separador, para: Separador) => {
    if (de === para) return
    const todos = (() => { const base = SEPARADORES.map((s) => s.k); const pos = (k: Separador) => { const i = ordemSeps.indexOf(k); return i < 0 ? base.indexOf(k) - 0.5 : i }; return [...base].sort((a, b) => pos(a) - pos(b)) })()
    const sem = todos.filter((k) => k !== de)
    const i = sem.indexOf(para)
    const depois = todos.indexOf(de) < todos.indexOf(para)
    sem.splice(depois ? i + 1 : i, 0, de)
    setOrdemSeps(sem)
    try { localStorage.setItem(CHAVE_ORDEM_PAINEL, JSON.stringify(sem)) } catch { /* ok */ }
  }
  // Painel lateral e consola com tamanho à escolha (arrastar a aresta), guardado na conta.
  const [larguraPainel, setLarguraPainel] = useState(340)
  // Recolhido: fica só a barra de ícones (como no TradingView); clicar no ícone ativo recolhe/abre.
  const [recolhido, setRecolhido] = useState(false)
  const gravarTamanho = (k: string, v: unknown) => {
    try {
      const o = JSON.parse(localStorage.getItem("mtmcharts_tamanhos") || "{}") || {}
      o[k] = v; localStorage.setItem("mtmcharts_tamanhos", JSON.stringify(o))
    } catch { /* ok */ }
  }
  // No telemóvel o painel lembra-se à parte (chave recolhidoTlm) e começa RECOLHIDO, para o gráfico
  // ocupar o ecrã como no WebTrader; no computador fica como estava (17/12, Ricardo).
  const chaveRecolhido = () => (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "recolhidoTlm" : "recolhido")
  const recolher = (v: boolean) => { setRecolhido(v); gravarTamanho(chaveRecolhido(), v) }
  const abrirSep = (k: Separador) => { setPainelAberto(true); setRecolhido(false); gravarTamanho(chaveRecolhido(), false); setSep(k) }
  const [alturaConsola, setAlturaConsola] = useState(320)
  // Telemóvel: o painel é uma folha de baixo que se arrasta pela pega (altura) e se desliza para os
  // lados (muda de separador), como os painéis da app do TradingView.
  const [altPainelMovel, setAltPainelMovel] = useState(42)
  const toqueSep = useRef<{ x: number; y: number } | null>(null)
  const arrastarFolha = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const y0 = e.clientY, base = altPainelMovel
    let ultimo = base
    const mexer = (ev: PointerEvent) => {
      ultimo = Math.min(85, Math.max(12, base - ((ev.clientY - y0) / window.innerHeight) * 100))
      setAltPainelMovel(ultimo)
    }
    const largar = () => {
      window.removeEventListener("pointermove", mexer); window.removeEventListener("pointerup", largar)
      // Encaixa como uma folha: pequena, meio ou quase inteira; abaixo de 15 % fecha.
      if (ultimo < 15) { recolher(true); setAltPainelMovel(42); return }
      setAltPainelMovel([25, 42, 70, 85].reduce((a, b) => (Math.abs(b - ultimo) < Math.abs(a - ultimo) ? b : a)))
    }
    window.addEventListener("pointermove", mexer); window.addEventListener("pointerup", largar)
  }
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("mtmcharts_tamanhos") || "null")
      if (v && Number.isFinite(v.painel)) setLarguraPainel(Math.min(720, Math.max(260, v.painel)))
      if (v && Number.isFinite(v.consola)) setAlturaConsola(Math.min(900, Math.max(160, v.consola)))
      const r = v?.[chaveRecolhido()]
      if (typeof r === "boolean") setRecolhido(r)
      else if (chaveRecolhido() === "recolhidoTlm") setRecolhido(true)
    } catch { /* ok */ }
  }, [])
  const arrastarAresta = (eixo: "x" | "y") => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const inicio = eixo === "x" ? e.clientX : e.clientY
    // Recolhido, a aresta abre o painel ao arrastar para a esquerda (parte da largura da barra de ícones).
    const base = eixo === "x" ? (recolhido ? 48 : larguraPainel) : alturaConsola
    let ultimo = base
    let mexeu = false
    const mexer = (ev: PointerEvent) => {
      const d = (eixo === "x" ? ev.clientX : ev.clientY) - inicio
      if (Math.abs(d) > 3) mexeu = true
      if (eixo === "x") {
        const bruto = base - d
        // Abaixo de 180 px recolhe (fica a barra de ícones); acima abre com o mínimo de 260.
        if (bruto < 180) { if (!recolhido) setRecolhido(true); ultimo = -1; return }
        if (recolhido) setRecolhido(false)
        ultimo = Math.min(720, Math.max(260, bruto)); setLarguraPainel(ultimo)
      } else {
        ultimo = Math.min(window.innerHeight - 200, Math.max(160, base - d)); setAlturaConsola(ultimo)
      }
    }
    const largar = () => {
      window.removeEventListener("pointermove", mexer); window.removeEventListener("pointerup", largar); window.removeEventListener("pointercancel", largar)
      if (eixo === "x") {
        if (!mexeu) { recolher(!recolhido); return }   // toque simples na pega = recolher/abrir
        if (ultimo < 0) { recolher(true); return }
        recolher(false); gravarTamanho("painel", ultimo); return
      }
      gravarTamanho("consola", ultimo)
    }
    window.addEventListener("pointermove", mexer); window.addEventListener("pointerup", largar); window.addEventListener("pointercancel", largar)
  }
  const [prefTema, setPrefTema] = useState<PreferenciaTema>("auto")
  const [sistemaClaro, setSistemaClaro] = useState(false)
  useEffect(() => {
    const g = localStorage.getItem(CHAVE_TEMA)
    if (g === "auto" || g === "escuro" || g === "claro") setPrefTema(g)
    const mq = window.matchMedia("(prefers-color-scheme: light)")
    setSistemaClaro(mq.matches)
    const ouvir = (e: MediaQueryListEvent) => setSistemaClaro(e.matches)
    mq.addEventListener("change", ouvir)
    return () => mq.removeEventListener("change", ouvir)
  }, [])
  const tema: TemaGrafico = prefTema === "auto" ? (sistemaClaro ? "claro" : "escuro") : prefTema
  const mudarTema = useCallback(() => {
    setPrefTema((p) => {
      const n: PreferenciaTema = p === "auto" ? "escuro" : p === "escuro" ? "claro" : "auto"
      try { localStorage.setItem(CHAVE_TEMA, n) } catch { /* modo privado */ }
      return n
    })
  }, [])
  const IconeTema = ICONE_TEMA[prefTema]
  const [dialogoIndicadores, setDialogoIndicadores] = useState(false)
  const [indicadores, setIndicadores] = useState<ChaveIndicador[]>([])
  // Várias estratégias ao mesmo tempo (16/12, pedido do Ricardo); undefined = o gráfico lê as guardadas.
  const [estrategias, setEstrategias] = useState<string[] | undefined>(undefined)
  // Script Pine no gráfico (motor MTM): da consola (com o código) ou do menu (só o id, corre no servidor).
  const [pine, setPine] = useState<PineNoGrafico | null>(null)
  // Estudos ocultos (o olho da legenda, como no TradingView): continuam na legenda, saem do desenho.
  const [ocultos, setOcultos] = useState<string[]>([])
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem("mtmcharts_ocultos") || "[]"); if (Array.isArray(v)) setOcultos(v.filter((x) => typeof x === "string")) } catch { /* ok */ } }, [])
  const alternarOculto = (id: string) => setOcultos((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; try { localStorage.setItem("mtmcharts_ocultos", JSON.stringify(n)) } catch { /* ok */ } return n })
  const [estadoPine, setEstadoPine] = useState<EstadoPineGrafico | null>(null)
  const porPine = (p: PineNoGrafico | null) => {
    setPine(p)
    try {
      if (p?.scriptId && !p.codigo) localStorage.setItem(CHAVE_PINE, JSON.stringify({ chave: p.chave, nome: p.nome, scriptId: p.scriptId, inputs: p.inputs }))
      else localStorage.removeItem(CHAVE_PINE)
    } catch { /* ok */ }
  }

  useEffect(() => {
    setListas(lerListas(localStorage))
    try { const v = JSON.parse(localStorage.getItem(CHAVE_INDICADORES) || "null"); if (Array.isArray(v)) setIndicadores(v.filter((c) => typeof c === "string" && eChaveIndicador(c))) } catch { /* omissão */ }
    try { const v = JSON.parse(localStorage.getItem(CHAVE_PINE) || "null"); if (v?.scriptId) setPine(v) } catch { /* omissão */ }
  }, [])
  const gravarListas = (l: Listas) => { setListas(l); try { localStorage.setItem(CHAVE_LISTAS, JSON.stringify(l)) } catch { /* ok */ } }
  const gravarIndicadores = (l: ChaveIndicador[]) => { setIndicadores(l); try { localStorage.setItem(CHAVE_INDICADORES, JSON.stringify(l)) } catch { /* ok */ } }
  // Visibilidade nos intervalos (menu ⋯ da legenda): o intervalo do gráfico principal lê-se do
  // armazém do gráfico; a lista de preferências muda por evento.
  const [tfAtual, setTfAtual] = useState<string | null>(null)
  const [visTf, setVisTf] = useState<Record<string, string[]>>({})
  useEffect(() => {
    const lerTf = () => { try { const v = JSON.parse(localStorage.getItem("mtmfunded_tfmtmcharts") || "null"); setTfAtual(typeof v === "string" ? v : null) } catch { setTfAtual(null) } }
    const lerVis = () => setVisTf(lerVisibilidade())
    lerTf(); lerVis()
    const id = setInterval(lerTf, 1000)
    window.addEventListener(EVENTO_PREFS_ESTUDOS, lerVis)
    return () => { clearInterval(id); window.removeEventListener(EVENTO_PREFS_ESTUDOS, lerVis) }
  }, [])
  const indVisiveis = useMemo(() => indicadores.filter((c) => !ocultos.includes(`ind:${c}`) && visivelNoIntervalo(visTf, `ind:${c}`, tfAtual)), [indicadores, ocultos, visTf, tfAtual])
  const estVisiveis = useMemo(() => estrategias?.filter((c) => !ocultos.includes(`est:${c}`) && visivelNoIntervalo(visTf, `est:${c}`, tfAtual)), [estrategias, ocultos, visTf, tfAtual])
  const [defEstudo, setDefEstudo] = useState<ItemLegenda | null>(null)
  const pineVisivel = pine && !ocultos.includes("pine") ? pine : null
  // O gráfico devolve a lista que desenha; as ocultas não vão nela, por isso juntam-se de volta.
  const itensLegenda = useMemo<ItemLegenda[]>(() => [
    ...(estrategias ?? []).map((c) => {
      const e = ESTUDOS_WEBTRADER.find((x) => x.chave === c)
      return { id: `est:${c}`, tipo: "est" as const, nome: NOME_TV[c] ?? e?.rotulo ?? c, cor: e?.cor ?? "#D2A63C", oculto: ocultos.includes(`est:${c}`) }
    }),
    ...indicadores.map((c) => {
      const d = INDICADORES.find((x) => x.chave === c)
      return { id: `ind:${c}`, tipo: "ind" as const, nome: d?.nome ?? c, cor: d?.cor ?? "#888", oculto: ocultos.includes(`ind:${c}`), descricao: d?.descricao }
    }),
    ...(pine ? [{ id: "pine", tipo: "pine" as const, nome: pine.nome, cor: "#D2A63C", oculto: ocultos.includes("pine") }] : []),
  ], [estrategias, indicadores, pine, ocultos])
  // Terminal MTM (17/12, Ricardo): a leitura faz-se com o Momentum by MTM em H4 no gráfico principal.
  const [pedidoTf, setPedidoTf] = useState<{ tf: string; n: number } | null>(null)
  const momentumH4 = useCallback(() => {
    setAtiva(0)
    setEstrategias((l) => ((l ?? []).includes("Momentum") ? l : [...(l ?? []), "Momentum"]))
    setOcultos((l) => (l.includes("est:Momentum") ? l.filter((x) => x !== "est:Momentum") : l))
    setPedidoTf({ tf: "H4", n: Date.now() })
  }, [])
  const aoMudarEstrategias = useCallback((l: string[] | undefined) => setEstrategias((prev) => {
    if (!l) return l
    const escondidas = (prev ?? []).filter((x) => !l.includes(x) && ocultos.includes(`est:${x}`))
    return [...l, ...escondidas]
  }), [ocultos])
  /**
   * Tap to Trade (16/12): um sinal → o ativo dele no gráfico e o rascunho da ordem preenchido (lado,
   * SL, TP) na conta aberta — o ticket abre à direita. Sem conta aberta, abre o seletor de contas e
   * o pedido aplica-se quando a pessoa escolher uma. Nada se envia sem confirmar.
   */
  const negociarNoGrafico = (p: PedidoNegociar) => {
    setSimbolo(p.simbolo.toUpperCase())
    setAtiva(0)
    pedirNegociar(p)
    if (!traderNoGrafico()) emitir(EVENTO_ESCOLHER_CONTA)
  }
  const negociarRef = useRef(negociarNoGrafico)
  negociarRef.current = negociarNoGrafico
  const tapToTrade = (p: PedidoTap) => negociarNoGrafico({ simbolo: p.simbolo, direcao: p.direcao, sl: p.sl, tp: p.tp, origem: "scanner" })

  // Botão direito do gráfico (16/12): alerta no preço, ordem no preço, definições, limpar indicadores.
  useEffect(() => {
    const alerta = (e: Event) => {
      const d = (e as CustomEvent<PedidoAlerta>).detail
      if (!d) return
      abrirSep("alertas"); setPedidoAlerta({ preco: d.preco, n: Date.now() })
    }
    // Botão direito → ordem num gráfico sem conta (outra célula, ou «só análise»): passa para o principal.
    const ordem = (e: Event) => {
      const d = (e as CustomEvent<PedidoOrdem>).detail
      if (!d) return
      negociarRef.current({ simbolo: d.simbolo, direcao: d.direcao, entrada: d.entrada, origem: "manual" })
    }
    const defs = (e: Event) => { const d = (e as CustomEvent<string | undefined>).detail; setDefsAbertas(typeof d === "string" ? d : "grafico") }
    const limpar = () => { gravarIndicadores([]); setEstrategias([]) }
    window.addEventListener(EVENTO_ALERTA_EM, alerta)
    window.addEventListener(EVENTO_ORDEM_EM, ordem)
    window.addEventListener(EVENTO_ABRIR_DEFINICOES, defs)
    window.addEventListener(EVENTO_REMOVER_INDICADORES, limpar)
    return () => {
      window.removeEventListener(EVENTO_ALERTA_EM, alerta)
      window.removeEventListener(EVENTO_ORDEM_EM, ordem)
      window.removeEventListener(EVENTO_ABRIR_DEFINICOES, defs)
      window.removeEventListener(EVENTO_REMOVER_INDICADORES, limpar)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Link de partilha (/g/<slug> → /mtmcharts?partilha=<slug>): abre o símbolo e junta os desenhos.
  useEffect(() => {
    let slug: string | null = null
    try { slug = new URL(window.location.href).searchParams.get("partilha") } catch { /* ok */ }
    if (!slug) return
    fetch(`/api/mtmcharts/partilhas/${encodeURIComponent(slug)}`).then((r) => (r.ok ? r.json() : null)).then((p: { simbolo: string; tf: string | null; desenhos: Desenho[]; autor: string | null } | null) => {
      if (!p) { setAvisoPartilha("Esta partilha já não existe."); return }
      const meus = lerDesenhos(p.simbolo)
      const ids = new Set(meus.map((d) => d.id))
      const novos = (p.desenhos ?? []).map((d) => (ids.has(d.id) ? { ...d, id: `${d.id}-${slug}` } : d)).map((d) => ({ ...d, grupo: `Partilha ${slug}` }) as Desenho)
      guardarDesenhos(p.simbolo, [...meus.filter((d) => !d.id.endsWith(`-${slug}`) && (d as { grupo?: string }).grupo !== `Partilha ${slug}`), ...novos])
      if (p.tf) { try { localStorage.setItem("mtmfunded_tfmtmcharts", JSON.stringify(p.tf)) } catch { /* ok */ } }
      setSimbolo(p.simbolo.toUpperCase())
      window.dispatchEvent(new StorageEvent("storage", { key: `mtm_desenhos:${p.simbolo}` }))
      setAvisoPartilha(`Análise de ${p.autor ?? "um membro"} aberta: ${novos.length} desenho${novos.length === 1 ? "" : "s"} na pasta «Partilha ${slug}».`)
      try { const u = new URL(window.location.href); u.searchParams.delete("partilha"); window.history.replaceState(null, "", u.toString()) } catch { /* ok */ }
    }).catch(() => setAvisoPartilha("Não deu para abrir a partilha."))
  }, [])

  // Ficha do símbolo (dígitos, classe…) — o gráfico precisa dela.
  useEffect(() => {
    let vivo = true
    setErroFicha(null)
    const emCache = FICHAS.get(simbolo)
    if (emCache) setFicha(emCache)
    else fichaComReserva(simbolo)
      .then((f) => { if (!vivo) return; if (f) setFicha(f); else { setFicha(null); setErroFicha(`${simbolo} não está no catálogo.`) } })
      .catch(() => vivo && setErroFicha("Não foi possível ler o símbolo."))
    try {
      const u = new URL(window.location.href)
      u.searchParams.set("symbol", simbolo)
      window.history.replaceState(null, "", u.toString())
    } catch { /* ok */ }
    return () => { vivo = false }
  }, [simbolo])

  // ── ATALHOS DE TECLADO DO TRADINGVIEW (17/12, pedido do Ricardo: «todos, o Espaço e os outros») ──
  // Um só ouvinte traduz a tecla (lib/mtmcharts/atalhos.ts). As ações da app tratam-se aqui; as do
  // gráfico e dos desenhos vão por EVENTO_ATALHO e só o gráfico ativo as aplica.
  const [ajudaAtalhos, setAjudaAtalhos] = useState(false)
  const [pesquisaRapida, setPesquisaRapida] = useState(false)
  const [dialogoDisposicoes, setDialogoDisposicoes] = useState<null | "carregar" | "gravar">(null)
  const [disposicoes, setDisposicoes] = useState<Disposicao[]>([])
  const [disposicaoAtual, setDisposicaoAtual] = useState<string | null>(null)
  const [maximizada, setMaximizada] = useState(false)
  const [avisoAtalho, setAvisoAtalho] = useState<string | null>(null)
  useEffect(() => {
    try { setDisposicoes(lerDisposicoes(localStorage.getItem(CHAVE_DISPOSICOES))); setDisposicaoAtual(localStorage.getItem(CHAVE_DISPOSICAO_ATUAL)) } catch { /* ok */ }
  }, [])
  useEffect(() => { if (!avisoAtalho) return; const t = setTimeout(() => setAvisoAtalho(null), 2600); return () => clearTimeout(t) }, [avisoAtalho])
  useEffect(() => { if (nCelulas < 2) setMaximizada(false) }, [nCelulas])
  // O gráfico ativo (contorno dourado) é o que recebe os atalhos do gráfico e dos desenhos.
  useEffect(() => { definirGraficoAtivo(graficos.current[celAtiva]?.chart ?? graficos.current[0]?.chart ?? null) }, [celAtiva, versaoGraficos])
  useEffect(() => () => definirGraficoAtivo(null), [])
  const gravarDisposicoes = (l: Disposicao[]) => { setDisposicoes(l); try { localStorage.setItem(CHAVE_DISPOSICOES, JSON.stringify(l)) } catch { /* cheio */ } }
  const gravarDisposicaoComo = (nome: string) => {
    const d: Disposicao = { nome, em: new Date().toISOString(), simbolo, dados: fotografarDisposicao(localStorage) }
    gravarDisposicoes(gravarDisposicao(disposicoes, d))
    setDisposicaoAtual(nome); try { localStorage.setItem(CHAVE_DISPOSICAO_ATUAL, nome) } catch { /* ok */ }
    setDialogoDisposicoes(null); setAvisoAtalho(`Disposição «${nome}» gravada.`)
  }
  const carregarDisposicao = async (d: Disposicao) => {
    setDialogoDisposicoes(null); setAvisoAtalho(`A abrir «${d.nome}»…`)
    aplicarDisposicao(localStorage, d)
    // A conta manda ao abrir a página: grava-se já lá, senão o estado antigo voltava por cima.
    try { await fetch("/api/mtmcharts/estado", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dados: fotografar(localStorage) }) }) } catch { /* sem rede: fica no browser */ }
    const u = new URL(window.location.href); u.searchParams.set("symbol", d.simbolo)
    window.location.href = u.toString()
  }
  const imagemDoGrafico = async (copiar: boolean) => {
    const a = document.getElementById("mtmcharts-area")
    if (!a) return
    try {
      let tf = tfInicial
      try { const v = JSON.parse(localStorage.getItem("mtmfunded_tfmtmcharts") ?? "null"); if (typeof v === "string") tf = v } catch { /* ok */ }
      const c = await capturarGrafico(a, `${simboloAtivo} · ${tf}`)
      const b = await new Promise<Blob>((ok, falha) => c.toBlob((x) => (x ? ok(x) : falha(new Error("Sem imagem"))), "image/png"))
      if (copiar) {
        if (!("ClipboardItem" in window)) throw new Error("Este browser não deixa copiar imagens.")
        await navigator.clipboard.write([new ClipboardItem({ "image/png": b })])
        setAvisoAtalho("Imagem do gráfico copiada.")
      } else {
        const url = URL.createObjectURL(b)
        const el = document.createElement("a")
        el.href = url; el.download = `${simboloAtivo}_${tf}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`
        document.body.appendChild(el); el.click(); el.remove()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
        setAvisoAtalho("Imagem do gráfico gravada.")
      }
    } catch (e) { setAvisoAtalho(e instanceof Error ? e.message : "Não deu para fazer a imagem.") }
  }
  const executarAtalho = (acao: Acao) => {
    if (eAcaoGrafico(acao) || eAcaoDesenho(acao)) { emitir<PedidoAtalho>(EVENTO_ATALHO, { acao }); return }
    const precoAtivo = precos[simboloAtivo]
    switch (acao) {
      case "pesquisa_rapida": setPesquisaRapida(true); return
      case "indicadores": setDialogoIndicadores(true); return
      case "carregar_layout": setDialogoDisposicoes("carregar"); return
      case "gravar_layout":
        if (disposicaoAtual && disposicoes.some((d) => d.nome === disposicaoAtual)) gravarDisposicaoComo(disposicaoAtual)
        else setDialogoDisposicoes("gravar")
        return
      case "alerta": abrirSep("alertas"); setPedidoAlerta({ preco: precoAtivo?.bid ?? 0, n: Date.now() }); return
      case "janela_dados": if (painelAberto && !recolhido && sep === "dados") recolher(true); else abrirSep("dados"); return
      case "lista_juntar": {
        const l = listaAtiva(listas)
        if (simbolosDe(l).includes(simboloAtivo)) { setAvisoAtalho(`${simboloAtivo} já está na lista «${l.nome}».`); return }
        gravarListas(juntar(listas, [simboloAtivo])); setAvisoAtalho(`${simboloAtivo} juntado à lista «${l.nome}».`); return
      }
      case "lista_escolher": abrirSep("lista"); return
      case "lista_trocar": {
        if (listas.listas.length < 2) { setAvisoAtalho("Só há uma lista de observação."); return }
        const i = listas.listas.findIndex((x) => x.id === listas.ativa)
        const prox = listas.listas[(i + 1) % listas.listas.length]
        gravarListas(escolherLista(listas, prox.id)); abrirSep("lista"); setAvisoAtalho(`Lista «${prox.nome}».`); return
      }
      case "lista_seguinte": case "lista_anterior": {
        const s = vizinho(listaAtiva(listas), simboloAtivo, acao === "lista_seguinte" ? 1 : -1)
        if (s) escolherSimbolo(s)
        return
      }
      case "grafico_seguinte": case "grafico_anterior":
        if (nCelulas > 1) setAtiva((celAtiva + (acao === "grafico_seguinte" ? 1 : nCelulas - 1)) % nCelulas)
        return
      case "maximizar": if (nCelulas > 1) setMaximizada((v) => !v); return
      case "ecra_inteiro":
        try {
          if (document.fullscreenElement) void document.exitFullscreen()
          else void document.documentElement.requestFullscreen?.()
        } catch { /* sem ecrã inteiro (iPhone) */ }
        return
      case "partilhar_link": setPartilhaAberta(true); return
      case "imagem_gravar": void imagemDoGrafico(false); return
      case "imagem_copiar": void imagemDoGrafico(true); return
      case "painel_ordem":
        if (!traderNoGrafico()) { emitir(EVENTO_ESCOLHER_CONTA); setAvisoAtalho("Escolhe uma conta para negociar."); return }
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "F9", code: "F9" }))
        return
      case "dom": setAvisoAtalho("A profundidade de mercado (DOM) ainda não existe no MTM Charts: as corretoras ligadas não a enviam."); return
      case "comprar_mercado": case "vender_mercado": case "comprar_limite": case "vender_limite": {
        const direcao = acao.startsWith("comprar") ? "buy" as const : "sell" as const
        const limite = acao.endsWith("limite")
        const entrada = limite && precoAtivo ? (direcao === "buy" ? precoAtivo.bid : precoAtivo.ask) : null
        pedirNegociar({ simbolo: simboloAtivo, direcao, entrada, origem: "manual" })
        if (!traderNoGrafico()) { emitir(EVENTO_ESCOLHER_CONTA); setAvisoAtalho("Escolhe uma conta: a ordem fica preparada para confirmares.") }
        return
      }
      case "sessoes": setAvisoAtalho("Os nossos mercados têm uma só sessão (sem pré e pós-abertura), por isso não há sessões para trocar."); return
      case "ajuda": setAjudaAtalhos((v) => !v); return
    }
  }
  const executarRef = useRef(executarAtalho)
  executarRef.current = executarAtalho
  const contextoAtalhos = useRef({ variosGraficos: false, listaAberta: false, consola: false })
  contextoAtalhos.current = { variosGraficos: nCelulas > 1, listaAberta: painelAberto && !recolhido && sep === "lista", consola: consolaAberta }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat && !/^Arrow/.test(e.code)) return
      const alvo = e.target as HTMLElement | null
      if (alvo?.closest?.("input, textarea, select, [contenteditable=''], [contenteditable='true'], .cm-editor, .monaco-editor")) return
      // Com uma janela aberta (pesquisa, definições, esta ajuda…), os atalhos do gráfico calam-se.
      if (document.querySelector("[role='dialog'][aria-modal='true']")) return
      const acao = acaoDaTecla(e, { ...contextoAtalhos.current, desenhoSelecionado: haDesenhoSelecionadoNoAtivo(), desenhoCopiado: desenhoCopiado() != null })
      if (!acao) return
      // Com a consola aberta, Ctrl+S grava o script (é a consola que o trata).
      if (acao === "gravar_layout" && contextoAtalhos.current.consola) return
      e.preventDefault()
      executarRef.current(acao)
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [])

  // Pré-carga: fichas de toda a lista e velas dos símbolos da lista na temporalidade aberta, em tempo
  // morto — clicar num símbolo da lista abre o gráfico já com velas.
  useEffect(() => {
    void carregarFichas(lista).catch(() => {})
    let tfAtual = "M15"
    try { tfAtual = JSON.parse(localStorage.getItem("mtmfunded_tfmtmcharts") || '"M15"') || "M15" } catch { /* omissão */ }
    const id = setTimeout(() => { for (const s of lista.slice(0, 16)) preBuscar(s, [tfAtual]) }, 2500)
    return () => clearTimeout(id)
  }, [lista])
  const { precos } = usePrecos(useMemo(() => [...new Set([simbolo, ...extras.slice(0, Math.max(0, nCelulas - 1)), ...lista])], [simbolo, extras, nCelulas, lista]))
  const mapa: MapaPrecos = useMemo(() => {
    const m: MapaPrecos = {}
    for (const [s, p] of Object.entries(precos)) m[s] = { symbol: s, bid: p.bid, ask: p.ask }
    return m
  }, [precos])

  if (!isLoading && !user) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[var(--mc-fundo)] p-6 text-center text-[var(--mc-texto)]" style={VARS_TEMA[tema] as React.CSSProperties}>
        <LineChart className="h-10 w-10 text-[#D2A63C]" />
        <h1 className="text-2xl font-bold text-[var(--mc-ouro)]">MTM Charts</h1>
        <p className="max-w-sm text-sm text-[var(--mc-fraco)]">Gráficos, estratégias MTM e alertas com webhook, sem depender do TradingView. Entra na tua conta para continuar.</p>
        <Link href="/login?redirect=/mtmcharts" className="rounded-lg bg-[#D2A63C] px-5 py-2 font-semibold text-black hover:bg-[var(--mc-ouro)]">Entrar</Link>
      </div>
    )
  }

  const p = precos[simbolo]
  const botaoBarra = "flex h-8 shrink-0 items-center gap-1.5 rounded px-2 text-[13px] text-[var(--mc-texto)] hover:bg-[var(--mc-borda)]"
  // O gráfico de análise (sem conta): o mesmo de sempre, também usado quando a conta não tem o ativo.
  const graficoAnalise = ficha ? (
  <SemNegociar simbolo={ficha} preco={precos[ficha.symbol]} precos={mapa}>
  <FundedGrafico
    simbolo={ficha}
    preco={precos[ficha.symbol]}
    precos={mapa}
    volume={0.01}
    posicoes={[]}
    ordens={[]}
    podeNegociar={false}
    ferramenta={false}
    preencher
    desenhos
    estrategiasTodas
    indicadores={indVisiveis}
    tema={tema}
    pine={pineVisivel}
    onPine={setEstadoPine}
    estrategiasAtivas={estVisiveis}
    onEstrategias={aoMudarEstrategias}
    chaveTf="mtmcharts"
    onModificarPosicao={async () => undefined}
    onModificarPendente={async () => undefined}
    onFecharPosicao={async () => undefined}
    onCancelarPendente={async () => undefined}
    onMudarSimbolo={(s) => setSimbolo(s.toUpperCase())}
    onChart={registos[0]}
    barraExterna={slotBarra}
    pedidoTf={pedidoTf}
  />
  </SemNegociar>
  ) : null
  return (
    <div data-webtrader className="flex h-[100dvh] w-full max-w-[100vw] flex-col overflow-hidden bg-[var(--mc-fundo)] text-[var(--mc-texto)]" style={{ ...VARS_TEMA[tema], colorScheme: tema === "claro" ? "light" : "dark", ...(altura ? { height: altura } : emApp ? { height: "calc(100dvh - env(safe-area-inset-top, 0px) - var(--mtm-fundo-livre, 0px))" } : {}) } as React.CSSProperties}>
      {/* Barra de cima, como a do TradingView: símbolo · indicadores · alerta · vista … consola · painel. */}
      <header className="flex h-11 min-w-0 shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--mc-borda)] px-1.5 [scrollbar-width:none] md:overflow-visible">
        {/* Voltar ao site (16/12, Ricardo). */}
        {!(emApp && nativa) && !altura && <Link href={emApp ? "/app-mobile?tab=scanner" : "/"} title={emApp ? "Voltar à app" : "Voltar ao site"} aria-label={emApp ? "Voltar à app" : "Voltar ao site"} className="grid h-8 w-8 shrink-0 place-items-center rounded text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]">
          <ArrowLeft className="h-4 w-4" />
        </Link>}
        <Link href="/mtmcharts" title="MTM Charts" className="hidden h-8 shrink-0 items-center sm:flex gap-1.5 rounded px-1.5 font-bold text-[var(--mc-ouro)] hover:bg-[var(--mc-borda)]">
          <LogoMtmCharts />
        </Link>
        <span className="mx-0.5 h-5 w-px bg-[var(--mc-borda)]" />
        <PesquisaSimbolo atual={simboloAtivo} onEscolher={escolherSimbolo} naLista={(x) => lista.includes(x)} onJuntar={(x) => gravarListas(lista.includes(x) ? tirar(listas, x) : juntar(listas, [x]))} />
        <span className="hidden min-w-0 truncate px-1 text-xs tabular-nums text-[var(--mc-fraco)] md:inline" translate="no">
          {p ? `${p.bid}` : ""}
        </span>
        <span className="mx-0.5 h-5 w-px bg-[var(--mc-borda)]" />
        {/* Do meio da barra para a direita até «Partilhar»: faixa que rola quando não cabe (22/12, Ricardo). */}
        <FaixaRolavel className="flex-1">
        <div ref={setSlotBarra} className="flex shrink-0 items-center" /><span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--mc-borda)]" />
        <span className="hidden md:contents"><Comparar obterGrafico={() => graficos.current[0]} versao={versaoGraficos} simboloPrincipal={simbolo} sugestoes={lista} botaoClasse={botaoBarra} /></span>
        <button type="button" onClick={() => setDialogoIndicadores(true)} className={botaoBarra} title="Indicadores e estratégias (/)">
          <span className="font-serif italic">ƒx</span><span className="hidden sm:inline">Indicadores</span>
          {(indicadores.length > 0 || (estrategias?.length ?? 0) > 0) && <span className="rounded bg-[#D2A63C]/20 px-1 text-[10px] text-[var(--mc-ouro)]">{indicadores.length + (estrategias?.length ?? 0)}</span>}
        </button>
        <button type="button" onClick={() => { abrirSep("alertas") }} className={`${botaoBarra} hidden md:flex`} title="Criar alerta (Alt+A)">
          <AlarmClock className="h-4 w-4" /><span className="hidden sm:inline">Alerta</span>
        </button>
        <button type="button" onClick={() => emitir(EVENTO_REPLAY)} className={`${botaoBarra} hidden md:flex`} title="Replay de velas (Bar Replay)">
          <Rewind className="h-4 w-4" /><span className="hidden lg:inline">Replay</span>
        </button>
        <span className="mx-0.5 hidden h-5 w-px shrink-0 bg-[var(--mc-borda)] md:block" />
        <button type="button" onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }))} className={`${botaoBarra} hidden md:flex`} title="Desfazer (Ctrl+Z)" aria-label="Desfazer"><Undo2 className="h-4 w-4" /></button>
        <button type="button" onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "y", ctrlKey: true }))} className={`${botaoBarra} hidden md:flex`} title="Refazer (Ctrl+Y)" aria-label="Refazer"><Redo2 className="h-4 w-4" /></button>
        <button type="button" onClick={() => setAjudaAtalhos(true)} className={`${botaoBarra} hidden md:flex`} title="Atalhos de teclado (?)" aria-label="Atalhos de teclado"><Keyboard className="h-4 w-4" /></button>
        <button type="button" onClick={() => setPartilhaAberta(true)} className={`${botaoBarra} hidden md:flex`} title="Captura e partilha (imagem, link curto, comunidade)">
          <Camera className="h-4 w-4" /><span className="hidden lg:inline">Partilhar</span>
        </button>
        </FaixaRolavel>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <div className="hidden items-center rounded border border-[var(--mc-borda)] p-0.5 md:flex" role="group" aria-label="Disposição dos gráficos">
            <div className="relative">
              <button type="button" onClick={() => setMenuLayout((v) => !v)} aria-expanded={menuLayout} title="Disposição dos gráficos"
                className="grid h-7 w-8 place-items-center rounded text-[var(--mc-ouro)] hover:bg-[var(--mc-borda)]">
                <IconeLayout linhas={disp.linhas} />
              </button>
              {menuLayout && (
                <>
                  <div className="fixed inset-0 z-[940]" onClick={() => setMenuLayout(false)} />
                  <div className="fixed inset-x-2 top-12 z-[950] w-auto md:absolute md:inset-x-auto md:right-0 md:top-9 md:w-[340px] rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-3 shadow-2xl">
                    <p className="pb-2 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Disposição dos gráficos</p>
                    {Object.entries(DISPOSICOES).map(([n, lista]) => (
                      <div key={n} className="flex items-start gap-2 border-b border-[var(--mc-borda)] py-1.5 last:border-0">
                        <span className="w-4 pt-1.5 text-xs text-[var(--mc-fraco)]">{n}</span>
                        <div className="flex flex-wrap gap-1">
                          {lista.map((linhas, i) => {
                            const k = chaveLayout(Number(n), i)
                            const on = disposicaoDe(layout).n === Number(n) && disposicaoDe(layout).linhas === linhas
                            return (
                              <button key={k} type="button" onClick={() => { mudarLayout(k); setMenuLayout(false) }} title={`${n} gráfico${n === "1" ? "" : "s"}`}
                                className={`grid h-8 w-9 place-items-center rounded ${on ? "bg-[var(--mc-forte)] text-[var(--mc-fundo)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
                                <IconeLayout linhas={linhas} />
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            {nCelulas > 1 && (
              <>
                <button type="button" onClick={() => mudarSinc("tempo")} aria-pressed={sinc.tempo} title="Sincronizar o tempo entre gráficos"
                  className={`ml-0.5 h-7 rounded px-1.5 text-[11px] ${sinc.tempo ? "bg-[#D2A63C]/20 text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)]"}`}>Tempo</button>
                <button type="button" onClick={() => mudarSinc("simbolo")} aria-pressed={sinc.simbolo} title="Mesmo símbolo em todos os gráficos"
                  className={`flex h-7 items-center gap-0.5 rounded px-1.5 text-[11px] ${sinc.simbolo ? "bg-[#D2A63C]/20 text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)]"}`}><Link2 className="h-3 w-3" />Símbolo</button>
              </>
            )}
          </div>
          <button type="button" onClick={() => { try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen() } catch { /* ok */ } }} className={`${botaoBarra} hidden md:flex`} title="Ecrã inteiro" aria-label="Ecrã inteiro">
            <Maximize2 className="h-4 w-4" />
          </button>
          <SeletorLingua className="hidden md:block" />
          <button type="button" onClick={mudarTema} className={`${botaoBarra} hidden md:flex`} title={ROTULO_TEMA[prefTema]} aria-label={ROTULO_TEMA[prefTema]}>
            <IconeTema className="h-4 w-4" />
          </button>
          {/* A conta onde se negoceia (16/12): o seletor do WebTrader vem para aqui, como a corretora no TradingView. */}
          <div ref={setSlotConta} className="flex shrink-0 items-center" />
          <div className="relative md:hidden">
            <button type="button" onClick={() => setMenuMais((v) => !v)} aria-expanded={menuMais} className={botaoBarra} title="Mais opções" aria-label="Mais opções">
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuMais && (
              <>
                <div className="fixed inset-0 z-[940]" onClick={() => setMenuMais(false)} />
                <div className="fixed inset-x-2 top-12 z-[950] max-h-[75dvh] overflow-y-auto rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-2 shadow-2xl">
                  <div className="grid grid-cols-2 gap-1">
                    <button type="button" onClick={() => { setMenuMais(false); abrirSep("alertas") }} className={botaoBarra}><AlarmClock className="h-4 w-4" />Criar alerta</button>
                    <button type="button" onClick={() => { setMenuMais(false); emitir(EVENTO_REPLAY) }} className={botaoBarra}><Rewind className="h-4 w-4" />Replay</button>
                    <button type="button" onClick={() => { setMenuMais(false); setPartilhaAberta(true) }} className={botaoBarra}><Camera className="h-4 w-4" />Partilhar</button>
                    <button type="button" onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }))} className={botaoBarra}><Undo2 className="h-4 w-4" />Desfazer</button>
                    <button type="button" onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "y", ctrlKey: true }))} className={botaoBarra}><Redo2 className="h-4 w-4" />Refazer</button>
                    <button type="button" onClick={mudarTema} className={botaoBarra}><IconeTema className="h-4 w-4" />{ROTULO_TEMA[prefTema].replace(/ \(.*\)$/, "")}</button>
                    <button type="button" onClick={() => { setMenuMais(false); try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen() } catch { /* ok */ } }} className={botaoBarra}><Maximize2 className="h-4 w-4" />Ecrã inteiro</button>
                  </div>
                  <p className="px-2 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Gráficos no ecrã</p>
                  <div className="flex flex-wrap gap-1 px-1">
                    {Object.keys(DISPOSICOES).map((n) => {
                      const k = chaveLayout(Number(n), 0)
                      const on = disposicaoDe(layout).n === Number(n)
                      return (
                        <button key={k} type="button" onClick={() => { mudarLayout(k); setMenuMais(false) }} title={`${n} gráfico${n === "1" ? "" : "s"}`}
                          className={`grid h-8 w-9 place-items-center rounded text-xs ${on ? "bg-[var(--mc-forte)] text-[var(--mc-fundo)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>{n}</button>
                      )
                    })}
                  </div>
                  <div className="mt-2 border-t border-[var(--mc-borda)] pt-2"><SeletorLingua /></div>
                </div>
              </>
            )}
          </div>
          <button type="button" onClick={() => { setPainelAberto(true); recolher(!recolhido) }} aria-pressed={!recolhido} className={`${botaoBarra} hidden md:flex ${!recolhido ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : ""}`} title="Painel lateral (escondido fica só a barra de ícones)">
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main id="mtmcharts-area" className="relative min-h-[14dvh] min-w-0 flex-1 md:min-h-0">
            {avisoPartilha && (
              <div className="absolute left-1/2 top-2 z-[30] flex max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-md border border-[#D2A63C]/40 bg-[var(--mc-painel)] px-3 py-1.5 text-xs text-[var(--mc-ouro)] shadow-lg">
                <span>{avisoPartilha}</span>
                <button type="button" onClick={() => setAvisoPartilha(null)} aria-label="Fechar" className="text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            {(
              <div style={estiloGrelha(maximizada && nCelulas > 1 ? [LETRAS[celAtiva]] : disp.linhas)}
                className={`grid h-full gap-px bg-[var(--mc-borda)] md:[grid-template-areas:var(--mc-areas)] md:[grid-template-columns:var(--mc-cols)] md:[grid-template-rows:var(--mc-rows)] ${nCelulas > 1 ? "snap-y snap-mandatory auto-rows-[minmax(52dvh,1fr)] grid-cols-1 overflow-y-auto md:snap-none md:overflow-hidden" : "grid-cols-1 grid-rows-1"}`}>
              <div style={{ ["--mc-area" as string]: "c0" }} className={`relative min-h-0 min-w-0 snap-start bg-[var(--mc-fundo)] md:[grid-area:var(--mc-area)] ${maximizada && celAtiva !== 0 ? "hidden" : ""} ${nCelulas > 1 && celAtiva === 0 && !maximizada ? "outline outline-1 -outline-offset-1 outline-[#D2A63C]/70" : ""}`} onPointerDownCapture={() => setAtiva(0)}>
            {ficha ? (
              <>
              <LegendaEstudos itens={itensLegenda}
                onOcultar={(it) => alternarOculto(it.id)}
                onRemover={(it) => {
                  const c = it.id.slice(4)
                  if (it.tipo === "ind") gravarIndicadores(indicadores.filter((x) => x !== c))
                  else if (it.tipo === "est") setEstrategias((l) => (l ?? []).filter((x) => x !== c))
                  else porPine(null)
                }}
                onDefinicoes={(it) => { if (it.tipo === "pine") setConsolaAberta(true); else setDefEstudo(it) }}
                onAlerta={(it) => { abrirSep("alertas"); setPedidoAlerta(it.tipo === "est" ? { preco: precos[simbolo]?.bid ?? 0, n: Date.now(), casa: it.id.slice(4) } : { preco: precos[simbolo]?.bid ?? 0, n: Date.now(), indicador: it.id.slice(4) as ChaveIndicador }) }}
                onOrdem={(it, para) => {
                  // A ordem da lista é a ordem de desenho: o último fica por cima.
                  const c = it.id.slice(4)
                  const levar = <T,>(l: T[], x: T) => { const n = l.filter((y) => y !== x); return para === "frente" ? [...n, x] : [x, ...n] }
                  if (it.tipo === "ind") gravarIndicadores(levar(indicadores, c as ChaveIndicador))
                  else if (it.tipo === "est") setEstrategias((l) => levar(l ?? [], c))
                }}
                onMover={(it, dir) => {
                  const mover = <T,>(l: T[], x: T) => { const i = l.indexOf(x), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return l; const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n }
                  const c = it.id.slice(4)
                  if (it.tipo === "ind") gravarIndicadores(mover(indicadores, c as ChaveIndicador))
                  else if (it.tipo === "est") setEstrategias((l) => mover(l ?? [], c))
                }}
                onAdicionar={() => setDialogoIndicadores(true)} />
              {pine && <PineAtivo pine={pine} estado={estadoPine} onInputs={(v) => porPine({ ...pine, inputs: v })} onTirar={() => porPine(null)} />}
              {/* NEGOCIAR NO GRÁFICO (16/12): sem vista «Negociar». A conta escolhe-se na barra de cima;
                  com conta aberta o gráfico ganha posições, ordens, SELL/BUY, ticket e o painel de
                  negociação em baixo (layout-charts.tsx). Sem conta, fica o gráfico de análise. */}
              <ExtrasGraficoContexto.Provider value={{
                desenhos: true, estrategiasTodas: true, indicadores: indVisiveis, pine: pineVisivel, onPine: setEstadoPine, tema,
                estrategiasAtivas: estVisiveis, onEstrategias: aoMudarEstrategias, simboloPedido: simbolo,
                layoutCharts: true, chaveTfGrafico: "mtmcharts", barraExterna: slotBarra, onChart: registos[0], pedidoTf,
                onSimboloPedido: (s) => setSimbolo(s.toUpperCase()), graficoAnalise: graficoAnalise,
                ordemSlot: slotOrdem, ordemAberta: painelAberto && !recolhido && sep === "ordem",
                onOrdem: (v) => { if (v) abrirSep("ordem"); else if (sep === "ordem") recolher(true) },
                onOrdemDisponivel: setOrdemDisponivel,
              }}>
                <FundedWebtrader contexto="charts" barraConta={slotConta} semConta={graficoAnalise} />
              </ExtrasGraficoContexto.Provider>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[var(--mc-fraco)]">
                {erroFicha ?? <Loader2 className="h-5 w-5 animate-spin" />}
              </div>
            )}
              </div>
              {extras.slice(0, nCelulas - 1).map((s, k) => (
                <div key={k} style={{ ["--mc-area" as string]: `c${k + 1}` }} className={`relative min-h-0 min-w-0 snap-start bg-[var(--mc-fundo)] md:[grid-area:var(--mc-area)] ${maximizada && celAtiva !== k + 1 ? "hidden" : ""} ${celAtiva === k + 1 && !maximizada ? "outline outline-1 -outline-offset-1 outline-[#D2A63C]/70" : ""}`} onPointerDownCapture={() => setAtiva(k + 1)}>
                  <CelulaGrafico indice={k + 1} simbolo={s} precos={precos} mapa={mapa} indicadores={indVisiveis} estrategias={estVisiveis} tema={tema}
                    onChart={registos[k + 1]} onMudarSimbolo={(x) => { setAtiva(k + 1); setExtras((e) => { const n = [...e]; n[k] = x.toUpperCase(); try { localStorage.setItem(CHAVE_EXTRAS, JSON.stringify(n)) } catch { /* ok */ } return n }) }} />
                </div>
              ))}
              </div>
            )}
          </main>
          {<BarraIntervalos grafico={() => graficos.current[celAtiva]?.chart ?? graficos.current[0]?.chart} onLista={() => { if (painelAberto && !recolhido && sep === "lista") recolher(true); else { abrirSep("lista") } }} />}
          {consolaAberta && (
            <section className="relative flex shrink-0 flex-col border-t border-[var(--mc-borda)] bg-[var(--mc-fundo2)]" style={{ height: alturaConsola }} aria-label="Consola Pine">
              <div onPointerDown={arrastarAresta("y")} title="Arrastar para mudar a altura" className="absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize hover:bg-[#D2A63C]/40" />
              <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[var(--mc-borda)] px-2 text-xs">
                <Code2 className="h-3.5 w-3.5 text-[#D2A63C]" /><span className="font-semibold text-[var(--mc-forte)]">Consola Pine</span>
                <button type="button" onClick={() => setConsolaAberta(false)} className="ml-auto rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar consola"><X className="h-3.5 w-3.5" /></button>
              </div>
              <div className="min-h-0 flex-1">
                <ConsolaScripts
                  estado={estadoPine}
                  noGrafico={pine}
                  onCorrer={(codigo, nome) => porPine({ chave: `consola:${nome}`, nome, codigo, inputs: pine?.chave === `consola:${nome}` ? pine.inputs : undefined })}
                  onCorrerScript={(id, nome) => porPine({ chave: `script:${id}`, nome, scriptId: id })}
                  onParar={() => porPine(null)}
                />
              </div>
            </section>
          )}
        </div>

        {painelAberto && (
          <aside className={`relative flex min-h-0 w-full shrink-0 flex-col border-t border-[var(--mc-borda)] md:h-auto md:w-[var(--mc-larg-painel)] md:flex-row-reverse md:border-l md:border-t-0 ${recolhido ? "h-auto" : "h-[var(--mc-alt-painel)]"}`} style={{ ["--mc-larg-painel" as string]: recolhido ? "48px" : `${larguraPainel}px`, ["--mc-alt-painel" as string]: `${altPainelMovel}dvh` }}>
            <div onPointerDown={(e) => { if (recolhido) { e.preventDefault(); recolher(false); return } arrastarFolha(e) }} className="flex h-5 shrink-0 touch-none cursor-row-resize items-center justify-center md:hidden" aria-label="Arrastar para mudar a altura do painel; toque para abrir">
              <span className="h-1 w-10 rounded-full bg-[var(--mc-fraco)]/60" />
            </div>
            {/* Aresta: arrastar muda a largura (abaixo de 180 px recolhe); toque/clique na pega recolhe ou abre. */}
            <div onPointerDown={arrastarAresta("x")} title={recolhido ? "Arrastar ou clicar para abrir o painel" : "Arrastar para mudar a largura · clicar para recolher"}
              className="group absolute inset-y-0 -left-1.5 z-20 hidden w-3 touch-none cursor-col-resize hover:bg-[#D2A63C]/30 md:block">
              <span className="absolute left-1/2 top-1/2 flex h-12 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-fraco)] shadow group-hover:border-[#D2A63C] group-hover:text-[#D2A63C]">
                <ChevronRight className={`h-3 w-3 ${recolhido ? "rotate-180" : ""}`} />
              </span>
            </div>
            {/* Barra de ícones à direita, como a do TradingView. */}
            <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--mc-borda)] p-1 md:w-12 md:flex-col md:border-b-0 md:border-l">
              {seps.map(({ k, rotulo, Icone }) => (
                <button key={k} type="button" onClick={() => { if (sep === k && !recolhido) recolher(true); else abrirSep(k) }} title={`${rotulo} · arrasta para mudar a ordem`} aria-label={rotulo}
                  draggable
                  onDragStart={(e) => { arrastado.current = k; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", k) }}
                  onDragOver={(e) => { if (!arrastado.current) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (alvoArrasto !== k) setAlvoArrasto(k) }}
                  onDragLeave={() => setAlvoArrasto((a) => (a === k ? null : a))}
                  onDrop={(e) => { e.preventDefault(); const de = arrastado.current; arrastado.current = null; setAlvoArrasto(null); if (de) moverSep(de, k) }}
                  onDragEnd={() => { arrastado.current = null; setAlvoArrasto(null) }}
                  className={`flex shrink-0 cursor-grab items-center gap-1.5 rounded px-2 py-1.5 text-xs active:cursor-grabbing md:h-10 md:w-10 md:justify-center md:px-0 ${alvoArrasto === k ? "ring-1 ring-[var(--mc-ouro)]" : ""} ${sep === k && !recolhido ? "bg-[var(--mc-borda)] text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]"}`}>
                  <Icone className="h-[18px] w-[18px]" /><span className={sep === k && !recolhido ? "md:hidden" : "hidden"}>{rotulo}</span>
                </button>
              ))}
              {/* Consola Pine e Definições (16/12, Ricardo): na barra da direita, por baixo do relâmpago. */}
              <span className="mx-1 w-px shrink-0 self-stretch bg-[var(--mc-borda)] md:mx-auto md:my-1 md:h-px md:w-6" aria-hidden />
              <button type="button" onClick={() => setConsolaAberta((v) => !v)} aria-pressed={consolaAberta} title="Consola de scripts Pine" aria-label="Consola de scripts Pine"
                className={`flex shrink-0 items-center gap-1.5 rounded px-2 py-1.5 text-xs md:h-10 md:w-10 md:justify-center md:px-0 ${consolaAberta ? "bg-[var(--mc-borda)] text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]"}`}>
                <Code2 className="h-[18px] w-[18px]" /><span className="sr-only">Consola Pine</span>
              </button>
              <button type="button" onClick={() => setDefsAbertas("grafico")} title="Definições do gráfico e da conta" aria-label="Definições"
                className="flex shrink-0 items-center gap-1.5 rounded px-2 py-1.5 text-xs text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)] md:h-10 md:w-10 md:justify-center md:px-0">
                <Settings className="h-[18px] w-[18px]" /><span className="sr-only">Definições</span>
              </button>
            </nav>
            <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 ${recolhido ? "hidden" : ""}`}
              onTouchStart={(e) => { const t = e.touches[0]; toqueSep.current = { x: t.clientX, y: t.clientY } }}
              onTouchEnd={(e) => {
                const i = toqueSep.current; toqueSep.current = null
                const t = e.changedTouches[0]
                if (!i || window.matchMedia("(min-width: 768px)").matches) return
                const dx = t.clientX - i.x, dy = t.clientY - i.y
                if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return
                if ((e.target as HTMLElement).closest("input, textarea, select, [data-sem-deslize]")) return
                const lista = seps.map((x) => x.k)
                const i0 = lista.indexOf(sep)
                const prox = lista[(i0 + (dx < 0 ? 1 : -1) + lista.length) % lista.length]
                if (prox) setSep(prox)
              }}>
              {sep === "ordem" && <div ref={setSlotOrdem} className="-m-3" />}
              {sep === "lista" && <PainelLista listas={listas} precos={precos} atual={simboloAtivo} onAbrir={escolherSimbolo} onGravar={gravarListas} />}
              {sep === "alertas" && <PainelAlertas simbolo={simboloAtivo} tfInicial={tfAtual ?? tfInicial} preco={precos[simboloAtivo]?.bid ?? null} onAbrir={escolherSimbolo} pedido={pedidoAlerta} />}
              {sep === "mtmalerts" && <PainelMtmAlerts onAbrir={escolherSimbolo} onTapToTrade={tapToTrade} />}
              {sep === "disparos" && <PainelDisparos />}
              {sep === "dados" && (
                <div className="space-y-2">
                  {/* 17/12 (Ricardo): a janela de dados ganha o calendário económico e o screener de ações. */}
                  <div className="flex flex-wrap gap-1 border-b border-[var(--mc-borda)] pb-1.5 text-[11px]" data-sem-deslize>
                    {/* 18/12 (Ricardo): mais os screeners do scanner-access (mapa de calor e bolhas cripto; sem cripto no iOS). */}
                    {([["dados", "Dados"], ["calendario", "Calendário"], ["screener", "Screener de ações"], ["heatmap", "Mapa de calor"], ["bolhas", "Bolhas cripto"]] as const).filter(([v]) => v !== "bolhas" || !semCripto()).map(([v, r]) => (
                      <button key={v} type="button" onClick={() => setSubDados(v)}
                        className={`rounded px-2 py-1 ${subDados === v ? "bg-[var(--mc-borda)] font-semibold text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{r}</button>
                    ))}
                  </div>
                  {subDados === "dados" && <JanelaDados obterGrafico={() => graficos.current[celAtiva] ?? graficos.current[0]} versao={versaoGraficos + celAtiva * 1000} digitos={ficha?.digits ?? 5} />}
                  {subDados === "calendario" && <CalendarioTv tema={tema} />}
                  {subDados === "screener" && <ScreenerTv tema={tema} />}
                  {subDados === "heatmap" && <HeatmapTv tema={tema} />}
                  {subDados === "bolhas" && !semCripto() && <BolhasCripto />}
                </div>
              )}
              {sep === "estrategias" && eAdminUI && <PainelEstrategias simbolo={simbolo} onTapToTrade={tapToTrade} />}
              {sep === "terminal" && <PainelTerminal simbolo={simbolo} onAbrir={escolherSimbolo} onMomentumH4={momentumH4} />}
              {sep === "calculadora" && <PainelCalculadora simbolo={simboloAtivo} ficha={ficha} preco={precos[simboloAtivo]?.bid ?? null} obterFicha={fichaDe} />}
              {sep === "plano" && <PainelPlano simbolo={simboloAtivo} />}
              {sep === "dca" && <PainelDca onAbrir={escolherSimbolo} />}
            </div>
          </aside>
        )}
      </div>
      <p className="shrink-0 truncate border-t border-[var(--mc-borda)] px-2 py-0.5 text-[9.5px] text-[var(--mc-fraco)] md:whitespace-normal md:px-3 md:py-1 md:text-[10px]">
        Conteúdo educativo, não é consultoria financeira. <span className="hidden md:inline">Gráficos com </span>Lightweight Charts™ da <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer" className="underline">TradingView</a>.
      </p>
      {partilhaAberta && (() => {
        let tfAtual = tfInicial
        try { const v = JSON.parse(localStorage.getItem("mtmfunded_tfmtmcharts") ?? "null"); if (typeof v === "string") tfAtual = v } catch { /* ok */ }
        return <MenuPartilha simbolo={simboloAtivo} tf={tfAtual} onFechar={() => setPartilhaAberta(false)} />
      })()}
      {defsAbertas && (
        <DefinicoesDialogo email={user?.email ?? null} nome={(user as { user_metadata?: { name?: string; full_name?: string } } | null)?.user_metadata?.full_name ?? null}
          tema={prefTema} onTema={mudarTema} onFechar={() => setDefsAbertas(false)} separadorInicial={defsAbertas}
          onSair={async () => { setDefsAbertas(false); try { await logout() } finally { window.location.href = "/login?redirect=/mtmcharts" } }} />
      )}
      {defEstudo && <DefinicoesEstudo item={defEstudo} onFechar={() => setDefEstudo(null)} />}
      <AvisosAlertas onAbrir={escolherSimbolo} />
      {ajudaAtalhos && <AjudaAtalhos onFechar={() => setAjudaAtalhos(false)} />}
      {pesquisaRapida && <PesquisaRapida onFechar={() => setPesquisaRapida(false)} onAcao={(a) => executarRef.current(a)} onSimbolo={escolherSimbolo} />}
      {dialogoDisposicoes && (
        <DisposicoesGravadas modo={dialogoDisposicoes} lista={disposicoes} atual={disposicaoAtual} onFechar={() => setDialogoDisposicoes(null)}
          onGravar={gravarDisposicaoComo} onCarregar={(d) => void carregarDisposicao(d)}
          onApagar={(n) => { gravarDisposicoes(apagarDisposicao(disposicoes, n)); if (n === disposicaoAtual) { setDisposicaoAtual(null); try { localStorage.removeItem(CHAVE_DISPOSICAO_ATUAL) } catch { /* ok */ } } }} />
      )}
      {avisoAtalho && (
        <div role="status" className="pointer-events-none fixed bottom-14 left-1/2 z-[990] max-w-[92vw] -translate-x-1/2 rounded-md border border-[#D2A63C]/40 bg-[var(--mc-painel)] px-3 py-1.5 text-xs text-[var(--mc-ouro)] shadow-lg">{avisoAtalho}</div>
      )}
      {dialogoIndicadores && (
        <DialogoIndicadores
          ativos={indicadores} onMudar={gravarIndicadores}
          estrategias={estrategias ?? []} onEstrategia={(c) => setEstrategias((l) => { const a = l ?? []; return a.includes(c) ? a.filter((x) => x !== c) : [...a, c] })}
          pine={pine} onPine={porPine}
          onFechar={() => setDialogoIndicadores(false)}
        />
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fichas dos símbolos (dígitos, classe) em memória: mudar de ativo já não espera pela rede antes de
 * o gráfico começar a pedir velas. A lista de observação pré-carrega as fichas todas num só pedido.
 */
const FICHAS = new Map<string, SimboloFicha>()
const FICHAS_A_CAMINHO = new Map<string, Promise<SimboloFicha | null>>()
async function carregarFichas(simbolos: string[]): Promise<void> {
  const faltam = simbolos.filter((s) => s && !FICHAS.has(s) && !FICHAS_A_CAMINHO.has(s)).slice(0, 60)
  if (!faltam.length) return
  const p = fetch(`/api/mtmfunded/simulado/precos?symbols=${encodeURIComponent(faltam.join(","))}&specs=1`, { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => { for (const f of (d?.simbolos ?? []) as SimboloFicha[]) FICHAS.set(f.symbol, f) })
  for (const s of faltam) FICHAS_A_CAMINHO.set(s, p.then(() => FICHAS.get(s) ?? null).finally(() => FICHAS_A_CAMINHO.delete(s)))
  await p
}
async function fichaDe(simbolo: string): Promise<SimboloFicha | null> {
  if (FICHAS.has(simbolo)) return FICHAS.get(simbolo)!
  if (!FICHAS_A_CAMINHO.has(simbolo)) void carregarFichas([simbolo]).catch(() => {})
  return (await FICHAS_A_CAMINHO.get(simbolo)) ?? FICHAS.get(simbolo) ?? null
}

/** Um gráfico extra da disposição (TradingView Premium): símbolo e temporalidade próprios, mesmos indicadores. */
function CelulaGrafico({ indice, simbolo, precos, mapa, indicadores, estrategias, tema, onChart, onMudarSimbolo }: {
  indice: number; simbolo: string; precos: ReturnType<typeof usePrecos>["precos"]; mapa: MapaPrecos; indicadores: ChaveIndicador[]
  estrategias: string[] | undefined; tema: TemaGrafico; onChart: (c: any | null, s: any | null) => void; onMudarSimbolo: (s: string) => void
}) {
  const [ficha, setFicha] = useState<SimboloFicha | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [est, setEst] = useState<string[] | undefined>(estrategias)
  useEffect(() => { setEst(estrategias) }, [estrategias])
  useEffect(() => {
    let vivo = true
    setErro(null)
    const emCache = FICHAS.get(simbolo)
    if (emCache) { setFicha(emCache); return }
    fichaComReserva(simbolo)
      .then((f) => { if (!vivo) return; if (f) setFicha(f); else { setFicha(null); setErro(`${simbolo} não está no catálogo.`) } })
      .catch(() => vivo && setErro("Não foi possível ler o símbolo."))
    return () => { vivo = false }
  }, [simbolo])
  if (!ficha) return <div className="flex h-full items-center justify-center text-sm text-[var(--mc-fraco)]">{erro ?? <Loader2 className="h-5 w-5 animate-spin" />}</div>
  return (
    <SemNegociar simbolo={ficha} preco={precos[ficha.symbol]} precos={mapa}>
    <FundedGrafico
      simbolo={ficha}
      preco={precos[ficha.symbol]}
      precos={mapa}
      volume={0.01}
      posicoes={[]}
      ordens={[]}
      podeNegociar={false}
      ferramenta={false}
      preencher
      desenhos
      estrategiasTodas
      indicadores={indicadores}
      tema={tema}
      estrategiasAtivas={est}
      onEstrategias={setEst}
      chaveTf={`mtmcharts:${indice}`}
      onModificarPosicao={async () => undefined}
      onModificarPendente={async () => undefined}
      onFecharPosicao={async () => undefined}
      onCancelarPendente={async () => undefined}
      onMudarSimbolo={onMudarSimbolo}
      onChart={onChart}
    />
    </SemNegociar>
  )
}

/**
 * O gráfico partilhado lê o rascunho da ordem (ferramenta Long/Short) do WebTrader. Na vista de análise
 * não se negoceia: um rascunho vazio que nunca envia. Sem isto o gráfico rebentava ao montar.
 */
function SemNegociar({ simbolo, preco, precos, children }: { simbolo: SimboloFicha; preco: ReturnType<typeof usePrecos>["precos"][string] | undefined; precos: MapaPrecos; children: React.ReactNode }) {
  return (
    <RascunhoProvider simbolo={simbolo} preco={preco} precos={precos} volume={0.01} setVolume={() => undefined} alavancagem={100} margemLivre={null} saldo={null} onEnviar={async () => undefined}>
      {children}
    </RascunhoProvider>
  )
}

/**
 * PESQUISA DE SÍMBOLOS como a do TradingView (16/12): diálogo grande, separadores por classe vindos
 * do catálogo inteiro (forex, metais, índices, energia, ações, cripto…), páginas de 100 com «mais»,
 * setas + Enter, pesquisas recentes e estrela para juntar à lista de observação.
 */
const CHAVE_RECENTES = "mtmcharts_pesquisas"
const NOME_CLASSE: Record<string, string> = {
  forex: "Forex", metais: "Metais", metal: "Metais", indices: "Índices", indice: "Índices", energia: "Energia", acoes: "Ações", acao: "Ações",
  cripto: "Cripto", commodities: "Matérias-primas", commodity: "Matérias-primas", etf: "ETF", obrigacao: "Obrigações", obrigacoes: "Obrigações", casa: "MTM",
}
function PesquisaSimbolo({ atual, onEscolher, naLista, onJuntar }: { atual: string; onEscolher: (s: string) => void; naLista?: (s: string) => boolean; onJuntar?: (s: string) => void }) {
  const [q, setQ] = useState("")
  const [aberto, setAberto] = useState(false)
  const [classe, setClasse] = useState("")
  const [classes, setClasses] = useState<string[]>([])
  const [res, setRes] = useState<Array<{ symbol: string; nome?: string; classe?: string }>>([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(0)
  const [sel, setSel] = useState(0)
  const [recentes, setRecentes] = useState<string[]>([])
  useEffect(() => { try { setRecentes(JSON.parse(localStorage.getItem(CHAVE_RECENTES) || "[]")) } catch { /* ok */ } }, [aberto])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (aberto || alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT" || alvo.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      if (document.querySelector("[role='dialog'][aria-modal='true']")) return
      // Como no TradingView: começar a escrever LETRAS abre a pesquisa com essa letra (os números são
      // da temporalidade; Shift+letra são atalhos, como Shift+F e Shift+B).
      if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); setQ(e.key.toUpperCase()); setAberto(true) }
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [aberto])
  useEffect(() => { setPagina(0); setSel(0) }, [q, classe])
  useEffect(() => {
    if (!aberto) return
    let vivo = true
    const t = setTimeout(() => {
      fetch(`/api/mtmfunded/simulado/precos?q=${encodeURIComponent(q)}&classe=${encodeURIComponent(classe)}&pagina=${pagina}&porPagina=100`)
        .then((r) => r.json()).then((d) => {
          if (!vivo) return
          setRes((a) => (pagina === 0 ? d?.simbolos ?? [] : [...a, ...(d?.simbolos ?? [])]))
          setTotal(d?.total ?? 0)
          if (Array.isArray(d?.classes) && d.classes.length) setClasses(d.classes)
        }).catch(() => vivo && setRes([]))
    }, 180)
    return () => { vivo = false; clearTimeout(t) }
  }, [q, classe, pagina, aberto])
  // Fora do nosso motor (19/12, Ricardo): acções, ETF, índices, forex e cripto do Yahoo e da Binance, só análise.
  const [ext, setExt] = useState<Array<{ symbol: string; nome?: string; classe?: string; bolsa?: string }>>([])
  useEffect(() => {
    if (!aberto || q.trim().length < 1 || classe) { setExt([]); return }
    let vivo = true
    const t = setTimeout(() => {
      fetch(`/api/mtmcharts/simbolos-externos?q=${encodeURIComponent(q.trim())}`)
        .then((r) => r.json()).then((d) => { if (vivo) setExt(Array.isArray(d?.simbolos) ? d.simbolos : []) })
        .catch(() => vivo && setExt([]))
    }, 350)
    return () => { vivo = false; clearTimeout(t) }
  }, [q, classe, aberto])
  const extVisiveis = ext.filter((x) => !res.some((r) => r.symbol === x.symbol))
  const escolher = (sym: string) => {
    onEscolher(sym); setAberto(false); setQ("")
    const r = [sym, ...recentes.filter((x) => x !== sym)].slice(0, 12)
    setRecentes(r); try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify(r)) } catch { /* ok */ }
  }
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setAberto(false)
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel((x) => Math.min(res.length - 1, x + 1)) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((x) => Math.max(0, x - 1)) }
    else if (e.key === "Enter" && res[sel]) escolher(res[sel].symbol)
    else if (e.key === "Enter" && !res.length && extVisiveis[0]) escolher(extVisiveis[0].symbol)
  }
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} title="Pesquisar símbolo (começa a escrever)" className="flex items-center gap-1.5 rounded-md border border-[var(--mc-borda)] bg-[var(--mc-hover)] px-2 py-1 text-sm font-semibold text-[var(--mc-forte)]" translate="no">
        <Search className="h-3.5 w-3.5 text-[var(--mc-fraco)]" />{atual}
      </button>
      {aberto && (
        <div className="fixed inset-0 z-[960] flex items-start justify-center bg-black/50 p-3 pt-[8dvh]" onClick={() => setAberto(false)} role="dialog" aria-modal="true" aria-label="Pesquisa de símbolos">
          <div className="flex max-h-[80dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl" onClick={(e) => e.stopPropagation()} onKeyDown={teclas}>
            <div className="flex shrink-0 items-center gap-2 border-b border-[var(--mc-borda)] px-3 py-2">
              <Search className="h-4 w-4 text-[var(--mc-fraco)]" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Símbolo, nome ou mercado (ex.: ouro, EUR, NAS)"
                className="h-9 flex-1 bg-transparent text-base text-[var(--mc-forte)] outline-none placeholder:text-[var(--mc-fraco)]" />
              <button type="button" onClick={() => setAberto(false)} className="rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            {/* Filtros de mercado: linha própria que nunca encolhe (no iPhone ficavam cortados por baixo da lista). */}
            <div className="flex min-h-[44px] shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--mc-borda)] px-3 py-2 text-xs [scrollbar-width:none]">
              {["", ...classes].map((c) => (
                <button key={c || "todas"} type="button" onClick={() => setClasse(c)}
                  className={`h-7 shrink-0 whitespace-nowrap rounded-full px-3 leading-7 ${classe === c ? "bg-[#D2A63C] font-semibold text-black" : "bg-[var(--mc-hover)] text-[var(--mc-texto)] hover:text-[var(--mc-forte)]"}`}>
                  {c ? NOME_CLASSE[c] ?? c : "Todas"}
                </button>
              ))}
            </div>
            {!q && !classe && recentes.length > 0 && (
              <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[var(--mc-borda)] px-3 py-1.5 text-[11px]">
                <span className="text-[var(--mc-fraco)]">Recentes:</span>
                {recentes.map((r) => <button key={r} type="button" onClick={() => escolher(r)} className="rounded bg-[var(--mc-hover)] px-1.5 py-0.5 font-semibold" translate="no">{r}</button>)}
              </div>
            )}
            <ul className="min-h-0 flex-1 overflow-y-auto py-1">
              {res.map((s, i) => (
                <li key={s.symbol} className={`group flex items-center gap-2 px-3 py-1.5 ${i === sel ? "bg-[#D2A63C]/10" : "hover:bg-[var(--mc-hover)]"}`} onMouseEnter={() => setSel(i)}>
                  <button type="button" onClick={() => escolher(s.symbol)} className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm">
                    <span className="w-24 shrink-0 font-semibold text-[var(--mc-forte)]" translate="no">{s.symbol}</span>
                    <span className="truncate text-xs text-[var(--mc-texto)]">{s.nome ?? ""}</span>
                    <span className="ml-auto shrink-0 rounded bg-[var(--mc-hover)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--mc-fraco)]">{NOME_CLASSE[s.classe ?? ""] ?? s.classe}</span>
                  </button>
                  {onJuntar && (
                    <button type="button" onClick={() => onJuntar(s.symbol)} title={naLista?.(s.symbol) ? "Já está na lista" : "Juntar à lista de observação"} className="shrink-0 p-1">
                      <Star className={`h-3.5 w-3.5 ${naLista?.(s.symbol) ? "fill-[#D2A63C] text-[#D2A63C]" : "text-[var(--mc-fraco)] opacity-0 group-hover:opacity-100"}`} />
                    </button>
                  )}
                </li>
              ))}
              {!res.length && !extVisiveis.length && <li className="px-3 py-6 text-center text-xs text-[var(--mc-fraco)]">Sem resultados.</li>}
              {res.length < total && (
                <li className="px-3 py-2"><button type="button" onClick={() => setPagina((p) => p + 1)} className="w-full rounded-md border border-[var(--mc-borda)] py-1.5 text-xs text-[var(--mc-texto)] hover:text-[var(--mc-forte)]">Mostrar mais ({total - res.length})</button></li>
              )}
              {extVisiveis.length > 0 && (
                <li className="border-t border-[var(--mc-borda)] px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Outros mercados · só análise</li>
              )}
              {extVisiveis.map((s) => (
                <li key={`ext-${s.symbol}`} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--mc-hover)]">
                  <button type="button" onClick={() => escolher(s.symbol)} className="flex min-w-0 flex-1 items-center gap-3 text-left text-sm">
                    <span className="w-24 shrink-0 truncate font-semibold text-[var(--mc-forte)]" translate="no">{s.symbol.replace(/^YF:/, "")}</span>
                    <span className="truncate text-xs text-[var(--mc-texto)]">{s.nome ?? ""}</span>
                    <span className="ml-auto shrink-0 rounded bg-[var(--mc-hover)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--mc-fraco)]" translate="no">{s.bolsa ?? NOME_CLASSE[s.classe ?? ""] ?? s.classe}</span>
                  </button>
                  {onJuntar && (
                    <button type="button" onClick={() => onJuntar(s.symbol)} title={naLista?.(s.symbol) ? "Já está na lista" : "Juntar à lista de observação"} className="shrink-0 p-1">
                      <Star className={`h-3.5 w-3.5 ${naLista?.(s.symbol) ? "fill-[#D2A63C] text-[#D2A63C]" : "text-[var(--mc-fraco)] opacity-0 group-hover:opacity-100"}`} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="shrink-0 border-t border-[var(--mc-borda)] px-3 py-1.5 text-[10.5px] text-[var(--mc-fraco)]">{total} símbolos · ↑↓ para escolher, Enter para abrir, Esc para fechar</div>
          </div>
        </div>
      )}
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

/** As estratégias que mandam sinais para o feed (nome como vem no payload): ficam sempre no filtro. */
const ESTRATEGIAS_FEED = ["DEFY", "PremiumScanner", "MTM Auto Trendshot", "GoldKiller", "MTMScanner", "MTM Sensei X", "MTM Aurum Flow ORB"]

function PainelMtmAlerts({ onAbrir, onTapToTrade }: { onAbrir: (s: string) => void; onTapToTrade: (p: PedidoTap) => void }) {
  const [alertas, setAlertas] = useState<MtmAlertUI[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const carregar = useCallback(() => {
    fetch("/api/mtm-alerts?limit=80&fontes=todas", { cache: "no-store" })
      .then((r) => json<{ alerts: MtmAlertUI[] }>(r))
      .then((d) => { setAlertas(d.alerts ?? []); setErro(null) })
      .catch((e) => setErro(e.message))
  }, [])
  useEffect(() => { carregar(); const t = setInterval(carregar, 30_000); return () => clearInterval(t) }, [carregar])
  const [f, mudarF] = useFiltro("mtmcharts_filtro_alerts")
  const simDe = (a: MtmAlertUI) => (a.ticker ?? "").replace(/^.*:/, "").toUpperCase()
  const estDe = (a: MtmAlertUI) => a.strategy ?? a.alertName ?? "MTM"
  const estrategias = useMemo(() => [...new Set([...ESTRATEGIAS_FEED, ...(alertas ?? []).map(estDe)])].sort(), [alertas])
  const simbolos = useMemo(() => [...new Set((alertas ?? []).map(simDe).filter(Boolean))].sort(), [alertas])
  const visiveis = (alertas ?? []).filter((a) =>
    (!f.estrategia || estDe(a) === f.estrategia) && (!f.simbolo || simDe(a) === f.simbolo) && (!f.dir || a.direction === f.dir) &&
    (!f.estado || (f.estado === "fechados") === estadoFechado(a.tradeStatus)))
  return (
    <div className="space-y-2">
      <Titulo>MTM Alerts · sinais das estratégias</Titulo>
      {alertas && alertas.length > 0 && <BarraFiltros f={f} onMudar={mudarF} estrategias={estrategias} simbolos={simbolos} />}
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {!alertas && !erro && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {alertas && alertas.length > 0 && !visiveis.length && <p className="text-xs text-[var(--mc-fraco)]">Nenhum sinal com estes filtros.</p>}
      {visiveis.map((a) => {
        const sym = simDe(a)
        const dir = a.direction === "buy" || a.direction === "sell" ? a.direction : null
        const tps = (a.takeProfits ?? []).map(Number).filter((x) => Number.isFinite(x))
        return (
          <CartaoSinal key={a.id}
            s={{ simbolo: sym || "—", direcao: dir, entrada: a.entry ?? null, sl: a.stopLoss ?? null, tps, estrategia: a.strategy ?? a.alertName ?? "MTM", tf: a.timeframe, em: a.createdAt, estado: a.tradeStatus }}
            onAbrir={() => sym && onAbrir(sym)}
            onTapToTrade={sym && dir && podeTapToTrade(a.tradeStatus) ? () => onTapToTrade({ simbolo: sym, direcao: dir, sl: a.stopLoss ?? null, tp: tps[0] ?? null }) : undefined} />
        )
      })}
      {alertas && !alertas.length && <p className="text-xs text-[var(--mc-fraco)]">Ainda não há sinais.</p>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelAlertas({ simbolo, tfInicial, preco, onAbrir, pedido }: { simbolo: string; tfInicial: string; preco: number | null; onAbrir: (s: string) => void; pedido?: { preco: number; n: number; indicador?: ChaveIndicador; casa?: string } | null }) {
  const [alertas, setAlertas] = useState<AlertaUI[] | null>(null)
  const [admin, setAdmin] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [aCorrer, setACorrer] = useState(false)
  const [novo, setNovo] = useState(false)
  // Alerta pedido no botão direito do gráfico: abre o formulário já no preço clicado.
  useEffect(() => { if (pedido) setNovo(true) }, [pedido])

  const carregar = useCallback(() => {
    fetch("/api/mtmcharts/alertas", { cache: "no-store" })
      .then((r) => json<{ alertas: AlertaUI[]; admin: boolean }>(r))
      .then((d) => { setAlertas(d.alertas); setAdmin(d.admin); setErro(null) })
      .catch((e) => setErro(e.message))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function alternar(a: AlertaUI) {
    await fetch(`/api/mtmcharts/alertas/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo: !a.ativo }) })
    emitir(EVENTO_ALERTAS_MUDARAM)
    carregar()
  }
  async function apagar(a: AlertaUI) {
    await fetch(`/api/mtmcharts/alertas/${a.id}`, { method: "DELETE" })
    emitir(EVENTO_ALERTAS_MUDARAM)
    carregar()
  }
  async function avaliarAgora() {
    setACorrer(true); setAviso(null)
    try {
      const d = await json<{ alertas: number; disparos: Array<{ resumo: string }>; erros: string[] }>(await fetch("/api/mtmcharts/avaliar", { method: "POST" }))
      setAviso(d.disparos.length ? `Dispararam ${d.disparos.length}: ${d.disparos.map((x) => x.resumo).join(" · ")}` : `${d.alertas} alertas avaliados, nenhum disparou.${d.erros.length ? ` Avisos: ${d.erros.join("; ")}` : ""}`)
      carregar()
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "Falhou.")
    } finally { setACorrer(false) }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Titulo>Os meus alertas</Titulo>
        <div className="flex gap-1">
          <button type="button" onClick={avaliarAgora} disabled={aCorrer} title="Avaliar agora"
            className="flex items-center gap-1 rounded-md border border-[var(--mc-borda)] px-2 py-1 text-[11px] text-[var(--mc-texto)] hover:text-[var(--mc-forte)] disabled:opacity-50">
            {aCorrer ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}Avaliar
          </button>
          <button type="button" onClick={() => setNovo((v) => !v)} className="flex items-center gap-1 rounded-md bg-[#D2A63C] px-2 py-1 text-[11px] font-semibold text-black hover:bg-[var(--mc-ouro)]">
            <Plus className="h-3 w-3" />Novo
          </button>
        </div>
      </div>
      {aviso && <p className="rounded bg-[var(--mc-hover)] p-2 text-[11px] text-[var(--mc-ouro)]">{aviso}</p>}
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {novo && <FormAlerta key={pedido?.n ?? 0} simbolo={simbolo} tfInicial={tfInicial} preco={pedido?.preco ?? preco} tipoInicial={pedido?.casa ? "estrategia" : pedido?.indicador ? "indicador" : pedido ? "preco" : undefined} indicadorInicial={pedido?.indicador} casaInicial={pedido?.casa} admin={admin} onCriado={() => { setNovo(false); emitir(EVENTO_ALERTAS_MUDARAM); carregar() }} />}
      {!alertas && !erro && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {alertas?.map((a) => (
        <div key={a.id} className={`rounded-lg border p-2 ${a.ativo ? "border-[var(--mc-borda)] bg-[var(--mc-subtil)]" : "border-[var(--mc-borda)] opacity-60"}`}>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => onAbrir(a.simbolo)} className="min-w-0 truncate text-left text-xs font-semibold text-[var(--mc-forte)]">
              {a.casa && <span className="mr-1 rounded bg-[#D2A63C]/20 px-1 text-[9px] font-bold uppercase text-[var(--mc-ouro)]" title="Alerta da casa: alimenta o webhook MTM, o MTM Alerts e as apps. Só os admins o veem.">Casa</span>}
              {a.nome}
            </button>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" onClick={() => alternar(a)} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${a.ativo ? "bg-emerald-500/20 text-emerald-300" : "bg-[var(--mc-hover)] text-[var(--mc-fraco)]"}`}>
                {a.ativo ? "Ligado" : "Desligado"}
              </button>
              <button type="button" onClick={() => apagar(a)} title="Apagar" className="p-0.5 text-[var(--mc-fraco)] hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mt-1 text-[11px] text-[var(--mc-fraco)]" translate="no">
            {a.simbolo} · {a.tf} · {a.tipo === "estrategia" ? (chaveCasa(a.estrategia) ? `${nomeCasa(chaveCasa(a.estrategia)!)} · qualquer alert()` : lerRegra(a.estrategia) ? descreverRegra(lerRegra(a.estrategia)!) : ESTRATEGIAS_CHARTS.find((e) => e.chave === a.estrategia)?.rotulo) : `${ROTULO_CONDICAO[a.condicao as CondicaoPreco] ?? a.condicao} ${a.preco}${a.preco2 != null ? ` · ${a.preco2}` : ""}`}
            {" → "}{(() => { const c = canaisDoAlerta(lerMapaCanais(typeof window !== "undefined" ? localStorage.getItem(CHAVE_NOTIFICAR) : null), a.id); return (Object.keys(c) as Array<keyof Canais>).filter((k) => c[k]).map((k) => ({ app: "app", push: "push", popup: "pop-up", som: "som", email: "email" })[k]).join(" · ") || "sem aviso" })()}{a.destino === "mtm" ? ` + webhook MTM${webhookMtmGravado(a.webhook_url) ? ` (${WEBHOOKS_MTM.find((w) => w.valor === webhookMtmGravado(a.webhook_url))?.rotulo})` : ""}` : a.destino === "url" ? " + webhook" : ""}
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--mc-fraco)]">Último disparo {quando(a.ultimo_disparo_em)} · avaliado {quando(a.ultima_avaliacao_em)}</div>
        </div>
      ))}
      {alertas && !alertas.length && !novo && <p className="text-xs text-[var(--mc-fraco)]">Ainda não tens alertas. Cria um com «Novo».</p>}
    </div>
  )
}

function FormAlerta({ simbolo, tfInicial, preco, admin, onCriado, tipoInicial, indicadorInicial, casaInicial }: { simbolo: string; tfInicial: string; preco: number | null; admin: boolean; onCriado: () => void; tipoInicial?: "estrategia" | "preco" | "indicador"; indicadorInicial?: ChaveIndicador; casaInicial?: string }) {
  // Estratégia/indicador MTM: «Qualquer chamada alert()» (como o TradingView, em sincronia com o
  // webhook) ou só o sinal de entrada do motor.
  const [modoEst, setModoEst] = useState<"alert" | "sinal">("alert")
  const [estudoCasa, setEstudoCasa] = useState(casaInicial && OPCOES_CASA.some((o) => o.chave === casaInicial) ? casaInicial : "Defy")
  const [canais, setCanais] = useState<Canais>({ ...CANAIS_OMISSAO })
  const [tipo, setTipo] = useState<"estrategia" | "preco" | "indicador">(tipoInicial ?? "estrategia")
  const [indicador, setIndicador] = useState<ChaveIndicador>(indicadorInicial ?? "rsi")
  const defInd = INDICADORES.find((i) => i.chave === indicador)!
  const def0 = INDICADORES.find((i) => i.chave === (indicadorInicial ?? "rsi"))!
  const [serieInd, setSerieInd] = useState(def0.series.find((x) => x.tipo !== "histograma")?.nome ?? def0.series[0].nome)
  const [condInd, setCondInd] = useState<CondicaoIndicador>("cruza")
  const [alvoTipo, setAlvoTipo] = useState<"valor" | "close" | string>(def0.painel ? "valor" : "close")
  const [alvoValor, setAlvoValor] = useState(String(def0.niveis?.[def0.niveis.length - 1] ?? 0))
  const [estrategia, setEstrategia] = useState("defy")
  const [tf, setTf] = useState(TFS_ALERTA.includes(tfInicial) ? tfInicial : "M15")
  const [condicao, setCondicao] = useState("cruza")
  const [nivel, setNivel] = useState(preco != null ? String(preco) : "")
  const [destino, setDestino] = useState<"app" | "url" | "mtm">("app")
  const [url, setUrl] = useState("")
  const [webhookEst, setWebhookEst] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [umaVez, setUmaVez] = useState(false)
  const [nivel2, setNivel2] = useState("")
  const [expira, setExpira] = useState("")
  const [nome, setNome] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const [aGravar, setAGravar] = useState(false)
  const est = ESTRATEGIAS_CHARTS.find((e) => e.chave === estrategia)
  const webhookOmissao = tipo === "estrategia" ? (modoEst === "alert" ? webhookDaCasa(estudoCasa) : est?.webhook ?? null) : null
  const webhookFinal = webhookEst || webhookOmissao
  const dois = CONDICOES_COM_DOIS.has(condicao as CondicaoPreco)
  const pct = condicao === "sobe_pct" || condicao === "desce_pct"

  async function gravar() {
    setAGravar(true); setErro(null)
    try {
      const r = await json(await fetch("/api/mtmcharts/alertas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simbolo, tf, tipo: tipo === "indicador" ? "estrategia" : tipo,
          estrategia: tipo === "indicador" ? codificarRegra({ indicador, serie: serieInd, condicao: condInd, alvo: alvoTipo === "valor" ? Number(alvoValor) : alvoTipo === "close" ? "@close" : `@${alvoTipo}` }) : modoEst === "alert" ? `${PREFIXO_CASA}${estudoCasa}` : estrategia,
          condicao, preco: Number(nivel), preco2: dois ? Number(nivel2) : undefined, expira_em: expira ? new Date(expira).toISOString() : undefined, nome: nome || undefined, destino, webhook_url: url, webhook_estrategia: destino === "mtm" && webhookEst ? webhookEst : undefined, mensagem, uma_vez: umaVez, notificar: canais }),
      }))
      const id = (r as { alerta?: { id?: string } })?.alerta?.id
      if (id) {
        try {
          const mapa = lerMapaCanais(localStorage.getItem(CHAVE_NOTIFICAR))
          mapa[id] = canais
          localStorage.setItem(CHAVE_NOTIFICAR, JSON.stringify(mapa))
        } catch { /* o servidor já guardou */ }
      }
      if ((canais.popup || canais.push) && typeof Notification !== "undefined" && Notification.permission === "default") {
        Notification.requestPermission().catch(() => undefined)
      }
      onCriado()
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falhou.")
    } finally { setAGravar(false) }
  }

  const campo = "h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-xs outline-none focus:border-[#D2A63C]/60"
  return (
    <div className="space-y-2 rounded-lg border border-[#D2A63C]/30 bg-[#D2A63C]/[0.04] p-2.5">
      <div className="text-xs font-semibold text-[var(--mc-ouro)]" translate="no">Novo alerta · {simbolo}</div>
      <div className="grid grid-cols-3 gap-1">
        {(["estrategia", "indicador", "preco"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTipo(t)} className={`rounded py-1 text-[11px] ${tipo === t ? "bg-[#D2A63C] font-semibold text-black" : "bg-[var(--mc-hover)] text-[var(--mc-texto)]"}`}>
            {t === "estrategia" ? "Estratégia" : t === "indicador" ? "Indicador" : "Preço"}
          </button>
        ))}
      </div>
      <label className="block text-[10px] text-[var(--mc-fraco)]">Timeframe
        <select value={tf} onChange={(e) => setTf(e.target.value)} className={campo}>
          {TFS_ALERTA.map((t) => <option key={t} value={t}>{TIMEFRAMES.find((x) => x.chave === t)?.rotulo ?? t}</option>)}
        </select>
      </label>
      {tipo === "estrategia" ? (
        <div className="space-y-1">
          <label className="block text-[10px] text-[var(--mc-fraco)]">Condição
            <select value={modoEst} onChange={(e) => setModoEst(e.target.value as "alert" | "sinal")} className={campo}>
              <option value="alert">Qualquer chamada alert() (igual ao TradingView)</option>
              <option value="sinal">Só sinal de entrada</option>
            </select>
          </label>
          {modoEst === "alert" ? (
            <label className="block text-[10px] text-[var(--mc-fraco)]">Estratégia MTM
              <select value={estudoCasa} onChange={(e) => setEstudoCasa(e.target.value)} className={campo}>
                {[...OPCOES_CASA].sort((a, b) => a.nome.localeCompare(b.nome, "pt")).map((o) => <option key={o.chave} value={o.chave}>{o.nome}</option>)}
              </select>
            </label>
          ) : (
            <label className="block text-[10px] text-[var(--mc-fraco)]">Estratégia MTM
              <select value={estrategia} onChange={(e) => setEstrategia(e.target.value)} className={campo}>
                {ESTRATEGIAS_CHARTS.map((e) => <option key={e.chave} value={e.chave}>{e.rotulo}</option>)}
              </select>
            </label>
          )}
          <p className="text-[10px] leading-snug text-[var(--mc-fraco)]">
            {modoEst === "alert"
              ? "Corre o Pine original no fecho de cada vela e dispara em cada alert(): entradas, TP, SL e BE, com a mesma mensagem que o TradingView manda ao webhook."
              : "Dispara quando o motor vê uma entrada nova (compra ou venda)."}
          </p>
        </div>
      ) : tipo === "indicador" ? (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-[10px] text-[var(--mc-fraco)]">Indicador
              <select value={indicador} onChange={(e) => { const c = e.target.value as ChaveIndicador; const d = INDICADORES.find((i) => i.chave === c)!; setIndicador(c); setSerieInd(d.series.find((x) => x.tipo !== "histograma")?.nome ?? d.series[0].nome); setAlvoTipo(d.painel ? "valor" : "close"); setAlvoValor(String(d.niveis?.[d.niveis.length - 1] ?? 0)) }} className={campo}>
                {INDICADORES.map((i) => <option key={i.chave} value={i.chave}>{i.nome}</option>)}
              </select>
            </label>
            <label className="block text-[10px] text-[var(--mc-fraco)]">Linha
              <select value={serieInd} onChange={(e) => setSerieInd(e.target.value)} className={campo} disabled={defInd.series.length < 2}>
                {defInd.series.map((x) => <option key={x.nome} value={x.nome}>{x.nome}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-[10px] text-[var(--mc-fraco)]">Condição
            <select value={condInd} onChange={(e) => setCondInd(e.target.value as CondicaoIndicador)} className={campo}>
              {(Object.keys(CONDICOES_INDICADOR) as CondicaoIndicador[]).map((c) => <option key={c} value={c}>{CONDICOES_INDICADOR[c]}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-[10px] text-[var(--mc-fraco)]">Alvo
              <select value={alvoTipo} onChange={(e) => setAlvoTipo(e.target.value)} className={campo}>
                <option value="valor">Valor</option>
                <option value="close">Preço (fecho)</option>
                {defInd.series.filter((x) => x.nome !== serieInd).map((x) => <option key={x.nome} value={x.nome}>{x.nome}</option>)}
              </select>
            </label>
            {alvoTipo === "valor" && (
              <label className="block text-[10px] text-[var(--mc-fraco)]">Valor
                <input value={alvoValor} onChange={(e) => setAlvoValor(e.target.value)} inputMode="decimal" className={campo} translate="no" />
              </label>
            )}
          </div>
          <p className="text-[10px] text-[var(--mc-fraco)]">Avaliado em cada vela fechada, como no TradingView.</p>
        </div>
      ) : (
        <div className="space-y-1">
          <label className="block text-[10px] text-[var(--mc-fraco)]">Condição
            <select value={condicao} onChange={(e) => setCondicao(e.target.value)} className={campo}>
              {(Object.keys(ROTULO_CONDICAO) as CondicaoPreco[]).map((c) => <option key={c} value={c}>{ROTULO_CONDICAO[c]}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-[10px] text-[var(--mc-fraco)]">{pct ? "Variação %" : dois ? "Limite de baixo" : "Preço"}
              <input value={nivel} onChange={(e) => setNivel(e.target.value)} inputMode="decimal" className={campo} translate="no" />
            </label>
            {dois && (
              <label className="block text-[10px] text-[var(--mc-fraco)]">{pct ? "Em N velas" : "Limite de cima"}
                <input value={nivel2} onChange={(e) => setNivel2(e.target.value)} inputMode="decimal" placeholder={pct ? "1" : ""} className={campo} translate="no" />
              </label>
            )}
          </div>
        </div>
      )}
      <div className="rounded border border-[var(--mc-borda)] p-2">
        <p className="mb-1 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]">Notificações</p>
        <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
          {(Object.keys(ROTULO_CANAL) as Array<keyof Canais>).map((k) => (
            <label key={k} className="flex items-center gap-2 text-[11px] text-[var(--mc-texto)]">
              <input type="checkbox" checked={canais[k]} onChange={(e) => setCanais((c) => ({ ...c, [k]: e.target.checked }))} />{ROTULO_CANAL[k]}
            </label>
          ))}
        </div>
        <label className="mt-1.5 block text-[10px] text-[var(--mc-fraco)]">Webhook
          <select value={destino} onChange={(e) => setDestino(e.target.value as typeof destino)} className={campo}>
            <option value="app">Sem webhook</option>
            <option value="url">Webhook (URL https)</option>
            {admin && <option value="mtm">Webhook MTM (sinais da casa)</option>}
          </select>
        </label>
      </div>
      {destino === "url" && <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={campo} />}
      {destino === "mtm" && (
        <>
          <label className="block text-[10px] text-[var(--mc-fraco)]">Estratégia do webhook (para onde vai o sinal: chat, Telegram, relays e cópias)
            <select value={webhookEst} onChange={(e) => setWebhookEst(e.target.value)} className={campo}>
              <option value="">{webhookOmissao ? `A da estratégia (${WEBHOOKS_MTM.find((w) => w.valor === webhookOmissao)?.rotulo ?? webhookOmissao})` : "Escolhe…"}</option>
              {WEBHOOKS_MTM.map((w) => <option key={w.valor} value={w.valor}>{w.rotulo}</option>)}
            </select>
          </label>
          <p className="text-[10px] leading-snug text-amber-300">
            {webhookFinal
              ? <>Vai para /api/webhooks/tradingview?strategy={webhookFinal} com a mensagem do alert() (ou a tua, abaixo). Só sai a sério com o interruptor MTMCHARTS_WEBHOOK_MTM_ATIVO ligado.</>
              : <>Escolhe a estratégia do webhook: este alerta ainda não tem uma por omissão.</>}
          </p>
        </>
      )}
      {destino !== "app" && (
        <label className="block text-[10px] text-[var(--mc-fraco)]">Mensagem (vazio = a mensagem do alert() do Pine, igual ao TradingView; aceita {"{{ticker}} {{close}} {{interval}} {{time}}"})
          <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={3} className="w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] p-2 font-mono text-[11px] outline-none focus:border-[#D2A63C]/60" />
        </label>
      )}
      <label className="flex items-center gap-2 text-[11px] text-[var(--mc-texto)]">
        <input type="checkbox" checked={umaVez} onChange={(e) => setUmaVez(e.target.checked)} />Só uma vez (desliga depois de disparar)
      </label>
      <div className="grid grid-cols-2 gap-1">
        <label className="block text-[10px] text-[var(--mc-fraco)]">Nome
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="opcional" className={campo} />
        </label>
        <label className="block text-[10px] text-[var(--mc-fraco)]">Expira
          <input type="datetime-local" value={expira} onChange={(e) => setExpira(e.target.value)} className={campo} />
        </label>
      </div>
      {erro && <p className="text-[11px] text-red-400">{erro}</p>}
      <button type="button" onClick={gravar} disabled={aGravar} className="w-full rounded bg-[#D2A63C] py-1.5 text-xs font-semibold text-black hover:bg-[var(--mc-ouro)] disabled:opacity-50">
        {aGravar ? "A gravar…" : "Criar alerta"}
      </button>
      <p className="text-[10px] text-[var(--mc-fraco)]">Avalia no fecho de cada vela (como «Once Per Bar Close»).</p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelDisparos() {
  const [disparos, setDisparos] = useState<DisparoUI[] | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/mtmcharts/alertas", { cache: "no-store" })
      .then((r) => json<{ disparos: DisparoUI[] }>(r)).then((d) => setDisparos(d.disparos)).catch(() => setDisparos([]))
  }, [])
  return (
    <div className="space-y-2">
      <Titulo>Disparos</Titulo>
      {!disparos && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {disparos?.map((d) => (
        <div key={d.id} className="rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-subtil)] p-2 text-[11px]">
          <button type="button" onClick={() => setAberto(aberto === d.id ? null : d.id)} className="flex w-full items-center justify-between text-left">
            <span className="font-semibold text-[var(--mc-forte)]" translate="no">{d.simbolo} {d.tf} <span className={d.direcao === "buy" ? "text-emerald-400" : "text-red-400"}>{d.direcao}</span></span>
            <span className="flex items-center gap-1 text-[var(--mc-fraco)]">{quando(d.em)}<ChevronRight className={`h-3 w-3 transition ${aberto === d.id ? "rotate-90" : ""}`} /></span>
          </button>
          <div className="text-[var(--mc-fraco)]">→ {d.destino}{d.webhook_estado != null ? ` · HTTP ${d.webhook_estado}` : ""}{d.webhook_resposta ? ` · ${d.webhook_resposta.slice(0, 80)}` : ""}</div>
          {aberto === d.id && <pre className="mt-1 overflow-x-auto rounded bg-[var(--mc-fundo2)] p-2 text-[10px] text-[var(--mc-texto)]" translate="no">{JSON.stringify(d.corpo, null, 2)}</pre>}
        </div>
      ))}
      {disparos && !disparos.length && <p className="text-xs text-[var(--mc-fraco)]">Ainda nada disparou.</p>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

/** Estratégias da casa sem motor TS: correm pelo Pine original no servidor (/api/mtmcharts/casa/…/correr). */
const ESTRATEGIAS_SO_PINE: Array<{ chave: string; casa: string; rotulo: string; cor: string }> = [
  { chave: "aurum", casa: "AurumFlow", rotulo: "Aurum Flow", cor: "#F59E0B" },
]

/** O que o painel mostra: os motores TS e as só-Pine, com o webhook do alerta da casa (o que sai de facto). */
const LISTA_PAINEL: Array<{ chave: string; rotulo: string; cor: string; webhook: string | null; payload: (s: SinalComum, c: { ticker: string; exchange: string; timeframe: string }) => Record<string, unknown> }> = [
  ...ESTRATEGIAS_CHARTS.map((e) => ({ chave: e.chave, rotulo: e.rotulo, cor: e.cor, webhook: webhookDaCasa(PINE_DA_ESTRATEGIA[e.chave] ?? "") ?? e.webhook, payload: e.payload })),
  ...ESTRATEGIAS_SO_PINE.map((e) => ({ chave: e.chave, rotulo: e.rotulo, cor: e.cor, webhook: webhookDaCasa(e.casa), payload: (s: SinalComum) => (s.extra.corpo as Record<string, unknown>) ?? {} })),
]

/** Último alert() do Pine corrido no servidor → sinal comum (o JSON vai em extra.corpo). */
function sinalDoPine(r: { alertas?: Array<{ bar: number; tipo?: string; mensagem?: string }> } | undefined, velas: Array<{ t: number }>): SinalComum | null {
  const al = (r?.alertas ?? []).filter((x) => x.tipo === "alert" && x.mensagem)
  const ult = al[al.length - 1]
  if (!ult) return null
  let j: Record<string, unknown>
  try { j = JSON.parse(String(ult.mensagem)) } catch { return null }
  const lado = String(j.action ?? j.side ?? "").toLowerCase()
  const direcao = /buy|long/.test(lado) ? "buy" : /sell|short/.test(lado) ? "sell" : null
  if (!direcao) return null
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null)
  const tps = [j.tp1, j.tp2, j.tp3, j.tp4].map(num).filter((x): x is number => x != null)
  return { t: velas[ult.bar]?.t ?? 0, direcao, entrada: num(j.entry), sl: num(j.sl), tps, extra: { corpo: j } }
}

function PainelEstrategias({ simbolo, onTapToTrade }: { simbolo: string; onTapToTrade: (p: PedidoTap) => void }) {
  const [tf, setTf] = useState("M15")
  const [res, setRes] = useState<Record<string, SinalComum | null | "erro"> | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [f, mudarF] = useFiltro("mtmcharts_filtro_estrategias")
  const [soComSinal, setSoComSinal] = useState(false)
  useEffect(() => { try { setSoComSinal(localStorage.getItem("mtmcharts_so_com_sinal") === "1") } catch { /* ok */ } }, [])
  const mudarSoComSinal = (v: boolean) => { setSoComSinal(v); try { localStorage.setItem("mtmcharts_so_com_sinal", v ? "1" : "0") } catch { /* ok */ } }

  useEffect(() => {
    let vivo = true
    setRes(null)
    fetch(URL_VELAS(simbolo, tf, 3000))
      .then((r) => r.json())
      .then((d) => {
        const velas = d?.col ? deColunas(d.col) : d?.velas ?? []
        // Só velas fechadas, como no servidor.
        const seg = TIMEFRAMES.find((x) => x.chave === tf)?.seg ?? 900
        const fechadas = velas.length && (velas[velas.length - 1].t + seg) * 1000 > Date.now() ? velas.slice(0, -1) : velas
        const r: Record<string, SinalComum | null | "erro"> = {}
        for (const e of ESTRATEGIAS_CHARTS) {
          try { r[e.chave] = e.ultimoSinal(fechadas, simbolo) } catch { r[e.chave] = "erro" }
        }
        if (vivo) setRes(r)
        // Estratégias só em Pine (sem motor TS): o Pine original corre no servidor e o último alert()
        // dá o sinal, com o JSON tal e qual vai para o webhook.
        for (const e of ESTRATEGIAS_SO_PINE) {
          const digits = FICHAS.get(simbolo)?.digits
          fetch(`/api/mtmcharts/casa/${e.casa}/correr`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ velas: fechadas, ticker: simbolo, mintick: digits != null ? 10 ** -digits : undefined, tfSeg: seg }),
          })
            .then((x) => x.json())
            .then((d) => { if (vivo) setRes((cur) => ({ ...(cur ?? {}), [e.chave]: sinalDoPine(d?.r, fechadas) ?? (d?.r ? null : "erro") })) })
            .catch(() => { if (vivo) setRes((cur) => ({ ...(cur ?? {}), [e.chave]: "erro" })) })
        }
      })
      .catch(() => vivo && setRes({}))
    return () => { vivo = false }
  }, [simbolo, tf])

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Titulo>Estratégias · último sinal</Titulo>
        <select value={tf} onChange={(e) => setTf(e.target.value)} className="h-7 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1 text-[11px]">
          {TFS_ALERTA.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <BarraFiltros f={f} onMudar={mudarF} estrategias={LISTA_PAINEL.map((e) => e.rotulo)} comEstado={false} />
      <label className="flex items-center gap-1.5 text-[10.5px] text-[var(--mc-texto)]"><input type="checkbox" checked={soComSinal} onChange={(e) => mudarSoComSinal(e.target.checked)} className="h-3.5 w-3.5 accent-[#D2A63C]" />Só estratégias com sinal</label>
      <p className="text-[10px] text-[var(--mc-fraco)]">Calculado aqui, com os motores MTM portados do Pine. O JSON é o que o alerta envia ao webhook.</p>
      {!res && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {res && LISTA_PAINEL.map((e) => {
        const s = res[e.chave]
        const comSinal = !!s && s !== "erro"
        if (f.estrategia && e.rotulo !== f.estrategia) return null
        if (f.dir && (!comSinal || (s as SinalComum).direcao !== f.dir)) return null
        if (soComSinal && !comSinal) return null
        return (
          <div key={e.chave} className="space-y-1 text-[11px]">
            {s && s !== "erro" ? (
              <CartaoSinal digits={FICHAS.get(simbolo)?.digits}
                s={{ simbolo, direcao: s.direcao, entrada: s.entrada ?? null, sl: s.sl ?? null, tps: s.tps, estrategia: e.rotulo, cor: e.cor, tf, em: s.t }}
                onAbrir={() => setAberto(aberto === e.chave ? null : e.chave)}
                onTapToTrade={() => onTapToTrade({ simbolo, direcao: s.direcao, sl: s.sl ?? null, tp: s.tps[0] ?? null })} />
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-subtil)] px-2.5 py-2">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--mc-forte)]"><span className="h-2 w-2 rounded-full" style={{ background: e.cor }} />{e.rotulo}</span>
                <span className="text-[var(--mc-fraco)]">{s === "erro" ? "erro no motor" : "sem sinal"}</span>
              </div>
            )}
            {aberto === e.chave && s && s !== "erro" && (
              <pre className="mt-1 overflow-x-auto rounded bg-[var(--mc-fundo2)] p-2 text-[10px] text-[var(--mc-texto)]" translate="no">
                {JSON.stringify(e.payload(s as SinalComum, { ticker: simbolo, exchange: "", timeframe: tfTradingView(tf) }), null, 2)}
              </pre>
            )}
            <div className="px-1 text-[10px] text-[var(--mc-fraco)]">{e.webhook ? `webhook: ?strategy=${e.webhook} · toca no cartão para ver o JSON` : "só app / webhook próprio"}</div>
          </div>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelLista({ listas, precos, atual, onAbrir, onGravar }: { listas: Listas; precos: Record<string, { bid: number }>; atual: string; onAbrir: (s: string) => void; onGravar: (l: Listas) => void }) {
  const lista = listaAtiva(listas)
  const tem = lista.itens.includes(atual)
  const [menu, setMenu] = useState(false)
  const [novo, setNovo] = useState("")
  const [fechadas, setFechadas] = useState<Set<string>>(new Set())
  const [marcando, setMarcando] = useState<string | null>(null)
  // Preço anterior de cada símbolo: verde a subir, vermelho a descer, e um piscar no tick (como o TradingView).
  const anterior = useRef<Record<string, { bid: number; dir: number; em: number }>>({})
  for (const s of simbolosDe(lista)) {
    const b = precos[s]?.bid
    const a = anterior.current[s]
    if (b != null && (!a || a.bid !== b)) anterior.current[s] = { bid: b, dir: a ? Math.sign(b - a.bid) : 0, em: a ? Date.now() : 0 }
  }
  // Variação do dia: a abertura da vela diária de cada símbolo (cache das velas, 10 min).
  const [aberturas, setAberturas] = useState<Record<string, number>>({})
  const chaveSimbolos = simbolosDe(lista).join(",")
  useEffect(() => {
    let vivo = true
    const ler = async () => {
      const novo: Record<string, number> = {}
      for (const sym of chaveSimbolos.split(",").filter(Boolean).slice(0, 40)) {
        try {
          const r = await buscarRecentes(sym, "D1", 2)
          const v = r.velas[r.velas.length - 1]
          if (v) novo[sym] = v.o
        } catch { /* sem velas */ }
      }
      if (vivo) setAberturas(novo)
    }
    const t = setTimeout(ler, 1200)
    const id = setInterval(ler, 10 * 60_000)
    return () => { vivo = false; clearTimeout(t); clearInterval(id) }
  }, [chaveSimbolos])
  const [verVar, setVerVar] = useState<"pct" | "abs">("pct")
  const acao = (f: () => void) => { f(); setMenu(false) }
  const baixarTexto = () => {
    const blob = new Blob([exportarLista(lista)], { type: "text/plain" })
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${lista.nome.replace(/[^\w-]+/g, "_") || "lista"}.txt`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const teclado = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT") return
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const v = vizinho(lista, atual, e.key === "ArrowDown" ? 1 : -1)
      if (v) onAbrir(v)
    } else if ((e.key === "Delete" || e.key === "Backspace") && tem) onGravar(tirar(listas, atual))
  }
  let secaoAtual = ""
  const item = "flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[var(--mc-texto)] hover:bg-[var(--mc-hover,rgba(255,255,255,0.06))]"
  return (
    <div className="space-y-2 outline-none" tabIndex={0} onKeyDown={teclado} aria-label="Listas de observação (setas para mudar de símbolo)">
      <div className="relative flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} title="Escolher ou gerir listas"
          className="flex min-w-0 items-center gap-1 rounded-md px-1 py-0.5 text-xs font-semibold uppercase tracking-wide text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
          <ListChecks className="h-3.5 w-3.5 shrink-0 text-[#D2A63C]" /><span className="truncate">{lista.nome}</span><ChevronDown className="h-3 w-3 shrink-0" />
        </button>
        <button type="button" onClick={() => onGravar(tem ? tirar(listas, atual) : juntar(listas, [atual]))}
          className="flex shrink-0 items-center gap-1 rounded-md border border-[var(--mc-borda)] px-2 py-1 text-[11px] text-[var(--mc-texto)] hover:text-[var(--mc-forte)]">
          <Star className={`h-3 w-3 ${tem ? "fill-[#D2A63C] text-[#D2A63C]" : ""}`} />{tem ? "Tirar" : "Juntar"} {atual}
        </button>
        {menu && (
          <div className="absolute left-0 top-7 z-20 w-64 rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-fundo)] py-1 shadow-xl">
            <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">As minhas listas</p>
            {listas.listas.map((l) => (
              <button key={l.id} type="button" className={`${item} ${l.id === lista.id ? "text-[var(--mc-ouro)]" : ""}`} onClick={() => acao(() => onGravar(escolherLista(listas, l.id)))}>
                <span className="flex-1 truncate">{l.nome}</span><span className="text-[10px] text-[var(--mc-fraco)]">{simbolosDe(l).length}</span>
              </button>
            ))}
            <div className="my-1 h-px bg-[var(--mc-borda)]" />
            <button type="button" className={item} onClick={() => acao(() => { const n = window.prompt("Nome da nova lista"); if (n?.trim()) onGravar(criarLista(listas, n)) })}><Plus className="h-3.5 w-3.5" />Criar nova lista</button>
            <button type="button" className={item} onClick={() => acao(() => { const n = window.prompt("Novo nome", lista.nome); if (n?.trim()) onGravar(renomearLista(listas, n)) })}><Pencil className="h-3.5 w-3.5" />Mudar o nome</button>
            <button type="button" className={item} onClick={() => acao(() => onGravar(duplicarLista(listas)))}><Copy className="h-3.5 w-3.5" />Duplicar</button>
            <button type="button" className={item} onClick={() => acao(() => { const n = window.prompt("Nome da secção (ex.: Forex)"); if (n?.trim()) onGravar(juntarSecao(listas, n)) })}><Rows2 className="h-3.5 w-3.5" />Juntar secção</button>
            <button type="button" className={item} onClick={() => acao(() => onGravar(ordenarLista(listas, (a, b) => a.localeCompare(b))))}><ArrowDownAZ className="h-3.5 w-3.5" />Ordenar por símbolo</button>
            <button type="button" className={item} onClick={() => acao(() => { const t = window.prompt("Cola os símbolos (vírgulas ou linhas; ###Secção para secções)"); if (t) onGravar(juntar(listas, importar(t).filter((x) => !x.startsWith("### ")))) })}><Upload className="h-3.5 w-3.5" />Importar símbolos</button>
            <button type="button" className={item} onClick={() => acao(baixarTexto)}><Download className="h-3.5 w-3.5" />Exportar (.txt)</button>
            <button type="button" className={`${item} hover:text-[#F23645]`} onClick={() => acao(() => { if (window.confirm(`Apagar a lista «${lista.nome}»?`)) onGravar(apagarLista(listas)) })}><Trash2 className="h-3.5 w-3.5" />Apagar lista</button>
          </div>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const sy = importar(novo); if (sy.length) { onGravar(juntar(listas, sy.filter((x) => !x.startsWith("### ")))); setNovo("") } }} className="flex gap-1">
        <input value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Juntar símbolo (ex.: GBPJPY)" aria-label="Juntar símbolo à lista"
          className="min-w-0 flex-1 rounded-md border border-[var(--mc-borda)] bg-transparent px-2 py-1 text-xs text-[var(--mc-forte)] placeholder:text-[var(--mc-fraco)]" />
        <button type="submit" title="Juntar" className="rounded-md border border-[var(--mc-borda)] px-2 text-[var(--mc-texto)] hover:text-[var(--mc-forte)]"><Plus className="h-3.5 w-3.5" /></button>
      </form>
      <div className="flex px-1 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]">
        <span className="flex-1 pl-2.5">Símbolo</span><span className="w-20 text-right">Último</span>
        <button type="button" onClick={() => setVerVar(verVar === "pct" ? "abs" : "pct")} title="Variação do dia: % ou valor" className="w-16 text-right uppercase hover:text-[var(--mc-forte)]">{verVar === "pct" ? "Var %" : "Var"}</button>
      </div>
      <ul>
        {lista.itens.map((s) => {
          if (eSecao(s)) {
            secaoAtual = s
            const fechada = fechadas.has(s)
            return (
              <li key={s} className="group flex items-center gap-1 border-t border-[var(--mc-borda)] px-1 pt-2 pb-1">
                <button type="button" onClick={() => { const n = new Set(fechadas); if (fechada) n.delete(s); else n.add(s); setFechadas(n) }}
                  className="flex flex-1 items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
                  <ChevronRight className={`h-3 w-3 transition-transform ${fechada ? "" : "rotate-90"}`} />{nomeSecao(s)}
                </button>
                <button type="button" title="Subir" onClick={() => onGravar(moverItem(listas, s, "cima"))} className="hidden text-[10px] text-[var(--mc-fraco)] group-hover:block">▲</button>
                <button type="button" title="Tirar secção" onClick={() => onGravar(tirar(listas, s))} className="hidden text-[var(--mc-fraco)] hover:text-[#F23645] group-hover:block"><X className="h-3 w-3" /></button>
              </li>
            )
          }
          if (secaoAtual && fechadas.has(secaoAtual)) return null
          const pr = anterior.current[s]
          const marca = listas.marcas[s]
          return (
            <li key={s} className={`group relative flex items-center gap-1.5 rounded px-1 ${s === atual ? "bg-[#D2A63C]/10" : "hover:bg-[var(--mc-hover,rgba(255,255,255,0.05))]"}`}>
              <button type="button" title="Marcar com cor" onClick={() => setMarcando(marcando === s ? null : s)}
                className={`h-3 w-1 shrink-0 rounded-sm ${marca ? "" : "opacity-0 group-hover:opacity-40"}`} style={{ background: marca ?? "#787B86" }} />
              <button type="button" onClick={() => onAbrir(s)} className={`flex min-w-0 flex-1 items-center justify-between py-1.5 text-xs ${s === atual ? "text-[var(--mc-ouro)]" : "text-[var(--mc-texto)]"}`}>
                <span className="min-w-0 flex-1 truncate text-left font-semibold" translate="no">{s}</span>
                <span className={`w-20 rounded-sm text-right tabular-nums transition-colors duration-500 ${pr?.dir > 0 ? "text-[#089981]" : pr?.dir < 0 ? "text-[#F23645]" : "text-[var(--mc-texto)]"}`} translate="no"
                  style={pr && Date.now() - pr.em < 600 ? { background: pr.dir > 0 ? "rgba(8,153,129,0.18)" : "rgba(242,54,69,0.18)" } : undefined}>
                  {precos[s]?.bid != null ? precos[s].bid.toFixed(FICHAS.get(s)?.digits ?? digitosDe(s, precos[s].bid)) : "—"}
                </span>
                {(() => {
                  const b = precos[s]?.bid, o = aberturas[s]
                  if (b == null || !o) return <span className="w-16 text-right text-[var(--mc-fraco)]">—</span>
                  const dv = b - o, pct = (dv / o) * 100
                  return <span className={`w-16 text-right tabular-nums ${dv >= 0 ? "text-[#089981]" : "text-[#F23645]"}`} translate="no">
                    {verVar === "pct" ? `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%` : `${dv >= 0 ? "+" : ""}${dv.toFixed(FICHAS.get(s)?.digits ?? digitosDe(s, b))}`}
                  </span>
                })()}
              </button>
              <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                <button type="button" title="Subir" onClick={() => onGravar(moverItem(listas, s, "cima"))} className="text-[10px] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">▲</button>
                <button type="button" title="Descer" onClick={() => onGravar(moverItem(listas, s, "baixo"))} className="text-[10px] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">▼</button>
                <button type="button" title="Tirar da lista" onClick={() => onGravar(tirar(listas, s))} className="text-[var(--mc-fraco)] hover:text-[#F23645]"><X className="h-3 w-3" /></button>
              </span>
              {marcando === s && (
                <div className="absolute left-3 top-7 z-20 flex gap-1 rounded-md border border-[var(--mc-borda)] bg-[var(--mc-fundo)] p-1.5 shadow-xl">
                  {CORES_MARCA.map((c) => <button key={c} type="button" aria-label={`Marca ${c}`} onClick={() => { onGravar(marcar(listas, s, c)); setMarcando(null) }} className="h-4 w-4 rounded-sm" style={{ background: c }} />)}
                  <button type="button" title="Sem marca" onClick={() => { onGravar(marcar(listas, s, null)); setMarcando(null) }} className="grid h-4 w-4 place-items-center rounded-sm border border-[var(--mc-borda)] text-[var(--mc-fraco)]"><X className="h-3 w-3" /></button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {!simbolosDe(lista).length && <p className="px-1 text-xs text-[var(--mc-fraco)]">Lista vazia. Escreve um símbolo acima ou usa «Juntar».</p>}
    </div>
  )
}

/** Filtros dos painéis de sinais (MTM Alerts e Estratégias), guardados no browser. */
type FiltroSinais = { estrategia: string; simbolo: string; dir: "" | "buy" | "sell"; estado: "" | "abertos" | "fechados" }
const FILTRO_VAZIO: FiltroSinais = { estrategia: "", simbolo: "", dir: "", estado: "" }
function useFiltro(chave: string) {
  const [f, setF] = useState<FiltroSinais>(FILTRO_VAZIO)
  useEffect(() => { try { const v = localStorage.getItem(chave); if (v) setF({ ...FILTRO_VAZIO, ...JSON.parse(v) }) } catch { /* ok */ } }, [chave])
  const mudar = (p: Partial<FiltroSinais>) => setF((a) => { const n = { ...a, ...p }; try { localStorage.setItem(chave, JSON.stringify(n)) } catch { /* ok */ } return n })
  return [f, mudar] as const
}
/**
 * Tap to Trade só em ideias ainda válidas que não encheram (19/12, Ricardo): `pending` = a entrada
 * ainda não foi tocada. `active` (já preenchida), saídas, SL, BE, expiradas, descartadas e
 * filtradas ficam só com «Copiar».
 */
const podeTapToTrade = (e: string | null | undefined) => (e ?? "").toLowerCase() === "pending"
const estadoFechado = (e: string | null | undefined) => !!e && /exit|tp|sl|stop|be|break|clos|fech|cancel|expir|loss|win/i.test(e) && !/^active|pend|open|entry/i.test(e)
function BarraFiltros({ f, onMudar, estrategias, simbolos, comEstado = true }: { f: FiltroSinais; onMudar: (p: Partial<FiltroSinais>) => void; estrategias: string[]; simbolos?: string[]; comEstado?: boolean }) {
  const sel = "h-7 min-w-0 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1 text-[11px] text-[var(--mc-texto)]"
  const ativos = (f.estrategia ? 1 : 0) + (f.simbolo ? 1 : 0) + (f.dir ? 1 : 0) + (f.estado ? 1 : 0)
  return (
    <div className="flex flex-wrap items-center gap-1">
      <select aria-label="Estratégia" value={f.estrategia} onChange={(e) => onMudar({ estrategia: e.target.value })} className={`${sel} max-w-[130px] flex-1`}>
        <option value="">Todas as estratégias</option>
        {estrategias.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      {simbolos && (
        <select aria-label="Símbolo" value={f.simbolo} onChange={(e) => onMudar({ simbolo: e.target.value })} className={`${sel} max-w-[100px]`}>
          <option value="">Todos os símbolos</option>
          {simbolos.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      )}
      <div className="flex overflow-hidden rounded border border-[var(--mc-borda)] text-[10.5px]">
        {([["", "Todos"], ["buy", "Compra"], ["sell", "Venda"]] as const).map(([v, r]) => (
          <button key={v} type="button" onClick={() => onMudar({ dir: v })}
            className={`px-1.5 py-1 ${f.dir === v ? "bg-[#D2A63C] font-semibold text-black" : "text-[var(--mc-texto)] hover:text-[var(--mc-forte)]"}`}>{r}</button>
        ))}
      </div>
      {comEstado && (
        <select aria-label="Estado" value={f.estado} onChange={(e) => onMudar({ estado: e.target.value as FiltroSinais["estado"] })} className={sel}>
          <option value="">Qualquer estado</option>
          <option value="abertos">Em curso</option>
          <option value="fechados">Terminados</option>
        </select>
      )}
      {ativos > 0 && <button type="button" onClick={() => onMudar(FILTRO_VAZIO)} className="px-1 text-[10.5px] text-[var(--mc-ouro,#D2A63C)] hover:underline">Limpar ({ativos})</button>}
    </div>
  )
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--mc-fraco)]"><ListChecks className="h-3.5 w-3.5 text-[#D2A63C]" />{children}</h2>
}

/** A barra de baixo do TradingView: intervalos de datas (1D … Tudo) e o relógio com o fuso. */
function BarraIntervalos({ grafico, onLista }: { grafico: () => any; onLista?: () => void }) {
  const [agora, setAgora] = useState<Date | null>(null)
  useEffect(() => { setAgora(new Date()); const t = setInterval(() => setAgora(new Date()), 1000); return () => clearInterval(t) }, [])
  const DIA = 86400
  const ir = (k: string) => {
    const chart = grafico()
    if (!chart) return
    const ts = chart.timeScale()
    if (k === "tudo") { ts.fitContent(); return }
    const fim = Math.floor(Date.now() / 1000)
    const ini = k === "ytd" ? Math.floor(new Date(new Date().getFullYear(), 0, 1).getTime() / 1000)
      : fim - ({ "1d": 1, "5d": 5, "1m": 30, "3m": 91, "6m": 182, "1a": 365 } as Record<string, number>)[k] * DIA
    try { ts.setVisibleRange({ from: ini, to: fim }) } catch { ts.fitContent() }
  }
  const fuso = agora ? (() => { const m = -agora.getTimezoneOffset(); return `UTC${m >= 0 ? "+" : "−"}${Math.floor(Math.abs(m) / 60)}${m % 60 ? ":" + String(Math.abs(m) % 60).padStart(2, "0") : ""}` })() : ""
  return (
    // No telemóvel esta barra sai (23/12, Ricardo: «que não entupa visualmente»): a lista já está nos
    // ícones do painel de baixo e o zoom faz-se com os dedos no gráfico.
    <div className="hidden h-8 shrink-0 items-center gap-0.5 overflow-x-auto border-t border-[var(--mc-borda)] px-2 text-[12px] [scrollbar-width:none] md:flex">
      {onLista && (
        <button type="button" onClick={onLista} className="mr-1 flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[var(--mc-forte)] hover:bg-[var(--mc-borda)] md:hidden">
          Lista de observação <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}
      {([["1d", "1D"], ["5d", "5D"], ["1m", "1M"], ["3m", "3M"], ["6m", "6M"], ["ytd", "YTD"], ["1a", "1A"], ["tudo", "Tudo"]] as const).map(([k, r]) => (
        <button key={k} type="button" onClick={() => ir(k)} className="shrink-0 rounded px-1.5 py-0.5 text-[var(--mc-texto)] hover:bg-[var(--mc-borda)]">{r}</button>
      ))}
      {/* O relógio só no ecrã largo: no telemóvel partia-se em duas linhas e empurrava os intervalos. */}
      <span className="ml-auto hidden shrink-0 whitespace-nowrap tabular-nums text-[var(--mc-fraco)] md:inline" translate="no">
        {agora ? `${agora.toLocaleTimeString("pt-PT")} ${fuso}` : ""}
      </span>
    </div>
  )
}
