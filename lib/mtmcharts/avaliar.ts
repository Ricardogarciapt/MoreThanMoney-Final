/**
 * MTM CHARTS — O AVALIADOR DOS ALERTAS (o que o TradingView fazia nos servidores dele).
 *
 * Em cada passagem (VPS mtm-vigias, ou «Avaliar agora» no ecrã):
 *  1. lê os alertas activos e agrupa-os por símbolo + timeframe (uma leitura de velas por grupo);
 *  2. deita fora a vela ainda aberta — tal como «Once Per Bar Close» no TradingView;
 *  3. ESTRATÉGIA: corre o motor portado do Pine e vê se há um sinal novo; PREÇO: vê se a última
 *     vela fechada cruzou o nível;
 *  4. disparo: linha em mtmcharts_disparos (única por alerta+vela, nunca duas vezes), notificação na
 *     app e, se pedido, POST para o webhook com o MESMO JSON do alert() do Pine.
 *
 * Webhook MTM (destino 'mtm'): só administradores, e só sai a sério com
 * MTMCHARTS_WEBHOOK_MTM_ATIVO=1. Sem isso fica em SOMBRA (grava o corpo, não envia): um sinal desse
 * webhook entra no copy trading real, por isso liga-se de propósito, não por omissão.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { obterVelas } from '@/lib/mtmfunded/simulado/velas'
import { TF_SEG_GRAFICO } from '@/lib/webtrader/timeframes'
import type { Vela } from '@/lib/estudos/comum/velas'
import { estrategiaCharts, preencherMensagem, tfTradingView, type SinalComum } from './estrategias'

export interface AlertaLinha {
  id: string
  user_id: string
  nome: string
  simbolo: string
  tf: string
  tipo: 'estrategia' | 'preco'
  estrategia: string | null
  condicao: 'cruza' | 'cruza_acima' | 'cruza_abaixo' | null
  preco: number | string | null
  destino: 'app' | 'url' | 'mtm'
  webhook_url: string | null
  mensagem: string | null
  ativo: boolean
  uma_vez: boolean
  ultimo_sinal_t: number | string | null
}

export interface Disparo {
  chave: string
  direcao: 'buy' | 'sell' | null
  corpo: Record<string, unknown>
  texto: string
  resumo: string
}

/** Velas que cada estratégia precisa para aquecer (o Sensei olha muito para trás). */
const VELAS_POR_ESTRATEGIA: Record<string, number> = { sensei: 3000 }
const VELAS_OMISSAO = 1500

/** Só velas fechadas: a última sai se ainda não acabou (barstate.isconfirmed). */
export function soFechadas(velas: Vela[], tfSeg: number, agoraMs = Date.now()): Vela[] {
  if (!velas.length) return velas
  const u = velas[velas.length - 1]
  return (u.t + tfSeg) * 1000 <= agoraMs ? velas : velas.slice(0, -1)
}

/** Cruzamento do nível na última vela fechada (pela vela inteira, como o «Crossing» do TradingView). */
export function cruzouPreco(velas: Vela[], nivel: number, condicao: AlertaLinha['condicao']): 'cima' | 'baixo' | null {
  if (velas.length < 2 || !Number.isFinite(nivel)) return null
  const antes = velas[velas.length - 2].c
  const v = velas[velas.length - 1]
  const subiu = antes < nivel && Math.max(v.h, v.c) >= nivel
  const desceu = antes > nivel && Math.min(v.l, v.c) <= nivel
  if (subiu && condicao !== 'cruza_abaixo') return 'cima'
  if (desceu && condicao !== 'cruza_acima') return 'baixo'
  return null
}

/**
 * Decide o disparo de UM alerta sobre as velas fechadas. Puro (testável): devolve o disparo e o
 * novo `ultimo_sinal_t`, ou null.
 */
