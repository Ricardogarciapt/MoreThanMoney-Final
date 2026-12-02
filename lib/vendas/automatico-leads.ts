/**
 * MENSAGENS AUTOMÁTICAS A LEADS — a parte que escreve (30/11/2026). As regras estão em
 * `automatico-regras.ts`; aqui aplicam-se, com as portas da casa e uma linha no histórico por envio.
 *
 *  · `responderAosNovos` corre no cron de 5 em 5 minutos (`lead-instantaneo`).
 *  · `reciclarParados` corre no executor do pipeline (de 2 em 2 horas), no máximo 15 por corrida.
 *
 * Interruptor: `site_settings.leads_automatico` = { ligado, novos, parados }. Sem linha = ligado
 * (decisão do Ricardo a 30/11); `{"ligado": false}` desliga tudo sem deploy.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { enviarTextoOuTemplate } from '@/lib/whatsapp/texto-ou-template'
import { primeiraMensagem } from '@/lib/whatsapp/primeira-mensagem'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { createMailTransporter, mailFrom, prepareBrandedEmailHtml, brandedMailAttachments } from '@/lib/mail-transport'
import { primeiroNomeVisivel } from '@/lib/backoffice-contacto'
import { linkAgendar } from '@/lib/agenda/link'
import { donoPorPapel, marcarDonoNoNegocio } from '@/lib/vendas/dono-por-papel'
import {
  DIAS_PARADO,
  RECICLAR_POR_CORRIDA,
  accaoDeReciclar,
  canalDaPrimeira,
  horaDeEnviar,
  textoDaUltima,
  type Canal,
} from './automatico-regras'

const COLS = 'id, nome, origem, interesse, estado, telefone, email, telegram_id, etiquetas, prospector_id, setter_id, closer_id, team_leader_id'

interface Negocio {
  id: string
  nome: string | null
  origem: string | null
  interesse: string | null
  estado: string
  telefone: string | null
  email: string | null
  telegram_id: string | null
  etiquetas: string[] | null
  prospector_id: string | null
  setter_id: string | null
  closer_id: string | null
  team_leader_id: string | null
}

async function interruptor(db: SupabaseClient): Promise<{ novos: boolean; parados: boolean }> {
  const { data } = await db.from('site_settings').select('value').eq('key', 'leads_automatico').maybeSingle()
  const v = (data?.value ?? {}) as { ligado?: boolean; novos?: boolean; parados?: boolean }
  if (v.ligado === false) return { novos: false, parados: false }
  return { novos: v.novos !== false, parados: v.parados !== false }
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
}

async function enviar(canal: Canal, n: Negocio, texto: string): Promise<{ ok: boolean; porque: string }> {
  try {
    if (canal === 'whatsapp') {
      const r = await enviarTextoOuTemplate({
        para: String(n.telefone),
        finalidade: 'servico',
        texto,
        template: { nome: 'mtm_prospeto', idioma: 'pt_PT', parametros: [primeiroNomeVisivel(n) || 'amigo'] },
      })
      return { ok: r.enviado, porque: r.enviado ? `WhatsApp (${r.via})` : r.porque || 'WhatsApp recusou' }
    }
    if (canal === 'email') {
      await createMailTransporter().sendMail({
        from: mailFrom(),
        to: String(n.email),
        subject: 'MoreThanMoney',
        text: texto,
        html: prepareBrandedEmailHtml(`<p>${escapar(texto)}</p>`),
        attachments: brandedMailAttachments(),
      })
      return { ok: true, porque: 'email' }
    }
    const res = await fetch(`https://api.telegram.org/bot${getMtmcopyBotToken()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: String(n.telegram_id), text: texto }),
    })
    const d = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string }
    return { ok: Boolean(d.ok), porque: d.ok ? 'Telegram' : d.description || 'Telegram recusou' }
  } catch (e) {
    return { ok: false, porque: e instanceof Error ? e.message : String(e) }
  }
}

/** Marca uma chave em `bot_avisos_enviados`. Devolve false se já lá estava (alguém já tratou). */
async function primeiraVez(db: SupabaseClient, chave: string, alvo: string): Promise<boolean> {
  const { data } = await db.from('bot_avisos_enviados').upsert({ chave, tipo: chave.split(':')[0], alvo }, { onConflict: 'chave', ignoreDuplicates: true }).select('chave')
  return Boolean(data?.length)
}

/**
 * QUEM ENTROU NOS ÚLTIMOS 30 MINUTOS: fica com o setter de turno (o de menos carga) e, se veio de um
 * formulário, recebe já a primeira mensagem pela conta da casa.
 */
