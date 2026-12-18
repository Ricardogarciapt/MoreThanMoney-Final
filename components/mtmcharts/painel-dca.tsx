"use client"

/**
 * PORTFÓLIOS DCA NO MTM CHARTS (17/12, Ricardo): tudo o que a /portfolios tem, no painel lateral.
 *
 * · Contas: as duas carteiras reais SEM saldos em dinheiro (pedido dele): resultado em %, curva do
 *   resultado e a carteira em UNIDADES e peso.
 * · Leitura inteligente: a mesma análise de reforço da /portfolios (/api/portfolio/dca-smart),
 *   cripto e ETF, com alertas de zona de entrada.
 * · Plano cripto e plano ETF: os ativos do plano com pesos, preços, TP/SL e projeção declarada.
 * · Sistema: como o DCA da casa funciona e o que ele NÃO garante.
 * Cada ativo abre no gráfico com um toque.
 */

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Bell, ExternalLink, Loader2, PiggyBank, RefreshCw } from "lucide-react"
import { cryptoPortfolio, etfPortfolio } from "@/lib/portfolio-data"

const caixa = "rounded-md border border-[var(--mc-borda)] bg-[var(--mc-subtil)] p-2.5"
const fmtPreco = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("pt-PT", { maximumFractionDigits: v < 1 ? 5 : v < 100 ? 3 : 2 })
const fmtPct = (v: number | null | undefined, casas = 1) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(casas)}%`)
const corPct = (v: number | null | undefined) => (v == null ? "" : v >= 0 ? "text-green-500" : "text-red-500")
/** Símbolo do MTM Charts para um ativo da carteira (cripto: BTCUSDT → BTCUSD). */
const simboloGrafico = (s: string) => s.toUpperCase().replace(/USDT$/, "USD")
const PT_MEDO: Record<string, string> = { "Extreme Fear": "Pânico", Fear: "Medo", Neutral: "Neutro", Greed: "Otimismo", "Extreme Greed": "Euforia" }

interface PontoCurva { data: string; contribuido: number; valor: number }
interface ContaDca {
  chave: string; nome: string; contribuido: number; valor: number; resultadoPct: number; desde: string; dca: string; nota: string
  curva?: PontoCurva[]
  posicoes?: Array<{ symbol: string; unidades: number; investido: number; preco: number | null; valor: number | null; peso: number | null }>
  valorEm?: string | null
}
interface Oportunidade {
  symbol: string; name: string; current_price: number; discount_percent: number
  recommendation: "Forte Compra" | "Compra" | "Aguardar" | "Não Reforçar"
  suggested_percent?: number; rationale: string; confidence: number
  entry_zones: { optimal: number; good: number; fair: number }; take_profits: number[]; stop_loss: number
}
interface Cotacao { preco?: number | string | null; var_24h_pct?: number | string | null; tp1?: number | string | null; tp2?: number | string | null; tp3?: number | string | null; stop_loss?: number | string | null; ia_validado?: boolean }
const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v))

type Sub = "contas" | "leitura" | "cripto" | "etf" | "sistema"

export function PainelDca({ onAbrir }: { onAbrir: (s: string) => void }) {
  const [sub, setSub] = useState<Sub>("contas")
  const [medo, setMedo] = useState<{ v: number; c: string } | null>(null)
  useEffect(() => {
    fetch("/api/portfolio/fear-greed").then((r) => r.json()).then((j) => { if (j?.success && Number.isFinite(j.value)) setMedo({ v: j.value, c: j.classification ?? "Neutral" }) }).catch(() => {})
  }, [])
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--mc-fraco)]"><PiggyBank className="h-3.5 w-3.5 text-[#D2A63C]" />Portfólios DCA</h2>
        <Link href="/portfolios" target="_blank" className="flex items-center gap-1 text-[11px] text-[var(--mc-ouro)] hover:underline">Página completa<ExternalLink className="h-3 w-3" /></Link>
      </div>
      <div className="flex flex-wrap gap-1 text-[11px]" data-sem-deslize>
        {([["contas", "Contas"], ["leitura", "Leitura inteligente"], ["cripto", "Plano cripto"], ["etf", "Plano ETF"], ["sistema", "Sistema"]] as const).map(([v, r]) => (
          <button key={v} type="button" onClick={() => setSub(v)}
            className={`rounded px-2 py-1 ${sub === v ? "bg-[var(--mc-borda)] font-semibold text-[var(--mc-ouro)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{r}</button>
        ))}
      </div>
      {medo && (
        <div className={caixa}>
          <div className="flex justify-between text-[11px]"><span className="text-[var(--mc-fraco)]">Medo e ganância (mercado cripto)</span><span className="font-semibold">{medo.v} · {PT_MEDO[medo.c] ?? medo.c}</span></div>
          <span className="relative mt-1 block h-1.5 w-full rounded-full bg-gradient-to-r from-red-500/60 via-yellow-500/60 to-green-500/60"><span className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded bg-[var(--mc-forte)]" style={{ left: `calc(${Math.max(0, Math.min(100, medo.v))}% - 2px)` }} /></span>
        </div>
      )}
      {sub === "contas" && <Contas onAbrir={onAbrir} />}
      {sub === "leitura" && <Leitura onAbrir={onAbrir} />}
      {sub === "cripto" && <Plano tipo="cripto" onAbrir={onAbrir} />}
      {sub === "etf" && <Plano tipo="etf" onAbrir={onAbrir} />}
      {sub === "sistema" && <Sistema />}
      <p className="text-[10px] text-[var(--mc-fraco)]">Resultados passados não garantem resultados futuros.</p>
      <p className="pt-1 text-center text-[10px] text-[var(--mc-fraco)]">Conteúdo educativo, não constitui consultoria financeira nem promessa de resultados.</p>
    </div>
  )
}

