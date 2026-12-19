/**
 * MoreThanMoney Experience — o primeiro evento presencial da casa (27/02/2027).
 *
 * Fonte única dos números do evento: a landing /eventos, o back-office (/admin/eventos), o
 * webhook do Eventbrite e as mensagens de WhatsApp leem daqui. Mudar um preço aqui sem o mudar no
 * Eventbrite deixa a página a prometer o que o checkout não cobra — os dois mexem-se juntos.
 *
 * Decisões do Ricardo (18/12/2026):
 *  · 200 lugares, local a anunciar.
 *  · General Admission 17,50 € · VIP 37,50 € (goodie bag) · Exclusive 60 € (coffee break, goodie
 *    bag, ticket do livro impresso e 7 dias de imersão com um educador à escolha).
 *  · Early Bird de 15 dias: o Exclusive sai a 37,50 € (leitura do «bilhete executive por 37,50 €»;
 *    não há bilhete «executive» na lista, e o VIP já custa 37,50 €).
 *  · Cupão «FounderMTM» no Eventbrite = bilhete VIP oferecido a quem entra no Premium pelo link
 *    de Natal (o link Stripe envia o código por email).
 */

export const EVENTO_SLUG = 'morethanmoney-experience-2027'
export const EVENTO_NOME = 'MoreThanMoney Experience'
export const EVENTO_EDICAO = 'Edição #01'
export const EVENTO_CAPACIDADE = 200

/** Sábado, 27 de fevereiro de 2027, 10:00–19:00 (Lisboa, UTC+0 em fevereiro). */
export const EVENTO_INICIO_ISO = '2027-02-27T10:00:00Z'
export const EVENTO_FIM_ISO = '2027-02-27T19:00:00Z'
export const EVENTO_LOCAL = 'Local a anunciar · Portugal'

/** Early Bird: 15 dias a contar do lançamento (19/12/2026 → 02/01/2027, 23:59 de Lisboa). */
export const EARLY_BIRD_INICIO_ISO = '2026-12-19T00:00:00Z'
export const EARLY_BIRD_FIM_ISO = '2027-01-02T23:59:59Z'

export const CUPAO_FOUNDER = 'FounderMTM'

/**
 * Link e id do evento no Eventbrite. Vêm do ambiente para se poderem trocar sem deploy de código;
 * o valor por omissão é o do evento criado a 18/12/2026.
 */
export const EVENTBRITE_EVENT_ID = process.env.NEXT_PUBLIC_EVENTBRITE_EXPERIENCE_ID || '2007273692649'
export const EVENTBRITE_URL =
  process.env.NEXT_PUBLIC_EVENTBRITE_EXPERIENCE_URL ||
  `https://www.eventbrite.pt/e/bilhetes-morethanmoney-experience-2027-${EVENTBRITE_EVENT_ID}`

export type Bilhete = {
  id: 'general' | 'vip' | 'exclusive'
  nome: string
  preco: number
  /** Preço durante o Early Bird (só o Exclusive tem). */
  precoEarlyBird?: number
  destaque?: string
  inclui: string[]
}

export const BILHETES: Bilhete[] = [
  {
    id: 'general',
    nome: 'General Admission',
    preco: 17.5,
    inclui: [
      'Entrada no dia inteiro de palco',
      'Sessões ao vivo com o Ricardo Garcia e os educadores MTM',
      'Networking com a comunidade',
    ],
  },
  {
    id: 'vip',
    nome: 'VIP',
    preco: 37.5,
    destaque: 'Goodie bag incluído',
    inclui: [
      'Tudo o que está no General Admission',
      'Lugar nas filas da frente',
      'Goodie bag MoreThanMoney (saco, bloco, porta-chaves 3D, t-shirt)',
    ],
  },
  {
    id: 'exclusive',
    nome: 'Exclusive',
    preco: 60,
    precoEarlyBird: 37.5,
    destaque: 'Early Bird · 15 dias',
    inclui: [
      'Tudo o que está no VIP',
      'Coffee break',
      'Ticket para o livro impresso «Destruí Tudo. E Ainda Bem.» (se ainda não o tiveres)',
      '7 dias de imersão com um educador MTM à tua escolha',
    ],
  },
]

export const GOODIE_BAG = [
  { id: 'saco', nome: 'Saco MoreThanMoney', texto: 'Tote em lona preta com o logótipo a ouro.', imagem: '/eventos/mockups/saco.jpg' },
  { id: 'bloco', nome: 'Bloco de notas', texto: 'A5 de capa dura, monograma MTM gravado a ouro.', imagem: '/eventos/mockups/bloco.jpg' },
  { id: 'portachaves', nome: 'Porta-chaves impresso em 3D', texto: 'Peça preta com MTM em relevo dourado, impressa uma a uma.', imagem: '/eventos/mockups/portachaves.jpg' },
  { id: 'livro', nome: 'Ticket do livro impresso', texto: '«Destruí Tudo. E Ainda Bem.» de Ricardo Garcia.', imagem: '/eventos/mockups/livro.jpg' },
  { id: 'tshirt', nome: 'T-shirt MoreThanMoney', texto: 'Algodão premium preto, estampa a ouro.', imagem: '/eventos/mockups/tshirt.jpg' },
] as const

export function emEarlyBird(agora = new Date()): boolean {
  const t = agora.getTime()
  return t >= Date.parse(EARLY_BIRD_INICIO_ISO) && t <= Date.parse(EARLY_BIRD_FIM_ISO)
}

export function precoAtual(b: Bilhete, agora = new Date()): number {
  return b.precoEarlyBird != null && emEarlyBird(agora) ? b.precoEarlyBird : b.preco
}

export function euros(v: number): string {
  return v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
}

/**
 * Código de afiliado do Eventbrite para uma compra do Premium (sessão Stripe). Vai no link do email
 * dos bónus (`?discount=FounderMTM&aff=<código>`) e volta no campo `affiliate` da encomenda, para o
 * /admin/eventos saber quem comprou o Premium e já resgatou o bilhete, mesmo com outro email.
 */
export function codigoAfiliadoPremium(sessaoStripe: string): string {
  // Mesmo cálculo que codigoRastreio() em lib/campanhas/experience.ts (é esse que vai no email).
  let h = 0
  for (const c of sessaoStripe) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return `fm${h.toString(36)}`
}

/** Link do bilhete VIP com o cupão FounderMTM, rastreável por compra do Premium. */
export function linkBilheteFounder(sessaoStripe: string): string {
  const u = new URL(EVENTBRITE_URL)
  u.searchParams.set('discount', CUPAO_FOUNDER)
  u.searchParams.set('aff', codigoAfiliadoPremium(sessaoStripe))
  return u.toString()
}
