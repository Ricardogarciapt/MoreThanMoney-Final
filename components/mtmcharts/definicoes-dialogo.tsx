"use client"

import { SeletorCor } from "@/components/funded/seletor-cor"
import { useEffect, useRef, useState } from "react"
import { Activity, Bell, CandlestickChart, Keyboard, LogOut, Paintbrush, RotateCcw, Ruler, SlidersHorizontal, TrendingUp, User, X } from "lucide-react"
import { MODOS_HISTORICO } from "@/components/funded/grafico-tipos"
import { useUmCliqueRemoto } from "@/components/funded/um-clique"
import { aplicarModelo, DEFINICOES_OMISSAO, FUSOS, gravarDefinicoes, gravarModelosDefinicoes, lerDefinicoes, lerModelosDefinicoes, type DefinicoesGrafico } from "@/lib/mtmcharts/definicoes"

/**
 * DEFINIÇÕES do MTM Charts (16/12, pedido do Ricardo), como o diálogo do TradingView:
 *   · Gráfico — velas (cores, contorno, pavio), grelha, mira, linha e contagem do preço, marca de
 *     água, fundo, margem à direita, segundos. Aplica-se em direto a todos os gráficos abertos.
 *   · Conta — quem está ligado, tema, e Terminar sessão.
 *   · Atalhos — o que o teclado faz.
 */
type Sep = "simbolo" | "estado" | "escalas" | "tela" | "negociacao" | "alertas" | "orderflow" | "conta" | "atalhos"
const GRAFICO: Sep[] = ["simbolo", "estado", "escalas", "tela", "negociacao", "alertas", "orderflow"]

// Peças do diálogo FORA do componente (16/12): definidas lá dentro eram um componente novo a cada
// render, e cada mudança remontava o controlo — o seletor de cor abria e fechava logo.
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
  <SeletorCor valor={v || "#131722"} onCor={on} tamanho={24} alinhar="dir" />
)
const T = ({ children }: { children: React.ReactNode }) => <p className="pt-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)] first:pt-1">{children}</p>
const Sel = ({ v, on, op }: { v: string; on: (v: string) => void; op: Array<[string, string]> }) => (
  <select value={v} onChange={(e) => on(e.target.value)} className="h-8 max-w-[200px] rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-sm">
    {op.map(([k, r]) => <option key={k} value={k}>{r}</option>)}
  </select>
)
const Num = ({ v, max, on }: { v: number; max: number; on: (v: number) => void }) => (
  <input type="number" min={0} max={max} value={v} onChange={(e) => on(Math.max(0, Math.min(max, Number(e.target.value) || 0)))}
    className="h-8 w-20 rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-sm tabular-nums" />
)
const Limpar = ({ on }: { on: () => void }) => <button type="button" onClick={on} className="text-xs text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">do tema</button>

