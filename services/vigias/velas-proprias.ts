/**
 * GRAVADOR DAS VELAS PRÓPRIAS (16/12) — liga-se ao WS de preços do motor, no mesmo VPS, e junta os
 * ticks em velas de 1 minuto (lib/mercado/velas-proprias.ts).
 *
 * Feito para não pesar (pedido do Ricardo: «não quero estourar BD nem VPS»):
 *  · na base entra só a vela FECHADA, em lote: UMA escrita por minuto para todos os símbolos
 *    (insert com ignoreDuplicates, nunca updates por tick);
 *  · só os símbolos em uso: a lista base + os dos alertas ativos do MTM Charts (refeita de 10 em 10 min);
 *  · retenção de 7 dias, apagada uma vez por dia; em memória só as últimas 24 h;
 *  · os alertas deste processo leem as velas da memória, sem ir à base.
 * Desligar: VELAS_PROPRIAS=0.
 */
import { getSupabaseAdmin } from '../../lib/supabase-admin-client'
import { AgregadorM1, registarAgregadorLocal, RETENCAO_PROPRIAS_DIAS, TABELA_VELAS_PROPRIAS } from '../../lib/mercado/velas-proprias'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Qualquer = any

const BASE = [
  'XAUUSD', 'XAGUSD', 'NAS100', 'US30', 'US500', 'GER40', 'UK100', 'JPN225', 'USOIL',
  'EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD', 'EURJPY', 'GBPJPY', 'AUDCAD', 'EURGBP',
  'BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD',
]
const MAX_POR_LIGACAO = 60

export interface EstadoVelasProprias {
  simbolos: number
  ticks: number
  gravadas: number
  ultimaEscrita: string | null
  erro: string | null
}

export function arrancarVelasProprias(log: (...a: unknown[]) => void): EstadoVelasProprias | null {
  if (process.env.VELAS_PROPRIAS === '0') return null
  const url = process.env.VELAS_PROPRIAS_WS || `ws://127.0.0.1:${process.env.WS_PRECOS_PORTA || 8788}/precos`
  const ag = new AgregadorM1()
  registarAgregadorLocal(ag)
  const estado: EstadoVelasProprias = { simbolos: 0, ticks: 0, gravadas: 0, ultimaEscrita: null, erro: null }
  const { WebSocket } = require('ws') as Qualquer
  let ligacoes: Qualquer[] = []
  let simbolos: string[] = [...BASE]

  const ligar = () => {
    for (const w of ligacoes) { try { w.terminate() } catch { /* já fechada */ } }
    ligacoes = []
    for (let i = 0; i < simbolos.length; i += MAX_POR_LIGACAO) {
      const lote = simbolos.slice(i, i + MAX_POR_LIGACAO)
      const ws = new WebSocket(url)
      ws.on('open', () => ws.send(JSON.stringify({ sub: lote })))
      ws.on('message', (raw: Qualquer) => {
        try {
          const m = JSON.parse(String(raw))
          if (m?.tipo === 'snap') return // o retrato não é tick novo
          if (typeof m?.s === 'string' && typeof m?.b === 'number') { ag.tick(m.s, m.b, Number(m.t) || Date.now()); estado.ticks++ }
        } catch { /* linha malformada */ }
      })
      ws.on('error', (e: Qualquer) => { estado.erro = String(e?.message ?? e) })
      ws.on('close', () => { if (ligacoes.includes(ws)) setTimeout(() => { if (ligacoes.includes(ws)) ligar() }, 5_000) })
      ligacoes.push(ws)
    }
    estado.simbolos = simbolos.length
  }

  const refazerLista = async () => {
    try {
      const { data } = await getSupabaseAdmin().from('mtmcharts_alertas').select('simbolo').eq('ativo', true)
      const nova = [...new Set([...BASE, ...((data ?? []) as Array<{ simbolo: string }>).map((x) => String(x.simbolo).toUpperCase())])].sort()
      if (nova.join(',') !== [...simbolos].sort().join(',')) { simbolos = nova; ligar() }
    } catch (e) { estado.erro = `lista: ${(e as Error).message}` }
  }

  const gravar = async () => {
    const fechadas = ag.fechadas()
    if (!fechadas.length) return
    const linhas = fechadas.map((v) => ({ symbol: v.symbol, t: v.t, o: v.o, h: v.h, l: v.l, c: v.c, n: v.n, fonte: 'motor' }))
    const { error } = await getSupabaseAdmin().from(TABELA_VELAS_PROPRIAS).upsert(linhas, { onConflict: 'symbol,t', ignoreDuplicates: true })
    if (error) { estado.erro = `escrita: ${error.message}`; return }
    estado.gravadas += linhas.length
    estado.ultimaEscrita = new Date().toISOString()
  }

  const limpar = async () => {
    const limite = Math.floor(Date.now() / 1000) - RETENCAO_PROPRIAS_DIAS * 86400
    const { error } = await getSupabaseAdmin().from(TABELA_VELAS_PROPRIAS).delete().lt('t', limite)
    if (error) estado.erro = `limpeza: ${error.message}`
  }

  ligar()
  void refazerLista()
  setInterval(() => void refazerLista(), 10 * 60_000).unref?.()
  // Escreve uns segundos depois de cada minuto fechar (os últimos ticks do minuto já chegaram).
  const proxima = 60_000 - (Date.now() % 60_000) + 3_000
  setTimeout(() => { void gravar(); setInterval(() => void gravar().catch((e) => { estado.erro = String(e) }), 60_000) }, proxima)
  setInterval(() => void limpar().catch(() => undefined), 24 * 3600_000).unref?.()
  setInterval(() => log(`[velas-proprias] ${estado.simbolos} símbolos · ${estado.ticks} ticks · ${estado.gravadas} velas gravadas${estado.erro ? ` · último erro: ${estado.erro}` : ''}`), 10 * 60_000).unref?.()
  log(`[velas-proprias] a gravar velas de 1 min de ${simbolos.length} símbolos a partir de ${url}`)
  return estado
}
