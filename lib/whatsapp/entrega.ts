/**
 * ESTADOS DE ENTREGA DO WHATSAPP — e a taxa de bloqueios que sai deles.
 *
 * O webhook da Cloud API manda um `status` por cada mensagem enviada: sent, delivered, read ou failed.
 * Até aqui era ignorado, por isso a casa não tinha forma de saber quantas mensagens não chegavam.
 * Guarda-se um registo por (mensagem, estado) em `whatsapp_estados_entrega`, e a taxa é lida daí.
 *
 * Sem dados, a taxa é `null` e a página diz «sem dados ainda». Um zero aqui seria uma mentira: diria
 * que não há bloqueios quando o que não há é medição.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export interface EstadoEntregaWA {
  id?: string
  recipient_id?: string
  status?: string
  timestamp?: string
  errors?: Array<{ code?: number; title?: string }>
}

const ESTADOS_VALIDOS = ['sent', 'delivered', 'read', 'failed'] as const

/** Guarda um estado de entrega. Idempotente: a Meta repete os eventos. */
export async function registarEstadoEntrega(db: SupabaseClient, s: EstadoEntregaWA): Promise<boolean> {
  const estado = (s.status ?? '').toLowerCase()
  if (!s.id || !ESTADOS_VALIDOS.includes(estado as (typeof ESTADOS_VALIDOS)[number])) return false
  const codigo = s.errors?.[0]?.code
  const { error } = await db.from('whatsapp_estados_entrega').upsert(
    {
      mensagem_id: s.id,
      destino: s.recipient_id ?? null,
      estado,
      codigo_erro: codigo != null ? String(codigo) : null,
      ocorrido_em: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString(),
    },
    { onConflict: 'mensagem_id,estado' },
  )
  if (error) console.error('[whatsapp] estado de entrega não gravou:', error.message)
  return !error
}

export interface TaxaDeBloqueios {
  /** Mensagens com estado final conhecido: entregues (ou lidas) ou falhadas. */
  enviadas: number
  falhadas: number
  /** Fração de 0 a 1, ou `null` quando ainda não há dados. */
  taxa: number | null
}

/** Puro: a taxa a partir das contagens. Sem contagens, não há taxa. */
export function calcularTaxa(entregues: number, falhadas: number): TaxaDeBloqueios {
  const enviadas = entregues + falhadas
  return { enviadas, falhadas, taxa: enviadas > 0 ? falhadas / enviadas : null }
}

/** A taxa dos últimos `dias` dias, a partir dos estados guardados. */
export async function taxaDeBloqueios(db: SupabaseClient, dias = 30): Promise<TaxaDeBloqueios> {
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000).toISOString()
  const { data, error } = await db
    .from('whatsapp_estados_entrega')
    .select('mensagem_id, estado')
    .in('estado', ['delivered', 'read', 'failed'])
    .gte('ocorrido_em', desde)
    .limit(20000)
  if (error || !data) return calcularTaxa(0, 0)
  const porMensagem = new Map<string, string>()
  for (const r of data as Array<{ mensagem_id: string; estado: string }>) {
    // Uma mensagem conta uma vez: se falhou, falhou; senão, chegou.
    if (r.estado === 'failed') porMensagem.set(r.mensagem_id, 'failed')
    else if (!porMensagem.has(r.mensagem_id)) porMensagem.set(r.mensagem_id, 'ok')
  }
  let entregues = 0
  let falhadas = 0
  for (const v of porMensagem.values()) (v === 'failed' ? falhadas++ : entregues++)
  return calcularTaxa(entregues, falhadas)
}
