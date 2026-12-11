import { NextRequest, NextResponse } from 'next/server'
import { userIdDoPedido } from '@/lib/sessao-do-pedido'
import { isIosAppRequest } from '@/lib/is-native-request'
import { autorizarLigarCliente, autorizarMt5, resolverAdaptadorComDono } from '@/lib/webtrader/contas'
import { gestaoAutoAoLerPosicoes, guardarGestaoAuto } from '@/lib/webtrader/gestao-auto-servidor'
import { ligarContaMt5 } from '@/lib/webtrader/corretoras/mt5'
import { lerRefConta } from '@/lib/webtrader/corretoras/regras'
import { entrarMt5, entrarTradeLocker } from '@/lib/webtrader/entrar'
import { plataformaValida } from '@/lib/webtrader/corretoras/regras'
import { ErroCorretora, type PlataformaWT } from '@/lib/webtrader/corretoras/tipos'
import { fecharRegistoCliente, registarAcaoCliente } from '@/lib/webtrader/contas-clientes'
import { FILTROS_LOTE_REAL, ladoOposto, posicoesDoLote, resumoLote, type FiltroLoteReal } from '@/lib/webtrader/lote-real'

export const dynamic = 'force-dynamic'
// Criar uma conta MetaApi nova espera o deploy + ligação à corretora (até ~2 min).
export const maxDuration = 120

/**
 * O WEBTRADER DAS TRÊS PLATAFORMAS — uma rota, um adaptador (lib/webtrader/corretoras).
 *
 *   GET  /api/webtrader/{mtmfunded|tradelocker|mt5}/{conta|posicoes|historico|simbolos}?conta=<ref>[&q=][&dias=]
 *        (`ordens` e `preco` saíram a 05/10: nenhum cliente os pedia — as pendentes vêm em `posicoes`
 *        e o preço vem do feed MTM / feed directo, nunca daqui.)
 *   POST /api/webtrader/{plataforma}/ordem      { conta, symbol, direcao, tipo, volume, preco?, sl?, tp? }
 *   POST /api/webtrader/{plataforma}/modificar  { conta, alvo: posicao|ordem, id, sl?, tp?, preco? }
 *   POST /api/webtrader/{plataforma}/fechar     { conta, positionId, volume? }
 *   POST /api/webtrader/{plataforma}/cancelar   { conta, orderId }
 *   POST /api/webtrader/{tradelocker|mt5}/fechar_lote    { conta, filtro: todas|ganhadoras|perdedoras|simbolo, symbol? }
 *   POST /api/webtrader/{tradelocker|mt5}/inverter       { conta, positionId } — fecha e abre o lado contrário
 *   POST /api/webtrader/{tradelocker|mt5}/cancelar_todas { conta }
 *   GET  …/posicoes?comConta=1 traz também o cabeçalho da conta (uma sondagem só, 11/12)
 *   POST /api/webtrader/{tradelocker|mt5}/gestao-auto { conta, positionId, digits, gestao } — Auto BE /
 *        trailing de uma posição de corretora (executado em lib/webtrader/gestao-auto-servidor.ts)
 *   POST /api/webtrader/mt5/ligar            { conta } — deploy EXPLÍCITO de uma conta desligada (botão «Ligar conta»;
 *        também nas contas de clientes pelo super admin, com registo — 11/12)
 *   POST /api/webtrader/{tradelocker|mt5}/entrar  (login com credenciais; MTM Funded usa /api/mtmfunded/simulado/entrar)
 *
 * Em TODOS os pedidos: sessão MTM (ou sessão da conta MTM Funded) e verificação do dono no servidor.
 * Contas TradeLocker abertas por sessão do WebTrader mandam o token em `x-webtrader-tl`.
 * Erros: { error, code? } com o estado HTTP da corretora (402 = quota MetaApi → caminho do upgrade).
 */

type Params = { params: Promise<{ plataforma: string; acao: string }> }

