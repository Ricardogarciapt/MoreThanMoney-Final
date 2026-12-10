"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { ehAppNativaPorUA } from "@/lib/app-nativa"
import { BarChart3, CandlestickChart, ChevronDown, Layers, List, Loader2, Search, User, X, type LucideIcon } from "lucide-react"
import { normalizarVolume } from "@/lib/mtmfunded/simulado/matematica"
import { valorDoPip } from "@/lib/mtmfunded/simulado/ordens"
import { arredAosDigitos } from "@/lib/webtrader/formato"
import { px, usd } from "./api"
import AnelMargem from "./anel-margem"
import LoteEditavel from "./lote-editavel"
import FundedWatchlist from "./funded-watchlist"
import { EstadoMercado, Sentimento } from "./estado-mercado"
import { useRascunho } from "./rascunho-ordem"
import { useUmClique } from "./um-clique"
import { useGraficoVisivel } from "./grafico-visivel"
import { useArrastoVertical, useEscFecha, useFolhaArrastavel } from "./use-arrasto"
import { useMediaQuery } from "./use-media"
import { MQ_PAINEL_AO_LADO } from "@/lib/webtrader/layout"
import { AplicarPrefill, FaixaPrefill, GraficoConta, ProvedorRascunho, type TraderBase } from "./trader-contexto"
const CalendarioEconomico = dynamic(() => import("./calendario-economico"), { ssr: false })

/**
 * O MODO SIMPLE — telemóvel primeiro, sem ruído.
 *
 *  · o GRÁFICO ocupa o ecrã; por cima, só o símbolo (toque → lista) e a equity (toque → conta);
 *  · em baixo, SELL | volume | BUY grandes. Tocar abre o TICKET numa folha que sobe (com a
 *    negociação num clique ligada, tocar ENVIA — como no MT5/TradeLocker);
 *  · a GAVETA de baixo tem Posições · Ordens · Histórico · Mais, que se deslizam para o lado. A pega
 *    ARRASTA-SE (rato e dedo): para cima aumenta, para baixo encolhe até ficar só a barra dos
 *    separadores; um toque na pega abre/fecha. O gráfico fica com o espaço que sobra. A altura
 *    escolhida fica guardada (useGaveta);
 *  · «Mostrar gráfico» desligado (barra do gráfico): a gaveta fica com o ecrã todo;
 *  · tablet deitado (≥ 900 px em paisagem, lib/webtrader/layout.ts): a gaveta passa para o LADO do
 *    gráfico, com a altura toda — o gráfico fica com a largura que sobra.
 * As folhas fecham-se a arrastar para baixo (pega, cabeçalho ou conteúdo no topo — use-arrasto.ts),
 * com Esc, ou a tocar fora.
 */

type FolhaAberta = null | "ticket" | "mercado" | "pesquisa" | "conta"
/** O calendário não é da conta (é do mercado): o SIMPLE junta-o sempre aos painéis «Mais». */
const CALENDARIO = "__calendario"

/**
 * As secções do /webtrader aberto sozinho (browser/PWA), na barra de baixo — a arrumação das
 * plataformas de corretora no telemóvel. Cada secção é uma peça que já existia (lista, gráfico,
 * gaveta, «Mais», resumo da conta): a barra só escolhe qual ocupa o ecrã.
 *
 * Dentro da app-mobile NÃO aparece: a app já tem a sua barra de separadores (e as apps nativas a do
 * sistema) — duas barras empilhadas era a mesma função duas vezes. O mesmo nas apps nativas que abrem
 * o /webtrader numa WebView com a barra delas (MTM Auto, MTM System — lib/app-nativa.ts). Aí fica a gaveta, que tem as
 * mesmas secções em separadores.
 */
type Seccao = "mercados" | "grafico" | "negociacoes" | "insights" | "conta"
const SECCOES: Array<[Seccao, string, LucideIcon]> = [
  ["mercados", "Mercados", List], ["grafico", "Gráfico", CandlestickChart], ["negociacoes", "Negociações", Layers],
  ["insights", "Insights", BarChart3], ["conta", "Conta", User],
]

const CHAVE_GAVETA = "mtmfunded_simples_gaveta"
/** Abaixo disto, largar a pega fecha a gaveta (fica só a barra dos separadores). */
const MIN_ABERTA = 72
const alturaPadrao = () => Math.min(Math.round((typeof window === "undefined" ? 800 : window.innerHeight) * 0.44), 400)
/** O máximo: o gráfico nunca desaparece por arrasto (fica pelo menos com ~140 px + o topo). */
const alturaMaxima = () => Math.max(160, Math.round((typeof window === "undefined" ? 800 : window.innerHeight) - 260))
const limitar = (h: number) => Math.max(0, Math.min(alturaMaxima(), Math.round(h)))