export function decidir(a: AlertaLinha, velas: Vela[], tfSeg: number): { disparo: Disparo | null; ultimoSinalT: number | null } {
  const ultimoVisto = a.ultimo_sinal_t == null ? null : Number(a.ultimo_sinal_t)
  const ultima = velas[velas.length - 1]
  if (!ultima) return { disparo: null, ultimoSinalT: ultimoVisto }
  const ctx = { ticker: a.simbolo, exchange: '', timeframe: tfTradingView(a.tf) }

  if (a.tipo === 'preco') {
    const nivel = Number(a.preco)
    if (ultimoVisto != null && ultimoVisto >= ultima.t) return { disparo: null, ultimoSinalT: ultimoVisto }
    const lado = cruzouPreco(velas, nivel, a.condicao)
    if (!lado) return { disparo: null, ultimoSinalT: ultimoVisto }
    const resumo = `${a.simbolo} cruzou ${lado === 'cima' ? 'para cima de' : 'para baixo de'} ${nivel} (${a.tf})`
    const corpo = { alert: a.nome, ticker: a.simbolo, timeframe: ctx.timeframe, condition: a.condicao, price: nivel, close: ultima.c, time: new Date(ultima.t * 1000).toISOString() }
    const texto = a.mensagem?.trim()
      ? preencherMensagem(a.mensagem, { ticker: a.simbolo, exchange: '', interval: ctx.timeframe, close: ultima.c, time: ultima.t })
      : JSON.stringify(corpo)
    return { disparo: { chave: `preco:${ultima.t}`, direcao: lado === 'cima' ? 'buy' : 'sell', corpo, texto, resumo }, ultimoSinalT: ultima.t }
  }

  const est = estrategiaCharts(a.estrategia)
  if (!est) return { disparo: null, ultimoSinalT: ultimoVisto }
  let sinal: SinalComum | null = null
  try { sinal = est.ultimoSinal(velas, a.simbolo) } catch { sinal = null }
  if (!sinal) return { disparo: null, ultimoSinalT: ultimoVisto }
  if (ultimoVisto != null && sinal.t <= ultimoVisto) return { disparo: null, ultimoSinalT: ultimoVisto }
  // Primeira passagem: só dispara se o sinal for da última vela fechada (ou da anterior). Um sinal
  // de há três dias fica como referência — o TradingView também não dispara o passado ao criar.
  const fresco = sinal.t >= ultima.t - tfSeg
  if (!fresco) return { disparo: null, ultimoSinalT: sinal.t }
  const corpo = est.payload(sinal, ctx)
  const texto = a.mensagem?.trim()
    ? preencherMensagem(a.mensagem, { ticker: a.simbolo, exchange: '', interval: ctx.timeframe, close: ultima.c, time: sinal.t, sinal })
    : JSON.stringify(corpo)
  const resumo = `${est.rotulo} ${sinal.direcao === 'buy' ? 'COMPRA' : 'VENDA'} ${a.simbolo} ${a.tf}` +
    (sinal.entrada != null ? ` · entrada ${sinal.entrada}` : '') + (sinal.sl != null ? ` · SL ${sinal.sl}` : '')
  return { disparo: { chave: `${est.chave}:${sinal.t}`, direcao: sinal.direcao, corpo, texto, resumo }, ultimoSinalT: sinal.t }
}

async function postar(url: string, texto: string): Promise<{ estado: number; resposta: string }> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), 8000)
  try {
    const json = (() => { try { JSON.parse(texto); return true } catch { return false } })()
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': json ? 'application/json' : 'text/plain; charset=utf-8' }, body: texto, signal: ctl.signal })
    return { estado: r.status, resposta: (await r.text().catch(() => '')).slice(0, 500) }
  } catch (e) {
    return { estado: 0, resposta: e instanceof Error ? e.message : 'falhou' }
  } finally {
    clearTimeout(t)
  }
}

/** URL do webhook MTM de sempre, com o segredo do servidor (nunca sai para o navegador). */
export function urlWebhookMtm(origem: string, strategy: string): string | null {
  const segredo = (process.env.TRADINGVIEW_WEBHOOK_SECRET || '').split(',').map((s) => s.trim()).filter(Boolean)[0]
  if (!segredo) return null
  return `${origem}/api/webhooks/tradingview?strategy=${encodeURIComponent(strategy)}&secret=${encodeURIComponent(segredo)}`
}

export interface ResultadoPassagem {
  alertas: number
  grupos: number
  disparos: Array<{ alerta: string; resumo: string; destino: string; estado: number | null }>
  erros: string[]
}

