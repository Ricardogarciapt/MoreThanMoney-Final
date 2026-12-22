"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Loader2, Zap } from "lucide-react"
import { gravarUmClique, gravarUmCliqueAceite, lerPreferenciasUmClique } from "./api"
import { decidirUmClique } from "@/lib/webtrader/regras-ordem"

/**
 * NEGOCIAÇÃO NUM CLIQUE — como o «One Click Trading» do MetaTrader 5 e o «One-click trading» do
 * TradingView.
 *
 * Desligada (por defeito), toda a acção que mexe na conta passa por uma confirmação: abrir, pôr
 * pendente, fechar (total ou parcial), mover SL/TP/pendente arrastando a linha, cancelar. Ligada,
 * tudo isso sai logo — e o resultado aparece num aviso curto.
 *
 * Duas regras que não dependem do interruptor:
 *  · uma conta em modo investor nunca negoceia (os botões nem aparecem: `podeNegociar`);
 *  · «Usar este sinal» só pré-preenche — nunca envia.
 *
 * Ligar pela primeira vez pede que se aceite o aviso. O aviso aceita-se UMA VEZ por pessoa e fica
 * na CONTA MTM dela (pedido do dono, 23/09): aceitar no computador e voltar a ser interrogado no
 * telemóvel fazia isto parecer partido. O interruptor continua a ser por conta de negociação —
 * ligar numa conta não liga as outras — mas também segue a pessoa entre dispositivos.
 *
 * O localStorage fica como cache: pinta o primeiro ecrã sem esperar pela rede, e é o que vale para
 * quem entrou com login+password sem sessão MTM. O servidor, quando responde, manda.
 *
 * Os componentes chamam `executar(descricao, fn, { confirmar })`:
 *  · `confirmar: true` — a acção ainda não teve confirmação na interface (arrastar uma linha, «×»,
 *    «Cancelar»): com o interruptor desligado abre a janela de confirmação;
 *  · `confirmar: false` — a própria interface já foi a confirmação (o «Confirmar compra» do resumo,
 *    o «Fechar tudo» depois de escolher o volume): executa-se logo.
 * Em ambos os casos há protecção contra toques repetidos: a mesma acção dentro de 800 ms, ou
 * enquanto a anterior ainda corre, é ignorada.
 *
 * UMA SÓ CONFIRMAÇÃO, UM SÓ «FEITO» (05/10): um `executar` chamado DENTRO de outro (o rascunho do
 * ticket chama `executar(…, confirmar: false)` e, lá dentro, o trader das contas reais volta a
 * chamar `executar(…, confirmar: true)` com outra descrição) é a mesma acção — corre sem
 * confirmar, sem avisar e sem contar. A decisão é pura (`decidirUmClique`, regras-ordem.ts). Para
 * isto ser seguro, enquanto uma acção corre (`ocupado`) os botões e o arrasto no gráfico não
 * iniciam outra: um `executar` novo durante esse tempo só pode ser o aninhado.
 */

export const CHAVE_UM_CLIQUE = (accountId: string) => `mtmfunded_um_clique:${accountId}`
export const CHAVE_UM_CLIQUE_ACEITE = (accountId: string) => `mtmfunded_um_clique_aceite:${accountId}`
/** A aceitação também fica ao nível do utilizador (serve de registo; cada conta pede a sua). */
export const CHAVE_UM_CLIQUE_ACEITE_UTILIZADOR = "mtmfunded_um_clique_aceite"

export const TEXTO_AVISO_UM_CLIQUE =
  "Com a negociação num clique, as ordens são enviadas imediatamente, sem janela de confirmação. Um toque por engano abre, fecha ou altera uma posição."
/** Contas TradeLocker/MT5 no WebTrader: dinheiro real. */
export const TEXTO_AVISO_UM_CLIQUE_REAL =
  "CONTA REAL: com a negociação num clique, as ordens seguem imediatamente para a tua corretora, com dinheiro real, sem janela de confirmação. Um toque por engano abre, fecha ou altera uma posição real."

const REPETICAO_MS = 800

