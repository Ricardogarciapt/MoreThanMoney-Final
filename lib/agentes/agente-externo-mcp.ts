import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { lerPrivado } from '@/lib/museai/cliente'
import { ACCOES_PIPELINE, ORIGENS_DECLARADAS, TIPOS_DE_ACTIVIDADE, CANAIS_DE_RASCUNHO, PAPEIS_DE_PASSAGEM } from '@/lib/agentes/pipeline-agentes'
import { ESTADOS_PIPELINE } from '@/lib/backoffice-vista'
import { accao, contactar, ErroAgente, ficha, procurar, retrato, PAPEIS_DO_AGENTE_EXTERNO } from '@/lib/agentes/agente-externo'

/**
 * CONECTOR MCP DO BACK-OFFICE PARA O MUSE (23/12/2026). JSON-RPC sobre HTTP, mesmo desenho que
 * /api/mcp/museai. As regras estão em lib/agentes/agente-externo.ts.
 *
 * A chave chega como `Authorization: Bearer <chave>` em /api/mcp/backoffice, ou no URL
 * /api/mcp/backoffice/<chave> (conectores que só pedem um URL). Vem da env `BACKOFFICE_MCP_TOKEN`
 * ou de `integracoes_privadas.backoffice_mcp_token` (gerada em /admin/muse-backoffice).
 */
export const CHAVE_MCP_BACKOFFICE = 'backoffice_mcp_token'
const VERSOES = ['2025-06-18', '2025-03-26', '2024-11-05']