export async function avaliarAlertas(db: SupabaseClient, opcoes: { userId?: string; origem: string }): Promise<ResultadoPassagem> {
  let q = db.from('mtmcharts_alertas').select('*').eq('ativo', true).limit(2000)
  if (opcoes.userId) q = q.eq('user_id', opcoes.userId)
  const { data, error } = await q
  if (error) return { alertas: 0, grupos: 0, disparos: [], erros: [error.message] }
  const alertas = (data ?? []) as AlertaLinha[]
  const res: ResultadoPassagem = { alertas: alertas.length, grupos: 0, disparos: [], erros: [] }
  if (!alertas.length) return res

  // Quem é admin (o destino 'mtm' é só deles).
  const donos = [...new Set(alertas.filter((a) => a.destino === 'mtm').map((a) => a.user_id))]
  const admins = new Set<string>()
  if (donos.length) {
    const { data: p } = await db.from('profiles').select('id, user_type').in('id', donos)
    for (const x of p ?? []) if ((x as { user_type?: string }).user_type === 'admin') admins.add((x as { id: string }).id)
  }
  const mtmLigado = process.env.MTMCHARTS_WEBHOOK_MTM_ATIVO === '1'

  const grupos = new Map<string, AlertaLinha[]>()
  for (const a of alertas) {
    const k = `${a.simbolo}|${a.tf}`
    grupos.set(k, [...(grupos.get(k) ?? []), a])
  }
  res.grupos = grupos.size

  for (const [k, lista] of grupos) {
    const [simbolo, tf] = k.split('|')
    const tfSeg = TF_SEG_GRAFICO[tf as keyof typeof TF_SEG_GRAFICO]
    if (!tfSeg) { res.erros.push(`${k}: timeframe desconhecido`); continue }
    const limite = Math.max(...lista.map((a) => (a.tipo === 'estrategia' ? VELAS_POR_ESTRATEGIA[a.estrategia ?? ''] ?? VELAS_OMISSAO : 50)))
    let velas: Vela[] = []
    try {
      velas = soFechadas((await obterVelas(simbolo, tf, limite)).velas as Vela[], tfSeg)
    } catch (e) {
      res.erros.push(`${k}: ${e instanceof Error ? e.message : 'sem velas'}`)
      continue
    }
    if (velas.length < 2) { res.erros.push(`${k}: sem velas`); continue }

    for (const a of lista) {
      const agora = new Date().toISOString()
      const { disparo, ultimoSinalT } = decidir(a, velas, tfSeg)
      const patch: Record<string, unknown> = { ultima_avaliacao_em: agora, ultimo_sinal_t: ultimoSinalT, erro: null }
      if (disparo) {
        const { error: eIns } = await db.from('mtmcharts_disparos').insert({
          alerta_id: a.id, user_id: a.user_id, chave: disparo.chave, simbolo: a.simbolo, tf: a.tf,
          direcao: disparo.direcao, corpo: disparo.corpo, destino: a.destino,
        })
        if (!eIns) {
          let estado: number | null = null
          let resposta: string | null = null
          if (a.destino === 'url' && a.webhook_url) {
            const r = await postar(a.webhook_url, disparo.texto)
            estado = r.estado; resposta = r.resposta
          } else if (a.destino === 'mtm') {
            const est = estrategiaCharts(a.estrategia)
            const url = est?.webhook ? urlWebhookMtm(opcoes.origem, est.webhook) : null
            if (!admins.has(a.user_id)) resposta = 'recusado: o webhook MTM é só para administradores'
            else if (!url) resposta = 'sem webhook MTM para esta estratégia (ou segredo em falta)'
            else if (!mtmLigado) resposta = 'sombra: MTMCHARTS_WEBHOOK_MTM_ATIVO desligado — corpo gravado, não enviado'
            else { const r = await postar(url, disparo.texto); estado = r.estado; resposta = r.resposta }
          }
          if (estado != null || resposta != null) {
            await db.from('mtmcharts_disparos').update({ webhook_estado: estado, webhook_resposta: resposta })
              .eq('alerta_id', a.id).eq('chave', disparo.chave)
          }
          await db.from('notifications').insert({
            user_id: a.user_id, type: 'mtmcharts_alerta', title: `🔔 ${a.nome}`, message: disparo.resumo, read: false,
            data: { url: `/mtmcharts?symbol=${encodeURIComponent(a.simbolo)}&tf=${encodeURIComponent(a.tf)}`, alertaId: a.id },
          })
          patch.ultimo_disparo_em = agora
          if (a.uma_vez) patch.ativo = false
          res.disparos.push({ alerta: a.id, resumo: disparo.resumo, destino: a.destino, estado })
        }
      }
      await db.from('mtmcharts_alertas').update(patch).eq('id', a.id)
    }
  }
  return res
}
