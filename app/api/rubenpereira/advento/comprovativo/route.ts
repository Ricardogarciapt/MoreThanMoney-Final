import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { chamarIA, ErroIA } from '@/lib/ia/chamar'
import { DIAS_ADVENTO, faltamParaPremium, interpretarValidacao, linguaValida, lerImagemDataUrl, promptValidacao, type LinguaAdvento } from '@/lib/rubenpereira/advento'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Abre o dia com um comprovativo de compra da cripto desse dia. A IA valida; um comprovativo serve uma vez.
export async function POST(req: NextRequest) {
  let corpo: Record<string, unknown>
  try {
    corpo = await req.json()
  } catch {
    return NextResponse.json({ ok: false, erro: 'pedido_invalido' }, { status: 400 })
  }
  const token = String(corpo.t || '')
  const dia = Number(corpo.dia)
  if (!/^[0-9a-f]{48}$/.test(token)) return NextResponse.json({ ok: false, erro: 'token' }, { status: 401 })
  if (!Number.isInteger(dia) || dia < 1 || dia > DIAS_ADVENTO) return NextResponse.json({ ok: false, erro: 'dia' }, { status: 400 })

  const img = lerImagemDataUrl(corpo.imagem)
  if ('erro' in img) {
    return NextResponse.json({ ok: false, erro: img.erro === 'tamanho' ? 'imagem_grande' : 'imagem_invalida' }, { status: 400 })
  }

  const db = getSupabaseAdmin()
  const { data: ins } = await db.from('advento_ruben_inscritos').select('id, lingua').eq('token', token).maybeSingle()
  if (!ins) return NextResponse.json({ ok: false, erro: 'token' }, { status: 401 })
  const lingua: LinguaAdvento = linguaValida(ins.lingua)

  const { data: jaAberto } = await db.from('advento_ruben_dias').select('dia').eq('inscrito_id', ins.id).eq('dia', dia).maybeSingle()
  if (jaAberto) return NextResponse.json({ ok: false, erro: 'ja_aberto' }, { status: 409 })

  const { data: rec } = await db
    .from('advento_ruben_recompensas')
    .select(`cripto, oferta_${lingua}, link, ativo`)
    .eq('dia', dia)
    .maybeSingle()
  const r = rec as Record<string, unknown> | null
  if (!r || r.ativo === false || !r.cripto) return NextResponse.json({ ok: false, erro: 'dia_por_preparar' }, { status: 409 })
  const cripto = String(r.cripto)

  // Um comprovativo já usado noutro dia (ou noutra pessoa) não vale.
  const { data: repetido } = await db.from('advento_ruben_dias').select('dia').eq('comprovativo_hash', img.hash).maybeSingle()
  if (repetido) return NextResponse.json({ ok: false, erro: 'comprovativo_repetido', motivo: 'Este comprovativo já foi usado.' }, { status: 409 })

  let validacao: { valido: boolean; motivo: string }
  let fornecedor: string | null = null
  try {
    const resposta = await chamarIA({
      sistema: 'És um verificador de comprovativos de compra de criptomoedas. Respondes só com JSON.',
      mensagens: [{ role: 'user', content: promptValidacao(cripto) }],
      imagens: [img.imagem],
      json: true,
      temperatura: 0,
      maxTokens: 300,
      tarefa: 'advento-ruben',
      prioridade: 'interativo',
    })
    fornecedor = resposta.fornecedor
    validacao = interpretarValidacao(resposta.texto)
  } catch (e) {
    if (e instanceof ErroIA) return NextResponse.json({ ok: false, erro: 'validacao_indisponivel', motivo: 'A validação está ocupada. Tenta daqui a pouco.' }, { status: 503 })
    throw e
  }

  if (!validacao.valido) {
    return NextResponse.json({ ok: true, valido: false, motivo: validacao.motivo })
  }

  const { error } = await db.from('advento_ruben_dias').insert({
    inscrito_id: ins.id,
    dia,
    comprovativo_hash: img.hash,
    validado: true,
    ia_fornecedor: fornecedor,
    ia_motivo: validacao.motivo,
  })
  if (error) return NextResponse.json({ ok: false, erro: 'gravacao' }, { status: 409 })

  const { count } = await db.from('advento_ruben_dias').select('dia', { count: 'exact', head: true }).eq('inscrito_id', ins.id)
  const total = count || 0
  return NextResponse.json({
    ok: true,
    valido: true,
    motivo: validacao.motivo,
    dia,
    oferta: (r[`oferta_${lingua}`] as string | null) || null,
    link: (r.link as string | null) || null,
    diasAbertos: total,
    faltamParaPremium: faltamParaPremium(total),
  })
}
