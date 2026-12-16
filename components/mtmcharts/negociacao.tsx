"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Loader2, Minus, Plus, X } from "lucide-react"
import { lucroUsd, normalizarVolume, precoDeFecho } from "@/lib/mtmfunded/simulado/matematica"
import { px, usd } from "@/components/funded/api"
import { useRascunho, type TipoOrdem } from "@/components/funded/rascunho-ordem"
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
  const mudarVolume = (v: number) => { const n = normalizarVolume(s, Math.max(s.volume_min || passo, v)); if (n != null) k.setVolume(n) }
  const erro = Object.values(k.erros).find(Boolean) ?? k.erroEnvio
  const tipos: Array<[TipoOrdem, string]> = [["mercado", "Mercado"], ["limit", "Limit"], ["stop", "Stop"]]
  const campo = "h-8 w-full min-w-0 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo)] px-2 font-mono text-[12.5px] text-[var(--mc-forte)] outline-none focus:border-[#D2A63C]"

  if (!t.podeNegociar) return <p className="p-4 text-center text-[12px] text-[var(--mc-fraco)]">Esta conta não aceita ordens (só leitura).</p>

  return (
    <div className="flex flex-col gap-2.5 p-2.5 text-[12px] text-[var(--mc-texto)]">
      {onFechar && (
        <div className="flex items-center justify-between">
          <b className="text-[13px] text-[var(--mc-forte)]">{s.symbol}</b>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="grid h-8 w-8 place-items-center rounded text-[var(--mc-fraco)] hover:bg-[var(--mc-borda)]"><X className="h-4 w-4" /></button>
        </div>
      )}
      {/* SELL | BUY com o preço vivo, como no TradingView. */}
      <div className="grid grid-cols-2 gap-1.5" translate="no">
        {(["sell", "buy"] as const).map((l) => {
          const ativo = lado === l
          const p = l === "sell" ? preco?.bid : preco?.ask
          return (
            <button key={l} type="button" onClick={() => k.set({ lado: l, visivel: true })} aria-pressed={ativo}
              className={`flex flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition-colors ${ativo
                ? l === "sell" ? "border-rose-500 bg-rose-500 text-white" : "border-sky-600 bg-sky-600 text-white"
                : "border-[var(--mc-borda)] text-[var(--mc-texto)] hover:border-[var(--mc-fraco)]"}`}>
              <span className="text-[10.5px] font-semibold uppercase opacity-80">{l === "sell" ? "Vender" : "Comprar"}</span>
              <span className="font-mono text-[14px] font-bold">{px(p, d)}</span>
            </button>
          )
        })}
      </div>

      <div role="radiogroup" aria-label="Tipo de ordem" className="grid grid-cols-3 rounded-md border border-[var(--mc-borda)] p-0.5">
        {tipos.map(([v, nome]) => (
          <button key={v} type="button" role="radio" aria-checked={k.r.tipo === v}
            onClick={() => k.set(v === "mercado" ? { tipo: v, entrada: null } : { tipo: v, entrada: k.r.entrada ?? (lado === "buy" ? preco?.ask : preco?.bid) ?? null, visivel: true })}
            className={`h-7 rounded text-[12px] font-semibold ${k.r.tipo === v ? "bg-[var(--mc-borda)] text-[var(--mc-forte)]" : "text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]"}`}>{nome}</button>
        ))}
      </div>

      {k.r.tipo !== "mercado" && (
        <label className="grid gap-1"><span className="text-[11px] text-[var(--mc-fraco)]">Preço</span>
          <input inputMode="decimal" className={campo} defaultValue={k.r.entrada ?? ""} key={`e${k.r.entrada}`} onBlur={(e) => k.definirNivel("entrada", num(e.target.value))} />
        </label>
      )}

      <label className="grid gap-1"><span className="text-[11px] text-[var(--mc-fraco)]">Volume (lotes)</span>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Menos" onClick={() => mudarVolume(k.volume - passo)} className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--mc-borda)] hover:border-[var(--mc-fraco)]"><Minus className="h-3.5 w-3.5" /></button>
          <input inputMode="decimal" aria-label="volume em lotes" className={`${campo} text-center`} defaultValue={k.volume} key={`v${k.volume}`} onBlur={(e) => { const v = num(e.target.value); if (v != null) mudarVolume(v) }} />
          <button type="button" aria-label="Mais" onClick={() => mudarVolume(k.volume + passo)} className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[var(--mc-borda)] hover:border-[var(--mc-fraco)]"><Plus className="h-3.5 w-3.5" /></button>
        </div>
      </label>

      <div className="grid grid-cols-2 gap-1.5">
        {(["sl", "tp"] as const).map((c) => (
          <label key={c} className="grid gap-1">
            <span className="flex items-center justify-between text-[11px] text-[var(--mc-fraco)]">
              {c === "sl" ? "Stop loss" : "Take profit"}
              {k[c] != null && <button type="button" onClick={() => k.definirNivel(c, null)} className="text-[10.5px] hover:text-[var(--mc-forte)]">tirar</button>}
            </span>
            <input inputMode="decimal" placeholder="—" className={campo} defaultValue={k[c] ?? ""} key={`${c}${k[c]}`} onBlur={(e) => k.definirNivel(c, num(e.target.value))} />
          </label>
        ))}
      </div>

      {/* O resumo: o que se arrisca e o que se ganha, antes de enviar. */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-[var(--mc-borda)]/40 px-2.5 py-2 font-mono text-[11.5px]" translate="no">
        <dt className="font-sans text-[var(--mc-fraco)]">Risco</dt><dd className="text-right text-rose-500">{k.resumo.risco != null ? `${usd(k.resumo.risco)} $` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Alvo</dt><dd className="text-right text-emerald-500">{k.resumo.ganho != null ? `${usd(k.resumo.ganho)} $` : "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">R:R</dt><dd className="text-right">{k.resumo.rr ?? "—"}</dd>
        <dt className="font-sans text-[var(--mc-fraco)]">Margem</dt><dd className="text-right">{k.resumo.margem != null ? `${usd(k.resumo.margem)} $` : "—"}</dd>
      </dl>

      {erro && <p className="text-[11.5px] text-rose-500">{erro}</p>}
      <button type="button" disabled={k.temErros || k.aEnviar || k.entrada == null} onClick={() => void k.enviar()}
        className={`flex h-10 items-center justify-center gap-2 rounded-md text-[13px] font-bold text-white disabled:opacity-50 ${lado === "sell" ? "bg-rose-500 hover:bg-rose-600" : "bg-sky-600 hover:bg-sky-700"}`}>
        {k.aEnviar && <Loader2 className="h-4 w-4 animate-spin" />}
        {lado === "sell" ? "Vender" : "Comprar"} {k.volume} {k.r.tipo === "mercado" ? "a mercado" : `${k.r.tipo} ${px(k.entrada, d)}`}
      </button>
      <p className="text-[10.5px] leading-snug text-[var(--mc-fraco)]">Arrasta a entrada, o SL e o TP no gráfico. Conteúdo educativo, não é consultoria financeira.</p>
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
          : sep === "historico" ? <Historico saidas={saidas} onSimbolo={onSimbolo} />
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
          <tr key={p.id} className="border-t border-[var(--mc-borda)] hover:bg-[var(--mc-borda)]/40">
            <td className="px-2 py-1 text-left"><button type="button" onClick={() => onSimbolo(p.symbol)} className="font-sans font-semibold text-[var(--mc-forte)] hover:text-[#D2A63C]">{p.symbol}</button></td>
            <td className="px-2 text-right"><Lado d={p.direcao} /></td>
            <td className="px-2 text-right">{p.volume}</td>
            <td className="px-2 text-right">{px(p.preco_entrada, d)}</td>
            <td className="px-2 text-right">{px(atual, d)}</td>
            <td className="px-2 text-right text-rose-500">{px(p.sl, d)}</td>
            <td className="px-2 text-right text-emerald-500">{px(p.tp, d)}</td>
            <td className={`px-2 text-right font-semibold ${cor(lucro)}`}>{usd(lucro)}</td>
            <td className="px-1 text-right">{t.podeNegociar && <BotaoConfirmar rotulo="Fechar posição" accao={() => t.executar("fechar", { positionId: p.id })} />}</td>
          </tr>
        ))}
      </Tabela>
    </>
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
