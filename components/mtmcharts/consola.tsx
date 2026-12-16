"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Copy, Download, FileCode2, Globe, Loader2, Lock, Pin, Play, Plus, Save, ShieldCheck, Square, Trash2 } from "lucide-react"
import type { EstadoPineGrafico, PineNoGrafico } from "@/components/funded/grafico-tipos"
import { verificarPine, type AvisoPine } from "@/lib/mtmcharts/verificar-pine"

/**
 * CONSOLA DE SCRIPTS DO MTM CHARTS — o «Pine Editor» da casa.
 *
 * À esquerda, os scripts do utilizador (guardados na conta: mtmcharts_scripts) e, só para admins,
 * a fonte dos scripts MTM (docs/pine, lida pelo servidor numa rota que recusa quem não é admin).
 * Um cliente nunca recebe a fonte dos nossos scanners por aqui: usa-os pelo menu do gráfico.
 *
 * O editor: numeração de linhas, Tab = 4 espaços, Ctrl/⌘+S grava, avisos da verificação com a
 * linha. Um script MTM abre só de leitura; «Duplicar» faz uma cópia nos scripts do admin.
 */

interface ScriptResumo { id: string; nome: string; tipo: string; atualizado_em: string; origem_url: string | null; autor: string | null; licenca: string | null; permanente: boolean }
type Aberto =
  | { tipo: "meu"; id: string | null; nome: string; codigo: string; guardado: string; origem: string | null; autor: string | null; licenca: string | null; permanente: boolean }
  | { tipo: "mtm"; nome: string; codigo: string }
  | { tipo: "partilhado"; id: string; nome: string; codigo: string | null; origem: string | null; autor: string | null; licenca: string | null }

const NOVO = (codigo = MODELO_PLACEHOLDER): Aberto => ({ tipo: "meu", id: null, nome: "O meu indicador", codigo, guardado: "", origem: null, autor: null, licenca: null, permanente: false })

const MODELO = `//@version=5
indicator("O meu indicador", overlay=true)

comprimento = input.int(20, "Comprimento")
media = ta.ema(close, comprimento)
plot(media, "EMA", color=color.orange)

alertcondition(ta.crossover(close, media), "Cruza acima", "{{ticker}} cruzou a EMA para cima")
`
const MODELO_PLACEHOLDER = MODELO

async function json<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error || `Erro ${r.status}`)
  return j as T
}

