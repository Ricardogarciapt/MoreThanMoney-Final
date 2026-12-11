"use client"

import PartilharAuditoria from "@/components/funded/partilhar-auditoria"
import dynamic from "next/dynamic"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, History, Info, ListOrdered, Loader2, ScrollText, Search, User, Wallet, X } from "lucide-react"
import PainelRegisto from "@/components/funded/painel-registo"
import { semCripto, ehSimboloCripto } from "@/lib/ios-sem-cripto"
import type { PlataformaWT, CapacidadesWT, ContaWT, NegocioWT, OrdemWT, PosicaoWT, SimboloWT } from "@/lib/webtrader/corretoras/tipos"
import type { MapaPrecos } from "@/lib/mtmfunded/simulado/matematica"
import type { SimboloFicha } from "@/components/funded/api"
import { usd } from "@/components/funded/api"
import { useFeedConta } from "@/hooks/use-feed-conta"
import { definirFonteVelas } from "@/components/funded/armazem-velas"
import { calibrar, lucroAoVivo, equityAoVivo, type Calibracao } from "@/components/webtrader/pnl-ao-vivo"
import { fichaDe } from "@/components/funded/pre-carga"
import { AccaoCancelada, InterruptorUmClique, UmCliqueProvider, useUmClique } from "@/components/funded/um-clique"
import { useRascunhoOpcional } from "@/components/funded/rascunho-ordem"
import { useModoWebtrader } from "@/components/funded/modo-webtrader"
import LayoutSimples from "@/components/funded/layout-simples"
import type { PainelTrader, TraderBase } from "@/components/funded/trader-contexto"
import { validarTicketReal } from "@/lib/webtrader/ticket"
import { ordemParaCorretora } from "@/lib/webtrader/pedido-real"
import { canonicoDe } from "@/lib/webtrader/corretoras/regras"
import type { Prefill } from "@/components/funded/funded-ticket"
import { COR_PLATAFORMA, ErroWT, NOME_PLATAFORMA, pedirWT } from "./api-corretoras"
import { GestaoAutoCorretora, type EstadoGestaoCorretora } from "@/components/funded/gestao-auto"
import type { PedidoGestao } from "@/lib/mtmfunded/simulado/gestao-auto"
const LayoutPro = dynamic(() => import("@/components/funded/layout-pro"), { ssr: false })

/**
 * O WEBTRADER DE UMA CONTA REAL (TradeLocker ou MT5) — só fala com /api/webtrader/{plataforma}/….
 *
 * Desenha-se com os MESMOS layouts das contas MTM Funded (SIMPLE e PRO): monta um `TraderBase`
 * (components/funded/trader-contexto.tsx) a partir de ContaWT/PosicaoWT/OrdemWT e entrega-o ao
 * layout. Ganha de graça a lista de símbolos, o multi-gráfico, os painéis arrumáveis e os atalhos —
 * sem herdar nada do motor simulado. O que esta conta não tem (regras de prop firm, diário,
 * alertas, bracket TP1-3, trailing, OCO) simplesmente NÃO entra na lista de painéis, em vez de
 * aparecer vazio.
 *
 * Custo e limites (o servidor limita por conta; o ecrã não gasta mais do que precisa):
 *  · posições+pendentes: MT5 de 5 em 5 s, TradeLocker de 3 em 3 s — SÓ com o separador visível;
 *  · saldo/equity de 10 em 10 s; histórico só quando se abre o painel;
 *  · preço do gráfico e do ticket: o FEED DIRECTO da conta (hooks/use-feed-conta: o browser lê a
 *    corretora do cliente — MetaApi SDK web ou TradeLocker) e, só quando ele não existe ou cai, o
 *    feed MTM (grátis, indicativo). Com o feed directo ligado as sondagens acima PARAM: posições,
 *    ordens e conta vêm dele; o servidor só se consulta de minuto a minuto para reconciliar (e
 *    para o estado da gestão automática, que é do servidor). As velas do gráfico vêm da conta pelo
 *    armazém (série conta:<ref>|símbolo:tf) e o P&L é o da corretora, sem calibração.
 *
 * Segurança da negociação real (nada disto mudou): aviso fixo «Conta REAL», confirmação obrigatória
 * na PRIMEIRA ordem de cada conta e negociação num clique desligada por defeito — cada ordem,
 * fecho ou arrasto pede confirmação. Toda a saída de ordens passa por `accao`, e a tradução do
 * rascunho para o corpo da ordem é pura e testada (lib/webtrader/pedido-real.ts): o que a corretora
 * não sabe fazer é recusado em voz alta, nunca reduzido a uma ordem mais simples.
 */

const CHAVE_ACEITE_REAL = (ref: string) => `webtrader_real_aceite:${ref}`

export default function CorretoraTrader(props: { contaRef: string; plataforma: PlataformaWT; altura?: string; prefill: Prefill | null; simboloInicial: string | null; compraPermitida: boolean }) {
  return (
    <UmCliqueProvider accountId={`wt:${props.contaRef}`} investor={false} real>
      <Trader {...props} />
    </UmCliqueProvider>
  )
}

