"use client"

import { useState } from "react"
import { AlertTriangle, Loader2, Settings2, X } from "lucide-react"
import type { EstadoPineGrafico, PineNoGrafico } from "@/components/funded/grafico-tipos"
import type { InputDef } from "@/lib/pine"
import { useI18n } from "@/components/i18n-provider"
import { useTradEstudos } from "@/lib/mtmcharts/traduzir-estudos"

/**
 * O script Pine que está no gráfico: o nome, o estado da corrida, a roda dentada dos inputs (como a
 * de «Definições» de um indicador no TradingView) e o X para o tirar.
 */
export default function PineAtivo({ pine, estado, onInputs, onTirar }: {
  pine: PineNoGrafico
  estado: EstadoPineGrafico | null
  onInputs: (v: Record<string, unknown>) => void
  onTirar: () => void
}) {
  const [definicoes, setDefinicoes] = useState(false)
  const st = estado && estado.chave === pine.chave ? estado : null
  const inputs = st?.estado === "ok" ? st.inputs : []
  return (
    <div className="pointer-events-auto absolute left-2 top-2 z-20 max-w-[min(92vw,520px)] text-[11px]">
      <div className="flex items-center gap-1.5 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)]/90 px-2 py-1 text-[var(--mc-texto)] backdrop-blur">
        <span className="font-semibold text-[var(--mc-ouro)]">ƒ</span>
        <span className="max-w-[180px] truncate text-[var(--mc-forte)]" title={pine.nome}>{st?.estado === "ok" && st.titulo ? st.titulo : pine.nome}</span>
        {st?.estado === "a_correr" && <Loader2 className="h-3 w-3 animate-spin text-[var(--mc-fraco)]" />}
        {st?.estado === "ok" && <span className="truncate text-[var(--mc-fraco)]">{st.ms} ms · {st.resumo}</span>}
        {st?.estado === "erro" && <span className="flex min-w-0 items-center gap-1 truncate text-red-300" title={st.erro}><AlertTriangle className="h-3 w-3 shrink-0" />{st.erro}</span>}
        {inputs.length > 0 && (
          <button type="button" onClick={() => setDefinicoes((v) => !v)} className="rounded p-0.5 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" title="Definições" aria-label="Definições do script">
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        )}
        <button type="button" onClick={onTirar} className="rounded p-0.5 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" title="Tirar do gráfico" aria-label="Tirar o script do gráfico"><X className="h-3.5 w-3.5" /></button>
      </div>
      {st?.estado === "ok" && st.avisos.length > 0 && <p className="mt-1 rounded bg-amber-500/10 px-2 py-1 text-amber-300">{st.avisos[0]}</p>}
      {definicoes && inputs.length > 0 && (
        <Definicoes inputs={inputs} valores={pine.inputs ?? {}} onAplicar={(v) => { onInputs(v); setDefinicoes(false) }} onFechar={() => setDefinicoes(false)} />
      )}
    </div>
  )
}

const hex = (c: unknown): string => {
  const x = c as { r?: number; g?: number; b?: number } | null
  if (!x || x.r == null) return typeof c === "string" ? c : "#2196F3"
  return "#" + [x.r, x.g, x.b].map((n) => Math.round(n ?? 0).toString(16).padStart(2, "0")).join("")
}

export function Definicoes({ inputs, valores, onAplicar, onFechar, embutido }: { inputs: InputDef[]; valores: Record<string, unknown>; onAplicar: (v: Record<string, unknown>) => void; onFechar: () => void; embutido?: boolean }) {
  const [v, setV] = useState<Record<string, unknown>>(() => ({ ...valores }))
  const tr = useTradEstudos(useI18n().lang)
  const valor = (i: InputDef) => (i.titulo in v ? v[i.titulo] : i.valor)
  const mudar = (i: InputDef, x: unknown) => setV((o) => ({ ...o, [i.titulo]: x }))
  let grupo: string | undefined
  return (
    <div className={embutido ? "text-[var(--mc-texto)]" : "mt-1 max-h-[60dvh] w-[min(92vw,360px)] overflow-y-auto rounded border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-2 text-[var(--mc-texto)] shadow-xl"}>
      {inputs.map((i) => {
        const cab = i.grupo && i.grupo !== grupo ? (grupo = i.grupo) : null
        const x = valor(i)
        return (
          <div key={i.id}>
            {cab && <p translate="no" className="notranslate mt-2 border-b border-[var(--mc-borda)] pb-0.5 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]">{tr(cab)}</p>}
            <label className="flex items-center gap-2 py-1">
              <span translate="no" className="notranslate min-w-0 flex-1 truncate" title={tr(i.titulo)}>{tr(i.titulo)}</span>
              {i.tipo === "bool" ? (
                <input type="checkbox" checked={Boolean(x)} onChange={(e) => mudar(i, e.target.checked)} />
              ) : i.opcoes?.length ? (
                <select translate="no" value={String(x)} onChange={(e) => { const o = i.opcoes!.find((op) => String(op) === e.target.value); mudar(i, o ?? e.target.value) }} className="max-w-[160px] rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1 py-0.5">
                  {i.opcoes.map((op) => <option key={String(op)} value={String(op)}>{tr(String(op))}</option>)}
                </select>
              ) : i.tipo === "int" || i.tipo === "float" ? (
                <input type="number" value={Number.isFinite(Number(x)) ? Number(x) : ""} min={i.min} max={i.max} step={i.passo ?? (i.tipo === "int" ? 1 : "any")}
                  onChange={(e) => mudar(i, e.target.value === "" ? NaN : i.tipo === "int" ? Math.trunc(Number(e.target.value)) : Number(e.target.value))}
                  className="w-24 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1 py-0.5 text-right" />
              ) : i.tipo === "color" ? (
                <input type="color" value={hex(x)} onChange={(e) => mudar(i, e.target.value)} className="h-6 w-10 bg-transparent" />
              ) : i.tipo === "source" ? (
                <select value={String(x)} onChange={(e) => mudar(i, e.target.value)} className="rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1 py-0.5">
                  {["open", "high", "low", "close", "hl2", "hlc3", "ohlc4", "hlcc4"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              ) : (
                <input value={String(x ?? "")} onChange={(e) => mudar(i, e.target.value)} className="w-36 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-1 py-0.5" />
              )}
            </label>
          </div>
        )
      })}
      <div className={embutido ? "sticky bottom-0 -mx-3 mt-2 flex justify-end gap-2 border-t border-[var(--mc-borda)] bg-[var(--mc-painel)] px-3 py-2" : "mt-2 flex justify-end gap-2"}>
        <button type="button" onClick={() => setV({})} className="rounded border border-[var(--mc-borda)] px-2 py-1 text-[var(--mc-medio)]">Repor</button>
        <button type="button" onClick={onFechar} className="rounded border border-[var(--mc-borda)] px-2 py-1 text-[var(--mc-medio)]">Cancelar</button>
        <button type="button" onClick={() => onAplicar(v)} className="rounded bg-[#D2A63C] px-2 py-1 font-semibold text-black">Aplicar</button>
      </div>
    </div>
  )
}
