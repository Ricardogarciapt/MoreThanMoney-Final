"use client"

import { memo, useState } from "react"
import { ArrowLeftRight, Loader2, Pencil, X } from "lucide-react"
import { usd, type SimboloFicha } from "@/components/funded/api"
import { GestaoAutoCorretora, type EstadoGestaoCorretora } from "@/components/funded/gestao-auto"
import type { PedidoGestao } from "@/lib/mtmfunded/simulado/gestao-auto"
import type { MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import type { OrdemWT, PosicaoWT } from "@/lib/webtrader/corretoras/tipos"
import { volumeParcial } from "@/lib/webtrader/lote"
import type { FiltroLoteReal } from "@/lib/webtrader/lote-real"
import { lucroAoVivo, type Calibracao } from "./pnl-ao-vivo"
import { AccaoCancelada } from "@/components/funded/um-clique"

/**
 * POSIÇÕES E PENDENTES DAS CONTAS REAIS (MT5/MT4, TradeLocker) EM CARTÕES — 11/12, decisão do Ricardo:
 * «cartões iguais às Funded». Substitui a tabela de 640 px que no telemóvel obrigava a deslizar para
 * o lado e escondia o botão de fechar. Mesmo desenho da lista das contas MTM Funded (lista-posicoes):
 *  · barra de lote: Flutuante, Fechar todas / Ganhadoras / Perdedoras / do símbolo;
 *  · por posição: SL/TP (apagar = tirar, só MT5/MT4), gestão automática do servidor, inverter,
 *    fecho parcial 25/50/75 % já ao lote da corretora, fechar;
 *  · pendentes: mover preço/SL/TP, cancelar, cancelar todas.
 * Tudo o que mexe na conta sai por `onAccao` (aceite da conta real + confirmação num clique).
 */

export type AccaoReal = (descricao: string, acao: string, corpo: Record<string, unknown>, confirmar?: boolean) => Promise<unknown>

const passosDe = (f?: SimboloFicha | null) => ({ volume_min: f?.volume_min ?? 0.01, volume_step: f?.volume_step ?? 0.01 })
const px = (v: number | null | undefined, d: number) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(d))
const numero = (t: string) => { const v = t.trim() === "" ? null : Number(t.replace(",", ".")); return v != null && Number.isFinite(v) ? v : null }