export default function ConsolaScripts({ estado, noGrafico, onCorrer, onCorrerScript, onParar }: {
  estado?: EstadoPineGrafico | null
  noGrafico?: PineNoGrafico | null
  /** Corre o código no gráfico (motor Pine MTM, no browser). */
  onCorrer?: (codigo: string, nome: string) => void
  /** Corre um script de fonte fechada pelo id (no servidor). */
  onCorrerScript?: (id: string, nome: string) => void
  onParar?: () => void
} = {}) {
  const [meus, setMeus] = useState<ScriptResumo[] | null>(null)
  const [mtm, setMtm] = useState<string[]>([])
  const [partilhados, setPartilhados] = useState<ScriptResumo[]>([])
  const [importar, setImportar] = useState(false)
  const [admin, setAdmin] = useState(false)
  const [aberto, setAberto] = useState<Aberto>(() => NOVO())
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const d = await json<{ scripts: ScriptResumo[]; permanentes: ScriptResumo[]; admin: boolean }>(await fetch("/api/mtmcharts/pine", { cache: "no-store" }))
      setMeus(d.scripts)
      setPartilhados(d.permanentes ?? [])
      setAdmin(d.admin)
      if (d.admin) {
        const m = await json<{ scripts: string[] }>(await fetch("/api/mtmcharts/pine-mtm", { cache: "no-store" })).catch(() => ({ scripts: [] }))
        setMtm(m.scripts)
      }
    } catch (e) { setErro((e as Error).message); setMeus([]) }
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  const avisos: AvisoPine[] = useMemo(() => (aberto.codigo == null ? [] : verificarPine(aberto.codigo)), [aberto.codigo])
  const sujo = aberto.tipo === "meu" && aberto.codigo !== aberto.guardado

  const abrirMeu = async (id: string) => {
    if (sujo && !window.confirm("Há alterações por gravar. Abrir outro script e perdê-las?")) return
    setOcupado(true); setErro(null)
    try {
      const d = await json<{ script: ScriptCompleto }>(await fetch(`/api/mtmcharts/pine/${id}`, { cache: "no-store" }))
      setAberto(deScript(d.script))
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const abrirMtm = async (nome: string) => {
    if (sujo && !window.confirm("Há alterações por gravar. Abrir outro script e perdê-las?")) return
    setOcupado(true); setErro(null)
    try {
      const d = await json<{ nome: string; codigo: string }>(await fetch(`/api/mtmcharts/pine-mtm?nome=${encodeURIComponent(nome)}`, { cache: "no-store" }))
      setAberto({ tipo: "mtm", nome: d.nome, codigo: d.codigo })
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const novo = () => {
    if (sujo && !window.confirm("Há alterações por gravar. Começar um script novo e perdê-las?")) return
    setAberto(NOVO())
  }

  const gravar = useCallback(async (copia = false) => {
    setOcupado(true); setErro(null); setAviso(null)
    try {
      if (aberto.codigo == null) throw new Error("Este script é da MTM e a fonte é fechada.")
      const nome = copia ? `${aberto.nome.replace(/\.(pine|txt)$/, "")} (cópia)` : aberto.nome
      const origem = aberto.tipo === "mtm" ? null : aberto.origem
      const corpo = JSON.stringify({ nome, codigo: aberto.codigo, origem_url: origem, autor: aberto.tipo === "mtm" ? null : aberto.autor, licenca: aberto.tipo === "mtm" ? null : aberto.licenca })
      const id = aberto.tipo === "meu" && !copia ? aberto.id : null
      const d = await json<{ script: ScriptCompleto }>(
        await fetch(id ? `/api/mtmcharts/pine/${id}` : "/api/mtmcharts/pine", { method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: corpo }),
      )
      setAberto(deScript({ ...d.script, meu: true }))
      setAviso(copia ? "Cópia guardada nos teus scripts." : "Guardado.")
      void carregar()
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }, [aberto, carregar])

  const apagar = async () => {
    if (aberto.tipo !== "meu" || !aberto.id) return
    if (!window.confirm(`Apagar «${aberto.nome}»? Não dá para desfazer.`)) return
    setOcupado(true)
    try {
      await json(await fetch(`/api/mtmcharts/pine/${aberto.id}`, { method: "DELETE" }))
      setAberto(NOVO())
      void carregar()
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }

  const alternarPermanente = async () => {
    if (aberto.tipo !== "meu" || !aberto.id) return
    setOcupado(true); setErro(null)
    try {
      const d = await json<{ script: ScriptCompleto }>(await fetch(`/api/mtmcharts/pine/${aberto.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permanente: !aberto.permanente }) }))
      setAberto(deScript({ ...d.script, meu: true }))
      setAviso(d.script.permanente ? "Permanente: fica no menu de indicadores de todos." : "Deixou de ser permanente.")
      void carregar()
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const abrirPartilhado = async (id: string) => {
    if (sujo && !window.confirm("Há alterações por gravar. Abrir outro script e perdê-las?")) return
    setOcupado(true); setErro(null)
    try {
      const d = await json<{ script: ScriptCompleto }>(await fetch(`/api/mtmcharts/pine/${id}`, { cache: "no-store" }))
      setAberto(deScript(d.script))
    } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }

  const correr = useCallback(() => {
    if (aberto.codigo != null) onCorrer?.(aberto.codigo, aberto.nome)
    else if (aberto.tipo === "partilhado") onCorrerScript?.(aberto.id, aberto.nome)
  }, [aberto, onCorrer, onCorrerScript])
  const estadoDeste = estado && noGrafico && estado.chave === noGrafico.chave && (noGrafico.chave === `consola:${aberto.nome}` || noGrafico.chave === `script:${aberto.tipo === "partilhado" ? aberto.id : ""}`) ? estado : null

  // Ctrl/⌘+S grava (num script MTM, faz a cópia). Ctrl/⌘+Enter corre no gráfico.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void gravar(aberto.tipo !== "meu") }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); correr() }
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [gravar, aberto.tipo, correr])

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="flex max-h-48 shrink-0 flex-col overflow-y-auto border-b border-[var(--mc-borda)] p-2 text-sm md:max-h-none md:w-60 md:border-b-0 md:border-r">
        <button type="button" onClick={novo} className="mb-2 flex items-center justify-center gap-1.5 rounded-md bg-[#D2A63C] px-2 py-1.5 text-xs font-semibold text-black hover:bg-[var(--mc-ouro)]">
          <Plus className="h-3.5 w-3.5" /> Script novo
        </button>
        <button type="button" onClick={() => setImportar(true)} className="mb-2 flex items-center justify-center gap-1.5 rounded-md border border-[var(--mc-borda)] px-2 py-1.5 text-xs text-[var(--mc-texto)] hover:text-[var(--mc-forte)]">
          <Download className="h-3.5 w-3.5" /> Importar do TradingView
        </button>
        <p className="px-1 pb-1 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]">Os meus scripts</p>
        {meus == null ? <Loader2 className="mx-auto my-2 h-4 w-4 animate-spin text-[var(--mc-fraco)]" /> : meus.length === 0 ? (
          <p className="px-1 text-xs text-[var(--mc-fraco)]">Ainda não guardaste nenhum.</p>
        ) : meus.map((s) => (
          <button key={s.id} type="button" onClick={() => void abrirMeu(s.id)}
            className={`flex items-center gap-1.5 truncate rounded px-1.5 py-1 text-left text-xs ${aberto.tipo === "meu" && aberto.id === s.id ? "bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
            {s.permanente ? <Pin className="h-3.5 w-3.5 shrink-0 text-[#D2A63C]" /> : s.origem_url ? <Globe className="h-3.5 w-3.5 shrink-0 text-sky-400" /> : <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--mc-fraco)]" />}<span className="truncate">{s.nome}</span>
            <span className="ml-auto shrink-0 text-[9px] uppercase text-[var(--mc-fraco)]">{s.tipo === "estrategia" ? "estr." : s.tipo === "biblioteca" ? "bibl." : "ind."}</span>
          </button>
        ))}
        {admin && partilhados.length > 0 && (
          <>
            <p className="mt-3 px-1 pb-1 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]">Partilhados pela MTM</p>
            {partilhados.map((s) => (
              <button key={s.id} type="button" onClick={() => void abrirPartilhado(s.id)}
                className={`flex items-center gap-1.5 truncate rounded px-1.5 py-1 text-left text-xs ${aberto.tipo === "partilhado" && aberto.id === s.id ? "bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
                <Pin className="h-3.5 w-3.5 shrink-0 text-[#D2A63C]" /><span className="truncate">{s.nome}</span>
              </button>
            ))}
          </>
        )}
        {admin && (
          <>
            <p className="mt-3 flex items-center gap-1 px-1 pb-1 text-[10px] uppercase tracking-wide text-[var(--mc-fraco)]"><ShieldCheck className="h-3 w-3" /> Scripts MTM (só admins)</p>
            {mtm.map((n) => (
              <button key={n} type="button" onClick={() => void abrirMtm(n)}
                className={`flex items-center gap-1.5 truncate rounded px-1.5 py-1 text-left text-xs ${aberto.tipo === "mtm" && aberto.nome === n ? "bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
                <Lock className="h-3 w-3 shrink-0 text-[#D2A63C]" /><span className="truncate">{n}</span>
              </button>
            ))}
          </>
        )}
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--mc-borda)] px-2 py-1.5">
          {aberto.tipo === "meu" ? (
            <input value={aberto.nome} onChange={(e) => setAberto({ ...aberto, nome: e.target.value })} aria-label="Nome do script"
              className="min-w-0 flex-1 rounded border border-[var(--mc-borda)] bg-transparent px-2 py-1 text-sm text-[var(--mc-forte)]" />
          ) : (
            <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-sm text-[var(--mc-ouro)]"><Lock className="h-3.5 w-3.5" />{aberto.nome} <span className="text-xs text-[var(--mc-fraco)]">· só leitura</span></span>
          )}
          {admin && aberto.tipo === "meu" && aberto.id && (
            <button type="button" onClick={() => void alternarPermanente()} disabled={ocupado} title="Permanente: disponível a todos os utilizadores no menu de indicadores"
              className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs disabled:opacity-50 ${aberto.permanente ? "border-[#D2A63C] bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "border-[var(--mc-borda)] text-[var(--mc-texto)]"}`}>
              <Pin className="h-3.5 w-3.5" /> {aberto.permanente ? "Permanente" : "Tornar permanente"}
            </button>
          )}
          {sujo && <span className="text-[11px] text-amber-400">por gravar</span>}
          {(onCorrer || onCorrerScript) && (
            <button type="button" onClick={correr} disabled={aberto.codigo == null && aberto.tipo !== "partilhado"} title="Correr no gráfico (Ctrl/⌘+Enter)"
              className="flex items-center gap-1 rounded-md border border-[#D2A63C]/60 px-2.5 py-1 text-xs font-semibold text-[var(--mc-ouro)] hover:bg-[#D2A63C]/10 disabled:opacity-50">
              {estadoDeste?.estado === "a_correr" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Correr no gráfico
            </button>
          )}
          {noGrafico && onParar && (
            <button type="button" onClick={onParar} title="Tirar o script do gráfico" className="flex items-center gap-1 rounded-md border border-[var(--mc-borda)] px-2.5 py-1 text-xs text-[var(--mc-texto)]">
              <Square className="h-3 w-3" /> Tirar
            </button>
          )}
          {ocupado && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
          {aberto.tipo === "meu" && (
            <button type="button" onClick={() => void gravar(false)} disabled={ocupado} className="flex items-center gap-1 rounded-md bg-[#D2A63C] px-2.5 py-1 text-xs font-semibold text-black disabled:opacity-50">
              <Save className="h-3.5 w-3.5" /> Guardar
            </button>
          )}
          <button type="button" onClick={() => void gravar(true)} disabled={ocupado || aberto.codigo == null} className="flex items-center gap-1 rounded-md border border-[var(--mc-borda)] px-2.5 py-1 text-xs text-[var(--mc-texto)] disabled:opacity-50">
            <Copy className="h-3.5 w-3.5" /> Duplicar
          </button>
          {aberto.tipo === "meu" && aberto.id && (
            <button type="button" onClick={() => void apagar()} disabled={ocupado} className="flex items-center gap-1 rounded-md border border-red-500/30 px-2.5 py-1 text-xs text-red-300 disabled:opacity-50">
              <Trash2 className="h-3.5 w-3.5" /> Apagar
            </button>
          )}
        </div>
        {aberto.tipo !== "mtm" && aberto.origem && (
          <p className="border-b border-[var(--mc-borda)] px-3 py-1 text-[11px] text-[var(--mc-fraco)]">
            Importado do TradingView: <a href={aberto.origem.startsWith("http") ? aberto.origem : "#"} target="_blank" rel="noreferrer" className="text-sky-300 underline">{aberto.origem}</a>
            {aberto.autor ? ` · autor ${aberto.autor}` : ""}{aberto.licenca ? ` · licença ${aberto.licenca}` : ""}
          </p>
        )}
        {(erro || aviso) && <p className={`border-b border-[var(--mc-borda)] px-3 py-1 text-xs ${erro ? "text-red-300" : "text-emerald-300"}`}>{erro ?? aviso}</p>}
        {aberto.codigo == null ? (
          <div className="flex min-h-[40dvh] flex-1 flex-col items-center justify-center gap-2 bg-[var(--mc-fundo2)] p-6 text-center text-sm text-[var(--mc-fraco)]">
            <Lock className="h-6 w-6 text-[#D2A63C]" />
            <p>Script da MTM: está disponível no menu de indicadores do gráfico, mas a fonte é fechada.</p>
          </div>
        ) : (
          <Editor valor={aberto.codigo} soLeitura={aberto.tipo !== "meu"} onMudar={(codigo) => aberto.tipo === "meu" && setAberto({ ...aberto, codigo })} avisos={avisos} />
        )}
        <div className="max-h-32 shrink-0 overflow-y-auto border-t border-[var(--mc-borda)] px-3 py-1.5 font-mono text-[11px]">
          {estadoDeste?.estado === "erro" && <p className="text-red-300">✖ {estadoDeste.erro}</p>}
          {estadoDeste?.estado === "ok" && (
            <>
              <p className="text-emerald-300">✔ No gráfico: {estadoDeste.velas} velas em {estadoDeste.ms} ms{estadoDeste.resumo ? ` · ${estadoDeste.resumo}` : ""}</p>
              {estadoDeste.avisos.map((a, i) => <p key={`a${i}`} className="text-amber-300">{a}</p>)}
              {estadoDeste.logs.slice(-50).map((l, i) => <p key={`l${i}`} className="text-[var(--mc-fraco)]">{l}</p>)}
            </>
          )}
          {avisos.length === 0 ? (!estadoDeste && <p className="text-emerald-300">Sem problemas de sintaxe encontrados.</p>) : avisos.map((a, i) => (
            <p key={i} className={a.grave ? "text-red-300" : "text-amber-300"}>Linha {a.linha}: {a.texto}</p>
          ))}
        </div>
      </section>
      {importar && (
        <ImportarTV
          onFechar={() => setImportar(false)}
          onImportar={(dados) => {
            setImportar(false)
            setAberto({ tipo: "meu", id: null, nome: dados.nome, codigo: dados.codigo, guardado: "", origem: dados.origem, autor: dados.autor, licenca: dados.licenca, permanente: false })
            setAviso("Importado. Confirma o código e carrega em Guardar.")
          }}
        />
      )}
    </div>
  )
}

interface ScriptCompleto { id: string; nome: string; codigo: string | null; origem_url: string | null; autor: string | null; licenca: string | null; permanente: boolean; meu?: boolean }

function deScript(s: ScriptCompleto): Aberto {
  if (s.meu === false) return { tipo: "partilhado", id: s.id, nome: s.nome, codigo: s.codigo, origem: s.origem_url, autor: s.autor, licenca: s.licenca }
  return { tipo: "meu", id: s.id, nome: s.nome, codigo: s.codigo ?? "", guardado: s.codigo ?? "", origem: s.origem_url, autor: s.autor, licenca: s.licenca, permanente: s.permanente }
}

/**
 * Importar um script open-source do TradingView: cola-se o link (ou o PUB;…) e o código do separador
 * «Código-fonte». Não vamos buscar o código aos servidores do TradingView (API interna deles); os
 * scripts protegidos e «invite-only» não têm código à vista, por isso não se importam.
 */
function ImportarTV({ onFechar, onImportar }: { onFechar: () => void; onImportar: (d: { nome: string; codigo: string; origem: string; autor: string | null; licenca: string | null }) => void }) {
  const [link, setLink] = useState("")
  const [codigo, setCodigo] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const confirmar = () => {
    const l = link.trim()
    const okLink = /^PUB;[0-9a-f]{32}$/i.test(l) || /^https?:\/\/([a-z]+\.)?tradingview\.com\/script\//i.test(l)
    if (!okLink) return setErro("Cola o link do script (tradingview.com/script/…) ou o código PUB;….")
    if (!/(indicator|strategy|library|study)\s*\(/.test(codigo)) return setErro("Cola também o código-fonte completo (separador «Código-fonte» do script).")
    const nome = codigo.match(/(?:indicator|strategy|library|study)\s*\(\s*(?:title\s*=\s*)?["']([^"']{1,80})["']/)?.[1] ?? "Script importado"
    const licenca = /Mozilla Public License 2\.0|MPL[- ]?2\.0/i.test(codigo) ? "MPL-2.0" : null
    const autor = codigo.match(/©\s*([A-Za-z0-9_.-]{2,40})/)?.[1] ?? null
    onImportar({ nome, codigo, origem: l, autor, licenca })
  }
  return (
    <div className="fixed inset-0 z-[960] flex items-center justify-center bg-[var(--mc-fundo2)] p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-2xl rounded-xl border border-[var(--mc-borda)] bg-[#111] p-4 text-sm text-[var(--mc-texto)]">
        <h2 className="mb-1 text-base font-semibold text-[var(--mc-ouro)]">Importar do TradingView</h2>
        <p className="mb-3 text-xs text-[var(--mc-fraco)]">Só scripts open-source: abre o script no TradingView, copia o separador «Código-fonte» e cola aqui com o link. Guardamos o autor e a licença do cabeçalho.</p>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.tradingview.com/script/… ou PUB;…"
          className="mb-2 w-full rounded border border-[var(--mc-borda)] bg-transparent px-2 py-1.5 text-sm" />
        <textarea value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="//@version=5&#10;indicator(…)" spellCheck={false} translate="no"
          className="h-64 w-full resize-y rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 py-1.5 font-mono text-xs" />
        {erro && <p className="mt-2 text-xs text-red-300">{erro}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="rounded-md border border-[var(--mc-borda)] px-3 py-1.5 text-xs">Cancelar</button>
          <button type="button" onClick={confirmar} className="rounded-md bg-[#D2A63C] px-3 py-1.5 text-xs font-semibold text-black">Importar</button>
        </div>
      </div>
    </div>
  )
}

function Editor({ valor, soLeitura, onMudar, avisos }: { valor: string; soLeitura: boolean; onMudar: (v: string) => void; avisos: AvisoPine[] }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const n = valor.split("\n").length
  const comErro = useMemo(() => new Set(avisos.filter((a) => a.grave).map((a) => a.linha)), [avisos])
  const tecla = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab" || soLeitura) return
    e.preventDefault()
    const el = e.currentTarget
    const ini = el.selectionStart, fim = el.selectionEnd
    const novo = valor.slice(0, ini) + "    " + valor.slice(fim)
    onMudar(novo)
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = ini + 4 })
  }
  return (
    <div className="flex min-h-[40dvh] flex-1 overflow-hidden bg-[var(--mc-fundo2)] font-mono text-[12.5px] leading-[1.6]">
      <div ref={gutter} aria-hidden className="select-none overflow-hidden border-r border-[var(--mc-borda)] px-2 py-2 text-right text-[var(--mc-fraco)]">
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className={comErro.has(i + 1) ? "text-red-400" : undefined}>{i + 1}</div>
        ))}
      </div>
      <textarea ref={area} value={valor} readOnly={soLeitura} spellCheck={false} autoCapitalize="off" autoCorrect="off" translate="no"
        onChange={(e) => onMudar(e.target.value)} onKeyDown={tecla}
        onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop }}
        aria-label="Código do script"
        className="min-w-0 flex-1 resize-none whitespace-pre bg-transparent px-3 py-2 text-[var(--mc-texto)] outline-none [tab-size:4]" />
    </div>
  )
}
