/**
 * MENSAGENS AUTOMÁTICAS A LEADS — as regras puras (30/11/2026, decidido pelo Ricardo no thread do CRM).
 *
 *  · RESPOSTA EM MENOS DE 5 MINUTOS: quem entra por um formulário recebe já a primeira mensagem pela
 *    conta da casa e fica com o setter de turno. Telegram, Instagram e agenda já têm resposta
 *    própria (o bot, o closer das DMs, a confirmação da marcação): aí só se atribui o setter.
 *    O pedido de contacto (`pedido-contacto`) já sai na hora por `lib/pedido-contacto-registo.ts`.
 *  · RECICLAR OS PARADOS: 14 dias sem mexer, uma última mensagem e o lead volta à bolsa. Se voltar a
 *    ficar 14 dias parado depois disso, fecha como perdido «sem resposta». Nada fica eternamente a
 *    fingir que é trabalho.
 *
 * Os envios passam SEMPRE pelas portas da casa (`enviarTextoOuTemplate`, que conhece a janela da
 * Meta e o consentimento). Aqui só se decide a quem e por onde.
 */
export const DIAS_PARADO = 14
export const RECICLAR_POR_CORRIDA = 15
/** Só se escreve a pessoas a horas decentes (Lisboa). */
export const HORAS_DE_ENVIO = { de: 9, ate: 20 } as const

export interface LeadAuto {
  origem: string | null
  estado: string
  telefone: string | null
  email: string | null
  telegram_id: string | null
  etiquetas: string[] | null
}

export type Canal = 'whatsapp' | 'email' | 'telegram'

/** Primeira mensagem automática: só formulários, e só se o pedido de contacto ainda não a mandou. */
/**
 * Origens que entram com telefone e nunca tiveram conversa connosco: recebem a primeira mensagem
 * pelo WhatsApp da casa (1/12: «se entrarem leads novos, acrescentas e respondes»). O consentimento
 * continua a decidir em `decidirEnvio`: quem não o deu é recusado e fica na lista de falhas.
 * Telegram e Instagram ficam de fora: têm bot próprio e a decisão antiga mantém-se.
 */
const ORIGENS_NOVAS_WHATSAPP = new Set(['corretora', 'skool', 'meta_lead_ads', 'agenda'])

export function canalDaPrimeira(l: LeadAuto): Canal | null {
  if (l.estado !== 'lead') return null
  const et = l.etiquetas ?? []
  if (et.includes('pedido-contacto') || et.some((e) => e.endsWith('_1a_enviada'))) return null
  if (l.origem === 'formulario') {
    if (l.telefone?.trim()) return 'whatsapp'
    if (l.email?.trim()) return 'email'
    return null
  }
  if (l.origem && ORIGENS_NOVAS_WHATSAPP.has(l.origem) && l.telefone?.trim()) return 'whatsapp'
  return null
}

/** Quem pediu (formulário, anúncio, agenda) pode receber email de resposta; o resto só com consentimento. */
const ORIGENS_QUE_PEDIRAM = new Set(['formulario', 'meta_lead_ads', 'agenda'])

export type AccaoDeReciclar = { tipo: 'ultima'; canal: Canal | null } | { tipo: 'perder' } | null

export function accaoDeReciclar(l: LeadAuto): AccaoDeReciclar {
  if (l.estado !== 'lead' && l.estado !== 'contactado') return null
  if (l.origem === 'whatsapp_import') return null
  if ((l.etiquetas ?? []).includes('reciclado')) return { tipo: 'perder' }
  const canal: Canal | null = l.telegram_id
    ? 'telegram'
    : l.telefone?.trim()
      ? 'whatsapp'
      : l.email?.trim() && ORIGENS_QUE_PEDIRAM.has(String(l.origem))
        ? 'email'
        : null
  return { tipo: 'ultima', canal }
}

export function horaDeEnviar(agora: Date = new Date()): boolean {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hour12: false }).format(agora))
  return h >= HORAS_DE_ENVIO.de && h < HORAS_DE_ENVIO.ate
}

export function textoDaUltima(ola: string, linkAgenda: string): string {
  return `${ola}, não te quero encher a caixa, por isso fica a última mensagem. Se ainda te interessar, escolhe 20 minutos por Google Meet aqui: ${linkAgenda}. Se não for o momento, tudo bem, não volto a escrever.`
}
