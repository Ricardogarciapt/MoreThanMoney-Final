"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Bell, BellRing, ChevronRight, LineChart, ListChecks, Loader2, Play, Plus, Radio, Search, Star, Trash2, X, Zap } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import FundedGrafico from "@/components/funded/funded-grafico"
import { usePrecos } from "@/components/funded/use-precos"
import { InterruptorModo } from "@/components/funded/modo-webtrader"
import type { SimboloFicha } from "@/components/funded/api"
import type { MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import { TIMEFRAMES } from "@/components/funded/grafico-tipos"
import { URL_VELAS, deColunas } from "@/lib/webtrader/velas"
import { ESTRATEGIAS_CHARTS, tfTradingView, type SinalComum } from "@/lib/mtmcharts/estrategias"

/**
 * MTM CHARTS — a plataforma de gráficos própria (sem TradingView pago).
 *
 * O gráfico é o do WebTrader (Lightweight Charts v5 + estudos MTM portados do Pine + indicadores +
 * desenhos), aqui sem negociação. À direita, como no TradingView, uma barra de separadores:
 *   · MTM Alerts — os sinais das estratégias que já chegam ao site;
 *   · Alertas — os alertas do utilizador (estratégia ou preço → app, webhook próprio ou webhook MTM);
 *   · Disparos — o registo do que disparou e o que o webhook respondeu;
 *   · Estratégias — o último sinal de cada motor neste símbolo e o JSON exacto que vai para o webhook;
 *   · Lista — símbolos favoritos com preço ao vivo.
 */

type Separador = "mtmalerts" | "alertas" | "disparos" | "estrategias" | "lista"

const SEPARADORES: Array<{ k: Separador; rotulo: string; Icone: typeof Bell }> = [
  { k: "mtmalerts", rotulo: "MTM Alerts", Icone: Radio },
  { k: "alertas", rotulo: "Alertas", Icone: Bell },
  { k: "disparos", rotulo: "Disparos", Icone: BellRing },
  { k: "estrategias", rotulo: "Estratégias", Icone: Zap },
  { k: "lista", rotulo: "Lista", Icone: Star },
]

const TFS_ALERTA = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"]
const CHAVE_LISTA = "mtmcharts_lista"
const LISTA_OMISSAO = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "NAS100", "US30", "BTCUSD"]

interface AlertaUI {
  id: string; nome: string; simbolo: string; tf: string; tipo: "estrategia" | "preco"; estrategia: string | null
  condicao: string | null; preco: number | null; destino: "app" | "url" | "mtm"; webhook_url: string | null
  mensagem: string | null; ativo: boolean; uma_vez: boolean; ultimo_disparo_em: string | null; ultima_avaliacao_em: string | null; erro: string | null
}
interface DisparoUI { id: string; alerta_id: string; simbolo: string; tf: string; direcao: string | null; corpo: Record<string, unknown>; destino: string; webhook_estado: number | null; webhook_resposta: string | null; em: string }
interface MtmAlertUI { id: string; ticker: string | null; direction: string; entry: number | null; stopLoss: number | null; takeProfits: number[]; strategy: string | null; alertName: string | null; timeframe: string | null; createdAt: string; tradeStatus: string | null }

const quando = (iso: string | null | undefined) => {
  if (!iso) return "—"
  const d = new Date(iso)
  return d.toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

async function json<T>(r: Response): Promise<T> {
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error || `Erro ${r.status}`)
  return j as T
}