function Trader({ contaRef, plataforma, altura, prefill, simboloInicial, compraPermitida }: { contaRef: string; plataforma: PlataformaWT; altura?: string; prefill: Prefill | null; simboloInicial: string | null; compraPermitida: boolean }) {
  const u = useUmClique()
  const { modo } = useModoWebtrader()
  const [info, setInfo] = useState<{ conta: ContaWT; podeNegociar: boolean; capacidades: CapacidadesWT } | null>(null)
  const [erro, setErro] = useState<{ texto: string; status: number; codigo?: string } | null>(null)
  const [aLigar, setALigar] = useState(false)
  const [posicoes, setPosicoes] = useState<PosicaoWT[]>([])
  const [ordens, setOrdens] = useState<OrdemWT[]>([])
  const [gestaoAuto, setGestaoAuto] = useState<EstadoGestaoCorretora[]>([])
  const [historico, setHistorico] = useState<{ dias: number; linhas: NegocioWT[] } | null>(null)
  const [fichas, setFichas] = useState<Record<string, SimboloFicha>>({})
  const [visiveis, setVisiveis] = useState<string[]>([])
  const [extras, setExtras] = useState<string[]>([])
  const [volume, setVolume] = useState(0.01)
  // App iOS: nunca abre num símbolo cripto (Apple 3.1.5(iii)) — ver lib/ios-sem-cripto.ts.
  const [symbol, setSymbol] = useState<string>(() => {
    const s = simboloInicial?.split(",")[0]
    return (s && !(semCripto() && ehSimboloCripto(s)) ? s : "") || "XAUUSD"
  })
  const [pedeAceite, setPedeAceite] = useState<null | { ok: () => void; nao: () => void }>(null)
  const intervalo = plataforma === "mt5" ? 5000 : 3000
  // O feed precisa dos símbolos visíveis e a ficha precisa do feed; as refs quebram a ordem circular.
  const precisosRef = useRef<string[]>([symbol])
  const fichaFeedRef = useRef<(s: string) => ReturnType<ReturnType<typeof useFeedConta>["ficha"]>>(() => null)

  /**
   * Leituras com TRAVÃO e ORDEM (11/12): com a MetaApi lenta (até 10 s) a sondagem de 5 s empilhava
   * pedidos, e uma resposta pedida ANTES de um fecho podia chegar depois e repor a posição fechada.
   * Agora: uma leitura de cada tipo de cada vez, e só se aplica a resposta mais recente.
   */
  const emCurso = useRef({ conta: false, posicoes: false })
  const geracao = useRef(0)
  const [posicoesFalharam, setPosicoesFalharam] = useState<number | null>(null)
  const lerConta = useCallback(async () => {
    if (emCurso.current.conta) return
    emCurso.current.conta = true
    try {
      setInfo(await pedirWT(plataforma, "conta", { conta: contaRef }))
      setErro(null)
    } catch (e) {
      setErro({ texto: (e as Error).message, status: (e as ErroWT).status ?? 0, codigo: String((e as ErroWT).dados?.code ?? "") })
    } finally {
      emCurso.current.conta = false
    }
  }, [plataforma, contaRef])
  const lerPosicoes = useCallback(async (forcar = false) => {
    if (emCurso.current.posicoes && !forcar) return
    emCurso.current.posicoes = true
    const minha = ++geracao.current
    try {
      const d = await pedirWT<{ posicoes: PosicaoWT[]; ordens: OrdemWT[]; gestaoAuto?: EstadoGestaoCorretora[] }>(plataforma, "posicoes", { conta: contaRef })
      if (minha !== geracao.current) return
      setPosicoes(d.posicoes); setOrdens(d.ordens)
      // O estado da gestão automática vem do SERVIDOR na mesma leitura: um botão aceso significa «o
      // servidor está a gerir esta posição», nunca «este browser gostaria de gerir».
      setGestaoAuto(d.gestaoAuto ?? [])
      setPosicoesFalharam(null)
    } catch {
      // Antes calava-se: o ecrã continuava a mostrar posições velhas sem aviso nenhum.
      if (minha === geracao.current) setPosicoesFalharam((x) => x ?? Date.now())
    } finally {
      if (minha === geracao.current) emCurso.current.posicoes = false
    }
  }, [plataforma, contaRef])
  const lerHistorico = useCallback(async (dias: number) => {
    try {
      const r = await pedirWT<{ historico: NegocioWT[] }>(plataforma, "historico", { conta: contaRef, query: { dias } })
      setHistorico({ dias, linhas: r.historico })
    } catch (e) {
      setHistorico({ dias, linhas: [] })
      setErro({ texto: (e as Error).message, status: 0 })
    }
  }, [plataforma, contaRef])

  /**
   * O FEED DIRECTO DA CONTA. `precisos` (símbolo, lista visível, posições) é o que ele subscreve;
   * `fonte` diz de onde vêm os números: 'conta' = corretora do cliente, 'mtm' = feed indicativo.
   */
  const feed = useFeedConta(contaRef, precisosRef.current)
  const directo = feed.fonte === "conta"

  // Leituras só com o separador visível; pára escondido e retoma ao voltar. Com o feed directo
  // ligado ficam só como reconciliação de minuto a minuto (gestão automática + rede de segurança).
  useEffect(() => {
    let iv1: ReturnType<typeof setInterval> | null = null
    let iv2: ReturnType<typeof setInterval> | null = null
    const ligar = () => {
      if (iv1) return
      void lerConta(); void lerPosicoes()
      iv1 = setInterval(() => void lerPosicoes(), directo ? 60_000 : intervalo)
      iv2 = setInterval(() => void lerConta(), directo ? 60_000 : 10_000)
    }
    const desligar = () => { if (iv1) clearInterval(iv1); if (iv2) clearInterval(iv2); iv1 = iv2 = null }
    const mudou = () => (document.visibilityState === "hidden" ? desligar() : ligar())
    // Aberto num separador escondido (pré-carga, app em segundo plano): só lê quando se vê.
    if (document.visibilityState !== "hidden") ligar()
    document.addEventListener("visibilitychange", mudou)
    return () => { desligar(); document.removeEventListener("visibilitychange", mudou) }
  }, [lerConta, lerPosicoes, intervalo, directo])

  // Posições e ordens do feed directo entram no mesmo estado que a sondagem enchia — o resto do
  // ecrã não distingue. Comparam-se serializadas: o feed devolve listas novas a cada leitura.
  const chavePosFeed = directo ? JSON.stringify(feed.posicoes) : null
  const chaveOrdFeed = directo ? JSON.stringify(feed.ordens) : null
  useEffect(() => { if (directo && feed.posicoes) setPosicoes(feed.posicoes) }, [chavePosFeed]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (directo && feed.ordens) setOrdens(feed.ordens) }, [chaveOrdFeed]) // eslint-disable-line react-hooks/exhaustive-deps

  // As velas do gráfico vêm da conta enquanto o feed directo estiver ligado (armazém, série própria).
  useEffect(() => {
    if (!directo || !feed.velas) { definirFonteVelas(null); return }
    definirFonteVelas({ chave: `conta:${contaRef}`, cobre: feed.cobre, pedir: feed.velas })
    return () => definirFonteVelas(null)
  }, [directo, feed.velas, feed.cobre, contaRef])

  /** A ficha do catálogo MTM (gráfico, casas decimais, lote mínimo) — a mesma promessa da pré-carga. */
  const obterFicha = useCallback(async (nome: string): Promise<SimboloFicha | null> => {
    const s = await fichaDe(nome)
    if (s) { setFichas((f) => (f[s.symbol] ? f : { ...f, [s.symbol]: s })); return s }
    // Símbolo que só existe na corretora: ficha mínima derivada da spec (MetaApi) / instrumento (TL).
    const m = fichaFeedRef.current(nome)
    if (!m) return null
    const minima: SimboloFicha = { ...m, nome: m.nome ?? undefined, spread_pontos: 0, comissao_lote: 0, alavancagem_max: 100 }
    setFichas((f) => (f[minima.symbol] ? f : { ...f, [minima.symbol]: minima }))
    return minima
  }, [])
  useEffect(() => { void obterFicha(symbol) }, [symbol, obterFicha])
  const ficha = fichas[symbol] ?? null
  useEffect(() => { if (ficha) setVolume((v) => Math.max(ficha.volume_min, Math.min(v, ficha.volume_max))) }, [ficha?.symbol]) // eslint-disable-line react-hooks/exhaustive-deps

  const selecionar = useCallback((s: SimboloFicha) => { setFichas((f) => ({ ...f, [s.symbol]: s })); setSymbol(s.symbol) }, [])
  const selecionarPorNome = useCallback(async (nome: string) => { const s = await obterFicha(nome); if (s) selecionar(s) }, [obterFicha, selecionar])

  const precisos = useMemo(
    () => [...new Set([symbol, ...visiveis, ...extras, ...posicoes.map((p) => p.symbol), ...ordens.map((o) => o.symbol)])].slice(0, 40),
    [symbol, visiveis, extras, posicoes, ordens],
  )
  precisosRef.current = precisos
  fichaFeedRef.current = feed.ficha
  const vivos = feed.vivos
  const mapa: MapaPrecos = useMemo(() => Object.fromEntries(Object.entries(vivos).map(([s, p]) => [s, { symbol: s, bid: p.bid, ask: p.ask }])), [vivos])

  /**
   * P&L AO VIVO — o lucro deixa de esperar pela corretora para se mexer.
   *
   * As posições vêm de 3 em 3 s (mais a cache do servidor) e o saldo de 10 em 10, enquanto os
   * preços chegam a este mesmo ecrã a ~135 ms. Era isso a «diferença enorme» para a plataforma da
   * corretora: ela calcula o número, nós esperávamos por ele.
   *
   * Calibra-se a cada sondagem — `posicoes` só muda de referência quando a resposta nova chega —
   * e entre sondagens aplica-se o factor ao preço novo. Nada disto decide ordens: é só o que se vê.
   */
  const calibracoes = useRef<Record<string, Calibracao>>({})
  useEffect(() => {
    const novas: Record<string, Calibracao> = {}
    for (const p of posicoes) {
      // Sem calibrar agora (posição em cima da entrada, preço velho), mantém-se a anterior se a
      // houver: ela vale CALIBRACAO_VALIDA_MS e o módulo trata de a deixar cair sozinha.
      const c = calibrar(p, vivos[p.symbol]) ?? calibracoes.current[p.id]
      if (c) novas[p.id] = c
    }
    calibracoes.current = novas
    // De propósito só em `posicoes`: é a chegada da sondagem que recalibra, não cada tick.
  }, [posicoes]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Flutuante de agora: a soma do que se está a mostrar em cada linha. */
  const flutuanteAoVivo = useMemo(() => {
    let total = 0
    let algumAoVivo = false
    for (const p of posicoes) {
      const { valor, aoVivo } = lucroAoVivo(p, vivos[p.symbol], calibracoes.current[p.id])
      if (valor == null) return null
      total += valor
      if (aoVivo) algumAoVivo = true
    }
    return algumAoVivo ? total : null
  }, [posicoes, vivos])

  /** A primeira ordem de cada conta real exige aceitar o aviso, sempre, com ou sem um clique. */
  const garantirAceite = useCallback(() => new Promise<void>((ok, falha) => {
    let aceite = false
    try { aceite = localStorage.getItem(CHAVE_ACEITE_REAL(contaRef)) != null } catch { aceite = false }
    if (aceite) return ok()
    setPedeAceite({
      ok: () => { try { localStorage.setItem(CHAVE_ACEITE_REAL(contaRef), new Date().toISOString()) } catch { /* só nesta página */ } setPedeAceite(null); ok() },
      nao: () => { setPedeAceite(null); falha(new AccaoCancelada()) },
    })
  }), [contaRef])

  /**
   * Depois de uma ordem (que sai SEMPRE pelo servidor): com o feed directo a lista actualiza por
   * ele — a MetaApi empurra, a TradeLocker relê-se já — e não por um GET cheio; sem feed, relê-se.
   */
  const depoisDeEscrever = useCallback(() => {
    if (directo) { feed.actualizarAgora(); return }
    // Depois de uma escrita lê-se já, mesmo com uma sondagem em curso (essa é descartada).
    void lerPosicoes(true); void lerConta()
  }, [directo, feed.actualizarAgora, lerPosicoes, lerConta]) // eslint-disable-line react-hooks/exhaustive-deps

  const accao = useCallback(async (descricao: string, acao: string, corpo: Record<string, unknown>, confirmar = true) => {
    await garantirAceite()
    const r = await u.executar(descricao, () => pedirWT(plataforma, acao, { conta: contaRef, metodo: "POST", corpo }), { confirmar })
    depoisDeEscrever()
    return r
  }, [u, plataforma, contaRef, garantirAceite, depoisDeEscrever])
  /**
   * O pedido sem passar pela negociação num clique — para o GRÁFICO, que já passa as acções dele por
   * `executar` (grafico-leve: confirmação, protecção contra repetidos, aviso). Com `accao` havia dois
   * `executar` encaixados: dois avisos «feito» e a contagem de «a enviar» a dobrar.
   */
  const chamar = useCallback(async (acao: string, corpo: Record<string, unknown>) => {
    await garantirAceite()
    const r = await pedirWT(plataforma, acao, { conta: contaRef, metodo: "POST", corpo })
    depoisDeEscrever()
    return r
  }, [plataforma, contaRef, garantirAceite, depoisDeEscrever])

  /** As acções do gráfico falam a língua do trader das contas MTM Funded; aqui traduzem-se. */
  const executar = useCallback((acao: string, corpo: Record<string, unknown>) => {
    if (acao === "modificar") return chamar("modificar", { alvo: "posicao", id: corpo.positionId, sl: corpo.sl, tp: corpo.tp })
    if (acao === "modificar_pendente") return chamar("modificar", { alvo: "ordem", id: corpo.orderId, preco: corpo.preco, sl: corpo.sl, tp: corpo.tp })
    return chamar(acao, corpo)
  }, [chamar])

  /** Deploy de uma conta MT5 desligada — só por clique, com confirmação (pode demorar ~1 min). */
  const ligarConta = async () => {
    if (!window.confirm("Ligar esta conta MT5 à corretora? Pode demorar cerca de 1 minuto. Depois de algum tempo parada, a MetaApi volta a desligá-la.")) return
    setALigar(true)
    try {
      await pedirWT(plataforma, "ligar", { conta: contaRef, metodo: "POST", corpo: {} })
      setErro({ texto: "A ligar à corretora… a página volta a tentar sozinha.", status: 0 })
      setTimeout(() => { void lerConta(); void lerPosicoes() }, 30_000)
    } catch (e) {
      setErro({ texto: (e as Error).message, status: (e as ErroWT).status ?? 0 })
    } finally {
      setALigar(false)
    }
  }
  const botaoLigar = erro?.codigo === "mt5_desligada" && (
    <button disabled={aLigar} onClick={() => void ligarConta()} className="rounded-lg bg-violet-400 px-3 py-1.5 text-[12px] font-bold text-black disabled:opacity-40">
      {aLigar ? "A ligar…" : "Ligar conta"}
    </button>
  )
  const semCancelar = (p: Promise<unknown>) => p.catch((e) => { if (!(e instanceof AccaoCancelada)) throw e })

  if (erro && !info) {
    return (
      <div className="space-y-2 p-6 text-center text-[13px]">
        <p className="text-rose-300">{erro.texto}</p>
        {botaoLigar}
        {erro.status === 402 && compraPermitida && <a href="/upgrade" className="inline-block font-semibold text-[#D2A63C] underline">Ver planos</a>}
        {erro.status === 401 && <p className="text-zinc-500">Volta a entrar com as credenciais desta conta.</p>}
      </div>
    )
  }
  if (!info) return <div className="grid place-items-center p-10"><Loader2 className="h-6 w-6 animate-spin" style={{ color: COR_PLATAFORMA[plataforma] }} /></div>

  const podeNegociar = info.podeNegociar
  const capacidades = info.capacidades
  const digitos = ficha?.digits ?? 5
  // Com o feed directo, saldo/equity/margem são os que a corretora acabou de dar ao browser.
  const c = (directo && feed.conta) ? feed.conta : info.conta
  const moeda = c.moeda ? ` ${c.moeda}` : ""
  // O saldo só muda quando uma posição FECHA — e aí a sondagem trá-lo. O que se mexe entre
  // sondagens é o flutuante, e com ele a equity. Se não der para calcular, fica o número da
  // corretora: mais vale atrasado do que inventado.
  // Com o feed directo não há calibração: o número é o da corretora, no instante em que ela o deu.
  const flutuanteMostrado = directo ? c.flutuante : flutuanteAoVivo ?? c.flutuante
  const equityMostrada = directo ? c.equity : (flutuanteAoVivo != null ? equityAoVivo(c.saldo, flutuanteAoVivo) : null) ?? c.equity
  const metricas: Array<[string, string, string?]> = [
    ["Saldo", `${usd(c.saldo)}${moeda}`], ["Equity", `${usd(equityMostrada)}${moeda}`],
    ["Flutuante", `${usd(flutuanteMostrado)}${moeda}`, (flutuanteMostrado ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"],
    ["Margem", `${usd(c.margem)}${moeda}`], ["Margem livre", `${usd(c.margemLivre)}${moeda}`],
    // Mesma linha, mesma ordem que no trader das contas MTM Funded (funded-trader.tsx).
    ["Nível margem", c.nivelMargem == null ? "—" : `${c.nivelMargem.toFixed(0)}%`],
  ]

  /**
   * A ordem vinda do rascunho partilhado (os botões grandes do SIMPLE, a ferramenta do gráfico):
   * traduz-se com a função pura e testada, e sai pelo MESMO `accao` do ticket — aceite da conta
   * real primeiro, confirmação depois.
   */
  const enviarPedido = async (p: Parameters<TraderBase["enviarPedido"]>[0], sym: string) => {
    const r = ordemParaCorretora(p as never, sym, capacidades)
    if (!r.ok) throw new Error(r.erro)
    return accao(r.descricao, "ordem", { ...r.corpo })
  }

  const paineis: PainelTrader[] = [
    {
      chave: "posicoes", nome: "Posições", icone: Wallet, contagem: posicoes.length, principal: true,
      conteudo: () => (
        <div className="overflow-x-auto">
          <TabelaPosicoes posicoes={posicoes} digitos={digitos} podeNegociar={podeNegociar} mapa={mapa} gestaoAuto={gestaoAuto}
            vivos={vivos} calibracoes={calibracoes.current} directo={directo}
            onFechar={(p, v) => semCancelar(accao(`Fechar ${v ? `${v} de ` : ""}${p.volume} ${p.simboloCorretora}`, "fechar", { positionId: p.id, volume: v }))}
            onModificar={(p, sl, tp) => semCancelar(accao(textoNiveis(p.simboloCorretora, p, sl, tp), "modificar", { alvo: "posicao", id: p.id, sl, tp, ...pedidoRemover(plataforma, p, sl, tp) }))}
            /* Ligar gestão automática é autorizar o servidor a mexer neste SL: passa pelo MESMO caminho
               de uma ordem (aceite da conta real + confirmação), nunca em silêncio. */
            onGestaoAuto={(p, descricao, pedido, confirmar) => accao(descricao, "gestao-auto", { positionId: p.id, digits: digitos, gestao: pedido }, confirmar)} />
        </div>
      ),
    },
    {
      chave: "ordens", nome: "Pendentes", icone: ListOrdered, contagem: ordens.length, principal: true,
      conteudo: () => (
        <div className="overflow-x-auto">
          <TabelaOrdens ordens={ordens} digitos={digitos} podeNegociar={podeNegociar}
            onCancelar={(o) => semCancelar(accao(`Cancelar ${o.tipo} ${o.simboloCorretora}`, "cancelar", { orderId: o.id }))}
            onModificar={(o, preco, sl, tp) => semCancelar(accao(`Mover ${o.tipo} ${o.simboloCorretora}`, "modificar", { alvo: "ordem", id: o.id, preco, sl, tp, ...pedidoRemover(plataforma, o, sl, tp) }))} />
        </div>
      ),
    },
    {
      chave: "historico", nome: "Histórico", icone: History, principal: true,
      conteudo: () => <PainelHistorico estado={historico} ler={lerHistorico} />,
    },
    {
      chave: "simbolos", nome: "Símbolos da corretora", icone: Search,
      conteudo: () => <div className="p-2"><PesquisaSimbolo plataforma={plataforma} contaRef={contaRef} atual={symbol} lista={directo ? feed.simbolosCorretora : null} onEscolher={(s) => void selecionarPorNome(s)} /></div>,
    },
    { chave: "registo", nome: "Registo", icone: ScrollText, conteudo: () => <PainelRegisto /> },
    {
      chave: "conta", nome: "A minha conta", icone: User,
      conteudo: () => (
        <div className="space-y-2 p-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded px-1.5 py-0.5 text-[10.5px] font-bold text-black" style={{ background: COR_PLATAFORMA[plataforma] }}>{NOME_PLATAFORMA[plataforma]}</span>
            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10.5px] font-bold text-rose-300">CONTA REAL</span>
            {botaoLigar}
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-white/10 bg-[#0d0f15] p-2">
            {metricas.map(([k, v, cor]) => (
              <span key={k} className="flex flex-col leading-tight">
                <span className="text-[9.5px] uppercase tracking-wide text-zinc-500">{k}</span>
                <span className={`font-mono ${cor ?? "text-white"}`}>{v}</span>
              </span>
            ))}
          </div>
          {podeNegociar && <div className="rounded-lg border border-white/10 bg-[#0d0f15] p-2"><InterruptorUmClique variante="cartao" /></div>}
          <p className="flex items-start gap-1.5 rounded-lg border border-white/10 bg-[#0d0f15] p-2 text-[11px] leading-snug text-zinc-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Nesta conta {NOME_PLATAFORMA[plataforma]}: ordens a mercado, limit e stop com SL/TP nativos, fecho parcial e mover pendentes.
            TP1-3 em bracket, trailing, OCO, regras, diário e alertas só existem nas contas MTM Funded.
            {directo ? " Cotações, velas e posições vêm directamente da tua corretora (ligação da tua conta, lida pelo teu browser); as ordens saem pelo servidor MTM." : " Preço no ecrã é indicativo (feed MTM); a execução é ao preço da corretora."}
          </p>
          {!contaRef.startsWith("tradelocker:sessao:") && <PartilharAuditoria contaRef={contaRef} podeGerir />}
        </div>
      ),
    },
  ]

  const t: TraderBase = {
    accountId: `wt:${contaRef}`,
    posicoes: posicoes.map((p) => ({ id: p.id, symbol: p.symbol, direcao: p.direcao, volume: p.volume, preco_entrada: p.precoEntrada, sl: p.sl, tp: p.tp })),
    // Stop Limit fica fora do gráfico: arrastar a linha mexia no stop sem o limite. Vê-se e cancela-se no painel.
    ordens: ordens.flatMap((o) => o.tipo === "stop_limit" ? [] : [{ id: o.id, symbol: o.symbol, direcao: o.direcao, tipo: o.tipo, volume: o.volume, preco: o.preco, sl: o.sl, tp: o.tp }]),
    mapa, vivos, fichas, simbolo: ficha, volume, setVolume, podeNegociar,
    selecionar, selecionarPorNome, obterFicha, executar, enviarPedido, setVisiveis, setExtras,
    prefill, simboloInicial, metricas,
    carteira: {
      nome: `${NOME_PLATAFORMA[plataforma]} · conta real`,
      alavancagem: ficha?.alavancagem_max || 100, margemLivre: c.margemLivre, saldo: c.saldo,
      equity: c.equity, flutuante: c.flutuante, nivelMargem: c.nivelMargem ?? null,
    },
    // Regras de prop firm, diário e alertas não existem nesta conta: nada a desenhar no gráfico.
    // As negociações do histórico (quando o painel o pediu): cada uma é uma entrada ou uma saída.
    negocios: (historico?.linhas ?? []).flatMap((n) => {
      const em = n.em ? Math.floor(new Date(n.em).getTime() / 1000) : NaN
      if (!n.direcao || !Number.isFinite(em)) return []
      const saida = n.estado === "fechado"
      return [{ id: n.id, symbol: n.symbol, em, preco: n.preco, direcao: n.direcao, tipo: saida ? "saida" as const : "entrada" as const, lucro: saida ? n.lucro : null }]
    }),
    alertasGrafico: () => [],
    avisos: (
      <>
        <div className="flex flex-wrap items-center gap-2 bg-rose-500/10 px-3 py-1 text-[11px]">
          <span className="rounded px-1.5 py-0.5 text-[10.5px] font-bold text-black" style={{ background: COR_PLATAFORMA[plataforma] }}>{NOME_PLATAFORMA[plataforma]}</span>
          <span className="font-bold text-rose-300">CONTA REAL</span>
          <span className="min-w-0 truncate text-rose-200/80">as ordens são executadas na tua corretora</span>
          <BadgeFonte directo={directo} estado={feed.estado} />
        </div>
        {erro && <p className="flex items-center gap-2 px-3 py-1 text-[11.5px] text-amber-300">{erro.texto} {botaoLigar}</p>}
        {!erro && posicoesFalharam != null && (
          <p role="status" className="px-3 py-1 text-[11.5px] text-amber-300">
            A corretora não respondeu à última leitura: as posições podem estar desatualizadas. A tentar de novo…
          </p>
        )}
      </>
    ),
    paineis, chavePaineis: "webtrader_real_separador",
    ticket: <TicketReal
      symbol={symbol} digitos={digitos} volumeMin={ficha?.volume_min ?? 0.01} passo={ficha?.volume_step ?? 0.01}
      bid={vivos[symbol]?.bid} ask={vivos[symbol]?.ask} podeNegociar={podeNegociar} capacidades={capacidades} prefill={prefill}
      onEnviar={(p) => semCancelar(accao(
        `${p.direcao === "buy" ? "Comprar" : "Vender"} ${p.volume} ${symbol}${p.tipo === "stop_limit" ? ` stop limit @ ${p.preco} → ${p.precoLimite}` : p.tipo !== "mercado" ? ` ${p.tipo} @ ${p.preco}` : " a mercado"}`,
        "ordem", { symbol, ...p },
      ))}
    />,
    ferramentaGrafico: true,
  }

  return (
    <div className="relative flex flex-col overflow-hidden bg-[#131722] text-white" style={{ height: altura ?? "calc(100dvh - 120px)", minHeight: "min(420px, 100dvh)" }}>
      {modo === "pro" ? <LayoutPro t={t} /> : <LayoutSimples t={t} />}
      {pedeAceite && (
        <div className="fixed inset-0 z-[1002] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Conta real">
          <div className="w-full max-w-sm rounded-xl border border-rose-500/40 bg-[#131722] p-4 text-[12.5px] shadow-2xl">
            <p className="mb-2 flex items-center gap-1.5 text-[14px] font-bold text-rose-300"><AlertTriangle className="h-4 w-4" /> Conta real</p>
            <AceiteReal onOk={pedeAceite.ok} onNao={pedeAceite.nao} plataforma={plataforma} />
          </div>
        </div>
      )}
    </div>
  )
}

/** Badge discreto: de onde vêm os números que o trader está a ver. */
function BadgeFonte({ directo, estado }: { directo: boolean; estado: string }) {
  if (directo) return <span title="O teu browser lê a tua corretora directamente (só leitura)" className="ml-auto rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">Dados da tua corretora</span>
  const aLigar = estado === "a_ligar"
  return <span title={aLigar ? "A ligar à tua corretora…" : "Preço do feed MTM; a execução é ao preço da corretora"} className="ml-auto rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-400">{aLigar ? "A ligar à corretora…" : "Preço indicativo MTM"}</span>
}

function AceiteReal({ onOk, onNao, plataforma }: { onOk: () => void; onNao: () => void; plataforma: PlataformaWT }) {
  const [marcado, setMarcado] = useState(false)
  return (
    <>
      <p className="leading-relaxed text-zinc-200">Conta real — as ordens são executadas na tua corretora ({NOME_PLATAFORMA[plataforma]}), com dinheiro real. Ganhos e perdas são reais e a MTM não os pode reverter.</p>
      <label className="mt-3 flex items-start gap-2 text-zinc-300">
        <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} className="mt-0.5 h-4 w-4 accent-rose-500" />
        Percebi que esta é uma conta real.
      </label>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onNao} className="flex-1 rounded-lg border border-white/10 py-2 text-zinc-300">Cancelar</button>
        <button type="button" disabled={!marcado} onClick={onOk} className="flex-[2] rounded-lg bg-rose-500 py-2 font-bold text-white disabled:opacity-40">Continuar</button>
      </div>
    </>
  )
}

