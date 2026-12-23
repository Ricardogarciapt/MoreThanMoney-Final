/**
 * IMPORTAR LEADS EM MASSA PARA O PIPELINE — POST /api/backoffice/negocios/importar
 *
 * Formato `morethanmoney-backoffice-import-v1` (ver lib/vendas/importar-leads.ts). Corpo:
 *   { "json": <o ficheiro inteiro, ou a lista de leads>, "papel": "bolsa" | "prospector" | … }
 * ou directamente o ficheiro/lista como corpo.
 *
 * SÓ O DONO (admin). Mil negócios de uma vez é uma decisão de operação, não de quem vende.
 *
 * NUNCA APAGA NEM ALTERA o que já existe: um duplicado (mesma chave, mesmo @, ou mesmo
 * instagram_user_id já importado) conta-se como ignorado e fica como estava.
 *
 * POR DEFEITO OS NEGÓCIOS FICAM NA BOLSA (sem dono), como os que a ingestão diária do Instagram
 * cria: a equipa pega-lhes pelo «Próximo lead». Com `papel` (ex.: prospector) entram atribuídos a
 * quem importa.
 */
import { NextRequest, NextResponse } from 'next/server'
import { exigirCapacidade } from '@/lib/backoffice-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { COLUNA_DO_PAPEL } from '@/lib/backoffice-escrita'
import type { Papel } from '@/lib/backoffice-papeis'
import { prepararImportacao, FORMATO_IMPORTACAO, type LinhaImportada } from '@/lib/vendas/importar-leads'

export const maxDuration = 60

const LOTE = 200

function lotes<T>(xs: T[], n = LOTE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}

export async function POST(request: NextRequest) {
  const ctx = await exigirCapacidade(request, 'bo.pipeline_proprio')
  if (ctx instanceof NextResponse) return ctx
  if (!ctx.admin) {
    return NextResponse.json({ error: 'Só o administrador pode importar leads em massa.' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido — confirma o ficheiro.' }, { status: 400 })
  }

  // Envelope { json, papel } (o ecrã) ou o ficheiro directo (muse/AIDA).
  let conteudo: unknown = body
  let papelPedido: unknown = 'bolsa'
  if (body && typeof body === 'object' && !Array.isArray(body) && 'json' in (body as Record<string, unknown>)) {
    const b = body as Record<string, unknown>
    conteudo = typeof b.json === 'string' ? safeParse(b.json) : b.json
    if (conteudo === undefined) return NextResponse.json({ error: 'O JSON colado não é válido.' }, { status: 400 })
    papelPedido = b.papel ?? 'bolsa'
  }
  if (typeof papelPedido !== 'string' || (papelPedido !== 'bolsa' && !(papelPedido in COLUNA_DO_PAPEL))) {
    return NextResponse.json({ error: 'Papel desconhecido. Usa «bolsa» ou um dos cinco papéis.' }, { status: 400 })
  }
  const papel = papelPedido as Papel | 'bolsa'

  const prep = prepararImportacao(conteudo)
  if (prep.erroGeral) return NextResponse.json({ error: prep.erroGeral }, { status: 400 })

  const supabase = getSupabaseAdmin()

  // ── Quem já está no pipeline ──────────────────────────────────────────────
  const chavesExistentes = new Set<string>()
  const handlesExistentes = new Set<string>()
  const idsExistentes = new Set<string>()
  try {
    for (const grupo of lotes(prep.validas)) {
      const chaves = grupo.map((v) => v.chave_origem)
      const handles = grupo.map((v) => v.username).filter((u): u is string => !!u)
      const igIds = grupo.map((v) => v.igId).filter((u): u is string => !!u)

      const porChave = await supabase.from('vendas_negocios').select('chave_origem').in('chave_origem', chaves)
      if (porChave.error) throw porChave.error
      for (const r of porChave.data ?? []) chavesExistentes.add(String(r.chave_origem))

      if (handles.length) {
        const variantes = handles.flatMap((h) => [h, `@${h}`])
        const porHandle = await supabase.from('vendas_negocios').select('instagram_handle').in('instagram_handle', variantes)
        if (porHandle.error) throw porHandle.error
        for (const r of porHandle.data ?? []) {
          const h = String(r.instagram_handle ?? '').replace(/^@+/, '').toLowerCase()
          if (h) handlesExistentes.add(h)
        }
      }
      if (igIds.length) {
        const porId = await supabase
          .from('vendas_negocios')
          .select('etiquetas')
          .overlaps('etiquetas', igIds.map((i) => `ig-id:${i}`))
        if (porId.error) throw porId.error
        for (const r of porId.data ?? []) {
          for (const e of (r.etiquetas as string[] | null) ?? []) if (e.startsWith('ig-id:')) idsExistentes.add(e.slice(6))
        }
      }
    }
  } catch (e) {
    return NextResponse.json({ error: `Não consegui ler o pipeline: ${(e as Error).message}` }, { status: 500 })
  }

  const jaExiste = (v: LinhaImportada) =>
    (v.igId && idsExistentes.has(v.igId)) ||
    chavesExistentes.has(v.chave_origem) ||
    (v.username && handlesExistentes.has(v.username))

  const novos = prep.validas.filter((v) => !jaExiste(v))
  let ignorados = prep.duplicadosNoFicheiro + (prep.validas.length - novos.length)
  const erros = [...prep.erros]

  // ── Escrever ──────────────────────────────────────────────────────────────
  let criados = 0
  let semHistorico = 0
  for (const grupo of lotes(novos)) {
    const linhas = grupo.map((v) => ({
      ...v.registo,
      criado_por: ctx.userId,
      ...(papel === 'bolsa' ? {} : { [COLUNA_DO_PAPEL[papel]]: ctx.userId }),
    }))
    // ON CONFLICT DO NOTHING: se outra escrita criar a mesma chave entretanto, fica a dela.
    const { data, error } = await supabase
      .from('vendas_negocios')
      .upsert(linhas, { onConflict: 'chave_origem', ignoreDuplicates: true })
      .select('id, chave_origem')
    if (error) {
      for (const v of grupo) erros.push({ linha: v.linha, motivo: `Base de dados: ${error.message}` })
      continue
    }
    const inseridos = data ?? []
    criados += inseridos.length
    ignorados += grupo.length - inseridos.length

    if (inseridos.length) {
      const { error: erroEventos } = await supabase.from('vendas_negocio_eventos').insert(
        inseridos.map((n) => ({
          negocio_id: n.id,
          de: null,
          para: 'lead',
          por: ctx.userId,
          nota: `Importado em massa (${FORMATO_IMPORTACAO})${papel === 'bolsa' ? ', na bolsa' : ` como ${papel}`}.`,
        })),
      )
      if (erroEventos) semHistorico += inseridos.length
    }
  }

  erros.sort((a, b) => a.linha - b.linha)
  return NextResponse.json({
    ok: true,
    formato: FORMATO_IMPORTACAO,
    total: prep.validas.length + prep.duplicadosNoFicheiro + prep.erros.length,
    criados,
    ignorados_duplicados: ignorados,
    erros,
    aviso_historico: semHistorico
      ? `${semHistorico} negócios criados sem o primeiro evento do histórico.`
      : undefined,
  })
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s)
  } catch {
    return undefined
  }
}
