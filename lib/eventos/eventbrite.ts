/**
 * Eventbrite — leitura de encomendas e bilhetes do MoreThanMoney Experience.
 *
 * Token privado da conta em EVENTBRITE_TOKEN (Vercel, Production). Sem token, tudo devolve vazio
 * e o back-office mostra só o que o webhook já gravou — nunca rebenta.
 */
const API = 'https://www.eventbriteapi.com/v3'

function token(): string {
  return (process.env.EVENTBRITE_TOKEN || '').trim()
}

export function eventbriteLigado(): boolean {
  return Boolean(token())
}

async function get<T>(url: string): Promise<T | null> {
  const t = token()
  if (!t) return null
  const r = await fetch(url, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' })
  if (!r.ok) {
    console.error('[eventbrite]', r.status, url.replace(API, ''))
    return null
  }
  return (await r.json()) as T
}

export type ClasseBilhete = {
  id: string
  name: string
  cost?: { major_value: string; currency: string } | null
  quantity_total: number
  quantity_sold: number
  sales_end?: string
  hidden?: boolean
}

export async function classesDeBilhete(eventId: string): Promise<ClasseBilhete[]> {
  if (!eventId) return []
  const j = await get<{ ticket_classes: ClasseBilhete[] }>(`${API}/events/${eventId}/ticket_classes/`)
  return j?.ticket_classes ?? []
}

export type EncomendaEventbrite = {
  id: string
  name: string
  email: string
  status: string
  created: string
  event_id: string
  costs?: { gross?: { major_value: string; currency: string } }
  promo_code?: string | null
  /** Código `aff` do link por onde a pessoa chegou (o email do Premium leva um por compra). */
  affiliate?: string | null
  attendees?: Array<{
    ticket_class_name: string
    profile?: { cell_phone?: string; name?: string }
    costs?: { gross?: { major_value: string } }
    promotional_code?: { code?: string } | null
  }>
}

/** Só aceita URLs da API oficial: o webhook diz onde ir buscar a encomenda, e isso é entrada externa. */
export async function encomendaPorUrl(apiUrl: string): Promise<EncomendaEventbrite | null> {
  let u: URL
  try { u = new URL(apiUrl) } catch { return null }
  if (u.protocol !== 'https:' || u.hostname !== 'www.eventbriteapi.com' || !u.pathname.startsWith('/v3/orders/')) return null
  u.searchParams.set('expand', 'attendees,promotional_code')
  return get<EncomendaEventbrite>(u.toString())
}

export function resumoEncomenda(o: EncomendaEventbrite) {
  const att = o.attendees ?? []
  const porTipo = new Map<string, { tipo: string; quantidade: number; valor: number }>()
  for (const a of att) {
    const tipo = a.ticket_class_name || 'Bilhete'
    const v = Number(a.costs?.gross?.major_value ?? 0)
    const cur = porTipo.get(tipo) ?? { tipo, quantidade: 0, valor: 0 }
    cur.quantidade += 1
    cur.valor += v
    porTipo.set(tipo, cur)
  }
  const telefone = att.map((a) => a.profile?.cell_phone).find(Boolean) || null
  const cupao = o.promo_code || att.map((a) => a.promotional_code?.code).find(Boolean) || null
  return {
    bilhetes: [...porTipo.values()],
    quantidade: att.length,
    valor_bruto: Number(o.costs?.gross?.major_value ?? 0),
    moeda: o.costs?.gross?.currency ?? 'EUR',
    telefone,
    cupao,
    afiliado: (o.affiliate || '').trim() || null,
  }
}