/**
 * PERÍODOS DO HISTÓRICO.
 *
 * `dias` é o que se pede ao servidor (a rota aceita 1 a 90). O «Hoje» pede as últimas 24 h e depois
 * corta na meia-noite LOCAL — senão «hoje», às 9 da manhã, trazia metade de ontem, que é tudo menos
 * o que quem carrega no botão espera ver. Semana e Mês são janelas a rolar (7 e 30 dias), como é
 * hábito num histórico de trading; o título de cada botão di-lo, para não restar dúvida.
 */
const PERIODOS_HISTORICO = [
  { chave: 'hoje', nome: 'Hoje', dias: 1, desdeMeiaNoite: true, titulo: 'Desde a meia-noite de hoje', vazio: 'Sem negócios hoje.' },
  { chave: 'semana', nome: 'Semana', dias: 7, desdeMeiaNoite: false, titulo: 'Últimos 7 dias', vazio: 'Sem negócios nos últimos 7 dias.' },
  { chave: 'mes', nome: 'Mês', dias: 30, desdeMeiaNoite: false, titulo: 'Últimos 30 dias', vazio: 'Sem negócios nos últimos 30 dias.' },
  { chave: 'trimestre', nome: '90 dias', dias: 90, desdeMeiaNoite: false, titulo: 'Últimos 90 dias (o máximo que a corretora dá)', vazio: 'Sem negócios nos últimos 90 dias.' },
] as const