export function CartoesPosicoes({ posicoes, fichas, digitosPadrao, podeNegociar, removeNiveis, mapa, gestaoAuto, vivos, calibracoes, directo, simboloAtual, denso, onAccao, onGestaoAuto, onSelecionar }: {
  posicoes: PosicaoWT[]
  fichas: Record<string, SimboloFicha>
  digitosPadrao: number
  podeNegociar: boolean
  /** true = apagar o campo tira o SL/TP (MT5/MT4). */
  removeNiveis: boolean
  mapa: MapaPrecos
  gestaoAuto: EstadoGestaoCorretora[]
  vivos: Record<string, { bid: number; ask: number; fresco: boolean }>
  calibracoes: Record<string, Calibracao>
  directo: boolean
  simboloAtual: string | null
  denso: boolean
  onAccao: AccaoReal
  onGestaoAuto: (p: PosicaoWT, descricao: string, pedido: PedidoGestao, confirmar: boolean) => Promise<unknown>
  onSelecionar: (symbol: string) => void
}) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [edicao, setEdicao] = useState<{ id: string; modo: "sltp" | "parcial" } | null>(null)

  const correr = async (descricao: string, acao: string, corpo: Record<string, unknown>, confirmar = true) => {
    setOcupado(true); setErro(null)
    try {
      await onAccao(descricao, acao, corpo, confirmar)
      setEdicao(null)
    } catch (e) {
      if (!(e instanceof AccaoCancelada)) setErro((e as Error)?.message ?? "erro")
    } finally { setOcupado(false) }
  }
  const lucroDe = (p: PosicaoWT) => (directo ? p.lucro : lucroAoVivo(p, vivos[p.symbol], calibracoes[p.id]).valor)
  const total = posicoes.reduce((a, p) => a + (lucroDe(p) ?? 0), 0)
  const lote = (filtro: FiltroLoteReal, nome: string) =>
    correr(`Fechar ${nome}`, "fechar_lote", { filtro, symbol: filtro === "simbolo" ? simboloAtual : undefined })

  return (
    <div>
      {podeNegociar && posicoes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-b border-white/5 px-2 py-1.5">
          <span className={`mr-auto font-mono text-[12px] ${total >= 0 ? "text-emerald-300" : "text-rose-300"}`}><span>Flutuante</span> <span translate="no" className="notranslate">{`${usd(total)} $`}</span></span>
          <BotaoLote disabled={ocupado} onClick={() => lote("todas", `as ${posicoes.length} posições`)}>Fechar todas</BotaoLote>
          <BotaoLote disabled={ocupado} onClick={() => lote("ganhadoras", "as ganhadoras")}>Ganhadoras</BotaoLote>
          <BotaoLote disabled={ocupado} onClick={() => lote("perdedoras", "as perdedoras")}>Perdedoras</BotaoLote>
          {simboloAtual && posicoes.some((x) => x.symbol === simboloAtual) && (
            <BotaoLote disabled={ocupado} onClick={() => lote("simbolo", `as de ${simboloAtual}`)}>{simboloAtual}</BotaoLote>
          )}
        </div>
      )}
      {erro && <p className="px-3 py-1 text-[11px] text-rose-300">{erro}</p>}
      {!posicoes.length && <p className="p-4 text-center text-[12px] text-zinc-500">Sem posições abertas.</p>}
      {posicoes.map((p) => {
        const f = fichas[p.symbol]
        const d = f?.digits ?? digitosPadrao
        const precoFecho = mapa[p.symbol] ? (p.direcao === "buy" ? mapa[p.symbol].bid : mapa[p.symbol].ask) : p.precoAtual
        return (
          <CartaoPosicao key={p.id} p={p} d={d} ficha={f ?? null} lucro={lucroDe(p)} precoFecho={precoFecho} podeNegociar={podeNegociar}
            removeNiveis={removeNiveis} denso={denso} ocupado={ocupado} edicao={edicao?.id === p.id ? edicao.modo : null}
            gestao={gestaoAuto.find((g) => g.position_id === p.id) ?? null}
            onEditar={(modo) => { setErro(null); setEdicao(modo ? { id: p.id, modo } : null) }}
            onSelecionar={() => onSelecionar(p.symbol)} correr={correr}
            onGestaoAuto={(descricao, pedido, confirmar) => onGestaoAuto(p, descricao, pedido, confirmar)} />
        )
      })}
    </div>
  )
}

type Correr = (descricao: string, acao: string, corpo: Record<string, unknown>, confirmar?: boolean) => Promise<void>

