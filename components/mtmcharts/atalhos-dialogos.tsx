"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Keyboard, LayoutTemplate, Search, Trash2, X } from "lucide-react"
import { GRUPOS_ATALHOS, type Acao } from "@/lib/mtmcharts/atalhos"
import { type Disposicao } from "@/lib/mtmcharts/disposicoes"

/**
 * Janelas dos atalhos do MTM Charts: a lista de atalhos («?»), a pesquisa rápida (Ctrl+K) e as
 * disposições gravadas («.» e Ctrl+S). Todas com role="dialog": enquanto estão abertas, os atalhos
 * do gráfico calam-se (só o Esc conta).
 */

function Janela({ titulo, icone, onFechar, largura = "max-w-lg", children }: { titulo: string; icone: React.ReactNode; onFechar: () => void; largura?: string; children: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onFechar() } }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-[980] flex items-start justify-center bg-black/50 p-3 pt-[8dvh]" onClick={onFechar} role="dialog" aria-modal="true" aria-label={titulo}>
      <div className={`flex max-h-[80dvh] w-full ${largura} flex-col overflow-hidden rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--mc-borda)] px-3 py-2.5">
          <span className="text-[#D2A63C]">{icone}</span>
          <p className="text-sm font-semibold text-[var(--mc-forte)]">{titulo}</p>
          <button type="button" onClick={onFechar} className="ml-auto rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

const eMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
/** No Mac mostra-se ⌘ e ⌥, como o TradingView. */
function teclasParaMostrar(t: string) {
  if (!eMac()) return t
  return t.replace(/Ctrl\+/g, "⌘").replace(/Alt\+/g, "⌥").replace(/Shift\+/g, "⇧")
}

export function AjudaAtalhos({ onFechar }: { onFechar: () => void }) {
  const [q, setQ] = useState("")
  const grupos = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return GRUPOS_ATALHOS
    return GRUPOS_ATALHOS.map((g) => ({ ...g, linhas: g.linhas.filter((l) => l.acao.toLowerCase().includes(t) || l.teclas.toLowerCase().includes(t)) })).filter((g) => g.linhas.length)
  }, [q])
  return (
    <Janela titulo="Atalhos de teclado" icone={<Keyboard className="h-4 w-4" />} onFechar={onFechar} largura="max-w-2xl">
      <div className="shrink-0 border-b border-[var(--mc-borda)] px-3 py-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar atalho" aria-label="Procurar atalho"
          className="h-8 w-full rounded border border-[var(--mc-borda)] bg-transparent px-2 text-sm outline-none focus:border-[#D2A63C]" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 text-[12.5px]">
        {grupos.map((g) => (
          <div key={g.nome}>
            <p className="pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">{g.nome}</p>
            {g.linhas.map((l) => (
              <div key={g.nome + l.teclas + l.acao} className="flex items-center justify-between gap-3 border-t border-[var(--mc-borda)] py-1.5 first:border-0">
                <span>{l.acao}</span>
                <kbd className="shrink-0 rounded border border-[var(--mc-borda)] bg-[var(--mc-hover)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--mc-forte)]">{teclasParaMostrar(l.teclas)}</kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Janela>
  )
}

/** Ctrl+K: procura uma ação (qualquer atalho) ou abre um símbolo. */
export function PesquisaRapida({ onFechar, onAcao, onSimbolo }: { onFechar: () => void; onAcao: (a: Acao) => void; onSimbolo: (s: string) => void }) {
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const itens = useMemo(() => {
    const t = q.trim().toLowerCase()
    const acoes = GRUPOS_ATALHOS.flatMap((g) => g.linhas.filter((l) => l.id && l.id !== "pesquisa_rapida").map((l) => ({ tipo: "acao" as const, id: l.id as Acao, texto: l.acao, teclas: l.teclas, grupo: g.nome })))
    const filtradas = t ? acoes.filter((a) => a.texto.toLowerCase().includes(t) || a.grupo.toLowerCase().includes(t)) : acoes
    const simb = q.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, "")
    const comSimbolo = simb.length >= 2 ? [{ tipo: "simbolo" as const, id: simb, texto: `Abrir ${simb}`, teclas: "", grupo: "Símbolo" }] : []
    return [...comSimbolo, ...filtradas].slice(0, 60)
  }, [q])
  useEffect(() => setSel(0), [q])
  const lista = useRef<HTMLDivElement>(null)
  useEffect(() => { lista.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }) }, [sel])
  const escolher = (i: number) => {
    const it = itens[i]
    if (!it) return
    onFechar()
    if (it.tipo === "simbolo") onSimbolo(it.id)
    else setTimeout(() => onAcao(it.id), 0)
  }
  return (
    <Janela titulo="Pesquisa rápida" icone={<Search className="h-4 w-4" />} onFechar={onFechar}>
      <div className="shrink-0 border-b border-[var(--mc-borda)] px-3 py-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ação ou símbolo (ex.: fibonacci, logarítmica, XAUUSD)" aria-label="Pesquisa rápida"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel((x) => Math.min(itens.length - 1, x + 1)) }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSel((x) => Math.max(0, x - 1)) }
            else if (e.key === "Enter") { e.preventDefault(); escolher(sel) }
          }}
          className="h-9 w-full bg-transparent text-base text-[var(--mc-forte)] outline-none placeholder:text-[var(--mc-fraco)]" />
      </div>
      <div ref={lista} className="min-h-0 flex-1 overflow-y-auto py-1 text-[13px]">
        {itens.length === 0 && <p className="px-3 py-4 text-center text-[var(--mc-fraco)]">Nada encontrado.</p>}
        {itens.map((it, i) => (
          <button key={it.tipo + it.id + it.texto} type="button" data-i={i} onMouseEnter={() => setSel(i)} onClick={() => escolher(i)}
            className={`flex w-full items-center gap-3 px-3 py-1.5 text-left ${i === sel ? "bg-[var(--mc-hover)] text-[var(--mc-forte)]" : ""}`}>
            <span className="flex-1 truncate">{it.texto}</span>
            <span className="text-[10.5px] text-[var(--mc-fraco)]">{it.grupo}</span>
            {it.teclas && <kbd className="rounded border border-[var(--mc-borda)] px-1 font-mono text-[10.5px] text-[var(--mc-fraco)]">{teclasParaMostrar(it.teclas)}</kbd>}
          </button>
        ))}
      </div>
    </Janela>
  )
}

/** «.» carrega e Ctrl+S grava (com nome) a disposição do ecrã. */
export function DisposicoesGravadas({ modo, lista, atual, onFechar, onGravar, onCarregar, onApagar }: {
  modo: "carregar" | "gravar"; lista: Disposicao[]; atual: string | null; onFechar: () => void
  onGravar: (nome: string) => void; onCarregar: (d: Disposicao) => void; onApagar: (nome: string) => void
}) {
  const [nome, setNome] = useState(atual ?? "")
  const [q, setQ] = useState("")
  const vistas = lista.filter((d) => !q.trim() || d.nome.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <Janela titulo={modo === "gravar" ? "Gravar disposição" : "Carregar disposição"} icone={<LayoutTemplate className="h-4 w-4" />} onFechar={onFechar}>
      {modo === "gravar" ? (
        <form className="flex shrink-0 items-center gap-2 border-b border-[var(--mc-borda)] px-3 py-2.5" onSubmit={(e) => { e.preventDefault(); if (nome.trim()) onGravar(nome.trim()) }}>
          <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da disposição" aria-label="Nome da disposição" maxLength={60}
            className="h-8 flex-1 rounded border border-[var(--mc-borda)] bg-transparent px-2 text-sm outline-none focus:border-[#D2A63C]" />
          <button type="submit" disabled={!nome.trim()} className="h-8 rounded bg-[#D2A63C] px-3 text-sm font-semibold text-black disabled:opacity-40">Gravar</button>
        </form>
      ) : (
        <div className="shrink-0 border-b border-[var(--mc-borda)] px-3 py-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar" aria-label="Procurar disposição"
            onKeyDown={(e) => { if (e.key === "Enter" && vistas[0]) { e.preventDefault(); onCarregar(vistas[0]) } }}
            className="h-8 w-full rounded border border-[var(--mc-borda)] bg-transparent px-2 text-sm outline-none focus:border-[#D2A63C]" />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto py-1 text-[13px]">
        {vistas.length === 0 && <p className="px-3 py-4 text-center text-[var(--mc-fraco)]">{lista.length ? "Nada encontrado." : "Ainda não há disposições gravadas. Ctrl+S grava a atual."}</p>}
        {vistas.map((d) => (
          <div key={d.nome} className="group flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--mc-hover)]">
            <button type="button" onClick={() => (modo === "gravar" ? setNome(d.nome) : onCarregar(d))} className="flex-1 truncate text-left">
              <span className="font-medium text-[var(--mc-forte)]">{d.nome}</span>
              {d.nome === atual && <span className="ml-2 text-[10.5px] text-[#D2A63C]">atual</span>}
              <span className="ml-2 text-[11px] text-[var(--mc-fraco)]" translate="no">{d.simbolo}{d.em ? ` · ${new Date(d.em).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}` : ""}</span>
            </button>
            <button type="button" onClick={() => onApagar(d.nome)} title="Apagar" aria-label={`Apagar ${d.nome}`} className="rounded p-1 text-[var(--mc-fraco)] opacity-0 hover:text-[#F23645] group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </Janela>
  )
}
