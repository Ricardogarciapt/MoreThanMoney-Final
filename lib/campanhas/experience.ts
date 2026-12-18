/**
 * CAMPANHA «NATAL · MORETHANMONEY EXPERIENCE» (18/12/2026, pedido do Ricardo).
 *
 * Um link único (`/l/experience`) abre logo o checkout do Premium 65 €/mês no Stripe. O checkout
 * recolhe tudo o que a conta precisa (email, nome, telemóvel, morada de faturação e o nome de
 * utilizador, opcional). Depois do pagamento:
 *   1. o webhook cria a conta (o caminho de sempre do registo pago, `pending_registration`);
 *   2. a pessoa volta por `/api/campanhas/experience/entrar`, que lhe abre a sessão e a leva ao
 *      `/onboarding/mtm` sem password nem formulário;
 *   3. `entregarBonusExperience` manda o email com os dois livros («O Método Frio» e «Destruí Tudo.
 *      E Ainda Bem.»), o cupão do Eventbrite para o bilhete VIP e o evento para a agenda, e tenta a
 *      confirmação por WhatsApp.
 *
 * O que muda sem deploy vive em `site_settings.experience_evento` (link do Eventbrite, cupão, horas,
 * local). Sem linha valem os valores de baixo.
 */
import type Stripe from 'stripe'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { assinarEbook, linkEbook } from '@/lib/ebooks/acesso'
import { getSiteUrl } from '@/lib/mail-transport'
import { codigoAfiliadoPremium } from '@/lib/eventos/experience'

export const CAMPANHA_EXPERIENCE = 'experience-natal-2026'

export interface EventoExperience {
  nome: string
  /** ISO em UTC. Lisboa em fevereiro = UTC+0. */
  inicio: string
  fim: string
  local: string
  eventbriteUrl: string
  cupao: string
  bilhete: string
}

export const EVENTO_POR_OMISSAO: EventoExperience = {
  nome: 'MoreThanMoney Experience',
  inicio: '2027-02-27T10:00:00Z',
  fim: '2027-02-27T18:00:00Z',
  local: 'Local a anunciar (Portugal)',
  eventbriteUrl: 'https://www.morethanmoney.pt/eventos',
  cupao: 'FounderMTM',
  bilhete: 'VIP (37,50 €) com goodie bag',
}

export async function lerEventoExperience(): Promise<EventoExperience> {
  try {
    const { data } = await getSupabaseAdmin().from('site_settings').select('value').eq('key', 'experience_evento').maybeSingle()
    const v = (data?.value ?? {}) as Partial<EventoExperience>
    const limpo = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string' && x.trim())) as Partial<EventoExperience>
    return { ...EVENTO_POR_OMISSAO, ...limpo }
  } catch {
    return EVENTO_POR_OMISSAO
  }
}

/**
 * Código de rastreio de UM comprador no Eventbrite (parâmetro `aff` do link do evento). O cupão
 * FounderMTM é o mesmo para todos; é este código, que vem na encomenda do Eventbrite, que diz QUEM o
 * resgatou, mesmo que use outro email. Determinístico pela sessão do Stripe.
 */
export function codigoRastreio(sessionId: string): string {
  // O mesmo código que o webhook do Eventbrite grava em eventos_vendas.afiliado (lib/eventos/experience.ts).
  return codigoAfiliadoPremium(sessionId)
}

/** O link do Eventbrite deste comprador: cupão já aplicado + código de rastreio. */
export function linkEventbriteDoComprador(ev: EventoExperience, sessionId: string): string {
  try {
    const u = new URL(ev.eventbriteUrl)
    if (/eventbrite\./.test(u.hostname)) {
      u.searchParams.set('discount', ev.cupao)
      u.searchParams.set('aff', codigoRastreio(sessionId))
    }
    return u.toString()
  } catch {
    return ev.eventbriteUrl
  }
}

const dataIcs = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '')

