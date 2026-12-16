"use client"

import { useEffect, useState } from "react"
import { CandlestickChart, Keyboard, LogOut, RotateCcw, User, X } from "lucide-react"
import { DEFINICOES_OMISSAO, gravarDefinicoes, lerDefinicoes, type DefinicoesGrafico } from "@/lib/mtmcharts/definicoes"

/**
 * DEFINIÇÕES do MTM Charts (16/12, pedido do Ricardo), como o diálogo do TradingView:
 *   · Gráfico — velas (cores, contorno, pavio), grelha, mira, linha e contagem do preço, marca de
 *     água, fundo, margem à direita, segundos. Aplica-se em direto a todos os gráficos abertos.
 *   · Conta — quem está ligado, tema, e Terminar sessão.
 *   · Atalhos — o que o teclado faz.
 */
type Sep = "grafico" | "conta" | "atalhos"

export default function DefinicoesDialogo({ email, nome, tema, onTema, onSair, onFechar }: {
  email: string | null; nome: string | null
  tema: "auto" | "escuro" | "claro"; onTema: () => void
  onSair: () => void; onFechar: () => void
}) {
  const [sep, setSep] = useState<Sep>("grafico")
  const [d, setD] = useState<DefinicoesGrafico>(DEFINICOES_OMISSAO)
  useEffect(() => { setD(lerDefinicoes()) }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar() }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])
  const mudar = (p: Partial<DefinicoesGrafico>) => { const n = { ...d, ...p }; setD(n); gravarDefinicoes(n) }

  const Linha = ({ r, children }: { r: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--mc-borda)] py-2 text-sm last:border-0">
      <span className="text-[var(--mc-texto)]">{r}</span><div className="flex items-center gap-2">{children}</div>
    </div>
  )
  const Interruptor = ({ v, on }: { v: boolean; on: (v: boolean) => void }) => (
    <button type="button" role="switch" aria-checked={v} onClick={() => on(!v)}
      className={`relative h-5 w-9 rounded-full transition ${v ? "bg-[#D2A63C]" : "bg-[var(--mc-borda)]"}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${v ? "left-[18px]" : "left-0.5"}`} />
    </button>
  )
  const Cor = ({ v, on }: { v: string; on: (v: string) => void }) => (
    <input type="color" value={v || "#131722"} onChange={(e) => on(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-[var(--mc-borda)] bg-transparent" />
  )
  const SEPS: Array<[Sep, string, typeof User]> = [["grafico", "Gráfico", CandlestickChart], ["conta", "Conta", User], ["atalhos", "Atalhos", Keyboard]]

  return (
    <div className="fixed inset-0 z-[970] flex items-start justify-center bg-black/50 p-3 pt-[7dvh]" onClick={onFechar} role="dialog" aria-modal="true" aria-label="Definições">
      <div className="flex max-h-[84dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center border-b border-[var(--mc-borda)] px-4 py-2.5">
          <h2 className="text-base font-semibold text-[var(--mc-forte)]">Definições</h2>
          <button type="button" onClick={onFechar} className="ml-auto rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex shrink-0 gap-1 border-b border-[var(--mc-borda)] p-2 md:w-44 md:flex-col md:border-b-0 md:border-r">
            {SEPS.map(([k, r, I]) => (
              <button key={k} type="button" onClick={() => setSep(k)}
                className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm ${sep === k ? "bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
                <I className="h-4 w-4" />{r}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
            {sep === "grafico" && (
              <>
                <p className="pt-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Velas</p>
                <Linha r="Cor a subir / a descer"><Cor v={d.sobe} on={(v) => mudar({ sobe: v })} /><Cor v={d.desce} on={(v) => mudar({ desce: v })} /></Linha>
                <Linha r="Contorno"><Interruptor v={d.contorno} on={(v) => mudar({ contorno: v })} /></Linha>
                <Linha r="Pavio"><Interruptor v={d.pavio} on={(v) => mudar({ pavio: v })} /></Linha>
                <p className="pt-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Aspeto</p>
                <Linha r="Fundo">
                  <Cor v={d.fundo} on={(v) => mudar({ fundo: v })} />
                  {d.fundo && <button type="button" onClick={() => mudar({ fundo: "" })} className="text-xs text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">do tema</button>}
                </Linha>
                <Linha r="Grelha vertical"><Interruptor v={d.grelhaV} on={(v) => mudar({ grelhaV: v })} /></Linha>
                <Linha r="Grelha horizontal"><Interruptor v={d.grelhaH} on={(v) => mudar({ grelhaH: v })} /></Linha>
                <Linha r="Marca de água do símbolo"><Interruptor v={d.marcaAgua} on={(v) => mudar({ marcaAgua: v })} /></Linha>
                <Linha r="Mira">
                  <select value={d.mira} onChange={(e) => mudar({ mira: Number(e.target.value) as DefinicoesGrafico["mira"] })}
                    className="h-8 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-sm">
                    <option value={0}>Normal</option><option value={1}>Íman (cola no OHLC)</option><option value={3}>Íman forte</option><option value={2}>Livre</option>
                  </select>
                </Linha>
                <p className="pt-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Escalas e tempo</p>
                <Linha r="Linha do último preço"><Interruptor v={d.linhaPreco} on={(v) => mudar({ linhaPreco: v })} /></Linha>
                <Linha r="Contagem para o fecho da vela"><Interruptor v={d.contagem} on={(v) => mudar({ contagem: v })} /></Linha>
                <Linha r="Margem à direita (barras)">
                  <input type="number" min={0} max={100} value={d.margemDireita} onChange={(e) => mudar({ margemDireita: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                    className="h-8 w-20 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-sm tabular-nums" />
                </Linha>
                <Linha r="Segundos no eixo do tempo"><Interruptor v={d.segundos} on={(v) => mudar({ segundos: v })} /></Linha>
                <button type="button" onClick={() => mudar(DEFINICOES_OMISSAO)} className="mt-3 flex items-center gap-1.5 text-xs text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
                  <RotateCcw className="h-3.5 w-3.5" /> Repor as definições de origem
                </button>
              </>
            )}
            {sep === "conta" && (
              <>
                <div className="flex items-center gap-3 py-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-[#D2A63C] text-lg font-bold text-black">{(nome || email || "?").slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--mc-forte)]">{nome || "A tua conta"}</p>
                    <p className="truncate text-xs text-[var(--mc-fraco)]">{email}</p>
                  </div>
                </div>
                <Linha r="Tema">
                  <button type="button" onClick={onTema} className="rounded border border-[var(--mc-borda)] px-2.5 py-1 text-sm">
                    {tema === "auto" ? "Automático" : tema === "claro" ? "Claro" : "Escuro"}
                  </button>
                </Linha>
                <Linha r="Desenhos, listas, layouts e definições"><span className="text-xs text-[var(--mc-fraco)]">guardados na tua conta</span></Linha>
                <button type="button" onClick={onSair} className="mt-4 flex items-center gap-2 rounded-md border border-red-500/40 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10">
                  <LogOut className="h-4 w-4" /> Terminar sessão
                </button>
              </>
            )}
            {sep === "atalhos" && (
              <div className="py-1 text-sm">
                {[
                  ["Escrever letras", "Pesquisar símbolo"], ["/", "Indicadores"], ["Alt + A", "Novo alerta"], ["↑ / ↓ na lista", "Símbolo anterior / seguinte"],
                  ["Ctrl + Z", "Desfazer desenho"], ["Delete", "Apagar o desenho escolhido"], ["Esc", "Cancelar a ferramenta / fechar"], ["Shift (a desenhar)", "Linha reta"],
                ].map(([k, o]) => (
                  <div key={k} className="flex items-center justify-between border-b border-[var(--mc-borda)] py-2 last:border-0">
                    <span className="text-[var(--mc-texto)]">{o}</span><kbd className="rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 py-0.5 text-xs">{k}</kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
