/**
 * A DISCIPLINA DO AGENTE TRADER — o método do «day-trader-skill», traduzido para esta casa.
 *
 * ═══ DE ONDE VEM ═══════════════════════════════════════════════════════════════════════════
 *
 * O pacote público github.com/Jakeschincariol/day-trader-skill (MIT, revisto a 26/10/2026: só lê
 * dados públicos, não envia chaves a lado nenhum, nunca abre ordens sozinho) tem onze skills para
 * acções americanas. Os dados dele (Yahoo, Nasdaq, SEC) não servem para ouro, forex e índices, mas
 * o MÉTODO serve, e é isso que vem para aqui, peça a peça:
 *
 *  · `trader-timemachine` → {@link vantagemPorCombo}: antes de arriscar, olhar para todas as vezes
 *    que a MESMA estratégia deu sinal no MESMO símbolo e ver o que aconteceu de facto. Aqui não se
 *    simula nada: a amostra são as posições fechadas das contas SIM da casa (`agente_trader_vantagem`,
 *    migração 213). Sem amostra suficiente, ou com resultado negativo, não se abre;
 *  · `trader-risk` → {@link riscoRecompensa} e {@link travaoDiario}: recompensa mínima face ao
 *    risco, e um limite de perda do dia que fecha a porta até amanhã;
 *  · `trader-budget` → o tamanho continua a vir de `abrirSinalNaConta` (lote por 1000 da conta),
 *    que já é risco proporcional ao saldo;
 *  · `trader-broker` (papel por omissão, nunca sem o sim do dono) → já era a regra deste agente:
 *    `contaSegura()` em `trader.ts`.
 *
 * ═══ PORQUE É QUE ISTO É O QUE O TORNA LUCRATIVO ═══════════════════════════════════════════
 *
 * Medido a 26/10/2026 nas contas SIM (60 dias): a maior parte das combinações estratégia+símbolo
 * fecha a perder, mesmo com taxa de acerto alta — o lucro dos ganhos pequenos não paga os stops.
 * Abrir tudo o que chega é somar essas perdas. O agente passa a abrir só onde há vantagem MEDIDA,
 * e fica de fora onde não há. Ficar de fora também é uma decisão lucrativa.
 *
 * Nenhum número aqui é inventado: o limiar é configurável e a prova vem da base.
 */
import { pipDe } from '../mestres/pips'

/** Uma linha de `agente_trader_vantagem`: o histórico real de uma estratégia num símbolo. */
export interface HistoricoCombo {
  estrategia: string
  symbol: string
  /** Posições fechadas (fora das estatísticas excluídas). */
  n: number
  ganhos: number
  /** Soma do PnL em dinheiro. */
  pnl: number
  /** Soma do risco inicial (entrada→SL × lote) em dinheiro. */
  risco: number
  /** Soma de pnl/risco por posição (R por trade) e dos seus quadrados — para média e desvio. */
  somaR: number
  somaR2: number
}

export interface Vantagem {
  estrategia: string
  symbol: string
  n: number
  /** Taxa de acerto MEDIDA, 0..1. */
  acerto: number
  /** R médio por trade. */
  rMedio: number
  /** Erro padrão do R médio. Com amostra pequena é grande, e é por isso que conta. */
  erroPadrao: number
  pnl: number
  aprovada: boolean
  porque: string
}

/** A régua por omissão. Muda-se em `site_settings.agente_trader` sem tocar no código. */
export const REGUA_PADRAO = {
  /** Mínimo de posições fechadas para se acreditar no número. */
  minAmostra: 20,
  /** R médio por trade mínimo (0,05 = ganhar 5% do risco por trade, em média). */
  minRMedio: 0.05,
  /** Quantos erros padrão abaixo da média ainda têm de ficar acima de zero. 0 = desligado. */
  margemErros: 0,
  /** Recompensa até ao último TP, em múltiplos do risco. */
  minRR: 1,
  /** Perda do dia (fracção do saldo) que fecha a porta até amanhã. */
  perdaDiariaMax: 0.02,
  /**
   * EXPLORAÇÃO (26/10/2026, ordem do Ricardo: «põe o agente a trabalhar, com scalping»). 1 = ligada.
   * Uma combinação sem amostra suficiente (menos de `minAmostra` trades fechados) nunca tinha como
   * ganhar vantagem medida, porque o agente nunca a negociava. Com a exploração ligada abre-a com
   * lote reduzido e alvo exigente, para medir. Assim que chega à amostra, manda o veredicto medido:
   * se estiver a perder, fica fechada como as outras. Só vale na conta de papel.
   */
  exploracao: 0,
  /** RR mínimo ao último TP para uma posição de exploração. */
  exploracaoMinRR: 1.5,
  /** Fracção do lote normal numa posição de exploração. */
  exploracaoLote: 0.25,
  /** Máximo de posições de exploração abertas ao mesmo tempo. */
  exploracaoMax: 2,
  /**
   * LIVRE (16/11/2026, ordem do Ricardo: «pode operar à vontade na MTM Funded»). 1 = ligado.
   * Deixa de exigir vantagem medida por combinação: abre qualquer sinal que passe o resto da
   * disciplina (SL, RR mínimo, travão diário, tectos por símbolo e por conta). Só conta de papel.
   */
  livre: 0,
  /**
   * Risco por operação em % do saldo (16/11/2026: 1 %). 0 = lote por saldo, como antes.
   * O lote passa a sair da distância ao SL: perder no SL custa esta fracção do saldo.
   */
  riscoPct: 0,
} as const

