/**
 * CONTACTAR UMA PESSOA PELAS CONTAS DA CASA (30/11/2026).
 *
 * Quem escreve é sempre a MoreThanMoney: WhatsApp pelo número da casa (Cloud API), email pela caixa
 * da casa, Telegram pelo bot MTM, Instagram pela conta @morethanmoney.pt (resposta privada a quem
 * comentou nos últimos 7 dias). Sem comentário nessa janela, a Meta recusa: o modal oferece copiar.
 *
 * Quem pode: quem tem o pipeline (`bo.pipeline_proprio`) e, ou participa no negócio, ou é um lead da
 * bolsa comum (ver `lib/backoffice-negocios.ts`). Ninguém contacta um negócio alheio com dono.
 *
 * Cada envio que sai regista-se no histórico do negócio, com quem o fez. Um envio sem rasto é uma
 * discussão futura sobre quem disse o quê.
 */
import { NextRequest, NextResponse } from 'next/server'
import { exigirCapacidade } from '@/lib/backoffice-sessao'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { ehUuid } from '@/lib/backoffice-negocios'
import { participaNoNegocio } from '@/lib/backoffice-escrita'
import { ehCanalDeContacto, primeiroNomeVisivel, textoParaEnvio, CONTA_DA_CASA } from '@/lib/backoffice-contacto'
import { enviarTextoOuTemplate } from '@/lib/whatsapp/texto-ou-template'
import { createMailTransporter, mailFrom, prepareBrandedEmailHtml, brandedMailAttachments } from '@/lib/mail-transport'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { respostaPrivada } from '@/lib/instagram/resposta-privada'
import { carregarTokensIG, tokenDaCasaIG } from '@/lib/instagram/dm-closer'
import { depoisDoEnvio } from '@/lib/backoffice-depois-do-envio'

