/**
 * O GOOGLE CALENDAR — opcional, e desenhado para a agenda funcionar sem ele.
 *
 * ═══ PORQUE É OPCIONAL ═════════════════════════════════════════════════════════════════════
 *
 * Porque a agenda tem de marcar chamadas hoje, e ligar uma conta Google exige três coisas fora do
 * código: activar a Calendar API no projecto do Google Cloud, registar o endereço de retorno, e
 * alguém carregar num botão de consentimento. Enquanto isso não acontecer, o site marca na mesma —
 * com as janelas e as marcações que já conhece. Quando acontecer, passa a ver o «ocupado» real e a
 * escrever os eventos na agenda de sempre.
 *
 * ═══ O TOKEN QUE FICA, E O QUE NÃO FICA ════════════════════════════════════════════════════
 *
 * Guarda-se o `refresh_token` (o que não expira) em `agenda_anfitrioes`, e NUNCA o `access_token`:
 * esse vale uma hora e pede-se de cada vez que é preciso. Guardar um token de acesso numa linha é
 * guardar uma coisa que já está morta na maior parte das vezes que se lê.
 *
 * A tabela tem RLS fechada e ninguém a lê pelo cliente — só o servidor, com a chave de serviço. Um
 * `refresh_token` do Google dá acesso à agenda de uma pessoa até ela o revogar; se alguma vez
 * alguém quiser expor esta tabela numa rota, a resposta é não.
 *
 * ═══ ÂMBITO ════════════════════════════════════════════════════════════════════════════════
 *
 * Pede-se `calendar.events` e `calendar.readonly` — escrever os nossos eventos e ler o ocupado. Não
 * se pede mais nada: nem contactos, nem email, nem Drive. Um consentimento que pede o que não usa é
 * um consentimento que as pessoas recusam, e com razão.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import type { Anfitriao } from './servidor'
import type { Intervalo } from './horas'

const AMBITOS = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  // Só leitura: o painel do Ricardo importa os contactos dele (People API). Pedido só ao ligar o Google.
  'https://www.googleapis.com/auth/contacts.readonly',
  // Meet: abrir a sala («quem tem o link entra sem bater à porta»). Âmbito não sensível; dá para as
  // salas que o Calendar cria, não só as que a app cria (ver abrirSalaMeet).
  'https://www.googleapis.com/auth/meetings.space.settings',
].join(' ')

/**
 * O valor do ambiente, limpo.
 *
 * NÃO é paranóia: o `GOOGLE_CLIENT_ID` desta casa tinha, a 30/09, um `\n` LITERAL colado ao fim.
 * Basta isso para o Google responder «Acesso bloqueado» com um erro que não diz qual é o problema —
 * e ninguém olha para um client_id à procura de dois caracteres invisíveis. A mesma defesa já
 * existia em `lib/stripe-prices.ts` pela mesma razão; repete-se aqui porque o valor é outro.
 *
 * Tira aspas (quem cola de um painel traz-nas), espaços, quebras de linha reais e a sequência
 * `\n` escrita como texto.
 */