export type Regua = { -readonly [K in keyof typeof REGUA_PADRAO]: number }

/** Lê a régua de `site_settings.agente_trader`, aceitando só números finitos e não negativos. */
export function lerRegua(bruto: unknown): Regua {
  const r: Regua = { ...REGUA_PADRAO }
  const fonte = (bruto && typeof bruto === 'object' ? (bruto as Record<string, unknown>).regua : null) as
    | Record<string, unknown>
    | null
  if (!fonte || typeof fonte !== 'object') return r
  for (const k of Object.keys(r) as (keyof Regua)[]) {
    const v = Number(fonte[k])
    if (fonte[k] != null && Number.isFinite(v) && v >= 0) r[k] = v
  }
  return r
}

/**
 * AS APROVADAS PELO DONO — `site_settings.agente_trader.aprovadas`, uma lista de «estrategia|SYMBOL».
 *
 * 02/11/2026: o Ricardo mandou passar o Premium II em XAUUSD a lote completo com 10 trades medidos
 * (+11,3), antes dos 20 da régua. É a decisão dele, e fica escrita onde a régua já vive, para se ver
 * e se tirar sem tocar no código. Uma combinação aprovada à mão abre com lote inteiro mesmo com a
 * amostra curta; se o histórico dela ficar a perder, a aprovação manual MANDA na mesma — é por isso
 * que o veredicto medido continua no «porque», para o dono ver o que está a sobrepor.
 */
export function lerAprovadasManuais(bruto: unknown): Set<string> {
  const lista = (bruto && typeof bruto === 'object' ? (bruto as Record<string, unknown>).aprovadas : null)
  const fora = new Set<string>()
  if (!Array.isArray(lista)) return fora
  for (const item of lista) {
    const [estrategia, symbol] = String(item ?? '').split('|')
    if (estrategia?.trim() && symbol?.trim()) fora.add(chaveCombo(estrategia, symbol))
  }
  return fora
}

/** Sobrepõe as aprovações manuais ao mapa medido, sem apagar a medição. */
export function aplicarAprovadasManuais(mapa: Map<string, Vantagem>, manuais: Set<string>): Map<string, Vantagem> {
  for (const chave of manuais) {
    const [estrategia, symbol] = chave.split('|')
    const medida = mapa.get(chave)
    mapa.set(chave, {
      estrategia, symbol,
      n: medida?.n ?? 0, acerto: medida?.acerto ?? 0, rMedio: medida?.rMedio ?? 0,
      erroPadrao: medida?.erroPadrao ?? Infinity, pnl: medida?.pnl ?? 0,
      aprovada: true,
      porque: `Aprovada pelo dono (site_settings.agente_trader.aprovadas). Medido: ${medida?.porque ?? 'sem histórico'}`,
    })
  }
  return mapa
}

export const chaveCombo = (estrategia: string, symbol: string) =>
  `${String(estrategia).trim().toLowerCase()}|${String(symbol).trim().toUpperCase()}`

/**
 * A MÁQUINA DO TEMPO, com o passado real em vez de simulado — pura.
 *
 * Aprova uma combinação só se as TRÊS coisas forem verdade: amostra suficiente, dinheiro positivo
 * (a soma do PnL, que é o que paga contas) e R médio acima do mínimo, menos a margem de erro. A
 * soma do PnL entra porque o R médio sozinho engana: muitos ganhos pequenos e poucos stops grandes
 * dão R médio positivo e conta a descer.
 */