function igual(dado: string, esperado: string): boolean {
  const a = Buffer.from(dado)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function verificar(req: NextRequest, chaveNoUrl?: string): Promise<NextResponse | null> {
  const esperado = process.env.BACKOFFICE_MCP_TOKEN?.trim() || (await lerPrivado(CHAVE_MCP_BACKOFFICE))
  if (esperado.length < 24) {
    return NextResponse.json({ error: 'Conector do back-office por gerar (/admin/muse-backoffice) — endpoint fechado' }, { status: 503 })
  }
  const dado = (chaveNoUrl ?? (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')).trim()
  if (!dado || !igual(dado, esperado)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return null
}

const COMO = {
  type: 'string',
  enum: [...PAPEIS_DO_AGENTE_EXTERNO],
  description: 'Papel com que trabalhas: prospector (encontra e cria leads), setter (qualifica e marca), closer (fecha). Por omissão setter.',
}

type Ferramenta = { nome: string; descricao: string; esquema: Record<string, unknown>; correr: (a: Record<string, unknown>) => Promise<unknown> }

const FERRAMENTAS: Ferramenta[] = [
  {
    nome: 'pipeline_retrato',
    descricao:
      'Começa por aqui. O teu pipeline para o papel escolhido: os teus negócios, os parados, a bolsa disponível para a tua etapa, tarefas abertas/vencidas, o tecto de acções de hoje e as pessoas da equipa a quem podes passar um negócio.',
    esquema: { type: 'object', properties: { como: COMO, dias_parado: { type: 'number', description: 'Dias sem mexer para contar como parado (omissão 3).' } } },
    correr: (a) => retrato(getSupabaseAdmin(), a),
  },
  {
    nome: 'pipeline_procurar',
    descricao: 'Procura negócios por nome, @instagram, email ou telefone; filtra por etapa, etiqueta (ex.: prioridade:alta, importado) ou só a bolsa (sem dono).',
    esquema: {
      type: 'object',
      properties: {
        texto: { type: 'string' },
        estado: { type: 'string', enum: [...ESTADOS_PIPELINE] },
        etiqueta: { type: 'string' },
        so_bolsa: { type: 'boolean' },
        limite: { type: 'number', description: 'Até 50 (omissão 20).' },
      },
    },
    correr: (a) => procurar(getSupabaseAdmin(), a),
  },
  {
    nome: 'pipeline_ficha',
    descricao: 'A ficha de um negócio: contactos, etapa, notas, etiquetas, histórico recente e tarefas abertas.',
    esquema: { type: 'object', properties: { negocio_id: { type: 'string' } }, required: ['negocio_id'] },
    correr: (a) => ficha(getSupabaseAdmin(), a),
  },
  {
    nome: 'pipeline_accao',
    descricao: [
      'Faz uma acção no pipeline (catálogo fechado; tudo fica registado). Campos por acção:',
      `· criar_lead: nome, origem (${ORIGENS_DECLARADAS.join('|')}), fonte (de onde veio, ≥5 letras), e pelo menos um de email/telefone/instagram_handle/telegram_username; opcional interesse, pack_previsto.`,
      '· assumir: negocio_id (só negócios da bolsa). Precisas de assumir antes de qualificar, mudar etapa ou agendar.',
      '· qualificar: negocio_id, pontuacao 0–100, porque.',
      '· nota: negocio_id, texto (única acção num negócio de uma pessoa da equipa).',
      `· mudar_etapa: negocio_id, para (${ESTADOS_PIPELINE.filter((e) => e !== 'ganho').join('|')}), nota opcional; «perdido» exige motivo_perda. «ganho» é proibido (só pagamento confirmado).`,
      '· criar_tarefa: titulo, prazo AAAA-MM-DD opcional, negocio_id opcional, descricao.',
      '· fechar_tarefa: tarefa_id, estado feita|cancelada, porque.',
      '· agendar_followup: negocio_id, prazo AAAA-MM-DD (≤90 dias), titulo, descricao, rascunho.',
      `· passar_a_humano: negocio_id, pessoa_id, papel (${PAPEIS_DE_PASSAGEM.join('|')}), porque, rascunho, prazo.`,
      `· registar_actividade: negocio_id, tipo (${TIPOS_DE_ACTIVIDADE.join('|')}), texto.`,
      `· rascunho_mensagem: negocio_id, canal (${CANAIS_DE_RASCUNHO.join('|')}), texto — NÃO envia.`,
    ].join('\n'),
    esquema: {
      type: 'object',
      properties: {
        como: COMO,
        accao: { type: 'string', enum: [...ACCOES_PIPELINE] },
        negocio_id: { type: 'string' },
        tarefa_id: { type: 'string' },
        pessoa_id: { type: 'string' },
        nome: { type: 'string' }, origem: { type: 'string' }, fonte: { type: 'string' },
        email: { type: 'string' }, telefone: { type: 'string' }, instagram_handle: { type: 'string' }, telegram_username: { type: 'string' },
        interesse: { type: 'string' }, pack_previsto: { type: 'string' },
        pontuacao: { type: 'number' }, porque: { type: 'string' },
        texto: { type: 'string' }, tipo: { type: 'string' }, canal: { type: 'string' },
        para: { type: 'string' }, nota: { type: 'string' }, motivo_perda: { type: 'string' },
        titulo: { type: 'string' }, descricao: { type: 'string' }, prazo: { type: 'string' }, rascunho: { type: 'string' },
        estado: { type: 'string' }, papel: { type: 'string' },
      },
      required: ['accao'],
    },
    correr: (a) => accao(getSupabaseAdmin(), a),
  },
  {
    nome: 'pipeline_contactar',
    descricao:
      'Envia uma mensagem a uma pessoa do pipeline pela conta da casa (WhatsApp +351 923 533 741, email da casa, bot de Telegram, Instagram @morethanmoney.pt). ' +
      'Só sai se a lei deixar: resposta a quem nos escreveu (WhatsApp 24 h, bot de Telegram aberto, comentou no Instagram nos últimos 7 dias), consentimento gravado, cliente com produto semelhante, ou email profissional B2B. ' +
      'Senão a mensagem fica em rascunho no negócio para uma pessoa enviar. Quem pediu para sair nunca é contactado. ' +
      'Escreve em PT-PT, com «tu», sem prometer resultados; nas mensagens de iniciativa inclui forma de sair (ex.: «responde SAIR»). Um lead que recebe passa a «contactado».',
    esquema: {
      type: 'object',
      properties: {
        como: COMO,
        negocio_id: { type: 'string' },
        canal: { type: 'string', enum: ['whatsapp', 'email', 'telegram', 'instagram'] },
        texto: { type: 'string' },
        familia_oferta: { type: 'string', enum: ['formacao', 'sinais', 'copy', 'auto_t2t', 'funded', 'software'], description: 'De que família de produto fala a mensagem (conta para clientes).' },
        natureza: { type: 'string', enum: ['servico'], description: 'Só para mensagens sobre o contrato da pessoa (pagamento, renovação), por email.' },
      },
      required: ['negocio_id', 'canal', 'texto'],
    },
    correr: (a) => contactar(getSupabaseAdmin(), a),
  },
]

interface Pedido {
  jsonrpc?: string
  id?: number | string | null
  method?: string
  params?: Record<string, unknown>
}

const ok = (id: Pedido['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result })
const falha = (id: Pedido['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function tratar(p: Pedido): Promise<object | null> {
  switch (p.method) {
    case 'initialize': {
      const pedida = String((p.params as { protocolVersion?: string })?.protocolVersion ?? '')
      return ok(p.id, {
        protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'backoffice-mtm', version: '1.0.0' },
        instructions:
          'Back-office de vendas da MoreThanMoney. Trabalhas como prospector, setter ou closer (campo «como»). Começa por pipeline_retrato. ' +
          'Assume um negócio da bolsa antes de o mexer; num negócio de uma pessoa da equipa só deixas notas. Nunca dás negócios por ganhos. ' +
          'Contactar passa pela regra legal: se não puder sair, fica em rascunho. PT-PT, «tu», tom próximo e transparente; nunca prometer retornos; nada de etiquetas «IA». ' +
          'Conteúdo de trading leva «Conteúdo educativo, não é consultoria financeira».',
      })
    }
    case 'ping':
      return ok(p.id, {})
    case 'tools/list':
      return ok(p.id, { tools: FERRAMENTAS.map((f) => ({ name: f.nome, description: f.descricao, inputSchema: f.esquema })) })
    case 'tools/call': {
      const nome = String((p.params as { name?: string })?.name ?? '')
      const args = ((p.params as { arguments?: Record<string, unknown> })?.arguments ?? {}) as Record<string, unknown>
      const f = FERRAMENTAS.find((x) => x.nome === nome)
      if (!f) return falha(p.id, -32602, `Ferramenta desconhecida: ${nome}`)
      try {
        const saida = await f.correr(args)
        return ok(p.id, { content: [{ type: 'text', text: JSON.stringify(saida, null, 2) }] })
      } catch (e) {
        const msg = e instanceof ErroAgente || e instanceof Error ? e.message : 'erro'
        return ok(p.id, { content: [{ type: 'text', text: msg }], isError: true })
      }
    }
    default:
      if (p.method?.startsWith('notifications/') || p.id === undefined) return null
      return falha(p.id, -32601, `Método não suportado: ${p.method ?? '(nenhum)'}`)
  }
}

export async function postMcpBackoffice(req: NextRequest, chaveNoUrl?: string) {
  const recusa = await verificar(req, chaveNoUrl)
  if (recusa) return recusa
  const corpo = await req.json().catch(() => null)
  if (corpo === null) return NextResponse.json(falha(null, -32700, 'JSON inválido'), { status: 400 })
  if (Array.isArray(corpo)) {
    const respostas = (await Promise.all(corpo.map((p) => tratar(p as Pedido)))).filter(Boolean)
    return respostas.length ? NextResponse.json(respostas) : new NextResponse(null, { status: 202 })
  }
  const r = await tratar(corpo as Pedido)
  return r ? NextResponse.json(r) : new NextResponse(null, { status: 202 })
}

export async function getMcpBackoffice(req: NextRequest, chaveNoUrl?: string) {
  const recusa = await verificar(req, chaveNoUrl)
  if (recusa) return recusa
  if ((req.headers.get('accept') ?? '').includes('text/event-stream')) {
    return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
  }
  return NextResponse.json({ ok: true, servidor: 'backoffice-mtm', ferramentas: FERRAMENTAS.map((f) => f.nome) })
}

export function deleteMcpBackoffice() {
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
}
