"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Check, FileCode2, Pin, Search, Star, X } from "lucide-react"
import { EVENTO_PREFS_ESTUDOS, alternarFavorito, lerFavoritos } from "@/lib/mtmcharts/estudos-prefs"
import type { PineNoGrafico } from "@/components/funded/grafico-tipos"
import { useAuth } from "@/contexts/auth-context"
import { scannersPermitidos } from "@/lib/mtmfunded/acesso"
import { ESTUDOS_WEBTRADER } from "@/lib/scanners/estudos"
import { INDICADORES_CASA, NOME_TV } from "@/lib/mtmcharts/pine-casa"
import { GRUPOS_INDICADORES, INDICADORES, type ChaveIndicador } from "@/lib/webtrader/indicadores"

/**
 * O DIÁLOGO DE INDICADORES do MTM Charts — o «Indicadores, métricas e estratégias» do TradingView:
 * pesquisa em cima, categorias à esquerda, a lista à direita. Estratégias MTM e indicadores da
 * biblioteca gratuita somam-se (várias ao mesmo tempo, 16/12).
 */
type Categoria = "mtm" | "scripts" | (typeof GRUPOS_INDICADORES)[number]["chave"] | "todos"
interface ScriptLinha { id: string; nome: string; permanente: boolean }

export default function DialogoIndicadores({ ativos, onMudar, estrategias: ligadas, onEstrategia, pine, onPine, onFechar }: {
  ativos: ChaveIndicador[]
  onMudar: (l: ChaveIndicador[]) => void
  /** As estratégias MTM no gráfico (várias ao mesmo tempo); tocar liga ou desliga. */
  estrategias: string[]
  onEstrategia: (c: string) => void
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
  const nomeDe = (e: { chave: string; rotulo: string }) => NOME_TV[e.chave] ?? e.rotulo
  const estrategias = permitidas.filter((e) => !termo || nomeDe(e).toLowerCase().includes(termo))
  const todas = scannersPermitidos(user ?? null) === null
  const indicadoresCasa = todas ? INDICADORES_CASA.filter((x) => !termo || x.nome.toLowerCase().includes(termo)) : []
  // Ricardo 16/12: «ser tudo estratégias MTM» — uma lista só, por ordem alfabética, favoritas em cima.
  const [favs, setFavs] = useState<string[]>(() => lerFavoritos())
  useEffect(() => {
    const f = () => setFavs(lerFavoritos())
    window.addEventListener(EVENTO_PREFS_ESTUDOS, f)
    return () => window.removeEventListener(EVENTO_PREFS_ESTUDOS, f)
  }, [])
  const mtm = [
    ...estrategias.map((e) => ({ chave: e.chave, nome: nomeDe(e), cor: e.cor })),
    ...indicadoresCasa.map((e) => ({ chave: e.chave, nome: e.nome, cor: e.cor })),
  ].sort((a, b) => a.nome.replace(/^(MoreThanMoney - |MTM )/i, "").localeCompare(b.nome.replace(/^(MoreThanMoney - |MTM )/i, ""), "pt"))
  const favMtm = mtm.filter((e) => favs.includes(`est:${e.chave}`))
  const linhaMtm = (e: { chave: string; nome: string; cor: string }) => {
    const on = ligadas.includes(e.chave)
    const fav = favs.includes(`est:${e.chave}`)
    return (
      <div key={e.chave} className={`${item} group`}>
        <button type="button" onClick={() => onEstrategia(e.chave)} className="flex flex-1 items-center gap-3 text-left">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.cor }} />
          <span className="flex-1 text-[var(--mc-forte)]">{e.nome}</span>
          {on && <Check className="h-4 w-4 text-[var(--mc-ouro)]" />}
        </button>
        <button type="button" onClick={() => alternarFavorito(`est:${e.chave}`)} aria-label={fav ? "Tirar das favoritas" : "Adicionar às favoritas"}
          className={`shrink-0 p-0.5 ${fav ? "text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)] opacity-60 hover:opacity-100"}`}>
          <Star className={`h-3.5 w-3.5 ${fav ? "fill-current" : ""}`} />
        </button>
      </div>
    )
  }
  const lista = INDICADORES.filter((i) =>
    termo ? (i.nome + " " + i.descricao).toLowerCase().includes(termo) : cat === "todos" || i.grupo === cat)

  const alternar = (c: ChaveIndicador) => onMudar(ativos.includes(c) ? ativos.filter((x) => x !== c) : [...ativos, c])
  const item = "flex w-full items-center gap-3 rounded px-3 py-2 text-left text-[13px] hover:bg-[var(--mc-borda)]"

  return (
    <div className="fixed inset-0 z-[950] flex items-start justify-center bg-[var(--mc-fundo2)] p-3 pt-[8dvh]" role="dialog" aria-modal="true" aria-label="Indicadores" onClick={onFechar}>
      <div className="flex max-h-[80dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-[var(--mc-borda)] px-4 py-3">
          <h2 className="text-base font-semibold text-[var(--mc-forte)]">Indicadores e estratégias</h2>
          <button type="button" onClick={onFechar} className="ml-auto rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex items-center gap-2 border-b border-[var(--mc-borda)] px-4 py-2">
          <Search className="h-4 w-4 text-[var(--mc-fraco)]" />
          <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar"
            className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--mc-fraco)]" />
        </div>
        <div className="flex min-h-0 flex-1">
          <nav className="hidden w-48 shrink-0 flex-col gap-0.5 border-r border-[var(--mc-borda)] p-2 sm:flex">
            {([["mtm", "Estratégias MTM"], ...(onPine ? [["scripts", "Scripts Pine"]] : []), ["todos", "Biblioteca gratuita"], ...GRUPOS_INDICADORES.map((g) => [g.chave, g.nome])] as Array<[Categoria, string]>).map(([k, nome]) => (
              <button key={k} type="button" onClick={() => { setCat(k); setQ("") }}
                className={`rounded px-2 py-1.5 text-left text-[13px] ${cat === k && !termo ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-medio)] hover:bg-[var(--mc-borda)]"} ${k !== "mtm" && k !== "todos" ? "pl-4 text-[12px]" : ""}`}>{nome}</button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {mostraMtm && mtm.length > 0 && (
              <>
                {favMtm.length > 0 && !termo && (
                  <>
                    <p className="px-3 pb-1 pt-1 text-[11px] uppercase tracking-wide text-[var(--mc-fraco)]">Favoritas</p>
                    {favMtm.map(linhaMtm)}
                  </>
                )}
                <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wide text-[var(--mc-fraco)]">Estratégias MTM · {mtm.length}</p>
                {mtm.map(linhaMtm)}
              </>
            )}
            {onPine && scripts && (termo || cat === "scripts") && (() => {
              const filtrar = (l: ScriptLinha[]) => l.filter((x) => !termo || x.nome.toLowerCase().includes(termo))
              const blocos: [string, ScriptLinha[]][] = [["Os meus scripts", filtrar(scripts.meus)], ["Partilhados pela MTM", filtrar(scripts.partilhados)]]
              return blocos.map(([titulo, l]) => (l.length === 0 && termo ? null : (
                <div key={titulo}>
                  <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wide text-[var(--mc-fraco)]">{titulo}</p>
                  {l.length === 0 && <p className="px-3 py-2 text-sm text-[var(--mc-fraco)]">Nenhum script.</p>}
                  {l.map((x) => {
                    const chave = `script:${x.id}`
                    const on = pine?.chave === chave
                    return (
                      <button key={x.id} type="button" onClick={() => onPine(on ? null : { chave, nome: x.nome, scriptId: x.id })}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-[var(--mc-borda)] ${on ? "text-[var(--mc-ouro)]" : "text-[var(--mc-texto)]"}`}>
                        {x.permanente ? <Pin className="h-3.5 w-3.5 shrink-0 text-[#D2A63C]" /> : <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--mc-fraco)]" />}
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
                <p className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-wide text-[var(--mc-fraco)]">Biblioteca gratuita</p>
                {lista.length === 0 && <p className="px-3 py-2 text-sm text-[var(--mc-fraco)]">Nada encontrado.</p>}
                {lista.map((i) => {
                  const on = ativos.includes(i.chave)
                  return (
                    <button key={i.chave} type="button" onClick={() => alternar(i.chave)} className={item}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: i.cor }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[var(--mc-forte)]">{i.nome}</span>
                        <span className="block truncate text-[11px] text-[var(--mc-fraco)]">{i.descricao}</span>
                      </span>
                      {on && <Check className="h-4 w-4 text-[var(--mc-ouro)]" />}
                    </button>
                  )
                })}
              </>
            )}
          </div>
        </div>
        {ativos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--mc-borda)] px-4 py-2 text-xs">
            <span className="text-[var(--mc-fraco)]">No gráfico:</span>
            {ativos.map((c) => (
              <button key={c} type="button" onClick={() => alternar(c)} className="flex items-center gap-1 rounded bg-[var(--mc-borda)] px-2 py-0.5 text-[var(--mc-forte)]">
                {INDICADORES.find((i) => i.chave === c)?.nome}<X className="h-3 w-3" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
