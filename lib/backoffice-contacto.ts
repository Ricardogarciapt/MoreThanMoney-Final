/**
 * CONTACTAR A PARTIR DO BACKOFFICE — as regras puras (sem base de dados, sem rede).
 *
 * POR QUE EXISTE (ditado do Ricardo, 30/11/2026)
 * Os botões de WhatsApp, Email, Telegram e Instagram abriam o contacto no telemóvel ou no browser
 * DA PESSOA QUE ESTÁ A TRABALHAR O LEAD. Ou seja: o setter escrevia a partir do seu WhatsApp pessoal
 * e do seu Instagram pessoal. Isto muda: quem escreve a um lead escreve sempre pelas contas da
 * MoreThanMoney (WhatsApp +351 923 533 741, email da casa, bot MTM no Telegram, @morethanmoney.pt).
 *
 * O QUE ESTE FICHEIRO NÃO FAZ
 * Não envia nada. O envio é da rota `/api/backoffice/negocios/[id]/contactar`, que usa as mesmas
 * funções do resto do sistema (`enviarTextoOuTemplate`, o transporte de email, a API do bot). Aqui
 * ficam só as decisões que se podem testar sem rede: como se chama uma pessoa, e que mensagens
 * se oferecem em cada canal.
 */
import { linkAgendar } from '@/lib/agenda/link'

const LINK_AGENDAR_APRESENTACAO = linkAgendar('apresentacao')


/** Os canais que se escrevem a partir da casa. «Ligar» continua a ser o `tel:` do dispositivo. */
export type CanalDeContacto = 'whatsapp' | 'email' | 'telegram' | 'instagram'

export const ROTULO_CANAL: Record<CanalDeContacto, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  telegram: 'Telegram',
  instagram: 'Instagram',
}

/** A conta que responde por nós em cada canal. Nunca uma conta pessoal. */
export const CONTA_DA_CASA: Record<CanalDeContacto, string> = {
  whatsapp: '+351 923 533 741 (MoreThanMoney)',
  email: 'morethanmoneypt@gmail.com',
  telegram: 'bot MTM (@MoreThanMoney_aibot)',
  instagram: '@morethanmoney.pt',
}

const PADRAO_NOME_TECNICO = /^telegram\s*\d+$/i
const SO_NUMEROS = /^\+?\d{6,}$/

/**
 * Como se chama a pessoa no ecrã.
 *
 * Um lead do Telegram chegava com o nome «Telegram 733956595» quando o bot não tinha first_name
 * nem username — o número do chat virava nome. Um número de chat não é um nome: é a última coisa
 * a mostrar. Ordem: nome real → @utilizador (Telegram ou Instagram) → telefone → email.
 */
export function nomeVisivel(p: {
  nome?: string | null
  telegram_username?: string | null
  instagram_handle?: string | null
  telefone?: string | null
  email?: string | null
}): string {
  const nome = (p.nome ?? '').trim()
  if (nome && !PADRAO_NOME_TECNICO.test(nome) && !SO_NUMEROS.test(nome) && nome.toLowerCase() !== 'sem nome') {
    return nome
  }
  const user = (p.telegram_username ?? '').trim().replace(/^@/, '')
  if (user) return `@${user}`
  const ig = (p.instagram_handle ?? '').trim().replace(/^@/, '')
  if (ig) return `@${ig}`
  if (p.telefone?.trim()) return p.telefone.trim()
  if (p.email?.trim()) return p.email.trim()
  return 'Contacto sem nome'
}

/** O primeiro nome, para uma saudação. Vazio quando o nome é técnico ou não existe. */
export function primeiroNomeVisivel(p: Parameters<typeof nomeVisivel>[0]): string {
  const n = nomeVisivel(p)
  if (n.startsWith('@') || /^[+\d]/.test(n) || n === 'Contacto sem nome' || n.includes('@')) return ''
  return n.split(/\s+/)[0] ?? ''
}

/** Uma mensagem que se pode escolher no modal. `texto` recebe a pessoa e devolve o texto pronto. */
export interface OpcaoDeMensagem {
  id: 'primeira' | 'marcar' | 'trading' | 'corretor' | 'setter' | 'livre'
  rotulo: string
  texto: (p: { ola: string }) => string
}

/**
 * As opções de mensagem. São poucas de propósito: cada uma tem de ser uma frase que um humano
 * assinaria. O texto da primeira mensagem (`primeiraMensagem`) fica de fora daqui porque depende
 * da origem do lead — quem chama junta-a à lista.
 */
export const OPCOES_DE_MENSAGEM: OpcaoDeMensagem[] = [
  {
    // 30/11: o passo que faltava. Quando a pessoa responde, a mensagem seguinte já leva a agenda;
    // ao marcar, o negócio passa a «marcado» e vai para um closer (`lib/agenda/servidor.ts`).
    id: 'marcar',
    rotulo: 'Marcar apresentação',
    texto: ({ ola }) =>
      `${ola}! O melhor é falarmos 20 minutos por Google Meet: mostro-te como funciona e tiras as dúvidas todas. Escolhe a hora que te der jeito aqui: ${LINK_AGENDAR_APRESENTACAO}`,
  },
  {
    id: 'trading',
    rotulo: 'Convite: aprender trading',
    texto: ({ ola }) =>
      `${ola}, aqui é da MoreThanMoney. Vi que te interessou aprender trading com calma e com gestão de risco. Queres que te mostre por onde começar? Responde-me só com um sim.`,
  },
  {
    id: 'corretor',
    rotulo: 'Abrir conta com corretor',
    texto: ({ ola }) =>
      `${ola}, aqui é da MoreThanMoney. Trabalhamos com a PU Prime, uma corretora regulada. Se quiseres, explico-te como abrir conta e o que pedem. Sem compromisso.`,
  },
  {
    id: 'setter',
    rotulo: 'Passar a alguém da equipa',
    texto: ({ ola }) =>
      `${ola}, aqui é da MoreThanMoney. Vou pôr-te em contacto com alguém da equipa que te pode ajudar com o que precisares. Fica à vontade para responder por aqui.`,
  },
]

/** O que a rota aceita de um canal, e nada mais. */
export function ehCanalDeContacto(v: unknown): v is CanalDeContacto {
  return v === 'whatsapp' || v === 'email' || v === 'telegram' || v === 'instagram'
}

/** Limita um texto escrito à mão. Mensagens de WhatsApp e de Telegram têm um tecto prático. */
export function textoParaEnvio(v: unknown, max = 2000): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, max) : null
}