/**
 * A gaveta arrastável: `altura` é a altura do conteúdo quando aberta; `aoVivo` é a do arrasto em
 * curso (sem transição, para seguir o dedo). Guarda {aberta, altura} no dispositivo.
 */
function useGaveta() {
  const [aberta, setAbertaEstado] = useState(false)
  const [altura, setAlturaEstado] = useState<number>(400)
  const [aoVivo, setAoVivo] = useState<number | null>(null)
  // Os valores de agora, para as acções não dependerem de closures velhas.
  const atual = useRef({ aberta: false, altura: 400 })
  const aplicar = useCallback((a: boolean, h: number, guardar = true) => {
    atual.current = { aberta: a, altura: h }
    setAbertaEstado(a); setAlturaEstado(h)
    if (guardar) { try { localStorage.setItem(CHAVE_GAVETA, JSON.stringify({ aberta: a, altura: h })) } catch { /* ok */ } }
  }, [])
  useEffect(() => {
    let h = alturaPadrao()
    let a = false
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_GAVETA) || "null") as { aberta?: boolean; altura?: number } | null
      if (v && typeof v.altura === "number" && v.altura >= MIN_ABERTA) h = limitar(v.altura)
      if (v?.aberta === true) a = true
    } catch { /* sem armazenamento: valores por defeito */ }
    aplicar(a, h, false)
  }, [aplicar])
  const setAberta = useCallback((a: boolean | ((x: boolean) => boolean)) => {
    const n = typeof a === "function" ? a(atual.current.aberta) : a
    aplicar(n, atual.current.altura)
  }, [aplicar])
  /** Larga numa altura: abaixo do mínimo fecha (e guarda a altura boa anterior para reabrir). */
  const fixar = useCallback((h: number) => {
    const n = limitar(h)
    if (n < MIN_ABERTA) aplicar(false, atual.current.altura)
    else aplicar(true, n)
  }, [aplicar])
  return { aberta, setAberta, altura, aoVivo, setAoVivo, fixar }
}

export default function LayoutSimples({ t }: { t: TraderBase }) {
  if (!t.simbolo) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#D2A63C]" /></div>
  return (
    <ProvedorRascunho t={t} ficha={t.simbolo} volume={t.volume} setVolume={t.setVolume}>
      <AplicarPrefill prefill={t.prefill} simboloInicial={t.simboloInicial} />
      <Conteudo t={t} />
    </ProvedorRascunho>
  )
}

