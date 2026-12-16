"use client"

/**
 * A legenda dos estudos no topo do gráfico, como a do TradingView: um por linha, com o olho para
 * ocultar (fica cinzento, não sai do gráfico), e ao tocar mostra definições (as entradas do PRÓPRIO
 * estudo), remover e «⋯» com o menu do TradingView: alerta, adicionar, favoritos, ordem visual,
 * visibilidade nos intervalos, mover, sobre, ocultar, remover, árvore de objetos, configurações.
 */
import { useEffect, useRef, useState } from "react"
import { AlarmClockPlus, ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, ChevronUp, Clock, Eye, EyeOff, Info, Layers, ListTree, MoreHorizontal, Plus, Settings, Star, Trash2 } from "lucide-react"
import { EVENTO_PREFS_ESTUDOS, INTERVALOS_VIS, alternarFavorito, gravarVisibilidade, lerFavoritos, lerVisibilidade } from "@/lib/mtmcharts/estudos-prefs"
import { emitir, EVENTO_ARVORE } from "@/lib/mtmcharts/eventos"

export interface ItemLegenda {
  id: string
  tipo: "ind" | "est" | "pine"
  nome: string
  cor: string
  oculto: boolean
  descricao?: string
}

export default function LegendaEstudos({ itens, onOcultar, onRemover, onDefinicoes, onAlerta, onMover, onOrdem, onAdicionar }: {
  itens: ItemLegenda[]
  onOcultar: (it: ItemLegenda) => void
  onRemover: (it: ItemLegenda) => void
  onDefinicoes: (it: ItemLegenda) => void
  onAlerta: (it: ItemLegenda) => void
  onMover: (it: ItemLegenda, dir: -1 | 1) => void
  onOrdem: (it: ItemLegenda, para: "frente" | "tras") => void
  onAdicionar: () => void
}) {
  const [recolhida, setRecolhida] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [menu, setMenu] = useState<ItemLegenda | null>(null)
  const [sobre, setSobre] = useState<ItemLegenda | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [favs, setFavs] = useState<string[]>([])
  useEffect(() => {
    const f = () => setFavs(lerFavoritos())
    f()
    window.addEventListener(EVENTO_PREFS_ESTUDOS, f)
    return () => window.removeEventListener(EVENTO_PREFS_ESTUDOS, f)
  }, [])
  useEffect(() => { if (!menu) setAberto(null) }, [menu])
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sel) return
    const f = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setSel(null) }
    window.addEventListener("pointerdown", f)
    return () => window.removeEventListener("pointerdown", f)
  }, [sel])

  // Fica sempre por baixo da legenda OHLC e dos botões Vender/Comprar do mesmo gráfico (a altura
  // destes muda com a conta, os lotes e o tamanho do ecrã): mede-os em vez de usar um topo fixo.
  const [topo, setTopo] = useState(64)
  const [paineis, setPaineis] = useState<Record<string, number>>({})
  useEffect(() => {
    const medir = () => {
      const el = raiz.current, pai = el?.offsetParent as HTMLElement | null
      if (!el || !pai) return
      const base = pai.getBoundingClientRect().top
      let fundo = 0
      pai.querySelectorAll("[data-topo-grafico]").forEach((x) => { const r = x.getBoundingClientRect(); if (r.height) fundo = Math.max(fundo, r.bottom - base) })
      const t = fundo ? Math.round(fundo + 6) : 64
      setTopo((v) => (v === t ? v : t))
      // Indicadores com painel próprio (RSI, MACD…): a legenda vai para o topo desse painel.
      const novo: Record<string, number> = {}
      pai.querySelectorAll<HTMLElement>("[data-painel-ind]").forEach((x) => {
        const r = x.getBoundingClientRect()
        if (r.height > 12) novo[`ind:${x.dataset.painelInd}`] = Math.round(r.top - base + 3)
      })
      setPaineis((v) => (JSON.stringify(v) === JSON.stringify(novo) ? v : novo))
    }
    medir()
    const id = window.setInterval(medir, 500)
    window.addEventListener("resize", medir)
    return () => { window.clearInterval(id); window.removeEventListener("resize", medir) }
  }, [itens.length])
  if (!itens.length) return null
  const botao = "grid h-6 w-6 place-items-center rounded text-[var(--mc-forte)] hover:bg-[var(--mc-hover)]"

  const linhaItem = (it: ItemLegenda) => {
    const ativo = sel === it.id
    return (
            <div key={it.id}
              onClick={() => setSel(ativo ? null : it.id)}
              onContextMenu={(e) => { e.preventDefault(); setMenu(it) }}
              className={`flex max-w-full cursor-pointer items-center gap-1 rounded px-1 py-0.5 ${ativo ? "border border-[#2962FF] bg-[var(--mc-painel)] shadow" : "border border-transparent hover:border-[var(--mc-borda)] hover:bg-[var(--mc-painel)]/80"}`}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.cor, opacity: it.oculto ? 0.35 : 1 }} />
              <span translate="no" className={`notranslate max-w-[180px] truncate ${it.oculto ? "text-[var(--mc-fraco)] opacity-60" : "text-[var(--mc-forte)]"}`} title={it.nome}>{it.nome}</span>
              {(ativo || it.oculto) && (
                <button type="button" className={botao} title={it.oculto ? "Mostrar" : "Ocultar"} onClick={(e) => { e.stopPropagation(); onOcultar(it) }}>
                  {it.oculto ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              )}
              {ativo && (<>
                <button type="button" className={botao} title="Definições" onClick={(e) => { e.stopPropagation(); onDefinicoes(it) }}><Settings className="h-3.5 w-3.5" /></button>
                <button type="button" className={botao} title="Remover" onClick={(e) => { e.stopPropagation(); setSel(null); onRemover(it) }}><Trash2 className="h-3.5 w-3.5" /></button>
                <button type="button" className={botao} title="Mais" onClick={(e) => { e.stopPropagation(); setMenu(it) }}><MoreHorizontal className="h-3.5 w-3.5" /></button>
              </>)}
            </div>
    )
  }

  return (
    <>
      {itens.filter((it) => paineis[it.id] != null).map((it) => (
        <div key={`p-${it.id}`} style={{ top: paineis[it.id] }} className="absolute left-12 z-[8] flex max-w-[min(92%,420px)] text-[12px]"
          onPointerDown={(e) => e.stopPropagation()}>{linhaItem(it)}</div>
      ))}
      <div ref={raiz} style={{ top: topo }} className="absolute left-12 z-[8] flex max-w-[min(92%,420px)] flex-col items-start gap-0.5 text-[12px]">
        {!recolhida && itens.filter((it) => paineis[it.id] == null).map((it) => linhaItem(it))}
        {itens.some((it) => paineis[it.id] == null) && (
        <button type="button" onClick={() => setRecolhida((v) => !v)} title={recolhida ? `Mostrar ${itens.length} estudos` : "Recolher"}
          className="mt-0.5 flex h-6 items-center gap-1 rounded border border-[var(--mc-borda)] bg-[var(--mc-painel)] px-1.5 text-[11px] text-[var(--mc-texto)]">
          <ChevronUp className={`h-3.5 w-3.5 transition-transform ${recolhida ? "rotate-180" : ""}`} />{recolhida && <span>{itens.length}</span>}
        </button>
        )}
      </div>

      {menu && (
        <div className="fixed inset-0 z-[960] flex items-end justify-center bg-black/40 md:items-center" onClick={() => setMenu(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-xl">
            {(() => {
              const linha = (Icone: typeof Eye | null, texto: string, f: () => void, perigo = false) => (
                <button type="button" onClick={() => { setMenu(null); f() }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] hover:bg-[var(--mc-hover)] ${perigo ? "text-[#F7525F]" : "text-[var(--mc-forte)]"}`}>
                  <span className="grid w-5 place-items-center">{Icone && <Icone className="h-4 w-4" />}</span><span className="truncate">{texto}</span>
                </button>
              )
              const m = menu
              const fav = favs.includes(m.id)
              const vis = lerVisibilidade()[m.id] ?? null
              const sub = (k: string, texto: string, Icone: typeof Eye) => (
                <button type="button" onClick={() => setAberto(aberto === k ? null : k)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] text-[var(--mc-forte)] hover:bg-[var(--mc-hover)]">
                  <span className="grid w-5 place-items-center"><Icone className="h-4 w-4" /></span><span className="flex-1 truncate">{texto}</span>
                  <ChevronRight className={`h-4 w-4 text-[var(--mc-fraco)] transition-transform ${aberto === k ? "rotate-90" : ""}`} />
                </button>
              )
              const dentro = (filhos: React.ReactNode) => <div className="mb-1 ml-8 border-l border-[var(--mc-borda)] pl-2">{filhos}</div>
              const tipoNome = m.tipo === "ind" ? "indicador" : m.tipo === "est" ? "estratégia" : "script"
              return (<>
                {m.tipo !== "pine" && linha(AlarmClockPlus, `Adicionar alerta para ${m.nome}`, () => onAlerta(m))}
                {linha(Plus, `Adicionar ${tipoNome} em ${m.nome}`, onAdicionar)}
                {linha(Star, fav ? "Remover dos favoritos" : "Adicionar aos favoritos", () => alternarFavorito(m.id))}
                <div className="my-1 h-px bg-[var(--mc-borda)]" />
                {sub("ordem", "Ordem visual", Layers)}
                {aberto === "ordem" && dentro(<>
                  {linha(null, "Trazer para a frente", () => onOrdem(m, "frente"))}
                  {linha(null, "Enviar para trás", () => onOrdem(m, "tras"))}
                </>)}
                {sub("vis", "Visibilidade nos intervalos", Clock)}
                {aberto === "vis" && dentro(
                  <div className="grid grid-cols-4 gap-1 py-1 pr-2">
                    <button type="button" onClick={() => gravarVisibilidade(m.id, null)} className={`col-span-4 rounded px-2 py-1 text-left text-[12px] ${!vis ? "bg-[#D2A63C] font-semibold text-black" : "bg-[var(--mc-hover)] text-[var(--mc-texto)]"}`}>Todos os intervalos</button>
                    {INTERVALOS_VIS.map((tf) => {
                      const on = !vis || vis.includes(tf)
                      return (
                        <button key={tf} type="button" onClick={() => {
                          const base = vis ?? [...INTERVALOS_VIS]
                          const n = on ? base.filter((x) => x !== tf) : [...base, tf]
                          gravarVisibilidade(m.id, n.length === INTERVALOS_VIS.length ? null : n)
                        }} className={`rounded px-1 py-1 text-[11px] ${on ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-fraco)] line-through"}`} translate="no">{tf}</button>
                      )
                    })}
                  </div>,
                )}
                {sub("mover", "Mover", ArrowUpDown)}
                {aberto === "mover" && dentro(<>
                  {linha(ArrowUp, "Para cima", () => onMover(m, -1))}
                  {linha(ArrowDown, "Para baixo", () => onMover(m, 1))}
                </>)}
                {linha(Info, "Sobre este script…", () => setSobre(m))}
                <div className="my-1 h-px bg-[var(--mc-borda)]" />
                {linha(m.oculto ? Eye : EyeOff, m.oculto ? "Mostrar" : "Ocultar", () => onOcultar(m))}
                {linha(Trash2, "Remover", () => onRemover(m), true)}
                <div className="my-1 h-px bg-[var(--mc-borda)]" />
                {linha(ListTree, "Árvore de objetos…", () => emitir(EVENTO_ARVORE))}
                {linha(Settings, "Configurações…", () => onDefinicoes(m))}
              </>)
            })()}
          </div>
        </div>
      )}

      {sobre && (
        <div className="fixed inset-0 z-[960] flex items-center justify-center bg-black/40 p-4" onClick={() => setSobre(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-4 text-sm shadow-2xl">
            <p className="font-semibold text-[var(--mc-forte)]">{sobre.nome}</p>
            <p className="mt-2 text-[var(--mc-texto)]">{sobre.descricao || (sobre.tipo === "est" ? "Estratégia MTM: entradas e saídas desenhadas no gráfico. Conteúdo educativo." : "Script Pine a correr no motor MTM.")}</p>
            <button type="button" onClick={() => setSobre(null)} className="mt-3 rounded bg-[#D2A63C] px-3 py-1.5 text-xs font-semibold text-black">Fechar</button>
          </div>
        </div>
      )}
    </>
  )
}
