"use client"

/**
 * MTM CHARTS · FERRAMENTAS DA BARRA LATERAL (17/12, pedido do Ricardo): o que vivia noutras páginas
 * passa a estar ao lado do gráfico, sem o atrapalhar.
 *   · Terminal MTM — a análise do /mtm-terminal (preço ao vivo, regime, RSI, ATR, níveis e a leitura
 *     com IA) SEM o gráfico embutido: o gráfico é o do MTM Charts, com o Momentum by MTM em H4.
 *   · Calculadora de risco — lotes a partir do risco, com a ficha do símbolo do gráfico (tamanho do
 *     contrato e moeda do lucro), como o ticket de ordem.
 *   · Plano de trading — o mesmo plano do scanner-access, guardado na conta (/api/trading-plans).
 *   · Portfólios DCA — as duas contas de portefólio (/portfolios) em resumo.
 * Conteúdo educativo, não constitui consultoria financeira.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity, AlertTriangle, BrainCircuit, Calculator, ClipboardList, Download, ExternalLink, Gauge, Loader2, PiggyBank,
  RefreshCw, Save, Target, TrendingDown, TrendingUp, Minus, Waves,
} from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import { podeAcederPremiumUi, type PerfilUi } from "@/lib/perfil-ui"
import { TERMINAL_ASSETS, findTerminalAsset, type TerminalAsset } from "@/lib/mtm-terminal-assets"
import { BROKER_FRESH_MS, formatAge, liveBlockState } from "@/lib/mtm-terminal-live"
import { basisAdjust, computeTechnicals, computeTerminalLevels } from "@/lib/mtm-terminal-technicals"
import { fmtPrice, useAnaliseTerminal, useCandles, useLiveQuote, useNow } from "@/components/mtm-terminal/use-terminal"
import { lucroUsd, moedaDeCotacao, pips as pipsEntre, type MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import { usePrecos } from "@/components/funded/use-precos"
import type { SimboloFicha } from "@/components/funded/api"

const campo = "h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-2 text-xs text-[var(--mc-texto)] outline-none focus:border-[#D2A63C]"
const rotulo = "mb-0.5 block text-[11px] text-[var(--mc-fraco)]"
const caixa = "rounded-md border border-[var(--mc-borda)] bg-[var(--mc-subtil)] p-2.5"
const botaoOuro = "inline-flex h-8 items-center justify-center gap-1.5 rounded bg-[#D2A63C] px-3 text-xs font-semibold text-black hover:bg-[#E9C46A] disabled:opacity-50"
const botaoLinha = "inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[var(--mc-borda)] px-3 text-xs text-[var(--mc-texto)] hover:bg-[var(--mc-hover)] disabled:opacity-50"

function Cabecalho({ Icone, children }: { Icone: typeof Activity; children: React.ReactNode }) {
  return <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--mc-fraco)]"><Icone className="h-3.5 w-3.5 text-[#D2A63C]" />{children}</h2>
}

function Aviso() {
  return <p className="pt-1 text-center text-[10px] text-[var(--mc-fraco)]">Conteúdo educativo, não constitui consultoria financeira nem promessa de resultados.</p>
}

// ─── Terminal MTM ────────────────────────────────────────────────────────────

/** Os nomes da corretora (os do MTM Charts) que no catálogo do terminal têm outro nome. */
const ALIASES_TERMINAL: Record<string, string> = { US500: "SPX500", SPX: "SPX500", USTEC: "NAS100", NDX: "NAS100", DJ30: "US30", WTI: "USOIL", XTIUSD: "USOIL", UKOIL: "USOIL" }

export function ativoDoTerminal(simbolo: string): TerminalAsset | undefined {
  const s = simbolo.toUpperCase().replace(/\.P$/, "")
  return findTerminalAsset(s) ?? findTerminalAsset(ALIASES_TERMINAL[s] ?? "") ?? findTerminalAsset(s.replace(/USDT$/, "USD"))
}

const DIR = {
  BULLISH: { cls: "border-green-500/40 bg-green-500/15 text-green-500", Icone: TrendingUp },
  BEARISH: { cls: "border-red-500/40 bg-red-500/15 text-red-500", Icone: TrendingDown },
  NEUTRO: { cls: "border-[var(--mc-borda)] bg-[var(--mc-subtil)] text-[var(--mc-medio)]", Icone: Minus },
} as const

/**
 * O Terminal MTM no painel. `onMomentumH4` pede ao gráfico o Momentum by MTM em H4 (a leitura do
 * terminal é feita sobre essa perspetiva, como no /mtm-terminal); corre ao abrir o separador.
 */