/** O histórico é caro: só se lê quando o painel aparece, e depois a cada mudança de período. */
function PainelHistorico({ estado, ler }: {
  estado: { dias: number; linhas: NegocioWT[] } | null
  ler: (dias: number) => Promise<void>
}) {
  const [periodo, setPeriodo] = useState<(typeof PERIODOS_HISTORICO)[number]>(PERIODOS_HISTORICO[2])
  useEffect(() => { if (estado?.dias !== periodo.dias) void ler(periodo.dias) }, [periodo.dias, estado?.dias, ler])

  const linhas = useMemo(() => {
    if (!estado) return null
    if (!periodo.desdeMeiaNoite) return estado.linhas
    const meiaNoite = new Date(); meiaNoite.setHours(0, 0, 0, 0)
    // Sem data não se pode afirmar que é de hoje — e no «Hoje» é melhor faltar do que mentir.
    return estado.linhas.filter((l) => l.em != null && new Date(l.em).getTime() >= meiaNoite.getTime())
  }, [estado, periodo.desdeMeiaNoite])

  // O total do que está à vista: a pergunta seguinte a «mostra-me hoje» é sempre «quanto deu».
  const total = useMemo(() => {
    if (!linhas?.length) return null
    const comLucro = linhas.filter((l) => l.lucro != null)
    return comLucro.length ? comLucro.reduce((a, l) => a + (l.lucro ?? 0), 0) : null
  }, [linhas])

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 border-b border-white/5 px-2 py-1.5">
        {PERIODOS_HISTORICO.map((p) => (
          <button key={p.chave} onClick={() => setPeriodo(p)} title={p.titulo}
            aria-pressed={p.chave === periodo.chave}
            className={`rounded px-2 py-1 text-[11px] ${p.chave === periodo.chave ? 'bg-white/15 text-white' : 'text-zinc-400 hover:bg-white/5'}`}>
            {p.nome}
          </button>
        ))}
        {total != null && (
          <span className="ml-auto pr-1 font-mono text-[11px]">
            <span className="text-zinc-500">Total </span>
            <span className={total >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{usd(total)}</span>
          </span>
        )}
      </div>
      {linhas == null
        ? <Loader2 className="m-4 h-4 w-4 animate-spin" />
        : <div className="overflow-x-auto"><TabelaHistorico linhas={linhas} vazio={periodo.vazio} /></div>}
    </div>
  )
}