function Conteudo({ t }: { t: TraderBase }) {
  const k = useRascunho()
  const umClique = useUmClique()
  const s = t.simbolo!
  const preco = t.vivos[s.symbol]
  const [folha, setFolha] = useState<FolhaAberta>(null)
  const gav = useGaveta()
  const gaveta = gav.aberta
  const setGaveta = gav.setAberta
  const [graficoVisivel] = useGraficoVisivel()
  const [sep, setSep] = useState(0)
  const principais = t.paineis.filter((x) => x.principal)
  // «A minha conta» já abre no toque na equity (e na secção Conta) e o «Registo» é ferramenta do PRO:
  // no «Mais» do SIMPLE eram a mesma coisa duas vezes (09/12).
  const extras = [...t.paineis.filter((x) => !x.principal && x.chave !== "conta" && x.chave !== "registo"), { chave: CALENDARIO, nome: "Calendário" }]
  const [mais, setMais] = useState<string>(extras[0].chave)
  const [envio, setEnvio] = useState<"buy" | "sell" | null>(null)
  const faixa = useRef<HTMLDivElement>(null)
  // Tablet deitado: a gaveta vai para o lado, com a altura toda (só com o gráfico à vista).
  const aoLado = useMediaQuery(MQ_PAINEL_AO_LADO) && graficoVisivel
  // Gráfico escondido (ou gaveta ao lado): a gaveta fica aberta e com o espaço todo (sem pega).
  // Só no /webtrader sozinho (ver SECCOES); no tablet deitado a gaveta já fica ao lado.
  const [nativa, setNativa] = useState(false)
  useEffect(() => { setNativa(ehAppNativaPorUA()) }, [])
  const comSeccoes = (usePathname() ?? "").startsWith("/webtrader") && !aoLado && !nativa
  const [seccao, setSeccao] = useState<Seccao>("grafico")
  const cheia = !graficoVisivel || aoLado || (comSeccoes && seccao !== "grafico")

  // Um alerta/ideia com direção abre logo o ticket (o resumo já vem escolhido).
  useEffect(() => { if (k.r.escolhido) setFolha("ticket") }, [k.r.escolhido])

  const irPara = (i: number) => {
    setSep(i)
    setGaveta(true)
    faixa.current?.scrollTo({ left: i * (faixa.current.clientWidth || 1), behavior: "smooth" })
  }
  /** O painel que o toque na equity abre — cada conta tem o seu resumo, com a chave «conta». */
  const painelConta = t.paineis.find((x) => x.chave === "conta")
  /** Um painel saltar para outro pela CHAVE (o histórico abre a nota no diário) — principal ou «Mais». */
  const irParaChave = (chave: string) => {
    const i = principais.findIndex((x) => x.chave === chave)
    if (i >= 0) return irPara(i)
    if (extras.some((x) => x.chave === chave)) { setMais(chave); irPara(principais.length) }
  }
  const aoDeslizar = () => {
    const el = faixa.current
    if (!el) return
    const i = Math.round(el.scrollLeft / (el.clientWidth || 1))
    if (i !== sep) setSep(i)
  }

  const passo = s.volume_step || 0.01
  /**
   * TIPO DE ORDEM no SIMPLE (09/12, pedido do Ricardo): Mercado, Limit ou Stop, sem sair da barra.
   * Numa pendente escolhe-se só a DISTÂNCIA em pips; o preço de cada lado sai dela e é sempre válido
   * (Buy Limit abaixo do Ask, Sell Limit acima do Bid; Stop ao contrário). O preço exato afina-se no
   * ticket ou arrastando a linha no gráfico.
   */
  const { tipo: tipoOrdem, setTipo: setTipoOrdem, pips: distPips, setPips: setDistPips, sl: slPips, tp: tpPips, setNivel } = useTipoSimples()
  const precoDoLado = (lado: "buy" | "sell"): number | null => {
    if (!preco) return null
    if (tipoOrdem === "mercado") return lado === "buy" ? preco.ask : preco.bid
    const d = distPips * s.pip_size
    const afastar = tipoOrdem === "limit" ? (lado === "buy" ? -1 : 1) : (lado === "buy" ? 1 : -1)
    return arredAosDigitos((lado === "buy" ? preco.ask : preco.bid) + afastar * d, s.digits)
  }
  const carregar = (lado: "buy" | "sell") => {
    const fixo = (n: number) => (n > 0 ? { modo: "pips" as const, valor: n } : null)
    // SL/TP da barra (em pips a partir da entrada) valem para os três tipos (09/12): a mercado a
    // entrada é o ask/bid do momento; numa pendente é o preço da pendente.
    const tipo = tipoOrdem === "mercado"
      ? { tipo: "mercado" as const, entrada: null, sl: null, tp: null, fixos: { sl: fixo(slPips), tp: fixo(tpPips) } }
      : { tipo: tipoOrdem, entrada: precoDoLado(lado), sl: null, tp: null, fixos: { sl: fixo(slPips), tp: fixo(tpPips) } }
    // SL/TP de uma pendente (pedido do Ricardo, 09/12): em pips a partir da ENTRADA da pendente, já
    // resolvidos para o lado certo pelo rascunho (fixos em pips). 0 = sem SL/TP. Afinam-se no ticket.
    if (umClique.ligado) {
      if (k.aEnviar || umClique.ocupado || envio) return
      k.set({ lado, visivel: true, ...tipo })
      setEnvio(lado)
      return
    }
    k.set({ lado, visivel: true, escolhido: false, ...tipo })
    setFolha("ticket")
  }
  // Num clique: o lado muda primeiro, a ordem sai no render seguinte já com os níveis desse lado.
  useEffect(() => {
    if (!envio || k.r.lado !== envio) return
    setEnvio(null)
    if (k.temErros || k.entrada == null) { k.set({ escolhido: true }); setFolha("ticket") }
    else void k.enviar()
  }, [envio, k.r.lado]) // eslint-disable-line react-hooks/exhaustive-deps

  const semPreco = !preco?.fresco

  const ocupado = umClique.ligado && (k.aEnviar || umClique.ocupado || envio != null)

  const topo = (
    <>
      {/* Topo: símbolo (→ lista) · preço · estado · equity (→ conta) */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[#2A2E39] bg-[#131722] px-2.5 py-1.5">
        {/* A lupa à vista, como nas apps de corretora: o símbolo também abre a lista, mas ninguém o adivinhava. */}
        <button onClick={() => setFolha("pesquisa")} className="-ml-1 grid h-11 w-10 shrink-0 place-items-center rounded-lg text-zinc-300 active:bg-white/5" aria-label="Procurar ativo">
          <Search className="h-5 w-5" />
        </button>
        <button onClick={() => setFolha("mercado")} className="flex min-h-[44px] min-w-0 items-center gap-1 rounded-lg px-1 py-0.5 text-left active:bg-white/5" aria-label="escolher símbolo">
          <span className="text-[16px] font-bold text-white">{s.symbol}</span>
          <ChevronDown className="h-4 w-4 text-zinc-500" />
        </button>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="font-mono text-[12px] text-zinc-300">{px(preco?.bid, s.digits)}</span>
          <EstadoMercado simbolo={s} compacto />
        </div>
        {/* Equity + anel do nível de margem: um toque abre o resumo da conta */}
        <button onClick={() => setFolha("conta")} className="ml-auto flex min-h-[44px] items-center gap-2 rounded-lg px-2 py-0.5 active:bg-white/5" aria-label="ver conta">
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[9.5px] uppercase tracking-wide text-zinc-500">Equity</span>
            <span className={`font-mono text-[13px] font-semibold ${(t.carteira.flutuante ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{usd(t.carteira.equity)} $</span>
          </span>
          <AnelMargem nivel={t.carteira.nivelMargem} />
        </button>
      </div>
      {t.avisos}
      <FaixaPrefill t={t} />
    </>
  )

  const grafico = (
    // O gráfico, em ecrã inteiro (escondido: fica só a barra dele, e a gaveta ocupa o resto)
    <div className={graficoVisivel ? "min-h-0 flex-1" : "shrink-0"}>
      <GraficoConta t={t} ficha={s} preencher={graficoVisivel} />
    </div>
  )

  // A margem que esta ordem prende, antes de carregar: a mesma conta do ticket (rascunho), não outra.
  const margemOrdem = k.resumo.margem
  // Valor de 1 pip para o lote escolhido (o mesmo cálculo do ticket), para mostrar o risco/ganho em $.
  const valorPipBarra = preco ? valorDoPip(s, t.volume, (preco.bid + preco.ask) / 2, k.precos) : null
  // Barra de ordem à maneira das apps de corretora: a margem por cima; VENDER (bid) | lotes | COMPRAR
  // (ask) com o preço grande e o lado por baixo; o lote escreve-se à mão (LoteEditavel).
  const nomeTipo = tipoOrdem === "mercado" ? "" : tipoOrdem === "limit" ? " Limit" : " Stop"
  const botoes = t.podeNegociar && (
    <div className="shrink-0 border-t border-[#2A2E39] bg-[#131722] px-2 pb-1.5 pt-1">
      <div className="flex items-center gap-2 pb-1 text-[11.5px] text-zinc-400">
        <div role="radiogroup" aria-label="Tipo de ordem" className="flex shrink-0 rounded-md border border-[#2A2E39] p-0.5">
          {([["mercado", "Mercado"], ["limit", "Limit"], ["stop", "Stop"]] as const).map(([v, nome]) => (
            <button key={v} type="button" role="radio" aria-checked={tipoOrdem === v} onClick={() => setTipoOrdem(v)}
              className={`min-h-[30px] rounded px-2.5 text-[11.5px] font-semibold ${tipoOrdem === v ? "bg-[#D2A63C]/20 text-[#E9C46A]" : "text-zinc-400"}`}>{nome}</button>
          ))}
        </div>
        {tipoOrdem !== "mercado" && (
          <div className="flex shrink-0 items-center rounded-md border border-[#2A2E39]" aria-label="Distância ao preço, em pips">
            <button type="button" onClick={() => setDistPips(Math.max(1, distPips - (distPips > 10 ? 5 : 1)))} aria-label="menos pips" className="grid h-[30px] w-7 place-items-center text-zinc-300">−</button>
            <CampoPips valor={distPips} minimo={1} rotulo="distância" deposPreco={(v) => (preco ? Math.abs(v - (preco.bid + preco.ask) / 2) / s.pip_size : null)} onMudar={setDistPips} />
            <button type="button" onClick={() => setDistPips(distPips + (distPips >= 10 ? 5 : 1))} aria-label="mais pips" className="grid h-[30px] w-7 place-items-center text-zinc-300">+</button>
          </div>
        )}
        <span className="ml-auto truncate">
          Margem <span className="font-mono font-semibold text-zinc-100">{margemOrdem == null ? "—" : `~${usd(margemOrdem)} $`}</span>
          {k.erros.margem && <span className="text-rose-300"> · insuficiente</span>}
        </span>
      </div>
      {/* SL e TP (09/12): escrevem-se em pips OU em preço (um preço converte-se na distância à entrada);
          ao lado, o risco e o ganho em $ para o lote escolhido. */}
      <div translate="no" className="notranslate flex items-center gap-1.5 pb-1 text-[10.5px] text-zinc-400" title="pips ou preço · a contar da entrada">
        {([["sl", "SL", slPips], ["tp", "TP", tpPips]] as const).map(([campo, nome, v]) => (
          <div key={campo} className="flex min-w-0 flex-1 items-center rounded-md border border-[#2A2E39]" aria-label={`${nome} em pips ou preço, a partir da entrada`}>
            <span className={`pl-1.5 text-[10.5px] font-semibold ${campo === "sl" ? "text-rose-300" : "text-emerald-300"}`}>{nome}</span>
            <button type="button" onClick={() => setNivel(campo, passoNivel(v, -1))} aria-label={`menos pips no ${nome}`} className="grid h-[28px] w-5 shrink-0 place-items-center text-zinc-300">−</button>
            <CampoPips valor={v} minimo={0} rotulo={nome} deposPreco={(x) => {
              // O lado só se sabe ao tocar em Vender/Comprar: a distância conta-se do preço médio
              // (mais a distância da pendente, quando há), e afina-se depois no ticket ou no gráfico.
              if (!preco) return null
              const meio = (preco.bid + preco.ask) / 2
              const d = Math.abs(x - meio) / s.pip_size
              return tipoOrdem === "mercado" ? d : Math.max(0, d - distPips)
            }} onMudar={(n) => setNivel(campo, n)} />
            <button type="button" onClick={() => setNivel(campo, passoNivel(v, 1))} aria-label={`mais pips no ${nome}`} className="grid h-[28px] w-5 shrink-0 place-items-center text-zinc-300">+</button>
            {v > 0 && valorPipBarra != null && (
              <span className={`ml-auto truncate pr-1.5 font-mono text-[10px] ${campo === "sl" ? "text-rose-300/80" : "text-emerald-300/80"}`}>{campo === "sl" ? "−" : "+"}{usd(v * valorPipBarra)} $</span>
            )}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_1.35fr_1fr] items-stretch gap-1.5">
        <button disabled={semPreco || ocupado} onClick={() => carregar("sell")} aria-label={`Vender${nomeTipo} ${t.volume} ${s.symbol}${umClique.ligado ? " (num clique)" : ""}`} className="flex min-h-[52px] flex-col items-center justify-center rounded-xl bg-[#F23645] px-1 text-white active:brightness-90 disabled:bg-white/[0.06] disabled:text-zinc-500">
          <span className="font-mono text-[15px] font-semibold leading-tight">{px(precoDoLado("sell"), s.digits)}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">Vender{nomeTipo}</span>
        </button>
        <LoteEditavel volume={t.volume} passo={passo} simbolo={s.symbol} normalizar={(v) => normalizarVolume(s, Math.max(s.volume_min, v))} onMudar={t.setVolume} />
        <button disabled={semPreco || ocupado} onClick={() => carregar("buy")} aria-label={`Comprar${nomeTipo} ${t.volume} ${s.symbol}${umClique.ligado ? " (num clique)" : ""}`} className="flex min-h-[52px] flex-col items-center justify-center rounded-xl bg-[#089981] px-1 text-white active:brightness-90 disabled:bg-white/[0.06] disabled:text-zinc-500">
          <span className="font-mono text-[15px] font-semibold leading-tight">{px(precoDoLado("buy"), s.digits)}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">Comprar{nomeTipo}</span>
        </button>
      </div>
    </div>
  )

  const gavetaEl = (
      /* A gaveta: pega (arrasta-se) + separadores; o conteúdo desliza para o lado */
      // Sem safe-area aqui: quem está na borda do ecrã já a reserva (o <main> do /webtrader, a barra
      // da app-mobile) — com as duas, o iPhone perdia ~34 px por baixo dos separadores.
      <div className={`${cheia ? "flex min-h-0 flex-1 flex-col" : "shrink-0"} ${aoLado ? "border-l" : "border-t"} border-[#2A2E39] bg-[#1E222D]`}>
        {!cheia && <PegaGaveta gav={gav} />}
        <div role="tablist" className="flex shrink-0">
          {[...principais.map((x) => [x.nome, x.contagem ?? 0] as const), ["Mais", 0] as const].map(([nome, n], i) => {
            const ativo = (gaveta || cheia) && sep === i
            return (
              <button key={nome} role="tab" aria-selected={ativo} onClick={() => (ativo ? (cheia ? undefined : setGaveta(false)) : irPara(i))}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-1 border-b-2 py-2 text-[12.5px] ${ativo ? "border-[#D2A63C] text-white" : "border-transparent text-zinc-400"}`}>
                {nome}{n > 0 && <span className="rounded bg-[#D2A63C] px-1 text-[10px] font-bold text-black">{n}</span>}
              </button>
            )
          })}
        </div>
        <div
          className={`overflow-hidden ${cheia ? "min-h-0 flex-1" : gav.aoVivo == null ? "transition-[height] duration-200" : ""}`}
          style={cheia ? undefined : { height: gav.aoVivo ?? (gaveta ? Math.min(gav.altura, alturaMaxima()) : 0) }}
        >
          <div ref={faixa} onScroll={aoDeslizar} className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
            {principais.map((x) => (
              <div key={x.chave} className="h-full w-full shrink-0 snap-start overflow-y-auto">
                {x.conteudo({ irPara: irParaChave, denso: false, fechar: () => setGaveta(false) })}
              </div>
            ))}
            <div className="h-full w-full shrink-0 snap-start overflow-y-auto">
              <div className="sticky top-0 z-10 flex gap-1 overflow-x-auto bg-[#1E222D] px-2 py-1.5">
                {extras.map((x) => (
                  <button key={x.chave} onClick={() => setMais(x.chave)} aria-pressed={mais === x.chave} className={`min-h-[36px] shrink-0 rounded-full border px-3 py-1 text-[11.5px] ${mais === x.chave ? "border-[#D2A63C] bg-[#D2A63C]/15 text-[#D2A63C]" : "border-white/10 text-zinc-400"}`}>{x.nome}</button>
                ))}
              </div>
              {sep === principais.length && (gaveta || cheia) && (
                mais === CALENDARIO
                  ? <CalendarioEconomico altura="42dvh" />
                  : t.paineis.find((x) => x.chave === mais)?.conteudo({ irPara: irParaChave, denso: false, fechar: () => setGaveta(false) })
              )}
            </div>
          </div>
        </div>
      </div>
  )

  const escolherSeccao = (x: Seccao) => {
    setSeccao(x)
    if (x === "negociacoes") irPara(0)
    if (x === "insights") {
      const estat = extras.find((e) => e.chave === "estatisticas") ?? extras[0]
      setMais(estat.chave)
      irPara(principais.length)
    }
  }

  const barraSeccoes = comSeccoes && (
    <nav aria-label="Secções do WebTrader" className="grid shrink-0 grid-cols-5 border-t border-[#2A2E39] bg-[#0E1016]">
      {SECCOES.map(([x, nome, Icone]) => {
        const ativa = seccao === x
        return (
          <button key={x} type="button" onClick={() => escolherSeccao(x)} aria-current={ativa ? "page" : undefined}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10.5px] ${ativa ? "text-[#D2A63C]" : "text-zinc-500 active:text-zinc-300"}`}>
            <Icone className="h-5 w-5" strokeWidth={ativa ? 2.2 : 1.8} />
            <span className="max-w-full truncate px-0.5">{nome}</span>
          </button>
        )
      })}
    </nav>
  )

  if (comSeccoes && seccao !== "grafico") {
    return (
      <>
        {topo}
        {seccao === "mercados" && (
          <div className="min-h-0 flex-1 overflow-y-auto p-1">
            <FundedWatchlist precos={t.vivos} selecionado={s.symbol} onSelecionar={(x) => { t.selecionar(x); setSeccao("grafico") }} onVisiveis={t.setVisiveis} preencher />
          </div>
        )}
        {(seccao === "negociacoes" || seccao === "insights") && gavetaEl}
        {seccao === "conta" && (
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            <div className="mb-2 flex items-center gap-2 px-1 text-[11.5px]"><span className="text-zinc-500">Sentimento {s.symbol}</span><Sentimento symbol={s.symbol} /></div>
            {painelConta?.conteudo({ irPara: (c) => { escolherSeccao("negociacoes"); irParaChave(c) }, denso: false, fechar: () => setSeccao("grafico") })}
          </div>
        )}
        {barraSeccoes}
        {folha === "ticket" && (
          <Folha titulo="Nova ordem" onFechar={() => { setFolha(null); k.limpar(); k.setFerramenta(null) }}>
            {t.ticket}
          </Folha>
        )}
        {(folha === "mercado" || folha === "pesquisa") && (
          <Folha titulo={folha === "pesquisa" ? "Procurar ativo" : "Mercado"} onFechar={() => setFolha(null)}>
            <FundedWatchlist precos={t.vivos} selecionado={s.symbol} onSelecionar={(x) => { t.selecionar(x); setFolha(null); setSeccao("grafico") }} onVisiveis={t.setVisiveis} focarPesquisa={folha === "pesquisa"} />
          </Folha>
        )}
      </>
    )
  }

  return (
    <>
      {topo}
      {aoLado ? (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">{grafico}{botoes}</div>
          <div className="flex w-[min(400px,40%)] shrink-0 flex-col">{gavetaEl}</div>
        </div>
      ) : (
        <>{grafico}{botoes}{gavetaEl}</>
      )}
      {barraSeccoes}

      {folha === "ticket" && (
        <Folha titulo="Nova ordem" onFechar={() => { setFolha(null); k.limpar(); k.setFerramenta(null) }}>
          {t.ticket}
        </Folha>
      )}
      {(folha === "mercado" || folha === "pesquisa") && (
        <Folha titulo={folha === "pesquisa" ? "Procurar ativo" : "Mercado"} onFechar={() => setFolha(null)}>
          <FundedWatchlist precos={t.vivos} selecionado={s.symbol} onSelecionar={(x) => { t.selecionar(x); setFolha(null) }} onVisiveis={t.setVisiveis} focarPesquisa={folha === "pesquisa"} />
        </Folha>
      )}
      {folha === "conta" && (
        <Folha titulo={painelConta?.nome ?? "A minha conta"} onFechar={() => setFolha(null)}>
          <div className="mb-2 flex items-center gap-2 px-1 text-[11.5px]"><span className="text-zinc-500">Sentimento {s.symbol}</span><Sentimento symbol={s.symbol} /></div>
          {painelConta?.conteudo({ irPara: irParaChave, denso: false, fechar: () => setGaveta(false) })}
        </Folha>
      )}
    </>
  )
}

const CHAVE_TIPO_SIMPLES = "mtmfunded_simples_tipo"
/** Mercado/Limit/Stop e a distância em pips da barra de ordem do SIMPLE, guardados no dispositivo. */
/** Degraus do SL/TP em pips no SIMPLE: 0 (sem) · 5 em 5 até 50 · 10 em 10 até 200 · 50 em 50. */
function passoNivel(v: number, dir: 1 | -1): number {
  const passo = (x: number) => (x < 50 ? 5 : x < 200 ? 10 : 50)
  if (dir > 0) return Math.min(5000, v + passo(v))
  return Math.max(0, v - passo(Math.max(0, v - 1)))
}

function useTipoSimples() {
  const [tipo, setTipoEstado] = useState<"mercado" | "limit" | "stop">("mercado")
  const [pips, setPipsEstado] = useState(10)
  const [niveis, setNiveis] = useState<{ sl: number; tp: number }>({ sl: 0, tp: 0 })
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_TIPO_SIMPLES) || "null") as { tipo?: string; pips?: number; sl?: number; tp?: number } | null
      if (v?.tipo === "limit" || v?.tipo === "stop" || v?.tipo === "mercado") setTipoEstado(v.tipo)
      if (typeof v?.pips === "number" && v.pips >= 1 && v.pips <= 5000) setPipsEstado(Math.round(v.pips))
      const ok = (x: unknown) => (typeof x === "number" && x >= 0 && x <= 5000 ? Math.round(x) : 0)
      setNiveis({ sl: ok(v?.sl), tp: ok(v?.tp) })
    } catch { /* sem armazenamento */ }
  }, [])
  const guardar = (t: string, p: number, n: { sl: number; tp: number }) => { try { localStorage.setItem(CHAVE_TIPO_SIMPLES, JSON.stringify({ tipo: t, pips: p, ...n })) } catch { /* ok */ } }
  return {
    tipo, pips, sl: niveis.sl, tp: niveis.tp,
    setTipo: (t: "mercado" | "limit" | "stop") => { setTipoEstado(t); guardar(t, pips, niveis) },
    setPips: (p: number) => { const n = Math.max(1, Math.min(5000, Math.round(p))); setPipsEstado(n); guardar(tipo, n, niveis) },
    setNivel: (campo: "sl" | "tp", v: number) => { const n = { ...niveis, [campo]: Math.max(0, Math.min(5000, Math.round(v))) }; setNiveis(n); guardar(tipo, pips, n) },
  }
}