export function PainelTerminal({ simbolo, onAbrir, onMomentumH4 }: { simbolo: string; onAbrir: (s: string) => void; onMomentumH4: () => void }) {
  const { user } = useAuth()
  const acesso = podeAcederPremiumUi(user as PerfilUi | null)
  useEffect(() => { if (acesso) onMomentumH4() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acesso])
  const ativo = ativoDoTerminal(simbolo)
  if (!acesso) {
    return (
      <div className="space-y-2">
        <Cabecalho Icone={BrainCircuit}>Terminal MTM</Cabecalho>
        <p className="text-xs text-[var(--mc-medio)]">A análise do Terminal MTM (regime, momentum, níveis e leitura diária) é para membros Premium e VIP.</p>
        <Link href="/upgrade" className={botaoOuro}>Ver planos</Link>
      </div>
    )
  }
  if (!ativo) {
    return (
      <div className="space-y-2">
        <Cabecalho Icone={BrainCircuit}>Terminal MTM</Cabecalho>
        <p className="text-xs text-[var(--mc-medio)]">O terminal ainda não analisa {simbolo}. Escolhe um dos ativos analisados:</p>
        <div className="flex flex-wrap gap-1">
          {TERMINAL_ASSETS.filter((a) => !a.symbol.endsWith("USDT")).map((a) => (
            <button key={a.symbol} type="button" onClick={() => onAbrir(a.symbol === "SPX500" ? "US500" : a.symbol)} className="rounded border border-[var(--mc-borda)] px-2 py-1 text-[11px] hover:border-[#D2A63C]">{a.symbol}</button>
          ))}
        </div>
      </div>
    )
  }
  return <TerminalAtivo key={ativo.symbol} ativo={ativo} onMomentumH4={onMomentumH4} />
}

