/**
 * Funil broker-gated do Telegram — acesso aos grupos de sinais + app SÓ após:
 *  1) abrir conta na PU Prime (link),
 *  2) enviar o UID da corretora,
 *  3) provar depósito ≥ $300 (auto-match em broker_clients OU print screen aprovado).
 * Ao validar: gera links pessoais (Forex/Sensei) + cupão Premium individual (ativa app + onboarding).
 * Sem promessas de lucro. Estado em telegram_leads.
 */
import { avaliarUidLead, validarUidBroker } from '@/lib/broker/dados-corretora'
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { MIN_DEPOSIT } from '@/lib/broker/deposito-minimo'

type Supa = ReturnType<typeof getSupabaseAdmin>

export const PUPRIME_LINK = 'https://www.morethanmoney.pt/abrir-conta?corretora=puprime'
/** Depósito mínimo para o broker-gate, em USD — fonte única em `lib/broker/deposito-minimo`. */
export { MIN_DEPOSIT }
// TELEGRAM_BOT_TOKEN estava a devolver 401 (token rodado e nunca reposto) — o gate do broker
// deixou de conseguir gerar os convites dos grupos. O token canónico é o do @MoreThanMoney_aibot,
// que é o MESMO bot que o funil já anuncia; getMtmcopyBotToken() tenta-o primeiro.
const BOT = () => getMtmcopyBotToken()

async function tg(method: string, body: Record<string, unknown>) {
  const token = BOT()
  if (!token) return null
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return await r.json()
  } catch {
    return null
  }
}
/**
 * 23/11: o mesmo funil serve o WhatsApp. Um lead de WhatsApp vive em `telegram_leads` com
 * `chat_id = 'wa:<número>'`; para esses, a mensagem sai pelo WhatsApp (HTML convertido em texto).
 */
const ehWhatsApp = (chatId: string | number) => String(chatId).startsWith('wa:')
function htmlParaTexto(t: string): string {
  return t
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g, '$2: $1')
    .replace(/<\/?(b|strong)>/g, '*')
    .replace(/<\/?(i|em)>/g, '_')
    .replace(/<\/?code>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}
async function send(chatId: string | number, text: string, extra: Record<string, unknown> = {}) {
  if (ehWhatsApp(chatId)) {
    const { enviarWhatsApp } = await import('@/lib/whatsapp-mensageiro')
    const r = await enviarWhatsApp({ para: String(chatId).slice(3), finalidade: 'servico', texto: htmlParaTexto(text) })
    return { ok: r.enviado }
  }
  return tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra })
}

/** Foto para o admin: `file_id` do Telegram, ou os bytes (print vindo do WhatsApp). */
async function fotoAoAdmin(adminChat: string, foto: string | Blob, legenda: string, teclado: unknown): Promise<string | null> {
  if (typeof foto === 'string') {
    await tg('sendPhoto', { chat_id: adminChat, photo: foto, caption: legenda, parse_mode: 'HTML', reply_markup: teclado })
    return foto
  }
  const token = BOT()
  if (!token) return null
  try {
    const f = new FormData()
    f.append('chat_id', adminChat)
    f.append('caption', legenda)
    f.append('parse_mode', 'HTML')
    f.append('reply_markup', JSON.stringify(teclado))
    f.append('photo', foto, 'print.jpg')
    const r = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: f })
    const j = (await r.json().catch(() => null)) as { result?: { photo?: Array<{ file_id: string }> } } | null
    const fotos = j?.result?.photo ?? []
    return fotos.length ? fotos[fotos.length - 1].file_id : null
  } catch {
    return null
  }
}

/**
 * Um UID de corretora = número com 5–12 dígitos.
 *
 * A regra vive em `validarUidBroker` e é a MESMA que o importador do export usa. Estavam
 * escritas duas vezes, e duas regras que se podem afastar são pessoas em limbo: um número que o
 * bot aceita mas o importador rejeita (ou ao contrário) é um lead que fica a meio do funil sem
 * que apareça erro nenhum a ninguém.
 */
export function looksLikeBrokerUid(text: string): string | null {
  const v = validarUidBroker(text)
  return v.ok ? v.uid : null
}