/** A curva do RESULTADO em % (valor contra o contribuído), sem dinheiro à vista. */
function CurvaResultado({ curva }: { curva: PontoCurva[] }) {
  const pts = curva.filter((p) => p.contribuido > 0 && p.valor > 0).map((p) => ({ d: p.data, r: (p.valor / p.contribuido - 1) * 100 }))
  if (pts.length < 2) return null
  const W = 260, H = 56
  const min = Math.min(0, ...pts.map((p) => p.r)), max = Math.max(0, ...pts.map((p) => p.r))
  const y = (r: number) => H - 2 - ((r - min) / (max - min || 1)) * (H - 4)
  const x = (i: number) => (i / (pts.length - 1)) * W
  const linha = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(" ")
  const ultimo = pts[pts.length - 1].r
  return (
    <div className="mt-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-14 w-full" preserveAspectRatio="none" aria-label="Curva do resultado em percentagem">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 3" className="text-[var(--mc-fraco)]" />
        <path d={linha} fill="none" stroke={ultimo >= 0 ? "#22c55e" : "#ef4444"} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex justify-between text-[9px] text-[var(--mc-fraco)]"><span>{pts[0].d}</span><span>máx {fmtPct(max)} · mín {fmtPct(min)}</span><span>{pts[pts.length - 1].d}</span></div>
    </div>
  )
}

