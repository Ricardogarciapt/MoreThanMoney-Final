/**
 * ORDERFLOW MTM — calculado por nós, na VPS, a partir do que o motor já recebe (19/12, Ricardo:
 * «o nosso algo gratuito é calculado por nós e pelo nosso VPS, ativável nas configurações do MTM Charts»).
 *
 * Duas fontes, nunca misturadas no mesmo símbolo:
 *   · REAL (cripto): os negócios públicos da Binance (`@aggTrade`, grátis, sem chave). Cada negócio
 *     traz o lado agressor (`m` = o comprador é o maker → foi um VENDEDOR a bater no bid), por isso
 *     o delta é o verdadeiro. O preço vem em USDT; mede-se a diferença (base) para o preço que o
 *     motor publica e desloca-se cada negócio por ela, para os níveis caírem nas velas do gráfico.
 *   · APROXIMADO (forex, metais, índices — tudo o que vem da corretora): o forex não tem bolsa
 *     central nem volume real. Usa-se a regra do tick: o meio sobe → tick comprador, desce → tick
 *     vendedor, igual (as reconfirmações de 2 s do motor) → não conta. É o «volume de ticks» que as
 *     plataformas de CFD mostram, com o lado. O MTM Charts rotula-o como aproximado.
 *
 * Guarda-se em memória, por símbolo, um balde por MINUTO (compra, venda, nº, e os níveis de preço
 * com compra/venda em cada um) durante RETENCAO_MIN. O browser junta os minutos nas velas do
 * timeframe que estiver a ver. Reiniciar o motor apaga o histórico — é só orderflow intradiário.
 *
 *   GET /precos/orderflow?s=BTCUSD&desde=<seg unix>&niveis=1
 *   → {ok, s, fonte:'real'|'ticks', passo, baldes:[{t,c,v,n,p:[[nivel,c,v],…]}]}
 *   (nivel × passo = preço). Sem segredo: dados de mercado, como o WS de preços. CORS aberto.
 *
 * Desligar: ORDERFLOW=0. Pares reais: ORDERFLOW_BINANCE="BTCUSD:btcusdt,…" (omissão abaixo); um
 * par cripto pedido pelo browser que não esteja na lista subscreve-se na hora (até MAX_DINAMICOS).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

type Qualquer = any // eslint-disable-line @typescript-eslint/no-explicit-any

const RETENCAO_MIN = 6 * 60
const MAX_NIVEIS_BALDE = 400
const MAX_SIMBOLOS = 120
const MAX_DINAMICOS = 30
const PARES_OMISSAO = 'BTCUSD:btcusdt,ETHUSD:ethusdt,SOLUSD:solusdt,XRPUSD:xrpusdt,BNBUSD:bnbusdt,DOGEUSD:dogeusdt,ADAUSD:adausdt,LTCUSD:ltcusdt'
/** Moedas, metais e índices que NUNCA se procuram na Binance (o par XXXUSD deles é da corretora). */
const NAO_CRIPTO = new Set(['EUR', 'GBP', 'AUD', 'NZD', 'CAD', 'CHF', 'JPY', 'XAU', 'XAG', 'XPT', 'XPD', 'US30', 'US100', 'US500', 'NAS100', 'SPX500', 'GER40', 'UK100', 'USO', 'WTI', 'BRENT', 'NGAS', 'PAXG'])

export interface Balde {
  /** início do minuto, em SEGUNDOS unix */
  t: number
  c: number
  v: number
  n: number
  niveis: Map<number, [number, number]>
}

interface Livro {
  fonte: 'real' | 'ticks'
  passo: number
  baldes: Balde[]
  ultimoMeio: number
  /** preço do motor − preço da Binance (média curta), só nos reais */
  base: number
  baseConhecida: boolean
}

export interface Orderflow {
  /** cada tick publicado pelo motor (bid/ask da corretora ou da fonte de recurso) */
  tick(sym: string, bid: number, ask: number, emMs: number): void
  /** trata `/precos/orderflow`; devolve false se a rota não é desta peça */
  responder(req: IncomingMessage, res: ServerResponse, url: URL): boolean
  resumo(): { simbolos: number; reais: number; negocios: number; ligada: boolean }
  parar(): void
}