function falhou(e: unknown) {
  if (e instanceof ErroCorretora) {
    return NextResponse.json({ error: e.message, code: e.codigo, ...(e.extra ?? {}) }, { status: e.status })
  }
  // Nunca o corpo do pedido nos logs (pode trazer a password).
  console.error('[webtrader]', e instanceof Error ? e.message : 'erro desconhecido')
  return NextResponse.json({ error: 'erro interno' }, { status: 500 })
}

async function plataformaDe(params: Params['params']): Promise<{ plataforma: PlataformaWT; acao: string }> {
  const { plataforma, acao } = await params
  const p = plataformaValida(plataforma)
  if (!p) throw new ErroCorretora(404, 'plataforma desconhecida')
  return { plataforma: p, acao }
}

export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { plataforma, acao } = await plataformaDe(params)
    const sp = request.nextUrl.searchParams
    const { adaptador: a, userId, cliente } = await resolverAdaptadorComDono(request, plataforma, sp.get('conta'))
    let dados: unknown
    switch (acao) {
      case 'conta':
        dados = await infoDaConta(a)
        break
      case 'posicoes': {
        // Posições e pendentes numa só ida: é o que o ecrã refresca.
        // `comConta=1` (11/12): saldo/margem vêm na MESMA ida — uma sondagem por conta em vez de duas.
        const [posicoes, ordens, info] = await Promise.all([a.posicoes(), a.ordens(), sp.get('comConta') === '1' ? infoDaConta(a) : Promise.resolve(null)])
        // A gestão automática (Auto BE / trailing) das contas de corretora corre AQUI, à conta destas
        // posições que já foram lidas: é o que lhe dá reacção a segundos enquanto o separador está
        // aberto. A cron de 1 min é a rede quando ele se fecha. Nunca falha a leitura por causa disto.
        // Conta de cliente aberta pelo super admin: sem gestão automática (essa é do dono da conta).
        const gestaoAuto = cliente ? null : await gestaoAutoAoLerPosicoes(a, { userId, contaRef: String(sp.get('conta') ?? '') }, posicoes)
        dados = { posicoes, ordens, gestaoAuto, ...(info ? { info } : {}) }
        break
      }
      case 'historico':
        dados = { historico: await a.historico(Number(sp.get('dias') ?? 30) || 30) }
        break
      case 'simbolos':
        dados = { simbolos: await a.simbolos(sp.get('q') ?? '') }
        break
      default:
        throw new ErroCorretora(404, 'acção desconhecida')
    }
    return NextResponse.json(dados, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return falhou(e)
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { plataforma, acao } = await plataformaDe(params)
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>

    if (acao === 'entrar') {
      const userId = await userIdDoPedido(request)
      if (!userId) throw new ErroCorretora(401, 'Entra com a tua conta MTM para abrir contas reais no WebTrader.')
      if (plataforma === 'tradelocker') return NextResponse.json(await entrarTradeLocker(userId, b))
      if (plataforma === 'mt5') return NextResponse.json(await entrarMt5(userId, b, { compraPermitida: !isIosAppRequest(request) }))
      throw new ErroCorretora(400, 'Contas MTM Funded entram em /api/mtmfunded/simulado/entrar.')
    }

    if (acao === 'ligar') {
      // Só por clique do utilizador, com dono + quota verificados. Abrir a página nunca faz deploy.
      const ref = lerRefConta('mt5', b.conta)
      if (plataforma !== 'mt5' || !ref || ref.plataforma !== 'mt5') throw new ErroCorretora(400, 'conta inválida')
      const userId = await userIdDoPedido(request)
      if (!userId) throw new ErroCorretora(401, 'Sem sessão.')
      if (ref.origem === 'cliente') {
        // 11/12 (decisão do Ricardo): o super admin pode ligar a conta de um cliente — custa uma
        // ligação MetaApi, por isso o ecrã avisa e fica registado como as ordens.
        const { accountId, token, cliente } = await autorizarLigarCliente(userId, ref.base, ref.id)
        const registo = await registarAcaoCliente({ adminId: userId, conta: cliente, acao: 'ligar', pedido: {}, ok: null }).catch(() => null)
        try {
          const r = await ligarContaMt5(accountId, token)
          if (registo) await fecharRegistoCliente(registo, true, r, null)
          return NextResponse.json(r)
        } catch (e) {
          if (registo) await fecharRegistoCliente(registo, false, null, e instanceof Error ? e.message : 'erro')
          throw e
        }
      }
      const { accountId, token } = await autorizarMt5(userId, ref.origem, ref.id)
      return NextResponse.json(await ligarContaMt5(accountId, token.token))
    }

    const { adaptador: a, userId: dono, cliente } = await resolverAdaptadorComDono(request, plataforma, b.conta)
    const numero = (v: unknown) => (v == null || v === '' ? null : Number(v))

    /**
     * CONTA DE CLIENTE (super admin, 10/12): cada acção fica registada em webtrader_ordens_admin
     * ANTES de ir à corretora — sem registo não há ordem — e o resultado fecha o registo depois.
     */
    if (cliente) {
      if (acao === 'gestao-auto') throw new ErroCorretora(400, 'A gestão automática não se liga em contas de clientes.')
      if (!['ordem', 'modificar', 'fechar', 'cancelar', 'fechar_lote', 'inverter', 'cancelar_todas'].includes(acao)) throw new ErroCorretora(404, 'acção desconhecida')
      if (!a.podeNegociar) throw new ErroCorretora(403, 'Esta conta de cliente está só para ver.')
      const campos = ['symbol', 'direcao', 'tipo', 'volume', 'preco', 'precoLimite', 'sl', 'tp', 'removerSl', 'removerTp', 'alvo', 'id', 'positionId', 'orderId', 'filtro']
      const pedido = Object.fromEntries(campos.filter((k) => b[k] != null).map((k) => [k, b[k]]))
      let registo: number | null
      try {
        registo = await registarAcaoCliente({ adminId: dono!, conta: cliente, acao, pedido, ok: null })
      } catch (e) {
        console.error('[webtrader/clientes]', e instanceof Error ? e.message : e)
        throw new ErroCorretora(503, 'Não foi possível registar a ordem — por segurança não foi enviada.')
      }
      try {
        const r = await executar(acao, a, b, numero)
        if (registo) await fecharRegistoCliente(registo, true, r, null)
        return NextResponse.json(r)
      } catch (e) {
        if (registo) await fecharRegistoCliente(registo, false, null, e instanceof Error ? e.message : 'erro')
        throw e
      }
    }

    switch (acao) {
      case 'gestao-auto': {
        /**
         * Liga/desliga o Auto BE e o Auto Trailing de UMA posição de corretora — o que antes só ficava
         * no localStorage e nunca era executado por ninguém. Gravar aqui é o que autoriza o executor a
         * mexer no SL desta posição; sem isto, ele não toca em nada.
         *
         * As contas MTM Funded NÃO passam por aqui de propósito: a gestão delas já vive em
         * funded_positions e é o motor do VPS que a corre a cada tick (/api/mtmfunded/simulado/ordens,
         * acção `gestao`). Dois motores a mexer no mesmo SL era pior do que um motor a menos.
         */
        if (plataforma === 'mtmfunded') throw new ErroCorretora(400, 'A gestão das contas MTM Funded grava-se em /api/mtmfunded/simulado/ordens (acção gestao).')
        if (!dono) throw new ErroCorretora(401, 'Sem sessão.')
        if (!a.podeNegociar) throw new ErroCorretora(403, 'Esta conta está só em leitura no WebTrader.')
        const id = String(b.positionId ?? '')
        if (!id || id.length > 64) throw new ErroCorretora(400, 'posição inválida')
        const pedido = (b.gestao ?? {}) as Record<string, unknown>
        try {
          return NextResponse.json(await guardarGestaoAuto({
            userId: dono, contaRef: String(b.conta ?? ''), plataforma, positionId: id,
            pedido: { ...pedido, digits: b.digits }, adaptador: a,
          }))
        } catch (e) {
          const st = (e as { status?: number }).status
          throw st ? new ErroCorretora(st, (e as Error).message) : e
        }
      }
      case 'ordem':
        return NextResponse.json(await a.enviarOrdem({
          symbol: String(b.symbol ?? ''), direcao: b.direcao as 'buy' | 'sell', tipo: (b.tipo as 'mercado' | 'limit' | 'stop' | 'stop_limit') ?? 'mercado',
          volume: Number(b.volume), preco: numero(b.preco), precoLimite: numero(b.precoLimite), sl: numero(b.sl), tp: numero(b.tp),
        }))
      case 'modificar': {
        const id = String(b.id ?? '')
        if (!id || id.length > 64) throw new ErroCorretora(400, 'id inválido')
        if (b.alvo !== 'posicao' && b.alvo !== 'ordem') throw new ErroCorretora(400, 'alvo inválido')
        return NextResponse.json(await a.modificar({ alvo: b.alvo, id, sl: numero(b.sl), tp: numero(b.tp), preco: numero(b.preco), remover: removerDe(a, b) }))
      }
      case 'fechar': {
        const id = String(b.positionId ?? '')
        if (!id || id.length > 64) throw new ErroCorretora(400, 'posição inválida')
        const v = numero(b.volume)
        if (v != null && !(v > 0)) throw new ErroCorretora(400, 'volume inválido')
        return NextResponse.json(await a.fechar(id, v))
      }
      case 'cancelar': {
        const id = String(b.orderId ?? '')
        if (!id || id.length > 64) throw new ErroCorretora(400, 'ordem inválida')
        return NextResponse.json(await a.cancelar(id))
      }
      case 'fechar_lote':
      case 'inverter':
      case 'cancelar_todas':
        if (plataforma === 'mtmfunded') throw new ErroCorretora(400, 'As contas MTM Funded fazem isto pelo motor simulado.')
        return NextResponse.json(await executar(acao, a, b, numero))
      default:
        throw new ErroCorretora(404, 'acção desconhecida')
    }
  } catch (e) {
    return falhou(e)
  }
}

