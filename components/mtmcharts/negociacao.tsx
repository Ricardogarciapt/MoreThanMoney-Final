"use client"

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react"
import { Loader2, Minus, Pencil, Plus, TrendingDown, TrendingUp, X } from "lucide-react"
import { lucroUsd, normalizarVolume, pips, precoDeFecho } from "@/lib/mtmfunded/simulado/matematica"
import { percentagemDeUsd, valorDoNivel } from "@/lib/mtmfunded/simulado/niveis-financeiros"
import { modoNiveisPermitido } from "@/lib/webtrader/ticket"
import OrdensAvancadas from "@/components/funded/ordens-avancadas"
import { px, usd } from "@/components/funded/api"
import { useRascunho, type ModoNiveis, type ModoVolume, type TipoOrdem } from "@/components/funded/rascunho-ordem"
import type { TraderBase } from "@/components/funded/trader-contexto"

/**
 * AS PEÇAS DE NEGOCIAÇÃO DO MTM CHARTS (16/12, pedido do Ricardo: «puxar componentes para o MTM
 * Charts em vez de abrires as do webtrader … vais substituindo o webtrader»).
 *
 * Nativas do MTM Charts: seguem o tema dele (variáveis --mc-*, claro/escuro, ouro) e falam com a
 * conta pelo mesmo contrato do WebTrader (`TraderBase` + rascunho da ordem) — os dados e o envio
 * continuam num sítio só; o que muda é a apresentação, que passa a ser a do gráfico.
 *
 *  · TicketMtm — o painel de ordem (SELL/BUY, mercado/limit/stop, volume, SL/TP, risco, enviar);
 *  · PainelNegociacaoMtm — o painel de baixo: Posições · Ordens · Histórico e o resumo da conta.
 */

const num = (v: string) => { const x = Number(v.replace(",", ".")); return v.trim() !== "" && Number.isFinite(x) ? x : null }
const cor = (v: number | null | undefined) => (v == null ? "text-[var(--mc-texto)]" : v >= 0 ? "text-emerald-500" : "text-rose-500")