function limpo(v: string | undefined): string {
  return String(v ?? '').trim().replace(/^["']|["']$/g, '').replace(/(\\n|\\r|\s)+$/g, '').trim()
}

export const clienteId = (): string => limpo(process.env.GOOGLE_CLIENT_ID)
export const clienteSegredo = (): string => limpo(process.env.GOOGLE_CLIENT_SECRET)

export function googleConfigurado(): boolean {
  return Boolean(clienteId() && clienteSegredo())
}

export function enderecoDeRetorno(): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.morethanmoney.pt'
  return `${base.replace(/\/$/, '')}/api/admin/agenda/google/retorno`
}

/**
 * O endereço para onde se manda o anfitrião consentir.
 *
 * `access_type=offline` + `prompt=consent` são obrigatórios: sem os dois, o Google devolve um
 * `refresh_token` só na PRIMEIRA autorização de sempre daquela conta. Quem ligasse, desligasse e
 * voltasse a ligar ficava sem token e sem perceber porquê.
 */
export function enderecoDeConsentimento(anfitriaoId: string, estado: string): string {
  const p = new URLSearchParams({
    client_id: clienteId(),
    redirect_uri: enderecoDeRetorno(),
    response_type: 'code',
    scope: AMBITOS,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: `${anfitriaoId}:${estado}`,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`
}

async function trocarPorTokens(corpo: Record<string, string>): Promise<Record<string, unknown>> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clienteId(),
      client_secret: clienteSegredo(),
      ...corpo,
    }).toString(),
  })
  const j = (await r.json()) as Record<string, unknown>
  if (!r.ok) throw new Error(`Google recusou (${r.status}): ${JSON.stringify(j).slice(0, 300)}`)
  return j
}

/** O que o retorno do consentimento faz: código → refresh_token, guardado no anfitrião. */
export async function guardarConsentimento(anfitriaoId: string, codigo: string): Promise<{ email: string | null }> {
  const j = await trocarPorTokens({ code: codigo, grant_type: 'authorization_code', redirect_uri: enderecoDeRetorno() })
  const refresh = String(j.refresh_token ?? '')
  if (!refresh) {
    throw new Error('O Google não devolveu refresh_token. Revoga o acesso em myaccount.google.com/permissions e liga outra vez.')
  }

  // De quem é esta agenda, para o painel poder dizê-lo em vez de mostrar um «ligado» anónimo.
  let email: string | null = null
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { authorization: `Bearer ${String(j.access_token)}` },
    })
    if (r.ok) email = String(((await r.json()) as { email?: string }).email ?? '') || null
  } catch { /* o email é conforto, não é requisito */ }

  await getSupabaseAdmin().from('agenda_anfitrioes').update({
    google_refresh_token: refresh,
    google_email: email,
    google_ligado_em: new Date().toISOString(),
    google_a_religar: false,
    updated_at: new Date().toISOString(),
  }).eq('id', anfitriaoId)

  // As marcações que ficaram sem evento enquanto a ligação estava partida entram agora na agenda.
  await recuperarNoGoogle(anfitriaoId).catch((e) => console.error('[agenda] recuperação falhou:', e))
  // E as salas do Meet que já existiam passam a abrir sem sala de espera.
  await abrirSalasFuturas(anfitriaoId).catch((e) => console.error('[agenda] abrir salas falhou:', e))

  return { email }
}

/** Um token de acesso fresco. Vale uma hora e não se guarda. */
async function tokenDeAcesso(a: Anfitriao): Promise<string> {
  if (!a.google_refresh_token) throw new Error('anfitrião sem Google ligado')
  try {
    const j = await trocarPorTokens({ refresh_token: a.google_refresh_token, grant_type: 'refresh_token' })
    return String(j.access_token)
  } catch (e) {
    // invalid_grant = o Google já não aceita este refresh_token (expirou ou foi revogado). Acende-se
    // o aviso «a religar» no painel, em vez de as marcações falharem em silêncio num log.
    if (String(e).includes('invalid_grant')) {
      await getSupabaseAdmin().from('agenda_anfitrioes')
        .update({ google_a_religar: true, updated_at: new Date().toISOString() }).eq('id', a.id)
    }
    throw e
  }
}

/**
 * Depois de voltar a ligar o Google: as marcações que ficaram sem evento na agenda (criadas com a
 * ligação partida) passam a ter evento. Só as futuras e ainda marcadas. Uma a uma, e uma falha não
 * para as seguintes.
 */
export async function recuperarNoGoogle(anfitriaoId: string): Promise<number> {
  const db = getSupabaseAdmin()
  const { data: a } = await db.from('agenda_anfitrioes').select('*').eq('id', anfitriaoId).maybeSingle()
  if (!a || !a.google_refresh_token) return 0
  const { data: pendentes } = await db.from('agenda_marcacoes')
    .select('id, inicio, fim, nome, email, telefone, local, agenda_tipos(nome, local)')
    .eq('anfitriao_id', anfitriaoId).eq('estado', 'marcada').is('google_event_id', null)
    .gte('inicio', new Date().toISOString()).limit(200)
  let feitas = 0
  for (const m of (pendentes ?? []) as any[]) {
    try {
      const tipo = Array.isArray(m.agenda_tipos) ? m.agenda_tipos[0] : m.agenda_tipos
      const r = await criarEventoNoGoogle({
        anfitriao: a as Anfitriao,
        tipo: { nome: String(tipo?.nome ?? 'Chamada'), local: String(m.local ?? tipo?.local ?? 'meet') },
        inicio: new Date(m.inicio), fim: new Date(m.fim),
        nome: String(m.nome), email: String(m.email), telefone: m.telefone ?? null,
      })
      if (r?.eventId) {
        await db.from('agenda_marcacoes')
          .update({ google_event_id: r.eventId, ...(r.meetUrl ? { join_url: r.meetUrl } : {}) }).eq('id', m.id)
        feitas++
      }
    } catch (e) {
      console.error('[agenda] recuperar no Google falhou para', m.id, e)
    }
  }
  return feitas
}

/**
 * Um pedido à API do Calendar na agenda principal do anfitrião (`path` começa em «/events…»).
 * Sem `sendUpdates`: quem chama decide se o Google avisa alguém.
 */
export async function pedidoNaAgenda(a: Anfitriao, path: string, init: RequestInit = {}): Promise<Response> {
  const token = await tokenDeAcesso(a)
  const cal = encodeURIComponent(a.google_calendar_id || 'primary')
  return fetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
}

/**
 * O «ocupado» real da agenda, sem ver o que lá está escrito. É tudo o que precisamos de saber.
 *
 * Conta a agenda principal do anfitrião E as agendas extra em `google_calendarios_ocupado` — no
 * caso do Ricardo, a pessoal (ricardo.subtilgarcia@gmail.com) partilhada com a profissional em
 * «ver só disponibilidade». Assim uma consulta no médico tira a hora ao /agendar sem o site saber o
 * que é. Uma agenda extra que o Google recuse (partilha retirada) não derruba a principal: fica de
 * fora e avisa no log.
 */
export async function ocupadoNoGoogle(a: Anfitriao, de: Date, ate: Date): Promise<Intervalo[]> {
  const token = await tokenDeAcesso(a)
  const principal = a.google_calendar_id || 'primary'
  const extra = (a.google_calendarios_ocupado ?? []).map((c) => String(c).trim()).filter(Boolean)
  const ids = [principal, ...extra.filter((c) => c !== principal)]
  const r = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      timeMin: de.toISOString(),
      timeMax: ate.toISOString(),
      items: ids.map((id) => ({ id })),
    }),
  })
  if (!r.ok) throw new Error(`freeBusy falhou (${r.status})`)
  const j = (await r.json()) as {
    calendars?: Record<string, { busy?: Array<{ start: string; end: string }>; errors?: unknown[] }>
  }
  const cals = j.calendars ?? {}
  const ocupado: Array<{ start: string; end: string }> = []
  for (const id of ids) {
    const c = cals[id] ?? (id === principal ? Object.values(cals)[0] : undefined)
    if (!c) continue
    if (c.errors?.length) {
      if (id === principal) throw new Error('freeBusy recusou a agenda principal')
      console.warn(`[agenda] agenda extra sem acesso ao ocupado: ${id}`)
      continue
    }
    ocupado.push(...(c.busy ?? []))
  }
  return ocupado.map((b) => ({ inicio: new Date(b.start), fim: new Date(b.end) }))
}

/**
 * O evento na agenda do anfitrião, com o convidado convidado a sério (recebe o convite do Google).
 *
 * `conferenceDataVersion=1` pede um Google Meet. Se a conta não puder criar um (acontece em contas
 * gratuitas com certas políticas), o evento é criado na mesma sem link — o que é o comportamento
 * certo: a chamada existe, e o sítio onde acontece está dito na confirmação.
 */
export async function criarEventoNoGoogle(p: {
  anfitriao: Anfitriao
  tipo: { nome: string; local: string }
  inicio: Date
  fim: Date
  nome: string
  email: string
  telefone: string | null
}): Promise<{ eventId: string; meetUrl: string | null } | null> {
  const token = await tokenDeAcesso(p.anfitriao)
  const cal = encodeURIComponent(p.anfitriao.google_calendar_id || 'primary')

  const descricao = [
    `Marcada em morethanmoney.pt/agendar`,
    `Convidado: ${p.nome} · ${p.email}${p.telefone ? ` · ${p.telefone}` : ''}`,
    p.tipo.local === 'whatsapp' ? 'Chamada de WhatsApp — ligamos nós para o número acima.' : '',
  ].filter(Boolean).join('\n')

  const corpo: Record<string, unknown> = {
    summary: `${p.tipo.nome} · ${p.nome}`,
    description: descricao,
    start: { dateTime: p.inicio.toISOString() },
    end: { dateTime: p.fim.toISOString() },
    attendees: [{ email: p.email, displayName: p.nome }],
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 30 }] },
  }
  if (p.tipo.local === 'meet') {
    corpo.conferenceData = { createRequest: { requestId: `mtm-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } }
  }

  const r = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${cal}/events?sendUpdates=all&conferenceDataVersion=1`,
    { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(corpo) },
  )
  if (!r.ok) throw new Error(`criar evento falhou (${r.status}): ${(await r.text()).slice(0, 200)}`)
  const j = (await r.json()) as { id?: string; hangoutLink?: string; conferenceData?: { conferenceId?: string } }
  if (j.conferenceData?.conferenceId) await abrirSalaMeet(token, j.conferenceData.conferenceId)
  return { eventId: String(j.id ?? ''), meetUrl: j.hangoutLink ?? null }
}

/**
 * ABRIR A SALA DO MEET — quem tem o link entra sem bater à porta.
 *
 * O problema (07/12, Ricardo): uma sala criada pelo Calendar numa conta Gmail nasce RESTRICTED: só
 * os convidados que entram COM o email do convite passam direto; os outros «pedem para participar»
 * e só o organizador os pode aceitar. Como o organizador é a conta ligada à agenda e quem entra na
 * chamada muitas vezes está noutra conta (ou o convidado abre o link sem sessão), ficava toda a
 * gente na sala de espera sem ninguém para abrir.
 *
 * A Meet REST API deixa pôr `config.accessType = OPEN` («Anyone with the join information can join
 * without knocking»). `spaces.get` aceita o código da reunião (`spaces/abc-mnop-xyz`) e devolve o
 * nome canónico; o `patch` tem de usar esse nome. Âmbito: `meetings.space.settings`.
 *
 * Nunca rebenta a marcação: sem o âmbito (ligação antiga) ou sem a Meet API activa no projecto do
 * Google Cloud, fica um aviso no log e a chamada existe na mesma.
 */
export async function abrirSalaMeet(token: string, codigo: string): Promise<boolean> {
  try {
    const g = await fetch(`https://meet.googleapis.com/v2/spaces/${encodeURIComponent(codigo)}`, {
      headers: { authorization: `Bearer ${token}` },
    })
    if (!g.ok) throw new Error(`spaces.get ${g.status}: ${(await g.text()).slice(0, 200)}`)
    const sala = (await g.json()) as { name?: string; config?: { accessType?: string } }
    if (!sala.name) throw new Error('spaces.get sem nome')
    if (sala.config?.accessType === 'OPEN') return true
    const r = await fetch(`https://meet.googleapis.com/v2/${sala.name}?updateMask=config.accessType`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ config: { accessType: 'OPEN' } }),
    })
    if (!r.ok) throw new Error(`spaces.patch ${r.status}: ${(await r.text()).slice(0, 200)}`)
    return true
  } catch (e) {
    console.warn('[agenda] não deu para abrir a sala do Meet (religar o Google com o âmbito do Meet?):', e)
    return false
  }
}