function TerminalAtivo({ ativo, onMomentumH4 }: { ativo: TerminalAsset; onMomentumH4: () => void }) {
  const now = useNow()
  const { quote, error: erroPreco } = useLiveQuote(ativo.symbol)
  const { candles, ref, loaded } = useCandles(ativo.symbol)
  const { analysis, analysisLoading, generating, genSeconds, error, notice, generate } = useAnaliseTerminal(ativo)
  const mesmoNivel = (ref ?? ativo.ref).sameLevel
  const vivo = useMemo(() => {
    const p = quote?.price ?? null
    if (p == null || !candles.length) return { niveis: null, t: null }
    const { candles: adj } = basisAdjust(candles, p, mesmoNivel)
    return { niveis: computeTerminalLevels(adj, p), t: computeTechnicals(adj, p) }
  }, [quote?.price, candles, mesmoNivel])
  const d = analysis?.dashboard
  const niveis = vivo.niveis ?? d?.levels ?? null
  const estado = liveBlockState({
    hasTechnicals: vivo.t != null, candlesLoaded: loaded, candleCount: candles.length, hasPrice: quote?.price != null,
    fallbackLevelCount: (d?.levels?.supports?.length ?? 0) + (d?.levels?.resistances?.length ?? 0),
  })
  const idade = quote?.priceAt ? now - new Date(quote.priceAt).getTime() : null
  const parado = idade != null && idade > Math.max(BROKER_FRESH_MS, 60_000)
  const dir = DIR[d?.verdict?.direction ?? "NEUTRO"] ?? DIR.NEUTRO
  const t = vivo.t
  const gerada = analysis?.generatedAt ? new Date(analysis.generatedAt) : null

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Cabecalho Icone={BrainCircuit}>Terminal MTM · {ativo.name}</Cabecalho>
        <button type="button" onClick={onMomentumH4} className="rounded border border-[var(--mc-borda)] px-1.5 py-0.5 text-[10px] text-[var(--mc-medio)] hover:border-[#D2A63C]" title="Pôr o Momentum by MTM em H4 no gráfico">Momentum H4</button>
      </div>

      <div className={`${caixa} flex items-center justify-between gap-2`}>
        <div>
          <p className="font-mono text-base font-semibold text-[var(--mc-forte)]">{fmtPrice(quote?.price)}</p>
          {quote?.changePercent != null && (
            <p className={`text-[11px] ${quote.changePercent >= 0 ? "text-green-500" : "text-red-500"}`}>
              {quote.changePercent >= 0 ? "+" : ""}{quote.changePercent.toFixed(2)}% ({quote.changeBasis === "24h" ? "24h" : "vs fecho anterior"})
            </p>
          )}
        </div>
        <p className={`text-right text-[10px] ${parado || erroPreco ? "text-amber-500" : "text-[var(--mc-fraco)]"}`}>
          {quote?.source ?? (erroPreco ? "sem preço" : "a ligar…")}<br />
          {idade != null ? `último tick ${formatAge(idade)}` : ""}{parado ? " · mercado fechado" : ""}
        </p>
      </div>

      {estado === "live" && t ? (
        <div className="grid grid-cols-2 gap-1.5">
          <Metrica Icone={Waves} titulo="Regime">
            <span className={t.regime === "tendência de alta" ? "text-green-500" : t.regime === "tendência de baixa" ? "text-red-500" : ""}>{t.regime ?? "—"}</span>
            <span className="block text-[10px] text-[var(--mc-fraco)]">EMA20 {fmtPrice(t.ema20)} · EMA50 {fmtPrice(t.ema50)}</span>
          </Metrica>
          <Metrica Icone={Gauge} titulo="RSI 14">
            {t.rsi14 != null ? <>{t.rsi14} · {t.momentum}<Barra v={t.rsi14} /></> : "—"}
          </Metrica>
          <Metrica Icone={Activity} titulo="ATR 14">
            {t.atr14 != null ? fmtPrice(t.atr14) : "—"}
            <span className="block text-[10px] text-[var(--mc-fraco)]">{t.atrPct != null ? `${t.atrPct}% do preço/dia` : ""}</span>
          </Metrica>
          <Metrica Icone={Target} titulo="Intervalo 20 sessões">
            {t.range20Pct != null ? <>{t.range20Pct}%<Barra v={t.range20Pct} /></> : "—"}
          </Metrica>
        </div>
      ) : (
        <p className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-600 dark:text-amber-300">
          {estado === "loading" ? "A carregar velas diárias…" : estado === "waiting-price" ? "À espera do preço ao vivo." : estado === "levels-only" ? "Sem velas diárias agora: níveis da análise diária." : "Sem velas diárias para este ativo agora; tentamos de novo a cada minuto."}
        </p>
      )}

      {niveis && (
        <div className="grid grid-cols-2 gap-1.5">
          <div className={caixa}>
            <p className="mb-1 text-[10px] uppercase text-[var(--mc-fraco)]">Resistências</p>
            {(niveis.resistances ?? []).map((n, i) => <p key={i} className="font-mono text-[11px] text-red-500">{fmtPrice(n)}</p>)}
          </div>
          <div className={caixa}>
            <p className="mb-1 text-[10px] uppercase text-[var(--mc-fraco)]">Suportes</p>
            {(niveis.supports ?? []).map((n, i) => <p key={i} className="font-mono text-[11px] text-green-500">{fmtPrice(n)}</p>)}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <p className="text-[11px] font-semibold uppercase text-[var(--mc-fraco)]">Leitura diária</p>
        <button type="button" onClick={() => generate(ativo)} disabled={generating || analysisLoading} className={botaoLinha}>
          {generating ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
          {generating ? `${genSeconds} s` : "Atualizar"}
        </button>
      </div>
      {notice && <p className="text-[11px] text-amber-500">{notice}</p>}
      {error && <p className="text-[11px] text-red-500">{error}</p>}
      {(analysisLoading || generating) && !d && <p className="flex items-center gap-1.5 text-[11px] text-[var(--mc-fraco)]"><Loader2 className="h-3 w-3 animate-spin" />{generating ? "A gerar a leitura…" : "A carregar a análise de hoje…"}</p>}
      {d && (
        <div className="space-y-2">
          <div className={caixa}>
            <div className="flex items-center gap-2">
              <span className={`flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-bold ${dir.cls}`}><dir.Icone className="h-3.5 w-3.5" />{d.verdict?.direction ?? "NEUTRO"}</span>
              <span className="text-[11px] text-[var(--mc-medio)]">Convicção {d.verdict?.conviction ?? "—"}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[var(--mc-texto)]">{d.verdict?.rationale}</p>
            {gerada && <p className="mt-1 text-[10px] text-[var(--mc-fraco)]">{gerada.toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
          </div>
          {!!d.scenarios?.length && (
            <div className="grid grid-cols-3 gap-1">
              {d.scenarios.map((s) => (
                <div key={s.kind} className={caixa} title={s.triggers}>
                  <p className="text-[10px] uppercase" style={{ color: s.kind === "bull" ? "#22c55e" : s.kind === "bear" ? "#ef4444" : "#D2A63C" }}>{s.kind === "bull" ? "Alta" : s.kind === "bear" ? "Baixa" : "Base"}</p>
                  <p className="font-mono text-xs font-semibold">{s.movePct >= 0 ? "+" : ""}{s.movePct}%</p>
                </div>
              ))}
            </div>
          )}
          {d.recommendation && (
            <div className={caixa}>
              <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--mc-ouro)]">Leitura para traders</p>
              <p className="text-[11px]"><b>Direção:</b> {d.recommendation.bias}</p>
              <p className="text-[11px]"><b>Timing:</b> {d.recommendation.timing}</p>
              <p className="text-[11px]"><b>Risco:</b> {d.recommendation.risk}</p>
            </div>
          )}
          {!!d.risks?.length && <Lista titulo="Riscos e alertas" itens={d.risks} />}
          {!!d.macro?.length && <Lista titulo="Macro a vigiar" itens={d.macro} />}
          {(d.news ?? []).some((n) => /^https?:\/\//.test(n.source ?? "")) && (
            <div className={caixa}>
              <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--mc-fraco)]">Notícias</p>
              {(d.news ?? []).filter((n) => /^https?:\/\//.test(n.source ?? "")).map((n, i) => (
                <a key={i} href={n.source} target="_blank" rel="noopener noreferrer" className="block text-[11px] underline decoration-[var(--mc-borda)] hover:text-[#D2A63C]">{n.impact === "alto" ? "🔴" : n.impact === "medio" ? "🟡" : "🟢"} {n.headline}</a>
              ))}
            </div>
          )}
        </div>
      )}
      <Aviso />
    </div>
  )
}