/**
 * PONTE para fora do provider (22/12, Ricardo): as Definições › Negociação do MTM Charts ficam fora
 * da conta aberta, mas têm de ligar o «One Click Trading» dela, como nas definições de trading do
 * MT5. O provider anuncia o estado (EVENTO_UM_CLIQUE_ESTADO) e obedece a EVENTO_UM_CLIQUE_PEDIR —
 * ligar passa pelo MESMO caminho (aviso a aceitar na primeira vez), nunca o salta.
 */
export const EVENTO_UM_CLIQUE_ESTADO = "mtm:um-clique-estado"
export const EVENTO_UM_CLIQUE_PEDIR = "mtm:um-clique-pedir"
export const EVENTO_UM_CLIQUE_SONDAR = "mtm:um-clique-sondar"
export interface EstadoUmCliqueRemoto { accountId: string; ligado: boolean; real: boolean; investor: boolean; ativo: boolean }

/** O estado da negociação num clique da conta aberta, para quem está fora do provider (null = nenhuma conta). */
export function useUmCliqueRemoto(): { estado: EstadoUmCliqueRemoto | null; ligar: () => void; desligar: () => void } {
  const [estado, setEstado] = useState<EstadoUmCliqueRemoto | null>(null)
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<EstadoUmCliqueRemoto>).detail
      if (!d) return
      setEstado((a) => (d.ativo ? d : a?.accountId === d.accountId ? null : a))
    }
    window.addEventListener(EVENTO_UM_CLIQUE_ESTADO, f)
    window.dispatchEvent(new Event(EVENTO_UM_CLIQUE_SONDAR))
    return () => window.removeEventListener(EVENTO_UM_CLIQUE_ESTADO, f)
  }, [])
  const pedir = (ligar: boolean) => {
    if (estado) window.dispatchEvent(new CustomEvent(EVENTO_UM_CLIQUE_PEDIR, { detail: { accountId: estado.accountId, ligar } }))
  }
  return { estado, ligar: () => pedir(true), desligar: () => pedir(false) }
}

/** Erro de quem carregou em «Cancelar» na confirmação — quem chamou repõe a linha e cala-se. */
export class AccaoCancelada extends Error {
  constructor() { super("cancelado") }
}

export interface ResultadoAccao { precoExecucao?: number | null; precoFecho?: number | null }

/**
 * O REGISTO (separador «Registo», como os Logs do TradeLocker): cada acção desta conta nesta página —
 * ordem, fecho, mudança de SL/TP, cancelamento — com o resultado ou o erro que a corretora devolveu e
 * quanto demorou. Fica só na memória (sai ao recarregar) e guarda as últimas 100.
 */
export interface EntradaRegisto { id: number; em: number; descricao: string; ok: boolean; texto: string; ms: number }
export const MAX_REGISTO = 100
export function juntarAoRegisto(registo: EntradaRegisto[], e: EntradaRegisto): EntradaRegisto[] {
  return [e, ...registo].slice(0, MAX_REGISTO)
}

interface Valor {
  ligado: boolean
  /** Uma acção está a correr — os botões de ordem ficam desactivados. */
  ocupado: boolean
  pedirLigar: () => void
  desligar: () => void
  executar: <T>(descricao: string, fn: () => Promise<T>, opcoes: { confirmar: boolean; digitos?: number }) => Promise<T>
  registo: EntradaRegisto[]
}

const Contexto = createContext<Valor | null>(null)

/** Sem provider (componentes usados fora de uma conta): confirma sempre, com o diálogo do browser. */
const SEM_PROVIDER: Valor = {
  ligado: false,
  ocupado: false,
  pedirLigar: () => {},
  desligar: () => {},
  executar: async (descricao, fn, { confirmar }) => {
    if (confirmar && typeof window !== "undefined" && !window.confirm(`${descricao}?`)) throw new AccaoCancelada()
    return fn()
  },
  registo: [],
}

export function useUmClique(): Valor {
  return useContext(Contexto) ?? SEM_PROVIDER
}

function ler(chave: string): string | null {
  try { return localStorage.getItem(chave) } catch { return null }
}
function escrever(chave: string, v: string) {
  try { localStorage.setItem(chave, v) } catch { /* modo privado: vale só nesta página */ }
}

