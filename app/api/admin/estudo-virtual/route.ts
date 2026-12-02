import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, getSupabaseAdmin } from '@/lib/admin-api-helpers'
import { resumirFases } from '@/lib/estudo-virtual/resumo'
import type { EstadoFase } from '@/lib/estudo-virtual/motor'

/**
 * PAINEL DO ESTUDO VIRTUAL (só admin). Lê a última execução e devolve o agregado por fase.
 * Tudo é SIMULAÇÃO: o aviso vai sempre na resposta e a UI tem de o mostrar.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const AVISO = 'Simulação com público virtual. Não é desempenho real, não é prova de resultados e não se publica.'

export async function GET(request: NextRequest) {
  const negado = await requireAdmin(request)
  if (negado) return negado

  const db = getSupabaseAdmin()
  const forward = new URL(request.url).searchParams.get('tipo') === 'forward'
  let q = db
    .from('estudo_virtual_execucoes')
    .select('id, criado_em, personas_n, sinais_n, fonte_sinais, regras')
  q = forward ? q.like('fonte_sinais', 'forward%') : q.not('fonte_sinais', 'like', 'forward%')
  const { data: exec } = await q
    .order('criado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!exec) return NextResponse.json({ ok: true, aviso: AVISO, execucao: null })

  const [{ data: fases }, { data: personas }] = await Promise.all([
    db.from('estudo_virtual_fases').select('persona_id, fase, estado, dias, max_dd_pct').eq('execucao_id', exec.id),
    db.from('estudo_virtual_personas').select('persona_id, chegou_funded, capital, risco_pct, adesao, custo_r').eq('execucao_id', exec.id),
  ])

  const linhas = (fases ?? []).map((f) => ({
    fase: f.fase as number,
    estado: f.estado as EstadoFase,
    dias: f.dias as number,
    max_dd_pct: Number(f.max_dd_pct),
  }))

  return NextResponse.json({
    ok: true,
    aviso: AVISO,
    execucao: exec,
    chegaram_funded: (personas ?? []).filter((p) => p.chegou_funded).length,
    porFase: resumirFases(linhas),
    personas: (personas ?? []).length,
  })
}

/**
 * POST {acao:'correr'|'rotacao', personas?: 100..200}: lê o histórico real de DEFY, Trendshot e
 * Premium (só leitura; decisão de 02/12/2026), corre o estudo com as regras reais do programa
 * 10K · 2 fases e grava nas tabelas estudo_virtual_* . POST {acao:'forward'} recalcula o estudo em frente. Nada escreve em contas, posições, extratos ou torneio.
 */
export async function POST(request: NextRequest) {
  const negado = await requireAdmin(request)
  if (negado) return negado
  const corpo = (await request.json().catch(() => ({}))) as { acao?: string; personas?: number }
  if (corpo.acao === 'forward') {
    try {
      const { correrForward } = await import('@/lib/estudo-virtual/forward')
      return NextResponse.json({ ok: true, aviso: AVISO, ...(await correrForward()) })
    } catch (e) {
      return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 })
    }
  }
  if (corpo.acao !== 'correr' && corpo.acao !== 'rotacao') return NextResponse.json({ ok: false, erro: 'acao desconhecida' }, { status: 400 })

  const { carregarSinaisEstrategias } = await import('@/lib/estudo-virtual/sinais-casa')
  const { gerarPersonas, correrEstudo, rotacionar } = await import('@/lib/estudo-virtual/motor')
  const { gravarEstudo } = await import('@/lib/estudo-virtual/persistir')
  const { FASES_ESTUDO } = await import('@/lib/estudo-virtual/correr-fases')
  try {
    let n = Number.isInteger(corpo.personas) ? (corpo.personas as number) : 150
    let publico = null as ReturnType<typeof gerarPersonas> | null
    if (corpo.acao === 'rotacao') {
      // Quem chegou ao patrocínio na última execução fica (até metade); o resto entra novo.
      const db = getSupabaseAdmin()
      const { data: ult } = await db.from('estudo_virtual_execucoes').select('id, personas_n').order('criado_em', { ascending: false }).limit(1).maybeSingle()
      if (!ult) return NextResponse.json({ ok: false, erro: 'Ainda não há estudo para rodar.' }, { status: 400 })
      n = Number(ult.personas_n)
      const { data: ganhadores } = await db.from('estudo_virtual_personas')
        .select('persona_id, capital, risco_pct, adesao, custo_r').eq('execucao_id', ult.id).eq('chegou_funded', true)
      const sobreviventes = (ganhadores ?? []).map((g) => ({ id: g.persona_id as string, capital: Number(g.capital), risco_pct: Number(g.risco_pct), adesao: Number(g.adesao), custo_r: Number(g.custo_r) }))
      publico = rotacionar(sobreviventes, n, new Date().toISOString().slice(0, 7))
    }
    const sinais = await carregarSinaisEstrategias()
    const resultados = correrEstudo(publico ?? gerarPersonas(n), sinais, FASES_ESTUDO, { arranqueEscalonado: true })
    const id = await gravarEstudo({ fonteSinais: corpo.acao === 'rotacao' ? 'rotação DEFY+Trendshot+Premium' : 'histórico DEFY+Trendshot+Premium', sinaisN: sinais.length, fases: FASES_ESTUDO, resultados })
    return NextResponse.json({ ok: true, aviso: AVISO, execucao_id: id, sinais: sinais.length, personas: resultados.length, acao: corpo.acao })
  } catch (e) {
    return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 })
  }
}
