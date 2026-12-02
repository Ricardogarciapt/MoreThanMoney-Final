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
