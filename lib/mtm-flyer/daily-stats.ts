/**
 * Estatísticas DIÁRIAS para o flyer "Resultados de Hoje" (pedido Ricardo 3/12/2026).
 *
 * Mesma fonte e mesmas regras do semanal (lib/mtm-flyer/weekly-stats + semanas-estrategias):
 * posições fechadas das contas-mestre, parciais juntos na trade, pips pesados pelo volume,
 * índices e cripto em pontos à parte. A única diferença é a janela: trades cujo último
 * fecho cai hoje (dia de Lisboa = UTC em dezembro/janeiro, com o `dia` passado explicitamente).
 *
 * Resultado realizado (`pips` da trade), nunca o último preço medido.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { agruparParciais, raizesPorConfirmar, type ParteFechada } from '@/lib/mtmfunded/historico-parciais'
import { pipSizeForSymbol } from '@/lib/mtmcopy/trade-outcome'

const DIA = 86_400_000

export interface EstrategiaDoDia {
  slug: string
  nome: string
  trades: number
  wins: number
  losses: number
  pips: number
  points: number
  bestPips: number
  bestSymbol: string | null
}

export interface DailyFlyerStats {
  /** `YYYY-MM-DD` (dia civil de Lisboa). */
  dia: string
  /** «3 DEZEMBRO 2026». */
  dataLabel: string
  estrategias: EstrategiaDoDia[]
  totalPips: number
  totalPoints: number
  totalTrades: number
  totalWins: number
  totalLosses: number
}

const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO']

/** Dia de hoje em Lisboa, `YYYY-MM-DD`. */
export function diaLisboa(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Hora (0-23) em Lisboa. */
export function horaLisboa(d: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hour12: false }).format(d)) % 24
}

/** Lisboa → intervalo [início, fim) em UTC para o dia civil `dia`. */
function janelaDoDia(dia: string): { ini: number; fim: number } {
  // Meia-noite de Lisboa para o dia, convertida para UTC (offset WET/WEST calculado pelo próprio Intl).
  const base = Date.parse(`${dia}T00:00:00Z`)
  const off = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
        .formatToParts(new Date(t)).map((x) => [x.type, x.value]),
    )
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour! % 24, +p.minute!) - t
  }
  const ini = base - off(base)
  const fim = base + DIA - off(base + DIA)
  return { ini, fim: fim }
}

export async function medirDia(db: SupabaseClient, dia: string = diaLisboa()): Promise<DailyFlyerStats> {
  const { ini, fim } = janelaDoDia(dia)
  // Janela larga para apanhar parciais que abriram antes; só contam as trades que fecharam hoje.
  const desde = new Date(ini - 7 * DIA).toISOString()

  const { data: provs, error } = await db
    .from('mtmauto_providers')
    .select('id, slug, nome, ativo, arquivada_em, funded_account_id')
    .is('apagado_em', null)
    .not('funded_account_id', 'is', null)
  if (error) throw new Error(`mtmauto_providers: ${error.message}`)

  const estrategias: EstrategiaDoDia[] = []
  for (const p of provs ?? []) {
    if (p.ativo !== true || p.arquivada_em) continue
    const partes: ParteFechada[] = []
    for (let de = 0; de < 20_000; de += 1000) {
      const { data, error: e } = await db
        .from('funded_positions')
        .select('id, mae_id, account_id, symbol, direcao, volume, preco_entrada, preco_fecho, pnl, comissao, swap, aberta_em, fechada_em')
        .eq('account_id', p.funded_account_id!)
        .eq('estado', 'fechada')
        .gte('fechada_em', desde)
        .or('fora_estatisticas.is.null,fora_estatisticas.neq.anulada_erro')
        .order('fechada_em')
        .range(de, de + 999)
      if (e) throw new Error(`funded_positions (${p.slug}): ${e.message}`)
      partes.push(...((data ?? []) as unknown as ParteFechada[]))
      if ((data ?? []).length < 1000) break
    }
    const { conhecidas, emFalta } = raizesPorConfirmar(partes)
    for (let i = 0; i < emFalta.length; i += 300) {
      const { data: maes } = await db.from('funded_positions').select('id, estado').in('id', emFalta.slice(i, i + 300))
      for (const m of maes ?? []) if (String(m.estado) === 'fechada') conhecidas.add(String(m.id))
    }
    const trades = agruparParciais(partes, conhecidas, pipSizeForSymbol).filter((t) => {
      const q = Date.parse(t.quando)
      return Number.isFinite(q) && q >= ini && q < fim
    })

    let pips = 0
    let points = 0
    let trd = 0
    let wins = 0
    let losses = 0
    let bestPips = 0
    let bestSymbol: string | null = null
    for (const t of trades) {
      if (t.pips != null && Number.isFinite(t.pips)) {
        if (pipSizeForSymbol(t.symbol) === 1) points += t.pips
        else {
          pips += t.pips
          if (t.terminada && t.pips > bestPips) {
            bestPips = t.pips
            bestSymbol = t.symbol
          }
        }
      }
      if (t.terminada) {
        trd += 1
        const v = t.pips ?? t.resultado
        if (v > 0) wins += 1
        else if (v < 0) losses += 1
      }
    }
    if (trades.length === 0) continue
    estrategias.push({
      slug: p.slug,
      nome: p.nome ?? p.slug,
      trades: trd,
      wins,
      losses,
      pips: Math.round(pips),
      points: Math.round(points),
      bestPips: Math.round(bestPips),
      bestSymbol,
    })
  }

  estrategias.sort((a, b) => b.pips + b.points / 10 - (a.pips + a.points / 10))
  const [, mm, dd] = dia.split('-').map(Number) as [number, number, number]
  return {
    dia,
    dataLabel: `${dd} ${MESES[mm - 1]} ${dia.slice(0, 4)}`,
    estrategias,
    totalPips: Math.round(estrategias.reduce((a, e) => a + e.pips, 0)),
    totalPoints: Math.round(estrategias.reduce((a, e) => a + e.points, 0)),
    totalTrades: estrategias.reduce((a, e) => a + e.trades, 0),
    totalWins: estrategias.reduce((a, e) => a + e.wins, 0),
    totalLosses: estrategias.reduce((a, e) => a + e.losses, 0),
  }
}