const CartaoPosicao = memo(function CartaoPosicao({ p, d, ficha, lucro, precoFecho, podeNegociar, removeNiveis, denso, ocupado, edicao, gestao, onEditar, onSelecionar, correr, onGestaoAuto }: {
  p: PosicaoWT; d: number; ficha: SimboloFicha | null; lucro: number | null; precoFecho: number | null
  podeNegociar: boolean; removeNiveis: boolean; denso: boolean; ocupado: boolean
  edicao: "sltp" | "parcial" | null; gestao: EstadoGestaoCorretora | null
  onEditar: (m: "sltp" | "parcial" | null) => void
  onSelecionar: () => void
  correr: Correr
  onGestaoAuto: (descricao: string, pedido: PedidoGestao, confirmar: boolean) => Promise<unknown>
}) {
  const nome = `${p.simboloCorretora} ${p.volume}`
  const auto = podeNegociar ? (
    <GestaoAutoCorretora pos={p} digits={d} preco={precoFecho} estado={gestao} ocupado={ocupado} onGuardar={onGestaoAuto} />
  ) : null
  return (
    <div className={`border-t border-white/5 px-3 ${denso ? "py-1.5 text-[12px]" : "py-2.5 text-[12.5px]"}`}>
      <div className="flex items-center gap-2">
        <button className="min-w-0 flex-1 text-left" onClick={onSelecionar}>
          <p className="truncate">
            <Lado d={p.direcao} /> <b className="text-white">{p.symbol}</b> {p.volume}
            <span translate="no" className="notranslate ml-1.5 font-mono text-zinc-400">{px(p.precoEntrada, d)} → {px(precoFecho, d)}</span>
          </p>
          <p translate="no" className="notranslate truncate text-[10.5px] text-zinc-500">
            {`SL ${px(p.sl, d)} · TP ${px(p.tp, d)}`}{p.simboloCorretora !== p.symbol ? ` · ${p.simboloCorretora}` : ""}
          </p>
        </button>
        <span translate="no" className={`notranslate shrink-0 font-mono font-semibold ${denso ? "text-[13px]" : "text-[14px]"} ${lucro == null ? "text-zinc-500" : lucro >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{usd(lucro)}</span>
        {podeNegociar && (
          <div className="flex shrink-0 items-center gap-0.5">
            {auto && <div className="mr-1 hidden sm:flex">{auto}</div>}
            <IconeAccao grande={!denso} rotulo="SL/TP" ativo={edicao === "sltp"} onClick={() => onEditar(edicao === "sltp" ? null : "sltp")}><Pencil className="h-3.5 w-3.5" /></IconeAccao>
            <IconeAccao grande={!denso} rotulo="Inverter" disabled={ocupado} onClick={() => correr(`Inverter ${nome} (fecha e abre ${p.direcao === "buy" ? "venda" : "compra"} ${p.volume})`, "inverter", { positionId: p.id })}><ArrowLeftRight className="h-3.5 w-3.5" /></IconeAccao>
            <button type="button" aria-label="Fecho parcial (só reduz)" title="Fecho parcial (só reduz)" aria-pressed={edicao === "parcial"} onClick={() => onEditar(edicao === "parcial" ? null : "parcial")}
              className={`grid place-items-center rounded-md text-[12px] ${denso ? "h-7 w-7" : "h-10 w-9"} ${edicao === "parcial" ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"}`}>½</button>
            <IconeAccao grande={!denso} rotulo="Fechar" perigo disabled={ocupado} onClick={() => correr(`Fechar ${nome}`, "fechar", { positionId: p.id })}><X className="h-3.5 w-3.5" /></IconeAccao>
          </div>
        )}
      </div>
      {/* No telemóvel a gestão automática vai para uma linha própria (a de cima já está cheia). */}
      {auto && <div className="mt-1.5 flex justify-end sm:hidden">{auto}</div>}
      {edicao === "sltp" && (
        <EditorNiveis atual={{ sl: p.sl, tp: p.tp }} removeNiveis={removeNiveis} ocupado={ocupado} onFechar={() => onEditar(null)}
          onGuardar={(sl, tp, remover) => correr(remover.sl ? `Tirar o SL de ${p.symbol}` : remover.tp ? `Tirar o TP de ${p.symbol}` : `SL/TP de ${p.symbol}`, "modificar",
            { alvo: "posicao", id: p.id, sl, tp, ...(remover.sl ? { removerSl: true } : {}), ...(remover.tp ? { removerTp: true } : {}) }, false)} />
      )}
      {edicao === "parcial" && <EditorParcial p={p} ficha={ficha} ocupado={ocupado} correr={correr} onFechar={() => onEditar(null)} />}
    </div>
  )
})