export async function responderAosNovos(db: SupabaseClient, ids: string[]): Promise<{ atribuidos: number; enviados: number; falhas: string[] }> {
  const out = { atribuidos: 0, enviados: 0, falhas: [] as string[] }
  if (!ids.length) return out
  const sw = await interruptor(db)
  if (!sw.novos) return out
  const { data } = await db.from('vendas_negocios').select(COLS).in('id', ids)
  for (const n of (data ?? []) as Negocio[]) {
    if (!n.prospector_id && !n.setter_id && !n.closer_id && !n.team_leader_id) {
      const dono = await donoPorPapel(db, 'setter')
      if (dono) {
        await marcarDonoNoNegocio(db, n.id, dono)
        out.atribuidos++
      }
    }
    const canal = canalDaPrimeira(n)
    if (!canal || !horaDeEnviar()) continue
    if (!(await primeiraVez(db, `primeira-auto:${n.id}`, n.nome ?? n.id))) continue
    const r = await enviar(canal, n, primeiraMensagem(n))
    if (!r.ok) {
      out.falhas.push(`${n.id}: ${r.porque}`)
      continue
    }
    out.enviados++
    const etiquetas = [...new Set([...(n.etiquetas ?? []), `${canal}_1a_enviada`, 'primeira_auto'])]
    await db.from('vendas_negocios').update({ estado: 'contactado', etiquetas, atualizado_em: new Date().toISOString() }).eq('id', n.id).eq('estado', 'lead')
    await db.from('vendas_negocio_eventos').insert({ negocio_id: n.id, de: 'lead', para: 'contactado', por: null, nota: `1.ª mensagem automática por ${r.porque}, minutos depois de entrar.` })
  }
  return out
}

/**
 * OS PARADOS HÁ 14 DIAS: última mensagem e volta à bolsa; à segunda vez, perdido «sem resposta».
 */
export async function reciclarParados(db: SupabaseClient, agora: Date = new Date()): Promise<{ reciclados: number; perdidos: number; semCanal: number; falhas: string[] }> {
  const out = { reciclados: 0, perdidos: 0, semCanal: 0, falhas: [] as string[] }
  const sw = await interruptor(db)
  if (!sw.parados || !horaDeEnviar(agora)) return out
  const limite = new Date(agora.getTime() - DIAS_PARADO * 86_400_000).toISOString()
  const { data } = await db
    .from('vendas_negocios')
    .select(COLS)
    .in('estado', ['lead', 'contactado'])
    .neq('origem', 'whatsapp_import')
    // Quem já recusou o envio (sem origem, sem consentimento, template em falta) não volta a ser tentado
    // em cada corrida: ficou marcado e só um humano o tira daqui.
    .not('etiquetas', 'cs', '{envio_recusado}')
    .lt('atualizado_em', limite)
    .order('atualizado_em', { ascending: true })
    .limit(RECICLAR_POR_CORRIDA)
  const link = linkAgendar('apresentacao')
  const iso = agora.toISOString()

  for (const n of (data ?? []) as Negocio[]) {
    const accao = accaoDeReciclar(n)
    if (!accao) continue
    if (accao.tipo === 'perder') {
      await db.from('vendas_negocios').update({ estado: 'perdido', motivo_perda: 'Sem resposta', fechado_em: iso, atualizado_em: iso }).eq('id', n.id).eq('estado', n.estado)
      await db.from('vendas_negocio_eventos').insert({ negocio_id: n.id, de: n.estado, para: 'perdido', por: null, nota: `Sem resposta depois da última mensagem: fechado automaticamente (${DIAS_PARADO} dias).` })
      out.perdidos++
      continue
    }
    let nota = 'Sem canal para a última mensagem.'
    if (accao.canal) {
      const p = primeiroNomeVisivel(n)
      const r = await enviar(accao.canal, n, textoDaUltima(p ? `Olá ${p}` : 'Olá', link))
      if (r.ok) nota = `Última mensagem por ${r.porque}.`
      else {
        // Falhou: marca e não mexe na data, para não voltar à bolsa a cada corrida.
        out.falhas.push(`${n.id}: ${r.porque}`)
        // Contacto automático que não chegou: sem novas tentativas automáticas, e livre para o setter pegar.
        const marcas = [...new Set([...(n.etiquetas ?? []), 'envio_recusado', 'sem_seguimento_auto'])]
        await db.from('vendas_negocios').update({ etiquetas: marcas }).eq('id', n.id)
        await db.from('vendas_negocio_eventos').insert({ negocio_id: n.id, de: n.estado, para: n.estado, por: null, nota: `Contactado automaticamente (${r.porque}), mas não deu seguimento: sem novas tentativas automáticas. O setter pode pegar neste lead.` })
        continue
      }
    } else out.semCanal++
    // Volta à bolsa: sem dono, com a etiqueta que faz a próxima paragem fechar o negócio.
    const etiquetas = [...new Set([...(n.etiquetas ?? []), 'reciclado'])]
    await db
      .from('vendas_negocios')
      .update({ prospector_id: null, setter_id: null, closer_id: null, etiquetas, atualizado_em: iso })
      .eq('id', n.id)
    await db.from('vendas_negocio_eventos').insert({ negocio_id: n.id, de: n.estado, para: n.estado, por: null, nota: `${DIAS_PARADO} dias parado: ${nota} Voltou à bolsa.` })
    out.reciclados++
  }
  return out
}