function Contas({ onAbrir }: { onAbrir: (s: string) => void }) {
  const [contas, setContas] = useState<ContaDca[] | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/portfolio/curva").then((r) => r.json()).then((j) => setContas(j?.contas ?? [])).catch(() => setContas([]))
  }, [])
  if (!contas) return <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />
  if (!contas.length) return <p className="text-[11px] text-[var(--mc-fraco)]">Os dados das contas não responderam agora.</p>
  return (
    <>
      <p className="text-[11px] text-[var(--mc-fraco)]">Duas contas reais com reforço semanal às sextas. Mostramos resultado e unidades, sem saldos. Toca num ativo para o abrir no gráfico.</p>
      {contas.map((c) => (
        <div key={c.chave} className={caixa}>
          <button type="button" onClick={() => setAberta(aberta === c.chave ? null : c.chave)} className="w-full text-left">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[var(--mc-forte)]">{c.nome}</span>
              <span className={`font-mono text-sm font-bold ${corPct(c.resultadoPct)}`}>{fmtPct(c.resultadoPct, 2)}</span>
            </div>
            <p className="text-[10px] text-[var(--mc-fraco)]">Desde {c.desde}{c.dca ? ` · ${c.dca}` : ""} · {c.posicoes?.length ?? 0} ativos</p>
          </button>
          {!!c.curva?.length && <CurvaResultado curva={c.curva} />}
          {aberta === c.chave && !!c.posicoes?.length && (
            <div className="mt-1.5 border-t border-[var(--mc-borda)] pt-1.5">
              <div className="flex justify-between px-1 text-[9px] uppercase text-[var(--mc-fraco)]"><span>Ativo · peso</span><span>Unidades · resultado</span></div>
              {[...c.posicoes].sort((a, b) => (b.peso ?? 0) - (a.peso ?? 0)).map((p) => {
                const pct = p.valor != null && p.investido > 0 ? ((p.valor - p.investido) / p.investido) * 100 : null
                return (
                  <button key={p.symbol} type="button" onClick={() => onAbrir(simboloGrafico(p.symbol))} className="flex w-full items-center justify-between rounded px-1 py-0.5 text-[11px] hover:bg-[var(--mc-hover)]">
                    <span className="font-medium">{p.symbol.replace(/USDT$/, "")}<span className="ml-1 text-[10px] text-[var(--mc-fraco)]">{p.peso != null ? `${p.peso.toFixed(1)}%` : ""}</span></span>
                    <span className="font-mono">{p.unidades.toLocaleString("pt-PT", { maximumFractionDigits: 4 })} <span className={corPct(pct)}>{fmtPct(pct)}</span></span>
                  </button>
                )
              })}
            </div>
          )}
          <button type="button" onClick={() => setAberta(aberta === c.chave ? null : c.chave)} className="mt-1 text-[10px] text-[var(--mc-ouro)]">{aberta === c.chave ? "Esconder ativos" : "Ver ativos"}</button>
        </div>
      ))}
    </>
  )
}

const COR_REC: Record<Oportunidade["recommendation"], string> = {
  "Forte Compra": "bg-green-500/15 text-green-500", Compra: "bg-sky-500/15 text-sky-500", Aguardar: "bg-yellow-500/15 text-yellow-600", "Não Reforçar": "bg-red-500/15 text-red-500",
}

