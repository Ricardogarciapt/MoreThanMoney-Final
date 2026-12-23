"use client"

import { useContext, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels"
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react"
import { metricasDaConta } from "./layout-pro"
import { px } from "./api"
import { PainelNegociacaoMtm, TicketMtm } from "@/components/mtmcharts/negociacao"
import { ExtrasGraficoContexto, GraficoConta, ProvedorRascunho, type TraderBase } from "./trader-contexto"
import { useRascunho } from "./rascunho-ordem"
import { useMediaQuery } from "./use-media"
import { MQ_TABLET_OU_MAIS } from "@/lib/webtrader/layout"
import { EVENTO_NEGOCIAR, marcarTraderNoGrafico, tirarPedidoNegociar, type PedidoNegociar } from "@/lib/mtmcharts/eventos"

/**
 * NEGOCIAR DENTRO DO MTM CHARTS (16/12, pedido do Ricardo: «o ter o negociar e abrir o webtrader
 * dentro apenas confunde»). Não há vista «Negociar»: o gráfico do MTM Charts É o gráfico de
 * negociação, como no TradingView com uma corretora ligada.
 *
 *   ┌ gráfico (posições, ordens, SL/TP arrastáveis, SELL/BUY, Long/Short) ─────────┬ ticket ┬ ▮ ┐
 *   │                                                                               │        │ ▮ │
 *   ├ Painel de negociação: Posições | Ordens | Histórico | … · saldo, equity…  ───┴────────┴───┤
 *
 * Os dados e o envio são os do WebTrader (o mesmo `TraderBase`, o mesmo rascunho — sem camadas a
 * mais entre o clique e a corretora); a apresentação é NATIVA do MTM Charts, no tema dele
 * (components/mtmcharts/negociacao.tsx). A conta escolhe-se na barra de cima. O pré-preenchimento
 * por endereço (?dir&sl&tp) não entra aqui: deixava avisos velhos de outro par.
 *
 * Se o símbolo pedido pela lista do MTM Charts não existe na conta aberta, mostra-se o gráfico de
 * análise desse símbolo (sem negociação), sem aviso (Ricardo, 19/12) — o gráfico nunca fica preso no anterior.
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
      <PedidosDeFora t={t} />
      <Arrumacao t={t} recusado={recusado} largo={largo} />
    </ProvedorRascunho>
  )
}

/**
 * Gráfico em cima, painel de negociação em baixo (redimensionável) e o ticket: coluna à direita
 * com largura fixa no ecrã largo, folha que sobe no telemóvel. Tudo com as peças NATIVAS do MTM
 * Charts (components/mtmcharts/negociacao.tsx), no tema dele.
 */
function Arrumacao({ t, recusado, largo }: { t: TraderBase; recusado: string | null; largo: boolean }) {
  const extras = useContext(ExtrasGraficoContexto)
  const simbolo = t.simbolo!
  // No ecrã largo o ticket vive no PAINEL LATERAL do MTM Charts (separador «Ordem», 16/12); no
  // telemóvel continua a ser uma folha que sobe.
  const lateral = largo && !!extras?.onOrdem
  const [ticketLocal, setTicketLocal] = useState(false)
  const ticket = lateral ? !!extras?.ordemAberta : ticketLocal
  const ticketRef = useRef(ticket)
  ticketRef.current = ticket
  const setTicket = (v: boolean | ((a: boolean) => boolean)) => {
    const novo = typeof v === "function" ? v(ticketRef.current) : v
    if (lateral) extras?.onOrdem?.(novo); else setTicketLocal(novo)
  }
  const setTicketRef = useRef(setTicket)
  setTicketRef.current = setTicket
  // Painel de baixo: arrastável pela pega e colapsável pelo botão na própria pega (16/12, pedido do Ricardo).
  const negRef = useRef<ImperativePanelHandle>(null)
  const [negAberto, setNegAberto] = useState(true)
  const k = useRascunho()
  // Fechado, o painel de baixo tem de mostrar a linha inteira dos separadores (36 px): em
  // percentagem fixa, no telemóvel ficava cortada a meio (23/12, captura do Ricardo).
  const caixaRef = useRef<HTMLDivElement>(null)
  const [altCaixa, setAltCaixa] = useState(0)
  useEffect(() => {
    const el = caixaRef.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(([e]) => setAltCaixa(Math.round(e.contentRect.height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fechadoPct = altCaixa > 0 ? Math.min(30, Math.max(6, (38 / altCaixa) * 100)) : 6
  const irPara = (s: string) => { if (extras?.onSimboloPedido) extras.onSimboloPedido(s); else void t.selecionarPorNome(s) }

  // F9 abre/fecha o ticket, como no WebTrader e nas plataformas de corretora.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); setTicketRef.current((v) => !v) } }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [])
  // Um pedido de fora (Tap to Trade, botão direito, SELL/BUY sem um clique) abre o ticket.
  const escolhido = k.r.escolhido
  useEffect(() => { if (escolhido && t.podeNegociar) setTicket(true) }, [escolhido]) // eslint-disable-line react-hooks/exhaustive-deps

  const disponivel = t.podeNegociar && !recusado
  useEffect(() => {
    extras?.onOrdemDisponivel?.(disponivel)
    return () => extras?.onOrdemDisponivel?.(false)
  }, [disponivel]) // eslint-disable-line react-hooks/exhaustive-deps
  const preco = t.vivos[simbolo.symbol]
  const d = simbolo.digits ?? 5
  const abrirLado = (l: "buy" | "sell") => { k.set({ lado: l, visivel: true }); setTicket(true) }

  return (
    <>
      {t.avisos}
      <div ref={caixaRef} className="min-h-0 flex-1">
        <PanelGroup direction="vertical" autoSaveId={largo ? "mtmcharts-negociar-v2" : "mtmcharts-negociar-v3-movel"}>
          <Panel id="grafico" order={1} defaultSize={largo ? 72 : 70} minSize={25}>
            <div className="flex h-full min-h-0">
              <div className="relative min-w-0 flex-1">
                {recusado ? extras?.graficoAnalise : <GraficoConta t={t} ficha={simbolo} preencher />}
              </div>
              {largo && !lateral && ticket && (
                <aside className="w-[272px] shrink-0 overflow-y-auto border-l border-[var(--mc-borda)] bg-[var(--mc-fundo)]" aria-label="Ordem">
                  <TicketMtm t={t} onFechar={() => setTicket(false)} />
                </aside>
              )}
              {lateral && ticket && extras?.ordemSlot && createPortal(<TicketMtm t={t} onFechar={() => setTicket(false)} />, extras.ordemSlot)}
            </div>
          </Panel>
          <PanelResizeHandle hitAreaMargins={{ coarse: 16, fine: 6 }} className="relative h-1 shrink-0 bg-[var(--mc-borda)] transition-colors hover:bg-[#D2A63C]/60 data-[resize-handle-state=drag]:bg-[#D2A63C] after:absolute after:inset-x-0 after:-inset-y-1.5">
            <button type="button" aria-label={negAberto ? "Ocultar painel de baixo" : "Mostrar painel de baixo"} title={negAberto ? "Ocultar painel de baixo" : "Mostrar painel de baixo"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => { const p = negRef.current; if (!p) return; if (p.isCollapsed()) p.expand(); else p.collapse() }}
              className="absolute left-1/2 -top-3 z-10 flex h-5 w-10 -translate-x-1/2 items-center justify-center rounded-md border border-[var(--mc-borda)] bg-[var(--mc-fundo)] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
              {negAberto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </PanelResizeHandle>
          <Panel ref={negRef} id="negociacao" order={2} defaultSize={largo ? 28 : 30} minSize={fechadoPct} collapsible collapsedSize={fechadoPct} onCollapse={() => setNegAberto(false)} onExpand={() => setNegAberto(true)}>
            <PainelNegociacaoMtm t={t} metricas={metricasDaConta(t)} onSimbolo={irPara} />
          </Panel>
        </PanelGroup>
      </div>
      {/* Telemóvel: SELL | BUY grandes por baixo do gráfico; o ticket sobe numa folha. */}
      {!largo && t.podeNegociar && !recusado && (
        <div className="grid shrink-0 grid-cols-2 gap-1.5 border-t border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1.5 py-1" translate="no">
          <button type="button" onClick={() => abrirLado("sell")} className="flex h-10 items-center justify-center gap-2 rounded-md bg-rose-500 text-white">
            <span className="text-[11px] font-semibold uppercase">Vender</span><span className="font-mono text-[14px] font-bold">{px(preco?.bid, d)}</span>
          </button>
          <button type="button" onClick={() => abrirLado("buy")} className="flex h-10 items-center justify-center gap-2 rounded-md bg-sky-600 text-white">
            <span className="text-[11px] font-semibold uppercase">Comprar</span><span className="font-mono text-[14px] font-bold">{px(preco?.ask, d)}</span>
          </button>
        </div>
      )}
      {!largo && ticket && (
        <div className="fixed inset-0 z-[960] bg-black/40" onClick={() => setTicket(false)} role="dialog" aria-modal="true" aria-label="Ordem">
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-xl border-t border-[var(--mc-borda)] bg-[var(--mc-fundo)] pb-[env(safe-area-inset-bottom)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mt-1.5 h-1 w-10 rounded-full bg-[var(--mc-borda)]" />
            <TicketMtm t={t} onFechar={() => setTicket(false)} />
          </div>
        </div>
      )}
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