export function TicketMtm({ t, onFechar }: { t: TraderBase; onFechar?: () => void }) {
  const k = useRascunho()
  const s = k.simbolo
  const d = s.digits ?? 5
  const lado = k.r.lado
  const preco = k.preco
  const passo = s.volume_step || 0.01
  const modo = k.r.modoNiveis
  const emRisco = k.modoVolume !== "lote"
  // No modo risco o $/% do SL É o risco: o campo do SL só o mostra.
  const slPeloRisco = emRisco && (modo === "usd" || modo === "pct")
  const [edicao, setEdicao] = useState<{ campo: "entrada" | "sl" | "tp"; texto: string } | null>(null)
  const [textoVolume, setTextoVolume] = useState<string | null>(null)
  const [textoRisco, setTextoRisco] = useState<string | null>(null)
  const [avancadoAberto, setAvancadoAberto] = useState(false)
  const mudarVolume = (v: number) => { const n = normalizarVolume(s, Math.max(s.volume_min || passo, Math.round(v / passo) * passo)); if (n != null) { k.setVolume(n); k.set({ visivel: true }) } }
  const erro = Object.values(k.erros).find(Boolean) ?? k.erroEnvio
  const tipos: Array<[TipoOrdem, string]> = [["mercado", "Mercado"], ["limit", "Limite"], ["stop", "Stop"]]
  const campo = "h-8 w-full min-w-0 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-2 font-mono text-[12.5px] text-[var(--mc-forte)] outline-none focus:border-[#D2A63C]"
  const rotulo = "text-[11px] text-[var(--mc-fraco)]"

  const dinheiro = (v: number | null) =>
    v == null || k.entrada == null ? null : valorDoNivel(s, lado, k.entrada, v, k.volume, { ...k.precos, ...(preco ? { [s.symbol]: preco } : {}) })
  const mostrado = (c: "entrada" | "sl" | "tp") => {
    if (edicao?.campo === c) return edicao.texto
    if (c === "entrada") return k.r.entrada == null ? "" : px(k.r.entrada, d)
    const v = c === "sl" ? k.sl : k.tp
    if (v == null) return ""
    if (modo === "pips" && k.entrada != null) return String(pips(s, k.entrada, v))
    if (modo === "usd") { const x = dinheiro(v); return x == null ? "" : x.toFixed(2) }
    if (modo === "pct") { const x = percentagemDeUsd(dinheiro(v), k.saldo); return x == null ? "" : String(x) }
    return px(v, d)
  }
  const escrever = (c: "entrada" | "sl" | "tp", texto: string) => {
    setEdicao({ campo: c, texto })
    const n = num(texto)
    const pos = n != null && n > 0 ? n : null
    if (c === "entrada") return k.set({ entrada: pos, visivel: true })
    if (modo === "pips") k.definirPips(c, pos)
    else if (modo === "usd" || modo === "pct") k.definirValor(c, modo, pos)
    else k.definirNivel(c, pos)
  }
  /** Por baixo de cada campo, as outras formas do mesmo nível. */
  const legenda = (c: "sl" | "tp") => {
    const v = c === "sl" ? k.sl : k.tp
    if (v == null || k.entrada == null) return null
    const x = dinheiro(v)
    const pct = percentagemDeUsd(x, k.saldo)
    const partes: string[] = []
    if (modo !== "preco") partes.push(px(v, d))
    if (modo !== "pips") partes.push(`${pips(s, k.entrada, v)} pips`)
    if (modo !== "usd") partes.push(`${c === "sl" ? "−" : "+"}${usd(x)} $`)
    if (modo !== "pct" && pct != null) partes.push(`${pct}%`)
    return partes.join(" · ")
  }
  const trocarTipo = (v: TipoOrdem) => {
    setEdicao(null)
    if (v === "mercado") return k.set({ tipo: v, entrada: null })
    k.set({ tipo: v, entrada: k.r.entrada ?? (lado === "buy" ? preco?.ask : preco?.bid) ?? null, visivel: true })
  }
  const nomeTipo = k.r.tipo === "limit" ? "limite" : k.r.tipo === "stop" ? "stop" : "a mercado"
  const resumo = k.resumo

  if (!t.podeNegociar) return <p className="p-4 text-center text-[12px] text-[var(--mc-fraco)]">Esta conta não aceita ordens (só leitura).</p>

  return (
    <div className="flex flex-col gap-2.5 p-2.5 text-[12px] text-[var(--mc-texto)]">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0" translate="no">
          <b className="text-[13px] text-[var(--mc-forte)]">{s.symbol}</b>
          <span className="ml-1.5 text-[10.5px] text-[var(--mc-fraco)]">{s.nome ? `${s.nome} · ` : ""}spread {s.spread_pontos ?? "—"} pts</span>
        </div>
        {onFechar && <button type="button" onClick={onFechar} aria-label="Fechar" className="grid h-8 w-8 shrink-0 place-items-center rounded text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)]"><X className="h-4 w-4" /></button>}
      </div>

      {/* VENDER | COMPRAR com o preço vivo, como no TradingView. */}
      <div className="grid grid-cols-2 gap-1.5">
        {(["sell", "buy"] as const).map((l) => {
          const ativo = lado === l
          const p = l === "sell" ? preco?.bid : preco?.ask
          return (
            <button key={l} type="button" onClick={() => { setEdicao(null); k.set({ lado: l, visivel: true }) }} aria-pressed={ativo}
              className={`flex flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition-colors ${ativo
                ? l === "sell" ? "border-rose-500 bg-rose-500 text-white" : "border-sky-600 bg-sky-600 text-white"
                : "border-[var(--mc-borda)] text-[var(--mc-texto)] hover:border-[var(--mc-fraco)]"}`}>
              <span className="text-[10.5px] font-semibold uppercase opacity-80">{l === "sell" ? "Vender" : "Comprar"}</span>
              <span className="font-mono text-[14px] font-bold" translate="no">{px(p, d)}</span>
            </button>
          )
        })}
      </div>

      <Segmentos rotulo="Tipo de ordem" opcoes={tipos} ativo={k.r.tipo} onEscolher={trocarTipo} cheio />

      {k.r.tipo !== "mercado" && (
        <label className="grid gap-1"><span className={rotulo}>Preço de entrada ({k.r.tipo === "limit" ? "limite" : "stop"})</span>
          <input inputMode="decimal" className={`${campo} ${k.erros.entrada ? "border-rose-500" : ""}`} value={mostrado("entrada")} placeholder={px(lado === "buy" ? preco?.ask : preco?.bid, d)}
            onChange={(e) => escrever("entrada", e.target.value)} onBlur={() => setEdicao(null)} translate="no" />
        </label>
      )}

      {/* Volume: lotes à mão, ou o lote calculado pelo risco ($ ou % do saldo) e pela distância ao SL. */}
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className={rotulo}>Volume</span>
          <Segmentos rotulo="Modo do volume" opcoes={[["lote", "Lotes"], ["risco_usd", "Risco $"], ["risco_pct", "Risco %"]]} ativo={k.modoVolume}
            onEscolher={(m) => { setTextoRisco(null); k.definirModoVolume(m as ModoVolume) }} />
        </div>
        {!emRisco ? (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Menos" onClick={() => mudarVolume(k.volume - passo)} className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--mc-borda)] hover:border-[var(--mc-fraco)]"><Minus className="h-3.5 w-3.5" /></button>
            <input inputMode="decimal" aria-label="Volume em lotes" className={`${campo} text-center ${k.erros.volume ? "border-rose-500" : ""}`} translate="no"
              value={textoVolume ?? String(k.volume)}
              onChange={(e) => { setTextoVolume(e.target.value); const v = num(e.target.value); if (v != null && v > 0) { k.setVolume(v); k.set({ visivel: true }) } }}
              onBlur={() => { setTextoVolume(null); mudarVolume(k.volume) }} />
            <button type="button" aria-label="Mais" onClick={() => mudarVolume(k.volume + passo)} className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--mc-borda)] hover:border-[var(--mc-fraco)]"><Plus className="h-3.5 w-3.5" /></button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <input inputMode="decimal" aria-label={k.modoVolume === "risco_usd" ? "Risco em dólares" : "Risco em % do saldo"} className={`${campo} pr-6 ${k.erros.volume ? "border-rose-500" : ""}`} translate="no"
                value={textoRisco ?? (k.riscoEscrito == null ? "" : String(k.riscoEscrito))} placeholder={k.modoVolume === "risco_usd" ? "Risco" : "Risco do saldo"}
                onChange={(e) => { setTextoRisco(e.target.value); const v = num(e.target.value); k.definirRisco(v != null && v > 0 ? v : null); k.set({ visivel: true }) }}
                onBlur={() => setTextoRisco(null)} />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--mc-fraco)]">{k.modoVolume === "risco_usd" ? "$" : "%"}</span>
            </div>
            <span className="text-[var(--mc-fraco)]">=</span>
            <span className="h-8 shrink-0 rounded border border-[var(--mc-borda)] px-2 font-mono leading-8 text-[var(--mc-forte)]" title="Lote calculado pelo risco e pela distância ao SL" translate="no">
              {k.dimensionamento?.volume != null ? `${k.dimensionamento.volume} lotes` : "— lotes"}
            </span>
          </div>
        )}
        {emRisco && k.sl == null && <p className="text-[10.5px] text-[var(--mc-fraco)]">Põe o stop loss para calcular o lote pelo risco.</p>}
        {emRisco && k.dimensionamento?.limitado && k.dimensionamento.volume != null && (
          <p className="text-[10.5px] text-amber-600">Lote preso ao {k.dimensionamento.limitado === "min" ? "mínimo" : "máximo"} ({k.dimensionamento.volume}): risco real {usd(k.dimensionamento.riscoReal)} $.</p>
        )}
        <p className="text-[10.5px] text-[var(--mc-fraco)]" translate="no">mín. {s.volume_min} · passo {passo}{s.volume_max ? ` · máx. ${s.volume_max}` : ""}</p>
      </div>

      {/* Desenhar no gráfico: a mesma ordem marcada com a ferramenta de posição. */}
      <div className="flex items-center justify-between gap-2">
        <span className={rotulo}>Desenhar no gráfico</span>
        <div className="flex gap-1">
          {(["buy", "sell"] as const).map((l) => {
            const on = k.ferramenta === l
            const Icone = l === "buy" ? TrendingUp : TrendingDown
            return (
              <button key={l} type="button" aria-pressed={on} title={l === "buy" ? "Posição longa: entrada, SL e TP no gráfico" : "Posição curta: entrada, SL e TP no gráfico"}
                onClick={() => { if (on) { k.setFerramenta(null); return } k.setFerramenta(l); k.colocar(l, k.r.tipo === "mercado" ? null : k.r.entrada) }}
                className={`flex h-7 items-center gap-1 rounded border px-1.5 text-[11px] ${on ? "border-[#2962FF] bg-[#2962FF]/15 text-[var(--mc-forte)]" : "border-[var(--mc-borda)] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>
                <Icone className="h-3.5 w-3.5" />{l === "buy" ? "Longa" : "Curta"}
              </button>
            )
          })}
        </div>
      </div>

      {/* SL / TP em preço, pips, dinheiro ou % do saldo. */}
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className={rotulo}>Stop loss / Take profit</span>
          <Segmentos rotulo="Modo do SL e TP" opcoes={[["preco", "Preço"], ["pips", "Pips"], ["usd", "$"], ["pct", "%"]]} ativo={modo}
            onEscolher={(m) => { setEdicao(null); k.definirModoNiveis(m as ModoNiveis) }}
            desactivado={(m) => (modoNiveisPermitido(k.modoVolume, m as ModoNiveis) ? null : "No modo Risco o SL escreve-se em preço ou pips: o risco já é o dinheiro")} />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(["sl", "tp"] as const).map((c) => {
            const ligado = k[c] != null
            return (
              <div key={c} className="grid gap-0.5">
                <span className="flex items-center justify-between text-[11px]">
                  <span className={c === "sl" ? "text-rose-500" : "text-emerald-600"}>{c === "sl" ? "Stop loss" : "Take profit"}</span>
                  {ligado && !(c === "sl" && slPeloRisco) && <button type="button" onClick={() => { setEdicao(null); k.definirNivel(c, null) }} className="text-[10.5px] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">tirar</button>}
                </span>
                <input inputMode="decimal" aria-label={c === "sl" ? "Stop loss" : "Take profit"} translate="no"
                  placeholder={PLACEHOLDER_NIVEIS[modo][c]}
                  readOnly={c === "sl" && slPeloRisco}
                  className={`${campo} ${k.erros[c] ? "border-rose-500" : ""} ${c === "sl" && slPeloRisco ? "opacity-60" : ""}`}
                  value={mostrado(c)} onChange={(e) => escrever(c, e.target.value)} onBlur={() => setEdicao(null)} />
                {legenda(c) && <span className="font-mono text-[10px] text-[var(--mc-fraco)]" translate="no">{legenda(c)}</span>}
              </div>
            )
          })}
        </div>
      </div>

      {/* O resumo completo: o que se arrisca e o que se ganha, antes de enviar. */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-[var(--mc-borda)]/40 px-2.5 py-2 font-mono text-[11.5px]" translate="no">
        <dt className="font-sans text-[var(--mc-fraco)]">Risco</dt>
        <dd className="text-right text-rose-500">{resumo.risco != null ? `−${usd(Math.abs(resumo.risco))} $${resumo.riscoPct != null ? ` · ${resumo.riscoPct}%` : ""}` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Alvo</dt>
        <dd className="text-right text-emerald-600">{resumo.ganho != null ? `+${usd(resumo.ganho)} $${resumo.ganhoPct != null ? ` · ${resumo.ganhoPct}%` : ""}` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Pips SL / TP</dt><dd className="text-right">{resumo.pipsSl ?? "—"} / {resumo.pipsTp ?? "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Risco:retorno</dt><dd className="text-right">{resumo.rr ?? "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Valor do pip</dt><dd className="text-right">{resumo.valorPip != null ? `${usd(resumo.valorPip)} $` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Margem necessária</dt><dd className={`text-right ${k.erros.margem ? "text-rose-500" : ""}`}>{resumo.margem != null ? `${usd(resumo.margem)} $` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Comissão</dt><dd className="text-right">{resumo.comissao != null ? `${usd(resumo.comissao)} $` : "—"}</dd>
        {k.saldo != null && (<><dt className="font-sans text-[var(--mc-fraco)]">Saldo</dt><dd className="text-right">{usd(k.saldo)} $</dd></>)}
      </dl>

      {/* Avançado: TPs parciais, trailing, break-even, expiração e OCO (o motor executa-os). */}
      <div className="rounded-md border border-[var(--mc-borda)]">
        <button type="button" onClick={() => setAvancadoAberto((v) => !v)} aria-expanded={avancadoAberto}
          className="flex w-full items-center justify-between px-2.5 py-2 text-[12px] font-semibold text-[var(--mc-forte)]">
          Ordens avançadas
          <span className="text-[10.5px] font-normal text-[var(--mc-fraco)]">TPs parciais · trailing · BE · expiração · OCO</span>
        </button>
        {avancadoAberto && <div className="rounded-b-md bg-[#131722] p-2 text-zinc-200"><OrdensAvancadas /></div>}
      </div>

      {erro && <p className="text-[11.5px] text-rose-500">{erro}</p>}
      <button type="button" disabled={k.temErros || k.aEnviar || k.entrada == null || !preco} onClick={() => void k.enviar()}
        className={`flex h-10 items-center justify-center gap-2 rounded-md text-[13px] font-bold text-white disabled:opacity-50 ${lado === "sell" ? "bg-rose-500 hover:bg-rose-600" : "bg-sky-600 hover:bg-sky-700"}`}>
        {k.aEnviar && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{lado === "sell" ? "Vender" : "Comprar"} <span translate="no">{k.volume}</span> {nomeTipo}{k.r.tipo !== "mercado" && <span translate="no"> @ {px(k.entrada, d)}</span>}</span>
      </button>
      <p className="text-[10.5px] leading-snug text-[var(--mc-fraco)]">Arrasta a entrada, o SL e o TP no gráfico. Conteúdo educativo, não é consultoria financeira.</p>
    </div>
  )
}

const PLACEHOLDER_NIVEIS: Record<ModoNiveis, { sl: string; tp: string }> = {
  preco: { sl: "Preço", tp: "Preço" },
  pips: { sl: "Pips", tp: "Pips" },
  usd: { sl: "$ a perder", tp: "$ a ganhar" },
  pct: { sl: "% do saldo", tp: "% do saldo" },
}

function Segmentos<T extends string>({ opcoes, ativo, onEscolher, rotulo, desactivado, cheio }: {
  opcoes: Array<[T, string]>; ativo: T; onEscolher: (v: T) => void; rotulo: string; desactivado?: (v: T) => string | null; cheio?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className={`${cheio ? "grid" : "inline-grid"} rounded-md border border-[var(--mc-borda)] p-0.5`} style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}>
      {opcoes.map(([v, nome]) => {
        const motivo = desactivado?.(v) ?? null
        return (
          <button key={v} type="button" role="radio" aria-checked={ativo === v} disabled={motivo != null} title={motivo ?? undefined} onClick={() => onEscolher(v)}
            className={`${cheio ? "h-7 text-[12px]" : "h-6 px-2 text-[11px]"} rounded font-semibold disabled:cursor-not-allowed disabled:opacity-30 ${ativo === v ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{nome}</button>
        )
      })}
    </div>
  )
}