export function vantagemPorCombo(linhas: HistoricoCombo[], regua: Regua = { ...REGUA_PADRAO }): Map<string, Vantagem> {
  const mapa = new Map<string, Vantagem>()
  for (const l of linhas) {
    const n = Math.max(0, Number(l.n) || 0)
    const rMedio = n > 0 ? (Number(l.somaR) || 0) / n : 0
    const variancia = n > 1 ? Math.max(0, ((Number(l.somaR2) || 0) - n * rMedio * rMedio) / (n - 1)) : Infinity
    const erroPadrao = n > 1 ? Math.sqrt(variancia / n) : Infinity
    const pnl = Number(l.pnl) || 0
    const acerto = n > 0 ? (Number(l.ganhos) || 0) / n : 0

    let aprovada = false
    let porque: string
    if (n < regua.minAmostra) {
      porque = `Amostra curta: ${n} de ${regua.minAmostra} trades fechados.`
    } else if (pnl <= 0) {
      porque = `Histórico a perder dinheiro: ${pnl.toFixed(2)} em ${n} trades.`
    } else if (rMedio - regua.margemErros * erroPadrao < regua.minRMedio) {
      porque = `Vantagem fraca: ${rMedio.toFixed(3)}R por trade (mínimo ${regua.minRMedio}R).`
    } else {
      aprovada = true
      porque = `Vantagem medida: ${rMedio.toFixed(3)}R por trade, ${(acerto * 100).toFixed(1)}% de acerto em ${n} trades.`
    }
    mapa.set(chaveCombo(l.estrategia, l.symbol), {
      estrategia: l.estrategia, symbol: l.symbol, n, acerto, rMedio, erroPadrao, pnl, aprovada, porque,
    })
  }
  return mapa
}

/**
 * RECOMPENSA FACE AO RISCO — pura. Usa o TP mais distante na direcção certa: é o alvo do sinal.
 * Devolve `null` quando não dá para medir (sem entrada, sem SL, sem TP do lado certo).
 */
export function riscoRecompensa(s: { direcao: 'buy' | 'sell'; entrada?: number | null; sl?: number | null; tps?: number[] | null }): number | null {
  const e = Number(s.entrada)
  const sl = Number(s.sl)
  if (!Number.isFinite(e) || !Number.isFinite(sl) || s.entrada == null || s.sl == null) return null
  const sentido = s.direcao === 'buy' ? 1 : -1
  const risco = (e - sl) * sentido
  if (!(risco > 0)) return null
  const alvos = (s.tps ?? []).map(Number).filter((t) => Number.isFinite(t) && (t - e) * sentido > 0)
  if (!alvos.length) return null
  const melhor = Math.max(...alvos.map((t) => (t - e) * sentido))
  return melhor / risco
}

/** O TRAVÃO DO DIA — puro. `true` quando a perda realizada de hoje já passou o limite. */
export function travaoDiario(pnlHoje: number, saldo: number, regua: Pick<Regua, 'perdaDiariaMax'> = REGUA_PADRAO): boolean {
  if (!(saldo > 0) || !(regua.perdaDiariaMax > 0)) return false
  return pnlHoje <= -regua.perdaDiariaMax * saldo
}

/** As métricas do próprio agente, em papel. Só factos: o que fechou e o que deu. */
export interface MetricasAgente {
  fechadas: number
  ganhos: number
  acerto: number | null
  pnl: number
  /** Σpnl / Σrisco — quantos riscos inteiros ganhou (ou perdeu) no total. */
  rTotal: number | null
  pnlHoje: number
  /**
   * Resultado em PIPS pela convenção da casa (ouro 0,1 · JPY 0,01 · forex 0,0001 · índices e cripto em
   * PONTOS). Ouro/forex e pontos ficam separados: somá-los misturava unidades (1 ponto de BTC ≠ 1 pip).
   */
  pips: number
  pontos: number
  pipsHoje: number
  /** pips (ou pontos) por símbolo, do melhor para o pior */
  porSimbolo: Array<{ symbol: string; n: number; pips: number; unidade: 'pips' | 'pontos' }>
}