/** O cabeçalho da conta (saldo, margem, capacidades) — igual em `conta` e em `posicoes?comConta=1`. */
async function infoDaConta(a: Awaited<ReturnType<typeof resolverAdaptadorComDono>>['adaptador']) {
  const conta = await a.conta()
  // MT4 não tem Stop Limit: a MetaApi diz a versão na leitura da conta e o ecrã esconde-o.
  const capacidades = conta.versaoMt === 'mt4' ? { ...a.capacidades, stopLimit: false } : a.capacidades
  return { conta, plataforma: a.plataforma, real: a.real, podeNegociar: a.podeNegociar, capacidades }
}

/**
 * Tirar o SL/TP só quando o ecrã o pede explicitamente (`removerSl`/`removerTp`). Só as contas MT5/MT4
 * o fazem por aqui; nas outras diz-se logo, em vez de a ordem sair sem efeito.
 */
function removerDe(a: { plataforma: PlataformaWT }, b: Record<string, unknown>): { sl?: boolean; tp?: boolean } | undefined {
  const sl = b.removerSl === true
  const tp = b.removerTp === true
  if (!sl && !tp) return undefined
  if (a.plataforma !== 'mt5') throw new ErroCorretora(400, 'Nesta plataforma o SL/TP só se move — não se tira pelo WebTrader.')
  return { sl, tp }
}