async function getAdminChatId(supabase: Supa): Promise<string | null> {
  const { data } = await supabase
    .from('site_settings')
    .select('value')
    .eq('key', 'telegram_admin_chat_id')
    .maybeSingle()
  const v = (data?.value as { chat_id?: string } | null)?.chat_id
  return v ? String(v) : null
}

/** Auto-match: o UID existe em broker_clients com depósito E saldo ≥ mínimo? */
async function autoValidated(supabase: Supa, uid: string): Promise<boolean> {
  const { data } = await supabase
    .from('broker_clients')
    .select('deposits_usd, balance_usd')
    .eq('uid', uid)
    .maybeSingle()
  if (!data) return false
  return Number(data.deposits_usd ?? 0) >= MIN_DEPOSIT && Number(data.balance_usd ?? 0) >= MIN_DEPOSIT
}

/**
 * O UID que o lead enviou não existe em `broker_clients` — diz-se ao admin, em vez de deixar a
 * pessoa a apodrecer em grace.
 *
 * A 2026-09-24 os dois únicos leads com acesso tinham UIDs que não existiam na tabela: um com 7
 * dígitos (os nossos têm 8 ou 9 — engano a escrever) e outro só inexistente. Nenhum dos dois
 * podia ser validado por mérito nem revogado, e ninguém sabia. Não muda o funil: o lead continua
 * a seguir pelo print screen, como antes. Só deixa de ser invisível.
 */
async function avisarAdminSeUidNaoCasa(
  supabase: Supa,
  chatId: string,
  uid: string,
  firstName?: string | null,
): Promise<void> {
  try {
    const { data: existe } = await supabase.from('broker_clients').select('uid').eq('uid', uid).maybeSingle()
    if (existe) return
    const { data: todos } = await supabase.from('broker_clients').select('uid')
    const { aviso } = avaliarUidLead(uid, (todos ?? []).map((c) => String(c.uid)))
    if (!aviso) return
    const adminChat = await getAdminChatId(supabase)
    if (!adminChat) return
    await send(
      adminChat,
      `🔗 <b>UID sem correspondência</b>\n${firstName ?? chatId} (chat <code>${chatId}</code>)\n\n${aviso}\n\n` +
        `Ou os dados da corretora estão velhos (importa o export em /admin/sales-machine), ou o UID está mal escrito.`,
    )
  } catch {
    /* o funil não pode parar por causa de um aviso */
  }
}

/** Lead enviou o UID. Guarda; se auto-validado liberta, senão pede o print screen. */
export async function handleBrokerUid(
  supabase: Supa,
  chatId: string,
  uid: string,
  firstName?: string | null,
): Promise<void> {
  await supabase.from('telegram_leads').upsert(
    {
      chat_id: chatId,
      first_name: firstName ?? null,
      broker_uid: uid,
      stage: 'awaiting_proof',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'chat_id' },
  )
  if (await autoValidated(supabase, uid)) {
    await grantBrokerAccess(supabase, chatId)
    return
  }
  // 23/11: o mesmo UID já foi validado noutro canal (Telegram e WhatsApp) e vale aqui também.
  {
    const { data: outro } = await supabase.from('telegram_leads').select('chat_id').eq('broker_uid', uid).eq('stage', 'granted').neq('chat_id', chatId).limit(1)
    if (outro?.length) {
      await grantBrokerAccess(supabase, chatId)
      return
    }
  }
  await avisarAdminSeUidNaoCasa(supabase, chatId, uid, firstName)
  await send(
    chatId,
    `✅ Recebi o teu UID <b>${uid}</b>.\n\n` +
      `Agora envia-me um <b>print screen</b> da tua conta PU Prime a mostrar o <b>depósito de ≥ $${MIN_DEPOSIT}</b>. ` +
      `Assim que confirmar, liberto o acesso aos grupos de sinais + cupão Premium para a app. 📸`,
  )
  await reforcoPrimeGate(supabase, chatId, uid)
}

