"use client"

/**
 * A legenda dos estudos no topo do gráfico, como a do TradingView: um por linha, com o olho para
 * ocultar (fica cinzento, não sai do gráfico), e ao tocar mostra definições, remover e «⋯» com o
 * menu (alerta, mover, ocultar, remover, sobre). A seta recolhe a lista.
 */
import { useEffect, useRef, useState } from "react"
import { AlarmClockPlus, ArrowDown, ArrowUp, ChevronUp, Eye, EyeOff, Info, MoreHorizontal, Plus, Settings, Trash2 } from "lucide-react"

export interface ItemLegenda {
  id: string
  tipo: "ind" | "est" | "pine"
  nome: string
  cor: string
  oculto: boolean
  descricao?: string
}

export default function LegendaEstudos({ itens, onOcultar, onRemover, onDefinicoes, onAlerta, onMover, onAdicionar }: {
  itens: ItemLegenda[]
  onOcultar: (it: ItemLegenda) => void
  onRemover: (it: ItemLegenda) => void
  onDefinicoes: (it: ItemLegenda) => void
  onAlerta: (it: ItemLegenda) => void
  onMover: (it: ItemLegenda, dir: -1 | 1) => void
  onAdicionar: () => void
}) {
  const [recolhida, setRecolhida] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [menu, setMenu] = useState<ItemLegenda | null>(null)
  const [sobre, setSobre] = useState<ItemLegenda | null>(null)
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sel) return
    const f = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setSel(null) }
    window.addEventListener("pointerdown", f)
    return () => window.removeEventListener("pointerdown", f)
  }, [sel])

  if (!itens.length) return null
  const botao = "grid h-6 w-6 place-items-center rounded text-[var(--mc-forte)] hover:bg-[var(--mc-hover)]"

  return (
    <>
      <div ref={raiz} className="absolute left-12 top-[64px] z-[8] flex max-w-[min(92%,420px)] flex-col items-start gap-0.5 text-[12px]">
        {!recolhida && itens.map((it) => {
          const ativo = sel === it.id
          return (
            <div key={it.id}
              onClick={() => setSel(ativo ? null : it.id)}
              onContextMenu={(e) => { e.preventDefault(); setMenu(it) }}
              className={`flex max-w-full cursor-pointer items-center gap-1 rounded px-1 py-0.5 ${ativo ? "border border-[#2962FF] bg-[var(--mc-painel)] shadow" : "border border-transparent hover:border-[var(--mc-borda)] hover:bg-[var(--mc-painel)]/80"}`}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.cor, opacity: it.oculto ? 0.35 : 1 }} />
              <span className={`max-w-[180px] truncate ${it.oculto ? "text-[var(--mc-fraco)] opacity-60" : "text-[var(--mc-forte)]"}`} title={it.nome}>{it.nome}</span>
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
        })}
        <button type="button" onClick={() => setRecolhida((v) => !v)} title={recolhida ? `Mostrar ${itens.length} estudos` : "Recolher"}
          className="mt-0.5 flex h-6 items-center gap-1 rounded border border-[var(--mc-borda)] bg-[var(--mc-painel)] px-1.5 text-[11px] text-[var(--mc-texto)]">
          <ChevronUp className={`h-3.5 w-3.5 transition-transform ${recolhida ? "rotate-180" : ""}`} />{recolhida && <span>{itens.length}</span>}
        </button>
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
              return (<>
                {m.tipo === "ind" && linha(AlarmClockPlus, `Adicionar alerta para ${m.nome}`, () => onAlerta(m))}
                {linha(Plus, "Adicionar indicador/estratégia", onAdicionar)}
                <div className="my-1 h-px bg-[var(--mc-borda)]" />
                {linha(ArrowUp, "Mover para cima", () => onMover(m, -1))}
                {linha(ArrowDown, "Mover para baixo", () => onMover(m, 1))}
                {linha(Settings, "Definições…", () => onDefinicoes(m))}
                {linha(Info, "Sobre este script…", () => setSobre(m))}
                <div className="my-1 h-px bg-[var(--mc-borda)]" />
                {linha(m.oculto ? Eye : EyeOff, m.oculto ? "Mostrar" : "Ocultar", () => onOcultar(m))}
                {linha(Trash2, "Remover", () => onRemover(m), true)}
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