export default function MtmChartsApp({ simboloInicial, tfInicial }: { simboloInicial: string; tfInicial: string }) {
  const { user, isLoading } = useAuth()
  const [simbolo, setSimbolo] = useState(simboloInicial)
  const [ficha, setFicha] = useState<SimboloFicha | null>(null)
  const [erroFicha, setErroFicha] = useState<string | null>(null)
  const [sep, setSep] = useState<Separador>("alertas")
  const [painelAberto, setPainelAberto] = useState(true)
  const [lista, setLista] = useState<string[]>(LISTA_OMISSAO)

  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(CHAVE_LISTA) || "null"); if (Array.isArray(v) && v.length) setLista(v) } catch { /* omissão */ }
  }, [])
  const gravarLista = (l: string[]) => { setLista(l); try { localStorage.setItem(CHAVE_LISTA, JSON.stringify(l)) } catch { /* ok */ } }

  // Ficha do símbolo (dígitos, classe…) — o gráfico precisa dela.
  useEffect(() => {
    let vivo = true
    setErroFicha(null)
    fetch(`/api/mtmfunded/simulado/precos?symbols=${encodeURIComponent(simbolo)}&specs=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return
        const f = (d?.simbolos ?? [])[0] as SimboloFicha | undefined
        if (f) setFicha(f)
        else setErroFicha(`${simbolo} não está no catálogo.`)
      })
      .catch(() => vivo && setErroFicha("Não foi possível ler o símbolo."))
    try {
      const u = new URL(window.location.href)
      u.searchParams.set("symbol", simbolo)
      window.history.replaceState(null, "", u.toString())
    } catch { /* ok */ }
    return () => { vivo = false }
  }, [simbolo])

  const { precos } = usePrecos(useMemo(() => [simbolo, ...lista], [simbolo, lista]))
  const mapa: MapaPrecos = useMemo(() => {
    const m: MapaPrecos = {}
    for (const [s, p] of Object.entries(precos)) m[s] = { symbol: s, bid: p.bid, ask: p.ask }
    return m
  }, [precos])

  if (!isLoading && !user) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#0b0b0b] p-6 text-center text-zinc-200">
        <LineChart className="h-10 w-10 text-[#D2A63C]" />
        <h1 className="text-2xl font-bold text-[#E9C46A]">MTM Charts</h1>
        <p className="max-w-sm text-sm text-zinc-400">Gráficos, estratégias MTM e alertas com webhook, sem depender do TradingView. Entra na tua conta para continuar.</p>
        <Link href="/login?redirect=/mtmcharts" className="rounded-lg bg-[#D2A63C] px-5 py-2 font-semibold text-black hover:bg-[#E9C46A]">Entrar</Link>
      </div>
    )
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-[#0b0b0b] text-zinc-200">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-2 sm:px-3">
        <Link href="/mtmcharts" className="flex items-center gap-1.5 pr-1 font-bold text-[#E9C46A]">
          <LineChart className="h-5 w-5 text-[#D2A63C]" /><span className="hidden sm:inline">MTM Charts</span>
        </Link>
        <PesquisaSimbolo atual={simbolo} onEscolher={setSimbolo} />
        <span className="hidden text-xs tabular-nums text-zinc-400 md:inline" translate="no">
          {precos[simbolo] ? `${precos[simbolo].bid}` : ""}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <InterruptorModo compacto />
          <button type="button" onClick={() => setPainelAberto((v) => !v)} className="rounded-md border border-white/10 px-2 py-1 text-xs text-zinc-300 hover:text-white">
            {painelAberto ? "Esconder painel" : "Painel"}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-[55dvh] min-w-0 flex-1 md:min-h-0">
          {ficha ? (
            <FundedGrafico
              simbolo={ficha}
              preco={precos[ficha.symbol]}
              precos={mapa}
              volume={0.01}
              posicoes={[]}
              ordens={[]}
              podeNegociar={false}
              ferramenta={false}
              preencher
              chaveTf="mtmcharts"
              onModificarPosicao={async () => undefined}
              onModificarPendente={async () => undefined}
              onFecharPosicao={async () => undefined}
              onCancelarPendente={async () => undefined}
              onMudarSimbolo={(s) => setSimbolo(s.toUpperCase())}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
              {erroFicha ?? <Loader2 className="h-5 w-5 animate-spin" />}
            </div>
          )}
        </main>

        {painelAberto && (
          <aside className="flex min-h-0 w-full shrink-0 flex-col border-t border-white/10 md:w-[380px] md:flex-row-reverse md:border-l md:border-t-0">
            <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-1 md:flex-col md:border-b-0 md:border-l">
              {SEPARADORES.map(({ k, rotulo, Icone }) => (
                <button key={k} type="button" onClick={() => setSep(k)} title={rotulo}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs md:flex-col md:gap-0.5 md:px-1.5 md:text-[10px] ${sep === k ? "bg-[#D2A63C]/15 text-[#E9C46A]" : "text-zinc-400 hover:text-white"}`}>
                  <Icone className="h-4 w-4" />{rotulo}
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {sep === "mtmalerts" && <PainelMtmAlerts onAbrir={setSimbolo} />}
              {sep === "alertas" && <PainelAlertas simbolo={simbolo} tfInicial={tfInicial} preco={precos[simbolo]?.bid ?? null} onAbrir={setSimbolo} />}
              {sep === "disparos" && <PainelDisparos />}
              {sep === "estrategias" && <PainelEstrategias simbolo={simbolo} />}
              {sep === "lista" && (
                <PainelLista lista={lista} precos={precos} atual={simbolo} onAbrir={setSimbolo} onGravar={gravarLista} />
              )}
            </div>
          </aside>
        )}
      </div>
      <p className="shrink-0 border-t border-white/5 px-3 py-1 text-[10px] text-zinc-500">
        Conteúdo educativo, não é consultoria financeira. Gráficos com Lightweight Charts™ da <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer" className="underline">TradingView</a>.
      </p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PesquisaSimbolo({ atual, onEscolher }: { atual: string; onEscolher: (s: string) => void }) {
  const [q, setQ] = useState("")
  const [aberto, setAberto] = useState(false)
  const [res, setRes] = useState<Array<{ symbol: string; nome?: string; classe?: string }>>([])
  useEffect(() => {
    if (!aberto) return
    const t = setTimeout(() => {
      fetch(`/api/mtmfunded/simulado/precos?q=${encodeURIComponent(q)}&porPagina=30`)
        .then((r) => r.json()).then((d) => setRes(d?.simbolos ?? [])).catch(() => setRes([]))
    }, 200)
    return () => clearTimeout(t)
  }, [q, aberto])
  return (
    <div className="relative">
      <button type="button" onClick={() => setAberto(true)} className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-sm font-semibold text-white" translate="no">
        <Search className="h-3.5 w-3.5 text-zinc-400" />{atual}
      </button>
      {aberto && (
        <div className="absolute left-0 top-9 z-50 w-72 rounded-lg border border-white/10 bg-[#141414] p-2 shadow-xl">
          <div className="flex items-center gap-1">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar símbolo…"
              className="h-8 flex-1 rounded border border-white/10 bg-black px-2 text-sm outline-none focus:border-[#D2A63C]/60" />
            <button type="button" onClick={() => setAberto(false)} className="p-1 text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
          <ul className="mt-2 max-h-72 overflow-y-auto">
            {res.map((s) => (
              <li key={s.symbol}>
                <button type="button" onClick={() => { onEscolher(s.symbol); setAberto(false); setQ("") }}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-white/5">
                  <span className="font-semibold" translate="no">{s.symbol}</span>
                  <span className="truncate pl-2 text-xs text-zinc-500">{s.nome ?? s.classe}</span>
                </button>
              </li>
            ))}
            {!res.length && <li className="px-2 py-3 text-xs text-zinc-500">Sem resultados.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelMtmAlerts({ onAbrir }: { onAbrir: (s: string) => void }) {
  const [alertas, setAlertas] = useState<MtmAlertUI[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const carregar = useCallback(() => {
    fetch("/api/mtm-alerts?limit=40", { cache: "no-store" })
      .then((r) => json<{ alerts: MtmAlertUI[] }>(r))
      .then((d) => { setAlertas(d.alerts ?? []); setErro(null) })
      .catch((e) => setErro(e.message))
  }, [])
  useEffect(() => { carregar(); const t = setInterval(carregar, 30_000); return () => clearInterval(t) }, [carregar])
  return (
    <div className="space-y-2">
      <Titulo>MTM Alerts · sinais das estratégias</Titulo>
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {!alertas && !erro && <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />}
      {alertas?.map((a) => (
        <button key={a.id} type="button" onClick={() => a.ticker && onAbrir(a.ticker.replace(/^.*:/, "").toUpperCase())}
          className="w-full rounded-lg border border-white/10 bg-white/[0.03] p-2 text-left hover:border-[#D2A63C]/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white" translate="no">{a.ticker} <span className="text-zinc-500">{a.timeframe}</span></span>
            <span className={a.direction === "buy" ? "text-emerald-400" : a.direction === "sell" ? "text-red-400" : "text-zinc-400"}>
              {a.direction === "buy" ? "COMPRA" : a.direction === "sell" ? "VENDA" : "—"}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[11px] text-zinc-400">
            <span>{a.strategy ?? a.alertName ?? "MTM"}</span><span>{quando(a.createdAt)}</span>
          </div>
          {a.entry != null && (
            <div className="mt-1 text-[11px] tabular-nums text-zinc-300" translate="no">
              E {a.entry} · SL {a.stopLoss ?? "—"} · TP {a.takeProfits?.[0] ?? "—"}
              {a.tradeStatus && <span className="ml-1 text-zinc-500">({a.tradeStatus})</span>}
            </div>
          )}
        </button>
      ))}
      {alertas && !alertas.length && <p className="text-xs text-zinc-500">Ainda não há sinais.</p>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelAlertas({ simbolo, tfInicial, preco, onAbrir }: { simbolo: string; tfInicial: string; preco: number | null; onAbrir: (s: string) => void }) {
  const [alertas, setAlertas] = useState<AlertaUI[] | null>(null)
  const [admin, setAdmin] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [aCorrer, setACorrer] = useState(false)
  const [novo, setNovo] = useState(false)

  const carregar = useCallback(() => {
    fetch("/api/mtmcharts/alertas", { cache: "no-store" })
      .then((r) => json<{ alertas: AlertaUI[]; admin: boolean }>(r))
      .then((d) => { setAlertas(d.alertas); setAdmin(d.admin); setErro(null) })
      .catch((e) => setErro(e.message))
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function alternar(a: AlertaUI) {
    await fetch(`/api/mtmcharts/alertas/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo: !a.ativo }) })
    carregar()
  }
  async function apagar(a: AlertaUI) {
    await fetch(`/api/mtmcharts/alertas/${a.id}`, { method: "DELETE" })
    carregar()
  }
  async function avaliarAgora() {
    setACorrer(true); setAviso(null)
    try {
      const d = await json<{ alertas: number; disparos: Array<{ resumo: string }>; erros: string[] }>(await fetch("/api/mtmcharts/avaliar", { method: "POST" }))
      setAviso(d.disparos.length ? `Dispararam ${d.disparos.length}: ${d.disparos.map((x) => x.resumo).join(" · ")}` : `${d.alertas} alertas avaliados, nenhum disparou.${d.erros.length ? ` Avisos: ${d.erros.join("; ")}` : ""}`)
      carregar()
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "Falhou.")
    } finally { setACorrer(false) }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Titulo>Os meus alertas</Titulo>
        <div className="flex gap-1">
          <button type="button" onClick={avaliarAgora} disabled={aCorrer} title="Avaliar agora"
            className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:text-white disabled:opacity-50">
            {aCorrer ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}Avaliar
          </button>
          <button type="button" onClick={() => setNovo((v) => !v)} className="flex items-center gap-1 rounded-md bg-[#D2A63C] px-2 py-1 text-[11px] font-semibold text-black hover:bg-[#E9C46A]">
            <Plus className="h-3 w-3" />Novo
          </button>
        </div>
      </div>
      {aviso && <p className="rounded bg-white/5 p-2 text-[11px] text-[#E9C46A]">{aviso}</p>}
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {novo && <FormAlerta simbolo={simbolo} tfInicial={tfInicial} preco={preco} admin={admin} onCriado={() => { setNovo(false); carregar() }} />}
      {!alertas && !erro && <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />}
      {alertas?.map((a) => (
        <div key={a.id} className={`rounded-lg border p-2 ${a.ativo ? "border-white/10 bg-white/[0.03]" : "border-white/5 opacity-60"}`}>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => onAbrir(a.simbolo)} className="min-w-0 truncate text-left text-xs font-semibold text-white">{a.nome}</button>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" onClick={() => alternar(a)} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${a.ativo ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-zinc-400"}`}>
                {a.ativo ? "Ligado" : "Desligado"}
              </button>
              <button type="button" onClick={() => apagar(a)} title="Apagar" className="p-0.5 text-zinc-500 hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mt-1 text-[11px] text-zinc-400" translate="no">
            {a.simbolo} · {a.tf} · {a.tipo === "estrategia" ? ESTRATEGIAS_CHARTS.find((e) => e.chave === a.estrategia)?.rotulo : `${a.condicao?.replace("_", " ")} ${a.preco}`}
            {" → "}{a.destino === "app" ? "app" : a.destino === "mtm" ? "webhook MTM" : "webhook"}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-500">Último disparo {quando(a.ultimo_disparo_em)} · avaliado {quando(a.ultima_avaliacao_em)}</div>
        </div>
      ))}
      {alertas && !alertas.length && !novo && <p className="text-xs text-zinc-500">Ainda não tens alertas. Cria um com «Novo».</p>}
    </div>
  )
}

function FormAlerta({ simbolo, tfInicial, preco, admin, onCriado }: { simbolo: string; tfInicial: string; preco: number | null; admin: boolean; onCriado: () => void }) {
  const [tipo, setTipo] = useState<"estrategia" | "preco">("estrategia")
  const [estrategia, setEstrategia] = useState("defy")
  const [tf, setTf] = useState(TFS_ALERTA.includes(tfInicial) ? tfInicial : "M15")
  const [condicao, setCondicao] = useState("cruza")
  const [nivel, setNivel] = useState(preco != null ? String(preco) : "")
  const [destino, setDestino] = useState<"app" | "url" | "mtm">("app")
  const [url, setUrl] = useState("")
  const [mensagem, setMensagem] = useState("")
  const [umaVez, setUmaVez] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aGravar, setAGravar] = useState(false)
  const est = ESTRATEGIAS_CHARTS.find((e) => e.chave === estrategia)

  async function gravar() {
    setAGravar(true); setErro(null)
    try {
      await json(await fetch("/api/mtmcharts/alertas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ simbolo, tf, tipo, estrategia, condicao, preco: Number(nivel), destino, webhook_url: url, mensagem, uma_vez: umaVez }),
      }))
      onCriado()
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falhou.")
    } finally { setAGravar(false) }
  }

  const campo = "h-8 w-full rounded border border-white/10 bg-black px-2 text-xs outline-none focus:border-[#D2A63C]/60"
  return (
    <div className="space-y-2 rounded-lg border border-[#D2A63C]/30 bg-[#D2A63C]/[0.04] p-2.5">
      <div className="text-xs font-semibold text-[#E9C46A]" translate="no">Novo alerta · {simbolo}</div>
      <div className="grid grid-cols-2 gap-1">
        {(["estrategia", "preco"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTipo(t)} className={`rounded py-1 text-[11px] ${tipo === t ? "bg-[#D2A63C] font-semibold text-black" : "bg-white/5 text-zinc-300"}`}>
            {t === "estrategia" ? "Estratégia MTM" : "Preço"}
          </button>
        ))}
      </div>
      <label className="block text-[10px] text-zinc-400">Timeframe
        <select value={tf} onChange={(e) => setTf(e.target.value)} className={campo}>
          {TFS_ALERTA.map((t) => <option key={t} value={t}>{TIMEFRAMES.find((x) => x.chave === t)?.rotulo ?? t}</option>)}
        </select>
      </label>
      {tipo === "estrategia" ? (
        <label className="block text-[10px] text-zinc-400">Estratégia
          <select value={estrategia} onChange={(e) => setEstrategia(e.target.value)} className={campo}>
            {ESTRATEGIAS_CHARTS.map((e) => <option key={e.chave} value={e.chave}>{e.rotulo}</option>)}
          </select>
        </label>
      ) : (
        <div className="grid grid-cols-2 gap-1">
          <label className="block text-[10px] text-zinc-400">Condição
            <select value={condicao} onChange={(e) => setCondicao(e.target.value)} className={campo}>
              <option value="cruza">Cruza</option><option value="cruza_acima">Cruza para cima</option><option value="cruza_abaixo">Cruza para baixo</option>
            </select>
          </label>
          <label className="block text-[10px] text-zinc-400">Preço
            <input value={nivel} onChange={(e) => setNivel(e.target.value)} inputMode="decimal" className={campo} translate="no" />
          </label>
        </div>
      )}
      <label className="block text-[10px] text-zinc-400">Enviar para
        <select value={destino} onChange={(e) => setDestino(e.target.value as typeof destino)} className={campo}>
          <option value="app">Só notificação na app</option>
          <option value="url">Webhook (URL https)</option>
          {admin && tipo === "estrategia" && est?.webhook && <option value="mtm">Webhook MTM (sinais da casa)</option>}
        </select>
      </label>
      {destino === "url" && <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className={campo} />}
      {destino === "mtm" && (
        <p className="text-[10px] leading-snug text-amber-300">
          Vai para /api/webhooks/tradingview?strategy={est?.webhook} com o JSON igual ao do Pine. Fica em sombra até o interruptor MTMCHARTS_WEBHOOK_MTM_ATIVO estar ligado.
        </p>
      )}
      {destino !== "app" && (
        <label className="block text-[10px] text-zinc-400">Mensagem (vazio = JSON do Pine; aceita {"{{ticker}} {{close}} {{interval}} {{time}}"})
          <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={3} className="w-full rounded border border-white/10 bg-black p-2 font-mono text-[11px] outline-none focus:border-[#D2A63C]/60" />
        </label>
      )}
      <label className="flex items-center gap-2 text-[11px] text-zinc-300">
        <input type="checkbox" checked={umaVez} onChange={(e) => setUmaVez(e.target.checked)} />Só uma vez (desliga depois de disparar)
      </label>
      {erro && <p className="text-[11px] text-red-400">{erro}</p>}
      <button type="button" onClick={gravar} disabled={aGravar} className="w-full rounded bg-[#D2A63C] py-1.5 text-xs font-semibold text-black hover:bg-[#E9C46A] disabled:opacity-50">
        {aGravar ? "A gravar…" : "Criar alerta"}
      </button>
      <p className="text-[10px] text-zinc-500">Avalia no fecho de cada vela (como «Once Per Bar Close»).</p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelDisparos() {
  const [disparos, setDisparos] = useState<DisparoUI[] | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/mtmcharts/alertas", { cache: "no-store" })
      .then((r) => json<{ disparos: DisparoUI[] }>(r)).then((d) => setDisparos(d.disparos)).catch(() => setDisparos([]))
  }, [])
  return (
    <div className="space-y-2">
      <Titulo>Disparos</Titulo>
      {!disparos && <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />}
      {disparos?.map((d) => (
        <div key={d.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-[11px]">
          <button type="button" onClick={() => setAberto(aberto === d.id ? null : d.id)} className="flex w-full items-center justify-between text-left">
            <span className="font-semibold text-white" translate="no">{d.simbolo} {d.tf} <span className={d.direcao === "buy" ? "text-emerald-400" : "text-red-400"}>{d.direcao}</span></span>
            <span className="flex items-center gap-1 text-zinc-500">{quando(d.em)}<ChevronRight className={`h-3 w-3 transition ${aberto === d.id ? "rotate-90" : ""}`} /></span>
          </button>
          <div className="text-zinc-500">→ {d.destino}{d.webhook_estado != null ? ` · HTTP ${d.webhook_estado}` : ""}{d.webhook_resposta ? ` · ${d.webhook_resposta.slice(0, 80)}` : ""}</div>
          {aberto === d.id && <pre className="mt-1 overflow-x-auto rounded bg-black p-2 text-[10px] text-zinc-300" translate="no">{JSON.stringify(d.corpo, null, 2)}</pre>}
        </div>
      ))}
      {disparos && !disparos.length && <p className="text-xs text-zinc-500">Ainda nada disparou.</p>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelEstrategias({ simbolo }: { simbolo: string }) {
  const [tf, setTf] = useState("M15")
  const [res, setRes] = useState<Record<string, SinalComum | null | "erro"> | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setRes(null)
    fetch(URL_VELAS(simbolo, tf, 3000))
      .then((r) => r.json())
      .then((d) => {
        const velas = d?.col ? deColunas(d.col) : d?.velas ?? []
        // Só velas fechadas, como no servidor.
        const seg = TIMEFRAMES.find((x) => x.chave === tf)?.seg ?? 900
        const fechadas = velas.length && (velas[velas.length - 1].t + seg) * 1000 > Date.now() ? velas.slice(0, -1) : velas
        const r: Record<string, SinalComum | null | "erro"> = {}
        for (const e of ESTRATEGIAS_CHARTS) {
          try { r[e.chave] = e.ultimoSinal(fechadas, simbolo) } catch { r[e.chave] = "erro" }
        }
        if (vivo) setRes(r)
      })
      .catch(() => vivo && setRes({}))
    return () => { vivo = false }
  }, [simbolo, tf])

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Titulo>Estratégias · último sinal</Titulo>
        <select value={tf} onChange={(e) => setTf(e.target.value)} className="h-7 rounded border border-white/10 bg-black px-1 text-[11px]">
          {TFS_ALERTA.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <p className="text-[10px] text-zinc-500">Calculado aqui, com os motores MTM portados do Pine. O JSON é o que o alerta envia ao webhook.</p>
      {!res && <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />}
      {res && ESTRATEGIAS_CHARTS.map((e) => {
        const s = res[e.chave]
        return (
          <div key={e.chave} className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-[11px]">
            <button type="button" onClick={() => setAberto(aberto === e.chave ? null : e.chave)} className="flex w-full items-center justify-between text-left">
              <span className="flex items-center gap-1.5 font-semibold text-white"><span className="h-2 w-2 rounded-full" style={{ background: e.cor }} />{e.rotulo}</span>
              <span className="text-zinc-400">
                {s === "erro" ? "erro no motor" : s ? <><span className={s.direcao === "buy" ? "text-emerald-400" : "text-red-400"}>{s.direcao === "buy" ? "COMPRA" : "VENDA"}</span> · {new Date(s.t * 1000).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</> : "sem sinal"}
              </span>
            </button>
            {s && s !== "erro" && (
              <div className="mt-0.5 tabular-nums text-zinc-400" translate="no">E {s.entrada ?? "—"} · SL {s.sl ?? "—"} · TP {s.tps.join(" / ") || "—"}</div>
            )}
            {aberto === e.chave && s && s !== "erro" && (
              <pre className="mt-1 overflow-x-auto rounded bg-black p-2 text-[10px] text-zinc-300" translate="no">
                {JSON.stringify(e.payload(s, { ticker: simbolo, exchange: "", timeframe: tfTradingView(tf) }), null, 2)}
              </pre>
            )}
            <div className="mt-0.5 text-[10px] text-zinc-500">{e.webhook ? `webhook: ?strategy=${e.webhook}` : "só app / webhook próprio"}</div>
          </div>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function PainelLista({ lista, precos, atual, onAbrir, onGravar }: { lista: string[]; precos: Record<string, { bid: number }>; atual: string; onAbrir: (s: string) => void; onGravar: (l: string[]) => void }) {
  const tem = lista.includes(atual)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Titulo>Lista</Titulo>
        <button type="button" onClick={() => onGravar(tem ? lista.filter((s) => s !== atual) : [...lista, atual])}
          className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:text-white">
          <Star className={`h-3 w-3 ${tem ? "fill-[#D2A63C] text-[#D2A63C]" : ""}`} />{tem ? "Tirar" : "Juntar"} {atual}
        </button>
      </div>
      <ul className="divide-y divide-white/5">
        {lista.map((s) => (
          <li key={s}>
            <button type="button" onClick={() => onAbrir(s)} className={`flex w-full items-center justify-between px-1 py-2 text-xs ${s === atual ? "text-[#E9C46A]" : "text-zinc-200"}`}>
              <span className="font-semibold" translate="no">{s}</span>
              <span className="tabular-nums text-zinc-400" translate="no">{precos[s]?.bid ?? "—"}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-400"><ListChecks className="h-3.5 w-3.5 text-[#D2A63C]" />{children}</h2>
}