/**
 * PrimeGate (PrimeVerse) — REFORÇO, não substituto.
 *
 * Confirma que o par email+UID está no ramo de IB do Ricardo; NÃO confirma depósito. Por isso
 * não liberta acesso sozinho: o depósito continua a ser provado como sempre (export ou print). O
 * que muda é que o admin passa a ver, ao aprovar, se a conta é mesmo nossa, e o cliente sabe
 * honestamente se o registo já aparece. Sem chave configurada isto não faz nada.
 */
async function reforcoPrimeGate(supabase: Supa, chatId: string, uid: string): Promise<void> {
  try {
    const { primeGateAtivo } = await import('@/lib/primegate/config')
    if (!(await primeGateAtivo())) return
    const { data: lead } = await supabase.from('telegram_leads').select('email').eq('chat_id', chatId).maybeSingle()
    const email = (lead as { email?: string | null } | null)?.email
    if (!email) {
      await send(
        chatId,
        `📧 Para confirmar que a tua conta ficou ligada à MTM, envia-me também o <b>email com que te registaste na PU Prime</b> (só o email).`,
      )
      return
    }
    const { verificar } = await import('@/lib/primegate/verificacao')
    const r = await verificar({ email, uid, chatId, origem: 'telegram', db: supabase })
    if (r.ativo && r.estado) await send(chatId, htmlDaMensagem(r.mensagem))
  } catch {
    /* o PrimeGate é um reforço: se falhar, o funil segue como sempre */
  }
}

const htmlDaMensagem = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * O lead escreveu um EMAIL depois de dar o UID → é o email da PU Prime para o PrimeGate.
 *
 * Devolve true se tratou a mensagem (e o webhook não deve passá-la à IA/automações). Só apanha
 * quando: há chave PrimeGate, o texto é um email, e o lead já deu o UID e ainda não tem acesso.
 * Ligado em `app/api/telegram/webhook/route.ts`, logo a seguir ao `looksLikeBrokerUid`.
 */
export async function tratarEmailPrimeGate(supabase: Supa, chatId: string, texto: string): Promise<boolean> {
  const email = texto.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false
  try {
    const { data: lead } = await supabase
      .from('telegram_leads')
      .select('broker_uid, stage, email')
      .eq('chat_id', chatId)
      .maybeSingle()
    const l = lead as { broker_uid?: string | null; stage?: string | null; email?: string | null } | null
    if (!l?.broker_uid || !['awaiting_proof', 'pending_review', 'rejected'].includes(String(l.stage ?? ''))) return false
    const { primeGateAtivo } = await import('@/lib/primegate/config')
    if (!(await primeGateAtivo())) return false
    if (!l.email) {
      await supabase.from('telegram_leads').update({ email, updated_at: new Date().toISOString() }).eq('chat_id', chatId)
    }
    const { verificar } = await import('@/lib/primegate/verificacao')
    const r = await verificar({ email, uid: l.broker_uid, chatId, origem: 'telegram', db: supabase })
    if (!r.ativo || !r.estado) return false
    await send(
      chatId,
      htmlDaMensagem(r.mensagem) +
        (l.stage === 'awaiting_proof' ? `\n\n📸 Não te esqueças do <b>print screen</b> do depósito de ≥ $${MIN_DEPOSIT}.` : ''),
    )
    return true
  } catch {
    return false
  }
}

/** Uma linha para o admin: o que o PrimeGate disse sobre este lead (vazio se nada). */
async function linhaPrimeGateDoLead(supabase: Supa, chatId: string): Promise<string> {
  try {
    const { data } = await supabase
      .from('primegate_verificacoes')
      .select('estado, email')
      .eq('chat_id', chatId)
      .order('atualizado_em', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!data) return ''
    const e = String(data.estado)
    const txt = e === 'confirmed' ? '✅ no ramo MTM' : e === 'undetermined' ? '⏳ ainda não aparece (não é recusa)' : '⚠️ não verificado (erro)'
    return `\nPrimeGate: ${txt} · ${data.email}`
  } catch {
    return ''
  }
}