type Sep = "posicoes" | "ordens" | "historico" | string

/**
 * O painel de baixo, como o «Painel de negociação» do TradingView. Os outros painéis da conta
 * (estatísticas, alertas, diário…) ainda são os do WebTrader e entram em «Mais», até terem versão
 * própria — ficam num fundo escuro para não se lerem mal no tema claro.
 */
export function PainelNegociacaoMtm({ t, metricas, onSimbolo }: { t: TraderBase; metricas: Array<[string, string, string?]>; onSimbolo: (s: string) => void }) {
  const [sep, setSep] = useState<Sep>(() => { try { return localStorage.getItem("mtmcharts_sep_negociacao") || "posicoes" } catch { return "posicoes" } })
  const mudar = (v: Sep) => { setSep(v); try { localStorage.setItem("mtmcharts_sep_negociacao", v) } catch { /* ok */ } }
  const outros = t.paineis.filter((p) => !["posicoes", "ordens", "historico"].includes(p.chave))
  const saidas = useMemo(() => t.negocios.filter((n) => n.tipo === "saida").sort((a, b) => b.em - a.em).slice(0, 100), [t.negocios])
  const separadores: Array<[Sep, string, number?]> = [["posicoes", "Posições", t.posicoes.length], ["ordens", "Ordens", t.ordens.length], ["historico", "Histórico"]]
  const outro = outros.find((p) => p.chave === sep)

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--mc-fundo)] text-[12px] text-[var(--mc-texto)]">
      <div className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[var(--mc-borda)] px-1 [scrollbar-width:none]">
        {separadores.map(([v, nome, n]) => (
          <button key={v} type="button" onClick={() => mudar(v)} aria-pressed={sep === v}
            className={`flex h-8 shrink-0 items-center gap-1 border-b-2 px-2.5 font-semibold ${sep === v ? "border-[#D2A63C] text-[var(--mc-forte)]" : "border-transparent text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>
            {nome}{n ? <span className="rounded bg-[var(--mc-borda)] px-1 text-[10.5px]">{n}</span> : null}
          </button>
        ))}
        {outros.map((p) => (
          <button key={p.chave} type="button" onClick={() => mudar(p.chave)} aria-pressed={sep === p.chave}
            className={`hidden h-8 shrink-0 items-center border-b-2 px-2.5 md:flex ${sep === p.chave ? "border-[#D2A63C] text-[var(--mc-forte)]" : "border-transparent text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{p.nome}</button>
        ))}
        {/* O resumo da conta, à direita na mesma linha (saldo, equity, flutuante…). */}
        <div className="ml-auto flex shrink-0 items-center gap-3 pl-3 pr-1 font-mono text-[11px]" translate="no">
          {metricas.slice(0, 6).map(([k, v]) => (
            <span key={k} className="flex flex-col leading-tight"><span className="font-sans text-[9.5px] uppercase text-[var(--mc-fraco)]">{k}</span>
              <span className={k === "Flutuante" ? cor(Number(v.replace(/[^\d,.−-]/g, "").replace("−", "-").replace(/\./g, "").replace(",", "."))) : "text-[var(--mc-forte)]"}>{v}</span></span>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {sep === "posicoes" ? <Posicoes t={t} onSimbolo={onSimbolo} />
          : sep === "ordens" ? <Ordens t={t} onSimbolo={onSimbolo} />
          : sep === "historico" ? (t.historico ? <HistoricoCorretora h={t.historico} onSimbolo={onSimbolo} /> : <Historico saidas={saidas} onSimbolo={onSimbolo} />)
          : outro ? <div className="min-h-full bg-[#131722] text-white">{outro.conteudo({ irPara: mudar, denso: true, fechar: () => undefined })}</div>
          : <Posicoes t={t} onSimbolo={onSimbolo} />}
      </div>
    </div>
  )
}

function Tabela({ cab, children, vazio }: { cab: string[]; children: ReactNode; vazio: string | null }) {
  if (vazio) return <p className="p-4 text-center text-[var(--mc-fraco)]">{vazio}</p>
  return (
    <table className="w-full min-w-[640px] border-collapse font-mono text-[11.5px]" translate="no">
      <thead className="sticky top-0 bg-[var(--mc-fundo)] font-sans text-[10.5px] uppercase text-[var(--mc-fraco)]">
        <tr>{cab.map((c, i) => <th key={c + i} className={`px-2 py-1.5 font-medium ${i === 0 ? "text-left" : "text-right"}`}>{c}</th>)}</tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

/** Fechar/cancelar com dois toques (o primeiro pede confirmação) — nada sai num toque perdido. */
function BotaoConfirmar({ rotulo, accao }: { rotulo: string; accao: () => Promise<unknown> }) {
  const [estado, setEstado] = useState<"" | "confirmar" | "aEnviar">("")
  return (
    <button type="button" disabled={estado === "aEnviar"} title={rotulo}
      onClick={async () => {
        if (estado !== "confirmar") { setEstado("confirmar"); setTimeout(() => setEstado((x) => (x === "confirmar" ? "" : x)), 3000); return }
        setEstado("aEnviar")
        try { await accao() } finally { setEstado("") }
      }}
      className={`inline-flex h-7 items-center justify-center gap-1 rounded px-2 font-sans text-[11px] font-semibold ${estado === "confirmar" ? "bg-rose-500 text-white" : "text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]"}`}>
      {estado === "aEnviar" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : estado === "confirmar" ? "Confirmar" : <X className="h-3.5 w-3.5" />}
    </button>
  )
}

function Lado({ d }: { d: string }) {
  return <span className={`font-sans font-bold ${d === "sell" ? "text-rose-500" : "text-sky-500"}`}>{d === "sell" ? "SELL" : "BUY"}</span>
}

function Posicoes({ t, onSimbolo }: { t: TraderBase; onSimbolo: (s: string) => void }) {
  const linhas = t.posicoes.map((p) => {
    const f = t.fichas[p.symbol]
    const v = t.vivos[p.symbol]
    const atual = v ? precoDeFecho(p.direcao, v) : null
    const lucro = f && atual != null ? lucroUsd(f, p.direcao, p.volume, p.preco_entrada, atual, t.mapa) : null
    return { p, d: f?.digits ?? 5, atual, lucro }
  })
  const total = linhas.reduce((a, l) => a + (l.lucro ?? 0), 0)
  // Uma posição de cada vez abre o editor por baixo da linha (23/12, Ricardo: «as posições devem
  // ser editáveis no painel: TP, SL, parciais, BE, trailing»).
  const [aEditar, setAEditar] = useState<string | null>(null)
  return (
    <>
      {linhas.length > 0 && t.podeNegociar && (
        <div className="flex items-center justify-end gap-2 px-2 pt-1.5 text-[11px]">
          <span className="text-[var(--mc-fraco)]">Total <b className={cor(total)} translate="no">{usd(total)} $</b></span>
          <BotaoFecharTudo t={t} />
        </div>
      )}
      <Tabela cab={["Símbolo", "Lado", "Volume", "Entrada", "Atual", "SL", "TP", "Lucro $", ""]} vazio={linhas.length ? null : "Sem posições abertas."}>
        {linhas.map(({ p, d, atual, lucro }) => (
          <Fragment key={p.id}>
          <tr className={`border-t border-[var(--mc-borda)] hover:bg-[var(--mc-borda)]/40 ${aEditar === p.id ? "bg-[var(--mc-borda)]/40" : ""}`}>
            <td className="px-2 py-1 text-left"><button type="button" onClick={() => onSimbolo(p.symbol)} className="font-sans font-semibold text-[var(--mc-forte)] hover:text-[#D2A63C]">{p.symbol}</button></td>
            <td className="px-2 text-right"><Lado d={p.direcao} /></td>
            <td className="px-2 text-right">{p.volume}</td>
            <td className="px-2 text-right">{px(p.preco_entrada, d)}</td>
            <td className="px-2 text-right">{px(atual, d)}</td>
            <td className="px-2 text-right text-rose-500">{px(p.sl, d)}</td>
            <td className="px-2 text-right text-emerald-500">{px(p.tp, d)}</td>
            <td className={`px-2 text-right font-semibold ${cor(lucro)}`}>{usd(lucro)}</td>
            <td className="whitespace-nowrap px-1 text-right">
              {t.podeNegociar && (
                <>
                  <button type="button" onClick={() => setAEditar((x) => (x === p.id ? null : p.id))} aria-pressed={aEditar === p.id} title="Gerir posição: SL, TP, parciais, BE, trailing"
                    className={`inline-flex h-7 items-center justify-center rounded px-2 ${aEditar === p.id ? "bg-[#D2A63C] text-black" : "text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]"}`}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <BotaoConfirmar rotulo="Fechar posição" accao={() => t.executar("fechar", { positionId: p.id })} />
                </>
              )}
            </td>
          </tr>
          {aEditar === p.id && t.podeNegociar && (
            <tr className="border-t border-[var(--mc-borda)]">
              <td colSpan={9} className="p-0">
                {/* Fica preso à esquerda: a tabela rola na horizontal no telemóvel e o editor não. */}
                <div className="sticky left-0" style={{ maxWidth: "min(100vw, 100%)" }}>
                  <EditorPosicao t={t} p={p} d={d} onFeito={() => setAEditar(null)} />
                </div>
              </td>
            </tr>
          )}
          </Fragment>
        ))}
      </Tabela>
    </>
  )
}

/**
 * O editor de uma posição no painel de baixo: SL/TP à mão, SL na entrada (BE) e fechos parciais —
 * pelo MESMO `executar` do gráfico e dos cartões (a conta real passa pelo aceite e pela confirmação
 * dela). A gestão automática (BE automático, trailing, parciais por alvo) é a peça da própria conta
 * (`t.gestaoGrafico`), a mesma do menu da linha no gráfico.
 */
function EditorPosicao({ t, p, d, onFeito }: { t: TraderBase; p: TraderBase["posicoes"][number]; d: number; onFeito: () => void }) {
  const [sl, setSl] = useState(p.sl != null ? String(p.sl) : "")
  const [tp, setTp] = useState(p.tp != null ? String(p.tp) : "")
  const [parcial, setParcial] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const f = t.fichas[p.symbol]
  const passo = f?.volume_step || 0.01
  const minimo = f?.volume_min || passo
  const casas = Math.max(0, Math.min(4, Math.round(-Math.log10(passo))))
  const arred = (v: number) => Number((Math.floor(v / passo + 1e-9) * passo).toFixed(casas))
  const correr = async (fn: () => Promise<unknown>, fechar = false) => {
    setOcupado(true); setErro(null)
    try { await fn(); if (fechar) onFeito() } catch (e) { setErro((e as Error).message || "Não foi possível.") } finally { setOcupado(false) }
  }
  const slN = sl.trim() === "" ? null : num(sl)
  const tpN = tp.trim() === "" ? null : num(tp)
  const niveisValidos = (sl.trim() === "" || slN != null) && (tp.trim() === "" || tpN != null)
  const mudou = slN !== (p.sl ?? null) || tpN !== (p.tp ?? null)
  const reduzir = (vol: number | null) => {
    if (vol == null || !(vol >= minimo) || vol >= p.volume) { setErro(`Volume entre ${minimo} e menos de ${p.volume}.`); return }
    void correr(() => t.executar("fechar", { positionId: p.id, volume: vol }))
  }
  const campo = "h-9 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-2 font-mono text-[13px] text-[var(--mc-forte)] outline-none focus:border-[#D2A63C]"
  const chip = "h-8 rounded border border-[var(--mc-borda)] px-2.5 text-[12px] font-semibold text-[var(--mc-texto)] hover:border-[#D2A63C] disabled:opacity-40"
  return (
    <div className="space-y-2.5 bg-[var(--mc-fundo2,var(--mc-fundo))] p-2.5 font-sans text-[12px]">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5"><span className="text-[10.5px] uppercase text-rose-500">Stop loss</span>
          <input inputMode="decimal" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="sem SL" className={campo} translate="no" /></label>
        <label className="space-y-0.5"><span className="text-[10.5px] uppercase text-emerald-500">Take profit</span>
          <input inputMode="decimal" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="sem TP" className={campo} translate="no" /></label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={ocupado || !niveisValidos || !mudou} onClick={() => void correr(() => t.executar("modificar", { positionId: p.id, sl: slN, tp: tpN }))}
          className="h-8 rounded bg-[#D2A63C] px-3 text-[12px] font-bold text-black disabled:opacity-40">Guardar SL/TP</button>
        <button type="button" disabled={ocupado || p.sl === p.preco_entrada} title="Pôr o stop no preço de entrada"
          onClick={() => { setSl(String(p.preco_entrada)); void correr(() => t.executar("modificar", { positionId: p.id, sl: p.preco_entrada, tp: p.tp ?? null })) }}
          className={chip}>SL na entrada (BE) <span className="font-mono" translate="no">{px(p.preco_entrada, d)}</span></button>
      </div>
      <div className="space-y-1">
        <p className="text-[10.5px] uppercase text-[var(--mc-fraco)]">Fechar parcial · <span translate="no">{p.volume}</span> lotes abertos</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {[25, 50, 75].map((q) => {
            const v = arred(p.volume * q / 100)
            return <button key={q} type="button" disabled={ocupado || v < minimo || v >= p.volume} onClick={() => reduzir(v)} className={chip}>{q}% <span className="font-mono text-[var(--mc-fraco)]" translate="no">{v}</span></button>
          })}
          <input inputMode="decimal" value={parcial} onChange={(e) => setParcial(e.target.value)} placeholder="lotes" className={`${campo} h-8 w-20`} translate="no" />
          <button type="button" disabled={ocupado || num(parcial) == null} onClick={() => reduzir(num(parcial) != null ? arred(num(parcial)!) : null)} className={chip}>Fechar</button>
          {ocupado && <Loader2 className="h-4 w-4 animate-spin text-[#D2A63C]" />}
        </div>
      </div>
      {erro && <p className="text-[11.5px] text-rose-500">{erro}</p>}
      {t.gestaoGrafico && (
        <div className="overflow-hidden rounded-md border border-[var(--mc-borda)] bg-[#131722] text-white">
          <p className="border-b border-white/10 px-2 py-1 text-[10.5px] font-semibold uppercase text-zinc-400">BE automático, trailing e parciais por alvo</p>
          {t.gestaoGrafico(p.id)}
        </div>
      )}
    </div>
  )
}

function BotaoFecharTudo({ t }: { t: TraderBase }) {
  const [c, setC] = useState(false)
  const [a, setA] = useState(false)
  return (
    <button type="button" disabled={a}
      onClick={async () => {
        if (!c) { setC(true); setTimeout(() => setC(false), 3000); return }
        setA(true)
        try { for (const p of t.posicoes) await t.executar("fechar", { positionId: p.id }).catch(() => undefined) } finally { setA(false); setC(false) }
      }}
      className={`h-7 rounded px-2 font-semibold ${c ? "bg-rose-500 text-white" : "border border-[var(--mc-borda)] text-[var(--mc-texto)] hover:border-rose-500 hover:text-rose-500"}`}>
      {a ? "A fechar…" : c ? `Confirmar fechar ${t.posicoes.length}` : "Fechar todas"}
    </button>
  )
}

function Ordens({ t, onSimbolo }: { t: TraderBase; onSimbolo: (s: string) => void }) {
  return (
    <Tabela cab={["Símbolo", "Lado", "Tipo", "Volume", "Preço", "SL", "TP", ""]} vazio={t.ordens.length ? null : "Sem ordens pendentes."}>
      {t.ordens.map((o) => {
        const d = t.fichas[o.symbol]?.digits ?? 5
        return (
          <tr key={o.id} className="border-t border-[var(--mc-borda)] hover:bg-[var(--mc-borda)]/40">
            <td className="px-2 py-1 text-left"><button type="button" onClick={() => onSimbolo(o.symbol)} className="font-sans font-semibold text-[var(--mc-forte)] hover:text-[#D2A63C]">{o.symbol}</button></td>
            <td className="px-2 text-right"><Lado d={o.direcao} /></td>
            <td className="px-2 text-right font-sans">{o.tipo}</td>
            <td className="px-2 text-right">{o.volume}</td>
            <td className="px-2 text-right">{px(o.preco, d)}</td>
            <td className="px-2 text-right text-rose-500">{px(o.sl, d)}</td>
            <td className="px-2 text-right text-emerald-500">{px(o.tp, d)}</td>
            <td className="px-1 text-right">{t.podeNegociar && <BotaoConfirmar rotulo="Cancelar ordem" accao={() => t.executar("cancelar", { orderId: o.id })} />}</td>
          </tr>
        )
      })}
    </Tabela>
  )
}

function Historico({ saidas, onSimbolo }: { saidas: TraderBase["negocios"]; onSimbolo: (s: string) => void }) {
  const total = saidas.reduce((a, n) => a + (n.lucro ?? 0), 0)
  return (
    <>
      {saidas.length > 0 && <p className="px-2 pt-1.5 text-right text-[11px] text-[var(--mc-fraco)]">{saidas.length} fechadas · <b className={cor(total)} translate="no">{usd(total)} $</b></p>}
      <Tabela cab={["Fecho", "Símbolo", "Lado", "Preço", "Lucro $"]} vazio={saidas.length ? null : "Ainda sem negociações fechadas nesta conta."}>
        {saidas.map((n) => (
          <tr key={n.id} className="border-t border-[var(--mc-borda)] hover:bg-[var(--mc-borda)]/40">
            <td className="px-2 py-1 text-left">{new Date(n.em * 1000).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
            <td className="px-2 text-right"><button type="button" onClick={() => onSimbolo(n.symbol)} className="font-sans font-semibold text-[var(--mc-forte)] hover:text-[#D2A63C]">{n.symbol}</button></td>
            <td className="px-2 text-right"><Lado d={n.direcao} /></td>
            <td className="px-2 text-right">{n.preco ?? "—"}</td>
            <td className={`px-2 text-right font-semibold ${cor(n.lucro)}`}>{usd(n.lucro)}</td>
          </tr>
        ))}
      </Tabela>
    </>
  )
}

const dataHora = (v: string | null | undefined) => v ? new Date(v).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"

const PERIODOS = [
  { chave: "hoje", nome: "Hoje", dias: 1, meiaNoite: true },
  { chave: "semana", nome: "Semana", dias: 7, meiaNoite: false },
  { chave: "mes", nome: "Mês", dias: 30, meiaNoite: false },
  { chave: "trimestre", nome: "90 dias", dias: 90, meiaNoite: false },
] as const
type Periodo = (typeof PERIODOS)[number]["chave"]

/**
 * O histórico de uma conta REAL (MT5/TradeLocker), lido à corretora quando o separador abre e a
 * cada mudança de período. Antes só aparecia se o painel do WebTrader o tivesse pedido — no MTM
 * Charts nunca era pedido, e dizia «sem negociações fechadas» numa conta com histórico (17/12).
 */
function HistoricoCorretora({ h, onSimbolo }: { h: NonNullable<TraderBase["historico"]>; onSimbolo: (s: string) => void }) {
  const [periodo, setPeriodo] = useState<Periodo>(() => { try { return (localStorage.getItem("mtmcharts_hist_periodo") as Periodo) || "mes" } catch { return "mes" } })
  const p = PERIODOS.find((x) => x.chave === periodo) ?? PERIODOS[2]
  const [soFechadas, setSoFechadas] = useState(true)
  const { ler, dias, linhas: todas } = h
  useEffect(() => { if (dias !== p.dias) void ler(p.dias) }, [p.dias, dias, ler])
  const aCarregar = dias !== p.dias || todas == null
  const escolher = (c: Periodo) => { setPeriodo(c); try { localStorage.setItem("mtmcharts_hist_periodo", c) } catch { /* ok */ } }

  const linhas = useMemo(() => {
    let l = todas ?? []
    if (p.meiaNoite) {
      const meiaNoite = new Date(); meiaNoite.setHours(0, 0, 0, 0)
      l = l.filter((x) => x.em != null && new Date(x.em).getTime() >= meiaNoite.getTime())
    }
    // A TradeLocker só dá ordens executadas (sem «fechado»): aí mostra-se tudo, senão ficava vazio.
    const temFechadas = l.some((x) => x.estado === "fechado")
    return soFechadas && temFechadas ? l.filter((x) => x.estado === "fechado") : l
  }, [todas, p.meiaNoite, soFechadas])
  const comLucro = linhas.filter((l) => l.lucro != null)
  const total = comLucro.reduce((a, l) => a + (l.lucro ?? 0), 0)
  // MT5 traz as linhas fechadas agrupadas por posição, com entrada e hora de abertura (22/12).
  const comEntrada = linhas.some((l) => l.estado === "fechado" && l.precoEntrada !== undefined)
  const [aLer, setALer] = useState(false)
  const atualizar = async () => { setALer(true); try { await ler(p.dias) } finally { setALer(false) } }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--mc-borda)] px-2 py-1">
        {PERIODOS.map((x) => (
          <button key={x.chave} type="button" onClick={() => escolher(x.chave)} aria-pressed={x.chave === periodo}
            className={`rounded px-2 py-0.5 text-[11px] font-semibold ${x.chave === periodo ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{x.nome}</button>
        ))}
        <span className="mx-1 h-4 w-px bg-[var(--mc-borda)]" />
        <button type="button" onClick={() => setSoFechadas((v) => !v)} aria-pressed={soFechadas}
          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${soFechadas ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>Só fechadas</button>
        <button type="button" onClick={() => void atualizar()} disabled={aLer} title="Ler de novo à corretora" className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--mc-fraco)] hover:text-[var(--mc-forte)] disabled:opacity-60">{aLer && <Loader2 className="h-3 w-3 animate-spin" />}Atualizar</button>
        {comLucro.length > 0 && <span className="ml-auto pr-1 text-[11px] text-[var(--mc-fraco)]" title="Com comissões e swap">{comLucro.length} · <b className={cor(total)} translate="no">{usd(total)} $</b></span>}
      </div>
      {aCarregar && !todas?.length ? <Loader2 className="m-4 h-4 w-4 animate-spin text-[var(--mc-fraco)]" /> : (
        <Tabela cab={comEntrada ? ["Fecho", "Símbolo", "Tipo", "Vol.", "Entrada", "Saída", "Lucro $", "Aberta"] : ["Quando", "Símbolo", "Tipo", "Vol.", "Preço", "Lucro $", "Estado"]} vazio={linhas.length ? null : "Sem negociações neste período."}>
          {linhas.map((n) => (
            <tr key={n.id} className="border-t border-[var(--mc-borda)] hover:bg-[var(--mc-borda)]/40">
              <td className="px-2 py-1 text-left">{dataHora(n.em)}</td>
              <td className="px-2 text-right"><button type="button" onClick={() => onSimbolo(n.symbol)} className="font-sans font-semibold text-[var(--mc-forte)] hover:text-[#D2A63C]">{n.symbol}</button></td>
              <td className="px-2 text-right">{n.direcao ? <Lado d={n.direcao} /> : "—"}</td>
              <td className="px-2 text-right">{n.volume ?? "—"}</td>
              {comEntrada && <td className="px-2 text-right">{n.estado === "fechado" ? (n.precoEntrada ?? "—") : "—"}</td>}
              <td className="px-2 text-right">{n.preco ?? "—"}</td>
              <td className={`px-2 text-right font-semibold ${cor(n.lucro)}`}>{n.lucro == null ? "—" : usd(n.lucro)}</td>
              <td className="px-2 text-right font-sans text-[var(--mc-fraco)]">{comEntrada
                ? (n.estado === "fechado" ? dataHora(n.abertoEm) : n.estado === "aberto" ? "Abertura" : n.estado)
                : (n.estado === "fechado" ? "Fecho" : n.estado === "aberto" ? "Abertura" : n.estado)}</td>
            </tr>
          ))}
        </Tabela>
      )}
      {aCarregar && !!todas?.length && <p className="px-2 py-1 text-[11px] text-[var(--mc-fraco)]">A ler à corretora…</p>}
    </>
  )
}
