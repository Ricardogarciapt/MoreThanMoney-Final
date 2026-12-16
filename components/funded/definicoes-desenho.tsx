"use client"

/**
 * DEFINIÇÕES DE UM DESENHO (16/12, Ricardo: «as ferramentas serem configuráveis, analisa ferramenta
 * a ferramenta no TradingView e as suas configurações»). Abre pela roda dentada da barra do desenho,
 * por «Configurações…» no menu do botão direito e com duplo clique no desenho.
 *
 * Separadores como no TradingView: Estilo · Níveis (Fibonacci e Caixa de Gann) · Texto · Coordenadas ·
 * Visibilidade. Cada mudança aplica-se logo (e entra no desfazer); «Repor» volta ao de origem.
 */
import { useState } from "react"
import { RotateCcw, X } from "lucide-react"
import { LINHAS_TV, NIVEIS_OMISSAO, contasPosicao, pontosDe, temNiveis, type Desenho, type EstatLinha, type NivelDesenho, type PontoDesenho } from "@/lib/webtrader/desenhos"

const CORES = ["#E9C46A", "#D2A63C", "#2962FF", "#089981", "#4CAF50", "#F23645", "#FF9800", "#9C27B0", "#00BCD4", "#E91E63", "#FFFFFF", "#787B86", "#131722"]
const TFS = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"]
const COM_FUNDO = new Set(["retangulo", "ganncaixa", "fibo", "fiboext", "circulo", "elipse", "triangulo", "caixa"])
const COM_PROLONGAR = new Set(["tendencia", "raio", "alargada", "seta", "infolinha", "angulo", "fibo", "fiboext", "retangulo"])
const ESTATS: Array<[EstatLinha, string]> = [["preco", "Intervalo de preço"], ["pct", "Variação em %"], ["barras", "Intervalo de velas"], ["data", "Intervalo de tempo"], ["dist", "Distância"], ["ang", "Ângulo"]]

type Sep = "entradas" | "estilo" | "niveis" | "texto" | "coord" | "vis"