/** Lead enviou o print screen (foto). Guarda e envia ao admin para aprovar. */
export async function handleProofPhoto(
  supabase: Supa,
  chatId: string,
  foto: string | Blob,
  firstName?: string | null,
): Promise<void> {
  const { data: lead } = await supabase
    .from('telegram_leads')
    .select('broker_uid, stage')
    .eq('chat_id', chatId)
    .maybeSingle()
  const uid = (lead as { broker_uid?: string } | null)?.broker_uid
  if (!uid) {
    await send(chatId, `Primeiro envia-me o teu <b>UID</b> da PU Prime (só o número). Ainda não abriste conta? 👉 ${PUPRIME_LINK}`)
    return
  }
  // auto-match tem prioridade
  if (await autoValidated(supabase, uid)) {
    await grantBrokerAccess(supabase, chatId)
    return
  }
  await supabase
    .from('telegram_leads')
    .update({ ...(typeof foto === 'string' ? { proof_file_id: foto } : {}), stage: 'pending_review', first_name: firstName ?? null, updated_at: new Date().toISOString() })
    .eq('chat_id', chatId)
  await send(chatId, '📸 Recebido! Estou a validar o teu depósito, em breve liberto o acesso. 🙌')

  const adminChat = await getAdminChatId(supabase)
  if (!adminChat) {
    console.warn('[broker-gate] telegram_admin_chat_id não configurado, não é possível notificar aprovação')
    return
  }
  const canal = ehWhatsApp(chatId) ? 'WhatsApp' : 'Telegram'
  const fileId = await fotoAoAdmin(
    adminChat,
    foto,
    `🆕 <b>Pedido de acesso</b> (${canal})\nUID: <code>${uid}</code>\nLead: ${firstName ?? chatId} (chat ${chatId})${await linhaPrimeGateDoLead(supabase, chatId)}\n\nDepósito ≥ $${MIN_DEPOSIT}?`,
    {
      inline_keyboard: [
        [
          { text: '✅ Aprovar', callback_data: `bkapprove:${chatId}` },
          { text: '❌ Rejeitar', callback_data: `bkreject:${chatId}` },
        ],
      ],
    },
  )
  if (typeof foto !== 'string' && fileId) {
    await supabase.from('telegram_leads').update({ proof_file_id: fileId }).eq('chat_id', chatId)
  }
}

/** Cria um cupão Premium individual e devolve o código. */
async function createPremiumCoupon(supabase: Supa, chatId: string, uid?: string | null): Promise<string | null> {
  const rand = Math.abs((Number(chatId) || 0) ^ (Date.parse(new Date().toISOString()) & 0xffffff))
    .toString(36)
    .toUpperCase()
    .slice(0, 6)
  const code = `MTM-BROKER-${(uid || chatId).toString().slice(-6)}-${rand}`
  const { error } = await supabase.from('coupons').insert({
    code,
    type: 'free_subscription',
    discount_value: 0,
    plan_override: 'premium',
    max_uses: 1,
    used_count: 0,
    is_active: true,
    grant_days: 30,
    grants_vip: false,
    description: `Broker-gated (PU Prime UID ${uid ?? '?'}) — Premium enquanto saldo ≥ $${MIN_DEPOSIT}`,
  })
  if (error) {
    console.error('[broker-gate] criar cupão falhou:', error.message)
    return null
  }
  return code
}