/**
 * Abre as salas das marcações futuras que já têm evento (criadas antes desta correcção, ou com a
 * ligação sem o âmbito do Meet). Corre depois de religar o Google. Devolve quantas ficaram abertas.
 */
export async function abrirSalasFuturas(anfitriaoId: string): Promise<number> {
  const db = getSupabaseAdmin()
  const { data: a } = await db.from('agenda_anfitrioes').select('*').eq('id', anfitriaoId).maybeSingle()
  if (!a || !a.google_refresh_token) return 0
  const { data: ms } = await db.from('agenda_marcacoes').select('google_event_id')
    .eq('anfitriao_id', anfitriaoId).eq('estado', 'marcada').not('google_event_id', 'is', null)
    .gte('fim', new Date().toISOString()).limit(200)
  if (!ms?.length) return 0
  const token = await tokenDeAcesso(a as Anfitriao)
  const cal = encodeURIComponent((a as Anfitriao).google_calendar_id || 'primary')
  let abertas = 0
  for (const m of ms) {
    try {
      const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(String(m.google_event_id))}`, {
        headers: { authorization: `Bearer ${token}` },
      })
      if (!r.ok) continue
      const ev = (await r.json()) as { conferenceData?: { conferenceId?: string; conferenceSolution?: { key?: { type?: string } } } }
      const codigo = ev.conferenceData?.conferenceId
      if (codigo && ev.conferenceData?.conferenceSolution?.key?.type === 'hangoutsMeet' && await abrirSalaMeet(token, codigo)) abertas++
    } catch (e) {
      console.error('[agenda] abrir sala falhou para o evento', m.google_event_id, e)
    }
  }
  return abertas
}

export async function apagarEventoNoGoogle(a: Anfitriao, eventId: string): Promise<void> {
  const token = await tokenDeAcesso(a)
  const cal = encodeURIComponent(a.google_calendar_id || 'primary')
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${cal}/events/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'DELETE', headers: { authorization: `Bearer ${token}` },
  })
  // 410 = já lá não estava. Não é erro: é o estado que se queria.
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`apagar evento falhou (${r.status})`)
}

/**
 * Contactos do Google do anfitrião (People API, só leitura). Pagina até ao limite e devolve nome,
 * email e telefone de cada pessoa. Sem o âmbito de contactos (ligação antiga) devolve o erro
 * `sem_ambito_contactos` para o painel pedir para voltar a ligar o Google.
 */
export async function contactosDoGoogle(a: Anfitriao, limite = 2000): Promise<{ nome: string; email: string | null; telefone: string | null }[]> {
  const token = await tokenDeAcesso(a)
  const out: { nome: string; email: string | null; telefone: string | null }[] = []
  let pagina = ''
  do {
    const qs = new URLSearchParams({ personFields: 'names,emailAddresses,phoneNumbers', pageSize: '500' })
    if (pagina) qs.set('pageToken', pagina)
    const r = await fetch(`https://people.googleapis.com/v1/people/me/connections?${qs}`, { headers: { authorization: `Bearer ${token}` } })
    if (r.status === 403 || r.status === 401) throw Object.assign(new Error('sem_ambito_contactos'), { code: 'sem_ambito_contactos' })
    if (!r.ok) throw new Error(`People API ${r.status}`)
    const j: any = await r.json()
    for (const p of j.connections ?? []) {
      const nome = String(p.names?.[0]?.displayName ?? '').trim()
      const email = String(p.emailAddresses?.[0]?.value ?? '').trim().toLowerCase() || null
      const telefone = String(p.phoneNumbers?.[0]?.value ?? '').replace(/[^\d+]/g, '') || null
      if (nome || email || telefone) out.push({ nome: (nome || email || telefone || '').slice(0, 120), email: email && /@/.test(email) ? email.slice(0, 200) : null, telefone: telefone ? telefone.slice(0, 30) : null })
      if (out.length >= limite) return out
    }
    pagina = j.nextPageToken ?? ''
  } while (pagina)
  return out
}