function EditorNiveis({ atual, removeNiveis, ocupado, onGuardar, onFechar, comPreco }: {
  atual: { sl: number | null; tp: number | null; preco?: number | null }
  removeNiveis: boolean; ocupado: boolean; onFechar: () => void
  onGuardar: (sl: number | null, tp: number | null, remover: { sl: boolean; tp: boolean }, preco: number | null) => void
  comPreco?: boolean
}) {
  const [sl, setSl] = useState(atual.sl == null ? "" : String(atual.sl))
  const [tp, setTp] = useState(atual.tp == null ? "" : String(atual.tp))
  const [preco, setPreco] = useState(atual.preco == null ? "" : String(atual.preco))
  const vSl = numero(sl), vTp = numero(tp)
  // Campo apagado num nível que existia = tirar (só onde a plataforma o deixa).
  const remover = { sl: removeNiveis && vSl == null && atual.sl != null, tp: removeNiveis && vTp == null && atual.tp != null }
  return (
    <Caixa onFechar={onFechar}>
      <div className={`grid gap-2 ${comPreco ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-[1fr_1fr_auto]"}`}>
        {comPreco && <input inputMode="decimal" aria-label="preço da ordem" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="Preço" className="h-8 min-w-0 rounded-md border border-white/15 bg-black px-2 font-mono text-white" />}
        <input inputMode="decimal" aria-label="stop loss" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="SL" className="h-8 min-w-0 rounded-md border border-rose-500/30 bg-black px-2 font-mono text-white" />
        <input inputMode="decimal" aria-label="take profit" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="TP" className="h-8 min-w-0 rounded-md border border-emerald-500/30 bg-black px-2 font-mono text-white" />
        <button disabled={ocupado} onClick={() => onGuardar(vSl, vTp, remover, numero(preco))} className="rounded-md bg-[#D2A63C] px-3 font-bold text-black disabled:opacity-40">
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
        </button>
      </div>
      <p className="mt-1 text-[10px] text-zinc-500">{removeNiveis ? "Apaga um campo para tirar esse nível." : "Nesta plataforma o SL/TP só se move, não se tira."}</p>
    </Caixa>
  )
}

function EditorParcial({ p, ficha, ocupado, correr, onFechar }: { p: PosicaoWT; ficha: SimboloFicha | null; ocupado: boolean; correr: Correr; onFechar: () => void }) {
  const [v, setV] = useState("")
  // Para baixo ao passo da corretora (o servidor volta a acertar antes de enviar).
  const escolhas = [25, 50, 75].map((pct) => ({ pct, x: volumeParcial(p.volume, pct, passosDe(ficha)) })).filter((e): e is { pct: number; x: number } => e.x != null)
  const n = numero(v)
  return (
    <Caixa onFechar={onFechar}>
      <div className="flex flex-wrap items-center gap-1.5">
        {escolhas.map(({ pct, x }) => <button key={pct} type="button" onClick={() => setV(String(x))} className="min-h-[32px] rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-300">{pct}% · {x}</button>)}
        <input inputMode="decimal" aria-label="volume a fechar" value={v} onChange={(e) => setV(e.target.value)} placeholder={`lotes (< ${p.volume})`} className="h-8 w-28 rounded-md border border-white/10 bg-black px-2 font-mono text-white" />
        <button disabled={ocupado || n == null || !(n > 0) || n >= p.volume} onClick={() => correr(`Reduzir ${p.simboloCorretora} em ${n}`, "fechar", { positionId: p.id, volume: n }, false)} className="rounded-md bg-rose-500 px-3 py-1 font-bold text-white disabled:opacity-40">
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : "Reduzir"}
        </button>
      </div>
      <p className="mt-1 text-[10px] text-zinc-500">Só reduz a posição, nunca abre o lado contrário. O resto mantém SL e TP.</p>
    </Caixa>
  )
}