function Metrica({ Icone, titulo, children }: { Icone: typeof Activity; titulo: string; children: React.ReactNode }) {
  return (
    <div className={caixa}>
      <p className="mb-0.5 flex items-center gap-1 text-[10px] uppercase text-[var(--mc-fraco)]"><Icone className="h-3 w-3" />{titulo}</p>
      <div className="text-xs font-semibold capitalize text-[var(--mc-forte)]">{children}</div>
    </div>
  )
}
function Barra({ v }: { v: number }) {
  return <span className="relative mt-1 block h-1.5 w-full rounded-full bg-gradient-to-r from-red-500/60 via-yellow-500/60 to-green-500/60"><span className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded bg-[var(--mc-forte)]" style={{ left: `calc(${Math.max(0, Math.min(100, v))}% - 2px)` }} /></span>
}
function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <div className={caixa}>
      <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--mc-fraco)]">{titulo}</p>
      <ul className="space-y-1">{itens.map((x, i) => <li key={i} className="text-[11px] leading-snug">• {x}</li>)}</ul>
    </div>
  )
}

// ─── Plano de trading (guardado na conta) ───────────────────────────────────

export interface PlanoTrading {
  plan_name: string; trader_name: string; trading_style: string; favorite_pairs: string[]
  trading_sessions: { london: boolean; new_york: boolean; tokyo: boolean; asian: boolean }
  max_risk_per_trade: number; max_daily_loss: number; max_concurrent_positions: number
  daily_profit_target: number; weekly_profit_target: number; monthly_profit_target: number
  min_risk_reward_ratio: number; max_risk_reward_ratio: number
  entry_rules: string; exit_rules: string; stop_loss_rules: string; take_profit_rules: string; additional_rules: string
}
const PLANO_VAZIO: PlanoTrading = {
  plan_name: "O meu plano de trading", trader_name: "", trading_style: "swing", favorite_pairs: [],
  trading_sessions: { london: false, new_york: false, tokyo: false, asian: false },
  max_risk_per_trade: 1, max_daily_loss: 500, max_concurrent_positions: 3,
  daily_profit_target: 0, weekly_profit_target: 0, monthly_profit_target: 0,
  min_risk_reward_ratio: 1.5, max_risk_reward_ratio: 3,
  entry_rules: "", exit_rules: "", stop_loss_rules: "", take_profit_rules: "", additional_rules: "",
}

/** Lê o plano ativo da conta (o mesmo do scanner-access). null = sem plano ou sem sessão. */
export function usePlanoTrading() {
  const [plano, setPlano] = useState<PlanoTrading | null>(null)
  const [carregado, setCarregado] = useState(false)
  const carregar = useCallback(() => {
    fetch("/api/trading-plans", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPlano(d?.success && d.plan ? { ...PLANO_VAZIO, ...d.plan, favorite_pairs: Array.isArray(d.plan.favorite_pairs) ? d.plan.favorite_pairs : [], trading_sessions: { ...PLANO_VAZIO.trading_sessions, ...(d.plan.trading_sessions ?? {}) } } : null))
      .catch(() => setPlano(null))
      .finally(() => setCarregado(true))
  }, [])
  useEffect(() => { carregar() }, [carregar])
  return { plano, carregado, recarregar: carregar }
}

const SESSOES: Array<[keyof PlanoTrading["trading_sessions"], string]> = [["london", "Londres"], ["new_york", "Nova Iorque"], ["tokyo", "Tóquio"], ["asian", "Ásia"]]
const ESTILOS: Array<[string, string]> = [["scalping", "Scalping"], ["day_trading", "Day trading"], ["swing", "Swing"], ["position", "Position"], ["algorithmic", "Algorítmico"]]