/** Passo dos níveis: ~2 pontos-base do preço, arredondado a 1/2/5 × 10^k (BTC 20, ouro 1, EURUSD 0,0002). */
export function passoDoPreco(p: number): number {
  if (!(p > 0)) return 1
  const bruto = p * 0.0002
  const e = Math.pow(10, Math.floor(Math.log10(bruto)))
  const m = bruto / e
  return Number(((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e).toPrecision(6))
}

export function iniciarOrderflow(o: { log: (...a: unknown[]) => void }): Orderflow | null {
  if (process.env.ORDERFLOW === '0') return null
  const livros = new Map<string, Livro>()
  /** stream da Binance (minúsculo, sem @) → símbolo canónico */
  const pares = new Map<string, string>()
  for (const par of (process.env.ORDERFLOW_BINANCE || PARES_OMISSAO).split(',')) {
    const [canon, stream] = par.split(':').map((s) => s.trim())
    if (canon && stream) pares.set(stream.toLowerCase(), canon.toUpperCase())
  }
  const reais = new Set(pares.values())
  const dinamicos = new Set<string>()
  let negocios = 0

  const livroDe = (sym: string, preco: number, fonte: 'real' | 'ticks'): Livro | null => {
    let l = livros.get(sym)
    if (!l) {
      if (livros.size >= MAX_SIMBOLOS) return null
      l = { fonte, passo: passoDoPreco(preco), baldes: [], ultimoMeio: 0, base: 0, baseConhecida: false }
      livros.set(sym, l)
    }
    return l
  }

  const somar = (l: Livro, emMs: number, preco: number, compra: number, venda: number) => {
    const t = Math.floor(emMs / 60_000) * 60
    let b = l.baldes[l.baldes.length - 1]
    if (!b || b.t !== t) {
      if (b && t < b.t) return // fora de ordem: ignora (um minuto já fechado não se reescreve)
      b = { t, c: 0, v: 0, n: 0, niveis: new Map() }
      l.baldes.push(b)
      const limite = t - RETENCAO_MIN * 60
      while (l.baldes.length && l.baldes[0].t < limite) l.baldes.shift()
    }
    b.c += compra; b.v += venda; b.n++
    const nivel = Math.round(preco / l.passo)
    const x = b.niveis.get(nivel)
    if (x) { x[0] += compra; x[1] += venda }
    else if (b.niveis.size < MAX_NIVEIS_BALDE) b.niveis.set(nivel, [compra, venda])
  }

  // ── Binance @aggTrade (cripto real) ──
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const WebSocket = require('ws')
  let ws: Qualquer = null
  let parado = false
  let tentativas = 0
  let idPedido = 1
  const streams = () => [...pares.keys()].map((s) => `${s}@aggTrade`)

  const ligar = () => {
    if (parado || !pares.size) return
    ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams().join('/')}`)
    ws.on('open', () => { tentativas = 0; o.log('[orderflow] negócios Binance ligados:', [...pares.values()].join(' ')) })
    ws.on('message', (raw: Qualquer) => {
      try {
        const m = JSON.parse(String(raw))
        const d = m?.data
        if (!d || d.e !== 'aggTrade') return
        const canon = pares.get(String(d.s ?? '').toLowerCase())
        if (!canon) return
        const preco = Number(d.p), qtd = Number(d.q)
        if (!(preco > 0) || !(qtd > 0)) return
        const l = livroDe(canon, preco, 'real')
        if (!l) return
        // Par que já tinha ticks aproximados e passou a ter negócios reais: recomeça do zero.
        if (l.fonte !== 'real') { l.fonte = 'real'; l.baldes = []; l.passo = passoDoPreco(preco) }
        negocios++
        const ajustado = preco + (l.baseConhecida ? l.base : 0)
        // m = o comprador é o maker → quem agrediu foi o vendedor
        if (d.m) somar(l, Number(d.T) || Date.now(), ajustado, 0, qtd)
        else somar(l, Number(d.T) || Date.now(), ajustado, qtd, 0)
        ;(l as Qualquer).ultimoBinance = preco
      } catch {
        // uma mensagem má não derruba o feed
      }
    })
    const caiu = () => {
      if (parado) return
      try { ws?.terminate() } catch { /* já morta */ }
      ws = null
      const espera = Math.min(60_000, 1000 * 2 ** tentativas++)
      o.log(`[orderflow] Binance caiu — retry em ${Math.round(espera / 1000)}s`)
      setTimeout(ligar, espera)
    }
    ws.on('close', caiu)
    ws.on('error', caiu)
  }
  ligar()

  /** Par cripto pedido pelo browser e ainda não seguido: subscreve na ligação aberta. */
  const seguirCripto = (sym: string) => {
    if (reais.has(sym) || dinamicos.size >= MAX_DINAMICOS) return
    const m = /^([A-Z0-9]{2,12})USDT?$/.exec(sym)
    if (!m || NAO_CRIPTO.has(m[1])) return
    const stream = `${m[1].toLowerCase()}usdt`
    pares.set(stream, sym)
    reais.add(sym)
    dinamicos.add(sym)
    if (ws?.readyState === 1) {
      try { ws.send(JSON.stringify({ method: 'SUBSCRIBE', params: [`${stream}@aggTrade`], id: idPedido++ })) } catch { /* a reconexão já o leva */ }
    }
  }

  function corpo(res: ServerResponse, status: number, dados: unknown) {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    })
    res.end(JSON.stringify(dados))
  }

  return {
    tick(sym, bid, ask, emMs) {
      if (!(bid > 0) || !(ask > 0)) return
      const meio = (bid + ask) / 2
      if (reais.has(sym)) {
        // Símbolo com negócios reais: o tick só serve para acertar a base (motor − Binance).
        const l = livros.get(sym) as Qualquer
        if (l?.ultimoBinance > 0) {
          const dif = meio - l.ultimoBinance
          l.base = l.baseConhecida ? l.base * 0.9 + dif * 0.1 : dif
          l.baseConhecida = true
        }
        return
      }
      const l = livroDe(sym, meio, 'ticks')
      if (!l || l.fonte !== 'ticks') return
      const antes = l.ultimoMeio
      l.ultimoMeio = meio
      if (!antes || meio === antes) return // primeiro tick ou reconfirmação: não é negócio
      if (meio > antes) somar(l, emMs, meio, 1, 0)
      else somar(l, emMs, meio, 0, 1)
    },
    responder(req, res, url) {
      if (url.pathname !== '/precos/orderflow') return false
      if (req.method === 'OPTIONS') { corpo(res, 204, null); return true }
      if (req.method !== 'GET') { corpo(res, 405, { ok: false, erro: 'só GET' }); return true }
      const sym = String(url.searchParams.get('s') ?? '').trim().toUpperCase()
      if (!/^[A-Z0-9._]{2,20}$/.test(sym)) { corpo(res, 400, { ok: false, erro: 'símbolo inválido' }); return true }
      seguirCripto(sym)
      const l = livros.get(sym)
      if (!l) { corpo(res, 200, { ok: true, s: sym, fonte: reais.has(sym) ? 'real' : 'ticks', passo: null, baldes: [] }); return true }
      const desde = Number(url.searchParams.get('desde') ?? 0) || 0
      const comNiveis = url.searchParams.get('niveis') !== '0'
      const baldes = l.baldes.filter((b) => b.t >= desde).map((b) => ({
        t: b.t, c: +b.c.toFixed(6), v: +b.v.toFixed(6), n: b.n,
        ...(comNiveis ? { p: [...b.niveis].map(([k, [c, v]]) => [k, +c.toFixed(6), +v.toFixed(6)]) } : {}),
      }))
      corpo(res, 200, { ok: true, s: sym, fonte: l.fonte, passo: l.passo, agora: Math.floor(Date.now() / 1000), baldes })
      return true
    },
    resumo: () => ({ simbolos: livros.size, reais: reais.size, negocios, ligada: ws?.readyState === 1 }),
    parar() { parado = true; try { ws?.close() } catch { /* já fechada */ } },
  }
}
