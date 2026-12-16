"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Check, FileCode2, Pin, Search, X } from "lucide-react"
import type { PineNoGrafico } from "@/components/funded/grafico-tipos"
import { useAuth } from "@/contexts/auth-context"
import { scannersPermitidos } from "@/lib/mtmfunded/acesso"
import { ESTUDOS_WEBTRADER } from "@/lib/scanners/estudos"
import { GRUPOS_INDICADORES, INDICADORES, type ChaveIndicador } from "@/lib/webtrader/indicadores"

/**
 * O DIÁLOGO DE INDICADORES do MTM Charts — o «Indicadores, métricas e estratégias» do TradingView:
 * pesquisa em cima, categorias à esquerda, a lista à direita. As estratégias MTM são uma de cada vez
 * (o motor de cada uma é pesado); os indicadores da biblioteca gratuita somam-se.
 */
type Categoria = "mtm" | "scripts" | (typeof GRUPOS_INDICADORES)[number]["chave"] | "todos"
interface ScriptLinha { id: string; nome: string; permanente: boolean }

export default function DialogoIndicadores({ ativos, onMudar, estrategia, onEstrategia, pine, onPine, onFechar }: {
  ativos: ChaveIndicador[]
  onMudar: (l: ChaveIndicador[]) => void
  estrategia: string | null
  onEstrategia: (c: string | null) => void
  /** Script Pine no gráfico (um de cada vez): os meus e os partilhados pela MTM. */
  pine?: PineNoGrafico | null
  onPine?: (p: PineNoGrafico | null) => void
  onFechar: () => void
}) {
  const [scripts, setScripts] = useState<{ meus: ScriptLinha[]; partilhados: ScriptLinha[] } | null>(null)
  useEffect(() => {
    if (!onPine) return
    let vivo = true
    fetch("/api/mtmcharts/pine", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (vivo && d) setScripts({ meus: d.scripts ?? [], partilhados: d.permanentes ?? [] })
    }).catch(() => { /* sem sessão: sem scripts */ })
    return () => { vivo = false }
  }, [onPine])
  const { user } = useAuth()
  const [q, setQ] = useState("")
  const [cat, setCat] = useState<Categoria>("mtm")
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { campo.current?.focus() }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar() }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])

  const permitidas = useMemo(() => {
    const lista = scannersPermitidos(user ?? null)
    return ESTUDOS_WEBTRADER.filter((e) => lista === null || lista.some((p) => p.toLowerCase() === e.acesso.toLowerCase()))
  }, [user])

  const termo = q.trim().toLowerCase()
  const mostraMtm = termo ? true : cat === "mtm" || cat === "todos"
  const estrategias = permitidas.filter((e) => !termo || e.rotulo.toLowerCase().includes(termo))
  const lista = INDICADORES.filter((i) =>
    termo ? (i.nome + " " + i.descricao).toLowerCase().includes(termo) : cat === "todos" || i.grupo === cat)

  const alternar = (c: ChaveIndicador) => onMudar(ativos.includes(c) ? ativos.filter((x) => x !== c) : [...ativos, c])
  const item = "flex w-full items-center gap-3 rounded px-3 py-2 text-left text-[13px] hover:bg-[#2A2E39]"

  return (
    <div className="fixed inset-0 z-[950] flex items-start justify-center bg-black/60 p-3 pt-[8dvh]" role="dialog" aria-modal="true" aria-label="Indicadores" onClick={onFechar}>
      <div className="flex max-h-[80dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#2A2E39] bg-[#1E222D] text-[#D1D4DC] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-[#2A2E39] px-4 py-3">
          <h2 className="text-base font-semibold text-white">Indicadores e estratégias</h2>
          <button type="button" onClick={onFechar} className="ml-auto rounded p-1 text-[#787B86] hover:text-white" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex items-center gap-2 border-b border-[#2A2E39] px-4 py-2">
          <Search className="h-4 w-4 text-[#787B86]" />
          <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar"
            className="w-full bg-transparent text-sm outline-none placeholder:text-[#787B86]" />
        </div>
        <div className="flex min-h-0 flex-1">
          <nav className="hidden w-48 shrink-0 flex-col gap-0.5 border-r border-[#2A2E39] p-2 sm:flex">
            {([["mtm", "Estratégias MTM"], ...(onPine ? [["scripts", "Scripts Pine"]] : []), ["todos", "Biblioteca gratuita"], ...GRUPOS_INDICADORES.map((g) => [g.chave, g.nome])] as Array<[Categoria, string]>).map(([k, nome]) => (
              <button key={k} type="button" onClick={() => { setCat(k); setQ("") }}
                className={`rounded px-2 py-1.5 text-left text-[13px] ${cat === k && !termo ? "bg-[#2A2E39] text-white" : "text-[#B2B5BE] hover:bg-[#2A2E39]"} ${k !== "mtm" && k !== "todos" ? "pl-4 text-[12px]" : ""}`}>{nome}</button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {mostraMtm && estrategias.length > 0 && (
              <>
                <p className="px-3 pb-1 pt-1 text-[11px] uppercase tracking-wide text-[#787B86]">Estratégias MTM · uma de cada vez</p>
                {estrategias.map((e) => {
                  const on = estrategia === e.chave
                  return (
                    <button key={e.chave} type="button" onClick={() => onEstrategia(on ? null : e.chave)} className={item}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.cor }} />
                      <span className="flex-1 text-white">{e.rotulo}</span>
                      {on && <Check className="h-4 w-4 text-[#E9C46A]" />}
                    </button>
                  )
                })}
              </>
            )}
            {onPine && scripts && (termo || cat === "scripts") && (() => {
              const filtrar = (l: ScriptLinha[]) => l.filter((x) => !termo || x.nome.toLowerCase().includes(termo))
              const blocos: [string, ScriptLinha[]][] = [["Os meus scripts", filtrar(scripts.meus)], ["Partilhados pela MTM", filtrar(scripts.partilhados)]]
              return blocos.map(([titulo, l]) => (l.length === 0 && termo ? null : (
                <div key={titulo}>
                  <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wide text-[#787B86]">{titulo}</p>
                  {l.length === 0 && <p className="px-3 py-2 text-sm text-[#787B86]">Nenhum script.</p>}
                  {l.map((x) => {
                    const chave = `script:${x.id}`
                    const on = pine?.chave === chave
                    return (
                      <button key={x.id} type="button" onClick={() => onPine(on ? null : { chave, nome: x.nome, scriptId: x.id })}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-[#2A2E39] ${on ? "text-[#E9C46A]" : "text-[#D1D4DC]"}`}>
                        {x.permanente ? <Pin className="h-3.5 w-3.5 shrink-0 text-[#D2A63C]" /> : <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#787B86]" />}
                        <span className="flex-1 truncate">{x.nome}</span>
                        {on && <Check className="h-4 w-4 text-[#D2A63C]" />}
                      </button>
                    )
                  })}
                </div>
              )))
            })()}
            {(termo || (cat !== "mtm" && cat !== "scripts")) && (
              <>
                <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wide text-[#787B86]">Biblioteca gratuita</p>
                {lista.length === 0 && <p className="px-3 py-2 text-sm text-[#787B86]">Nada encontrado.</p>}
                {lista.map((i) => {
                  const on = ativos.includes(i.chave)
                  return (
                    <button key={i.chave} type="button" onClick={() => alternar(i.chave)} className={item}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: i.cor }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-white">{i.nome}</span>
                        <span className="block truncate text-[11px] text-[#787B86]">{i.descricao}</span>
                      </span>
                      {on && <Check className="h-4 w-4 text-[#E9C46A]" />}
                    </button>
                  )
                })}
              </>
            )}
          </div>
        </div>
        {ativos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#2A2E39] px-4 py-2 text-xs">
            <span className="text-[#787B86]">No gráfico:</span>
            {ativos.map((c) => (
              <button key={c} type="button" onClick={() => alternar(c)} className="flex items-center gap-1 rounded bg-[#2A2E39] px-2 py-0.5 text-white">
                {INDICADORES.find((i) => i.chave === c)?.nome}<X className="h-3 w-3" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
