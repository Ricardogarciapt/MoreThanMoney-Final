"use client"

import dynamic from "next/dynamic"
import { useRef, useState } from "react"
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels"
import { CalendarDays, ChevronDown, Loader2, Receipt, Search } from "lucide-react"
import FundedWatchlist from "./funded-watchlist"
import MultiGrafico from "./multi-grafico"
import LayoutSimples from "./layout-simples"
import PainelInferior from "./painel-inferior"
import Atalhos from "./atalhos"
import { EstadoMercado, Sentimento } from "./estado-mercado"
import { AplicarPrefill, FaixaPrefill, GraficoConta, ProvedorRascunho, type TraderBase } from "./trader-contexto"
import { useGraficoVisivel } from "./grafico-visivel"
import { useMediaQuery } from "./use-media"
import { MQ_LARGO, MQ_TABLET_OU_MAIS } from "@/lib/webtrader/layout"
const CalendarioEconomico = dynamic(() => import("./calendario-economico"), { ssr: false })

/**
 * O MODO PRO — a plataforma de secretária.
 *
 *   ┌ barra: conta · métricas ao vivo · estado do mercado · sentimento · 1/2/2/4 gráficos · atalhos ┐
 *   │  gráficos (1/2/4)                                       │ lista (24 h, mini-gráf.) │
 *   │                                                         │──────────────────────────│
 *   │                                                         │ ticket | calendário      │
 *   │─────────────────────────────────────────────────────────┴──────────────────────────│
 *   │  Posições | Ordens | Histórico | Estatísticas | Diário | Alertas | Conta           │
 *   └────────────────────────────────────────────────────────────────────────────────────┘
 *
 * A arrumação segue a das plataformas de corretora que os alunos já conhecem (TradeLocker e afins):
 * o olho fica no gráfico, a mão à direita (escolher símbolo → ticket) e as posições em baixo com a
 * largura toda, onde cabem as colunas sem rolar.
 *
 * Painéis redimensionáveis com `react-resizable-panels` (já instalado; `autoSaveId` guarda os
 * tamanhos no browser). A lista e o ticket recolhem-se arrastando até ao fim. Abaixo de 768 px o
 * PRO empilha na vertical (gráficos · ticket · painel) — quem escolhe PRO no telemóvel quer tudo,
 * mesmo apertado; o SIMPLE é que é pensado para o dedo.
 *
 * TABLET (768–1179 px, lib/webtrader/layout.ts): a coluna da direita fica mais larga (tamanhos
 * guardados à parte) — com 22 % de 768 px o ticket tinha 170 px e não cabia.
 *
 * «Mostrar gráfico» desligado: a célula dos gráficos encolhe até à barra de ferramentas (em
 * grelha, cada célula até à sua barra) e o painel de baixo sobe com o espaço todo — nada de um
 * rectângulo vazio do tamanho do gráfico.
 */