export function metricasDoAgente(
  posicoes: Array<{
    estado?: string | null; pnl?: number | string | null; risco_inicial?: number | string | null; fechada_em?: string | null
    symbol?: string | null; direcao?: string | null; preco_entrada?: number | string | null; preco_fecho?: number | string | null
  }>,
  agora: Date = new Date(),
): MetricasAgente {
  const fechadas = posicoes.filter((p) => String(p.estado ?? '') === 'fechada')
  const hoje = agora.toISOString().slice(0, 10)
  let pnl = 0, risco = 0, ganhos = 0, pnlHoje = 0, pips = 0, pontos = 0, pipsHoje = 0
  const porSimbolo = new Map<string, { n: number; pips: number; unidade: 'pips' | 'pontos' }>()
  for (const p of fechadas) {
    const v = Number(p.pnl) || 0
    pnl += v
    risco += Math.abs(Number(p.risco_inicial) || 0)
    if (v > 0) ganhos++
    const eHoje = String(p.fechada_em ?? '').slice(0, 10) === hoje
    if (eHoje) pnlHoje += v
    const entrada = Number(p.preco_entrada), fecho = Number(p.preco_fecho), sym = String(p.symbol ?? '')
    const dir = p.direcao === 'sell' ? 'sell' : p.direcao === 'buy' ? 'buy' : null
    if (!sym || !dir || !(entrada > 0) || !(fecho > 0)) continue
    const tam = pipDe(sym)
    const q = Math.round(((dir === 'buy' ? fecho - entrada : entrada - fecho) / tam) * 10) / 10
    const unidade = tam >= 1 ? 'pontos' : 'pips'
    if (unidade === 'pips') { pips += q; if (eHoje) pipsHoje += q } else pontos += q
    const s = porSimbolo.get(sym) ?? { n: 0, pips: 0, unidade }
    s.n++; s.pips += q
    porSimbolo.set(sym, s)
  }
  return {
    fechadas: fechadas.length,
    ganhos,
    acerto: fechadas.length ? ganhos / fechadas.length : null,
    pnl: Math.round(pnl * 100) / 100,
    rTotal: risco > 0 ? Math.round((pnl / risco) * 1000) / 1000 : null,
    pnlHoje: Math.round(pnlHoje * 100) / 100,
    pips: Math.round(pips * 10) / 10,
    pontos: Math.round(pontos * 10) / 10,
    pipsHoje: Math.round(pipsHoje * 10) / 10,
    porSimbolo: [...porSimbolo.entries()]
      .map(([symbol, v]) => ({ symbol, n: v.n, pips: Math.round(v.pips * 10) / 10, unidade: v.unidade }))
      .sort((a, b) => b.pips - a.pips),
  }
}

/**
 * JANELA DE NOTÍCIAS — pura.
 *
 * Um evento de alto impacto (NFP, CPI, FOMC) move o ouro em minutos, e o preço que o sinal viu
 * já não existe quando a vela fecha. Durante a janela o agente não abre nada NOVO; as posições
 * abertas ficam como estão (quem as gere é o motor, não esta porta).
 */
export interface JanelaNoticia {
  nome: string
  inicio: Date
  fim: Date
}

/** Devolve o evento cuja janela contém `agora`, ou null. */
export function janelaDeNoticia(agora: Date, eventos: JanelaNoticia[] | undefined): JanelaNoticia | null {
  if (!eventos?.length) return null
  const t = agora.getTime()
  return eventos.find((e) => t >= e.inicio.getTime() && t <= e.fim.getTime()) ?? null
}

/** Janela à volta de um evento: `minAntes` minutos antes e `minDepois` depois da hora de saída. */
export function janelaDoEvento(nome: string, hora: Date, minAntes = 15, minDepois = 30): JanelaNoticia {
  return {
    nome,
    inicio: new Date(hora.getTime() - minAntes * 60_000),
    fim: new Date(hora.getTime() + minDepois * 60_000),
  }
}

/**
 * Lê `site_settings.agente_trader.noticias`: `[{ "nome": "NFP", "hora": "2026-12-04T13:30:00Z" }]`.
 * Entradas mal formadas são ignoradas em silêncio — um evento mal escrito não pode travar o agente.
 */
export function lerNoticias(bruto: unknown, minAntes?: number, minDepois?: number): JanelaNoticia[] {
  const lista = (bruto as { noticias?: unknown } | null)?.noticias
  if (!Array.isArray(lista)) return []
  const out: JanelaNoticia[] = []
  for (const item of lista) {
    const nome = typeof (item as { nome?: unknown })?.nome === 'string' ? (item as { nome: string }).nome : ''
    const hora = new Date(String((item as { hora?: unknown })?.hora ?? ''))
    if (nome && Number.isFinite(hora.getTime())) out.push(janelaDoEvento(nome, hora, minAntes, minDepois))
  }
  return out
}