/** VALIDADO → gera links pessoais Forex+Sensei + cupão Premium e entrega ao lead. */
export async function grantBrokerAccess(supabase: Supa, chatId: string): Promise<void> {
  const { data: lead } = await supabase
    .from('telegram_leads')
    .select('broker_uid, coupon_code, stage')
    .eq('chat_id', chatId)
    .maybeSingle()
  if ((lead as { stage?: string } | null)?.stage === 'granted') return
  const uid = (lead as { broker_uid?: string } | null)?.broker_uid ?? null

  const coupon = (lead as { coupon_code?: string } | null)?.coupon_code || (await createPremiumCoupon(supabase, chatId, uid))

  await supabase
    .from('telegram_leads')
    .update({ stage: 'granted', coupon_code: coupon, granted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('chat_id', chatId)

  // 23/11: CRM (negócio ganho, ligado ao utilizador do site) + tarefa da chamada de onboarding.
  try {
    const { membroValidado } = await import('@/lib/vendas/membro-validado')
    await membroValidado({ chatId, uid })
  } catch {
    /* o acesso não pode ficar preso ao CRM */
  }
  const { LINK_AGENDAR_ONBOARDING } = await import('@/lib/agenda/link')
  // MTM Founder (17/12/2026): com o interruptor ligado, o cupão vale os primeiros 30 dias e a
  // seguir a rota corretora passa a 35 €/mês. Diz-se já, para ninguém ser apanhado de surpresa.
  let notaFounder = ''
  try {
    const { estadoFounderPago } = await import('@/lib/founder')
    const { NOME_FOUNDER, PRECO_FOUNDER } = await import('@/lib/escada-precos')
    if ((await estadoFounderPago(supabase)).ativo) {
      notaFounder = `🏆 Os primeiros 30 dias são por nossa conta. Depois ficas como <b>${NOME_FOUNDER}</b> por ${PRECO_FOUNDER}, com acesso a tudo + Mentoria VIP: https://www.morethanmoney.pt/founder\n\n`
    }
  } catch {
    /* o acesso não pode ficar preso a isto */
  }

  if (ehWhatsApp(chatId)) {
    await send(
      chatId,
      `🎉 <b>Conta validada, acesso libertado!</b>\n\n` +
        (coupon ? `📲 O teu cupão Premium para a app: <code>${coupon}</code>\nCria conta e usa-o aqui: https://www.morethanmoney.pt/register\n\n` : '') +
        notaFounder +
        `📅 Marca já a tua chamada de onboarding (30 min, ajudo-te a pôr tudo a funcionar): ${LINK_AGENDAR_ONBOARDING}\n\n` +
        `📡 Os grupos de sinais estão no Telegram: abre https://t.me/MoreThanMoney_aibot e envia o teu UID${uid ? ` (${uid})` : ''}, reconheço-te logo.\n\n` +
        `Mantém o saldo ≥ ${MIN_DEPOSIT} € na tua corretora para continuares com acesso.`,
    )
    return
  }

  // Quem já tinha pedido para entrar num grupo de sinais é aprovado agora, sem ter de pedir outra vez.
  try {
    const { aprovarPedidosPendentes } = await import('@/lib/telegram-porta-sinais')
    await aprovarPedidosPendentes(supabase, chatId)
  } catch {
    /* os links de baixo continuam a servir */
  }

  // Os botões «Entra aqui» de cada grupo: links com pedido de adesão, que a porta dos sinais aprova
  // na hora porque a pessoa já está validada (lib/telegram-porta-sinais).
  const { enviarBotoesDosGrupos } = await import('@/lib/telegram-porta-sinais')
  await enviarBotoesDosGrupos(
    chatId,
    `🎉 <b>Acesso libertado!</b>\n\n` +
      `Carrega em <b>Entra aqui</b> em cada grupo de sinais que quiseres — aprovo-te na hora. 👇\n\n` +
      (coupon
        ? `📲 O teu cupão Premium para a app: <code>${coupon}</code>\n` +
          `Descarrega a app, cria conta e usa o cupão para ativar + fazer onboarding: https://www.morethanmoney.pt/register\n\n`
        : '') +
      notaFounder +
      `📅 Marca a tua chamada de onboarding (30 min): ${LINK_AGENDAR_ONBOARDING}\n\n` +
      `Mantém o saldo ≥ ${MIN_DEPOSIT} € na tua corretora para continuares com acesso. Bons trades! 🚀`,
  )

  /*
   * Quem veio pelo caminho do MTM AUTO precisa de outro cupão — e de outro sítio para o usar.
   *
   * O cupão de cima é da app MoreThanMoney; o MTM Auto é um sistema à parte, com a sua própria
   * tabela de cupões, e ninguém liga um ao outro por magia. Sem isto, a pessoa validava a conta
   * aqui, ia à app, e continuava a ver a mensalidade — que é exatamente o momento em que desiste,
   * convencida de que lhe prometemos uma coisa e entregámos outra.
   */
  try {
    const { data: perfilLead } = await supabase
      .from('telegram_leads')
      .select('interesse')
      .eq('chat_id', chatId)
      .maybeSingle()
    if ((perfilLead as { interesse?: string } | null)?.interesse === 'mtmauto') {
      const mf = await import('@/lib/telegram-mtmauto-funnel')
      const cupaoApp = await mf.criarCupaoMtmAuto(chatId, uid)
      if (cupaoApp) {
        await mf.marcarPassoMtmAuto(chatId, 'validado')
        const m = mf.mtmAutoCupaoValidado(cupaoApp)
        await send(chatId, m.texto, { reply_markup: m.teclado })
      }
    }
  } catch {
    /* o acesso aos grupos já foi dado — o cupão da app é um passo a mais, não um bloqueio */
  }
}

/**
 * RECUSAR um pedido de acesso — marca o lead e avisa-o, sem mais nada.
 *
 * Saiu de dentro do `handleBrokerApproval` porque o painel do bot (24/09) passou a poder recusar
 * a partir da lista de pendentes, onde não há foto para editar. O que a pessoa recebe tem de ser
 * exactamente o mesmo nos dois caminhos: se divergirem, a mesma recusa explica-se de duas maneiras
 * e ninguém sabe qual delas o cliente leu.
 */
export async function rejeitarPedidoDeAcesso(supabase: Supa, leadChat: string): Promise<void> {
  await supabase.from('telegram_leads').update({ stage: 'rejected', updated_at: new Date().toISOString() }).eq('chat_id', leadChat)
  await send(leadChat, `Não consegui confirmar o depósito de ≥ $${MIN_DEPOSIT}. Verifica e reenvia o print screen, ou fala comigo. 🙏`)
}

/** Callback dos botões Aprovar/Rejeitar do admin. Devolve texto p/ editar a caption. */
export async function handleBrokerApproval(
  supabase: Supa,
  data: string,
  adminChatId: string,
  messageId: number,
): Promise<boolean> {
  const m = data.match(/^bk(approve|reject):(.+)$/)
  if (!m) return false
  const [, action, leadChat] = m
  if (action === 'approve') {
    await grantBrokerAccess(supabase, leadChat)
    await tg('editMessageCaption', { chat_id: adminChatId, message_id: messageId, caption: `✅ APROVADO (chat ${leadChat})`, parse_mode: 'HTML' })
  } else {
    await rejeitarPedidoDeAcesso(supabase, leadChat)
    await tg('editMessageCaption', { chat_id: adminChatId, message_id: messageId, caption: `❌ REJEITADO (chat ${leadChat})`, parse_mode: 'HTML' })
  }
  return true
}

// ============================ PAINEL DE ADMIN ============================
//
// O painel vive em `lib/telegram-admin-menu.ts`. Este ficheiro é o funil da corretora; ter aqui
// os botões do dono era juntar duas coisas que mudam por razões diferentes.

/** É o chat do admin (Ricardo)? Só ele vê/usa o painel e a máquina de vendas. */
export async function isAdminChat(supabase: Supa, chatId: string | number | null | undefined): Promise<boolean> {
  const { ehChatDeAdmin } = await import('@/lib/telegram-admin-menu')
  return ehChatDeAdmin(supabase, chatId)
}

export const APP_REGISTER_LINK = 'https://www.morethanmoney.pt/register'
export const APP_ANDROID_LINK = 'https://www.morethanmoney.pt/downloads/MoreThanMoney.apk'
export const TRIAL_CODE = '14DayTrial'

/** O passo da corretora, como ele vai mesmo sair (editado no /admin/social ou o do código). */
export async function brokerStepMessageEditavel(): Promise<string> {
  const { lerMensagem } = await import('@/lib/mensagens-funil')
  return lerMensagem('passo_corretora')
}

/**
 * Os TEXTOS por defeito destas mensagens vivem em `lib/mensagens-funil.ts` (`MENSAGENS`), e é de
 * lá que saem — editados no /admin/social ou, quando ninguém os editou, do código.
 *
 * Havia aqui uma segunda cópia de cada um (`trialStepMessage`, `brokerStepMessage`) que já
 * ninguém enviava. Um texto duplicado que não se envia não é código morto inofensivo: é a
 * versão que alguém vai encontrar primeiro e corrigir, convencido de que corrigiu a mensagem.
 */