function Leitura({ onAbrir }: { onAbrir: (s: string) => void }) {
  const [tipo, setTipo] = useState<"crypto" | "etf">("crypto")
  const [estado, setEstado] = useState<{ ops: Oportunidade[]; resumo: string | null; contagem: Record<string, number> } | null>(null)
  const [carregar, setCarregar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const ler = useCallback(async () => {
    setCarregar(true); setErro(null)
    try {
      const r = await fetch(`/api/portfolio/dca-smart?type=${tipo}&t=${Date.now()}`, { cache: "no-store" })
      const j = await r.json()
      if (!r.ok || !j?.success) throw new Error(j?.error || j?.details || `Erro ${r.status}`)
      const s = j.data?.summary ?? {}
      setEstado({ ops: j.data?.opportunities ?? [], resumo: j.data?.ai_summary ?? null, contagem: { forte: s.strong_buy_count ?? 0, compra: s.buy_count ?? 0, aguardar: s.wait_count ?? 0, nao: s.no_reinforce_count ?? 0 } })
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler a análise.")
      setEstado(null)
    } finally { setCarregar(false) }
  }, [tipo])
  useEffect(() => { void ler() }, [ler])
  const alerta = async (o: Oportunidade) => {
    setAviso(null)
    try {
      const r = await fetch("/api/notifications/dca-alerts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbol: o.symbol, alert_type: "dca_opportunity", target_value: o.entry_zones.optimal }) })
      const j = await r.json().catch(() => ({}))
      setAviso(r.ok && j?.alert ? `Alerta criado: ${o.name} na zona ideal ${fmtPreco(o.entry_zones.optimal)}.` : (j?.error || "Não foi possível criar o alerta."))
    } catch { setAviso("Sem ligação: o alerta não foi criado.") }
  }
  return (
    <>
      <div className="flex items-center gap-1 text-[11px]">
        {([["crypto", "Cripto"], ["etf", "ETF"]] as const).map(([v, r]) => (
          <button key={v} type="button" onClick={() => setTipo(v)} className={`rounded border px-2 py-0.5 ${tipo === v ? "border-[var(--mc-ouro)] text-[var(--mc-ouro)]" : "border-[var(--mc-borda)] text-[var(--mc-fraco)]"}`}>{r}</button>
        ))}
        <button type="button" onClick={() => void ler()} disabled={carregar} className="ml-auto flex items-center gap-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)] disabled:opacity-50" title="Ler de novo">
          <RefreshCw className={`h-3 w-3 ${carregar ? "animate-spin" : ""}`} />Atualizar
        </button>
      </div>
      <p className="text-[11px] text-[var(--mc-fraco)]">Onde o reforço semanal rende mais agora: desconto contra as médias de 7 e 30 dias, zonas de entrada, TP e SL por ativo.</p>
      {carregar && !estado && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {erro && <p className="text-[11px] text-red-500">{erro}</p>}
      {aviso && <p className="text-[11px] text-[var(--mc-ouro)]">{aviso}</p>}
      {estado && (
        <>
          <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
            {([["Forte compra", estado.contagem.forte, "text-green-500"], ["Compra", estado.contagem.compra, "text-sky-500"], ["Aguardar", estado.contagem.aguardar, "text-yellow-600"], ["Não reforçar", estado.contagem.nao, "text-red-500"]] as const).map(([r, n, c]) => (
              <div key={r} className={caixa + " !p-1.5"}><div className={`font-mono text-sm font-bold ${c}`}>{n}</div><div className="text-[var(--mc-fraco)]">{r}</div></div>
            ))}
          </div>
          {estado.resumo && (
            <div className={caixa}>
              <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--mc-fraco)]">Leitura do mercado</p>
              <p className="whitespace-pre-line text-[11px] leading-snug">{estado.resumo}</p>
            </div>
          )}
          {estado.ops.map((o) => (
            <div key={o.symbol} className={caixa}>
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => onAbrir(simboloGrafico(o.symbol))} className="text-left hover:underline">
                  <span className="text-xs font-semibold text-[var(--mc-forte)]">{o.name}</span>
                  <span className="ml-1 font-mono text-[10px] text-[var(--mc-fraco)]">{o.symbol.replace(/USDT$/, "")}</span>
                </button>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${COR_REC[o.recommendation] ?? ""}`}>{o.recommendation}</span>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1 text-[10px]">
                <div><div className="text-[var(--mc-fraco)]">Preço</div><div className="font-mono">{fmtPreco(o.current_price)}</div></div>
                <div><div className="text-[var(--mc-fraco)]">Desconto</div><div className={`font-mono ${o.discount_percent >= 5 ? "text-green-500" : ""}`}>{fmtPct(o.discount_percent, 2)}</div></div>
                <div><div className="text-[var(--mc-fraco)]">Confiança</div><div className="font-mono">{o.confidence}%</div></div>
                <div><div className="text-[var(--mc-fraco)]">Zona ideal</div><div className="font-mono">{fmtPreco(o.entry_zones?.optimal)}</div></div>
                <div><div className="text-[var(--mc-fraco)]">TP</div><div className="font-mono text-green-500">{fmtPreco(o.take_profits?.[1] ?? o.take_profits?.[0])}</div></div>
                <div><div className="text-[var(--mc-fraco)]">SL</div><div className="font-mono text-red-500">{fmtPreco(o.stop_loss)}</div></div>
              </div>
              {o.suggested_percent != null && <p className="mt-1 text-[10px] text-[var(--mc-fraco)]">Reforço sugerido: {o.suggested_percent}% do reforço semanal</p>}
              {o.rationale && <p className="mt-1 text-[11px] leading-snug text-[var(--mc-medio)]">{o.rationale}</p>}
              <button type="button" onClick={() => void alerta(o)} className="mt-1.5 flex items-center gap-1 text-[10px] text-[var(--mc-ouro)] hover:underline"><Bell className="h-3 w-3" />Avisar-me na zona ideal</button>
            </div>
          ))}
        </>
      )}
    </>
  )
}

function Plano({ tipo, onAbrir }: { tipo: "cripto" | "etf"; onAbrir: (s: string) => void }) {
  const [cot, setCot] = useState<Record<string, Cotacao> | null>(null)
  useEffect(() => {
    fetch("/api/portfolio/cotacoes").then((r) => r.json()).then((j) => setCot(j?.cotacoes ?? {})).catch(() => setCot({}))
  }, [])
  const linhas = useMemo(() => {
    const base = tipo === "cripto"
      ? cryptoPortfolio.map((a) => ({ symbol: a.symbol, nome: a.criptomoeda, categoria: a.categoria, peso: a.percentual, potencial: a.potencial_crescimento_percent }))
      : etfPortfolio.map((a) => ({ symbol: a.symbol, nome: a.etf, categoria: a.categoria, peso: a.percentual, potencial: a.crescimento_esperado_percent }))
    return base.map((a) => {
      const c = cot?.[a.symbol]
      const preco = num(c?.preco)
      const validado = c?.ia_validado === true && num(c?.tp1) != null
      return { ...a, preco, var24: num(c?.var_24h_pct), tp1: validado ? num(c?.tp1) : null, tp2: validado ? num(c?.tp2) : null, sl: validado ? num(c?.stop_loss) : null, validado }
    }).sort((a, b) => b.peso - a.peso)
  }, [tipo, cot])
  const potencialPond = linhas.reduce((s, a) => s + a.peso * a.potencial, 0) / Math.max(1, linhas.reduce((s, a) => s + a.peso, 0))
  return (
    <>
      <p className="text-[11px] text-[var(--mc-fraco)]">
        {tipo === "cripto" ? "Cabaz cripto" : "Cabaz de ETF"} do plano: {linhas.length} ativos, reforço semanal às sextas dividido pelos pesos.
        Projeção ponderada do plano: {fmtPct(potencialPond, 0)} (projeção, não desempenho nem garantia).
      </p>
      {!cot && <Loader2 className="h-4 w-4 animate-spin text-[var(--mc-fraco)]" />}
      {Object.entries(linhas.reduce<Record<string, typeof linhas>>((g, a) => { (g[a.categoria] ??= []).push(a); return g }, {})).map(([cat, itens]) => (
        <div key={cat} className={caixa}>
          <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--mc-fraco)]">{cat}</p>
          {itens.map((a) => (
            <button key={a.symbol} type="button" onClick={() => onAbrir(simboloGrafico(a.symbol))} className="block w-full rounded px-1 py-1 text-left hover:bg-[var(--mc-hover)]">
              <div className="flex items-baseline justify-between text-[11px]">
                <span><span className="font-semibold">{a.symbol.replace(/USDT$/, "")}</span><span className="ml-1 text-[10px] text-[var(--mc-fraco)]">{a.nome} · {a.peso}%</span></span>
                <span className="font-mono">{fmtPreco(a.preco)} <span className={corPct(a.var24)}>{a.var24 == null ? "" : fmtPct(a.var24)}</span></span>
              </div>
              <div className="flex justify-between text-[10px] text-[var(--mc-fraco)]">
                <span>{a.validado ? <>TP <span className="text-green-500">{fmtPreco(a.tp1)}</span>{a.tp2 != null && <> / {fmtPreco(a.tp2)}</>} · SL <span className="text-red-500">{fmtPreco(a.sl)}</span></> : "TP/SL por validar"}</span>
                <span>projeção {fmtPct(a.potencial, 0)}</span>
              </div>
            </button>
          ))}
        </div>
      ))}
    </>
  )
}

function Sistema() {
  return (
    <div className={caixa + " space-y-1.5 text-[11px] leading-snug"}>
      <p className="font-semibold text-[var(--mc-ouro)]">Sistema DCA automático</p>
      <p>Reforço semanal às sextas, nas duas carteiras, dividido pelos pesos do plano. A leitura inteligente mede o desconto de cada ativo contra as médias de 7 e 30 dias e aponta onde reforçar mais, para evitar comprar em topos e aproveitar correções.</p>
      <p><span className="font-semibold">Filosofia MTM:</span> reforçar com método, nas correções e não nos topos, para baixar o preço médio de entrada ao longo do tempo. Baixar o preço médio não elimina o risco: uma carteira de cripto e ETF pode valer menos do que o investido, e não há resultado garantido.</p>
      <ul className="space-y-0.5 text-[10px] text-[var(--mc-fraco)]">
        <li>• SL: proteção larga por ativo</li>
        <li>• Alvos: referência de potencial, não promessa</li>
        <li>• Preços: cotações atualizadas de 15 em 15 minutos</li>
        <li>• Análise: médias de preço (VWAP) e leitura do mercado</li>
      </ul>
    </div>
  )
}