export function PainelPlano({ simbolo }: { simbolo: string }) {
  const { plano: guardado, carregado } = usePlanoTrading()
  const [p, setP] = useState<PlanoTrading>(PLANO_VAZIO)
  const [pares, setPares] = useState("")
  const [estado, setEstado] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null)
  const [aGravar, setAGravar] = useState(false)
  const [aExportar, setAExportar] = useState(false)
  useEffect(() => { if (guardado) { setP(guardado); setPares(guardado.favorite_pairs.join(", ")) } }, [guardado])
  const mudar = <K extends keyof PlanoTrading>(k: K, v: PlanoTrading[K]) => setP((x) => ({ ...x, [k]: v }))
  const num = (k: keyof PlanoTrading) => (e: React.ChangeEvent<HTMLInputElement>) => mudar(k, (e.target.value === "" ? 0 : Number(e.target.value)) as never)

  const gravar = async () => {
    setAGravar(true); setEstado(null)
    try {
      const corpo = { ...p, favorite_pairs: pares.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) }
      const r = await fetch("/api/trading-plans", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", cache: "no-store", body: JSON.stringify(corpo) })
      const d = await r.json().catch(() => ({}))
      setEstado(d?.success ? { tipo: "ok", texto: "Plano guardado na tua conta." } : { tipo: "erro", texto: d?.error || "Não foi possível guardar o plano." })
    } catch { setEstado({ tipo: "erro", texto: "Não foi possível guardar o plano." }) }
    finally { setAGravar(false) }
  }
  const exportar = async () => {
    setAExportar(true); setEstado(null)
    try {
      const r = await fetch("/api/trading-plans/export", { credentials: "include", cache: "no-store" })
      if (!r.ok || !(r.headers.get("content-type") ?? "").includes("application/pdf")) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d?.error || "Grava o plano antes de exportar.")
      }
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement("a"); a.href = url; a.download = "plano-trading.pdf"; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    } catch (e) { setEstado({ tipo: "erro", texto: e instanceof Error ? e.message : "Erro ao exportar." }) }
    finally { setAExportar(false) }
  }

  const parDoGrafico = simbolo.toUpperCase()
  const listaPares = pares.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean)

  if (!carregado) return <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />
  return (
    <div className="space-y-2.5">
      <Cabecalho Icone={ClipboardList}>Plano de trading</Cabecalho>
      <p className="text-[11px] text-[var(--mc-fraco)]">Guardado na tua conta: é o mesmo plano do scanner, e a calculadora de risco usa o teu risco máximo.</p>
      <label className="block"><span className={rotulo}>Nome do plano</span><input className={campo} value={p.plan_name} onChange={(e) => mudar("plan_name", e.target.value)} /></label>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="block"><span className={rotulo}>Trader</span><input className={campo} value={p.trader_name} onChange={(e) => mudar("trader_name", e.target.value)} /></label>
        <label className="block"><span className={rotulo}>Estilo</span>
          <select className={campo} value={p.trading_style} onChange={(e) => mudar("trading_style", e.target.value)}>{ESTILOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        </label>
      </div>
      <label className="block"><span className={rotulo}>Ativos favoritos (separados por vírgula)</span><input className={campo} value={pares} onChange={(e) => setPares(e.target.value)} placeholder="XAUUSD, EURUSD" /></label>
      {!listaPares.includes(parDoGrafico) && (
        <button type="button" onClick={() => setPares((x) => (x.trim() ? `${x.trim()}, ${parDoGrafico}` : parDoGrafico))} className="text-[11px] text-[var(--mc-ouro)] hover:underline">+ juntar {parDoGrafico}</button>
      )}
      <div>
        <span className={rotulo}>Sessões</span>
        <div className="flex flex-wrap gap-1">
          {SESSOES.map(([k, r]) => (
            <button key={k} type="button" aria-pressed={p.trading_sessions[k]} onClick={() => mudar("trading_sessions", { ...p.trading_sessions, [k]: !p.trading_sessions[k] })}
              className={`rounded border px-2 py-1 text-[11px] ${p.trading_sessions[k] ? "border-[#D2A63C] bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "border-[var(--mc-borda)] text-[var(--mc-medio)]"}`}>{r}</button>
          ))}
        </div>
      </div>
      <p className="pt-1 text-[11px] font-semibold uppercase text-[var(--mc-fraco)]">Gestão de risco</p>
      <div className="grid grid-cols-3 gap-1.5">
        <label className="block"><span className={rotulo}>Risco/trade %</span><input type="number" step="0.1" min="0" className={campo} value={p.max_risk_per_trade} onChange={num("max_risk_per_trade")} /></label>
        <label className="block"><span className={rotulo}>Perda máx./dia</span><input type="number" min="0" className={campo} value={p.max_daily_loss} onChange={num("max_daily_loss")} /></label>
        <label className="block"><span className={rotulo}>Posições máx.</span><input type="number" min="1" className={campo} value={p.max_concurrent_positions} onChange={num("max_concurrent_positions")} /></label>
        <label className="block"><span className={rotulo}>R:R mínimo</span><input type="number" step="0.1" min="0" className={campo} value={p.min_risk_reward_ratio} onChange={num("min_risk_reward_ratio")} /></label>
        <label className="block"><span className={rotulo}>R:R máximo</span><input type="number" step="0.1" min="0" className={campo} value={p.max_risk_reward_ratio} onChange={num("max_risk_reward_ratio")} /></label>
      </div>
      <p className="pt-1 text-[11px] font-semibold uppercase text-[var(--mc-fraco)]">Objetivos</p>
      <div className="grid grid-cols-3 gap-1.5">
        <label className="block"><span className={rotulo}>Dia</span><input type="number" min="0" className={campo} value={p.daily_profit_target} onChange={num("daily_profit_target")} /></label>
        <label className="block"><span className={rotulo}>Semana</span><input type="number" min="0" className={campo} value={p.weekly_profit_target} onChange={num("weekly_profit_target")} /></label>
        <label className="block"><span className={rotulo}>Mês</span><input type="number" min="0" className={campo} value={p.monthly_profit_target} onChange={num("monthly_profit_target")} /></label>
      </div>
      <p className="pt-1 text-[11px] font-semibold uppercase text-[var(--mc-fraco)]">Regras</p>
      {([["entry_rules", "Entrada"], ["exit_rules", "Saída"], ["stop_loss_rules", "Stop loss"], ["take_profit_rules", "Take profit"], ["additional_rules", "Outras regras"]] as const).map(([k, r]) => (
        <label key={k} className="block"><span className={rotulo}>{r}</span>
          <textarea rows={2} className={`${campo} h-auto py-1.5`} value={p[k]} onChange={(e) => mudar(k, e.target.value)} />
        </label>
      ))}
      <div className="flex gap-1.5 pt-1">
        <button type="button" onClick={gravar} disabled={aGravar} className={`${botaoOuro} flex-1`}>{aGravar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Guardar</button>
        <button type="button" onClick={exportar} disabled={aExportar || !guardado} className={botaoLinha} title={guardado ? "Exportar em PDF" : "Grava o plano primeiro"}>{aExportar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}PDF</button>
      </div>
      {estado && <p className={`text-[11px] ${estado.tipo === "ok" ? "text-green-500" : "text-red-500"}`}>{estado.texto}</p>}
    </div>
  )
}

// ─── Calculadora de risco ───────────────────────────────────────────────────

const CHAVE_CALC = "mtmcharts_calculadora"

/** Os pares de que a conversão para USD precisa (ex.: lucro em JPY → USDJPY). */
function paresDeConversao(moeda: string): string[] {
  if (moeda === "USD") return []
  if (moeda === "GBX") return ["GBPUSD"]
  return [`${moeda}USD`, `USD${moeda}`]
}

export function PainelCalculadora({ simbolo, ficha, preco, obterFicha }: {
  simbolo: string; ficha: SimboloFicha | null; preco: number | null; obterFicha: (s: string) => Promise<SimboloFicha | null>
}) {
  const [f, setF] = useState<SimboloFicha | null>(ficha?.symbol === simbolo ? ficha : null)
  useEffect(() => {
    let vivo = true
    if (ficha?.symbol === simbolo) { setF(ficha); return }
    setF(null)
    obterFicha(simbolo).then((x) => { if (vivo) setF(x) }).catch(() => {})
    return () => { vivo = false }
  }, [simbolo, ficha, obterFicha])
  const { plano } = usePlanoTrading()
  const [saldo, setSaldo] = useState("10000")
  const [risco, setRisco] = useState("1")
  const [direcao, setDirecao] = useState<"buy" | "sell">("buy")
  const [entrada, setEntrada] = useState("")
  const [sl, setSl] = useState("")
  const [tp, setTp] = useState("")
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(CHAVE_CALC) || "null"); if (v?.saldo) setSaldo(String(v.saldo)) } catch { /* omissão */ } }, [])
  useEffect(() => { if (plano?.max_risk_per_trade) setRisco(String(plano.max_risk_per_trade)) }, [plano?.max_risk_per_trade])
  // Novo símbolo: entrada = preço do gráfico, SL/TP limpos.
  useEffect(() => { setEntrada(preco != null ? String(preco) : ""); setSl(""); setTp("") // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simbolo])
  useEffect(() => { if (!entrada && preco != null) setEntrada(String(preco)) }, [preco, entrada])

  const moeda = f ? moedaDeCotacao(f.symbol, f.classe, f.moeda_lucro) : "USD"
  const conv = useMemo(() => paresDeConversao(moeda), [moeda])
  const { precos } = usePrecos(conv)
  const mapa: MapaPrecos = useMemo(() => {
    const m: MapaPrecos = {}
    for (const [s, x] of Object.entries(precos)) m[s] = { symbol: s, bid: x.bid, ask: x.ask }
    return m
  }, [precos])

  const r = useMemo(() => {
    const e = Number(entrada), s = Number(sl), t = Number(tp), sal = Number(saldo), rp = Number(risco)
    if (!f || !(e > 0) || !(s > 0) || !(sal > 0) || !(rp > 0)) return null
    if (direcao === "buy" ? s >= e : s <= e) return { erro: direcao === "buy" ? "Numa compra o SL fica abaixo da entrada." : "Numa venda o SL fica acima da entrada." }
    const perda1Lote = lucroUsd(f, direcao, 1, e, s, mapa)
    if (perda1Lote == null) return { erro: `Falta o preço de conversão ${moeda}→USD; tenta daqui a uns segundos.` }
    const riscoUsd = (sal * rp) / 100
    const bruto = riscoUsd / Math.abs(perda1Lote)
    const passo = f.volume_step || 0.01
    const lotes = Math.max(0, Math.floor(bruto / passo + 1e-9) * passo)
    const lotesFinal = Math.min(lotes, f.volume_max || lotes)
    const perdaReal = Math.abs(perda1Lote) * lotesFinal
    const ganho = t > 0 ? lucroUsd(f, direcao, lotesFinal, e, t, mapa) : null
    return {
      erro: null, riscoUsd, lotes: lotesFinal, abaixoMin: lotesFinal < (f.volume_min || 0.01), perdaReal,
      pipsSl: pipsEntre(f, e, s), pipsTp: t > 0 ? pipsEntre(f, e, t) : null, ganho,
      rr: t > 0 ? Math.abs(t - e) / Math.abs(e - s) : null, valorPip: Math.abs(perda1Lote) / Math.max(pipsEntre(f, e, s), 1e-9),
    }
  }, [f, entrada, sl, tp, saldo, risco, direcao, mapa, moeda])

  const casas = f ? Math.min(f.digits, 6) : 2
  const gravarSaldo = (v: string) => { setSaldo(v); try { localStorage.setItem(CHAVE_CALC, JSON.stringify({ saldo: Number(v) })) } catch { /* ok */ } }
  const passoPreco = f ? Math.pow(10, -f.digits) : 0.01
  const usd = (v: number) => `$${v.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  return (
    <div className="space-y-2.5">
      <Cabecalho Icone={Calculator}>Calculadora de risco · {simbolo}</Cabecalho>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="block"><span className={rotulo}>Saldo da conta ($)</span><input type="number" min="0" className={campo} value={saldo} onChange={(e) => gravarSaldo(e.target.value)} /></label>
        <label className="block"><span className={rotulo}>Risco % {plano ? "(do teu plano)" : ""}</span><input type="number" step="0.1" min="0" className={campo} value={risco} onChange={(e) => setRisco(e.target.value)} /></label>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {(["buy", "sell"] as const).map((d) => (
          <button key={d} type="button" onClick={() => setDirecao(d)} aria-pressed={direcao === d}
            className={`h-8 rounded text-xs font-semibold ${direcao === d ? (d === "buy" ? "bg-[#2962FF] text-white" : "bg-[#F23645] text-white") : "border border-[var(--mc-borda)] text-[var(--mc-medio)]"}`}>{d === "buy" ? "Compra" : "Venda"}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <label className="block"><span className={rotulo}>Entrada</span><input type="number" step={passoPreco} className={campo} value={entrada} onChange={(e) => setEntrada(e.target.value)} /></label>
        <label className="block"><span className={rotulo}>Stop loss</span><input type="number" step={passoPreco} className={campo} value={sl} onChange={(e) => setSl(e.target.value)} /></label>
        <label className="block"><span className={rotulo}>Take profit</span><input type="number" step={passoPreco} className={campo} value={tp} onChange={(e) => setTp(e.target.value)} /></label>
      </div>
      {preco != null && <button type="button" onClick={() => setEntrada(String(preco))} className="text-[11px] text-[var(--mc-ouro)] hover:underline">Entrada = preço atual ({preco.toFixed(casas)})</button>}
      {!f && <p className="flex items-center gap-1.5 text-[11px] text-[var(--mc-fraco)]"><Loader2 className="h-3 w-3 animate-spin" />A ler a ficha de {simbolo}…</p>}
      {r?.erro && <p className="flex items-start gap-1 text-[11px] text-amber-500"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{r.erro}</p>}
      {r && !r.erro && r.lotes != null && (
        <div className={`${caixa} space-y-1`}>
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] text-[var(--mc-fraco)]">Tamanho da posição</span>
            <span className="font-mono text-lg font-bold text-[var(--mc-ouro)]">{r.lotes.toFixed(2)} lotes</span>
          </div>
          {r.abaixoMin && <p className="text-[11px] text-amber-500">Abaixo do mínimo da corretora ({f?.volume_min}): com este SL o risco pedido não chega para um lote mínimo.</p>}
          <Linha r="Risco pedido" v={usd(r.riscoUsd!)} />
          <Linha r="Perda no SL" v={`${usd(r.perdaReal!)} · ${r.pipsSl} pips`} cor="text-red-500" />
          {r.ganho != null && <Linha r="Ganho no TP" v={`${usd(r.ganho)} · ${r.pipsTp} pips`} cor="text-green-500" />}
          {r.rr != null && <Linha r="Risco:retorno" v={`1:${r.rr.toFixed(2)}`} cor={plano && r.rr < plano.min_risk_reward_ratio ? "text-amber-500" : undefined} />}
          {plano && r.rr != null && r.rr < plano.min_risk_reward_ratio && <p className="text-[11px] text-amber-500">Abaixo do R:R mínimo do teu plano (1:{plano.min_risk_reward_ratio}).</p>}
          <Linha r="Valor do pip (1 lote)" v={usd(r.valorPip!)} />
          {f && <p className="pt-0.5 text-[10px] text-[var(--mc-fraco)]">Contrato {f.contract_size.toLocaleString("pt-PT")} · lucro em {moeda} · passo {f.volume_step}</p>}
        </div>
      )}
      <Aviso />
    </div>
  )
}
function Linha({ r, v, cor }: { r: string; v: string; cor?: string }) {
  return <div className="flex justify-between text-[11px]"><span className="text-[var(--mc-fraco)]">{r}</span><span className={`font-mono ${cor ?? "text-[var(--mc-texto)]"}`}>{v}</span></div>
}

// ─── Portfólios DCA ─────────────────────────────────────────────────────────

interface ContaDca {
  chave: string; nome: string; contribuido: number; valor: number; resultadoPct: number; desde: string; dca: string; nota: string
  posicoes?: Array<{ symbol: string; unidades: number; investido: number; preco: number | null; valor: number | null; peso: number | null }>
  caixa?: number; valorEm?: string | null
}

/** Símbolo do MTM Charts para um ativo da carteira (cripto: BTCUSDT → BTCUSD). */
const simboloGrafico = (s: string) => s.toUpperCase().replace(/USDT$/, "USD")

export function PainelDca({ onAbrir }: { onAbrir: (s: string) => void }) {
  const [contas, setContas] = useState<ContaDca[] | null>(null)
  const [medo, setMedo] = useState<{ v: number; c: string } | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/portfolio/curva").then((r) => r.json()).then((j) => setContas(j?.contas ?? [])).catch(() => setContas([]))
    fetch("/api/portfolio/fear-greed").then((r) => r.json()).then((j) => { if (j?.success && Number.isFinite(j.value)) setMedo({ v: j.value, c: j.classification ?? "Neutral" }) }).catch(() => {})
  }, [])
  const usd = (v: number | null | undefined) => (v == null ? "—" : `$${v.toLocaleString("pt-PT", { maximumFractionDigits: 0 })}`)
  const PT: Record<string, string> = { "Extreme Fear": "Pânico", Fear: "Medo", Neutral: "Neutro", Greed: "Otimismo", "Extreme Greed": "Euforia" }
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <Cabecalho Icone={PiggyBank}>Portfólios DCA</Cabecalho>
        <Link href="/portfolios" target="_blank" className="flex items-center gap-1 text-[11px] text-[var(--mc-ouro)] hover:underline">Página completa<ExternalLink className="h-3 w-3" /></Link>
      </div>
      <p className="text-[11px] text-[var(--mc-fraco)]">Duas contas reais com reforço semanal às sextas. Toca num ativo para o abrir no gráfico.</p>
      {medo && (
        <div className={caixa}>
          <div className="flex justify-between text-[11px]"><span className="text-[var(--mc-fraco)]">Medo e ganância (cripto)</span><span className="font-semibold">{medo.v} · {PT[medo.c] ?? medo.c}</span></div>
          <Barra v={medo.v} />
        </div>
      )}
      {!contas && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {contas && !contas.length && <p className="text-[11px] text-[var(--mc-fraco)]">Os dados das contas não responderam agora.</p>}
      {contas?.map((c) => (
        <div key={c.chave} className={caixa}>
          <button type="button" onClick={() => setAberta(aberta === c.chave ? null : c.chave)} className="w-full text-left">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[var(--mc-forte)]">{c.nome}</span>
              <span className={`font-mono text-sm font-bold ${c.resultadoPct >= 0 ? "text-green-500" : "text-red-500"}`}>{c.resultadoPct >= 0 ? "+" : ""}{c.resultadoPct.toFixed(2)}%</span>
            </div>
            <div className="mt-0.5 flex justify-between text-[10px] text-[var(--mc-fraco)]"><span>Investido {usd(c.contribuido)}</span><span>Valor {usd(c.valor)}</span></div>
            <p className="text-[10px] text-[var(--mc-fraco)]">Desde {c.desde} · {c.dca}</p>
          </button>
          {aberta === c.chave && !!c.posicoes?.length && (
            <div className="mt-1.5 space-y-0.5 border-t border-[var(--mc-borda)] pt-1.5">
              {[...c.posicoes].sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0)).map((p) => {
                const pct = p.valor != null && p.investido > 0 ? ((p.valor - p.investido) / p.investido) * 100 : null
                return (
                  <button key={p.symbol} type="button" onClick={() => onAbrir(simboloGrafico(p.symbol))} className="flex w-full items-center justify-between rounded px-1 py-0.5 text-[11px] hover:bg-[var(--mc-hover)]">
                    <span className="font-medium">{p.symbol.replace(/USDT$/, "")}<span className="ml-1 text-[10px] text-[var(--mc-fraco)]">{p.peso != null ? `${p.peso.toFixed(1)}%` : ""}</span></span>
                    <span className="font-mono">{usd(p.valor)} <span className={pct == null ? "" : pct >= 0 ? "text-green-500" : "text-red-500"}>{pct == null ? "" : `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`}</span></span>
                  </button>
                )
              })}
              {c.caixa != null && c.caixa > 0 && <p className="px-1 text-[10px] text-[var(--mc-fraco)]">Caixa {usd(c.caixa)}</p>}
            </div>
          )}
          {aberta !== c.chave && <p className="mt-1 text-[10px] text-[var(--mc-ouro)]">Ver ativos</p>}
        </div>
      ))}
      <p className="text-[10px] text-[var(--mc-fraco)]">Resultados passados não garantem resultados futuros.</p>
      <Aviso />
    </div>
  )
}