export const dynamic = 'force-dynamic'

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await exigirCapacidade(request, 'bo.pipeline_proprio')
  if (ctx instanceof NextResponse) return ctx

  const { id } = await params
  if (!ehUuid(id)) return NextResponse.json({ error: 'id inválido' }, { status: 400 })

  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })
  }
  if (!ehCanalDeContacto(corpo.canal)) return NextResponse.json({ error: 'Canal desconhecido.' }, { status: 400 })
  const canal = corpo.canal
  const texto = textoParaEnvio(corpo.texto)
  // A tarefa de «Hoje» de onde se abriu o modal: fecha-se sozinha quando a mensagem sai.
  const tarefaId = typeof corpo.tarefa_id === 'string' && ehUuid(corpo.tarefa_id) ? corpo.tarefa_id : null
  if (!texto) return NextResponse.json({ error: 'A mensagem está vazia.' }, { status: 400 })

  const db = getSupabaseAdmin()
  const { data: n, error } = await db.from('vendas_negocios').select('id, nome, email, telefone, telegram_id, telegram_username, instagram_handle, estado, origem, criado_em, prospector_id, setter_id, closer_id, team_leader_id, afiliado_id, etiquetas').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!n) return NextResponse.json({ error: 'Negócio não encontrado.' }, { status: 404 })

  // Um lead da bolsa (estado «lead») é de quem pegar nele; um negócio já avançado é só de quem participa.
  const pode = ctx.admin || participaNoNegocio(n as never, ctx.userId) || n.estado === 'lead'
  if (!pode) return NextResponse.json({ error: 'Este negócio não é teu para contactar.' }, { status: 403 })

  let resultado: { ok: boolean; detalhe: string; via?: string }

  try {
    if (canal === 'whatsapp') {
      if (!n.telefone) return NextResponse.json({ error: 'Este negócio não tem telefone.' }, { status: 422 })
      const r = await enviarTextoOuTemplate({
        para: String(n.telefone),
        // Um contacto frio é «serviço» e não campanha. A equipa pode retomar qualquer lead da lista
        // (decisão do dono, 01/12/2026): fora da janela sai o template aprovado; o «SAIR» continua a bloquear.
        finalidade: 'servico',
        contactoDaEquipa: true,
        texto,
        template: { nome: 'mtm_prospeto', idioma: 'pt_PT', parametros: [primeiroNomeVisivel(n) || 'amigo'] },
      })
      resultado = {
        ok: r.enviado,
        detalhe: r.enviado ? `Enviado pelo WhatsApp ${CONTA_DA_CASA.whatsapp}.` : (r.porque || 'O WhatsApp não aceitou o envio.'),
        via: r.via,
      }
    } else if (canal === 'email') {
      if (!n.email) return NextResponse.json({ error: 'Este negócio não tem email.' }, { status: 422 })
      const transporte = createMailTransporter()
      await transporte.sendMail({
        from: mailFrom(),
        to: String(n.email),
        subject: 'MoreThanMoney',
        text: texto,
        html: prepareBrandedEmailHtml(`<p>${escapar(texto)}</p>`),
        attachments: brandedMailAttachments(),
      })
      resultado = { ok: true, detalhe: `Email enviado de ${CONTA_DA_CASA.email}.` }
    } else if (canal === 'telegram') {
      if (!n.telegram_id) return NextResponse.json({ error: 'Este negócio não tem Telegram ligado ao bot.' }, { status: 422 })
      const token = getMtmcopyBotToken()
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: String(n.telegram_id), text: texto }),
      })
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string }
      resultado = d.ok
        ? { ok: true, detalhe: 'Enviado pelo bot MTM.' }
        : { ok: false, detalhe: d.description ?? 'O bot não conseguiu enviar (a pessoa bloqueou o bot ou nunca o abriu).' }
    } else {
      // Instagram: a Meta só deixa uma resposta privada a quem comentou, uma vez, nos 7 dias seguintes ao comentário.
      // Sem comentário nessa janela, a casa não pode abrir conversa — o modal oferece copiar à mão.
      const handle = String(n.instagram_handle ?? '').replace(/^@/, '').trim().toLowerCase()
      if (!handle) return NextResponse.json({ error: 'Este negócio não tem Instagram.' }, { status: 422 })
      const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
      const { data: comentario } = await db
        .from('ig_leads')
        .select('comment_id, created_at')
        .ilike('commenter', handle)
        .gte('created_at', desde)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!comentario?.comment_id) {
        return NextResponse.json({ ok: false, modo: 'copiar', detalhe: 'A Meta não deixa a casa escrever a quem não comentou nos últimos 7 dias. Copia a mensagem e envia pelo @morethanmoney.pt.' }, { status: 200 })
      }
      await carregarTokensIG()
      const token = tokenDaCasaIG()
      if (!token) return NextResponse.json({ ok: false, detalhe: 'Sem token do Instagram da casa configurado.' }, { status: 502 })
      const r = await respostaPrivada(String(comentario.comment_id), texto, token)
      resultado = {
        ok: r.ok,
        detalhe: r.ok ? 'Enviado por Instagram pela conta @morethanmoney.pt.' : (r.json?.error?.message || 'A Meta não aceitou o envio.'),
      }
    }
  } catch (e) {
    return NextResponse.json({ ok: false, detalhe: e instanceof Error ? e.message : 'Falha no envio.' }, { status: 502 })
  }

  if (!resultado.ok) return NextResponse.json(resultado, { status: 502 })

  // DEPOIS DO ENVIO, sem toques à mão: lead → contactado, quem enviou pega no lead sem dono, e a
  // tarefa de onde se abriu o modal fica feita. Cada passo tem a sua guarda na própria escrita.
  const agora = new Date().toISOString()
  const depois = depoisDoEnvio(n as never, ctx.papeis)
  const feito: string[] = []

  if (depois.novoEstado) {
    const etiquetas = [...new Set([...((n.etiquetas as string[] | null) ?? []), `${canal}_1a_enviada`])]
    const { data: mudou } = await db
      .from('vendas_negocios')
      .update({ estado: depois.novoEstado, etiquetas, atualizado_em: agora })
      .eq('id', id)
      .eq('estado', n.estado)
      .select('id')
      .maybeSingle()
    if (mudou) feito.push('passou a «contactado»')
  }

  if (depois.colunaParaPegar) {
    const { data: pegou } = await db
      .from('vendas_negocios')
      .update({ [depois.colunaParaPegar]: ctx.userId, atualizado_em: agora })
      .eq('id', id)
      .is(depois.colunaParaPegar, null)
      .select('id')
      .maybeSingle()
    if (pegou) feito.push('ficou teu')
  }

  if (tarefaId) {
    // Só a tarefa deste negócio, aberta, e de quem enviou (o dono pode fechar qualquer uma).
    let fechar = db.from('vendas_tarefas').update({ estado: 'feita', feita_em: agora }).eq('id', tarefaId).eq('negocio_id', id).eq('estado', 'aberta')
    if (!ctx.admin) fechar = fechar.eq('responsavel_id', ctx.userId)
    const { data: fechou } = await fechar.select('id').maybeSingle()
    if (fechou) feito.push('tarefa feita')
  }

  // O rasto do envio: quem, por que canal e a que conta. A mensagem em si fica no canal (WhatsApp, email, Telegram).
  await db.from('vendas_negocio_eventos').insert({
    negocio_id: id,
    de: n.estado,
    para: depois.novoEstado ?? n.estado,
    por: ctx.userId,
    nota: `Contacto por ${canal} pela conta da casa (${CONTA_DA_CASA[canal]}).${depois.papelAoPegar && feito.includes('ficou teu') ? ` Pegou no lead como ${depois.papelAoPegar}.` : ''}`,
  })

  return NextResponse.json({ ...resultado, detalhe: feito.length ? `${resultado.detalhe} ${feito.join(', ')}.` : resultado.detalhe, automatico: feito })
}
