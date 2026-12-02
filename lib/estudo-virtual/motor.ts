/**
 * ESTUDO VIRTUAL MTM FUNDED — motor puro (sem BD, sem rede, sem contas reais).
 *   Guarda: lib/estudo-virtual/motor.check.ts   ·   npx tsx lib/estudo-virtual/motor.check.ts
 *
 * Um público virtual (personas do MiroFish) segue o histórico REAL de sinais, em contas de ESTUDO.
 * Cada persona decide se segue cada sinal (adesão), arrisca uma % do equity (risco) e paga um custo
 * (spread, derrapagem, comissão) em múltiplos de risco (R). As regras de passagem e de quebra são
 * as do motor de regras real (avaliarConta), lidas como função pura: nada aqui escreve em
 * funded_positions, mtm_trading_accounts, extratos ou torneio.
 *
 * Limitação conhecida: o resultado de cada sinal é o desfecho fechado (TP/SL/BE), não o caminho de
 * preço. A perda diária e a total são avaliadas ao fecho, não tick a tick. Isto é um estudo de
 * sensibilidade, não uma medição de execução.
 */
import { avaliarConta, type RegrasConta, type MotivoQuebra } from '../mtmfunded/regras'

export interface SinalHistorico {
  id: string
  /** ISO-8601 do sinal. */
  ts: string
  simbolo: string
  lado: 'buy' | 'sell'
  /** Resultado REAL do sinal em múltiplos de risco: TP1 > 0, SL = -1, BE = 0. */
  r: number
}

export interface Persona {
  /** Código interno (P-001). Nunca um nome de pessoa real. */
  id: string
  capital: number
  /** % do equity arriscado por trade. */
  risco_pct: number
  /** Probabilidade (0..1) de seguir cada sinal. */
  adesao: number
  /** Custo por trade em R (spread, derrapagem, comissão). */
  custo_r: number
}

export interface FaseDef {
  fase: 1 | 2 | 3
  nome: string
  regras: RegrasConta
}

/** Limites de disciplina opcionais (variantes do estudo). Sem limites = segue todos os sinais. */
export interface Limites {
  /** Máximo de trades por dia (a persona ignora os sinais seguintes nesse dia). */
  maxTradesDia?: number
  /** Paragem diária: com perda do dia ≥ este % do capital, não opera mais nesse dia. */
  paragemDiariaPct?: number
  /** Risco fixo por trade (% do equity) em vez do risco da persona. */
  riscoFixoPct?: number
}

export type EstadoFase = 'passou' | 'falhou' | 'tempo_esgotado' | 'em_curso'

export interface ResultadoFase {
  fase: number
  estado: EstadoFase
  motivo?: MotivoQuebra
  dias: number
  trades: number
  resultado_pct: number
  max_dd_pct: number
  iniciada_em: string
  terminada_em: string | null
}

export interface ResultadoPersona {
  persona: Persona
  fases: ResultadoFase[]
  /** Passou todas as fases com objetivo (a fase de patrocínio conta como chegada). */
  chegou_funded: boolean
}

/** Semente determinística (FNV-1a + mulberry32): a mesma persona e a mesma fase dão sempre o mesmo caminho. */
export function semente(texto: string): () => number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), h | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const diaDe = (ts: string) => ts.slice(0, 10)
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const arred2 = (n: number) => Math.round(n * 100) / 100

/** Gera um lote de personas determinísticas (sem limites; quem chama valida). */
export function gerarLote(n: number, seed: string, prefixo = 'P'): Persona[] {
  const r = semente(seed)
  const out: Persona[] = []
  for (let i = 0; i < n; i++) {
    out.push({
      id: `${prefixo}-${String(i + 1).padStart(3, '0')}`,
      capital: Math.round((500 + r() * 9500) / 100) * 100,
      risco_pct: arred2(0.25 + r() * 1.25), // até 1,5 % = risco_max_pct do programa
      adesao: arred2(0.35 + r() * 0.6),
      custo_r: arred2(0.03 + r() * 0.07),
    })
  }
  return out
}

/** Gera o público do estudo. O estudo pede 100 a 200 personas. */
export function gerarPersonas(n: number, seed = 'estudo-virtual-v1'): Persona[] {
  if (!Number.isInteger(n) || n < 100 || n > 200) throw new Error('O estudo usa entre 100 e 200 personas.')
  return gerarLote(n, seed)
}

/**
 * Rotação mensal por seleção natural: mantém até metade das personas que chegaram ao patrocínio
 * (as que deram lucro) e completa o público com personas novas, geradas com a semente do mês.
 * Os novos códigos levam o mês (N-2026-12-001) para se ver de onde vieram.
 */
export function rotacionar(sobreviventes: Persona[], n: number, mes: string): Persona[] {
  if (!Number.isInteger(n) || n < 100 || n > 200) throw new Error('O estudo usa entre 100 e 200 personas.')
  const mantidos = sobreviventes.slice(0, Math.floor(n / 2))
  const novos = gerarLote(n - mantidos.length, `estudo-virtual-rotacao-${mes}`, `N-${mes}`)
  return [...mantidos, ...novos]
}

