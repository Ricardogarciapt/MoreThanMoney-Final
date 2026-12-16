"use client"

/**
 * A roda dentada de um estudo na legenda (como no TradingView): abre as definições do PRÓPRIO
 * estudo. Estratégias MTM → «Entradas» com os inputs do Pine original (os mesmos do TradingView,
 * aplicados ao gráfico e aos alertas «qualquer alert()») e «Visibilidade» por intervalo.
 * Indicadores da biblioteca → descrição e visibilidade.
 */
import { useEffect, useState } from "react"
import { RotateCcw, X } from "lucide-react"
import type { InputDef } from "@/lib/pine"
import { Definicoes } from "./pine-ativo"
import { EVENTO_DEFS_CASA, INTERVALOS_VIS, defsCasa, gravarInputsCasa, gravarVisibilidade, lerInputsCasa, lerVisibilidade } from "@/lib/mtmcharts/estudos-prefs"
import type { ItemLegenda } from "./legenda-estudos"

export default function DefinicoesEstudo({ item, onFechar }: { item: ItemLegenda; onFechar: () => void }) {
  const chave = item.id.slice(4)
  const [sep, setSep] = useState<"entradas" | "vis">(item.tipo === "est" ? "entradas" : "vis")
  const [defs, setDefs] = useState<InputDef[] | null>(() => (item.tipo === "est" ? (defsCasa(chave) as InputDef[] | null) : null))
  const [vis, setVis] = useState<string[] | null>(() => lerVisibilidade()[item.id] ?? null)
  useEffect(() => {
    if (item.tipo !== "est") return
    const f = () => setDefs(defsCasa(chave) as InputDef[] | null)
    window.addEventListener(EVENTO_DEFS_CASA, f)
    return () => window.removeEventListener(EVENTO_DEFS_CASA, f)
  }, [item.tipo, chave])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar() }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])

  const separador = (k: typeof sep, t: string) => (
    <button type="button" onClick={() => setSep(k)} className={`border-b-2 px-3 py-2 text-[13px] ${sep === k ? "border-[#D2A63C] text-[var(--mc-forte)]" : "border-transparent text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{t}</button>
  )
  const valores = lerInputsCasa()[chave] ?? {}

  return (
    <div className="fixed inset-0 z-[965] flex items-end justify-center bg-black/40 md:items-center" role="dialog" aria-modal="true" aria-label={`Definições de ${item.nome}`} onClick={onFechar}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-2xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl md:rounded-xl">
        <div className="flex items-center gap-2 px-4 pt-3">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.cor }} />
          <h2 translate="no" className="notranslate flex-1 truncate text-[15px] font-semibold text-[var(--mc-forte)]">{item.nome}</h2>
          <button type="button" onClick={onFechar} className="rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex border-b border-[var(--mc-borda)] px-2">
          {item.tipo === "est" && separador("entradas", "Entradas")}
          {separador("vis", "Visibilidade")}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {sep === "entradas" && item.tipo === "est" && (
            defs == null ? <p className="text-sm text-[var(--mc-fraco)]">A ler as entradas do script… (aparecem assim que o estudo acabar de correr no gráfico)</p>
              : defs.length === 0 ? <p className="text-sm text-[var(--mc-fraco)]">Este script não tem entradas.</p>
                : (
                  <>
                    <Definicoes embutido key={JSON.stringify(valores)} inputs={defs} valores={valores}
                      onAplicar={(v) => { gravarInputsCasa(chave, Object.keys(v).length ? v : null); onFechar() }} onFechar={onFechar} />
                    <button type="button" onClick={() => { gravarInputsCasa(chave, null); onFechar() }} className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
                      <RotateCcw className="h-3.5 w-3.5" />Repor os valores do script
                    </button>
                    <p className="mt-2 text-[11px] text-[var(--mc-fraco)]">As entradas valem para o gráfico e para os alertas «qualquer alert()» deste script.</p>
                  </>
                )
          )}
          {sep === "vis" && (
            <div>
              {item.descricao && <p className="mb-3 text-[12px] text-[var(--mc-texto)]">{item.descricao}</p>}
              <p className="mb-2 text-[12px] text-[var(--mc-fraco)]">Mostrar este estudo nos intervalos:</p>
              <div className="grid grid-cols-4 gap-1.5">
                {INTERVALOS_VIS.map((tf) => {
                  const on = !vis || vis.includes(tf)
                  return (
                    <label key={tf} className="flex items-center gap-1.5 rounded border border-[var(--mc-borda)] px-2 py-1.5 text-[12px]" translate="no">
                      <input type="checkbox" checked={on} onChange={() => {
                        const base = vis ?? [...INTERVALOS_VIS]
                        const n = on ? base.filter((x) => x !== tf) : [...base, tf]
                        const final = n.length === INTERVALOS_VIS.length ? null : n
                        setVis(final); gravarVisibilidade(item.id, final)
                      }} />{tf}
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