/** As quatro acções de negociação, iguais para todas as contas (usado no caminho das contas de clientes). */
async function executar(
  acao: string, a: Awaited<ReturnType<typeof resolverAdaptadorComDono>>['adaptador'], b: Record<string, unknown>,
  numero: (v: unknown) => number | null,
): Promise<unknown> {
  switch (acao) {
    case 'ordem':
      return a.enviarOrdem({
        symbol: String(b.symbol ?? ''), direcao: b.direcao as 'buy' | 'sell', tipo: (b.tipo as 'mercado' | 'limit' | 'stop' | 'stop_limit') ?? 'mercado',
        volume: Number(b.volume), preco: numero(b.preco), precoLimite: numero(b.precoLimite), sl: numero(b.sl), tp: numero(b.tp),
      })
    case 'modificar': {
      const id = String(b.id ?? '')
      if (!id || id.length > 64) throw new ErroCorretora(400, 'id inválido')
      if (b.alvo !== 'posicao' && b.alvo !== 'ordem') throw new ErroCorretora(400, 'alvo inválido')
      return a.modificar({ alvo: b.alvo, id, sl: numero(b.sl), tp: numero(b.tp), preco: numero(b.preco), remover: removerDe(a, b) })
    }
    case 'fechar': {
      const id = String(b.positionId ?? '')
      if (!id || id.length > 64) throw new ErroCorretora(400, 'posição inválida')
      const v = numero(b.volume)
      if (v != null && !(v > 0)) throw new ErroCorretora(400, 'volume inválido')
      return a.fechar(id, v)
    }
    case 'cancelar': {
      const id = String(b.orderId ?? '')
      if (!id || id.length > 64) throw new ErroCorretora(400, 'ordem inválida')
      return a.cancelar(id)
    }
    case 'fechar_lote': {
      // Uma a uma, como a corretora as aceita: uma recusa não trava as outras, e o resumo diz quantas.
      const filtro = String(b.filtro ?? '') as FiltroLoteReal
      if (!FILTROS_LOTE_REAL.includes(filtro)) throw new ErroCorretora(400, 'filtro inválido')
      const alvo = posicoesDoLote(await a.posicoes(), filtro, b.symbol ? String(b.symbol) : null)
      let ok = 0
      const falhas: string[] = []
      for (const p of alvo) {
        try { await a.fechar(p.id); ok++ } catch (e) { falhas.push(e instanceof Error ? e.message : 'erro') }
      }
      const r = resumoLote('fechadas', ok, falhas)
      if (!r.ok) throw new ErroCorretora(422, r.mensagem)
      return { ok: true, mensagem: r.mensagem }
    }
    case 'cancelar_todas': {
      const ordens = await a.ordens()
      let ok = 0
      const falhas: string[] = []
      for (const o of ordens) {
        try { await a.cancelar(o.id); ok++ } catch (e) { falhas.push(e instanceof Error ? e.message : 'erro') }
      }
      const r = resumoLote('canceladas', ok, falhas)
      if (!r.ok) throw new ErroCorretora(422, r.mensagem)
      return { ok: true, mensagem: r.mensagem }
    }
    case 'inverter': {
      // Fecha e abre o lado contrário com o mesmo lote. Não é atómico: se a abertura falhar, diz-se
      // que a posição já está fechada (nunca fica a meio sem aviso).
      const id = String(b.positionId ?? '')
      if (!id || id.length > 64) throw new ErroCorretora(400, 'posição inválida')
      const p = (await a.posicoes()).find((x) => x.id === id)
      if (!p) throw new ErroCorretora(404, 'Posição não encontrada (pode já ter fechado).')
      await a.fechar(p.id)
      try {
        const r = await a.enviarOrdem({ symbol: p.symbol, direcao: ladoOposto(p.direcao), tipo: 'mercado', volume: p.volume })
        return { ok: true, id: r.id, mensagem: `Invertida: ${ladoOposto(p.direcao) === 'buy' ? 'compra' : 'venda'} ${p.volume} ${p.simboloCorretora}` }
      } catch (e) {
        throw new ErroCorretora(422, `A posição foi fechada, mas a nova ordem falhou: ${e instanceof Error ? e.message : 'erro'}`)
      }
    }
    default:
      throw new ErroCorretora(404, 'acção desconhecida')
  }
}