export function UmCliqueProvider({ accountId, investor, real = false, children }: { accountId: string; investor: boolean; real?: boolean; children: ReactNode }) {
  const [ligadoGuardado, setLigadoGuardado] = useState(false)
  const [aAceitar, setAAceitar] = useState(false)
  const [confirmacao, setConfirmacao] = useState<{ descricao: string; ok: () => void; nao: () => void } | null>(null)
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null)
  const [emCurso, setEmCurso] = useState(0)
  const [registo, setRegisto] = useState<EntradaRegisto[]>([])
  const seqRegisto = useRef(0)
  const ultimas = useRef<Map<string, { em: number; promessa: Promise<unknown> | null }>>(new Map())
  /** Quantos `executar` estão a correr: > 0 quando chega outro = esse outro é aninhado. */
  const profundidade = useRef(0)

  useEffect(() => {
    setLigadoGuardado(ler(CHAVE_UM_CLIQUE(accountId)) === "1" && ler(CHAVE_UM_CLIQUE_ACEITE(accountId)) != null)
    // …e o que a conta MTM guardou, que é o que vale entre dispositivos. Sem sessão (ou sem rede)
    // fica o que estava no browser: nada se perde, só não viaja.
    let vivo = true
    void lerPreferenciasUmClique().then((p) => {
      if (!vivo || !p) return
      if (p.umCliqueAceite) escrever(CHAVE_UM_CLIQUE_ACEITE(accountId), p.umCliqueAceite)
      const ligadoNoServidor = p.umClique?.[accountId]
      if (ligadoNoServidor === true && p.umCliqueAceite) {
        escrever(CHAVE_UM_CLIQUE(accountId), "1")
        setLigadoGuardado(true)
      }
    })
    return () => { vivo = false }
  }, [accountId])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 3500); return () => clearTimeout(t) }, [aviso])
  // Esc na confirmação = Cancelar (e na janela do aviso, desistir de ligar).
  useEffect(() => {
    if (!confirmacao && !aAceitar) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      if (confirmacao) confirmacao.nao()
      else setAAceitar(false)
    }
    window.addEventListener("keydown", tecla)
    return () => window.removeEventListener("keydown", tecla)
  }, [confirmacao, aAceitar])
  // Sair da conta com uma confirmação aberta: a promessa de quem pediu não fica pendurada para sempre.
  const confirmacaoRef = useRef(confirmacao)
  confirmacaoRef.current = confirmacao
  useEffect(() => () => { confirmacaoRef.current?.nao() }, [])

  // Investor nunca negoceia — o interruptor não tem efeito nenhum aí.
  const ligado = ligadoGuardado && !investor

  const pedirLigar = useCallback(() => {
    if (investor) return
    if (ler(CHAVE_UM_CLIQUE_ACEITE(accountId)) != null) {
      escrever(CHAVE_UM_CLIQUE(accountId), "1")
      setLigadoGuardado(true)
      void gravarUmClique(accountId, true).catch(() => undefined)
    } else setAAceitar(true)
  }, [accountId, investor])
  const desligar = useCallback(() => {
    escrever(CHAVE_UM_CLIQUE(accountId), "0")
    setLigadoGuardado(false)
    void gravarUmClique(accountId, false).catch(() => undefined)
  }, [accountId])
  // Ponte para as Definições do MTM Charts (ver EVENTO_UM_CLIQUE_*).
  useEffect(() => {
    const anunciar = (ativo = true) => window.dispatchEvent(new CustomEvent<EstadoUmCliqueRemoto>(EVENTO_UM_CLIQUE_ESTADO, { detail: { accountId, ligado, real, investor, ativo } }))
    anunciar()
    const sondar = () => anunciar()
    const pedir = (e: Event) => {
      const d = (e as CustomEvent<{ accountId: string; ligar: boolean }>).detail
      if (!d || d.accountId !== accountId) return
      if (d.ligar) pedirLigar(); else desligar()
    }
    window.addEventListener(EVENTO_UM_CLIQUE_SONDAR, sondar)
    window.addEventListener(EVENTO_UM_CLIQUE_PEDIR, pedir)
    return () => {
      window.removeEventListener(EVENTO_UM_CLIQUE_SONDAR, sondar)
      window.removeEventListener(EVENTO_UM_CLIQUE_PEDIR, pedir)
      anunciar(false)
    }
  }, [accountId, ligado, real, investor, pedirLigar, desligar])
  const aceitar = () => {
    const agora = new Date().toISOString()
    escrever(CHAVE_UM_CLIQUE_ACEITE(accountId), agora)
    escrever(CHAVE_UM_CLIQUE_ACEITE_UTILIZADOR, agora)
    escrever(CHAVE_UM_CLIQUE(accountId), "1")
    setLigadoGuardado(true)
    setAAceitar(false)
    // Fica gravado na conta da pessoa: não se volta a perguntar, em dispositivo nenhum.
    void gravarUmCliqueAceite().catch(() => undefined)
    void gravarUmClique(accountId, true).catch(() => undefined)
  }

  const executar = useCallback(<T,>(descricao: string, fn: () => Promise<T>, opcoes: { confirmar: boolean; digitos?: number }): Promise<T> => {
    const decisao = decidirUmClique({ ligado, confirmar: opcoes.confirmar, aninhado: profundidade.current > 0 })
    // Aninhado: é a mesma acção que o `executar` de fora já confirmou e vai avisar — só corre.
    if (!decisao.avisar) return fn()
    const correr = async (): Promise<T> => {
      const u = ultimas.current.get(descricao)
      if (u && (u.promessa || Date.now() - u.em < REPETICAO_MS)) {
        // Toque repetido: não se envia outra vez. Quem chamou recebe o mesmo resultado (ou nada).
        if (u.promessa) return u.promessa as Promise<T>
        throw new AccaoCancelada()
      }
      profundidade.current++
      const t0 = Date.now()
      const registar = (ok: boolean, texto: string) =>
        setRegisto((r) => juntarAoRegisto(r, { id: ++seqRegisto.current, em: t0, descricao, ok, texto, ms: Date.now() - t0 }))
      const promessa = fn()
      ultimas.current.set(descricao, { em: Date.now(), promessa })
      setEmCurso((n) => n + 1)
      try {
        const r = await promessa
        const res = (r ?? {}) as { plano?: ResultadoAccao }
        const preco = res.plano?.precoExecucao ?? res.plano?.precoFecho
        const feito = `feito${preco != null ? ` @ ${opcoes.digitos != null ? Number(preco).toFixed(opcoes.digitos) : preco}` : ""}`
        setAviso({ tipo: "ok", texto: `${descricao} — ${feito}` })
        registar(true, feito)
        return r
      } catch (e) {
        setAviso({ tipo: "erro", texto: `${descricao}: ${(e as Error).message}` })
        if (!(e instanceof AccaoCancelada)) registar(false, (e as Error).message || "erro sem mensagem")
        throw e
      } finally {
        profundidade.current--
        ultimas.current.set(descricao, { em: Date.now(), promessa: null })
        setEmCurso((n) => n - 1)
      }
    }
    if (!decisao.pedirConfirmacao) return correr()
    return new Promise<T>((ok, falha) => {
      setConfirmacao({
        descricao,
        ok: () => { setConfirmacao(null); correr().then(ok, falha) },
        nao: () => { setConfirmacao(null); falha(new AccaoCancelada()) },
      })
    })
  }, [ligado])

  return (
    <Contexto.Provider value={{ ligado, ocupado: emCurso > 0, pedirLigar, desligar, executar, registo }}>
      {children}

      {aAceitar && (
        <Janela titulo="Negociação num clique">
          <AceitarAviso real={real} onAceitar={aceitar} onCancelar={() => setAAceitar(false)} />
        </Janela>
      )}

      {confirmacao && (
        <Janela titulo="Confirmar">
          <p className="text-[13px] text-zinc-200">{confirmacao.descricao}?</p>
          {real && <p className="mt-1.5 rounded bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200">Conta real — executa na tua corretora.</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={confirmacao.nao} className="flex-1 rounded-lg border border-white/10 py-2 text-zinc-300">Cancelar</button>
            <button type="button" autoFocus onClick={confirmacao.ok} className="flex-[2] rounded-lg bg-[#2962FF] py-2 font-bold text-white">Confirmar</button>
          </div>
          <p className="mt-2 text-[10.5px] text-zinc-500">Para enviar sem esta janela, liga a negociação num clique (⚡).</p>
        </Janela>
      )}

      {(aviso || emCurso > 0) && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-[1000] flex justify-center px-4">
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] shadow-xl ${aviso?.tipo === "erro" ? "bg-rose-600 text-white" : "bg-[#1E222D] text-zinc-100 ring-1 ring-white/10"}`}>
            {emCurso > 0 && !aviso ? <><Loader2 className="h-4 w-4 animate-spin" /> A enviar…</> : aviso?.texto}
          </div>
        </div>
      )}
    </Contexto.Provider>
  )
}

function Janela({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[1001] grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#131722] p-4 text-[12.5px] text-white shadow-2xl">
        <p className="mb-2 flex items-center gap-1.5 text-[14px] font-bold"><Zap className="h-4 w-4 text-amber-300" /> {titulo}</p>
        {children}
      </div>
    </div>
  )
}

function AceitarAviso({ onAceitar, onCancelar, real }: { onAceitar: () => void; onCancelar: () => void; real?: boolean }) {
  const [marcado, setMarcado] = useState(false)
  return (
    <>
      <p className="leading-relaxed text-zinc-200">{real ? TEXTO_AVISO_UM_CLIQUE_REAL : TEXTO_AVISO_UM_CLIQUE}</p>
      <label className="mt-3 flex items-start gap-2 text-zinc-300">
        <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#2962FF]" />
        Li e percebi o risco. Posso desligar a qualquer momento.
      </label>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onCancelar} className="flex-1 rounded-lg border border-white/10 py-2 text-zinc-300">Cancelar</button>
        <button type="button" disabled={!marcado} onClick={onAceitar} className="flex-[2] rounded-lg bg-[#2962FF] py-2 font-bold text-white disabled:opacity-40">Aceito</button>
      </div>
    </>
  )
}

/** O interruptor ⚡ (ao lado de SELL/BUY) ou em versão de cartão (definições da conta). */
export function InterruptorUmClique({ variante = "compacto" }: { variante?: "compacto" | "cartao" }) {
  const u = useUmClique()
  const alternar = () => (u.ligado ? u.desligar() : u.pedirLigar())
  if (variante === "compacto") {
    return (
      <button
        type="button" onClick={alternar} role="switch" aria-checked={u.ligado}
        aria-label="Negociação num clique"
        title={u.ligado ? "Negociação num clique LIGADA — carregar para desligar" : "Ligar a negociação num clique"}
        className={`grid min-h-[28px] w-9 shrink-0 place-items-center rounded-xl border [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:w-11 ${u.ligado ? "border-amber-400 bg-amber-400/15 text-amber-300" : "border-white/10 text-zinc-500 hover:text-zinc-300"}`}
      >
        <Zap className="h-4 w-4" fill={u.ligado ? "currentColor" : "none"} />
      </button>
    )
  }
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white"><Zap className="h-3.5 w-3.5 text-amber-300" /> Negociação num clique</p>
        <button type="button" onClick={alternar} role="switch" aria-checked={u.ligado} aria-label="Negociação num clique"
          className={`relative h-5 w-9 rounded-full transition ${u.ligado ? "bg-amber-400" : "bg-white/15"}`}>
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${u.ligado ? "left-[18px]" : "left-0.5"}`} />
        </button>
      </div>
      <p className="text-[10.5px] leading-snug text-zinc-500">
        {u.ligado
          ? "Ligada: abrir, fechar, cancelar e arrastar SL/TP enviam logo, sem confirmação."
          : "Desligada: cada ordem, fecho, cancelamento ou SL/TP arrastado pede confirmação."}
      </p>
    </div>
  )
}

/** Etiqueta «⚡ 1 clique» para o cabeçalho do ticket. */
export function EtiquetaUmClique() {
  const u = useUmClique()
  if (!u.ligado) return null
  return (
    <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
      <Zap className="h-3 w-3" fill="currentColor" /> 1 clique
    </span>
  )
}
