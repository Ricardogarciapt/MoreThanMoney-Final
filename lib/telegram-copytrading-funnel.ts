/**
 * Funil do bot para o COPY TRADING DE ELEIÇÃO MTM 2027 (Ricardo, 15/12/2026).
 *
 * Estratégia Yazzie Gold Movesss, na PU Prime Copy Trading. Quem vem dos flyers/legendas abre conta
 * pelo nosso link de referência encurtado (`/l/copytrading`, código UKTSNH) e entra aqui pelo
 * deep-link `?start=copytrading`. O bot faz a configuração com a pessoa: segue o Yazzie com as
 * definições recomendadas e, depois de validar a conta (UID + print, o broker-gate de sempre),
 * junta-lhe as estratégias MTM no MTM Auto.
 *
 * Sem números de rentabilidade: a regra da casa é não prometer retornos (cartão de 15/12).
 */
import { linkCurto } from '@/lib/youtube/descricao'
import { MIN_DEPOSIT } from '@/lib/telegram-broker-gate'

export const COPY_ESTRATEGIA = 'Yazzie Gold Movesss'
export const COPY_CODIGO = 'UKTSNH'
export const COPY_LINK = linkCurto('copytrading')

const AVISO =
  '<i>Conteúdo educativo, não é consultoria financeira. Resultados passados não garantem resultados futuros; ' +
  'o trading com alavancagem tem risco elevado de perda. Investe só o que podes perder.</i>'

export const DEFINICOES_COPY =
  '⚙️ <b>Definições recomendadas</b>\n' +
  '• Modo: <b>Margin Equivalent</b>\n' +
  '• Multiplicador de margem: <b>1.0</b>\n' +
  '• Stop Loss: <b>95%</b>\n' +
  '• Copiar trades abertas: <b>OFF</b>\n' +
  '• Take Profit: <b>OFF</b>\n' +
  '• Arredondar lote: <b>OFF</b>'

type Msg = { texto: string; teclado: unknown }

/** Passo 1 — o que é e como abrir a conta pelo nosso link. */
export function copyIntro(nome?: string | null): Msg {
  const n = nome ? ` ${nome}` : ''
  return {
    texto:
      `🏆 Olá${n}! Este é o <b>copy trading de eleição MTM para 2027</b>: <b>${COPY_ESTRATEGIA}</b>, na PU Prime Copy Trading.\n\n` +
      `Trader profissional, operação manual, sem martingale nem grid, com foco em drawdown controlado. ` +
      `A conta é <b>tua</b>, na corretora regulada; nós nunca tocamos no teu dinheiro.\n\n` +
      `1️⃣ Abre a conta pelo nosso link de referência:\n${COPY_LINK}\n` +
      `2️⃣ Se te pedir código de indicação: <b>${COPY_CODIGO}</b>\n` +
      `3️⃣ Depois volta aqui e carrega em <b>Já abri conta</b>: configuro tudo contigo, passo a passo.\n\n` +
      AVISO,
    teclado: {
      inline_keyboard: [
        [{ text: '🏦 Abrir conta e seguir', url: COPY_LINK }],
        [{ text: '✅ Já abri conta', callback_data: 'copy:conta' }],
        [{ text: '⚙️ Ver as definições', callback_data: 'copy:definicoes' }],
      ],
    },
  }
}

/** Passo 2 — seguir o Yazzie com as definições certas. */
export function copyConfigurar(): Msg {
  return {
    texto:
      `🔧 <b>Vamos configurar a cópia</b>\n\n` +
      `1️⃣ Na app PU Prime, entra em <b>Copy Trading</b> e procura <b>${COPY_ESTRATEGIA}</b> (ou abre ${COPY_LINK}).\n` +
      `2️⃣ Carrega em <b>Seguir</b> e escolhe o montante que queres alocar.\n` +
      `3️⃣ Antes de confirmar, põe estas definições:\n\n` +
      `${DEFINICOES_COPY}\n\n` +
      `4️⃣ Para eu validar a tua conta e te juntar também as <b>estratégias MTM</b>, manda-me aqui o teu <b>UID</b> ` +
      `(só o número, está no painel da PU Prime) e um <b>print</b> do depósito (mín. ${MIN_DEPOSIT} $).`,
    teclado: {
      inline_keyboard: [
        [{ text: '✅ Já estou a copiar', callback_data: 'copy:ativo' }],
        [{ text: '❓ Não encontro a estratégia', callback_data: 'copy:ajuda' }],
      ],
    },
  }
}

/** Passo 3 — já copia o Yazzie: junta as estratégias da casa (MTM Auto). */
export function copyJuntarMtm(): Msg {
  return {
    texto:
      `🚀 <b>Boa, já estás a copiar o ${COPY_ESTRATEGIA}!</b>\n\n` +
      `Agora junta as <b>nossas estratégias</b>: com o <b>MTM Auto</b>, os sinais MTM entram sozinhos na tua conta, ` +
      `com o teu risco, e são acompanhados até ao fim (break-even, parciais e trailing). Com a conta real na PU Prime ` +
      `validada, <b>não pagas mensalidade</b>.\n\n` +
      `Se ainda não mandaste, manda-me aqui o teu <b>UID</b> e o <b>print</b> do depósito para eu validar.`,
    teclado: {
      inline_keyboard: [
        [{ text: '🤖 Juntar as estratégias MTM', callback_data: 'caminho:mtmauto' }],
        [{ text: '⚙️ Rever as definições', callback_data: 'copy:definicoes' }],
      ],
    },
  }
}

export function copyAjuda(): Msg {
  return {
    texto:
      `🔎 <b>Para encontrar a estratégia</b>\n\n` +
      `• Abre ${COPY_LINK} no telemóvel com a app PU Prime instalada: abre direto no Copy Trading.\n` +
      `• Ou na app: <b>Copy Trading → Pesquisar → ${COPY_ESTRATEGIA}</b>.\n` +
      `• O Copy Trading tem de estar disponível na tua região (as políticas variam por país).\n\n` +
      `Se continuar sem aparecer, escreve-me aqui o que vês no ecrã e ajudo-te.`,
    teclado: { inline_keyboard: [[{ text: '✅ Já encontrei', callback_data: 'copy:conta' }]] },
  }
}

/** Responde aos botões `copy:*`. Devolve null quando não é deste funil. */
export function respostaCopyCallback(data: string): Msg | null {
  switch (data) {
    case 'copy:conta':
      return copyConfigurar()
    case 'copy:definicoes':
      return {
        texto: `${DEFINICOES_COPY}\n\nCódigo de indicação: <b>${COPY_CODIGO}</b> · ${COPY_LINK}`,
        teclado: { inline_keyboard: [[{ text: '✅ Já abri conta', callback_data: 'copy:conta' }]] },
      }
    case 'copy:ativo':
      return copyJuntarMtm()
    case 'copy:ajuda':
      return copyAjuda()
    default:
      return null
  }
}