export default function DefinicoesDialogo({ email, nome, tema, onTema, onSair, onFechar, separadorInicial }: {
  email: string | null; nome: string | null
  tema: "auto" | "escuro" | "claro"; onTema: () => void
  onSair: () => void; onFechar: () => void
  /** De onde se abriu (o menu da escala abre «escalas»). */
  separadorInicial?: string
}) {
  const [sep, setSep] = useState<Sep>(() => {
    const m: Record<string, Sep> = { grafico: "simbolo", escalas: "escalas", tela: "tela", conta: "conta", alertas: "alertas", negociacao: "negociacao", orderflow: "orderflow" }
    return m[separadorInicial ?? ""] ?? "simbolo"
  })
  const toqueSep = useRef<{ k: Sep; x: number; y: number } | null>(null)
  const [d, setD] = useState<DefinicoesGrafico>(DEFINICOES_OMISSAO)
  useEffect(() => { setD(lerDefinicoes()) }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar() }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])
  const umClique = useUmCliqueRemoto()
  const mudar = (p: Partial<DefinicoesGrafico>) => { const n = { ...d, ...p }; setD(n); gravarDefinicoes(n) }

  const SEPS: Array<[Sep, string, typeof User]> = [
    ["simbolo", "Símbolo", CandlestickChart], ["estado", "Linha de estado", SlidersHorizontal], ["escalas", "Escalas e linhas", Ruler],
    ["tela", "Aparência", Paintbrush], ["negociacao", "Negociação", TrendingUp], ["alertas", "Alertas", Bell], ["orderflow", "Orderflow e previsões", Activity], ["conta", "Conta", User], ["atalhos", "Atalhos", Keyboard],
  ]

  return (
    <div className="fixed inset-0 z-[970] flex items-start justify-center bg-black/50 p-3 pt-[7dvh]" onClick={onFechar} role="dialog" aria-modal="true" aria-label="Definições">
      <div style={{ touchAction: "manipulation" }} className="flex max-h-[84dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] text-[var(--mc-texto)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center border-b border-[var(--mc-borda)] px-4 py-2.5">
          <h2 className="text-base font-semibold text-[var(--mc-forte)]">Definições</h2>
          <button type="button" onClick={onFechar} className="ml-auto rounded p-1 text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--mc-borda)] p-2 md:w-48 md:flex-col md:border-b-0 md:border-r">
            {SEPS.map(([k, r, I]) => (
              <button key={k} type="button" onClick={() => setSep(k)}
                // iPhone: o Safari às vezes engole o click (só aplica o hover) quando a página mexe no DOM
                // durante o toque (preços ao vivo) — o pointerup muda de separador na mesma.
                onPointerDown={(e) => { toqueSep.current = { k, x: e.clientX, y: e.clientY } }}
                onPointerUp={(e) => {
                  const t = toqueSep.current; toqueSep.current = null
                  if (e.pointerType !== "mouse" && t?.k === k && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 10) setSep(k)
                }}
                className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm ${sep === k ? "bg-[#D2A63C]/15 text-[var(--mc-ouro)]" : "text-[var(--mc-texto)] hover:bg-[var(--mc-hover)]"}`}>
                <I className="h-4 w-4" />{r}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
            {sep === "simbolo" && (
              <>
                <T>Velas</T>
                <Linha r="Corpo"><Interruptor v={d.corpo} on={(v) => mudar({ corpo: v })} /><Cor v={d.sobe} on={(v) => mudar({ sobe: v })} /><Cor v={d.desce} on={(v) => mudar({ desce: v })} /></Linha>
                <Linha r="Contorno"><Interruptor v={d.contorno} on={(v) => mudar({ contorno: v })} /><Cor v={d.contornoSobe || d.sobe} on={(v) => mudar({ contornoSobe: v })} /><Cor v={d.contornoDesce || d.desce} on={(v) => mudar({ contornoDesce: v })} /></Linha>
                <Linha r="Pavio"><Interruptor v={d.pavio} on={(v) => mudar({ pavio: v })} /><Cor v={d.pavioSobe || d.sobe} on={(v) => mudar({ pavioSobe: v })} /><Cor v={d.pavioDesce || d.desce} on={(v) => mudar({ pavioDesce: v })} /></Linha>
                <T>Dados</T>
                <Linha r="Precisão">
                  <Sel v={d.precisao} on={(v) => mudar({ precisao: v as DefinicoesGrafico["precisao"] })} op={[["", "Do símbolo"], ...["0", "1", "2", "3", "4", "5", "6", "7", "8"].map((n) => [n, n === "0" ? "1" : `1/${10 ** Number(n)}`] as [string, string])]} />
                </Linha>
                <Linha r="Fuso horário"><Sel v={d.fuso} on={(v) => mudar({ fuso: v })} op={FUSOS} /></Linha>
              </>
            )}
            {sep === "estado" && (
              <>
                <T>Símbolo</T>
                <Linha r="Legenda (símbolo, O/H/L/C)"><Interruptor v={d.legenda} on={(v) => mudar({ legenda: v })} /></Linha>
                <Linha r="Variação da vela"><Interruptor v={d.legendaVariacao} on={(v) => mudar({ legendaVariacao: v })} /></Linha>
                <Linha r="Botões de compra e venda"><Interruptor v={d.botoesCompraVenda} on={(v) => mudar({ botoesCompraVenda: v })} /></Linha>
              </>
            )}
            {sep === "escalas" && (
              <>
                <T>Etiquetas e linhas</T>
                <Linha r="Linha do último preço"><Interruptor v={d.linhaPreco} on={(v) => mudar({ linhaPreco: v })} /></Linha>
                <Linha r="Contagem para o fecho da vela"><Interruptor v={d.contagem} on={(v) => mudar({ contagem: v })} /></Linha>
                <Linha r="Fecho do dia anterior"><Interruptor v={d.fechoAnterior} on={(v) => mudar({ fechoAnterior: v })} /></Linha>
                <Linha r="Máximo e mínimo visíveis"><Interruptor v={d.maxMinVisiveis} on={(v) => mudar({ maxMinVisiveis: v })} /></Linha>
                <T>Eixo do tempo</T>
                <Linha r="Dia da semana nas etiquetas"><Interruptor v={d.diaDaSemana} on={(v) => mudar({ diaDaSemana: v })} /></Linha>
                <Linha r="Formato das horas"><Sel v={d.formatoHoras} on={(v) => mudar({ formatoHoras: v as "24" | "12" })} op={[["24", "24 horas"], ["12", "12 horas (AM/PM)"]]} /></Linha>
                <Linha r="Segundos"><Interruptor v={d.segundos} on={(v) => mudar({ segundos: v })} /></Linha>
              </>
            )}
            {sep === "tela" && (
              <>
                <T>Estilo do gráfico</T>
                <Linha r="Fundo">
                  <Sel v={d.fundo2 ? "g" : "s"} on={(v) => mudar({ fundo2: v === "g" ? (d.fundo2 || "#000000") : "", fundo: d.fundo || "#131722" })} op={[["s", "Sólido"], ["g", "Gradiente"]]} />
                  <Cor v={d.fundo} on={(v) => mudar({ fundo: v })} />
                  {d.fundo2 && <Cor v={d.fundo2} on={(v) => mudar({ fundo2: v })} />}
                  {d.fundo && <Limpar on={() => mudar({ fundo: "", fundo2: "" })} />}
                </Linha>
                <Linha r="Grelha vertical / horizontal"><Interruptor v={d.grelhaV} on={(v) => mudar({ grelhaV: v })} /><Interruptor v={d.grelhaH} on={(v) => mudar({ grelhaH: v })} /></Linha>
                <Linha r="Cor da grelha"><Cor v={d.corGrelha} on={(v) => mudar({ corGrelha: v })} />{d.corGrelha && <Limpar on={() => mudar({ corGrelha: "" })} />}</Linha>
                <Linha r="Linhas da mira">
                  <Sel v={String(d.estiloMira)} on={(v) => mudar({ estiloMira: Number(v) as DefinicoesGrafico["estiloMira"] })} op={[["0", "Contínua"], ["1", "Pontilhada"], ["2", "Tracejada"], ["3", "Tracejado largo"], ["4", "Pontos espaçados"]]} />
                  <Cor v={d.corMira} on={(v) => mudar({ corMira: v })} />{d.corMira && <Limpar on={() => mudar({ corMira: "" })} />}
                </Linha>
                <Linha r="Comportamento da mira">
                  <Sel v={String(d.mira)} on={(v) => mudar({ mira: Number(v) as DefinicoesGrafico["mira"] })} op={[["0", "Normal"], ["1", "Íman (cola no OHLC)"], ["3", "Íman forte"], ["2", "Livre"]]} />
                </Linha>
                <Linha r="Marca de água do símbolo"><Interruptor v={d.marcaAgua} on={(v) => mudar({ marcaAgua: v })} /></Linha>
                <T>Escalas</T>
                <Linha r="Texto"><Cor v={d.corTexto} on={(v) => mudar({ corTexto: v })} />{d.corTexto && <Limpar on={() => mudar({ corTexto: "" })} />}
                  <Sel v={String(d.tamanhoTexto)} on={(v) => mudar({ tamanhoTexto: Number(v) })} op={[10, 11, 12, 13, 14, 16].map((n) => [String(n), String(n)] as [string, string])} />
                </Linha>
                <T>Margens</T>
                <Linha r="Topo (%)"><Num v={d.margemTopo} max={50} on={(v) => mudar({ margemTopo: v })} /></Linha>
                <Linha r="Base (%)"><Num v={d.margemBaixo} max={50} on={(v) => mudar({ margemBaixo: v })} /></Linha>
                <Linha r="Direita (barras)"><Num v={d.margemDireita} max={100} on={(v) => mudar({ margemDireita: v })} /></Linha>
              </>
            )}
            {sep === "negociacao" && (
              <>
                <T>Geral</T>
                <Linha r="Botões de compra e venda"><Interruptor v={d.botoesCompraVenda} on={(v) => mudar({ botoesCompraVenda: v })} /></Linha>
                <Linha r="Posições e ordens no gráfico"><Interruptor v={d.posicoesOrdens} on={(v) => mudar({ posicoesOrdens: v })} /></Linha>
                <T>Histórico de negociação</T>
                <Linha r="Mostrar o histórico no gráfico"><Interruptor v={d.historicoNegociacao} on={(v) => mudar({ historicoNegociacao: v })} /></Linha>
                {d.historicoNegociacao && (
                  <Linha r="Nas saídas, mostrar"><Sel v={d.historicoModo} on={(v) => mudar({ historicoModo: v as DefinicoesGrafico["historicoModo"] })} op={MODOS_HISTORICO} /></Linha>
                )}
                {/* One Click Trading (22/12, Ricardo), como nas definições de trading do MT5: liga-se aqui na conta aberta. */}
                <T>Negociação num clique (One Click Trading)</T>
                {umClique.estado && !umClique.estado.investor ? (
                  <>
                    <Linha r="Ligar a negociação num clique"><Interruptor v={umClique.estado.ligado} on={(v) => (v ? umClique.ligar() : umClique.desligar())} /></Linha>
                    <p className="pb-1 text-xs text-[var(--mc-fraco)]">
                      {umClique.estado.ligado
                        ? "Ligada: abrir, fechar, cancelar e arrastar SL/TP enviam logo, sem confirmação."
                        : "Desligada: cada ordem, fecho, cancelamento ou SL/TP arrastado pede confirmação."}
                      {umClique.estado.real ? " Conta real: as ordens seguem para a tua corretora." : ""}
                    </p>
                  </>
                ) : (
                  <p className="pb-1 text-xs text-[var(--mc-fraco)]">Escolhe uma conta MT5 (ou outra conta de negociação) na barra de cima para ligar a negociação num clique.</p>
                )}
                <p className="py-2 text-xs text-[var(--mc-fraco)]">O risco por ordem, o trailing e a gestão das posições acertam-se no painel Negociar, com a conta escolhida.</p>
              </>
            )}
            {sep === "alertas" && (
              <>
                <T>Linhas dos alertas</T>
                <Linha r="Mostrar as linhas dos alertas"><Interruptor v={d.linhasAlertas} on={(v) => mudar({ linhasAlertas: v })} /></Linha>
                <Linha r="Só os alertas ativos"><Interruptor v={d.soAlertasAtivos} on={(v) => mudar({ soAlertasAtivos: v })} /></Linha>
              </>
            )}
            {sep === "orderflow" && (
              <>
                <p className="pb-1 text-xs text-[var(--mc-fraco)]">
                  Calculado por nós, na VPS MTM. Cripto: negócios reais (lado agressor). Forex, metais e índices: aproximado pelos ticks
                  da corretora, porque não há bolsa central. Guarda as últimas 6 horas.
                </p>
                <T>Orderflow</T>
                <Linha r="Delta por vela (painel)"><Interruptor v={d.ofDelta} on={(v) => mudar({ ofDelta: v })} /></Linha>
                <Linha r="CVD, delta acumulado (painel)"><Interruptor v={d.ofCvd} on={(v) => mudar({ ofCvd: v })} /></Linha>
                <Linha r="Perfil de volume (POC e área de valor 70 %)"><Interruptor v={d.ofPerfil} on={(v) => mudar({ ofPerfil: v })} /></Linha>
                {d.ofPerfil && (
                  <Linha r="Perfil de"><Sel v={d.ofPerfilModo} on={(v) => mudar({ ofPerfilModo: v as DefinicoesGrafico["ofPerfilModo"] })} op={[["visivel", "Velas visíveis"], ["dia", "Dia (UTC)"]]} /></Linha>
                )}
                <Linha r="Footprint (venda × compra por nível, com zoom)"><Interruptor v={d.ofFootprint} on={(v) => mudar({ ofFootprint: v })} /></Linha>
                <T>Previsões</T>
                <p className="pb-1 text-xs text-[var(--mc-fraco)]">Cenários estatísticos desenhados à direita da última vela. Não são sinais nem garantem direção.</p>
                <Linha r="Cone de volatilidade (±1σ e ±2σ)"><Interruptor v={d.prevCone} on={(v) => mudar({ prevCone: v })} /></Linha>
                <Linha r="Regressão linear prolongada"><Interruptor v={d.prevRegressao} on={(v) => mudar({ prevRegressao: v })} /></Linha>
                {(d.prevCone || d.prevRegressao) && (
                  <Linha r="Velas para a frente"><Num v={d.prevHorizonte} max={200} on={(v) => mudar({ prevHorizonte: Math.max(5, v) })} /></Linha>
                )}
              </>
            )}
            {GRAFICO.includes(sep) && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Modelos atual={d} aplicar={(m) => mudar(aplicarModelo(m))} />
                <button type="button" onClick={() => mudar(DEFINICOES_OMISSAO)} className="flex items-center gap-1.5 text-xs text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]">
                  <RotateCcw className="h-3.5 w-3.5" /> Repor as definições de origem
                </button>
              </div>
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
                  ["Escrever letras", "Pesquisar símbolo"], ["/", "Indicadores"], ["Alt + A", "Novo alerta"], ["Botão direito", "Menu do gráfico, da escala ou do desenho"], ["↑ / ↓ na lista", "Símbolo anterior / seguinte"],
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

/** «Modelo» do TradingView: aplicar um conjunto guardado, guardar o atual com nome, apagar. */
function Modelos({ atual, aplicar }: { atual: DefinicoesGrafico; aplicar: (m: Partial<DefinicoesGrafico>) => void }) {
  const [modelos, setModelos] = useState(() => (typeof window === "undefined" ? {} : lerModelosDefinicoes()))
  const nomes = Object.keys(modelos)
  const guardar = () => {
    const nome = window.prompt("Nome do modelo")?.trim().slice(0, 40)
    if (!nome) return
    const n = { ...modelos, [nome]: atual }
    setModelos(n); gravarModelosDefinicoes(n)
  }
  const apagar = (nome: string) => {
    const n = { ...modelos }; delete n[nome]
    setModelos(n); gravarModelosDefinicoes(n)
  }
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="text-[var(--mc-fraco)]">Modelo</span>
      <select value="" onChange={(e) => {
        const v = e.target.value
        if (v === "__guardar") guardar()
        else if (v.startsWith("__apagar:")) apagar(v.slice(9))
        else if (modelos[v]) aplicar(modelos[v])
      }} className="rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 py-1 text-[var(--mc-texto)]">
        <option value="">{nomes.length ? "Escolher…" : "Sem modelos"}</option>
        {nomes.map((n) => <option key={n} value={n}>{n}</option>)}
        <option value="__guardar">Guardar as atuais como…</option>
        {nomes.map((n) => <option key={`x${n}`} value={`__apagar:${n}`}>Apagar «{n}»</option>)}
      </select>
    </div>
  )
}