export default function DefinicoesDesenho({ d, nome, coordenadas = true, onMudar, onFechar }: {
  d: Desenho
  nome: string
  /** Desenhos presos ao ecrã (não ao preço) não têm coordenadas de preço/data. */
  coordenadas?: boolean
  onMudar: (mud: Partial<Desenho>) => void
  onFechar: () => void
}) {
  const niveisPossiveis = temNiveis(d.tipo)
  const temTexto = d.tipo !== "icone" && d.tipo !== "sticker"
  const textoProprio = "texto" in d
  const posicao = d.tipo === "longa" || d.tipo === "curta"
  const seps: Array<[Sep, string]> = [
    ...(posicao ? [["entradas", "Entradas"] as [Sep, string]] : []),
    ["estilo", "Estilo"],
    ...(niveisPossiveis ? [["niveis", "Níveis"] as [Sep, string]] : []),
    ...(temTexto ? [["texto", "Texto"] as [Sep, string]] : []),
    ["coord", "Coordenadas"],
    ["vis", "Visibilidade"],
  ]
  const [sep, setSep] = useState<Sep>(posicao ? "entradas" : "estilo")
  const est = d.est ?? (d.tr ? "tracejado" : "solido")
  const caixa = "rounded border border-[var(--mc-borda,rgba(255,255,255,0.12))] bg-[var(--mc-fundo,#131722)] px-2 py-1 text-[12.5px] text-[var(--mc-forte,#e4e4e7)] outline-none focus:border-[#D2A63C]"
  const linhaCls = "flex items-center justify-between gap-3 py-1.5"
  const rot = "shrink-0 whitespace-nowrap text-[12.5px] text-[var(--mc-texto,#d4d4d8)]"

  const Cor = ({ valor, onCor }: { valor: string | undefined; onCor: (c: string) => void }) => (
    <div className="flex flex-wrap justify-end gap-1">
      {CORES.map((c) => (
        <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => onCor(c)}
          className={`h-5 w-5 rounded ring-1 ${valor === c ? "ring-2 ring-[#D2A63C]" : "ring-black/30"}`} style={{ background: c }} />
      ))}
      <input type="color" aria-label="Outra cor" value={/^#[0-9a-f]{6}$/i.test(valor ?? "") ? valor : "#E9C46A"} onChange={(e) => onCor(e.target.value)} className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
    </div>
  )
  const Caixa = ({ on, onTroca, texto }: { on: boolean; onTroca: (v: boolean) => void; texto: string }) => (
    <label className={`${linhaCls} cursor-pointer`}><span className={rot}>{texto}</span><input type="checkbox" checked={on} onChange={(e) => onTroca(e.target.checked)} className="h-4 w-4 accent-[#D2A63C]" /></label>
  )

  const niveis: NivelDesenho[] = d.niveis ?? (niveisPossiveis ? NIVEIS_OMISSAO[d.tipo as keyof typeof NIVEIS_OMISSAO] : [])
  const mudarNivel = (i: number, mud: Partial<NivelDesenho>) => onMudar({ niveis: niveis.map((n, k) => (k === i ? { ...n, ...mud } : n)) })

  const pts = coordenadas ? pontosDe(d) : []
  const mudarPonto = (i: number, mud: Partial<PontoDesenho>) => {
    if (d.tipo === "horizontal") { if (mud.p != null) onMudar({ p: mud.p } as Partial<Desenho>); return }
    if (d.tipo === "vertical") { if (mud.t != null) onMudar({ t: mud.t } as Partial<Desenho>); return }
    if ("pts" in d) { onMudar({ pts: d.pts.map((q, k) => (k === i ? { ...q, ...mud } : q)) } as Partial<Desenho>); return }
    const chave = (["a", "b", "c"] as const)[i]
    const atual = (d as unknown as Record<string, PontoDesenho>)[chave]
    if (atual) onMudar({ [chave]: { ...atual, ...mud } } as Partial<Desenho>)
  }
  const dataLocal = (t: number) => { const x = new Date(t * 1000); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

  return (
    <div className="fixed inset-0 z-[970] flex items-end justify-center bg-black/40 md:items-center" onClick={onFechar} data-desenhos>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Definições: ${nome}`}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-2xl border border-[var(--mc-borda,rgba(255,255,255,0.12))] bg-[var(--mc-painel,#1e222d)] text-[var(--mc-forte,#e4e4e7)] shadow-2xl md:rounded-xl">
        <div className="flex items-center justify-between px-4 pt-3">
          <p className="truncate text-[15px] font-semibold">{nome}</p>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="grid h-8 w-8 place-items-center rounded hover:bg-[var(--mc-hover,rgba(255,255,255,0.06))]"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex gap-1 overflow-x-auto border-b border-[var(--mc-borda,rgba(255,255,255,0.12))] px-3 [scrollbar-width:none]">
          {seps.map(([k, n]) => (
            <button key={k} type="button" onClick={() => setSep(k)} aria-pressed={sep === k}
              className={`shrink-0 border-b-2 px-2.5 py-2 text-[13px] font-semibold ${sep === k ? "border-[#D2A63C] text-[var(--mc-forte,#fff)]" : "border-transparent text-[var(--mc-fraco,#a1a1aa)]"}`}>{n}</button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2" style={{ touchAction: "pan-y" }}>
          {sep === "estilo" && (<>
            <div className={linhaCls}><span className={rot}>Cor da linha</span><Cor valor={d.cor} onCor={(c) => onMudar({ cor: c })} /></div>
            <div className={linhaCls}><span className={rot}>Espessura</span>
              <div className="flex gap-1">{[1, 1.5, 2, 3, 4].map((w) => (
                <button key={w} type="button" onClick={() => onMudar({ w })} className={`grid h-7 w-8 place-items-center rounded border ${(d.w ?? 1.5) === w ? "border-[#D2A63C]" : "border-[var(--mc-borda,rgba(255,255,255,0.12))]"}`}>
                  <span className="block w-4 rounded bg-current" style={{ height: w }} />
                </button>))}</div>
            </div>
            <div className={linhaCls}><span className={rot}>Estilo da linha</span>
              <select className={caixa} value={est} onChange={(e) => onMudar({ est: e.target.value as Desenho["est"], tr: e.target.value === "tracejado" })}>
                <option value="solido">Contínua</option><option value="tracejado">Tracejada</option><option value="pontilhado">Pontilhada</option>
              </select>
            </div>
            {COM_PROLONGAR.has(d.tipo) && (
              <div className={linhaCls}><span className={rot}>Prolongar linhas</span>
                <select className={caixa} value={d.ext ?? (d.tipo === "raio" || d.tipo === "fibo" || d.tipo === "fiboext" ? "dir" : d.tipo === "alargada" ? "ambos" : "nao")} onChange={(e) => onMudar({ ext: e.target.value as Desenho["ext"] })}>
                  <option value="nao">Não</option><option value="esq">À esquerda</option><option value="dir">À direita</option><option value="ambos">Para os dois lados</option>
                </select>
              </div>
            )}
            {COM_FUNDO.has(d.tipo) && (<>
              {d.tipo !== "fibo" && d.tipo !== "fiboext" && <div className={linhaCls}><span className={rot}>Cor do fundo</span><Cor valor={d.fundo} onCor={(c) => onMudar({ fundo: c })} /></div>}
              <div className={linhaCls}><span className={rot}>Opacidade do fundo</span>
                <span className="flex items-center gap-2"><input type="range" min={0} max={0.6} step={0.02} value={d.opac ?? (d.tipo === "retangulo" ? 0.12 : 0.06)} onChange={(e) => onMudar({ opac: Number(e.target.value) })} className="w-32 accent-[#D2A63C]" />
                  <span className="w-9 text-right font-mono text-[11px]" translate="no">{Math.round((d.opac ?? (d.tipo === "retangulo" ? 0.12 : 0.06)) * 100)}%</span></span>
              </div>
            </>)}
            {(d.tipo === "fibo" || d.tipo === "fiboext") && <Caixa on={!!d.inv} onTroca={(v) => onMudar({ inv: v })} texto="Inverter" />}
            {LINHAS_TV.has(d.tipo) && (<>
              <div className={linhaCls}><span className={rot}>Pontas da linha</span>
                <span className="flex gap-1">
                  <select aria-label="Início da linha" className={caixa} value={d.pIni ?? "normal"} onChange={(e) => onMudar({ pIni: e.target.value as Desenho["pIni"] })}><option value="normal">Início normal</option><option value="seta">Início em seta</option></select>
                  <select aria-label="Fim da linha" className={caixa} value={d.pFim ?? (d.tipo === "seta" ? "seta" : "normal")} onChange={(e) => onMudar({ pFim: e.target.value as Desenho["pFim"] })}><option value="normal">Fim normal</option><option value="seta">Fim em seta</option></select>
                </span>
              </div>
              <Caixa on={!!d.meio} onTroca={(v) => onMudar({ meio: v })} texto="Mostrar o ponto do meio" />
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--mc-fraco,#a1a1aa)]">Estatísticas</p>
              {ESTATS.map(([k, n]) => {
                const atuais = d.estat ?? (d.tipo === "infolinha" ? ["preco", "pct", "barras", "data", "ang"] as EstatLinha[] : [])
                return <Caixa key={k} on={atuais.includes(k)} onTroca={(v) => onMudar({ estat: v ? [...atuais, k] : atuais.filter((x) => x !== k) })} texto={n} />
              })}
              <Caixa on={!!d.estatSempre} onTroca={(v) => onMudar({ estatSempre: v })} texto="Mostrar sempre (não só ao selecionar)" />
            </>)}
            {d.tipo === "retangulo" && <Caixa on={!!d.meio} onTroca={(v) => onMudar({ meio: v })} texto="Linha do meio" />}
            {posicao && (<>
              <div className={linhaCls}><span className={rot}>Cor do lucro</span><Cor valor={d.corLucro} onCor={(c) => onMudar({ corLucro: c })} /></div>
              <div className={linhaCls}><span className={rot}>Cor da perda</span><Cor valor={d.corPerda} onCor={(c) => onMudar({ corPerda: c })} /></div>
              <div className={linhaCls}><span className={rot}>Opacidade</span>
                <input type="range" min={0.05} max={0.6} step={0.01} value={d.opac ?? 0.22} onChange={(e) => onMudar({ opac: Number(e.target.value) })} className="w-32 accent-[#D2A63C]" /></div>
              <Caixa on={!!d.compacto} onTroca={(v) => onMudar({ compacto: v })} texto="Modo compacto" />
            </>)}
          </>)}

          {sep === "entradas" && posicao && "c" in d && (() => {
            const k = contasPosicao(d, d.a.p, d.b.p, d.c.p)
            const num = (v: number) => v.toLocaleString("pt-PT", { maximumFractionDigits: 4 })
            return (<>
              <div className={linhaCls}><span className={rot}>Tamanho da conta</span>
                <input inputMode="decimal" className={`${caixa} w-28 text-right font-mono`} translate="no" defaultValue={String(d.conta ?? 10000)}
                  onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) onMudar({ conta: v }) }} /></div>
              <div className={linhaCls}><span className={rot}>Risco</span>
                <span className="flex gap-1">
                  <input inputMode="decimal" className={`${caixa} w-20 text-right font-mono`} translate="no" defaultValue={String(d.risco ?? 1)}
                    onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) onMudar({ risco: v }) }} />
                  <select className={caixa} value={d.riscoModo ?? "pct"} onChange={(e) => onMudar({ riscoModo: e.target.value as Desenho["riscoModo"] })}><option value="pct">%</option><option value="usd">USD</option></select>
                </span></div>
              <div className={linhaCls}><span className={rot}>Preço de entrada</span>
                <input inputMode="decimal" className={`${caixa} w-28 text-right font-mono`} translate="no" defaultValue={String(d.a.p)} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) mudarPonto(0, { p: v }) }} /></div>
              <div className={linhaCls}><span className={rot}>Nível de lucro (alvo)</span>
                <input inputMode="decimal" className={`${caixa} w-28 text-right font-mono`} translate="no" defaultValue={String(d.c.p)} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) mudarPonto(2, { p: v }) }} /></div>
              <div className={linhaCls}><span className={rot}>Nível de stop</span>
                <input inputMode="decimal" className={`${caixa} w-28 text-right font-mono`} translate="no" defaultValue={String(d.b.p)} onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v) && v > 0) mudarPonto(1, { p: v }) }} /></div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[var(--mc-borda,rgba(255,255,255,0.12))] pt-2 text-[12px]" translate="no">
                <dt className="text-[var(--mc-fraco,#a1a1aa)]">Em risco</dt><dd className="text-right font-mono">{num(k.emRisco)}</dd>
                <dt className="text-[var(--mc-fraco,#a1a1aa)]">Quantidade</dt><dd className="text-right font-mono">{num(k.qtd)}</dd>
                <dt className="text-[var(--mc-fraco,#a1a1aa)]">Ganho no alvo</dt><dd className="text-right font-mono text-[#089981]">+{num(k.ganho)}</dd>
                <dt className="text-[var(--mc-fraco,#a1a1aa)]">Risco:retorno</dt><dd className="text-right font-mono">{k.rr == null ? "—" : k.rr.toFixed(2)}</dd>
              </dl>
            </>)
          })()}

          {sep === "niveis" && (<>
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1">
              {niveis.map((n, i) => (
                <div key={i} className="contents">
                  <input type="checkbox" aria-label={`Nível ${n.v}`} checked={n.on} onChange={(e) => mudarNivel(i, { on: e.target.checked })} className="h-4 w-4 accent-[#D2A63C]" />
                  <input inputMode="decimal" aria-label="Valor do nível" className={`${caixa} font-mono`} translate="no" defaultValue={String(n.v)}
                    onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (Number.isFinite(v)) mudarNivel(i, { v }) }} />
                  <input type="color" aria-label="Cor do nível" value={n.cor} onChange={(e) => mudarNivel(i, { cor: e.target.value })} className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => onMudar({ niveis: [...niveis, { v: (niveis.at(-1)?.v ?? 1) + 0.5, cor: "#787B86", on: true }] })} className={`${caixa} hover:border-[#D2A63C]`}>+ Nível</button>
              <button type="button" onClick={() => onMudar({ niveis: undefined })} className={`${caixa} flex items-center gap-1 hover:border-[#D2A63C]`}><RotateCcw className="h-3.5 w-3.5" />Níveis de origem</button>
            </div>
            <div className="mt-2 border-t border-[var(--mc-borda,rgba(255,255,255,0.12))] pt-1">
              <Caixa on={!d.semRotulos} onTroca={(v) => onMudar({ semRotulos: !v })} texto="Mostrar os valores dos níveis" />
              {d.tipo !== "ganncaixa" && <Caixa on={!d.semPrecos} onTroca={(v) => onMudar({ semPrecos: !v })} texto="Mostrar os preços" />}
            </div>
          </>)}

          {sep === "texto" && (<>
            <label className="grid gap-1 py-1.5"><span className={rot}>Texto</span>
              <textarea className={`${caixa} min-h-[70px]`} defaultValue={String(textoProprio ? (d as { texto?: string }).texto ?? "" : d.rotulo ?? "")}
                onBlur={(e) => { const t = e.target.value.trim().slice(0, 240); if (textoProprio) { if (t) onMudar({ texto: t } as Partial<Desenho>) } else onMudar({ rotulo: t || undefined }) }} />
            </label>
            <div className={linhaCls}><span className={rot}>Cor do texto</span><Cor valor={d.corTexto} onCor={(c) => onMudar({ corTexto: c })} /></div>
            <div className={linhaCls}><span className={rot}>Tamanho</span>
              <select className={caixa} value={d.tamTexto ?? 12} onChange={(e) => onMudar({ tamTexto: Number(e.target.value) })}>
                {[10, 11, 12, 14, 16, 20, 24, 28, 32, 40].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <Caixa on={d.negrito !== false} onTroca={(v) => onMudar({ negrito: v })} texto="Negrito" />
            <Caixa on={!!d.italico} onTroca={(v) => onMudar({ italico: v })} texto="Itálico" />
            {!textoProprio && (
              <div className={linhaCls}><span className={rot}>Alinhamento</span>
                <span className="flex gap-1">
                  <select aria-label="Alinhamento vertical" className={caixa} value={d.alV ?? (LINHAS_TV.has(d.tipo) ? "cima" : "meio")} onChange={(e) => onMudar({ alV: e.target.value as Desenho["alV"] })}><option value="cima">Em cima</option><option value="meio">Ao meio</option><option value="baixo">Em baixo</option></select>
                  <select aria-label="Alinhamento horizontal" className={caixa} value={d.alH ?? "centro"} onChange={(e) => onMudar({ alH: e.target.value as Desenho["alH"] })}><option value="esq">À esquerda</option><option value="centro">Ao centro</option><option value="dir">À direita</option></select>
                </span>
              </div>
            )}
            <div className={linhaCls}><span className={rot}>Fundo do texto</span>
              <span className="flex items-center gap-2"><Cor valor={d.fundoTexto} onCor={(c) => onMudar({ fundoTexto: c })} />{d.fundoTexto && <button type="button" className="text-[11px] text-[var(--mc-fraco,#a1a1aa)] underline" onClick={() => onMudar({ fundoTexto: undefined })}>tirar</button>}</span></div>
            <div className={linhaCls}><span className={rot}>Borda do texto</span>
              <span className="flex items-center gap-2"><Cor valor={d.bordaTexto} onCor={(c) => onMudar({ bordaTexto: c })} />{d.bordaTexto && <button type="button" className="text-[11px] text-[var(--mc-fraco,#a1a1aa)] underline" onClick={() => onMudar({ bordaTexto: undefined })}>tirar</button>}</span></div>
          </>)}

          {sep === "coord" && (
            <div className="grid gap-2 py-1">
              {pts.length === 0 && <p className="text-[12px] text-[var(--mc-fraco,#a1a1aa)]">Este desenho não tem coordenadas editáveis.</p>}
              {pts.map((q, i) => (
                <div key={i} className="grid grid-cols-[auto_1fr_1fr] items-center gap-2">
                  <span className="w-14 text-[12px] text-[var(--mc-fraco,#a1a1aa)]">Ponto {i + 1}</span>
                  {d.tipo === "vertical" ? <span /> : (
                    <input inputMode="decimal" aria-label={`Preço do ponto ${i + 1}`} className={`${caixa} font-mono`} translate="no" defaultValue={String(q.p)}
                      onBlur={(e) => { const p = Number(e.target.value.replace(",", ".")); if (Number.isFinite(p) && p > 0) mudarPonto(i, { p }) }} />
                  )}
                  {d.tipo === "horizontal" ? <span /> : (
                    <input type="datetime-local" aria-label={`Data do ponto ${i + 1}`} className={caixa} defaultValue={dataLocal(q.t)}
                      onBlur={(e) => { const t = Math.floor(new Date(e.target.value).getTime() / 1000); if (Number.isFinite(t) && t > 0) mudarPonto(i, { t }) }} />
                  )}
                </div>
              ))}
            </div>
          )}

          {sep === "vis" && (<>
            <Caixa on={!d.tfs?.length} onTroca={() => onMudar({ tfs: undefined })} texto="Todos os intervalos" />
            <div className="grid grid-cols-4 gap-1 py-1">
              {TFS.map((t) => {
                const on = !d.tfs?.length || d.tfs.includes(t)
                return (
                  <button key={t} type="button" translate="no" onClick={() => {
                    const base = d.tfs?.length ? d.tfs : [...TFS]
                    const nova = on ? base.filter((x) => x !== t) : [...base, t]
                    onMudar({ tfs: nova.length && nova.length < TFS.length ? nova : undefined })
                  }} className={`rounded px-1 py-1.5 text-[12px] ${on ? "bg-[var(--mc-borda,rgba(255,255,255,0.12))] text-[var(--mc-forte,#fff)]" : "text-[var(--mc-fraco,#a1a1aa)] line-through"}`}>{t}</button>
                )
              })}
            </div>
            <Caixa on={!d.bloq} onTroca={(v) => onMudar({ bloq: !v })} texto="Pode mover-se (desbloqueado)" />
            <Caixa on={!d.oculto} onTroca={(v) => onMudar({ oculto: !v })} texto="Visível" />
          </>)}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--mc-borda,rgba(255,255,255,0.12))] px-4 py-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => onMudar({ est: undefined, tr: undefined, w: undefined, cor: undefined, fundo: undefined, opac: undefined, ext: undefined, niveis: undefined, inv: undefined, semPrecos: undefined, semRotulos: undefined, corTexto: undefined, tamTexto: undefined, negrito: undefined, italico: undefined, alH: undefined, alV: undefined, fundoTexto: undefined, bordaTexto: undefined, pIni: undefined, pFim: undefined, meio: undefined, estat: undefined, estatSempre: undefined, corLucro: undefined, corPerda: undefined, compacto: undefined })}
            className="flex items-center gap-1 rounded px-2 py-1.5 text-[12.5px] text-[var(--mc-fraco,#a1a1aa)] hover:text-[var(--mc-forte,#fff)]"><RotateCcw className="h-3.5 w-3.5" />Repor</button>
          <button type="button" onClick={onFechar} className="rounded-md bg-[#D2A63C] px-4 py-1.5 text-[13px] font-semibold text-black">Ok</button>
        </div>
      </div>
    </div>
  )
}