/**
 * A pega da gaveta — o arrasto é o hook único use-arrasto.ts (rato, dedo, caneta; `touch-action:
 * none` + touchmove não-passivo para não fazer scroll/«bounce» na webview; um valor por frame):
 *  · a altura segue o dedo sem transição; largar abaixo de MIN_ABERTA fecha;
 *  · um sacudir rápido para baixo (≥ 1 px/ms) também fecha;
 *  · um toque sem arrastar alterna; ↑/↓ no teclado mexem 40 px.
 */
function PegaGaveta({ gav }: { gav: ReturnType<typeof useGaveta> }) {
  const h0 = useRef(0)
  const alturaAgora = () => (gav.aberta ? gav.altura : 0)
  const arrasto = useArrastoVertical({
    aoComecar: () => { h0.current = alturaAgora() },
    aoMover: (dy) => gav.setAoVivo(limitar(h0.current - dy)),
    aoLargar: ({ dy, velocidade, moveu }) => {
      gav.setAoVivo(null)
      if (!moveu) return gav.setAberta((x) => !x)
      if (dy > 0 && velocidade >= 1) return gav.setAberta(false)
      gav.fixar(h0.current - dy)
    },
    aoCancelar: () => gav.setAoVivo(null),
  })

  return (
    <div
      ref={arrasto.ref}
      {...arrasto.handlers}
      role="separator" aria-orientation="horizontal" tabIndex={0}
      aria-label={gav.aberta ? "arrastar para redimensionar o painel, tocar para fechar" : "arrastar ou tocar para abrir o painel"}
      aria-expanded={gav.aberta} aria-valuenow={alturaAgora()} aria-valuemin={0}
      className="flex h-6 cursor-row-resize touch-none select-none items-center justify-center [overscroll-behavior:contain] focus:outline-none focus-visible:bg-white/5"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); gav.setAberta((x) => !x) }
        else if (e.key === "ArrowUp") { e.preventDefault(); gav.fixar(gav.aberta ? gav.altura + 40 : gav.altura) }
        else if (e.key === "ArrowDown") { e.preventDefault(); gav.fixar(alturaAgora() - 40) }
      }}
    >
      <span className="h-1 w-10 rounded-full bg-white/25" />
    </div>
  )
}