/** Corre UMA fase para UMA persona sobre o histórico de sinais (ordenado por ts). */
export function correrFase(
  p: Persona,
  sinaisOrdenados: SinalHistorico[],
  def: FaseDef,
  rng: () => number,
  limites: Limites = {},
): ResultadoFase {
  const inicio = sinaisOrdenados[0]?.ts ?? new Date(0).toISOString()
  const diaInicio = diaDe(inicio)
  let equity = p.capital
  let pico = p.capital
  let maxDd = 0
  let trades = 0
  let refDia = equity
  let diaAtual = ''
  let tradesDia = 0
  const lucroPorDia: Record<string, number> = {}
  let fim: ResultadoFase | null = null

  const veredicto = (dia: string) =>
    avaliarConta(def.regras, {
      saldoInicial: p.capital,
      equity,
      saldoReferenciaDia: refDia,
      lucroPorDia,
      diasNegociados: Object.keys(lucroPorDia).length,
      diasDecorridos: diasEntre(diaInicio, dia),
    })

  const terminar = (estado: EstadoFase, ts: string, motivo?: MotivoQuebra): ResultadoFase => ({
    fase: def.fase,
    estado,
    motivo,
    dias: Object.keys(lucroPorDia).length,
    trades,
    resultado_pct: arred2(((equity - p.capital) / p.capital) * 100),
    max_dd_pct: arred2(maxDd),
    iniciada_em: inicio,
    terminada_em: estado === 'em_curso' ? null : ts,
  })

  for (const s of sinaisOrdenados) {
    const dia = diaDe(s.ts)
    if (dia !== diaAtual) {
      diaAtual = dia
      refDia = equity
      tradesDia = 0
    }

    // Tempo esgotado antes de tocar neste sinal.
    const antes = veredicto(dia)
    if (antes.quebrou) {
      fim = terminar(antes.motivo === 'tempo_esgotado' ? 'tempo_esgotado' : 'falhou', s.ts, antes.motivo)
      break
    }

    if (rng() > p.adesao) continue
    if (limites.maxTradesDia && tradesDia >= limites.maxTradesDia) continue
    if (limites.paragemDiariaPct && ((refDia - equity) / p.capital) * 100 >= limites.paragemDiariaPct) continue

    const risco = equity * ((limites.riscoFixoPct ?? p.risco_pct) / 100)
    tradesDia++
    const pnl = (s.r - p.custo_r) * risco
    equity += pnl
    trades++
    lucroPorDia[dia] = (lucroPorDia[dia] ?? 0) + pnl
    pico = Math.max(pico, equity)
    maxDd = Math.max(maxDd, ((pico - equity) / p.capital) * 100)

    const depois = veredicto(dia)
    if (depois.quebrou) {
      fim = terminar(depois.motivo === 'tempo_esgotado' ? 'tempo_esgotado' : 'falhou', s.ts, depois.motivo)
      break
    }
    if (def.regras.objetivo_pct && depois.resultadoPct >= def.regras.objetivo_pct && depois.elegivel) {
      fim = terminar('passou', s.ts)
      break
    }
  }

  return fim ?? terminar('em_curso', inicio)
}

/**
 * Corre o estudo inteiro: fase 1, depois fase 2 a partir do fecho da fase 1, e assim por diante.
 * Quem não passa uma fase não avança. A fase final (patrocínio) não tem objetivo.
 */
export function correrEstudo(
  personas: Persona[],
  sinais: SinalHistorico[],
  fases: FaseDef[],
  opts: { arranqueEscalonado?: boolean; limites?: Limites } = {},
): ResultadoPersona[] {
  const ordenados = [...sinais].sort((a, b) => a.ts.localeCompare(b.ts))
  return personas.map((persona) => {
    const resultados: ResultadoFase[] = []
    // Arranque escalonado: cada persona entra num dia diferente dos primeiros 70 % do histórico,
    // como membros reais que entram em datas diferentes. Determinístico por persona.
    let desde: string | null = null
    if (opts.arranqueEscalonado && ordenados.length) {
      const i = Math.floor(semente(`${persona.id}|inicio`)() * ordenados.length * 0.7)
      desde = i > 0 ? ordenados[i - 1].ts : null
    }
    let chegou = true
    for (const def of fases) {
      const serie = desde ? ordenados.filter((s) => s.ts > desde!) : ordenados
      const rng = semente(`${persona.id}|${def.fase}`)
      const res = correrFase(persona, serie, def, rng, opts.limites)
      resultados.push(res)
      const ultima = def === fases[fases.length - 1]
      if (res.estado === 'falhou' || res.estado === 'tempo_esgotado') {
        chegou = false
        break
      }
      // Em curso numa fase que não é a última = ainda não passou o objetivo.
      if (res.estado === 'em_curso' && !ultima) {
        chegou = false
        break
      }
      desde = res.terminada_em
    }
    return { persona, fases: resultados, chegou_funded: chegou && resultados.length === fases.length }
  })
}
