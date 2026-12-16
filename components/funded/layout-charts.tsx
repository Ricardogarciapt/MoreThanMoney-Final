"use client"

import dynamic from "next/dynamic"
import { useContext, useEffect, useRef, useState } from "react"
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels"
import { CalendarDays, Loader2, Receipt } from "lucide-react"
import LayoutSimples from "./layout-simples"
import PainelInferior from "./painel-inferior"
import { metricasDaConta } from "./layout-pro"
import { AplicarPrefill, ExtrasGraficoContexto, FaixaPrefill, GraficoConta, ProvedorRascunho, type TraderBase } from "./trader-contexto"
import { useRascunho } from "./rascunho-ordem"
import { useMediaQuery } from "./use-media"
import { MQ_TABLET_OU_MAIS } from "@/lib/webtrader/layout"
import { EVENTO_NEGOCIAR, marcarTraderNoGrafico, tirarPedidoNegociar, type PedidoNegociar } from "@/lib/mtmcharts/eventos"
const CalendarioEconomico = dynamic(() => import("./calendario-economico"), { ssr: false })

/**
 * NEGOCIAR DENTRO DO MTM CHARTS (16/12, pedido do Ricardo: «o ter o negociar e abrir o webtrader
 * dentro apenas confunde»). Não há vista «Negociar»: o gráfico do MTM Charts É o gráfico de
 * negociação, como no TradingView com uma corretora ligada.
 *
 *   ┌ gráfico (posições, ordens, SL/TP arrastáveis, SELL/BUY, Long/Short) ─────────┬ ticket ┬ ▮ ┐
 *   │                                                                               │        │ ▮ │
 *   ├ Painel de negociação: Posições | Ordens | Histórico | … · saldo, equity…  ───┴────────┴───┤
 *
 * As peças são as do WebTrader (o mesmo `TraderBase`, o mesmo rascunho, os mesmos painéis): aqui só
 * se arrumam. A conta escolhe-se na barra de cima do MTM Charts. Abaixo de 768 px fica o SIMPLE
 * (gráfico, SELL/BUY grandes e gaveta), que é o que funciona com o dedo.
 *
 * Se o símbolo pedido pela lista do MTM Charts não existe na conta aberta, mostra-se o gráfico de
 * análise desse símbolo (sem negociação) com o aviso — o gráfico nunca fica preso no anterior.
 */
export default function LayoutCharts({ t }: { t: TraderBase }) {
  const extras = useContext(ExtrasGraficoContexto)
  const largo = useMediaQuery(MQ_TABLET_OU_MAIS, true)
  const pedido = extras?.simboloPedido
  const [recusado, setRecusado] = useState<string | null>(null)
  const pedidoRef = useRef(pedido)
  pedidoRef.current = pedido

  // Seguir o símbolo do MTM Charts: a ficha desta conta, ou «não existe aqui».
  useEffect(() => {
    if (!pedido || pedido === t.simbolo?.symbol) { setRecusado(null); return }
    let vivo = true
    t.obterFicha(pedido)
      .then((f) => {
        if (!vivo || pedidoRef.current !== pedido) return
        if (f) { setRecusado(null); t.selecionar(f) } else setRecusado(pedido)
      })
      .catch(() => { if (vivo) setRecusado(pedido) })
    return () => { vivo = false }
  }, [pedido]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!t.simbolo) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#D2A63C]" /></div>
  const simbolo = t.simbolo

  return (
    <ProvedorRascunho t={t} ficha={simbolo} volume={t.volume} setVolume={t.setVolume}>
      <AplicarPrefill prefill={t.prefill} simboloInicial={t.simboloInicial} />
      <PedidosDeFora t={t} />
      {largo ? <Largo t={t} recusado={recusado} /> : (
        recusado
          ? <><AvisoRecusado simbolo={recusado} />{extras?.graficoAnalise}</>
          : <LayoutSimples t={t} />
      )}
    </ProvedorRascunho>
  )
}

function AvisoRecusado({ simbolo }: { simbolo: string }) {
  return (
    <p className="flex shrink-0 items-center gap-1.5 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-200">
      {simbolo} não existe nesta conta — gráfico só de análise. Escolhe outro ativo ou outra conta para negociar.
    </p>
  )
}