/**
 * Folha que sobe de baixo. Fecha a arrastar para baixo (pega/cabeçalho, ou o conteúdo quando já está
 * no topo — sem roubar o scroll), com Esc, ou a tocar fora. Arrasto: use-arrasto.ts.
 */
function Folha({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  useEscFecha(onFechar)
  const f = useFolhaArrastavel(onFechar)
  return (
    <div className="fixed inset-0 z-[900] flex flex-col justify-end bg-black/50" onClick={onFechar} role="dialog" aria-modal="true" aria-label={titulo}>
      <div
        className="relative flex max-h-[90dvh] flex-col overflow-hidden rounded-t-2xl border-t border-white/10 bg-[#131722] shadow-2xl"
        style={{ ...f.estilo, paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div {...f.pega} className="flex shrink-0 cursor-grab touch-none select-none items-center gap-2 px-3 pb-1 pt-2 active:cursor-grabbing">
          <span className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-white/20" />
          <p className="mt-2 text-[13px] font-semibold text-white">{titulo}</p>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="-mr-2 ml-auto mt-1 grid h-11 w-11 place-items-center text-zinc-400"><X className="h-5 w-5" /></button>
        </div>
        <div ref={f.conteudo} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">{children}</div>
      </div>
    </div>
  )
}

/**
 * Campo de pips do SIMPLE que também aceita um PREÇO (09/12, pedido do Ricardo): escreve-se «25» (pips)
 * ou «3765.40» (preço) e, ao confirmar, um valor com casas decimais que não seja uma distância plausível
 * converte-se em pips pela função `deposPreco`. 0 ou vazio = sem (quando o mínimo é 0).
 */
function CampoPips({ valor, minimo, rotulo, deposPreco, onMudar }: {
  valor: number; minimo: number; rotulo: string; deposPreco: (preco: number) => number | null; onMudar: (pips: number) => void
}) {
  const [texto, setTexto] = useState<string | null>(null)
  const confirmar = () => {
    if (texto == null) return
    const bruto = texto.trim().replace(",", ".")
    setTexto(null)
    if (!bruto) { if (minimo === 0) onMudar(0); return }
    const n = Number(bruto)
    if (!Number.isFinite(n) || n < 0) return
    // Preço: tem casas decimais e, lido como distância, não faria sentido (> 5000 pips) — ou passa de 5000.
    const pareceAPreco = (/[.]/.test(bruto) && n >= 1) || n > 5000
    const pips = pareceAPreco ? deposPreco(n) : n
    if (pips == null || !Number.isFinite(pips)) return
    onMudar(Math.max(minimo, Math.min(5000, Math.round(pips))))
  }
  return (
    <input
      inputMode="decimal" aria-label={`${rotulo}: pips ou preço`}
      value={texto ?? (valor > 0 ? `${valor} pips` : "sem")}
      onFocus={(e) => { setTexto(valor > 0 ? String(valor) : ""); requestAnimationFrame(() => e.target.select()) }}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setTexto(null); (e.target as HTMLInputElement).blur() } }}
      className="h-[28px] w-[56px] shrink-0 bg-transparent text-center font-mono text-[10.5px] text-zinc-100 outline-none focus:bg-white/5"
    />
  )
}