export default function LayoutPro({ t }: { t: TraderBase }) {
  const [lateral, setLateral] = useState<"ticket" | "calendario">("ticket")
  const ticketRef = useRef<ImperativePanelHandle>(null)
  const direitaRef = useRef<ImperativePanelHandle>(null)
  const tabletOuMais = useMediaQuery(MQ_TABLET_OU_MAIS, true)
  const largo = useMediaQuery(MQ_LARGO, true)
  const estreito = !tabletOuMais
  const tablet = tabletOuMais && !largo
  const [graficoVisivel] = useGraficoVisivel()

  /**
   * TELEMÓVEL (09/12, pedido do Ricardo): o PRO empilhado em painéis de arrastar ficava estranho e
   * o arrasto não era fluido. Abaixo de 768 px o PRO usa a estrutura do SIMPLE (gráfico, barra de
   * ordem, gaveta que se arrasta com o dedo) com o gráfico do PRO (temporalidades, tipo, estratégia).
   */
  if (estreito) return <LayoutSimples t={t} />
  if (!t.simbolo) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#D2A63C]" /></div>
  const simbolo = t.simbolo

  const abrirTicket = () => {
    setLateral("ticket")
    direitaRef.current?.expand()
    ticketRef.current?.expand()
    setTimeout(() => (document.querySelector<HTMLInputElement>('[data-ticket] input[aria-label="volume em lotes"], [data-ticket] input')?.focus()), 60)
  }

  const lateralConteudo = (
    <div className="flex h-full min-h-0 flex-col bg-[#131722]" data-ticket>
      <div role="tablist" className="flex shrink-0 border-b border-[#2A2E39] text-[12px]">
        {([["ticket", "Ticket", Receipt], ["calendario", "Calendário", CalendarDays]] as const).map(([v, nome, Icone]) => (
          <button key={v} role="tab" aria-selected={lateral === v} onClick={() => setLateral(v)}
            className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-1.5 ${lateral === v ? "border-[#D2A63C] text-white" : "border-transparent text-zinc-400"}`}>
            <Icone className="h-3.5 w-3.5" /> {nome}{v === "ticket" && <kbd className="ml-1 rounded border border-white/10 px-1 text-[9px] text-zinc-500">F9</kbd>}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 [scrollbar-width:thin] [scrollbar-color:#363A45_transparent]">
        {lateral === "calendario" ? <CalendarioEconomico altura="100%" /> : t.ticket}
      </div>
    </div>
  )

  // Os gráficos (1/2/4). Escondidos: só as barras, sem altura fixa — quem fica com o espaço é o painel.
  // Um só gráfico (os botões 1/2/4 saíram a 09/12, pedido do Ricardo).
  const graficos = () => (
    <MultiGrafico t={t} layout="1" recolhido={!graficoVisivel} principal={<GraficoConta t={t} ficha={simbolo} preencher={graficoVisivel} />} />
  )

  const puxador = (vertical = false) => (
    // A zona de agarrar é maior do que a linha (after: invisível, 12 px), para o arrasto não falhar.
    <PanelResizeHandle hitAreaMargins={{ coarse: 16, fine: 6 }} className={`group relative shrink-0 bg-[#2A2E39] transition-colors hover:bg-[#D2A63C]/60 data-[resize-handle-state=drag]:bg-[#D2A63C] ${vertical ? "h-1 after:absolute after:inset-x-0 after:-inset-y-1.5" : "w-1 after:absolute after:inset-y-0 after:-inset-x-1.5"}`} />
  )

  // A coluna da direita: a lista por cima do ticket (como nas plataformas de corretora).
  const direita = (
    <Panel id="direita" ref={direitaRef} order={2} defaultSize={tablet ? 40 : 28} minSize={tablet ? 30 : 18} maxSize={tablet ? 55 : 42} collapsible collapsedSize={0}>
      <PanelGroup direction="vertical" autoSaveId={tablet ? "mtmfunded-pro2-dir-tablet" : "mtmfunded-pro2-dir"}>
        <Panel id="lista" order={1} defaultSize={55} minSize={15} collapsible collapsedSize={0}>
          <div className="h-full p-1"><FundedWatchlist precos={t.vivos} selecionado={simbolo.symbol} onSelecionar={t.selecionar} onVisiveis={t.setVisiveis} detalhe preencher /></div>
        </Panel>
        {puxador(true)}
        <Panel id="ticket" order={2} defaultSize={45} minSize={20} collapsible collapsedSize={0} ref={ticketRef}>
          {lateralConteudo}
        </Panel>
      </PanelGroup>
    </Panel>
  )

  return (
    <ProvedorRascunho t={t} ficha={simbolo} volume={t.volume} setVolume={t.setVolume}>
      <AplicarPrefill prefill={t.prefill} simboloInicial={t.simboloInicial} />
      <BarraPro t={t} onF9={abrirTicket} />
      {t.avisos}
      <FaixaPrefill t={t} />
      <div className="min-h-0 flex-1">
        {(
          // Gráfico em cima à esquerda; à direita a lista por cima do ticket; o painel de baixo com a
          // largura toda. Ids de guardar novos: os tamanhos da arrumação antiga não servem nesta.
          graficoVisivel ? (
            <PanelGroup direction="vertical" autoSaveId={tablet ? "mtmfunded-pro2-v-tablet" : "mtmfunded-pro2-v"}>
              <Panel id="cima" order={1} defaultSize={60} minSize={20}>
                <PanelGroup direction="horizontal" autoSaveId={tablet ? "mtmfunded-pro2-h-tablet" : "mtmfunded-pro2-h"}>
                  <Panel id="graficos" order={1} defaultSize={tablet ? 60 : 72} minSize={30}>{graficos()}</Panel>
                  {puxador()}
                  {direita}
                </PanelGroup>
              </Panel>
              {puxador(true)}
              <Panel id="baixo" order={2} defaultSize={40} minSize={10} collapsible collapsedSize={4}>
                <PainelInferior paineis={t.paineis} chaveGuardar={t.chavePaineis} metricas={metricasDaConta(t)} />
              </Panel>
            </PanelGroup>
          ) : (
            // Sem gráfico: fica só a barra dele e o painel de baixo sobe para o lugar, ao lado da coluna.
            <div className="flex h-full min-h-0 flex-col">
              <div className="shrink-0">{graficos()}</div>
              <div className="min-h-0 flex-1 border-t border-[#2A2E39]">
                <PanelGroup direction="horizontal" autoSaveId={tablet ? "mtmfunded-pro2-sem-grafico-tablet" : "mtmfunded-pro2-sem-grafico"}>
                  <Panel id="baixo" order={1} defaultSize={tablet ? 60 : 72} minSize={30}>
                    <PainelInferior paineis={t.paineis} chaveGuardar={t.chavePaineis} metricas={metricasDaConta(t)} />
                  </Panel>
                  {puxador()}
                  {direita}
                </PanelGroup>
              </div>
            </div>
          )
        )}
      </div>
    </ProvedorRascunho>
  )
}

/** O resumo da conta que o PRO mostra (a barra de cima no estreito, a linha de baixo no largo). */
export function metricasDaConta(t: TraderBase) {
  return t.metricas.filter(([k]) => ["Saldo", "Equity", "Flutuante", "Margem", "Margem livre", "Nível margem", "Perda diária restante", "Perda máx. restante", "Objetivo", "Contribuído", "Valor de mercado", "Resultado", "Resultado %"].includes(k))
}

function BarraPro({ t, onF9 }: { t: TraderBase; onF9: () => void }) {
  // O resumo da conta vai para a linha dos separadores de baixo (metricasDaConta). O seletor de ativo
  // fica aqui (09/12, pedido do Ricardo): com a lista da direita recolhida, não havia onde mudar.
  const [lista, setLista] = useState(false)
  return (
    <div className="flex shrink-0 items-center gap-3 overflow-x-auto border-b border-[#2A2E39] bg-[#1E222D] px-2.5 py-1 text-[11.5px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {t.simbolo && (
        <button type="button" onClick={() => setLista(true)} aria-label="Procurar ativo"
          className="flex shrink-0 items-center gap-1.5 rounded border border-[#2A2E39] px-2 py-1 font-semibold text-white hover:border-[#D2A63C]/60">
          <Search className="h-3.5 w-3.5 text-zinc-400" />{t.simbolo.symbol}<ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
        </button>
      )}
      {t.simbolo && (
        <span className="flex shrink-0 items-center gap-2">
          <EstadoMercado simbolo={t.simbolo} />
          <Sentimento symbol={t.simbolo.symbol} />
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <Atalhos podeNegociar={t.podeNegociar} onF9={onF9} onLayout={() => {}} />
      </div>
      {lista && (
        <div className="fixed inset-0 z-[900] bg-black/50" onClick={() => setLista(false)} role="dialog" aria-modal="true" aria-label="Procurar ativo">
          <div className="absolute left-2 top-14 flex h-[min(70vh,640px)] w-[min(440px,calc(100vw-16px))] flex-col overflow-hidden rounded-lg border border-[#2A2E39] bg-[#131722] p-1 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <FundedWatchlist precos={t.vivos} selecionado={t.simbolo?.symbol ?? ""} onSelecionar={(x) => { t.selecionar(x); setLista(false) }} onVisiveis={t.setVisiveis} focarPesquisa preencher />
          </div>
        </div>
      )}
    </div>
  )
}