export function linkGoogleAgenda(e: EventoExperience): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.nome,
    dates: `${dataIcs(e.inicio)}/${dataIcs(e.fim)}`,
    details: `O teu bilhete ${e.bilhete}: resgata-o com o cupão ${e.cupao} em ${e.eventbriteUrl}`,
    location: e.local,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}

export function ficheiroIcs(e: EventoExperience): string {
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MoreThanMoney//Experience//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:experience-2027-02-27@morethanmoney.pt`,
    `DTSTAMP:${dataIcs(new Date().toISOString())}`,
    `DTSTART:${dataIcs(e.inicio)}`,
    `DTEND:${dataIcs(e.fim)}`,
    `SUMMARY:${esc(e.nome)}`,
    `LOCATION:${esc(e.local)}`,
    `DESCRIPTION:${esc(`Bilhete ${e.bilhete}. Cupão ${e.cupao} em ${e.eventbriteUrl}`)}`,
    `URL:${e.eventbriteUrl}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Amanhã: ${e.nome}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** Nome de utilizador limpo e livre: o pedido no checkout, senão a parte antes do @ do email. */
export async function usernameLivre(pedido: string | null | undefined, email: string): Promise<string> {
  const limpar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_.]/g, '').slice(0, 24)
  const base = limpar(pedido || '') || limpar(email.split('@')[0]) || 'membro'
  const db = getSupabaseAdmin()
  for (let i = 0; i < 6; i++) {
    const tentativa = i === 0 ? base : `${base}${Math.floor(100 + Math.random() * 900)}`
    const { data } = await db.from('profiles').select('id, email').eq('username', tentativa).maybeSingle()
    if (!data || (data.email ?? '').toLowerCase() === email.toLowerCase()) return tentativa
  }
  return `${base}${Date.now().toString().slice(-5)}`
}

/** O que o checkout recolheu: nome, telemóvel, utilizador. */
export function dadosDoCheckout(session: Stripe.Checkout.Session) {
  const campo = (session.custom_fields ?? []).find((c) => c.key === 'username')
  return {
    email: (session.customer_details?.email ?? '').trim().toLowerCase(),
    nome: session.customer_details?.name?.trim() || null,
    telefone: session.customer_details?.phone?.trim() || null,
    username: campo?.text?.value?.trim() || null,
  }
}

function emailHtml(p: { nome: string | null; ev: EventoExperience; linkEvento: string; links: { frio: string; destrui: string }; agenda: string; ics: string }) {
  const ouro = '#D2A63C'
  const btn = (href: string, txt: string) =>
    `<a href="${href}" style="display:inline-block;background:${ouro};color:#0b0b0d;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;margin:4px 6px 4px 0">${txt}</a>`
  const ola = p.nome ? `, ${p.nome.split(' ')[0]}` : ''
  const dia = new Date(p.ev.inicio).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Lisbon' })
  const hora = new Date(p.ev.inicio).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' })
  return `<div style="font-family:Arial,sans-serif;background:#0b0b0d;color:#eee;padding:28px;border-radius:14px;max-width:600px">
<h1 style="color:#E9C46A;font-size:22px;margin:0 0 6px">Bem-vindo ao Premium${ola} 🎄</h1>
<p style="line-height:1.55">Obrigado por entrares connosco neste Natal. A tua conta MoreThanMoney já está criada e o Premium está ativo. Tens aqui os teus presentes.</p>
<h2 style="color:${ouro};font-size:18px;margin:26px 0 8px">1. Os teus dois livros</h2>
<p style="margin:0 0 10px;line-height:1.55">Ficam também na tua Biblioteca. Os links valem um ano.</p>
${btn(p.links.frio, 'Ler «O Método Frio»')}${btn(p.links.destrui, 'Ler «Destruí Tudo. E Ainda Bem.»')}
<h2 style="color:${ouro};font-size:18px;margin:26px 0 8px">2. O teu bilhete ${p.ev.bilhete}</h2>
<p style="margin:0 0 10px;line-height:1.55"><strong>${p.ev.nome}</strong>, ${dia}, ${hora}. ${p.ev.local}.<br>Na página do evento escolhe o bilhete VIP e escreve o cupão:</p>
<p style="font-size:26px;font-weight:800;letter-spacing:2px;color:#E9C46A;margin:6px 0 14px">${p.ev.cupao}</p>
${btn(p.linkEvento, 'Resgatar o meu bilhete')}
<p style="margin:8px 0 0;font-size:13px;color:#bbb">Usa no Eventbrite este mesmo email. O link acima é só teu e já leva o cupão.</p>
<h2 style="color:${ouro};font-size:18px;margin:26px 0 8px">3. Põe na agenda</h2>
${btn(p.agenda, 'Google Calendar')}${btn(p.ics, 'Apple / Outlook (.ics)')}
<h2 style="color:${ouro};font-size:18px;margin:26px 0 8px">4. Começa já</h2>
<p style="margin:0 0 10px;line-height:1.55">Recebes noutro email o link para escolheres a tua password. Entretanto, o primeiro passo está aqui:</p>
${btn(`${getSiteUrl()}/onboarding/mtm?lang=pt`, 'Abrir o meu onboarding')}
<p style="margin:28px 0 0;font-size:12px;color:#999">Conteúdo educativo, não constitui consultoria financeira. · MoreThanMoney.pt</p></div>`
}

/**
 * Entrega os bónus da campanha. Idempotente pela sessão (uma linha em `aios_tasks` com chave única
 * funciona de tranca). Best-effort: o pagamento e a conta já estão tratados quando isto corre.
 */
export async function entregarBonusExperience(session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.campanha !== CAMPANHA_EXPERIENCE) return
  if (session.payment_status !== 'paid' && session.status !== 'complete') return
  const db = getSupabaseAdmin()
  const d = dadosDoCheckout(session)
  if (!d.email) return

  // Tranca: a mesma sessão não recebe os bónus duas vezes.
  const { error: trancado } = await db.from('aios_tasks').insert({
    title: `Experience: ${d.nome || d.email} entrou no Premium pelo link de Natal`,
    details: `Premium 65 €/mês pelo link /l/experience. Bónus: 2 livros + cupão do bilhete VIP + confirmação WhatsApp. Email ${d.email} · tel ${d.telefone ?? '—'}.`,
    kind: 'task',
    status: 'enviado',
    priority: 'normal',
    chave: `experience-bonus:${session.id}`,
    payload: { origem: CAMPANHA_EXPERIENCE, sessao: session.id, email: d.email, nome: d.nome, telefone: d.telefone },
    created_by: 'maquina',
  })
  if (trancado) {
    console.log('[experience] bónus já entregues ou tranca falhou:', session.id, trancado.message)
    if (/duplicate|unique/i.test(trancado.message)) return
  }

  const ev = await lerEventoExperience()
  const site = getSiteUrl()
  const links = {
    frio: linkEbook('o-metodo-frio', assinarEbook('o-metodo-frio', 365, d.email)),
    destrui: linkEbook('destrui-tudo-e-ainda-bem', assinarEbook('destrui-tudo-e-ainda-bem', 365, d.email)),
  }
  const agenda = linkGoogleAgenda(ev)
  const linkEvento = linkEventbriteDoComprador(ev, session.id)
  const aff = codigoRastreio(session.id)

  // DIREITO AO BILHETE, para o /admin/eventos cruzar com o resgate (pedido do Ricardo 18/12 20:08:
  // «o cupão FounderMTM deve ser rastreável, para saber se a pessoa se registou»). A encomenda do
  // Eventbrite liga-se a esta linha pelo email OU pelo código `aff` do link pessoal.
  await db.from('eventos_interessados').insert({
    nome: d.nome,
    email: d.email,
    telefone: d.telefone,
    bilhete_interesse: `VIP ${ev.cupao} (oferta Premium)`,
    origem: 'premium_founder',
    utm: { campanha: CAMPANHA_EXPERIENCE, stripe_session: session.id, aff, cupao: ev.cupao, origem: session.metadata?.origem ?? null, agente: session.metadata?.agente_codigo ?? null },
    consentimento: false,
  }).then(({ error }) => { if (error) console.warn('[experience] direito ao bilhete não gravou:', error.message) })
  const ics = `${site}/api/campanhas/experience/ics`

  try {
    const { enviarEmailHtml } = await import('@/lib/email-service')
    await enviarEmailHtml(d.email, `🎄 O teu Premium, os teus livros e o teu bilhete para a ${ev.nome}`, emailHtml({ nome: d.nome, ev, linkEvento, links, agenda, ics }))
  } catch (e) {
    console.error('[experience] email dos bónus não saiu:', session.id, e)
  }

  // Confirmação por WhatsApp (número MTM, Cloud API). É serviço a um cliente que acabou de comprar:
  // regista-se a relação contratual e sai o template aprovado de boas-vindas, seguido do texto com
  // a agenda se a janela abrir. Se a Meta não entregar (app por publicar), fica no livro com o motivo.
  if (d.telefone) {
    try {
      const { normalizarE164 } = await import('@/lib/whatsapp-envio')
      const { e164 } = normalizarE164(d.telefone)
      if (e164) {
        await db.from('captacao_consentimento').insert({
          email: d.email,
          telefone: e164,
          canal: 'checkout',
          base_legal: 'relacao_contratual',
          prova: `stripe:${session.id}`,
          origem: CAMPANHA_EXPERIENCE,
          nota: 'Compra do Premium pelo link de Natal (Experience).',
        }).then(({ error }) => { if (error) console.warn('[experience] relação contratual não gravou:', error.message) })
        const { enviarWhatsApp } = await import('@/lib/whatsapp-mensageiro')
        await enviarWhatsApp({
          para: e164,
          finalidade: 'servico',
          template: { nome: 'mtm_boas_vindas', idioma: 'pt_PT', parametros: [d.nome?.split(' ')[0] || 'olá'] },
        })
        // Pedido de confirmação no WhatsApp do Ricardo (o thread da campanha envia pelo número dele).
        await db.from('aios_tasks').insert({
          title: `WhatsApp: confirmar Experience a ${d.nome || e164}`,
          details: confirmacaoWhatsAppTexto(d.nome, ev, agenda, linkEvento),
          kind: 'task',
          status: 'pendente',
          priority: 'alta',
          chave: `experience-whatsapp:${session.id}`,
          payload: { origem: CAMPANHA_EXPERIENCE, canal: 'whatsapp_ricardo', para: e164, texto: confirmacaoWhatsAppTexto(d.nome, ev, agenda, linkEvento), ics },
          created_by: 'maquina',
        }).then(({ error }) => { if (error) console.warn('[experience] tarefa WhatsApp não gravou:', error.message) })
      }
    } catch (e) {
      console.error('[experience] WhatsApp falhou:', session.id, e)
    }
  }
}

export function confirmacaoWhatsAppTexto(nome: string | null, ev: EventoExperience, agenda: string, linkEvento = ev.eventbriteUrl): string {
  const dia = new Date(ev.inicio).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Lisbon' })
  return [
    `${nome ? `${nome.split(' ')[0]}, ` : ''}está feito! 🎉 Bem-vindo ao Premium da MoreThanMoney.`,
    '',
    `📅 ${ev.nome}: ${dia}. ${ev.local}.`,
    `🎟️ O teu bilhete ${ev.bilhete}: usa o cupão *${ev.cupao}* (já vai no link, com o teu email da compra) em ${linkEvento}`,
    `📚 Os livros «O Método Frio» e «Destruí Tudo. E Ainda Bem.» já estão no teu email.`,
    '',
    `Põe já na agenda 👉 ${agenda}`,
  ].join('\n')
}