function Largo({ t, recusado }: { t: TraderBase; recusado: string | null }) {
  const extras = useContext(ExtrasGraficoContexto)
  const simbolo = t.simbolo!
  const ticketRef = useRef<ImperativePanelHandle>(null)
  const [lateral, setLateral] = useState<"ticket" | "calendario">("ticket")
  const [ticketAberto, setTicketAberto] = useState(false)
  const k = useRascunho()

  const abrir = (qual: "ticket" | "calendario") => {
    const p = ticketRef.current
    if (ticketAberto && lateral === qual) { p?.collapse(); return }
    setLateral(qual)
    p?.expand()
    if (qual === "ticket") setTimeout(() => document.querySelector<HTMLInputElement>("[data-ticket] input")?.focus(), 60)
  }
  // F9 abre o ticket, como no WebTrader e nas plataformas de corretora.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); abrir("ticket") } }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  })
  // Um pedido de fora (Tap to Trade, botão direito) com o ticket fechado abre-o.
  const escolhido = k.r.escolhido
  useEffect(() => { if (escolhido && t.podeNegociar && !ticketAberto) { setLateral("ticket"); ticketRef.current?.expand() } }, [escolhido]) // eslint-disable-line react-hooks/exhaustive-deps

  const puxador = (vertical = false) => (
    <PanelResizeHandle hitAreaMargins={{ coarse: 16, fine: 6 }} className={`group relative shrink-0 bg-[#2A2E39] transition-colors hover:bg-[#D2A63C]/60 data-[resize-handle-state=drag]:bg-[#D2A63C] ${vertical ? "h-1 after:absolute after:inset-x-0 after:-inset-y-1.5" : "w-1 after:absolute after:inset-y-0 after:-inset-x-1.5"}`} />
  )

  return (
    <>
      {t.avisos}
      <FaixaPrefill t={t} />
      {recusado && <AvisoRecusado simbolo={recusado} />}
      <div className="min-h-0 flex-1">
        <PanelGroup direction="vertical" autoSaveId="mtmcharts-negociar-v">
          <Panel id="grafico" order={1} defaultSize={74} minSize={25}>
            <div className="flex h-full min-h-0">
              <PanelGroup direction="horizontal" autoSaveId="mtmcharts-negociar-h" className="min-w-0 flex-1">
                <Panel id="g" order={1} defaultSize={78} minSize={40}>
                  <div className="relative h-full">
                    {recusado ? extras?.graficoAnalise : <GraficoConta t={t} ficha={simbolo} preencher />}
                  </div>
                </Panel>
                {puxador()}
                <Panel id="ticket" order={2} ref={ticketRef} defaultSize={0} minSize={16} maxSize={40} collapsible collapsedSize={0}
                  onCollapse={() => setTicketAberto(false)} onExpand={() => setTicketAberto(true)}>
                  <div className="flex h-full min-h-0 flex-col bg-[#131722]" data-ticket>
                    <p className="flex h-8 shrink-0 items-center gap-1.5 border-b border-[#2A2E39] px-2 text-[12px] font-semibold text-white">
                      {lateral === "ticket" ? <><Receipt className="h-3.5 w-3.5 text-[#D2A63C]" /> Ordem · {simbolo.symbol}</> : <><CalendarDays className="h-3.5 w-3.5 text-[#D2A63C]" /> Calendário económico</>}
                    </p>
                    <div className="min-h-0 flex-1 overflow-y-auto p-1.5 [scrollbar-width:thin] [scrollbar-color:#363A45_transparent]">
                      {lateral === "calendario" ? <CalendarioEconomico altura="100%" /> : t.ticket}
                    </div>
                  </div>
                </Panel>
              </PanelGroup>
              {/* A coluna de botões da direita, como a do TradingView: abre e fecha o ticket e o calendário. */}
              <div className="flex w-9 shrink-0 flex-col items-center gap-1 border-l border-[#2A2E39] bg-[#131722] py-1.5">
                {([["ticket", "Ordem (F9)", Receipt], ["calendario", "Calendário económico", CalendarDays]] as const).map(([v, nome, Icone]) => (
                  <button key={v} type="button" title={nome} aria-label={nome} aria-pressed={ticketAberto && lateral === v} onClick={() => abrir(v)}
                    className={`grid h-8 w-8 place-items-center rounded ${ticketAberto && lateral === v ? "bg-[#D2A63C]/20 text-[#E9C46A]" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}>
                    <Icone className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </Panel>
          {puxador(true)}
          <Panel id="negociacao" order={2} defaultSize={26} minSize={8} collapsible collapsedSize={5}>
            <PainelInferior paineis={t.paineis} chaveGuardar={t.chavePaineis} metricas={metricasDaConta(t)} />
          </Panel>
        </PanelGroup>
      </div>
    </>
  )
}

/**
 * Os pedidos de ordem que chegam de fora do gráfico (Tap to Trade, botão direito noutra célula, um
 * sinal): mudam o símbolo se for preciso e pré-preenchem o rascunho — o ticket e o gráfico mostram-no
 * logo. Nada se envia sem a pessoa confirmar.
 */
function PedidosDeFora({ t }: { t: TraderBase }) {
  const k = useRascunho()
  const [espera, setEspera] = useState<PedidoNegociar | null>(null)
  useEffect(() => {
    marcarTraderNoGrafico(true)
    const p = tirarPedidoNegociar()
    if (p) setEspera(p)
    const ouvir = (e: Event) => { const d = (e as CustomEvent<PedidoNegociar>).detail; if (d) { tirarPedidoNegociar(); setEspera(d) } }
    window.addEventListener(EVENTO_NEGOCIAR, ouvir)
    return () => { window.removeEventListener(EVENTO_NEGOCIAR, ouvir); marcarTraderNoGrafico(false) }
  }, [])
  const symbol = k.simbolo.symbol
  useEffect(() => {
    if (!espera) return
    if (!mesmoSimbolo(espera.simbolo, symbol)) { void t.selecionarPorNome(espera.simbolo); return }
    k.aplicar({
      lado: espera.direcao, sl: espera.sl ?? null, tp: espera.tp ?? null,
      ...(espera.entrada ? { entrada: espera.entrada } : {}),
      origem: espera.origem ?? "manual", ideiaRef: null, escolhido: true,
    })
    setEspera(null)
  }, [espera, symbol]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

const limpo = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "")
function mesmoSimbolo(a: string, b: string) {
  const x = limpo(a), y = limpo(b)
  return x === y || (x.length >= 6 && y.startsWith(x)) || (y.length >= 6 && x.startsWith(y))
}
