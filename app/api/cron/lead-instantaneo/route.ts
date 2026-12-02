/**
 * LEAD INSTANTÂNEO (cron de 5 em 5 min) — o lead quente entra no pipeline e o dono é avisado em
 * minutos, não na manhã seguinte.
 *
 *   1. ingere só as fontes quentes (Telegram e Instagram) — `ingerirQuentes`;
 *   2. avisa por Telegram cada negócio quente criado nos últimos 30 min ainda não avisado
 *      (memória em `bot_avisos_enviados`, chave `lead-instantaneo:<id>`).
 *
 * Não escreve a ninguém de fora: avisa um humano, com o toque para responder já.
 * Leads importados (WhatsApp) ficam de fora de propósito: não são novos.
 */
import { NextRequest, NextResponse } from 'next/server'
import { isCronAuthorized } from '@/lib/cron-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { sendTelegramChannelMessage } from '@/lib/mtmcopy/telegram-bot'
import { chatDeAdminDoAmbiente } from '@/lib/telegram-admin-menu'
import { ingerirQuentes } from '@/lib/backoffice-dia-ingestao'
import { mensagemDoAviso, type LeadNovo } from '@/lib/vendas/lead-instantaneo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://www.morethanmoney.pt'
const FONTES_QUENTES = ['telegram', 'instagram', 'formulario', 'agenda', 'corretora', 'skool', 'meta_lead_ads']
const JANELA_MIN = 30
/**
 * A primeira mensagem não olha só para a janela de 30 min: um lead que entra às 23h tem de ser
 * tratado às 9h, quando a casa envia. Com 24 h, o `primeira-auto:<id>` impede repetições.
 */
const JANELA_PRIMEIRA_H = 24
const ORIGENS_PRIMEIRA = ['formulario', 'agenda', 'corretora', 'skool', 'meta_lead_ads']

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const db = getSupabaseAdmin()

  const ingestao = await ingerirQuentes(db)
  // 23/11: o seguimento de quem saiu do WhatsApp para o site corre aqui, de 5 em 5 minutos.
  const { correrSeguimentoSite } = await import('@/lib/whatsapp/seguimento-site-motor')
  const seguimentoSite = await correrSeguimentoSite().catch((e) => ({ erro: e instanceof Error ? e.message : String(e) }))

  const desde = new Date(Date.now() - JANELA_MIN * 60000).toISOString()
  const { data, error } = await db
    .from('vendas_negocios')
    .select('id, nome, origem, interesse, broker_uid, telegram_username, instagram_handle, telefone, idioma, criado_em')
    .in('origem', FONTES_QUENTES)
    .eq('estado', 'lead')
    .gte('criado_em', desde)
    .order('criado_em', { ascending: true })
    .limit(20)
  if (error) return NextResponse.json({ ok: false, ingestao, seguimentoSite, error: error.message }, { status: 500 })

  const leads = (data ?? []) as LeadNovo[]

  // 30/11: quem entra fica já com o setter de turno e recebe a 1.ª mensagem (com telefone).
  // 1/12: a janela é de 24 h para a 1.ª mensagem, para os leads da noite saírem às 9h.
  const { responderAosNovos } = await import('@/lib/vendas/automatico-leads')
  const desdePrimeira = new Date(Date.now() - JANELA_PRIMEIRA_H * 3600000).toISOString()
  const { data: primeira } = await db
    .from('vendas_negocios')
    .select('id')
    .in('origem', ORIGENS_PRIMEIRA)
    .eq('estado', 'lead')
    .gte('criado_em', desdePrimeira)
    .order('criado_em', { ascending: true })
    .limit(50)
  const automatico = await responderAosNovos(db, (primeira ?? []).map((r) => String(r.id))).catch((e) => ({ erro: e instanceof Error ? e.message : String(e) }))

  if (!leads.length) return NextResponse.json({ ok: true, ingestao, seguimentoSite, avisados: 0, automatico })

  const chaves = leads.map((l) => `lead-instantaneo:${l.id}`)
  const { data: ja } = await db.from('bot_avisos_enviados').select('chave').in('chave', chaves)
  const avisadas = new Set((ja ?? []).map((r) => String(r.chave)))

  const chat = chatDeAdminDoAmbiente()
  let avisados = 0
  for (const l of leads) {
    const chave = `lead-instantaneo:${l.id}`
    if (avisadas.has(chave)) continue
    // Marca ANTES de enviar: um aviso perdido é melhor do que o mesmo aviso de 5 em 5 minutos.
    const { error: e } = await db.from('bot_avisos_enviados').upsert({ chave, tipo: 'lead-instantaneo', alvo: l.nome }, { onConflict: 'chave', ignoreDuplicates: true })
    if (e) continue
    const r = await sendTelegramChannelMessage(chat, mensagemDoAviso(l, SITE), { parseMode: 'HTML' })
    if (r.ok) avisados++
  }
  return NextResponse.json({ ok: true, ingestao, avisados, automatico })
}
