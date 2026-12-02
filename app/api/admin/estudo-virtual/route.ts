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
  const { data: exec } = await db
    .from('estudo_virtual_execucoes')
    .select('id, criado_em, personas_n, sinais_n, fonte_sinais, regras')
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
 * POST {acao:'correr', personas?: 100..200}: lê o histórico real da conta «Todos os sinais» (só
 * leitura), corre o estudo com as regras reais do programa 10K · 2 fases e grava nas tabelas
 * estudo_virtual_* . Nada escreve em contas, posições, extratos ou torneio.
 */
export async function POST(request: NextRequest) {
  const negado = await requireAdmin(request)
  if (negado) return negado
  const corpo = (await request.json().catch(() => ({}))) as { acao?: string; personas?: number }
  if (corpo.acao !== 'correr') return NextResponse.json({ ok: false, erro: 'acao desconhecida' }, { status: 400 })

  const { carregarSinaisCasa } = await import('@/lib/estudo-virtual/sinais-casa')
  const { gerarPersonas, correrEstudo } = await import('@/lib/estudo-virtual/motor')
  const { gravarEstudo } = await import('@/lib/estudo-virtual/persistir')
  const { FASES_ESTUDO } = await import('@/lib/estudo-virtual/correr-fases')
  try {
    const n = Number.isInteger(corpo.personas) ? (corpo.personas as number) : 150
    const { contaId, sinais } = await carregarSinaisCasa()
    const resultados = correrEstudo(gerarPersonas(n), sinais, FASES_ESTUDO)
    const id = await gravarEstudo({ fonteSinais: `funded_positions conta ${contaId}`, sinaisN: sinais.length, fases: FASES_ESTUDO, resultados })
    return NextResponse.json({ ok: true, aviso: AVISO, execucao_id: id, sinais: sinais.length, personas: n })
  } catch (e) {
    return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 })
  }
}
