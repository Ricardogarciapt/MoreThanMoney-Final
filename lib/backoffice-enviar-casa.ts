/**
 * ENVIAR PELAS CONTAS DA CASA — o envio em si, partilhado pelo modal «Contactar» do back-office
 * (pessoas) e pelo conector dos agentes externos (lib/agentes/agente-externo.ts).
 *
 * Quem escreve é sempre a MoreThanMoney: WhatsApp pelo número da casa (Cloud API), email pela caixa
 * da casa, Telegram pelo bot MTM, Instagram pela conta @morethanmoney.pt (resposta privada a quem
 * comentou nos últimos 7 dias). Sem comentário nessa janela a Meta recusa: devolve `modo: 'copiar'`.
 *
 * Aqui NÃO se decide se se pode escrever (isso é de quem chama: a pessoa no modal, ou
 * `decidirContacto` para os agentes) nem se escreve no histórico.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { CONTA_DA_CASA, primeiroNomeVisivel, type CanalDeContacto } from '@/lib/backoffice-contacto'
import { enviarTextoOuTemplate } from '@/lib/whatsapp/texto-ou-template'
import { createMailTransporter, mailFrom, prepareBrandedEmailHtml, brandedMailAttachments } from '@/lib/mail-transport'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { respostaPrivada } from '@/lib/instagram/resposta-privada'
import { carregarTokensIG, tokenDaCasaIG } from '@/lib/instagram/dm-closer'

export interface PessoaParaEnvio {
  nome?: string | null
  email?: string | null
  telefone?: string | null
  telegram_id?: string | number | null
  instagram_handle?: string | null
}

export interface ResultadoEnvio {
  ok: boolean
  detalhe: string
  via?: string
  /** Instagram fora da janela de 7 dias: a mensagem tem de ser copiada e enviada à mão. */
  modo?: 'copiar'
  /** Estado HTTP sugerido quando falha antes de tentar (falta o contacto do canal). */
  status?: number
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
}

/** O comentário do Instagram mais recente desta pessoa nos últimos 7 dias (é ele que abre a janela). */
export async function comentarioRecenteIG(db: SupabaseClient, handle: string): Promise<string | null> {
  const h = handle.replace(/^@/, '').trim().toLowerCase()
  if (!h) return null
  const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
  const { data } = await db
    .from('ig_leads')
    .select('comment_id, created_at')
    .ilike('commenter', h)
    .gte('created_at', desde)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data?.comment_id as string | undefined) ?? null
}

export async function enviarPelaCasa(
  db: SupabaseClient,
  n: PessoaParaEnvio,
  canal: CanalDeContacto,
  texto: string,
): Promise<ResultadoEnvio> {
  if (canal === 'whatsapp') {
    if (!n.telefone) return { ok: false, detalhe: 'Este negócio não tem telefone.', status: 422 }
    const r = await enviarTextoOuTemplate({
      para: String(n.telefone),
      finalidade: 'servico',
      contactoDaEquipa: true,
      texto,
      template: { nome: 'mtm_prospeto', idioma: 'pt_PT', parametros: [primeiroNomeVisivel(n as never) || 'amigo'] },
    })
    return {
      ok: r.enviado,
      detalhe: r.enviado ? `Enviado pelo WhatsApp ${CONTA_DA_CASA.whatsapp}.` : (r.porque || 'O WhatsApp não aceitou o envio.'),
      via: r.via,
    }
  }
  if (canal === 'email') {
    if (!n.email) return { ok: false, detalhe: 'Este negócio não tem email.', status: 422 }
    const transporte = createMailTransporter()
    await transporte.sendMail({
      from: mailFrom(),
      to: String(n.email),
      subject: 'MoreThanMoney',
      text: texto,
      html: prepareBrandedEmailHtml(`<p>${escapar(texto)}</p>`),
      attachments: brandedMailAttachments(),
    })
    return { ok: true, detalhe: `Email enviado de ${CONTA_DA_CASA.email}.` }
  }
  if (canal === 'telegram') {
    if (!n.telegram_id) return { ok: false, detalhe: 'Este negócio não tem Telegram ligado ao bot.', status: 422 }
    const token = getMtmcopyBotToken()
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: String(n.telegram_id), text: texto }),
    })
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string }
    return d.ok
      ? { ok: true, detalhe: 'Enviado pelo bot MTM.' }
      : { ok: false, detalhe: d.description ?? 'O bot não conseguiu enviar (a pessoa bloqueou o bot ou nunca o abriu).' }
  }
  const handle = String(n.instagram_handle ?? '').replace(/^@/, '').trim().toLowerCase()
  if (!handle) return { ok: false, detalhe: 'Este negócio não tem Instagram.', status: 422 }
  const comentario = await comentarioRecenteIG(db, handle)
  if (!comentario) {
    return {
      ok: false,
      modo: 'copiar',
      detalhe: 'A Meta não deixa a casa escrever a quem não comentou nos últimos 7 dias. Copia a mensagem e envia pelo @morethanmoney.pt.',
      status: 200,
    }
  }
  await carregarTokensIG()
  const token = tokenDaCasaIG()
  if (!token) return { ok: false, detalhe: 'Sem token do Instagram da casa configurado.', status: 502 }
  const r = await respostaPrivada(comentario, texto, token)
  return {
    ok: r.ok,
    detalhe: r.ok ? 'Enviado por Instagram pela conta @morethanmoney.pt.' : (r.json?.error?.message || 'A Meta não aceitou o envio.'),
  }
}