export function CartoesOrdens({ ordens, fichas, digitosPadrao, podeNegociar, removeNiveis, denso, onAccao }: {
  ordens: OrdemWT[]; fichas: Record<string, SimboloFicha>; digitosPadrao: number; podeNegociar: boolean; removeNiveis: boolean; denso: boolean
  onAccao: AccaoReal
}) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aEditar, setAEditar] = useState<string | null>(null)
  const correr = async (descricao: string, acao: string, corpo: Record<string, unknown>, confirmar = true) => {
    setOcupado(true); setErro(null)
    try { await onAccao(descricao, acao, corpo, confirmar); setAEditar(null) } catch (e) {
      if (!(e instanceof AccaoCancelada)) setErro((e as Error)?.message ?? "erro")
    } finally { setOcupado(false) }
  }
  return (
    <div>
      {podeNegociar && ordens.length > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-1 border-b border-white/5 px-2 py-1.5">
          <BotaoLote disabled={ocupado} onClick={() => correr(`Cancelar as ${ordens.length} pendentes`, "cancelar_todas", {})}>Cancelar todas</BotaoLote>
        </div>
      )}
      {erro && <p className="px-3 py-1 text-[11px] text-rose-300">{erro}</p>}
      {!ordens.length && <p className="p-4 text-center text-[12px] text-zinc-500">Sem ordens pendentes.</p>}
      {ordens.map((o) => {
        const d = fichas[o.symbol]?.digits ?? digitosPadrao
        const editavel = podeNegociar && o.tipo !== "stop_limit"
        return (
          <div key={o.id} className={`border-t border-white/5 px-3 ${denso ? "py-1.5 text-[12px]" : "py-2.5 text-[12.5px]"}`}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <Lado d={o.direcao} /> <b className="text-white">{o.symbol}</b> {o.volume}
                  <span className="ml-1.5 text-zinc-400">{o.tipo === "stop_limit" ? "stop limit" : o.tipo}</span>
                  <span translate="no" className="notranslate ml-1.5 font-mono text-zinc-300">@ {px(o.preco, d)}{o.tipo === "stop_limit" && o.precoLimite != null ? ` → ${px(o.precoLimite, d)}` : ""}</span>
                </p>
                <p translate="no" className="notranslate truncate text-[10.5px] text-zinc-500">{`SL ${px(o.sl, d)} · TP ${px(o.tp, d)}`}</p>
              </div>
              {editavel && <IconeAccao grande={!denso} rotulo="Mover" ativo={aEditar === o.id} onClick={() => setAEditar(aEditar === o.id ? null : o.id)}><Pencil className="h-3.5 w-3.5" /></IconeAccao>}
              {podeNegociar && <button type="button" disabled={ocupado} onClick={() => correr(`Cancelar ${o.tipo} ${o.simboloCorretora}`, "cancelar", { orderId: o.id })}
                className={`rounded-md border border-white/10 text-[11px] text-zinc-300 hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40 ${denso ? "px-2 py-1" : "min-h-[40px] px-3"}`}>Cancelar</button>}
            </div>
            {aEditar === o.id && (
              <EditorNiveis comPreco atual={{ sl: o.sl, tp: o.tp, preco: o.preco }} removeNiveis={removeNiveis} ocupado={ocupado} onFechar={() => setAEditar(null)}
                onGuardar={(sl, tp, remover, preco) => correr(`Mover ${o.tipo} ${o.simboloCorretora}`, "modificar",
                  { alvo: "ordem", id: o.id, preco: preco ?? o.preco, sl, tp, ...(remover.sl ? { removerSl: true } : {}), ...(remover.tp ? { removerTp: true } : {}) }, false)} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── peças (as mesmas da lista das contas MTM Funded) ──
function Lado({ d }: { d: string }) {
  return <span className={`font-semibold ${d === "buy" ? "text-emerald-400" : "text-rose-400"}`}>{d === "buy" ? "BUY" : "SELL"}</span>
}
function IconeAccao({ rotulo, onClick, children, disabled, perigo, ativo, grande }: { rotulo: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; perigo?: boolean; ativo?: boolean; grande?: boolean }) {
  return (
    <button type="button" aria-label={rotulo} title={rotulo} disabled={disabled} onClick={onClick}
      className={`grid place-items-center rounded-md disabled:opacity-40 ${grande ? "h-10 w-9" : "h-7 w-7"} ${ativo ? "bg-white/10 text-white" : perigo ? "text-rose-400 hover:bg-rose-500/15" : "text-zinc-400 hover:bg-white/10 hover:text-white"}`}>
      {children}
    </button>
  )
}
function BotaoLote({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button disabled={disabled} onClick={onClick} className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-300 hover:border-rose-500/40 hover:text-rose-200 disabled:opacity-40">{children}</button>
}
function Caixa({ children, onFechar }: { children: React.ReactNode; onFechar: () => void }) {
  return (
    <div className="relative mt-2 rounded-lg border border-white/10 bg-black/40 p-2 pr-9">
      <button type="button" aria-label="fechar" onClick={onFechar} className="absolute right-0 top-0 grid h-8 w-8 place-items-center text-zinc-500 hover:text-white"><X className="h-3.5 w-3.5" /></button>
      {children}
    </div>
  )
}