function PesquisaSimbolo({ plataforma, contaRef, atual, lista: listaFeed, onEscolher }: { plataforma: PlataformaWT; contaRef: string; atual: string; lista: string[] | null; onEscolher: (s: string) => void }) {
  const [q, setQ] = useState("")
  const [lista, setLista] = useState<SimboloWT[]>([])
  const [aberta, setAberta] = useState(true)
  const t = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!aberta) return
    if (t.current) clearTimeout(t.current)
    // Com o feed directo a lista da corretora já está no browser: pesquisa-se aqui, sem ir ao servidor.
    if (listaFeed) {
      const termo = q.trim().toUpperCase()
      const r = listaFeed.map((s) => ({ symbol: canonicoDe(s), simboloCorretora: s, nome: null })).filter((s) => !termo || s.symbol.includes(termo) || s.simboloCorretora.toUpperCase().includes(termo)).slice(0, 80)
      setLista(semCripto() ? r.filter((x) => !ehSimboloCripto(x.symbol) && !ehSimboloCripto(x.simboloCorretora)) : r)
      return
    }
    t.current = setTimeout(async () => {
      try {
        const r = (await pedirWT<{ simbolos: SimboloWT[] }>(plataforma, "simbolos", { conta: contaRef, query: { q } })).simbolos
        // App iOS: a pesquisa na corretora não lista cripto (Apple 3.1.5(iii)).
        setLista(semCripto() ? r.filter((x) => !ehSimboloCripto(x.symbol) && !ehSimboloCripto(x.simboloCorretora)) : r)
      } catch { setLista([]) }
    }, 350)
  }, [q, aberta, plataforma, contaRef, listaFeed])
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-2">
        <Search className="h-3.5 w-3.5 text-zinc-500" />
        <input value={q} onFocus={() => setAberta(true)} onChange={(e) => setQ(e.target.value)} placeholder={`${atual} — procurar símbolo da corretora`} className="h-9 flex-1 bg-transparent text-[12.5px] text-white outline-none" />
        {q && <button onClick={() => setQ("")} aria-label="limpar"><X className="h-3.5 w-3.5 text-zinc-500" /></button>}
      </div>
      <div className="max-h-[50dvh] overflow-y-auto rounded-lg border border-white/10">
        {lista.length === 0 ? <p className="p-3 text-[12px] text-zinc-500">Escreve para procurar nos símbolos desta corretora.</p> : lista.map((s) => (
          <button key={s.simboloCorretora} onClick={() => onEscolher(s.symbol)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-white/5">
            <span className="font-semibold">{s.symbol}</span><span className="font-mono text-zinc-500">{s.simboloCorretora}</span>
            {s.nome && <span className="ml-auto truncate text-zinc-500">{s.nome}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * O TICKET DA CONTA REAL — campos escritos à mão, validados em lib/webtrader/ticket.ts.
 * Lê o LADO do rascunho partilhado (quando existe): tocar em SELL no SIMPLE abre o ticket já no
 * lado certo, como nas contas MTM Funded. Quem envia continua a ser este formulário.
 */
function TicketReal({ symbol, digitos, volumeMin, passo, bid, ask, podeNegociar, capacidades, prefill, onEnviar }: {
  symbol: string; digitos: number; volumeMin: number; passo: number; bid?: number; ask?: number; podeNegociar: boolean; capacidades: CapacidadesWT
  prefill: Prefill | null
  onEnviar: (p: { direcao: "buy" | "sell"; tipo: "mercado" | "limit" | "stop" | "stop_limit"; volume: number; preco: number | null; precoLimite: number | null; sl: number | null; tp: number | null }) => Promise<unknown>
}) {
  const [tipo, setTipo] = useState<"mercado" | "limit" | "stop" | "stop_limit">("mercado")
  const [precoLimite, setPrecoLimite] = useState("")
  const [volume, setVolume] = useState(String(volumeMin))
  const [preco, setPreco] = useState("")
  const [sl, setSl] = useState(prefill?.sl ? String(prefill.sl) : "")
  const [tp, setTp] = useState(prefill?.tp ? String(prefill.tp) : "")
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { setVolume(String(volumeMin)) }, [symbol, volumeMin])
  const u = useUmClique()
  const k = useRascunhoOpcional()
  const lado = k?.r.lado ?? null
  const enviar = async (direcao: "buy" | "sell") => {
    setErro(null)
    // Números com vírgula ou ponto; lixo («abc», «1,2,3») dá erro aqui em vez de seguir como null
    // (um SL mal escrito saía SEM SL para a corretora). Lote no passo e acima do mínimo.
    const v = validarTicketReal({ tipo, volume, preco, precoLimite, sl, tp, volumeMin, passo })
    if (!v.ok) return setErro(v.erro)
    setAEnviar(true)
    try { await onEnviar({ direcao, tipo, volume: v.volume, preco: v.preco, precoLimite: v.precoLimite, sl: v.sl, tp: v.tp }) } catch (e) { setErro((e as Error).message) } finally { setAEnviar(false) }
  }
  const input = "h-9 w-full rounded-md border border-white/10 bg-black px-2 font-mono text-[12.5px] text-white"
  const realce = (l: "buy" | "sell") => (lado === l ? " ring-2 ring-white/70" : "")
  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-[#0d0f15] p-2.5 text-[12px]">
      <div className="flex items-center justify-between"><span className="font-semibold">{symbol}</span><span className="text-[10.5px] text-rose-300">ordem real</span></div>
      <div className={`grid ${capacidades.stopLimit ? "grid-cols-4" : "grid-cols-3"} gap-1 rounded-md bg-black/40 p-0.5`}>
        {(["mercado", "limit", "stop", "stop_limit"] as const).filter((x) => (x === "mercado" ? capacidades.mercado : x === "stop_limit" ? capacidades.stopLimit : capacidades[x])).map((x) => (
          <button key={x} onClick={() => setTipo(x)} className={`rounded py-1 ${tipo === x ? "bg-white/10 text-white" : "text-zinc-500"}`}>{x === "mercado" ? "Mercado" : x === "limit" ? "Limit" : x === "stop" ? "Stop" : "Stop Limit"}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <label className="text-zinc-400">Volume (lotes)<input inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} aria-label="volume em lotes" className={input} /></label>
        {tipo !== "mercado" && <label className="text-zinc-400">{tipo === "stop_limit" ? "Preço stop" : "Preço"}<input inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} className={input} /></label>}
        {tipo === "stop_limit" && <label className="text-zinc-400" title="Quando o preço chega ao stop, a corretora põe uma limit a este preço">Preço limite<input inputMode="decimal" value={precoLimite} onChange={(e) => setPrecoLimite(e.target.value)} className={input} /></label>}
        <label className="text-zinc-400">SL<input inputMode="decimal" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="opcional" className={input} /></label>
        <label className="text-zinc-400">TP<input inputMode="decimal" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="opcional" className={input} /></label>
      </div>
      {erro && <p className="text-[11px] text-rose-300">{erro}</p>}
      {podeNegociar ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button disabled={aEnviar || u.ocupado} onClick={() => void enviar("sell")} aria-label={`Vender ${volume} ${symbol}${u.ligado ? " (num clique)" : ""}`} className={`min-h-[48px] rounded-md bg-[#F7525F] py-2 font-bold text-white disabled:opacity-40${realce("sell")}`}>SELL<br /><span className="font-mono text-[11px] font-normal">{bid != null ? bid.toFixed(digitos) : "—"}</span></button>
          <button disabled={aEnviar || u.ocupado} onClick={() => void enviar("buy")} aria-label={`Comprar ${volume} ${symbol}${u.ligado ? " (num clique)" : ""}`} className={`min-h-[48px] rounded-md bg-[#2962FF] py-2 font-bold text-white disabled:opacity-40${realce("buy")}`}>BUY<br /><span className="font-mono text-[11px] font-normal">{ask != null ? ask.toFixed(digitos) : "—"}</span></button>
        </div>
      ) : <p className="text-zinc-500">Conta só em leitura.</p>}
    </div>
  )
}

/**
 * Campo de SL/TP apagado = TIRAR o nível (só MT5/MT4 o fazem pelo WebTrader). Antes o servidor recebia
 * `null`, lia «não mexer» e a ordem saía sem efeito. Nas outras plataformas fica como estava.
 */
function pedidoRemover(plataforma: string, atual: { sl: number | null; tp: number | null }, sl: number | null, tp: number | null) {
  if (plataforma !== "mt5") return {}
  return { ...(sl == null && atual.sl != null ? { removerSl: true } : {}), ...(tp == null && atual.tp != null ? { removerTp: true } : {}) }
}
function textoNiveis(simbolo: string, atual: { sl: number | null; tp: number | null }, sl: number | null, tp: number | null) {
  if (sl == null && atual.sl != null) return `Tirar o SL de ${simbolo}`
  if (tp == null && atual.tp != null) return `Tirar o TP de ${simbolo}`
  return `Mudar SL/TP de ${simbolo}`
}

function CelulaNivel({ valor, digitos, onMudar, podeNegociar, rotulo }: { valor: number | null; digitos: number; onMudar: (v: number | null) => void; podeNegociar: boolean; rotulo: string }) {
  const [txt, setTxt] = useState(valor == null ? "" : String(valor))
  useEffect(() => { setTxt(valor == null ? "" : valor.toFixed(digitos)) }, [valor, digitos])
  if (!podeNegociar) return <span className="font-mono">{valor == null ? "—" : valor.toFixed(digitos)}</span>
  return <input aria-label={rotulo} inputMode="decimal" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={() => { const v = txt.trim() === "" ? null : Number(txt.replace(",", ".")); if (v !== valor && (v == null || Number.isFinite(v))) onMudar(v); else if (v != null && !Number.isFinite(v)) setTxt(valor == null ? "" : valor.toFixed(digitos)) }} className="h-8 w-24 rounded border border-white/10 bg-black px-1 font-mono text-[11.5px]" />
}

/**
 * O lucro da linha. Move-se com o preço quando dá para o calcular; quando não dá, mostra o número
 * que a corretora mandou — e o título diz qual dos dois está a ser mostrado, para quem olha saber
 * se está a ver o instante ou a última sondagem.
 */
function CelulaLucro({ pos, preco, cal, directo }: {
  pos: PosicaoWT; preco?: { bid: number; ask: number; fresco: boolean }; cal?: Calibracao; directo: boolean
}) {
  // Feed directo: o lucro é o que a corretora acabou de dar — sem calibração, sem estimativa.
  const { valor, aoVivo } = directo ? { valor: pos.lucro, aoVivo: true } : lucroAoVivo(pos, preco, cal)
  return (
    <td className={`font-mono ${(valor ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}
      title={aoVivo ? "ao preço de agora" : "último valor da corretora"}>
      {usd(valor)}{!aoVivo && <span className="ml-1 text-[9px] text-zinc-600">·</span>}
    </td>
  )
}

function TabelaPosicoes({ posicoes, digitos, podeNegociar, mapa, gestaoAuto, vivos, calibracoes, directo, onFechar, onModificar, onGestaoAuto }: {
  posicoes: PosicaoWT[]; digitos: number; podeNegociar: boolean; mapa: MapaPrecos
  gestaoAuto: EstadoGestaoCorretora[]
  directo: boolean
  vivos: Record<string, { bid: number; ask: number; fresco: boolean }>
  calibracoes: Record<string, Calibracao>
  onFechar: (p: PosicaoWT, volume: number | null) => Promise<unknown>
  onModificar: (p: PosicaoWT, sl: number | null, tp: number | null) => Promise<unknown>
  onGestaoAuto: (p: PosicaoWT, descricao: string, pedido: PedidoGestao, confirmar: boolean) => Promise<unknown>
}) {
  const [parcial, setParcial] = useState<Record<string, string>>({})
  if (!posicoes.length) return <p className="p-3 text-[12px] text-zinc-500">Sem posições abertas.</p>
  return (
    <table className="w-full min-w-[640px] text-[11.5px]">
      <thead className="text-zinc-500"><tr className="text-left"><th className="px-2 py-1">Símbolo</th><th>Lado</th><th>Vol.</th><th>Entrada</th><th>SL</th><th>TP</th><th>Lucro</th><th /></tr></thead>
      <tbody>
        {posicoes.map((p) => (
          <tr key={p.id} className="border-t border-white/5">
            <td className="px-2 py-1"><b>{p.symbol}</b> <span className="font-mono text-zinc-500">{p.simboloCorretora}</span></td>
            <td className={p.direcao === "buy" ? "text-sky-300" : "text-rose-300"}>{p.direcao.toUpperCase()}</td>
            <td className="font-mono">{p.volume}</td>
            <td className="font-mono">{p.precoEntrada.toFixed(digitos)}</td>
            <td><CelulaNivel rotulo={`SL de ${p.symbol}`} valor={p.sl} digitos={digitos} podeNegociar={podeNegociar} onMudar={(v) => void onModificar(p, v, p.tp).catch(() => {})} /></td>
            <td><CelulaNivel rotulo={`TP de ${p.symbol}`} valor={p.tp} digitos={digitos} podeNegociar={podeNegociar} onMudar={(v) => void onModificar(p, p.sl, v).catch(() => {})} /></td>
            <CelulaLucro pos={p} preco={vivos[p.symbol]} cal={calibracoes[p.id]} directo={directo} />
            <td className="whitespace-nowrap pr-2 text-right">
              {podeNegociar && (
                <span className="inline-flex items-center gap-1">
                  {/* Gestão automática a sério: grava no servidor, que é quem move o SL na corretora. */}
                  <GestaoAutoCorretora pos={p} digits={digitos} estado={gestaoAuto.find((g) => g.position_id === p.id) ?? null}
                    preco={mapa[p.symbol] ? (p.direcao === "buy" ? mapa[p.symbol].bid : mapa[p.symbol].ask) : null}
                    onGuardar={(descricao, pedido, confirmar) => onGestaoAuto(p, descricao, pedido, confirmar)} />
                  <input aria-label="volume a fechar" placeholder="parcial" inputMode="decimal" value={parcial[p.id] ?? ""} onChange={(e) => setParcial((x) => ({ ...x, [p.id]: e.target.value }))} className="h-7 w-16 rounded border border-white/10 bg-black px-1 font-mono" />
                  <button onClick={() => { const v = Number((parcial[p.id] ?? "").replace(",", ".")); void onFechar(p, v > 0 ? v : null).catch(() => {}) }} className="rounded bg-white/10 px-2 py-1">Fechar</button>
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TabelaOrdens({ ordens, digitos, podeNegociar, onCancelar, onModificar }: {
  ordens: OrdemWT[]; digitos: number; podeNegociar: boolean
  onCancelar: (o: OrdemWT) => Promise<unknown>
  onModificar: (o: OrdemWT, preco: number | null, sl: number | null, tp: number | null) => Promise<unknown>
}) {
  if (!ordens.length) return <p className="p-3 text-[12px] text-zinc-500">Sem ordens pendentes.</p>
  return (
    <table className="w-full min-w-[600px] text-[11.5px]">
      <thead className="text-zinc-500"><tr className="text-left"><th className="px-2 py-1">Símbolo</th><th>Tipo</th><th>Vol.</th><th>Preço</th><th>SL</th><th>TP</th><th /></tr></thead>
      <tbody>
        {ordens.map((o) => (
          <tr key={o.id} className="border-t border-white/5">
            <td className="px-2 py-1"><b>{o.symbol}</b> <span className="font-mono text-zinc-500">{o.simboloCorretora}</span></td>
            <td>{o.direcao.toUpperCase()} {o.tipo === "stop_limit" ? <>stop limit{o.precoLimite != null && <span className="text-zinc-500"> → {o.precoLimite.toFixed(digitos)}</span>}</> : o.tipo}</td>
            <td className="font-mono">{o.volume}</td>
            <td><CelulaNivel rotulo={`Preço da ordem ${o.symbol}`} valor={o.preco} digitos={digitos} podeNegociar={podeNegociar && o.tipo !== "stop_limit"} onMudar={(v) => void onModificar(o, v, o.sl, o.tp).catch(() => {})} /></td>
            <td><CelulaNivel rotulo={`SL da ordem ${o.symbol}`} valor={o.sl} digitos={digitos} podeNegociar={podeNegociar && o.tipo !== "stop_limit"} onMudar={(v) => void onModificar(o, o.preco, v, o.tp).catch(() => {})} /></td>
            <td><CelulaNivel rotulo={`TP da ordem ${o.symbol}`} valor={o.tp} digitos={digitos} podeNegociar={podeNegociar && o.tipo !== "stop_limit"} onMudar={(v) => void onModificar(o, o.preco, o.sl, v).catch(() => {})} /></td>
            <td className="pr-2 text-right">{podeNegociar && <button onClick={() => void onCancelar(o).catch(() => {})} className="rounded bg-white/10 px-2 py-1">Cancelar</button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TabelaHistorico({ linhas, vazio }: { linhas: NegocioWT[]; vazio: string }) {
  if (!linhas.length) return <p className="p-3 text-[12px] text-zinc-500">{vazio}</p>
  return (
    <table className="w-full min-w-[560px] text-[11.5px]">
      <thead className="text-zinc-500"><tr className="text-left"><th className="px-2 py-1">Quando</th><th>Símbolo</th><th>Lado</th><th>Vol.</th><th>Preço</th><th>Lucro</th><th>Estado</th></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.id} className="border-t border-white/5">
            <td className="px-2 py-1 font-mono text-zinc-400">{l.em ? new Date(l.em).toLocaleString("pt-PT") : "—"}</td>
            <td><b>{l.symbol}</b></td>
            <td>{l.direcao?.toUpperCase() ?? "—"}</td>
            <td className="font-mono">{l.volume ?? "—"}</td>
            <td className="font-mono">{l.preco ?? "—"}</td>
            <td className={`font-mono ${(l.lucro ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{l.lucro == null ? "—" : usd(l.lucro)}</td>
            <td className="text-zinc-400">{l.estado}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
